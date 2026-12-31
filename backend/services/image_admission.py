"""Windows interprocess admission for cooperating local GPU clients."""
import os
from pathlib import Path


class GpuBusy(RuntimeError):
    pass


def reserve_image_gpu():
    """Hold the first byte until inference ends. Windows releases it on process exit."""
    if os.name != "nt":
        return None
    import msvcrt

    path = Path(os.environ["LOCALAPPDATA"]) / "LocalAI" / "image-inference.lock"
    path.parent.mkdir(parents=True, exist_ok=True)
    handle = path.open("a+b")
    try:
        handle.seek(0)
        msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError as exc:
        handle.close()
        raise GpuBusy("A local GPU job is still running. Wait for it to finish before generating.") from exc
    return handle
