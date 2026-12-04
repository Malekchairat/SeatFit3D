"""Regression tests for units, missing data and the optional real SMPL asset."""

import base64
import os
from pathlib import Path

import numpy as np
import pytest
import torch
import trimesh
from fastapi.testclient import TestClient

from seatfit3d.analysis import LABELS, flexion, pose_rotations
from seatfit3d.web import create_app


def by_id(payload):
    return {row["id"]: row for row in payload["measures"]}


def test_joint_angle_convention():
    axis = np.array([0.0, 1.0, 0.0])
    joint = np.zeros(3)
    assert flexion(axis, joint, -axis) == 0
    assert flexion(axis, joint, np.array([0, 0, 1])) == 90
    assert flexion(axis, joint, joint) is None


def test_head_tilt_rotates_the_neck_joint():
    rotations = pose_rotations((90, 90, 90, 90, 0, 0, 20))
    assert rotations[1, 11, 0].item() == pytest.approx(np.deg2rad(20))
    assert torch.count_nonzero(rotations[0]).item() == 0


@pytest.mark.parametrize("format_name", ["obj", "ply"])
def test_import_with_explicit_units(format_name):
    mesh = trimesh.creation.box(extents=[80, 180, 45])
    mesh_bytes = mesh.export(file_type=format_name)
    if isinstance(mesh_bytes, str):
        mesh_bytes = mesh_bytes.encode()
    client = TestClient(create_app(None))
    assert len(client.get("/api/status").json()["poses"]["upright"]) == 7
    payload = {"file_type": format_name, "content": base64.b64encode(mesh_bytes).decode(),
               "unit": "cm", "canonical": True}
    response = client.post("/api/import", json=payload)
    assert response.is_success, response.text
    result = by_id(response.json())
    assert result["stature"]["observed"] == 180
    assert result["knee_left"]["observed"] is None
    assert client.post("/api/simulate", json={}).status_code == 409
    assert client.post("/api/simulate", json={"custom": [90, 90, 90, 90, 0, 0, 20]}).status_code == 409
    assert client.post("/api/simulate", json={"custom": [90, 90, 90, 90, 0, 0]}).status_code == 409
    assert client.post("/api/simulate", json={"custom": [90, 90, 90, 90, 0, 0, 50]}).status_code == 422
    assert client.post("/api/import", json={**payload, "content": "??"}).status_code == 422


@pytest.fixture(scope="module")
def model_client():
    path = os.environ.get("SEATFIT3D_TEST_MODEL")
    if not path:
        pytest.skip("Set SEATFIT3D_TEST_MODEL to test with the local body model.")
    torch.set_num_threads(2)
    return TestClient(create_app(Path(path)))


def test_simulation_scales_dimensions_but_preserves_angles(model_client):
    response = model_client.post("/api/simulate", json={"kind": "scale", "level": 5})
    assert response.is_success, response.text
    rows = by_id(response.json())
    assert rows["stature"]["observed"] == pytest.approx(rows["stature"]["reference"] * 1.05, abs=.005)
    assert rows["knee_left"]["delta"] == pytest.approx(0, abs=.002)
    assert rows["knee_left"]["reference"] > 75


@pytest.mark.parametrize("kind", ["surface", "joints", "scale", "occlusion"])
def test_benchmarks_report_errors_or_availability(model_client, kind):
    response = model_client.post("/api/benchmark", json={"kind": kind, "trials": 3, "seed": 23})
    assert response.is_success, response.text
    rows = response.json()["rows"]
    assert len(rows) == 4 * len(LABELS)
    assert all(0 <= row["available"] <= row["references"] <= 3 for row in rows)
    if kind == "occlusion":
        assert any(row["available"] < row["references"] for row in rows if row["id"] == "stature")
    else:
        assert any(row["mae"] not in (0, None) for row in rows)
