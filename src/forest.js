import * as THREE from 'three';

// Height, crown radius, first living branch, taper exponent, terminal lift,
// scaffold count, summer pigment, leaf shape (0 = needles), blossom/fruit.
export const trees = [
  ['Deodar cedar',18,4,.19,.66,-.14,31,0x284936,0],
  ['Blue pine',16,3.7,.31,.78,-.23,28,0x385747,0],
  ['Himalayan spruce',21,3.2,.11,.93,-.12,37,0x1e3c30,0],
  ['West Himalayan fir',17,3,.08,.98,.03,33,0x294c3c,0],
  ['Chir pine',19,4.4,.54,.45,.19,23,0x57632d,0],
  ['Himalayan cypress',13,1.2,.08,.4,.35,25,0x345336,0],
  ['Himalayan yew',10,3.1,.13,.56,.02,23,0x284833,0],
  ['Himalayan larch',15,3,.23,.81,.09,28,0x879042,0],
  ['Himalayan birch',11,3.1,.34,.78,.33,14,0x8a973e,.55],
  ['Banj oak',12,5.6,.24,.22,.15,17,0x495629,.75],
  ['Himalayan maple',10,4.5,.27,.36,.21,16,0x95602b,.95],
  ['Walnut',12,5.2,.28,.18,.16,14,0x567233,.58],
  ['Himalayan poplar',18,2,.18,.68,.42,18,0x7e913d,.67],
  ['Weeping willow',9,5.4,.26,.16,-.54,21,0x809341,.2],
  ['Wild cherry',7,3.7,.29,.35,.2,15,0x755036,.53,0xffc0aa],
  ['Indian horse chestnut',11,4.3,.28,.35,.27,17,0x54702e,.85,0xffecc6],
  ['Himalayan alder',15,3.5,.32,.43,.34,18,0x657633,.64],
  ['Apple',5.8,3,.27,.19,.1,13,0x607631,.63,0xba3920],
  ['White mulberry',8,4.1,.2,.22,.14,16,0x658638,.93],
  ['Himalayan ash',13,4.6,.36,.31,.28,17,0x486436,.39],
  ['Neem',14,5.6,.23,.3,.27,22,0x67893e,.47,0xe5e2b8],
  ['Mango',10,5.4,.19,.14,.09,19,0x325a30,.71,0xe6b333],
  ['Peepal',17,6.2,.29,.43,.24,20,0x688334,.83],
  ['Teak',19,4.3,.44,.36,.37,16,0x58713c,1.06],
  ['Gulmohar',9,6.1,.23,.09,.43,16,0x659343,.63,0xf6522e],
  ['Jamun',13,4.7,.27,.56,.18,18,0x365832,.68,0x47334b],
];
export const bushes = [
  ['Rhododendron',2.1,1.5,.08,.2,.32,16,0x354e2a,.48,0xcb3644],
  ['Wild rose',1.3,1.12,.04,.18,.13,16,0x547337,.65,0xf59693],
  ['Himalayan barberry',1.5,.91,.05,.35,.4,17,0x7f8738,.42,0xf8bb27],
  ['Sea buckthorn',1.95,1.36,.11,.4,.26,15,0x748870,.23,0xfa7d14],
  ['Himalayan raspberry',1.05,1.02,.06,.24,.19,13,0x77973d,.81,0x912116],
  ['Cotoneaster',.65,1.1,.08,.18,.05,12,0x344622,.62,0xb12f19],
  ['Shrubby cinquefoil',.87,.76,.05,.3,.24,14,0x687637,.35,0xffc54a],
  ['Dwarf juniper',1.3,1.26,.055,.61,.22,24,0x375344,0],
  ['Himalayan honeysuckle',1.85,1.22,.07,.34,.25,13,0x6a8835,.75,0xf5e7cd],
  ['Himalayan spirea',1.05,1.03,.03,.26,.17,18,0x74813a,.55,0xffdfcb],
];
const TAU=2*Math.PI;
const V=THREE.Vector3;
function random(seed) {
  let x=seed|0;
  return ()=>{ x=Math.imul(1664525,x)+1013904223|0; return (x>>>0)/4294967296; };
}
const radial=(a,r,y)=>new V(Math.cos(a)*r,y,Math.sin(a)*r);
export function catalogue(species,shrub=false) {
  return Array.from({length:species.length*50},(_,id)=>{
    const seed=(shrub?861003:90471)+id*7919;
    const rnd=random(seed), index=Math.floor(id/50);
    const [name,H,R,base,power,bend,count,color,width,bloom]=species[index];
    const h=H*(.77+rnd()*.47), radius=R*(.76+rnd()*.53), size=shrub?.18:1;
    const girth=h*(.012+.007*rnd()), lean=radial(rnd()*TAU,h*rnd()*.108,0);
    const offset=rnd()*TAU;
    const trunk=t=>lean.clone().multiplyScalar(t*t).add(radial(offset+5*t,.035*radius*Math.sin(t*3),h*t));
    const branches=[];
    const n=Math.floor(count*(.78+.49*rnd()));
    for(let i=0;i<n;i++){
      const u=(i+rnd()*.7)/n, a=offset+2.39996*i+(rnd()-.5)*.61;
      const t=base+(.97-base)*u;
      const reach=radius*(.68+.5*rnd())*(1-u)**power;
      const foot=trunk(shrub?t*.54:t);
      const rise=shrub?(t*.44+.2)*h:(width?.12*h*(1-u):.015*h);
      const fork=foot.clone().add(radial(a+.21*(rnd()-.5),reach*.52,rise*.77+reach*.12));
      const tip=foot.clone().add(radial(a,reach,rise+reach*(bend+.21*(rnd()-.5))));
      branches.push({foot,fork,tip,a,reach,u});
    }
    return {id,seed,name,index,h,radius,girth,size,trunk,branches,width,shrub,
      leaf:new THREE.Color(color).multiplyScalar(.72+.47*rnd()),bloom,
      bark:new THREE.Color(!shrub&&index===8?0xb2a796:0x5c4634).multiplyScalar(.62+.38*rnd())};
  });
}

// Solid branch frusta and folded leaves. There are no texture planes or camera-facing parts.
export function grow(model,detail) {
  const {seed,h,radius,girth,branches,leaf,bark,trunk,width,shrub,size,bloom}=model;
  const rnd=random(seed+301), p=[],c=[],idx=[];
  const add=(v,col,k)=>{
    p.push(v.x,v.y,v.z);
    c.push(col.r*k,col.g*k,col.b*k);
    return p.length/3-1;
  };
  function limb(a,b,r,s,sides=4) {
    const axis=b.clone().sub(a).normalize();
    const x=new V(0,0,1).cross(axis).normalize(),z=axis.clone().cross(x);
    const start=p.length/3;
    for(let i=0;i<sides;i++){
      const angle=TAU*i/sides;
      const dir=x.clone().multiplyScalar(Math.cos(angle)).addScaledVector(z,Math.sin(angle));
      const tone=.64+rnd()*.46;
      add(a.clone().addScaledVector(dir,r),bark,tone*.77);
      add(b.clone().addScaledVector(dir,s),bark,tone);
      const j=start+2*i,k=start+2*((i+1)%sides);
      idx.push(j,k,j+1,j+1,k,k+1);
    }
  }
  // Irregular, closed volumes preserve a crown's lobes on distant models.
  function lobe(mid,span,high,tint,k,segments=5) {
    const bottom=add(mid.clone().add(radial(rnd()*TAU,.27*span,-high*(.31+.41*rnd()))),tint,k*.39);
    const top=add(mid.clone().add(radial(rnd()*TAU,.43*span,high*(.61+.52*rnd()))),tint,k*1.28);
    const offset=rnd()*TAU;
    for(let i=0;i<segments;i++){
      const v=radial(offset+TAU*i/segments,span*(.69+rnd()*.56),high*(rnd()-.5)*.52);
      add(v.add(mid),tint,k*(.54+rnd()*.5));
      const j=top+1+i,l=top+1+(i+1)%segments;
      idx.push(top,l,j,bottom,j,l);
    }
  }
  function blade(o,a,len,w,lift,k,col) {
    const mid=o.clone().add(radial(a,len*.52,lift*.58+len*.14));
    const side=radial(a+1.57,w,w*(rnd()-.5));
    const i=add(o,col,k*.48);
    add(mid.clone().add(side),col,k*.92);
    add(o.clone().add(radial(a,len,lift)),col,k*1.3);
    add(mid.sub(side),col,k*.8);
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  const cuts=detail?6:1;
  for(let i=0;i<cuts;i++){
    const a=trunk(i/cuts);
    if(i===0)a.y-=.4*size;
    limb(a,trunk((i+1)/cuts),girth*(1-i/cuts),girth*(1-(i+.96)/cuts),detail?9:4);
  }
  if(!detail){
    const step=width?1:2;
    for(let i=0;i<branches.length;i+=step){
      const b=branches[i];
      const mid=b.foot.clone().lerp(b.tip,width?.59:.33);
      lobe(mid,width?radius*.65:b.reach*.88,width?h*(shrub?.34:.21):h*.116,leaf,.66+.51*b.u);
    }
  } else {
    const flower=bloom&&new THREE.Color(bloom);
    for(const {foot,fork,tip,a,reach,u} of branches){
      const thick=girth*(.16+.19*(1-u))*(width?1.32:1);
      limb(foot,fork,thick,thick*.62,5);
      limb(fork,tip,thick*.66,.007*size);
      const steps=detail===2?(width?6:8):3;
      for(let j=0;j<steps;j++){
        const t=(j+.34)/steps;
        const root=t<.5?foot.clone().lerp(fork,2*t):fork.clone().lerp(tip,2*t-1);
        const direction=a+(j%2?1:-1)*(.6+rnd()*.95);
        const spread=width?radius*(.18+.13*rnd()):reach*(.16+.19*(1-t));
        const end=root.clone().add(radial(direction,spread,spread*(rnd()-.36)));
        if(detail===2)limb(root,end,thick*.27,.004*size,3);
        const tone=(.5+u*.41+t*.24)*(.69+rnd()*.58);
        const span=width?radius*(shrub?.19:.22):Math.max(.1*size,spread*.86);
        if(!shrub||detail===1){
          const volume=span*(detail===1?1.58:1.16);
          lobe(end,volume,volume*(width?.94:.62),leaf,tone,detail===1?5:7);
          if(detail===1)for(let k=0;k<4;k++){
            const phi=direction+k*1.57;
            blade(end,phi,volume*1.27,volume*.32,volume*(rnd()-.57),tone,leaf);
          }
        }
        if(detail===2){
          const sprays=shrub?5:6;
          for(let g=0;g<sprays;g++){
            const phi=2.4*g+a+rnd();
            const center=end.clone().add(radial(phi,span*rnd(),span*(rnd()-.5)));
            const length=span*(shrub?.92:.7)*(.61+rnd()*.64);
            const lift=length*(rnd()-.54);
            for(let m=-1;m<=1;m++){
              blade(center,phi+m*.73,length,length*(width?.23+.16*width:.15),lift,tone*(.71+rnd()*.68),leaf);
            }
            if(flower&&rnd()<.085)lobe(center,.053*size**.36,.045*size**.36,flower,1.25,4);
          }
        }
      }
    }
    lobe(trunk(.96),radius*(width?.29:.115),h*.088,leaf,1.1);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(c,3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.name=model.name+' '+(model.id%50+1);
  return geo;
}

import {reserved} from './regions.js';
import {noise} from './land.js';
import {railDistance} from './rail.js';
export const caps={
  town:[0,3],farm:[5,12],bank:[8,18],forest:[13,21],ridge:[4,7]
};
// Editable circles in metres. Keep hard infrastructure exclusions authoritative.
export const brush=[
  {x:-90,z:27,r:29,biome:'bank',density:1.4},
  {x:466,z:320,r:89,biome:'farm',density:.28},
  {x:18,z:-34,r:21,density:0},
  {x:0,z:0,r:20,biome:'town',density:0}
];
const palettes={
  town:[14,17,18,20,21,22,24],farm:[8,9,10,11,12,14,15,17,18,19,20,21,22,23,24,25],bank:[8,12,13,16,18,19,22,25],
  forest:[0,1,2,3,4,5,6,7,8,9,10,11,12,14,15,16,17,18,19,20,21,22,23,24,25],ridge:[0,1,2,3,5,6,7,8,10]
};
const shrubs={town:[1,6,9],farm:[1,2,4,5,6,8,9],bank:[0,1,3,4,8,9],forest:[0,1,2,3,4,5,6,7,8,9],ridge:[0,2,5,6,7]};
export function mask(x,z,world,height,landmarks,small=false){
  const abs=Math.abs, d=Math.hypot(x,z), lake=Math.hypot((x+52)/1.4,z-68)-34;
  const river=abs(z-165-55*Math.sin(x*.004))-27;
  const shore=Math.min(lake,river);
  if(reserved(x,z,small)||shore<1.9||world.isNavigableWater(x,z)||railDistance(x,z)<(small?5.2:8.6)||
    abs(x)<(small?5.7:8.5)&&z>-65&&z<222||abs(z-8)<(small?5:8)&&abs(x)<61||
    abs(x-45)<10&&z>4&&z<167||abs(x+52)<14&&z>85&&z<165||
    abs(x+46)<6&&z>20&&z<60||abs(x-6)<13&&abs(z+18)<16||
    abs(x-18)<13&&z>-48&&z<-18||Math.hypot(x-83,z+64)<28||
    abs(x+12)<4&&z<0&&z>-25||abs(x+z*.96)<4&&z>0&&z<50||
    world.buildingFootprints.some(b=>(x-b.x)**2+(z-b.z)**2<(Math.hypot(b.w,b.d)/2+(small?2.8:5))**2)||
    landmarks.some(b=>(x-b.x)**2+(z-b.z)**2<(b.r||8)**2))return null;
  const y=height(x,z);
  if(y<-.32||y>860)return null;
  const gx=(height(x+2,z)-height(x-2,z))/4,gz=(height(x,z+2)-height(x,z-2))/4;
  const slope=Math.atan(Math.hypot(gx,gz))*180/Math.PI;
  if(slope>(small?39:33))return null;
  const {clamp,smoothstep}=THREE.MathUtils;
  const aspect=clamp(.5-.6*gz+.35*gx,0,1);
  const sheltered=noise(x/97+4,z/97);
  const moisture=clamp(.16+.46*noise(x/147,z/147)+.56*Math.exp(-shore/32)-aspect*.18,0,1);
  const farm=Math.hypot(x-460,z-320);
  const edge=smoothstep(d,20,132)*(.37+.63*smoothstep(farm,67,169));
  const high=smoothstep(y,46,184);
  let biome=d<29?'town':shore<33?'bank':high>.5||slope>23?'ridge':edge<.67?'farm':'forest';
  let density=(.17+.76*edge+.54*Math.exp(-shore/17))*(.35+moisture*.69+sheltered*.43)*(1-.65*high)*(1-smoothstep(slope,18,40));
  for(const zone of brush)if((zone.x-x)**2+(zone.z-z)**2<zone.r**2){
    biome=zone.biome||biome;density*=zone.density;
  }
  if(density<=0)return null;
  return {biome,density,moisture,slope,aspect,sheltered,y};
}
export function scatterCell(models,world,height,landmarks,ix,iz){
  const shrub=models[0].shrub,margin=shrub?.89:3.45;
  const rnd=random(Math.imul(ix,73856093)^Math.imul(iz,19349663)^(shrub?4815:7969));
  const spots=[],counts={},anchors=Array.from({length:3},()=>[rnd()*64,rnd()*64]);
  for(let i=0;i<(shrub?46:34);i++){
    const a=anchors[i%3],r=4+18*rnd(),angle=rnd()*TAU;
    const x=ix*64+(i%4===0?rnd()*64:a[0]+r*Math.cos(angle));
    const z=iz*64+(i%4===0?rnd()*64:a[1]+r*Math.sin(angle));
    if(x<ix*64+margin||x>(ix+1)*64-margin||z<iz*64+margin||z>(iz+1)*64-margin)continue;
    const env=mask(x,z,world,height,landmarks,shrub);
    if(!env||rnd()>env.density)continue;
    const b=env.biome,cap=caps[b][shrub?1:0];
    if((counts[b]||0)>=cap||spots.length>=(shrub?21:13))continue;
    if(spots.some(p=>(p.x-x)**2+(p.z-z)**2<(margin*2)**2))continue;
    const pool=(shrub?shrubs:palettes)[b];
    const species=(!shrub&&b==="forest"&&env.moisture>.37&&rnd()<.14)?13:pool[Math.floor(rnd()*pool.length)],model=models[species*50+Math.floor(50*rnd())];
    const scale=(i<3?1.21:i%4===0?.48:.76+.25*rnd())*(.86+env.moisture*.19);
    const matrix=new THREE.Matrix4().makeRotationY(TAU*rnd()).scale(new V(scale,scale,scale)).setPosition(x,env.y,z);
    const dry=env.moisture<.24 && env.aspect>.45;
    spots.push({x,z,model,matrix,dry,roots:env.slope>9,fallen:!shrub&&rnd()<(dry?.15:.025)});
    counts[b]=(counts[b]||0)+1;
  }
  return spots;
}

export function plantForest(scene,world,height,landmarks,collider) {
  const wind={value:0};
  const mat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide});
  // A continuous, mipmapped volume breaks up the surface of every leaf cluster.
  const voxels=new Uint8Array(64**3),rand=random(1427);
  for(let i=0;i<voxels.length;i++)voxels[i]=rand()*256;
  const volume=new THREE.Data3DTexture(voxels,64,64,64);
  volume.format=THREE.RedFormat;
  volume.minFilter=THREE.LinearMipmapLinearFilter;
  volume.magFilter=THREE.LinearFilter;
  volume.wrapS=volume.wrapT=volume.wrapR=THREE.RepeatWrapping;
  volume.generateMipmaps=true;volume.needsUpdate=true;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.crown={value:volume};
    shader.vertexShader='varying vec3 branchCoord;\n'+shader.vertexShader.replace('#include <color_vertex>',
      '#include <color_vertex>\n branchCoord=position;');
    shader.fragmentShader='uniform highp sampler3D crown; varying vec3 branchCoord;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 uvw=branchCoord*vec3(.142,.23,.142);
      float clusters=texture(crown,uvw*.23).r;
      float flecks=texture(crown,uvw).r;
      float tissue=.48*clusters+.52*flecks;
      float bark=step(vColor.g*1.74,vColor.r)*step(vColor.b*1.18,vColor.g);
      float lod=1.-smoothstep(110.,315.,length(vViewPosition));
      if(bark<.5&&tissue<.30+.142*lod)discard;
      diffuseColor.rgb*=mix(.43,1.77,smoothstep(.39,.69,tissue));
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal=normalize(normal+lod*.54*(texture(crown,uvw+vec3(.17,.04,.31)).r-.5)*vec3(1.,.5,.34));
    `);
    shader.uniforms.windClock=wind;
    shader.uniforms.fullWind=world.skyUniforms.stress;
    shader.vertexShader='uniform float windClock,fullWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
       float gust = sin(windClock * 1.5 + position.x * .21 + position.z * .11);
       float windLod = max(fullWind,1.-smoothstep(42.,100.,distance(position,cameraPosition)));\n       transformed.x += windLod*gust * smoothstep(.005,.055,color.g-color.r*.6) * .047;
       transformed.z += windLod*.016 * gust * sin(position.y*3.1);`);
  };
  const cells=new Map(),cache=new Map(),library=[catalogue(trees),catalogue(bushes,true)];
  const groves=new Map(),central=new Map();
  // Build the four most expensive sectors once in a worker during asset loading.
  // Only transfer numbers. All cells reference the same local geometry catalogue.
  world.precompute=worker=>new Promise(resolve=>{
    const finish=()=>{clearTimeout(timeout);worker.terminate();resolve();};
    const timeout=setTimeout(finish,12000);
    worker.onerror=finish;
    worker.onmessage=({data})=>{
      const {a,b,packed,done}=data;
      if(done){finish();return;}
      const cells=new Map();
      for(let i=0;i<packed.length;i+=9){
        const key=packed[i],x=packed[i+1],y=packed[i+2],z=packed[i+3];
        const model=library[0][packed[i+4]],c=packed[i+5],s=packed[i+6],scale=packed[i+7];
        const flags=packed[i+8],matrix=new THREE.Matrix4().set(c,0,s,x,0,scale,0,y,-s,0,c,z,0,0,0,1);
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push({x,z,model,matrix,dry:!!(flags&1),roots:!!(flags&2),fallen:!!(flags&4)});
      }
      central.set(a*64+b,cells);
    };
    worker.postMessage({landmarks,buildingFootprints:world.buildingFootprints,groveAnchors:world.groveAnchors,brush});
  });
  function treesFor(i,j){
    const a=Math.floor((i+.5)*64/2000),b=Math.floor((j+.5)*64/2000);
    if(a< -25||a>24||b< -25||b>24)return [];
    const key=a*64+b;
    if(central.has(key))return central.get(key).get(i*2048+j)||[];
    if(!groves.has(key)){
      if(groves.size>=18)groves.delete(groves.keys().next().value);
      groves.set(key,forestSector(library[0],world,height,landmarks,a,b));
    }
    return groves.get(key).get(i*2048+j)||[];
  }
  let cacheBytes=0;
  const bytes=g=>g.index.array.byteLength+g.attributes.position.count*36;
  function source(model,detail){
    const key=model.seed*3+detail;
    if(!cache.has(key)){
      const geo=grow(model,detail);
      cache.set(key,geo);
      cacheBytes+=bytes(geo);
      while(cacheBytes>26000000){
        const [id,old]=cache.entries().next().value;
        cacheBytes-=bytes(old);cache.delete(id);
      }
    }
    return cache.get(key);
  }
  function build(cell,detail) {
    const sources=cell.spots.map(s=>{
      const distance=Math.hypot(s.x-lastX,s.z-lastZ);
      return source(s.model,world.stress?2:Math.min(detail,distance<(cell.shrub?24:38)?2:distance<(cell.shrub?69:113)?1:0));
    });
    let count=0,len=0;
    for (const g of sources){count+=g.attributes.position.count;len+=g.index.count;}
    const pos=new Float32Array(count*3),norm=new Float32Array(count*3),color=new Float32Array(count*3);
    const index=count>65535?new Uint32Array(len):new Uint16Array(len);
    let dest=0,offset=0;
    sources.forEach((g,i)=>{
      const m=cell.spots[i].matrix.elements;
      const p=g.attributes.position.array,n=g.attributes.normal.array;
      const scale=m[5];
      for(let v=0;v<p.length;v+=3){
        const d=3*offset+v;
        pos[d]=p[v]*m[0]+p[v+2]*m[8]+m[12];
        pos[d+1]=p[v+1]*scale+m[13];
        pos[d+2]=p[v]*m[2]+p[v+2]*m[10]+m[14];
        norm[d]=(n[v]*m[0]+n[v+2]*m[8])/scale;
        norm[d+1]=n[v+1];
        norm[d+2]=(n[v]*m[2]+n[v+2]*m[10])/scale;
      }
      color.set(g.attributes.color.array,offset*3);
      if(cell.spots[i].dry)for(let v=offset*3;v<offset*3+p.length;v+=3){color[v]*=1.62;color[v+1]*=.78;}
      for(const j of g.index.array) index[dest++]=j+offset;
      offset+=p.length/3;
    });
    const geom=new THREE.BufferGeometry();
    for(const [name,arr] of [['position',pos],['normal',norm],['color',color]])geom.setAttribute(name,new THREE.BufferAttribute(arr,3));
    geom.setIndex(new THREE.BufferAttribute(index,1));
    if(cell.mesh){cell.mesh.geometry.dispose();cell.mesh.geometry=geom;}
    else {cell.mesh=new THREE.Mesh(geom,mat);scene.add(cell.mesh);}
    cell.mesh.receiveShadow=cell.mesh.castShadow=detail>0;
    cell.detail=detail;
  }
  function release(cell){
    if(cell.mesh){scene.remove(cell.mesh);cell.mesh.geometry.dispose();}
    if(cell.logs){scene.remove(cell.logs);cell.logs.dispose();}
    if(cell.solids)for(const c of cell.solids){world.treeSolids.delete(c);world.treeIndex?.delete(c);}
  }
  const wood=new THREE.CylinderGeometry(.69,1,1,7),dead=new THREE.MeshStandardMaterial({color:0x56412c,roughness:1});
  function populate(cell){
    const entries=cell.shrub?scatterCell(library[1],world,height,landmarks,cell.i,cell.j):treesFor(cell.i,cell.j);
    cell.spots=entries.filter(p=>!p.fallen);
    cell.solids=[];
    const debris=[];
    if(!cell.shrub)for(const p of entries){
      const y=p.matrix.elements[13];
      if(!p.fallen){
        const c={x:p.x,z:p.z,r:p.model.girth*p.matrix.elements[5],type:'circle'};
        world.treeSolids.add(c);world.treeIndex?.add(c);cell.solids.push(c);
      }
      if(p.fallen||p.roots)for(let k=0;k<(p.fallen?1:4);k++){
        const l=p.fallen?3.5:1.45,angle=k*1.57+p.x;
        const a=new V(p.x,y+(p.fallen?.2:.36),p.z);
        const b=a.clone().add(radial(angle,l,0));b.y=height(b.x,b.z)+(p.fallen?.18:.01);
        if(!mask(b.x,b.z,world,height,landmarks,true))continue;
        const axis=b.clone().sub(a),r=p.fallen?.24:.13;
        debris.push(new THREE.Matrix4().compose(a.lerp(b,.5),new THREE.Quaternion().setFromUnitVectors(new V(0,1,0),axis.clone().normalize()),new V(r,axis.length(),r)));
      }
    }
    if(debris.length){
      cell.logs=new THREE.InstancedMesh(wood,dead,debris.length);
      debris.forEach((m,i)=>cell.logs.setMatrixAt(i,m));scene.add(cell.logs);
    }
  }
  world.treeSolids=new Set();
  let lastX=Infinity,lastZ=Infinity,lastQuality='',pending=[];
  return (camera,time,quality,initial=false)=>{
    wind.value=time;
    const {x,z}=camera.position;
    if(Math.abs(x-lastX)+Math.abs(z-lastZ)>9||quality!==lastQuality){
      lastX=x;lastZ=z;lastQuality=quality;
      const q=quality==='lite'?.72:quality==='high'?1.17:1;
      pending=[];
      const wanted=new Set();
      for(const shrub of [false,true]){
        const max=world.stress?(shrub?141:235):(shrub?185:540)*q;
        for(let i=Math.floor((x-max)/64);i<=Math.floor((x+max)/64);i++)
        for(let j=Math.floor((z-max)/64);j<=Math.floor((z+max)/64);j++){
          const dx=Math.max(0,Math.abs(x-(i+.5)*64)-32),dz=Math.max(0,Math.abs(z-(j+.5)*64)-32);
          const d=Math.hypot(dx,dz);
          if(d>max||i< -782||i>781||j< -782||j>781)continue;
          const id=i+','+j+','+shrub;wanted.add(id);
          if(!cells.has(id))cells.set(id,{i,j,shrub,detail:-1});
          const cell=cells.get(id),desired=world.stress?2:d<(shrub?11:19)*q?2:d<(shrub?39:78)*q?1:0;
          if(cell.detail!==desired||cell.stress!==!!world.stress||!world.stress&&desired>0&&Math.hypot((cell.cx??Infinity)-x,(cell.cz??Infinity)-z)>21)pending.push({cell,desired,d});
        }
      }
      for(const [id,cell] of cells)if(!wanted.has(id)){release(cell);cells.delete(id);}
      pending.sort((a,b)=>b.d-a.d);
    }
    const start=performance.now();
    while(pending.length && (performance.now()-start<4||pending.at(-1).d<(initial?38:3))){
      const {cell,desired}=pending.pop();
      cell.cx=x;cell.cz=z;cell.stress=!!world.stress;
      if(!cell.spots)populate(cell);
      if(cell.spots.length)build(cell,desired);else cell.detail=desired;
    }
  };
}

// A sector owns a cell by its centre, independent of streaming order. Four
// dense sectors surround the village. The outer sectors contain small groves.
export function treeBudget(a,b){
  if(Math.abs(a+.5)<1&&Math.abs(b+.5)<1)return 2500;
  return 36+Number((a+25)*50+b+25<144);
}
export function forestSector(models,world,height,landmarks,a,b){
  const core=treeBudget(a,b)===2500,rand=random(19823+811*a+7597*b);
  const cells=[],out=new Map();
  for(let i=Math.ceil(a*31.25-.5);i<(a+1)*31.25-.5;i++)
  for(let j=Math.ceil(b*31.25-.5);j<(b+1)*31.25-.5;j++){
    if(Math.abs(i+.5)>780.5||Math.abs(j+.5)>780.5)continue;
    const x=(i+.5)*64,z=(j+.5)*64;
    const town=world.groveAnchors?.some(t=>Math.hypot(t.x-x,t.z-z)<215);
    const priority=core?Math.hypot(x,z)+rand()*450:town?rand()*.008:rand();
    cells.push([priority,i,j]);
  }
  cells.sort((x,y)=>x[0]-y[0]);
  let remaining=treeBudget(a,b);
  for(const [,i,j] of cells){
    const batch=[];
    for(const p of scatterCell(models,world,height,landmarks,i,j)){
      batch.push(p);
      if(!p.fallen&&--remaining===0)break;
    }
    if(batch.length)out.set(i*2048+j,batch);
    if(!remaining)break;
  }
  return out;
}
