"""Transient, CPU-only subject masks from explicitly installed U²-Net assets."""
import io
import threading

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError

from services.image_manager_metadata import open_local_image
from services.image_workflows.addon_models import readiness, require_assets

MODEL = 'u2net-mask'
_inference_lock = threading.Lock()


class MaskBusy(ValueError):
    pass


def capability():
    available, reason = readiness(MODEL, ('onnxruntime',))
    return {'available': available, 'unavailable_reason': reason, 'model': 'U²-Net',
            'device': 'CPU', 'input_size': 320}


def _predict(image, model_path):
    import onnxruntime as ort
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    options.add_session_config_entry('session.intra_op.allow_spinning', '0')
    options.add_session_config_entry('session.inter_op.allow_spinning', '0')
    # Session lifetime is one request: no retained image tensors or idle model RAM.
    session = ort.InferenceSession(str(model_path), sess_options=options,
                                   providers=['CPUExecutionProvider'])
    try:
        values = np.asarray(image, dtype=np.float32)
        values /= max(float(values.max()), 1e-6)
        values = (values - np.array([.485, .456, .406], dtype=np.float32)) / np.array([.229, .224, .225], dtype=np.float32)
        tensor = values.transpose(2, 0, 1)[None].astype(np.float32)
        return session.run([session.get_outputs()[0].name], {session.get_inputs()[0].name: tensor})[0][0, 0]
    finally:
        del session


def subject_mask(stream):
    """Return a small mask PNG; no images, names or masks are stored or logged."""
    if not _inference_lock.acquire(blocking=False):
        raise MaskBusy('Another automatic mask is running. Try again when it finishes.')
    try:
        try:
            with open_local_image(stream, formats={'PNG', 'JPEG', 'WEBP'}) as source:
                if source.format not in {'PNG', 'JPEG', 'WEBP'} or getattr(source, 'n_frames', 1) != 1:
                    raise ValueError('Choose a single-frame PNG, JPEG or WebP image.')
                oriented = ImageOps.exif_transpose(source)
                rgba = oriented.convert('RGBA').resize((320, 320), Image.Resampling.LANCZOS)
                image = Image.alpha_composite(Image.new('RGBA', rgba.size, 'white'), rgba).convert('RGB')
        except (UnidentifiedImageError, OSError, SyntaxError) as error:
            raise ValueError('This image could not be decoded. Reopen the source image.') from error
        model_root = require_assets(MODEL, verify_hashes=True)
        prediction = np.asarray(_predict(image, model_root / 'u2net.onnx'), dtype=np.float32)
        if prediction.shape != (320, 320) or not np.isfinite(prediction).all():
            raise ValueError('Automatic masking returned an invalid result. Paint an area manually.')
        low, high = float(prediction.min()), float(prediction.max())
        if high - low < 1e-6:
            raise ValueError('No distinct subject was found. Paint an area manually.')
        mask = Image.fromarray(np.rint(np.clip((prediction - low) / (high - low), 0, 1) * 255).astype('uint8'))
        output = io.BytesIO()
        mask.save(output, 'PNG')
        return output.getvalue()
    finally:
        _inference_lock.release()
