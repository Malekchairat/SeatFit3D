"""Load parameters from the original NumPy/Chumpy SMPL archive."""

from copyreg import _reconstructor
from pathlib import Path
import pickle

import numpy as np
from scipy.sparse import csc_matrix
from smplx import SMPL
from smplx.utils import Struct


class _StoredArray:
    """Receive the serialized state of a plain Chumpy array."""


class _ModelUnpickler(pickle.Unpickler):
    """Accept only the object types found in the legacy SMPL models."""

    def find_class(self, module: str, name: str):
        if (module, name) == ("chumpy.ch", "Ch"):
            return _StoredArray
        if (module, name) == ("scipy.sparse.csc", "csc_matrix"):
            return csc_matrix
        if (module, name) == ("copy_reg", "_reconstructor"):
            return _reconstructor
        if module == "__builtin__" and name in {"object", "set"}:
            return {"object": object, "set": set}[name]
        if (module, name) in {
            ("numpy.core.multiarray", "_reconstruct"),
            ("numpy", "ndarray"),
            ("numpy", "dtype"),
        }:
            return super().find_class(module, name)
        raise pickle.UnpicklingError(f"Unsupported SMPL archive reference: {module}.{name}")


def load_smpl(path: Path) -> SMPL:
    """Load one trusted legacy SMPL model on CPU without installing Chumpy."""
    with path.open("rb") as file:
        archive = _ModelUnpickler(file, encoding="latin1").load()

    parameters = {}
    for name in ("f", "v_template", "shapedirs", "posedirs", "J_regressor", "kintree_table", "weights"):
        value = archive[name]
        if isinstance(value, _StoredArray):
            value = getattr(value, "x", None)
            if not isinstance(value, np.ndarray):
                raise ValueError(f"{name} is not a plain Chumpy array.")
        parameters[name] = value

    return SMPL(model_path=str(path), data_struct=Struct(**parameters)).eval()
