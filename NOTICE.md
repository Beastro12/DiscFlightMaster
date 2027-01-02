# Third-party data and software

DiscFlightMaster is licensed under GPL-3.0 (see `LICENSE`).

| Item | Where | Origin | Licence |
|---|---|---|---|
| Aerodynamic tables calculated for shapes modelled after the Innova Wraith, Firebird, Roadrunner and Teebird, and the inertia of the Wraith | `src/data/discs/aero-wraith-cfd.json`, `aero-firebird-cfd.json`, `aero-roadrunner-cfd.json`, `aero-teebird-cfd.json`, `wraith.json` | shotshaper by Knut Erik Teigen Giljarhus, commit c99e7a5, converted to JSON | GPL-3.0 |
| Wind tunnel values of the Innova Roc and Aviar and the Discraft Buzzz | `src/data/discs/aero-roc-tunnel.json`, `aero-aviar-tunnel.json`, `aero-buzzz-tunnel.json` | Single values read from two publications: Kamaruddin 2011, thesis, University of Manchester, table 5.6, and Kamaruddin, Potts, Crowther 2018, figures 5a and 5b. The outer ends of the curves come from the Wraith table above | Measured values, cited |
| Settings of each disc | `src/data/discs/settings.json` | Own fit of three numbers per disc to flights published by The Disc Lab, thedisclab.com. None of their files or tables are in this project | Own work, with thanks |
| Flight numbers of the discs | `src/data/discs/bag.json` | The makers' numbers, as listed in DiscIt by Chris Leveille, github.com/cdleveille/discit-api | MIT |
| Sizes and weight limits of the discs | `src/data/discs/bag.json`, and the file of each disc | PDGA list of approved discs, pdga.com | Measured values, cited |
| Three measured throws | `src/data/validation/wraith-throws.json` | shotshaper, same commit, time shifted to start at 0 | GPL-3.0 |
| Description of that data | | Giljarhus, Gooding, Njærheim 2022, doi 10.1007/s12283-022-00390-5 | CC BY 4.0 |
| Sky photo Kloofendal 48d Partly Cloudy (Pure Sky) | `src/render3d/assets/sky.webp`, `public/field/sky-2.ktx2` | Poly Haven, polyhaven.com, graded and cropped | CC0 1.0 |
| Tree models Fir Tree 01, Jacaranda Tree, Tree Small 02 | `src/render3d/assets/fir-a.webp`, `fir-b.webp`, `broad.webp`, `small.webp`, and the same names in `public/field` | Poly Haven, polyhaven.com, turned into pictures by `scripts/pictures` | CC0 1.0 |
| Grass surfaces Grass004 and Grass005 | `src/render3d/assets/rough.webp`, `fairway.webp`, and the same names in `public/field` | ambientCG, ambientcg.com, light pressed into the colour | CC0 1.0 |
| Forest floor Leafy Grass | `src/render3d/assets/floor.webp`, `public/field/floor-2.ktx2` | Poly Haven, polyhaven.com, light pressed into the colour | CC0 1.0 |
| Plant models Grass Medium 01, Grass Medium 02, Grass Bermuda 01, Fern 02, Celandine 01 | `src/render3d/assets/plants.webp`, `public/field/plants-2.ktx2` | Poly Haven, polyhaven.com, turned into pictures by `scripts/pictures` | CC0 1.0 |
| Body, shoes, hair and skin of the thrower | `src/render3d/thrower/figure.bin`, `figure.webp` | MakeHuman, makehumancommunity.org, shaped, joined to a skeleton and made smaller. Jacket, trousers and cap are own work | CC0 1.0 |
| Motion of the thrower | `src/render3d/thrower/backhand.json`, `forehand.json` | Own work: one filmed throw, used with consent, and one drawn by hand | GPL-3.0 |
| three, preact, @preact/signals | npm packages | their authors | MIT |
| Reader of the large pictures, Basis Universal | part of the npm package three | Binomial LLC, github.com/BinomialLLC/basis_universal | Apache-2.0 |
| Barlow and Barlow Condensed typefaces | npm packages @fontsource | The Barlow Project Authors | OFL-1.1 |

Disc names are trademarks of their owners. This project is not affiliated with or endorsed by any disc maker or measuring-device maker.
