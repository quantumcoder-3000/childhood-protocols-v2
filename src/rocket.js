import * as THREE from 'three';
import { getTerrainHeight } from './world.js';

export function createRocketAndTelemetry(scene, renderer, world, state) {
  const padX = 18;
  const padZ = -34;
  const padY = getTerrainHeight(padX, padZ) + 0.45;

  const rocketGroup = new THREE.Group();
  rocketGroup.position.set(padX, padY, padZ);
  scene.add(rocketGroup);

  const airframeMat = new THREE.MeshStandardMaterial({
    color: 0xaab4bd,
    roughness: 0.85,
    metalness: 0.65,
  });

  // Base Welded Airframe
  const airframeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.48, 3.6, 16),
    airframeMat
  );
  airframeMesh.position.y = 2.6;
  airframeMesh.castShadow = true;
  rocketGroup.add(airframeMesh);

  // Stage 1: Rocket Engine Bell Nozzle
  const engineMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.44, 0.8, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b4047, metalness: 0.85, roughness: 0.35 })
  );
  engineMesh.position.y = 0.42;
  engineMesh.visible = false;
  rocketGroup.add(engineMesh);

  // Stage 2: Hydrogen Tank Collar & Plumbing Pipes
  const tankMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.49, 0.49, 1.35, 16),
    new THREE.MeshStandardMaterial({ color: 0xd4dde6, metalness: 0.4, roughness: 0.35 })
  );
  tankMesh.position.y = 2.2;
  tankMesh.visible = false;
  rocketGroup.add(tankMesh);

  // Stage 4: Nosecone + Detachable Imaging Gadget
  const noseconeMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 1.35, 16),
    new THREE.MeshStandardMaterial({ color: 0xc9422c, roughness: 0.4 })
  );
  noseconeMesh.position.y = 5.05;
  noseconeMesh.visible = false;
  rocketGroup.add(noseconeMesh);

  const probeMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.22, 0.45, 12),
    new THREE.MeshStandardMaterial({ color: 0xe6b84c, metalness: 0.85, roughness: 0.25 })
  );
  probeMesh.position.y = 4.65;
  probeMesh.visible = false;
  rocketGroup.add(probeMesh);

  // Exhaust Plume & Dynamic Night Cloud PointLight
  const plumeMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 4.2, 14),
    new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0.9 })
  );
  plumeMesh.rotation.x = Math.PI;
  plumeMesh.position.y = -2.1;
  plumeMesh.visible = false;
  rocketGroup.add(plumeMesh);

  const exhaustLight = new THREE.PointLight(0xff7722, 0, 155, 1.15);
  exhaustLight.position.set(0, -1.6, 0);
  rocketGroup.add(exhaustLight);

  // --- Deep-Space RenderTarget Scene (for Detachable Imaging Gadget -> Cottage CRT) ---
  const rtWidth = 512;
  const rtHeight = 384;
  const telemetryRT = new THREE.WebGLRenderTarget(rtWidth, rtHeight);

  const spaceScene = new THREE.Scene();
  spaceScene.background = new THREE.Color(0x010205);
  const spaceCamera = new THREE.PerspectiveCamera(54, rtWidth / rtHeight, 0.1, 1000);
  spaceCamera.position.set(0, 0, 12);

  const spaceSun = new THREE.DirectionalLight(0xffffff, 2.4);
  spaceSun.position.set(15, 8, 10);
  spaceScene.add(spaceSun);
  spaceScene.add(new THREE.AmbientLight(0x223355, 0.6));

  // Background stars inside spaceScene
  const spStarGeo = new THREE.BufferGeometry();
  const spStarPos = [];
  for (let i = 0; i < 1400; i++) {
    spStarPos.push(
      (Math.random() - 0.5) * 180,
      (Math.random() - 0.5) * 140,
      -40 - Math.random() * 80
    );
  }
  spStarGeo.setAttribute('position', new THREE.Float32BufferAttribute(spStarPos, 3));
  spaceScene.add(new THREE.Points(spStarGeo, new THREE.PointsMaterial({ color: 0xd9ecff, size: 0.45 })));

  // Target 1: Earth Horizon
  const earthGroup = new THREE.Group();
  const earthSphere = new THREE.Mesh(
    new THREE.SphereGeometry(9.5, 48, 48),
    new THREE.MeshStandardMaterial({ color: 0x1b5fa8, roughness: 0.55, metalness: 0.1 })
  );
  earthSphere.position.set(-2.5, -7.2, -6);
  const earthAtmos = new THREE.Mesh(
    new THREE.SphereGeometry(9.8, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0x55b4ff, transparent: true, opacity: 0.25, side: THREE.BackSide })
  );
  earthAtmos.position.copy(earthSphere.position);
  // Continents / cloud patches
  const cloudBands = new THREE.Mesh(
    new THREE.SphereGeometry(9.58, 32, 32),
    new THREE.MeshStandardMaterial({ color: 0xeef7ff, wireframe: true, transparent: true, opacity: 0.18 })
  );
  cloudBands.position.copy(earthSphere.position);
  earthGroup.add(earthSphere, earthAtmos, cloudBands);
  spaceScene.add(earthGroup);

  // Target 2: Ringed Outer Planet
  const planetGroup = new THREE.Group();
  const gasGiant = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 40, 40),
    new THREE.MeshStandardMaterial({ color: 0xd6a667, roughness: 0.7 })
  );
  const ringMesh = new THREE.Mesh(
    new THREE.RingGeometry(4.4, 7.2, 48),
    new THREE.MeshStandardMaterial({ color: 0xc2b08e, side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
  );
  ringMesh.rotation.x = Math.PI * 0.36;
  ringMesh.rotation.y = 0.25;
  planetGroup.add(gasGiant, ringMesh);
  planetGroup.visible = false;
  spaceScene.add(planetGroup);

  // Target 3: Deep Star Field
  const clusterGroup = new THREE.Group();
  for (let i = 0; i < 65; i++) {
    const col = i % 3 === 0 ? 0x8ec8ff : i % 3 === 1 ? 0xffe4b3 : 0xffb399;
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(0.08 + Math.random() * 0.18, 8, 8),
      new THREE.MeshBasicMaterial({ color: col })
    );
    s.position.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 8);
    clusterGroup.add(s);
  }
  clusterGroup.visible = false;
  spaceScene.add(clusterGroup);

  // Target 4: Emission Nebula
  const nebulaGroup = new THREE.Group();
  const nebColors = [0xff3d9a, 0x3de3ff, 0x9b59ff, 0xffaa44];
  for (let i = 0; i < 24; i++) {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.6 + (i % 4) * 0.8, 1),
      new THREE.MeshBasicMaterial({
        color: nebColors[i % nebColors.length],
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    puff.position.set(Math.sin(i * 1.4) * 3.8, Math.cos(i * 1.1) * 2.5, (i % 5) * -1.2);
    nebulaGroup.add(puff);
  }
  nebulaGroup.visible = false;
  spaceScene.add(nebulaGroup);

  // Target 5: Andromeda Spiral Galaxy (swirling golden core + blue star-forming spiral arms)
  const galaxyGroup = new THREE.Group();
  const galCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xffe8b0 })
  );
  const galHalo = new THREE.Mesh(
    new THREE.SphereGeometry(2.1, 24, 24),
    new THREE.MeshBasicMaterial({ color: 0xffb36b, transparent: true, opacity: 0.25, depthWrite: false })
  );
  galaxyGroup.add(galCore, galHalo);
  const galPts = [];
  const galCols = [];
  const gColor = new THREE.Color();
  for (let i = 0; i < 420; i++) {
    const arm = i % 2;
    const t = Math.pow(Math.random(), 0.75);
    const radius = 0.8 + t * 6.4;
    const angle = arm * Math.PI + t * 4.4 + (Math.random() - 0.5) * 0.45;
    galPts.push(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius * 0.62,
      (Math.random() - 0.5) * (1.2 - t * 0.8)
    );
    gColor.setHSL(0.58 - (1 - t) * 0.46, 0.85, 0.62 + (1 - t) * 0.25);
    galCols.push(gColor.r, gColor.g, gColor.b);
  }
  const galGeo = new THREE.BufferGeometry();
  galGeo.setAttribute('position', new THREE.Float32BufferAttribute(galPts, 3));
  galGeo.setAttribute('color', new THREE.Float32BufferAttribute(galCols, 3));
  galaxyGroup.add(new THREE.Points(galGeo, new THREE.PointsMaterial({ size: 0.22, vertexColors: true })));
  galaxyGroup.rotation.x = -0.35;
  galaxyGroup.visible = false;
  spaceScene.add(galaxyGroup);

  // Preserve Windows XP desktop on 3D CRT screen until deep-space telemetry begins
  const rocket = {
    group: rocketGroup,
    airframeMesh,
    airframeMat,
    engineMesh,
    tankMesh,
    noseconeMesh,
    probeMesh,
    plumeMesh,
    exhaustLight,
    padPosition: new THREE.Vector3(padX, padY, padZ),
    radius: 4.5,

    // Flight Physics State
    phase: 'IdleOnPad',
    velocityY: 0,
    altitudeMeters: 0,
    elapsedFlight: 0,
    propellantKg: 60,
    initialPropellantKg: 60,
    dryMassKg: 42,
    burnDuration: 22,
    peakThrustN: 2650,
    dynamicPressureKPa: 0,
    silhouetteCutDone: false,
    cameraMode: 'normal', // 'normal' | 'rocketFollow' | 'silhouette' | 'crt'

    // Telemetry Space Feed
    telemetryRT,
    spaceTarget: 'EarthHorizon',
    rtWidth,
    rtHeight,
    pixelBuffer: new Uint8Array(rtWidth * rtHeight * 4),

    syncVisualStages() {
      const s = state.assemblyStage;
      engineMesh.visible = s >= 1;
      tankMesh.visible = s >= 2;
      if (s >= 3) {
        airframeMat.roughness = THREE.MathUtils.lerp(0.85, 0.22, (0.55 - state.fuselageDragCoefficient) / 0.37);
        airframeMat.color.setHex(0xd8e2ec);
      }
      noseconeMesh.visible = s >= 4;
      probeMesh.visible = s >= 4;
    },

    runPreLaunchChecks() {
      if (state.assemblyStage < 4) {
        state.emit('toast', { text: 'Pre-Launch Check FAILED: Complete all 4 Assembly Stages first.', warn: true });
        return false;
      }
      state.advanceQuest('QS_Ch22_LaunchNightAndCRT');
      this.initialPropellantKg = Math.max(25, Math.min(70, state.storedHydrogenLiters * 1.25));
      this.propellantKg = this.initialPropellantKg;
      this.phase = 'PreLaunchCheck_0245';
      state.launchPhase = this.phase;
      state.emit('toast', { text: '02:45 AM Checks Nominal (Fuel, Telemetry, Weld Margin). Countdown to 02:50 AM!' });
      return true;
    },

    ignite() {
      if (state.assemblyStage < 4) return false;
      state.setDateAndTime(1987, 2, 18, 2.8333); // 02:50 AM
      state.advanceQuest('QS_Ch22_LaunchNightAndCRT');
      this.phase = 'AtmosphericAscent';
      state.launchPhase = this.phase;
      this.elapsedFlight = 0;
      this.velocityY = 0;
      this.altitudeMeters = 0;
      this.silhouetteCutDone = false;
      this.cameraMode = 'rocketFollow';
      plumeMesh.visible = true;
      exhaustLight.intensity = 180;
      state.emit('toast', { text: '02:50 AM IGNITION! Main hydrogen engine burning!' });
      return true;
    },

    setZoomFov(fov) {
      spaceCamera.fov = THREE.MathUtils.clamp(fov, 14, 52);
      spaceCamera.updateProjectionMatrix();
      this.captureTelemetryFrame();
    },

    setSpaceTarget(targetName) {
      this.spaceTarget = targetName;
      earthGroup.visible = targetName === 'EarthHorizon';
      planetGroup.visible = targetName === 'GasGiantPlanet';
      clusterGroup.visible = targetName === 'StarField';
      nebulaGroup.visible = targetName === 'EmissionNebula';
      galaxyGroup.visible = targetName === 'AndromedaGalaxy';
      if (world.crtScreenMesh && this.phase === 'DeepSpaceTelemetry') {
        world.crtScreenMesh.material = new THREE.MeshBasicMaterial({ map: telemetryRT.texture });
      }
      this.captureTelemetryFrame();
    },

    captureTelemetryFrame() {
      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(telemetryRT);
      renderer.render(spaceScene, spaceCamera);
      renderer.setRenderTarget(prevTarget);
    },

    drawTelemetryToCanvas2D(ctx2d) {
      if (!ctx2d) return;
      renderer.readRenderTargetPixels(telemetryRT, 0, 0, rtWidth, rtHeight, this.pixelBuffer);
      const imgData = ctx2d.createImageData(rtWidth, rtHeight);
      // WebGL pixels are bottom-up, flip vertically for 2D canvas + subtle 1980s CRT phosphor tint
      for (let y = 0; y < rtHeight; y++) {
        const srcRow = (rtHeight - 1 - y) * rtWidth * 4;
        const dstRow = y * rtWidth * 4;
        for (let x = 0; x < rtWidth; x++) {
          const si = srcRow + x * 4;
          const di = dstRow + x * 4;
          const noise = (Math.random() - 0.5) * 14;
          imgData.data[di] = Math.min(255, Math.max(0, this.pixelBuffer[si] * 0.92 + noise));
          imgData.data[di + 1] = Math.min(255, Math.max(0, this.pixelBuffer[si + 1] * 1.06 + 6 + noise));
          imgData.data[di + 2] = Math.min(255, Math.max(0, this.pixelBuffer[si + 2] * 0.95 + noise));
          imgData.data[di + 3] = 255;
        }
      }
      ctx2d.putImageData(imgData, 0, 0);
    },

    update(dt) {
      // Animate orbital space diorama gently
      earthGroup.rotation.y += dt * 0.04;
      planetGroup.rotation.y += dt * 0.09;
      clusterGroup.rotation.z += dt * 0.025;
      nebulaGroup.rotation.z -= dt * 0.03;
      galaxyGroup.rotation.z += dt * 0.045;

      if (this.phase === 'DeepSpaceTelemetry') {
        this.captureTelemetryFrame();
        return;
      }

      if (this.phase !== 'AtmosphericAscent' && this.phase !== 'MaxQCoast') return;

      this.elapsedFlight += dt;

      // 1. Thrust & Variable Mass
      let thrustN = 0;
      let thrustRatio = 0;
      if (this.phase === 'AtmosphericAscent' && this.propellantKg > 0) {
        const burnAlpha = Math.min(1, this.elapsedFlight / this.burnDuration);
        thrustRatio = burnAlpha < 0.15
          ? THREE.MathUtils.lerp(0.55, 1.0, burnAlpha / 0.15)
          : THREE.MathUtils.lerp(1.0, 0.78, (burnAlpha - 0.15) / 0.85);
        thrustN = this.peakThrustN * thrustRatio * Math.max(0.5, state.hydrogenFuelPurity || 0.95);

        const burnRate = this.initialPropellantKg / this.burnDuration;
        this.propellantKg = Math.max(0, this.propellantKg - burnRate * dt);

        if (this.propellantKg <= 0) {
          this.phase = 'MaxQCoast';
          plumeMesh.visible = false;
          exhaustLight.intensity = 0;
        }
      }

      // 2. Exponential Atmospheric Drag scaled by Stage 3 sanding (fuselageDragCoefficient)
      const rho = 1.225 * Math.exp(-this.altitudeMeters / 8500);
      const qPa = 0.5 * rho * this.velocityY * this.velocityY;
      this.dynamicPressureKPa = qPa * 0.001;
      const dragN = qPa * state.fuselageDragCoefficient * 0.045 * Math.sign(this.velocityY);

      const totalMass = this.dryMassKg + this.propellantKg;
      const netForceN = thrustN - dragN - totalMass * 9.81;
      const accel = netForceN / totalMass;
      this.velocityY += accel * dt;
      this.altitudeMeters = Math.max(0, this.altitudeMeters + this.velocityY * dt);
      rocketGroup.position.y = padY + this.altitudeMeters;

      // 3. Structural Weld Integrity Check at Max-Q
      const maxTolerableQ = THREE.MathUtils.lerp(0.8, 35.0, state.airframeWeldIntegrity);
      if (this.dynamicPressureKPa > maxTolerableQ && state.airframeWeldIntegrity < 0.35) {
        this.phase = 'StructuralFailure';
        state.launchPhase = this.phase;
        plumeMesh.visible = false;
        exhaustLight.intensity = 0;
        state.emit('toast', { text: 'STRUCTURAL FAILURE! Poor Kamarshala weld seams failed at Max-Q!', warn: true });
        return;
      }

      // 4. Exhaust Plume Flicker illuminating night Volumetric Clouds
      if (plumeMesh.visible) {
        const flicker = 0.85 + 0.15 * Math.sin(this.elapsedFlight * 42);
        exhaustLight.intensity = thrustRatio * 240 * flicker;
        plumeMesh.scale.set(1, flicker * 1.15, 1);
      }

      // 5. At T+6s cut camera to Distant Mysterious Silhouette on the ridge
      if (!this.silhouetteCutDone && this.elapsedFlight >= 6.0) {
        this.silhouetteCutDone = true;
        this.cameraMode = 'silhouette';
        state.emit('toast', { text: 'Distant Ridge: A mysterious silhouette watches the blazing 02:50 AM ascent...' });
      }

      // 6. Karman Line Probe Separation -> Cottage CRT Epilogue
      if (this.altitudeMeters >= 185) {
        this.phase = 'DeepSpaceTelemetry';
        state.launchPhase = this.phase;
        plumeMesh.visible = false;
        exhaustLight.intensity = 0;
        this.cameraMode = 'crt';
        state.advanceQuest('QS_Ch22_LaunchNightAndCRT');
        this.setZoomFov(45);
        this.setSpaceTarget('EarthHorizon');
        state.emit('openCRT', {});
      }
    },
  };

  // Register Rocket on Launch Pad as interactable
  world.interactables.push({
    id: 'launch_rocket',
    type: 'rocket',
    name: 'Childhood Rocket (Launch Pad)',
    prompt: '[E] Initiate 1987 Pre-Launch Checks (02:45 AM) / Launch',
    position: rocketGroup.position,
    radius: 5.0,
    mesh: rocketGroup,
  });

  rocket.syncVisualStages();
  return rocket;
}
