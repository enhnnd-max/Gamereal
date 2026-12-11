# Nouveaux modèles et textures

Assets ajoutés dans `assets/models/new/` et `assets/textures/new/`. Les modèles GLB ont été copiés tels que préparés ou téléchargés; aucune clôture n’a été ajoutée. Les hauteurs ci-dessous sont celles mesurées dans les fichiers sources, interprétées en mètres.

| Fichier | Source | Triangles | Taille du fichier | Hauteur | Notes |
|---|---|---:|---:|---:|---|
| `tree_deciduous_01.glb` | Asset arbre approuvé (pré-optimisé) | 18 560 | 2 365 596 octets | ≈ 7,96 m | GLB statique. |
| `fern_01.glb` | Asset fougère approuvé (pré-optimisé) | 17 971 | 1 197 976 octets | ≈ 1,50 m | GLB statique. |
| `rock_moss_01.glb` | Série de rochers approuvée (pré-optimisée) | 5 000–16 548* | 582 432 octets | non relevée individuellement | GLB statique. |
| `rock_moss_02.glb` | Série de rochers approuvée (pré-optimisée) | 5 000–16 548* | 586 056 octets | non relevée individuellement | GLB statique. |
| `rock_moss_03.glb` | Série de rochers approuvée (pré-optimisée) | 5 000–16 548* | 439 648 octets | non relevée individuellement | GLB statique. |
| `rock_moss_04.glb` | Série de rochers approuvée (pré-optimisée) | 5 000–16 548* | 567 584 octets | non relevée individuellement | GLB statique. |
| `rock_moss_05.glb` | Série de rochers approuvée (pré-optimisée) | 5 000–16 548* | 694 444 octets | non relevée individuellement | GLB statique. |
| `rock_moss_06.glb` | Série de rochers approuvée (pré-optimisée) | 5 000–16 548* | 527 844 octets | non relevée individuellement | GLB statique. |
| `house_farm_01.glb` | [Mint — Old Village House](https://mint.gg/free-3d-models/old-village-house) | 19 924 | 3 354 732 octets | ≈ 1,69 m | Dimensions de la source; à agrandir dans le jeu si une maison grandeur réelle est souhaitée. |
| `sofa_victorian_01.glb` | [InnerScene — Victorian Carved Sofa](https://www.innerscene.com/tools/library/3d-parts/victorian-carved-sofa-812af357) | 4 101 | 2 217 840 octets | ≈ 0,80 m | Mobilier statique. |
| `table_coffee_vintage_01.glb` | [InnerScene — Painted Vintage Coffee Table](https://www.innerscene.com/tools/library/3d-parts/painted-vintage-coffee-table-87ad98de) | 10 404 | 2 232 620 octets | ≈ 0,52 m | Mobilier statique. |
| `truck_pickup_01.glb` | [CharlesNG — Vintage Pickup Truck](https://sketchfab.com/3d-models/vintage-pickup-truck-a8236365c20f4574bcba177343ccadc8) | 332 100 | 39 864 952 octets | ≈ 1,96 m | Version GLB téléchargée avec textures 1K. Le modèle dépasse la limite initiale de 40 000 triangles; conservé tel quel pour accélérer l’intégration. Dimensions source approximatives : 1,77 m de large × 1,96 m de haut × 4,45 m de long. |

\* La plage de triangles correspond à la série complète; les comptes exacts par rocher n’ont pas été consignés lors de cette intégration.

## Textures PBR

16 cartes JPEG 1K approuvées, réparties en quatre ensembles AmbientCG :

- `asphalt003/` — [AmbientCG Asphalt 003](https://ambientcg.com/view?id=Asphalt003)
- `grass004/` — [AmbientCG Grass 004](https://ambientcg.com/view?id=Grass004)
- `ground048/` — [AmbientCG Ground 048](https://ambientcg.com/view?id=Ground048)
- `planks038/` — [AmbientCG Planks 038](https://ambientcg.com/view?id=Planks038)

Chaque ensemble contient les cartes Color, NormalGL, Roughness et AmbientOcclusion. Total des fichiers de modèles : 54 631 724 octets. Total des textures : 17 379 043 octets.
