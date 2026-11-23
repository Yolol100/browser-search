'use strict';

const { createHash } = require('node:crypto');

const MAX_ROUNDS = 2;
const MAX_ARTIFACT_LENGTH = 8000;
const MAX_REVIEW_LENGTH = 8000;
const MAX_ISSUES = 12;
const SECRET_RE = /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\b(?:sk-proj-|sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[A-Za-z0-9_-]{20,}|Bearer\s+\S+|cookie\s*:|set-cookie\s*:|(?:PLAYWRIGHT_MCP_EXTENSION_TOKEN|OPENAI_API_KEY|GEMINI_API_KEY)\s*[=:]\s*\S+|password\s*[=:]\s*\S+)/i;
const EXCLUDED = new Set(['leads', 'vacatures', 'google-ads', 'project-leads', 'project-google-ads', 'vacature-search', 'leadscanner', 'vacature-engine', 'google-ads-operator']);

function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  throw err;
}

function hashText(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function plain(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function boundedText(value, label, max) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) {
    fail('INVALID_INPUT', label + ' must be non-empty bounded text.');
  }
  if (SECRET_RE.test(value)) fail('PRIVATE_DATA_BLOCKED', label + ' contains a possible secret or credential.');
  return value;
}

/**
 * Pure contract validation only. Never launches Chrome, reads cookies, calls Gemini,
 * or grants browser permissions. The existing local bridge remains the executor.
 */
function buildReviewPacket(input) {
  if (!plain(input)) fail('INVALID_INPUT', 'Packet input must be a plain object.');
  const { taskId, round, artifact, classification, evidenceRefs = [], scope = 'generic' } = input;
  if (typeof taskId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{5,63}$/.test(taskId)) {
    fail('INVALID_TASK', 'taskId must be a bounded opaque ID.');
  }
  if (!Number.isInteger(round) || round < 1 || round > MAX_ROUNDS) {
    fail('ROUND_LIMIT', 'A review packet is limited to rounds 1 and 2.');
  }
  if (!['synthetic', 'public'].includes(classification)) {
    fail('PRIVATE_DATA_BLOCKED', 'Only synthetic or approved public content can enter this transport.');
  }
  if (typeof scope !== 'string' || EXCLUDED.has(scope.trim().toLowerCase())) {
    fail('NO_TOUCH', 'Excluded domain is not an allowed handoff scope.');
  }
  if (!Array.isArray(evidenceRefs) || evidenceRefs.length > MAX_ISSUES ||
      evidenceRefs.some(x => typeof x !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/.test(x))) {
    fail('INVALID_EVIDENCE', 'Only bounded opaque evidence IDs are allowed; no URLs or credentials.');
  }
  const body = boundedText(artifact, 'artifact', MAX_ARTIFACT_LENGTH);
  return Object.freeze({
    schema: 'webactueel.ai-handoff.packet.v1',
    controller: 'webactueel-workflow',
    reviewer: 'gemini',
    taskId,
    round,
    classification,
    scope,
    artifact: body,
    artifactSha256: hashText(body),
    evidenceRefs: [...evidenceRefs]
  });
}

function validateReviewReceipt(packet, receipt, capability) {
  if (!plain(packet) || packet.schema !== 'webactueel.ai-handoff.packet.v1' ||
      packet.controller !== 'webactueel-workflow' || packet.reviewer !== 'gemini' ||
      ![1, 2].includes(packet.round) || packet.artifactSha256 !== hashText(packet.artifact) ||
      EXCLUDED.has(String(packet.scope).toLowerCase())) {
    fail('INVALID_PACKET', 'Invalid or modified source packet.');
  }
  if (!plain(receipt) || !plain(capability)) fail('MISSING_READBACK', 'Receipt and current-session capability evidence required.');
  if (capability.kind !== 'existing_chrome_extension' ||
      capability.permissionGranted !== true || capability.authenticated !== true ||
      typeof capability.approvedTabId !== 'string' ||
      !/^[A-Za-z0-9_-]{1,100}$/.test(capability.approvedTabId)) {
    fail('BROWSER_NOT_READY', 'Existing Chrome permission, login and exact tab are not verified.');
  }
  if (receipt.schema !== 'webactueel.ai-handoff.receipt.v1' ||
      receipt.taskId !== packet.taskId || receipt.round !== packet.round ||
      receipt.artifactSha256 !== packet.artifactSha256 || receipt.reviewer !== 'gemini' ||
      receipt.origin !== 'https://gemini.google.com' ||
      receipt.tabId !== capability.approvedTabId || receipt.readbackVerified !== true) {
    fail('RECEIPT_MISMATCH', 'Gemini receipt does not match the approved tab and source packet.');
  }
  if (!['PASS', 'NEEDS_CHANGES', 'BLOCKED'].includes(receipt.status)) {
    fail('INVALID_STATUS', 'Unexpected review status.');
  }
  const review = boundedText(receipt.reviewText, 'reviewText', MAX_REVIEW_LENGTH);
  if (receipt.reviewSha256 !== hashText(review)) fail('REVIEW_HASH_MISMATCH', 'Review text/readback hash differs.');
  if (!Array.isArray(receipt.issues) || receipt.issues.length > MAX_ISSUES ||
      receipt.issues.some(x => typeof x !== 'string' || x.length > 500 || x.trim().length === 0 || SECRET_RE.test(x))) {
    fail('INVALID_ISSUES', 'Issues must be bounded text without secrets.');
  }
  if (receipt.status === 'NEEDS_CHANGES' && receipt.issues.length === 0) {
    fail('INVALID_ISSUES', 'NEEDS_CHANGES requires specific findings.');
  }
  if (receipt.status === 'PASS' && receipt.issues.length !== 0) {
    fail('INVALID_ISSUES', 'PASS cannot include unresolved findings.');
  }
  // This proves format and cross-correlation, not that a browser actually ran.
  // Caller must independently retain local Chrome/extension logs as live evidence.
  return Object.freeze({ status: receipt.status, issues: [...receipt.issues], round: receipt.round });
}

function decideReview(packet, receipt, capability) {
  const result = validateReviewReceipt(packet, receipt, capability);
  if (result.status === 'PASS') return { action: 'ACCEPT', nextRound: null };
  if (result.status === 'BLOCKED') return { action: 'BLOCKED', nextRound: null };
  if (packet.round === MAX_ROUNDS) return { action: 'STOP_TWO_ROUNDS', nextRound: null };
  return { action: 'REVISE_ONCE', nextRound: 2 };
}

module.exports = { MAX_ROUNDS, buildReviewPacket, validateReviewReceipt, decideReview, hashText };
