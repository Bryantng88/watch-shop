"""CI/build acceptance only: explicitly downloads model, tests binary CLI protocol.
Synthetic shape is not evidence of watch segmentation quality.
"""
import argparse
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
from PIL import Image, ImageDraw

parser = argparse.ArgumentParser()
parser.add_argument("--installed-model", type=Path)
args = parser.parse_args()

with tempfile.TemporaryDirectory(prefix="rembg-cpu-smoke-") as folder:
    model_dir = str(args.installed_model or Path(folder) / "models")
    if args.installed_model is None:
        setup_env = {**os.environ, "U2NET_HOME": model_dir, "OMP_NUM_THREADS": "1"}
        subprocess.run([sys.executable, "-c", "from rembg import new_session; new_session('u2net', providers=['CPUExecutionProvider'])"], env=setup_env, check=True, timeout=180)
    digest = hashlib.sha256((Path(model_dir) / "u2net.onnx").read_bytes()).hexdigest()
    if args.installed_model is not None:
        assert (Path(model_dir) / "u2net.sha256").read_text().strip() == digest
    image = Image.new("RGB", (512, 512), "white")
    draw = ImageDraw.Draw(image)
    draw.rectangle((225, 30, 287, 482), fill="#54382a")
    draw.ellipse((140, 140, 372, 372), fill="#b7b9b9", outline="#333333", width=5)
    draw.ellipse((152, 152, 360, 360), fill="#eee9d7", outline="#333333", width=3)
    draw.line((256, 256, 256, 180), fill="black", width=5)
    draw.line((256, 256, 310, 280), fill="black", width=5)
    source = io.BytesIO()
    image.save(source, format="PNG")
    child_env = {"PATH": os.environ.get("PATH", ""), "HOME": folder, "U2NET_HOME": model_dir, "WATCH_REMBG_MODEL_SHA256": digest, "OMP_NUM_THREADS": "1", "OPENBLAS_NUM_THREADS": "1", "MKL_NUM_THREADS": "1", "NUMBA_DISABLE_JIT": "1"}
    command = [sys.executable, "-I", str(Path(__file__).with_name("segment.py"))]
    started = time.monotonic()
    result = subprocess.run(command, input=source.getvalue(), env=child_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=90, check=True)
    with Image.open(io.BytesIO(result.stdout)) as output:
        assert output.format == "PNG" and output.mode == "RGBA"
        assert output.size == (512, 512)
    invalid = subprocess.run(command, input=b"not an image", env=child_env, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15)
    assert invalid.returncode != 0 and not invalid.stdout
    print(json.dumps({"cpu_protocol": "passed", "offline_installed_model": args.installed_model is not None, "seconds": round(time.monotonic() - started, 2), "model_sha256": digest, "watch_photo_quality": "not evaluated"}))

