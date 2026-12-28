import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import * as THREE from 'three';
import { getTextures } from './textures.js';

/**
 * Builds a realistic, anatomically proportioned human character (~1.72m-1.80m)
 * with micro-surface skin pore bump, matte fabric weave (zero plastic sheen),
 * sculpted hair layers, eyes/brows/nose/lips, and detailed shoes/boots.
 */
export function createHumanCharacter(options = {}) {
  const tex = getTextures();
  const {
    scale = 1.0,
    skinColor = 0xd49d7a,
    shirtColor = 0x1f2226,
    undershirtColor = null,
    pantsColor = 0x5c5333,
    isShorts = false,
    hairColor = 0x452b1b,
    bootColor = 0x1b1b1e,
    hatColor = null,
    glasses = false,
    satchel = false,
  } = options;

  const root = new THREE.Group();
  root.scale.setScalar(scale);

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, bumpMap: tex.skinBump, bumpScale: 0.008, roughness: 0.72, metalness: 0.0, envMapIntensity: 0.35 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, bumpMap: tex.fabricBump, bumpScale: 0.015, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.25 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, bumpMap: tex.fabricBump, bumpScale: 0.018, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.22 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.2 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: bootColor, roughness: 0.78, metalness: 0.04 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xdedad0, roughness: 0.88, metalness: 0.0 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2618, bumpMap: tex.skinBump, bumpScale: 0.01, roughness: 0.65 });

  // Pelvis / Waist
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  root.add(hips);

  const pelvisMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.18, 14), pantsMat);
  pelvisMesh.scale.set(1.12, 1, 0.76);
  pelvisMesh.castShadow = true;
  hips.add(pelvisMesh);

  // Torso (Tapered realistic chest + shoulders)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.08;
  hips.add(torsoGroup);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.155, 0.50, 16), shirtMat);
  chest.scale.set(1.15, 1, 0.72);
  chest.position.y = 0.25;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Optional open-shirt collar over undershirt for NPCs
  if (undershirtColor !== null) {
    const underMat = new THREE.MeshStandardMaterial({ color: undershirtColor, roughness: 0.88 });
    const vNeck = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 8), underMat);
    vNeck.rotation.x = Math.PI;
    vNeck.position.set(0, 0.39, 0.12);
    torsoGroup.add(vNeck);
  }

  // Crew neck / shirt hem detail
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.02, 8, 16), shirtMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.495, 0.01);
  torsoGroup.add(collar);

  if (options.backpack) {
    const canvasMat = new THREE.MeshStandardMaterial({
      color:0x816344, roughness:.92, bumpMap:tex.fabricBump, bumpScale:.012
    });
    const pack = new THREE.Group();
    torsoGroup.add(pack);
    pack.position.set(0,.25,-.162);
    function piece(x,y,z,w,h,d,m=canvasMat,r=.018) {
      const part = new THREE.Mesh(new RoundedBoxGeometry(w,h,d,3,r),m);
      part.castShadow=part.receiveShadow=true;
      part.position.set(x,y,z);
      pack.add(part);
      return part;
    }
    piece(0,0,0,.335,.43,.19,canvasMat,.05);
    piece(0,.107,-.082,.34,.164,.07,canvasMat,.03);
    piece(0,-.098,-.108,.265,.155,.077,canvasMat,.025);
    piece(0,-.055,-.15,.265,.056,.016,leatherMat);
    const metal=new THREE.MeshStandardMaterial({color:0xc19d6e,roughness:.5,metalness:.74});
    for(const side of [-1,1]) {
      piece(side*.125,.173,.115,.045,.191,.25,leatherMat).rotation.x=-.23;
      piece(side*.103,.108,-.121,.033,.219,.022,leatherMat);
      piece(side*.103,.055,-.138,.043,.038,.012,metal);
      piece(side*.14,-.108,.04,.038,.225,.171,leatherMat);
    }
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(.043,.043,.49,18),soleMat);
    roll.position.set(.193,.035,-.03);
    pack.add(roll);
    for(const y of [-.09,.14]){
      const tie=new THREE.Mesh(new THREE.CylinderGeometry(.046,.046,.032,16),leatherMat);
      tie.position.set(.193,y,-.03);
      pack.add(tie);
    }
    const hood = new THREE.Mesh(new THREE.TorusGeometry(.117,.047,9,25),shirtMat);
    hood.rotation.x=1.3;
    hood.position.set(0,.49,-.035);
    torsoGroup.add(hood);
  }
  if (satchel) {
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), leatherMat);
    strap.position.set(0.02, 0.26, 0);
    strap.rotation.z = -0.58;
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.20), leatherMat);
    bag.position.set(-0.20, 0.03, -0.02);
    torsoGroup.add(strap, bag);
  }

  // Neck & Sculpted Realistic Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.52;
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 12), skinMat);
  neck.position.y = 0.04;
  headGroup.add(neck);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.118, 20, 16), skinMat);
  cranium.scale.set(0.90, 1.12, 0.98);
  cranium.position.y = 0.175;
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.065, 0.10, 12), skinMat);
  jaw.scale.set(0.92, 1, 0.96);
  jaw.position.set(0, 0.115, 0.025);
  headGroup.add(jaw);

  // Ears
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), skinMat);
    ear.scale.set(0.55, 1.1, 0.8);
    ear.position.set(sx * 0.108, 0.17, -0.005);
    headGroup.add(ear);
  }

  // Nose, Eyes, Brows, Mouth
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.048, 8), skinMat);
  nose.rotation.x = Math.PI * 0.44;
  nose.position.set(0, 0.165, 0.118);
  headGroup.add(nose);

  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf4f4f2 });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x2c221b });
  const browMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.9 });
  for (const sx of [-1, 1]) {
    const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), scleraMat);
    eyeW.scale.set(1.2, 0.8, 0.6);
    eyeW.position.set(sx * 0.040, 0.19, 0.102);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), irisMat);
    pupil.position.set(sx * 0.040, 0.19, 0.111);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.012), browMat);
    brow.position.set(sx * 0.040, 0.212, 0.106);
    brow.rotation.z = sx * -0.08;
    headGroup.add(eyeW, pupil, brow);
  }

  const lips = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.012, 0.016),
    new THREE.MeshStandardMaterial({ color: 0xa6695c, roughness: 0.55 })
  );
  lips.position.set(0, 0.125, 0.105);
  headGroup.add(lips);

  if (glasses) {
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.8 });
    for (const sx of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.003, 6, 14), rimMat);
      lens.position.set(sx * 0.040, 0.19, 0.116);
      headGroup.add(lens);
    }
  }

  // Layered Tousled Hair
  const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.126, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
  hairCrown.position.set(0, 0.195, -0.012);
  hairCrown.scale.set(0.95, 1.06, 1.04);
  headGroup.add(hairCrown);

  // Side/fringe hair locks
  for (let h = 0; h < 6; h++) {
    const lock = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), hairMat);
    const ang = -1.1 + (h / 5) * 2.2;
    lock.scale.set(1.2, 0.85, 0.9);
    lock.position.set(Math.sin(ang) * 0.085, 0.25 + (h % 2) * 0.02, Math.cos(ang) * 0.082 - 0.01);
    headGroup.add(lock);
  }

  if (hatColor !== null) {
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.02, 16), hatMat);
    brim.position.set(0, 0.255, 0);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.10, 14), hatMat);
    crown.position.set(0, 0.31, 0);
    headGroup.add(brim, crown);
  }

  // Articulated Arms (Upper Arm + Elbow + Forearm + Hand)
  function buildArm(sideSign) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.225, 0.44, 0);
    torsoGroup.add(shoulder);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), shirtMat);
    shoulder.add(shoulderCap);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.20, 10), shirtMat);
    sleeve.position.y = -0.09;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const upperSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.10, 10), skinMat);
    upperSkin.position.y = -0.21;
    shoulder.add(upperSkin);

    const elbow = new THREE.Group();
    elbow.position.y = -0.26;
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.23, 10), skinMat);
    forearm.position.y = -0.115;
    forearm.castShadow = true;
    elbow.add(forearm);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.075, 0.055), skinMat);
    hand.position.y = -0.26;
    elbow.add(hand);

    return { shoulder, elbow };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Articulated Legs (Thigh -> Knee -> Shin/Shorts or Pants -> Sneaker/Boot)
  function buildLeg(sideSign) {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(sideSign * 0.098, -0.04, 0);
    hips.add(hipJoint);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.065, 0.36, 12), pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hipJoint.add(thigh);

    const kneeSkin = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.050, 0.10, 10), isShorts ? skinMat : pantsMat);
    kneeSkin.position.y = -0.39;
    hipJoint.add(kneeSkin);

    const shinGroup = new THREE.Group();
    shinGroup.position.y = -0.43;
    hipJoint.add(shinGroup);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.040, 0.36, 12),
      isShorts ? skinMat : pantsMat
    );
    shin.position.y = -0.18;
    shin.castShadow = true;
    shinGroup.add(shin);

    // High-top sneaker / boot with contrasting sole
    const shoeUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.10, 10), shoeMat);
    shoeUpper.position.y = -0.38;
    const shoeFoot = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.065, 0.21), shoeMat);
    shoeFoot.position.set(0, -0.425, 0.042);
    shoeFoot.castShadow = true;
    const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.022, 0.22), soleMat);
    shoeSole.position.set(0, -0.46, 0.042);
    shinGroup.add(shoeUpper, shoeFoot, shoeSole);

    return { hipJoint, shinGroup };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    root,
    hips,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    animateWalk(cycle, speedRatio = 1) {
      const s = Math.sin(cycle) * 0.62 * speedRatio;
      const c = Math.cos(cycle);
      torsoGroup.rotation.set(speedRatio > 1.0 ? 0.20 : 0.06, Math.cos(cycle) * 0.06, 0);
      headGroup.rotation.set(0, 0, 0);
      leftLeg.hipJoint.rotation.x = s;
      rightLeg.hipJoint.rotation.x = -s;
      leftLeg.shinGroup.rotation.x = Math.max(0, -c * 0.62) * speedRatio;
      rightLeg.shinGroup.rotation.x = Math.max(0, c * 0.62) * speedRatio;
      leftArm.shoulder.rotation.set(-s * 0.72, 0, 0.06);
      rightArm.shoulder.rotation.set(s * 0.72, 0, -0.06);
      leftArm.elbow.rotation.x = -0.24 - Math.max(0, s * 0.35);
      rightArm.elbow.rotation.x = -0.24 - Math.max(0, -s * 0.35);
      hips.position.y = 0.92 + Math.abs(Math.sin(cycle)) * 0.035 * speedRatio;
    },
    animateJump(velY) {
      torsoGroup.rotation.set(0.12, 0, 0);
      const tuck = THREE.MathUtils.clamp(-velY * 0.05 + 0.35, 0.15, 0.75);
      leftLeg.hipJoint.rotation.x = -tuck;
      rightLeg.hipJoint.rotation.x = -tuck * 0.5;
      leftLeg.shinGroup.rotation.x = tuck * 1.1;
      rightLeg.shinGroup.rotation.x = tuck * 0.6;
      leftArm.shoulder.rotation.set(-0.5, 0, 0.45);
      rightArm.shoulder.rotation.set(-0.5, 0, -0.45);
      leftArm.elbow.rotation.x = -0.4;
      rightArm.elbow.rotation.x = -0.4;
    },
    animateCarry(cycle, isMoving) {
      const s = isMoving ? Math.sin(cycle) * 0.45 : 0;
      const c = isMoving ? Math.cos(cycle) : 0;
      torsoGroup.rotation.set(-0.08, 0, 0);
      leftLeg.hipJoint.rotation.x = s;
      rightLeg.hipJoint.rotation.x = -s;
      leftLeg.shinGroup.rotation.x = Math.max(0, -c * 0.45);
      rightLeg.shinGroup.rotation.x = Math.max(0, c * 0.45);
      leftArm.shoulder.rotation.set(-1.05, 0.18, -0.05);
      rightArm.shoulder.rotation.set(-1.05, -0.18, 0.05);
      leftArm.elbow.rotation.x = -0.58;
      rightArm.elbow.rotation.x = -0.58;
      hips.position.y = 0.90 + (isMoving ? Math.abs(Math.sin(cycle)) * 0.025 : 0);
    },
    animateBikeRide(pedalPhase, steerInput = 0) {
      hips.position.y = 0.72;
      torsoGroup.rotation.set(0.38, steerInput * 0.10, 0);
      headGroup.rotation.set(-0.26, steerInput * 0.16, 0);
      // Both hands gripping the bicycle handlebar grips
      leftArm.shoulder.rotation.set(-0.98, 0.10, 0.08);
      rightArm.shoulder.rotation.set(-0.98, -0.10, -0.08);
      leftArm.elbow.rotation.x = -0.18;
      rightArm.elbow.rotation.x = -0.18;
      // Realistic circular pedaling leg motion synced to crank!
      leftLeg.hipJoint.rotation.x = -0.68 + Math.sin(pedalPhase) * 0.44;
      rightLeg.hipJoint.rotation.x = -0.68 - Math.sin(pedalPhase) * 0.44;
      leftLeg.shinGroup.rotation.x = 0.85 + Math.cos(pedalPhase) * 0.48;
      rightLeg.shinGroup.rotation.x = 0.85 - Math.cos(pedalPhase) * 0.48;
    },
    animateBoatRide(time, throttle = 0, steerInput = 0) {
      hips.position.y = 0.56;
      torsoGroup.rotation.set(0.14 - throttle * 0.06, -steerInput * 0.18, 0);
      headGroup.rotation.set(-0.08, steerInput * 0.25, 0);
      // Right hand reaches aft to operate boat tiller / wheel, left hand steadies gunwale
      leftArm.shoulder.rotation.set(-0.55, 0.15, 0.24);
      leftArm.elbow.rotation.x = -0.45;
      rightArm.shoulder.rotation.set(-0.62 + Math.sin(time * 3) * 0.03 * Math.abs(throttle), -0.32 - steerInput * 0.22, -0.18);
      rightArm.elbow.rotation.x = -0.55;
      leftLeg.hipJoint.rotation.x = -1.25;
      rightLeg.hipJoint.rotation.x = -1.25;
      leftLeg.shinGroup.rotation.x = 1.25;
      rightLeg.shinGroup.rotation.x = 1.25;
    },
    animateWave(time) {
      this.animateIdle(time);
      rightArm.shoulder.rotation.set(-2.35, 0, -0.35 + Math.sin(time * 9) * 0.25);
      rightArm.elbow.rotation.x = -0.45 + Math.cos(time * 9) * 0.2;
    },
    animateIdle(time) {
      torsoGroup.rotation.set(0, 0, 0);
      headGroup.rotation.set(Math.sin(time * 0.8) * 0.03, Math.sin(time * 0.5) * 0.06, 0);
      leftLeg.hipJoint.rotation.x = 0;
      rightLeg.hipJoint.rotation.x = 0;
      leftLeg.shinGroup.rotation.x = 0;
      rightLeg.shinGroup.rotation.x = 0;
      leftArm.shoulder.rotation.set(Math.sin(time * 1.3) * 0.03, 0, 0.04);
      rightArm.shoulder.rotation.set(-Math.sin(time * 1.3) * 0.03, 0, -0.04);
      leftArm.elbow.rotation.x = -0.14;
      rightArm.elbow.rotation.x = -0.14;
      hips.position.y = 0.92;
      torsoGroup.position.y = 0.08 + Math.sin(time * 2.0) * 0.008;
    },
  };
}
