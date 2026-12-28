# Childhood Protocols II

A browser adventure set in a Himalayan valley from 1984 to 1987. The 22 chapters follow a schoolboy from his first ride to the lake to building a rocket and receiving its orbital images.

Based on the [public v1 browser project](https://github.com/quantumcoder-3000/childhood-protocols-1.0-game-2026/tree/609b79dc37425a191b33f86aa48a29210db8da1b/WebPlayable). The original Unreal C++ project remains in v1. This edition uses Three.js and Cannon ES. It retains the v1 textures and Poly Haven HDR environment. The new title artwork, horizon and pine cutout were generated for this edition.

## Playing

Use a desktop browser with WebGL 2 and hardware acceleration. Press E to mount the bicycle, steer with WASD, follow the orange arrow to the lake pier, dismount with E and speak to Gopal with E. M opens fast travel. Drag to look, V changes perspective, N changes the time of day and Esc opens options. Select Performance for a lower render resolution without shadows. Cinematic adds bloom. Mountain rain changes visibility, light and wet road reflections.

Progress is stored on this device and origin. The game checkpoints periodically and at quest transitions. Carrying a heavy object or launching the rocket suspends saves until the sequence finishes. Use Options → Restart story to clear progress.

## Development

Run `npm ci`, then `npm run dev`. Use `npm run build` to create the static `dist` folder for hosting at the domain root.

## Scope

This is a playable browser prototype. Characters use procedural articulated meshes. Water reflects the sky panorama and sun, with no reflection of nearby geometry. Pine canopies use crossed textured surfaces. The title artwork is separate from real-time rendering.
