import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {catalogue,trees,bushes,grow,scatterCell,mask} from '../src/forest.js';
import {getTerrainHeight,field,LANDMARKS} from '../src/world.js';
import {advance,alignment,railDistance} from '../src/rail.js';
import {sweep} from '../src/land.js';
import {decodePeople} from '../src/characters.js';
const world={buildingFootprints:[{x:12,z:-8,w:9,d:6}],isNavigableWater:(x,z)=>Math.hypot(x+52,z-68)<32};
for(const shrub of [false,true]){
  const species=shrub?bushes:trees;
  const models=catalogue(species,shrub);
  const fingerprints=new Set();
  for(const model of models){
    const mesh=grow(model,2);
    const p=mesh.attributes.position;
    assert.ok(p.array.every(Number.isFinite));
    assert.ok(mesh.index.array.every(i=>i<p.count));
    fingerprints.add([...p.array.slice(0,180)].join(','));
    mesh.dispose();
  }
  assert.equal(fingerprints.size,shrub?500:1300);
  const used=new Map();
  for(let i=-34;i<=33;i++)for(let j=-34;j<=33;j++){
    const spots=scatterCell(models,world,getTerrainHeight,LANDMARKS,i,j);
    for(const item of spots){
      assert.ok(railDistance(item.x,item.z)>5);
      if(!item.fallen)used.set(item.model.id,(used.get(item.model.id)||0)+1);
    }
  }
  console.log(species.length+' species, '+fingerprints.size+' distinct geometries, '+used.size+' placed, '+[...used.values()].filter(x=>x>1).length+' reused');
  if(used.size!==models.length) console.log(models.filter(m=>!used.has(m.id)).map(m=>m.id));
  assert.equal(used.size,models.length);
  assert.ok([...used.values()].every(count=>count>1));
  const cell=()=>scatterCell(models,world,getTerrainHeight,LANDMARKS,-3,0).map(s=>[s.x,s.z,s.model.id]);
  assert.deepEqual(cell(),cell());
}
for(const [x,z] of [[0,0],[-52,68],[-560,405],[12,-8],[0,165],[45,32]])assert.equal(mask(x,z,world,getTerrainHeight,LANDMARKS),null);
const track=alignment(getTerrainHeight);let grade=0;
for(let d=0;d<track.length;d+=2){
  const p=track.pose(d);
  grade=Math.max(grade,Math.abs(p.tangent.y));
  assert.ok(Math.abs(p.rot.length()-1)<.0001);
}
assert.ok(track.point(0).distanceTo(track.point(track.length))<.001);
const train={distance:0,speed:0,notch:8,reverser:1,brake:0};
for(let i=0;i<600;i++)advance(train,1/60,0,1,false);
assert.ok(train.slip&&train.speed>3);
train.notch=0;
for(let i=0;i<1800;i++)advance(train,1/60,0,0,true);
assert.equal(train.speed,0);
console.log('Loop',track.length.toFixed(1),'m, max grade',grade.toFixed(4),'wet wheel slip and braking OK');
const pos=new Vector3(),body={grounded:true};
for(const [fn,pass] of [[x=>.6*x,true],[x=>x>.4?.25:0,true],[x=>x>.4?.9:0,false],[x=>x*1.4,false]]){
  pos.set(0,0,0);
  const stopped=sweep(pos,1,0,body,fn,()=>{});
  assert.equal(stopped,!pass);
  assert.ok(pos.y>=fn(pos.x)-1e-5);
}
for(const [i,j] of [[0,0],[-1,-1],[2,-1],[-8,6],[10,10]]){
  const {n,step,values}=field.tile(i,j);
  for(let b=0;b<n;b+=5)for(let a=0;a<n;a+=7){
    const expected=.5*values[b*(n+1)+a]+.25*values[b*(n+1)+a+1]+.25*values[(b+1)*(n+1)+a];
    assert.ok(Math.abs(field.sample(i*500+(a+.25)*step,j*500+(b+.25)*step)-expected)<.001);
  }
}
// Walk the actual stairs and bridge in both directions at bicycle-sized frame deltas.
for(const [x,start,end] of [[6,-16,-21],[0,115,216],[0,216,115]]){
  pos.set(x,getTerrainHeight(x,start),start);
  body.grounded=true;
  for(let i=0;i<100;i++){
    assert.equal(sweep(pos,0,(end-start)/100,body,getTerrainHeight,()=>{}),false);
    assert.ok(body.grounded && Math.abs(pos.y-getTerrainHeight(pos.x,pos.z))<1e-5);
  }
}
const bytes=readFileSync('public/villagers.bin');
const people=decodePeople(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
for(let i=0;i<people.n;i++)assert.ok(Math.abs(people.weights.slice(i*4,i*4+4).reduce((a,b)=>a+b)-1)<1e-5);
console.log('Terrain triangles, slopes, ledges, steps and '+people.n+' skinned vertices OK.');
