"""Fixed-camera full-body shots from an empty plate and a posed RGBA subject.

The original portrait conditions every shot. The last approved subject, cropped
by its own matte, provides a second view without leaving a ghost on the set.
Only a previously matched run can establish the outfit for a turned view.
"""
from dataclasses import dataclass
import hashlib
import math
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageOps

from services.upload_images import open_upload_image
from .advanced_adapters import read_rgb
from .contracts import BodyReference, ContinuityCheck
from .continuity import MIN_SIMILARITY, compare, single_face


@dataclass(frozen=True)
class BodyInputs:
    plate: Path
    guide: Path
    face_visible: bool
    reference: BodyReference | None = None
    first_frame: Path | None = None
    first_guide: Path | None = None
    previous_guide: Path | None = None


def _guide(path, size):
    with open_upload_image(path) as original:
        guide = ImageOps.exif_transpose(original).convert("RGBA")
    if guide.size != size:
        raise ValueError("Use a full-body guide the same size as the scene.")
    alpha = guide.getchannel("A")
    box = alpha.point(lambda v: 255 if v >= 192 else 0).getbbox()
    if not box or alpha.getextrema()[0] != 0:
        raise ValueError("The pose needs a solid character on a transparent background.")
    left, top, right, bottom = box
    if min(left, top, size[0] - right, size[1] - bottom) == 0 or bottom - top < 128:
        raise ValueError("Show the whole character with space on all sides and at least 128 pixels of height.")
    return guide, box


def resolve(workflow):
    from . import runner
    scene = workflow.scene
    motion = scene.body_motion
    if not motion.plate_asset_id or not motion.guide_asset_id or not scene.identity_asset_ids:
        raise ValueError("Select a portrait, an empty background and a transparent full-body guide.")
    size = scene.width, scene.height
    plate = runner._asset(workflow, motion.plate_asset_id)
    guide = runner._asset(workflow, motion.guide_asset_id)
    if runner._image_size(plate) != size:
        raise ValueError("The empty background must match the scene dimensions.")
    _guide(guide, size)

    # Resolve only this scene's own, promoted parent. Never trust a browser
    # assertion about a face check or try to identify the subject from behind.
    parent = scene.parent_frame
    ref = None
    if parent and parent.workflow_id == workflow.id:
        record = runner.read_run(workflow.id, parent.job_id)
        check = record.get("continuity") or {}
        same_source = any(item["id"] == parent.output_id and item["sha256"] == scene.source_asset_id
                          for item in record["outputs"])
        if (record["status"] == "completed" and same_source and check.get("status") == "matched"
                and check.get("revision") and check.get("body_reference")):
            candidate = BodyReference.model_validate(check["body_reference"])
            if (candidate.portrait_asset_id == scene.identity_asset_ids[0]
                    and candidate.plate_asset_id == motion.plate_asset_id):
                ref = candidate
    if ref is None:
        if not motion.face_visible:
            raise ValueError("Start with a face-visible full-body shot for this portrait and background.")
        return BodyInputs(plate, guide, True)
    return BodyInputs(plate, guide, motion.face_visible, ref,
                      runner._asset(workflow, ref.frame_asset_id),
                      runner._asset(workflow, ref.guide_asset_id),
                      runner._asset(workflow, ref.last_guide_asset_id))


@dataclass
class Subject:
    base: Image.Image
    mask: Image.Image
    crop: tuple[int, int, int, int]
    source: Image.Image
    previous: Image.Image | None

    def finish(self, rendered):
        # Preserve fine pose detail and soft contact shadows. The plate is
        # pixel-identical outside the matte, even when the camera sees a gap.
        left, top, right, bottom = self.crop
        detail = rendered.resize((right - left, bottom - top), Image.Resampling.LANCZOS)
        output = self.base.copy()
        output.paste(detail, (left, top), self.mask.crop(self.crop))
        return output


def prepare(body, previous_path):
    plate = read_rgb(body.plate)
    guide, (x, y, r, b) = _guide(body.guide, plate.size)
    base = Image.composite(guide.convert("RGB"), plate, guide.getchannel("A"))
    # Fit the subject without stretching it, rounding model dimensions to the
    # latent grid. Small subjects get a useful inference resolution.
    height = round((b - y) * 1.14)
    width = max(round(height * .625), round((r - x) * 1.14))
    left, top = (x + r - width) // 2, (y + b - height) // 2
    crop = left, top, left + width, top + height
    scale = 768 / max(width, height)
    size = tuple(max(256, round(n * scale / 8) * 8) for n in (width, height))
    source = base.crop(crop).resize(size, Image.Resampling.LANCZOS)
    # The face may be only tens of pixels wide. Keep the guide's original
    # landmarks and feather into a stronger diffusion pass over the clothes.
    alpha = guide.getchannel("A").filter(ImageFilter.MinFilter(3))
    mask = alpha.point(lambda a: round(max(a - 160, 0) * 1.8))
    boundary = y + round((b - y) * .24)
    fade = max(1, round((b - y) * .055))
    weight = Image.new("L", (1, boundary))
    weight.putdata([round(108 + 147 * max(0, 1 - (boundary - row) / fade)) for row in range(boundary)])
    head = mask.crop((0, 0, mask.width, boundary))
    mask.paste(ImageChops.multiply(head, weight.resize(head.size)), (0, 0))
    previous = None
    if body.previous_guide:
        _, bounds = _guide(body.previous_guide, plate.size)
        previous = read_rgb(previous_path).crop(bounds)
    return Subject(base, mask, crop, source, previous)


def _palette(image, guide, box):
    """Normalized HSV histograms for hair/head, torso, legs and footwear."""
    import numpy as np
    pixels = np.asarray(image.crop(box).convert("HSV"), dtype=np.int32)
    solid = np.asarray(guide.getchannel("A").crop(box)) >= 224
    heights = [round(len(pixels) * fraction) for fraction in (0, .18, .54, .86, 1)]
    bands = []
    for start, end in zip(heights, heights[1:]):
        sample = pixels[start:end][solid[start:end]]
        if len(sample) < 32:
            raise ValueError("The full-body guide needs visible head, torso, legs and feet.")
        h, s, v = sample.T
        hue = np.where(s < 48, 12, ((h + 6) % 256) * 12 // 256)
        bins = hue * 4 + v // 64
        bands.append(np.sqrt(np.bincount(bins, minlength=52) / len(sample)))
    return bands


def _head(image, bounds):
    x, y, r, b = bounds
    pad = round((b - y) * .04)
    region = image.crop((x - pad, y - pad, r + pad, y + round((b - y) * .27) + pad))
    return ImageOps.contain(region, (576, 576), Image.Resampling.LANCZOS)


def _visible_face(head, required):
    """Still check a clear returning face in a sequence that allows turns."""
    if required:
        return single_face(head, "the full-body shot")
    from services.faces.insight_onnx import provider
    faces = provider.detect(head, max_faces=2)
    if not faces:
        return None
    if len(faces) != 1 or len(faces[0].landmarks) < 3:
        raise ValueError("Ambiguous face in the full-body shot. Review this frame.")
    face = faces[0]
    (x, y), (r, b), (nx, ny) = face.landmarks[:3]
    # In profile the nose projects outside the eye pair. The portrait matcher
    # is unreliable at that angle, even when the detector finds a face.
    dx, dy = r - x, b - y
    fraction = ((nx - x) * dx + (ny - y) * dy) / max(1, dx * dx + dy * dy)
    if not 0 <= fraction <= 1:
        return None
    if not face.embedding:
        raise ValueError("Could not verify the returning face.")
    return face


def inspect_frame(inputs, context):
    portrait, result, body = inputs
    context.progress(phase="Checking full-body continuity", step=0, total_steps=0)
    image = read_rgb(result)
    guide, bounds = _guide(body.guide, image.size)
    current = _palette(image, guide, bounds)
    similarity = appearance = None
    face = _visible_face(_head(image, bounds), body.face_visible or not body.reference)
    if face is not None:
        context.check_cancelled()
        similarity = compare(single_face(read_rgb(portrait), "the first reference"), face)
        if not math.isfinite(similarity) or similarity < MIN_SIMILARITY:
            return ContinuityCheck(status="held", similarity=round(similarity, 4) if math.isfinite(similarity) else None,
                message="Weak face match in the full-body shot. The previous source was kept.")
        similarity = round(similarity, 4)
    context.check_cancelled()
    if body.reference:
        first, box = _guide(body.first_guide, image.size)
        baseline = _palette(read_rgb(body.first_frame), first, box)
        scores = [float(a @ b) for a, b in zip(baseline, current, strict=True)]
        appearance = round(sum(scores) / len(scores), 4)
        if min(scores) < .45 or appearance < .72:
            return ContinuityCheck(status="held", similarity=similarity, appearance_similarity=appearance,
                message="Appearance changed from the first full-body frame. Check the subject and guide.")
        ref = body.reference.model_copy(update={"last_guide_asset_id": body.guide.stem})
    else:
        ref = BodyReference(portrait_asset_id=portrait.stem, plate_asset_id=body.plate.stem,
            guide_asset_id=body.guide.stem, last_guide_asset_id=body.guide.stem,
            frame_asset_id=hashlib.sha256(result.read_bytes()).hexdigest())
    message = ("Face matched the portrait. Full-body reference saved." if not body.reference else
               "Face and full-body appearance matched." if similarity is not None else
               "Appearance matched the first full-body frame. Face not verified in this view.")
    return ContinuityCheck(status="matched", message=message, similarity=similarity,
                           appearance_similarity=appearance, body_reference=ref)
