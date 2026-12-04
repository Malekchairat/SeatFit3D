"""Posture, surface measurements and controlled reconstruction errors."""

from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
import torch
import trimesh
from smplx import SMPLX

from .legacy_smpl import load_smpl


@dataclass(frozen=True)
class Body:
    vertices: np.ndarray
    faces: np.ndarray
    joints: np.ndarray | None
    parents: np.ndarray | None

    def mesh(self) -> trimesh.Trimesh:
        return trimesh.Trimesh(self.vertices, self.faces, process=False)


# Hip and knee flexion, trunk lean, and head tilt, in degrees.
POSES = {
    "standing": (0, 0, 0, 0, 0, 0, 0),
    "upright": (90, 90, 90, 90, 0, 0, 0),
    "forward": (90, 90, 95, 95, 25, 0, 12),
    "reclined": (80, 80, 100, 100, -15, 0, -8),
    "asymmetric": (85, 105, 75, 105, 8, 14, 8),
}

LABELS = {
    "knee_left": ("Flexion genou gauche", "°"),
    "knee_right": ("Flexion genou droit", "°"),
    "hip_left": ("Flexion hanche gauche", "°"),
    "hip_right": ("Flexion hanche droite", "°"),
    "trunk_forward": ("Inclinaison avant du tronc", "°"),
    "trunk_lateral": ("Inclinaison latérale du tronc", "°"),
    "knee_asymmetry": ("Asymétrie genoux G − D", "°"),
    "hip_asymmetry": ("Asymétrie hanches G − D", "°"),
    "shoulder_asymmetry": ("Écart vertical épaules G − D", "cm"),
    "pelvis_asymmetry": ("Écart vertical hanches G − D", "cm"),
    "thigh_left": ("Longueur cuisse gauche", "cm"),
    "thigh_right": ("Longueur cuisse droite", "cm"),
    "shin_left": ("Longueur jambe gauche", "cm"),
    "shin_right": ("Longueur jambe droite", "cm"),
    "stature": ("Stature en pose de référence", "cm"),
    "waist": ("Circonférence à hauteur de taille", "cm"),
    "hips": ("Circonférence à hauteur des hanches", "cm"),
    "volume": ("Volume du maillage de référence", "L"),
}


def load_model(path: Path):
    if path.suffix.lower() == ".npz":
        return SMPLX(str(path), ext="npz", use_pca=False).eval()
    return load_smpl(path)


def pose_rotations(pose: tuple, joint_count: int = 21) -> torch.Tensor:
    if len(pose) == 6:
        pose = (*pose, 0)
    hip_l, hip_r, knee_l, knee_r, forward, lateral, head_tilt = pose
    rotations = torch.zeros((2, joint_count, 3))
    rotations[1, [0, 1, 3, 4], 0] = torch.deg2rad(
        torch.tensor([-hip_l, -hip_r, knee_l, knee_r], dtype=torch.float32)
    )
    rotations[1, [2, 5, 8], 0] = np.deg2rad(forward / 3)
    rotations[1, [2, 5, 8], 2] = np.deg2rad(lateral / 3)
    rotations[1, 11, 0] = np.deg2rad(head_tilt)
    return rotations


def bodies(model, pose: tuple, shape: tuple) -> tuple[Body, Body]:
    """Run both poses in one batch; the parameters of body shape are shared."""
    rotations = pose_rotations(pose, model.NUM_BODY_JOINTS)
    betas = torch.zeros((2, model.num_betas))
    betas[:, :len(shape)] = torch.tensor(shape)
    options = {}
    if isinstance(model, SMPLX):
        options = {
            "jaw_pose": torch.zeros((2, 3)),
            "leye_pose": torch.zeros((2, 3)),
            "reye_pose": torch.zeros((2, 3)),
            "left_hand_pose": torch.zeros((2, 45)),
            "right_hand_pose": torch.zeros((2, 45)),
            "expression": torch.zeros((2, model.num_expression_coeffs)),
        }
    with torch.inference_mode():
        result = model(body_pose=rotations.flatten(1), betas=betas,
                       global_orient=torch.zeros((2, 3)), transl=torch.zeros((2, 3)), **options)
    count = min(24, len(model.parents)) if not isinstance(model, SMPLX) else 22
    parents = model.parents[:count].numpy()
    return tuple(Body(result.vertices[i].numpy(), model.faces, result.joints[i, :count].numpy(), parents)
                 for i in range(2))


def flexion(upper_tip: np.ndarray, joint: np.ndarray, lower_tip: np.ndarray) -> float | None:
    first, second = upper_tip - joint, lower_tip - joint
    if min(np.linalg.norm(first), np.linalg.norm(second)) < 1e-7:
        return None
    return float(180 - np.degrees(np.arctan2(np.linalg.norm(np.cross(first, second)), first @ second)))


def difference(left: float | None, right: float | None) -> float | None:
    return left - right if left is not None and right is not None else None


def circumference(body: Body, height: float, center: np.ndarray) -> float | None:
    if not len(body.faces):
        return None
    section = body.mesh().section([0, 1, 0], [0, height, 0])
    if section is None:
        return None
    curves = [curve for curve in section.discrete if len(curve) > 3 and np.allclose(curve[0], curve[-1])]
    if not curves:
        return None
    # Pick the closed curve that encloses the torso landmark in the XZ plane.
    from matplotlib.path import Path as Polygon

    enclosing = [curve for curve in curves if Polygon(curve[:, [0, 2]]).contains_point(center[[0, 2]])]
    if not enclosing:
        return None
    return float(max(np.linalg.norm(np.diff(curve, axis=0), axis=1).sum() for curve in enclosing) * 100)


def measure(posed: Body, canonical: Body | None) -> dict[str, float | None]:
    values = dict.fromkeys(LABELS)
    joints = posed.joints
    if joints is not None:
        hips, shoulders = joints[[1, 2]].mean(0), joints[[16, 17]].mean(0)
        trunk = shoulders - hips
        for side, hip, knee, ankle in (("left", 1, 4, 7), ("right", 2, 5, 8)):
            values[f"knee_{side}"] = flexion(joints[hip], joints[knee], joints[ankle])
            sagittal = np.array([0, 1, 1])
            values[f"hip_{side}"] = flexion(
                (joints[hip] + trunk) * sagittal, joints[hip] * sagittal, joints[knee] * sagittal
            )
            values[f"thigh_{side}"] = float(np.linalg.norm(joints[hip] - joints[knee]) * 100)
            values[f"shin_{side}"] = float(np.linalg.norm(joints[knee] - joints[ankle]) * 100)
        if np.linalg.norm(trunk) > 1e-7:
            values["trunk_forward"] = float(np.degrees(np.arctan2(trunk[2], trunk[1])))
            values["trunk_lateral"] = float(np.degrees(np.arctan2(-trunk[0], trunk[1])))
        values["shoulder_asymmetry"] = float((joints[16, 1] - joints[17, 1]) * 100)
        values["pelvis_asymmetry"] = float((joints[1, 1] - joints[2, 1]) * 100)
        for name in ("knee", "hip"):
            values[f"{name}_asymmetry"] = difference(values[f"{name}_left"], values[f"{name}_right"])

    if canonical is not None and len(canonical.faces) and len(canonical.vertices):
        mesh = canonical.mesh()
        if mesh.is_watertight:
            values["stature"] = float(np.ptp(canonical.vertices[:, 1]) * 100)
        if mesh.is_volume:
            values["volume"] = float(mesh.volume * 1000)
        if canonical.joints is not None:
            reference = canonical.joints
            pelvis = reference[0]
            hip_center = reference[[1, 2]].mean(0)
            waist_center = (pelvis + reference[6]) / 2
            hip_section = 0.65 * pelvis + 0.35 * hip_center
            values["waist"] = circumference(canonical, waist_center[1], waist_center)
            values["hips"] = circumference(canonical, hip_section[1], hip_section)
    return {name: round(value, 3) if value is not None else None for name, value in values.items()}


def degrade(body: Body, kind: str, level: float, seed: int) -> Body:
    """Apply one noise source so that its effects can be attributed."""
    rng = np.random.default_rng(seed)
    if kind == "surface":
        return replace(body, vertices=body.vertices + rng.normal(0, level / 100, body.vertices.shape))
    if kind == "joints" and body.joints is not None:
        return replace(body, joints=body.joints + rng.normal(0, level / 100, body.joints.shape))
    if kind == "scale":
        scale = 1 + level / 100
        return replace(body, vertices=body.vertices * scale,
                       joints=None if body.joints is None else body.joints * scale)
    if kind == "occlusion" and level:
        cut = np.quantile(body.vertices[:, 1], level / 100)
        keep = body.vertices[:, 1] >= cut
        retained_faces = body.faces[keep[body.faces].all(axis=1)]
        used = np.unique(retained_faces)
        indices = np.full(len(keep), -1, dtype=int)
        indices[used] = np.arange(len(used))
        return replace(body, faces=indices[retained_faces], vertices=body.vertices[used])
    return body
