# Asset sources and regeneration

The game retains the textures, Poly Haven environment and story of the [v1 WebPlayable project](https://github.com/quantumcoder-3000/childhood-protocols-1.0-game-2026/tree/609b79dc37425a191b33f86aa48a29210db8da1b/WebPlayable). The title painting was generated for v2. The earlier tree and mountain pictures are no longer sampled by the game. The plant geometry, train and mountain relief are generated from the scripts in [src](src).

## Character data

The compact [villagers.bin](public/villagers.bin) contains three clothing-adjusted shapes and a shared, retargeted skin. Source data comes from the [MakeHuman Community data tree](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data), pinned to commit `a8bc2d54ff0ac92e78ff71431b1023eda42bf482`. Credit to the MakeHuman contributors, including Manuel Bastioni, Data Collection AB, Joel Palmius and Jonas Hauquier. These source data files carry CC0 notices. No MakeHuman application code is bundled.

To reproduce the binary, create a directory named `people-input` and place the following files directly inside it, keeping their basenames.

- `3dobjs/base.obj`
- `rigs/default_weights.mhw`
- `targets/macrodetails/asian-male-young.target`
- `targets/macrodetails/universal-male-young-maxmuscle-averageweight.target`
- `targets/macrodetails/asian-female-young.target`
- `targets/macrodetails/asian-male-old.target`

From the project root run `npm ci`, `node tools/bake-people.mjs people-input` and `npm test`. [The baker](tools/bake-people.mjs) consolidates bones, packs four weights per vertex and stores each shape in signed 0.1 mm units. [The character module](src/characters.js) decodes the data, builds skinned characters and animates them. The published binary lets normal builds run without these source files.
