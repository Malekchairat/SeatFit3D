"""Evaluate a body-mass regression on supplied real measurements."""

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.dummy import DummyRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold, cross_val_predict
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = ["stature_cm", "waist_cm", "hips_cm", "volume_l"]


def evaluate(data: pd.DataFrame) -> dict:
    required = ["subject_id", "weight_kg", *FEATURES]
    missing = sorted(set(required).difference(data.columns))
    if missing:
        raise ValueError(f"Colonnes manquantes {', '.join(missing)}")
    if data["subject_id"].isna().any() or data["subject_id"].nunique() < 5:
        raise ValueError("Au moins cinq identifiants de personnes renseignés et distincts sont nécessaires.")
    numeric = data[required[1:]].apply(pd.to_numeric, errors="raise")
    if not np.isfinite(numeric).to_numpy().all() or (numeric <= 0).to_numpy().any():
        raise ValueError("Le poids mesuré et les dimensions doivent être numériques, finis et positifs.")
    # Each person contributes once, even if the data contains several reconstructions.
    subjects = numeric.groupby(data["subject_id"]).mean()
    measurements = subjects[FEATURES]
    actual = subjects["weight_kg"].to_numpy()
    folds = GroupKFold(n_splits=5)
    results = {}
    for name, estimator in {
        "baseline_mean": DummyRegressor(strategy="mean"),
        "ridge": make_pipeline(StandardScaler(), Ridge(alpha=1)),
    }.items():
        estimates = cross_val_predict(estimator, measurements, actual, groups=subjects.index, cv=folds)
        error = estimates - actual
        results[name] = {"mae_kg": float(np.abs(error).mean()), "bias_kg": float(error.mean()),
                         "rmse_kg": float(np.sqrt(np.mean(error ** 2)))}
    return {"subjects": len(subjects), "folds": 5, "metrics": results}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, help="CSV contenant les mensurations et les poids mesurés")
    parser.add_argument("--output", type=Path, help="Chemin facultatif du rapport JSON")
    options = parser.parse_args()
    try:
        result = evaluate(pd.read_csv(options.csv))
    except (ValueError, OSError) as error:
        parser.error(str(error))
    report = json.dumps(result, indent=2) + "\n"
    if options.output:
        options.output.parent.mkdir(parents=True, exist_ok=True)
        options.output.write_text(report, encoding="utf-8")
    print(report, end="")


if __name__ == "__main__":
    main()
