"""Export neutral and seated meshes of the same SMPL body."""

import argparse
import json
from pathlib import Path
import sys

import numpy as np
import torch
import trimesh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from seatfit3d.legacy_smpl import load_smpl


def flexion_deg(joints: np.ndarray, hip: int, knee: int, ankle: int) -> float:
    upper = joints[hip] - joints[knee]
    lower = joints[ankle] - joints[knee]
    internal = np.arctan2(np.linalg.norm(np.cross(upper, lower)), np.dot(upper, lower))
    return float(180 - np.rad2deg(internal))


def show_seated(vertices: np.ndarray, faces: np.ndarray, joints: np.ndarray, parents: np.ndarray) -> None:
    import open3d as o3d

    mesh = o3d.geometry.TriangleMesh(
        o3d.utility.Vector3dVector(vertices),
        o3d.utility.Vector3iVector(faces),
    )
    mesh.compute_vertex_normals()
    mesh.paint_uniform_color([0.68, 0.76, 0.86])
    edges = np.column_stack((parents[1:], np.arange(1, len(parents))))
    skeleton = o3d.geometry.LineSet(
        o3d.utility.Vector3dVector(joints),
        o3d.utility.Vector2iVector(edges),
    )
    skeleton.paint_uniform_color([0.94, 0.34, 0.13])
    o3d.visualization.draw_geometries(
        [mesh, skeleton],
        window_name="SeatFit3D | SMPL seated",
        front=[0.80, 0.05, 0.60],
        lookat=joints[0],
        up=[0.0, 1.0, 0.0],
        zoom=0.75,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", required=True, type=Path, help="Trusted original SMPL .pkl file")
    parser.add_argument("--output", type=Path, default=ROOT / "outputs" / "demo_seated")
    parser.add_argument("--show", action="store_true", help="Open the seated preview in Open3D")
    options = parser.parse_args()
    model = load_smpl(options.model)
    options.output.mkdir(parents=True, exist_ok=True)

    standing = torch.zeros((1, 23, 3))
    seated = standing.clone()
    # Pose excludes the pelvis. Positive rotations about X flex the knees.
    seated[0, [0, 1], 0] = -torch.pi / 2
    seated[0, [3, 4], 0] = torch.pi / 2

    report = {"model_family": "SMPL", "pose_source": "synthetic", "poses": {}}
    with torch.inference_mode():
        for name, pose in (("standing", standing), ("seated", seated)):
            result = model(body_pose=pose.flatten(1))
            vertices = result.vertices[0].numpy()
            joints = result.joints[0, :24].numpy()
            if not np.isfinite(vertices).all() or not np.isfinite(joints).all():
                raise ValueError(f"Non-finite mesh or joints in {name} pose.")
            mesh = trimesh.Trimesh(vertices=vertices, faces=model.faces, process=False)
            mesh.export(options.output / f"{name}.ply")
            np.save(options.output / f"{name}_joints.npy", joints, allow_pickle=False)
            left = flexion_deg(joints, 1, 4, 7)
            right = flexion_deg(joints, 2, 5, 8)
            report["poses"][name] = {
                "left_knee_flexion_deg": round(left, 2),
                "right_knee_flexion_deg": round(right, 2),
                "left_minus_right_deg": round(left - right, 2),
            }

    report_path = options.output / "measurements.json"
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(report_path)
    print(json.dumps(report["poses"], indent=2))
    if options.show:
        show_seated(vertices, model.faces, joints, model.parents.numpy())


if __name__ == "__main__":
    main()
