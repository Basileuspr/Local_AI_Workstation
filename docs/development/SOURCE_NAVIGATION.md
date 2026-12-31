# Following an action through the source

Start with the interface that owns an action, then follow its transport,
admission, execution and storage owner. These paths describe the source as of
November 28, 2026; the [verification record](VERIFICATION.md) separately records
what was exercised. [Architecture](../../ARCHITECTURE.md) covers directory roles
and [the architecture reference](ARCHITECTURE_REFERENCE.md) covers boundaries.

## Startup and workspace lifetime

[electron/main.js](../../electron/main.js) starts at `app.whenReady`, registers
the private app protocol, creates the window and starts the managed Python
backend. `trustedDesktop` guards native IPC callers. The renderer receives its
bridge through [preload.js](../../electron/preload.js); renderer code cannot
directly invoke Node or arbitrary shell commands.

[backend/main.py](../../backend/main.py) creates FastAPI, installs session/origin
and maintenance guards, registers routes and owns shutdown hooks. It also retains
the desktop chat endpoints; there is no separate `routes/chat.py`.

[src/App.jsx](../../src/App.jsx) composes workspace providers and retained panes.
Hiding a visited workspace preserves its draft; its `active` prop controls
observation or playback. Unmounting, hiding and cancelling a backend job are
different operations. Follow [navigation.js](../../src/navigation.js) for tab
identifiers and [chatPins.js](../../src/chatPins.js) for simultaneous panes.

## Desktop chat: submit, prepare, infer, save

1. [InputBar.jsx](../../src/components/InputBar.jsx) owns `sendMessage` (save
   attachments), `sendTextMessage` (capture the destination and enqueue), and
   `runMessage` (prepare context, stream and persist the reply).
2. [chatSubmissionQueue.js](../../src/chatSubmissionQueue.js) orders renderer
   submissions. This is distinct from the backend GPU admission queue.
3. [contextMemory.js](../../src/contextMemory.js) and
   [modelProfiles.js](../../src/modelProfiles.js) select history and the exact
   model's settings. [api.js](../../src/api.js) `streamChat` sends `/chat` and
   consumes its event stream; `apiUrl` supplies the trusted session credential.
4. [main.py](../../backend/main.py) `chat` owns queue admission and cleanup.
   `_chat` prepares model inputs and selects ordinary chat, document, canvas,
   image-transcription or tool execution. Its inner `generate` streams inference.
5. [chat_round.py](../../backend/services/chat_round.py) streams ordinary and
   tool-enabled Chat rounds. It can recognize a complete model request for
   [Reference Desk](../chat/CHAT_GUIDE.md#request-an-approved-reference).
   [reference_semantics.py](../../backend/services/reference_semantics.py)
   embeds eligible labels and the question on local Ollama under Chat’s existing
   lease before exclusive model handoff. A preview tries its own queue slot.
   [reference_discovery.py](../../backend/services/reference_discovery.py)
   combines revision-bound similarity scores with keyword ranking.
   [reference_hints.py](../../backend/services/reference_hints.py) builds the
   bounded suggestion list and resolves temporary codes.
   [reference_desk.py](../../backend/services/reference_desk.py) checks access
   and approval again before returning selected excerpts or direct matches. The
   [owner page](../../src/components/ReferenceDesk.jsx) uses separate
   [management routes](../../backend/routes/reference_desk.py).
   [chat_context.py](../../backend/services/chat_context.py) `fit_payload` budgets
   inference copies; `open_chat_stream` sends bounded provider requests and
   retries context overflows before output begins.
   [chat_model_runtime.py](../../backend/services/chat_model_runtime.py)
   `prepare_chat_model` handles exclusive model preparation. Neither name means
   saved history has been rewritten.
6. Follow [sessionPersistence.js](../../src/sessionPersistence.js), session routes
   and [session_store.py](../../backend/services/session_store.py) for durable
   history and revision conflicts. [chat_influences.py](../../backend/services/chat_influences.py)
   and [thinking_trace.py](../../backend/services/thinking_trace.py) report the
   input/trace actually associated with that response.

The backend [request_queue.py](../../backend/services/request_queue.py) owns
`enqueue`, admission, cancellation and terminal state. The separate
[gpu_coordination.py](../../backend/services/gpu_coordination.py) owns runtime
leases. Retain the existing cleanup path until worker/inference cleanup finishes.

## Local model tools: description, review, execution

| Step | Source and responsibility |
|---|---|
| Describe | [tool_catalog.py](../../backend/services/tool_catalog.py) defines stable IDs/effects; [tool_registry.py](../../backend/services/tool_registry.py) `build_registry` joins them to real OpenAPI schemas. Discovery does not execute a tool. |
| Select and call | [tool_coordinator.py](../../backend/services/tool_coordinator.py) `stream_tools` gives the model only selected contracts, validates returned calls and enforces round/call limits. |
| Validate and review | [tool_execution.py](../../backend/services/tool_execution.py) `validate_call` checks schemas and identifiers; `create_plan` captures exact arguments; `decide_plan` claims a single-use plan before awaiting work. |
| Show a decision | [ChatToolReview.jsx](../../src/components/ChatToolReview.jsx) displays approval/denial in the chat. The corresponding authenticated tool route resolves the waiting plan. |
| Execute | `tool_execution.dispatch` routes through the same FastAPI application using trusted credentials. A model does not supply a URL, credential, header or shell command. The owning endpoint still validates the operation. |

The tool loop releases chat admission before tool work or human review and
reacquires it before further model inference. See [Tool registry](TOOL_REGISTRY.md)
for the complete contract. Workspace-only tools remain in their dedicated UI.

## Image generation, Qwen/Wan and Gallery

[ImageGenerationContext.jsx](../../src/ImageGenerationContext.jsx) submits desktop
image tasks and reconciles snapshots independently of the current chat tab.
[routes/image_generation.py](../../backend/routes/image_generation.py)
`submit_image_tasks` delegates to [image_tasks.py](../../backend/services/image_tasks.py).
`ImageTasks` owns execution and saving to the original chat; a refreshed renderer
is an observer. Its callback `execute_saved_image` enters `generate_image`, which
uses normal admission before calling
[ImageGenerationManager](../../backend/services/image_generation.py).

Qwen/Wan use the separate [media_generation.py](../../backend/services/media_generation.py)
`MediaJobs` manager and subprocess runtime. Follow that manager for idempotent
submission, progress, output registration and cancellation. Do not route its
video output through an SDXL image-only loader.

[generation_receipts.py](../../backend/services/generation_receipts.py) captures
approved model/numeric settings from submitted requests and completed results.
[GenerationReceipt.jsx](../../src/components/GenerationReceipt.jsx) renders saved
receipts; current editable controls must not fill old missing values.

Gallery visibility and file ownership live in
[image_library.py](../../backend/services/image_library.py),
[image_vault.py](../../backend/services/image_vault.py), session storage and
[storage_libraries.py](../../backend/services/storage_libraries.py). The external
Image Manager and bundled Media Manager have separate catalogs. Use the owning
service for changes instead of writing another service's JSON/index directly.

## Workflows and continuous scenes

[ImageWorkflows.jsx](../../src/components/ImageWorkflows.jsx) and
[SceneStudio.jsx](../../src/components/SceneStudio.jsx) share
[imageWorkflowApi.js](../../src/imageWorkflowApi.js) and
[routes/image_workflows.py](../../backend/routes/image_workflows.py).

- [contracts.py](../../backend/services/image_workflows/contracts.py)
  `Draft.compile_scene` derives prompts and provider stages from structured scene
  state. Plain continuation uses local SDXL; explicit identity conditioning uses
  the IP-Adapter provider and original references.
- [store.py](../../backend/services/image_workflows/store.py) owns revisions,
  confined assets and immutable prepared snapshots. `Runner.start` in
  [runner.py](../../backend/services/image_workflows/runner.py) saves a run and
  queues its background task. `Runner._run` executes that frozen snapshot.
- [providers.py](../../backend/services/image_workflows/providers.py) defines
  provider contracts. [adapters.py](../../backend/services/image_workflows/adapters.py)
  implements model work, input preparation and cancellation-safe worker cleanup.
- [scenes.py](../../backend/services/image_workflows/scenes.py) `choose_frame`
  handles Continue, Branch, Restore and Follow. Follow sets a new primary
  reference. Continue retains the original references. Restore uses recorded
  inputs and seed. Selecting a frame does not itself run inference.
- [sceneSequence.js](../../src/sceneSequence.js) submits one reviewed shot at a
  time. Optional [portrait_motion.py](../../backend/services/image_workflows/portrait_motion.py)
  guides the IP-Adapter source using the original eye line and subject mask.
  [body_motion.py](../../backend/services/image_workflows/body_motion.py)
  handles colored full-body guides, the fixed background, approved subject
  crops and the first face-verified outfit reference for turned views.
  [continuity.py](../../backend/services/image_workflows/continuity.py) checks
  the generated face under the workflow lease. `scenes.advance` promotes the
  output only if its draft revision is still current. The renderer checks that
  revision and parent run before submitting the next shot.
- [scene_planner.py](../../backend/services/image_workflows/scene_planner.py)
  produces a reviewed state-change proposal; applying it is distinct from
  generating a frame. [scene_state.py](../../backend/services/image_workflows/scene_state.py)
  owns structured state and prompt construction.

Automatic masks are a separate transient CPU request in
[automatic_masks.py](../../backend/services/automatic_masks.py). The editor's
[imageMask.js](../../src/imageMask.js) owns correction/compositing; it does not
turn mask prediction into a new image-generation provider.

## Phone companion: one desktop execution owner

The [Companion guide](../../mobile-companion/README.md) and its scoped instructions
apply before edits. Native Android hosts the shared web interface; the desktop
owns inference and saved work.

[mobile_api.py](../../mobile-companion/backend/mobile_companion/mobile_api.py)
`create_mobile_api` owns paired-device admission and device-scoped endpoints.
[mobile_jobs.py](../../mobile-companion/backend/mobile_companion/mobile_jobs.py)
`MobileJobs.submit` saves a durable request, orders same-chat work and forwards it
to existing desktop routes. The browser's event stream only observes the job.
[mobile_media.py](../../mobile-companion/backend/mobile_companion/mobile_media.py)
rechecks Gallery visibility when Qwen/Wan references are used and maps a phone
job to its stable desktop request ID. Interrupted jobs are not blindly replayed.

Hosted interface updates belong to
[mobile_updates.py](../../mobile-companion/backend/mobile_companion/mobile_updates.py).
Native signing/installing is a separate Android build operation; updating web
assets does not install an APK or prove physical-phone behavior.

## Break Room: worker lifetime and saved games

[AtariArcade.jsx](../../src/components/AtariArcade.jsx) owns UI focus and controls.
[controller.js](../../src/arcade/controller.js) translates them into bounded
worker requests. Playback and cartridge loading have independent epochs: losing
focus cancels playback without silently discarding a completed cartridge load.

[worker.js](../../src/arcade/worker.js) owns the offscreen canvas and
[machine.js](../../src/arcade/machine.js) adapts the pinned emulator.
[state.js](../../src/arcade/state.js) validates the entire saved object before
restoring it and owns per-cartridge IndexedDB slots.
[audio.js](../../src/arcade/audio.js) attaches to the shared mixer and stops its
worklet on pause. Review [core provenance](../../src/vendor/atari2600/README.md)
before changing vendor source. The worker has no autonomous playback timer.

## Actions: notes and import review

The [Actions canvas](../workspace/ACTIONS.md) keeps its board in desktop local
storage. [ActionsWorkspace.jsx](../../src/components/ActionsWorkspace.jsx) owns
the open draft; [actionsBoard.js](../../src/actionsBoard.js) validates and commits
saved notes only after storage succeeds. The import route in
[workspaces.py](../../backend/routes/workspaces.py) delegates bounded text-only
decoding to [actions_import.py](../../backend/services/actions_import.py), then
closes the upload. Import returns a draft; it does not save a note or run a model.

## Naming and review conventions

Use names that identify the work and its owner: `submit` accepts a request,
`prepare` makes inputs/snapshots, `execute` performs it, `snapshot` reports state,
and `accept` publishes a reviewed result. Existing public routes, stable tool IDs,
saved fields and callback contracts are compatibility boundaries; an internal
readability improvement must not silently rename them.

At a handoff, document who owns cancellation, persistence and cleanup. Prefer a
short comment explaining that invariant to comments that restate each line.
Follow [Development](DEVELOPMENT.md) to select existing tests and isolated browser
checks for the boundary being changed. Tests, a compiled build, live model
execution and physical-device acceptance are separate evidence.
