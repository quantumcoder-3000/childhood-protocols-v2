import { panorama, horizon, lakeSurface, plantForest } from './environment.js';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { getTextures, makeSignTexture } from './textures.js';
import { createHumanCharacter } from './characters.js';

export const LANDMARKS = [
  { id: 'village', name: 'Village of Childhood (Center)', x: 0, z: 0, desc: 'Your 1980s rural hometown, shops & neighbors' },
  { id: 'lake', name: 'Ch.1-2: Glacial Lake & Playable Boat Pier', x: -46, z: 52, desc: 'Board Wooden Motorboat & sail to Floating Signal Buoy' },
  { id: 'overlook', name: 'Ch.3: Hilltop Overlook', x: 72, z: -58, desc: 'Elevated stone terrace for 1984 stargazing' },
  { id: 'observatory', name: 'Ch.4: Astronomical Observatory Dome', x: 92, z: -68, desc: 'Refractor telescope for Galaxies, Nebulae & Planets' },
  { id: 'electrician', name: "Ch.6: Kaka's Electrician Shop", x: -10, z: 12, desc: 'Radios, batteries & tatal soldering iron' },
  { id: 'school', name: 'Ch.7: Childhood School', x: 10, z: 22, desc: 'Master-ji’s classroom & space blackboard' },
  { id: 'waterfall', name: 'Ch.8: Whispering Pine Waterfall & Optics Lab', x: -412, z: -328, desc: 'Cascading mountain waterfall & Dr. Sen’s cabin' },
  { id: 'cottage', name: 'Ch.9-21: Player House & XP CRT Secret Lab', x: 6, z: -18, desc: 'Walk-in Player House (XP Computer on desk) + Lab Benches' },
  { id: 'blacksmith', name: 'Ch.11: Kamarshala Forge', x: -34, z: -18, desc: 'Lohar’s blacksmith forge & broken arc welder' },
  { id: 'watchtower', name: 'Ch.14: Riverside Stone Watchtower', x: 135, z: 168, desc: 'Sail river boat to watchtower pier for Titanium Struts' },
  { id: 'friend', name: 'Ch.15: Raju (Canal Race)', x: -4, z: 18, desc: 'Starts the timed Rocket Engine book race' },
  { id: 'canal', name: 'Ch.15: Canal Crate & Watermill', x: 45, z: 36, desc: 'Wooden crate beside the rushing canal' },
  { id: 'railway', name: 'Ch.16: Old Steam Railway & Cryo Depot', x: -548, z: 405, desc: 'Iron river viaduct & Foreman Vikram’s depot' },
  { id: 'windmill', name: 'Ch.17: Sunflower Windmill Farm (Miller Hari)', x: 452, z: 312, desc: 'Spinning timber windmill, Miller Hari & Stabilizer Gyros' },
  { id: 'ruins', name: 'Scenic: Ancient Stone Temple Ruins', x: 632, z: -468, desc: 'Mossy carved stone arches overlooking the valley' },
  { id: 'relay', name: 'Ch.18: Alpine Glacier Radio Peak', x: -355, z: -765, desc: 'High snow ridge with VHF telemetry relay dish' },
  { id: 'bridge', name: 'Ch.19: Steel River Bridge', x: 0, z: 165, desc: 'Grand truss bridge over the great river' },
  { id: 'launchpad', name: 'Ch.22: Rocket Launch Pad', x: 18, z: -34, desc: 'Concrete pad for the 02:50 AM 1987 ignition' },
];

export const CONSTELLATIONS = [
  { id: 'Orion_Belt', label: 'Orion Belt (Blueprint: Aerodynamic Fin)', blueprint: 'BP_AerodynamicFin', dir: new THREE.Vector3(0.55, 0.58, 0.60).normalize() },
  { id: 'Cassiopeia_Arc', label: 'Cassiopeia (Blueprint: Telemetry Optics)', blueprint: 'BP_TelemetryOptics', dir: new THREE.Vector3(-0.48, 0.62, 0.62).normalize() },
  { id: 'Polaris_Zenith', label: 'Polaris Zenith (Blueprint: Nozzle Bell)', blueprint: 'BP_NozzleBell', dir: new THREE.Vector3(0.08, 0.88, -0.46).normalize() },
];

function ridgeNoise(x, z) {
  return (
    Math.sin(x * 0.0022) * Math.cos(z * 0.0022) * 1.0 +
    Math.sin(x * 0.0065 + 1.3) * Math.cos(z * 0.0058 - 0.7) * 0.55 +
    Math.abs(Math.sin(x * 0.0014 + z * 0.0017)) * 0.9
  );
}

export function getTerrainHeight(x, z) {
  if (Math.abs(x+46)<1.75 && z>=31 && z<=58) return .32;
  if (Math.abs(x-135)<2.2 && z>=164 && z<=176) return .82;
  return terrain(x,z);
}

function terrain(x,z) {
  // Steel River Bridge deck (z = 136..194, x in [-5.5, 5.5])
  if (Math.abs(x) < 5.5 && z >= 136 && z <= 194) {
    return 2.4;
  }
  // Old Steam Railway Viaduct deck (x = -585..-525, z in [398, 412])
  if (Math.abs(z - 405) < 6.0 && x >= -585 && x <= -525) {
    return 3.2;
  }

  let h = Math.sin(x * 0.014) * Math.cos(z * 0.014) * 0.85 + Math.sin(x * 0.0028) * Math.cos(z * 0.0028) * 6.5;

  // Flatten Village of Childhood core around (0, 0)
  const villageDist = Math.hypot(x, z);
  const villageFlatten = Math.max(0, 1 - villageDist / 72);
  h *= 1 - villageFlatten * 0.95;

  // Flatten Scenic Hub Plateaus (wide 145m radius so 12km terrain grid samples them accurately with zero floating!)
  for (const [hx, hz, rad, targetH] of [
    [460, 320, 145, 4.0],
    [640, -480, 145, 22.0],
    [-420, -340, 145, 10.0],
    [-560, 410, 145, 1.5],
  ]) {
    const d = Math.hypot(x - hx, z - hz);
    if (d < rad) {
      const t = 1 - d / rad;
      h = THREE.MathUtils.lerp(h, targetH, Math.min(1, t * 2.2));
    }
  }

  // Hilltop Overlook (72, -58) & Observatory Dome Plateau (92, -68)
  const hillDist = Math.hypot(x - 72, z + 58);
  if (hillDist < 38) {
    const t = 1 - hillDist / 38;
    h += t * t * (3 - 2 * t) * 14.5;
  }
  const obsDist = Math.hypot(x - 92, z + 68);
  if (obsDist < 16) {
    const ot = 1 - obsDist / 16;
    h = THREE.MathUtils.lerp(h, 12.2, Math.min(1, ot * 1.4));
  }

  // Alpine Glacier Radio Peak (-360, -780)
  const relayDist = Math.hypot(x + 360, z + 780);
  if (relayDist < 160) {
    const t = 1 - relayDist / 160;
    h += t * t * (3 - 2 * t) * 68.0;
  }

  // Distant Silhouette Ridge (-95, -85)
  const ridgeDist = Math.hypot(x + 95, z + 85);
  if (ridgeDist < 42) {
    const t = 1 - ridgeDist / 42;
    h += t * t * (3 - 2 * t) * 18.0;
  }

  // Glacial Mountain Lake (-52, 68)
  const lakeDist = Math.hypot((x + 52) / 1.4, z - 68);
  if (lakeDist < 34) {
    const lt = 1 - lakeDist / 34;
    h -= lt * lt * 4.8;
  }

  // Navigable Lake-to-River Outlet Channel (x = -52, z = 90..158)
  if (z >= 88 && z <= 158 && Math.abs(x + 52) < 11) {
    const ct = 1 - Math.abs(x + 52) / 11;
    h = THREE.MathUtils.lerp(h, -3.2, ct * ct);
  }

  // Riverside Watchtower terrace (135, 165)
  const wtDist = Math.hypot(x - 135, z - 165);
  if (wtDist < 14) {
    const wt = 1 - wtDist / 14;
    h = THREE.MathUtils.lerp(h, 0.85, Math.min(1, wt * 1.6));
  }

  // Great Winding River running E-W across the 12km valley (z ~ 165)
  const riverCenterZ = 165 + Math.sin(x * 0.004) * 55;
  const riverDist = Math.abs(z - riverCenterZ);
  if (riverDist < 22) {
    const rt = 1 - riverDist / 22;
    h = THREE.MathUtils.lerp(h, -3.5, rt * rt);
  }

  // Canal around x = 45, z = 8..165
  if (z > 8 && z < 165 && Math.abs(x - 45) < 7.5) {
    const ct = 1 - Math.abs(x - 45) / 7.5;
    h -= ct * 1.6;
  }

  // Massive Outer 12km Alpine & Himalayan Mountain Ranges (r > 900m -> +360m peaks!)
  const radial = Math.hypot(x, z);
  if (radial > 900) {
    const mAlpha = Math.min(1, (radial - 900) / 3600);
    const n = ridgeNoise(x, z);
    h += mAlpha * mAlpha * (80 + n * 95);
  }

  return h;
}

export function resolveSolidCollisions(pos, entR, world) {
  for (let i = 0; i < world.solidColliders.length; i++) {
    const c = world.solidColliders[i];
    if (c.type === 'circle') {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const minD = entR + c.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        const push = minD - d;
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      }
    } else if (c.type === 'obb') {
      const relX = pos.x - c.x;
      const relZ = pos.z - c.z;
      const lx = relX * c.cos + relZ * c.sin;
      const lz = -relX * c.sin + relZ * c.cos;
      const clampX = Math.max(-c.hw, Math.min(c.hw, lx));
      const clampZ = Math.max(-c.hd, Math.min(c.hd, lz));
      const dx = lx - clampX;
      const dz = lz - clampZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < entR * entR) {
        let pushX = 0, pushZ = 0;
        if (distSq > 1e-6) {
          const d = Math.sqrt(distSq);
          const overlap = entR - d;
          pushX = (dx / d) * overlap;
          pushZ = (dz / d) * overlap;
        } else {
          const ox = c.hw - Math.abs(lx) + entR;
          const oz = c.hd - Math.abs(lz) + entR;
          if (ox < oz) pushX = lx >= 0 ? ox : -ox;
          else pushZ = lz >= 0 ? oz : -oz;
        }
        pos.x += pushX * c.cos - pushZ * c.sin;
        pos.z += pushX * c.sin + pushZ * c.cos;
      }
    }
  }
}

export function createWorld(scene, physWorld) {
  const tex = getTextures();
  const world = {
    interactables: [],
    scavengeItems: [],
    physicsProps: [],
    solidColliders: [],
    trafficCars: [],
    cloudMeshes: [],
    constellationMarkers: [],
    npcs: [],
    birds: [],
    windowMats: [],
    lanternLights: [],
    buildingFootprints: [],
    windmillBlades: null,
    waterfallMeshes: [],
    skyGroup: new THREE.Group(),
    crtScreenMesh: null,
    watcherMesh: null,
    playableBoat: null,
    buoyMesh: null,
    labDropZone: new THREE.Vector3(6, getTerrainHeight(6, -16), -12),
    silhouetteCamPos: new THREE.Vector3(-92, getTerrainHeight(-95, -85) + 2.6, -82),
    cottageCamPos: new THREE.Vector3(6.2, getTerrainHeight(6, -23) + 1.85, -22.3),
    cottageCrtLookAt: new THREE.Vector3(6.2, getTerrainHeight(6, -23) + 1.48, -24.9),
  };

  world.isNavigableWater = (x, z) => {
    const inLake = Math.hypot((x + 52) / 1.35, z - 68) < 28.5;
    const inOutlet = z >= 88 && z <= 156 && Math.abs(x + 52) < 8.5;
    const riverCenterZ = 165 + Math.sin(x * 0.004) * 55;
    const inRiver = Math.abs(z - riverCenterZ) < 18.0 && Math.abs(x) < 2400;
    return inLake || inOutlet || inRiver;
  };

  scene.fog = new THREE.FogExp2(0x9bc2e6, 0.000045);

  function addCircleCollider(x, z, r, label = 'Obstacle') {
    world.solidColliders.push({ type: 'circle', x, z, r, label });
  }
  function addBoxCollider(x, z, w, d, rotY = 0, label = 'Building') {
    world.solidColliders.push({ type: 'obb', x, z, hw: w / 2, hd: d / 2, cos: Math.cos(rotY), sin: Math.sin(rotY), label });
  }

  // --- Cannon-ES Heightfield covering central Village & Lake ---
  const hfSize = 70;
  const hfStep = 5.0;
  const hfMatrix = [];
  for (let i = 0; i <= hfSize; i++) {
    const row = [];
    const wx = (i - hfSize / 2) * hfStep;
    for (let j = 0; j <= hfSize; j++) {
      const wz = (hfSize / 2 - j) * hfStep;
      row.push(getTerrainHeight(wx, wz));
    }
    hfMatrix.push(row);
  }
  const hfBody = new CANNON.Body({ mass: 0 });
  hfBody.addShape(new CANNON.Heightfield(hfMatrix, { elementSize: hfStep }));
  hfBody.position.set(-(hfSize * hfStep) / 2, 0, (hfSize * hfStep) / 2);
  hfBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  physWorld.addBody(hfBody);

  // --- Huge 7,800m Atmospheric Sky Dome with Volumetric FBM Cumulus Clouds ---
  const skyUniforms = {
    rangeMap: { value: panorama() },
    rain: { value: 0 },
    topColor: { value: new THREE.Color(0x1b5c7a) },
    horizonColor: { value: new THREE.Color(0xeea66a) },
    sunDir: { value: new THREE.Vector3(-0.6, 0.22, -0.75).normalize() },
    sunGlow: { value: 1.0 },
    uTime: { value: 0.0 },
    cloudTint: { value: new THREE.Color(0xffffff) },
  };
  const skyDomeMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 vWorldPos; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldPos = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      ${horizon}
      uniform vec3 topColor, horizonColor, cloudTint;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float v = 0.0, a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldPos-cameraPosition);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.52));
        vec3 sDir = normalize(sunDir);
        float sunAmt = max(dot(d, sDir), 0.0);
        col += vec3(1.0, 0.72, 0.42) * pow(sunAmt, 12.0) * 0.45 * sunGlow;
        col += vec3(1.0, 0.96, 0.85) * pow(sunAmt, 180.0) * 0.9 * sunGlow;

        // Ray-projected volumetric FBM cumulus clouds above horizon
        if (d.y > 0.03) {
          vec2 cloudUV = d.xz / (d.y + 0.14) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float baseN = fbm(cloudUV);
          float detailN = fbm(cloudUV * 2.7 + vec2(3.1, -1.8));
          float density = smoothstep(0.46, 0.78, baseN * 0.78 + detailN * 0.28);
          float lightSample = fbm(cloudUV + sDir.xz * 0.14);
          float selfShadow = clamp(1.0 - (lightSample - baseN) * 2.4, 0.35, 1.0);
          vec3 cloudShadowCol = mix(topColor * 0.55 + vec3(0.22, 0.26, 0.34), horizonColor * 0.75, 0.35);
          vec3 cloudLitCol = cloudTint * (0.85 + 0.45 * pow(sunAmt, 4.0) * sunGlow);
          vec3 cloudCol = mix(cloudShadowCol, cloudLitCol, selfShadow);
          float horizonFade = smoothstep(0.03, 0.22, d.y);
          col = mix(col, cloudCol, density * horizonFade * 0.92);
        }

        float band = 1.-smoothstep(.38,.54,d.y);
        col = mix(col, distant(d), band * smoothstep(-.22,-.02,d.y));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(7800, 32, 20), skyDomeMat));
  world.skyUniforms = skyUniforms;

  // Sun & Cratered Moon at orbital horizon distance
  const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(140, 24, 24), new THREE.MeshBasicMaterial({ color: 0xfff5d6 }));
  scene.add(sunDisc);
  world.sunDisc = sunDisc;

  const moonDisc = new THREE.Mesh(
    new THREE.SphereGeometry(110, 24, 24),
    new THREE.MeshStandardMaterial({ map: tex.moon, roughness: 0.95, emissive: 0x222a38, emissiveIntensity: 0.45 })
  );
  scene.add(moonDisc);
  world.moonDisc = moonDisc;

  const hemiLight = new THREE.HemisphereLight(0xbcd8f5, 0x4b4232, 0.92);
  scene.add(hemiLight);
  const sunMoonLight = new THREE.DirectionalLight(0xfff4de, 2.45);
  sunMoonLight.castShadow = true;
  sunMoonLight.shadow.mapSize.set(2048, 2048);
  sunMoonLight.shadow.bias = -0.0004;
  sunMoonLight.shadow.normalBias = 0.02;
  sunMoonLight.shadow.camera.near = 5;
  sunMoonLight.shadow.camera.far = 260;
  const sd = 34;
  sunMoonLight.shadow.camera.left = -sd;
  sunMoonLight.shadow.camera.right = sd;
  sunMoonLight.shadow.camera.top = sd;
  sunMoonLight.shadow.camera.bottom = -sd;
  scene.add(sunMoonLight);
  scene.add(sunMoonLight.target);
  world.hemiLight = hemiLight;
  world.sunMoonLight = sunMoonLight;

  // --- Helper to build colored multi-biome terrain mesh ---
  function buildTerrainPatch(size, segs, offsetY = 0, flattenInner = false) {
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const cols = [];
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let y = terrain(x, z) + offsetY;
      if (flattenInner && Math.abs(x) < 265 && Math.abs(z) < 265) {
        y -= 8; // Sink outer patch slightly under high-res inner terrain
      }
      pos.setY(i, y);

      const onVillageDirt = (Math.abs(x) < 4.6 && z > -46 && z < 140) || (Math.abs(z - 8) < 3.6 && x > -48 && x < 55);
      const onCountryTrail = Math.abs(z - (x * 0.72)) < 4.5 && Math.hypot(x, z) < 780;

      if (y > 85) {
        const snowMix = Math.min(1, (y - 85) / 60);
        cols.push(THREE.MathUtils.lerp(0.42, 0.95, snowMix), THREE.MathUtils.lerp(0.41, 0.97, snowMix), THREE.MathUtils.lerp(0.40, 0.99, snowMix));
      } else if (y > 32) {
        const gVar = Math.sin(x * 0.04) * Math.cos(z * 0.04) * 0.05;
        cols.push(0.36 + gVar, 0.35 + gVar, 0.32 + gVar);
      } else if (onVillageDirt || onCountryTrail) {
        cols.push(0.50, 0.39, 0.27);
      } else if (y < -0.5) {
        cols.push(0.30, 0.27, 0.21);
      } else {
        const patch = Math.sin(x * 0.04) * Math.cos(z * 0.04) * 0.07;
        cols.push(0.22 + patch, 0.39 + patch, 0.16);
      }
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        map: flattenInner ? tex.grassTerrainFar : tex.grassTerrain,
        normalMap: flattenInner ? tex.grassTerrainFarNormal : tex.grassTerrainNormal,
        normalScale: new THREE.Vector2(1.85, 1.85),
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.0,
      })
    );
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  // 1. Razor-sharp Inner Valley Terrain (600m x 600m) + 2. Colossal 12,000m x 12,000m (100x area!) Open World
  buildTerrainPatch(600, 260, 0, false);
  buildTerrainPatch(12000, 220, 0, true);

  // Poly Haven Cobblestone & Forest Earth Road Overlay in Village Center
  const villageRoadMat = new THREE.MeshStandardMaterial({
    map: tex.cobble,
    normalMap: tex.cobbleNormal,
    normalScale: new THREE.Vector2(1.85, 1.85),
    roughness: 0.86,
    color: 0xd0bea6,
  });
  const mainVillageRoad = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 102), villageRoadMat);
  mainVillageRoad.rotation.x = -Math.PI / 2;
  mainVillageRoad.position.set(0, 0.07, 4);
  mainVillageRoad.receiveShadow = true;
  scene.add(mainVillageRoad);
  world.road = villageRoadMat;

  const crossVillageRoad = new THREE.Mesh(new THREE.PlaneGeometry(7.0, 106), villageRoadMat);
  crossVillageRoad.rotation.x = -Math.PI / 2;
  crossVillageRoad.rotation.z = Math.PI / 2;
  crossVillageRoad.position.set(4, 0.06, 8);
  crossVillageRoad.receiveShadow = true;
  scene.add(crossVillageRoad);

  // --- Vast Winding River, Glacial Lake & Canal Water ---
  const waterMat = lakeSurface(skyUniforms);
  const riverPlane = new THREE.Mesh(new THREE.PlaneGeometry(5200, 54, 240, 1), waterMat);
  const banks=riverPlane.geometry.attributes.position;
  for(let i=0;i<banks.count;i++) banks.setY(i,banks.getY(i)-55*Math.sin(banks.getX(i)*.004));
  riverPlane.rotation.x = -Math.PI / 2;
  riverPlane.position.set(0, -0.52, 165);
  scene.add(riverPlane);

  const lakeMesh = new THREE.Mesh(new THREE.CircleGeometry(34, 36), waterMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.set(-52, -0.50, 68);
  lakeMesh.scale.set(1.4, 1.0, 1.0);
  scene.add(lakeMesh);

  // Outlet Channel linking Lake to Great Winding River for full boat navigation
  const outletWater = new THREE.Mesh(new THREE.PlaneGeometry(19, 72), waterMat);
  outletWater.rotation.x = -Math.PI / 2;
  outletWater.position.set(-52, -0.51, 122);
  scene.add(outletWater);

  // Lake Wooden Pier
  const woodMat = new THREE.MeshStandardMaterial({ map: tex.wood, normalMap: tex.woodNormal, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.84 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b444d, metalness: 0.8, roughness: 0.38 });
  const dockGroup = new THREE.Group();
  dockGroup.position.set(-46, 0.0, 50);
  const dockDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 27), woodMat);
  dockDeck.position.set(0, 0.2, -5.5);
  dockGroup.add(dockDeck);
  scene.add(dockGroup);
  for(let i=-18;i<=8;i+=3.2) for(const x of [-1.65,1.65]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,4,9),woodMat);
    post.position.set(x,-1.28,i);
    post.castShadow=true;
    dockGroup.add(post);
  }

  // --- Playable Wooden Motorboat moored at Lake Pier (-42.5, 56.5) ---
  const boatGroup = new THREE.Group();
  boatGroup.position.set(-42.5, -0.45, 56.5);
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x6b3e22, map: tex.wood, normalMap: tex.woodNormal, roughness: 0.65 });
  const boatTrimMat = new THREE.MeshStandardMaterial({ color: 0xe8e2d5, roughness: 0.45 });
  const keelMesh = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.62, 4.1), hullMat);
  keelMesh.position.y = 0.16;
  keelMesh.castShadow = true;
  const prowMesh = new THREE.Mesh(new THREE.ConeGeometry(0.92, 1.45, 4), hullMat);
  prowMesh.rotation.x = Math.PI / 2;
  prowMesh.rotation.z = Math.PI / 4;
  prowMesh.scale.set(1.2, 1.0, 0.68);
  prowMesh.position.set(0, 0.22, 2.55);
  const gunwaleL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 4.15), boatTrimMat);
  gunwaleL.position.set(-0.82, 0.50, 0);
  const gunwaleR = gunwaleL.clone();
  gunwaleR.position.x = 0.82;
  const benchMid = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.52), woodMat);
  benchMid.position.set(0, 0.36, 0.25);
  const benchStern = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.12, 0.52), woodMat);
  benchStern.position.set(0, 0.36, -1.35);
  const outboardMotor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.62, 0.42), steelMat);
  outboardMotor.position.set(0, 0.48, -2.15);
  const boatProp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 6), new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.85 }));
  boatProp.rotation.x = Math.PI / 2;
  boatProp.position.set(0, -0.05, -2.30);
  const bowLampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe4a0 }));
  bowLampBulb.position.set(0, 0.62, 2.25);
  const bowSpot = new THREE.SpotLight(0xffe8b0, 0, 55, Math.PI / 5, 0.4, 1.2);
  bowSpot.position.set(0, 0.72, 2.3);
  const bowSpotTarget = new THREE.Object3D();
  bowSpotTarget.position.set(0, 0.1, 14);
  bowSpot.target = bowSpotTarget;
  boatGroup.add(keelMesh, prowMesh, gunwaleL, gunwaleR, benchMid, benchStern, outboardMotor, boatProp, bowLampBulb, bowSpot, bowSpotTarget);
  scene.add(boatGroup);

  world.playableBoat = {
    mesh: boatGroup,
    propeller: boatProp,
    bowSpot,
    lampOn: false,
    yaw: -0.86,
    speed: 0,
    steer: 0,
    radius: 4.5,
  };
  world.interactables.push({
    id: 'playable_boat', type: 'boat', name: 'Wooden Motorboat',
    prompt: '[E] Board & Sail Wooden Motorboat',
    position: boatGroup.position, radius: 4.6, mesh: boatGroup,
  });

  // --- Floating Signal Buoy on Glacial Lake (-68, 78) ---
  const buoyGroup = new THREE.Group();
  buoyGroup.position.set(-68, -0.45, 78);
  const buoyBase = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.75, 12), new THREE.MeshStandardMaterial({ color: 0xd4402f, roughness: 0.45 }));
  const buoyMast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.28, 2.2, 8), boatTrimMat);
  buoyMast.position.y = 1.4;
  const buoyBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshBasicMaterial({ color: 0xffb838 }));
  buoyBeacon.position.y = 2.6;
  buoyGroup.add(buoyBase, buoyMast, buoyBeacon);
  scene.add(buoyGroup);
  world.buoyMesh = buoyGroup;
  world.interactables.push({
    id: 'lake_buoy', type: 'buoy', name: 'Lake Telemetry Signal Buoy',
    prompt: '[E] Inspect Lake Signal Buoy & Recover Chip (Ch.2)',
    position: buoyGroup.position, radius: 6.2, mesh: buoyGroup,
  });

  // Steel Truss River Bridge (z = 136..194)
  const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.45, 58), woodMat);
  bridgeDeck.position.set(0, 2.2, 165);
  bridgeDeck.receiveShadow = true;
  scene.add(bridgeDeck);
  for (const bx of [-4.7, 4.7]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.4, 58), steelMat);
    rail.position.set(bx, 3.1, 165);
    scene.add(rail);
    addBoxCollider(bx, 165, 0.8, 58, 0, 'Bridge Guardrail');
    for (let bz = 140; bz <= 190; bz += 10) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.8, 0.45), steelMat);
      arch.position.set(bx, 4.6, bz);
      scene.add(arch);
    }
  }

  // --- Stars & Massive High-Altitude Clouds ---
  const starGeo = new THREE.BufferGeometry();
  const starPos = [];
  for (let i = 0; i < 3400; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.96 + 0.04);
    const r = 6800;
    starPos.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xeef5ff, size: 14.0, transparent: true, opacity: 0 });
  world.skyGroup.add(new THREE.Points(starGeo, starMat));
  world.starMat = starMat;

  for (const c of CONSTELLATIONS) {
    const sm = new THREE.Mesh(new THREE.SphereGeometry(18, 10, 10), new THREE.MeshBasicMaterial({ color: 0x6eff9c, transparent: true, opacity: 0 }));
    sm.position.copy(c.dir).multiplyScalar(5400);
    world.skyGroup.add(sm);
    world.constellationMarkers.push({ ...c, mesh: sm });
  }
  scene.add(world.skyGroup);

  // Overhead exhaust-catch cloud layer (subtle soft clouds for 02:50 AM launch illumination; sky dome renders main volumetric clouds!)
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf7f9fc, roughness: 0.98, transparent: true, opacity: 0.16, depthWrite: false });
  world.cloudMat = cloudMat;
  for (let i = 0; i < 12; i++) {
    const cluster = new THREE.Group();
    const angle = (i / 12) * Math.PI * 2;
    const rad = 110 + (i % 3) * 140;
    cluster.position.set(Math.cos(angle) * rad, 195 + (i % 2) * 40, Math.sin(angle) * rad);
    const puff = new THREE.Mesh(new THREE.SphereGeometry(48, 12, 8), cloudMat);
    puff.scale.set(2.2, 0.25, 1.5);
    cluster.add(puff);
    scene.add(cluster);
    world.cloudMeshes.push(cluster);
  }

  // --- Flocking Birds ---
  const birdMat = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < 36; i++) {
    const bird = new THREE.Group();
    const wingGeo = new THREE.PlaneGeometry(0.5, 0.18);
    const wingL = new THREE.Mesh(wingGeo, birdMat);
    wingL.position.x = -0.24;
    const wingR = new THREE.Mesh(wingGeo, birdMat);
    wingR.position.x = 0.24;
    bird.add(wingL, wingR);
    scene.add(bird);
    world.birds.push({
      group: bird, wingL, wingR,
      centerX: (Math.random() - 0.5) * 420,
      centerZ: (Math.random() - 0.5) * 420,
      alt: 22 + Math.random() * 34,
      radius: 16 + Math.random() * 35,
      speed: 0.35 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // --- Village of Childhood Houses (Full Poly Haven PBR Diffuse + Normal Maps!) ---
  const brickMat = new THREE.MeshStandardMaterial({ map: tex.brick, normalMap: tex.brickNormal, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.86 });
  const stuccoMat = new THREE.MeshStandardMaterial({ map: tex.stucco, normalMap: tex.stuccoNormal, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.90 });
  const roofMat = new THREE.MeshStandardMaterial({ map: tex.roof, normalMap: tex.roofNormal, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.72 });
  const rockMat = new THREE.MeshStandardMaterial({ map: tex.rock, normalMap: tex.rockNormal, normalScale: new THREE.Vector2(1.8, 1.8), roughness: 0.92 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, normalMap: tex.woodNormal, roughness: 0.78 });

  function addDetailedBuilding(opts) {
    const { x, z, w = 8, h = 4.2, d = 6, rotY = 0, style = 'wood', signTitle = null, signSub = '', twoStory = false, porch = true, lamp = true } = opts;
    const y = getTerrainHeight(x, z);
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.rotation.y = rotY;

    const wallM = style === 'brick' ? brickMat : style === 'stucco' ? stuccoMat : woodMat;
    const totalH = twoStory ? h * 1.72 : h;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.45, d + 0.35), rockMat);
    plinth.position.y = 0.22;
    b.add(plinth);

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, totalH, d), wallM);
    body.position.y = 0.45 + totalH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    b.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.80, 2.3, 4), roofMat);
    roof.position.y = 0.45 + totalH + 1.1;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    b.add(roof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.9, 0.65), brickMat);
    chimney.position.set(w * 0.28, 0.45 + totalH + 1.25, -d * 0.2);
    b.add(chimney);

    const frontZ = d / 2 + 0.04;
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.25, 0.08), trimMat);
    door.position.set(0, 1.58, frontZ);
    b.add(door);

    const winMat = new THREE.MeshStandardMaterial({ map: tex.windowPane, emissive: 0xffa640, emissiveIntensity: 0.15, roughness: 0.18 });
    world.windowMats.push(winMat);
    for (const wx of [-w * 0.3, w * 0.3]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.28, 0.10), trimMat);
      frame.position.set(wx, 2.15, frontZ);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.06), winMat);
      pane.position.set(wx, 2.15, frontZ + 0.06);
      b.add(frame, pane);
    }

    if (porch) {
      const porchD = 2.1;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.25, porchD), woodMat);
      deck.position.set(0, 0.35, d / 2 + porchD / 2);
      b.add(deck);
      const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.18, porchD + 0.35), roofMat);
      porchRoof.position.set(0, 3.35, d / 2 + porchD / 2);
      porchRoof.rotation.x = 0.16;
      b.add(porchRoof);
      for (const px of [-w * 0.44, -1.2, 1.2, w * 0.44]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.95, 8), woodMat);
        post.position.set(px, 1.88, d / 2 + porchD - 0.18);
        b.add(post);
      }
      const porchRailL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.08, 0.08), trimMat);
      porchRailL.position.set(-w * 0.29, 1.15, d / 2 + porchD - 0.18);
      const porchRailR = porchRailL.clone();
      porchRailR.position.x = w * 0.29;
      b.add(porchRailL, porchRailR);
    }

    // Architectural details: corner stone quoins & gable roof rafters
    for (const qx of [-w / 2 + 0.06, w / 2 - 0.06]) {
      for (const qz of [-d / 2 + 0.06, d / 2 - 0.06]) {
        const quoin = new THREE.Mesh(new THREE.BoxGeometry(0.30, totalH, 0.30), rockMat);
        quoin.position.set(qx, 0.45 + totalH / 2, qz);
        b.add(quoin);
      }
    }

    if (signTitle) {
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(Math.min(w * 0.78, 5.4), 1.35, 0.14),
        new THREE.MeshStandardMaterial({ map: makeSignTexture(signTitle, signSub), roughness: 0.7 })
      );
      signMesh.position.set(0, twoStory ? 4.1 : 3.95, d / 2 + (porch ? 2.15 : 0.18));
      b.add(signMesh);
    }

    if (lamp) {
      const pLight = new THREE.PointLight(0xffb55c, 2, 18, 1.6);
      pLight.position.set(0, 2.9, d / 2 + 1.6);
      b.add(pLight);
      world.lanternLights.push(pLight);
    }

    scene.add(b);
    world.buildingFootprints.push({ x, z, w, d, name: signTitle || 'House' });

    const effD = porch ? d + 2.0 : d;
    const shiftZ = porch ? 1.0 : 0;
    addBoxCollider(x + Math.sin(rotY) * shiftZ, z + Math.cos(rotY) * shiftZ, w + 0.4, effD + 0.4, rotY, signTitle || 'Building');
  }

  // Village of Childhood Houses
  addDetailedBuilding({ x: -12, z: -2, w: 8.5, h: 4.0, d: 6.5, rotY: Math.PI / 2, style: 'wood', signTitle: 'GENERAL STORE', signSub: 'EST. 1978', twoStory: true });
  addDetailedBuilding({ x: -12, z: 12, w: 7.5, h: 3.6, d: 6.0, rotY: Math.PI / 2, style: 'stucco', signTitle: "KAKA'S ELECTRICIAN", signSub: 'RADIOS & BATTERIES' });
  addDetailedBuilding({ x: -12, z: 26, w: 8.0, h: 3.8, d: 6.2, rotY: Math.PI / 2, style: 'brick', signTitle: 'POST & TELEGRAPH', signSub: 'PIN 741102' });
  addDetailedBuilding({ x: -12, z: -18, w: 7.5, h: 3.5, d: 6.0, rotY: Math.PI / 2, style: 'wood', signTitle: 'CHAI & SWEETS', signSub: 'TEA STALL' });
  addDetailedBuilding({ x: 12, z: 22, w: 11.0, h: 4.4, d: 7.2, rotY: -Math.PI / 2, style: 'brick', signTitle: 'CHILDHOOD SCHOOL', signSub: 'SCIENCE & ASTRONOMY', twoStory: true });
  addDetailedBuilding({ x: 12, z: 6, w: 8.2, h: 3.7, d: 6.0, rotY: -Math.PI / 2, style: 'stucco', signTitle: 'GRAIN & FLOUR MILL', signSub: 'HARDWARE DEPOT' });
  addDetailedBuilding({ x: 12, z: -8, w: 7.2, h: 3.5, d: 5.5, rotY: -Math.PI / 2, style: 'wood', signTitle: 'BOOK STALL', signSub: 'USED MANUALS' });

  // --- WALK-IN FURNISHED PLAYER'S HOUSE (6, -23) WITH WINDOWS XP CRT DESK INSIDE ---
  const houseX = 6, houseZ = -23;
  const houseY = getTerrainHeight(houseX, houseZ);
  const houseW = 10.0, houseD = 7.6, houseH = 3.8;
  const pHouse = new THREE.Group();
  pHouse.position.set(houseX, houseY, houseZ);

  const houseFloor = new THREE.Mesh(new THREE.BoxGeometry(houseW + 0.4, 0.28, houseD + 0.4), woodMat);
  houseFloor.position.set(0, 0.14, 0);
  houseFloor.receiveShadow = true;
  pHouse.add(houseFloor);

  // Solid North, West, East & Split-Doorway South Walls so player walks right inside!
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(houseW, houseH, 0.32), stuccoMat);
  wallBack.position.set(0, 0.28 + houseH / 2, -houseD / 2);
  wallBack.castShadow = true;
  wallBack.receiveShadow = true;
  const wallWest = new THREE.Mesh(new THREE.BoxGeometry(0.32, houseH, houseD), stuccoMat);
  wallWest.position.set(-houseW / 2, 0.28 + houseH / 2, 0);
  wallWest.castShadow = true;
  const wallEast = new THREE.Mesh(new THREE.BoxGeometry(0.32, houseH, houseD), stuccoMat);
  wallEast.position.set(houseW / 2, 0.28 + houseH / 2, 0);
  wallEast.castShadow = true;

  // Front wall with open 2.2m centered doorway
  const wallFrontL = new THREE.Mesh(new THREE.BoxGeometry(3.9, houseH, 0.32), stuccoMat);
  wallFrontL.position.set(-3.05, 0.28 + houseH / 2, houseD / 2);
  wallFrontL.castShadow = true;
  const wallFrontR = new THREE.Mesh(new THREE.BoxGeometry(3.9, houseH, 0.32), stuccoMat);
  wallFrontR.position.set(3.05, 0.28 + houseH / 2, houseD / 2);
  wallFrontR.castShadow = true;
  const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 0.34), stuccoMat);
  doorHeader.position.set(0, 0.28 + houseH - 0.67, houseD / 2);
  const doorFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.40), trimMat);
  doorFrameL.position.set(-1.12, 1.5, houseD / 2);
  const doorFrameR = doorFrameL.clone();
  doorFrameR.position.x = 1.12;
  const openDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 0.08), trimMat);
  openDoorLeaf.position.set(-1.55, 1.48, houseD / 2 - 0.62);
  openDoorLeaf.rotation.y = Math.PI * 0.42;

  const houseRoof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(houseW, houseD) * 0.80, 2.4, 4), roofMat);
  houseRoof.position.set(0, 0.28 + houseH + 1.15, 0);
  houseRoof.rotation.y = Math.PI / 4;
  houseRoof.castShadow = true;
  const hSign = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 1.1, 0.14),
    new THREE.MeshStandardMaterial({ map: makeSignTexture("PLAYER'S HOUSE", 'BEDROOM & XP COMPUTER'), roughness: 0.7 })
  );
  hSign.position.set(0, 0.28 + houseH - 0.35, houseD / 2 + 0.22);
  const houseCeilingBulb = new THREE.PointLight(0xffdfb0, 5.5, 14, 1.4);
  houseCeilingBulb.position.set(0, 3.65, -0.5);
  const hFrontPorch = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.24, 1.8), woodMat);
  hFrontPorch.position.set(0, 0.14, houseD / 2 + 0.9);
  pHouse.add(wallBack, wallWest, wallEast, wallFrontL, wallFrontR, doorHeader, doorFrameL, doorFrameR, openDoorLeaf, houseRoof, hSign, houseCeilingBulb, hFrontPorch);

  // Player House Interior Furniture: Bed (West), Bookshelf (East), Rocket Posters (North Wall)
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 2.55), trimMat);
  bedFrame.position.set(-3.4, 0.52, -1.4);
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.24, 2.38), new THREE.MeshStandardMaterial({ color: 0xe6e0d5, roughness: 0.9 }));
  mattress.position.set(-3.4, 0.86, -1.4);
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.16, 1.65), new THREE.MeshStandardMaterial({ color: 0x2d5e7a, roughness: 0.88 }));
  quilt.position.set(-3.4, 0.94, -1.0);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.16, 0.48), new THREE.MeshStandardMaterial({ color: 0xfaf6ee }));
  pillow.position.set(-3.4, 1.02, -2.25);

  const bookshelf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.4, 0.65), trimMat);
  bookshelf.position.set(3.5, 1.48, -1.6);
  const posterSpace = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.04), new THREE.MeshStandardMaterial({ map: tex.xpScreen, emissive: 0x224466, emissiveIntensity: 0.25 }));
  posterSpace.position.set(-1.9, 2.35, -houseD / 2 + 0.20);
  const deskChair = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.55, 0.62), trimMat);
  deskChair.position.set(0.2, 0.55, -0.75);
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.68, 0.12), trimMat);
  chairBack.position.set(0.2, 1.12, -0.48);
  pHouse.add(bedFrame, mattress, quilt, pillow, bookshelf, posterSpace, deskChair, chairBack);
  scene.add(pHouse);

  world.buildingFootprints.push({ x: houseX, z: houseZ, w: houseW, d: houseD, name: "Player's House" });
  // Wall segment colliders keeping doorway at x = 4.9..7.1 completely walkable!
  addBoxCollider(houseX, houseZ - houseD / 2, houseW, 0.4, 0, 'Player House Back Wall');
  addBoxCollider(houseX - houseW / 2, houseZ, 0.4, houseD, 0, 'Player House West Wall');
  addBoxCollider(houseX + houseW / 2, houseZ, 0.4, houseD, 0, 'Player House East Wall');
  addBoxCollider(houseX - 3.05, houseZ + houseD / 2, 3.9, 0.4, 0, 'Player House Front Left Wall');
  addBoxCollider(houseX + 3.05, houseZ + houseD / 2, 3.9, 0.4, 0, 'Player House Front Right Wall');
  addBoxCollider(houseX - 3.4, houseZ - 1.4, 1.9, 2.6, 0, 'Player Bed');
  addBoxCollider(houseX + 3.5, houseZ - 1.6, 1.5, 0.7, 0, 'Bookshelf');

  addDetailedBuilding({ x: -34, z: -20, w: 8.6, h: 3.8, d: 6.4, rotY: 0.25, style: 'brick', signTitle: 'KAMARSHALA FORGE', signSub: 'BLACKSMITH & ARC WELDER' });
  addDetailedBuilding({ x: -28, z: 24, w: 7.0, h: 3.4, d: 5.4, rotY: 0.5, style: 'stucco' });
  addDetailedBuilding({ x: -30, z: 4, w: 7.5, h: 3.6, d: 5.8, rotY: Math.PI / 2, style: 'wood' });
  addDetailedBuilding({ x: 28, z: -12, w: 8.0, h: 4.0, d: 6.5, rotY: -0.4, style: 'brick', twoStory: true });
  addDetailedBuilding({ x: 32, z: 32, w: 7.4, h: 3.5, d: 5.6, rotY: -0.8, style: 'stucco' });
  addDetailedBuilding({ x: -24, z: -36, w: 9.0, h: 4.2, d: 7.0, rotY: 0.2, style: 'wood', signTitle: 'HAY BARN' });

  // --- ATTRACTIVE PLACE 1: Whispering Pine Waterfall & Dr. Sen's Forest Observatory (-420, -340) ---
  const wfX = -420, wfZ = -340;
  const wfY = getTerrainHeight(wfX, wfZ);
  // Crisp flat stone & meadow ground terrace so cliff, pool, cabin & Dr. Sen sit 100% grounded
  const wfTerrace = new THREE.Mesh(
    new THREE.CylinderGeometry(42, 48, 2.0, 24),
    new THREE.MeshStandardMaterial({ color: 0x4f683a, map: tex.forestGround, normalMap: tex.forestGroundNormal, roughness: 0.94 })
  );
  wfTerrace.position.set(wfX, wfY - 0.95, wfZ);
  wfTerrace.receiveShadow = true;
  scene.add(wfTerrace);

  const cliff = new THREE.Mesh(
    new THREE.DodecahedronGeometry(22, 1),
    rockMat
  );
  cliff.position.set(wfX - 18, wfY + 12, wfZ - 18);
  cliff.scale.set(1.4, 1.3, 1.0);
  scene.add(cliff);
  addCircleCollider(wfX - 18, wfZ - 18, 18, 'Waterfall Cliff');

  const wfPool = new THREE.Mesh(new THREE.CircleGeometry(18, 28), waterMat);
  wfPool.rotation.x = -Math.PI / 2;
  wfPool.position.set(wfX - 2, wfY + 0.18, wfZ - 2);
  scene.add(wfPool);

  for (let w = 0; w < 4; w++) {
    const stream = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5 - w * 0.7, 25),
      new THREE.MeshBasicMaterial({ color: w % 2 === 0 ? 0xaaf0ff : 0xe8fbff, transparent: true, opacity: 0.82, side: THREE.DoubleSide })
    );
    stream.position.set(wfX - 12 + w * 2.5, wfY + 12.5, wfZ - 12 + w * 2.0);
    stream.rotation.y = Math.PI * 0.25;
    scene.add(stream);
    world.waterfallMeshes.push(stream);
  }
  addDetailedBuilding({ x: wfX + 16, z: wfZ + 10, w: 8.0, h: 3.6, d: 6.0, rotY: -0.7, style: 'wood', signTitle: 'FOREST OBSERVATORY', signSub: 'DR. SEN · OPTICS LAB' });

  // --- ATTRACTIVE PLACE 2: Sunflower Windmill Farm (+460, +320) ---
  const wmX = 460, wmZ = 320;
  const wmY = getTerrainHeight(wmX, wmZ);
  const wmTerrace = new THREE.Mesh(new THREE.CylinderGeometry(45, 52, 2.0, 24), new THREE.MeshStandardMaterial({ color: 0x5c7342, map: tex.forestGround, normalMap: tex.forestGroundNormal, roughness: 0.94 }));
  wmTerrace.position.set(wmX + 8, wmY - 0.98, wmZ + 3);
  wmTerrace.receiveShadow = true;
  scene.add(wmTerrace);
  const millTower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.8, 12.0, 10), woodMat);
  millTower.position.set(wmX, wmY + 6.0, wmZ);
  millTower.castShadow = true;
  scene.add(millTower);
  addCircleCollider(wmX, wmZ, 2.8, 'Windmill Tower');

  const bladesGroup = new THREE.Group();
  bladesGroup.position.set(wmX, wmY + 10.6, wmZ + 1.9);
  for (let b = 0; b < 4; b++) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.2, 0.14), woodMat);
    arm.position.y = 3.1;
    const pivot = new THREE.Group();
    pivot.rotation.z = (b / 4) * Math.PI * 2;
    pivot.add(arm);
    bladesGroup.add(pivot);
  }
  scene.add(bladesGroup);
  world.windmillBlades = bladesGroup;
  addDetailedBuilding({ x: wmX + 16, z: wmZ + 6, w: 9.0, h: 4.0, d: 6.5, rotY: -0.5, style: 'brick', signTitle: 'SUNFLOWER MILL FARM', signSub: 'GRAIN & DAIRY' });

  // --- ATTRACTIVE PLACE 3: Ancient Stone Temple Ruins (+640, -480) ---
  const tmX = 640, tmZ = -480;
  const tmY = getTerrainHeight(tmX, tmZ);
  const tmTerrace = new THREE.Mesh(new THREE.CylinderGeometry(42, 48, 2.0, 24), new THREE.MeshStandardMaterial({ color: 0x53693f, map: tex.forestGround, normalMap: tex.forestGroundNormal, roughness: 0.94 }));
  tmTerrace.position.set(tmX, tmY - 0.98, tmZ);
  tmTerrace.receiveShadow = true;
  scene.add(tmTerrace);
  const ruinStoneMat = rockMat;
  const platform = new THREE.Mesh(new THREE.BoxGeometry(16, 1.2, 16), ruinStoneMat);
  platform.position.set(tmX, tmY + 0.6, tmZ);
  scene.add(platform);
  for (const [px, pz] of [[-5, -5], [5, -5], [-5, 5], [5, 5], [-5, 0], [5, 0]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 6.2, 10), ruinStoneMat);
    col.position.set(tmX + px, tmY + 4.3, tmZ + pz);
    col.castShadow = true;
    scene.add(col);
    addCircleCollider(tmX + px, tmZ + pz, 0.7, 'Ruins Pillar');
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(12, 0.9, 1.6), ruinStoneMat);
  lintel.position.set(tmX, tmY + 7.6, tmZ - 5);
  scene.add(lintel);

  // --- ATTRACTIVE PLACE 4: Old Steam Railway Viaduct & Cryo Depot (-560, +410) ---
  const rwX = -560, rwZ = 410;
  const rwY = getTerrainHeight(rwX, rwZ);
  const rwTerrace = new THREE.Mesh(new THREE.CylinderGeometry(45, 52, 2.0, 24), new THREE.MeshStandardMaterial({ color: 0x6b6052, map: tex.forestGround, normalMap: tex.forestGroundNormal, roughness: 0.94 }));
  rwTerrace.position.set(rwX, rwY - 0.98, rwZ + 4);
  rwTerrace.receiveShadow = true;
  scene.add(rwTerrace);
  const railDeck = new THREE.Mesh(new THREE.BoxGeometry(64, 1.0, 7.5), steelMat);
  railDeck.position.set(rwX, rwY + 2.0, rwZ - 5);
  scene.add(railDeck);
  // Vintage Locomotive / Railcar on tracks
  const loco = new THREE.Mesh(new THREE.BoxGeometry(11, 3.2, 3.2), new THREE.MeshPhysicalMaterial({ color: 0x26382c, roughness: 0.35, clearcoat: 0.7 }));
  loco.position.set(rwX - 10, rwY + 4.1, rwZ - 5);
  scene.add(loco);
  addDetailedBuilding({ x: rwX + 14, z: rwZ + 12, w: 9.0, h: 3.8, d: 6.2, rotY: 0.4, style: 'brick', signTitle: 'RAILWAY CRYO DEPOT', signSub: 'FOREMAN VIKRAM · VALVES' });

  // --- Alpine Glacier Radio Relay Peak (-360, -780) ---
  const rx = -355, rz = -765;
  const ry = getTerrainHeight(rx, rz);
  const relayGroup = new THREE.Group();
  relayGroup.position.set(rx, ry, rz);
  const towerPole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.45, 10.0, 8), steelMat);
  towerPole.position.y = 5.0;
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), new THREE.MeshStandardMaterial({ color: 0xe6ebed, side: THREE.DoubleSide }));
  dish.position.set(0, 8.5, 0.5);
  dish.rotation.x = Math.PI * 0.65;
  relayGroup.add(towerPole, dish);
  scene.add(relayGroup);
  addCircleCollider(rx, rz, 0.9, 'Radio Tower');
  world.interactables.push({
    id: 'radio_relay', type: 'relay', name: 'Alpine Glacier VHF Dish',
    prompt: '[E] Align Alpine Telemetry Relay Dish (Ch.14)',
    position: new THREE.Vector3(rx, ry + 1.5, rz), radius: 4.8, mesh: relayGroup,
  });

  // --- Village Utility Poles (Solid!) ---
  const polePositions = [[-5.6, -34], [-5.6, -16], [-5.6, 2], [-5.6, 20], [-5.6, 38], [5.6, -34], [5.6, -16], [5.6, 2], [5.6, 20], [5.6, 38]];
  const cableMat = new THREE.LineBasicMaterial({ color: 0x1a1a1a });
  for (let i = 0; i < polePositions.length; i++) {
    const [px, pz] = polePositions[i];
    const py = getTerrainHeight(px, pz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 7.6, 8), woodMat);
    pole.position.set(px, py + 3.8, pz);
    const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.12, 0.12), woodMat);
    crossArm.position.set(px, py + 7.1, pz);
    scene.add(pole, crossArm);
    addCircleCollider(px, pz, 0.3, 'Utility Pole');
    if (i % 5 !== 4) {
      const [nx, nz] = polePositions[i + 1];
      const ny = getTerrainHeight(nx, nz);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(px, py + 7.05, pz),
        new THREE.Vector3((px + nx) / 2, (py + ny) / 2 + 6.15, (pz + nz) / 2),
        new THREE.Vector3(nx, ny + 7.05, nz)
      );
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(12)), cableMat));
    }
  }

  // --- Real-Physics Dynamic Wooden Barrels & Crates ---
  const crateMat = new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.85 });
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x6b3a24, roughness: 0.72 });
  for (const sp of [{ type: 'barrel', x: -7.5, z: 10 }, { type: 'crate', x: 7.5, z: 20 }, { type: 'crate', x: -30.5, z: -16.5 }, { type: 'barrel', x: 4, z: -18.5 }]) {
    const sy = getTerrainHeight(sp.x, sp.z) + 0.6;
    const isB = sp.type === 'barrel';
    const mesh = new THREE.Mesh(isB ? new THREE.CylinderGeometry(0.36, 0.36, 0.9, 12) : new THREE.BoxGeometry(0.75, 0.75, 0.75), isB ? barrelMat : crateMat);
    mesh.castShadow = true;
    scene.add(mesh);
    const body = new CANNON.Body({ mass: 20, position: new CANNON.Vec3(sp.x, sy, sp.z), linearDamping: 0.25, angularDamping: 0.35 });
    body.addShape(isB ? new CANNON.Cylinder(0.36, 0.36, 0.9, 10) : new CANNON.Box(new CANNON.Vec3(0.375, 0.375, 0.375)));
    physWorld.addBody(body);
    world.physicsProps.push({ mesh, body });
  }

  // --- Cottage Secret Lab Courtyard ---
  const cotY = getTerrainHeight(6, -16);
  const labFloor = new THREE.Mesh(new THREE.BoxGeometry(11, 0.25, 8.5), new THREE.MeshStandardMaterial({ color: 0x45433f, roughness: 0.92 }));
  labFloor.position.set(6, cotY + 0.12, -13.5);
  labFloor.receiveShadow = true;
  scene.add(labFloor);

  // --- Detailed 3D CRT Monitor + Windows XP Desktop PC ON PLAYER'S BEDROOM DESK INSIDE HOUSE (6.2, houseY, -24.9) ---
  const deskBaseY = houseY + 0.28;
  const crtCabinet = new THREE.Group();
  crtCabinet.position.set(6.2, deskBaseY + 0.90, -24.9);
  const plasticMat = new THREE.MeshStandardMaterial({ color: 0xd2c9b0, roughness: 0.58 });
  const frontBezel = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.84, 0.34), plasticMat);
  frontBezel.position.set(0, 0.42, 0.16);
  frontBezel.castShadow = true;
  const crtTubeBack = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.60, 0.48), plasticMat);
  crtTubeBack.position.set(0, 0.40, -0.22);
  const crtStand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.14, 12), plasticMat);
  crtStand.position.set(0, 0.0, 0.05);
  const powerLed = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), new THREE.MeshBasicMaterial({ color: 0x3cff5a }));
  powerLed.position.set(0.38, 0.09, 0.34);

  // PC Tower, Keyboard & Mouse beside CRT Monitor
  const pcTower = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.72, 0.68), plasticMat);
  pcTower.position.set(-0.76, 0.36, 0.0);
  pcTower.castShadow = true;
  const keyboard = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.04, 0.24), plasticMat);
  keyboard.position.set(0, 0.02, 0.48);
  const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.14), plasticMat);
  mouse.position.set(0.50, 0.02, 0.48);
  crtCabinet.add(frontBezel, crtTubeBack, crtStand, powerLed, pcTower, keyboard, mouse);

  const crtDesk = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.9, 1.2), woodMat);
  crtDesk.position.set(6.2, deskBaseY + 0.45, -24.9);
  const crtScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.58), new THREE.MeshBasicMaterial({ map: tex.xpScreen }));
  crtScreen.position.set(6.2, deskBaseY + 1.32, -24.56);
  const crtGlow = new THREE.PointLight(0x6eb5ff, 3.8, 7, 1.8);
  crtGlow.position.set(6.2, deskBaseY + 1.4, -24.0);
  scene.add(crtCabinet, crtDesk, crtScreen, crtGlow);
  world.crtScreenMesh = crtScreen;
  addBoxCollider(6.2, -24.9, 2.3, 1.2, 0, 'XP Computer Desk');

  function addBench(id, name, prompt, x, z, color) {
    const y = getTerrainHeight(x, z);
    const bench = new THREE.Group();
    bench.position.set(x, y + 0.25, z);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.16, 1.1), new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.35 }));
    top.position.y = 0.85;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 0.9), woodMat);
    legs.position.y = 0.4;
    bench.add(top, legs);
    scene.add(bench);
    addBoxCollider(x, z, 1.9, 1.1, 0, name);
    world.interactables.push({ id, type: 'bench', name, prompt, position: new THREE.Vector3(x, y + 0.9, z), radius: 2.9, mesh: bench });
  }
  addBench('electronics', 'Electronics Workbench', '[E] Electronics Workbench (Solder Imaging Gadget)', 2.4, -15.2, 0x2e6f5e);
  addBench('welding', 'Welding Bay', '[E] Welding Bay (Repair Welder / Weld Airframe)', 2.4, -12.0, 0x7a5131);
  addBench('fuel', 'Hydrogen Fuel Synthesizer', '[E] Hydrogen Fuel Synthesizer (Temp/Pressure)', 9.6, -12.0, 0x3b5875);
  addBench('assembly', '4-Stage Rocket Assembly Rig', '[E] 4-Stage Assembly Rig & Sanding Station', 9.6, -15.2, 0x856632);
  world.interactables.push({ id: 'crt_terminal', type: 'crt', name: 'Windows XP CRT Computer (Player House Desk)', prompt: '[E] Use Windows XP CRT Computer on Bedroom Desk', position: new THREE.Vector3(6.2, deskBaseY + 1.25, -24.5), radius: 3.1, mesh: crtCabinet });

  // --- Hilltop Overlook, Astronomical Observatory Dome & Riverside Watchtower ---
  const hillY = getTerrainHeight(72, -58);
  const overlookPad = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.4, 0.45, 16), new THREE.MeshStandardMaterial({ color: 0x6b665d, roughness: 0.94 }));
  overlookPad.position.set(72, hillY - 0.18, -58);
  const scopeTripod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.45, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x8a6d3b, metalness: 0.5 }));
  scopeTripod.position.set(72, hillY + 0.80, -58);
  scene.add(overlookPad, scopeTripod);
  world.interactables.push({ id: 'overlook_scope', type: 'stargaze', name: 'Hilltop Overlook', prompt: '[E] or [T] Stargaze at the 1984 Night Sky', position: new THREE.Vector3(72, hillY + 1.2, -58), radius: 6.5, mesh: scopeTripod });

  // --- Mountain Astronomical Observatory Dome (92, -68) ---
  const obsX = 92, obsZ = -68;
  const obsY = getTerrainHeight(obsX, obsZ);
  const obsGroup = new THREE.Group();
  obsGroup.position.set(obsX, obsY, obsZ);
  const obsBase = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 3.6, 20), stuccoMat);
  obsBase.position.y = 1.8;
  obsBase.castShadow = true;
  obsBase.receiveShadow = true;
  const obsDome = new THREE.Mesh(
    new THREE.SphereGeometry(4.25, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshPhysicalMaterial({ color: 0xc2ccd4, roughness: 0.35, metalness: 0.65, clearcoat: 0.5 })
  );
  obsDome.position.y = 3.55;
  obsDome.castShadow = true;
  const scopeTube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 4.8, 12), new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.82, roughness: 0.25 }));
  scopeTube.position.set(-1.6, 6.2, 1.8);
  scopeTube.rotation.set(0.65, 0, 0.45);
  const obsSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.95, 0.14),
    new THREE.MeshStandardMaterial({ map: makeSignTexture('OBSERVATORY DOME', 'GALAXIES & NEBULAE'), roughness: 0.7 })
  );
  obsSign.position.set(-2.4, 3.0, 3.8);
  obsSign.rotation.y = -0.55;
  const obsLamp = new THREE.PointLight(0x88ccff, 3.5, 16, 1.6);
  obsLamp.position.set(-2.8, 3.2, 4.2);
  obsGroup.add(obsBase, obsDome, scopeTube, obsSign, obsLamp);
  scene.add(obsGroup);
  addCircleCollider(obsX, obsZ, 4.35, 'Astronomical Observatory Dome');
  world.interactables.push({
    id: 'hill_observatory', type: 'observatory', name: 'Astronomical Observatory Dome',
    prompt: '[E] Look Through Refractor Telescope (Galaxies, Nebulae & Planets)',
    position: new THREE.Vector3(obsX, obsY + 1.5, obsZ), radius: 7.0, mesh: obsGroup,
  });

  // --- Riverside Stone Watchtower & Boat Landing Jetty (135, 166) ---
  const wtX = 135, wtZ = 166;
  const wtY = getTerrainHeight(wtX, wtZ);
  const wtGroup = new THREE.Group();
  wtGroup.position.set(wtX, wtY, wtZ);
  const wtTower = new THREE.Mesh(new THREE.BoxGeometry(4.8, 8.2, 4.8), rockMat);
  wtTower.position.y = 4.1;
  wtTower.castShadow = true;
  const wtDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.35, 5.6), woodMat);
  wtDeck.position.y = 8.2;
  const wtRoof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 2.4, 4), roofMat);
  wtRoof.position.y = 10.6;
  wtRoof.rotation.y = Math.PI / 4;
  const wtLantern = new THREE.PointLight(0xffb55c, 4.2, 22, 1.4);
  wtLantern.position.set(0, 9.2, 2.8);
  const wtJetty = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.28, 16.0), woodMat);
  wtJetty.position.set(0, -wtY - 0.15, 10.5);
  const wtCrate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.1), new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.45, metalness: 0.5 }));
  wtCrate.position.set(0, -wtY + 0.45, 7.5);
  wtGroup.add(wtTower, wtDeck, wtRoof, wtLantern, wtJetty, wtCrate);
  scene.add(wtGroup);
  addBoxCollider(wtX, wtZ, 4.9, 4.9, 0, 'Riverside Watchtower');
  world.interactables.push({
    id: 'watchtower_crate', type: 'watchtower_crate', name: 'Watchtower Titanium Struts Crate',
    prompt: '[E] Collect Titanium Telemetry Struts from Watchtower Pier (Ch.14)',
    position: new THREE.Vector3(wtX, 0.4, wtZ + 7.5), radius: 7.5, mesh: wtCrate,
  });

  const padY = getTerrainHeight(18, -34);
  const padBase = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.4, 0.45, 16), new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.85 }));
  padBase.position.set(18, padY + 0.22, -34);
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.75, 8.8, 0.75), new THREE.MeshStandardMaterial({ color: 0x994228, metalness: 0.6 }));
  gantry.position.set(15.6, padY + 4.4, -34);
  scene.add(padBase, gantry);
  addCircleCollider(15.6, -34, 0.65, 'Launch Gantry');

  // --- Vast Branched Pine & Broadleaf Forests across 2km Valley & Slopes (Poly Haven Bark!) ---
  const barkMat = new THREE.MeshStandardMaterial({ map: tex.bark, normalMap: tex.barkNormal, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.95 });
  plantForest(scene, world, getTerrainHeight, barkMat, addCircleCollider);

  // --- Realistic Photographic Bushes (Crossed 3D Quads using /textures/bush_cutout.png) ---
  const bushCount = 950;
  const bushPlaneMat = new THREE.MeshStandardMaterial({
    map: tex.bushCutout,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.92,
    metalness: 0.0,
  });
  const bushPlaneGeo = new THREE.PlaneGeometry(1.75, 1.25);
  bushPlaneGeo.translate(0, 0.56, 0);
  const bushInstA = new THREE.InstancedMesh(bushPlaneGeo, bushPlaneMat, bushCount);
  const bushInstB = new THREE.InstancedMesh(bushPlaneGeo, bushPlaneMat, bushCount);
  const bushInstC = new THREE.InstancedMesh(bushPlaneGeo, bushPlaneMat, bushCount);
  const bDummy = new THREE.Object3D();
  let bPlaced = 0, bTry = 0;
  while (bPlaced < bushCount && bTry < 6500) {
    bTry++;
    const bx = (Math.random() - 0.5) * 280;
    const bz = (Math.random() - 0.5) * 280;
    if (Math.abs(bx) < 5.2 && bz > -46 && bz < 200) continue;
    if (Math.abs(bz - 8) < 4.5 && Math.abs(bx) < 55) continue;
    if (bz > 136 && bz < 194) continue;
    if (Math.hypot(bx + 52, bz - 68) < 34) continue;
    if (Math.hypot(bx - 6, bz + 16) < 8 || Math.hypot(bx - 18, bz + 34) < 7) continue;
    let inBld = false;
    for (const b of world.buildingFootprints) {
      const pad = Math.max(b.w, b.d) * 0.65 + 2.6;
      if (Math.abs(bx - b.x) < pad && Math.abs(bz - b.z) < pad) { inBld = true; break; }
    }
    if (inBld) continue;
    const by = getTerrainHeight(bx, bz);
    if (by < 0.08 || by > 22) continue;

    const sc = 0.72 + Math.random() * 0.85;
    const baseYaw = Math.random() * Math.PI * 2;
    bDummy.position.set(bx, by - 0.04, bz);
    bDummy.scale.set(sc, sc * (0.85 + Math.random() * 0.35), sc);

    bDummy.rotation.set(0, baseYaw, 0);
    bDummy.updateMatrix();
    bushInstA.setMatrixAt(bPlaced, bDummy.matrix);

    bDummy.rotation.set(0, baseYaw + Math.PI / 3, 0);
    bDummy.updateMatrix();
    bushInstB.setMatrixAt(bPlaced, bDummy.matrix);

    bDummy.rotation.set(0, baseYaw + (2 * Math.PI) / 3, 0);
    bDummy.updateMatrix();
    bushInstC.setMatrixAt(bPlaced, bDummy.matrix);

    bPlaced++;
  }
  for (const inst of [bushInstA, bushInstB, bushInstC]) {
    inst.count = bPlaced;
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
  }

  // --- Lush Multi-Frond Forest Floor Ferns & Undergrowth (clearly visible around village edges, trees & lake!) ---
  const fernGeo = new THREE.ConeGeometry(0.85, 0.72, 6);
  fernGeo.scale(1.35, 1.0, 1.35);
  fernGeo.rotateX(Math.PI); // Flared open rosette silhouette!
  fernGeo.translate(0, 0.42, 0);
  const fernMat = new THREE.MeshStandardMaterial({ color: 0x458029, roughness: 0.88, side: THREE.DoubleSide });
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, 2200);
  const fDummy = new THREE.Object3D();
  const fCol = new THREE.Color();
  let fPlaced = 0, fTry = 0;
  while (fPlaced < 2200 && fTry < 10000) {
    fTry++;
    const fx = (Math.random() - 0.5) * 320;
    const fz = (Math.random() - 0.5) * 320;
    if (Math.abs(fx) < 6.5 && fz > -46 && fz < 200) continue;
    if (Math.abs(fz - 8) < 5.5 && Math.abs(fx) < 55) continue;
    if (fz > 136 && fz < 194) continue;
    if (Math.hypot(fx + 52, fz - 68) < 35) continue;
    const fy = getTerrainHeight(fx, fz);
    if (fy < 0.08 || fy > 22) continue;
    fDummy.position.set(fx, fy - 0.05, fz);
    fDummy.rotation.set((Math.random() - 0.5) * 0.2, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.2);
    const sc = 0.75 + Math.random() * 1.1;
    fDummy.scale.set(sc, sc * (0.85 + Math.random() * 0.45), sc);
    fDummy.updateMatrix();
    fernInst.setMatrixAt(fPlaced, fDummy.matrix);
    fCol.setHSL(0.26 + (Math.random() - 0.5) * 0.04, 0.58, 0.30 + Math.random() * 0.14);
    fernInst.setColorAt(fPlaced, fCol);
    fPlaced++;
  }
  fernInst.count = fPlaced;
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  scene.add(fernInst);

  // Stacked Firewood Logs near Village Cottages & Poly Haven Textured Boulders
  for (const [lx, lz] of [[-10.5, -12], [11.0, -14], [-30, -21]]) {
    const ly = getTerrainHeight(lx, lz);
    for (let row = 0; row < 3; row++) {
      for (let c = 0; c < 3 - row; c++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 8), barkMat);
        log.rotation.z = Math.PI / 2;
        log.position.set(lx, ly + 0.14 + row * 0.21, lz + (c + row * 0.5) * 0.25);
        log.castShadow = true;
        scene.add(log);
      }
    }
    addCircleCollider(lx, lz, 0.75, 'Firewood Stack');
  }

  for (let r = 0; r < 45; r++) {
    const ang = r * 1.73;
    const rad = 28 + (r * 7.5);
    const rx2 = Math.cos(ang) * rad;
    const rz2 = Math.sin(ang) * rad;
    if (Math.abs(rx2+46)<6 && rz2>22 && rz2<62) continue;
    if (Math.abs(rx2) < 16 && Math.abs(rz2) < 55) continue;
    if (world.isNavigableWater(rx2,rz2)) continue;
    const ry2 = getTerrainHeight(rx2, rz2);
    if (ry2 < 0.05) continue;
    const bSize = 0.8 + (r % 4) * 0.55;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(bSize, 1), rockMat);
    boulder.position.set(rx2, ry2 + bSize * 0.35, rz2);
    boulder.scale.set(1.3, 0.75, 1.1);
    boulder.rotation.y = r;
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    scene.add(boulder);
    addCircleCollider(rx2, rz2, bSize * 1.1, 'Boulder');
  }

  // --- Dense Meadow Grass & Wildflowers (7,500 tufts) ---
  const grassCount = 7500;
  const bladeGeo = new THREE.ConeGeometry(0.15, 0.42, 4);
  bladeGeo.translate(0, 0.21, 0);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x4b732e, roughness: 0.93 });
  const grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
  const dummy = new THREE.Object3D();
  const gColor = new THREE.Color();
  let placed = 0, attempts = 0;
  while (placed < grassCount && attempts < 34000) {
    attempts++;
    const gx = (Math.random() - 0.5) * 520;
    const gz = (Math.random() - 0.5) * 520;
    if ((Math.abs(gx) < 6.0 && gz > -45 && gz < 200) || (Math.abs(gz - 8) < 4.5 && gx > -52 && gx < 58)) continue;
    if (gz > 136 && gz < 194) continue;
    if (Math.hypot(gx + 52, gz - 68) < 36) continue;
    if (Math.hypot(gx - 6, gz + 16) < 9 || Math.hypot(gx - 18, gz + 34) < 7) continue;
    let insideBld = false;
    for (const b of world.buildingFootprints) {
      const pad = Math.max(b.w, b.d) * 0.65 + 3.2;
      if (Math.abs(gx - b.x) < pad && Math.abs(gz - b.z) < pad) { insideBld = true; break; }
    }
    if (insideBld) continue;
    const gy = getTerrainHeight(gx, gz);
    if (gy > 22 || gy < 0.05) continue;
    dummy.position.set(gx, gy - 0.03, gz);
    dummy.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.25);
    const sc = 0.7 + Math.random() * 0.95;
    dummy.scale.set(sc, sc * (0.7 + Math.random() * 0.55), sc);
    dummy.updateMatrix();
    grassInst.setMatrixAt(placed, dummy.matrix);
    gColor.setHSL(0.24 + (Math.random() - 0.5) * 0.05, 0.48, 0.30 + Math.random() * 0.14);
    grassInst.setColorAt(placed, gColor);
    placed++;
  }
  grassInst.count = placed;
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  scene.add(grassInst);

  // --- Story NPCs & Autonomous Rural Villagers ---
  function addStoryNPC(id, role, name, x, z, rotY, rigOpts, personality) {
    const y = getTerrainHeight(x, z);
    const rig = createHumanCharacter(rigOpts);
    rig.root.position.set(x, y, z);
    rig.root.rotation.y = rotY;
    scene.add(rig.root);

    const npcObj = {
      id, isQuestNPC: true, role, name, rig,
      pos: rig.root.position, homePos: new THREE.Vector3(x, y, z), baseRotY: rotY,
      personality, state: 'Idle', stateTimer: 2, bumpCooldown: 0, chatPartner: null,
    };
    world.npcs.push(npcObj);
    world.interactables.push({ id, type: 'npc', role, name, prompt: `[E] Speak with ${name}`, position: rig.root.position, radius: 3.3, mesh: rig.root, rig, npcObj });
  }

  addStoryNPC('npc_boatman', 'boatman', 'Gopal (Mountain Lake Boatman)', -46.0, 48.0, 0.2, { shirtColor: 0x3b586e, undershirtColor: 0xebe6dc, pantsColor: 0x42382c, hairColor: 0x7a7670, hatColor: 0x6e593c }, 'philosophical');
  addStoryNPC('npc_electrician', 'electrician', 'Kaka (Village Electrician)', -7.5, 11.5, Math.PI / 2, { shirtColor: 0x3b638f, undershirtColor: 0xd9d2c5, pantsColor: 0x2c333b, hairColor: 0x6b6b6b, hatColor: 0x42382c }, 'craftsman');
  addStoryNPC('npc_teacher', 'teacher', 'Master-ji (Science Teacher)', 7.6, 21.5, -Math.PI / 2, { shirtColor: 0xe3dcc8, pantsColor: 0x4f473c, hairColor: 0x3d352e, glasses: true }, 'scholar');
  addStoryNPC('npc_library', 'scientist', 'Dr. Sen (Waterfall Observatory)', -408.0, -322.0, Math.PI, { shirtColor: 0xe8ecf0, pantsColor: 0x29323d, hairColor: 0x525252, glasses: true }, 'scientist');
  addStoryNPC('npc_blacksmith', 'blacksmith', 'Lohar (Kamarshala Blacksmith)', -29.5, -15.5, 0.5, { shirtColor: 0x6b3224, undershirtColor: 0x302925, pantsColor: 0x292522, hairColor: 0x1c1816 }, 'gruff');
  addStoryNPC('npc_friend', 'friend', 'Raju (Childhood Friend)', -3.5, 18.0, 0.3, { shirtColor: 0xc98b38, pantsColor: 0x364a5e, hairColor: 0x1a1512, satchel: true }, 'energetic');
  addStoryNPC('npc_harbor', 'harbor', 'Foreman Vikram (Railway Cryo Depot)', -548.0, 412.0, 0.4, { shirtColor: 0xb8742a, pantsColor: 0x2a333d, hairColor: 0x201c18, hatColor: 0xd4b23b }, 'boss');
  addStoryNPC('npc_miller', 'miller', 'Miller Hari (Sunflower Windmill Farm)', 464.0, 322.0, -0.6, { shirtColor: 0xc28a38, pantsColor: 0x3b352c, hairColor: 0x42382e, hatColor: 0x5c4a36 }, 'engineer');
  addStoryNPC('npc_watcher', 'watcher', 'The Stranger (Steel River Bridge)', 2.5, 165.0, -Math.PI / 2, { shirtColor: 0x161a24, pantsColor: 0x0e1017, hatColor: 0x12151c }, 'mysterious');

  const citizenSpecs = [
    { name: 'Arun', x: -1.8, z: -10, ax: -1.8, az: 26, shirt: 0x7a4a3a, pants: 0x3b352e, hat: 0x5c4a36 },
    { name: 'Meera', x: 2.2, z: 28, ax: 2.2, az: -12, shirt: 0x4a6b53, pants: 0x544a3c, hat: null },
    { name: 'Bikram', x: -2.8, z: 4, ax: -2.8, az: -24, shirt: 0x8f7a4a, pants: 0x2c323b, hat: 0x332b22 },
    { name: 'Suman', x: 3.1, z: -2, ax: 3.1, az: 30, shirt: 0x525d78, pants: 0x6e5f4b, hat: null },
    { name: 'Dev', x: -14, z: 8.5, ax: 20, az: 8.5, shirt: 0x99583c, pants: 0x3d362e, hat: 0x6e5b42 },
    { name: 'Ananya', x: 16, z: 7.2, ax: -16, az: 7.2, shirt: 0x475e4b, pants: 0x363b42, hat: null },
    { name: 'Tapan', x: -24, z: 28, ax: -10, az: 32, shirt: 0x5b496b, pants: 0x33333a, hat: null },
    { name: 'Kiran', x: 18, z: 26, ax: 30, az: 22, shirt: 0x8c5b37, pants: 0x2e2b27, hat: 0x4d3f2e },
    { name: 'Pilgrim', x: 635, z: -475, ax: 645, az: -485, shirt: 0xe3dcc8, pants: 0x5c4a36, hat: null },
  ];
  for (let i = 0; i < citizenSpecs.length; i++) {
    const sp = citizenSpecs[i];
    const rig = createHumanCharacter({ shirtColor: sp.shirt, pantsColor: sp.pants, hatColor: sp.hat });
    rig.root.position.set(sp.x, getTerrainHeight(sp.x, sp.z), sp.z);
    scene.add(rig.root);
    const npcObj = {
      id: `citizen_${i}`, isQuestNPC: false, role: 'citizen', name: sp.name, rig,
      pos: rig.root.position, pA: new THREE.Vector3(sp.x, 0, sp.z), pB: new THREE.Vector3(sp.ax, 0, sp.az),
      targetPt: new THREE.Vector3(sp.ax, 0, sp.az), state: 'Walking', stateTimer: 0, bumpCooldown: 0, chatPartner: null,
      speed: 2.1 + (i % 3) * 0.35, walkPhase: i * 1.3,
    };
    world.npcs.push(npcObj);
    world.interactables.push({ id: npcObj.id, type: 'citizen', name: sp.name, prompt: `[E] Chat with ${sp.name}`, position: rig.root.position, radius: 2.6, mesh: rig.root, npcObj });
  }

  // Distant Mysterious Silhouette on Ridge
  const ridgeY = getTerrainHeight(-95, -85);
  const watcherRig = createHumanCharacter({ shirtColor: 0x10131a, pantsColor: 0x0b0d12, hatColor: 0x0b0d12 });
  watcherRig.root.position.set(-95, ridgeY, -85);
  watcherRig.root.lookAt(18, ridgeY, -34);
  scene.add(watcherRig.root);
  world.watcherMesh = watcherRig.root;

  // --- Scavengeable Physical Props ---
  function addScavenge(id, category, label, x, z, color, opts = {}) {
    const y = getTerrainHeight(x, z);
    const geo = opts.heavy ? new THREE.BoxGeometry(0.95, 0.85, 0.75) : new THREE.BoxGeometry(0.48, 0.30, 0.48);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.65, emissive: color, emissiveIntensity: 0.16 }));
    mesh.position.set(x, y + (opts.heavy ? 0.45 : 0.22), z);
    mesh.castShadow = true;
    scene.add(mesh);
    const item = {
      id, type: 'scavenge', category, name: label, qty: opts.qty || 1,
      heavy: !!opts.heavy, isBook: !!opts.isBook, carried: false, collected: false,
      position: mesh.position, radius: 2.6,
      prompt: opts.heavy ? `[F] Haul ${label} to Cottage Lab` : `[E] Collect ${label}`, mesh,
    };
    world.scavengeItems.push(item);
    world.interactables.push(item);
  }
  addScavenge('wire_1', 'CopperWire', 'Copper Wire Coil', -5.5, 14, 0xd4743b);
  addScavenge('wire_2', 'CopperWire', 'Copper Wire Coil', -9.2, 5, 0xd4743b);
  addScavenge('wire_3', 'CopperWire', 'Copper Wire Coil', -4.2, -7, 0xd4743b);
  addScavenge('pcb_1', 'CircuitBoard', 'Discarded Circuit Board', -7.5, 17, 0x248f48);
  addScavenge('pcb_2', 'CircuitBoard', 'Discarded Circuit Board', 8.5, 11, 0x248f48);
  addScavenge('scrap_1', 'ScrapMetal', 'Corrugated Scrap Metal', -20, -6, 0x8d99a6);
  addScavenge('scrap_2', 'ScrapMetal', 'Aluminum Sheet Scrap', 14, -4, 0x8d99a6);
  addScavenge('rods_1', 'WeldingRod', 'Welding Rods (x6)', -30, -16, 0xccc2a3, { qty: 6 });
  addScavenge('broken_welder', 'BrokenWeldingMachine', 'Broken Welding Machine', -33.5, -14.5, 0xb83e2b, { heavy: true });
  addScavenge('rocket_book', 'RocketEngineBook', '"Rocket Engine" Manual', 45, 36, 0xffc845, { isBook: true });

  return world;
}
