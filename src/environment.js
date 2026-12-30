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
  let wet=0;
  return (dt,camera,day) => {
    wet = THREE.MathUtils.damp(wet, document.getElementById('weather').value==='rain' ? 1 : 0, 2, dt);
    world.skyUniforms.rain.value=wet;
    world.road.roughness=.82-wet*.66;
    world.road.color.setRGB(.65,.55,.44).multiplyScalar(1-.55*wet);
    world.sunMoonLight.intensity*=1-wet*.73;
    scene.environmentIntensity=(.06+day*.55)*(1-.33*wet);
    scene.fog.density+=wet*.00022;
    drops.visible=wet>.01;
    if (!drops.visible) return;
    drops.position.copy(camera.position);
    drops.material.opacity=.3*wet;
    for(let i=1;i<points.length;i+=6){
      points[i]-=dt*14;
      if(points[i]<-8) points[i]+=19;
      points[i+3]=points[i]+.32;
    }
    geo.attributes.position.needsUpdate=true;
  };
}
