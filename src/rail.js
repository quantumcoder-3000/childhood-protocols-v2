import * as T from 'three';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {makeSignTexture} from './textures.js';
const V=T.Vector3, clamp=T.MathUtils.clamp;
export const route=[[-560,405],[-482,405],[-312,367],[-167,334],[-40,319],[76,281],[88,164],
 [73,71],[41,-37],[-32,-85],[-145,-129],[-325,-143],[-475,-118],[-601,-48],[-690,89],[-714,280],[-644,393],[-596,405]];
const path=new T.CatmullRomCurve3(route.map(([x,z])=>new V(x,0,z)),true);
path.arcLengthDivisions=8192;
const planarLength=path.getLength();
const corridor=new Map();
for(let d=0;d<planarLength;d+=3){
  const p=path.getPointAt(d/planarLength);
  const key=Math.floor(p.x/32)*1024+Math.floor(p.z/32);
  if(!corridor.has(key))corridor.set(key,[]);
  corridor.get(key).push(p);
}
export function railDistance(x,z) {
  let d=Infinity;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const samples=corridor.get((Math.floor(x/32)+i)*1024+Math.floor(z/32)+j);
    if(samples) for(const p of samples)d=Math.min(d,(x-p.x)**2+(z-p.z)**2);
  }
  return Math.sqrt(d);
}
export function alignment(height){
  // Elevation envelope with bounded grade, smoothed before 3D arc length sampling.
  const n=Math.ceil(planarLength/4),ds=planarLength/n;
  const samples=Array.from({length:n},(_,i)=>{
    const p=path.getPointAt(i/n);
    p.y=Math.max(3.42+1.92*(1-Math.cos(i/n*4*Math.PI)),height(p.x,p.z)+.83);return p;
  });
  const wrap=i=>(i+n)%n;
  for(let j=0;j<n*2;j++)for(let s of [1,-1]){
    const i=wrap(s*(j%n));
    samples[i].y=Math.max(samples[i].y,samples[wrap(i-s)].y-.022*ds);
  }
  const curve=new T.CatmullRomCurve3(samples.map((p,i)=>{
    let y=0;
    for(let k=-4;k<=4;k++)y+=samples[wrap(i+k)].y/9;
    return new V(p.x,y,p.z);
  }),true);
  curve.arcLengthDivisions=16384;
  const length=curve.getLength();
  const point=d=>curve.getPointAt(T.MathUtils.euclideanModulo(d,length)/length);
  function pose(d,span=2.3){
    const a=point(d-span/2),b=point(d+span/2);
    const tangent=b.clone().sub(a).normalize();
    const right=new V(0,1,0).cross(tangent).normalize();
    const curvature=point(d+6).add(point(d-6)).addScaledVector(point(d),-2).dot(right)/36;
    const rot=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(right,tangent.clone().cross(right),tangent));
    rot.multiply(new T.Quaternion().setFromAxisAngle(new V(0,0,1),clamp(-curvature*10,-.052,.052)));
    return {pos:point(d),rot,tangent};
  }
  return {length,point,pose};
}
export function advance(s,dt,gradient,wet,braking){
  const mass=176000,weight=mass*9.81;
  s.brake=T.MathUtils.damp(s.brake,braking?1:0,braking?1.45:.85,dt);
  const requested=s.notch/8*Math.min(232000,1710000/Math.max(1,Math.abs(s.speed)));
  const grip=94000*9.81*(.26-.145*wet);
  s.slip=requested>grip;
  const force=s.reverser*Math.min(requested,grip)-gradient*weight;
  const rolling=2900+95*Math.abs(s.speed)+9*s.speed**2;
  const next=s.speed+dt*force/mass;
  s.speed=Math.sign(next)*Math.max(0,Math.abs(next)-dt*(rolling+weight*.098*s.brake)/mass);
  s.speed=clamp(s.speed,-15,31);
  s.distance+=s.speed*dt;
  s.stop=s.speed*s.speed/(2*Math.max(.25,.98+9.81*gradient*Math.sign(s.speed)))+.7*Math.abs(s.speed);
}
function sound(){
  let ac,engine,gain;
  const volumeScale=()=>Number(document.getElementById('sfx').value)/100;
  function start(){
    if(!window.AudioContext)return;
    if(!ac){
      ac=new AudioContext();
      engine=ac.createOscillator();engine.type='triangle';gain=ac.createGain();gain.gain.value=0;
      engine.connect(gain).connect(ac.destination);engine.start();
    }
    ac.resume();
  }
  function hit(f,duration,volume,type='sine'){
    if(!ac)return;
    const osc=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime;
    osc.type=type;osc.frequency.value=f;
    g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0001,volume*volumeScale()),t+.012);
    g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(g).connect(ac.destination);osc.start();osc.stop(t+duration);
  }
  return {start,hit,run(active,notch){
    if(!ac)return;
    gain.gain.setTargetAtTime(active?.037*volumeScale():0,ac.currentTime,.06);
    engine.frequency.setTargetAtTime(38+notch*4,ac.currentTime,.1);
  }};
}
export function createRailway(scene,tex,height,uniforms){
  const track=alignment(height),audio=sound();
  const panel=document.getElementById('train-panel');
  const steel=new T.MeshStandardMaterial({color:0x827966,metalness:.78,roughness:.44,normalMap:tex.rockNormal,normalScale:new T.Vector2(.1,.1)});
  const ballast=new T.MeshStandardMaterial({map:tex.rock,color:0x6b645c,roughness:1});
  const timber=new T.MeshStandardMaterial({map:tex.wood,color:0x786150});
  const iron=new T.MeshStandardMaterial({color:0x282629,roughness:.64,metalness:.84});
  const rust=new T.MeshStandardMaterial({color:0x993e29,roughness:.47,metalness:.48,normalMap:tex.metalN,normalScale:new T.Vector2(.19,.19)});
  const cream=new T.MeshStandardMaterial({color:0xe4cb98,roughness:.6,metalness:.33});
  const blue=new T.MeshStandardMaterial({color:0x284854,roughness:.51,metalness:.42});
  const glass=new T.MeshPhysicalMaterial({color:0x243b40,metalness:.45,roughness:.17,clearcoat:1});
  const lamp=new T.MeshStandardMaterial({color:0xffdfac,emissive:0xffc278,emissiveIntensity:4});
  // Object-space soot, paint chips and oil streaks remain fixed to moving panels.
  for(const m of [rust,blue,cream,iron])m.onBeforeCompile=shader=>{
    shader.uniforms.patina={value:tex.metal};
    shader.vertexShader='varying vec3 panelPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n panelPos=position;');
    shader.fragmentShader='uniform sampler2D patina; varying vec3 panelPos;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 q=vec2(panelPos.z+panelPos.x,panelPos.y);
      vec3 grain=texture2D(patina,q*vec2(.43,.28)).rgb;
      float dirt=texture2D(patina,q*vec2(2.8,.13)).g;
      float oil=(1.-smoothstep(1.23,2.54,q.y))*smoothstep(.08,.29,dirt);
      float soot=exp(-.38*pow(abs(panelPos.z-1.2),2.))*smoothstep(2.6,3.7,q.y);
      diffuseColor.rgb*=clamp(vec3(.63)+grain*.9,vec3(.48),vec3(1.16))*(1.-.69*oil-.61*soot);
    `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+.22*grain.r-.21*oil,.12,1.);');
  };
  const batches=[];
  for(let start=0;start<track.length;start+=104){
    const end=Math.min(track.length,start+104);
    const tile=new T.Group();scene.add(tile);
    batches.push([tile,track.point((start+end)*.5)]);
    for(const [mat,step,channels] of [[steel,2,[[-.838,-.09,.09,.18],[.838,-.09,.09,.18]]],
        [timber,.65,[[0,-.25,2.68,.16]]],[ballast,2,[[0,-.52,3.63,.39]]],[ballast,16,[[0,-1,2.8,1]]]]){
      const inst=new T.InstancedMesh(new T.BoxGeometry(),mat,Math.ceil((end-start)/step)*channels.length+2);
      let count=0;
      for(let d=start;d<end-.001;d+=step){
        const span=Math.min(end-d,step),{pos,rot}=track.pose(d+span*.5,span);
        for(const [x,y,w,h] of channels){
          const column=step===16,drop=column?pos.y-height(pos.x,pos.z):0;
          if(column&&drop<.78)continue;
          const center=new V(x,column?-drop/2-.3:y,0).applyQuaternion(rot).add(pos);
          inst.setMatrixAt(count++,new T.Matrix4().compose(center,column?new T.Quaternion():rot,new V(w,column?drop:h,column?1.45:mat===timber?.225:span+.025)));
        }
      }
      inst.count=count;inst.receiveShadow=true;tile.add(inst);
    }
  }
  const s={active:false,speed:0,notch:0,reverser:1,brake:1,distance:0,cab:false,slip:false,stop:0};
  function part(parent,geo,mat,x,y,z){
    const m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function box(parent,m,x,y,z,w,h,d,r=0){
    return part(parent,r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),m,x,y,z);
  }
  // Coalesce rigid fittings by material, retaining separate bogie pivots.
  function combine(group){
    const table=new Map();
    for(const mesh of [...group.children])if(mesh.isMesh){
      mesh.updateMatrix();const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry;
      if(!table.has(mesh.material))table.set(mesh.material,[]);
      table.get(mesh.material).push(g.applyMatrix4(mesh.matrix));group.remove(mesh);
    }
    for(const [m,geos] of table)part(group,mergeGeometries(geos),m,0,0,0);
  }
  const numberPlate=new T.MeshStandardMaterial({map:makeSignTexture('WDM  •  18245','VALLEY RAILWAY','#502218')});
  const needles=[];
  function dial(i){
    const c=document.createElement('canvas');c.width=c.height=256;
    const g=c.getContext('2d');g.translate(128,128);g.fillStyle='#171b19';g.fillRect(-128,-128,256,256);
    g.textAlign='center';g.fillStyle='#e4dcb4';g.font='bold 18px monospace';
    g.fillText(['km/h','BRAKE','POWER','GRADE'][i],0,55);
    for(let k=0;k<=24;k++){
      const a=-2.33+k*4.66/24;
      g.save();g.rotate(a);g.fillStyle=k>20?'#e96637':'#f6dfb8';g.fillRect(-2,-110,4,k%4?9:18);g.restore();
      if(k%4===0)g.fillText(Math.round((k/24)*[120,100,8,5][i]),Math.sin(a)*74,-Math.cos(a)*74+6);
    }
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    return new T.MeshBasicMaterial({map});
  }
  function car(index){
    const shell=new T.Group();scene.add(shell);
    box(shell,iron,0,1,0,2.86,.42,14.8);
    box(shell,iron,0,.8,0,.24,.2,16.4);
    box(shell,steel,0,.66,0,1.94,.84,5.95,.15);
    if(!index){
      box(shell,rust,0,2.33,-1.53,2.32,2.34,11.55,.1);
      box(shell,iron,0,3.54,-1.54,2.38,.15,11.58,.06);
      box(shell,rust,0,1.86,5.71,2.88,1.5,3.2,.09);
      box(shell,cream,0,3.75,5.7,3.02,.24,3.38,.1);
      box(shell,blue,0,3.08,4.2,2.9,1.07,.13);
      box(shell,iron,0,3.09,7.23,.09,1.13,.09);
      box(shell,iron,0,2.53,6.96,2.83,.18,.56);
      for(const [i,x] of [-.78,-.34,.34,.78].entries()){
        const gauge=part(shell,new T.CylinderGeometry(.112,.112,.07,18),cream,x,2.72,6.73);
        gauge.rotation.x=Math.PI/2;
        const face=part(shell,new T.CircleGeometry(.104,32).toNonIndexed(),dial(i),x,2.72,6.693);
        face.rotation.y=Math.PI;
        const pivot=new T.Group();pivot.position.set(x,2.72,6.688);shell.add(pivot);
        box(pivot,lamp,0,.037,0,.004,.081,.004);needles.push(pivot);
      }
      for(const side of [-1,1]){
        box(shell,rust,1.394*side,3.09,7.2,.127,1.14,.14);
        box(shell,cream,side*1.16,2,-1.55,.03,.22,11.4);
        box(shell,cream,side*1.44,2,5.7,.035,.22,3.1);
        box(shell,iron,side*.86,.78,7.52,.51,.39,.35,.05);
        box(shell,iron,side*1.376,2.08,-1.6,.035,.035,11.3);
        for(let i=0;i<16;i++)box(shell,iron,side*1.376,1.64,-7+i*.73,.035,.88,.035);
        for(const z of [-5.5,-1.9,1.7]){
          box(shell,iron,side*1.171,2.78,z,.042,1,2.56);
          for(let i=0;i<11;i++)box(shell,steel,side*1.208,2.36+i*.083,z,.052,.032,2.45);
          for(let k=0;k<4;k++)box(shell,iron,side*1.17,1.64,z+k*.21,.012,.52-k*.07,.02+k*.004);
        }
        box(shell,steel,side*1.51,.67,5.65,.25,.09,1.04);
        const head=part(shell,new T.CylinderGeometry(.131,.131,.15,16),lamp,side*.21,2.18,7.3);
        head.rotation.x=Math.PI/2;
      }
      for(const side of [-1,1]){
        box(shell,iron,side*.88,2.69,7.287,.75,.022,.026).rotation.z=side*.15;
        box(shell,iron,side*.68,2.65,7.297,.52,.024,.028).rotation.z=side*.31;
        box(shell,iron,side*1.48,3.21,6.85,.37,.034,.05);
        box(shell,glass,side*1.66,3.05,6.85,.21,.36,.05,.04);
        box(shell,steel,side*1.268,1.32,7.36,.038,1.72,.043);
        for(let i=0;i<5;i++)box(shell,iron,side*.72,1.42+i*.1,7.33,.62,.032,.035);
      }
      box(shell,numberPlate,0,1.57,7.32,1.48,.45,.036);
      for(let i=0;i<3;i++)part(shell,new T.CylinderGeometry(.74,.74,.12,24),iron,0,3.66,-5.92+i*2);
      part(shell,new T.CylinderGeometry(.23,.32,.61,18),iron,0,3.82,1.2);
      box(shell,lamp,0,3.585,5.2,.49,.06,.27);
    } else {
      box(shell,blue,0,2.35,0,2.9,2.44,14.85,.18);
      box(shell,steel,0,3.62,0,3,.32,14.9,.15);
      for(const side of [-1,1]){
        box(shell,cream,1.45*side,2.73,0,.04,.95,14.52);
        for(let k=0;k<12;k++)box(shell,glass,side*1.479,2.75,k*1.12-6.18,.035,.74,.84);
        for(let i=0;i<4;i++)box(shell,steel,side*1.453,1.35+i*.17,0,.02,.04,14.6);
      }
    }
    combine(shell);
    const bogies=[-4.83,4.83].map(offset=>{
      const group=new T.Group();scene.add(group);
      box(group,iron,0,.55,0,1.58,.44,3.48);
      for(const x of [-.838,.838])for(const z of [-1.12,1.12]){
        for(const [r,width,m] of [[.448,.21,steel],[.353,.24,iron],[.135,.31,steel]]){
          const wheel=part(group,new T.CylinderGeometry(r,r,width,24),m,x,.448,z);
          wheel.rotation.z=Math.PI*.5;
        }
        const flange=part(group,new T.CylinderGeometry(.472,.472,.04,24),iron,x-Math.sign(x)*.1,.448,z);
        flange.rotation.z=Math.PI*.5;
        box(group,iron,x,.017,z,.13,.02,.36);
      }
      combine(group);return {offset,group};
    });
    return {shell,bogies};
  }
  const cars=[0,1,2].map(car),engine=cars[0].shell;

  const headlight=new T.SpotLight(0xffdea2,500,68,.24,.48,1.6);
  headlight.position.set(0,2.18,7.45);headlight.target.position.set(0,.1,38);engine.add(headlight,headlight.target);
  uniforms.beamOrigin={value:new V()};
  uniforms.beamDirection={value:new V()};
  const puff=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({color:0x736e64,transparent:true,opacity:.126,depthWrite:false}),48);
  puff.frustumCulled=false;scene.add(puff);
  const dust=new T.InstancedMesh(new T.IcosahedronGeometry(.035,0),new T.MeshBasicMaterial({color:0xffba5a}),28);
  dust.frustumCulled=false;scene.add(dust);
  let clack=0;
  function update(dt,time,keys,paused=false){
    const wet=uniforms.rain.value;
    steel.roughness=.48-.33*wet;
    iron.roughness=.63-.26*wet;
    if(!paused)advance(s,dt,track.pose(s.distance).tangent.y,wet,!s.active||keys[' ']);
    for(const [i,car] of cars.entries()){
      const d=s.distance-16.15*i;
      for(const {offset,group} of car.bogies){
        const {pos,rot}=track.pose(d+offset);
        group.position.copy(pos);group.quaternion.copy(rot);
      }
      car.shell.position.lerpVectors(car.bogies[0].group.position,car.bogies[1].group.position,.5);
      car.shell.quaternion.copy(track.pose(d,9.66).rot);
      car.shell.position.y+=.003*Math.sin(time*38)*Math.min(1,Math.abs(s.speed)/10);
    }
    const grade=track.pose(s.distance).tangent.y;
    const values=[Math.abs(s.speed)*.03,s.brake,s.notch/8,Math.abs(grade)*20];
    needles.forEach((n,i)=>n.rotation.z=values[i]*4.66-2.33);
    uniforms.beamOrigin.value.set(0,2.18,7.46).applyQuaternion(engine.quaternion).add(engine.position);
    uniforms.beamDirection.value.set(0,-.064,1).normalize().applyQuaternion(engine.quaternion);
    const eye=s.active?engine.position:focus;
    for(const [group,p] of batches) group.visible=!!uniforms.stress?.value||p.distanceToSquared(eye)<520**2;
    audio.run(s.active&&!paused,s.notch);
    if(s.active){
      if(Math.floor(s.distance/12.8)!==clack){audio.hit(87,.089,.09,'triangle');audio.hit(526,.058,.018);}
      clack=Math.floor(s.distance/12.8);
      panel.textContent=(s.cab?'Cab':'Chase')+'   ·   '+(s.reverser>0?'FWD':'REV')+'   '+Math.round(Math.abs(s.speed)*3.6)+' km/h   ·   Power '+s.notch+'/8   ·   Brake '+Math.round(s.brake*100)+'%   ·   Stop ≈ '+Math.ceil(s.stop)+' m'+(s.slip?'   ·   WHEEL SLIP':'')+'\nW/S  Power    Space  Brake    Q  Reverse    V  Camera    J  Horn    K  Bell    E  Leave';
    }
    const obj=new T.Object3D();
    puff.visible=engine.position.distanceToSquared(eye)<220**2;
    dust.visible=puff.visible&&s.brake>.54&&Math.abs(s.speed)>5;
    if(puff.visible)for(let i=0;i<48;i++){
      const age=(time*(.24+s.notch*.023)+i/48)%1;
      obj.position.set(Math.sin(i*11)*age,4.2+age*4.7,1.2-s.speed*age*2.1);
      obj.position.applyQuaternion(engine.quaternion).add(engine.position);
      obj.scale.setScalar((.105+age*(.53+s.notch*.14))*(1-age**5));obj.updateMatrix();puff.setMatrixAt(i,obj.matrix);
      if(dust.visible&&i<28){
        obj.position.set(i%2?.85:-.85,.09+Math.abs(Math.sin(i+time*7))*.39,4.8-age*5);
        obj.position.applyQuaternion(engine.quaternion).add(engine.position);
        obj.scale.set(.45,.43,2);obj.updateMatrix();dust.setMatrixAt(i,obj.matrix);
      }
    }
    puff.instanceMatrix.needsUpdate=dust.instanceMatrix.needsUpdate=true;
  }
  const focus=new V();
  function key(k,toast){
    if(k==='w')s.notch=Math.min(8,s.notch+1);
    if(k==='s')s.notch=Math.max(0,s.notch-1);
    if(k===' '){s.notch=0;}
    if(k==='q'){
      if(Math.abs(s.speed)>.2||s.notch)toast('Stop and set power to zero before reversing.');
      else s.reverser*=-1;
    }
    if(k==='v')s.cab=!s.cab;
    if(k==='j'){audio.hit(247,1.9,.097,'sawtooth');audio.hit(310,1.9,.07,'triangle');}
    if(k==='k'){audio.hit(876,1.6,.11);audio.hit(1314,1.15,.06);}
  }
  const local=(x,y,z)=>new V(x,y,z).applyQuaternion(engine.quaternion).add(engine.position);
  function view(camera,time,look=0,pitch=0){
    if(s.cab){
      camera.position.copy(local(-.18,3.11+Math.sin(time*35)*.004,4.92));
      camera.lookAt(local(-.18+Math.sin(look)*10,2.31-pitch*8,4.92+Math.cos(look)*10));
    }else{
      camera.position.copy(local(Math.sin(look+.62)*17,6.6+pitch*10,Math.cos(look+.62)*17));
      camera.lookAt(local(0,1.65,0));
    }
    camera.fov=s.cab?66:52;camera.updateProjectionMatrix();
  }
  update(0,0,{});
  return {s,key,view,engine,focus,update,mute(){audio.run(false,0);},enter(){
    audio.start();s.active=true;panel.hidden=false;
  },leave(){
    const out=local(-3.55,0,0);
    if(height(out.x,out.z)<-.44)return null;
    s.active=false;s.notch=0;s.speed=0;s.brake=1;panel.hidden=true;
    return out;
  }};
}
