"""Single-character continuity within an owned scene. No face dataset or stored embeddings."""
import math

from .contracts import ContinuityCheck
from .advanced_adapters import read_rgb

# Same cosine threshold as the default Faces similarity search. This is a
# conservative stop for review, not a probability or an identity assertion.
MIN_SIMILARITY = .45


def requirements(scene, catalog):
    from services.faces.insight_onnx import provider
    status = provider.status()
    if not status.ready:
        yield "face_unavailable", "Install the detection and recognition models in Faces before following a character."
    if not catalog.get("local-sdxl-ip-adapter", {}).get("available"):
        yield "adapter_unavailable", "Following a character requires SDXL + IP-Adapter Plus."
    if scene.reference_scale <= 0 or scene.denoise <= 0:
        yield "continuity_disabled", "Use positive reference influence and denoising strength to follow a character."
    if scene.portrait_motion is not None:
        from .addon_models import readiness
        ready, reason = readiness("u2net-mask", ("cv2", "onnxruntime"))
        if not ready:
            yield "mask_unavailable", reason
        if not scene.identity_asset_ids:
            yield "portrait_required", "Generate a first frame or select a portrait before setting movement."


def single_face(image, label):
    from services.faces.insight_onnx import provider
    faces = provider.detect(image, max_faces=2)
    if len(faces) != 1 or not faces[0].embedding:
        raise ValueError(f"Expected one clear face in {label}. Found {len(faces)}. Review the frame or choose another reference.")
    return faces[0]


def compare(reference, candidate):
    return sum(a * b for a, b in zip(reference.embedding, candidate.embedding, strict=True))


def inspect_frame(paths, context):
    """Run under the workflow lease. All observations are local and ephemeral."""
    anchor, result = paths
    context.progress(phase="Checking character continuity", step=0, total_steps=0)
    try:
        face = single_face(read_rgb(result), "the output")
        context.check_cancelled()
        if anchor is None:
            return ContinuityCheck(status="anchored", message="One face detected. This first frame is now the character reference and next source.")
        original = single_face(read_rgb(anchor), "the first reference")
        similarity = compare(original, face)
        if not math.isfinite(similarity) or similarity < MIN_SIMILARITY:
            return ContinuityCheck(status="held", message="Weak match to the original face. The previous source was kept.",
                similarity=round(similarity, 4) if math.isfinite(similarity) else None)
        return ContinuityCheck(status="matched", similarity=round(similarity, 4),
            message="Face matched the original reference. This frame is ready as the next source.")
    except ValueError as exc:
        return ContinuityCheck(status="held", message=str(exc))
