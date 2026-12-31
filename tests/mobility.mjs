import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import * as C from 'cannon-es';
import {hamlets,houses,services,parking,assembly,villagePaths} from '../src/hamlets.js';
import {getTerrainHeight as h,LANDMARKS,contactsGrid,resolveSolidCollisions} from '../src/world.js';
import {directions,waypoints} from '../src/atlas.js';
import {railDistance} from '../src/rail.js';
import {trailDistance,links} from '../src/trails.js';
import {residents} from '../src/residents.js';
import {decodePeople} from '../src/characters.js';
import {getTextures} from '../src/textures.js';
import {createPlayerAndBicycle} from '../src/player.js';
import {industrialFleet} from '../src/transport.js';
import {cycleNetwork} from '../src/cycles.js';
import {neighbourhood} from '../src/neighbourhood.js';
import {workshops} from '../src/workshops.js';
import {sites} from '../src/sites.js';

assert.ok(villagePaths.every(([w])=>w<8));
assert.equal(services.length,250);
assert.equal(residents.filter(p=>p.workplace).length,400);
for(const s of [...services,...houses]){
  assert.ok(railDistance(s.x,s.z)>11,s.v.name+' track clearance');
  assert.ok(trailDistance(s.x,s.z)>6,s.v.name+' lane clearance');
}
const pins=waypoints(LANDMARKS);
assert.equal(new Set(pins.map(p=>p.id)).size,pins.length);
let connections=0;
for(const v of hamlets)for(const b of hamlets){
  if(b===v)continue;
  const route=directions(parking(v),parking(b));
  assert.ok(route&&route.length>=Math.hypot(v.x-b.x,v.z-b.z)-.001,v.name+' to '+b.name);
  connections++;
}
assert.ok(directions({x:260,z:-140},assembly));
for(const [w,line] of links)if(w>=8)for(let i=1;i<line.length;i++){
  const [x,z]=line[i-1],[a,b]=line[i],n=Math.ceil(Math.hypot(a-x,b-z)/5);
  for(let j=0;j<=n;j++){
    const u=x+(a-x)*j/n,v=z+(b-z)*j/n;
    const slope=Math.hypot(h(u+1,v)-h(u-1,v),h(u,v+1)-h(u,v-1))/2;
    assert.ok(slope<.53,'steep highway '+u+' '+v+' '+slope);
  }
}
console.log(connections,'village pairs connected, 250 facilities, highway grades and railway clearance OK');
const noop=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
T.TextureLoader.prototype.load=()=>new T.Texture();
const bytes=readFileSync('public/villagers.bin');
decodePeople(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const scene=new T.Scene(),tex=getTextures(),player=createPlayerAndBicycle(scene,new C.World());
const world={interactables:[],npcs:[],train:{s:{active:false}},wallIndex:contactsGrid(),skyUniforms:{rain:{value:0}}};
const box=(x,z,w,d,yaw=0,label)=>world.wallIndex.add({type:'obb',x,z,hw:w/2,hd:d/2,cos:Math.cos(yaw),sin:Math.sin(yaw),label});
const circle=(x,z,r,label)=>world.wallIndex.add({type:'circle',x,z,r,label});
neighbourhood(scene,tex,box,circle);workshops(scene,world,tex,box,circle);sites(scene,tex,box,circle);
const net=cycleNetwork(scene,world,player,h,resolveSolidCollisions);
const motor=industrialFleet(scene,world,player,h,resolveSolidCollisions);
assert.equal(world.interactables.filter(p=>p.type==='cycles').length,25);
for(const v of hamlets){
  const p={x:v.x+60,z:v.z+35};
  net.update(p);assert.ok(net.mount(p,Math.PI));player.onBike=false;
}
for(const p of pins.filter(s=>s.local||['freight','cycle','depot','market','highway','bus'].includes(s.id))){
  const q={x:p.x,z:p.z};resolveSolidCollisions(q,.47,world);
  assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.01,p.name+' arrival');
}
for(const truck of motor.fleet.slice(0,2)){
  assert.ok(motor.enter(truck));
  const start=truck.mesh.position.clone();
  for(let i=0;i<25;i++)motor.drive({w:true},.05);
  assert.ok(truck.mesh.position.distanceTo(start)>1,truck.type+' blocked');
  assert.equal(motor.leave(),false);
  for(let i=0;i<30;i++)motor.drive({' ':true},.05);
  assert.ok(motor.leave());
  assert.ok([...world.wallIndex.near(truck.c)].includes(truck.c));
}
const bus=motor.fleet[2],start=bus.mesh.position.clone();
for(let i=0;i<220;i++)motor.update(start,.05);
assert.ok(bus.mesh.position.distanceTo(start)>8,'bus route');
const truck=motor.fleet[0];
world.wallIndex.delete(truck.c);
truck.place(14,-48000,0);
world.wallIndex.add(truck.c);assert.ok(motor.enter(truck));
world.npcs.push({pos:new T.Vector3(14,4,-47982)});
for(let i=0;i<90;i++)motor.drive({w:true},.05);
assert.ok(truck.mesh.position.z<-47986&&truck.mesh.position.z>-47995);
console.log('Cycle racks, 250 entrances, freight driving, braking, exits, pedestrian stops and crew bus OK');
