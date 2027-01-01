import * as THREE from 'three';

export function weatherSystem(scene,world) {
  const points = new Float32Array(850*6);
  for (let i=0;i<points.length;i+=6) {
    points[i]=Math.random()*32-16;
    points[i+1]=Math.random()*19-8;
    points[i+2]=Math.random()*32-16;
    points[i+3]=points[i]+.035;
    points[i+5]=points[i+2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(points,3));
  const drops = new THREE.LineSegments(geo,new THREE.LineBasicMaterial({
    color:0xd3e2ed,transparent:true,opacity:.32,depthWrite:false
  }));
  drops.frustumCulled=false;
  scene.add(drops);
  const snow=new THREE.Points(new THREE.BufferGeometry(),new THREE.PointsMaterial({color:0xecf4ff,size:.082,opacity:.82,transparent:true,depthWrite:false}));
  const flakes=Float32Array.from({length:3500*3},()=>Math.random()*29-14.5);
  snow.geometry.setAttribute('position',new THREE.BufferAttribute(flakes,3));snow.frustumCulled=false;scene.add(snow);
  let wet=0,elapsed=0,lastFlash=0;
  world.skyUniforms.mist={value:0};
  const settings=document.getElementById('weather');
  const modes=['clear','mist','rain','storm','clear','snow'];
  const ground=world.ground;
  return (dt,camera,day) => {
    elapsed+=dt;
    const mode=world.weather=world.stress?'storm':settings.value==='cycle'?modes[Math.floor(elapsed/70)%modes.length]:settings.value;
    const amount=world.stress?1:Number(document.getElementById('intensity').value)/100;
    const storm=mode==='storm';
    wet=THREE.MathUtils.damp(wet,(mode==='rain'||storm?1:mode==='snow'?.38:0)*amount,1.37,dt);
    const fog=mode==='mist'?1:storm?.62:mode==='snow'?.71:0;
    world.skyUniforms.mist.value=THREE.MathUtils.damp(world.skyUniforms.mist.value,fog*amount,.8,dt);
    snow.visible=mode==='snow'&&amount>0;
    if(snow.visible){
      snow.position.copy(camera.position);snow.geometry.setDrawRange(0,Math.floor(3500*amount));
      for(let i=0;i<flakes.length;i+=3){
        flakes[i+1]-=dt*(1.7+.001*(i%739));if(flakes[i+1]<-13)flakes[i+1]+=26;
        flakes[i]+=dt*(.62+Math.sin(i+elapsed)*.35);if(flakes[i]>14.5)flakes[i]-=29;
      }
      snow.geometry.attributes.position.needsUpdate=true;
    }
    if(storm&&amount>.1&&elapsed-lastFlash>11.3){lastFlash=elapsed;world.thunder=elapsed;}
    if(storm&&elapsed-lastFlash<.16)world.sunMoonLight.intensity+=amount*8;
    world.road.clearcoat=.05+wet*.78;
    if(ground)ground.clearcoat=.01+.16*wet;
    world.skyUniforms.rain.value=wet;
    world.road.roughness=.82-wet*.66;
    world.road.color.setRGB(.65,.55,.44).multiplyScalar(1-.55*wet);
    world.sunMoonLight.intensity*=1-wet*.73;
    scene.environmentIntensity=(.06+day*.55)*(1-.33*wet);
    scene.fog.density+=wet*.00022;
    drops.visible=!world.stress&&wet>.01&&!snow.visible;
    if (!drops.visible) return;
    drops.position.copy(camera.position);
    drops.material.opacity=(storm?.58:.31)*wet;
    for(let i=1;i<points.length;i+=6){
      points[i]-=dt*(storm?21:14);
      if(points[i]<-8) points[i]+=19;
      points[i+3]=points[i]+.32;
    }
    geo.attributes.position.needsUpdate=true;
  };
}
