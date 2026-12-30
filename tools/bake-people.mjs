// Input assets from MakeHuman Community, CC0. See ASSETS.md for the pinned sources.
import {readFileSync, writeFileSync} from 'node:fs';
import {Vector3 as V, Quaternion as Q, BufferGeometry, Float32BufferAttribute} from 'three';
const read = path => readFileSync(process.argv[2]+'/'+path,'utf8');
const obj=read('base.obj'), groups={};
const base = obj.match(/^v .*$/gm).map(l=>new V(...l.slice(2).split(/\s+/).map(Number)));
for (const part of obj.split('\ng ').slice(1)) {
  const name=part.split('\n')[0].trim();
  groups[name]=(part.match(/^f .*$/gm)||[]).map(l=>l.slice(2).trim().split(/\s+/).map(s=>parseInt(s)-1));
}
const n=1+Math.max(...groups.body.flat());
const influence=Array.from({length:n},()=>new Map());
function bone(k) {
  const side=k.endsWith('.L')?4:10;
  if (/upperarm/.test(k)) return side;
  if (/lowerarm/.test(k)) return side+1;
  if (/wrist|finger|metacarpal/.test(k)) return side+2;
  if (/upperleg/.test(k)) return side+3;
  if (/lowerleg/.test(k)) return side+4;
  if (/foot|toe/.test(k)) return side+5;
  if (/root|pelvis|spine0[45]/.test(k)) return 0;
  if (/spine|clavicle|shoulder|breast/.test(k)) return 1;
  if (/neck/.test(k)) return 2;
  return 3;
}
for(const [key,weights] of Object.entries(JSON.parse(read('default_weights.mhw')).weights)){
  const b=bone(key);
  for(const [i,w] of weights) if(i<n) influence[i].set(b,(influence[i].get(b)||0)+w);
}
const skin=new Uint8Array(n*8);
const parts=influence.map((m,i)=>{
  const arr=[...m].sort((a,b)=>b[1]-a[1]).slice(0,4);
  if(!arr.length) throw Error('Unbound vertex '+i);
  const sum=arr.reduce((s,p)=>s+p[1],0);
  let rem=255;
  for(let k=arr.length-1;k>=0;k--){
    const w=k?Math.round(255*arr[k][1]/sum):rem;
    skin[8*i+k]=arr[k][0];skin[8*i+k+4]=w;rem-=w;
    arr[k][1]=w/255;
  }
  return arr;
});
const index=new Uint16Array(groups.body.flatMap(([a,b,c,d])=>d==null?[a,b,c]:[a,b,c,c,d,a]));
const material=new Uint8Array(n);
function shape(targets,first=false){
  const v=base.map(p=>p.clone());
  for(const [file,multiplier] of targets){
    for(const line of read(file+'.target').split('\n')){
      if(!/^\d/.test(line))continue;
      const [id,x,y,z]=line.trim().split(/\s+/).map(Number);
      v[id].addScaledVector(new V(x,y,z),multiplier);
    }
  }
  const center=k=>{
    const ids=groups['joint-'+k].flat();
    return ids.reduce((out,i)=>out.add(v[i]),new V()).divideScalar(ids.length);
  };
  const floor=center('ground').y, scale=1.76/(center('head-2').y-floor);
  v.forEach(p=>{p.y-=floor;p.multiplyScalar(scale);});
  const rest=[center('pelvis'),center('spine-3'),center('neck'),center('head')];
  for(const side of ['l-','r-'])for(const k of ['shoulder','elbow','hand','upper-leg','knee','ankle'])rest.push(center(side+k));
  const posed=rest.map(p=>p.clone()),rot=rest.map(()=>new Q());
  function align(i,dir){
    const axis=rest[i+1].clone().sub(rest[i]);
    posed[i+1]=posed[i].clone().addScaledVector(dir.normalize(),axis.length());
    rot[i].setFromUnitVectors(axis.normalize(),dir);
  }
  for(const i of [4,10]){
    const s=i===4?1:-1;
    align(i,new V(.136*s,-1,-.09));
    align(i+1,new V(.022*s,-1,.13));
    rot[i+2].copy(rot[i+1]);
    align(i+3,new V(.006*s,-1,.056));
    align(i+4,new V(0,-1,-.056));
  }
  // Retarget the spread bind pose and preserve the original smooth multi-bone weights.
  const straight=parts.map((list,i)=>{
    const p=new V();
    for(const [b,w] of list)p.addScaledVector(v[i].clone().sub(rest[b]).applyQuaternion(rot[b]).add(posed[b]),w);
    return p;
  });
  const mesh=new BufferGeometry();
  mesh.setAttribute('position',new Float32BufferAttribute(straight.flatMap(p=>p.toArray()),3));
  mesh.setIndex([...index]);mesh.computeVertexNormals();
  for(const [i,p] of straight.entries()){
    const b=parts[i][0][0], arm=(b>=4&&b<=6)||(b>=10&&b<=12);
    const normal=new V().fromBufferAttribute(mesh.attributes.normal,i);
    if(first){
      const lip = Math.abs(p.y-(posed[3].y-.021))<.008 && Math.abs(p.x)<.026 && p.z>posed[3].z+.095;
      material[i] = arm ? (p.y>posed[5].y-.098 ? 1:0) :
        p.y>posed[2].y-.025 ? (lip?4:0) :
        p.y>posed[0].y+.002 ? 1 : p.y<posed[9].y+.038 ? 3 : 2;
    }
    const part=material[i];
    if(part===1 || part===2){
      // Add room for fabric and irregular folds at the waist, cuff and knee.
      const folds=Math.cos(131*p.y+21*p.x)*.003+Math.sin(217*p.y+30*p.z)*.0018;
      const ease=arm?.014:part===2?.016:.022;
      p.addScaledVector(normal,ease+folds);
      if(!arm && part===1 && p.y<1.31 && p.z>0) p.z=Math.max(p.z,.09-.95*p.x*p.x);
    }
    if(part===3){
      const ankle=posed[p.x>0?9:15];
      p.y=Math.max(.018,p.y);
      p.z=Math.min(p.z,ankle.z+.174);
    }
  }
  const landmarks=[...posed,center('l-eye'),center('r-eye'),center('head-2')];
  console.log(targets[0][0],landmarks.map(v=>v.toArray().map(x=>+x.toFixed(3))));
  return new Int16Array([...landmarks,...straight].flatMap(p=>p.toArray().map(x=>Math.round(10000*x))));
}
const shapes=[shape([['asian-male-young',1],['universal-male-young-maxmuscle-averageweight',.46]],true),
  shape([['asian-female-young',1]]), shape([['asian-male-old',1]])];
const raw=[new Uint32Array([n,index.length]),index,skin,material,...shapes];
writeFileSync('public/villagers.bin',Buffer.concat(raw.map(a=>Buffer.from(a.buffer))));
