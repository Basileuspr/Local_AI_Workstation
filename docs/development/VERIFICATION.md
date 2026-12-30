# Verification record and open findings

This is the consolidated evidence record, updated December 30, 2026.
Current guides describe inspected source; dated tests below are not a certification
of every feature, provider, installation or device.

## December 30 publication privacy and dependency review

The app publisher now checks literal network endpoints and credential-bearing
URLs, limits Git logging to operation status and isolates validation profiles
and image catalogs. The web fetch service sends a product identifier without
the repository URL. Desktop and phone production builds passed. Existing
dependency eval and bundle size warnings remain.

- A clean npm installation and the separate verification-tool installation
  both reported zero audit findings. The lockfiles use overrides for the
  HTML parser's DOM utilities and the HTML validator's glob dependency.
  Recheck these overrides when updating either parent. The frontend suite
  passed 1,867 tests with three skips. Media Manager passed 149 checks.
  Focused publication, web access and bridge/publisher UI runs passed 47,
  81 and nine tests respectively.
- Python compatibility passed after updating filelock and pypdf. The installed
  environment audit dropped from 48 to 17 advisory rows. Bleach, ChromaDB,
  orjson and Pillow had no fix version in that feed. Torch requires setuptools
  below the reported fixes. The Transformers finding concerns its standalone
  serve command. A model-stack upgrade needs separate compatibility testing.
  The feed did not cover the CUDA Torch and torchvision builds.
- The isolated desktop rendered the trusted origin, returned 200 on six
  authenticated routes and 403 for anonymous session access. No API token
  parameter appeared in the URL. A disposable copy with a missing route
  returned 404 and exited with status one. Both runs released their listener.
  This resolves the December 4 smoke helper finding.

The review did not exercise physical devices, remote pairing, GPU inference
or training. Pattern checks cannot establish that every possible identifier
or secret is absent.

## December 25 character continuity

### Guided full-body turn, walk and boarding

A separate visual judge specified 18 stills and 17 transitions before generation.
F00 established the character and set. Each transition had to pass identity,
fixed scenery and movement together. The threshold was 16/17, with a continuous
turn, four alternating steps and both boots supported on the boat mandatory.

The test used the original harbor portrait, a new 1440 × 896 empty background
and 18 transparent poses from a custom 3D rig. DreamShaper XL refined the
subject crop with IP-Adapter Plus, the portrait and the previous approved
subject. The first attempt stopped at F00 with face similarity 0.4402, below
0.45. The next run preserved more head detail and reduced denoising from
0.245 to 0.20. It used 17 steps, guidance 4.4, reference influence 0.44 and
seeds 64405 through 64422. All 18 jobs completed sequentially. The portrait
and preceding source hashes matched on every shot. All 22,282,884 pixel
comparisons outside the guides matched the background exactly.

The judge reviewed every generated still in order against the original and
F00 and passed **17/17** jointly. The left boot reached the deck in F14 with
the right still on the pier. Both boots were aboard in F16 and held position
through F17. F13 partly occluded the left shin, but the raised boot and the
next split stance resolved the transfer. The walk was somewhat stiff and
the face more doll-like at this distance. Fine freckles and iris color were
too small for reliable visual comparison. Face cosines were 0.7546 and
0.6526 in F00 and F01. The remaining views used appearance checks.

This measures one guided sequence. It does not measure text-only pose
generation, between-frame animation or performance on other subjects. The
separate smooth 3D render was excluded from judging. The isolated Chromium
test also exercised batch upload, numeric filename ordering, switching away
from portrait mode and use of the last promoted source.

### Guided portrait movement

An isolated GPU run generated an original 832 × 768 animated-style harbor
portrait with DreamShaper XL. The resulting image defined the reference.
Each continuation used the previous output, original IP-Adapter Plus
reference, explicit portrait movement and a new seed. The run used 24 steps,
guidance 5, denoising 0.30 and reference influence 0.52. All ten source hashes,
reference hashes, poses and seeds were checked. A separate visual judge
set the ten targets before seeing the sequence and reviewed every output.

The first complete sequence passed 4/10 transitions. Six left detached hair
strands on the sky. With the background correction, **10/10** passed all three
checks of character identity, fixed scene and movement on the same targets.
The test required 9/10. The judge checked each image against the original and
its predecessor, including reversals, a closer lean and a return to the mark.
Allowances were 16 px per axis, 3.5° roll and 0.05 relative scale, tightened to
10 px, 3° and 0.04 on return. Major moves had to cover at least half the intended
change in the requested direction. The boat, pier and lamp had to stay within
about 12 px where visible. A static duplicate or camera pan failed.

The 8 GiB GPU needed sequential offload for practical throughput. An initial
attempt was stopped before any continuation finished. On the corrected run
the process exited during model loading for shot eight. Recovery used the
saved seventh frame and the same planned seed. No completed shot was replaced.
The result covers one guided portrait sequence. Minor texture changes and
softness in newly visible areas remain. This portrait test did not cover other
subjects, free-form text-only movement or articulated full-body action. The app's face
similarity check alone cannot establish this visual score.

The [character benchmark](../../scripts/qa-scene-character.py) packages the
same prompts and moves for a fresh local run. Its orchestration also runs
with synthetic inference in the backend tests. The isolated Chromium
walkthrough tested reference persistence, a two-shot sequence, stopping on
a weak match and a 430 px layout. No generated media is in the repository.

## December 4 application audit

Reviewed source `9f46cd94520b39a37b1c96dd8a1ce8f2e772984f` on Windows with
Node 22.18.0, npm 10.9.3, Python 3.13.5 and Electron 44.10.1. The checkout was
clean, `main` tracked `origin/main`, and a fetch with HTTP redirects disabled
confirmed the expected GitHub repository and matching source before editing.
The update changes this application's documentation and offline review reader.

### Compatibility and local utility

| Check | December 4 result |
|---|---|
| Frontend, `npm test -- --maxWorkers=4` | **1,848 passed, three skipped**, across 225 files; includes the companion web tests |
| Backend, isolated `python -B -m pytest -ra` | Corrected full run: **2,566 passed, three skipped**, 26 warnings |
| Bundled Media Manager, `npm run test:media` | **124 Python and 25 Node tests passed** |
| Installed Python compatibility, `pip check` | Passed; all **196 lock entries** matched installed versions |
| JavaScript version comparison | All **24 direct dependencies** matched the lockfile; no fresh `npm ci` was performed |
| Desktop and hosted phone production builds | Passed in a disposable source checkout using installed dependencies; existing large-chunk, linkedom `eval` and browser-module warnings remain |
| Browser foundation fixture | Passed on Electron 44.10.1, including separate-process profile restoration, authenticated media, secret filtering and private-destination rejection |
| Renderer hardening, automatic masks and Actions canvas | All **18 check groups passed** across the three isolated Chromium fixtures |
| Actual desktop startup with temporary storage | Readiness-aware driver passed: renderer present at `app://local`, six authenticated routes returned 200, an unauthenticated session request returned 403, and the session credential was absent from the document URL |

The frontend skips are the three opt-in Windows Printing3D repair cases.
The backend skips require directory-symlink privileges unavailable to this test
account. Warnings concern existing dependency and lifecycle deprecations.
The initial backend run had 2,565 passes, three skips and one failure. It used a
temporary folder named `backend-logs`; the
logging-default test requires the final component `logs`. The corrected
20-test logging follow-up and then the full suite passed without application
changes. This setup failure is retained here rather than represented as a clean
first run.

The original `scripts/qa-desktop.cjs` attempt wrote `Failed to fetch` and exited
zero because its renderer probe preceded backend readiness. An external driver
then waited for `/health` and asserted every recorded result before passing.
It used the actual desktop entry point and deployed renderer with disposable
data, profile, logs, models and catalogs, a free loopback port, hidden windows,
and model/update network access disabled. It did not perform inference.
Inspecting a result artifact remains necessary; the stock helper is not a
reliable exit-code-only gate. See [development](DEVELOPMENT.md#desktop-startup-smoke-check).

Before the documentation edits, the existing root and deployed renderer build
identities matched the reviewed commit and the recorded source files matched.
Validation builds stayed outside the checkout. The documentation update does
not replace deployed assets or relabel their November 29 build identity.

### Security and privacy findings

- **JavaScript advisories:** installed-tree and lockfile-only `npm audit` both
  reported **zero vulnerabilities** on December 4.
- **Python advisories remain open:** a separate pip-audit tool environment
  scanned the application venv and returned eight rows affecting **two packages**.
  Duplicate feed entries reduce these to **six distinct advisories**. The scan
  could not match CUDA-specific Torch 2.11.0+cu128 and torchvision 0.26.0+cu128
  distributions to PyPI; those packages are not covered by a clean advisory claim.
- **ChromaDB 1.5.9:** four server-side findings remain, with no patched version
  reported by the consulted feed: [collection creation code injection](https://github.com/advisories/GHSA-f4j7-r4q5-qw2c),
  [collection update code injection](https://github.com/advisories/GHSA-36p7-vc44-83pf),
  [RBAC scope checks](https://github.com/advisories/GHSA-xph7-9rjv-w5fr) and
  [cross-tenant authorization](https://github.com/advisories/GHSA-2wm9-hf6c-p5cr).
  The inspected [Knowledge service](../../backend/services/knowledge_base.py)
  uses embedded `PersistentClient` with application-supplied Ollama embeddings,
  not a Chroma HTTP server or caller-selected embedding configuration. That
  narrows the described exposure; it does not clear the package findings.
- **setuptools 81.0.0:** the [macOS source-manifest issue](https://github.com/advisories/GHSA-h35f-9h28-mq5c)
  is fixed in 83.0.0 and the [Windows legacy wheel path escape](https://github.com/advisories/GHSA-xmj3-9gf7-h52w)
  in 84.1.0. The installed Torch metadata requires `setuptools<82`.
  Normal setup uses pip rather than that legacy wheel installer. A compatible
  runtime-stack update needs separate review; no constraint was bypassed.
- **Privacy boundaries:** source inspection and existing tests cover loopback
  admission, launch credentials, token redaction, reviewed tool arguments,
  public-web destination validation and separate phone/browser access controls.
  A pattern scan of **1,876 publishable source/document assets** found one
  reserved example Git email in a QA fixture, reviewed as synthetic. It found
  no real credential match or tracked private-runtime directory. This is a
  bounded scan, not a proof about every secret or historical Git object.
- **Chroma telemetry check:** the installed 1.5.9 Posthog `capture` method is a
  no-op, matching the [versioned upstream source](https://raw.githubusercontent.com/chroma-core/chroma/1.5.9/chromadb/telemetry/product/posthog.py).
  The retained `anonymized_telemetry=True` setting alone is not evidence of a
  telemetry transmission. This source check is not a whole-application egress capture.

### Documentation corrections and remaining acceptance

The offline reader's narrative still described October 23, while later evidence
was only in this record. Its cards also hardcoded a fresh installation and old
media-test totals. The documentation update refreshes the narrative, makes the
cards use the current audit's qualifiers, distinguishes reviewed source from
retained snapshot identity, and documents startup-check limitations and local
versus network behavior. Historical verification entries and approved public
snapshot bytes retain their dates and identities.

Documentation validation passed for **61 Markdown files, 401 local links and
92 relocation entries**. The reader's current qualifiers, source identities,
date-only calendar values and finding filters passed, including a 390-pixel
window without horizontal overflow, console errors or external requests.
All **eight outgoing documentation files** passed the publication privacy
check. The **eight approved public snapshots** remained byte-identical;
historical text remained unchanged. No local build snapshot was added.

No dependency upgrade, application logic change, production-data migration or
deployment is part of this update. Fresh Windows installation, real chat/image/
video/training/voice inference, performance comparisons, physical-phone/VPN use,
native Android checks and audible/controller acceptance were not rerun. Existing
real-workload evidence below keeps its original date. Passing these checks does
not certify every optional integration, device, workload or security boundary.

## November 29 automatic-mask cancellation follow-up

Reproduced two remaining races: a delayed mask response could restore a selection
after the source changed, and request cancellation could close an upload while
the decoder still used it. Source changes now abort detection and reject late
responses; the route uses the existing cancellation-safe decoding helper to keep
the upload open until processing exits, including repeated cancellation.

- Full frontend: **1,848 passed, three existing skips** across 225 files.
- **38 focused backend cases passed** for masks, import processing, generation
  receipts and workflow execution. The new upload-lifetime regression failed
  before the fix and passed afterward.
- Seven automatic-mask Chromium groups passed, including a late response that
  ignores abort. That regression also failed before the fix. Existing Magic Edit
  QA passed all seven synthetic cases and seven check groups.
- The installed U²-Net model's pinned size and SHA-256 passed verification.
  No new real-photo inference or GPU generation was needed for these lifecycle
  fixes; November 28's two-photo observations remain the quality evidence.
- Full desktop renderer compilation passed in an isolated output folder with
  existing dependency/chunk warnings. Production assets and services were not
  rebuilt or restarted. Backend checks retained existing deprecation warnings.

## November 29 generation summary follow-up

Rechecked the previously published generation receipts, hints and movable emoji
controls. Compact Wan 14B summaries now label the submitted steps **per expert**,
matching their expanded receipt. Batch hints explain positive, negative and zero
increments instead of implying every sequence increases its settings.

- Eight receipt/hint and emoji-position tests passed.
- All 11 isolated Chromium settings-experience groups passed again, including
  immutable receipts, real batch values, hint dismissal, emoji movement/collapse,
  caret preservation, stored placement and narrow layouts.
- No live services, deployed assets or private generation records were changed.

## November 28 source readability and navigation

Added a source guide following startup, chat, model/tool calls, image tasks,
workflows/scenes, phone jobs and arcade execution through their actual owners.
Boundary comments/docstrings identify admission, persistence, review and cleanup.
Arcade internals now name playback/cartridge epochs and worker requests directly;
public APIs, tool IDs, saved schemas and behavior remain unchanged.

Executable-AST comparison verified seven Python files changed only in docstrings
and five JavaScript files changed only in comments or reviewed internal names.
All **86 focused emulator/lifecycle cases** and seven real-worker Chromium groups
passed again. Documentation links and anchors passed. No new GPU benchmark or
live desktop activation was needed for this readability change.

## November 28 Atari 2600 arcade

Break Room now loads a local cartridge into an isolated emulator worker with
two-player input, three per-cartridge save slots, explicit resume and shared-mixer
audio. The pinned MIT source has 33 verified provenance hashes; no game ROMs,
network loader, upstream UI or new runtime package dependencies were bundled.
The emulator license is included in the built interface and source publisher.

- Full frontend: **1,838 passed, three skipped** across 224 files, including
  **77 retained upstream emulator cases** and nine integration/lifecycle cases.
  Save restoration checks CPU, RAM, timing and partial-frame pixels, and rejects
  malformed, wrong-cartridge or incompatible records before mutation.
- **65 backend build-identity, source-publication and documentation cases passed**.
  TypeScript and license files are now included in source capture/publication.
- Seven isolated Chromium groups passed: actual emulation/rendering, keyboard
  and simulated gamepads, IndexedDB restart/restore, manual resume after blur,
  hidden-document/workspace/collapse events, real audio-worklet shutdown, narrow
  layout and no external requests. The cartridge is an original synthetic test.
- Full renderer build passed into a separate folder with its worker and MIT
  license present. Existing dependency/chunk warnings remain. The emulator
  worker is **53,321 bytes** minified; the lazy interface is about **15.7 KB**.
- A warm local DreamShaper XL benchmark at 512×512, 24 steps and fixed seed used
  three paused and three playing samples in balanced order after warmup.
  Median generation time was **5.3223 s paused / 5.4275 s playing (+1.98%)**;
  every output had identical pixels. Median/p95 emulator worker tick times were
  **0.8/1.1 ms**, with no continuous paused ticks. GPU leases were released.
  This small run used a synthetic cartridge, muted audio and CPU canvas rendering;
  it does not establish impact on other games, AI models or workloads.
- Physical controllers, audible hardware output and commercial-cartridge
  compatibility were not tested. The live desktop and deployed build were not
  replaced or restarted.

## November 28 automatic subject and background masks

Magic Edit can create a reviewed local U²-Net mask, correct it with add/remove
brush strokes, invert or soften it, and use it for both inpainting and final
compositing. Source changes clear stale masks; empty selections cannot start a
workflow. Mask requests use two CPU threads, one session at a time, and no GPU.
The pinned model is explicitly installed and hash-checked before loading.

- Full frontend suite: **1,752 passed, 3 skipped** across 221 files.
- **93 backend cases passed** across automatic masks, workflow contracts,
  adapters and execution, including invalid images/results, contention,
  transient storage, no-store responses and CPU configuration.
- Six new hidden Chromium check groups passed, including real mask pixels,
  add/remove, undo/invert/softness, workflow submission, exact outside-pixel
  preservation, source replacement and request cancellation.
- Existing Magic Edit regression passed **7 synthetic cases and 7 check groups**
  through the actual editor, isolated workflow API, preview, acceptance/export
  and narrow layout. No generation ran against the production backend.
- Real U²-Net inference on the two explicitly supplied owner photos took
  **1.368 s and 1.170 s**, including model integrity checks/session construction.
  Both selected the main person and held phone. The first omitted parts of the
  ears; manual correction remains necessary. This is a two-photo check, not a
  general segmentation quality benchmark. Private images and masks remain
  outside the repository.
- Documentation validation: 58 Markdown files, 306 local links and 92 relocation
  entries passed. The running desktop was not restarted or replaced.

## November 28 generation receipts, hints and emoji controls

Images, batch members, Qwen/Wan jobs, phone jobs and workflow runs show saved
settings independently of editable controls. Compact receipts contain approved
model/numeric fields and omit prompts, output paths and reference identities.
Stopped/failed batch receipts survive reconnects. Old missing values remain
unrecorded. Workflow recipes retain shared sampling values and stage seed offsets;
video duration is explicitly a frames/FPS calculation, not measured playback.

- Full frontend: **1,752 passed, three skipped** across 221 files.
- **157 affected backend cases passed** across image tasks, workflow execution,
  receipt contracts and the Companion backend. Three extended phone batch/media
  cases passed again with explicit receipt/privacy assertions.
- **11 isolated Chromium check groups passed** for immutable receipts, actual
  batch increment values, keyboard/tap hints, Escape within a parent dialog,
  emoji pointer/keyboard movement, collapse, text selection, insertion, saved
  placement and resize. Visual inspection caught and corrected narrow emoji-grid
  overflow and scrollbar overlap. Rapid reopen retains the new dialog when an
  earlier close event arrives. Offscreen screenshot checks dispatch focus events
  because that renderer has no operating-system focus message.
- Existing Qwen/Wan Chromium (10 groups), scenes (six groups), advanced workflows
  and full Companion HTTPS/update checks passed. Video decoding/download remains
  a synthetic fixture; no new GPU generation was used for this UI change.
- Documentation links/anchors passed. The live desktop, deployed assets,
  private job data and running services were not restarted or replaced.

Emoji storage contains only coordinates and collapsed state. The text selection
stays in memory; stale or unavailable fields reject insertion. The launcher in
the chat composer retains its existing position.

## November 28 model settings guides

Shared contextual guides expose 27 reviewed model entries and 63 starting recipes.
Preview is read-only; explicit Apply changes only listed controls supported by
the receiving workspace. Chat application is atomic and tied to the selected
installed model version. Current limits bound presets; prompts, input files,
model selection and queued jobs are preserved except an explicitly listed blank
negative prompt. Settings also provides a read-only guide library.

- Full frontend: **1,744 passed, three skipped** across 219 files.
- **Nine isolated Chromium groups passed** in `scripts/qa-model-guidance.cjs`,
  including desktop/390-pixel layouts, preview versus application, actual image
  and Qwen/Wan controls, immutable prompts and absence of generation requests.
- Scene Chromium checks passed application of reference-preserving settings
  before generation, alongside the existing six scene check groups.
- Advanced-workflow Chromium checks also passed the saved payload: shared
  steps/guidance update `prompt_settings`, while influence/strength remain on the
  chosen stage. The guide states this shared scope before Apply.
- Companion HTTPS Chromium checks passed per-model guide preview/application,
  Qwen's explicit blank negative prompt, retained profiles, generated WebM
  decoding/download, updates, drafts and pairing privacy.
- The current nine chat model digests match the guide's reviewed identities;
  installed image aliases and pinned Qwen/Wan schedules were checked. Qwen
  sampling guidance was compared with the current primary model cards. Local
  context/size budgets remain suggestions, not measured optimal settings.
- Hosted-update fingerprints include the shared JSON catalog. Documentation
  links and anchors passed. Builds and browser profiles were isolated; no live
  desktop restart, deployed asset replacement or physical-device check occurred.

This did not benchmark all recipes or establish identity/quality guarantees.
The separate own-photo scene measurement below covers only its stated inputs.

## November 28 reference-conditioned scenes

Iterative scenes can explicitly apply uploaded or Face Bank reference images to
every frame through local IP-Adapter Plus. The first reference is the initial
source when no separate source is chosen. Missing inputs/providers block the run.
Existing scenes keep source/text behavior until enabled. Long reference prompts
use up to four CLIP chunks, and transient prompt encoders are released with the
conditioning pipeline. Continuations advance the actual sampled seed by default;
fixed-seed comparisons remain available, and restore uses the recorded seed.

- Frontend: **1,724 passed, three skipped** across 216 files. A renderer check
  exposed recursive toolbar resize writes; animation-frame scheduling fixes it.
- Scene/workflow backend coverage passed across seven affected suites, including
  owned references, three-frame lineage, branching, seed wraparound, post-run seed
  policy changes, legacy scenes, unavailable providers, prompt limits and cleanup.
- **Six isolated Chromium check groups passed** in
  `scripts/qa-scene-continuity.cjs`, including uploads, current revisions,
  edits-before-generation, settings reload and 430-pixel layout.
- Real RTX 3070 acceptance used two explicitly supplied adult portrait photos,
  local DreamShaper XL 1.0 and IP-Adapter Plus: three 512×512 frames, 24 configured
  steps, strength 0.25, guidance 5, reference influence 0.55, two prompt chunks,
  seeds 424242–424244. Each frame completed in about 20.3 seconds. Both original
  references were recorded on every run; source files remained byte-identical.
- A controlled repeated-seed sequence developed severe texture artifacts.
  Repeating its first-frame inputs twice reproduced the same output hash;
  advancing only the continuation seed removed the severe artifacts in the
  comparison. This supports the new default for this tested case, not a guarantee
  across models or scenes. Visual review found coherent clothing/room framing and
  a developing smile, with residual phone, hair and background detail drift.
- Personal photos and results remain outside Git. One supplied file had HEIF
  content despite a JPEG filename; acceptance decoded a separate PNG copy using
  the installed decoder. This does not add HEIF uploads to the application.
- Validation used independent data and temporary builds. It did not restart or
  activate changes in the already running application.

## November 28 contextual media navigation

Generate viewers browse the current batch (including results arriving while open)
or generation history. Qwen and Wan history opens separate image/video groups;
chat previews browse their conversation. Image Editor carries viewer groups and
keeps independent in-memory recipes and undo/redo history. Media Manager videos
and captures retain their filtered order beyond the current page. Switching and
closing release the previous video stream, and fullscreen navigation retains its
surface. Input/slider/video arrow keys retain their normal behavior.

- Frontend: **1,723 passed, three skipped** across 216 files.
- Media Manager: **124 Python tests and 25 JavaScript tests passed**. The static
  module-serving regression caught a missing navigation module route, now fixed.
- **Six isolated Chromium check groups passed** in
  `scripts/qa-media-navigation.cjs`; its build/profile contain only synthetic
  inputs and do not replace deployed assets or read live library content.
- This checkpoint does not establish real GPU quality or persistent editor
  projects across application restarts.

## November 13 live Gallery and Qwen history

Gallery now observes chat images whenever visible, including both Generate and
Chat side panes. Completion and library changes invalidate a serial observer;
older in-flight responses cannot overwrite the refreshed list. Disconnections
retain existing images and retry. Collection navigation lives in the Gallery
header at wide and narrow sizes; its portal has a separate content host so pin
headings and drafts survive navigation.

Completed Qwen stills are imported through the ordinary image library, with
original seeds and stable model/job provenance. Historical jobs beyond the latest
100 entries are included. Imports and retained receipts are saved atomically;
repeated requests, identical outputs, deletion during inspection and backend
restart do not duplicate or resurrect copies. Failed writes preserve originals
and can retry. Videos and unfinished runs are excluded. Locking a copy also
blocks its source preview/download; restoring makes it available again.

- Frontend: **1,722 passed, three skipped** across 216 files.
- Affected backend suites: **167 passed**, three existing dependency/lifecycle
  warnings. Coverage includes media generation, import recovery, collection
  actions/privacy, stitching, visual review and workflow exports, using isolated
  data/log/model/catalog paths.
- `node scripts/qa-gallery-live.cjs`: **five check groups passed** in isolated
  production Chromium, including completion beside Generate and Chat, Qwen
  completion while Generate is hidden, collection/folder selection, recovery,
  430px layout, pin persistence and unchanged generation drafts. Renderer
  compilation passed; screenshots were inspected.

These checks use synthetic jobs and image files. No real GPU generation, live
library migration or phone acceptance was run. Deployed assets and the running
application were left for the separately coordinated build/restart window.

## November 13 hardening and streamlining

Replaced PyPDF2 with pypdf 7.1.0 in chat/Knowledge and Folder Review. A real PDF
content stream ending in a comment without a newline now finishes and preserves
its text, verified in a subprocess with a ten-second deadline. Installed
dependencies and recorded requirements were updated together; the superseded
parser was removed. Setup now removes it from existing environments too.

Unvisited workspaces defer mounting; visited workspaces retain drafts and job
owners. Twenty streamed updates left an earlier message's Markdown untouched,
while its checklist editing and pinning still worked. Chat/model settings,
independent panes and reload persistence passed the existing profile walkthrough.
Synthetic generation continued while hidden and appeared with the same prompt
and progress when pinned beside chat. Slow Face/LoRA requests never overlapped;
completion refreshed dataset/history/adapter views and stopped their observers.

Local Ollama requests share bounded backend-owned transports with independent
request cookies/timeouts and no inherited environment proxies. A loopback HTTP
server verified connection reuse, cookie isolation and shutdown. Imports reuse
spooled files, bound simultaneous decoders, and retain file ownership through
cancellation. PDFium rendering and DOCX chat/editor imports accepted disk-backed
streams. Large owner-selected WebP files retain the existing pixel-count policy
using a local decoder subclass; generic Pillow guards remain unchanged. Animated
frames, metadata and corrupt-file rejection are regression-tested.

- Frontend: **1,717 passed, three skipped** across 215 files.
- Full backend: **2,495 passed, five skipped**, 26 dependency/lifecycle warnings.
  Two Java-tooling tests lacked `javac`; three tests lacked Windows directory
  symlink permissions. Tests used isolated data, logs, model and catalog paths.
- Bundled Media Manager: **23 passed**.
- Desktop and hosted mobile production compilation passed in isolated output
  folders. Existing large-chunk, dependency `eval` and browser-module warnings
  remain; these builds did not replace deployed assets or build identity.
- Isolated production Chromium: **ten check groups passed** across hardening and
  model-profile walkthroughs; these use synthetic APIs, jobs and models.
- Python dependency compatibility: `pip check` passed.
- All **196 locked packages** matched the installed versions; Torch, torchvision,
  Diffusers, Transformers, datasets, Accelerate, Chroma and pypdf imports passed.
- JavaScript advisory scan: zero reported vulnerabilities.
- Documentation links and PowerShell setup syntax passed.

Python advisory findings fell from 26 packages to **two packages**, with six
distinct remaining advisories (the feed emits eight rows because of aliases):

- **ChromaDB 1.5.9:** the feed reports no patched version for server
  [collection creation code injection](https://github.com/advisories/GHSA-f4j7-r4q5-qw2c),
  [collection update code injection](https://github.com/advisories/GHSA-36p7-vc44-83pf),
  [RBAC scope checks](https://github.com/advisories/GHSA-xph7-9rjv-w5fr) and
  [cross-tenant authorization](https://github.com/advisories/GHSA-2wm9-hf6c-p5cr).
  This application uses embedded `PersistentClient`, supplies Ollama embeddings,
  and does not expose Chroma's HTTP server or accept remote embedding configurations.
  That reduces the described exposure; it does not make the package audit clean.
- **setuptools 81.0.0:** the installed Torch wheel requires setuptools below 82.
  The remaining [macOS source-manifest issue](https://github.com/advisories/GHSA-h35f-9h28-mq5c)
  is fixed in 83, and [Windows legacy wheel installation path escape](https://github.com/advisories/GHSA-xmj3-9gf7-h52w)
  in 84.1. Normal setup uses pip, not the affected legacy wheel installer. Keep
  untrusted legacy builds out of this application venv; upgrading Torch is a
  separate compatibility change, not silently forced by this pass.

The audit could not match CUDA-specific Torch/torchvision distributions to PyPI;
those versions and the transformer stack were retained. No new real-model GPU
generation, physical-phone acceptance, native Android build or fresh full-environment
installation was performed. No live backend restart or deployed-asset replacement
was performed by this pass. These are source and isolated-environment checks.

## November 12 media progress and runtime status

Live inspection found the runtime bubble reporting idle while a Wan 14B worker
was still active. Its local log showed memory offloading and later generation
steps; the media panel had no progress bar or remaining-time display. The runtime
bubble now follows the shared queue, and media progress distinguishes preparation,
both video experts, decoding, saving, stopping and unavailable observations.
Media job polling is independent of model inventory and resumes on tab return,
focus and reconnection. Runtime-reset receipts include media requests stopped.

- Frontend suite: **1,715 passed, three skipped** across 215 files.
- Focused backend media, queue, GPU coordination, status and hardware telemetry:
  **97 passed**, with four existing FastAPI lifecycle deprecation warnings.
- Hidden Chromium: ten check groups passed, including uploads/submission,
  cancellation, progress/ETA, tab return, model-inventory failure, interrupted
  progress/recovery, terminal idle status and a 430-pixel layout.
- The parser was replayed against private local Qwen, Wan 5B and two-expert Wan
  14B logs. A subprocess test verified live step reporting before process exit
  and cancellation without prematurely releasing the GPU reservation.
- Desktop production compilation passed in an isolated output folder. Existing
  bundle-size, dependency eval and browser-module warnings remain. The running
  video was preserved; the updated backend was not restarted or tested with a
  newly submitted real-model generation during this change. The full backend,
  bundled Media Manager and physical companion checks were not run.

Generation ETA covers measured generation steps; decoding and saving add time.
Preparation has no numeric estimate until matching history or measured steps
are available. Hardware load does not imply a job-completion percentage.

## November 10 real Qwen and Wan generation

After the image queue finished, the desktop was fully restarted with the
separate media-model directory. Real local inference exposed two issues that
synthetic tests had not detected: Wan 14B's high-noise checkpoint names failed
metadata validation, and Wan 5B's previous text-to-video recipe produced
corrupted imagery despite a successful process exit and decodable video.

The installer now prepares a pinned, byte-preserving tensor-payload copy for
the high-noise expert, while retaining the original download. The copy changes
only SafeTensors header names; the original and prepared hashes are checked.
Defender found no threats in the prepared checkpoint. Wan 5B now defaults to
832 × 480, 50 steps, simple scheduling and flow shift 5; the form and backend
accept the required 16-pixel alignment. Generation defaults can change without
weakening checks on publisher/revision/file/hash identities.

- RTX 3070 (8 GiB): Qwen Turbo generated a coherent 512 × 512 image with its
  fixed eight-step schedule. Wan 5B generated coherent text-to-video and
  image-to-video clips. Wan 14B animated the generated reference at 256 × 256,
  eight steps per expert. Each video contained 17 decodable, distinct frames.
- Outputs were inspected visually as well as decoded. The PNG contained no
  metadata fields; the WebM files retained only the runtime encoder identifier,
  without embedded prompts or settings. Private recipes and logs remain local.
- **34 focused backend tests passed**, including prepared-file provenance,
  unsafe headers, payload preservation, corrupted copies, weight revision
  changes, the new video recipe, and 480-pixel alignment.
- The isolated desktop/narrow UI walkthrough passed five check groups, including
  submission of the 832 × 480, 50-step text-only defaults and valid form controls.
- The desktop production build and documentation-link check passed. Existing
  large-bundle warnings remain. Full frontend/backend suites were not rerun for
  this focused follow-up.
- Coverage is limited to short synthetic sailboat examples. Qwen reference
  editing, long clips, maximum sizes and broad prompt quality were not tested.
  Failed diagnostic jobs remain in local history; they were not relabeled as
  successful. Generated media, model files and private logs are not published.

## November 10 Qwen Turbo installation and media-model storage

The unavailable Qwen Uncensored publisher revision is replaced by a separately
identified, pinned Qwen Image 2.1 Turbo Q4 distribution from the same publisher.
Its eight-step sigma preset and guidance-1 default match the publisher's recipe.
`LAW_MEDIA_MODELS_DIR` now relocates Qwen/Wan weights and their native runtime
independently of other models. Reset, media-library and export boundaries protect
this additional model directory. New exports omit embedded generation metadata;
local history and logs still retain prompts. Public model downloads omit account
tokens and default to disabled Hub telemetry.

- **119 focused backend tests passed** covering the provider, installer options,
  configuration, reset, storage libraries and review/export destinations.
- **1,704 frontend tests passed, 3 existing skips** across 214 files.
- The isolated generation UI walkthrough passed reference submission, Turbo's
  fixed eight-step/guidance-1 defaults, cancellation, Wan controls and narrow layout.
- Publisher revision/file hashes were checked against Hugging Face metadata;
  runtime archive hashes matched the maintainer's GitHub release metadata.
  The pinned runtime source includes fixes for its six published security
  advisories. Defender reported no threats in the downloaded runtime archives
  and extracted files. The release binaries are unsigned; hash provenance and
  antivirus checks do not constitute a reproducible build or a safety guarantee.
- Model scan coverage differs by file and scanner. GGUF/SafeTensors avoid loading
  repository Python code, but native parsers and model behavior retain residual
  risk. Local installation receipts and detailed scan evidence remain private.
- Existing FastAPI lifecycle deprecation warnings remain. These automated checks
  do not establish real GPU generation quality, latency or maximum-size support.

## November 6 Magic Edit integration and modest photo acceptance

Image Editor's Magic Edit now routes refinement, Canny ControlNet, pooled
IP-Adapter references, outpainting and trained enlargement through the workflow
providers. Defaults are 20% source strength, 50% result blending, restrained
conditioning, 32 working-pixel borders and 2x enlargement. Outpainting restores
the full-size original inside its enlarged output; upscaling keeps its new size.

- **1,704 frontend tests passed, 3 existing skips** across 214 files.
- **106 focused backend tests passed** for workflows, execution and adapters;
  existing FastAPI lifecycle deprecation warnings remain.
- The full Image Editor walkthrough passed **15 check groups**, including
  duplicate-photo reference roles, reference correction, masks, Stop, explicit
  acceptance, exports, native pixels and existing manual editing controls.
- The isolated Magic Edit walkthrough passed **7 synthetic cases and 7 check
  groups**, including defaults in every mode, reference removal, model refresh,
  mask undo/clear, guidance, compare/accept/export/discard and narrow layout.
- **14 real local image cases passed** through the actual Magic Edit controls:
  refinement, painted inpainting, source-edge ControlNet, uploaded-map ControlNet,
  two-reference conditioning, outpainting and trained 2x enlargement on each of
  two private photos. DreamShaper XL and Qwen 3.5 9B were used. Raw workflow
  results, final blended candidates and accepted exports were retained privately.
- Original hashes matched; every accepted PNG matched its candidate pixels.
  Outpaint interiors matched the full-size source exactly. Painted surroundings
  stayed unchanged. Whole-image diffusion candidates averaged 3.42–3.77 RGB
  levels of change out of 255; this measures restraint, not likeness accuracy.
- Visual review found modest overall edits and sharpening. Small generated
  borders can still invent framing and show seams. The first custom vision
  selection timed out; the tested installed Qwen 3.5 9B is now preferred, while
  explicit selections survive refresh. Duplicate-photo roles are combined.
- The live desktop UI check was stopped with Escape. No further computer control
  or app restart followed; isolated acceptance continued. Restart is needed to
  load the rebuilt renderer. CPU upscaling, maximum-size stress, eight-reference
  inference and real 3x/4x examples were not exercised in this acceptance batch.

No private photos, generated media, model weights or runtime data are published.
See [Image Editor](../images/IMAGE_EDITOR.md#magic-edit) for use and boundaries.

## November 6 local conditioning, outpainting and trained upscaling

Image Workflows now executes optional SDXL Canny ControlNet, pooled IP-Adapter Plus
references, source-preserving outpainting and tiled Real-ESRGAN reconstruction.
Pinned model installation is explicit; normal discovery and inference are offline.
Private sample photos, model files, output images and run receipts stay outside Git.

- The frontend suite passed **1,697 tests, 3 existing skips** across 214 files.
- **216 focused backend tests passed**, covering workflow execution, exports,
  deletion, ownership/session guards, the shared queue, cancellation and model
  cleanup. Seven additional installer checks passed for resumed/restarted downloads,
  hashes, invalid responses, size bounds and preservation of existing files; the
  final advanced-adapter test file passed all 21 checks. Dependency deprecation
  warnings remain. This was not a new full-backend certification.
- The isolated Chromium walkthrough passed five control/layout groups, including
  submitted settings, both references, provider choice and a 430-pixel layout.
  Desktop and narrow screenshots were inspected.
- Nine selected real-GPU cases completed through the normal workflow runner on
  an RTX 3070 with 8 GiB VRAM: two Canny, two outpaint, two trained 2x upscale,
  and three fixed-seed reference comparisons (both/first/second). Additional
  checkpoint and strength comparisons were retained privately. SDXL examples
  use working copies at up to 512 pixels; upscaling uses the full-size originals.
- Original-file hashes were unchanged. Outpainted fitted interiors matched
  pixel-for-pixel. Neural upscales differed from Lanczos at the expected sizes.
  Every selected run released its GPU lease. All selected references entered the
  adapter; same-seed comparisons produced different outputs.
- Visual review found useful structural guidance and sharpening, but also changed
  facial/phone details, invented border objects and seams. Pooled reference
  conditioning is not FaceID or an exact identity/clothing guarantee. These samples
  establish execution and illustrate limits; they are not a quality benchmark.

See [Image Workflows](../images/IMAGE_WORKFLOWS.md) for installation, controls and
the private acceptance helper. Depth/pose models, automatic subject masks and
trained relighting remain outside this implementation.

## November 2 local Qwen/Wan generation and main synchronization

Added Generate's **Qwen images & Wan video** workspace, a pinned Windows CUDA
runtime/model installer, authenticated job/history/output routes and shared GPU
queue admission. Ordered Qwen references, Wan frame settings, progress, Stop,
PNG/WebM downloads and restart interruption reporting use private local storage.
Jobs and outputs belong to the **App media and documents** reset section.

Runtime readiness checks the completed receipt and all recorded file sizes.
Installer writes are atomic and recover interrupted pending files without replacing
different installed files. Regression checks cover incomplete installations,
malformed history, session protection, reference access, bounded logs, silent-load
cancellation and cancellation arriving just as the provider finishes. Missing video
decoder support is rejected before generation begins.

The existing local generation work was preserved outside the checkout and in
retained local Git recovery records before fast-forwarding main through `1602ed0`.
Reapplying it retained the incoming reset, durable-memory and model-profile work;
only intended source and documentation are included in publication.

- Before synchronization, the full backend suite passed **2,428 tests, 3 skips**
  with 26 deprecation warnings and temporary data/model/log/catalog directories.
- After synchronization, **235 focused backend tests passed**, including the final
  25 generation tests plus reset, memory, profiles, context budgeting, chat runtime,
  thinking, queue, tools, authentication, API smoke and system status. Four existing
  FastAPI lifecycle warnings remain; no skips in this focused run.
- The integrated frontend suite passed **1,697 tests, 3 skips** across 214 files.
- Isolated Chromium passed four generation checks, five model-profile walkthrough
  groups and eight durable-memory walkthrough groups. Generation desktop/narrow
  screenshots were inspected. Synthetic jobs never accessed live app data or GPUs.
- Media Manager passed **109 Python tests with 3 skips**, plus **23 JavaScript tests**.
- Desktop and phone production builds passed in temporary output folders. Existing
  large-chunk, linkedom eval and manifold externalization warnings remain. Deployed
  assets and their prior build identity were preserved; no app restart was performed.
  Documentation links and the source publication/privacy scan passed.
- The installed pinned runtime's command help was inspected. Local installation
  receipts report Qwen and Wan 5B available; Wan 14B is not installed on this PC.
  No new real-GPU generation, performance/quality evaluation, fresh installation,
  native Android checks or physical-phone acceptance was performed.

## November 1 per-model chat profiles and context status

Desktop Chat A and Chat B now persist generation profiles by installed model name
and digest. Model/session switches apply that model's context, supported thinking
mode, output and sampling settings. Metadata ceilings are separate from conservative
starting windows; explicit requests may exceed the host default within model and
recent provider limits. Replacing weights starts a fresh profile.

The always-visible text distinguishes next-request budgets, advertised capabilities,
installed file size and matching-model receipts. Receipts identify provider versus
estimated counts, submitted context, generation speed, trimming and thinking emitted
despite an Off request. Tool speed describes the final inference round. These values
do not certify model quality or a sustainable maximum context on particular hardware.

Frontend and backend reserve output plus safety once. The backend budgets assembled
memory, retrieval and tool content and shortens optional context only under pressure.
Automatic rolling compaction starts near 90% of usable estimated input; a larger
profile can include original earlier turns again when they fit, retaining the summary.

- Frontend: **1,697 passed, 3 skips** across 214 files with four workers. Updated
  the old assertion that expected fixed reserves to consume a tiny context entirely.
- Backend, including companion regressions: **2,422 passed, 3 skips** with temporary
  data/model/log/catalog directories. There were 26 dependency/lifecycle deprecation
  warnings. Targeted tests also cover metadata defaults, thinking aliases, explicit
  request settings, provider clamping notices and pressure-only retrieval trimming.
- `node scripts/qa-model-profiles.cjs`: five full-renderer walkthrough groups passed
  with synthetic models and isolated browser storage. Checked submitted settings,
  visible receipts, two independent panes, reload persistence and narrow layouts.
  Desktop and narrow screenshots were inspected.
- Documentation links passed. These checks do not include new real-GPU throughput
  or long-context stress benchmarks, fresh-install acceptance or physical-phone UI
  acceptance. Older clients omitting profiles retain the backend default behavior.

## November 1 durable memory workspace

Added **Workspace → Memory** and direct Chat options/settings links. The library
supports search, category/status filters, priority and edit-time sorting, pages,
editable text/custom categories/priorities, pause/resume, confirmed deletion and
filtered JSON export. Candidate badges explain the current ordinary-chat
shortlist without claiming a model used every entry. Existing chat and project
associations are preserved and displayed.

The database upgrade adds active/version fields while retaining existing data.
Paused entries are excluded from memory selection. Updates/deletes require the
reviewed version and user ownership; stale actions return a conflict. Normal app
authentication covers the endpoints. No automatic extraction or model invocation
was added. Help, Info Center, University, Functions and captures include Memory.

- Frontend suite with four workers: **1,690 passed, 3 existing skips** across 213
  files. An additional older-backend compatibility case brought the focused
  Memory suite to **5 passed**. The initial unrestricted run hit four unrelated
  I/O timeouts; the four-worker run passed those tests without changing them.
- **51 distinct focused backend tests passed**, covering memory migration and
  CRUD/ownership/versioning, paused selection, project selection, transcript
  preservation, authentication, chat context/influences, session revisions and
  tool registry. Four existing FastAPI lifecycle deprecation warnings remain.
- `node scripts/qa-durable-memory.cjs` passed eight walkthrough groups using the
  full renderer, synthetic API and disposable profile. Covered navigation,
  pagination, edit focus, custom categories, priorities, pause/resume, draft
  preservation, failure/conflict recovery, cancel/confirm deletion, filtered
  export and narrow windows/panes. Desktop and narrow captures were inspected.
- No live memory content was read or changed for testing. Full backend-suite,
  real model inference and physical-phone acceptance were not rerun.

## November 1 button-only reset confirmation

Removed the typed RESET field reintroduced with selective sanitization. Review
the selected scope, then click **Permanently sanitize selected data**; interrupted
resets use **Retry reset**. Updated Dashboard help and the storage/reset guide.
The desktop review ticket, section validation and recovery scope lock remain.

- Dashboard, desktop maintenance, workspace help and Info Center: **95 passed**.
- Backend maintenance, section reset and Image Manager retention: **53 passed**
  with temporary data, model, log and catalog locations. No skips in these runs.
- `scripts/qa-reset-controls.cjs` passed 14 checks in isolated Chromium, including
  confirmation without typing, no deletion on review/cancel/scope changes,
  empty-selection blocking, exact selected scope, both recovery paths and narrow
  layout. The narrow reset screenshot was inspected.
- UI requests were synthetic; no live app data was reset. Full-suite, GPU and
  physical-phone acceptance were outside this UI correction.

## October 31 Reverse Engineer installations and beginner guides

Reduced the catalog to five free tools with distinct primary jobs: Ghidra,
dnSpyEx, JADX, x64dbg and Frida. Added a task selector, examples, file types,
first steps and launch explanations. A trusted desktop read checks local
installation receipts and registered launchers; custom selections override
installed defaults. Retired catalog choices no longer invalidate retained links.

- Full frontend suite: **1,684 passed, 3 existing skips across 212 files**.
- Backend tool registry: **10 passed**, with four existing FastAPI lifecycle
  deprecation warnings. Desktop and mobile production builds passed with the
  existing large-chunk, linkedom eval and manifold externalization warnings.
- Updated `node scripts/qa-reverse-engineer.cjs` passed with a disposable profile:
  five cards, task selection/expanded guidance, default detection, missing-file
  recheck before launch, custom override/reset, filters, persistence, browser
  fallback, storage errors and 420 px layout. Desktop/guided captures inspected.
- Locally installed Ghidra 12.2 with private Temurin JDK 25.0.5, dnSpyEx 6.6.0,
  JADX 1.5.6 with its bundled JRE, and x64dbg snapshot 2026.05.27. All five
  downloaded archives (including the JDK) matched their published SHA-256 values.
  Installed Frida 17.25.0 / frida-tools 14.11.0 in an isolated Python environment.
  Installers, runtimes, shortcuts, receipts and backups remain outside Git.
- The registered launch path opened the four graphical tools and Frida's
  prepared terminal. Observed Ghidra's project manager, dnSpyEx's browser,
  JADX's start page, and x64dbg after architecture selection. Frida attached
  to an isolated test subprocess and executed a small architecture query.
- A fresh desktop launch displayed all five installed versions and enabled their
  launch buttons. The previously running app did not resolve its profile junction
  to the installation receipt; a full close and fresh launch resolved the lookup.
  Documentation validation: **58 Markdown files, 293 local links, 92 relocation
  entries; zero errors**.
- These checks do not establish decompilation accuracy for arbitrary files,
  every debugger feature, Unity support or mobile tracing/device readiness.

## October 31 image model installation

Added an explicit, revision-pinned installer and a source-linked catalog for
DreamShaper XL 1.0, Animagine XL 4.0, Illustrious XL Improved Uncensored v3 and
the previously documented Verboa Image 1.0 NF4. Weights, manifests, download
caches and generated checks remain local and excluded from Git. Existing setup
still does not download image models automatically.

- Installer boundary/integrity tests: **12 passed**. Coverage includes FP16
  selection, omitted alternate weight formats, path traversal, missing pipeline
  indexes, size/hash mismatches, existing-folder preservation and required
  default weight filenames, continuing after failures and suppressing remote
  response details that might contain signed URLs.
- Existing reference, ERNIE and workflow tests: **53 passed**, with existing
  FastAPI lifecycle deprecation warnings. `pip check` passed.
- DreamShaper, Animagine and Illustrious completed real **512 × 512** generation
  and **25% reference variation** checks, seed 123 and 12 scheduled steps. All
  six outputs were opened and visually inspected. The application service used
  offline local weights and temporary data/catalog/log locations. Seed metadata,
  dimensions, nonblank pixels and GPU-lease release were checked. These small
  smoke checks do not certify maximum resolutions or overall image quality.
- The installed SDXL files were checked against published LFS hashes. Re-running
  the checked-in installer verified existing files without replacing them.
- Documentation check: **58 Markdown files, 294 local links, 92 relocation
  entries; zero errors**. No frontend/build changes or dependency upgrades.
- Verboa was downloaded after approved Hugging Face authentication, with file
  sizes and LFS hashes verified. Discovery and offline tokenizer checks passed.
  Installed the existing optional profile's `bitsandbytes==0.50.2`; a real NF4
  CUDA kernel check and a subsequent `pip check` passed. No existing package
  versions were upgraded. Full Verboa generation was not tested with the limited
  free system RAM. Its performance fixture requires 16 GiB of available RAM;
  installation and component checks do not certify that benchmark.

## October 31 Phone workspace, phase 2

Added **Workspace → Phone** with passive KDE Connect and scrcpy file discovery,
native folder selection/reset and official setup guides. Existing Companion
controls are reused in Phone and remain on Dashboard. Navigation, pins,
Functions, captures, Info Center, the supervised-workflow lesson and the UI-only
tool catalog include Phone. The old Linked applications phone tab links here.

- Full frontend suite: **1,680 passed, 3 existing skips across 211 files**.
- Companion backend/publication, tool registry and session guards: **142 passed**,
  with four existing FastAPI lifecycle deprecation warnings.
- `node mobile-companion/scripts/qa-phone-workspace.cjs` passed with synthetic
  APIs and a disposable Chromium profile. Checks cover navigation, browser
  fallback, refresh, picker cancellation, duplicate-click protection, reset,
  error recovery, setup sections, existing Companion form retention, Dashboard
  controls, official links and 420 px layout. Desktop and narrow captures were
  visually inspected. No test invoked a live phone action.
- Native discovery tests cover nested/versioned releases, incomplete/zero-byte
  files, standard and PATH installs, persistence, moved selections, cancellation,
  invalid/network paths, corrupt settings and trusted IPC boundaries. A separate
  read-only check on this Windows installation found both tools' core files.
- Documentation validation: **58 Markdown files, 293 local links, 92 relocation
  entries; zero errors**. Desktop and mobile production builds passed in a
  temporary source checkout with the existing dependencies and Python runtime.
  Existing large-chunk, linkedom eval and manifold browser-externalization
  warnings remain. The initial isolated build needed Git metadata for source
  capture; it passed after adding local history to that temporary checkout.
- No tool execution, phone pairing, SMS, file transfers, notification testing,
  screen session, native APK build or physical-device acceptance was performed.
  Installation discovery does not verify versions, signatures or all runtime
  dependencies. Live app data, pairings and deployed builds were not replaced,
  and the running app was not restarted; activation requires a normal rebuild
  and restart. No new dependencies were added.

## October 31 Reverse Engineer workspace

Added the main-bar **Reverse Engineer** tool hub with Ghidra, IDA / IDA Pro,
Binary Ninja, Cutter, radare2, x64dbg, ILSpy, dnSpyEx, JADX and Frida. The workspace
uses the existing picker-backed desktop program registry for explicit launches.
Help, Info Center, the University lesson, Functions, side panes, captures and
the discovery-only tool catalog include the new destination.

- Full frontend suite: **1,667 passed, 3 existing skips across 209 files**.
- Backend tool registry and portable Java-toolchain discovery: **10 passed**
  with disposable data/model/log/catalog paths. Existing FastAPI lifecycle
  deprecation warnings remain.
- Revalidated after integrating the compatible-runtime update and installing
  its lockfile with `npm ci`: Electron 44.10.1, Vite 6.4.5, React 19.3.1,
  linkedom 0.18.14 and Tiptap 3.32.2. The install audit reported no vulnerabilities.
  Media Manager checks passed: **124 Python and 23 JavaScript tests**.
- `node scripts/qa-reverse-engineer.cjs` passed against the actual renderer in
  a disposable Chromium profile. Checks cover all ten cards, navigation, search,
  category/linked filters, empty results, picker cancellation, duplicate-click
  serialization, opaque launch IDs, error reporting, reload persistence, browser
  fallback, official-link destinations, storage failures, unlinking and damaged
  settings preservation. Desktop and 420 px captures were visually inspected.
- Launcher responses were simulated. Third-party programs were not downloaded,
  licensed, installed or launched, and no binary analysis was performed. External
  tool behavior, target-device setup, physical phones and GPU inference were not
  acceptance-tested by this change.

## October 31 Dashboard GitHub pull

Dashboard → GitHub update exposes **Pull from GitHub** and the exact
`git pull --ff-only origin main` command outside the publication disclosure.
The desktop checks the source root, branch, upstream, effective remote URLs and
local edits, then shows progress, output and build/restart guidance. Pulls and
snapshot publication share the same operation lock.

- Full frontend suite: **1,660 passed, 3 existing skips across 208 files**.
- Disposable real Git repositories verify fast-forward/no-change pulls, retained
  local commits, dirty-file rejection and divergence with rebase/autostash
  configured. URL inspection uses the expected GitHub URL fixture; network
  transfers remain local. Wrong branches/upstreams, URL rewrites, missing Git,
  error redaction, review invalidation and operation locking are covered.
- Hidden Chromium checks passed for explicit clicks, disabled busy controls,
  completion/output and a 390 px layout without horizontal overflow. Desktop
  and narrow screenshots were inspected; Git responses in this UI fixture were
  synthetic. Documentation links and native JavaScript syntax checks passed.
- No live GitHub pull through the running desktop, backend/GPU checks or physical
  device acceptance was performed. Fully restart the desktop after installing
  the updated renderer to load the new preload/main-process action.

## October 30 global upload and import quotas

The [upload policy](../workspace/FILE_TOOLS.md#upload-and-import-sizes) removes
application byte, pixel, file-count, archive-volume and source-duration ceilings
from owner-selected upload/import pipelines. Native selection and multipart
parsing use the same policy. Chat images now stream to disk with reference-only
transcripts. Supported formats, archive/path integrity, ownership, locked-media
access and actual processing/runtime requirements still apply.

- Full frontend suite: **1,652 passed, 3 existing skips across 206 files**.
- Full backend/companion suite: **2,390 passed, 3 existing skips**; existing
  dependency deprecation warnings remain. A final focused backend check passed
  **36 tests**. Runtime data, models and image catalogs were isolated.
- Media Manager: **124 Python and 23 JavaScript tests passed**.
- Regressions cover an 11 MiB original chat image with byte-for-byte retention,
  1,001 multipart files and a manifest above 1 MiB, larger document tables/style
  catalogs/notes/citations, image pixel-policy isolation, unrestricted source
  durations, automatic batches and additional local mixer tracks.
- Hidden Electron/Chromium chat walkthrough passed with an image above the old
  10 MiB ceiling and no typed prompt. Its provider was synthetic; screenshots
  were inspected. Native JavaScript/PowerShell syntax, documentation checks and
  isolated production desktop/companion builds passed.
- Verified desktop assets were installed without restarting the running app;
  companion validation used temporary output. Real GPU vision/voice inference,
  native Windows mesh-repair execution and physical-phone acceptance were not
  rerun. Actual memory, disk, codecs and model context still constrain processing.

## October 30 image-only chat submissions

The [chat composer](../chat/CHAT_GUIDE.md#compose-and-control-a-response) accepts
attachments without typed text in new and existing chats. Saved attachments
trigger the reply queue without adding a blank or invented user prompt. Queued
image-only follow-ups end their model context with their own submitted attachments
while retaining prior replies and the saved conversation order.

- Full frontend suite: **1,650 passed, 3 existing skips across 206 files**.
  Nine composer regressions cover both panes, empty sends, typed image prompts,
  queued follow-up context, upload failure/retry and navigation during a save.
- Hidden Electron/Chromium dual-chat walkthrough passed, including image-only
  Enter/Send in new/existing chats, multiple image analysis passes and persisted
  replies through the production chat/session routes. The provider was synthetic;
  runtime data and the image catalog were isolated in temporary folders.
- Documentation checks and production desktop/companion builds passed. No running
  application was restarted and no real GPU vision-model inference was tested.

## October 30 Testing Lab

The [Testing Lab guide](../workspace/TESTING_LAB.md) documents the persistent
text-model evaluation workspace, ten synthetic starter cases, custom immutable
suite revisions, pasted online baselines, separate automatic/human scores,
response evidence, history charts, finite local schedules and JSON/CSV exports.

- Full frontend suite: **1,641 passed, 3 existing skips across 205 files**.
  Complete backend/companion suite passed with **3 skips** and existing dependency
  deprecation warnings. Subsequent focused checks on the final evaluation,
  API, maintenance and reset changes passed **101 tests**, including all **14
  evaluation tests**. Runtime test locations were disposable.
- Backend checks cover exact/JSON/text assertions, numeric versus boolean JSON,
  unscored cases, missing/expired reference handling, immutable snapshots,
  manually recorded response provenance, independent human scoring, failure
  coverage, cancellation before startup and during work, retained interrupted
  results, schedule persistence/limits, maintenance exclusion, unavailable-store
  preservation, session authorization and bounded request schemas. Mock Ollama
  streams verify protocol fields, measured-token calculations and release of
  queue admission on success/failure. They are not real inference results.
- Hidden Electron/Chromium walkthrough passed for online-response recording,
  saved reviews, exact-prompt inspection, keyboard chart navigation, suite
  customization, local-only schedule creation/disabling, JSON/CSV downloads,
  history after reload, internal scrolling and 430 px layout. Screenshots were
  inspected. All model responses and historical points in this walkthrough are
  explicitly synthetic fixtures.
- Documentation links and production desktop/companion compilation passed.
  The desktop Vite root now resolves beside its configuration, keeping launches
  through a directory junction consistent with canonical module paths.
  Existing running application processes are not restarted as part
  of fixture QA. No actual paid/online model, live-source verification, long-term
  soak run, real GPU inference, native-phone or fresh-install acceptance is
  established by these checks. Schedules require the backend open and host awake.

## October 30 Coding Coordinator language runners

The [Coding verification guide](../workspace/CODING_COORDINATOR.md#language-runners)
documents SQL, Java/JVM, JavaScript/JSX, HTML/CSS, C/C++, TypeScript, Python and
.NET recipes alongside the retained Rust/Go checks. These replace the earlier
Java detection-only limitation. Runners remain independent of the selected model.

- Frontend: **1,634 passed, 3 existing skips across 204 files**. Selected backend
  language/coordinator, approval, tool execution/registry, maintenance, queue,
  model-runtime and session-guard suites: **148 passed**, with four existing
  FastAPI deprecation warnings. Runtime data was disposable.
- Actual positive and negative source checks passed for SQL, HTML, CSS, JSX,
  TypeScript, Java, C, C++ and Python. Tests also cover an oversized ignored SQL
  file being parsed instead of silently skipped, wrapper-version mismatches,
  missing tools, stable selection when source files are added, distinct .NET
  project names, changed-dialect grant invalidation and protected user drafts.
- Actual CMake/CTest builds accepted a working C program and rejected a failing
  test. Additional disposable Git fixtures exercised Maven/Gradle JUnit tests,
  C# compilation and .NET xUnit tests through the coordinator's contained runner:
  valid code passed and deliberate failures failed. Empty Gradle/.NET test suites
  failed. Cache activity did not invalidate otherwise unchanged JVM approvals.
  A deterministic Java coding task waited for permission, compiled the edit and
  preserved an existing user draft.
- Both isolated Electron walkthroughs passed, including the SQL/Java recipe
  descriptions, execution evidence, approvals and narrow layout. Screenshots were
  inspected. The shared Coordinator fixture now waits for its asynchronous action
  lock after cancellation before reopening the transfer confirmation; application
  transfer behavior is unchanged.
- Optional validators were installed outside the checkout and application venv:
  SQLFluff 4.5.0, HTML-validate 10.17.0, Stylelint 17.16.0, TypeScript 6.0.3,
  Babel parser 7.29.8, CMake 4.4.4, Ninja 1.13.0, Maven 3.10.0 and Zig 0.17.0.
  Native archives passed their pinned checksums; the separate Python environment
  passed `pip check` and the validator npm dependency audit reported zero findings.
  Installed JDK 21, Gradle 8.13 and .NET SDK 9 were used for the live fixtures.
  Dependency preparation was explicit; coordinator checks never install packages.
- SQL acceptance establishes dialect grammar, not schema/data correctness or
  successful database execution. Web validators establish static checks, not
  browser behavior. Kotlin/Scala/Groovy and F#/Visual Basic project discovery is
  covered; their compilers were not live-tested. Rust/Go toolchains were unavailable
  for live acceptance. Non-Windows execution and fresh tool installation on a
  clean OS were not tested. GPT-OSS/Qwen inference and physical-phone behavior were
  not rerun. Desktop assets use separate build output; the live app is not restarted.

## October 30 Coordinator harness workspace

[Coordinator](../workspace/COORDINATOR.md) is a main tab with Coding,
Research & Knowledge and Media Librarian. Existing coding controls and storage
are retained; research and media have versioned durable runs and explicit actions.

- Frontend: **1,633 passed, 3 existing skips across 204 files**. Selected backend
  coordinator, coding verification, research, media, registry and maintenance
  suites: **113 passed**, with four existing FastAPI deprecation warnings.
  A final focused run passed **10 Coordinator tests**, including one additional
  test for disconnected HTTP actions retaining their maintenance lease until
  file workers finish. Backend runtime directories were disposable.
- Tests cover retained research evidence and explicit Knowledge receipts,
  interrupted-state recovery without replay, strict request contracts, foreign
  model IDs, metadata staleness, retained tags, single-use transfer plans and
  partial completion. An actual fixture applies metadata and copies a registered
  image, verifies byte equality and source preservation, then rejects replay.
- The isolated Coordinator Electron walkthrough passed harness switching, draft
  retention, combined Coding history, explicit Knowledge saves, reviewed metadata,
  transfer preview, cancellation/confirmation, and narrow layout. Screenshots were
  inspected. The full-app Design & Programming walkthrough also passed with the
  new main tab and six remaining design destinations; non-failing Chromium widget
  diagnostics remain present.
- Model responses and web evidence were deterministic fixtures for these checks.
  Live GPU/model quality, public-provider availability, real Knowledge embeddings
  and physical-phone behavior were not retested. Media planning is metadata-only;
  duplicate candidates use recorded hashes in the selected set. Research/media
  tasks support Stop and explicit restart as a new task, not pause/resume.
- Desktop compilation and installation use a separate build output and retain
  existing hashed assets. The phone build is left intact; the live application is
  not restarted. Captured source identity records the pre-commit worktree.

## October 30 Coding Coordinator Verification Manager

The manual command box is now an advanced option under a project-aware
[Verification Manager](../workspace/CODING_COORDINATOR.md#verification-manager).
Configuration discovery is read-only; profiles, execution grants and command
history are separate. Final check selection considers changed languages/packages.

- Frontend: **1,629 passed, 3 existing skips across 203 files**. Coordinator,
  verification, tool execution, queue, model runtime, registry, session and
  maintenance backend suites: **120 passed**, with four existing FastAPI
  deprecation warnings. Backend runtime paths were disposable.
- New backend checks cover read-only discovery, malformed manifests/settings,
  nested package directories, fixed Rust/Go recipes, missing runners, profile/grant
  separation, fingerprint invalidation, stale native approval requests, denial,
  remembered approvals, manual execution and pause while waiting. A model's
  request cannot bypass manual mode. Editing a previously approved custom check
  requires fresh approval. Actual Python and npm child processes exercise success,
  failure, working-directory and output receipts; Rust/Go recipe detection is not
  a live compiler acceptance test.
- The isolated Electron coordinator walkthrough passed detection, profile
  save/load, approval/revocation, execution prompts, manual decline, distinct
  passed/not-run history, preserved-file display and narrow layout. Desktop and
  narrow screenshots were inspected. The full-app Design & Programming fixture
  also passed; Chromium emitted widget diagnostics without failing its assertions.
- Provider/model integration remains interchangeable and unchanged. The earlier
  GPT-OSS 20B/Qwen workflow acceptance below was not rerun for this UI and execution
  policy change; these new policy tests use a deterministic model fixture.
- Checks still use the account's OS permissions. Process limits, credential
  filtering, isolated Workstation runtime paths and explicit grants are not an OS
  sandbox. Selection is a language/package heuristic, not dependency-graph coverage.
  Java/Gradle/Maven are detected without a direct runner recipe. No dependency
  installation, live app restart or physical-phone acceptance was performed.

## October 30 Coding Coordinator milestone 1

The desktop Coding Coordinator was prepared and validated in isolated checkouts,
then applied to the normal checkout after explicit approval. The live application
was not restarted; use **File → Exit & Restart** to load the approved build.
It adds project selection, native tool calls, protected existing edits, durable
task state, Python/Node checks, pause/resume, and a separate model review. There
is no built-in Git publication action or operating-system permission sandbox.

- Reconciled in an isolated checkout against `4e1fe90`, retaining the
  completed UI mirror and Knowledge constellation changes and their verification records.
  Original staging artifacts and six pre-existing draft backups remain retained.
- Final frontend: **1,627 passed, 3 existing skips across 203 files**. Selected backend
  coordinator, tool execution, queue, model handoff, session and maintenance
  suites: **108 passed**, with four existing FastAPI deprecation warnings. Both
  were repeated from the normal checkout with disposable backend runtime data.
- Windows checks exercised actual command exit codes, cancellation, timeouts,
  credential omission and descendant cleanup using a private Job Object. Source
  tests covered dirty/staged/untracked preservation, stale hashes, external
  edits, links, instruction scopes, concurrent writers and interrupted recovery.
- The isolated Coding Coordinator Electron fixture passed explicit project/start,
  model selection, diff/check output, preserved-file display and narrow layout.
  Desktop and narrow screenshots were inspected. The existing full-app Design &
  Programming Electron fixture also passed its navigation and editing checks.
- Real local Ollama **0.34.3** acceptance used disposable Git projects with one
  arithmetic bug, three assertions, and a pre-existing user edit. GPT-OSS 20B
  completed the coordinator run in **71.55 seconds** with a 16,384-token context;
  the same fixture without the separate reviewer completed in **43.25 seconds**.
  A second GPT-OSS run with the default **8,192-token** context passed in
  **71.49 seconds**. Qwen3.5 9B also passed, in **129.56 seconds** at 16,384 tokens.
  All runs preserved the user edit, check file and Git HEAD and changed only the
  requested source file. These are small workflow acceptance runs, not model
  rankings; warm model state, reasoning settings and model decisions differ.
- Desktop and companion production compilation and documentation link checks
  passed in the isolated checkout. Builds retained the existing large-chunk and
  manifold browser-externalization warnings. Preparation builds left deployed
  assets untouched; the approved checkout build is available for the next restart.

Larger coding tasks, broad model quality, Linux/macOS check execution, hostile
project isolation, Android installation and physical-phone behavior were not
validated. No dependencies or models were installed. See the
[Coding Coordinator guide](../workspace/CODING_COORDINATOR.md) for scope and usage.


## October 30 Knowledge constellation design and navigation

The follow-up design replaces the enclosing box with an open constellation,
restrained node glow, lighter labels, and a floating Orbit/Pan/zoom/Fit/Focus dock.
View contains camera presets, smart/all/focus labels and optional orbital depth
guides. Expand hides the side panels while retaining their mounted editor state.
Camera transitions respect reduced motion, and pitch stops at the poles to keep
the scene upright. Saved coordinates, symbols, custom appearance and locks remain
in the existing data model.

- Full frontend validation passed **1,622 tests across 202 files**, with **3
  existing skips**. Geometry tests cover constellation fitting, upright orbit,
  and labels avoiding nodes whose own labels are hidden.
- The production-frontend/real-endpoint Electron fixture passed **18 checkpoints**
  without renderer errors. It covers real orbit/pan input, zoom, offscreen recovery,
  camera presets, double-click focus, expanded view and unsaved draft retention,
  keyboard controls, lost pointer capture, persisted xyz/depth dragging, locking,
  custom symbols/styles, search, linking, reload and authored content editing.
- Separate **1-node and 48-node** disposable scenes passed smart/all/focus label,
  expansion and narrow popover checks. Wide, expanded and 390px screenshots were
  inspected. The dense scene uses smaller node markers; label placement considers
  unlabeled nodes as obstacles. The camera preset row remains on one line despite
  shared workspace control styles. Very crowded layouts can still need zoom or
  Focus; the renderer does not rearrange saved node positions.
- The isolated desktop build passed with the existing chunk-size/manifold
  warnings. Documentation validation passed with zero errors; whitespace checks
  passed. QA uses `LAW_QA_DIST` for the isolated build and optionally
  `LAW_KNOWLEDGE_QA_SCENE=single` or `dense`; all fixture data stays disposable.

The running app was left open during validation; a full restart loads the new
desktop renderer. Backend unit suites, GPU generation and physical phone/Android
acceptance were outside this renderer change. The OS reduced-motion preference
was honored in source but not exercised through a live OS setting change.

## October 30 Knowledge graph contrast and spatial guides

The Knowledge graph now has a padded enclosing frame, a visible floor grid and
node-to-floor markers. Connections have stronger contrast, distant nodes retain
their brightness, and labels use backplates with collision-aware placement and
leader lines. Camera controls are outside the scene; a fixed-size compass,
visible-node count, **Show all nodes**, and selected XYZ coordinates aid navigation.
These changes preserve document positions, custom appearance and graph data.

- The full frontend suite passed **1,620 tests across 202 files**, with **3 existing
  skips**. The focused Knowledge suites passed **25 tests**, including fitting
  empty/flat/extreme volumes, clipping camera-plane crossings, separating labels
  and preserving world coordinates.
- The isolated production-frontend/real-endpoint Electron fixture passed all
  **17 checkpoints** with disposable data and no renderer errors. Coverage includes
  guides, readable clustered labels, offscreen recovery, orbit/pan/zoom/fit/focus,
  persisted node dragging and depth, locking, search, customization, reload and
  authored-node editing. Lost pointer capture cancels an unfinished move and the
  next drag still saves. Injected drags now carry pressed-button state and remain
  inside the test window so Chromium receives their release.
- Wide, rotated, selected and 390px screenshots were inspected. Narrow layout
  has no horizontal overflow. Screenshots wait for rendering before capture.
- The desktop production build passed with the existing large-chunk and manifold
  externalization warnings. Documentation and whitespace checks passed.

The desktop build is prepared for the next app restart; the live app was not
restarted during validation. Backend unit suites, GPU generation, physical-phone
and Android acceptance were outside this renderer change. Very dense graphs may
still need zoom or Focus node; label placement does not rearrange documents.

## October 30 UI Design Mirror Apply and Undo

The mirror now has an explicit **Apply to app** action after side-by-side review.
It stores per-element display overrides locally and replays them after view
remounts and app restarts. **Undo last application** restores the previous batch,
including after restart. Draft edits, comparison and optional JSON export remain
separate from application. Existing version-one drafts remain usable.

- Validation used an isolated checkout of `db58b6e` plus only this task's files;
  the six unrelated Knowledge Vault draft files were excluded. The full frontend
  suite passed **1,617 tests across 202 files**, with **3 existing skips**.
- Unit coverage includes target identity and ambiguity, request-only edits,
  unsafe style rejection (including image-set URLs), review tickets, conflicts,
  duplicate requests, persistence, Undo, renderer/save failure rollback and preservation
  of corrupt saved-design files. The main app and foreign frames cannot invoke
  the mirror's Apply or Undo IPC handlers.
- `node scripts/qa-ui-design-mirror.cjs --app` passed using disposable profiles,
  synthetic app responses and the actual React fixture. Six ready edits applied
  without changing neighboring headings, typed input, focus or button actions.
  Native menu and UX-note requests stayed unapplied. Original comparisons stayed
  frozen. Remount replay, fresh-host persistence, Undo after restart, stale-batch
  rejection and ambiguous targets passed. The actual app exposed **6,516**
  editable elements across **48** workspace slots; Apply, route-aware replay and
  Undo passed with no renderer errors. Desktop and narrow screenshots were
  visually inspected; no horizontal overflow remained.
- The isolated desktop production build passed with the existing large-chunk
  and manifold externalization warnings. Documentation links and whitespace
  checks passed.

Native Windows menu styling, written UX requests and embedded placeholders remain
request-only. Targets that cannot be uniquely matched need a new capture or a
more distinct target. Applied overrides are local display settings, not source
code changes or cross-computer synchronization. Validation did not restart the
user's live app or replace deployed assets; backend, GPU, physical-phone and
Android acceptance were not rerun for this desktop feature.

## October 30 workspace information audit

All 46 workspace guides were reviewed against current source. Corrections cover
phone pairing and updates, ordered jobs and batches, character intake, image
saving and original-resolution zoom, workflow asset limits, model/reference/LoRA
compatibility, and the Design & Programming navigation. The guides also explain
the completed UI Design Mirror's captures, individual requests, saved drafts,
comparison and export separately from the UI Playground's Apply to app action.

- Validation used an isolated checkout of the published UI Design Mirror commit
  plus only the information-guide changes. The unrelated Knowledge Vault draft
  was excluded. The full frontend suite passed **1,610 tests across 201 files**,
  with **3 existing skips**.
- The existing workspace-information Electron fixture passed for all **46**
  dialogs: scoped controls, open/close, focus restoration and no horizontal
  overflow. Escape preserved the chat draft; pinned help, embedded-surface
  coverage and narrow layout passed. Updated Design & Programming, Dashboard
  phone guidance and narrow-dialog screenshots were visually inspected.
- The isolated desktop production build passed with the existing large-chunk
  and manifold externalization warnings. Documentation validation passed:
  **55 Markdown files, 269 local links, 92 relocation entries, 0 errors**.
  Whitespace checks passed.

This was a help-text change. No runtime behavior, deployed assets, phone data or
live services were changed. Backend, physical-phone, Android-installation and
GPU acceptance were not rerun; the live app was not restarted.

## October 30 Design & Programming

### UI Design Mirror

The desktop **Design → UI Design Mirror** opens a sandboxed child with its own
minimal preload and ephemeral browser partition. Captures read mounted DOM and
already decoded pixels without fetching assets or mounting the React app again.
Per-element proposals, comparison and export never apply to the real app.

- Validation used an isolated copy of `main` plus only the mirror's task files,
  excluding the unrelated Knowledge Vault and info-bubble drafts. The full
  frontend suite passed **1,610 tests**, with **3 existing skips**. The focused
  mirror/shutdown checks passed **17 tests**, including immutable request history,
  target/property filtering, menu routing, IPC sender/frame guards, network
  allowlisting, serialized draft writes, restoration, capture limits and corrupt
  draft recovery.
- `node scripts/qa-ui-design-mirror.cjs --app` exercised the real child window,
  preload and sandbox with temporary profile/files and synthetic app responses.
  It checked single-heading font/size/color changes, unchanged neighboring/source
  controls, review counts and before/after values, export, reset/undo, disabled
  controls, placeholders, mounted-workspace selection, native-menu proposals,
  closed/open popovers, portal dialogs, multiple captures and a fresh host's
  restoration from disk. Network fetches, popups, injected scripts and foreign
  IPC callers were denied. The actual React fixture exposed over 6,400 editable
  elements across 48 workspace slots. Desktop/comparison/900-pixel captures were
  visually inspected; no renderer errors or horizontal overflow remained.
- Isolated desktop production build passed with the existing large-chunk and
  manifold externalization warnings. Documentation links and whitespace checks
  passed. No deployed renderer, running app, phone, backend, GPU service or
  unrelated draft was changed by validation.

Embedded/native surfaces and shadow-root internals are not editable DOM copies;
unmounted views require a new capture after opening them in the main app. The
native menu preview illustrates styling requests, rather than restyling the OS
menu. Live desktop restart, GPU generation and phone/Android acceptance were
not performed for this menu/editor-only change.

### Shared appearance playground

The main Design & Programming workspace groups the UI Playground, Styling
Library, HTML, CSS, JavaScript, and Markdown viewers. Existing source routes,
Functions, captures, search, and pins retain their destinations. Older saved
viewer priorities migrate into the workspace's internal tool order.

- Full frontend suite passed with **3 existing skips**. Focused tests cover
  navigation migration, preset/import normalization, draft persistence, generated
  offline source, appearance isolation, all palettes and accents, readable text
  at the contrast extremes, and application preference persistence/reset.
- Tool-registry and application-awareness backend checks: **24 passed**, using
  temporary data, logs, models, and catalog locations. Existing FastAPI lifecycle
  deprecation warnings remain. Design controls are interactive UI tools, without
  a fabricated callable backend endpoint.
- `node scripts/qa-design-programming.cjs` compiled the actual renderer to a
  temporary production bundle with synthetic API responses and an isolated
  Electron profile. It verified Apply/Undo, real navigation geometry, independent
  code drafts, preset save/load, library handoff, all 20 comparison components,
  ordering/removal, generated source, reduced motion, and reload persistence.
  Desktop and 420-pixel dark/light screenshots were inspected; there were no
  renderer errors or horizontal overflow. Headless Electron emitted benign Mojo
  widget messages during iframe teardown. The HTML/CSS sandbox continued to
  block scripts and network resources.
- Documentation links and `git diff --check` passed. This change does not certify
  model/GPU execution, embedded app restyling, phone/Android behavior, or a live
  desktop restart. Those are outside this renderer customization check.

## October 30 large-image transfers and zoom

Gallery/stitcher saves now use a native destination dialog, chunked transfers,
hash/length verification and atomic replacement. Saved copies can be opened or
revealed. Gallery filing updates membership without uploading the original;
Gallery/workflow uploads, catalog handoffs and ZIP64 exports no longer impose
generic megabyte gates. Image viewers support original-resolution zoom and pan.

- Full frontend suite: **1,593 passed, 3 existing skips**. A simultaneous build
  and unrestricted run caused a face-file fixture timeout; the full rerun with
  two workers passed without changing timeouts.
- Full backend run: **2,196 passed, 2 skipped**, with one ICO-preview regression
  found and repaired. The final affected backend suites then passed **228 tests**,
  with one directory-symlink test skipped because host permissions prohibit it.
  These checks used temporary storage, including a 25-megapixel original over
  64 MiB, streamed imports, folder membership, workflow copies, thumbnails, ZIP
  integrity, vault protection and preserving originals.
  The character-parts upload suite also passed **22 tests**, retaining its
  explicit processing limit so an oversized upload cannot be silently truncated.
- Native save tests cover a 70 MiB streamed file, cancellation, incomplete-copy
  cleanup and preserving an existing destination. Private vault inspection stays
  in memory; inspecting decrypted bytes does not create temporary plaintext files.
- Isolated Chromium verified a synthetic 60-frame, 6144 × 6144 grid, full-resolution
  100% and wheel zoom, keyboard/drag pan, native save/open/reveal, a byte-identical
  108 MiB PNG export, ZIP export and narrow layout. A GPU capture failure during
  concurrent live work was resolved by running this 2D fixture with software
  rendering. Screenshots were inspected; no renderer errors remained.
- Desktop production build passed with the existing large-chunk and manifold
  externalization warnings. Documentation check: **55 files, 267 links, 0 errors**.
  Mobile/Android and GPU generation acceptance were outside this change.

Decoder/canvas support, memory, disk space and operation-specific processing
budgets still apply. This does not certify every image size or hardware setup.

## October 24 Tailscale address detection

The open, visible mobile controls observe local Tailscale status approximately
every five seconds and on focus/network return. **Use Tailscale HTTPS address**
rechecks before filling the form. Detection preserves saved/manual addresses and
running connections, handles login/disconnection/renaming, and distinguishes an
unconfigured device hostname from a private Serve route to the selected port.
Public Funnel routes, other services and old device names are excluded. The
desktop-authenticated route returns no peer, account or login-link details and
does not initialize the phone gateway or change network settings.

- Full frontend suite with two workers: **1,587 passed, 3 existing skips**,
  including 10 mobile setup tests.
- Companion backend/publication plus session-guard tests: **132 passed**, with
  four existing FastAPI deprecation warnings. All storage was temporary.
- Initial concurrent runs exhausted test timing budgets; the unrestricted
  frontend run was stopped. The bounded frontend and backend reruns above passed
  without increasing any test timeout.
- Isolated desktop and phone production builds passed using installed local
  dependencies. Existing large-chunk and manifold externalization warnings remain.
- Synthetic Chromium checks passed address fill, disconnect/reconnect, saved-form
  preservation and narrow layout alongside the existing reset controls. The
  narrow mobile controls screenshot was inspected.
- Read-only detection against this PC found a connected device and an HTTPS
  hostname, and correctly reported missing Serve forwarding. No private hostname
  was added to source. Documentation links and whitespace checks passed.

Live assets, the running desktop, Tailscale Serve and certificates were not
changed for validation. Physical-phone connectivity, certificate issuance,
native Android installation and real provider/GPU inference were not tested.
The full unrelated backend/media suites were not rerun for this change.

## October 23 selective sanitizing and phone reconnect

Dashboard reset now supports all app data with phone setup retained, all app data
including setup, or fixed individual storage sections. Independent Image Manager
and Media Manager catalogs and external originals remain outside reset scope.
Phone setup retention copies only validated listener configuration; paired access,
invitations and phone jobs are cleared. A private recovery marker fixes the scope
through retries. A preflight failure with no marker restarts the untouched backend
so the selection can be corrected. Metadata exports never include retained URLs.

**Find Tailscale address** reads existing Serve configuration for the selected
loopback port and excludes public Funnel/other-service routes. It never changes
network settings or starts a listener. The read-only lookup found one configured
private HTTPS proxy on this computer; no private hostnames were captured in source.

- Complete backend suite: **2,285 passed, 2 existing skips**, 26 existing
  deprecation warnings. All tests used temporary app/model/catalog storage.
- Complete frontend suite: **1,579 passed, 3 existing skips**; a subsequent focused
  maintenance/Dashboard run passed **32 tests**, including the added preflight
  recovery case. These overlapping checks must not be summed.
- Media Manager: **124 Python and 23 Node tests passed**. `pip check` passed.
- Isolated desktop and hosted-phone production builds passed with fresh dependencies;
  existing chunk-size and manifold browser-externalization warnings remain.
- `scripts/qa-reset-controls.cjs` passed synthetic Chromium interaction checks for
  all reset modes, empty-selection blocking, typed confirmation invalidation,
  retry scope locking, initial focus, narrow layout and address discovery.
- Workspace information QA passed all **45** registered workspaces, including
  updated Dashboard reset and reconnect explanations, focus and narrow layouts.
- Documentation link checks and the outgoing source/privacy scan passed.
- `npm audit` reported **two pre-existing high-severity dependency entries** in
  unchanged Electron and Undici versions. This is a failed advisory check, not a
  clean dependency audit; the separate Dashboard publisher will require resolving
  it. Dependencies were not changed or replaced in the running application.

No real app data was sanitized. Live deployed assets and the running desktop were
preserved; coordinated build/restart and physical-phone re-pairing remain acceptance
steps. No Android source or APK change is required for these desktop controls.

## October 23 image workflow integration review

Reviewed the integrated `147b3d4` baseline, including the published scrolling/focus,
Web, companion relocation/features and Image Manager/Media Manager changes.
The remaining workflow corrections require full SDXL runtime readiness and
preserve transparency in CPU Lanczos PNG outputs. Workflows, iterative scenes and
Magic Edit display the unavailable runtime's reason while retaining editable drafts.

Validation also exposed a Windows process-inspection error that made LoRA restart
recovery reserve the GPU without a training lock. A per-process `OSError` now uses
the existing inaccessible-process rules. Recorded-worker identity and unreadable
Python-worker guards remain intact; unrelated processes are neither stopped nor
modified.

- Backend: **2,259 passed, 2 existing skips** in the complete clean run. The skips
  require Windows directory-symlink privileges unavailable to this test account.
  An initial complete run had one default-log-folder failure caused by the test
  runner's custom `LAW_LOG_DIR`; all 20 logging tests and the full rerun passed
  after removing that override. An earlier diagnostic run encountered a native
  Windows access violation during a timed stack dump; the large-folder test and
  subsequent normal runs completed without that crash. The 26 dependency/lifespan
  deprecation warnings remain.
- Frontend on the reviewed Vitest 4.1.12 environment: **1,576 passed, 3 existing
  skips**, across 198 files, using `--maxWorkers=4`. The first unconstrained run
  timed out in five unrelated filesystem/startup tests during concurrent checks;
  the complete bounded rerun passed without increasing test timeouts. The final
  readiness/help check passed another 61 overlapping tests after the scene-help edit.
- Workflow provider/storage/export checks passed **111 tests**. Subsequent
  recovery, HTTP admission and workflow execution checks passed **92 tests**,
  including a transparent multi-stage run and reference acceptance. These focused
  suites overlap and must not be summed.
- Media Manager: **124 Python and 23 Node tests passed**. The lockfile advisory
  audit reported zero vulnerabilities, and `pip check` found no broken requirements.
  The reused validation dependency tree had no missing/invalid requirements;
  npm listed three extraneous optional WASM packages. Project dependencies were
  not installed or replaced.
- Isolated desktop and phone production builds passed with Vite 6.4.4, with
  `recorded_files_match` for the captured desktop source. Existing chunk-size and
  browser-externalization warnings remain. Documentation checks passed for
  55 Markdown files, 266 local links and 92 relocation entries.
- Synthetic regressions cover missing SDXL packages with CUDA present, absent
  CUDA, ready-runtime refresh, RGBA/LA/palette/color-key transparency, opaque inputs,
  EXIF orientation, original bytes, cancellation and the 24-megapixel bound.
  Recovery checks include recorded PID identity and a real synthetic orphan.

The in-app browser inspection timed out before a usable DOM/screenshot was returned;
it is not a visual pass. Live assets and installed dependencies remain untouched.
The controlled installation/build/restart and live scrolling/focus acceptance remain
separate from this source review. No real model, training or GPU job was started.

## October 23 Image Manager browsing/stitcher and Media Manager fullscreen

Image Manager previews follow the active filtered/sorted catalog across pages,
with wrapping arrows and keyboard navigation. The shared Gallery stitcher accepts
revalidated catalog originals, retains pick order and writes independent Saved
Images. Media Manager fullscreen uses a normal playback surface and permits only
its visible, owned main frame while retaining all other permission denials.

- Frontend: **1,572 passed, 3 existing skips**; backend: **2,233 passed, 2 existing
  skips**. Media Manager: **124 Python and 23 Node tests passed**.
- Isolated desktop and phone builds passed with installed dependencies retained
  (Vite 6.4.3 and Vitest 4.1.11). Existing build chunk warnings remain.
- Real isolated Electron checks passed filtered page navigation, keyboard wrap,
  catalog stitch preview/save/download, byte-identical downloads, preserved
  originals, and refresh during an active scan. Gallery's existing stitching,
  reordering, download and narrow-window walkthrough also passed.
- Isolated Media Manager details and duplicate players entered fullscreen with
  visible playback controls and retained the same decoded video/position. Button,
  Escape and viewer-close exits passed, along with the existing isolation checks.

Live assets and dependencies were not replaced and the running application was
not restarted. Coordinated activation and acceptance against the live catalog
remain separate; these fixtures use disposable synthetic media.

## October 23 companion workflow fixes

The subsequent character intake adds explicit profile saves and visible Saved
Image references through More tools. Revision checks preserve phone drafts when
the desktop profile changes, and unrelated manual fields/references are retained.
Hidden/locked/missing references are unavailable; unlinking keeps original bytes.
No LoRA or raw-upload workflow is exposed.

The combined source passed 2,221 backend tests with 2 existing skips and 1,568
frontend tests with 3 existing skips. The synthetic HTTPS flow also passed
character persistence, stale-draft handling and reference zoom/reload checks.
Final companion backend/publication checks passed all 81 tests. Isolated desktop
and phone builds passed, with a matching desktop source record. No live assets,
installed dependencies or running application were replaced.

Phone conversations support explicit names and metadata-only renaming. Image
batches are accepted atomically with individual progress/cancellation, and queued
chat/image work runs in order within a conversation. Waiting prompts do not enter
earlier chat contexts. Completed images survive other members' failure/cancellation;
stable receipt retries cannot duplicate work.

Validation: 1,568 frontend tests passed with 3 existing skips, 68 companion
backend/publication tests passed, and an isolated phone build and synthetic HTTPS
Chromium walkthrough passed. The walkthrough included two same-chat turns,
preceding-reply context, naming and batching. See
[companion validation](../../mobile-companion/docs/VALIDATION.md).
Installed dependencies were retained; live activation, physical-phone acceptance
and real model/GPU inference were not performed.

## October 23 scrolling controls and input focus

The scrolling audit added bounded, pane-sized action/filter groups to Image Editor,
Gallery and its collections, Review, Image Manager, bundled Media Manager, Index,
Styling Library, Info Center, Hash Auditor, Shortcut Registry, file packaging and
conversion, local documents/databases, spreadsheet/code viewers, Folder Review,
GIF Maker, image workflows/scenes, LoRA, face/character curation, Sound Mixer and
the function editor. Existing independent scrolling layouts were retained in Chat,
Generate, Documents, Canvas, Web, Knowledge and the 3D editor. This is source-audit
coverage, not a completed visual walkthrough of every workspace.

Image/GIF export, workflow run, training, recording and document-save actions reuse
their existing handlers and disabled conditions. A source comparison checked 1,386
event-handler/disabled attributes across 35 changed components without unintended
differences. New tests cover toolbar stacking and pane resizing, Media Manager's
single set of connected filter/view controls, confirmation cancellation, and native
keyboard-focus handoff without activating background windows.

- Fresh isolated `npm ci` succeeded with the reviewed lockfile; Electron binary
  download was skipped because this validation did not launch Electron.
- Frontend on Vitest 4.1.12: **1,557 passed, 3 skipped**, across 196 files.
- Media Manager: **124 Python and 21 Node tests passed**.
- Full isolated desktop/mobile production builds passed on Vite 6.4.4, including
  source-identity capture. Existing large-chunk and manifold browser-externalization
  warnings remain. Live `dist`, installed dependencies and running app were untouched.
- Documentation links and Electron JavaScript syntax checks passed. Backend code
  was unchanged; its full suite was not rerun for this UI/focus change.

Live small-window/split-pane visual checks and Windows dialog/workspace typing
acceptance remain pending the coordinated rebuild/restart. Automatic approval
review rejected the isolated Electron QA launch as **blocked by policy**; no
alternative launch was used to bypass that restriction. Unit/DOM tests and builds
do not prove native desktop focus behavior or visual geometry on a running window.

## October 22–23 application review

The initial public baseline was `1ad69d9`. Five existing dual-chat files were
preserved during testing and subsequently published unchanged as `0b89f65`.
The consolidation started after fetching/fast-forwarding that source.
No application behavior or dependencies were changed by the documentation work.

| Check | Recorded result |
|---|---|
| Frontend, npm test | 1,525 passed; 3 skipped across 188 files |
| Backend, isolated pytest | 2,196 passed; 2 skipped; 26 deprecation warnings |
| Media Manager | 124 Python and 21 Node tests passed |
| pip check | No broken requirements |
| npm advisory audit | Before remediation: four affected packages, one high and three moderate; resolved below |

Backend tests used disposable data/model/log/image-catalog directories.
The review inspected navigation/help, session startup/attachments, shared response
controls, image/media workflows, storage, API guards, web/browser boundaries,
mobile source/build ownership and publication tooling. It was not an exhaustive
line-by-line review or penetration test.

Documentation corrections include exact response/thinking caps, attachment-created
sessions, current window-close behavior, bundled Media Manager, button-based image
plan confirmation, persistent Browser profiles, opt-in model tool execution and
published Android source. Superseded implementation plans and duplicated usage/
test narratives have been removed from current guides.

## October 23 consolidation checks

- Public docs reduced from 66 Markdown files to 32, with about 81% fewer words,
  including removal of repetitive generated history listings.
- 64 focused backend capture/publication/identity checks passed (four existing
  lifecycle warnings); three reader JavaScript logic checks passed.
- The documentation checker passed 243 local links across 50 public Markdown files
  and all 90 relocation entries, including destination anchors.
- Eight existing public snapshot payloads remain exactly unchanged. Generated
  narrative/history use only those approved observations, not private local captures.
- Source allowlist/privacy-pattern checks and whitespace checks passed.
- A real browser preview was unavailable in this session. Reader logic tests cover
  rendering functions, comparison/filtering and relocated/private links, not visual
  layout. The app was not restarted or redeployed.

## October 23 Web navigation and controls

Browser, Research & Sources and Reels Analyzer now share the Web navigation
group. Existing routes and side-pane destinations remain unchanged. Research
modes retain drafts and include the existing public page importer; Reels setup
separates account selection from local analysis. Shared help and Info Center
describe the new locations and the separate browser/public-retrieval boundaries.

- Full frontend suite: 1,538 passed, three existing skips across 192 files.
- Isolated web/import/research/recurring-source/Reels backend checks: 151 passed.
- `node scripts/qa-web-navigation.cjs`: actual app navigation, all four research
  modes, keyboard focus/selection, draft preservation, unique importer labels,
  Web information bubbles and 420px layouts passed using synthetic APIs.
- Existing Electron web and Reels fixtures passed: source chats/images, citations,
  selected rendered-page capture, explicit Knowledge handoff, verified fixture
  media acquisition, recovery, deduplication and session-preserving cleanup.
  The Reels fixture acquired two complete transfers and never visited a repository.
- All 45 AppLayout information dialogs passed scoped-content, focus-restoration,
  Escape, side-pane and narrow-layout checks. Documentation links and relocations
  passed the repository checker.

These fixtures used disposable profiles/data and owned synthetic pages/models.
They do not establish live-provider search, signed-in social-site compatibility,
real model/GPU quality, physical-phone acceptance or a running user's app reload.
No Electron/backend security policy, dependencies or phone assets changed.

## October 23 dependency remediation

The four affected packages are resolved in the updated lockfile. In the freshly
installed validation copy, `npm audit --json` and
`npm audit --package-lock-only --json` report zero
vulnerabilities. This is a dated registry result, not a guarantee against future
advisories. Counts refer to affected packages, not distinct exploits.

| Package | Before | Patched | Advisory addressed |
|---|---|---|---|
| vite | 6.4.3 | 6.4.4 | [Windows editor launch](https://github.com/advisories/GHSA-587h-7wmj-h5pm), plus the remaining Vite/editor findings |
| electron | 44.4.5 | 44.5.0 | [Pointer-lock attribution](https://github.com/advisories/GHSA-x562-297c-g43g) |
| @vitest/mocker | 4.1.11 | 4.1.12 | [Mock registration](https://github.com/advisories/GHSA-qxg6-89mg-rqv8), [redirect traversal](https://github.com/advisories/GHSA-xp26-3454-mjgp) |
| vitest | 4.1.11 | 4.1.12 | Updated together with @vitest/mocker |

The existing major versions and React plugin 4.7.0 are retained. The lockfile
also refreshes Vitest's Chai and tinyrainbow dependencies. Validation used Node
22.18.0. Final frontend/build checks used an isolated copy of `12172b0` plus
the dependency patch. Backend, Media Manager and Electron boundary checks used
`b7de8d9` plus that patch; their source and backend tests are unchanged through
`12172b0`. No Python dependencies were changed.

| Check | Result |
|---|---|
| Clean install with npm 10.9.3 | Passed; lockfile generated using temporary npm 11.21.1 after npm 10's resolver error |
| Frontend, npm test | 1,538 passed; 3 skipped across 192 files |
| Backend, isolated pytest | 2,198 passed; 2 skipped; 26 deprecation warnings |
| Media Manager | 124 Python and 21 Node tests passed |
| pip check | No broken requirements; compatibility check, not a vulnerability audit |
| Desktop and mobile production builds | Passed; existing desktop chunk-size warning |
| Electron browser foundation fixture | Passed on 44.5.0 in two hidden processes, including profile/restart isolation, sandbox/bridge boundaries, authenticated media and private-destination rejection |
| npm audit and lockfile-only audit | Zero vulnerabilities |

The first backend run used temporary paths containing `..`; storage guards
rejected them. The successful rerun used normalized absolute paths. The initial
path-setup failure is not an application regression or a passing test run.

Builds, profiles, captures and test stores remained disposable. These checks do
not restart or redeploy the normal desktop or phone interface. Existing running
installations retain their old Electron executable until shutdown and `npm ci`;
publishing the lockfile does not update them automatically. The separate full
desktop startup smoke launch was unavailable and is not counted as passing.
Native Android build/lint, physical-phone acceptance and live provider/GPU work
were not rerun for this JavaScript dependency update.

## October 22 Android and controls evidence

The earlier integration review recorded 15 Android JVM tests, release lint with
zero errors/six warnings and eight synthetic native-image-adapter checks.
It also recorded 11 response-control checks, 26 desktop behavior checks,
33 menu layouts, phone HTTPS/update walkthroughs and desktop/phone/APK builds.

Those fixtures covered pairing, queue/results, gallery gestures, original-download
hashes, cache isolation, revocation, update confirmation and failure recovery.
They did not include physical-phone installation or emulator acceptance.

Recorded APK identity:

- Package `com.localai.workstation.companion`, version 0.3.0/code 3;
  minimum API 29, target/compile 36.
- APK SHA-256: `4146998459ba8ff5d1c80200ac556031b0b2f482a01877adf6f49c1c47036d25`.
- Signing-certificate SHA-256:
  `d642cb971be0a6cf31eebb0a706ea8aef3b7561dcf74856b230f9d9a47fa898f`.
- v3 signature and 16-KB ZIP alignment were checked; package/certificate/permissions
  matched the prior upgrade artifacts. Keys and APKs remain private/local.

These receipts describe that artifact, not a later rebuilt APK. Native checks,
signing, installation and hosted-interface updates are distinct steps.

## Limits and remaining acceptance

- This documentation review did not rebuild/redeploy or restart the running app.
  Attempted direct Electron QA launches produced no result artifact and are not
  counted as passing UI tests.
- Physical phone, fresh Windows installation, accessibility hardware, actual
  provider credentials, GPU/voice quality and controlled performance benchmarks
  were not rerun. Source/fixture success is not live acceptance.
- General Brave/SearXNG provider search needs configured credentials/endpoints and
  a live check; direct page preview can work without them.
- Gallery stitcher downloads passed the October 23 synthetic Electron checks
  above. Acceptance against the live catalog and Windows playback loopback
  behavior remain separate; fixture results do not prove every live media path.
- A passing application suite does not validate every statement in a guide.
  Documentation checks also compare controls/contracts with source, resolve
  links/anchors and check publication scope.

## Repeating checks

Use [development](DEVELOPMENT.md) for commands and isolation. Record actual counts,
skips, warnings, source identity and unverified boundaries when updating this
record. Use the [review reader](../application-review/README.md) for historical
source/dependency metadata; its retained observations are not a fresh test run.

## Historical implementation records

The September 30–October 6 records have been condensed here. Their original
details remain in Git history; the source observations and benchmark data remain
in the review reader.

| Record | Implemented contract | Dated evidence boundary |
|---|---|---|
| R01, September 30 | Portable build identity records source fingerprint, dirty state, dependency versions and capture time; desktop/API report missing or mismatched metadata | Source/fixture/build comparison, not installation certification |
| R02, September 30 | Shared revision-keyed session/image metadata, combined history inventory and bounded legacy migration, with current vault filtering | Synthetic cold/warm listings; warm listings read zero session JSON bytes in the fixture |
| R03, October 1 | Stale whole-history replacements conflict; rename/compaction update metadata, and additive replies remain durable | Competing-client and delayed-navigation fixtures, not every possible client race |
| R11, October 5–6 | Startup reconciles interrupted LoRA runs without automatic replay; verified surviving workers retain the GPU lease until deliberate recovery | Synthetic disposable worker/process checks, not a production restart or real GPU training |

R11 checks exact worker identity, project/run and process creation details rather
than trusting a reused PID. Completed matching adapters can be reattached; data,
captions and run/checkpoint files remain. Unknown ownership or failed persistence
keeps recovery blocked/retryable rather than releasing the GPU prematurely.

[R02 benchmark data](../application-review/benchmarks/session-metadata.json)
is the retained machine-readable measurement receipt. These historical test totals
are superseded by the dated full-suite results above, not silently reassigned to
this consolidation.
