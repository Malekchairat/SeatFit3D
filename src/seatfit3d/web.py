"""Local SeatFit3D API and browser interface."""

import base64
from functools import lru_cache
import io
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
import numpy as np
from plotly.offline import get_plotlyjs
from pydantic import BaseModel, Field, field_validator
import trimesh

from .analysis import Body, LABELS, POSES, bodies, degrade, load_model, measure

Noise = Literal["surface", "joints", "scale", "occlusion"]
MAX_LEVEL = {"surface": 5, "joints": 10, "scale": 20, "occlusion": 50}
LEVELS = {"surface": (0.2, 0.5, 1, 2), "joints": (0.5, 1, 2, 4),
          "scale": (1, 3, 5, 10), "occlusion": (5, 15, 25, 40)}
STATIC = Path(__file__).with_name("static")


class Simulation(BaseModel):
    pose: str = "upright"
    custom: tuple[float, float, float, float, float, float, float] | tuple[float, float, float, float, float, float] | None = None
    shape: tuple[float, float, float] = (0, 0, 0)
    kind: Noise = "surface"
    level: float = Field(0, ge=0, le=50)
    seed: int = Field(42, ge=0, le=100_000)

    @field_validator("shape", "custom")
    @classmethod
    def validate_parameters(cls, value, info):
        maximum = 3 if info.field_name == "shape" else 135
        if value is not None and not all(-maximum <= x <= maximum for x in value):
            raise ValueError(f"Les paramètres doivent être compris entre {-maximum} et {maximum}.")
        if info.field_name == "custom" and value is not None and len(value) == 7 and abs(value[6]) > 45:
            raise ValueError("L’inclinaison de la tête doit rester entre -45 et 45 degrés.")
        return value


class Benchmark(BaseModel):
    kind: Noise = "surface"
    trials: int = Field(4, ge=2, le=12)
    seed: int = Field(42, ge=0, le=100_000)


class UploadedMesh(BaseModel):
    file_type: Literal["obj", "ply"]
    content: str = Field(max_length=14_000_000)
    unit: Literal["m", "cm", "mm"] = "m"
    joints: list[tuple[float, float, float]] | None = Field(None, min_length=22, max_length=24)
    canonical: bool = False


def geometry(body: Body) -> dict:
    joints = body.joints
    edges = [] if body.parents is None else [[int(parent), i] for i, parent in enumerate(body.parents) if parent >= 0]
    return {"vertices": body.vertices.round(6).tolist(), "faces": body.faces.tolist(),
            "joints": None if joints is None else joints.round(6).tolist(), "edges": edges}


def comparisons(clean: dict, changed: dict) -> list[dict]:
    return [
        {"id": key, "label": label, "unit": unit, "reference": clean[key], "observed": changed[key],
         "delta": None if clean[key] is None or changed[key] is None else round(changed[key] - clean[key], 3)}
        for key, (label, unit) in LABELS.items()
    ]


def create_app(model_path: Path | None) -> FastAPI:
    web = FastAPI(title="SeatFit3D")
    web.mount("/static", StaticFiles(directory=STATIC), name="static")
    model = load_model(model_path) if model_path is not None else None

    @lru_cache(maxsize=32)
    def simulation_bodies(pose, shape):
        return bodies(model, pose, shape)

    @web.get("/", include_in_schema=False)
    def home():
        return FileResponse(STATIC / "cinema.html")

    @web.get("/atelier", include_in_schema=False)
    def atelier():
        return FileResponse(STATIC / "cinema.html")

    @web.get("/spectateurs", include_in_schema=False)
    def spectators():
        return FileResponse(STATIC / "index.html")

    cinema_poses = {
        "upright": ("upright", (0., 0., 0.)), "forward": ("forward", (0., 0., 0.)),
        "reclined": ("reclined", (0., 0., 0.)), "other": ("upright", (1.8, -.6, .8)),
    }

    @web.get("/api/cinema/mesh/{profile}")
    @lru_cache(maxsize=4)
    def cinema_mesh(profile: str, tilt: int | None = None):
        from .cinema import seat_origin, spectator
        if profile not in cinema_poses:
            raise HTTPException(404, "Spectateur inconnu")
        if model is None:
            raise HTTPException(409, "Modèle requis")
        pose, shape = cinema_poses[profile]
        if tilt is not None and not -45 <= tilt <= 45:
            raise HTTPException(422, "Inclinaison hors plage")
        angles = POSES[pose] if tilt is None else (*POSES[pose][:6], tilt)
        _, body = simulation_bodies(angles, shape)
        family = "smplx" if model_path.suffix.lower() == ".npz" else "smplh"
        return {"v": ((body.vertices - seat_origin(body)) * 100).round(3).tolist(),
                "f": body.faces.tolist(), "profile": spectator(body, family)}

    @web.get("/api/cinema")
    @lru_cache(maxsize=1)
    def cinema():
        from .cinema import spectator
        if model is None:
            raise HTTPException(409, "Lance la plateforme avec le fichier modèle pour simuler la salle.")
        family = "smplx" if model_path.suffix.lower() == ".npz" else "smplh"
        profiles = {}
        for name, (pose, shape) in cinema_poses.items():
            _, body = simulation_bodies(POSES[pose], shape)
            profiles[name] = spectator(body, family)
        return profiles

    @web.get("/plotly.js", include_in_schema=False)
    def plotly():
        return Response(get_plotlyjs(), media_type="application/javascript",
                        headers={"Cache-Control": "public, max-age=86400"})

    @web.get("/api/status")
    def status():
        family = None if model_path is None else ("SMPL-X" if model_path.suffix.lower() == ".npz" else "SMPL")
        return {"model": family, "poses": POSES, "limits": MAX_LEVEL, "levels": LEVELS}

    @web.post("/api/simulate")
    def simulate(options: Simulation):
        if model is None:
            raise HTTPException(409, "Lance SeatFit3D avec --model pour utiliser le simulateur.")
        pose = options.custom if options.custom is not None else POSES.get(options.pose)
        if pose is None or options.level > MAX_LEVEL[options.kind]:
            raise HTTPException(422, "Pose ou niveau de perturbation hors plage.")
        canonical, posed = simulation_bodies(pose, options.shape)
        changed = degrade(posed, options.kind, options.level, options.seed)
        changed_canonical = degrade(canonical, options.kind, options.level, options.seed + 1)
        return {"geometry": geometry(changed), "reference": geometry(posed),
                "measures": comparisons(measure(posed, canonical), measure(changed, changed_canonical))}

    @web.post("/api/benchmark")
    def benchmark(options: Benchmark):
        if model is None:
            raise HTTPException(409, "Un modèle SMPL ou SMPL-X est nécessaire pour le banc d’essai.")
        rng = np.random.default_rng(options.seed)
        poses = list(POSES.values())[1:]
        samples = []
        for i in range(options.trials):
            shape = tuple(rng.uniform(-1.5, 1.5, 3))
            canonical, posed = simulation_bodies(poses[i % len(poses)], shape)
            samples.append((canonical, posed, measure(posed, canonical)))
        rows = []
        for level in LEVELS[options.kind]:
            errors = {key: [] for key in LABELS}
            reference_counts = dict.fromkeys(LABELS, 0)
            for i, (canonical, posed, clean) in enumerate(samples):
                seed = options.seed + i * 2
                observed = measure(degrade(posed, options.kind, level, seed),
                                   degrade(canonical, options.kind, level, seed + 1))
                for key in LABELS:
                    if clean[key] is not None:
                        reference_counts[key] += 1
                        if observed[key] is not None:
                            errors[key].append(observed[key] - clean[key])
            for key, (label, unit) in LABELS.items():
                error = np.array(errors[key])
                rows.append({"level": level, "id": key, "label": label, "unit": unit,
                             "mae": round(float(np.abs(error).mean()), 3) if error.size else None,
                             "bias": round(float(error.mean()), 3) if error.size else None,
                             "available": int(error.size), "references": reference_counts[key],
                             "trials": options.trials})
        return {"rows": rows}

    @web.post("/api/import")
    def import_mesh(options: UploadedMesh):
        try:
            buffer = io.BytesIO(base64.b64decode(options.content, validate=True))
            mesh = trimesh.load_mesh(buffer, file_type=options.file_type, process=True, skip_materials=True)
            if not len(mesh.faces) or len(mesh.faces) > 100_000 or len(mesh.vertices) > 70_000:
                raise ValueError("Le maillage doit contenir de 1 à 100 000 faces et au plus 70 000 sommets.")
            factor = {"m": 1, "cm": 0.01, "mm": 0.001}[options.unit]
            vertices = np.asarray(mesh.vertices) * factor
            joints = np.asarray(options.joints) * factor if options.joints is not None else None
            if not np.isfinite(vertices).all() or (joints is not None and not np.isfinite(joints).all()):
                raise ValueError("Le maillage et les articulations doivent contenir des coordonnées finies.")
        except (ValueError, TypeError, IndexError, EOFError, RuntimeError) as error:
            raise HTTPException(422, str(error)) from error
        parents = None if joints is None else np.array(
            [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19, 20, 21][:len(joints)]
        )
        body = Body(vertices, mesh.faces, joints, parents)
        return {"geometry": geometry(body),
                "measures": comparisons(dict.fromkeys(LABELS), measure(body, body if options.canonical else None))}

    return web
