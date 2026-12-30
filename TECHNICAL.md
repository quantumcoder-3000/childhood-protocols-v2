# Childhood Protocols II · WebGL 2 implementation guide

Run `npm ci`, `npm test`, then `npm run dev`. Use a desktop browser and enable hardware acceleration. [The live build](https://childhood-protocols-ii.onrender.com/) uses Three.js r170, Cannon ES and Vite. Distances are metres, +Y is up, XZ is the map, time is seconds. The Himalayan village keeps the 1984–87 story. The shopfront kit uses materials and fittings also common in the 1990s.

## 1. Build the terrain and keep feet on it

1. [world.js](src/world.js) defines the base surface, roads, river, hub plateaus and hilltop. [land.js](src/land.js) adds six octaves of domain-warped ridged noise starting at a 940 m radius, fully blended at 2,020 m. Frequency starts at 1/1,040 m and multiplies by 2.17 per octave. Amplitude multiplies by 0.49. The mountain chain has genuine depth, slopes and parallax.
2. Split ±6,000 m into 24 × 24 tiles of 500 m. Use 256 intervals per side in the central four tiles, 64 in the next ring and 32 elsewhere. Keep a 16-interval silhouette per tile. Load detailed surfaces within 1,260 m of the camera, retire at 1,500 m and re-evaluate after 180 m of travel. Interpolate fine borders onto coarse edges. Keep shared height arrays resident. The outer world is mostly procedural wilderness.
3. The former player height function could disagree with the drawn triangle or miss a raised deck. Build each visible mesh from the same height array used by collision. For local fractions u,v with u+v ≤ 1 use `h00*(1-u-v)+h10*u+h01*v`. Otherwise use `h11*(u+v-1)+h10*(1-v)+h01*(1-u)`. Use `getTerrainHeight` for the final floor, including the pier, 2.425 m bridge, 13/26 cm entrance steps, 28 cm floor and launch pad. The central 128 × 128 Cannon heightfield at 1.953125 m spacing handles loose props.
4. Import the real swept movement routine below into a module in src. The player's origin is the sole. Resolve obstacles with a horizontal circle against oriented boxes, poles and tree trunks. Use a 0.36 m radius, 1.72 m debug capsule, 0.34 m maximum step, 46° slope, 0.40 m downward snap and 0.085 m maximum travel per substep. Split each move into `ceil(distance/0.085)` parts. Probe slopes at ±0.12 m. Above tan(46°), reject uphill travel if the next 0.32 m rises more than 0.088 m beyond the contact. A short riser with a level landing passes.
5. On a larger drop, clear grounded and integrate vertical velocity. Jump at 7.4 m/s and use 19.6 m/s² downwards. Clamp frame dt to 0–50 ms. This is a kinematic heightfield controller. Ceilings, stacked walkable floors and arbitrary moving platforms would need additional 3D sweeps.

```js
import { sweep, capsule } from './land.js'
import { getTerrainHeight, resolveSolidCollisions } from './world.js'

export function walk(player, world, velocity, seconds) {
  const dt = Math.min(.05, Math.max(0, seconds))
  return sweep(player.mesh.position, velocity.x * dt, velocity.z * dt,
    player, getTerrainHeight,
    (p, r) => resolveSolidCollisions(p, r, world), capsule.radius)
}
```

Press F3 on foot. If an embedded browser pauses animation callbacks for over 180 ms while the game remains visible, a 33 ms timer keeps the game responsive. F3 labels these ticks as updates/s because the browser controls how often frames reach the screen. Normal animation callbacks take over when they resume. The green wireframe shows the body, the orange ring shows the support plane and the yellow arrow shows its normal. Walk through (6, −17) towards the house and cross x=0 from z=115 to 216 and back. The grounded gap should stay close to 0. The mounted rider has a deliberate vertical offset. [The regression tests](tests/world.mjs) also exercise a 25 cm step, 90 cm ledge, steep slope and known triangle interiors.

## 2. Place vegetation

[forest.js](src/forest.js) contains the species tables, editable zones, deterministic growth, placement and batching. The catalogue has 50 structural variants per species. Seed = 90,471 + 7,919 × id for trees or 861,003 + 7,919 × id for shrubs. Girth, trunk curvature, branch counts, reach, forks, sprays, leaves and pigmentation vary. Meshes are generated on demand. Each model has three geometric levels. No tree or shrub uses a billboard.

| Mask | Condition in precedence order | Trees per 64 m cell | Shrubs per cell |
|---|---|---:|---:|
| Road, rail, building, water, sightline | Hard exclusion | 0 | 0 |
| Town | Radius under 29 m | 0 | 3 |
| Bank | Shore distance under 33 m | 8 | 18 |
| Rocky ridge | Elevation above 115 m or slope over 23° | 4 | 7 |
| Farm | Edge factor below 0.67 | 5 | 12 |
| Forest | Remaining valid ground | 13 | 21 |

Reject the water channel and 1.9 m bank margin, rail centreline within 8.6/5.2 m, main road within 8.5/5.7 m and cross street within 8/5 m for trees/small plants. Also exclude bridge approaches, paths to objectives, landmark radii, interactables within 3.2 m and building half-diagonals plus 5/2.8 m. Elevation range is −0.32 to 860 m, slope limits 33/39°. The exclusions run before artist overrides.

The following is the density calculation. S(a,b,x) is smoothstep and N is the seeded value noise from land.js. Use centred ±2 m gradient samples for gx and gz. Shore distance is the smaller of the lake and river edge distances. Shelter is a noise proxy for local exposure.

```text
aspect = saturate(.5 - .6*gz + .35*gx)
shelter = N(x/97 + 4, z/97)
moisture = saturate(.16 + .46*N(x/147,z/147) + .56*exp(-shore/32) - .18*aspect)
edge = S(20,132,radius) * (.37 + .63*S(67,169,distanceToFarm))
high = S(46,184,height)
density = (.17 + .76*edge + .54*exp(-shore/17))
        * (.35 + .69*moisture + .43*shelter)
        * (1 - .65*high) * (1 - S(18,40,slopeDegrees))
```

Use these optional brush entries before constructing the world. Reload after editing. Overlapping densities multiply. Extend the hard masks when placing new roads.

```js
import { brush } from './forest.js'
brush.push(
  { x: 152, z: -73, r: 25, biome: 'forest', density: 1.25 },
  { x: 164, z: -64, r: 8, density: 0 }
)
```

Seed each cell with `imul(ix,73856093) ^ imul(iz,19349663) ^ salt`, with salts 7969 and 4815. Scatter 34/46 candidates around three anchors, radii 4–22 m, every fourth candidate dispersed. Enforce 6.9/1.78 m same-layer spacing and half that margin at borders. Large, intermediate and sapling scale factors are 1.21, 0.76–1.01 and 0.48, multiplied by 0.86 + 0.19 × moisture. Expose roots above 9°. Below 0.24 moisture and above 0.45 aspect use dry pigment and 15% fallen timber probability instead of 2.5%.

The automated check compares position fingerprints, finite coordinates and triangle indices for 1,500 close meshes. In a 68 × 68 cell sample with test exclusions every tree and bush model occurs at least twice. Production includes extra exclusions at buildings and story objects.

## 3. Light, shade and weather the valley

1. In [main.js](src/main.js) set `s = sin((hour-6)*π/12)`, day = smoothstep(−0.16,0.23,s), sunset = clamp(1−2.6|s|,0,1). Aim one directional light from 120 m away along the sun vector or its opposite at night. Intensity = (0.42 + 2.78 × day) × (1 − 0.73 × wet). Interpolate from #88aae8 to #fff2d6 with #ffa157 near sunset. Hemisphere sky/ground #bcd8f5 and #4b4232, intensity 0.32–0.92. Prefilter the 1K HDR environment for image-based lighting at (0.06 + 0.55 × day) × (1 − 0.33 × wet). These approximate diffuse bounce and reflections without dynamic global illumination.
2. Use the sky dome in [world.js](src/world.js), zenith #040712 to #1b5c7a, horizon #0a1326 to #9ec8d9 blending towards #f09b59 at sunset. Base exponential-squared fog density = 0.000088 + 0.000037 × sunset + 0.00022 × wet. [valleyAir](src/rendering.js) reconstructs a ray from the depth texture and integrates up to 4,200 m. Per step accumulate `ds * exp(-max(y,0)/(145+65*wet)) * (.53+.75*noise) * (.00032+.0027*wet)`. Composite with opacity 1−exp(−sum). Sun forward scattering uses max(dot(ray,sun),0) raised to 12.
3. [groundMaterial](src/rendering.js) injects GLSL into the standard physical shader. Use sRGB diffuse and linear normal maps. World noise scales are 0.033, 0.26 and 2.3 per metre. Mix a 0.228 cycle/m layer with a rotated, 0.587× layer. Add damp earth, pale dust, thin root contours and stones by noise and slope. Snow uses a noisy height band from 395 to 702 m filtered by the upward normal. Road mode blends worn cobbles and asphalt patches.
4. [environment.js](src/environment.js) damps wetness towards 0 or 1 at 2/s. The shared uniform controls albedo, normals, rail grip and specular response. Puddles are smooth PBR highlights. The river and lake share a separate 640 × 360 mirrored scene pass with distorted projected coordinates, Fresnel and sun glints. Refresh every 32 frames beyond 38 m from shore, every 8 beyond 12 m, then every 4/2/1 frames by quality. The reflected view can lag on fast pans.

```glsl
// Inputs from the map_fragment block of groundMaterial
float mask = smoothstep(.46,.72,valueNoise(g*.52)+.18*detail)
           * smoothstep(.975,1.,wn.y);
float puddle = wet*wet*mask;
float roughnessFactor = mix(.79+.16*mid-.29*wet,.077,puddle);
vec3 tn = Ntex*2.-1.;
tn.xy *= mix(.82,.028,puddle)*(1.-.64*snow);
normal = normalize(tbn*tn);
```

5. For ground cover, [meadow](src/rendering.js) makes 16 m cells with up to 512 instanced clumps of nine two-sided blades. Colour the base dark, brighten the tip with a backlight term and displace tips by up to 0.081 m. Wind fades at 23–48 m. Draw full density below 1.5 cells, 45% below 2.6, then 15%. The translucency term approximates subsurface transmission.
6. For the shops, call `addDetailedBuilding` inside createWorld. [buildings.js](src/buildings.js) batches fittings by material. Alternate plaster, old timber and brick, use tinted metal with roughness 0.68, and vary grilles, shutters, AC vents, wiring, posters and stained gutters by building index. The 512 × 256 facade trim uses upper runoff and lower moss bands plus 420 seeded streaks. Dusty glazing uses a 0.19 view-dependent UV shift to simulate depth. It's an optical interior effect.

```js
// New example site in createWorld, before protectedZones is assembled
addDetailedBuilding({ x: 110, z: 30, w: 8, h: 3.7, d: 6,
  rotY: .32, style: 'brick', signTitle: 'VALLEY RADIO',
  signSub: 'REPAIRS', twoStory: true, porch: true })
```

7. Use ACES Filmic and a day/weather exposure target clamped to 0.95–1.45, calculated as 1.36 − 0.34 × day + 0.09 × wet. This adapts to the simulated sky, without histogram metering. On foot use 49° vertical FOV with 1.7 cm gait bob. Vehicles add up to 9°. Cinematic adds four offset blur taps over 14–90 m and bloom at strength 0.08, radius 0.35, threshold 0.92. The grade mixes in 9% luma and applies a soft vignette.

## 4. People and railway

[characters.js](src/characters.js) blends three body shapes and uses 13,380 skinned vertices per body, 16 bones and four weights per vertex. Faces have modeled features, blinking eyes, hair and individual proportions. Walking and sprinting coordinate hips, spine, elbows and knees. Cycling uses a two-link leg solver. Breathing, carrying, jumping, waving and sitting blend procedurally. See [sources and bake steps](ASSETS.md). There is no motion capture, muscle physics or facial performance capture.

[rail.js](src/rail.js) contains the full controller. The depot now connects to an 18-point closed route. Generate a vertical profile at about 4 m spacing, enforce a 2.2% grade envelope, average nine neighbours and compute 16,384 arc-length subdivisions. The final interpolated 2,250.4 m route measures up to about 2.26% grade. Both track and train query the same curve.

```js
import { alignment, advance } from './rail.js'
import { getTerrainHeight } from './world.js'
const track = alignment(getTerrainHeight)
const s = { distance: 0, speed: 0, notch: 3, reverser: 1, brake: 0 }
export function tick(seconds, wet, braking) {
  if (braking) s.notch = 0
  advance(s, Math.min(.05, Math.max(0, seconds)),
    track.pose(s.distance).tangent.y, wet, braking)
  return [0,1,2].map(i => {
    const d = s.distance - i*16.15
    return { rear: track.pose(d-4.83), front: track.pose(d+4.83),
      body: track.pose(d,9.66) }
  })
}
```

- Place the body at the bogie midpoint. Each bogie uses a 2.3 m tangent sample. Cant = clamp(−10 × signed curvature, −0.052, 0.052) radians. Rails sit at ±0.838 m. Wheel radius is 0.448 m and the inner flange is 0.472 m. Couplers use fixed arc spacing. Wheel meshes follow the bogies without independent axle rotation.
- Model 176 t total, 94 t adhesive mass. Requested force = notch/8 × min(232,000 N, 1,710,000 W / max(1,|v|)). Cap by 94,000 × 9.81 × (0.26 − 0.145 × wet) and flag slip above it. Subtract weight × grade and rolling resistance 2,900 + 95|v| + 9v² N. Clamp speed to −15…31 m/s and advance distance by v × dt. Reversal requires zero power and |v| ≤ 0.2 m/s.
- Brake fraction follows exponential rates 1.45/s applying and 0.85/s releasing. Full brake force is 9.8% of weight. The HUD estimates stopping distance using v²/(2 × max(0.25,0.98 + 9.81 × grade × sign(v))) + 0.7|v|. This is a game estimate.
- Rail roughness = 0.48 − 0.33 × wet. Sample local metal grain for soot and oil. Use a 68 m spotlight and a 12-sample cone integration in rain or low light within 80 m of the engine. Fire joint sounds every 12.8 m, vary exhaust with speed and notch, and emit sparks above 5 m/s and 54% braking. Chase uses 52° FOV and cab uses 66°. See [controls](README.md).

## 5. Browser budgets and verification

| Setting | Performance | Balanced | Cinematic |
|---|---:|---:|---:|
| Pixel ceiling | 610,000 | 1,500,000 | 3,200,000 |
| Device pixel ratio cap | 1 | 1 | 1.6 |
| Fog samples | 3 | 6 | 12 |
| Directional shadow refresh | Off | Alternate frames | Every frame |
| Foliage distance multiplier | 0.72 | 1 | 1.17 |
| Grass cell radius | 1 | 3 | 4 |
| Facade fittings | 46 m | 92 m | 92 m |

- Use one 2,048² PCF Soft map centred on the actor or engine, ±34 m, near 5 m, far 260 m, bias −0.0004 and normal bias 0.02. Additional cascades and virtual shadow maps are disabled. Cull building bases at 510 m, characters at 122 m and 104 m rail batches at 520 m.
- Reconsider foliage after 9 m of camera movement. Cell-edge thresholds for close, middle and far trees are 19/78/540 m, shrubs 11/39/185 m, scaled by preset. Within those cells clamp individual detail by distance at 38/113 m for trees and 24/69 m for bushes. Wind fades over 42–100 m. Distant silhouettes remain geometry. Mipmapped 64³ density noise breaks up crowns without transparent cards.
- Cap the source mesh cache at 26 MB. Merge by cell and layer. Release geometry and colliders when cells retire. A 4 ms queue budget applies between cells, with immediate work for nearby cells. One expensive cell can exceed that budget. Height arrays, merged meshes, render targets and textures have separate costs.
- For entry-level RTX profiling, start at Performance and target ≤33.3 ms/frame, ≤750 draws, ≤1.5 million triangles on ordinary frames and ≤512 MiB total GPU allocations. These are profiling targets. Reflection and shadow updates can exceed the draw budget. Check F3 on the main street, at the lake in rain and in the moving cab. Capture 60 seconds per location after warmup. Compare the 95th percentile against 33.3 ms on the target laptop before raising quality.
- Run `npm test` to check geometry, deterministic placement, rail poses and braking, ground contact and skin weights. Run `npm run build` for the deployment bundle. Browser smoke tests cover visible gameplay. Full campaign QA and RTX hardware benchmarking remain outstanding.
