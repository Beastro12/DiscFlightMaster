# Pictures of the field

The page shows photographs and pre-lit pictures instead of heavy 3D models. This folder makes them again. It is not part of the build: the results are in `src/render3d/assets`.

| Picture | Made from | Licence |
|---|---|---|
| `sky.webp` | [Kloofendal 48d Partly Cloudy (Pure Sky)](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), Poly Haven | CC0 |
| `fir-a.webp`, `fir-b.webp` | [Fir Tree 01](https://polyhaven.com/a/fir_tree_01), Poly Haven | CC0 |
| `broad.webp` | [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree), Poly Haven | CC0 |
| `small.webp` | [Tree Small 02](https://polyhaven.com/a/tree_small_02), Poly Haven | CC0 |
| `fairway.webp` | [Grass005](https://ambientcg.com/view?id=Grass005), ambientCG | CC0 |
| `rough.webp` | [Grass004](https://ambientcg.com/view?id=Grass004), ambientCG | CC0 |

## Steps
1. Download the sky as a 4k `.hdr`, the trees as `gltf` with 1k textures and the grass as 1K JPG into one folder, here called `raw`.
2. `node scripts/pictures/bake.mjs raw` photographs every tree from 16 sides. Sun, 14 parts of the sky and light from the grass each throw their own shadows. It takes about 10 minutes without a graphics card.
3. `python3 scripts/pictures/prepare.py raw` (needs numpy and Pillow) packs the trees, develops the sky and presses the relief of the grass into its colour.

The sun stands at (-0.3, -0.64, 0.707) in all three places: `bake.mjs`, `prepare.py` and `src/render3d/light.ts`. Change it in all of them or the shadows will not match.
