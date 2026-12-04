# SeatFit3D

## Studio cinéma

Sur le PC du projet, double-cliquer sur `Ouvrir-Cinema.cmd`. Le lanceur sélectionne un port libre et ouvre le navigateur. La commande PowerShell équivalente est `.\.venv\Scripts\python.exe scripts/run_app.py`.

La salle (/) permet de régler deux rangées. L’étude (/atelier) reprend les réglages et compare seize associations de profils synthétiques. Une erreur verticale bornée est appliquée aux yeux du spectateur arrière et au contour de tête du spectateur avant. La marge minimale et maximale déterminent si le verdict peut changer. Le CSV contient les paramètres et les deux bornes. Les seize associations forment un jeu de scénarios et ne représentent pas une distribution du public réel. L’espace spectateurs (/spectateurs) contient les outils de posture, de robustesse et d’import.

SeatFit3D étudie la posture assise et les mensurations sur des maillages humains paramétriques. Le simulateur compare les mesures sur une référence complète et sur des reconstructions dégradées ou partielles.

## Application web locale

SeatFit3D utilise FastAPI pour les calculs Python et Plotly pour le maillage interactif et les courbes. Le JavaScript de Plotly est fourni par le paquet Python local. Le lanceur affiche l’adresse locale et ouvre le navigateur. Un port précis peut être choisi avec `--port`.

```powershell
$model = "$env:USERPROFILE\Downloads\SMPL_python_v.1.1.0\SMPL_python_v.1.1.0\smpl\models\basicmodel_neutral_lbs_10_207_0_v1.1.0.pkl"
.\.venv\Scripts\python.exe scripts/run_app.py --model $model
```

- **Simulateur** — cinq poses de départ avec réglage des hanches, genoux, tronc et trois composantes de forme. Les contrôles de surface, d’articulations, d’échelle et d’occultation modifient la pose observée. Le tableau indique les mesures et les écarts signés. Active la superposition pour visualiser la référence.
- **Robustesse** — applique un type de perturbation à quatre niveaux sur plusieurs formes et poses. L’erreur absolue moyenne et le biais sont calculés sur les cas mesurables des deux côtés. La disponibilité affiche le nombre de mesures observées calculables sur le nombre de mesures de référence calculables. Les paramètres et la graine permettent de reproduire l’expérience.
- **Import** — accepte un maillage PLY ou OBJ avec axe Y vertical et axe Z vers l’avant. Déclare les unités et ajoute éventuellement les articulations SMPL sous forme d’un tableau JSON de 22 à 24 triplets. Les angles requièrent les articulations. Pour calculer la stature, indique une pose debout et fournis un maillage fermé. Les circonférences utilisent les coupes fermées au niveau des repères du modèle.
- **Exports** — les trois écrans exportent leurs résultats en CSV. La démo en ligne de commande exporte également les maillages et articulations.

Le simulateur génère des poses avec SMPL. Le bruit et l’occultation s’appliquent à la géométrie ou aux articulations. L’occultation retire les faces recoupant une zone basse et garde les articulations pour isoler l’effet de la surface manquante. Les circonférences utilisent des repères du modèle et demandent une validation sur des mesures physiques pour conclure sur la précision réelle.

L’option `--model` accepte le fichier SMPL d’origine et prévoit le chargement d’un fichier SMPL-X `.npz`. Sans fichier modèle, l’application démarre en mode import.

### Évaluation optionnelle du poids

Utilise un CSV contenant `subject_id,weight_kg,stature_cm,waist_cm,hips_cm,volume_l` avec des poids mesurés. Les répétitions sont agrégées par personne. Le script compare une régression Ridge à une estimation par la moyenne sur cinq plis, en gardant chaque personne dans un seul pli.

```powershell
.\.venv\Scripts\python.exe scripts/evaluate_weight.py data/external/mesures.csv --output outputs/weight_evaluation.json
```

## Démarrage sous Windows

Ouvrir ce dossier dans VS Code. La configuration du projet indique `.venv\Scripts\python.exe`. Si VS Code conserve un autre interpréteur, sélectionner celui-ci avec **Python: Select Interpreter**.

Depuis la racine du projet, lancer le diagnostic.

```powershell
.\.venv\Scripts\python.exe scripts/check_environment.py
```

L'environnement local utilise Python 3.13 et réutilise les bibliothèques validées du Python de la machine. Pour le recréer sur cette même machine, exécuter `py -3.13 -m venv --system-site-packages .venv`.

Sur une autre machine Windows 64 bits, créer un environnement autonome si les dépendances ne sont pas déjà présentes.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install "torch==2.9.0" --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe scripts/check_environment.py
```

## Structure

| Dossier | Rôle |
| --- | --- |
| `src/seatfit3d/` | Modules Python du pipeline |
| `scripts/` | Diagnostic, démonstration et lancement des expériences |
| `tests/` | Tests des angles, des mesures et des statuts de qualité |
| `data/external/` | Données externes facultatives |
| `models/smplx/` | Fichier du modèle SMPL-X |
| `outputs/` | Maillages exportés, tableaux et graphiques |

## Première démo avec le modèle SMPL d'origine

Le modèle SMPL neutre v1.1.0 suffit pour cette démo. Fournir le chemin du fichier d'origine, issu d'une source de confiance. Le chargeur prend en charge les tableaux du modèle historique avec NumPy et SciPy.

```powershell
.\.venv\Scripts\python.exe scripts/demo_seated.py --model "$env:USERPROFILE\Downloads\SMPL_python_v.1.1.0\SMPL_python_v.1.1.0\smpl\models\basicmodel_neutral_lbs_10_207_0_v1.1.0.pkl"
```

Les maillages PLY, les articulations en NPY et les mesures en JSON sont écrits dans `outputs/demo_seated/`. Ajouter `--show` pour ouvrir le visualiseur Open3D. La démo conserve les mêmes paramètres de forme et mesure la flexion des genoux à partir des articulations 3D après déformation.

Le diagnostic affiche séparément la présence du modèle SMPL-X. Ce modèle sera utile pour tester l'autre famille de maillages. Le fichier attendu est `models/smplx/SMPLX_NEUTRAL.npz`, disponible sur le [site officiel de SMPL-X](https://smpl-x.is.tue.mpg.de/) selon ses conditions d'utilisation.
