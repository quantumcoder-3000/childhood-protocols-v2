import {cycleNetwork} from './cycles.js';
import {industrialFleet} from './transport.js';
import {sound,action} from './soundscape.js';
import {waterway,districts} from './regions.js';
import {field} from './world.js';
import { sweep, debugProbe } from './land.js';
import { stressMode } from './ultra.js';
import { valleyAir } from './rendering.js';
import { weatherSystem } from './environment.js';
import { checkpoint, restore } from './save.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { TimelineState } from './state.js';
import { createWorld, getTerrainHeight, resolveSolidCollisions, CONSTELLATIONS } from './world.js';
import { createPlayerAndBicycle } from './player.js';
import { createRocketAndTelemetry } from './rocket.js';
import { createUI } from './ui.js';
import { updateNPCsAndCollisions, talkToCitizen } from './npcBrain.js';

const canvas = document.getElementById('game-canvas');
const settings = document.getElementById('options');
const radio = document.getElementById('radio');
const quality = document.getElementById('quality');
const loading = document.getElementById('loading');
const ready = new Promise(resolve => { THREE.DefaultLoadingManager.onLoad = resolve; });
THREE.DefaultLoadingManager.onProgress = (_,n,total) => { loading.textContent = 'Loading landscape  ·  '+n+' / '+total; };
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const gl=renderer.getContext();
const gpuInfo=gl.getExtension('WEBGL_debug_renderer_info');
const device=gpuInfo?gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);
const adapter=device.replace(/^ANGLE\s*\([^,]+,\s*/,'').split(/ Direct3D|, D3D|, OpenGL/)[0];
document.getElementById('adapter').textContent='WebGL 2  ·  '+adapter+
  (/swiftshader|llvmpipe|software|basic render/i.test(device)?'  ·  Software rendering active':'');
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.03;

const scene = new THREE.Scene();
// 35mm Cinema Lens feel (44° vertical FOV, 16500m far clip for 12km mountain ranges)
const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.11, 16500);

new RGBELoader().load('/hdri/grasslands_sunset_1k.hdr', map => {
  map.mapping = THREE.EquirectangularReflectionMapping;
  scene.environment = map;
});
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const air=valleyAir(composer,camera,quality);
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.08,
  0.35,
  0.92
);
composer.addPass(bloomPass);

composer.addPass(new OutputPass());
const grade = new ShaderPass({
  uniforms: { tDiffuse:{value:null} },
  vertexShader: 'varying vec2 uv0; void main(){ uv0=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 uv0;
    void main(){
      vec3 rgb=texture2D(tDiffuse,uv0).rgb;
      float y=dot(rgb,vec3(.2126,.7152,.0722));
      vec3 film=mix(vec3(y),rgb,.91);
      film+=vec3(-.004,.015,.025)*(1.-y)+vec3(.025,.004,-.02)*y;
      float edge=dot(uv0-.5,uv0-.5);
      gl_FragColor=vec4(film*(1.-.45*edge),1.);
    }`
});
composer.addPass(grade);

let stress,underwater=false;
function resize() {
  if(stress?.active){stress.resize();return;}
  const high=quality.value==='high', low=quality.value==='lite';
  const scale=Math.min(devicePixelRatio,high?1.6:1,Math.sqrt((high?3200000:low?610000:1500000)/(innerWidth*innerHeight)));
  renderer.setPixelRatio(scale);
  renderer.setSize(innerWidth,innerHeight);
  composer.setPixelRatio(scale);
  composer.setSize(innerWidth,innerHeight);
  renderer.shadowMap.enabled=!low;
  bloomPass.enabled=high;
  grade.enabled=!low;
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
}
resize();
quality.addEventListener('change',resize);

// --- Real Rigid-Body Physics World (Cannon-ES) ---
const physWorld = new CANNON.World({
  gravity: new CANNON.Vec3(0, -18.0, 0),
});
physWorld.broadphase = new CANNON.SAPBroadphase(physWorld);

const state = new TimelineState();
const world = createWorld(scene, physWorld);
let grovesReady;
try{
  grovesReady=world.precompute(new Worker(new URL('./groves.worker.js',import.meta.url),{type:'module'}));
}catch{ /* Embedded browsers may require synchronous placement. */ }
const player = createPlayerAndBicycle(scene, physWorld);
const motor=world.motor=industrialFleet(scene,world,player,getTerrainHeight,resolveSolidCollisions);
const cycles=world.cycles=cycleNetwork(scene,world,player,getTerrainHeight,resolveSolidCollisions);
// Soft contact shadow remains visible on the low-cost preset.
const axis=new THREE.Vector3(0,0,1),normal=new THREE.Vector3();
const contact=new THREE.Mesh(new THREE.PlaneGeometry(1.45,1.02),new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying vec2 st;void main(){float d=length(st-.5);gl_FragColor=vec4(.012,.01,.009,.45*(1.-smoothstep(0.,.49,d)));}'
}));
scene.add(contact);
const rocket = createRocketAndTelemetry(scene, renderer, world, state);
const ui = createUI(state, world, player, rocket);

const keys = {};
const train=world.train;
const probe=debugProbe(scene,player,getTerrainHeight);
const stats=document.getElementById('devstats');
let shadowFrame=0,lastStats=0, frames=0,trainYaw=0,trainPitch=0;
renderer.info.autoReset=false;
const climate=document.getElementById('weather'),switcher=document.getElementById('weather-toggle'),orbit=document.getElementById('orbit'),quick=document.getElementById('quick');
let spinning=false,skyView=false,savedPitch=.14;
const skyButton=document.getElementById('sky-look');
function toggleSky(){
  if(player.isStargazing||rocket.cameraMode!=='normal')return;
  skyView=!skyView;skyButton.classList.toggle('active',skyView);skyButton.blur();
  skyButton.textContent=skyView?'Y · Return':'Y · Sky';
  if(skyView){savedPitch=player.camPitch;player.camPitch=-1.569;}
  else player.camPitch=savedPitch;
  lastLook=performance.now();
}
skyButton.onclick=toggleSky;
function cycleWeather(){
  if(stress?.active)return;
  climate.selectedIndex=(climate.selectedIndex+1)%climate.options.length;
  climate.dispatchEvent(new Event('change'));
}
switcher.onclick=()=>{cycleWeather();switcher.blur();};
function toggleOrbit(){
  spinning=!spinning;
  orbit.classList.toggle('active',spinning);
  orbit.blur();
}
orbit.onclick=toggleOrbit;
function drive(){
  if(player.swimming||player.onBoat||player.onBike||player.carriedItem||player.isStargazing||rocket.cameraMode!=='normal'){
    ui.showToast('Return to walking mode first.');return;
  }
  if(train.s.active){
    if(Math.abs(train.s.speed)>.25){ui.showToast('Hold Space to stop before leaving.');return;}
    const out=train.leave();
    if(!out){ui.showToast("Move beyond the water before leaving.");return;}
    player.mesh.position.set(out.x,getTerrainHeight(out.x,out.z),out.z);
    player.mesh.visible=!player.isFirstPerson;
    player.camYaw=Math.PI;player.camPitch=.11;
    player.grounded=true;player.verticalVel=0;
  }else{
    save();
    train.enter();trainYaw=trainPitch=0;player.mesh.visible=false;
  }
  document.body.classList.toggle('driving',train.s.active);
  release();
}
function stream(t,initial=false){
  world.relief(camera);
  world.trails.update(camera.position);
  const detail=world.stress?'stress':quality.value;
  world.forest(camera,t,detail,initial);world.grass(camera,detail);
  world.dome.position.copy(camera.position);
  world.skyGroup.position.copy(camera.position);
  world.sunDisc.position.copy(world.skyUniforms.sunDir.value).multiplyScalar(6277).add(camera.position);
  world.moonDisc.position.copy(world.skyUniforms.sunDir.value).multiplyScalar(-6277).add(camera.position);
  for(const {base,kit} of world.facades){
    const d=camera.position.distanceTo(base.position);base.visible=!!world.stress||d<510;kit.visible=!!world.stress||d<(quality.value==="lite"?46:92);
  }
  for(const npc of world.npcs)npc.rig.root.visible=npc.pos.distanceToSquared(camera.position)<122**2;
  cycles.update(camera.position);
  world.towns(camera.position);
  world.workshops(camera.position,t);
  world.rural(camera.position,t);
  world.sites(camera.position,t);
  const feet=player.mesh.position;
  contact.visible=player.mesh.visible&&player.grounded&&!player.swimming&&!player.onBoat&&!player.onBike;
  if(contact.visible){
    const h=getTerrainHeight(feet.x,feet.z);
    contact.position.set(feet.x,h+.034,feet.z);
    contact.quaternion.setFromUnitVectors(axis,normal.set(getTerrainHeight(feet.x-.14,feet.z)-getTerrainHeight(feet.x+.14,feet.z),
      .28,getTerrainHeight(feet.x,feet.z-.14)-getTerrainHeight(feet.x,feet.z+.14)).normalize());
  }
  world.water.region(camera.position.z,camera.position.x);
  world.water.wake.set(feet.x,feet.z,player.onBoat?1.3:player.swimming?Math.max(.01,1-player.dive):feet.y<-.47?.38:0);
  world.wildlife(camera.position,t);
  underwater=camera.position.y<-.505&&waterway(camera.position.x,camera.position.z);
  air(world.skyUniforms,t,underwater);
  quick.hidden=hudHidden||ui.isModalOpen();
  const label=world.stress?'Storm · F9':'G  ·  '+climate.selectedOptions[0].textContent+(climate.value==='cycle'?' / '+world.weather:'');
  if(switcher.textContent!==label)switcher.textContent=label;
}
function draw(t,initial=false){
  stream(t,initial);
  renderer.info.reset();
  // Limit caster passes on Balanced, especially while stationary.
  renderer.shadowMap.autoUpdate=false;
  if(initial||quality.value==='high'||shadowFrame++%2===0)renderer.shadowMap.needsUpdate=true;
  if(stress.active){
    try {stress.render(t,underwater);}
    catch(err){exitStress(err);composer.render();}
  }else composer.render();
  frames++;
  if(t-lastStats>.55){
    const ms=1000*(t-lastStats)/frames;
    if(!stats.hidden)stats.textContent=adapter+'\n'+(1000/ms).toFixed(0)+(fallback?' updates/s · ':' fps · ')+ms.toFixed(1)+' ms · '+renderer.info.render.calls+' calls · '+Math.round(renderer.info.render.triangles/1000)+'k triangles · '+(train.s.active?'Chainage '+train.s.distance.toFixed(1)+' m':probe.update());
    lastStats=t;frames=0;
  }
}
let gameStarted = false,lastHud=-100;
let isPointerDragging = false;

window.addEventListener('resize',resize);
const weather = weatherSystem(scene,world);
stress=stressMode(renderer,scene,camera,world,player,getTerrainHeight,adapter);
const stressButton=document.getElementById('stress-mode');
function stressUI(){
  stressButton.textContent=stress.active?'Exit Meltdown · F9':'Start Meltdown · F9';
  stressButton.setAttribute('aria-pressed',String(stress.active));
  for(const id of ['quality','weather','intensity','rays','blur'])document.getElementById(id).disabled=stress.active;
}
function exitStress(error){
  stress.disable();
  resize();stressUI();
  weather(1,camera,world.skyUniforms.sunGlow.value);
  if(error)console.error(error);
  ui.showToast(error?'Ultra unavailable on this GPU. Restored settings.':'Previous graphics restored.');
}
function toggleStress(){
  if(!gameStarted||radio.open||ui.isModalOpen())return;
  release();
  if(stress.active){exitStress();return;}
  try{stress.enable();stressUI();}
  catch(err){exitStress(err);}
}
stressButton.onclick=()=>{if(settings.open)settings.close();toggleStress();};
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  if(stress.active)exitStress(new Error('WebGL context lost'));
});
canvas.addEventListener('webglcontextrestored',resize);
let lastLook = 0;
const release = () => {
  for (const k of Object.keys(keys)) keys[k]=false;
  isPointerDragging=false;
};
window.addEventListener('blur', ()=>{release();train.mute();});
settings.addEventListener('close', release);
radio.addEventListener('tuning', () => {
  release();
  train.mute();
  sound(0,0,player,world,state,keys,true);
});
radio.addEventListener('close', release);
function save() { if (gameStarted && !world.visit && !train.s.active && !player.truck) checkpoint(state,player,world); }
window.addEventListener('pagehide', save);
state.onChange(event => {
  if (['quest','inventory'].includes(event)) queueMicrotask(save);
});
setInterval(save,12000);

function toggleDayNight() {
  const h = state.timeOfDayHours;
  if (h >= 7 && h < 16.5) {
    state.setDateAndTime(state.year, state.month, state.day, 17.75);
    ui.showToast('Sky set to Golden Hour Sunset (17:45).');
  } else if (h >= 16.5 && h < 19) {
    state.setDateAndTime(state.year, state.month, state.day, 22.0);
    ui.showToast('Sky set to Crisp Starry Night (22:00) with Moon.');
  } else {
    state.setDateAndTime(state.year, state.month, state.day, 10.5);
    ui.showToast('Sky set to Bright Alpine Daylight (10:30).');
  }
}

function toggleCameraPerspective() {
  if(train.s.active){train.key("v",ui.showToast);return;}
  player.isFirstPerson = !player.isFirstPerson;
  player.mesh.visible = !player.isFirstPerson;
  const btn = document.getElementById('btn-toggle-view');
  if (btn) btn.textContent = player.isFirstPerson ? '[V] 3RD-PERSON' : '[V] EYES VIEW';
  ui.showToast(player.isFirstPerson ? 'Switched to Real-Life First-Person Eyes View.' : 'Switched to Third-Person View.');
}

let hudHidden = false;
function toggleHudVisibility() {
  hudHidden = !hudHidden;
  ui.hudEl.classList.toggle('hidden', hudHidden);
}

document.getElementById('btn-toggle-night').onclick = toggleDayNight;
document.getElementById('btn-toggle-view').onclick = toggleCameraPerspective;
const hudBtn = document.getElementById('btn-toggle-hud');
if (hudBtn) hudBtn.onclick = toggleHudVisibility;

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if(k==='f9'&&gameStarted&&!radio.open&&!ui.isModalOpen()){
    e.preventDefault();
    if(!e.repeat)toggleStress();
    return;
  }
  if (!gameStarted || settings.open || radio.open || e.repeat) return;
  if (k==='escape' && !ui.isModalOpen()) {
    e.preventDefault();
    release();
    save();
    train.mute();sound(0,0,player,world,state,keys,true);
    settings.showModal();
    return;
  }
  if (!ui.isModalOpen()) keys[k]=true;

  if (k === 'escape' && ui.isModalOpen()) {
    ui.closeModal();
    return;
  }
  if (ui.isModalOpen()) return;

  action(k);
  if(k==='g'){if(!stress.active)cycleWeather();return;}
  if(k==='p'){toggleOrbit();return;}
  if(k==='y'){toggleSky();return;}
  if(k.startsWith('arrow'))e.preventDefault();
  if(skyView&&['m','t','r','v'].includes(k))toggleSky();
  if(k===' '&&player.onBike)e.preventDefault();
  if(k===' '&&player.swimming){e.preventDefault();return;}
  if (k==='f3'){e.preventDefault();probe.g.visible=!probe.g.visible;stats.hidden=!probe.g.visible;return;}
  if(player.truck){
    if(k==='e'){
      if(motor.leave())ui.showToast('Parked at the roadside.');
      else ui.showToast('Stop with Space and leave room beside the cab.');
    }
    if(k==='m'){release();ui.openMapModal();}
    if(k==='l')player.truck.lamps=!player.truck.lamps;
    if(k==='v')toggleCameraPerspective();
    if(k==='n')toggleDayNight();
    if(k==='h')toggleHudVisibility();
    if(k===' ')e.preventDefault();
    return;
  }
  if(k==='j'&&!train.s.active){
    if(player.onBike){handleInteract();return;}
    if(cycles.mount(player.mesh.position,player.camYaw+Math.PI)){
      state.rodeBike=true;ui.showToast('Bicycle ready · W to pedal, Space to brake');
    }else ui.showToast('Find clear ground and put down any load first.');
    return;
  }
  if(k==='r'){drive();return;}
  if(train.s.active){
    if(k==='e')drive();
    else if(k==='n')toggleDayNight();
    else if(k==='h')toggleHudVisibility();
    else {if(k===' ')e.preventDefault();train.key(k,ui.showToast);}
    return;
  }
  if (k === 'h') toggleHudVisibility();
  if (k === 'b') ui.openNotebookModal();
  if (k === 'm') {release();ui.openMapModal();}
  if (k === 'n') toggleDayNight();
  if (k === 'v') toggleCameraPerspective();
  if (k === 't') toggleStargazing();
  if (k === 'e') handleInteract();
  if (k === 'f') handleCarryOrDrop();
  if (k === 'l') {
    if (player.onBike) {
      player.bike.headlightOn = !player.bike.headlightOn;
      player.bike.dynamoSpot.visible = player.bike.headlightOn;
    } else if (player.onBoat && world.playableBoat) {
      world.playableBoat.lampOn = !world.playableBoat.lampOn;
      world.playableBoat.bowSpot.intensity = world.playableBoat.lampOn ? 14 : 0;
    }
  }
  if (k === ' ' && !player.onBike && !player.onBoat && player.grounded && !player.isStargazing) {
    player.verticalVel = 7.4;
    player.grounded = false;
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener('mousedown', () => {
  if (!gameStarted || ui.isModalOpen()) return;
  if(spinning)toggleOrbit();
  isPointerDragging = true;
});
window.addEventListener('mouseup', () => { isPointerDragging = false; });
window.addEventListener('mousemove', (e) => {
  if (!gameStarted || ui.isModalOpen()) return;
  if (document.pointerLockElement === canvas || isPointerDragging) {
    if(train.s.active&&!skyView){
      trainYaw-=e.movementX*.004;
      trainPitch=THREE.MathUtils.clamp(trainPitch+e.movementY*.003,-.24,.63);return;
    }
    lastLook = performance.now();
    player.camYaw -= e.movementX * 0.0035;
    player.camPitch = THREE.MathUtils.clamp(
      player.camPitch + e.movementY * 0.003,
      -1.569,player.isStargazing?.1:1.569
    );
  }
});

export async function start(saved,driveFirst=false,visit=null) {
  world.visit=districts.find(l=>l.id===visit);
  if(!world.visit)restore(saved,state,player,world);
  else {
    const stop=world.visit,z=stop.z+3.5;
    state.setDateAndTime(1984,6,14,15.7);
    player.camYaw=stop.yaw??0;player.camPitch=stop.pitch??.12;
    player.mesh.position.set(stop.x,getTerrainHeight(stop.x,z),z);
    player.mesh.rotation.set(0,player.camYaw+Math.PI,0);
    player.grounded=true;
    await world.sites(player.mesh.position);
  }
  await Promise.all([ready,grovesReady]);
  loading.textContent='Warming up graphics…';
  updateAtmosphere(0);
  if(driveFirst){
    player.onBike=player.onBoat=false;
    drive();
  }
  weather(1,camera,world.skyUniforms.sunGlow.value);
  updateCamera();
  draw(0,true);
  document.getElementById('start-overlay').classList.add('hidden');
  ui.hudEl.classList.remove('hidden');
  gameStarted = true;
  stressButton.disabled=false;
  stressUI();
  lastPaint=lastTime=performance.now();lastStats=lastTime*.001;frames=0;
  requestAnimationFrame(animate);
}

function getFocusedInteractable() {
  const actorPos = player.onBike ? player.bike.mesh.position : player.mesh.position;

  let best = null;
  let bestDist = Infinity;
  for (const item of world.interactables) {
    if (item.collected || item.carried) continue;
    const d = actorPos.distanceTo(item.position);
    if (d <= item.radius && d < bestDist) {
      best = item;
      bestDist = d;
    }
  }
  if (!best && !player.onBike && actorPos.distanceTo(player.bike.mesh.position)<=player.bike.radius) {
    return {type:'bicycle',prompt:'[E]  Ride bicycle',position:player.bike.mesh.position};
  }
  return best;
}

function toggleStargazing() {
  const d = player.mesh.position.distanceTo(new THREE.Vector3(72, getTerrainHeight(72, -58), -58));
  if (!player.isStargazing && d > 13) {
    ui.showToast('Climb to the Hilltop Overlook to stargaze!', true);
    return;
  }
  player.isStargazing = !player.isStargazing;
  document.getElementById('stargaze-reticle').classList.toggle('hidden', !player.isStargazing);
  if (player.isStargazing) {
    if (!state.isNightTime()) {
      state.setDateAndTime(state.year, state.month, state.day, 21.8);
    }
    player.camPitch = -0.65;
    ui.showToast('Drag mouse to align reticle with glowing green constellations!');
  }
}

function checkStargazeConstellations() {
  if (!player.isStargazing || !state.isNightTime()) return;
  const lookDir = new THREE.Vector3();
  camera.getWorldDirection(lookDir);

  for (const c of CONSTELLATIONS) {
    if (!state.observedConstellations.has(c.id) && lookDir.dot(c.dir) > 0.94) {
      state.observedConstellations.add(c.id);
      state.addInspiration(25, c.blueprint);
      ui.showToast(`Observed ${c.label}! (+25 Inspiration)`);

      if (state.questState === 'QS_Ch03_HilltopStargazing' && state.observedConstellations.size >= 2) {
        state.advanceQuest('QS_Ch04_ObservatoryGalaxySurvey');
        ui.showToast('Chapter 4 Unlocked: Enter the Astronomical Observatory Dome next door to survey Galaxies & Nebulae!');
      }
    }
  }
}

function findNearestDryLanding(x, z) {
  // Check Lake Dock pier (-46, 53) or Watchtower Pier (135, 174) or closest dry ground within 14m
  const pierD = Math.hypot(x + 46, z - 53);
  if (pierD < 12) return new THREE.Vector3(-46, getTerrainHeight(-46, 53) + 0.35, 53);
  const wtD = Math.hypot(x - 135, z - 175);
  if (wtD < 13) return new THREE.Vector3(135, getTerrainHeight(135, 168), 168);
  for (let r = 2.5; r <= 18; r += 2.0) {
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const sx = x + Math.cos(ang) * r;
      const sz = z + Math.sin(ang) * r;
      if (!world.isNavigableWater(sx, sz) && getTerrainHeight(sx, sz) > -0.25) {
        return new THREE.Vector3(sx, getTerrainHeight(sx, sz), sz);
      }
    }
  }
  return new THREE.Vector3(-46, getTerrainHeight(-46, 51), 51);
}

function handleInteract() {
  if(!player.onBike&&!player.onBoat&&player.mesh.position.distanceTo(train.engine.position)<9){drive();return;}
  if (player.onBoat && world.playableBoat) {
    // Allow inspecting Lake Signal Buoy or Watchtower Crate right from the boat!
    const boatPos = world.playableBoat.mesh.position;
    const waterObj = world.interactables.find((it) => !it.collected && (it.type === 'buoy' || it.type === 'watchtower_crate') && boatPos.distanceTo(it.position) <= it.radius + 1.5);
    if (waterObj) {
      if (waterObj.type === 'buoy') {
        waterObj.collected = true;
        waterObj.mesh.visible = false;
        state.addItem('SignalBuoyModule', 1);
        state.advanceQuest('QS_Ch03_HilltopStargazing');
        ui.showToast('Chapter 3 Unlocked: Buoy telemetry chip recovered! Head to Hilltop Overlook & press [T]!');
      } else {
        waterObj.collected = true;
        waterObj.mesh.visible = false;
        state.addItem('WatchtowerStruts', 1);
        state.advanceQuest('QS_Ch15_CanalRocketBookRace');
        ui.showToast('Chapter 15 Unlocked: Titanium Struts loaded! Track down Raju in Childhood Village!');
      }
      return;
    }
    player.onBoat = false;
    world.playableBoat.speed = 0;
    player.mesh.visible = !player.isFirstPerson;
    player.mesh.rotation.set(0, world.playableBoat.yaw, 0);
    const land = findNearestDryLanding(boatPos.x, boatPos.z);
    player.mesh.position.copy(land);
    player.rig.animateIdle(performance.now() * 0.001);
    ui.showToast('Disembarked Wooden Motorboat onto shore/pier.');
    return;
  }

  if (player.onBike) {
    player.bike.speed = 0;
    player.onBike = false;
    player.mesh.visible = !player.isFirstPerson;
    player.mesh.rotation.set(0, player.bike.yaw, 0);
    player.mesh.position.copy(player.bike.mesh.position).add(new THREE.Vector3(-.86, 0, 0));
    player.mesh.position.y = getTerrainHeight(player.mesh.position.x, player.mesh.position.z);
    player.rig.animateIdle(performance.now() * 0.001);
    ui.showToast('Dismounted bicycle.');
    return;
  }

  const target = getFocusedInteractable();
  if (!target) return;

  if(target.type==='cycles'){
    if(cycles.mount(player.mesh.position,Math.PI)){state.rodeBike=true;ui.showToast('Cycle borrowed · W to pedal, Space to brake');}
    else ui.showToast('Stand on the path with your hands free.');
    return;
  }
  if(target.type==='fleet'&&target.vehicle.type!=='bus'){
    if(motor.enter(target.vehicle))ui.showToast('Industrial transport · '+target.name);
    else ui.showToast('Park your bicycle and put down your load.');
    return;
  }
  if(target.type==='shuttle'||target.type==='fleet'){
    if(player.carriedItem){ui.showToast('Set down your load before boarding.');return;}
    const stop=districts.find(d=>d.id===(target.destination||'works')),z=stop.z+3.5;
    player.swimming=false;player.dive=0;player.verticalVel=0;player.grounded=true;
    player.camYaw=stop.yaw;player.camPitch=stop.pitch;
    player.mesh.position.set(stop.x,getTerrainHeight(stop.x,z),z);
    player.mesh.rotation.y=stop.yaw+Math.PI;
    if(world.visit)world.visit=stop;
    world.itinerary=null;
    ui.showToast('Crew shuttle · '+stop.name);
    return;
  }
  if(target.type==='survey'){
    ui.showToast(target.note);return;
  }
  if(target.type==='crop'){
    const now=performance.now()*.001;
    if(target.readyAt>now)return ui.showToast('Next harvest in '+Math.ceil(target.readyAt-now)+' s.');
    target.readyAt=now+75;
    state.addItem(target.name,1);ui.showToast('Gathered '+target.name.toLowerCase()+' · stored in inventory');return;
  }
  if (target.type === 'bicycle') {
    if(player.carriedItem) return ui.showToast('Drop the load first with F.');
    state.rodeBike=true;
    player.onBike = true;
    player.mesh.visible = !player.isFirstPerson; // Keep the boy VISIBLE sitting on the bicycle!
    ui.showToast('Riding Bicycle! [WASD] Pedal/Steer, [L] Dynamo Light, [V] Eye View, [E] Dismount');
  } else if (target.type === 'boat') {
    if(state.questState.startsWith('QS_Ch01')) return ui.showToast('Speak to Gopal on the pier first.');
    player.swimming=false;player.dive=0;
    player.onBoat = true;
    player.mesh.visible = !player.isFirstPerson; // Keep the boy VISIBLE steering the boat!
    ui.showToast('Sailing Wooden Motorboat! [WASD] Throttle/Rudder, [L] Bow Lamp, [V] Eye View, [E] Disembark');
  } else if (target.type === 'buoy') {
    target.collected = true;
    target.mesh.visible = false;
    state.addItem('SignalBuoyModule', 1);
    state.advanceQuest('QS_Ch03_HilltopStargazing');
    ui.showToast('Chapter 3 Unlocked: Buoy telemetry chip recovered!');
  } else if (target.type === 'watchtower_crate') {
    target.collected = true;
    target.mesh.visible = false;
    state.addItem('WatchtowerStruts', 1);
    state.advanceQuest('QS_Ch15_CanalRocketBookRace');
    ui.showToast('Chapter 15 Unlocked: Titanium Struts collected! Talk to Raju in the village!');
  } else if (target.type === 'observatory') {
    ui.openObservatoryUI();
  } else if (target.type === 'stargaze') {
    toggleStargazing();
  } else if (target.type === 'npc') {
    ui.openDialogue(target.role);
  } else if (target.type === 'citizen') {
    talkToCitizen(target.npcObj, state, ui.showToast);
  } else if (target.type === 'relay') {
    ui.openRadioRelayModal();
  } else if (target.type === 'bench') {
    if (target.id === 'electronics') ui.openElectronicsBench();
    if (target.id === 'welding') ui.openWeldingBay();
    if (target.id === 'fuel') ui.openFuelSynthesizer();
    if (target.id === 'assembly') ui.openAssemblyBench();
  } else if (target.type === 'crt') {
    ui.openCRTTerminal();
  } else if (target.type === 'rocket') {
    ui.openLaunchPanel();
  } else if (target.type === 'scavenge') {
    if (target.heavy) {
      handleCarryOrDrop();
      return;
    }
    if (target.isBook) {
      state.timedBookActive = false;
      state.addItem('RocketEngineBook', 1);
      state.advanceQuest('QS_Ch16_HarborCryoValves');
      ui.showToast('Chapter 16 Unlocked: Ride across the valley to the Old Steam Railway Cryo Depot!');
    } else {
      state.addItem(target.category, target.qty);
      ui.showToast(`Collected ${target.name} (+${target.qty})`);
    }
    target.collected = true;
    target.mesh.visible = false;
  }
}

function handleCarryOrDrop() {
  if (player.onBike) return;

  if (player.carriedItem) {
    const item = player.carriedItem;
    item.carried = false;
    player.carriedItem = null;
    const dropPos = item.mesh.position;
    dropPos.y = getTerrainHeight(dropPos.x, dropPos.z) + 0.45;

    if (item.category === 'BrokenWeldingMachine' && dropPos.distanceTo(world.labDropZone) < 10.5) {
      item.collected = true;
      item.mesh.visible = false;
      state.addItem('BrokenWeldingMachine', 1);
      state.advanceQuest('QS_Ch12_RestoreArcWelder');
      ui.showToast('Chapter 12 Unlocked: Welding Machine delivered! Repair it at the Welding Bay.');
    } else {
      ui.showToast(`Dropped ${item.name}.`);
    }
    return;
  }

  const target = getFocusedInteractable();
  if (target && target.type === 'scavenge') {
    target.carried = true;
    player.carriedItem = target;
    ui.showToast(`Hauling ${target.name}! Bring it to your Cottage Secret Lab and press [F].`);
  }
}

function updateAtmosphere(nowSec) {
  const h = state.timeOfDayHours;
  const sunAngle = ((h - 6) / 24) * Math.PI * 2;
  const sunY = Math.sin(sunAngle);
  const sunX = Math.cos(sunAngle);
  const dayFactor = THREE.MathUtils.smoothstep(sunY,-.16,.23);
  const sunsetFactor = THREE.MathUtils.clamp(1 - Math.abs(sunY) * 2.6, 0, 1);

  // Real Sun & Cratered Moon Positions (6km horizon distance)
  const sunVec = new THREE.Vector3(sunX * 5800, sunY * 5800, 2400);
  world.sunDisc.position.copy(sunVec);
  world.sunDisc.visible = sunY > -0.15;

  const moonVec = new THREE.Vector3(-sunX * 5800, -sunY * 5800, -2400);
  world.moonDisc.position.copy(moonVec);
  world.moonDisc.visible = -sunY > -0.15;

  // Tighten directional shadow frustum around protagonist for crisp contact shadows
  const lightSource = sunY >= 0 ? sunVec : moonVec;
  const focusPos = train.s.active?train.engine.position:player.onBike ? player.bike.mesh.position : player.mesh.position;
  const lightDir = lightSource.clone().normalize();
  world.sunMoonLight.position.copy(focusPos).addScaledVector(lightDir, world.stress?400:120);
  world.sunMoonLight.target.position.copy(focusPos);
  world.sunMoonLight.target.updateMatrixWorld();

  world.sunMoonLight.intensity = THREE.MathUtils.lerp(0.42, 3.2, dayFactor);
  world.sunMoonLight.color.lerpColors(
    new THREE.Color(0x88aae8),
    new THREE.Color(0xfff2d6).lerp(new THREE.Color(0xffa157), sunsetFactor),
    dayFactor
  );
  renderer.toneMappingExposure=THREE.MathUtils.damp(renderer.toneMappingExposure,THREE.MathUtils.clamp(1.36-dayFactor*.34+world.skyUniforms.rain.value*.09,.95,1.45),2,.016);
  world.hemiLight.intensity = THREE.MathUtils.lerp(0.32, 0.92, dayFactor);

  // Coastal Teal-and-Orange Sky & Humid Golden Volumetric Haze
  const nightTop = new THREE.Color(0x040712);
  const dayTop = new THREE.Color(0x1b5c7a);
  const nightHor = new THREE.Color(0x0a1326);
  const sunsetHor = new THREE.Color(0xf09b59);
  const dayHor = new THREE.Color(0x9ec8d9);

  world.skyUniforms.topColor.value.lerpColors(nightTop, dayTop, dayFactor);
  const targetHor = new THREE.Color().lerpColors(nightHor, dayHor, dayFactor).lerp(sunsetHor, sunsetFactor * 0.92);
  world.skyUniforms.horizonColor.value.copy(targetHor);
  world.skyUniforms.sunDir.value.copy(sunVec).normalize();
  world.skyUniforms.sunGlow.value = dayFactor;
  world.skyUniforms.uTime.value = nowSec;
  world.skyUniforms.cloudTint.value.lerpColors(new THREE.Color(0x2d3b54), new THREE.Color(0xffffff), Math.max(dayFactor, sunsetFactor * 0.7));

  scene.fog.color.lerpColors(new THREE.Color(0x050c18), new THREE.Color(0x344e58), dayFactor);
  scene.fog.density = THREE.MathUtils.lerp(0.000088, 0.000125, sunsetFactor); // Ultra-clear long-range visibility!
  world.cloudMat.color.lerpColors(new THREE.Color(0x1b2538), new THREE.Color(0xf6f8fc), Math.max(dayFactor, sunsetFactor * 0.7));

  const starOpacity = THREE.MathUtils.clamp(1 - dayFactor * 1.6, 0, 1);
  world.starMat.opacity = starOpacity;
  for (const m of world.constellationMarkers) {
    m.mesh.material.opacity = starOpacity;
  }

  const nightGlow = 1 - dayFactor * 0.85;
  for (const wm of world.windowMats) wm.emissiveIntensity = nightGlow * 0.8;
  for (const pl of world.lanternLights) pl.intensity = 1.5 + nightGlow * 10;

  // Animate Windmill Blades & Waterfall Shimmer
  if (world.windmillBlades) {
    world.windmillBlades.rotation.z = nowSec * 0.65;
  }
  for (let w = 0; w < world.waterfallMeshes.length; w++) {
    world.waterfallMeshes[w].material.opacity = 0.58 + Math.sin(nowSec * 6 + w) * 0.16;
  }

  // Animate Flocking Birds
  for (const b of world.birds) {
    const t = nowSec * b.speed + b.phase;
    const bx = b.centerX + Math.cos(t) * b.radius;
    const bz = b.centerZ + Math.sin(t) * b.radius;
    const by = b.alt + Math.sin(t * 2.2) * 1.4;
    b.group.position.set(bx, by, bz);
    b.group.rotation.y = -t;
    const flap = Math.sin(nowSec * 10 + b.phase) * 0.45;
    b.wingL.rotation.z = flap;
    b.wingR.rotation.z = -flap;
  }
}

function updatePhysicsAndMovement(dt, nowSec) {
  train.focus.copy(player.mesh.position);
  train.update(dt,nowSec,keys,ui.isModalOpen());
  if(!ui.isModalOpen()){
    motor.update(player.mesh.position,dt);
    if(player.truck)motor.drive(keys,dt);
  }
  if(player.truck)return;
  if(train.s.active)return;
  // Step Cannon-ES Rigid-Body World
  physWorld.step(1 / 60, dt, 3);
  for (const pp of world.physicsProps) {
    pp.mesh.position.copy(pp.body.position);
    pp.mesh.quaternion.copy(pp.body.quaternion);
  }

  if (ui.isModalOpen()) return;

  if (player.onBike) {
    const throttle = (keys['w'] ? 1 : 0) - (keys['s'] ? 1 : 0);
    const steer = (keys['a'] ? 1 : 0) - (keys['d'] ? 1 : 0);
    const bike = player.bike;

    // Real slope physics: compute terrain pitch ahead of the bike
    const curY = getTerrainHeight(bike.mesh.position.x, bike.mesh.position.z);
    const aheadX = bike.mesh.position.x + Math.sin(bike.yaw) * 1.0;
    const aheadZ = bike.mesh.position.z + Math.cos(bike.yaw) * 1.0;
    const slope = getTerrainHeight(aheadX, aheadZ) - curY;

    const slopeAccel = -slope * 18.0; // Uphill slows down, downhill accelerates!
    if (throttle !== 0) {
      bike.speed = THREE.MathUtils.clamp(bike.speed + (throttle * 18.5 + slopeAccel) * dt, -6, 19);
    } else {
      bike.speed = THREE.MathUtils.clamp(bike.speed * Math.pow(0.45, dt) + slopeAccel * dt, -6, 19);
    }
    if(keys[' '])bike.speed=Math.sign(bike.speed)*Math.max(0,Math.abs(bike.speed)-dt*36);
    if (Math.abs(bike.speed) > 0.25) {
      bike.yaw += steer * 2.1 * dt * Math.sign(bike.speed);
    }
    bike.lean = THREE.MathUtils.lerp(bike.lean, steer * 0.26 * Math.min(1, Math.abs(bike.speed) / 8), dt * 6);
    const old=bike.mesh.position.clone();
    const blocked=sweep(bike.mesh.position,Math.sin(bike.yaw)*bike.speed*dt,Math.cos(bike.yaw)*bike.speed*dt,
      {grounded:true},getTerrainHeight,(p,r)=>resolveSolidCollisions(p,r,world),.65);
    if(waterway(bike.mesh.position.x,bike.mesh.position.z)&&bike.mesh.position.y<-.72){
      bike.mesh.position.copy(old);bike.speed=0;
    }
    if(blocked||bike.mesh.position.distanceTo(old)<Math.abs(bike.speed)*dt*.27)bike.speed*=-.15;
    bike.mesh.position.y=getTerrainHeight(bike.mesh.position.x,bike.mesh.position.z);
    bike.mesh.rotation.set(-Math.atan(slope), bike.yaw, bike.lean,'YXZ');
    bike.frontWheel.rotation.x += bike.speed * dt * 2.4;
    bike.rearWheel.rotation.x += bike.speed * dt * 2.4;
    bike.pedalCycle += bike.speed * dt * 2.2;
    bike.crankGroup.rotation.x = bike.pedalCycle;

    // Position the boy directly on the bicycle saddle & animate pedaling + handlebar grip!
    player.mesh.visible = !player.isFirstPerson;
    player.mesh.quaternion.copy(bike.mesh.quaternion);
    const saddleOffset = new THREE.Vector3(0, 0.22, -0.15).applyQuaternion(bike.mesh.quaternion);
    player.mesh.position.copy(bike.mesh.position).add(saddleOffset);
    player.rig.animateBikeRide(bike.pedalCycle, steer);

    bike.physBody.position.set(bike.mesh.position.x, bike.mesh.position.y + 0.5, bike.mesh.position.z);
    bike.physBody.velocity.set(Math.sin(bike.yaw) * bike.speed, 0, Math.cos(bike.yaw) * bike.speed);
    return;
  }

  if (player.onBoat && world.playableBoat) {
    const boat = world.playableBoat;
    const throttle = (keys['w'] ? 1 : 0) - (keys['s'] ? 1 : 0);
    const steer = (keys['a'] ? 1 : 0) - (keys['d'] ? 1 : 0);

    if (throttle !== 0) {
      boat.speed = THREE.MathUtils.clamp(boat.speed + throttle * 11.5 * dt, -5.0, 16.5);
    } else {
      boat.speed = THREE.MathUtils.clamp(boat.speed * Math.pow(0.40, dt), -5.0, 16.5);
    }
    boat.yaw += steer * (Math.abs(boat.speed) > 0.4 ? 1.55 : 0.85) * dt * (boat.speed >= -0.2 ? 1 : -1);

    const stepX = Math.sin(boat.yaw) * boat.speed * dt;
    const stepZ = Math.cos(boat.yaw) * boat.speed * dt;
    const curX = boat.mesh.position.x;
    const curZ = boat.mesh.position.z;
    if (world.isNavigableWater(curX + stepX, curZ + stepZ)) {
      boat.mesh.position.x += stepX;
      boat.mesh.position.z += stepZ;
    } else if (world.isNavigableWater(curX + stepX, curZ)) {
      boat.mesh.position.x += stepX;
      boat.speed *= 0.65;
    } else if (world.isNavigableWater(curX, curZ + stepZ)) {
      boat.mesh.position.z += stepZ;
      boat.speed *= 0.65;
    } else {
      boat.speed *= -0.2;
    }

    const waveBob = Math.sin(nowSec * 2.8 + boat.mesh.position.x * 0.15) * 0.06;
    boat.mesh.position.y = -0.45 + waveBob;
    boat.mesh.rotation.set(
      -throttle * 0.045 + Math.cos(nowSec * 2.2) * 0.02,
      boat.yaw,
      steer * 0.12 * Math.min(1, Math.abs(boat.speed) / 8)
    );
    boat.propeller.rotation.z += (boat.speed * 4.5 + 1.5) * dt;

    // Keep protagonist visible seated on boat stern bench steering outboard!
    player.mesh.visible = !player.isFirstPerson;
    player.mesh.quaternion.copy(boat.mesh.quaternion);
    const seatOffset = new THREE.Vector3(0, 0.05, -0.95).applyQuaternion(boat.mesh.quaternion);
    player.mesh.position.copy(boat.mesh.position).add(seatOffset);
    player.rig.animateBoatRide(nowSec, throttle, steer);
    return;
  }

  if (player.isStargazing) {
    checkStargazeConstellations();
    player.rig.animateIdle(nowSec);
    return;
  }

  const pos=player.mesh.position;
  const waterDepth=(x,z)=>waterway(x,z)?-.5-field.sample(x,z):0;
  const inWater=waterDepth(pos.x,pos.z)>(player.swimming?.61:1.02);
  if(inWater&&(player.swimming||pos.y< -1.12)&&!player.carriedItem){
    player.swimming=true;player.verticalVel=0;player.grounded=false;
    const dx=Number(!!keys.d)-Number(!!keys.a),dz=Number(!!keys.w)-Number(!!keys.s);
    const moving=dx||dz;
    if(moving){
      const speed=keys.shift?2.56:1.62;
      // Camera right and forward in the XZ plane
      const dir=new THREE.Vector3(Math.cos(player.camYaw)*dx-Math.sin(player.camYaw)*dz,0,-Math.sin(player.camYaw)*dx-Math.cos(player.camYaw)*dz).normalize();
      const angle=Math.atan2(dir.x,dir.z)-player.mesh.rotation.y;
      player.mesh.rotation.y+=Math.atan2(Math.sin(angle),Math.cos(angle))*(1-Math.exp(-dt*9));
      const old=pos.clone();pos.addScaledVector(dir,dt*speed);
      pos.x=THREE.MathUtils.clamp(pos.x,-49998,49998);
      pos.z=THREE.MathUtils.clamp(pos.z,-49998,49998);
      resolveSolidCollisions(pos,.36,world);
      if(Math.abs(pos.x+46)<2.03&&pos.z>30.65&&pos.z<58.36)pos.copy(old);
    }
    const depth=waterDepth(pos.x,pos.z);
    player.dive=THREE.MathUtils.clamp((player.dive||0)+dt*1.86*((keys.c?1:0)-(keys[' ']?1:0)),0,Math.max(0,depth-.95));
    pos.y=-1.58-player.dive+.047*Math.sin(nowSec*3.1);
    if(depth<.63){
      player.swimming=false;player.dive=0;player.grounded=true;
      pos.y=getTerrainHeight(pos.x,pos.z);
    }
    player.stroke=(player.stroke||0)+dt*(moving?4.48:1.67);
    player.rig.animateSwim(player.stroke);
    player.physBody.position.set(pos.x,pos.y+.89,pos.z);
    return;
  }
  player.swimming=false;player.dive=0;
  const fwd = (keys['w'] ? 1 : 0) - (keys['s'] ? 1 : 0);
  const right = (keys['d'] ? 1 : 0) - (keys['a'] ? 1 : 0);

  const sprinting = keys['shift'] && !player.carriedItem && player.stamina > 5 && (fwd !== 0 || right !== 0);
  player.stamina = sprinting
    ? Math.max(0, player.stamina - 22 * dt)
    : Math.min(100, player.stamina + 16 * dt);

  let moveSpeed = sprinting ? 5.85 : 2.24;
  if (player.carriedItem && player.carriedItem.heavy) moveSpeed *= 0.62;

  if (fwd !== 0 || right !== 0) {
    const camDir = new THREE.Vector3(-Math.sin(player.camYaw), 0, -Math.cos(player.camYaw));
    const camRight = new THREE.Vector3(Math.cos(player.camYaw), 0, -Math.sin(player.camYaw));
    const moveVec = new THREE.Vector3()
      .addScaledVector(camDir, fwd)
      .addScaledVector(camRight, right)
      .normalize();

    const before=player.mesh.position.clone();
    sweep(player.mesh.position,moveVec.x*moveSpeed*dt,moveVec.z*moveSpeed*dt,player,getTerrainHeight,(p,r)=>resolveSolidCollisions(p,r,world));
    if(player.carriedItem&&waterDepth(pos.x,pos.z)>1&&getTerrainHeight(pos.x,pos.z)<-.65){pos.copy(before);player.grounded=true;}
    const delta=Math.atan2(moveVec.x,moveVec.z)-player.mesh.rotation.y;
    player.mesh.rotation.y+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*15));
    player.walkCycle+=before.distanceTo(player.mesh.position)*(sprinting?2.13:3.98);
    if (!player.grounded) {
      player.rig.animateJump(player.verticalVel);
    } else if (player.carriedItem) {
      player.rig.animateCarry(player.walkCycle, true);
    } else {
      player.rig.animateWalk(player.walkCycle, sprinting ? 1.18 : 0.85);
    }
    player.physBody.velocity.set(moveVec.x * moveSpeed, 0, moveVec.z * moveSpeed);
  } else {
    if (!player.grounded) {
      player.rig.animateJump(player.verticalVel);
    } else if (player.carriedItem) {
      player.rig.animateCarry(player.walkCycle, false);
    } else {
      player.rig.animateIdle(nowSec);
    }
    player.physBody.velocity.set(0, 0, 0);
  }

  // Solid obstacle collisions for Player (buildings, porches, tree trunks, poles, containers, benches)
  resolveSolidCollisions(player.mesh.position, .36, world);

  const groundY = getTerrainHeight(player.mesh.position.x, player.mesh.position.z);
  if (!player.grounded) {
    player.verticalVel -= 19.6 * dt;
    player.mesh.position.y += player.verticalVel * dt;
    if (player.mesh.position.y <= groundY) {
      player.mesh.position.y = groundY;
      player.verticalVel = 0;
      player.grounded = true;
    }
  } else {
    player.mesh.position.y = groundY;
  }

  player.physBody.position.set(player.mesh.position.x, player.mesh.position.y + 0.9, player.mesh.position.z);

  if (player.carriedItem) {
    const forward = new THREE.Vector3(Math.sin(player.mesh.rotation.y), 0, Math.cos(player.mesh.rotation.y));
    player.carriedItem.mesh.position.copy(player.mesh.position).addScaledVector(forward, 1.15);
    player.carriedItem.mesh.position.y += 1.05;
  }
}

function updateCamera(dt=.016) {
  const pan=Number(!!keys.arrowleft)-Number(!!keys.arrowright);
  const tilt=Number(!!keys.arrowdown)-Number(!!keys.arrowup);
  if(pan||tilt){
    lastLook=performance.now();player.camYaw+=pan*1.64*dt;
    player.camPitch=THREE.MathUtils.clamp(player.camPitch+tilt*1.28*dt,-1.569,1.569);
  }
  if(skyView){
    if(spinning)player.camYaw+=dt*.53;
    const base=train.s.active?train.engine.position:player.mesh.position;
    camera.position.copy(base);camera.position.y+=player.truck?3.97:train.s.active?5:player.swimming?1.47:1.62;
    player.mesh.visible=false;
    camera.rotation.set(-player.camPitch,player.camYaw,0,'YXZ');
    camera.fov=THREE.MathUtils.damp(camera.fov,84,6,dt);camera.updateProjectionMatrix();return;
  }
  if(!train.s.active&&rocket.cameraMode==='normal')player.mesh.visible=!player.truck&&!player.isFirstPerson&&!player.isStargazing&&player.camPitch>=-.56;
  if(train.s.active){trainYaw+=pan*dt*1.54;trainPitch=THREE.MathUtils.clamp(trainPitch+tilt*dt,-.24,.63);}
  if(spinning){
    if(train.s.active)trainYaw+=dt*.53;else player.camYaw+=dt*.53;
  }
  if(train.s.active){train.view(camera,performance.now()*.001,trainYaw,trainPitch);return;}
  const vehicle=player.truck||(player.onBike?player.bike:player.onBoat?world.playableBoat:null);
  if (vehicle && !skyView && !spinning && !isPointerDragging && performance.now()-lastLook>1250 && !player.isStargazing) {
    const diff=vehicle.yaw + Math.PI - player.camYaw;
    player.camYaw += Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*5));
    player.camPitch=THREE.MathUtils.damp(player.camPitch,player.isFirstPerson?.025:player.truck?.193:.115,4,dt);
  }
  const fov=(player.truck?59:49)+(vehicle?Math.min(9,Math.abs(vehicle.speed)*.5):0);
  camera.fov=THREE.MathUtils.damp(camera.fov,fov,4,dt);
  camera.updateProjectionMatrix();
  if (rocket.cameraMode === 'rocketFollow') {
    const rPos = rocket.group.position;
    camera.position.set(rPos.x + 16, rPos.y + 4, rPos.z + 18);
    camera.lookAt(rPos.x, rPos.y + 3, rPos.z);
    return;
  }
  if (rocket.cameraMode === 'silhouette') {
    camera.position.copy(world.silhouetteCamPos);
    camera.lookAt(rocket.group.position);
    return;
  }
  if (rocket.cameraMode === 'crt') {
    camera.position.copy(world.cottageCamPos);
    camera.lookAt(world.cottageCrtLookAt);
    return;
  }

  if (player.isStargazing) {
    const eye = player.mesh.position.clone().add(new THREE.Vector3(0, 1.65, 0));
    camera.position.copy(eye);
    const lookTarget = eye.clone().add(new THREE.Vector3(
      -Math.sin(player.camYaw) * Math.cos(player.camPitch) * 20,
      -Math.sin(player.camPitch) * 20,
      -Math.cos(player.camYaw) * Math.cos(player.camPitch) * 20
    ));
    camera.lookAt(lookTarget);
    return;
  }

  if(player.truck&&(player.isFirstPerson||player.camPitch<-.56)){
    const v=player.truck;
    camera.position.set(0,.14+(v.type==='box'?3.61:2.83),2.35).applyQuaternion(v.mesh.quaternion).add(v.mesh.position);
    camera.rotation.set(-player.camPitch,player.camYaw,0,'YXZ');return;
  }
  // Real-Life First-Person Eyes View ([V])
  if (player.isFirstPerson||player.camPitch<-.56) {
    const basePos = (player.onBoat && world.playableBoat) ? world.playableBoat.mesh.position : (player.onBike ? player.bike.mesh.position : player.mesh.position);
    const bob = !player.onBike && !player.onBoat && (keys['w'] || keys['s'] || keys['a'] || keys['d'])
      ? Math.sin(player.walkCycle * 2) * 0.035
      : 0;
    const eyeHeight = player.swimming?1.31:player.onBoat ? 1.45 : (player.onBike ? 1.48 : 1.56 + bob);
    const eye = new THREE.Vector3(basePos.x, basePos.y + eyeHeight, basePos.z);
    camera.position.copy(eye);
    const lookTarget = eye.clone().add(new THREE.Vector3(
      -Math.sin(player.camYaw) * Math.cos(player.camPitch) * 25,
      -Math.sin(player.camPitch) * 25,
      -Math.cos(player.camYaw) * Math.cos(player.camPitch) * 25
    ));
    camera.lookAt(lookTarget);
    return;
  }

  const target = ((player.onBoat && world.playableBoat) ? world.playableBoat.mesh : (player.onBike ? player.bike.mesh : player.mesh))
    .position
    .clone()
    .add(new THREE.Vector3(0,player.truck?2.57:player.swimming?.94:1.55,0));
  let dist = player.truck?11.85:player.swimming?2.65:player.onBoat ? 7.4 : (player.onBike ? 5.1 : 4.32);
  // Sweep the full camera boom against rotated buildings and terrain.
  for(let d=.35;d<dist;d+=.18){
    const probe = new THREE.Vector3(target.x+Math.sin(player.camYaw)*Math.cos(player.camPitch)*d,target.y+Math.sin(player.camPitch)*d,target.z+Math.cos(player.camYaw)*Math.cos(player.camPitch)*d);
    if(probe.y<field.sample(probe.x,probe.z)+.12){dist=Math.max(.32,d-.18);break;}
    const original=probe.clone();
    resolveSolidCollisions(probe,.12,world,player.truck?.c);
    if (probe.distanceToSquared(original)>.00001) { dist=Math.max(.32,d-.18); break; }
  }
  camera.position.set(
    target.x + Math.sin(player.camYaw) * Math.cos(player.camPitch) * dist,
    target.y + Math.sin(player.camPitch) * dist + 0.22,
    target.z + Math.cos(player.camYaw) * Math.cos(player.camPitch) * dist
  );
  if(!player.truck&&!player.onBike&&!player.onBoat&&(keys.w||keys.s||keys.a||keys.d))camera.position.y+=Math.sin(2*player.walkCycle)*.017;
    const floor=player.swimming?field.sample:getTerrainHeight;
  camera.position.y=Math.max(camera.position.y,floor(camera.position.x,camera.position.z)+.24);
  if(player.swimming&&player.dive>.47)camera.position.y=Math.max(field.sample(camera.position.x,camera.position.z)+.25,Math.min(-.61,camera.position.y));
  camera.lookAt(target);
}

let lastTime = performance.now();
// Some embedded views deliver very sparse animation callbacks while visible.
// Use one bounded fallback loop only during a stall. Never advance hidden tabs.
let lastPaint=0, fallback=false;
function animate() {
  requestAnimationFrame(animate);
  const now=performance.now();
  // One isolated callback should not stop the timer for another 180 ms.
  if(now-lastPaint<100)fallback=false;
  lastPaint=now;
  if(!fallback)tickFrame(now);
}
setInterval(()=>{
  if(!gameStarted||document.hidden||settings.open||radio.open)return;
  const now=performance.now();
  if((fallback||now-lastPaint>180)&&now-lastTime>=27){
    fallback=true;
    tickFrame(now);
  }
},33);
function tickFrame(now) {
  const dt = THREE.MathUtils.clamp((now-lastTime)*.001,0,.05);
  const nowSec = now * 0.001;
  lastTime = now;

  if (settings.open || radio.open || document.hidden) return;
  if (gameStarted) {
    state.tick(dt);
    updateAtmosphere(nowSec);
    weather(dt,camera,world.skyUniforms.sunGlow.value);
    if (world.buoyMesh) world.buoyMesh.position.y = -0.45 + Math.sin(nowSec * 2.5) * 0.09;
    if (world.windmillBlades) world.windmillBlades.rotation.z += dt * 0.55;
    updatePhysicsAndMovement(dt, nowSec);
    updateNPCsAndCollisions(dt, nowSec, world, player, state, ui.showToast);
    if(!train.s.active&&!player.onBoat&&!player.truck){
      const p=player.onBike?player.bike.mesh.position:player.mesh.position;
      resolveSolidCollisions(p,player.onBike?.65:.36,world);
      if(!player.swimming&&(player.grounded||player.onBike))p.y=getTerrainHeight(p.x,p.z);
    }
    sound(dt,nowSec,player,world,state,keys,ui.isModalOpen());
    rocket.update(dt);
    updateCamera(dt);
    if(train.s.active){draw(nowSec);return;}
    if(!hudHidden&&now-lastHud>=50){ui.updateHud();lastHud=now;}

    const focused = player.mesh.position.distanceTo(train.engine.position)<9&&!player.onBike&&!ui.isModalOpen()?{prompt:'[E]  Drive locomotive'}:!ui.isModalOpen() && !player.onBike && !player.onBoat ? getFocusedInteractable() : null;
    const promptEl = document.getElementById('hud-prompt');
    if(player.truck){
      promptEl.textContent=player.truck.name+'   ·   '+Math.round(Math.abs(player.truck.speed)*3.6)+' km/h   ·   WASD drive   Space brake   L lights   V view   E exit';
      promptEl.classList.remove('hidden');
    }else if (player.onBoat && world.playableBoat) {
      const boatPos = world.playableBoat.mesh.position;
      const waterObj = world.interactables.find((it) => !it.collected && (it.type === 'buoy' || it.type === 'watchtower_crate') && boatPos.distanceTo(it.position) <= it.radius + 1.5);
      promptEl.textContent = waterObj ? waterObj.prompt : '[E] Disembark Boat | [WASD] Sail | [L] Bow Lamp | [V] Eyes View';
      promptEl.classList.remove('hidden');
    } else if (player.onBike) {
      promptEl.textContent = Math.round(Math.abs(player.bike.speed)*3.6)+' km/h   ·   WASD pedal   Space brake   L light   E dismount   M map';
      promptEl.classList.remove('hidden');
    } else if(player.swimming){
      promptEl.textContent='Swim  ·  C dive  /  Space surface  /  V view  ·  '+player.dive.toFixed(1)+' m';
      promptEl.classList.remove('hidden');
    } else if (focused) {
      promptEl.textContent = focused.prompt;
      promptEl.classList.remove('hidden');
    } else {
      promptEl.classList.add('hidden');
    }

    document.getElementById('hud-carry').classList.toggle('hidden', !player.carriedItem);
  }
  draw(nowSec);
}
