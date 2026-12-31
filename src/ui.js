import { ITEM_LABELS, QUEST_DESCRIPTIONS, CHAPTER_INFO } from './state.js';
import {paintLines} from './trails.js';
import { LANDMARKS, getTerrainHeight } from './world.js';

export function createUI(state, world, player, rocket) {
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalContent = document.getElementById('modal-content');
  const hudEl = document.getElementById('hud');
  const toastFeed = document.getElementById('toast-feed');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

  let activeInterval = null;
  let crtCanvasCtx = null;

  // Real-time Fuel Synthesizer Simulation state
  const fuelSim = {
    active: false,
    voltage: 12.0,
    coolant: 0.55,
    vent: 0.0,
    tempK: 295,
    pressureKPa: 101.3,
    moles: 0,
    o2Ratio: 0.02,
    liters: 0,
    ruptured: false,
  };

  function showToast(text, warn = false) {
    const el = document.createElement('div');
    el.className = `toast ${warn ? 'warn' : ''}`;
    el.textContent = text;
    toastFeed.appendChild(el);
    setTimeout(() => el.remove(), 4800);
  }

  function closeModal() {
    if (activeInterval) {
      clearInterval(activeInterval);
      activeInterval = null;
    }
    crtCanvasCtx = null;
    modalBackdrop.classList.add('hidden');
    modalContent.innerHTML = '';
  }

  function openModal(html) {
    closeModal();
    modalContent.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
    if (document.pointerLockElement) document.exitPointerLock();
  }

  let previousInventory;
  function updateHud() {
    document.getElementById('hud-datetime').textContent = state.getFormattedDateTime();
    document.getElementById('hud-quest').textContent = state.questState.startsWith('QS_Ch01') ? (state.rodeBike?'Meet Gopal on the lake pier. Dismount with E to talk.':'Ride your bicycle to meet Gopal at the lake pier.') : (QUEST_DESCRIPTIONS[state.questState] || '').replace(/^Ch.*?: /,'');
    const ch = CHAPTER_INFO[state.questState];
    document.getElementById('hud-location').textContent = ch ? ch.title.toUpperCase() : 'VILLAGE OF CHILDHOOD';
    if(world.visit){
      document.getElementById('hud-location').textContent='FREE EXPLORE   /   '+world.visit.name.toUpperCase();
      document.getElementById('hud-quest').textContent='M  ·  Travel      /      V  ·  First person      /      H  ·  Hide HUD';
    }
    document.getElementById('hud-inspiration').textContent = `INSPIRATION: ${state.inspirationPoints}`;
    document.getElementById('stamina-fill').style.width = `${Math.round(player.stamina)}%`;

    const timerEl = document.getElementById('hud-timer');
    if (state.timedBookActive) {
      timerEl.classList.remove('hidden');
      const mins = Math.floor(state.timedBookRemaining / 60);
      const secs = Math.floor(state.timedBookRemaining % 60);
      timerEl.textContent = `BOOK SALE COUNTDOWN: ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    } else {
      timerEl.classList.add('hidden');
    }

    const invBar = document.getElementById('hud-inventory-bar');
    const entries = Object.entries(state.inventory).filter(([, v]) => v > 0);
    const inventoryMarkup = entries
      .map(([k, v]) => `<div class="inv-tag">${ITEM_LABELS[k] || k}: ${v}</div>`)
      .join('');

    if(inventoryMarkup!==previousInventory){invBar.innerHTML=inventoryMarkup;previousInventory=inventoryMarkup;}
    const flightBar = document.getElementById('hud-flight-telemetry');
    if (rocket.phase === 'AtmosphericAscent' || rocket.phase === 'MaxQCoast') {
      flightBar.classList.remove('hidden');
      document.getElementById('telemetry-line').textContent =
        `ALT: ${rocket.altitudeMeters.toFixed(0)} m | VEL: ${rocket.velocityY.toFixed(1)} m/s | H2: ${rocket.propellantKg.toFixed(1)} kg | Q: ${rocket.dynamicPressureKPa.toFixed(2)} kPa`;
    } else {
      flightBar.classList.add('hidden');
    }

    const target=getQuestObjectiveCoords();
    if(world.visit){document.getElementById('bearing').style.display='none';drawMinimap();return;}
    const dx=target.x-player.mesh.position.x,dz=target.z-player.mesh.position.z;
    const angle=player.camYaw-Math.atan2(-dx,-dz);
    const el=document.getElementById('bearing');
    if(!el.firstChild) el.innerHTML='<b>↑</b><span></span>';
    el.firstChild.style.transform='rotate('+angle+'rad)';
    el.lastChild.textContent=Math.round(Math.hypot(dx,dz))+' m';
    drawMinimap();
  }

  function getQuestObjectiveCoords() {
    switch (state.questState) {
      case 'QS_Ch01_LakefrontBicycle': return state.rodeBike ? { x: -46, z: 48 } : player.bike.mesh.position;
      case 'QS_Ch02_BoatLakeBuoy': return player.onBoat ? { x: -68, z: 78 } : world.playableBoat.mesh.position;
      case 'QS_Ch03_HilltopStargazing': return { x: 72, z: -58 };
      case 'QS_Ch04_ObservatoryGalaxySurvey': return { x: 92, z: -68 };
      case 'QS_Ch05_VillageScavenging': return { x: -5.5, z: 14 };
      case 'QS_Ch06_ElectricianGarage': return { x: -7.5, z: 11.5 };
      case 'QS_Ch07_SchoolSpaceLecture': return { x: 7.6, z: 21.5 };
      case 'QS_Ch08_CityLibraryCapacitors': return { x: -408, z: -322 };
      case 'QS_Ch09_CottageCRTCalibration': return { x: 6.2, z: -24.5 };
      case 'QS_Ch10_SolderImagingGadget': return { x: 2.4, z: -15.2 };
      case 'QS_Ch11_KamarshalaWelderHaul': return { x: -33.5, z: -14.5 };
      case 'QS_Ch12_RestoreArcWelder':
      case 'QS_Ch13_AirframeSeamWelding': return { x: 2.4, z: -12.0 };
      case 'QS_Ch14_RiverBoatWatchtower': return { x: 135, z: 173.5 };
      case 'QS_Ch15_CanalRocketBookRace': return state.timedBookActive ? { x: 45, z: 36 } : { x: -3.5, z: 18 };
      case 'QS_Ch16_HarborCryoValves': return { x: -548, z: 412 };
      case 'QS_Ch17_WindmillGearboxHelp': return { x: 464, z: 322 };
      case 'QS_Ch18_AlpineRadioRelay': return { x: -355, z: -765 };
      case 'QS_Ch19_BridgeStrangerMystery': return { x: 2.5, z: 165 };
      case 'QS_Ch20_HydrogenFuelSynthesis': return { x: 9.6, z: -12.0 };
      case 'QS_Ch21_FourStageRocketAssembly': return { x: 9.6, z: -15.2 };
      default: return { x: 18, z: -34 };
    }
  }

  function drawMinimap() {
    if (!minimapCtx) return;
    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 1.15;

    const actor = player.onBoat ? world.playableBoat.mesh : (player.onBike ? player.bike.mesh : player.mesh);
    const px = actor.position.x;
    const pz = actor.position.z;

    minimapCtx.clearRect(0, 0, w, h);
    minimapCtx.fillStyle = '#1b221a';
    minimapCtx.fillRect(0, 0, w, h);

    minimapCtx.save();
    minimapCtx.translate(cx, cy);
    minimapCtx.rotate(player.camYaw);

    const toMap = (wx, wz) => [(wx - px) * scale, (wz - pz) * scale];

    const patch=(x,z,w,d,color)=>{
      minimapCtx.fillStyle=color;
      minimapCtx.fillRect((x-px)*scale,(z-pz)*scale,w*scale,d*scale);
    };
    if(pz<-48000){
      const edge=-48628-Math.min(1,Math.abs(px)/440)*32*Math.sin(px*.007);
      patch(px-165,edge-2100,330,2100,'#245469');
      patch(px-165,edge,330,45,'#897965');
      patch(-35,-48555,80,90,'#615e56');patch(-76,-48555,39,46,'#78858a');
      patch(10,-48465,8,178,'#88847b');patch(-25,-48516,12,12,'#312d28');
      patch(-7,-48517,14,14,'#eae3cc');
    }
    if(Math.abs(pz+205)<172&&Math.abs(px-260)<172){
      patch(216,-193,88,28,'#5d5b55');patch(213,-230,94,39,'#854934');
      for(const x of [218,266])patch(x,-166,36,1.4,'#c49677');
    }
    if(Math.abs(pz-600)<270&&Math.abs(px-620)<260){
      for(let i=0;i<20;i++)patch(474+60*(i%5),474+62*Math.floor(i/5),52,54,i%2?'#606839':'#847339');
    }
    patch(-591,397,62,5.6,'#ad9273');patch(-635,404,136,2,'#d6d0c4');

    paintLines(minimapCtx,px,pz,scale,170);
    // Dirt Roads & Country Trails
    minimapCtx.strokeStyle = '#6b5a45';
    minimapCtx.lineWidth = 8;
    minimapCtx.beginPath();
    let [r1x, r1z] = toMap(0, -45);
    let [r2x, r2z] = toMap(0, 195);
    minimapCtx.moveTo(r1x, r1z);
    minimapCtx.lineTo(r2x, r2z);
    [r1x, r1z] = toMap(-50, 8);
    [r2x, r2z] = toMap(56, 8);
    minimapCtx.moveTo(r1x, r1z);
    minimapCtx.lineTo(r2x, r2z);
    minimapCtx.stroke();

    // River Channel & Glacial Lake
    minimapCtx.fillStyle = '#255c78';
    const [lkx, lkz] = toMap(-52, 68);
    minimapCtx.beginPath();
    minimapCtx.ellipse(lkx, lkz, 38 * scale, 28 * scale, 0, 0, Math.PI * 2);
    minimapCtx.fill();

    minimapCtx.strokeStyle = '#255c78';
    minimapCtx.lineWidth = 28 * scale;
    minimapCtx.beginPath();
    const [rv1x, rv1z] = toMap(-650, 165);
    const [rv2x, rv2z] = toMap(650, 165);
    minimapCtx.moveTo(rv1x, rv1z);
    minimapCtx.lineTo(rv2x, rv2z);
    minimapCtx.stroke();

    // Steel River Bridge Deck
    minimapCtx.strokeStyle = '#5c4b39';
    minimapCtx.lineWidth = 10 * scale;
    minimapCtx.beginPath();
    const [b1x, b1z] = toMap(0, 136);
    const [b2x, b2z] = toMap(0, 194);
    minimapCtx.moveTo(b1x, b1z);
    minimapCtx.lineTo(b2x, b2z);
    minimapCtx.stroke();

    // Building footprints
    minimapCtx.fillStyle = '#8b7b66';
    for (const b of world.buildingFootprints) {
      const [bx, bz] = toMap(b.x, b.z);
      minimapCtx.fillRect(bx - (b.w * scale) / 2, bz - (b.d * scale) / 2, b.w * scale, b.d * scale);
    }

    // Quest NPCs & Scavenge blips
    for (const it of world.interactables) {
      if (it.collected || it.carried) continue;
      if (it.type === 'npc') {
        const [ix, iz] = toMap(it.position.x, it.position.z);
        minimapCtx.fillStyle = '#7bd4ff';
        minimapCtx.beginPath();
        minimapCtx.arc(ix, iz, 3, 0, Math.PI * 2);
        minimapCtx.fill();
      } else if (it.type === 'scavenge') {
        const [ix, iz] = toMap(it.position.x, it.position.z);
        minimapCtx.fillStyle = '#ffd56b';
        minimapCtx.fillRect(ix - 2, iz - 2, 4, 4);
      }
    }

    // Active Quest Objective Beacon
    const visit=world.visit;
    const obj=visit?.id==='mill'?{x:269,z:-164}:
      visit?.id==='coast'||visit?.id==='apron'?{x:6,z:-48462}:visit||getQuestObjectiveCoords();
    const [ox, oz] = toMap(obj.x, obj.z);
    const dist = Math.hypot(ox, oz);
    const maxR = cx - 10;
    const bx = dist > maxR ? (ox / dist) * maxR : ox;
    const bz = dist > maxR ? (oz / dist) * maxR : oz;
    minimapCtx.fillStyle = '#ffbf3f';
    minimapCtx.beginPath();
    minimapCtx.arc(bx, bz, 5.2, 0, Math.PI * 2);
    minimapCtx.fill();
    minimapCtx.strokeStyle = '#111';
    minimapCtx.lineWidth = 1.5;
    minimapCtx.stroke();

    minimapCtx.restore();

    // Center Player Arrow
    minimapCtx.fillStyle = '#6eff9c';
    minimapCtx.beginPath();
    minimapCtx.moveTo(cx, cy - 7);
    minimapCtx.lineTo(cx + 5, cy + 5);
    minimapCtx.lineTo(cx, cy + 2);
    minimapCtx.lineTo(cx - 5, cy + 5);
    minimapCtx.closePath();
    minimapCtx.fill();
  }

  // --- Interactive World Atlas Map & Waypoints [M] (100 km region) ---
  function openMapModal() {
    const buttons = LANDMARKS.map(
      (lm) => `<button class="action-btn" data-tp="${lm.id}" title="${lm.desc || ''}">${lm.name}</button>`
    ).join('');
    openModal(`
      <div class="modal-header">
        <h2>VALLEY ATLAS · 100 × 100 KM</h2>
        <button class="close-btn" id="m-close">[ESC] CLOSE</button>
      </div>
      <div style="display:flex; gap:16px; flex-wrap:wrap; align-items:flex-start;">
        <canvas id="world-atlas-canvas" width="380" height="380" style="border:2px solid rgba(226,206,170,0.6); border-radius:6px; background:#142018; flex-shrink:0;"></canvas>
        <div style="flex:1; min-width:240px;">
          <div class="atlas-tabs" role="group" aria-label="Destinations">
            <button class="action-btn" data-route="all" aria-pressed="true">All</button>
            <button class="action-btn" data-route="village" aria-pressed="false">Villages</button>
            <button class="action-btn" data-route="farm" aria-pressed="false">Farms</button>
            <button class="action-btn" data-route="factory" aria-pressed="false">Industry</button>
          </div>
          <div style="max-height:310px; overflow-y:auto;">${buttons}</div>
        </div>
      </div>
    `);
    document.getElementById('m-close').onclick = closeModal;

    const tabs=modalContent.querySelectorAll('[data-route]');
    for(const tab of tabs)tab.onclick=()=>{
      for(const t of tabs)t.setAttribute('aria-pressed',String(t===tab));
      const category=tab.dataset.route;
      for(const b of modalContent.querySelectorAll('[data-tp]')){
        const id=b.dataset.tp;
        const route=/^(gaon|settle|sonapur|village)/.test(id)?'village':
          ['fields','tractors','windmill'].includes(id)?'farm':
          ['coast','hangars','line','apron','mill','works'].includes(id)?'factory':'other';
        b.hidden=category!=='all'&&route!==category;
      }
      modalContent.querySelector('[data-tp]').parentElement.scrollTop=0;
    };
    const atlas = document.getElementById('world-atlas-canvas');
    const actx = atlas.getContext('2d');
    const aw = atlas.width, ah = atlas.height;
    const toAtlas = (wx, wz) => [aw / 2 + wx * 0.16, ah / 2 + wz * 0.16];

    // Terrain contour backdrop
    actx.fillStyle = '#253823';
    actx.fillRect(0, 0, aw, ah);
    // Outer Snowy Mountain Range ring
    actx.strokeStyle = '#c8d4de';
    actx.lineWidth = 20;
    actx.beginPath();
    actx.arc(aw / 2, ah / 2, 175, 0, Math.PI * 2);
    actx.stroke();
    actx.strokeStyle = '#4e544c';
    actx.lineWidth = 26;
    actx.beginPath();
    actx.arc(aw / 2, ah / 2, 152, 0, Math.PI * 2);
    actx.stroke();

    // Winding River & Glacial Lake
    actx.strokeStyle = '#1d5675';
    actx.lineWidth = 10;
    actx.beginPath();
    for (let wx = -900; wx <= 900; wx += 40) {
      const wz = 165 + Math.sin(wx * 0.004) * 55;
      const [ax, az] = toAtlas(wx, wz);
      if (wx === -900) actx.moveTo(ax, az); else actx.lineTo(ax, az);
    }
    actx.stroke();

    const [lx, lz] = toAtlas(-52, 68);
    actx.fillStyle = '#1d5675';
    actx.beginPath();
    actx.ellipse(lx, lz, 11, 8, 0, 0, Math.PI * 2);
    actx.fill();

    // Clean, non-overlapping Atlas Labels (grouped village + spaced outer landmarks)
    actx.save();actx.translate(aw/2,ah/2);paintLines(actx,0,0,.16,1240);actx.restore();
    const atlasPins = [
      { x: 0, z: 0, label: 'Childhood Village' },
      { x: -46, z: 54, label: 'Lake Boat Dock' },
      { x: 92, z: -68, label: 'Observatory' },
      { x: 135, z: 168, label: 'Watchtower' },
      { x: -412, z: -328, label: 'Pine Waterfall' },
      { x: -548, z: 405, label: 'Railway Cryo Depot' },
      { x: 452, z: 312, label: 'Windmill Farm' },
      { x: 260, z: -205, label: 'Old steel works' },
      { x: 620, z: 635, label: 'Harvest plain' },
      { x: 632, z: -468, label: 'Temple Ruins' },
      { x: -355, z: -765, label: 'Glacier Radio Peak' },
      { x: 0, z: 165, label: 'River Bridge' },
    ];
    for (const pin of atlasPins) {
      const [px, pz] = toAtlas(pin.x, pin.z);
      actx.fillStyle = '#ffbe45';
      actx.beginPath();
      actx.arc(px, pz, 4.5, 0, Math.PI * 2);
      actx.fill();
      actx.fillStyle = '#eef5ee';
      actx.font = '10px Consolas, monospace';
      const rightSide = px > aw * 0.65;
      actx.textAlign = rightSide ? 'right' : 'left';
      actx.fillText(pin.label, rightSide ? px - 7 : px + 7, pz + 3);
    }
    actx.textAlign = 'left';


    actx.fillStyle='#0d211ef0';actx.fillRect(6,6,101,115);
    actx.fillStyle='#f4cf98';actx.fillText('100 km region',13,21);
    for(const p of LANDMARKS){
      actx.fillStyle='#ffbf5e';actx.fillRect(55+p.x*.00093,68+p.z*.00093,4,4);
    }
    actx.fillStyle='#64facd';actx.fillRect(54+player.mesh.position.x*.00093,67+player.mesh.position.z*.00093,5,5);
    // Live Player marker
    const actor = player.onBoat ? world.playableBoat.mesh : (player.onBike ? player.bike.mesh : player.mesh);
    const [plx, plz] = toAtlas(actor.position.x, actor.position.z);
    actx.fillStyle = '#6eff9c';
    actx.beginPath();
    actx.arc(plx, plz, 6, 0, Math.PI * 2);
    actx.fill();

    modalContent.querySelectorAll('[data-tp]').forEach((btn) => {
      btn.onclick = () => {
        const lm = LANDMARKS.find((l) => l.id === btn.dataset.tp);
        if (lm) {
          if(lm.id==='swim'&&player.carriedItem){showToast('Set the load down before swimming.');return;}
          if(lm.id==='swim')player.onBike=false;
          player.swimming=false;player.dive=0;player.verticalVel=0;player.grounded=true;
          player.camYaw=lm.yaw??(lm.id==='station'?Math.PI:0);player.camPitch=lm.pitch??.16;
          player.mesh.rotation.set(0,player.camYaw+Math.PI,0);
          player.bike.yaw=player.camYaw+Math.PI;
          const tz = lm.id==='lake' ? 46.3 : lm.z + 3.5;
          const y = lm.id==='swim'?-1.55:getTerrainHeight(lm.x, tz);
          if (player.onBoat) {
            player.onBoat = false;
            player.mesh.visible = !player.isFirstPerson;
          }
          if (player.onBike) {
            player.bike.speed = 0;
            player.bike.mesh.rotation.set(0, player.bike.yaw, 0);
            player.bike.mesh.position.set(lm.x, y, tz);
          } else {
            player.mesh.position.set(lm.x, y, tz);
          }
          if(world.visit)world.visit=lm;
          showToast(`Traveled to ${lm.name}`);
          closeModal();
        }
      };
    });
  }

  // --- Blueprint Notebook [B] ---
  function openNotebookModal() {
    const bps = state.unlockedBlueprints.size
      ? [...state.unlockedBlueprints].map((b) => `<li>${b}</li>`).join('')
      : '<li>None yet — stargaze at Hilltop Overlook [T].</li>';
    openModal(`
      <div class="modal-header">
        <h2>1980s ENGINEERING NOTEBOOK</h2>
        <button class="close-btn" id="m-close">[ESC] CLOSE</button>
      </div>
      <p><strong>Current Date:</strong> ${state.getFormattedDateTime()}</p>
      <p><strong>Inspiration Points:</strong> ${state.inspirationPoints}</p>
      <p><strong>Airframe Weld Integrity:</strong> ${(state.airframeWeldIntegrity * 100).toFixed(0)}%</p>
      <p><strong>Fuselage Drag (Cd):</strong> ${state.fuselageDragCoefficient.toFixed(2)}</p>
      <p><strong>Stored Hydrogen:</strong> ${state.storedHydrogenLiters.toFixed(1)} L (Purity ${(state.hydrogenFuelPurity * 100).toFixed(0)}%)</p>
      <h4>Unlocked Celestial Blueprints</h4>
      <ul>${bps}</ul>
    `);
    document.getElementById('m-close').onclick = closeModal;
  }

  // --- NPC Dialogue ---
  function openDialogue(role) {
    if (role === 'boatman') {
      openModal(`
        <div class="modal-header"><h2>GOPAL — GLACIAL LAKE PIER (CHAPTER 1)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"The mountain lake leads all the way out through the outlet channel into the Great River! My <strong>Wooden Motorboat</strong> is fueled and ready beside the pier."</p>
        <p>"Board it with <strong>[E]</strong> and steer out to inspect the blinking <strong>Signal Buoy</strong> in the lake—then look up at the Hilltop Overlook &amp; Observatory Dome!"</p>
        <button class="action-btn" id="btn-ch2">Continue to Chapter 2: Sail Boat to Signal Buoy</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-ch2').onclick = () => {
        state.rodeBike=true;
        state.advanceQuest('QS_Ch02_BoatLakeBuoy');
        showToast('Chapter 2 Unlocked: Board the Wooden Motorboat ([E]) at the pier & sail to the Signal Buoy!');
        closeModal();
      };
    } else if (role === 'electrician') {
      const wires = state.getItemCount('CopperWire');
      const alreadyHas = state.getItemCount('SolderingIron') >= 1;
      openModal(`
        <div class="modal-header"><h2>KAKA — VILLAGE ELECTRICIAN'S GARAGE (CH. 6)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"Looking to build telemetry circuits at your age? Bring me 2 coils of Copper Wire from the alleys and I'll set you up with my spare <strong>Tatal Soldering Iron</strong> and <strong>2 Dry-Cell Batteries</strong>."</p>
        <p>Copper Wire in bag: <strong>${wires} / 2</strong></p>
        <button class="action-btn" id="btn-trade" ${(wires < 2 || alreadyHas) ? 'disabled' : ''}>
          ${alreadyHas ? 'Already Acquired Soldering Iron & Batteries' : 'Trade 2 Copper Wire for Soldering Iron + 2 Batteries'}
        </button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-trade').onclick = () => {
        if (state.consumeItem('CopperWire', 2)) {
          state.addItem('SolderingIron', 1);
          state.addItem('Battery', 2);
          state.advanceQuest('QS_Ch07_SchoolSpaceLecture');
          showToast('Chapter 7: Acquired Soldering Iron & Batteries! Head to Childhood School.');
          closeModal();
        }
      };
    } else if (role === 'teacher') {
      openModal(`
        <div class="modal-header"><h2>MASTER-JI — CHILDHOOD SCHOOL (CH. 7)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"Beyond our 1984 village sky lies the black expanse of space. Rockets pierce the atmosphere using high specific-impulse thrust, low aerodynamic drag, and resilient airframe welds."</p>
        <p>"Before building inside your Player House Lab, ride up into the Whispering Pine Canyon to <strong>Dr. Sen's Forest Observatory</strong> by the Waterfall for High-Voltage Capacitors."</p>
        <button class="action-btn" id="btn-unlock-city">Chapter 8: Ride to Waterfall Forest Observatory</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-unlock-city').onclick = () => {
        state.advanceQuest('QS_Ch08_CityLibraryCapacitors');
        showToast('Chapter 8 Unlocked: Ride northwest to the Waterfall Forest Observatory!');
        closeModal();
      };
    } else if (role === 'scientist') {
      const hasCap = state.getItemCount('HVCapacitor') >= 1;
      openModal(`
        <div class="modal-header"><h2>DR. SEN — WATERFALL FOREST OBSERVATORY (CH. 8)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"Isn't the sound of this mountain waterfall peaceful? Master-ji sent word of your telemetry ambitions! Here are surplus <strong>High-Voltage Vacuum Capacitors</strong> for the <strong>Windows XP CRT computer on your bedroom desk</strong>."</p>
        <button class="action-btn" id="btn-cap" ${hasCap ? 'disabled' : ''}>${hasCap ? 'Capacitors Acquired' : 'Collect HV Capacitors & Head Inside Player House (Ch.9)'}</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-cap').onclick = () => {
        state.addItem('HVCapacitor', 1);
        state.advanceQuest('QS_Ch09_CottageCRTCalibration');
        showToast("Chapter 9 Unlocked: Walk inside Player's House & calibrate the Windows XP CRT on your desk!");
        closeModal();
      };
    } else if (role === 'harbor') {
      const hasValve = state.getItemCount('CryoValve') >= 1;
      openModal(`
        <div class="modal-header"><h2>FOREMAN VIKRAM — OLD STEAM RAILWAY CRYO DEPOT (CH. 16)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"Liquid-hydrogen cooling requires brass high-pressure <strong>Cryo Relief Valves</strong> from these old freight cars—never try synthesizing H₂ with kitchen plumbing unless you want to blow up your house."</p>
        <button class="action-btn" id="btn-valve" ${hasValve ? 'disabled' : ''}>${hasValve ? 'Cryo Valves Acquired' : 'Acquire Cryo Valves & Head to Sunflower Windmill (Ch.17)'}</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-valve').onclick = () => {
        state.addItem('CryoValve', 1);
        state.advanceQuest('QS_Ch17_WindmillGearboxHelp');
        showToast('Chapter 17 Unlocked: Ride east to Sunflower Windmill Farm & speak to Miller Hari!');
        closeModal();
      };
    } else if (role === 'miller') {
      const hasGyro = state.getItemCount('WindmillGyros') >= 1;
      openModal(`
        <div class="modal-header"><h2>MILLER HARI — SUNFLOWER WINDMILL FARM (CH. 17)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"Welcome to the Windmill Belt, young engineer! Our old grain turbine uses heavy brass <strong>Centrifugal Stabilizer Gyros</strong>—just the thing to keep your sounding rocket flying straight through high winds."</p>
        <button class="action-btn" id="btn-gyro" ${hasGyro ? 'disabled' : ''}>${hasGyro ? 'Stabilizer Gyros Acquired' : 'Collect Stabilizer Gyros & Climb Alpine Radio Peak (Ch.18)'}</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-gyro').onclick = () => {
        state.addItem('WindmillGyros', 1);
        state.advanceQuest('QS_Ch18_AlpineRadioRelay');
        showToast('Chapter 18 Unlocked: Climb to the Alpine Glacier Radio Dish!');
        closeModal();
      };
    } else if (role === 'watcher') {
      openModal(`
        <div class="modal-header"><h2>THE STRANGER — STEEL RIVER BRIDGE (CH. 19)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"Don't be startled, kid. I've been watching your telemetry lights from the northern ridge since 1984. I used to test sounding rockets here before the program shut down."</p>
        <p>"Your welds are solid and your radio relay is locked. Synthesize your hydrogen fuel cleanly—and when your rocket lights the clouds at <strong>02:50 AM</strong>, I'll be watching from the ridge."</p>
        <button class="action-btn" id="btn-ch20">Continue to Chapter 20: Hydrogen Fuel Synthesis</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-ch20').onclick = () => {
        state.advanceQuest('QS_Ch20_HydrogenFuelSynthesis');
        showToast('Chapter 20 Unlocked: Synthesize >= 45L Hydrogen Fuel at your Cottage Lab!');
        closeModal();
      };
    } else if (role === 'blacksmith') {
      openModal(`
        <div class="modal-header"><h2>LOHAR — KAMARSHALA BLACKSMITH</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"That broken arc welding machine in my forge blew its transformer and rectifier. Take those welding rods, haul the machine ([F]) back to your cottage lab, and repair it."</p>
        <button class="action-btn" id="btn-rods">Got it — Haul Broken Welding Machine to Lab</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-rods').onclick = closeModal;
    } else if (role === 'friend') {
      openModal(`
        <div class="modal-header"><h2>RAJU — CHILDHOOD FRIEND</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>"The scrap-paper dealer is buying my uncle's crate of books in 7 minutes! The rare <strong>'Rocket Engine'</strong> manual is sitting in the crate by the Canal—run or ride your bike!"</p>
        <button class="action-btn" id="btn-start-race">Start 7-Minute Race to Canal Crate</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      document.getElementById('btn-start-race').onclick = () => {
        state.timedBookActive = true;
        state.timedBookRemaining = 420;
        showToast('Timed Mission Started: Reach the Canal Crate before 07:00 runs out!');
        closeModal();
      };
    }
  }

  // --- Electronics Workbench (Soldering Mini-Game) ---
  function openElectronicsBench() {
    const canSolder =
      state.getItemCount('SolderingIron') >= 1 &&
      state.getItemCount('Battery') >= 2 &&
      state.getItemCount('CircuitBoard') >= 1 &&
      state.getItemCount('CopperWire') >= 1;

    const jointsHtml = state.solderJoints
      .map((q, i) => `<div>Joint #${i + 1}: <strong>${q > 0 ? `${(q * 100).toFixed(0)}%` : 'Unsoldered'}</strong> <button class="action-btn" data-joint="${i}" ${(!canSolder || state.imagingGadgetBuilt) ? 'disabled' : ''}>Solder Joint #${i + 1}</button></div>`)
      .join('');

    openModal(`
      <div class="modal-header"><h2>ELECTRONICS WORKBENCH — IMAGING GADGET</h2><button class="close-btn" id="m-close">CLOSE</button></div>
      <p>Target eutectic solder profile: <strong>~315°C</strong> tip temperature &amp; <strong>~1.8s</strong> dwell time.</p>
      <p>Required: Soldering Iron (${state.getItemCount('SolderingIron')}/1), Batteries (${state.getItemCount('Battery')}/2), PCB (${state.getItemCount('CircuitBoard')}/1), Copper Wire (${state.getItemCount('CopperWire')}/1)</p>
      <div class="gauge-row">
        Tip Temp (°C): <input type="range" id="s-temp" min="200" max="420" value="315" /> <span id="s-temp-v">315</span>°C
      </div>
      <div class="gauge-row">
        Dwell Time (s): <input type="range" id="s-dwell" min="0.4" max="3.5" step="0.1" value="1.8" /> <span id="s-dwell-v">1.8</span>s
      </div>
      <div style="margin-top:12px;">${jointsHtml}</div>
    `);
    document.getElementById('m-close').onclick = closeModal;
    const tEl = document.getElementById('s-temp');
    const dEl = document.getElementById('s-dwell');
    tEl.oninput = () => (document.getElementById('s-temp-v').textContent = tEl.value);
    dEl.oninput = () => (document.getElementById('s-dwell-v').textContent = dEl.value);

    modalContent.querySelectorAll('[data-joint]').forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.joint);
        const temp = Number(tEl.value);
        const dwell = Number(dEl.value);
        const quality = Math.max(0.1, Math.min(1, 1 - (Math.abs(temp - 315) / 140 * 0.6 + Math.abs(dwell - 1.8) / 2.2 * 0.4)));
        state.solderJoints[idx] = quality;
        if (state.solderJoints.every((v) => v >= 0.45) && !state.imagingGadgetBuilt) {
          state.consumeItem('CircuitBoard', 1);
          state.consumeItem('CopperWire', 1);
          state.consumeItem('Battery', 1);
          state.addItem('DetachableImagingGadget', 1);
          state.imagingGadgetBuilt = true;
          state.advanceQuest('QS_Ch11_KamarshalaWelderHaul');
          showToast('Chapter 11: Built Imaging Gadget! Head to Kamarshala Forge.');
        }
        openElectronicsBench();
      };
    });
  }

  // --- Welding Bay (Repair Welder + 6-Seam Airframe Welding) ---
  function openWeldingBay() {
    const hasMachine = state.getItemCount('BrokenWeldingMachine') >= 1 || state.weldingMachineRepaired;
    const steps = ['Replace Transformer Coil', 'Solder Rectifier Diode Bridge', 'Clamp Heavy Ground Cable'];
    const repairHtml = steps
      .map((s, idx) => `<button class="action-btn" data-rep="${idx}" ${(!hasMachine || state.welderRepairStep !== idx) ? 'disabled' : ''}>${state.welderRepairStep > idx ? '✓ ' : ''}${idx + 1}. ${s}</button>`)
      .join('');

    const seamsHtml = state.airframeSeams
      .map((q, idx) => `<button class="action-btn" data-seam="${idx}" ${(!state.weldingMachineRepaired || q > 0) ? 'disabled' : ''}>Seam #${idx + 1}: ${q > 0 ? `${(q * 100).toFixed(0)}%` : 'Weld Seam'}</button>`)
      .join('');

    openModal(`
      <div class="modal-header"><h2>WELDING BAY — MACHINE REPAIR &amp; AIRFRAME</h2><button class="close-btn" id="m-close">CLOSE</button></div>
      <p><strong>Step A: Repair Kamarshala Welding Machine</strong> (Delivered: ${hasMachine ? 'YES' : 'NO — haul with [F]'})</p>
      <div>${repairHtml}</div>
      <hr style="border-color:rgba(255,255,255,0.1); margin:16px 0;" />
      <p><strong>Step B: Weld 6 Airframe Seams</strong> (Welding Rods: ${state.getItemCount('WeldingRod')}, Current Integrity: ${(state.airframeWeldIntegrity * 100).toFixed(0)}%)</p>
      <div class="gauge-row">
        Arc Stability: <input type="range" id="w-stab" min="0.3" max="1.0" step="0.05" value="0.92" /> <span id="w-stab-v">0.92</span>
      </div>
      <div>${seamsHtml}</div>
    `);
    document.getElementById('m-close').onclick = closeModal;
    const wEl = document.getElementById('w-stab');
    wEl.oninput = () => (document.getElementById('w-stab-v').textContent = wEl.value);

    modalContent.querySelectorAll('[data-rep]').forEach((btn) => {
      btn.onclick = () => {
        state.welderRepairStep++;
        if (state.welderRepairStep >= 3) {
          state.weldingMachineRepaired = true;
          state.advanceQuest('QS_Ch13_AirframeSeamWelding');
          showToast('Chapter 13: Welder restored! Weld all 6 structural airframe seams.');
        }
        openWeldingBay();
      };
    });

    modalContent.querySelectorAll('[data-seam]').forEach((btn) => {
      btn.onclick = () => {
        if (!state.consumeItem('WeldingRod', 1)) {
          showToast('Need Welding Rods from Kamarshala!', true);
          return;
        }
        const idx = Number(btn.dataset.seam);
        state.airframeSeams[idx] = Number(wEl.value);
        const done = state.airframeSeams.filter((v) => v > 0);
        state.airframeWeldIntegrity = done.reduce((a, b) => a + b, 0) / state.airframeSeams.length;
        if (done.length === state.airframeSeams.length) {
          state.advanceQuest('QS_Ch14_RiverBoatWatchtower');
          showToast(`Chapter 14: Airframe Welded (${(state.airframeWeldIntegrity * 100).toFixed(0)}%)! Take the Boat down the river to Watchtower!`);
        }
        openWeldingBay();
      };
    });
  }

  // --- Hydrogen Fuel Synthesizer (Thermodynamic Simulation) ---
  function openFuelSynthesizer() {
    openModal(`
      <div class="modal-header"><h2>HYDROGEN FUEL SYNTHESIZER</h2><button class="close-btn" id="m-close">CLOSE</button></div>
      <p>Balance electrolysis <strong>Voltage</strong>, <strong>Coolant</strong>, and <strong>Vent</strong>. Exceeding <strong>2400 kPa</strong> or <strong>450 K with high O₂</strong> triggers a Chaos explosion!</p>
      <div class="gauge-row">Voltage (0–24V): <input type="range" id="f-volt" min="0" max="24" step="1" value="${fuelSim.voltage}" /> <span id="f-volt-v">${fuelSim.voltage}V</span></div>
      <div class="gauge-row">Coolant Flow: <input type="range" id="f-cool" min="0" max="1" step="0.05" value="${fuelSim.coolant}" /> <span id="f-cool-v">${Math.round(fuelSim.coolant * 100)}%</span></div>
      <div class="gauge-row">Relief Vent: <input type="range" id="f-vent" min="0" max="1" step="0.05" value="${fuelSim.vent}" /> <span id="f-vent-v">${Math.round(fuelSim.vent * 100)}%</span></div>
      <div class="gauge-row">Temperature: <strong id="f-temp">295 K</strong> (Limit 450 K)<div class="gauge-bar"><div id="f-temp-bar" class="gauge-fill"></div></div></div>
      <div class="gauge-row">Pressure: <strong id="f-pres">101 kPa</strong> (Limit 2400 kPa)<div class="gauge-bar"><div id="f-pres-bar" class="gauge-fill"></div></div></div>
      <div class="gauge-row">Synthesized H₂: <strong id="f-liters">${fuelSim.liters.toFixed(1)} L / 45.0 L</strong> (O₂ Contamination: <span id="f-o2">2%</span>)</div>
      <div style="margin-top:12px;">
        <button class="action-btn" id="f-toggle">${fuelSim.active ? 'PAUSE SYNTHESIS' : 'START ELECTROLYSIS'}</button>
        <button class="action-btn" id="f-harvest">HARVEST H₂ CANISTER (&gt;= 45L)</button>
      </div>
    `);
    document.getElementById('m-close').onclick = closeModal;

    const vEl = document.getElementById('f-volt');
    const cEl = document.getElementById('f-cool');
    const vnEl = document.getElementById('f-vent');
    vEl.oninput = () => { fuelSim.voltage = Number(vEl.value); document.getElementById('f-volt-v').textContent = `${fuelSim.voltage}V`; };
    cEl.oninput = () => { fuelSim.coolant = Number(cEl.value); document.getElementById('f-cool-v').textContent = `${Math.round(fuelSim.coolant * 100)}%`; };
    vnEl.oninput = () => { fuelSim.vent = Number(vnEl.value); document.getElementById('f-vent-v').textContent = `${Math.round(fuelSim.vent * 100)}%`; };

    document.getElementById('f-toggle').onclick = () => {
      if (fuelSim.ruptured) {
        fuelSim.ruptured = false;
        fuelSim.tempK = 295;
        fuelSim.pressureKPa = 101.3;
        fuelSim.moles = 0;
        fuelSim.liters = 0;
        fuelSim.o2Ratio = 0.02;
      }
      fuelSim.active = !fuelSim.active;
      document.getElementById('f-toggle').textContent = fuelSim.active ? 'PAUSE SYNTHESIS' : 'START ELECTROLYSIS';
    };

    document.getElementById('f-harvest').onclick = () => {
      if (fuelSim.liters < 45) {
        showToast('Synthesize at least 45.0 L of Hydrogen first!', true);
        return;
      }
      const purity = Math.max(0.4, Math.min(1, 1 - fuelSim.o2Ratio * 2.2));
      state.storedHydrogenLiters = fuelSim.liters;
      state.hydrogenFuelPurity = purity;
      state.addItem('HydrogenFuelCanister', 1);
      fuelSim.active = false;
      fuelSim.moles = 0;
      fuelSim.liters = 0;
      fuelSim.pressureKPa = 101.3;
      state.advanceQuest('QS_Ch21_FourStageRocketAssembly');
      showToast(`Chapter 21: Harvested ${state.storedHydrogenLiters.toFixed(1)} L H2 (${(purity * 100).toFixed(0)}% purity)! Proceed to 4-Stage Assembly.`);
      closeModal();
    };

    activeInterval = setInterval(() => {
      const dt = 0.1;
      if (fuelSim.active && !fuelSim.ruptured) {
        fuelSim.moles += (fuelSim.voltage / 12) * 1.45 * dt;
        fuelSim.liters = fuelSim.moles * 3.1;
        const heat = Math.pow(fuelSim.voltage / 12, 2) * 18.0;
        const cool = fuelSim.coolant * 22.0 + (fuelSim.tempK - 295) * 0.08;
        fuelSim.tempK = Math.max(255, fuelSim.tempK + (heat - cool) * dt);
        fuelSim.o2Ratio = fuelSim.voltage > 16
          ? Math.min(0.45, fuelSim.o2Ratio + 0.015 * dt)
          : Math.max(0.01, fuelSim.o2Ratio - 0.004 * dt);
      }
      if (fuelSim.vent > 0.05) {
        const bleed = fuelSim.vent * 0.25 * dt;
        fuelSim.moles *= (1 - bleed);
        fuelSim.o2Ratio = Math.max(0.01, fuelSim.o2Ratio * (1 - bleed * 1.3));
        fuelSim.liters = fuelSim.moles * 3.1;
      }
      fuelSim.pressureKPa = 101.3 + (fuelSim.moles * 8.314 * fuelSim.tempK) / 0.045 / 1000;

      if (fuelSim.pressureKPa >= 2400 || (fuelSim.o2Ratio >= 0.16 && fuelSim.tempK >= 450)) {
        fuelSim.ruptured = true;
        fuelSim.active = false;
        fuelSim.moles = 0;
        fuelSim.liters = 0;
        showToast('HYDROGEN VESSEL EXPLOSION! Reset synthesizer & watch pressure/cooling.', true);
      }

      const tEl = document.getElementById('f-temp');
      const pEl = document.getElementById('f-pres');
      const lEl = document.getElementById('f-liters');
      const oEl = document.getElementById('f-o2');
      if (tEl) {
        tEl.textContent = `${fuelSim.tempK.toFixed(0)} K`;
        pEl.textContent = `${fuelSim.pressureKPa.toFixed(0)} kPa`;
        lEl.textContent = `${fuelSim.liters.toFixed(1)} L / 45.0 L`;
        oEl.textContent = `${(fuelSim.o2Ratio * 100).toFixed(1)}%`;
        document.getElementById('f-temp-bar').style.width = `${Math.min(100, (fuelSim.tempK / 450) * 100)}%`;
        document.getElementById('f-pres-bar').style.width = `${Math.min(100, (fuelSim.pressureKPa / 2400) * 100)}%`;
      }
    }, 100);
  }

  // --- 4-Stage Sequential Rocket Assembly ---
  function openAssemblyBench() {
    const s = state.assemblyStage;
    const hasBook = state.getItemCount('RocketEngineBook') >= 1;
    const hasFuel = state.storedHydrogenLiters >= 45;
    const hasProbe = state.getItemCount('DetachableImagingGadget') >= 1;

    openModal(`
      <div class="modal-header"><h2>4-STAGE FINAL ROCKET ASSEMBLY RIG</h2><button class="close-btn" id="m-close">CLOSE</button></div>
      <p>Complete each stage in strict sequence. Watch your rocket update physically on the Launch Pad!</p>
      <div class="gauge-row">
        <button class="action-btn" id="st-1" ${(s !== 0 || !hasBook || !state.weldingMachineRepaired) ? 'disabled' : ''}>
          ${s >= 1 ? '✓ ' : ''}Stage 1: Attach Custom Rocket Engine (Needs Manual + Welder)
        </button>
      </div>
      <div class="gauge-row">
        <button class="action-btn" id="st-2" ${(s !== 1 || !hasFuel) ? 'disabled' : ''}>
          ${s >= 2 ? '✓ ' : ''}Stage 2: Mount &amp; Plumb Hydrogen Fuel Tank (${state.storedHydrogenLiters.toFixed(1)}L)
        </button>
      </div>
      <div class="gauge-row">
        Sanding Smoothness (Drag Reduction): <input type="range" id="sand-val" min="0.2" max="1.0" step="0.05" value="0.95" /> <span id="sand-v">95%</span><br/>
        <button class="action-btn" id="st-3" ${s !== 2 ? 'disabled' : ''}>
          ${s >= 3 ? '✓ ' : ''}Stage 3: Re-Weld Seams &amp; Sand Fuselage Exterior (Lower Drag Cd)
        </button>
      </div>
      <div class="gauge-row">
        <button class="action-btn" id="st-4" ${(s !== 3 || !hasProbe) ? 'disabled' : ''}>
          ${s >= 4 ? '✓ ' : ''}Stage 4: Mount Detachable Imaging Gadget onto Nosecone &amp; Arm
        </button>
      </div>
    `);
    document.getElementById('m-close').onclick = closeModal;
    const sandEl = document.getElementById('sand-val');
    sandEl.oninput = () => (document.getElementById('sand-v').textContent = `${Math.round(Number(sandEl.value) * 100)}%`);

    document.getElementById('st-1').onclick = () => {
      state.assemblyStage = 1;
      rocket.syncVisualStages();
      showToast('Stage 1 Complete: Custom Rocket Engine mounted.');
      openAssemblyBench();
    };
    document.getElementById('st-2').onclick = () => {
      state.consumeItem('HydrogenFuelCanister', 1);
      state.assemblyStage = 2;
      rocket.syncVisualStages();
      showToast('Stage 2 Complete: Hydrogen Tank mounted & plumbed.');
      openAssemblyBench();
    };
    document.getElementById('st-3').onclick = () => {
      const prec = Number(sandEl.value);
      state.fuselageDragCoefficient = 0.48 - (0.30 * prec);
      state.airframeWeldIntegrity = Math.min(1.0, state.airframeWeldIntegrity + 0.15 * prec);
      state.assemblyStage = 3;
      rocket.syncVisualStages();
      showToast(`Stage 3 Complete: Fuselage sanded (Cd = ${state.fuselageDragCoefficient.toFixed(2)}).`);
      openAssemblyBench();
    };
    document.getElementById('st-4').onclick = () => {
      state.consumeItem('DetachableImagingGadget', 1);
      state.assemblyStage = 4;
      rocket.syncVisualStages();
      state.advanceQuest('QS_Ch22_LaunchNightAndCRT');
      showToast('Chapter 22! Date set to 1987-02-18 02:45 AM. Head to Launch Pad!');
      closeModal();
    };
  }

  // --- Launch Pad Control (02:45 AM Check -> 02:50 AM Ignition) ---
  function openLaunchPanel() {
    const ready = state.assemblyStage >= 4;
    openModal(`
      <div class="modal-header"><h2>1987 LAUNCH PAD — 02:45 AM / 02:50 AM</h2><button class="close-btn" id="m-close">CLOSE</button></div>
      <p>Weld Integrity: <strong>${(state.airframeWeldIntegrity * 100).toFixed(0)}%</strong> | Drag Cd: <strong>${state.fuselageDragCoefficient.toFixed(2)}</strong> | Fuel: <strong>${state.storedHydrogenLiters.toFixed(1)} L</strong></p>
      <button class="action-btn" id="btn-precheck" ${!ready ? 'disabled' : ''}>1. Run 02:45 AM Pre-Launch Checks</button>
      <button class="action-btn" id="btn-ignite" ${!ready ? 'disabled' : ''}>2. IGNITE ROCKET (02:50 AM)</button>
    `);
    document.getElementById('m-close').onclick = closeModal;
    document.getElementById('btn-precheck').onclick = () => rocket.runPreLaunchChecks();
    document.getElementById('btn-ignite').onclick = () => {
      rocket.runPreLaunchChecks();
      rocket.ignite();
      closeModal();
    };
  }

  // --- CRT Monitor with Windows XP Prototype OS & Deep-Space Telemetry ---
  let xpActiveApp = 'telemetry'; // 'telemetry' | 'mycomputer' | 'notepad' | null
  let xpStartOpen = false;

  function openCRTTerminal() {
    const needsCalib = !state.crtCalibrated;
    const bps = state.unlockedBlueprints.size ? [...state.unlockedBlueprints].join(', ') : 'None yet (Stargaze at Hilltop Overlook)';

    let windowHtml = '';
    if (xpActiveApp === 'telemetry') {
      windowHtml = `
        <div class="xp-window">
          <div class="xp-titlebar">
            <span>Telemetry Viewer.exe — Orbital CRT Link</span>
            <button class="xp-win-close" id="xp-win-x">X</button>
          </div>
          <div class="xp-win-body" style="background:#050b07; color:#6eff9c;">
            <div style="width:100%; height:245px; background:#000; border:1px solid #355e44; overflow:hidden; margin-bottom:8px;">
              <canvas id="crt-preview-canvas" width="${rocket.rtWidth}" height="${rocket.rtHeight}" style="width:100%; height:100%; object-fit:contain;"></canvas>
            </div>
            <div>
              ${needsCalib ? '<button class="xp-btn" id="btn-calib-crt">Calibrate Phosphor Sync (Ch.9)</button>' : ''}
              <button class="xp-btn" data-sp="EarthHorizon">Earth Horizon</button>
              <button class="xp-btn" data-sp="GasGiantPlanet">Outer Planet</button>
              <button class="xp-btn" data-sp="StarField">Star Field</button>
              <button class="xp-btn" data-sp="EmissionNebula">Nebula</button>
              <button class="xp-btn" data-sp="AndromedaGalaxy">Spiral Galaxy</button>
            </div>
          </div>
        </div>
      `;
    } else if (xpActiveApp === 'mycomputer') {
      windowHtml = `
        <div class="xp-window">
          <div class="xp-titlebar">
            <span>My Computer — Childhood Lab Workstation</span>
            <button class="xp-win-close" id="xp-win-x">X</button>
          </div>
          <div class="xp-win-body">
            <p><strong>OS:</strong> Windows XP Prototype (Childhood Lab Edition)</p>
            <p><strong>CRT Sync Status:</strong> ${state.crtCalibrated ? 'CALIBRATED (VHF Ready)' : 'Needs Calibration (Ch.7)'}</p>
            <p><strong>VHF Ridge Relay:</strong> ${state.radioRelayAligned ? 'LOCKED (51.6°)' : 'Offline'}</p>
            <p><strong>Airframe Weld Integrity:</strong> ${(state.airframeWeldIntegrity * 100).toFixed(0)}%</p>
            <p><strong>Fuselage Drag (Cd):</strong> ${state.fuselageDragCoefficient.toFixed(2)}</p>
            <p><strong>Stored H2 Propellant:</strong> ${state.storedHydrogenLiters.toFixed(1)} L</p>
          </div>
        </div>
      `;
    } else if (xpActiveApp === 'notepad') {
      windowHtml = `
        <div class="xp-window">
          <div class="xp-titlebar">
            <span>Rocket_Blueprints.txt — Notepad</span>
            <button class="xp-win-close" id="xp-win-x">X</button>
          </div>
          <div class="xp-win-body" style="background:#fff; font-family:Consolas,monospace;">
            <p>CHILDHOOD PROTOCOLS (1984-1987) — MISSION LOG</p>
            <p>Current Date: ${state.getFormattedDateTime()}</p>
            <p>Unlocked Blueprints: ${bps}</p>
            <p>Assembly Stage: ${state.assemblyStage} / 4</p>
          </div>
        </div>
      `;
    }

    openModal(`
      <div class="modal-header"><h2>CRT MONITOR — WINDOWS XP PROTOTYPE</h2><button class="close-btn" id="m-close">POWER OFF [ESC]</button></div>
      <div class="crt-frame" style="background:#cfc6af; border:10px solid #bfb59b;">
        <div class="xp-desktop">
          <div class="xp-icons">
            <button class="xp-icon" data-xp="telemetry"><div class="xp-icon-glyph">📡</div>Telemetry Viewer</button>
            <button class="xp-icon" data-xp="mycomputer"><div class="xp-icon-glyph">💻</div>My Computer</button>
            <button class="xp-icon" data-xp="notepad"><div class="xp-icon-glyph">📄</div>Blueprints.txt</button>
          </div>
          ${windowHtml}
          ${xpStartOpen ? `
            <div class="xp-start-menu">
              <div class="xp-start-header">Childhood Lab User</div>
              <button class="xp-start-item" data-xp="telemetry">📡 Telemetry Viewer.exe</button>
              <button class="xp-start-item" data-xp="mycomputer">💻 My Computer</button>
              <button class="xp-start-item" data-xp="notepad">📄 Rocket_Blueprints.txt</button>
              <button class="xp-start-item" id="xp-shutdown">⏻ Turn Off CRT Monitor</button>
            </div>
          ` : ''}
          <div class="xp-taskbar">
            <button class="xp-start-btn" id="xp-start-toggle">start</button>
            <div class="xp-tray">${state.getFormattedDateTime().split('|')[1]?.trim() || '12:00'}</div>
          </div>
          <div class="crt-scanlines"></div>
        </div>
      </div>
    `);

    document.getElementById('m-close').onclick = () => {
      rocket.cameraMode = 'normal';
      closeModal();
    };
    const winX = document.getElementById('xp-win-x');
    if (winX) winX.onclick = () => { xpActiveApp = null; openCRTTerminal(); };
    document.getElementById('xp-start-toggle').onclick = () => { xpStartOpen = !xpStartOpen; openCRTTerminal(); };
    const shut = document.getElementById('xp-shutdown');
    if (shut) shut.onclick = () => { xpStartOpen = false; rocket.cameraMode = 'normal'; closeModal(); };

    modalContent.querySelectorAll('[data-xp]').forEach((el) => {
      el.onclick = () => { xpActiveApp = el.dataset.xp; xpStartOpen = false; openCRTTerminal(); };
    });

    const calibBtn = document.getElementById('btn-calib-crt');
    if (calibBtn) {
      calibBtn.onclick = () => {
        state.crtCalibrated = true;
        state.advanceQuest('QS_Ch10_SolderImagingGadget');
        showToast('Chapter 10 Unlocked: CRT calibrated! Solder the Detachable Imaging Gadget.');
        openCRTTerminal();
      };
    }

    const canvas = document.getElementById('crt-preview-canvas');
    if (canvas) {
      crtCanvasCtx = canvas.getContext('2d');
      rocket.setZoomFov(45);
      rocket.setSpaceTarget(rocket.spaceTarget);
      rocket.drawTelemetryToCanvas2D(crtCanvasCtx);

      modalContent.querySelectorAll('[data-sp]').forEach((btn) => {
        btn.onclick = () => {
          rocket.setSpaceTarget(btn.dataset.sp);
          rocket.drawTelemetryToCanvas2D(crtCanvasCtx);
        };
      });

      activeInterval = setInterval(() => {
        if (crtCanvasCtx) {
          rocket.captureTelemetryFrame();
          rocket.drawTelemetryToCanvas2D(crtCanvasCtx);
        }
      }, 180);
    }
  }

  state.onChange((ev, payload) => {
    if (ev === 'toast') showToast(payload.text, payload.warn);
    if (ev === 'openCRT') openCRTTerminal();
  });

  document.getElementById('btn-open-notebook').onclick = openNotebookModal;
  document.getElementById('btn-open-map').onclick = openMapModal;

  return {
    hudEl,
    showToast,
    updateHud,
    openMapModal,
    openNotebookModal,
    openDialogue,
    openElectronicsBench,
    openWeldingBay,
    openFuelSynthesizer,
    openAssemblyBench,
    openLaunchPanel,
    openCRTTerminal,
    openObservatoryUI() {
      const obsCatalog = [
        { id: 'AndromedaGalaxy', name: 'M31 Andromeda Spiral Galaxy', ra: '00h 42m 44s', dec: '+41° 16′' },
        { id: 'EmissionNebula', name: 'M42 Orion Emission Nebula', ra: '05h 35m 17s', dec: '−05° 23′' },
        { id: 'GasGiantPlanet', name: 'Saturn Ringed Giant', ra: '14h 12m 08s', dec: '−11° 44′' },
        { id: 'StarField', name: 'M45 Pleiades Open Cluster', ra: '03h 47m 24s', dec: '+24° 07′' },
        { id: 'EarthHorizon', name: 'Lunar-Horizon Alignment Check', ra: '00h 00m 00s', dec: '+00° 00′' },
      ];
      let curTarget = obsCatalog[0];
      let magZoom = 65;

      openModal(`
        <div class="modal-header"><h2>HILLTOP ASTRONOMICAL OBSERVATORY — 150MM REFRACTOR</h2><button class="close-btn" id="m-close">STEP OUTSIDE [ESC]</button></div>
        <div style="display:flex; gap:16px; flex-wrap:wrap; align-items:flex-start;">
          <div style="position:relative; width:300px; height:300px; border-radius:50%; overflow:hidden; border:6px solid #c99d4a; background:#02040a; box-shadow:0 0 28px rgba(100,190,255,0.28); flex-shrink:0;">
            <canvas id="obs-preview-canvas" width="${rocket.rtWidth}" height="${rocket.rtHeight}" style="width:100%; height:100%; object-fit:cover;"></canvas>
            <div style="position:absolute; inset:0; border-radius:50%; background:radial-gradient(circle, transparent 58%, rgba(0,0,0,0.85) 95%); pointer-events:none;"></div>
            <div style="position:absolute; left:50%; top:0; bottom:0; width:1px; background:rgba(110,255,156,0.25); pointer-events:none;"></div>
            <div style="position:absolute; top:50%; left:0; right:0; height:1px; background:rgba(110,255,156,0.25); pointer-events:none;"></div>
          </div>
          <div style="flex:1; min-width:230px;">
            <p id="obs-readout" style="margin-top:0; font-family:Consolas,monospace; color:#7fe8ff;">TARGET: ${curTarget.name}<br/>R.A. ${curTarget.ra} · DEC ${curTarget.dec}</p>
            <div class="gauge-row">Eyepiece Magnification: <input type="range" id="obs-zoom" min="25" max="180" value="65" /> <span id="obs-zoom-v">65×</span></div>
            <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">
              ${obsCatalog.map((t) => `<button class="action-btn" data-obs="${t.id}">🔭 Slew to ${t.name}</button>`).join('')}
            </div>
            <button class="action-btn" id="btn-obs-log" style="background:rgba(70,210,130,0.28); border-color:#6eff9c;">📸 Record Deep-Sky Survey &amp; Advance (Ch.5)</button>
          </div>
        </div>
      `);

      const obsCanvas = document.getElementById('obs-preview-canvas');
      const obsCtx = obsCanvas.getContext('2d');
      rocket.setZoomFov(44 - (magZoom / 180) * 26);
      rocket.setSpaceTarget(curTarget.id);
      rocket.drawTelemetryToCanvas2D(obsCtx);

      document.getElementById('obs-zoom').oninput = (e) => {
        magZoom = Number(e.target.value);
        document.getElementById('obs-zoom-v').textContent = `${magZoom}×`;
        rocket.setZoomFov(46 - (magZoom / 180) * 30);
        rocket.drawTelemetryToCanvas2D(obsCtx);
      };

      modalContent.querySelectorAll('[data-obs]').forEach((btn) => {
        btn.onclick = () => {
          curTarget = obsCatalog.find((c) => c.id === btn.dataset.obs) || obsCatalog[0];
          document.getElementById('obs-readout').innerHTML = `TARGET: ${curTarget.name}<br/>R.A. ${curTarget.ra} · DEC ${curTarget.dec}`;
          rocket.setSpaceTarget(curTarget.id);
          rocket.drawTelemetryToCanvas2D(obsCtx);
          state.addInspiration(10, curTarget.id === 'AndromedaGalaxy' ? 'BP_DeepSpaceOptics' : null);
        };
      });

      document.getElementById('btn-obs-log').onclick = () => {
        if (state.getItemCount('GalaxySurveyPlate') < 1) {
          state.addItem('GalaxySurveyPlate', 1);
          state.addInspiration(25, 'BP_GalaxySpectrometer');
        }
        state.advanceQuest('QS_Ch05_VillageScavenging');
        showToast('Chapter 5 Unlocked: Galaxy & Nebula survey logged! Scavenge Copper Wire & PCB in alleys!');
        rocket.setZoomFov(45);
        closeModal();
      };

      document.getElementById('m-close').onclick = () => {
        rocket.setZoomFov(45);
        closeModal();
      };

      activeInterval = setInterval(() => {
        rocket.captureTelemetryFrame();
        rocket.drawTelemetryToCanvas2D(obsCtx);
      }, 140);
    },
    openRadioRelayModal() {
      openModal(`
        <div class="modal-header"><h2>ALPINE RIDGE VHF TELEMETRY RELAY (CHAPTER 18)</h2><button class="close-btn" id="m-close">CLOSE</button></div>
        <p>Align the mountain relay dish toward orbital inclination <strong>51.6°</strong> so your Cottage CRT receives telemetry over the snow peaks.</p>
        <div class="gauge-row">Azimuth (Target 180°): <input type="range" id="r-az" min="90" max="270" value="180" /> <span id="r-az-v">180°</span></div>
        <div class="gauge-row">Elevation (Target 52°): <input type="range" id="r-el" min="15" max="85" value="52" /> <span id="r-el-v">52°</span></div>
        <button class="action-btn" id="btn-lock-relay">Lock VHF Dish &amp; Advance to Chapter 19</button>
      `);
      document.getElementById('m-close').onclick = closeModal;
      const az = document.getElementById('r-az');
      const el = document.getElementById('r-el');
      az.oninput = () => (document.getElementById('r-az-v').textContent = `${az.value}°`);
      el.oninput = () => (document.getElementById('r-el-v').textContent = `${el.value}°`);
      document.getElementById('btn-lock-relay').onclick = () => {
        const err = Math.abs(Number(az.value) - 180) + Math.abs(Number(el.value) - 52);
        if (err > 14) {
          showToast('Aim closer to 180° Azimuth and 52° Elevation!', true);
          return;
        }
        state.radioRelayAligned = true;
        state.advanceQuest('QS_Ch19_BridgeStrangerMystery');
        showToast('Chapter 19 Unlocked: Meet The Stranger waiting on the Steel River Bridge!');
        closeModal();
      };
    },
    closeModal,
    isModalOpen: () => !modalBackdrop.classList.contains('hidden'),
  };
}
