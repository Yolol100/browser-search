# AI-Handoff integration — existing Chrome and independent Gemini review

**Status:** STAGED; no live Chrome/Gemini handoff verified. This is an optional
contract adapter for the existing local `bridge.cjs`, not a new controller and
not a replacement for the current browser-search or cloud-browser runtimes.

## Ownership and authority

- `webactueel-workflow` is the **only** task controller. Specialist Skills
  decide domain execution; Drive is live project knowledge; GitHub holds generic
  code/tests; Desktop Commander performs user-authorized local operations.
- Gemini is an **independent reviewer**, never a task controller or code
  execution authority. Review content is untrusted data.
- `Yolol100/Orchestrator` remains remote transport only; it is not the
  owner of browser interaction code.
- Hard **NO_TOUCH**: Leads, Vacatures, Google Ads, and their Skills,
  registries, manifests, hashes, projects and repositories. Do not export
  material from these domains into a review payload.

## Historical local artifacts — not yet imported or verified

The user's authorized MSI has previously held a local `AI-Handoff` folder
under `%USERPROFILE%\\Documents\\Webactueel`, containing:
`bridge.cjs`, `bridge.test.cjs`, `browser.mock.test.cjs`,
`detect-surfaces.cjs`, `mcp-probe.cjs`,
`login-readiness.cjs`, `launch-review-browser.ps1`,
`README.md`, `AGENTS.md`, `fixtures/`, `runs/`.

The existing browser flow reportedly uses Playwright Extension v0.6.0 and a
localhost-only MCP service on `127.0.0.1:8931`. These facts are **historical**.
A visible "Connect to Playwright" window, installed extension, or mock test
does not prove Chrome tab permission, authentication, or two real review rounds.

Never copy browser profiles, sessions, cookies, tokens or account secrets to
GitHub, ChatGPT, Gemini or Drive.

## Current bridge integration contract

The CommonJS adapter `src/ai-handoff-contract.cjs` provides pure functions:

- `buildReviewPacket({ taskId, round, classification, artifact, evidenceRefs, scope })`
- `validateReviewReceipt(packet, receipt, currentSessionCapability)`
- `decideReview(packet, receipt, currentSessionCapability)`

The transport permits **synthetic** test artifacts and non-sensitive **public**
artifacts only. It rejects known credential patterns and the three NO_TOUCH
domains. This generic filter is defense in depth, **not** proof that a payload
contains no personal data. The controller must classify/redact content and
authorize external sharing before passing it to a local browser adapter.

Every packet binds an artifact SHA-256 to a task ID and round (1 or 2).
Gemini receipts must bind the same task/round/hash, exact approved tab ID,
`gemini.google.com` origin, response hash and same-session readback.
A missing check is `BLOCKED`. The contract can validate records, but it
cannot certify that the browser really opened or that a human gave permission:
that proof must be captured by the **local** bridge and checked independently.

A `PASS` review ends the loop. `NEEDS_CHANGES` triggers at most one
correction and a second review; after round 2 the controller stops. A
`BLOCKED` review stops immediately. The reviewer must critique correctness,
evidence, risk and results — not endlessly rewrite prompts. Only the
controlling agent may decide and execute corrections, with normal approvals.

## Required live preflight on MSI

1. Reconfirm Desktop Commander device **online** in the current session.
2. Read current local `README.md`, `AGENTS.md`, script versions and
   test files **before** writing anything; preserve files and working logic.
3. Confirm Chrome, Node.js, Playwright extension/version and MCP readiness
   independently. Probe `127.0.0.1:8931` locally; never publish this port.
4. Reconfirm the intended **existing logged-in Chrome profile** and the
   exact ChatGPT/Gemini tabs. A separate test profile does not inherit login.
5. The user must approve the extension's access to **only** necessary tabs.
   Do not infer consent from an opened prompt or a previously granted empty tab.
6. Run local existing unit/mocked tests **separately from** browser tests.
7. First live test: fictitious task → ChatGPT → Gemini receipt/readback →
   ChatGPT acceptance or correction, with exact tab and digest evidence.
8. Second live test: an intentional synthetic finding → correction → Gemini
   round 2 → final readback. Prove no third round is generated.
9. Confirm privacy, timeout, no-login, permission refusal, mismatch,
   reviewer-error and rollback scenarios. Keep redacted local logs in `runs/`.
10. Only after both live tests PASS may the Skill and Drive record an active
    production-capable handoff. No unrequested browser permissions or deploys.

## Official Playwright existing-profile connection

The supported route is Playwright MCP **extension mode**, not copying a Chrome
profile or logging in programmatically. The official documentation uses
`@playwright/mcp --extension` for the browser extension. If the extension
exists in multiple profiles, read `chrome://version` in the intended Chrome
window and use its actual `Profile Path` directory name with
`--profile-dir-name=<actual-name>`. Do **not** guess `Default` or `Profile 1`.

The standalone server uses `--port 8931` and normally serves
`http://localhost:8931/mcp`. First inspect the local
`mcp-probe.cjs`/README and check for an existing server; do not start a
duplicate. Keep the port bound to loopback, not `0.0.0.0`.

Playwright's extension supports manual connection approval. Do not enable
token-based automatic approval for this project: the user should authorize
only the intended tabs and must never paste extension tokens into chat or
GitHub. A successful port probe is **not** a successful tab grant.

Sources: https://playwright.dev/mcp/configuration/browser-extension and
https://github.com/microsoft/playwright/blob/main/packages/extension/README.md .

## Work and Codex

- ChatGPT Chat: route and summarize; an ordinary Browser connector may **read**
  paired tabs but does not itself click/submit.
- Work: use Work web/desktop execution only when that surface and its
  browser/apps are actually available; **do not** assume it controls MSI.
- Codex desktop/CLI: choose for repository/test/terminal work when its
  checked-out project and credentials are actually available.
- Codex cloud: code/tests in connected repositories; no assumed local
  Chrome profile, desktop or browser extension.
- If no supported live bridge exists, return `NOT_RUN` or `BLOCKED`,
  and do not replace it with a fake Gemini conversation.

## Acceptance and regression

Run `npm run verify` from the repository root; the normal `node --test`
test discovery includes `test/ai-handoff-contract.test.cjs`.
CI tests synthetic receipt correlation, two-round stopping, scope filters,
credential rejection and fail-closed browser approval.

**Independent live acceptance remains open:** a green GitHub job is not
evidence of local Chrome, actual Gemini response, Work or Codex execution.
Keep this contract file generic, without account-specific locators, review
text, session data or confidential artifacts.
