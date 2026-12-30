import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {makeSignTexture} from './textures.js';

// Baked grime trim repeats by local metres. The sill, roof and drain bands
// occupy separate rows, so repairs and posters can vary per facade.
function grime(seed){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const ctx=c.getContext('2d');let x=seed|0;
  const rand=()=>((x=Math.imul(x,1664525)+1013904223|0)>>>0)/4294967296;
  const g=ctx.createLinearGradient(0,0,0,256);
  for(const [at,color] of [[0,'#635649ac'],[.22,'#78665210'],[.7,'#ffffff00'],[.96,'#37412396'],[1,'#1d211eda']])g.addColorStop(at,color);
  ctx.fillStyle=g;ctx.fillRect(0,0,512,256);
  for(let i=0;i<420;i++){
    const px=rand()*512;
    ctx.fillStyle='rgba(52,43,31,'+(.018+rand()*.099)+')';
    ctx.fillRect(px,0,rand()*4,rand()**3*144);
    ctx.fillStyle='rgba(37,49,20,'+rand()*.19+')';
    ctx.fillRect(px,256,1+rand()*12,-(rand()**3)*55);
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
export function facade(group,tex,w,d,h,windowMat,seed){
  const detail=new T.Group();group.add(detail);
  const table=new Map();
  const patina=new T.MeshStandardMaterial({color:seed%2?0x704532:0x4e5750,roughness:.68,metalness:.58,map:tex.metal,normalMap:tex.metalN});
  const shutter=new T.MeshStandardMaterial({map:tex.wood,color:[0x305552,0x924331,0x476578,0x66603f][seed%4],roughness:.72});
  const enamel=new T.MeshStandardMaterial({color:0xb0a897,metalness:.25,roughness:.53});
  const dark=new T.MeshStandardMaterial({color:0x271f19,roughness:.88});
  function fit(mat,x,y,z,a,b,c){
    if(!table.has(mat))table.set(mat,[]);
    table.get(mat).push(new T.BoxGeometry(a,b,c).translate(x,y,z));
  }
  const f=d/2+.21;
  for(const wx of [-.3*w,.3*w]){
    for(let i=0;i<6;i++)fit(patina,wx-.45+.18*i,2.15,f,.024,1.12,.035);
    for(const y of [1.69,2.46])fit(patina,wx,y,f,.99,.03,.05);
    for(const side of [-1,1]){
      fit(shutter,wx+.82*side,2.15,f-.1,.48,1.26,.09);
      for(let n=0;n<7;n++)fit(patina,wx+.82*side,1.71+n*.15,f-.041,.445,.024,.036);
    }
    fit(enamel,wx,1.48,f-.07,1.29,.09,.29);
    if(h>5){
      fit(shutter,wx,5.81,f-.12,1.57,1.69,.152);
      fit(windowMat,wx,5.81,f-.03,1.34,1.42,.052);
      fit(patina,wx,5.81,f,.055,1.48,.041);
      fit(patina,wx,5.81,f,1.38,.06,.041);
      fit(enamel,wx,5.05,f,1.68,.11,.27);
    }
  }
  fit(patina,0,h+.38,d/2+.095,w+.35,.15,.21);
  fit(patina,w*.47,h/2+.25,d/2+.095,.122,h+.29,.132);
  for(let i=0;i<5;i++)fit(dark,w*.47,.6+i*.83,d/2+.095,.166,.035,.18);
  if(seed%3!==1){
    fit(enamel,-w*.27,3.39,d/2+.21,1,.51,.49);
    for(let i=0;i<10;i++)fit(dark,-w*.27,3.215+.039*i,d/2+.472,.78,.014,.01);
  }
  if(seed%2===0){
    const notice=new T.Mesh(new T.PlaneGeometry(.63,.8),new T.MeshStandardMaterial({map:makeSignTexture('MELA','SAT  •  5 PM','#b59a61','#552c21')}));
    notice.position.set(w*.166,1.84,f-.18);notice.rotation.z=.066;detail.add(notice);
  }
  const cable=new T.CatmullRomCurve3([new T.Vector3(-w*.5,3.68,f),new T.Vector3(.3,3.14,f+.08),new T.Vector3(w*.46,3.6,f)]);
  detail.add(new T.Mesh(new T.TubeGeometry(cable,16,.018,5,false),dark));
  for(const [mat,items] of table){
    const mesh=new T.Mesh(mergeGeometries(items),mat);mesh.castShadow=mesh.receiveShadow=true;detail.add(mesh);
  }
  const stains=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:grime(475+seed),transparent:true,depthWrite:false}));
  stains.position.set(0,h/2+.45,d/2+.012);detail.add(stains);
  windowMat.roughness=.31;windowMat.metalness=.25;
  windowMat.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 uv=vMapUv;
      vec3 gaze=normalize(vViewPosition);
      vec2 interior=fract(uv+gaze.xy*.19);
      float curtain=smoothstep(.14,.22,interior.x)*(1.-smoothstep(.76,.87,interior.x));
      vec3 room=mix(vec3(.21,.125,.066),vec3(.034,.041,.038),curtain);
      float dust=.05+.19*smoothstep(.3,.5,abs(uv.y-.5));
      diffuseColor.rgb*=mix(room,texture2D(map,uv).rgb,.21+dust);
    `);
  };
  return detail;
}
