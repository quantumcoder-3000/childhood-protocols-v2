import {getTerrainHeight,boatChannel} from './world.js';
import {forestSector,brush,trees} from './forest.js';

// The scatter pass needs only the integer id and growth index, never branch geometry.
self.onmessage=({data})=>{
  const {landmarks,buildingFootprints,groveAnchors}=data;
  brush.splice(0,brush.length,...data.brush);
  const world={buildingFootprints,groveAnchors,isNavigableWater:boatChannel};
  const ids=Array.from({length:trees.length*50},(_,id)=>({id,shrub:false}));
  for(const a of [-1,0])for(const b of [-1,0]){
    const rows=[];
    for(const [key,batch] of forestSector(ids,world,getTerrainHeight,landmarks,a,b)){
      for(const item of batch){
        const m=item.matrix.elements;
        rows.push(key,item.x,m[13],item.z,item.model.id,m[0],m[8],m[5],
          Number(item.dry)+2*Number(item.roots)+4*Number(item.fallen));
      }
    }
    const packed=new Float64Array(rows);
    self.postMessage({a,b,packed},[packed.buffer]);
  }
  self.postMessage({done:true});
};
