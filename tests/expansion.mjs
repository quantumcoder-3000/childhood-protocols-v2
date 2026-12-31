import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {contactsGrid,resolveSolidCollisions,getTerrainHeight} from '../src/world.js';
import {assembly,houses,hamlets,tractorFields} from '../src/hamlets.js';
import {districts,waterway,reserved} from '../src/regions.js';
import {trailDistance} from '../src/trails.js';
import {population,residents} from '../src/residents.js';
import {workshops} from '../src/workshops.js';
import {sites} from '../src/sites.js';
import {neighbourhood} from '../src/neighbourhood.js';
import {course,tractors} from '../src/tractors.js';
import {plots} from '../src/rural.js';
import {decodePeople} from '../src/characters.js';
import {getTextures} from '../src/textures.js';
import {updateNPCsAndCollisions} from '../src/npcBrain.js';

assert.equal(hamlets.length,25);
assert.equal(houses.length,750);
assert.equal(houses.filter(h=>h.hut).length,175);
assert.equal(residents.length,1100);
assert.equal(new Set(residents.map(r=>r.name)).size,1100);
assert.equal(new Set(residents.map(({options:o})=>[o.dress.style,o.shirtColor,o.pantsColor,o.dress.print].join('/'))).size,1100);
assert.equal(residents.filter(r=>r.options.dress.child).length,150);
assert.ok(residents.every(r=>!r.options.dress.child||r.task==='school'||r.task==='play'));
assert.equal(new Set(districts.map(l=>l.id)).size,districts.length);
for(const h of houses){
  assert.ok(trailDistance(h.x,h.z)>6&&!waterway(h.x,h.z)&&reserved(h.x,h.z));
  for(const a of [-1,1])for(const b of [-1,1]){
    const h0=getTerrainHeight(h.x+a*h.d/2,h.z+b*h.w/2);
    assert.ok(Math.abs(h0-h.y)<.01,'foundation '+h.id+' '+h0+' expected '+h.y);
  }
}
console.log('750 buildings, 1100 named residents and 1100 distinct outfits OK');

// Three.js CPU scene test, with image decoding and 2D canvas drawing stubbed.
const noop=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
T.TextureLoader.prototype.load=()=>new T.Texture();
const bytes=readFileSync('public/villagers.bin');
decodePeople(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const scene=new T.Scene(),tex=getTextures();
const world={interactables:[],npcs:[],train:{s:{active:false}},wallIndex:contactsGrid(),skyUniforms:{rain:{value:0}}};
const box=(x,z,w,d,yaw=0,label)=>world.wallIndex.add({type:'obb',x,z,hw:w/2,hd:d/2,cos:Math.cos(yaw),sin:Math.sin(yaw),label});
const circle=(x,z,r,label)=>world.wallIndex.add({type:'circle',x,z,r,label});
const homes=neighbourhood(scene,tex,box,circle),shops=workshops(scene,world,tex,box,circle);
sites(scene,tex,box,circle);
world.population=population(scene,world,getTerrainHeight,resolveSolidCollisions);
world.tractors=tractors(scene,world);
for(const {x,z} of plots)box(x,z+27,.19,.19);
for(const r of residents.filter(r=>r.tractor===null)){
  const n=Math.ceil(Math.hypot(r.dx,r.dz)/.11)||1;
  for(let i=0;i<=n;i++){
    const x=r.x+i*r.dx/n,z=r.z+i*r.dz/n,q={x,z};
    resolveSolidCollisions(q,.42,world);
    assert.ok(Math.hypot(q.x-x,q.z-z)<.0001,'route '+r.id+' blocked at '+x+','+z);
  }
}
assert.equal(world.interactables.filter(r=>r.type==='shuttle').length,4);
for(const s of world.interactables)assert.ok(districts.some(l=>l.id===s.destination));
console.log('1094 on-foot routes, mill, assembly, launch pad and shuttle stops OK');
assert.equal(tractorFields.length,6);
let prev=course(0);
for(let i=1;i<2200;i++){
  const p=course(i*.1);
  assert.ok(Math.hypot(p.x-prev.x,p.z-prev.z)<=.100001&&Math.abs(p.x)<=8&&Math.abs(p.z)<=21);
  prev=p;
}
const eye=new T.Vector3(493,5,530);
world.tractors(eye,0,0);
const tractor=[...world.wallIndex.near({x:492,z:509})].find(c=>c.label==='Working tractor');
assert.ok(tractor);
const before=tractor.z;
for(let j=0;j<5;j++)world.tractors(eye,.05,.05*j);
assert.ok(tractor.z>before);
const z0=tractor.z;
world.tractors(eye.set(tractor.x,5,tractor.z+3),.05,1);
assert.equal(tractor.z,z0);
world.tractors(eye.set(0,0,0),.05,2);
assert.ok(![...world.wallIndex.near(tractor)].includes(tractor));
console.log('Tractor movement, obstacle stop and grid removal OK');
const player={mesh:{position:eye}};
for(const id of ['sonapur','gaon14','works','apron','line','hangars','tractors']){
  const d=districts.find(l=>l.id===id);
  eye.set(d.x,getTerrainHeight(d.x,d.z+3.5),d.z+3.5);
  const entrance=eye.clone();
  resolveSolidCollisions(entrance,.42,world);
  assert.ok(entrance.distanceTo(eye)<.00001,id+' entrance');
  homes(eye);
  for(let j=0;j<36;j++){
    shops(eye,j*.05);
    updateNPCsAndCollisions(.05,j*.05,world,player,{},noop);
    assert.ok(world.npcs.length<=44);
    for(const n of world.npcs){
      const q=n.pos.clone();resolveSolidCollisions(q,.419,world);
      assert.ok(q.distanceTo(n.pos)<.001,id+' '+n.name);
    }
  }
  if(id!=='hangars')assert.ok(world.npcs.length>0,'population '+id);
  scene.updateMatrixWorld();
  scene.traverseVisible(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite),'scene transform '+id));
}
eye.set(3750,0,3750);homes(eye);world.population(eye,.05,10);
assert.equal(world.npcs.length,0);
assert.equal(world.interactables.filter(i=>i.npcObj).length,0);
console.log('Streamed homes, active workers, moving machines, finite skeletons and unload OK');
