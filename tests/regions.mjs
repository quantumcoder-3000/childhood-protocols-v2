import assert from 'node:assert/strict';
import {catalogue,trees,forestSector,treeBudget} from '../src/forest.js';
import {field,getTerrainHeight,LANDMARKS,resolveSolidCollisions} from '../src/world.js';
import {districts,waterway} from '../src/regions.js';
const w={isNavigableWater:waterway,buildingFootprints:[],groveAnchors:districts};
const models=catalogue(trees);
const ids=new Set();
let total=0,placed=0;
for(let a=-25;a<25;a++)for(let b=-25;b<25;b++){
  total+=treeBudget(a,b);
  if(!process.argv.includes('--all')&&Math.hypot(a+.5,b+.5)>3.3&&!districts.some(p=>Math.floor(p.x/2000)===a&&Math.floor(p.z/2000)===b))continue;
  const sector=forestSector(models,w,getTerrainHeight,LANDMARKS,a,b);
  let n=0;
  for(const items of sector.values())for(const p of items){
    if(p.fallen)continue;
    assert.ok(Math.abs(p.x)<50000&&Math.abs(p.z)<50000);
    n++;ids.add(p.model.id);
  }
  assert.equal(n,treeBudget(a,b),'sector '+a+','+b+' placed '+n);
  placed+=n;
}
assert.equal(total,100000);
assert.ok(ids.size>=500);
console.log('Tree quota',total,'renderable placements checked',placed,'models',ids.size);
assert.ok(field.sample(0,165)<-2.9&&getTerrainHeight(0,165)>2);
const c={type:'obb',x:0,z:0,cos:Math.SQRT1_2,sin:Math.SQRT1_2,hw:4,hd:1};
const pos={x:2.5,z:-1.4};
resolveSolidCollisions(pos,.36,{solidColliders:[c]});
assert.ok((pos.x+pos.z)*c.cos>=1.35999);
console.log('Rotated wall and independent deck/river floor OK');
