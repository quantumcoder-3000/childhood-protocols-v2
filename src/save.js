import { QUEST_STATES } from './state.js';

const key = 'childhood.protocols.2.story';
export function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data?.version === 1 && QUEST_STATES.includes(data.state.questState) &&
        ['actor','bike','boat'].every(k => data[k]?.length === 3 && data[k].every(Number.isFinite))) return data;
  } catch {}
  return null;
}

let clearing = false;
export function clearSave() {
  clearing = true;
  try { localStorage.removeItem(key); } catch {}
}

export function checkpoint(state, player, world) {
  if (clearing || state.launchPhase !== 'IdleOnPad' || player.carriedItem) return;
  const {listeners, ...timeline} = state;
  const boat = world.playableBoat;
  const data = {
    version: 1, state: timeline,
    actor: player.mesh.position.toArray(), bike: player.bike.mesh.position.toArray(),
    boat: boat.mesh.position.toArray(), onBike: player.onBike, onBoat: player.onBoat,
    bikeYaw: player.bike.yaw, boatYaw: boat.yaw, camera: player.camYaw,
    collected: world.interactables.filter(it => it.collected).map(it => it.id)
  };
  try {
    localStorage.setItem(key, JSON.stringify(data, (_, v) => v instanceof Set ? [...v] : v));
  } catch { return false; }
  return true;
}

export function restore(data, state, player, world) {
  if (!data) return;
  for (const k of Object.keys(state)) {
    if (k === 'listeners' || !(k in data.state)) continue;
    state[k] = state[k] instanceof Set ? new Set(data.state[k]) : data.state[k];
  }
  state.freezeTime = false;
  player.mesh.position.fromArray(data.actor);
  player.camYaw = data.camera;
  player.mesh.rotation.y = data.camera + Math.PI;
  player.onBoat = data.onBoat;
  player.onBike = data.onBike;
  for (const [name, vehicle] of [['boat',world.playableBoat], ['bike',player.bike]]) {
    vehicle.mesh.position.fromArray(data[name]);
    vehicle.mesh.rotation.y = vehicle.yaw = data[name+'Yaw'];
  }
  for (const item of world.interactables) {
    if (data.collected.includes(item.id)) {
      item.collected = true;
      item.mesh.visible = false;
    }
  }
}
