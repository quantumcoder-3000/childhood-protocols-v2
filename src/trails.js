import {villagePaths,assembly} from './hamlets.js';
import * as T from 'three';
// Shared centrelines for the soil shader, map and vegetation exclusions.
// Spines cross the valley on the existing bridge at x=0. Heights stay on the terrain.
// Only the north highway and the factory approaches use asphalt.
// Smaller paths share the same route graph and retain the earth material.
export const links=[
  [4,[[-225,-336],[-330,-288],[-512,-294],[-685,-506]]],
  [8,[[260,-165],[260,-97],[100,-134],[0,-288]]],
  ...villagePaths,
  [3,[[0,-45],[0,8],[0,55]]],[3,[[0,8],[-50,8]]],
  [8,[[14,assembly.z+72],[assembly.x+72,assembly.z+72],[assembly.x+22,assembly.z+72],[assembly.x,assembly.z+72],[assembly.x,assembly.z+45]]],
  [8,[[assembly.x+22,assembly.z+72],[assembly.x+22,assembly.z+48],[assembly.x+72,assembly.z+48],[assembly.x+72,assembly.z+72]]],
  [5,[[0,-45],[10,-75],[2,-115],[0,-205],[0,-288],[-83,-348],[-225,-336],[-386,-329],[-412,-328]]],
  [4,[[-225,-336],[-278,-441],[-302,-582],[-341,-704],[-332,-754],[-355,-765]]],
  [4,[[10,-75],[43,-80],[72,-58],[92,-68],[135,-85],[212,-88],[260,-97]]],
  [5,[[260,-97],[358,-183],[410,-303],[577,-389],[632,-468]]],
  [4,[[-50,8],[-75,-5],[-89,-77]]],
  [3,[[-50,8],[-44,20],[-46,32]]],
  [4,[[0,55],[0,115],[0,212],[0,261],[63,286],[80,270],[157,282],[327,316],[452,312]]],
  [4,[[63,286],[92,247],[135,201],[135,176]]],
  [5,[[0,261],[-84,276],[-191,302],[-280,335],[-412,338],[-517,362],[-560,375],[-577,388],[-560,391]]],
  [5,[[452,312],[475,391],[530,458],[530,532],[590,532],[620,532],[710,532],[770,532]]],
  ...[470,530,590,650,710,770].map(x=>[3,[[x,470],[x,718]]]),
  ...[470,532,594,656,718].map(z=>[3,[[470,z],[770,z]]]),
  [9,[[0,-288],[88,-382],[155,-665],[146,-1000],[10,-1536],[130,-3320],[-116,-6300],[187,-12200],[-432,-20700],[183,-32500],[-345,-42800],[14,-48000],[14,assembly.z+72],[14,-48300],[14,-48453]]],
  [6,[[-685,-506],[-1100,-760],[-1750,-1470],[-5380,-3450],[-10700,-7980],[-20800,-14600],[-35500,-24320],[-35500,-24500]]],
  [6,[[632,-468],[1120,-550],[1700,-1130],[4970,-4760],[15340,-16700],[29500,-31300],[40500,-41200],[40500,-41500]]],
  [6,[[770,532],[1090,577],[1920,910],[5070,3130],[12200,6250],[22200,13940],[32500,18300],[32500,18500]]],
  [6,[[-577,388],[-642,551],[-683,900],[-875,1700],[-2070,3970],[-6400,12750],[-12370,24200],[-22500,40300],[-22500,40500]]],
  [3,[[14,-48300],[57,-48305],[106,-48338]]],
  [3,[[14,-48453],[53,-48455],[57,-48530],[38,-48616]]]
];
const drawOrder=[...links].sort((a,b)=>a[0]-b[0]);
const cells=new Map();
const key=(i,j)=>i*16384+j;
for(const [width,line] of links){
  for(let k=1;k<line.length;k++){
    const [x,z]=line[k-1],[a,b]=line[k],dx=a-x,dz=b-z;
    const len=Math.hypot(dx,dz),n=Math.ceil(len/32);
    const s={x,z,a,b,dx,dz,width,inv:1/(len*len)};
    for(let j=0;j<=n;j++){
      const u=Math.floor((x+dx*j/n)/64),v=Math.floor((z+dz*j/n)/64);
      for(let i=u-2;i<=u+2;i++)for(let l=v-2;l<=v+2;l++){
        const id=key(i,l);
        if(!cells.has(id))cells.set(id,new Set());
        cells.get(id).add(s);
      }
    }
  }
}
export function trailDistance(x,z,major=false){
  const nearby=cells.get(key(Math.floor(x/64),Math.floor(z/64)));
  if(!nearby)return Infinity;
  let d=Infinity;
  for(const s of nearby){
    if(major&&s.width<6)continue;
    const u=x-s.x,v=z-s.z,t=Math.max(0,Math.min(1,(u*s.dx+v*s.dz)*s.inv));
    const dist=Math.sqrt((u-t*s.dx)**2+(v-t*s.dz)**2);
    d=Math.min(d,dist-s.width*.5);
  }
  return d;
}
// Broad passes allow walking through otherwise very steep mountain cells.
export function gradeRoad(x,z,h,settlements=[]){
  const r=Math.hypot(x,z);
  if(r<1020||z<-48000)return h;
  const d=trailDistance(x,z,true);
  if(d>=88)return h;
  let crest=T.MathUtils.smoothstep(r,1020,2240)*(172+22*Math.sin(.001*x+.0015*z));
  for(const [a,b,,y] of settlements){
    const d=Math.hypot(x-a,z-b);
    if(a!==0&&d<1760)crest=T.MathUtils.lerp(y,crest,T.MathUtils.smoothstep(d,680,1760));
  }
  const amount=T.MathUtils.smoothstep(r,1020,1330)*(1-T.MathUtils.smoothstep(d,22,88));
  return T.MathUtils.lerp(h,crest,amount);
}
export function paintLines(ctx,cx,cz,scale,span,wheelTracks=false){
  ctx.save();ctx.scale(scale,scale);ctx.translate(-cx,-cz);
  ctx.lineCap='round';ctx.lineJoin='round';
  for(const [w,points] of drawOrder){
    ctx.beginPath();let any=false;
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[a,b]=points[j];
      if(Math.max(x,a)<cx-span||Math.min(x,a)>cx+span||Math.max(z,b)<cz-span||Math.min(z,b)>cz+span)continue;
      ctx.moveTo(x,z);ctx.lineTo(a,b);any=true;
    }
    if(!any)continue;
    if(!wheelTracks){ctx.strokeStyle=w>=8?'#ccb991':'#937957';ctx.lineWidth=Math.max(w,1.35/scale);ctx.stroke();continue;}
    if(w>=8){
      // R coverage, B asphalt, G edge paint and broken centre markings.
      ctx.lineCap='round';
      for(const [size,color] of [[w+1.4,'#e30000'],[w,'#ff0080'],[w-1,'#ffff80'],[w-1.6,'#ff0080']]){
        ctx.strokeStyle=color;ctx.lineWidth=size;ctx.stroke();
      }
      ctx.setLineDash([3.5,5]);ctx.lineWidth=.42;ctx.strokeStyle='#ffff80';ctx.stroke();ctx.setLineDash([]);
      continue;
    }
    for(const [size,color] of [[w+.9,'#5c0000'],[w,'#bc0000'],[w-.8,'#ff0000'],[2.25,'#ffff00'],[1.25,'#ff0000']]){
      ctx.lineWidth=size;ctx.strokeStyle=color;ctx.stroke();
    }
  }
  ctx.restore();
}
export function trailTexture(){
  const c=document.createElement('canvas');c.width=c.height=2048;
  const g=c.getContext('2d'),map=new T.CanvasTexture(c),centre=new T.Vector2(Infinity,Infinity);
  map.flipY=false;map.anisotropy=4;
  return {map,centre,update({x,z}){
    if(Math.max(Math.abs(centre.x-x),Math.abs(centre.y-z))<185)return;
    centre.set(Math.round(x/128)*128,Math.round(z/128)*128);
    g.fillStyle='#000';g.fillRect(0,0,2048,2048);
    g.save();g.translate(1024,1024);paintLines(g,centre.x,centre.y,2,522,true);g.restore();map.needsUpdate=true;
  }};
}
