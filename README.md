# Childhood Protocols II

A browser adventure set in a Himalayan valley from 1984 to 1987. The 22 chapters follow a schoolboy from his first ride to the lake to building a rocket and receiving its orbital images.

Based on the [public v1 browser project](https://github.com/quantumcoder-3000/childhood-protocols-1.0-game-2026/tree/609b79dc37425a191b33f86aa48a29210db8da1b/WebPlayable). The original Unreal C++ project remains in v1. This edition uses Three.js and Cannon ES. It retains the v1 textures and Poly Haven HDR environment. The title painting belongs to the menu. Gameplay renders the terrain, forest, people and railway in 3D.

[Play v2.6 on Render](https://childhood-protocols-ii.onrender.com/) · [Rendering and gameplay setup](TECHNICAL.md) · [Asset sources](ASSETS.md)

## Play

Use a desktop browser with WebGL 2 and hardware acceleration. No engine installation is needed. Performance is the starting preset on new devices. Options also offers Balanced and Cinematic, weather type and intensity, sound volume, screen-space ray reflections and camera blur.

## Meltdown stress test in 2.6

Enter the world and press **F9**, or use **Esc → Start Meltdown**. Press **F9** again to restore your previous graphics and weather. Reloading also starts in normal mode. This diagnostic forces a storm and is intentionally expensive. The readout shows frame submissions per second, total draw calls and triangles across all passes, internal resolution, MSAA, shadow resolution and the adapter WebGL reports. The browser and operating system select the GPU.

- The WebGL 2 path renders at twice the device pixel ratio, up to 8.46 megapixels and the device's texture and renderbuffer limits. Software renderers are capped at 600,000 pixels. Color targets request half-float HDR and up to 4× MSAA where supported. The single directional shadow covers a 370 m square and uses up to 8192² PCF soft shadows.
- A shared 2048² procedural detail map adds surface relief, normals and roughness to opaque standard and physical materials. The post shader traces up to 72 current-frame screen-space reflection steps plus five refinement steps. Offscreen scenery cannot appear in these reflections. The sky integrates 48 atmosphere samples and 40 cloud samples. The post pass combines 36 fog samples, screen-space light shafts, bloom, focus blur, lens dirt, chromatic split, grain and ACES.
- 28,000 rain instances read a top-down depth map for surface impacts. Shorelines use a separate scene capture, four Gerstner waves, denser water geometry and procedural foam. The local 24 × 12 × 24 irradiance grid uses three diffuse propagation passes per frame. This is an approximation of indirect lighting.
- Loaded geometry bypasses frustum culling. Grass runs at full clump density across six cells each way, trees use full detail in a streamed 235 m radius and rice plots use up to 43,264 stalks each. World streaming and gameplay visibility rules still apply. Wind is vertex animation. Character cloth panels, pack straps and rooftop flags use seven constraint iterations per frame.
- Ground marks use a 2048² projection with a per-session journal. Footprints, wheel marks and wet patches reappear on returning to an area in stress mode. Reloading clears the journal.

## Valley Radio in 2.6

[Open the radio](https://childhood-protocols-ii.onrender.com/?radio=1) from the title screen or press **I** in the valley. Tuning pauses gameplay. **I**, **Esc** or the close button returns to play with the audio still running.

- Choose a local file beside **Aj Sonibar** by Rupa Biswas, **Back in Black** by AC/DC or **Loser** (any version). Only song titles and artist labels are bundled. **Add songs** also recognizes matching filenames.
- Choose **Add songs** for a local playlist. The first file starts playback and the queue cycles in order. Use shuffle, repeat one, previous, next, seek or pause. Volume is independent of game sound effects.
- The browser reads selected files through local object URLs. No songs are uploaded. **Remember songs in this browser** saves private copies in this site's IndexedDB on this browser profile. Uncheck to delete saved copies. The selection still plays until the page reloads. Shared profiles share this storage. Remembered music starts paused.

## Bicycles, village life and industrial transport in 2.4

[Cycle stand](https://childhood-protocols-ii.onrender.com/?visit=cycle) · [High street](https://childhood-protocols-ii.onrender.com/?visit=market) · [Steel flatbed](https://childhood-protocols-ii.onrender.com/?visit=depot) · [Freight lorry](https://childhood-protocols-ii.onrender.com/?visit=freight) · [Crew stop](https://childhood-protocols-ii.onrender.com/?visit=bus) · [North highway](https://childhood-protocols-ii.onrender.com/?visit=highway)

- Press **J** on clear ground to call or dismount the bicycle. **E** borrows one at a stand. Pedal with **W**, steer with **A / D**, brake with **Space**, reverse with **S** and switch on the lamp with **L**.
- Press **M** to search the atlas. Drag and zoom the map. **Travel** arrives on foot. **Ride bicycle** arrives ready to pedal. **Route** highlights a path to follow on the minimap. Select the destination again to clear it.
- Use **E** by a truck, **WASD** to drive, **V** to change view and **Space** to stop before leaving with **E**. The crew bus circles the North Cape apron. Press **E** at the bus or its sign for an instant connection to Valley Steel. Truck locations last for the current session and story checkpoints resume after parking.

## Village and factory visits

[Sonapur market](https://childhood-protocols-ii.onrender.com/?visit=sonapur) · [Working fields](https://childhood-protocols-ii.onrender.com/?visit=tractors) · [Steel works](https://childhood-protocols-ii.onrender.com/?visit=works) · [Starbase hangars](https://childhood-protocols-ii.onrender.com/?visit=hangars) · [Workshop floor](https://childhood-protocols-ii.onrender.com/?visit=line)

Use **M** to filter the atlas by villages, farms or industry. Each of the 25 new villages has 30 homes, 40 residents and 10 service buildings. Look for a school, health centre, post office, panchayat, water works, grain store, dairy, tea house, cycle stand and a local craft or farm business. Look for courtyard trees, market awnings and clotheslines. Walk up to a neighbour and press **E**. The fields have tractor drivers and crop workers. In the reopened mill yard, press **E** at the blue shuttle sign just inside the gate to reach the production line. There are two return stops on the apron outside Bay 02 for Valley Steel and the launch pad.

The 1,100 district residents and workers use shared animated bodies with individual outfit combinations, ages, names and routines. Each tractor follows its own plot and stops for pedestrians. Homes are exterior models. The shuttle travels instantly, and the factory is animated scenery.

## North Cape and the hillside

[North Cape rocket base](https://childhood-protocols-ii.onrender.com/?visit=coast) · [Pad access](https://childhood-protocols-ii.onrender.com/?visit=apron) · [Beach](https://childhood-protocols-ii.onrender.com/?visit=shore) · [Old factory gate](https://childhood-protocols-ii.onrender.com/?visit=mill)

Select **Visit base**, **Visit beach** or **Visit factory** in those links for a free-exploration session. Story checkpoints are disabled while visiting. Return to the [main game](https://childhood-protocols-ii.onrender.com/) to continue your save. All four destinations are also on the story atlas. The new coastal rocket is scenery. Chapter 22 retains its original playable launch. The former steel mill has a yard to explore and a notice about the future rocket factory. Its closed workshops have no production gameplay yet.

| Key | Action |
| --- | --- |
| M | Travel to the factory, coast, railway platform, farm, Blue Pool or outlying settlements |
| E | Read the factory or pad signs, talk to residents or gather crops at the plot signs |
| C / Space | Dive / surface in deep water |
| Y / arrows | Look straight up, pan and tilt through the full sky. Y returns to the usual camera |
| P / drag | Orbit the character / manually turn the camera |
| F3 | Check the WebGL renderer name, frame time, draw calls and contact diagnostics |
| G / N | Cycle weather / time of day |
| H / V | Hide HUD / switch camera |

## Story and railway

**Play story** starts by the bicycle. Press E to mount, steer with WASD, follow the arrow to the lake pier, dismount with E and speak to Gopal with E. Shift sprints, Space jumps, M opens waypoints, B opens the notebook, V changes view, N changes the time of day and Esc opens Options. Drag to look around.

**Drive train** starts at the depot. Tap W three or four times to accelerate and S to reduce power. Hold Space to cut power and apply the brakes. Press Q at rest with zero power to reverse, V for the cab or chase camera, J for the horn and K for the bell. Stop over land and press E or R to leave. R on foot returns to the locomotive. E also works within 9 m of the engine.

Your story saves on this browser and origin. While driving, carrying a heavy object or launching the rocket, checkpoints are suspended. Options → Restart story erases the local checkpoint.

## Development

Run `npm ci`, then `npm test` and `npm run dev`. Use `npm run build` to create the static `dist` folder for hosting at the domain root. The source includes the animation rig and shaders. F3 shows frame and ground diagnostics.

This is a browser prototype. Its 100 km × 100 km region includes a detailed central kilometre, a coastal launch complex, 20 crop plots, a station, five additional neighbourhoods and procedural wilderness. It uses generated plant variants and skeletal animation. The graphics are stylized and the outer region has fewer details than the village.
