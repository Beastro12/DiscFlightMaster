# Pictures of the field

The page shows photographs and pre-lit pictures instead of heavy 3D models. This folder makes them again. It is not part of the build: the small results are in `src/render3d/assets`, the large ones in `public/field`. The small ones are there for the first throw. The large ones follow where a graphics chip draws the field.

| Picture | Made from | Licence |
|---|---|---|
| `sky.webp` | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Poly Haven | CC0 |
| `fir-a.webp`, `fir-b.webp` | [Fir Tree 01](https://polyhaven.com/a/fir_tree_01), Poly Haven | CC0 |
| `broad.webp` | [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree), Poly Haven | CC0 |
| `small.webp` | [Tree Small 02](https://polyhaven.com/a/tree_small_02), Poly Haven | CC0 |
| `fairway.webp` | [Grass005](https://ambientcg.com/view?id=Grass005), ambientCG | CC0 |
| `rough.webp` | [Grass004](https://ambientcg.com/view?id=Grass004), ambientCG | CC0 |
| `floor.webp` | [Leafy Grass](https://polyhaven.com/a/leafy_grass), Poly Haven | CC0 |
| `plants.webp` | [Grass Medium 01](https://polyhaven.com/a/grass_medium_01), [Grass Medium 02](https://polyhaven.com/a/grass_medium_02), [Grass Bermuda 01](https://polyhaven.com/a/grass_bermuda_01), [Fern 02](https://polyhaven.com/a/fern_02), [Celandine 01](https://polyhaven.com/a/celandine_01), Poly Haven | CC0 |

## Steps
1. Download the sky as an 8k `.hdr`, the trees and plants as `gltf` with 2k textures and the ground as 2K JPG into one folder, here called `raw`. Each tree and plant also needs the mask of its leaves, saved as `alpha.png` beside the model. At Poly Haven it is a file of its own (`Alpha`, `twig_alpha` or `leaves_alpha`): the JPG pictures of the model have none, and without it a twig of needles comes out as a solid green paddle.
2. `node scripts/pictures/bake.mjs raw` photographs every tree from 16 sides. Sun, 14 parts of the sky and light from the grass each throw their own shadows. It takes 10 to 15 minutes for each tree without a graphics card.
3. `node scripts/pictures/plants.mjs raw` photographs the grass, the ferns and the low leaves.
4. `python3 scripts/pictures/prepare.py raw` (needs numpy and Pillow) develops the sky, presses the relief of the ground into its colour, and writes every picture small for `assets` and large into `raw`. Names after the folder make only those: `sky`, `ground`, `plants`, `trees` or one tree.
5. `npm i ktx2-encoder sharp` in an empty folder, here called `tools`. `node scripts/pictures/pack.mjs raw tools` packs the large pictures as KTX2. A graphics chip reads that as it is, in a quarter of the memory.

Step 4 prints how wide the crown is at nine heights, for `KINDS` in `src/render3d/trees.ts`. If that changes, measure `TREE_KINDS` in `src/physics/trees.ts` again as well, or a disc hits what nobody sees.

The sun stands at (-0.3, -0.64, 0.707) in all three places: `bake.mjs`, `prepare.py` and `src/render3d/light.ts`. Change it in all of them or the shadows will not match.
