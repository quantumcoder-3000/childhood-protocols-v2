import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {unpack} from '../src/sites.js';
import {links,trailDistance} from '../src/trails.js';
import {field,getTerrainHeight,contactsGrid,resolveSolidCollisions} from '../src/world.js';
import {waterway,mill,pad,reserved,districts} from '../src/regions.js';
import {plots,crops} from '../src/rural.js';

for(const [id,h] of [['foundry',32],['starbase',145]]){
  const data=gunzipSync(readFileSync('public/'+id+'.bin'));
  const geo=unpack(data);
  assert.ok(geo.boundingBox.max.y>=h);
  assert.equal(geo.groups.reduce((a,g)=>a+g.count,0),geo.index.count);
  assert.ok(geo.attributes.position.array.every(Number.isFinite));
  assert.ok(geo.attributes.normal.array.every(Number.isFinite));
  assert.throws(()=>unpack(data.subarray(0,400)));
  console.log(id,geo.attributes.position.count,'vertices',geo.index.count/3,'triangles');
}
for(const [site,w,d] of [[pad,46,45],[mill,41,16]]){
  for(let x=-w;x<=w;x+=3)for(let z=-d;z<=d;z+=3){
    assert.ok(Math.abs(field.sample(site.x+x,site.z+z)-site.y)<1e-6);
    assert.ok(reserved(site.x+x,site.z+z));
  }
}
for(const l of districts)assert.ok(Number.isFinite(getTerrainHeight(l.x,l.z+3.5)));
assert.ok(waterway(38,-48651)&&field.sample(38,-48651)<-2);
assert.ok(getTerrainHeight(38,-48615)>-.5);
assert.equal(getTerrainHeight(0,pad.z),4.085);
assert.equal(new Set(crops.map(c=>c[0])).size,20);
for(const p of plots)assert.equal(getTerrainHeight(p.x,p.z),5.06);
console.log('Both site foundations, shoreline and all twenty fields OK');
for(const [width,line] of links)for(const [x,z] of line){
  assert.ok(trailDistance(x,z)<=-width/2+.001);
  assert.ok(reserved(x,z));
}
const wallIndex=contactsGrid(),treeIndex=contactsGrid();
const c={type:'obb',x:-33,z:2,hw:4,hd:3,cos:1,sin:0};
wallIndex.add(c);
const trunk={x:31.98,z:2,r:.66};
treeIndex.add(trunk);
const foot={x:32.11,z:2};
resolveSolidCollisions(foot,.36,{wallIndex,treeIndex,treeSolids:true,solidColliders:[c]});
assert.ok(foot.x>=32.999);
treeIndex.delete(trunk);
assert.equal([...treeIndex.near(foot)].length,0);
const atWall={x:-28.97,z:2};
resolveSolidCollisions(atWall,.36,{wallIndex,solidColliders:[c]});
assert.ok(atWall.x>=-28.64);
console.log(links.length,'trail lines and collision index boundaries OK');
