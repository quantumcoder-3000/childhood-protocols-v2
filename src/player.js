import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { getTerrainHeight } from './world.js';
import { createHumanCharacter } from './characters.js';

export function createPlayerAndBicycle(scene, physWorld) {
  // --- Realistic Protagonist (matching reference: dark t-shirt, olive shorts, tousled brown hair, sneakers) ---
  const rig = createHumanCharacter({
    scale: 0.96,
    skinColor: 0xb97d56,
    shirtColor: 0xbd5023,
    pantsColor: 0x273244,
    isShorts: false,
    hairColor: 0x201811,
    bootColor: 0x1a1a1d,
    backpack: true,
  });

  // Spawn looking down the sunny village street toward the snow-capped Alpine Mountain Range
  const startX = .8;
  const startZ = -8.7;
  const startY = getTerrainHeight(startX, startZ);
  rig.root.position.set(startX, startY, startZ);
  rig.root.rotation.y = 0;
  scene.add(rig.root);

  // Cannon-ES dynamic sphere/cylinder proxy for real collision & knockback against physics props
  const playerBody = new CANNON.Body({
    mass: 62,
    position: new CANNON.Vec3(startX, startY + 0.9, startZ),
    fixedRotation: true,
    linearDamping: 0.15,
  });
  playerBody.addShape(new CANNON.Sphere(0.45), new CANNON.Vec3(0, -0.45, 0));
  playerBody.addShape(new CANNON.Sphere(0.45), new CANNON.Vec3(0, 0.35, 0));
  physWorld.addBody(playerBody);

  // --- Detailed Realistic 1980s Road Bicycle (parked cleanly in front of Cottage Lab yard) ---
  const bikeGroup = new THREE.Group();
  const bx = -.35;
  const bz = -7.1;
  const by = getTerrainHeight(bx, bz);
  bikeGroup.position.set(bx, by, bz);

  const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x173026, metalness: 0.55, roughness: 0.25, clearcoat: 0.85, clearcoatRoughness: 0.12 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8dfe6, metalness: 0.94, roughness: 0.12, envMapIntensity: 1.5 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.94, metalness: 0.0 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x4f2b16, roughness: 0.68 });

  function makeDetailedWheel(zOff) {
    const wg = new THREE.Group();
    wg.position.set(0, 0.36, zOff);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.038, 12, 28), tireMat);
    tire.rotation.y = Math.PI / 2;
    tire.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.015, 8, 28), chromeMat);
    rim.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.10, 10), chromeMat);
    hub.rotation.z = Math.PI / 2;
    wg.add(tire, rim, hub);

    for (let s = 0; s < 10; s++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.59, 4), chromeMat);
      spoke.rotation.x = (s / 10) * Math.PI;
      wg.add(spoke);
    }
    return wg;
  }

  const frontWheel = makeDetailedWheel(0.58);
  const rearWheel = makeDetailedWheel(-0.58);

  // Curved steel fenders / mudguards
  for (const zOff of [0.58, -0.58]) {
    const fender = new THREE.Mesh(
      new THREE.TorusGeometry(0.39, 0.025, 8, 16, Math.PI * 0.95),
      frameMat
    );
    fender.rotation.y = Math.PI / 2;
    fender.position.set(0, 0.36, zOff);
    bikeGroup.add(fender);
  }

  // Diamond Frame Tubes
  const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.66, 8), frameMat);
  topTube.rotation.x = Math.PI / 2;
  topTube.position.set(0, 0.78, 0.08);

  const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.58, 8), frameMat);
  seatTube.rotation.x = -0.25;
  seatTube.position.set(0, 0.56, -0.18);

  const downTube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8), frameMat);
  downTube.rotation.x = 0.85;
  downTube.position.set(0, 0.54, 0.14);

  const headTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 8), frameMat);
  headTube.rotation.x = -0.24;
  headTube.position.set(0, 0.73, 0.42);

  // Rear Stays & Luggage Rack
  for (const sx of [-0.055, 0.055]) {
    const chainStay = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.50, 6), frameMat);
    chainStay.rotation.x = Math.PI / 2;
    chainStay.position.set(sx, 0.35, -0.34);

    const seatStay = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.56, 6), frameMat);
    seatStay.rotation.x = 0.78;
    seatStay.position.set(sx, 0.56, -0.38);

    const forkBlade = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.45, 6), frameMat);
    forkBlade.rotation.x = -0.24;
    forkBlade.position.set(sx, 0.52, 0.52);

    bikeGroup.add(chainStay, seatStay, forkBlade);
  }

  // Rear steel luggage carrier
  const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 0.42), chromeMat);
  carrier.position.set(0, 0.78, -0.58);

  // Crankset & Pedals
  const crankGroup = new THREE.Group();
  crankGroup.position.set(0, 0.33, -0.10);
  const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.012, 16), chromeMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = 0.05;
  const pedalL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.06), tireMat);
  pedalL.position.set(-0.11, -0.11, 0);
  const pedalR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.02, 0.06), tireMat);
  pedalR.position.set(0.11, 0.11, 0);
  crankGroup.add(chainring, pedalL, pedalR);

  // Sprung Leather Saddle & Handlebars with grips + bell
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.055, 0.25), leatherMat);
  saddle.position.set(0, 0.90, -0.25);

  const steerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.26, 8), chromeMat);
  steerStem.position.set(0, 0.90, 0.39);
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.58, 8), chromeMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 1.02, 0.38);

  for (const sx of [-0.25, 0.25]) {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.11, 8), tireMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx, 1.02, 0.38);
    bikeGroup.add(grip);
  }

  const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.038, 0.11, 10), chromeMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.87, 0.50);

  const dynamoSpot = new THREE.SpotLight(0xffe19c, 24, 34, Math.PI / 5, 0.45, 1.4);
  dynamoSpot.visible = false;
  dynamoSpot.position.set(0, 0.87, 0.56);
  const dynamoTarget = new THREE.Object3D();
  dynamoTarget.position.set(0, 0.2, 8.0);
  bikeGroup.add(dynamoTarget);
  dynamoSpot.target = dynamoTarget;

  bikeGroup.add(
    frontWheel, rearWheel, topTube, seatTube, downTube, headTube,
    carrier, crankGroup, saddle, steerStem, handleBar, lampHousing, dynamoSpot
  );
  scene.add(bikeGroup);

  // Cannon-ES rigid body for the bicycle
  const bikeBody = new CANNON.Body({
    mass: 16,
    position: new CANNON.Vec3(bx, by + 0.5, bz),
    fixedRotation: true,
    linearDamping: 0.4,
  });
  bikeBody.addShape(new CANNON.Box(new CANNON.Vec3(0.28, 0.5, 0.85)));
  physWorld.addBody(bikeBody);

  return {
    rig,
    mesh: rig.root,
    physBody: playerBody,
    velocity: new THREE.Vector3(),
    yaw: Math.PI,
    camYaw: Math.PI,
    camPitch: 0.07,
    isFirstPerson: false,
    stamina: 100,
    isStargazing: false,
    onBike: false,
    onBoat: false,
    carriedItem: null,
    verticalVel: 0,
    grounded: true,
    walkCycle: 0,
    bike: {
      mesh: bikeGroup,
      physBody: bikeBody,
      frontWheel,
      rearWheel,
      crankGroup,
      dynamoSpot,
      headlightOn: false,
      yaw: 0,
      speed: 0,
      lean: 0,
      pedalCycle: 0,
      radius: 2.8,
    },
  };
}
