import * as T from 'three';
import {batch} from './sites.js';
import {services} from './hamlets.js';

export function serviceLots(box,circle){
  for(const {v,x,z,j,side:s,name} of services){
    box(x,z,10.3,15.3,0,name);
    box(x-s*6,z,1.26,2.94,0,name+' counter');
    if(j===7)box(x-s*6,z+4.36,1.26,2.3,0,'Workshop bench');
    for(const dz of [-6.8,6.8])circle(x-s*6.32,z+dz,.109,'Street column');
    if(j===0)for(const dz of [56.5,61.5])circle(v.x+Math.sign(v.ax-v.x)*85,v.z+dz,.096,'Direction post');
    if(j===4)circle(x-s*6,z-4,1.02,'Village pump');
  }
}

// Reuse the material bins of all ten shops. The shopfront is local +Z.
export function buildStreet(parent,v,tex){
  const group=new T.Group();parent.add(group);
  const mat=(color,map,metalness=.06)=>new T.MeshStandardMaterial({color,metalness,roughness:.78,
    ...(map?{map:tex[map],normalMap:tex[map+'Normal']}:{} )});
  const plaster=mat(0xffedca,'stucco'),brick=mat(0xbf8f71,'brick'),wood=mat(0xc38952,'wood');
  const steel=mat(0x51605e,null,.68),tin=mat(0xadb9b5,null,.61),dark=mat(0x203538),red=mat(0xb52d22),cream=mat(0xffedbd);
  const mint=mat(0x729991),blue=mat(0x356783),ochre=mat(0xc18b41),rubber=mat(0x2c2b26);
  const {block,drum,sign,finish}=batch(group);
  for(const s of services.filter(a=>a.v===v)){
    const x=s.x-v.x,z=s.z-v.z,k=s.side,trim=mat(s.color),angle=-k*Math.PI/2;
    const b=(m,u,y,f,w,h,d)=>block(m,x-k*f,y,z+k*u,d,h,w);
    const c=(m,u,y,f,r,t,h)=>drum(m,x-k*f,y,z+k*u,r,t,h);
    const j=s.j,h=j===0||j===3?5.09:3.93;
    b(plaster,0,h/2,0,15,h,10);
    b(brick,0,.37,0,15.16,.74,10.17);
    b(trim,0,.93,0,15.12,.26,10.12);
    b(cream,0,h+.119,0,15.6,.24,10.55);
    b(trim,0,h+.4,0,15.19,.32,10.2);
    b(dark,0,1.38,5.07,3.48,2.74,.18);
    b(wood,0,1.25,5.18,1.49,2.4,.055);
    for(const a of [-1,1]){
      b(trim,a*4.83,1.99,5.1,3.4,1.81,.16);
      b(dark,a*4.83,1.99,5.21,3.07,1.55,.081);
      for(let i=-3;i<=3;i++)b(steel,a*4.83+i*.42,2,5.27,.062,1.54,.056);
      b(cream,a*4.83,1.1,5.24,3.62,.158,.33);
      c(steel,a*6.8,1.48,6.32,.076,.106,2.97);
      c(trim,a*6.8,.43,6.32,.106,.111,.85);
    }
    for(let i=-9;i<=9;i++){
      b(i%2?trim:cream,i*.807,3,5.94,.81,.13,2.36);
      b(i%2?trim:cream,i*.807,2.84,7.04,.81,.27,.123);
    }
    b(trim,0,3.83,5.37,6.2,1.83,.28);
    sign(s.name.toUpperCase(),v.name.toUpperCase(),x-k*5.535,3.84,z,5.78,'#'+s.color.toString(16).padStart(6,'0'),angle);
    b(wood,0,.47,6,2.94,.91,1.24);
    b(cream,0,.963,6,3.07,.102,1.28);
    for(const u of [-1.1,1.1])b(steel,u,.49,6.64,.04,.83,.03);
    if(j===0||j===3){
      c(steel,-5.7,h+1.96,0,.047,.078,4.01);
      for(let i=0;i<3;i++)b([ochre,cream,mint][i],-4.53,h+3.66-.39*i,0,2.34,.39,.04);
      for(const d of [-1,1])for(let i=0;i<5;i++)b(i%2?blue:red,d*.74,1.045+i*.073,6,.67,.067,.458);
    }else if(j===1){
      b(cream,0,h+1.34,0,2.84,2.2,.21);
      b(red,0,h+1.34,.14,1.73,.46,.11);b(red,0,h+1.34,.15,.46,1.73,.115);
      for(let i=-3;i<=3;i++)c(i%2?mint:cream,i*.31,1.21,6,.1,.113,.38);
    }else if(j===2){
      c(red,-.86,1.42,6,.27,.31,.8);b(dark,-.86,1.56,6.27,.36,.072,.068);
      for(let i=0;i<4;i++)b(ochre,.62,1.08+i*.14,6,.66,.139,.52);
    }else if(j===4){
      for(const u of [-1.75,1.75])for(const f of [-1.75,1.75])c(steel,u,6.57,f,.165,.22,5.4);
      c(tin,0,9.13,0,3.01,3.01,.36);c(blue,0,10.67,0,2.69,2.58,2.89);
      for(let i=0;i<4;i++)c(cream,0,9.55+i*.72,0,2.704,2.704,.077);
      c(steel,0,12.24,0,.82,2.74,.42);c(brick,-4*k,.31,6,1,1,.62);
      c(mint,-4*k,1,6,.133,.173,1.43);b(steel,-4*k,1.69,6,.12,.137,1.16);
    }else if(j===5||j===9){
      for(let i=-2;i<=2;i++)c(i%2?wood:ochre,i*.528,1.273,6,.176,.254,.524);
    }else if(j===6||j===8){
      for(let i=-2;i<=2;i++){
        c(tin,i*.54,1.267,6,.214,.225,.53);c(steel,i*.54,1.58,6,.116,.218,.102);
      }
      if(j===8)b(red,0,1.068,6,2.73,.13,.68);
    }else if(j===7){
      b(steel,4.36,.5,6,2.3,1,1.26);
      for(let a=0;a<3;a++)c(rubber,4.36,1.119+a*.19,6,.45,.45,.175);
      for(const u of [-.71,.71]){
        b(steel,u,1.166,6,.64,.28,.44);
        c(tin,u,1.38,6,.169,.169,.26);
      }
    }
  }
  // Enamel nameboards at the edge of the municipal loop.
  const s=Math.sign(v.ax-v.x);
  sign(v.name.toUpperCase(),'M   /   VALLEY ATLAS',s*85,3.52,59,7.18,'#184e46',s*Math.PI/2);
  for(const z of [56.5,61.5])block(steel,s*85,2.21,z,.117,4.41,.117);
  finish();
  return ()=>{
    group.traverse(o=>{if(o.isMesh){o.geometry.dispose();if(o.material.map?.isCanvasTexture)o.material.map.dispose();o.material.dispose();}});
  };
}
