# Childhood Protocols II

A browser adventure set in a Himalayan valley from 1984 to 1987. The 22 chapters follow a schoolboy from his first ride to the lake to building a rocket and receiving its orbital images.

Based on the [public v1 browser project](https://github.com/quantumcoder-3000/childhood-protocols-1.0-game-2026/tree/609b79dc37425a191b33f86aa48a29210db8da1b/WebPlayable). The original Unreal C++ project remains in v1. This edition uses Three.js and Cannon ES. It retains the v1 textures and Poly Haven HDR environment. The title painting belongs to the menu. Gameplay renders the terrain, forest, people and railway in 3D.

[Play v2.1 on Render](https://childhood-protocols-ii.onrender.com/) · [Rendering and gameplay setup](TECHNICAL.md) · [Asset sources](ASSETS.md)

## Play

Use a desktop browser with WebGL 2 and hardware acceleration. No engine installation is needed. Performance is the starting preset on new devices. Options also offers Balanced and Cinematic, plus clear weather or mountain rain.

**Play story** starts by the bicycle. Press E to mount, steer with WASD, follow the arrow to the lake pier, dismount with E and speak to Gopal with E. Shift sprints, Space jumps, M opens waypoints, B opens the notebook, V changes view, N changes the time of day and Esc opens Options. Drag to look around.

**Drive train** starts at the depot. Tap W three or four times to accelerate and S to reduce power. Hold Space to cut power and apply the brakes. Press Q at rest with zero power to reverse, V for the cab or chase camera, J for the horn and K for the bell. Stop over land and press E or R to leave. R on foot returns to the locomotive. E also works within 9 m of the engine.

Your story saves on this browser and origin. While driving, carrying a heavy object or launching the rocket, checkpoints are suspended. Options → Restart story erases the local checkpoint.

## Development

Run `npm ci`, then `npm test` and `npm run dev`. Use `npm run build` to create the static `dist` folder for hosting at the domain root. The source includes the animation rig and shaders. F3 shows frame and ground diagnostics.

This is a browser prototype. Its 12 km square includes a detailed central kilometre, outlying story locations and procedural wilderness. It uses generated plant variants and skeletal animation. The graphics are stylized and the outer region has fewer details than the village.
