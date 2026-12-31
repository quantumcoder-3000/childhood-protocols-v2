import * as T from 'three';
import {batch} from './sites.js';
import {mill,pad} from './regions.js';
import {assembly} from './hamlets.js';

export function workshops(scene,world,tex,box,circle){
  const steel=(color,metalness=.63,roughness=.43,map)=>new T.MeshStandardMaterial({
    color,metalness,roughness,...(map?{map:tex[map],normalMap:tex[map+'Normal']}:{})});
  const shell=steel(0xdddcd4,.82,.22),seam=steel(0x747c82),rib=steel(0x9eadae,.52,.57);
  const black=steel(0x222729,.22,.64),blue=steel(0x24485a),red=steel(0xb44927);
  const orange=steel(0xe89b26,.41),white=steel(0xf5e3c4,.19),rubber=steel(0x232422,.08,.81);
  const floor=steel(0xb0aa9f,.12,.74,'stucco'),light=steel(0xffebca);
  light.emissive.setHex(0xffc873);light.emissiveIntensity=1.36;
  const zones=[];
  function site(p,range){
    const root=new T.Group();root.position.set(p.x,p.y,p.z);scene.add(root);
    const z={root,p,range,machines:[],rollers:[],...batch(root)};
    zones.push(z);return z;
  }
  function shuttle(z,x,d,destination,label){
    const {p,sign,block}=z;
    block(blue,x,1.7,d,.158,3.4,.158);
    block(orange,x,.56,d,.19,.37,.19);
    block(blue,x,2.96,d,3.72,1.21,.12);
    sign('CREW SHUTTLE',label,x,2.96,d+.074,3.7,'#11475a');
    circle(x+p.x,d+p.z,.15,'Shuttle stop');
    world.interactables.push({id:'link'+destination,type:'shuttle',destination,name:label,
      position:new T.Vector3(x+p.x,p.y+.56,d+p.z),radius:3.6,prompt:'[E] Ride to '+label});
  }
  function press(z,x,d){
    const {root,p,block,drum}=z;
    box(p.x+x,p.z+d,9.28,2.72,0,'Machine line');
    block(blue,x,.45,d,9.18,.78,2.11);
    for(let j=-14;j<=14;j++){
      z.rollers.push(new T.Matrix4().makeTranslation(x+j*.302,.917,d));
    }
    for(const s of [-1,1]){
      block(orange,x+s*1.08,1.72,d-.77,.311,3.44,.38);
      block(seam,x+s*4.25,.84,d, .51,1.68,2.28);
      block(orange,x,.893,d+s*1.018,8.53,.113,.1);
      for(let j=0;j<9;j++)block(black,x+s*(j*.412+.423),.895,d+1.078,.131,.133,.021,-.28);
    }
    block(orange,x,3,d-.18,2.43,.53,1.81);
    block(light,x,2.68,d+.486,1.94,.09,.117);
    drum(seam,x,2.41,d,.25,.25,1.09);
    const ram=new T.Mesh(new T.BoxGeometry(1.77,.52,1.48),rib);
    ram.position.set(x,1.89,d);root.add(ram);
    const parts=new T.InstancedMesh(new T.BoxGeometry(1.45,.188,1.17),shell,4);root.add(parts);
    const flashes=new T.InstancedMesh(new T.BoxGeometry(.027,.084,.032),light,16);root.add(flashes);
    z.machines.push(t=>{
      const cycle=(t*.49+x*.021+10)%1,angle=cycle*2*Math.PI;
      ram.position.y=2.136-.622*Math.pow(.5-.5*Math.cos(angle),3);
      const travel=T.MathUtils.smoothstep(cycle,0,.32)+T.MathUtils.smoothstep(cycle,.68,1);
      const m=new T.Matrix4();
      for(let j=0;j<4;j++)parts.setMatrixAt(j,m.makeTranslation(x+((j+.5*travel+1.5)%4-2)*2,1.144,d));
      parts.instanceMatrix.needsUpdate=true;
      flashes.visible=cycle>.46&&cycle<.715;
      if(flashes.visible){
        for(let i=0;i<16;i++){
          const u=((cycle-.46)*4+i*.061)%1;
          flashes.setMatrixAt(i,m.makeRotationZ(t*5+i).setPosition(x+.64+u*Math.sin(i*4)*.83,1.31+u*2.37-u*u*2.9,d+.71+.536*u));
        }
        flashes.instanceMatrix.needsUpdate=true;
      }
    });
  }

  function finish(z){
    const m=new T.InstancedMesh(new T.CylinderGeometry(.131,.131,1.92,10).rotateX(Math.PI/2),shell,z.rollers.length);
    z.rollers.forEach((mat,i)=>m.setMatrixAt(i,mat));z.root.add(m);
    z.rollers.length=0;z.finish();
  }
  const yard=site(mill,380),cape=site(pad,460),hall=site(assembly,1080);
  for(const s of [-1,1]){
    press(yard,s*10,24);press(cape,s*9,31);
  }
  shuttle(yard,-4,37,'line','Starbase workshop');
  shuttle(hall,-5,39,'works','Valley Steel');
  shuttle(hall,5,39,'apron','North Cape pad');
  shuttle(cape,17,51,'hangars','Starbase hangars');
  const {block,sign,drum,root}=hall;
  const barrier=(x,z,w,d,label)=>box(assembly.x+x,assembly.z+z,w,d,0,label);
  block(floor,0,-.078,0,280,.286,154);
  for(const z of [41,48,65,73])block(white,0,.076,z,277,.019,.131);
  for(let k=-13;k<=13;k++)block(orange,k*10,.078,69,5.28,.024,.17);
  for(const x of [-80,0,80]){
    const id=x<0?'01':x===0?'02':'03',H=x===0?75:67;
    const trim=x===0?red:blue;
    block(rib,x,H/2,-57,71,H,1.05);barrier(x,-57,71,1.15,'Hangar back wall');
    block(rib,x,H,-10,72,1.41,96);
    for(const s of [-1,1]){
      block(rib,x+35*s,H/2,-10,.91,H,95);barrier(x+35*s,-10,1.32,95.6,'Hangar wall');
      block(trim,x+s*32,H/2,37,6,H,1.46);barrier(x+s*32,37,6.2,1.75,'Door rail');
      block(orange,x+s*28.95,3.08,37.1,.33,6.2,1.58);
      for(let j=0;j<=15;j++){
        const d=-55+6*j;
        block(blue,x+s*34.37,H*.5,d,.71,H,.367);
        block(seam,x+s*35.56,H*.5,d,.23,H,.25);
        block(seam,x+s*31.6,H-3.4,d,.41,9.2,.35,s*.76);
        barrier(x+s*34.36,d,.86,.45,'Steel column');
      }
      for(let j=0;j<10;j++)block(white,x+s*32,2+j*5.25,37.76,5.84,.187,.08);
      block(blue,x+32.6*s,H-6,-10,3.74,1.68,93);
      block(orange,x+s*15,.079,-4,.15,.023,76);
      for(let j=0;j<11;j++)block(orange,x+s*22,.081,-47+j*7,12,.025,.133);
      press(hall,x+s*10,27);
    }
    for(let j=0;j<9;j++){
      const d=-53+j*10.5;
      block(blue,x,H-1,d,70,.86,.51);
      for(const dx of [-24,-12,0,12,24])block(light,x+dx,H-1.48,d,7.5,.148,.585);
    }
    block(trim,x,H-4.2,37,70,8.53,1.91);
    block(white,x,H-8.18,38.03,70,.398,.13);
    sign('STARBASE    /    '+id,['HULL SHOP','FINAL ASSEMBLY','PROTOTYPES'][x/80+1],x,H-4.09,38.02,22.3,'#163a4c');
    sign('BAY '+id,'ASSEMBLY',x-32,7.24,37.87,5.46,'#183842');
    // Animated overhead travelling bridge and suspended hook.
    const crane=new T.Group(),kit=batch(crane);
    kit.block(orange,0,0,0,64,2.13,2.21);
    kit.block(black,0,-1.23,0,63,.18,1.54);
    kit.block(red,18,-1.64,0,3.8,1.07,2.6);
    for(const s of [-1,1])kit.block(black,18+s*.59,-7.18,0,.094,11,.094);
    kit.block(orange,18,-12.92,0,1.62,1.53,1.18);
    kit.finish();root.add(crane);
    const hook=new T.Mesh(new T.TorusGeometry(.757,.18,8,20,5.1),black);
    hook.position.set(18,-14.13,0);crane.add(hook);
    hall.machines.push(t=>crane.position.set(x,H-7.98,2+21*Math.sin(t*.136+x)));
  }
  // Different build stages. The dark ceramic side and reflective hull share a profile.
  function ship(x,d,h,n,complete=true){
    const r=4.55,body=h*.745;
    circle(assembly.x+x,assembly.z+d,6.14,'Prototype '+n);
    drum(blue,x,1.37,d,6.08,6.08,2.61);
    drum(orange,x,2.71,d,6.09,6.09,.23);
    const profile=[new T.Vector2(r,2.83),new T.Vector2(r,body)];
    if(complete)for(let i=1;i<=14;i++){
      const u=i/14;profile.push(new T.Vector2(r*Math.sqrt(1-u*u),body+(h-body)*u));
    }
    for(const [side,material] of [[0,shell],[1,complete?black:rib]]){
      const hull=new T.Mesh(new T.LatheGeometry(profile,32,side*Math.PI-.93,Math.PI),material);
      hull.position.set(x,0,d);hull.castShadow=hull.receiveShadow=true;root.add(hull);
    }
    for(let y=3;y<body;y+=1.86)drum(seam,x,y,d,r+.046,r+.046,.081);
    if(complete){
      for(const s of [-1,1])for(const fore of [true,false]){
        const a=fore?.51:1.06,l=fore?5.8:10.63;
        block(s>0?seam:black,x+s*(r+.91),fore?body-1.87:8.9,d,2.37,l,a,s*.245);
        block(black,x+s*(r+.55),fore?body-1.71:9,d+.54,.38,l*.77,.5,s*.245);
      }
      for(const s of [-1,0,1])block(black,x+s*1.04,body+2.12,d+4.51,.81,.52,.138);
    }
    sign('SHIP  '+n,complete?'NORTH CAPE':'HULL TEST',x,body*.65,d+4.69,4.1,'#172430');
    for(const s of [-1,1]){
      const a=x+s*7.77;
      block(blue,a,body*.45,d,.59,body*.9,.75);
      barrier(a,d,.74,.93,'Service platform');
      for(let y=4;y<body*.9;y+=6.42){
        block(orange,a,y,d,4.16,.21,4.48);
        for(const dz of [-2,2])block(orange,a,y+1.06,d+dz,4.16,.095,.09);
      }
    }
  }
  ship(-92,-25,31,'21',false);ship(-68,-18,44,'22');
  ship(0,-6,53,'23');ship(-17,-41,25,'24',false);
  ship(67,-13,49,'25');ship(93,-30,39,'26');ship(90,6,18,'27',false);
  for(const x of [-120,120]){
    block(blue,x,.74,12,10,1.38,34);barrier(x,12,10,34,'Hull cradle');
    for(let j=0;j<12;j++){
      const ring=new T.Mesh(new T.CylinderGeometry(4.43,4.43,2.21,36,1,true),j%3?rib:shell);
      ring.position.set(x,5.83,-1+j*2.29);ring.rotation.x=Math.PI/2;root.add(ring);
    }
  }
  finish(yard);finish(cape);finish(hall);
  return (eye,t)=>{
    let noise=0;
    for(const {root,p,range,machines} of zones){
      const distance=Math.hypot(eye.x-p.x,eye.z-p.z);
      root.visible=distance<range;
      if(distance<196)for(const update of machines)update(t);
      noise=Math.max(noise,Math.max(0,1-distance/(p===assembly?125:65)));
    }
    world.shopNoise=noise;
  };
}
