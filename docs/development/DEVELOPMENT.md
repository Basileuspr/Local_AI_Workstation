# Development and verification

Start with the [architecture overview](../../ARCHITECTURE.md). Commands below run
from the application root. Feature guides retain their own validation notes;
old counts and completed implementation reports are dated evidence, not live status.

Use [Source navigation](SOURCE_NAVIGATION.md) to follow UI actions through their
routes, queues, model/tool calls and storage owners before changing a pipeline.

## Shared desktop/laptop checkout

Follow [AGENTS.md](../../AGENTS.md) when changing this repository. Work on one
computer/session at a time in its normal `main` checkout. Before editing, verify
the resolved directory, repository root, branch/upstream, dirty files and effective
fetch/push destinations, including Git URL rewrites. The expected repository is
`https://github.com/Basileuspr/Local_AI_Workstation.git`; `main` tracks `origin/main`.
Keep local `pull.ff=only` and `push.default=simple`.

Preserve and report unexpected work, then fetch and fast-forward with
`git fetch origin` followed by `git merge --ff-only origin/main`. Stop on divergence
or a failed synchronization. After validation, review every outgoing file/commit,
stage only the task's files, commit and normally push `main`. Fetch again and
verify local/remote identity and remaining work. Remote movement stops publication;
never force, reset or silently stash to resolve it. The other PC must independently
fetch and fast-forward, preserving its own work; this PC cannot certify that checkout.

The Dashboard snapshot publisher below uses retained review branches and does not
synchronize the normal development checkout. Do not run both workflows concurrently.
Keep environments, models and runtime data local to each computer.

## Commands

| Command | Purpose |
|---|---|
| `npm start` | Start Electron with the installed environment and built renderer |
| `npm run vite` | Start the renderer development server |
| `npm run vite:mobile` | Start the separate phone-interface development server |
| `npm test` | Run frontend tests |
| `npm run test:mobile` | Run companion frontend tests |
| `npm run test:mobile:backend` | Run companion backend/publication tests |
| `npm run test:backend` | Run backend pytest tests using the repository venv |
| `npm run test:media` | Run bundled Media Manager checks |
| `node_modules\.bin\electron.cmd scripts/qa-image-manager-folders.cjs --edits` | Check Image Manager editing, original and copy saves, conflicts, preview navigation and narrow layouts against disposable files in a hidden desktop window |
| `npm run test:android` | Run native JVM tests and release lint with the local Windows Android toolchain |
| `npm run qa:android` | Check the native image adapter with synthetic Chromium content |
| `node scripts/qa-testing-lab.cjs` | Verify Testing Lab controls, exports, saved history, scrolling and narrow layouts with a synthetic hidden Chromium fixture |
| `node scripts/qa-durable-memory.cjs` | Verify Memory navigation, editing, pause/resume, conflicts, draft preservation, export and narrow panes with synthetic data in isolated Chromium |
| `node scripts/qa-actions-board.cjs` | Verify Actions nesting, pointer/keyboard movement, persistence, import review, failed saves, undo and narrow layouts in an isolated renderer |
| `node scripts/qa-model-profiles.cjs` | Verify per-model context/thinking/output settings, actual request payloads, plain-text receipts, independent chat panes, reload persistence and narrow layouts with synthetic models |
| `node scripts/qa-research.cjs` | Exercise Chat and Coordinator research, decisions, cancellation, cited replies and narrow layouts in a hidden renderer with synthetic APIs |
| `node scripts/qa-model-guidance.cjs` | Verify preset preview/apply boundaries, atomic chat profiles, image/media controls, audio input preservation, read-only supporting guides and 390-pixel layout in isolated Chromium |
| `node scripts/qa-settings-experience.cjs` | Verify immutable generation receipts, batch increments, hint dismissal, emoji movement/collapse, caret preservation, saved placement and narrow layout with synthetic inputs |
| `node scripts/qa-hardening.cjs` | Verify deferred workspace mounting, preserved drafts/background jobs, completed-message rendering, checklist actions and slow Face/LoRA polling in an isolated production renderer |
| `node scripts/qa-workspace-pairs.cjs` | Check every ordered workspace pair in wide and stacked layouts and exercise cross-pane navigation, content panels, drag targets and Find in isolated Chromium with simulated APIs |
| `node scripts/qa-gallery-live.cjs` | Verify live Gallery updates beside Generate/Chat, Qwen completion, collection navigation, disconnection recovery, split-view previews, nested dialogs, sending a first message in both pane orders and every pinned tool guide beside an editable Chat with synthetic APIs in isolated production Chromium |
| `node scripts/qa-media-generation.cjs` | Verify Qwen reference uploads, Wan settings, cancellation and narrow layouts with synthetic jobs in isolated Chromium |
| `node scripts/qa-media-navigation.cjs` | Verify editor drafts and undo history, live batch/Qwen groups, generated video decoding, filtered Media Manager order and fullscreen navigation with synthetic media in isolated Chromium |
| `node scripts/qa-scene-continuity.cjs` | Check reference uploads, saved settings, shot sequencing and stopping on a weak match in isolated Chromium with synthetic results |
| `venv\Scripts\python.exe -B scripts/qa-scene-character.py --output <new-folder-outside-repository>` | Generate a synthetic portrait and ten continuations using installed DreamShaper XL, Faces, IP-Adapter Plus and U²-Net. Run only with the GPU idle. Independently review every transition for identity, setting and movement. |
| `venv\Scripts\python.exe scripts/qa-scene-photos.py --photos <photo1> <photo2> --output <outside-repository>` | Explicit real-GPU, three-frame acceptance with installed models and independent data; run only when other GPU work is idle, then visually review the outputs |
| `node scripts/qa-workflow-advanced.cjs` | Verify Canny, multiple-reference, outpaint and trained-upscale controls with synthetic APIs in isolated Chromium |
| `node scripts/qa-magic-edit.cjs` | Exercise actual Magic Edit controls, workflow API, native compositing and accept/export with isolated synthetic providers; `--real --photos <first.png> <second.png> --output <external-folder>` explicitly enables real-model acceptance |
| `node scripts/qa-automatic-masks.cjs` | Exercise subject/background mask selection, brush correction, inversion, feathering, cancellation, source replacement and unchanged pixels through a hidden Chromium renderer with synthetic inputs |
| `node scripts/qa-atari-arcade.cjs` | Verify the real emulator worker, synthetic cartridge, controls, save slots, automatic pause, shared audio mixer and narrow layout in isolated Chromium; add `--benchmark` only when GPU work is idle to measure an installed local SDXL model with arcade paused/playing |
| `node scripts/qa-reverse-engineer.cjs` | Verify the full renderer's Reverse Engineer navigation, filtering, saved launchers, error handling and narrow layout with simulated desktop actions |
| `node mobile-companion/scripts/qa-phone-workspace.cjs` | Verify Phone navigation, passive detection states, folder controls, Companion preservation and narrow layout with synthetic APIs in a disposable profile |
| `npm run build:android` | Check, build and sign the APK with this PC's private signing identity |
| `npm run build:mobile` | Build only the hosted phone interface |
| `npm run build` | Capture build identity, compile the desktop renderer, then build the phone interface |
| `npm run verify` | Run the frontend, backend, media and build checks |
| `venv\Scripts\python.exe -B scripts/check-documentation.py` | Check public Markdown links, anchors and document relocations |
| `npm audit` | Check installed JavaScript dependencies against the current advisory feed |
| `venv\Scripts\python.exe -m pip check` | Check installed Python dependency compatibility; not a vulnerability audit |

Backend tests and QA fixtures must use temporary app data, model, log and catalog
locations. Follow each fixture's isolation contract. Never run reset/import tests
against live data. For a backend run, use a separate PowerShell window so these
test locations do not become the environment for a later normal app launch:

```powershell
$checkRoot = Join-Path $env:TEMP ('law-check-' + [guid]::NewGuid().ToString('N'))
$env:LAW_DATA_DIR = Join-Path $checkRoot 'data'
$env:LAW_LOG_DIR = Join-Path $checkRoot 'logs'
$env:LAW_MODELS_DIR = Join-Path $checkRoot 'models'
$env:LAW_IMAGE_MANAGER_DIR = Join-Path $checkRoot 'image-catalog'
npm run test:backend
```

Keep the final log-directory component `logs`, as in this example. The logging
default test checks that basename; a different temporary name can fail the test
even though the environment override itself works.

### Desktop startup smoke check

Run `node_modules\.bin\electron.cmd scripts/qa-desktop.cjs` with the four
isolated paths above, a fresh `LAW_USER_DATA_DIR`, a new `LAW_QA_RESULT` JSON
path in an existing temporary directory and a free loopback `LAW_PORT`.
The helper waits for a rendered desktop and a successful health response.
It checks six authenticated routes, denied anonymous session access, the
trusted origin and the absence of an API token parameter. Require exit zero,
a result without `error` and release of the listener after shutdown.

### Build and acceptance boundaries

A normal full build replaces `dist`, including existing phone releases; close
connected phones and finish active work before replacing deployed assets. It also
changes generated build identity and review records. Coordinate with source edits.
`LAW_BUILD_REVIEW_DIR` can redirect review output to a writable temporary folder
if the local reader is locked; it does not redirect `dist` or root `build-info.json`.
Fully restart Electron to load changed desktop or backend code when deployment
is intended. A documentation review need not restart the app.

Android builds are separate from `npm run build` / `verify`; see the
[native source and installation guide](../../mobile-companion/android/README.md). APKs,
keys, SDKs and Gradle caches stay local. GitHub validation runs native checks when
the selected update includes Android source; it does not sign or install an APK.
`npm run verify` does not include npm's advisory audit, `pip check`, native Android
checks, Chromium walkthroughs, fresh installation or physical-device/GPU acceptance.
Record those results separately, including skips and pre-existing failures.

Companion source, agent instructions and folder-local commands live in
[mobile-companion](../../mobile-companion/README.md). Open that folder to scope
Codex or Claude Code work while retaining the parent's shared-main workflow.

## Updating JavaScript dependencies

Fully quit Electron before replacing local dependencies. Use `npm ci` to install
the reviewed lockfile, then launch again with `npm start`. A running desktop
retains its previous Electron executable until this installation and restart.
For a dependency change, select
patched versions compatible with the existing major versions, then check the
lockfile diff, run `npm audit`, and validate the affected suites/builds.

If npm 10 fails while updating Vitest with `Cannot read properties of null
(reading 'edgesOut')`, the October 23 update was resolved with a temporary
`npx --yes npm@11.21.1 install --save-dev electron@44.5.0 vite@6.4.4 vitest@4.1.12`
invocation. This does not replace global npm. A subsequent `npm ci` with npm
10.9.3 installed the resulting lockfile successfully. Do not bypass peer checks
with `--force` or `--legacy-peer-deps` to hide a resolver failure.

## Updating and auditing Python dependencies

`pip check` detects incompatible requirements, not security advisories. Audit the
installed application environment using a separate tool environment so the audit
tool cannot silently upgrade the application's own dependencies:

```powershell
$auditRoot = Join-Path $env:TEMP ('law-audit-' + [guid]::NewGuid().ToString('N'))
py -3.13 -m venv $auditRoot
$auditPython = Join-Path $auditRoot 'Scripts\python.exe'
& $auditPython -m pip install pip-audit
& $auditPython -m pip_audit --path (Join-Path (Get-Location) 'venv\Lib\site-packages')
```

Review advisories, dependency constraints and upstream release notes before
upgrading. Keep a local environment inventory/recovery copy outside the repository;
resolve compatible versions, update `requirements.lock.txt` and affected direct
requirements, install them, and run `pip check`, the audit and relevant tests.
Do not force a newer CUDA/Torch stack solely to clear another package's warning.
Audit output includes skipped distributions and duplicate advisory aliases;
record those limits and unresolved findings in [VERIFICATION.md](VERIFICATION.md).

The PDF parser is `pypdf`, replacing the abandoned `PyPDF2` package. Existing
environments also need `venv\Scripts\python.exe -m pip uninstall --yes PyPDF2`
after installing the new requirements; `scripts/setup-windows.ps1` does this.
The setup helper preserves current Torch/transformer choices through the lockfile.

## Workspace scrolling and input focus

Use `ScrollToolbar` for opt-in groups on long renderer pages. It observes the
nearest scrolling pane, shares a bounded height between visible groups and sets
their stacking offsets and the pane's scroll padding. Keep the group inside a
parent that spans its results; a wrapper containing only controls cannot stick
through the results. Reuse the original handlers and disabled state. Menus inside
bounded groups must use the existing top-layer ActionMenu or expand in normal flow.
Keep independently scrolling editors and native surfaces in their existing layout.

Use `PaneDialog` for workspace previews and dialogs. In split views it blocks
only the content below it in the same pane. Single views retain native modal
behavior. Capture `dialogPane()` before awaiting a request when the dialog
renders outside the originating workspace, then pass it as `owner`. For a
shared provider, keep one request per pane with `usePaneRequests`. Reserve
window-wide dialogs for application settings and other app-wide operations.
Use `placePopover` and `trackPopover` for top-layer menus and tooltips.

Tool links dispatch `SET_SIDEBAR_TAB` as usual. PaneDispatch supplies the source
workspace for actions within the pane. Providers outside the pane must capture
the source before awaiting a request and pass it as `sourceTab`. A visible
destination receives its payload in place. A third tool opens in the initiating
pane for this visit without changing saved pairings. Set `primary: true` for
explicit navigation controls that must change the primary workspace.

Use `confirmAction` for asynchronous in-page confirmations, with `await` before
performing the action. Avoid blocking `window.confirm`/`alert` in the renderer.
Native file/message dialogs use the focus-preserving facade in `electron/main.js`;
embedded surfaces share idempotent placement and hand focus back when hidden.
Focus recovery must not activate a background/minimized window, replace the active
input, reset selection, or run on every repaint.

## Documentation ownership

- Keep the root README short: startup, documentation and storage entry points.
- Keep detailed user controls in the appropriate topic folder under `docs/`.
- Update an existing guide before adding another report on the same feature.
- Consolidate dated test evidence and remaining acceptance in VERIFICATION.md.
  Preserve original dates; historical snapshots and private handoffs are not current guides.
- Keep release/version records in the root [RELEASES.md](../../RELEASES.md).
- Use relative Markdown links from each document. Inline code paths and shell
  commands refer to the application root unless stated otherwise.
- Keep private handoffs and architecture audits excluded from Git/publication.
  Moving a document does not make its contents public.

See [verification](VERIFICATION.md), the [recording workflow](../application-review/README.md)
and the [document map](DOCUMENT_MAP.md). Update the shared relocation map when a
guide moves; do not rewrite historical snapshot paths/hashes.

## Dashboard GitHub updates

Dashboard → GitHub update → **Pull from GitHub** runs
`git pull --ff-only origin main` in the app's source folder. The command and its
output are visible in the card, even when publication details are collapsed.
It requires a clean `main` checkout tracking `origin/main` and the expected
GitHub remote (including effective fetch/push URL rewrites). It stops on local
edits, a wrong branch/remote, Git errors or divergent history. It never stashes,
rebases, resets or force-updates source. Pulling and snapshot publication cannot
run at the same time in the desktop app. Changed source invalidates the current
publication review; retained snapshots and recovery branches stay on disk.

Pulling updates source files. After a successful update, run `npm run build` and
fully quit/restart the app to load it; follow setup guidance if dependencies have
changed. Pull output reports any remaining local unpublished commits. No pull
runs automatically when the Dashboard opens.

### Dashboard snapshot publisher

Dashboard → GitHub update → Show GitHub details exposes three separate actions
after Review source changes captures/fetches a snapshot:

1. Validate selected changes checks the chosen coherent source set without committing.
2. Commit locally records that validated snapshot on a retained
   `codex/github-update-…` branch without changing the development branch/index.
3. Push to GitHub checks the parent/tree again, pushes and verifies the destination.

Source edits or selection changes require a new review/validation. Failed pushes
retain the local commit; remote movement stops publication without forcing.
A successful Dashboard push does not fast-forward the normal checkout.

Validation uses a fresh public-history checkout with isolated data/dependencies.
It runs frontend/backend/media checks, npm audit, pip consistency and a build.
Selected Android changes also require native unit/lint/adapter checks. It does not
sign/install an APK or certify fresh Python installation or real GPU/voice quality.

Only allowed source and explicitly regenerated public reader assets are staged.
The publisher checks for credentials, private paths, non-test email addresses
and private network addresses. Loopback defaults and network definitions are
allowed. Tests can contain sample addresses, but credential-like URLs can block
even synthetic fixtures. Review filenames and commit messages as well as contents.
Direct Git pushes bypass these app checks. Git operation logs record exit codes
without raw Git output. Validation tools still write private diagnostic logs.
Licensed bundled assets have exact size/hash exceptions.
Never publish local reader snapshots simply because a build created them.

Progress/logs and review records stay in the private desktop profile. Completed
validation checkouts can be removed after remote verification; recovery branches,
logs and reviewed snapshots remain available. Select dependent files together.
Git credentials must already permit the intended push; no automatic background
committer runs when Dashboard opens.

## Files retained at the root

The launcher, package manifests, Vite/Vitest/pytest configuration, requirements
profiles and lockfile stay where existing commands expect them. `Modelfile` and
`Modelfile-heretic` remain local Ollama templates. License notices stay at the
root for discoverability. `build-info.json` is generated, not hand-maintained.
