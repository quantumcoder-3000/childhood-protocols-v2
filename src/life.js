import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { settlements } from './regions.js';
const V=T.Vector3;
const skin=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,side:T.DoubleSide});
function sculpt(){
  const batch=[];
  function ellipsoid(c,x,y,z,w,h,d,rx=0,rz=0){
    const g=new T.SphereGeometry(1,9,6).scale(w,h,d).rotateX(rx).rotateZ(rz).translate(x,y,z);
    const a=new Float32Array(g.attributes.position.count*3),col=new T.Color(c);
    for(let i=0;i<a.length;i+=3)col.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));batch.push(g);
  }
  return [ellipsoid,()=>{const mesh=new T.Mesh(mergeGeometries(batch),skin);mesh.castShadow=true;return mesh;}];
}
function animal(kind){
  const [part,finish]=sculpt(),root=new T.Group();
  const cow=kind==='cow',goat=kind==='goat',hen=kind==='hen',dog=kind==='dog',sheep=kind==='sheep';
  const color=cow?0xa75a31:goat?0x704836:hen?0xac5526:dog?0xad8142:0xe4d9ba;
  const dark=0x2a1e15,white=0xf3e5c9;
  part(color,0,.8,0,sheep?.41:.325,.36,.69);
  if(cow){
    part(white,.02,.82,-.29,.34,.37,.31);
    part(white,-.08,.79,.29,.29,.35,.22);
    part(0xc98777,0,.49,-.34,.19,.11,.21);
  }
  part(color,0,1.01,.46,.22,.42,.25,.58);
  const face=sheep?dark:color;
  part(face,0,1.25,.69,.205,.228,.275);
  part(hen?0xf0ae32:cow?0xe4a98b:dark,0,1.16,.916,hen?.085:.163,.102,hen?.21:.145);
  if(hen)part(0xc32c1c,0,1.478,.72,.056,.106,.142);
  for(const s of [-1,1]){
    part(0x120d0a,s*.145,1.307,.872,.034,.036,.035);
    if(!hen)part(color,s*.219,1.34,.61,.135,dog?.158:.06,.088,0,s*.33);
    if(cow||goat)part(0xdcc7a4,s*.166,1.492,.62,.049,goat?.226:.15,.051,-.56,-s*.34);
    if(hen)part(0x6e3723,s*.256,.84,-.12,.124,.25,.54,.28);
  }
  part(dark,0,dog||hen?1.13:.725,-.716,.054,hen?.39:.32,hen?.15:.063,dog||hen?-.61:.25);
  const body=finish();root.add(body);
  const legs=[];
  for(let i=0;i<(hen?2:4);i++){
    const [p,end]=sculpt();
    p(hen?0xe79831:color,0,-.235,0,hen?.032:.092,.29,.1);
    p(hen?0xe79831:dark,0,-.529,.036,.078,.066,.122);
    const leg=end();leg.position.set(i%2?.19:-.19,.59,hen?0:i<2?.39:-.38);
    legs.push(leg);root.add(leg);
  }
  root.scale.setScalar(cow?1.08:dog?.46:hen?.29:goat?.63:.68);
  return {root,body,legs,kind};
}
export function wildlife(scene,world,height,bed){
  const livestock=[],school=[],pool=new T.Group();scene.add(pool);
  const towns=[[0,0],...settlements,[620,605],[-560,399]];
  for(const [idx,[cx,cz]] of towns.entries()){
    const kinds=idx===0?['dog','hen','hen','goat']:idx===7?['dog']:['cow','goat','sheep','hen','dog'];
    for(const [k,kind] of kinds.entries()){
      const pet=animal(kind);
      const x=idx===0?[-4.9,4.9,5.2,-5][k]:idx===6?590:idx===7?-572:cx+(k%2?5:-5);
      const z=idx===0?[4,14,16,24][k]:idx===6?586+k*6:idx===7?400:cz+k*9-16;
      scene.add(pet.root);livestock.push({...pet,x,z});
    }
  }
  for(let i=0;i<4;i++){
    const [p,finish]=sculpt();
    const c=[0x439ba4,0xc98839,0x759953,0x305f75][i];
    p(c,0,0,0,.085,.13,.34);
    p(0xc5d3a8,0,-.05,.045,.073,.086,.24);
    for(let k=0;k<6;k++)p(0x2f4736,.015,.042,.165-k*.069,.071,.066,.019);
    for(const s of [-1,1]){
      p(0x110d18,s*.061,.035,.202,.018,.02,.02);
      p(0xc79943,0,s*.065,-.338,.023,.058,.15,s*.72);
      p(c,s*.086,-.015,0,.012,.05,.095,.48);
    }
    const fish=finish();
    for(let j=0;j<10;j++){const f=fish.clone();f.castShadow=false;pool.add(f);school.push(f);}
  }
  const [plant,done]=sculpt();
  for(let j=0;j<8;j++)plant([0x2d732f,0x629643,0x339577][j%3],.13*Math.sin(j),.34,.14*Math.cos(j),.042,.28+.13*Math.sin(2*j),.026,.55*Math.sin(j),.42*Math.cos(j));
  const weeds=new T.InstancedMesh(done().geometry,skin,530);
  const stone=new T.InstancedMesh(new T.DodecahedronGeometry(),new T.MeshStandardMaterial({color:0x78745a,roughness:.91}),210);
  const pads=new T.InstancedMesh(new T.CylinderGeometry(.23,.21,.015,14),new T.MeshStandardMaterial({color:0x426f36}),85);
  const o=new T.Object3D();
  for(const [k,m] of [weeds,stone,pads].entries()){
    pool.add(m);
    for(let i=0;i<m.count;i++){
      const r=k===2?20+5*Math.sin(i):Math.sqrt((i*79.35)%97/97)*26;
      const a=i*2.4+k*9,x=-52+1.32*r*Math.cos(a),z=68+r*Math.sin(a);
      o.position.set(x,k===2?-.48:bed(x,z)-.036,z);
      const scale=.86+.45*Math.sin(i*81);
      o.scale.setScalar(k===1?scale*.48:scale);
      if(k===1)o.scale.y*=.53;
      o.rotation.y=a;o.updateMatrix();m.setMatrixAt(i,o.matrix);
    }
  }
  return (eye,t)=>{
    for(const [i,p] of livestock.entries()){
      const obj=p.root;obj.visible=Math.hypot(eye.x-p.x,eye.z-p.z)<72;
      if(!obj.visible)continue;
      const a=t*.41+i*2.1,s=Math.sin(a),walk=Math.abs(Math.cos(a));
      const x=p.x+.58*Math.cos(a),z=p.z+s*(p.z===400?.61:2.12);
      obj.position.set(x,height(x,z),z);
      obj.rotation.y=Math.atan2(-.58*s,2.12*Math.cos(a));
      p.legs.forEach((leg,k)=>leg.rotation.x=[1,-1,-1,1][k]*.47*walk*Math.sin(t*6));
      p.body.rotation.x=.14*(1-walk)*Math.sin(t*2.3);
    }
    pool.visible=Math.hypot(eye.x+52,eye.z-68)<100;
    if(!pool.visible)return;
    for(const [i,f] of school.entries()){
      const a=i*.57+t*(.32+.05*(i%4)),r=3+i%6;
      const x=-54+Math.sin(a)*r,z=67+Math.cos(a)*r*.78;
      f.position.set(x,Math.max(bed(x,z)+.46,-1.55-i%6*.42+.23*Math.sin(a*3)),z);
      f.rotation.y=Math.atan2(Math.cos(a),-.78*Math.sin(a))+.16*Math.sin(t*10+i);
      f.scale.setScalar(.59+i%4*.23);
    }
    weeds.rotation.y=0;
  };
}
