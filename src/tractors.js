import * as T from 'three';
import {createHumanCharacter} from './characters.js';
import {residents} from './residents.js';
import {plots} from './rural.js';

// Two straight beds with a headland turn at each end, parameterised in metres.
const radius=8,straight=26,turn=Math.PI*radius,lap=2*(straight+turn);
export function course(distance){
  let d=(distance%lap+lap)%lap;
  if(d<straight)return {x:-radius,z:d-13,yaw:0};
  d-=straight;
  if(d<turn)return {x:-radius*Math.cos(d/radius),z:13+radius*Math.sin(d/radius),yaw:d/radius};
  d-=turn;
  if(d<straight)return {x:radius,z:13-d,yaw:Math.PI};
  const u=(d-straight)/radius;
  return {x:radius*Math.cos(u),z:-13-radius*Math.sin(u),yaw:Math.PI+u};
}
function vehicle(profile,paint){
  const root=new T.Group(),wheels=[];
  const rubber=0x252423,iron=0x484749,yellow=0xf1be48,silver=0xbab5a7;
  const materials=new Map();
  function part(parent,geo,c,x,y,z){
    if(!materials.has(c))materials.set(c,new T.MeshStandardMaterial({color:c,metalness:c===rubber?.03:.44,roughness:c===paint?.38:.74}));
    const obj=new T.Mesh(geo,materials.get(c));obj.castShadow=obj.receiveShadow=true;
    obj.position.set(x,y,z);parent.add(obj);return obj;
  }
  function block(c,x,y,z,w,h,d){return part(root,new T.BoxGeometry(w,h,d),c,x,y,z);}
  function rod(c,x,y,z,r,l){return part(root,new T.CylinderGeometry(r,r,l,14),c,x,y,z);}
  block(iron,0,.71,0,1,.38,3.37);
  block(paint,0,1.132,.85,1.15,.82,1.83);
  block(rubber,0,1.13,1.78,1,.59,.06);
  for(let i=0;i<6;i++)block(silver,0,.891+.093*i,1.818,.91,.025,.025);
  block(iron,0,.69,1.84,1.78,.2,.24);
  for(const s of [-1,1]){
    block(0xfff0ae,s*.426,1.42,1.83,.213,.129,.075);
    block(paint,s*.913,1.58,-.95,.57,.105,1.26);
    block(iron,s*.613,2,-1.17,.078,1.61,.09);
    block(silver,s*.58,1.358,.83,.026,.092,1.56);
    block(0xbe2017,s*.89,1.49,-1.59,.18,.1,.07);
  }
  block(paint,0,2.79,-.67,1.96,.11,1.93);
  block(rubber,0,1.073,-.81,.67,.122,.523);
  block(rubber,0,1.326,-1.08,.58,.55,.129);
  rod(rubber,.434,1.98,1.24,.057,1.23);
  rod(iron,.434,2.577,1.24,.094,.08);
  rod(iron,0,1.38,-.22,.034,.68).rotation.x=-.42;
  part(root,new T.TorusGeometry(.198,.026,6,18),rubber,0,1.66,-.34).rotation.x=1.12;
  for(const s of [-1,1])for(const front of [false,true]){
    const r=front?.45:.731,d=front?.33:.506;
    const w=new T.Group();w.position.set(.972*s,r,front?1.18:-.958);root.add(w);
    wheels.push({w,r});
    for(const [c,k,width] of [[rubber,.97,d],[yellow,.54,d+.032],[iron,.22,d+.071]]){
      part(w,new T.CylinderGeometry(r*k,r*k,width,24),c,0,0,0).rotation.z=Math.PI/2;
    }
    const tread=new T.InstancedMesh(new T.BoxGeometry(d,.076,.104),materials.get(rubber),18);
    for(let j=0;j<18;j++){
      const a=j*Math.PI/9;
      tread.setMatrixAt(j,new T.Matrix4().makeRotationX(a).setPosition(0,Math.cos(a)*r*.954,Math.sin(a)*r*.954));
    }
    w.add(tread);
  }
  block(iron,0,.54,-2.01,.16,.13,1.28);
  block(yellow,0,.434,-2.46,2.92,.181,.47);
  for(let j=-4;j<=4;j++)block(iron,j*.33,.22,-2.55,.098,.44,.105).rotation.x=-.3;
  const driver=createHumanCharacter(profile.options);
  driver.root.position.set(0,.594,-.816);root.add(driver.root);
  const dust=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshBasicMaterial({color:0xc89762,transparent:true,opacity:.178,depthWrite:false}),15);
  root.add(dust);dust.frustumCulled=false;
  function update(d,t,wet,moving){
    driver.animateBoatRide(t,0,0);driver.detail(true);
    for(const {w,r} of wheels)w.rotation.x=d/r;
    dust.visible=moving&&wet<.42;
    if(dust.visible)for(let i=0;i<15;i++){
      const u=(i*.416+t*.91)%1,k=.096+u*.26;
      dust.setMatrixAt(i,new T.Matrix4().makeScale(k,.57*k,k).setPosition(1.2*Math.sin(34*i),.083+u*.68,-2.64-u*1.8));
    }
    dust.instanceMatrix.needsUpdate=true;
  }
  return {root,update};
}
export function tractors(scene,world){
  const fleet=residents.filter(p=>p.tractor!==null).map((r,i)=>({
    profile:r,plot:plots[r.tractor],distance:21+i*16.27,speed:2.28+i*.166,
    collider:{type:'obb',hw:1.54,hd:2.49,label:'Working tractor'},model:null
  }));
  return (eye,dt,t)=>{
    let sound=0;
    for(const [i,c] of fleet.entries()){
      const {plot,collider:b}=c;
      if(Math.hypot(eye.x-plot.x,eye.z-plot.z)>133){
        if(c.model?.root.visible){world.wallIndex.delete(b);c.model.root.visible=false;}
        continue;
      }
      if(!c.model){
        c.model=vehicle(c.profile,[0xc2311c,0x14579c,0xe09b17,0xa62021,0x287854,0x297bb0][i]);
        scene.add(c.model.root);
      }else if(c.model.root.visible)world.wallIndex.delete(b);
      const {root,update}=c.model;root.visible=true;
      function pose(d){
        const a=course(d);
        b.cos=Math.cos(a.yaw);b.sin=Math.sin(a.yaw);
        b.x=plot.x+a.x-.38*b.sin;b.z=plot.z+a.z-.38*b.cos;
        return a;
      }
      const blocked=p=>{
        const x=p.x-b.x,z=p.z-b.z;
        return Math.abs(x*b.cos-z*b.sin)<b.hw+.82&&Math.abs(x*b.sin+z*b.cos)<b.hd+.93;
      };
      const next=c.distance+dt*c.speed;
      let a=pose(next);
      const stop=blocked(eye)||world.npcs.some(n=>blocked(n.pos));
      if(!stop)c.distance=next;
      else a=pose(c.distance);
      root.position.set(plot.x+a.x,5.069,plot.z+a.z);root.rotation.y=a.yaw;
      world.wallIndex.add(b);update(c.distance,t,world.skyUniforms.rain.value,!stop);
      sound=Math.max(sound,Math.max(0,1-Math.hypot(eye.x-b.x,eye.z-b.z)/46)*(stop?.43:1));
    }
    world.tractorNoise=sound;
  };
}
