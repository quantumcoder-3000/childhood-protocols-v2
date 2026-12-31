import * as T from 'three';
import {batch} from './sites.js';
import {assembly} from './hamlets.js';
import {trailDistance} from './trails.js';
import {waterway} from './regions.js';

const {clamp,damp}=T.MathUtils;
function coach(type){
  const root=new T.Group(),bus=type==='bus',flat=type==='flat';
  const finish=(color,metalness=.23,roughness=.51)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const enamel=new T.MeshPhysicalMaterial({color:bus?0x22696b:flat?0xac3822:0x3a6581,clearcoat:.52,metalness:.25,roughness:.35});
  const tyre=finish(0x1a1b1c,.03,.83),chrome=finish(0xa7b3ae,.74,.34),trim=finish(0xf4ddaf);
  const steel=finish(0x444944,.66),glass=finish(0x24353a,.62,.14),orange=finish(0xf9ae39);
  const rear=finish(0x9d1911),lamp=finish(0xffebba);
  const {block,sign,drum,finish:flush}=batch(root);
  const wheels=[],l=bus?4.2:3.55;
  block(tyre,0,.72,0,2.21,.54,2*l-.2);
  block(enamel,0,1.065,0,2.42,.39,2*l-.09);
  for(const side of [-1,1]){
    for(const axle of [l-1.32,-l+1.32,...(bus?[]:[-l+2.39])]){
      const w=new T.Group(),kit=batch(w);
      kit.drum(tyre,0,0,0,.517,.517,.366,Math.PI/2);
      kit.drum(chrome,side*.091,0,0,.31,.31,.24,Math.PI/2);
      kit.drum(steel,side*.222,0,0,.166,.166,.044,Math.PI/2);
      for(let j=0;j<8;j++)kit.drum(tyre,side*.216,.229*Math.sin(j*.7854),.229*Math.cos(j*.7854),.04,.04,.019,Math.PI/2);
      kit.finish();w.position.set(side*1.07,.518,axle);root.add(w);wheels.push(w);
    }
    block(chrome,side*1.3,2.4,l-.61,.39,.048,.062);
    block(tyre,side*1.47,2.23,l-.61,.132,.43,.16);
    block(lamp,side*.864,1.135,l,.466,.25,.074);
    block(rear,side*.96,1.02,-l,.328,.218,.06);
    block(orange,side*1.14,1.4,l,.13,.118,.05);
    block(steel,0,.75,side*l,2.57,.254,.226);
    block(trim,0,.823,side*(l+.119),.582,.161,.025);
  }
  const cab=bus?0:l-1.178,depth=bus?l*2:2.34;
  block(enamel,0,1.91,cab,2.452,1.594,depth);
  block(trim,0,2.744,cab,2.5,.174,depth+.065);
  block(steel,0,1.38,l,.97,.536,.045);
  for(let j=0;j<5;j++)block(chrome,0,1.185+j*.098,l+.034,.911,.032,.036);
  for(const s of [-1,1]){
    block(glass,s*.556,2.15,l+.019,1.067,.877,.05);
    block(tyre,s*.556,1.915,l+.066,.76,.035,.026,.22);
    block(trim,s*1.236,1.61,cab,.028,.144,depth);
    for(let j=0;j<(bus?7:1);j++){
      const f=l-.72-j*1.154;
      block(glass,s*1.242,2.148,f,.041,.816,1.015);
      block(chrome,s*1.252,1.723,f,.045,.036,1.02);
    }
    block(chrome,s*1.252,1.55,l-1.51,.039,.055,.268);
  }
  if(bus){
    block(glass,0,2,-l,2,.73,.05);
    sign('NORTH CAPE','CREW   /   03',0,2.794,l+.075,1.62,'#152321');
    block(trim,0,2.813,l-.1,1.802,.535,.27);
    block(enamel,0,2.998,0,1.84,.324,3.33);
  }else if(flat){
    block(steel,0,1.34,-1.162,2.49,.17,4.75);
    for(const s of [-1,1])for(let j=0;j<4;j++)block(enamel,s*1.177,1.775,-3.314+j*1.32,.11,.88,.088);
    for(let j=0;j<3;j++)for(let k=0;k<4-j;k++){
      const x=(k-1.5+j*.5)*.49,y=1.682+j*.428;
      const pipe=new T.Mesh(new T.CylinderGeometry(.237,.237,4.41,16,1,true),chrome);
      pipe.rotation.x=Math.PI/2;pipe.position.set(x,y,-1.2);root.add(pipe);
      block(tyre,x,y,-3.38,.25,.25,.03);
    }
    for(const z of [-2.54,.31])block(orange,0,2.786,z,1.5,.072,.103);
  }else{
    block(trim,0,2.417,-1.197,2.416,2.357,4.54);
    for(const s of [-1,1]){
      block(enamel,s*1.214,2.41,-1.209,.046,.42,4.56);
      block(enamel,s*.579,2.435,-3.49,1.119,2.22,.059);
      block(chrome,s*.303,2.428,-3.54,.072,2.21,.065);
    }
    sign('VALLEY FREIGHT','NORTH CAPE',0,2.41,-3.586,1.85,'#254456',Math.PI);
  }
  flush();
  const beam=new T.SpotLight(0xffe3ae,0,54,.54,.54,1.24);
  beam.position.set(0,1.32,l+.22);beam.target.position.set(0,0,22);root.add(beam,beam.target);
  return {root,l,update(distance,brake,on){
    for(const w of wheels)w.rotation.x+=distance/.518;
    rear.emissive.setHex(brake?0xff1805:0x360503);
    lamp.emissive.setHex(on?0xffdd89:0x1a1002);beam.intensity=on?146:0;
  }};
}

export function industrialFleet(scene,world,player,height,resolve){
  const fleet=[];
  function spawn(type,name,x,z,yaw){
    const kit=coach(type),mesh=kit.root;
    scene.add(mesh);
    const c={type:'obb',hw:1.31,hd:kit.l+.16,label:name};
    const v={type,name,kit,mesh,c,speed:0,yaw,lamps:false,steer:0};
    function place(x,z,a){
      const u=Math.sin(a),w=Math.cos(a);
      Object.assign(c,{x,z,cos:w,sin:u});v.yaw=a;
      mesh.position.set(x,height(x,z)+.025,z);
      const pitch=Math.atan2(height(x+2*u,z+2*w)-height(x-2*u,z-2*w),4);
      const roll=Math.atan2(height(x+w,z-u)-height(x-w,z+u),2);
      mesh.rotation.set(-pitch,a,roll,'YXZ');
    }
    v.place=place;place(x,z,yaw);world.wallIndex.add(c);
    v.item={id:'fleet-'+type,type:'fleet',name,vehicle:v,position:mesh.position,radius:kit.l+1.76,
      prompt:type==='bus'?'[E] Board crew bus to Valley Steel':'[E] Drive '+name};
    world.interactables.push(v.item);fleet.push(v);return v;
  }
  spawn('flat','Steel flatbed',254.17,-139,0);
  spawn('box','Freight lorry',assembly.x+22,assembly.z+55,0);
  const bus=spawn('bus','Crew bus',assembly.x-99,assembly.z+54,Math.PI/2);
  function blocked(v,x,z,a){
    const u=Math.sin(a),w=Math.cos(a);
    for(let i=-2;i<=2;i++){
      const f=i*(v.kit.l-1.03)/2;
      const q={x:x+u*f,y:v.mesh.position.y,z:z+w*f};
      const px=q.x,pz=q.z;
      resolve(q,1.43,world,v.c);
      if(Math.abs(q.x-px)+Math.abs(q.z-pz)>.002)return true;
      if(waterway(px,pz)&&height(px,pz)<-.2)return true;
    }
    const overlaps=p=>{
      const dx=p.x-x,dz=p.z-z;
      return Math.abs(dx*w-dz*u)<1.98&&Math.abs(dx*u+dz*w)<v.kit.l+.91;
    };
    return world.npcs.some(n=>overlaps(n.pos))||
      (v===bus&&overlaps(player.onBike?player.bike.mesh.position:player.mesh.position))||
      (!player.onBike&&overlaps(player.bike.mesh.position));
  }
  function enter(v){
    if(player.onBike||player.onBoat||player.swimming||player.carriedItem||player.isStargazing||v===bus)return false;
    player.truck=v;player.mesh.visible=false;player.mesh.position.copy(v.mesh.position);
    player.camYaw=v.yaw+Math.PI;player.camPitch=.198;player.isFirstPerson=false;
    player.verticalVel=0;player.grounded=true;return true;
  }
  function leave(transfer=false){
    const v=player.truck;if(!v)return true;
    if(!transfer&&Math.abs(v.speed)>.34)return false;
    if(!transfer){
      const {x,z,sin,cos}=v.c;
      let found=false;
      for(const k of [-1,1])for(const dz of [1.85,0,-1.88]){
        const p=new T.Vector3(x+k*2.24*cos+dz*sin,0,z-k*2.24*sin+dz*cos);
        p.y=height(p.x,p.z);const before=p.clone();
        resolve(p,.46,world);
        if(p.distanceTo(before)>.01||Math.abs(p.y-v.mesh.position.y)>.78||waterway(p.x,p.z)||world.npcs.some(n=>n.pos.distanceTo(p)<1))continue;
        player.mesh.position.copy(p);found=true;break;
      }
      if(!found)return false;
    }
    v.speed=0;v.lamps=false;v.kit.update(0,false,false);
    player.truck=null;player.mesh.visible=!player.isFirstPerson;
    player.mesh.rotation.set(0,v.yaw,0);return true;
  }
  function drive(keys,dt){
    const v=player.truck;if(!v)return;
    const {x,z}=v.c,wet=world.skyUniforms.rain.value;
    const paved=trailDistance(x,z,true)<.6||Math.abs(x-assembly.x)<140&&Math.abs(z-assembly.z)<77;
    const power=Number(!!keys.w)-Number(!!keys.s);
    const brake=keys[' ']||power*v.speed<0;
    const top=paved?(v.type==='flat'?25:30):8;
    v.speed=clamp(v.speed+dt*(power*(brake?10:4.63)+Math.sin(v.mesh.rotation.x)*5.6),-6.2,top);
    if(!power||keys[' '])v.speed=Math.sign(v.speed)*Math.max(0,Math.abs(v.speed)-(keys[' ']?15-4*wet:1.7)*dt);
    v.steer=damp(v.steer,Number(!!keys.a)-Number(!!keys.d),7,dt);
    const steps=Math.max(1,Math.ceil(Math.abs(v.speed)*dt/.16));
    let distance=0;
    world.wallIndex.delete(v.c);
    for(let j=0;j<steps;j++){
      const ds=v.speed*dt/steps,a=v.yaw+ds*v.steer*.167/(1+Math.abs(v.speed)*.091);
      const xx=v.c.x+Math.sin(a)*ds,zz=v.c.z+Math.cos(a)*ds;
      const climb=Math.abs(height(xx,zz)-height(v.c.x,v.c.z));
      if(Math.max(Math.abs(xx),Math.abs(zz))>49993||climb>Math.abs(ds)*.65+.045||blocked(v,xx,zz,a)){v.speed=0;break;}
      v.place(xx,zz,a);distance+=ds;
    }
    world.wallIndex.add(v.c);v.kit.update(distance,brake,v.lamps);
    player.mesh.position.copy(v.mesh.position);
  }
  const stop=new T.Group(),kit=batch(stop);
  stop.position.set(assembly.x-99,4.065,assembly.z+49);
  const post=new T.MeshStandardMaterial({color:0x465657,metalness:.52});
  kit.block(post,0,1.6,0,.104,3.2,.104);
  kit.sign('CREW BUS','VALLEY STEEL',0,2.85,-.074,3.52,'#145b54',Math.PI);
  kit.finish();scene.add(stop);
  world.wallIndex.add({type:'circle',x:stop.position.x,z:stop.position.z,r:.13,label:'Crew bus stop'});
  world.interactables.push({id:'crew-stop',type:'shuttle',name:'Crew bus',destination:'works',radius:3.24,
    position:stop.position,prompt:'[E] Crew bus to Valley Steel'});
  const signs=new T.Group(),road=batch(signs);
  signs.position.set(22,4,assembly.z+89);
  for(const dx of [-2.39,2.39]){
    road.block(post,dx,2.16,0,.14,4.32,.14);
    world.wallIndex.add({type:'circle',x:22+dx,z:signs.position.z,r:.15,label:'Highway sign'});
  }
  road.sign('←  STARBASE','NORTH CAPE PAD   ↑',0,3.68,.086,6.76,'#194f43');
  road.finish();scene.add(signs);
  let travel=0;
  function update(p,dt){
    signs.visible=signs.position.distanceToSquared(p)<550**2;
    stop.visible=stop.position.distanceToSquared(p)<250**2;
    for(const v of fleet)v.mesh.visible=v.mesh.position.distanceToSquared(p)<470**2;
    if(!bus.mesh.visible)return;
    // Shuttle pauses at each stop on the apron. The west door serves Valley Steel.
    const path=106,r=6,half=path+Math.PI*r,cycle=2*half;
    const d=travel%(cycle+60),q=d<30?0:d<half+30?d-30:d<half+60?half:d-60;
    const k=q%half,back=q>=half,s=back?-1:1,a=Math.max(0,(k-path)/r);
    const x=assembly.x-46+s*(-53+Math.min(k,path)+r*Math.sin(a));
    const z=assembly.z+60-s*r*Math.cos(a),yaw=(back?-1:1)*Math.PI/2-a;
    const delta=Math.hypot(x-bus.c.x,z-bus.c.z);
    if(!blocked(bus,x,z,yaw)){
      world.wallIndex.delete(bus.c);bus.place(x,z,yaw);world.wallIndex.add(bus.c);
      bus.kit.update(Math.min(delta,dt*5),delta<.01,false);travel+=dt*5;
    }
  }
  return {fleet,enter,leave,drive,update};
}
