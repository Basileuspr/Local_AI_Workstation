# Companion validation

## November 28 submitted generation settings

Phone Jobs displays each accepted image/video recipe and every image batch
member's own variations. Public receipts contain approved model and numeric
settings, not reference identities or file paths. Media receipts capture the
desktop's resolved seed when reported. A missing historical value is not replaced
with a current control value. Shared setting hints explain model exceptions and
video frames/FPS. The full isolated HTTPS walkthrough passed, including retained
profiles, WebM playback/download, pairing and update recovery. Backend privacy,
batch and media assertions passed. No physical-phone or live activation test was
performed for this change.

## November 28 contextual model guides

Shared chat, image and Qwen/Wan guides now preview recipes without applying or
submitting them. Explicit Apply lists its exact changes and preserves prompts
and reference identities, except an explicitly listed blank negative prompt.
The isolated HTTPS Chromium walkthrough passed preview/application, model
switching, retained profiles and Qwen's blank-prompt recipe, plus the complete
existing media, update, draft and pairing flow. Full frontend validation passed
1,744 tests with three existing skips. Source fingerprints include the JSON
guide catalog. Hosted assets and the running app were not activated or restarted.

## November 28 model settings, media and Android 0.4.0

Phone model profiles now preserve context, thinking, response cap and sampling
per installed model digest. Qwen/Wan submissions use visible Gallery identities,
the existing GPU queue and stable request receipts; completed media stays under
the submitting device's authorization. Native 0.4.0 supports WebM transfers and
applies the selected-origin policy to service workers. Release signing requires
the existing identity and never generates a replacement key.

- Full frontend: 1,736 passed; 3 existing skips. Companion subset: 66 passed.
- Companion backend/publication plus shared media tests: 165 unique cases passed
  across the main run and five added access-policy cases. Coverage includes
  concurrent/restarted request retries, changed-payload rejection, queue refusal,
  cancellation during acceptance, hidden/locked references, arbitrary-source
  rejection, device-owned output, byte ranges and safe media types.
- Isolated HTTPS Chromium at 390 × 844 passed profile switching/reload, exact
  context/thinking submission, saved-reference video generation, real WebM
  decoding/playback/download and viewer retention across session refreshes.
  Existing chat/batch/gallery/character/update/draft/pairing/offline checks passed.
  Inference in this walkthrough was synthetic, with temporary data and builds.
- Android: 15 JVM tests passed; release lint completed with 0 errors and 6
  existing warnings. Ten synthetic native-adapter checks passed, including WebM
  sharing, malformed paths, foreign origins and untrusted script clicks.
- Actual APK manifest is `com.localai.workstation.companion`, version code 4,
  version 0.4.0. Its signature matches the verified preceding 0.3.0 APK; signature
  and 16 KiB alignment checks passed. A missing-signing-identity exercise failed
  before compilation and created no key.

The existing installed dependencies, live desktop, hosted assets, pairing/jobs,
VPN/firewall/certificate settings and previous APK output were preserved.
The original signing identity was restored into protected local signing storage.
Physical-phone installation, Android service-worker behavior, native share/storage
and real Qwen/Wan inference through this phone UI remain device/provider acceptance
checks. The separate scene-continuity GPU run does not establish those checks.

## October 23 phone workflow fixes

Named creation and metadata-only renaming, atomic image batches and ordered
same-conversation jobs were checked using temporary app data and build outputs.

- Full frontend suite: 1,568 passed; 3 existing skips. Companion subset: 36 passed.
- Companion backend/publication suite: 68 passed, including batch quotas and
  partial results, individual cancellation, duplicate receipts, mixed work,
  preceding-reply context, future-prompt exclusion and deleted conversations.
- Phone production build passed in a temporary output directory.
- HTTPS Chromium walkthrough at 390 × 844 passed named creation/rename, two
  queued chat turns, preceding-reply context and a two-image batch, alongside
  existing pairing, image gestures/download, reconnect and private-cache checks.
- Local installed dependencies were used (Vitest 4.1.11 and Vite 6.4.3);
  dependency installation and live deployment remain with final activation.

The live desktop and deployed phone assets were not replaced or restarted.
Physical-phone behavior and real provider/GPU inference remain unverified.

## October 23 character intake

Profile names, biography, notes and tags share the desktop character store.
Visible Saved Image references use existing stable IDs; unavailable links remain
represented without private image metadata. Explicit saves check a revision of
the saved profile and preserve unrelated manual/desktop reference fields.

- Full backend suite: 2,221 passed; 2 existing directory-symlink skips. The new
  character API's 13 focused tests cover persistence, stale writes, bounded inputs,
  pairing/origin checks, idempotent references and hidden/locked/missing policy.
- Final companion backend/publication suite: 81 passed.
- Full frontend suite: 1,568 passed; 3 existing skips.
- Desktop and phone production builds passed in a temporary source copy using
  the existing installed dependencies; the desktop source record matched.
- Temporary phone build and HTTPS Chromium flow passed profile creation, a
  desktop-edit conflict retaining the phone draft, explicit discard/reload,
  saved reference viewing with pinch/zoom, and persistence after page reload.
- The four core tabs remain available; profiles open through More tools.

No LoRA workflows, raw uploads, dependency installation, APK changes or live
activation were added. Real device/provider/GPU acceptance remains separate.

## Folder consolidation record

Checked on October 23, 2026, with the published image-scan refresh fix included.
The move groups 74 existing source files under `mobile-companion/` and keeps
shared workstation dependencies at their existing locations.

| Check | Result |
|---|---|
| Full frontend suite | 1,566 passed; 3 existing skips |
| Full backend suite, temporary data/model/log/catalog paths | 2,201 passed; 2 directory-symlink checks skipped on this Windows account |
| Final source-capture/native publication checks | 23 passed, including historical paths and private-file exclusions |
| Production desktop and phone builds | Passed in an isolated source copy with a fresh lockfile install |
| Phone development serving | Moved entry point and shared desktop component both returned HTTP 200 |
| Android JVM tests and release lint | 15 tests passed; lint completed with 6 warnings and no errors |
| Native adapter Chromium QA | 8 synthetic checks passed |
| Hosted phone-update Chromium QA | Passed pairing, version acknowledgment, draft confirmation, update application and failed-build recovery |
| Documentation | Local links, anchors and relocation map passed |
| Outgoing source/privacy review | Passed; existing Android output files retained matching SHA-256 hashes |

The full backend run initially failed because its temporary log folder had a
custom basename while an existing test expects `logs`. Using the documented
temporary-root layout resolved it without changing application logging. The
relocated tests also share the workstation fixture constants so full-suite
collection works regardless of which test root pytest loads first.

Builds retained existing large-chunk/browser-externalization notices. Backend
checks retained dependency deprecation warnings; Android checks retained SDK and
Gradle/deprecated-API warnings. These checks did not install a new APK, exercise
physical-phone APIs or verify real-provider/GPU inference.

The live desktop, deployed `dist`, installed dependencies, VPN/network settings,
private signing identity and runtime pairing/job databases were not changed for
validation. Runtime activation remains a separately coordinated step. After that
activation, follow the [phone acceptance steps](../README.md#phone-acceptance-after-coordinated-activation).
