"""Launch SeatFit3D on the loopback interface."""

import argparse
import socket
from functools import partial
from pathlib import Path
import sys
from threading import Timer
import webbrowser

import torch
import uvicorn

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from seatfit3d.web import create_app


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, help="Trusted legacy SMPL .pkl or SMPL-X .npz")
    parser.add_argument("--port", type=int)
    parser.add_argument("--no-browser", action="store_true")
    options = parser.parse_args()
    default_model = ROOT / "models" / "smplx" / "SMPLX_NEUTRAL.npz"
    model = options.model or (default_model if default_model.is_file() else None)
    if model is None:
        existing = Path.home() / "Downloads/SMPL_python_v.1.1.0/SMPL_python_v.1.1.0/smpl/models/basicmodel_neutral_lbs_10_207_0_v1.1.0.pkl"
        if existing.is_file():
            model = existing
    if model is not None and (not model.is_file() or model.suffix.lower() not in {".pkl", ".npz"}):
        parser.error("--model doit désigner un fichier SMPL .pkl ou SMPL-X .npz existant.")
    torch.set_num_threads(2)
    app = create_app(model)
    with socket.socket() as listener:
        try:
            listener.bind(("127.0.0.1", options.port if options.port is not None else 8016))
        except OSError:
            if options.port is not None:
                raise
            listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        print(f"SeatFit3D Cinema: http://127.0.0.1:{port}", flush=True)
        if not options.no_browser:
            timer = Timer(1.3, partial(webbrowser.open, f"http://127.0.0.1:{port}"))
            timer.daemon = True
            timer.start()
        uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port)).run(sockets=[listener])


if __name__ == "__main__":
    main()
