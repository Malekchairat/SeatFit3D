"""Side-view projection of a seated mesh, in centimetres relative to its seat."""
import base64
import io

import numpy as np
from PIL import Image, ImageDraw
from scipy.spatial import ConvexHull
from smplx.vertex_ids import vertex_ids


def seat_origin(body):
    v = body.vertices
    hip = body.joints[[1, 2]].mean(axis=0)
    near_hip = (abs(v[:, 2] - hip[2]) < .13) & (abs(v[:, 1] - hip[1]) < .22)
    seat_y = v[near_hip, 1].min()
    return np.array([hip[0], seat_y, hip[2]])


def spectator(body, family):
    v = body.vertices
    relative = (v - seat_origin(body)) * 100
    profile = relative[:, [2, 1]]
    ids = vertex_ids[family]
    eye = profile[[ids["leye"], ids["reye"]]].mean(axis=0)
    head = profile[v[:, 1] >= v[:, 1].max() - .20]
    outline = head[ConvexHull(head).vertices]
    low, high = profile.min(axis=0), profile.max(axis=0)
    size = np.ceil((high - low) * 3).astype(int) + 2
    pixels = ((profile - low) * [3, -3] + [0, size[1] - 1]).astype(int)
    img = Image.new("RGBA", tuple(size))
    draw = ImageDraw.Draw(img)
    for triangle in pixels[body.faces]:
        draw.polygon([tuple(p) for p in triangle.tolist()], fill="#afbcb8")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return {"eye": eye.tolist(), "eyeX": float(relative[[ids["leye"], ids["reye"]], 0].mean()),
            "head": outline.tolist(), "bounds": [*low.tolist(), *high.tolist()],
            "image": "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()}
