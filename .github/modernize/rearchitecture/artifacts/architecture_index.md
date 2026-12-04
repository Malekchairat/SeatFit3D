# SeatFit3D — guide d'architecture

## Périmètre

Analyse statique des sources disponibles dans ce dépôt. Les modèles et données locaux ne sont pas présents; les mesures dépendant de ces fichiers n'ont donc pas été exécutées. Aucun projet de migration ou framework cible n'a été demandé : `migration_boundary.yaml` n'est pas produit. Aucune frontière de migration déclarée ou nécessaire n'a été identifiée; `seams.yaml` est vide.

## Implementation Guide

This index is not the full contract. Do not implement from this file alone; follow the artifact paths below.

### Artefacts globaux

- `unit_graph.yaml` — tous les contributeurs; limites, déclencheurs, ancrages, dépendances et modules partagés.
- `wire_contracts.yaml` — interfaces API/pages; filtrer par `unit`.
- `shared_modules.yaml` — code commun; filtrer `used_by_units`; chaque `shared_refs.used_fields` du graphe limite les éléments pertinents.
- `cross_unit_state.yaml` — flux d'état implicites; filtrer `writer.unit`/`reader.unit`. Aucun flux statique identifié.
- `seams.yaml` — coupures de migration; filtrer `cut_between`. Aucune coupure identifiée.
- `project-structure.md`, `tech-stack.md`, `data-model.md` — vues globales de structure, technologies et objets/données.
- Aucun `migration_boundary.yaml`: aucune demande de réécriture/migration n'a été formulée. Ne pas déduire une portée de réécriture depuis les ancrages.

### Unités et artefacts à lire

#### `seatfit-web-service`

- Déclencheur : serveur local FastAPI; routes API précisées dans `unit_graph.yaml`.
- Lire `units/seatfit-web-service/behavior.yaml` pour les comportements, statuts d'erreur, caches et limites de calcul.
- Lire `units/seatfit-web-service/bindings.yaml` pour les routes, le montage statique et les options de lancement.
- Lire `units/seatfit-web-service/unit_decomposition.yaml` pour les candidats de séparation uniquement; `commit: false`.
- Global : `wire_contracts.yaml` rows `unit: seatfit-web-service`; `shared_modules.yaml` rows whose `used_by_units` includes this unit; `cross_unit_state.yaml` flows whose writer/reader matches this unit; seams whose `cut_between` includes it.
- Avant DONE : rapporter les contrats lus, les comportements conservés, les contrats différés et les preuves de build/tests/runtime applicables.

#### `cinema-screen`

- Déclencheur : `GET /`.
- Lire `units/cinema-screen/behavior.yaml`, `units/cinema-screen/bindings.yaml` et `units/cinema-screen/unit_decomposition.yaml`.
- Global : contrats `unit: cinema-screen`; filtrer état partagé par writer/reader, modules par `used_by_units`, coupures par `cut_between`.
- Avant DONE : rapporter les artefacts lus, les comportements gardés (calcul de visibilité, rehaussement proposé, erreurs de chargement), contrats différés et preuves de vérification.

#### `atelier-page`

- Déclencheur : `GET /atelier`.
- Lire `units/atelier-page/behavior.yaml`, `units/atelier-page/bindings.yaml` et `units/atelier-page/unit_decomposition.yaml`.
- Global : contrats `unit: atelier-page`; filtrer état partagé par writer/reader, modules par `used_by_units`, coupures par `cut_between`.
- Avant DONE : rapporter les artefacts lus, les comportements gardés (simulateur, benchmark, import, CSV), contrats différés et preuves de vérification.

#### `seated-demo-cli`

- Déclencheur : `python scripts/demo_seated.py --model PATH`.
- Lire `units/seated-demo-cli/behavior.yaml`, `units/seated-demo-cli/bindings.yaml` et `units/seated-demo-cli/unit_decomposition.yaml`.
- Global : modules `used_by_units` inclut `seated-demo-cli`; aucun contrat HTTP propre à cette unité.
- Avant DONE : rapporter les artefacts lus, les fichiers de sortie préservés, les erreurs/différés et les preuves de vérification.

#### `weight-evaluation-cli`

- Déclencheur : `python scripts/evaluate_weight.py CSV`.
- Lire `units/weight-evaluation-cli/behavior.yaml`, `units/weight-evaluation-cli/bindings.yaml` et `units/weight-evaluation-cli/unit_decomposition.yaml`.
- Global : filtrer les modules/flux/coupures par cette unité; aucun contrat API propre à cette commande.
- Avant DONE : rapporter les artefacts lus, l'agrégation par personne et la validation croisée préservées, les différés et les preuves de vérification.

#### `environment-check-cli`

- Déclencheur : `python scripts/check_environment.py`.
- Lire `units/environment-check-cli/behavior.yaml`, `units/environment-check-cli/bindings.yaml` et `units/environment-check-cli/unit_decomposition.yaml`.
- Global : filtrer modules/flux/coupures par cette unité; aucun contrat API propre à cette commande.
- Avant DONE : rapporter les artefacts lus, les vérifications CPU et les échecs conservés, les différés et les preuves de vérification.
