import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {makeSignTexture} from './textures.js';
import {pad,mill} from './regions.js';

// Counterpart to tools/bake-sites.mjs. Decode once, with no runtime GLTF or Draco dependency.
export function unpack(bytes){
  let k=0;
  function read(){
    let q=0,b=0;
    do{
      if(k>=bytes.length||b>28)throw Error('Invalid site mesh');
      q|=(bytes[k]&127)<<b;b+=7;
    }while(bytes[k++]&128);
    return (q>>>1)^-(q&1);
  }
  const n=read(),groups=Array.from({length:9},read),geo=new T.BufferGeometry();
  if(n<1||n>1e6||groups.some(g=>g<0||g>3e6||g%3!==0))throw Error('Invalid site header');
  const pos=new Float32Array(n*3),uv=new Float32Array(n*2),v=[0,0,0];
  for(let i=0;i<n;i++){
    for(let j=0;j<3;j++)pos[i*3+j]=(v[j]+=read())*.01;
    uv[i*2]=(v[0]+.41*v[2])*.00085;uv[i*2+1]=(v[1]-.37*v[2])*.00085;
  }
  const idx=new Uint32Array(groups.reduce((a,b)=>a+b,0));
  for(let v=0,i=0;i<idx.length;i++){
    v+=read();if(v<0||v>=n)throw Error('Invalid site index');
    idx[i]=v;
  }
  let start=0;
  groups.forEach((size,i)=>{if(size)geo.addGroup(start,size,i);start+=size;});
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));
  geo.setIndex(new T.BufferAttribute(idx,1));
  geo.computeVertexNormals();geo.computeBoundingBox();
  return geo;
}
const metal=(color,metalness=.56,roughness=.51)=>new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
function streamMesh(group,name,mats,y=0){
  let busy=false,retryAfter=0;
  return ()=>{
    if(busy||performance.now()<retryAfter)return busy;
    busy=(async()=>{
    try{
      const r=await fetch('/'+name+'.bin');
      if(!r.ok)throw Error(name+' '+r.status);
      const stream=r.body.pipeThrough(new DecompressionStream('gzip'));
      const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
      const mesh=new T.Mesh(unpack(bytes),mats);
      mesh.name=name;mesh.position.y=y;mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);
    }catch(e){console.error('Loading '+name,e);retryAfter=performance.now()+10000;busy=false;}
    })();return busy;
  };
}
export function batch(group){
  const bins=new Map();
  function piece(mat,geo,x,y,z,rz=0,rx=0,ry=0){
    geo.rotateZ(rz);geo.rotateX(rx);geo.rotateY(ry);geo.translate(x,y,z);
    if(!bins.has(mat))bins.set(mat,[]);
    bins.get(mat).push(geo);
  }
  function block(mat,x,y,z,w,h,d,...rot){
    const geo=new T.BoxGeometry(w,h,d);
    if(mat.map){
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(i<8?d:w)/6,uv.getY(i)*(i>=8&&i<16?d:h)/6);
    }
    piece(mat,geo,x,y,z,...rot);
  }
  function drum(mat,x,y,z,rt,rb,h,rot=0){piece(mat,new T.CylinderGeometry(rt,rb,h,24),x,y,z,rot);}
  function sign(title,sub,x,y,z,w,bg='#283632',angle=0){
    const m=new T.Mesh(new T.PlaneGeometry(w,w/3.2),new T.MeshStandardMaterial({map:makeSignTexture(title,sub,bg,'#fff1bd'),side:T.DoubleSide}));
    m.position.set(x,y,z);m.rotation.y=angle;group.add(m);
  }
  function finish(){
    for(const [mat,parts] of bins){
      const mesh=new T.Mesh(mergeGeometries(parts),mat);mesh.castShadow=mesh.receiveShadow=true;
      group.add(mesh);parts.forEach(g=>g.dispose());
    }
  }
  return {block,drum,sign,finish};
}
export function sites(scene,tex,box,circle){
  function site(p){
    const group=new T.Group();group.position.copy(p);scene.add(group);return group;
  }
  const cape=site(pad),works=site(mill);
  const surface=(color,map,roughness=.91,metalness=0)=>new T.MeshStandardMaterial({
    color,map:tex[map],normalMap:tex[map+'Normal'],normalScale:new T.Vector2(.46,.46),
    roughness,metalness,side:T.DoubleSide});
  const iron=metal(0x433831),rust=surface(0xb5643e,'stucco',.79,.48);
  const cement=surface(0xa19a8f,'stucco'),brick=surface(0xb77559,'brick'),rock=surface(0xd6a881,'rock');
  const black=metal(0x171c20,.27,.7),ochre=metal(0xe0a32c,.24),red=metal(0xbd4227,.39);
  const white=metal(0xe4e7dd,.18,.45),steel=metal(0xdce4e5,.77,.29),slate=metal(0x5b666a);
  // Dark tile backing on the windward hull keeps small gaps between tiles from flashing silver at distance.
  steel.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 hull;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhull=position;');
    s.fragmentShader='varying vec3 hull;\n'+s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nif(hull.y>91. && length(hull.xz)<4.64 && hull.x>-.82)diffuseColor.rgb=vec3(.023,.027,.032);');
  };
  const loadCape=streamMesh(cape,'starbase',[steel,slate,black,cement,ochre,red,white,metal(0x24678a),rust],.085);
  const loadWorks=streamMesh(works,'foundry',[rock,brick,iron,cement,rust],-4.25);
  {
    const {block,drum,sign,finish}=batch(cape);
    const obstacle=(x,z,w,d)=>box(pad.x+x,pad.z+z,w,d,0,'Pad equipment');
    for(const dims of [[-19,0,11,12],[-57,-39,37,11],[-61,-11,28,25],[-43,-17,7,23],
      [-4,-34,6,2.5],[32,-34,4.5,3],[28.8,-12.7,4.3,2.6],[24,24,2.2,6.2]])obstacle(...dims);
    circle(pad.x,pad.z,11.5,'Launch mount');
    block(cement,14,-.06,134,8,.18,178);
    for(let z=48;z<219;z+=7)block(white,14,.036,z,.14,.012,3.2);
    // Open access lane. Both sides of the pad remain walkable to the beach.
    for(const s of [-1,1]){
      const w=s<0?85:28,x=14+s*(w*.5+5);
      block(slate,x,.88,46,w,.12,.13);
      block(slate,x,.48,46,w,.08,.1);
      obstacle(x,46,w,.28);
      for(let k=0;k<=w;k+=3)block(slate,14+s*(k+5),.59,46,.11,1.18,.11);
      block(ochre,14+s*4.45,.68,46,.52,1.36,.52);obstacle(14+s*4.45,46,.5,.5);
    }
    for(const x of [4,8])block(slate,x,1.1,47,.14,2.2,.14);
    sign('NORTH CAPE   /   01','COASTAL LAUNCH COMPLEX',6,2,47.1,5.6);
    sign('01','NORTH CAPE',-19,43,6.3,7,'#203749');
    // Outcrops, pebbles and driftwood just above the tideline.
    const stones=new T.InstancedMesh(new T.DodecahedronGeometry(1,1),rock,418);
    const obj=new T.Object3D();
    for(let i=0;i<stones.count;i++){
      const x=38+31*Math.sin(i*1.33)+19*Math.sin(i*.74),z=-118+Math.sin(i*4.9)*4+Math.cos(i*1.2)*3;
      const d=z+118+Math.abs(x)/440*32*Math.sin(x*.007);
      const radius=Math.abs(x-38)>16&&i%15===0?1.3+.89*Math.sin(i):.071+.046*Math.sin(i);
      obj.position.set(x,-4.52+d*.087,z);obj.rotation.set(.42*Math.cos(i),i*2.26,.32*Math.sin(i));
      obj.scale.set(radius,radius*.63,radius*.86);obj.updateMatrix();stones.setMatrixAt(i,obj.matrix);
      if(radius>.4)circle(x,pad.z+z,radius*.86,'Shore rock');
    }
    stones.receiveShadow=stones.castShadow=true;cape.add(stones);
    for(const [x,z] of [[25,-110],[48,-108],[18,-105]])
      drum(iron,x,-4.43+.087*(z+118+Math.abs(x)/440*32*Math.sin(x*.007)),z,.09,.15,3.1,Math.PI/2);
    finish();
  }
  {
    const {block,drum,sign,finish}=batch(works);
    const obstacle=(x,z,w,d)=>box(mill.x+x,mill.z+z,w,d,0,'Steel works');
    const glass=metal(0x3d5557,.45,.28),pale=metal(0x9e9a86,.35,.79);
    obstacle(0,-10,60,47);obstacle(-38.5,-12,17,44);obstacle(38.5,-10,17,46);
    block(cement,0,-.09,25.5,89,.25,28);
    // Retrofit the exposed row of cliff buildings with an abandoned rolling mill.
    // Brick piers, punched-out clerestory panes and corrugated lean-to roofs.
    for(let b=0;b<7;b++){
      const x=(b-3)*8,h=b===1||b===5?7.6:5.85,z=14.1+(b%2)*.82;
      block(brick,x,h/2,z-2,8,h,4);obstacle(x,z-1.5,8,3.5);
      block(cement,x,.5,z+.07,8,.92,.22);
      block(cement,x-3.83,h/2,z+.12,.37,h+.21,.41);
      block(black,x,h-1.54,z+.13,6.77,2.09,.15);
      for(let j=0;j<10;j++)for(let a=0;a<3;a++){
        const r=Math.sin(b*841+j*113+a*91);
        if(r<-.8)continue;
        block(r>.45?glass:slate,x-2.96+.657*j,h-2.17+.63*a,z+.22,.61,.57,.035);
      }
      block(rust,x,h+.21,z-1.42,8.08,.16,4.55,0,.14);
      for(let j=0;j<34;j++){
        if((j+3*b)%21===0)continue;
        block(iron,x-3.92+.236*j,h+.32,z-1.42,.042,.078,4.55,0,.14);
      }
      block(black,x,1.56,z+.18,4.97,3.1,.21);
      for(let j=0;j<18;j++){
        if((b===3&&j<7)||(b===5&&j<3))continue;
        block(j%4?iron:rust,x, .105+j*.166,z+.315,4.8,.144,.1);
      }
      for(let j=0;j<7;j++)block(rust,x+Math.cos(j*6.9+b)*3.34,h-2.6-(j%4)*.17,z+.03,.04+.025*j,.6+(j%4)*.4,.07);
    }
    for(const [x,z,h] of [[-34,16,33],[-40,16,27],[24,21,24]]){
      circle(mill.x+x,mill.z+z,1.95,'Stack');
      drum(brick,x,h/2,z,1.03,1.95,h);
      for(let j=0;j<5;j++)drum(j===4?iron:j%2?rust:pale,x,h-6.1+1.35*j,z,1.12+(4-j)*.04,1.17+(4-j)*.04,1.32);
      for(let j=0;j<10;j++)drum(iron,x,h*.1+j*h*.08,z,1.932-j*.075,1.935-j*.075,.145);
    }
    // Pipe bridge, service walk and diagonal lattice.
    for(let j=0;j<3;j++)drum(j?rust:iron,0,7.12+j*.52,16.6,.22,.22,67,Math.PI/2);
    block(iron,0,6.72,17.4,67,.14,1.72);
    for(let j=-11;j<=11;j++){
      const x=j*3;
      block(iron,x,7.23,18.14,.076,1.12,.076);
      if(j%3===0){
        block(iron,x,3.34,17,.31,6.68,.32);obstacle(x,17,.34,.36);
        for(const s of [-1,1])block(rust,x+s*.88,5.8,17,.14,2.5,.14,-s*.78);
      }
    }
    for(const y of [7.32,7.8])block(iron,0,y,18.14,67,.067,.067);
    for(const x of [31,38]){
      drum(rust,x,4.4,22,3,3,8.8);drum(iron,x,9,22,.51,3,.42);
      for(const y of [1,4,7,8.76])drum(iron,x,y,22,3.08,3.08,.16);
      circle(mill.x+x,mill.z+22,3.07,'Rusted silo');
    }
    for(let j=0;j<28;j++){
      const x=-28+j%7*1.6,y=.32+Math.floor(j/7)*.61;
      drum(rust,x,y,28,.33,.33,5,Math.PI/2);
      drum(black,x+2.51,y,28,.25,.25,.018,Math.PI/2);
    }
    obstacle(-23,28,15,.7);
    for(const s of [-1,1]){
      block(brick,s*24,.68,40,36,1.46,.53);
      block(cement,s*24,1.46,40,36,.15,.66);
      for(let j=0;j<65;j++)block(iron,s*(6.1+.55*j),2.15,40,.041,1.25,.044);
      block(iron,s*24,2.39,40,36,.076,.1);
      block(brick,s*6,2.18,40,1.15,4.36,1.16);
      obstacle(s*24,40,36,.68);obstacle(s*6,40,1.16,1.16);
    }
    block(iron,0,4.24,40,13,.4,.65);
    sign('VALLEY STEEL WORKS','PLANT 03    /    YARD OPEN',0,4.85,40.42,7.6,'#541e16');
    sign('STARBASE','SHUTTLE AT GATE',9,1.69,40.42,3.67,'#123f43');
    sign('MILL  3','NO ENTRY',0,5.32,16.12,4.61,'#623722');
    finish();
  }
  return eye=>{
    cape.visible=Math.hypot(eye.x-pad.x,eye.z-pad.z)<1850;
    works.visible=Math.hypot(eye.x-mill.x,eye.z-mill.z)<780;
    if(cape.visible)return loadCape();
    if(works.visible)return loadWorks();
  };
}
