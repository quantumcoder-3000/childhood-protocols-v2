import {serviceLots,buildStreet} from './services.js';
import * as T from 'three';
import {houses,hamlets} from './hamlets.js';
import {makeSignTexture} from './textures.js';
import {grow,catalogue,trees} from './forest.js';

const paint=[0xffdb9d,0x9dd2c5,0xe2ad75,0xf3eed6,0xb4cdf0,0xf6bca1,0xc6d6a5,0xeecb68,0xa0c1ce,0xf9d9c8,0xffecc6];
const trim=[0x194648,0x8d3928,0x1f4466,0x4d582e,0x663622];
const textile=[0x922639,0x0d858c,0xffb429,0x464a84,0xfcecca,0xe75439];
// A shared component palette, one instance batch per surface per village.
export function neighbourhood(scene,tex,box,circle){
  const cube=new T.BoxGeometry(),drum=new T.CylinderGeometry(.5,.5,1,18),thatch=new T.ConeGeometry(.5,1,24);
  const types={};
  function surface(key,map,shape=cube,options={}){
    types[key]=[shape,new T.MeshStandardMaterial({roughness:.86,...(map?{map:tex[map],normalMap:tex[map+'Normal']}:{}),...options})];
  }
  surface('wash','stucco');surface('brick','brick');surface('wood','wood');surface('tile','roof');
  surface('mud','stucco',drum);surface('reed','wood',thatch);surface('jar',null,drum);
  surface('solid');surface('glass',null,cube,{roughness:.22,metalness:.23,emissive:0x140d08});
  serviceLots(box,circle);
  const stock=catalogue(trees.slice(20));
  const orchards=[];
  for(const h of houses){
    if(h.hut)circle(h.x,h.z,3.68,'Mud hut');
    else box(h.x,h.z,h.w+.22,h.d+.32,h.yaw,'Village house');
    const s=Math.sign(h.v.x-h.x);
    if(!h.hut){
      for(const d of [-1,1])circle(h.x+s*(h.d/2+1.53),h.z+d*(h.w/2-.45),.13,'Veranda post');
    }
    if(h.id%3===1){
      for(const u of [-2.1,2.1])circle(h.x+u,h.z+8.4,.09,'Clothesline');
    }
  }
  for(const v of hamlets){
    for(let i=0;i<10;i++){
      const x=i%2?21:-21,z=Math.floor(i/2)*24-48+6;
      orchards.push({v,x,z,i});circle(v.x+x,v.z+z,.55,'Courtyard tree');
    }
    for(const x of [-4,4]){
      box(v.x+x,v.z+4,1.42,2.56,0,'Market table');
      for(const z of [2.62,5.38])circle(v.x+x,v.z+z,.11,'Awning pole');
    }
    for(const z of [13,17])circle(v.x-5,v.z+z,.106,'Village sign');
  }
  function build(v){
    const group=new T.Group(),bins=new Map(),o=new T.Object3D();
    group.position.set(v.x,v.y,v.z);scene.add(group);
    let cx=0,cz=0,yaw=0;
    function piece(key,col,x,y,z,w,h,d,rz=0){
      const a=Math.sin(yaw),b=Math.cos(yaw);
      o.position.set(cx+x*b+z*a,y,cz-x*a+z*b);
      o.rotation.set(0,yaw,rz,'YXZ');o.scale.set(w,h,d);o.updateMatrix();
      if(!bins.has(key))bins.set(key,[]);
      bins.get(key).push([o.matrix.clone(),new T.Color(col)]);
    }
    for(const h of houses.slice(v.i*30,v.i*30+30)){
      const {id,w,d,style,hut}=h;
      cx=h.x-v.x;cz=h.z-v.z;yaw=h.yaw;
      const front=d/2,tall=hut?2.54:3.22+(id%3)*.16,frame=trim[(style+v.i)%5];
      if(hut){
        piece('mud',paint[style],0,tall*.5,0,w,tall,d);
        piece('mud',0x8f492b,0,.26,0,w+.12,.54,d+.12);
        for(let k=0;k<5;k++)piece('reed',k%2?0xe2bb70:0xc39655,0,tall+1.09+.27*k,0,8.72-1.12*k,2.6-.32*k,8.72-1.12*k);
        piece('jar',0x513420,0,tall+2.58,0,.28,.64,.28);
      }else{
        piece(id%5===2?'brick':'wash',paint[style],0,tall/2,0,w,tall,d);
        piece('brick',0xb28763,0,.21,0,w+.18,.46,d+.18);
        piece('wash',frame,0,.58,0,w+.07,.21,d+.07);
        if(id%5===3){
          piece('wash',0xf8ecce,0,tall+.14,0,w+.5,.29,d+.5);
          for(const s of [-1,1])piece('wash',paint[style],0,tall+.46,s*front,w,.42,.19);
          piece('jar',0x28383a,2,tall+1,-1,1.46,1.5,1.46);
        }else{
          const color=[0xc76943,0x9d3f2e,0xc18e67,0x838782][id%4];
          for(const s of [-1,1]){
            piece('tile',color,s*w*.253,tall+.48,0,w*.54+.44,.26,d+.96,-s*.239);
            for(let k=0;k<9;k++)piece('tile',color,s*w*.253,tall+.618,(k-4)*d/8,w*.54+.44,.074,.086,-s*.239);
          }
          for(let k=0;k<6;k++)piece('wash',paint[style],0,tall+.1+k*.2,0,w*(1-k/6),.21,d-.09);
        }
        piece('tile',0xaa6442,0,2.62,front+.84,w+.28,.16,1.96);
        for(const s of [-1,1]){
          piece('wood',frame,s*(w*.5-.45),1.3,front+1.53,.16,2.65,.16);
          piece('wood',frame,s*2.78,1.65,front+.045,1.56,1.35,.1);
          piece('glass',0x354345,s*2.78,1.65,front+.12,1.34,1.17,.06);
          for(let n=-2;n<=2;n++)piece('solid',0x41413a,s*2.78+.25*n,1.65,front+.17,.028,1.2,.036);
          piece('wood',frame,s*3.75,1.65,front+.18,.43,1.27,.081);
        }
      }
      piece('wood',frame,0,1.095,front+.022,1.43,2.21,.14);
      for(const s of [-1,1]){
        piece('wood',0xad8052,s*.28,1.05,front+.106,.51,2,.06);
        piece('solid',0xe0b459,s*.096,.97,front+.16,.061,.17,.052);
      }
      if(id%3===1){
        yaw=0;
        for(const s of [-1,1])piece('wood',0x936237,s*2.1,1.05,8.4,.082,2.1,.088);
        piece('solid',0x443023,0,1.96,8.4,4.24,.022,.02);
        for(let i=-2;i<=2;i++)piece('solid',textile[(i+2+id)%6],i*.76,1.45,8.4,.7,1.06,.046,i*.035);
      }
    }
    cx=cz=yaw=0;
    for(const s of [-1,1]){
      const x=4*s;
      piece('wood',0xaa764d,x,.82,4,1.42,.12,2.56);
      for(const dz of [-1.38,1.38])piece('wood',0xab825d,x,1.24,4+dz,.12,2.48,.12);
      for(let j=-4;j<=4;j++)piece('solid',j%2?0xffedc9:s>0?0xc94625:0x217f72,x,2.5,4+j*.35,2.27,.09,.352);
      for(let j=0;j<21;j++)piece('jar',textile[(j+v.i)%6],x+.38*(j%3-1),1,3.1+.3*Math.floor(j/3),.25,.24,.25);
      piece('wood',0x4e4836,-5,1.61,15+2*s,.13,3.22,.13);
    }
    for(const [key,items] of bins){
      const m=new T.InstancedMesh(...types[key],items.length);
      items.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c);});
      m.castShadow=m.receiveShadow=true;group.add(m);
    }
    const label=new T.Mesh(new T.BoxGeometry(.15,1.26,4.1),new T.MeshStandardMaterial({
      map:makeSignTexture(v.name.toUpperCase(),'GRAM PANCHAYAT   •   '+(v.i+1),'#17453b','#f6e9bc')}));
    label.position.set(-5,2.48,15);group.add(label);
    const canopy=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,side:T.DoubleSide});
    for(const a of orchards)if(a.v===v){
      const tree=new T.Mesh(grow(stock[((v.i+a.i)%6)*50+(v.i*11+7*a.i)%50],1),canopy);
      tree.scale.setScalar(.64+.08*(a.i%3));tree.position.set(a.x,0,a.z);
      tree.castShadow=tree.receiveShadow=true;group.add(tree);
    }
    const releaseStreet=buildStreet(group,v,tex);
    return ()=>{
      releaseStreet();scene.remove(group);
      group.children.forEach(m=>{if(m.isInstancedMesh)m.dispose();else m.geometry?.dispose();});
      label.material.map.dispose();label.material.dispose();canopy.dispose();
    };
  }
  let active,release;
  return p=>{
    if(active&&Math.hypot(p.x-active.x,p.z-active.z)<495)return;
    if(active){release();active=null;}
    const v=hamlets.find(h=>Math.hypot(p.x-h.x,p.z-h.z)<450);
    if(v){release=build(v);active=v;}
  };
}
