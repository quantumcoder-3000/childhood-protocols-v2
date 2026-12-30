import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getTextures } from './textures.js';

const parents=[-1,0,1,2,1,4,5,0,7,8,1,10,11,0,13,14];
const V=THREE.Vector3;
let people;
export function decodePeople(buffer){
  const [n,len]=new Uint32Array(buffer,0,2);
  const index=new Uint16Array(buffer,8,len);
  let at=8+2*len;
  const ids=new Uint8Array(n*4),weights=new Float32Array(n*4);
  for(let i=0;i<n;i++,at+=8){
    ids.set(new Uint8Array(buffer,at,4),i*4);
    for(let j=0;j<4;j++)weights[i*4+j]=new Uint8Array(buffer,at+4+j,1)[0]/255;
  }
  const parts=new Uint8Array(buffer,at,n);at+=n;
  const shapes=Array.from({length:3},()=>{
    const a=new Int16Array(buffer,at,3*(n+19));at+=a.byteLength;
    return Float32Array.from(a,x=>x/10000);
  });
  return people={n,index,ids,weights,parts,shapes};
}
export async function loadPeople(){
  const result=await fetch('/villagers.bin');
  if(!result.ok)throw Error('Missing character library');
  decodePeople(await result.arrayBuffer());
}
const sphere=new THREE.SphereGeometry(1,14,10);
function surface(color,roughness=.83){return new THREE.MeshStandardMaterial({color,roughness});}
export function createHumanCharacter(options={}){
  const {n,index,ids,weights,parts,shapes}=people;
  const seed=options.seed||0, phase=seed*1.817;
  const woman=options.woman,age=options.age||0;
  const coords=shapes[0].map((v,i)=>THREE.MathUtils.lerp(v,shapes[woman?1:2][i],woman?1:age));
  const xyz=coords.slice(57),rgb=new Float32Array(n*3),uv=new Float32Array(n*2);
  const tones=[options.skinColor||[0xa56946,0xc2875d,0x925839,0xb77753][seed%4],options.shirtColor||0xad5035,options.pantsColor||0x223241,options.bootColor||0x281c19,0x8b4237].map(x=>new THREE.Color(x));
  for(let i=0;i<n;i++){
    const x=xyz[i*3],y=xyz[i*3+1],z=xyz[i*3+2],part=parts[i];
    const fabric=part===1||part===2;
    if(y>1.53)xyz[3*i]*=1+.055*Math.sin(phase);
    const shade=fabric?.89+.065*Math.sin(106*y+21*x)+.05*Math.sin(115*z+72*y):1;
    const col=tones[part].clone().multiplyScalar(shade);
    if(part===1&&y<.966)col.multiplyScalar(.58);
    if(part===1&&z>.07&&Math.abs(x)<.008)col.multiplyScalar(.44);
    col.toArray(rgb,i*3);
    uv.set([(x+z*.53)*4,y*4],2*i);
  }
  const root=new THREE.Group(),geo=new THREE.BufferGeometry();
  for(const [name,array,size] of [['position',xyz,3],['normal',new Float32Array(n*3),3],['color',rgb,3],['uv',uv,2],['skinIndex',ids,4],['skinWeight',weights,4]]){
    geo.setAttribute(name,new THREE.BufferAttribute(array,size));
  }
  geo.setIndex(new THREE.BufferAttribute(index,1));geo.computeVertexNormals();
  const tex=getTextures();
  const cloth=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79,bumpMap:tex.fabricBump,bumpScale:.0005});
  const mesh=new THREE.SkinnedMesh(geo,cloth);
  root.add(mesh);
  const joints=Array.from({length:19},(_,i)=>new V().fromArray(coords,i*3));
  const bones=parents.map(()=>new THREE.Bone());
  bones.forEach((b,i)=>{
    const p=parents[i];b.position.copy(joints[i]);
    if(p>=0)b.position.sub(joints[p]);
    (p<0?mesh:bones[p]).add(b);
  });
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow=mesh.receiveShadow=true;
  mesh.boundingSphere=new THREE.Sphere(new V(0,1,0),1.5);
  const [hips,torsoGroup,neck,head]=bones;
  const scale=options.scale||(.963+.047*Math.cos(phase));
  root.scale.set(scale*(1+.055*Math.cos(phase)),scale,scale);
  function shape(parent,g,m,x,y,z,w=1,h=1,d=1){
    const item=new THREE.Mesh(g,m);
    item.position.set(x,y,z);item.scale.set(w,h,d);item.castShadow=true;
    parent.add(item);return item;
  }
  const leatherMat=surface(0x39241a),soleMat=surface(0xc7b698),shirtMat=surface(options.shirtColor||0x853221);
  let pack;
  if (options.backpack) {
    const canvasMat = new THREE.MeshStandardMaterial({
      color:0x816344, roughness:.92, bumpMap:tex.fabricBump, bumpScale:.012
    });
    pack = new THREE.Group();
    torsoGroup.add(pack);
    pack.position.set(0,.161,-.174);
    function piece(x,y,z,w,h,d,m=canvasMat,r=.018) {
      const part = new THREE.Mesh(new RoundedBoxGeometry(w,h,d,3,r),m);
      part.castShadow=part.receiveShadow=true;
      part.position.set(x,y,z);
      pack.add(part);
      return part;
    }
    piece(0,0,0,.335,.43,.19,canvasMat,.05);
    piece(0,.107,-.082,.34,.164,.07,canvasMat,.03);
    piece(0,-.098,-.108,.265,.155,.077,canvasMat,.025);
    piece(0,-.055,-.15,.265,.056,.016,leatherMat);
    const metal=new THREE.MeshStandardMaterial({color:0xc19d6e,roughness:.5,metalness:.74});
    for(const side of [-1,1]) {
      piece(side*.125,.173,.115,.045,.191,.25,leatherMat).rotation.x=-.23;
      piece(side*.103,.108,-.121,.033,.219,.022,leatherMat);
      piece(side*.103,.055,-.138,.043,.038,.012,metal);
      piece(side*.14,-.108,.04,.038,.225,.171,leatherMat);
    }
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(.043,.043,.49,18),soleMat);
    roll.position.set(.193,.035,-.03);
    pack.add(roll);
    for(const y of [-.09,.14]){
      const tie=new THREE.Mesh(new THREE.CylinderGeometry(.046,.046,.032,16),leatherMat);
      tie.position.set(.193,y,-.03);
      pack.add(tie);
    }
    const hood = new THREE.Mesh(new THREE.TorusGeometry(.117,.047,9,25),shirtMat);
    hood.rotation.x=1.3;
    hood.position.set(0,.352,-.035);
    torsoGroup.add(hood);
  }

  const hair=surface(options.hairColor||0x211914),white=surface(0xe3c9ab,.35),iris=surface(0x301c11,.19);
  const eyes=[];
  for(const side of [-1,1]){
    const e=joints[side>0?16:17].clone().sub(joints[3]);
    const lid=new THREE.Group();head.add(lid);lid.position.copy(e);eyes.push(lid);
    shape(lid,sphere,white,0,0,.005,.0146,.0108,.0138);
    shape(lid,sphere,iris,0,.0004,.017,.006,.0064,.0027);
    shape(head,sphere,hair,e.x,e.y+.021,e.z+.021,.022,.0037,.0039).rotation.z=-side*.14;
    if(options.glasses)shape(head,new THREE.TorusGeometry(.022,.0019,5,18),hair,e.x,e.y,e.z+.031);
  }
  const hairPieces=[];
  function lock(x,y,z,w,h,d,angle){
    const g=sphere.clone().scale(w,h,d).rotateZ(angle).translate(x,y,z);
    hairPieces.push(g);
  }
  const top=joints[18].y-joints[3].y;
  lock(0,top-.057,-.026,.098,.074,.107,0);
  lock(0,top-.096,-.081,.086,.097,.053,0);
  for(let i=0;i<28;i++){
    const a=i*2.4, f=(i+.5)/28;
    lock(.081*Math.sin(a)*Math.sqrt(f),top-.062*f+.005*Math.sin(i*9),-.015+.095*Math.cos(a)*Math.sqrt(f),
      .026+.01*Math.cos(i),.027+.008*Math.sin(phase),.039,.5*Math.sin(a+phase));
  }
  if(woman)lock(0,.043,-.103,.074,.093,.065,0);
  const locks=shape(head,mergeGeometries(hairPieces),hair,0,0,0);
  if(options.hatColor){
    const hat=surface(options.hatColor);
    locks.scale.y=.89;
    shape(head,new THREE.CylinderGeometry(.135,.14,.011,24),hat,0,top-.058,-.01);
    shape(head,new THREE.CylinderGeometry(.094,.116,.09,24),hat,0,top-.012,-.01);
  }
  for(const i of [9,15]){
    shape(bones[i],new RoundedBoxGeometry(.112,.09,.265,2,.035),leatherMat,0,-.014,.067);
    shape(bones[i],new RoundedBoxGeometry(.117,.022,.271,2,.009),soleMat,0,-.056,.067);
  }
  // Public animation calls set targets. Exponential smoothing handles state transitions.
  let last=0;
  const poses=bones.map(()=>new THREE.Euler());
  function animate(mode,t=0,speed=0,steer=0){
    const now=performance.now()/1000,dt=Math.max(.001,Math.min(.08,now-last)),mix=last?1-Math.exp(-dt*(speed>1?32:23)):1;
    last=now;
    for(const p of poses)p.set(0,0,0);
    const swim=mode==='swim';
    if(pack)pack.visible=!swim;
    const walk=mode==='walk'||(mode==='carry'&&speed>0),bike=mode==='bike',boat=mode==='boat',jump=mode==='jump';
    const run=walk&&speed>1, stride=run?.87:.5;
    const breath=Math.sin(now*2.35+phase);
    const bob=walk?(run?.042:.023)*Math.abs(Math.cos(t))-.019:0;
    const h=bike?.78:boat?.55:joints[0].y+bob;
    hips.position.y=THREE.MathUtils.lerp(hips.position.y,h,mix);
    hips.position.x=walk?.019*Math.sin(t):.005*breath;
    poses[0].y=walk?Math.sin(t)*.088:0;
    poses[0].z=walk?Math.cos(t)*.041:0;
    poses[1].set(bike?.43:boat?.14:jump?.17:run?.25:walk?.085:.012*breath,
      walk?-.21*Math.sin(t):steer*.14,-poses[0].z*.6);
    poses[2].x=-poses[1].x*.5;
    poses[3].set(-poses[1].x*.32+.015*breath,walk?.075*Math.sin(t):.12*Math.sin(now*.73+phase)+steer*.15,.015*breath);
    for(const [s,i] of [[1,4],[-1,10]]){
      const a=t+(s<0?Math.PI:0),swing=Math.sin(a),lift=Math.max(0,-Math.cos(a));
      const leg=poses[i+3],knee=poses[i+4],ankle=poses[i+5];
      const arm=poses[i],elbow=poses[i+1];
      arm.z=s*.035;elbow.x=-.14;
      if(walk){
        knee.x=.07+lift*(run?1.39:.79);
        leg.x=stride*swing-knee.x*.49;
        ankle.x=-(leg.x+knee.x)*.83+lift*.25;
        arm.x=-stride*swing*.92+(run?.41:.05);elbow.x=run?-1.1:-.28-.17*Math.max(0,swing);
      }else if(bike){
        // Two-link IK follows the crank circle in the rider's sagittal plane.
        const y=h-(.33+.11*Math.cos(a)+.065-.22)/scale;
        const z=(.05+.11*Math.sin(a)-.065)/scale;
        const angle=Math.acos(THREE.MathUtils.clamp(Math.hypot(y,z)/.852,0,1));
        leg.x=-angle-Math.atan2(z,y);knee.x=2*angle;ankle.x=-leg.x-knee.x;
        arm.x=-.91;elbow.x=-.55;
      }else if(jump){
        leg.x=s>0?-.93:-.32;knee.x=.81;arm.x=s*.55;arm.z=s*.49;elbow.x=-.6;
      }else if(boat){
        leg.x=-1.19;knee.x=1.12;arm.x=-.76;elbow.x=-.5;
      }else{
        leg.x=-.035;knee.x=.068;arm.x=.025*breath*s;
      }
      if(mode==='carry'){arm.x=-.98;elbow.x=-.62;}
      if(mode==='wave'&&s<0){arm.x=-2.17;arm.z=-.44+.23*Math.sin(now*9);elbow.x=-.63;}
    }
    if(swim){
      poses[0].x=1.21+.075*Math.sin(2*t);
      poses[1].x=.11;poses[2].x=-.39;poses[3].x=-.43;
      for(const [s,i] of [[1,4],[-1,10]]){
        const a=t+(s===1?0:Math.PI);
        poses[i].set(-1.57-1.43*Math.cos(a),.04,s*(.22+.72*Math.max(0,Math.sin(a))));
        poses[i+1].x=-.58-.46*Math.sin(a);
        poses[i+3].x=-.16+.28*s*Math.sin(2*t);
        poses[i+4].x=.24+.21*s*Math.cos(2*t);poses[i+5].x=.35;
      }
    }
    for(let i=0;i<bones.length;i++){
      const r=bones[i].rotation,p=poses[i];r.set(r.x+(p.x-r.x)*mix,r.y+(p.y-r.y)*mix,r.z+(p.z-r.z)*mix);
    }
    for(const eye of eyes)eye.scale.y=Math.min(1,.06+Math.abs((now+phase+100)%4.26-2.1)*14);
  }
  return {root,hips,torsoGroup,headGroup:head,
    animateIdle:t=>animate('idle',t),animateWalk:(t,v)=>animate('walk',t,v),
    animateBikeRide:(t,v)=>animate('bike',t,1,v),animateBoatRide:(t,v,r)=>animate('boat',t,v,r),
    animateCarry:(t,w)=>animate('carry',t,w?.8:0),animateWave:t=>animate('wave',t),
    animateSwim:t=>animate('swim',t),animateJump:v=>animate('jump',v)};
}
