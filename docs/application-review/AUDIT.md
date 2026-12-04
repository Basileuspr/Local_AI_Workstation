# Application review and source history

Reviewed 2026-12-04 (America/Denver).

December 4 source, installed-dependency and application audit at 9f46cd94520b39a37b1c96dd8a1ce8f2e772984f. Includes isolated tests, desktop/phone builds and actual desktop startup with temporary data. No deployment, fresh installation or real-model/device acceptance.

All executed frontend, backend and media tests passed, alongside production builds, browser/security fixtures and readiness-aware desktop startup. Python advisories remain in ChromaDB and setuptools, and the stock startup smoke helper has a documented failure-reporting limitation. Current findings are separate from the retained historical source snapshots.

[Open the local reader](index.html) · [Read history](HISTORY.md) · [Workflow](README.md)

## Validation at this review

- **Frontend** — 1,848 passed; 3 opt-in Windows Printing3D skips across 225 files (Installed environment; December 4).
  Command: `npm test -- --maxWorkers=4`
- **Backend** — 2,566 passed; 3 directory-symlink skips; 26 warnings (Corrected full run with temporary data/models/catalogs and a logs directory; December 4. Initial folder-name setup failure and passing 20-test follow-up are retained in VERIFICATION.md).
  Command: `venv\Scripts\python.exe -B -m pytest -ra`
- **Media Manager** — 124 Python and 25 Node tests passed (Isolated automated checks; December 4).
  Command: `npm run test:media`
- **Dependency compatibility** — pip check passed; all 196 Python lock entries and 24 direct JavaScript dependencies matched installed versions (Metadata comparison; no fresh installation).
  Command: `venv\Scripts\python.exe -m pip check`
- **JavaScript advisories** — Zero reported vulnerabilities in installed-tree and lockfile-only audits (December 4 advisory feed result).
  Command: `npm audit --json; npm audit --package-lock-only --json`
- **Python advisories** — 2 affected packages; 6 distinct advisories in 8 feed rows. CUDA Torch and torchvision distributions could not be audited (Separate audit-tool environment; December 4; unresolved findings).
  Command: `<audit-python> -m pip_audit --path <application-venv-site-packages> --format json`
- **Production builds** — Desktop and hosted phone passed; existing chunk-size, dependency eval and browser-module warnings remain (Disposable source checkout using installed dependencies; deployed assets preserved).
  Command: `npm run build`
- **Electron browser boundaries** — Passed profile/restart, authenticated media, secret filtering and private-destination checks on Electron 44.10.1 (Isolated two-process fixture; December 4).
  Command: `node scripts/qa-browser-foundation.cjs`
- **Workspace lifecycle** — 5 groups passed for deferred mounting, draft preservation, streaming, background jobs and serial polling (Synthetic isolated Chromium; December 4).
  Command: `node scripts/qa-hardening.cjs`
- **Automatic masks** — 7 groups passed, including cancellation, late responses and outside-pixel preservation (Synthetic isolated Chromium; no new mask-model inference).
  Command: `node scripts/qa-automatic-masks.cjs`
- **Actions canvas** — 6 groups passed for movement, drafts, import review, failed saves, undo, persistence and narrow layouts (Synthetic isolated Chromium; December 4).
  Command: `node scripts/qa-actions-board.cjs`
- **Actual desktop startup** — Passed: rendered trusted origin, 6 authenticated routes returned 200, unauthenticated session access returned 403, no session credential in the document URL (External readiness-aware driver, hidden windows and temporary storage; no inference. Stock helper's early failed probe was not counted as passing).
  Command: `Actual electron/main.js with /health readiness and explicit result assertions`
- **Documentation and publication scope** — 61 Markdown files, 401 local links and 92 relocation entries passed. Reader logic/layout checks passed; all 8 outgoing documentation files passed privacy review, and all 8 approved snapshot files were preserved (December 4; generated reader uses only existing approved public observations).
  Command: `venv\Scripts\python.exe -B scripts/check-documentation.py`

These results belong to the dated audit, not to every later snapshot. Future captures do not rerun tests.

## Validation limits

- Fresh Windows/dependency installation, physical phone/VPN behavior, native Android validation, real model generation/training/voice quality, audible/controller acceptance and controlled performance were not rerun.
- Three frontend native Printing3D cases are opt-in; three backend directory-symlink cases require unavailable privileges.
- Python advisory findings remain open; CUDA-specific Torch/torchvision packages were not matched by the advisory tool.
- Source/fixture and pattern-scan results are not a penetration test, complete network-egress capture or a scan of every historical Git object.
- Normal application data and deployed assets were preserved. The temporary desktop startup check used empty model storage and disabled model/update network access.

## Findings and change status

P1 = prioritize correctness, recovery or growing-library impact. P2 = measure or plan next. Findings remain proposed unless explicitly marked implemented with dated verification.

### D01 · P1 · Dependency advisory remediation

**Evidence:** October 23 default and lockfile-only npm audits in a fresh validation install and isolated regression checks.

The initial audit affected Vite 6.4.3, Electron 44.4.5, @vitest/mocker 4.1.11 and Vitest 4.1.11. The patched lockfile reports zero vulnerabilities.

**Proposed next step:** Keep advisory checks separate from test results and rerun both when updating dependencies.

**Acceptance check:** Run npm audit, a clean lockfile installation, affected suites, desktop/mobile builds and Electron boundary fixtures.

**Preserve:** Preserve application behavior, data and platform/security boundaries.

Source: [package.json](../../package.json), [package-lock.json](../../package-lock.json), [docs/development/VERIFICATION.md](../../docs/development/VERIFICATION.md).

**Status:** Implemented · 2026-10-23

**Completed change:** Updated Electron to 44.5.0, Vite to 6.4.4, and Vitest/@vitest/mocker to 4.1.12 without changing major versions.

**Verification result:** Zero npm vulnerabilities; 1,538 frontend and 2,198 backend tests passed with recorded skips, 145 media checks passed, builds and Electron browser fixtures passed. Full desktop startup and live device/provider/GPU acceptance remain separate.

### D02 · P2 · Consolidated current documentation

**Evidence:** Source/control and documentation comparison, October 23.

Older guides contradicted current response limits, startup/session persistence, close behavior, bundled media, image-plan confirmation, browser profiles and model tool execution.

**Proposed next step:** Maintain one workflow guide per topic and one dated verification record.

**Acceptance check:** Check relative links/anchors, retained historical snapshot identity and the generated reader.

**Preserve:** Preserve original snapshots, private handoffs and external app data.

Source: [docs/README.md](../../docs/README.md), [docs/development/VERIFICATION.md](../../docs/development/VERIFICATION.md), [docs/development/document-moves.json](../../docs/development/document-moves.json).

**Status:** Implemented · 2026-10-23

**Completed change:** Merged current usage/contracts, removed superseded public guides and introduced one relocation map shared by generated links.

**Verification result:** Application suite results are listed above; documentation/capture validation is recorded with this update.

### D03 · P1 · Python dependency advisories remain open

**Evidence:** December 4 installed-environment pip-audit, package metadata and Knowledge source inspection.

ChromaDB 1.5.9 and setuptools 81.0.0 still match six distinct advisories; duplicate feed entries produce eight rows. Embedded Chroma use narrows the described server exposure. Torch requires setuptools below 82, while fixes are reported in 83.0.0 and 84.1.0. CUDA-specific Torch and torchvision were not covered by the audit.

**Proposed next step:** Review a compatible runtime-stack update and any Chroma fix as a separate implementation. Keep the embedded Knowledge store private and avoid untrusted legacy package installation.

**Acceptance check:** Repeat advisory and compatibility checks, preserve a recoverable environment, and run affected Knowledge and real-model checks before changing the working runtime.

**Preserve:** Preserve local data, model/runtime compatibility and GPU arbitration; do not force incompatible packages solely to clear the feed.

Source: [requirements.lock.txt](../../requirements.lock.txt), [backend/services/knowledge_base.py](../../backend/services/knowledge_base.py), [docs/development/VERIFICATION.md](../../docs/development/VERIFICATION.md).

Official guidance: [https://github.com/advisories/GHSA-f4j7-r4q5-qw2c](https://github.com/advisories/GHSA-f4j7-r4q5-qw2c).

Official guidance: [https://github.com/advisories/GHSA-36p7-vc44-83pf](https://github.com/advisories/GHSA-36p7-vc44-83pf).

Official guidance: [https://github.com/advisories/GHSA-xph7-9rjv-w5fr](https://github.com/advisories/GHSA-xph7-9rjv-w5fr).

Official guidance: [https://github.com/advisories/GHSA-2wm9-hf6c-p5cr](https://github.com/advisories/GHSA-2wm9-hf6c-p5cr).

Official guidance: [https://github.com/advisories/GHSA-h35f-9h28-mq5c](https://github.com/advisories/GHSA-h35f-9h28-mq5c).

Official guidance: [https://github.com/advisories/GHSA-xmj3-9gf7-h52w](https://github.com/advisories/GHSA-xmj3-9gf7-h52w).

### D04 · P2 · Desktop smoke helper needs readiness and failure signaling

**Evidence:** December 4 stock helper attempt, source review and successful readiness-aware follow-up.

The stock helper wrote Failed to fetch before backend startup completed, then exited with code zero. Its finish function records JSON errors but does not reliably return a failing exit status. A separate driver waited for health and verified all six authenticated routes, unauthenticated rejection and renderer origin.

**Proposed next step:** Make the helper wait for backend readiness and return a nonzero status for timeout/error/assertion failure. Until then, inspect and assert its JSON result as described in development guidance.

**Acceptance check:** Exercise slow startup and intentional route failure in isolated storage; require the expected nonzero status and a clear result artifact, then rerun a successful desktop startup.

**Preserve:** Keep diagnostics separate from normal profiles, app data, models and listening ports. Do not count a process exit alone as acceptance.

Source: [scripts/qa-desktop.cjs](../../scripts/qa-desktop.cjs), [docs/development/DEVELOPMENT.md](../../docs/development/DEVELOPMENT.md), [docs/development/VERIFICATION.md](../../docs/development/VERIFICATION.md).

### D05 · P2 · Refresh the current audit and evidence labels

**Evidence:** December 4 comparison of review.json, the reader template and current verification evidence.

The reader still presented the October 23 narrative and hardcoded fresh-installation and Media Manager count labels. Its captured source identity belongs to historical snapshots, separate from the currently reviewed application.

**Proposed next step:** Keep one current audit narrative and dated verification record, with evidence qualifiers supplied by the current review.

**Acceptance check:** Validate Markdown links, generated-reader logic and layout, current counts/qualifiers, publication privacy and unchanged public snapshot bytes.

**Preserve:** Retain historical dates and source observations; do not publish local build captures, profiles, logs or private metadata.

Source: [docs/application-review/review.json](../../docs/application-review/review.json), [docs/application-review/reader-template.html](../../docs/application-review/reader-template.html), [docs/development/VERIFICATION.md](../../docs/development/VERIFICATION.md), [docs/README.md](../../docs/README.md).

**Status:** Implemented · 2026-12-04

**Completed change:** Updated the audit narrative, source identity and evidence labels; added local/network and startup-check guidance. Date-only entries retain their calendar dates.

**Verification result:** 61 Markdown files, 401 local links and 92 relocations passed; desktop/narrow reader layouts, filters and calendar dates passed without external requests. Eight outgoing documentation files passed privacy checks; eight public snapshots and historical text were preserved.

## Already implemented

- Loopback desktop API, per-launch credentials, Host/Origin checks and token-redacted logs.
- Separate sandboxed Browser profiles and explicitly enabled phone/bridge access boundaries.
- Reviewed, schema-validated local tool plans with single-use decisions and no model-supplied credentials.
- Revision-checked session updates, retained workspace drafts, background job ownership and explicit interrupted-job recovery.
- Source-bound automatic masks with cancellation-safe upload lifetimes and late-response rejection.

## Suggested order

1. Resolve Python advisories with a reviewed compatible runtime update and affected workload validation.
2. Make the stock desktop smoke helper enforce readiness and report failing process status.
3. Complete real-model, physical-device and fresh-installation acceptance when those workloads are needed; retain dated limits.

## Metrics for before/after comparisons

- Use matched inputs, hardware and source identity for performance comparisons; historical synthetic measurements do not establish current real-workload speed.
