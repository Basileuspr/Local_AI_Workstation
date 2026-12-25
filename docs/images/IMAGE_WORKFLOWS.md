# Image Workflows

Image Workflows supports explicit processing stages and iterative scenes.
Choose sources and models, review inputs, then run. Each run captures a stable
input snapshot; later edits do not rewrite completed history.
New runs show a compact receipt for each stage, including shared sampling
settings, the stage's effective seed and relevant reference/control influence.
Upscale and description stages do not claim sampling settings they do not use.
Old runs retain their original snapshot even when no compact receipt exists.
Save, validate, prepare and run actions remain in the scrolling controls above the
editor. Iterative scenes keep Generate first/next frame with the saved-scene
controls. Small panes bound the toolbar height; scroll within it to reach every
action while keeping the scene/stage editor visible.

## Processing stages

Supported providers include SDXL text-to-image, image-to-image, inpainting and
outpainting; optional Canny ControlNet and IP-Adapter Plus; Ollama vision
description/OCR; Pillow resizing; and trained Real-ESRGAN upscaling. Choose a previous image stage
as an input when needed. It resolves after reordering and skips intervening
text-only stages.

Local SDXL is available only when the runtime reports both CUDA and all required
image-generation packages ready. An installed model alone is not sufficient.
Unavailable stages show the runtime's reason, and validation blocks admission
before loading a tokenizer or model. After correcting setup or restarting the
backend, use **Workflow options → Refresh providers** to recheck. Refreshing keeps
the draft and its selections; it does not install anything or submit a job.

Inpainting masks use black to preserve and white to edit, with source-matched
dimensions. Pillow scaling is CPU interpolation and does not invent detail.
It applies image orientation before resizing and writes a new PNG, preserving
alpha-channel, palette and color-key transparency. Opaque sources remain RGB;
source bytes stay unchanged. Each 2×, 3× or 4× output must fit within 24 megapixels.
This transparency guarantee applies to the Lanczos stage; SDXL processing uses RGB.
The workflow SDXL providers do not apply Generate's LoRA selection.

Workflow processing dimensions are restricted separately from Generate. Uploads
accept single-frame PNG/JPEG/WebP and stream to local storage without a 20 MiB /
24-megapixel import gate. Saved Gallery sources copy directly on the backend.
Processing stages still validate their supported output sizes. A workflow is bounded
to 100 assets, 24 stages and eight reference slots. Review validation messages
before running rather than assuming another workspace’s limits apply.

All stages use the workflow’s FIFO job coordination, including CPU stages. GPU
providers also acquire shared runtime admission. Cancel stops at supported
checkpoints. A backend restart interrupts a run without automatically replaying
completed stages; completed artifacts remain inspectable.

## Optional conditioning and trained upscaling

Install the optional packages after preparing the existing SDXL/CUDA runtime:

```powershell
venv\Scripts\python.exe -m pip install -r requirements-workflows.txt
venv\Scripts\python.exe scripts/install-workflow-models.py --all
```

Choose individual IDs instead of `--all`: `controlnet-canny-sdxl`,
`ip-adapter-plus-sdxl`, `realesrgan-x4plus`, or `u2net-mask`. Downloads use the pinned revisions,
sizes and SHA-256 values in `scripts/workflow-model-catalog.json`. Existing
different files are preserved; interrupted downloads resume. Assets remain under
the local models folder. Ordinary discovery and generation never download them.
Restart the backend after installing packages and refresh providers. A receipt
and file-size check establishes installation readiness, not generation quality.

`u2net-mask` adds subject/background selection in
[Magic Edit](IMAGE_EDITOR.md#magic-edit), using CPU ONNX Runtime. Its 176 MB ONNX
file comes from [rembg's pinned release](https://github.com/danielgatis/rembg/releases/tag/v0.0.0)
and matches the checksum recorded by its maintainer; the installer pins SHA-256.
The underlying [U²-Net project](https://github.com/xuebinqin/U-2-Net) uses
[Apache-2.0](https://github.com/xuebinqin/U-2-Net/blob/master/LICENSE).
No rembg package, remote inference service or GPU session is required.

| Stage | Controls and actual behavior |
|---|---|
| ControlNet guidance | Choose an SDXL base and SDXL + Canny ControlNet. Extract edges from the source using low/high thresholds, or upload a prepared edge map. Control influence guides structure; change strength permits redesign. Only Canny edges are supported, not depth or pose. |
| Multi-reference editing | Choose an SDXL base and SDXL + IP-Adapter Plus. Select one to eight reference images and reference influence. Every selected image enters the adapter; the references are pooled rather than assigned independent semantic roles. Source change strength remains separate. This is visual conditioning, not FaceID or an identity guarantee. |
| Outpaint / extend canvas | Choose the local SDXL outpainting provider, final canvas dimensions and four new border widths. The source is resized to the remaining interior. Generated borders are composited around that exact fitted source. New objects, seams and inconsistent surroundings are possible; review the result. |
| Upscale | Select Real-ESRGAN trained upscale for tiled 4× neural reconstruction, optionally downsampled to 2× or 3×. Lanczos remains a separate CPU choice. Alpha is conventionally resized; sources stay unchanged. Trained texture is inferred, not proof of lost detail. |

ControlNet prompts are limited to one CLIP chunk to avoid silent truncation.
IP-Adapter reference editing, ordinary SDXL and outpainting support up to four
chunks; longer prompts are rejected before execution. A zero
change strength preserves the resized source and does not apply conditioning.
All adapters use the existing queue, cancellation, owned-input validation and
immutable run records. Conditioning pipelines are unloaded after each run to
prevent adapter leakage into ordinary Generate. Real-ESRGAN uses bounded tiles
and reports its CUDA/CPU execution device. Outpainting needs no extra model beyond
the installed SDXL base.

The private acceptance helper accepts two explicitly supplied photos:
`scripts/qa-workflow-photos.py --photos <first> <second> --output <external-folder> --model <installed-sdxl-id>`.
It creates PNG copies (including HEIC decoding when installed), executes the real
workflow runner, checks output dimensions/source preservation, and saves private
receipts. It is a GPU workload, not part of ordinary unit tests.

## Remaining extensions

Depth/pose ControlNet, explicit workflow/Magic Edit LoRA selection,
per-stage prompt recipes and trained relighting remain separate
work. Qwen editing is available through its separate Generate provider, not this
SDXL workflow adapter. ComfyUI, OneTrainer and IC-Light are not workflow providers.
Full training-state resume remains separate from interrupted-job handling in
[generation and training](GENERATION.md#lora-dataset-and-training).

## Iterative scenes

Start from a reviewed frame and describe the next change. Image-to-image uses
the previous frame with an editable strength; lower strength generally preserves
more of the source but cannot guarantee continuity.

### Follow one character

From a generated image, select **Analyze & Iterate → Follow this character**.
Vision analysis is optional. In an existing scene, use **Follow this character**
on a history frame to make that frame the new reference and starting image.
To start from text, choose **Follow this character automatically** under
**Scene continuity** before generating. The first result with one detectable
face becomes the reference. Existing scenes keep their saved mode.

Choose an installed SDXL model and describe only the next visible action.
Each matching frame automatically becomes the next source. The first reference
stays fixed for the whole sequence. IP-Adapter Plus conditions each continuation
on the saved references. If you already have references, the first one is the
face used for comparison. Removing all references turns following off.

For several images, expand **Generate a sequence**. Set the visible action and
optional movement, then select **Add current shot** for each step. Check the
list and select **Generate sequence**. Shots share the remaining scene settings.
The editor submits one run at a time. **Stop sequence** stops further submissions
and requests cancellation of the current run. Completed results stay in history.
The unsent list is local to the open scene and clears on scene change, closing
the app or turning off following. A single **Generate next frame** runs only the
current fields.

**Guide portrait movement** is optional. Start with a front-facing portrait
with room around the subject. Set the eye midpoint offset in output pixels,
clockwise tilt in degrees and size relative to the **first** reference.
Positive offsets move right and down. For example, try 48 px right, then
48 px right and 44 px down with a 9° tilt. **Return to original position** sets
both offsets and tilt to zero and size to 1. This mode keeps the camera fixed
and uses the first reference as the background. It fits small leans and shifts.
It cannot infer hidden scenery or articulate limbs. For freer changes, leave
movement guidance off and use the action description and denoising controls.

Following requires the local Faces detector and recognition models, SDXL and
IP-Adapter Plus. Guided portrait movement also requires U²-Net and OpenCV. Install these
from Faces and the workflow setup tools. No models download automatically.
On GPUs with 8 GiB or less, following uses sequential CPU offload for reference
conditioning to reduce VRAM use.

The default face check compares one visible face to the first reference. It
stores the cosine similarity in the run record and does not enroll faces or
save embeddings. A missing or ambiguous face, a similarity below 0.45 or a
concurrent edit prevents automatic advancement. Review the output, retry, or
choose a different frame. Similarity is a heuristic. Check clothing, expression,
body position and background yourself. Strong changes, profiles, obstructed
faces and multiple people may interrupt the sequence.

### Guide full-body movement

For a turn, walk or transfer between surfaces, prepare an empty fixed-camera
background and a sequence of transparent PNGs. Each guide shows the **posed
character in color** in the intended position, with head, clothing and feet
visible. Keep transparent space on every side and at least 128 pixels of
character height. Use the same canvas size as the background. A rigged 3D
render can supply joint motion, foot contact and the views hidden in a portrait.
The app does not infer that geometry from a text action or a skeleton.

1. Choose **Follow this character automatically** with the original portrait
   as the first reference. Select **Guide full-body movement**.
2. Upload **Empty background**. This sets the output dimensions. Set the
   visible action and shared model settings. Low denoising preserves detail.
3. Under **Pose guides**, select multiple numbered PNGs to queue them in
   filename order. The first must show a clear face. Subsequent shots allow
   profile and back views. Check the order before choosing **Generate sequence**.
   For different actions per shot, select one guide at a time, set the action
   and **Allow profile and back views** as appropriate, then **Add current shot**.
4. Review the result in history. The model refines the posed subject with the
   original references and a crop of the previous approved subject. The app
   composites the result onto the empty background to avoid duplicate figures.
   Use a new face-visible opening after changing the primary portrait, replacing
   the background or starting a new branch.

In a turned view, the app checks head, torso, leg and footwear colors against
the first face-matched full-body shot. It still checks recognizable returning
faces. A weak match pauses the sequence. Appearance similarity cannot confirm
identity, leg order, contact or motion. Inspect those separately. The app
reports face and appearance scores independently.

### Manual references and history

In **Character**, upload up to eight reference photos, choose saved scene images,
or attach approved Character Face Bank references. Uploading or attaching enables
**Reference images and previous frame**. Each frame then uses the installed
SDXL + IP-Adapter Plus provider with all those original references. Without a
separate starting image, the first reference also supplies the source. Missing
references or an unavailable provider block generation instead of silently
falling back. Existing scenes retain their previous source/text behavior until
reference continuity is explicitly enabled. Reference influence controls the
image guidance; denoising strength separately controls source changes.

**Use as next source** carries the chosen frame's scene description, references
and generation settings. **Seed when continuing** advances the sampled seed by
one by default, with wraparound at the maximum seed. Reusing identical noise on
its own output can amplify texture artifacts. Choose **Keep the same seed** for
a deliberate comparison. Restore inputs always restores the original sampled
seed. Neither seed mode guarantees likeness, pose, expression or exact continuity;
review each result before using it as the next source.

An installed Ollama model can propose up to eight visible changes. Review and
select a proposed change before applying it. Planning does not generate a frame.
Plans carry an expected revision; stale plans are rejected instead of replacing
newer scene work.

Restore inputs reuses a recorded configuration. Branching copies the necessary
inputs into an independent workflow; it does not mutate the original run history.

## Results and cleanup

Results appear under Workflow Images. Download originals with a manifest as a
ZIP, or explicitly keep a result as a reference. Saved gallery copies have their
own lifetime.

The workflow stitch export supports grid/row/column layouts and labels with
24-megapixel, 16,384-pixel and 20-MiB output bounds. For a larger still-image
composition use the separate [gallery stitcher](GALLERY_AND_BULK_ACTIONS.md#stitch-still-images).

Deleting a workflow permanently removes its owned runs, assets and snapshots
after confirmation. External source files and independently saved gallery copies
remain. Active runs block deletion; vault-protected references require the
appropriate unlock/detach workflow. Failed cleanup remains visible for retry.

Hash checks and path validation reject changed or unsafe sources, including
unsupported symlink/junction traversal. Do not bypass these checks by editing
workflow metadata on disk.
