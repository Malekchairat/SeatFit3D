# Stack technique existante

## Langage et exécution

- Python 3.13 est l'environnement décrit dans le README et l'interpréteur VS Code est configuré vers `.venv/Scripts/python.exe`.
- Traitement CPU; le lanceur règle le nombre de threads PyTorch à 2. Le service Uvicorn écoute sur `127.0.0.1` par défaut, port 8000.
- Client navigateur natif en JavaScript, HTML et CSS; aucun framework frontend ni chaîne de compilation frontend.

## Frameworks et dépendances déclarées

Versions directement épinglées dans `requirements.txt` :

| Dépendance | Version | Utilisation repérée |
|---|---:|---|
| torch | 2.9.0 | Inférence CPU et tenseurs |
| smplx | 0.1.28 | Modèles SMPL-X/SMPL et identifiants de sommets |
| open3d | 0.20.0 | Vérification environnement et visualiseur optionnel de la démo |
| trimesh | 5.2.2 | Maillages, sections, mesures de surface/volume et export |
| numpy | 2.3.5 | Calcul numérique et tableaux |
| scipy | 1.16.3 | Matrices creuses, enveloppe convexe et utilitaires scientifiques |
| pandas | 2.3.3 | Lecture et agrégation des données CSV |
| matplotlib | 3.10.8 | Test point-dans-polygone de coupe |
| scikit-learn | 1.8.0 | Régression Ridge, baseline et validation croisée |
| pytest | 9.0.2 | Tests |
| fastapi | 0.115.0 | Application HTTP et validation des routes |
| uvicorn | 0.30.6 | Serveur ASGI |
| plotly | 6.5.2 | Visualisation 3D/graphes; bundle JS servi localement |
| httpx | 0.28.1 | Client de test FastAPI |

Pydantic est utilisé via FastAPI (modèles `BaseModel`, `Field`, `field_validator`); sa version n'est pas épinglée directement dans le manifeste. Pillow est importé par le module de projection cinéma, mais n'est pas explicitement listé dans `requirements.txt`.

## Outils, conventions et versions

- Installation Python par `pip`; la documentation recommande Python 3.13 et un environnement virtuel Windows. PyTorch CPU est installé depuis son index dédié avant `requirements.txt`.
- Aucun `pyproject.toml`, `setup.py`, fichier de lock, fichier Node/package.json, compilateur frontend, ni version minimale Python déclarée par métadonnées n'a été repéré.
- Formats d'entrée : modèle SMPL `.pkl` et SMPL-X `.npz`; maillages OBJ/PLY; articulations JSON; données CSV pour l'évaluation du poids.

## API/framework wiring et limites de connaissance

- FastAPI déclare les routes dans `src/seatfit3d/web.py`; `/static` est monté sur le dossier des assets et `/plotly.js` fournit le JavaScript embarqué de Plotly.
- Le code utilise des routes synchrones (`def`) et un modèle chargé au démarrage. Il n'y a pas de couche ORM, de base de données, de messagerie ni de client d'API externe identifié.
- Aucun usage d'API explicitement dépréciée ou d'élément EOL n'a été identifié lors de la lecture statique. Le statut de maintenance/EOL des versions n'a pas été vérifié auprès de sources externes; ce rapport ne le certifie donc pas.
