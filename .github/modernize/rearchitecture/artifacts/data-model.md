# Modèle de données existant

## Persistance

Aucune base de données, ORM, migration de schéma ni stockage durable applicatif n'a été trouvé. Les échanges sont des objets JSON en mémoire; les seules données externes sont des modèles, maillages et fichiers de mesures fournis localement. Les exports de la démo et de l'évaluation sont des fichiers facultatifs.

## Objets de domaine et schémas de requête

| Type | Champs | Rôle / contraintes |
|---|---|---|
| `Body` (`analysis.py`) | `vertices: ndarray`, `faces: ndarray`, `joints: ndarray \| None`, `parents: ndarray \| None` | Maillage et squelette 3D en mémoire; repère documenté : Y vertical, Z vers l'avant; `mesh()` construit un `trimesh.Trimesh`. |
| `Simulation` (`web.py`) | `pose`, `custom`, `shape`, `kind`, `level`, `seed` | Pose prédéfinie ou six angles personnalisés; trois composantes de forme; type/intensité de perturbation et graine. Les angles/composantes sont bornés par le validateur; niveau 0–50, graine 0–100000. |
| `Benchmark` (`web.py`) | `kind`, `trials`, `seed` | Type de bruit, 2–12 essais (défaut 4), graine (défaut 42). |
| `UploadedMesh` (`web.py`) | `file_type`, `content`, `unit`, `joints`, `canonical` | OBJ/PLY encodé en base64, unités m/cm/mm, articulations optionnelles de 22–24 triplets, indicateur de pose canonique. Contenu limité à 14 000 000 caractères; maillage à 100 000 faces et 70 000 sommets maximum. |
| Lignes de mesure | `id`, `label`, `unit`, `reference`, `observed`, `delta` | Réponses de simulation/import; valeur manquante représentée par `null`. |
| Lignes de benchmark | `level`, `id`, `label`, `unit`, `mae`, `bias`, `available`, `references`, `trials` | Résultats agrégés par mesure et niveau; MAE/biais absents si aucune observation calculable. |

## Relations et conventions de stockage

- Pas de relations persistées entre entités; les objets `Body` relient tableaux de sommets, faces et éventuellement articulations par indices.
- `parents` encode le parent de chaque articulation; les arêtes renvoyées à l'interface sont formées à partir de ces indices.
- Les tableaux de mesure utilisent les identifiants listés dans `analysis.LABELS`; angles en degrés, dimensions en centimètres, volume en litres. Les tableaux de vertex du modèle sont en mètres avant conversion d'affichage.
- La stature et les circonférences ne sont émises que depuis une géométrie canonique fermée/mesurable; le volume requiert un maillage volume. Les mesures d'articulations sont indisponibles sans articulations.
- L'évaluation du poids attend un CSV `subject_id,weight_kg,stature_cm,waist_cm,hips_cm,volume_l`; les lignes sont moyennées par sujet avant validation croisée.

## Entités clés

1. **Body** — représentation commune des sommets, faces et articulations d'un corps.
2. **Simulation** — paramètres d'une pose et d'une perturbation reproductible.
3. **Benchmark** — paramètres des essais de robustesse et de leur agrégation.
4. **UploadedMesh** — enveloppe JSON d'import d'un maillage accompagné d'unités et d'articulations facultatives.
5. **Measurement row** — valeur de référence, valeur observée, écart et unité d'une mesure.
6. **Weight evaluation row** — mesures anthropométriques et poids réels groupés par personne pour l'évaluation exploratoire.
