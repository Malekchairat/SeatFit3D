"""Verify that the 3D stack runs on CPU and report model availability."""

from importlib import import_module
from importlib.metadata import version
from pathlib import Path
import sys


DEPENDENCIES = {
    "numpy": "numpy",
    "scipy": "scipy",
    "pandas": "pandas",
    "matplotlib": "matplotlib",
    "scikit-learn": "sklearn",
    "pytest": "pytest",
    "torch": "torch",
    "smplx": "smplx",
    "open3d": "open3d",
    "trimesh": "trimesh",
}


def main() -> None:
    """Import dependencies and exercise both mesh libraries without a GUI."""
    print(f"Python {sys.version.split()[0]} — {sys.executable}", flush=True)
    modules = {}
    for distribution, module in DEPENDENCIES.items():
        modules[module] = import_module(module)
        print(f"{distribution} {version(distribution)}", flush=True)

    vertices = modules["torch"].tensor(
        [[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0]],
        device="cpu",
    ).numpy()
    faces = [[0, 1, 2]]
    trimesh_mesh = modules["trimesh"].Trimesh(vertices=vertices, faces=faces)
    open3d = modules["open3d"]
    open3d_mesh = open3d.geometry.TriangleMesh(
        open3d.utility.Vector3dVector(vertices),
        open3d.utility.Vector3iVector(faces),
    )
    if trimesh_mesh.area != 0.5 or open3d_mesh.get_surface_area() != 0.5:
        raise RuntimeError("Unexpected result from the CPU mesh check.")
    print("CPU tensor and mesh area check passed.")

    root = Path(__file__).resolve().parents[1]
    model = Path("models/smplx/SMPLX_NEUTRAL.npz")
    status = "present" if (root / model).is_file() else "missing"
    print(f"SMPL-X model: {status} ({model.as_posix()})")


if __name__ == "__main__":
    main()
