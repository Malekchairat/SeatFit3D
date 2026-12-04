
# SeatFit3D

Dans une salle de cinéma, deux spectateurs regardent le même écran. Celui du premier rang se redresse. La personne derrière lui voit-elle encore le bas de l’image ? SeatFit3D permet de rejouer cette scène avec des corps numériques et de comparer plusieurs hauteurs de gradin avant de choisir une configuration à tester en salle.

Le projet relie deux tâches de géométrie 3D. La première consiste à mesurer un corps assis à partir de sa surface et de ses articulations. La seconde utilise deux de ses repères, la position des yeux et le contour de la tête, pour étudier la visibilité entre deux rangées.

## Les trois espaces du projet

| Espace | Question étudiée | Ce que montre l’interface |
|---|---|---|
| Salle de cinéma | Que voit la personne assise derrière ? | La salle en 3D situe les fauteuils et l’écran. La vue depuis le fauteuil montre l’obstacle. La coupe de profil indique où passe la ligne du regard. |
| Étude de visibilité | Un aménagement convient-il à plusieurs postures ? | Quatre profils à l’avant sont croisés avec quatre profils à l’arrière. Pour chaque paire, le verdict peut être visible, masqué ou incertain selon l’erreur admise sur la position des yeux et de la tête. |
| Atelier des spectateurs | Quelles mesures peut-on tirer d’un corps 3D ? | L’atelier compare les postures, analyse des maillages importés et montre comment les mesures évoluent lorsqu’une reconstruction est bruitée ou partielle. |

## Du maillage au spectateur assis

1. **Construire le corps.** Le modèle SMPL représente la surface du corps par des triangles reliés à un squelette articulé. Le programme génère une référence debout et une pose assise en conservant la même morphologie. La démonstration utilise le modèle SMPL neutre d’origine. Le chargeur prend également en charge le format SMPL-X.

2. **Appliquer la posture.** Les deux hanches et les deux genoux se règlent séparément. Le tronc peut pencher vers l’avant ou sur le côté, et le cou permet d’incliner la tête. Les sommets du maillage suivent le mouvement du squelette. Le programme mesure les angles sur les articulations obtenues après cette déformation.

3. **Extraire les mesures.** Les repères articulaires donnent la flexion des genoux, les longueurs des segments et les écarts entre gauche et droite. Sur la référence debout, une coupe horizontale fermée autour du tronc permet de mesurer le tour de taille ou de hanches. L’atelier accepte aussi des fichiers OBJ et PLY avec leur unité. Pour un import, les angles exigent des articulations associées au maillage.

4. **Placer le corps dans la salle.** Le programme estime le niveau de l’assise près des hanches et exprime les repères par rapport au fauteuil. Il projette ensuite le corps de profil, situe l’œil à partir des deux repères oculaires et extrait le contour supérieur de la tête. Ces données permettent de tester si la tête du premier spectateur coupe la ligne reliant l’œil du second au bas de l’écran.

## Architecture

Le service Python prépare les corps et leurs mesures. Le navigateur gère la disposition des rangées et les vues de la salle. Cette répartition se voit dans deux interactions simples. **Incliner la tête** demande la géométrie correspondant à la nouvelle pose. **Rehausser le gradin** réutilise le même corps et recalcule directement sa ligne de regard.

```mermaid
flowchart TD
    A[Forme et posture SMPL] --> B[Production du corps articulé]
    B --> C[Repères du spectateur assis]
    B --> D[Mesures du corps]
    E[Import OBJ ou PLY] --> D
    C --> F[Salle 3D et coupe de visibilité]
    G[Dimensions de la salle] --> F
    D --> H[Atelier de posture et de robustesse]
```

### Outils et organisation du code

| Emplacement | Outils | Responsabilité |
|---|---|---|
| `src/seatfit3d/legacy_smpl.py` et `analysis.py` | Python, PyTorch, smplx, NumPy, Trimesh | Charger le modèle, produire les poses, manipuler les surfaces, extraire les mesures et simuler les défauts de reconstruction. |
| `src/seatfit3d/cinema.py` | NumPy, SciPy, Pillow | Repérer l’assise et les yeux, construire le contour de tête en vue de profil et dessiner la silhouette. |
| `src/seatfit3d/web.py` | FastAPI | Recevoir les réglages ou les maillages importés et transmettre au navigateur la géométrie et les résultats. |
| `src/seatfit3d/static/` | HTML, CSS, JavaScript, Plotly, Canvas | Afficher et manipuler la scène. `room3d.js` construit la vue 3D, `seatview.js` dessine la vue depuis le fauteuil et `sightlines.js` évalue la visibilité. |
| `scripts/demo_seated.py` | Open3D | Inspecter le maillage assis dans un visualiseur de bureau et exporter les données de démonstration. |
| `scripts/evaluate_weight.py` | pandas, scikit-learn | Évaluer séparément une estimation du poids lorsque des mensurations et des poids réels sont disponibles. Les observations d’une même personne restent groupées lors de l’évaluation. |
| `tests/test_analysis.py` | pytest | Vérifier notamment les conventions d’angles, les unités à l’import et le comportement du service avec ou sans modèle. |

## Ce que signifie un résultat « incertain »

Dans un essai avec deux spectateurs assis droits, des rangs espacés de 95 cm et le bas de l’écran à 95 cm du sol, un gradin arrière de 26 cm laisse **2,4 cm de dégagement** au-dessus de la tête avant. Si la hauteur de l’œil et celle du contour de tête peuvent chacune varier de 2 cm, certaines positions possibles masquent l’écran. L’étude classe alors cette configuration comme **incertaine**.

L’atelier applique le même principe de comparaison aux mesures corporelles. Il prend le corps complet comme référence, puis déplace les sommets ou les articulations, modifie l’échelle ou retire une partie de la surface. Il rapporte l’écart moyen, le sens du biais et les mesures encore disponibles. Ces essais décrivent la sensibilité du prototype sur des scénarios simulés. Une validation en salle demanderait de confronter ses verdicts à la vue effective de spectateurs.
