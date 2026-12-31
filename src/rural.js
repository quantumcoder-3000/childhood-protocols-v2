import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeSignTexture } from './textures.js';
import {tractorFields} from './hamlets.js';
import { settlements } from './regions.js';
const V=T.Vector3;
export const crops=[
 ['Wheat',1.06,0xd6ad54,0xe5c574,'grain'],['Maize',2.1,0x508132,0xfabd39,'cane'],
 ['Rice',.96,0x7e9a32,0xc3be52,'grain'],['Barley',.85,0xb1a447,0xe6c87a,'grain'],
 ['Mustard',1.2,0x708434,0xffd224,'flower'],['Sunflower',1.85,0x59773a,0xffae18,'flower'],
 ['Peas',.81,0x609336,0xece5dc,'vine'],['Chickpea',.52,0x8a993c,0xdcb9ba,'vine'],
 ['Tomato',.95,0x3a7731,0xd8341e,'fruit'],['Chilli',.76,0x476c21,0xcd2415,'pod'],
 ['Potato',.48,0x4b642e,0xc9a5ce,'vine'],['Cabbage',.34,0x5f863f,0x91b963,'head'],
 ['Cauliflower',.44,0x54713e,0xe6dfc0,'head'],['Pumpkin',.31,0x46702e,0xde7d16,'head'],
 ['Eggplant',.88,0x4a7032,0x513359,'pod'],['Sugarcane',2.65,0x608335,0x94ac48,'cane'],
 ['Cotton',1.12,0x566835,0xf6edd5,'fruit'],['Millet',1.57,0x969445,0x79432a,'grain'],
 ['Buckwheat',.93,0x717934,0xfadfe4,'flower'],['Lentil',.53,0x6d8931,0xbabb85,'vine']
];
export const plots=crops.map(([name,h,leaf,fruit,type],i)=>({name,h,leaf,fruit,type,x:500+60*(i%5),z:501+62*Math.floor(i/5)}));
function components(){
  const parts=[];
  function part(g,col,x,y,z,rz=0,ry=0,rx=0){
    g.rotateX(rx);g.rotateZ(rz);g.rotateY(ry);g.translate(x,y,z);
    const c=new T.Color(col),a=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)c.toArray(a,i);
    g.setAttribute('color',new T.BufferAttribute(a,3));
    parts.push(g.index?g.toNonIndexed():g);
  }
  return {part,finish:()=>mergeGeometries(parts)};
}
function stalk({h,leaf,fruit,type},simple=false){
  const {part,finish}=components();
  const grain=type==='grain',cane=type==='cane',head=type==='head';
  part(new T.CylinderGeometry(.012,cane?.05:.024,h,4,1,true),leaf,0,h*.5,0);
  for(let i=0;i<(simple?2:grain?4:7);i++){
    const angle=i*2.4,length=grain?.24:cane?.6:.28;
    const radius=length*.39;
    part(new T.PlaneGeometry(grain?.042:cane?.095:.175,length),leaf,
      Math.sin(angle)*radius,h*(.16+i*.095),Math.cos(angle)*radius,0,angle,head?1.38:1.03);
  }
  if(type==='flower'){
    const r=h>1.6?.17:.07;
    part(new T.CircleGeometry(r,9),fruit,0,h,0,0,0,-.42);
    part(new T.CircleGeometry(r*.57,8),0x653810,0,h,.006,0,0,-.42);
  }else if(grain||cane)part(new T.CylinderGeometry(.023,cane?.066:.046,h*.19,5),fruit,0,h*.95,0);
  else if(head)part(new T.IcosahedronGeometry(.21,0),fruit,0,.23,0);
  else for(let i=0;i<(simple?1:3);i++)part(new T.OctahedronGeometry(1).scale(.06,type==='pod'?.141:.058,.06),fruit,.115*Math.cos(i*2),h*(.51+i*.145),.11*Math.sin(i*2));
  return finish();
}
export function rural(scene,world,tex,height,box,building,citizens){
  const brick=new T.MeshStandardMaterial({map:tex.brick,normalMap:tex.brickNormal,color:0xab7859});
  const plank=new T.MeshStandardMaterial({map:tex.wood,normalMap:tex.woodNormal,color:0x916845});
  const stone=new T.MeshStandardMaterial({map:tex.rock,normalMap:tex.rockNormal,color:0xaca58d});
  const red=new T.MeshPhysicalMaterial({map:tex.metal,color:0xac4928,metalness:.33,roughness:.52,clearcoat:.36});
  const blue=new T.MeshPhysicalMaterial({color:0x365659,metalness:.5,roughness:.4,clearcoat:.45});
  const cream=new T.MeshStandardMaterial({color:0xf1d897,roughness:.79});
  const yellow=new T.MeshStandardMaterial({color:0xe7a13b});
  const zones=[],rotors=[],fields=[];
  let group;
  function zone(x,z,range){
    group=new T.Group();scene.add(group);zones.push({group,x,z,range});
  }
  function put(g,m,x,y,z){
    const obj=new T.Mesh(g,m);obj.position.set(x,y,z);obj.castShadow=obj.receiveShadow=true;group.add(obj);return obj;
  }
  function block(m,x,y,z,w,h,d,solid=false){
    if(solid)box(x,z,w,d,0,'Structure');
    return put(new T.BoxGeometry(w,h,d),m,x,y,z);
  }
  function sign(a,b,x,y,z,w=3){
    const m=new T.MeshStandardMaterial({map:makeSignTexture(a,b,'#53311c','#ffefbd'),side:T.DoubleSide});
    return put(new T.PlaneGeometry(w,w*.31),m,x,y,z);
  }
  function resident(name,job,x,z,ax,az,line){
    const id=citizens.length;
    citizens.push({name:name+' · '+job,x,z,ax,az,line,shirt:[0xbd6738,0x467c77,0xa68e59,0x496595,0x915449][id%5],
      pants:id%2?0x3a3f46:0x614737,hat:id%3===0?0xb08e56:null});
  }
  zone(-560,400,480);
  block(stone,-560,2.07,399.8,62,1.18,5.6);
  block(yellow,-560,2.67,402.25,62,.018,.18);
  const ramp=block(stone,-560,1.99,394,4.7,.18,6.11);
  ramp.rotation.x=-Math.atan2(1.16,6);
  for(const x of [-585,-575,-565,-555,-545,-535]){
    block(blue,x,4.58,398.1,.17,3.88,.17,true);
    block(blue,x,6.27,399.6,.15,.19,5.3);
    block(cream,x,5.95,400.65,.82,.22,.32);
    block(blue,x,6.55,399.65,10.05,.14,5.3);
  }
  for(const x of [-580,-567,-548]){
    block(plank,x,3.13,398.88,3,.16,.62,true);
    block(plank,x,3.55,398.6,3,.64,.1);
    for(const side of [-1,1])block(blue,x+side,2.87,398.85,.16,.5,.44);
  }
  for(const x of [-576,-544])sign('VALLEY JUNCTION','PLATFORM  1     •     1,428 M',x,5.2,401.52,5.8);
  building({x:-560,z:383,w:19,d:7,h:4.2,style:'brick',signTitle:'VALLEY JUNCTION',signSub:'TICKETS    •    PARCELS',lamp:false});
  building({x:-536,z:388,w:7,d:6,h:3.9,style:'wood',twoStory:true,signTitle:'SIGNAL BOX',lamp:false});
  for(let k=0;k<5;k++)block(plank,-583+1.02*k,2,392,1,1,.88,true);
  resident('Jyoti','Station master',-562,400,-550,400,'The diesel boards on platform one. R takes you to the cab.');
  resident('Iqbal','Porter',-566,401,-584,401,'The last freight brings sugarcane from Harvest Plain.');
  resident('Prema','Ticket clerk',-564,390,-551,390,'Next stop is the river viaduct.');
  resident('Ashok','Signalman',-539,395,-549,395,'A wet rail can make the wheels slip. Start in a low notch.');
  for(const [i,[x,z,name,h]] of settlements.entries()){
    zone(x,z,385);
    for(let j=0;j<8;j++){
      const side=j%2?1:-1,cx=x+side*(15+(j%3)*3),cz=z-44+28*Math.floor(j/2);
      const kind=(i+j)%4;
      if(kind<2)building({x:cx,z:cz,w:7+kind*2,d:6,h:3.6,style:kind?'stucco':'brick',rotY:-side*Math.PI*.5,lamp:false,twoStory:j%3===1,signTitle:j===0?'TEA & GRAIN':null});
      else if(kind===2){
        put(new T.CylinderGeometry(3.5,3.85,3.4,16),brick,cx,h+1.67,cz);
        put(new T.ConeGeometry(4.65,2.91,18),plank,cx,h+4.75,cz);
        block(plank,cx-side*3.56,h+1.16,cz,.18,2.3,1.4);
        box(cx,cz,7.4,7.4);
      }else{
        put(new T.ConeGeometry(5,4.2,4),cream,cx,h+2.1,cz).rotation.y=Math.PI/4;
        block(plank,cx,h+.35,cz,7,.68,7,true);
        block(blue,cx-side*2.13,h+1.14,cz,.34,2.18,1.36);
      }
    }
    for(const side of [-1,1]){
      block(plank,x+side*3,h+1.72,z+53,.19,3.44,.19,true);
      for(let k=0;k<3;k++)block(plank,x+side*6,h+.53,z+32+k*1.2,1,1,1,true);
    }
    sign(name.toUpperCase(),'VALLEY DISTRICT   /   0'+(i+1),x,h+3.02,z+53,6.4);
    for(let k=0;k<5;k++){
      const job=['Weaver','Carpenter','Potter','Shepherd','Tea seller'][k];
      resident(['Nita','Raj','Tara','Naveen','Asha'][k],job,x-4+k*2,z-23+k*9,x-4+k*2,z+31-k*14,
        ['I dye wool with walnut husks.','Cedar beams hold up well through the rains.','I fire these pots before the monsoon arrives.','The goats graze behind our homes.','I make tea with ginger and fresh milk.'][k]);
    }
  }
  zone(620,605,610);
  const rows=tex.forestGround.clone();rows.repeat.set(11,17);rows.needsUpdate=true;
  const ground=new T.MeshStandardMaterial({map:rows,normalMap:tex.forestGroundNormal,color:0x946243,roughness:.9});
  const plantMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide});
  plantMat.onBeforeCompile=s=>{
    s.uniforms.time=world.skyUniforms.uTime;
    s.vertexShader='uniform float time;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      transformed.x+=position.y*.064*sin(time*2.+instanceMatrix[3].x*.83+instanceMatrix[3].z*.41);`);
  };
  for(const [i,p] of plots.entries()){
    const {x,z,name}=p;
    block(ground,x,4.992,z,52,.056,54);
    const bed=new T.InstancedMesh(new T.BoxGeometry(.59,.12,53.8),ground,52);
    for(let k=0;k<52;k++)bed.setMatrixAt(k,new T.Matrix4().makeTranslation(x-25.5+k,5.008,z));
    group.add(bed);bed.receiveShadow=true;
    block(plank,x,5.72,z+27,.12,1.44,.12);
    sign(name.toUpperCase(),'PLOT  '+String(i+1).padStart(2,'0')+'     /     0.69 AC',x,6.26,z+27,2.58);
    const item={id:'field'+i,type:'crop',name,prompt:'[E] Gather '+name.toLowerCase(),position:new V(x,5,z+26.9),radius:3.45};
    world.interactables.push(item);
    fields.push({p,item,worked:tractorFields.includes(i)});
    box(x,z+27,.19,.19,0,'Crop sign');
  }
  for(const x of [458,620,782]){
    const z=x===620?457:717;
    put(new T.CylinderGeometry(2.15,3.72,13,16),brick,x,11.5,z);
    put(new T.ConeGeometry(3.5,4.2,12),red,x,20,z);
    box(x,z,7.3,7.3);
    const blades=new T.Group();blades.position.set(x,16.9,z+3.27);group.add(blades);rotors.push(blades);
    for(let i=0;i<4;i++){
      const arm=new T.Group();arm.rotation.z=i*Math.PI/2;blades.add(arm);
      for(const [m,w,l,dx] of [[plank,.16,9.6,0],[cream,1.38,7.2,.66]]){
        const piece=new T.Mesh(new T.BoxGeometry(w,l,.13),m);
        piece.position.set(dx,9.6-l*.5,0);arm.add(piece);
      }
    }
  }
  // A parked tractor, hay bales and a handcart on the broad centre path.
  for(let k=0;k<7;k++)put(new T.CylinderGeometry(.67,.67,1.4,14),plank,593+k*1.45,5.67,532).rotation.z=1.57;
  block(red,610,6,531,1.46,1.08,2.95,true);
  block(blue,610,6.78,530,.93,.72,.36);
  block(blue,610.52,7,532,.12,1.44,.12);
  for(const side of [-1,1])for(const back of [0,1]){
    const r=back?.83:.47;
    put(new T.CylinderGeometry(r,r,.44,18),blue,610+side*.91,5+r,532-back*2).rotation.z=1.57;
    put(new T.CylinderGeometry(r*.46,r*.46,.48,18),yellow,610+side*.91,5+r,532-back*2).rotation.z=1.57;
  }
  block(plank,630,5.82,532,1.71,.22,2.54,true);
  for(const side of [-1,1]){
    put(new T.TorusGeometry(.61,.082,6,22),plank,630+side*.91,5.61,532).rotation.y=1.57;
    block(plank,630+side*.76,6,534,.11,.12,3.2);
  }
  resident('Gita','Farmer',617,530,608,530,'Look for the signs at the south end of each field to gather a crop.');
  resident('Sanjay','Miller',590,550,590,588,'The three sails here turn with the valley wind.');
  resident('Bindu','Market gardener',650,570,650,618,'We rotate peas and wheat to keep the soil fertile.');
  return (eye,t)=>{
    for(const {group,x,z,range} of zones)group.visible=Math.hypot(eye.x-x,eye.z-z)<range;
    for(const [i,r] of rotors.entries())r.rotation.z=t*(.34+.035*i);
    ground.roughness=.9-world.skyUniforms.rain.value*.51;
    for(const f of fields){
      const {p,item}=f,d=Math.hypot(eye.x-p.x,eye.z-p.z);
      const lod=d<62?2:d<181?1:0;
      if(f.lod!==lod){
        if(f.mesh){group.remove(f.mesh);f.mesh.geometry.dispose();f.mesh.dispose();f.mesh=null;}
        f.lod=lod;
        if(lod){
          const step=lod===2?1:2,rows=52/step,count=rows*rows;
          const m=f.mesh=new T.InstancedMesh(stalk(p,lod===1),plantMat,count);
          const o=new T.Object3D();
          for(let k=0;k<count;k++){
            const a=k%rows,b=Math.floor(k/rows);
            o.position.set(p.x-25.5+a*step+.085*Math.cos(k*14),5.045,p.z-25.5+b*step+.16*Math.sin(k*28));
            o.rotation.y=4.1*k;
            const rowDist=Math.abs(Math.hypot(o.position.x-p.x,Math.max(0,Math.abs(o.position.z-p.z)-13))-8);
            const stubble=f.worked&&rowDist<2.1;
            o.scale.set(step,stubble?.06:.81+.2*Math.sin(k*39),step);
            o.updateMatrix();m.setMatrixAt(k,o.matrix);
          }
          m.receiveShadow=true;group.add(m);
        }
      }
      if(f.mesh)f.mesh.count=item.readyAt>t?Math.floor(f.mesh.instanceMatrix.count*.34):f.mesh.instanceMatrix.count;
    }
  };
}
