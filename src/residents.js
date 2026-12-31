import * as T from 'three';
import {mill,pad} from './regions.js';
import {hamlets,assembly,tractorFields,services} from './hamlets.js';
import {plots} from './rural.js';
import {createHumanCharacter} from './characters.js';

const women='Asha Meera Rupa Shanti Tara Bina Sarita Anu Reena Pooja Kavita Nisha Jaya Maya Rekha Lata Anjali Sunita Radha Kiran'.split(' ');
const men='Ravi Ajay Anil Rahul Nikhil Suresh Hari Arun Rajesh Mohan Raju Arjun Pranav Manoj Amit Kumar Ramesh Dev Shyam Anup'.split(' ');
const families='Roy Das Mandal Singh Sharma Rao Bose Majhi Khan Patel Devi Nair Ghosh Saha Sen Joshi Jana Yadav Pal Kumari Gupta Naik Ali Verma Biswas Shah Dasgupta Dutta Jha Barman Sethi Prasad Kundu Reddy Yasin Kapoor Mishra Menon Malik Batra Patil Ghosal Thakur Gill Bosekar Panda Mondal Ray Khanna Iyer'.split(' ');
const roles={
  carry:['Porter','The morning market is just down this lane.'],
  sell:['Produce seller','Fresh chillies and greens came in at sunrise.'],
  sweep:['Caretaker','The wind blows leaves back faster than I can sweep.'],
  walk:['Neighbour','Take the main road south to the next village.'],
  school:['Student','We walk home together after class.'],
  play:['Child','Race you to the end of our lane!'],
  hoe:['Grower','We turn the soil between the rows before the rains.'],
  drive:['Tractor operator','Give the tractor room to turn.'],
  fit:['Fitter','The steel works supplies the high bays at North Cape.'],
  inspect:['Inspector','We check every shipment before it leaves the yard.'],
  crew:['Shift lead','The shuttle links the steel works, the assembly halls and the pad.']
};
export const residents=[];
function person(site,x,z,task,dx=0,dz=0,yaw=Math.PI,tractor=null){
  const id=residents.length,woman=(id+Math.floor(id/12))%2===1,child=task==='school'||task==='play';
  const first=(woman?women:men)[Math.floor(id/2)%20],last=families[Math.floor(id/40)];
  const helmet=['mill','cape','assembly'].includes(site.id);
  const style=child?'school':helmet?'work':task==='drive'?'shirt':woman?['salwar','sari','salwar','blouse'][Math.floor(id/2)%4]:['kurta','shirt','lungi','shirt'][Math.floor(id/2)%4];
  const color=(offset,s,l)=>new T.Color().setHSL((id*.61803398875+offset)%1,s,l).getHex();
  const border=helmet?(id%3?0xffc444:0xf2f3ed):color(.41,.55,.72);
  const options={woman,seed:801+id,scale:child?.685+.037*(id%4):.908+.017*((id*11)%8),
    age:child?.08:.28+.085*(id%8),skinColor:[0x9d6042,0xb77650,0x814b32,0xba7c52,0x90573d][id%5],
    shirtColor:color(.02,helmet?.32:.43+.07*(id%4),.39+.053*(id%6)),
    pantsColor:color(.257,woman?.5:.29,.21+.055*(id%4)),hatColor:helmet?border:task==='drive'?0xddbc8f:null,
    dress:{style,border,helmet,child,print:helmet?0:Math.floor(id/3)%5,task}};
  const [job,line]=roles[task];
  residents.push({id,task,name:first+' '+last,job,line,site:site.id,tractor,options,yaw,
    x:x+site.x,z:z+site.z,dx,dz,pace:task==='play'?2.15:task==='carry'?.92:1.03+.073*(id%5)});
}
for(const v of hamlets){
  for(const side of [-1,1]){
    person(v,side*5.43,4,'sell',0,0,-side*Math.PI/2);
    person(v,side*5.2,-21,'sweep',0,0,0);
    person(v,side*1.82,11,'school',0,36);
    person(v,side*1.46,-36,'carry',0,38);
    person(v,side*5.6,-47,'walk',0,19);
    person(v,side*29,18,'school',0,36);
    person(v,side*31,-46,'carry',0,52);
    person(v,side*22.5,12,'walk',-side*16,0);
    person(v,side*32,-15,'sweep',0,0,side*Math.PI/2);
    person(v,side*28,-12,'play',-side*24,0);
    person(v,side*2.3,-52,'walk',0,29);
    person(v,side*26,37,'sweep');
  }
}
for(const [i,p] of plots.entries()){
  const region={...p,id:'fields'};
  person(region,-10,26.53,'hoe');
  if(tractorFields.includes(i))person(region,0,0,'drive',0,0,0,i);
  else person(region,11,-26.27,i%3?'hoe':'carry',i%3?0:10,0,0);
}
const yard={...mill,id:'mill'},cape={...pad,id:'cape'},bays={...assembly,id:'assembly'};
for(const s of [-1,1]){
  for(const x of [7,10,13])person(yard,x*s,26.04,x===10?'inspect':'fit');
  person(yard,s*4,30,'carry',s*13,0);
  person(yard,s*18,34,'crew',-s*15,0);
  person(yard,s*3,20,'inspect');
  person(yard,s*21,32,'sweep');
  person(yard,s*16,21,'crew',-s*10,0);
  for(const x of [6,9,12])person(cape,x*s,33.09,x===9?'inspect':'fit');
  person(cape,s*4,38,'carry',s*19,0);
  person(cape,s*20,17,'inspect');
  person(cape,s*15,20,'crew',-s*11,0);
}
for(const bay of [-80,0,80]){
  for(const s of [-1,1]){
    for(const x of [7,10,13])person(bays,bay+s*x,29.05,x===10?'inspect':'fit');
    person(bays,bay+s*21,34,'carry',-s*16,0);
    person(bays,bay+s*19,-1,'crew',0,24);
  }
}
person(bays,-3,45,'crew',-47,0);
person(bays,3,45,'crew',47,0);

// Town staff all stand on the public side of their counters. The service lanes
// remain clear for pedestrians and cyclists.
for(const s of services){
  person(s.v,s.side*68.72,s.z-s.v.z,s.task,0,0,s.side*Math.PI/2);
  Object.assign(residents.at(-1),{job:s.job,line:s.line,workplace:s.name});
  if([0,1,2,5,6,7].includes(s.j)){
    const [job,task,line]=({
      0:['School attendant','sweep','The school bell rings at eight.'],
      1:['Pharmacist','inspect','The next delivery comes from the district hospital.'],
      2:['Post carrier','carry','My round covers both of the outer lanes.'],
      5:['Warehouse porter','carry','These sacks came from the harvest plain.'],
      6:['Milk collector','carry','I collect the empty cans and bring them back here.'],
      7:['Bicycle repairer','fit','The dynamo powers your light at night.']
    })[s.j];
    person(s.v,s.side*(task==='carry'?66.5:68.72),s.z-s.v.z+4.36,task,0,task==='carry'?9:0,s.side*Math.PI/2);
    Object.assign(residents.at(-1),{job,line,workplace:s.name});
  }
}

// Profiles are persistent. Only initialise nearby skinned meshes, at most two per frame.
export function population(scene,world,height,resolve){
  const live=new Map(),walking=residents.filter(p=>p.tractor===null);
  function attach(p){
    const rig=createHumanCharacter(p.options),pos=rig.root.position;
    const u=p.dx||p.dz?((p.id*17)%31)/31:0;
    pos.set(p.x+p.dx*u,0,p.z+p.dz*u);
    pos.y=height(pos.x,pos.z);resolve(pos,.42,world);
    rig.root.rotation.y=p.yaw;scene.add(rig.root);
    const npc={id:'local'+p.id,worker:true,profile:p,name:p.name,line:p.line,bumpCooldown:0,stateTimer:0,
      pos,rig,phase:p.id*.89,forward:p.id%3!==0,anchor:!p.dx&&!p.dz,stall:0};
    npc.target={type:'citizen',id:npc.id,position:pos,radius:2.32,name:p.name,npcObj:npc,mesh:rig.root,
      prompt:'[E] '+p.name+' · '+p.job+(p.workplace?' • '+p.workplace:'')};
    live.set(p.id,npc);world.npcs.push(npc);world.interactables.push(npc.target);
  }
  function detach(n){
    scene.remove(n.rig.root);n.rig.dispose();live.delete(n.profile.id);
    world.npcs.splice(world.npcs.indexOf(n),1);world.interactables.splice(world.interactables.indexOf(n.target),1);
  }
  let elapsed=1,queue=[],lastX=Infinity,lastZ=Infinity;
  return (p,dt,time)=>{
    elapsed+=dt;
    if(elapsed>.32||Math.abs(p.x-lastX)+Math.abs(p.z-lastZ)>15){
      elapsed=0;lastX=p.x;lastZ=p.z;
      const distance=r=>Math.hypot(p.x-r.x-r.dx*.5,p.z-r.z-r.dz*.5)-.5*Math.hypot(r.dx,r.dz);
      for(const n of live.values())if(distance(n.profile)>86)detach(n);
      queue=walking.filter(r=>!live.has(r.id)&&Math.abs(p.x-r.x)<138&&Math.abs(p.z-r.z)<138&&distance(r)<72)
        .sort((a,b)=>distance(b)-distance(a));
    }
    for(let j=0;j<2&&queue.length&&live.size<44;j++)attach(queue.pop());
    for(const n of live.values()){
      const {profile:r,rig,pos}=n,near=pos.distanceToSquared(p)<22*22;
      rig.detail(near);
      n.stateTimer-=dt;
      const t=time+n.phase*.113;
      if(n.stateTimer>0){
        if(n.state==='Reacting'){
          rig.root.rotation.y=Math.atan2(p.x-pos.x,p.z-pos.z);rig.animateWave(t);
        }else if(r.task==='carry')rig.animateCarry(t,false);
        else rig.animateIdle(t);
        continue;
      }
      if(n.anchor){
        rig.root.rotation.y=r.yaw;rig.animateWork(t,r.task);
        continue;
      }
      const dx=r.x+(n.forward?r.dx:0)-pos.x,dz=r.z+(n.forward?r.dz:0)-pos.z;
      const d=Math.hypot(dx,dz),step=Math.min(r.pace*dt,d);
      if(d<.12||n.stall>.65){
        n.forward=!n.forward;n.state='Rest';n.stateTimer=.67+r.id%3*.46;n.stall=0;
        continue;
      }
      const a=Math.atan2(dx,dz)-rig.root.rotation.y;
      rig.root.rotation.y+=Math.atan2(Math.sin(a),Math.cos(a))*(1-Math.exp(-dt*8));
      const ox=pos.x,oz=pos.z;
      const steps=Math.max(1,Math.ceil(step/.088));
      for(let i=0;i<steps;i++){
        pos.x+=dx/d*step/steps;pos.z+=dz/d*step/steps;
        resolve(pos,.42,world);
      }
      const moved=Math.hypot(pos.x-ox,pos.z-oz);
      n.stall=moved<step*.24?n.stall+dt:0;
      pos.y=height(pos.x,pos.z);n.phase+=moved*4.6;
      if(r.task==='carry')rig.animateCarry(n.phase,true);
      else rig.animateWalk(n.phase,r.pace>2?1.1:.8);
    }
  };
}
