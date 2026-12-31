import * as THREE from 'three';
import { getTerrainHeight, resolveSolidCollisions } from './world.js';

const BUMP_LINES = [
  'Hey, watch your step!',
  'Careful there—streets are busy today!',
  'Whoa! Slow down a second, kid.',
  'Easy! You nearly knocked my parcels over.',
  'Hey! Personal space, alright?',
];

const CITIZEN_CHATTER = [
  (name, st) => `${name}: "Heard someone in Childhood is building a real liquid-hydrogen rocket in their backyard!"`,
  (name, st) => st.isNightTime()
    ? `${name}: "Clear skies tonight—you can see Orion right above the Hilltop Overlook."`
    : `${name}: "Beautiful sunny day in the valley. Saw hawks circling the snow peaks earlier."`,
  (name) => `${name}: "If you need high-voltage parts, ride up the pine canyon to Dr. Sen's Waterfall Observatory."`,
  (name) => `${name}: "Foreman Vikram down at the Old Steam Railway Cryo Depot keeps pressure valves locked tight!"`,
  (name) => `${name}: "Have you climbed up to the Ancient Stone Temple Ruins or seen the Sunflower Windmill spinning?"`,
  (name) => `${name}: "Lohar at Kamarshala Forge still talks about that old arc welder he couldn't fix."`,
];

export function talkToCitizen(npc, state, showToast) {
  const idx = Math.floor(Math.random() * CITIZEN_CHATTER.length);
  const line = CITIZEN_CHATTER[idx](npc.name, state);
  showToast(npc.line?npc.name+' — '+npc.line:line);
  npc.state = 'Reacting';
  npc.stateTimer = 3.5;
}

export function updateNPCsAndCollisions(dt, nowSec, world, player, state, showToast) {
  const focus=world.train.s.active?world.train.engine.position:player.onBike?player.bike.mesh.position:player.mesh.position;
  world.tractors(focus,dt,nowSec);
  world.population(focus,dt,nowSec);
  const npcs = world.npcs.filter(n=>n.pos.distanceToSquared(focus)<155**2);
  const actorPos = player.onBike ? player.bike.mesh.position : player.mesh.position;
  const playerRadius = player.onBike ? 0.65 : 0.42;
  const npcRadius = 0.42;

  // 1. Autonomous NPC Life & Movement
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    if (npc.bumpCooldown > 0) npc.bumpCooldown -= dt;

    if(npc.worker)continue;
    if (npc.isQuestNPC) {
      // Story NPCs turn to look at player when nearby, otherwise idle naturally
      const dToPlayer = Math.hypot(actorPos.x - npc.pos.x, actorPos.z - npc.pos.z);
      if (dToPlayer < 5.5) {
        const targetYaw = Math.atan2(actorPos.x - npc.pos.x, actorPos.z - npc.pos.z);
        npc.rig.root.rotation.y = THREE.MathUtils.lerp(npc.rig.root.rotation.y, targetYaw, dt * 5);
      } else {
        npc.rig.root.rotation.y = THREE.MathUtils.lerp(npc.rig.root.rotation.y, npc.baseRotY, dt * 2);
      }
      npc.rig.animateIdle(nowSec + i);
      continue;
    }

    // Citizen AI State Machine
    if (npc.state === 'Reacting' || npc.state === 'Chatting' || npc.state === 'WindowShopping') {
      npc.stateTimer -= dt;
      if (npc.state === 'Chatting' && npc.chatPartner) {
        const yaw = Math.atan2(npc.chatPartner.pos.x - npc.pos.x, npc.chatPartner.pos.z - npc.pos.z);
        npc.rig.root.rotation.y = yaw;
      } else if (npc.state === 'Reacting') {
        const yaw = Math.atan2(actorPos.x - npc.pos.x, actorPos.z - npc.pos.z);
        npc.rig.root.rotation.y = yaw;
      }
      if (npc.state === 'Reacting') npc.rig.animateWave(nowSec);
      else npc.rig.animateIdle(nowSec + i);
      if (npc.stateTimer <= 0) {
        npc.state = 'Walking';
        npc.chatPartner = null;
      }
    } else {
      // Walking toward targetPt
      const dx = npc.targetPt.x - npc.pos.x;
      const dz = npc.targetPt.z - npc.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 1.2) {
        // Reached destination: pause briefly like browsing a shop, then head back
        npc.targetPt.copy(npc.targetPt.distanceTo(npc.pA) < 2.0 ? npc.pB : npc.pA);
        npc.state = 'WindowShopping';
        npc.stateTimer = 2.0 + Math.random() * 2.5;
        npc.rig.animateIdle(nowSec + i);
      } else {
        const vx = (dx / dist) * npc.speed;
        const vz = (dz / dist) * npc.speed;
        const ox=npc.pos.x,oz=npc.pos.z,steps=Math.max(1,Math.ceil(npc.speed*dt/.088));
        for(let j=0;j<steps;j++){
          npc.pos.x+=vx*dt/steps;npc.pos.z+=vz*dt/steps;
          resolveSolidCollisions(npc.pos,npcRadius,world);
        }
        npc.stuck=Math.hypot(npc.pos.x-ox,npc.pos.z-oz)<npc.speed*dt*.21?(npc.stuck||0)+dt:0;
        if(npc.stuck>.6){
          npc.targetPt.copy(npc.targetPt.distanceTo(npc.pA)<2?npc.pB:npc.pA);
          npc.stuck=0;
        }
        const angle=Math.atan2(vx,vz)-npc.rig.root.rotation.y;
        npc.rig.root.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*8));
        npc.walkPhase += dt * npc.speed * 4.17;
        npc.rig.animateWalk(npc.walkPhase, 0.8);

        // Occasional spontaneous neighbor chat when two walking citizens cross paths
        if (Math.random() < 0.015) {
          for (let j = i + 1; j < npcs.length; j++) {
            const other = npcs[j];
            if (!other.worker && !other.isQuestNPC && other.state === 'Walking') {
              const nd = Math.hypot(other.pos.x - npc.pos.x, other.pos.z - npc.pos.z);
              if (nd > 1.0 && nd < 2.3) {
                npc.state = 'Chatting';
                npc.chatPartner = other;
                npc.stateTimer = 4.2;
                other.state = 'Chatting';
                other.chatPartner = npc;
                other.stateTimer = 4.2;
                break;
              }
            }
          }
        }
      }
    }

    // Solid obstacle avoidance for walking citizens
    resolveSolidCollisions(npc.pos, npcRadius, world);
    npc.pos.y = getTerrainHeight(npc.pos.x, npc.pos.z);
  }

  const fixed=n=>n.isQuestNPC||n.anchor;
  function settle(n){
    if(n.isQuestNPC)return;
    resolveSolidCollisions(n.pos,npcRadius,world);
    n.pos.y=getTerrainHeight(n.pos.x,n.pos.z);
  }
  // 2. SOLID NPC <-> NPC Separation (zero ghosting through each other!)
  for (let i = 0; i < npcs.length; i++) {
    for (let j = i + 1; j < npcs.length; j++) {
      const a = npcs[i];
      const b = npcs[j];
      const dx = b.pos.x - a.pos.x;
      const dz = b.pos.z - a.pos.z;
      const minD = npcRadius * 2;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD) {
        const d = Math.sqrt(d2);
        const push = (minD - d) * (fixed(a)||fixed(b)?1:.5);
        const nx = d?dx / d:1;
        const nz = d?dz / d:0;
        if (!fixed(a)) {
          a.pos.x -= nx * push;
          a.pos.z -= nz * push;
        }
        if (!fixed(b)) {
          b.pos.x += nx * push;
          b.pos.z += nz * push;
        }
        settle(a);settle(b);
      }
    }
  }

  if(world.train.s.active||player.swimming||player.truck)return;
  // 3. SOLID Player / Bicycle <-> NPC Separation & Reactive Dialogue!
  for (let i = 0; i < npcs.length; i++) {
    const npc = npcs[i];
    const dx = actorPos.x - npc.pos.x;
    const dz = actorPos.z - npc.pos.z;
    const minD = playerRadius + npcRadius;
    const d2 = dx * dx + dz * dz;

    if (d2 < minD * minD) {
      const d = Math.sqrt(d2);
      const overlap = minD - d;
      const nx = d?dx / d:1;
      const nz = d?dz / d:0;

      if (fixed(npc)) {
        // Stationary quest NPC stands solid; push player smoothly around them
        actorPos.x += nx * overlap;
        actorPos.z += nz * overlap;
      } else {
        // Both player and citizen yield physically
        actorPos.x += nx * overlap * 0.55;
        actorPos.z += nz * overlap * 0.55;
        npc.pos.x -= nx * overlap * 0.45;
        npc.pos.z -= nz * overlap * 0.45;
        settle(npc);
      }
      resolveSolidCollisions(actorPos,playerRadius,world);

      if (player.onBike) {
        player.bike.speed *= 0.45;
      }

      if (npc.bumpCooldown <= 0) {
        npc.bumpCooldown = 4.5;
        if (!npc.isQuestNPC) {
          npc.state = 'Reacting';
          npc.stateTimer = 2.5;
        }
        const msg = player.carriedItem
          ? `${npc.name}: "Careful hauling that ${player.carriedItem.name}!"`
          : player.onBike
            ? `${npc.name}: "Watch the brakes on that bicycle!"`
            : `${npc.name}: "${BUMP_LINES[i % BUMP_LINES.length]}"`;
        showToast(msg);
      }
    }
  }
}
