import {hamlets,townAt,assembly} from './hamlets.js';
import {trailDistance} from './trails.js';
// City centre, rail valley and irrigated terraces. Distances in metres.
export const settlements=[
  [0,-205,'Weavers’ quarter',2],[-35500,-24500,'Western cedar camp',190],
  [32500,18500,'East ridge pastoral village',245],[-22500,40500,'Southern clay hamlet',135],
  [40500,-41500,'High pass caravan camp',336]
];
// Northern coast and hilltop industrial reserve. One unit = one metre.
export const pad={x:0,y:4,z:-48510},mill={x:260,y:9,z:-205};
export const districts=[
 {id:'cycle',name:'Sonapur · Cycle stand',x:hamlets[0].x+60.6,z:hamlets[0].z+32,yaw:-.87,pitch:.13,desc:'Press E beside the rack to borrow a bicycle'},
 {id:'highway',name:'North Cape · Highway junction',x:12.7,z:-48058,yaw:.26,pitch:.06,desc:'Turn west for the high bays or follow the highway north to the pad'},
 {id:'bus',name:'Starbase · Crew stop',x:assembly.x-101,z:assembly.z+45.5,yaw:Math.PI+.33,pitch:.08,desc:'Board the crew bus for Valley Steel or use the stop sign'},
 {id:'freight',name:'North Cape · Freight yard',x:assembly.x+18,z:assembly.z+51,yaw:-1.04,pitch:.12,desc:'Press E beside the freight lorry to drive'},
 {id:'depot',name:'Valley Steel · Depot',x:256.85,z:-142.5,yaw:.98,pitch:.13,desc:'Drive the steel flatbed to the highway'},
 {id:'market',name:'Sonapur · High street',x:hamlets[0].x-60,z:hamlets[0].z+10,yaw:.58,pitch:.087,desc:'Clinic, school, post office and council'},
 {id:'hangars',name:'Starbase · Assembly halls',x:assembly.x+17,z:assembly.z+107,yaw:.155,pitch:-.242,desc:'Three open high bays, prototype ships and overhead cranes'},
 {id:'line',name:'Starbase · Production line',x:assembly.x+5,z:assembly.z+38,yaw:-.28,pitch:-.08,desc:'Walk the workshop floor and catch the shuttle'},
 {id:'tractors',name:'Harvest plain · Tractor crews',x:493,z:527,yaw:-.17,pitch:.09,desc:'Working tractors and field hands'},
 {id:'works',name:'Valley Steel · Machine shop',x:260,z:-171,yaw:-.56,pitch:.04,desc:'Reopened yard and Starbase shuttle'},
 {id:'coast',name:'North Cape · Rocket base',x:106,z:-48342,yaw:.84,pitch:-.303,desc:'Coastal launch complex and the northern sea'},
 {id:'mill',name:'Hillside · Old steel works',x:263,z:-136,yaw:.285,pitch:-.214,desc:'Restored machinery in the old mill yard'},
 {id:'apron',name:'North Cape · Pad access',x:14,z:-48455,yaw:.52,pitch:-.36,desc:'Explore the pad, tower and shoreline on foot'},
 {id:'shore',name:'North Cape · Sea shore',x:38,z:-48619,yaw:0,pitch:.13,desc:'Walk down the beach and swim in the sea'},
 {id:'swim',name:'Blue Pool · Swim & dive',x:-56,z:65,desc:'C to dive, Space to surface'},
 {id:'station',name:'Valley Junction · Platform 1',x:-560,z:396.5,desc:'Passenger hall, signal box and platform'},
 {id:'fields',name:'Harvest plain · 20 crops',x:620,z:527.2,desc:'Visit the crop plots and windmills'},
 ...hamlets.map(v=>({id:v.id,name:v.name+' · Village',x:v.x,z:v.z+19,yaw:-.34,pitch:.07,desc:'Homes, crafts and the village lanes'})),
 ...settlements.map(([x,z,name],i)=>({id:'settle'+i,x,z,name,desc:'Village homes and workshops'}))
];
export function districtLevel(x,z,y){
  const village=townAt(x,z);
  if(village){
    const d=Math.max(Math.abs(x-village.x)-43,Math.abs(z-village.z));
    if(d<198){
      const u=Math.max(0,(d-87)/111);
      return village.y+(y-village.y)*u*u*(3-2*u);
    }
  }
  if(z<-47200){
    const shore=z+48628+Math.min(1,Math.abs(x)/440)*32*Math.sin(x*.007);
    const beach=Math.min(4,Math.max(-26,-.5+.087*shore));
    const u=Math.max(0,Math.min(1,(z+48000)/800));
    const rise=Math.max(0,1-Math.hypot(x-106,z+48338)/103);
    return beach+(y-beach)*u*u*(3-2*u)+17*rise*rise*(3-2*rise);
  }
  const dx=Math.abs(x-mill.x),dz=z-mill.z;
  const r=Math.max(dx-62,Math.abs(dz)-53);
  if(r<90){
    const f=Math.max(0,r/90),back=Math.min(1,Math.max(0,(-dz-20)/53));
    const h=mill.y+back*back*(3-2*back)*24;
    return h+(y-h)*f*f*(3-2*f);
  }
  let d=Math.max(Math.abs(x-620)-180,Math.abs(z-605)-168);
  if(d<68)return 5+(y-5)*Math.max(0,d/68);
  for(const [cx,cz,,h] of settlements){
    const r=Math.max(Math.abs(x-cx),Math.abs(z-cz));
    if(r<175)return h+(y-h)*Math.max(0,(r-88)/87);
  }
  return y;
}
export function reserved(x,z,grass=false){
  if(Math.abs(x-assembly.x)<156&&Math.abs(z-assembly.z)<126)return true;
  const v=townAt(x,z);
  if(v){
    const a=Math.abs(x-v.x),b=Math.abs(z-v.z);
    if(a<120&&b<75&&(!grass||a>=54))return true;
    if(a<56&&b<64&&(!grass||Math.abs(a-14.5)<8||Math.abs(a-42)<8||a<6))return true;
  }
  if(trailDistance(x,z)<(grass?.24:2.1))return true;
  if(Math.abs(x-260)<5&&z>-170&&z<-90)return true;
  if(Math.abs(x-14)<5&&z>-48470&&z<-48283)return true;
  if(z<-48575||Math.abs(x)<155&&z<-48280&&(!grass||Math.abs(x+13)<65&&Math.abs(z-pad.z)<49))return true;
  if(Math.abs(x-mill.x)<(grass?52:62)&&Math.abs(z-mill.z)<(grass?43:80))return true;
  if(Math.abs(x-620)<176&&Math.abs(z-605)<162||Math.abs(x+560)<45&&Math.abs(z-396)<10)return true;
  return settlements.some(([a,b])=>Math.abs(x-a)<(grass?7:43)&&Math.abs(z-b)<69);
}
export function platform(x,z){
  if(Math.abs(x+560)>31)return 0;
  if(z>=397&&z<=402.6)return 2.66;
  if(z>=391&&z<397&&Math.abs(x+560)<2.35)return 1.5+1.16*(z-391)/6;
  return 0;
}
export function waterway(x,z){
  return z<-48575||Math.hypot((x+52)/1.4,z-68)<34||Math.abs(x+52)<9.48&&z>86&&z<158||
    Math.abs(x)<2600&&Math.abs(z-165-55*Math.sin(.004*x))<27;
}
