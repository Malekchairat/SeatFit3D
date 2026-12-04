# Structure du projet

## Classification

**Application fullstack locale** : serveur Python/FastAPI et client HTML/CSS/JavaScript statique dans le même paquet. Le dépôt contient aussi trois commandes CLI autonomes. Ce n'est pas un monorepo ni une bibliothèque installable.

## Arborescence et couches

| Zone | Contenu actif | Rôle |
|---|---:|---|
| `src/seatfit3d/` | 5 fichiers Python | API, calculs 3D, projection cinéma et chargement des modèles |
| `src/seatfit3d/static/` | 6 fichiers (2 HTML, 2 JS, 2 CSS) | Interface de simulation/import et écran cinéma |
| `scripts/` | 4 fichiers Python | Lancement web, démo SMPL, évaluation du poids, diagnostic |
| `tests/` | 1 fichier Python | Tests des angles, import maillage, simulation et benchmark |
| `configs/` | 0 fichier fonctionnel | Répertoire réservé, seul `.gitkeep` est présent |
| `data/synthetic/`, `data/external/` | 0 donnée versionnée | Emplacements réservés, seulement `.gitkeep` |
| `models/smplx/` | 0 modèle versionné | Emplacement réservé, seulement `.gitkeep` |
| `outputs/` | sortie locale | Exports/rapports générés; non inclus dans le code source |

Comptage statique des fichiers actifs : 10 fichiers Python (5 modules du paquet, 4 scripts et 1 fichier de test), 6 ressources web, 1 configuration VS Code. Les caches `__pycache__`, `.venv` et sorties générées sont exclus. Les deux fichiers `.gitkeep` sont des marqueurs de répertoires, pas du code.

## Architecture par responsabilité

1. **Démarrage et composition** — `scripts/run_app.py` choisit le modèle, configure PyTorch et démarre Uvicorn sur l'interface loopback.
2. **Présentation/API** — `src/seatfit3d/web.py` instancie FastAPI, sert les deux pages et les assets, valide les requêtes et expose les routes JSON.
3. **Calcul métier/3D** — `src/seatfit3d/analysis.py` crée les corps SMPL/SMPL-X, mesure les poses, dégrade les maillages et calcule les écarts.
4. **Adaptation au modèle historique** — `src/seatfit3d/legacy_smpl.py` charge le fichier SMPL historique `.pkl`; le modèle SMPL-X `.npz` est chargé via `smplx`.
5. **Vue cinéma** — `src/seatfit3d/cinema.py` prépare une projection de profil consommée par `/api/cinema`.
6. **Client web** — `static/index.html` et `app.js` forment l'atelier (simulateur, robustesse, import); `cinema.html` et `cinema.js` forment l'outil de visibilité de salle.
7. **Commandes autonomes** — `demo_seated.py`, `evaluate_weight.py` et `check_environment.py`.

## Entrées et surfaces externes

- Démarrage local : `python scripts/run_app.py [--model PATH] [--port PORT] [--no-browser]`; écoute par défaut sur `127.0.0.1:8000`.
- Pages : `GET /` (coupe de salle), `GET /atelier` (atelier).
- API : `GET /api/status`, `GET /api/cinema`, `POST /api/simulate`, `POST /api/benchmark`, `POST /api/import`.
- Ressources statiques : préfixe `/static`; JavaScript Plotly local via `GET /plotly.js`.
- CLI additionnelles : `scripts/demo_seated.py`, `scripts/evaluate_weight.py`, `scripts/check_environment.py`.

## Domaines fonctionnels

- Mesures posturales et anthropométriques sur maillages humains paramétriques.
- Simulation d'erreurs de reconstruction : bruit de surface, bruit articulaire, échelle et occultation.
- Banc d'essai reproductible : erreur absolue moyenne, biais et disponibilité.
- Import et visualisation de maillages OBJ/PLY.
- Visibilité de l'écran d'une salle à partir de profils SMPL/SMPL-X.
- Évaluation exploratoire du poids à partir de mensurations; diagnostic de l'environnement Python.

## Configuration et limites observées

- `requirements.txt` est le manifeste de dépendances; aucun fichier de verrouillage, manifeste de paquet, configuration de base de données, pipeline CI ou configuration de déploiement n'a été trouvé dans le périmètre inspecté.
- `.vscode/settings.json` sélectionne `.venv/Scripts/python.exe` et ajoute `src` au chemin d'analyse Python.
- `configs/` ne contient pas de configuration active. Les paramètres de poses et de perturbations sont constants dans le code Python.
- Aucune base de données, authentification, stockage applicatif persistant ou appel à un service externe n'est présent dans les parcours inspectés.
- Les fichiers de modèles SMPL/SMPL-X et les jeux de données sont locaux et absents des emplacements réservés du dépôt au moment de l'analyse.
