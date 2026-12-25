"""Pose guidance for SDXL in a fixed-camera, single-subject portrait.

Register the previous subject to the original eye line, then set an absolute
target. Reusing the original silhouette avoids accumulating scale/roll errors.
Only the model's regenerated subject and newly revealed areas replace the set.
"""
import io
import math

from PIL import Image

from .advanced_adapters import read_rgb
from .continuity import MIN_SIMILARITY, compare, single_face


def eye_line(face):
    (x1, y1), (x2, y2) = face.landmarks[:2]
    distance = math.hypot(x2 - x1, y2 - y1)
    if distance < 12:
        raise ValueError("Choose a larger, front-facing portrait for movement.")
    return ((x1 + x2) / 2, (y1 + y2) / 2), distance, math.degrees(math.atan2(y2 - y1, x2 - x1))


def pose_matrix(face, reference, motion, size):
    import cv2
    origin, distance, roll = eye_line(face)
    center, base_distance, base_roll = eye_line(reference)
    target = center[0] + motion.x, center[1] + motion.y
    if any(pos < 0 or pos >= limit for pos, limit in zip(target, size)):
        raise ValueError("This movement would take the face outside the frame.")
    # OpenCV angles are counter-clockwise. The editor uses screen coordinates.
    matrix = cv2.getRotationMatrix2D(origin, roll - base_roll - motion.tilt, motion.scale * base_distance / distance)
    matrix[:, 2] += (target[0] - origin[0], target[1] - origin[1])
    return matrix


def background_plate(rgb, matte, eye_y):
    """Reconstruct the same empty set on every shot, including thin flyaways."""
    import cv2
    import numpy as np

    height, width = matte.shape
    occupied = cv2.dilate((matte > 50).astype(np.uint8), np.ones((13, 13), np.uint8))
    # The 320px subject mask misses hairline features. Remove narrow, high
    # contrast components that reach the silhouette, leaving isolated scenery
    # alone. Limit the search to a band around the original subject.
    smooth = cv2.medianBlur(rgb, 9)
    residual = cv2.absdiff(rgb, smooth).max(axis=2)
    nearby = cv2.distanceTransform(1 - occupied, cv2.DIST_L2, 3) < .13 * min(width, height)
    nearby[int(eye_y):] = False
    fine = cv2.dilate(((residual > 9) & nearby).astype(np.uint8), np.ones((5, 5), np.uint8))
    count, labels = cv2.connectedComponents(fine)
    touching = np.zeros(count, dtype=np.uint8)
    touching[labels[occupied > 0]] = 1
    touching[0] = 0
    # Use local background colors for these fine details before filling the
    # main silhouette. Inpainting both masks together can erase nearby rails.
    rgb = np.where(touching[labels, None] > 0, smooth, rgb)

    # Fill from the entire outer boundary, never from the old character.
    factor = min(1., 400 / max(width, height))
    small = round(width * factor), round(height * factor)
    plate = cv2.inpaint(cv2.resize(rgb, small), cv2.resize(occupied, small, interpolation=cv2.INTER_NEAREST),
                        4, cv2.INPAINT_NS)
    plate = cv2.GaussianBlur(plate, (0, 0), 2)
    fade = cv2.GaussianBlur(occupied.astype(np.float32), (11, 11), 2)[:, :, None]
    return np.rint(fade * cv2.resize(plate, (width, height)) + (1 - fade) * rgb).astype(np.uint8)


def prepare(request, source, context):
    import cv2
    import numpy as np
    from services.automatic_masks import subject_mask

    context.progress(phase="Positioning the character", step=0, total_steps=0)
    anchor = request.references[0]
    size = source.size
    original = read_rgb(anchor, size)
    reference = single_face(original, "the first reference")
    matrix = pose_matrix(reference, reference, request.portrait_motion, size)
    context.check_cancelled()
    with Image.open(io.BytesIO(subject_mask(anchor))) as mask:
        matte = np.asarray(mask.resize(size, Image.Resampling.LANCZOS))
    context.check_cancelled()
    center = eye_line(reference)[0]
    if not (0 <= center[0] < size[0] and 0 <= center[1] < size[1]) or matte[int(center[1]), int(center[0])] < 128:
        raise ValueError("The subject mask missed the face. Choose a clearer portrait.")

    def warp(array, transform):
        return cv2.warpAffine(array, transform, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)

    rgb = np.asarray(original)
    actor = warp(rgb, matrix)
    opacity = warp(matte, matrix)
    if request.source != anchor:
        previous = single_face(source, "the previous source")
        if compare(reference, previous) < MIN_SIMILARITY:
            raise ValueError("The previous portrait doesn't match the reference. Choose a matching source.")
        aligned = warp(np.asarray(source), pose_matrix(previous, reference, request.portrait_motion, size))
        # Keep recent appearance changes without carrying old background edges.
        interior = cv2.erode(opacity, np.ones((19, 19), np.uint8))
        actor = np.asarray(Image.composite(Image.fromarray(cv2.addWeighted(actor, .65, aligned, .35, 0)),
                                           Image.fromarray(actor), Image.fromarray(interior)))

    clean = Image.fromarray(background_plate(rgb, matte, center[1]))
    guide = Image.composite(Image.fromarray(actor), clean, Image.fromarray(opacity))
    # Keep the camera and unoccluded background fixed beyond the blend margin.
    editable = cv2.dilate(opacity, np.ones((21, 21), np.uint8))
    region = Image.fromarray(cv2.GaussianBlur(editable, (0, 0), 4))
    return guide, clean, region
