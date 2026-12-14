"""Private, one-image CPU subprocess. stdin=image, stdout=PNG; no media/DB access."""
import hashlib
import io
import os
from pathlib import Path
import sys

MAX_BYTES = 30 * 1024 * 1024


def main():
    model = Path(os.environ["U2NET_HOME"]) / "u2net.onnx"
    expected = os.environ["WATCH_REMBG_MODEL_SHA256"]
    if not model.is_file():
        raise ValueError("Model missing")
    with model.open("rb") as stream:
        actual = hashlib.file_digest(stream, "sha256").hexdigest()
    if actual != expected:
        raise ValueError("Model revision mismatch")
    payload = sys.stdin.buffer.read(MAX_BYTES + 1)
    if not payload or len(payload) > MAX_BYTES:
        raise ValueError("Invalid input size")
    from PIL import Image, ImageOps
    from rembg import new_session, remove
    Image.MAX_IMAGE_PIXELS = 20_000_000
    with Image.open(io.BytesIO(payload)) as image:
        if image.width * image.height > 20_000_000:
            raise ValueError("Image too large")
        image = ImageOps.exif_transpose(image).convert("RGB")
        image.thumbnail((2048, 2048))
        canonical = io.BytesIO()
        image.save(canonical, format="PNG")
    session = new_session("u2net", providers=["CPUExecutionProvider"])
    # This path uses the ONNX mask directly, never pymatting's optional Numba JIT.
    # Keep these options explicit: enabling matting requires separate performance review.
    result = remove(canonical.getvalue(), session=session, alpha_matting=False, post_process_mask=False)
    if not result or len(result) > MAX_BYTES:
        raise ValueError("Invalid output size")
    sys.stdout.buffer.write(result)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        # Do not include source bytes, paths, environment or model internals in logs.
        sys.stderr.write("rembg segmentation failed\n")
        sys.exit(1)
