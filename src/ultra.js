import * as T from 'three';
import { surfaceSystem, tracks } from './ultraSurface.js';
import { downpour, irradiance, garments } from './ultraLife.js';
import { targets, finishPass } from './ultraFrame.js';

function configureShadow(shadow,size,radius,far) {
  shadow.map?.dispose();shadow.map=null;
  shadow.mapSize.set(size,size);
  Object.assign(shadow.camera,{top:radius,bottom:-radius,left:-radius,right:radius,far});
  shadow.camera.updateProjectionMatrix();
}

export function stressMode(renderer,scene,camera,world,player,height,device) {
  const sky=world.skyUniforms, shadow=world.sunMoonLight.shadow;
  const panel=document.getElementById('stress-readout');
  const previous={size:shadow.mapSize.x,radius:shadow.camera.top,far:shadow.camera.far};
  const flags=new WeakMap();
  const lights=[];
  let frame,probes,post,surface,rain,cloth,journal,active=false,failed=false;
  let start=0,frames=0,last=0;
  const oldError=renderer.debug.onShaderError;
  const eachMaterial=(o,fn)=>Array.isArray(o.material)?o.material.forEach(fn):fn(o.material);

  function setup(o) {
    if(o.isPointLight||o.isSpotLight||o.material?.emissiveIntensity>0&&o.material.emissive?.getHex())lights.push(o);
    if(!o.isMesh&&!o.isLine&&!o.isPoints||flags.has(o))return;
    flags.set(o,[o.frustumCulled,o.castShadow,o.receiveShadow,o.layers.mask]);
    o.frustumCulled=false;
    if(!o.isMesh||o===world.dome||o===world.sunDisc||o===world.moonDisc)return;
    if(o===world.water){o.layers.enable(22);return;}
    if(o.material?.transparent||o.material?.isShaderMaterial)return;
    o.castShadow=o.receiveShadow=true;
    if(!o.material.userData?.blades)o.layers.enable(22);
    eachMaterial(o,surface.patch);
  }

  function restore(o) {
    const saved=flags.get(o);
    if(!saved)return;
    [o.frustumCulled,o.castShadow,o.receiveShadow,o.layers.mask]=saved;
    if(o.material)eachMaterial(o,surface.reset);
    flags.delete(o);
  }

  function resize() {
    frame.resize();
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    world.water.material.uniforms.outputSize?.value.set(frame.scene.width,frame.scene.height);
  }

  function enable() {
    active=true;failed=false;
    renderer.debug.onShaderError=(gl,program,v,f)=>{
      console.error('Stress shader',gl.getProgramInfoLog(program),gl.getShaderInfoLog(v),gl.getShaderInfoLog(f));
      failed=true;
    };
    world.stress=true;sky.stress.value=1;
    frame=targets(renderer,device);
    resize();
    renderer.shadowMap.enabled=true;
    configureShadow(shadow,frame.shadow,185,880);
    journal??=tracks();
    surface=surfaceSystem(journal,sky);
    rain=downpour(scene,frame.samples);
    probes=irradiance(height,world.buildingFootprints);
    cloth=garments(scene,world,player,height);
    post=finishPass(frame.scene,probes,camera,sky);
    world.water.setUltra(frame.refract);
    world.dome.material.defines.ULTRA_SKY=1;
    world.dome.material.needsUpdate=true;
    panel.hidden=false;
    panel.textContent='MELTDOWN   /   Compiling shaders…   F9 to exit';
    start=performance.now();frames=0;last=0;
  }

  function disable() {
    if(!active)return;
    renderer.setRenderTarget(null);
    renderer.debug.onShaderError=oldError;
    world.stress=active=false;sky.stress.value=0;
    if(surface)scene.traverse(restore);
    configureShadow(shadow,previous.size,previous.radius,previous.far);
    renderer.shadowMap.needsUpdate=true;
    world.water.setUltra(null);
    delete world.dome.material.defines.ULTRA_SKY;
    world.dome.material.needsUpdate=true;
    frame?.dispose();probes?.field.dispose();post?.dispose();rain?.dispose();surface?.dispose();cloth?.dispose();
    frame=probes=post=rain=surface=cloth=null;
    lights.length=0;
    panel.hidden=true;
  }

  function render(t,underwater) {
    const eye=camera.position;
    cloth.update(last?Math.max(.001,t-last):.016,t,eye);last=t;
    journal.update(player,sky.rain.value,t);
    lights.length=0;
    scene.traverseVisible(setup);
    probes.update(eye,sky,lights);
    renderer.shadowMap.needsUpdate=false;
    rain.update(renderer,eye,t);
    renderer.shadowMap.needsUpdate=true;
    const water=world.water;
    // No feedback loop: capture everything behind the water into a distinct target.
    water.visible=false;
    try {
      renderer.setRenderTarget(frame.refract);
      renderer.render(scene,camera);
    } finally {water.visible=true;}
    renderer.setRenderTarget(frame.scene);
    renderer.render(scene,camera);
    post.render(renderer,underwater);
    if(failed)throw new Error('The GPU rejected an ultra shader.');
    frames++;
    const now=performance.now();
    if(now-start>=450 || frames===1 && panel.textContent.includes('Compiling')){
      const {width,height}=frame.scene;
      panel.textContent='MELTDOWN   /   F9 to exit\n'+(1000*frames/(now-start)).toFixed(1)+' FPS   ·   '+
        renderer.info.render.calls.toLocaleString()+' draws   ·   '+(renderer.info.render.triangles/1e6).toFixed(1)+'M triangles\n'+
        width+' × '+height+'   ·   '+(frame.samples?frame.samples+'× MSAA':'MSAA unavailable')+
        '   ·   '+(frame.hdr?'HDR':'8-bit')+'   ·   '+frame.shadow+' PCF\n'+device;
      start=now;frames=0;
    }
  }
  return {enable,disable,resize,render,get active(){return active;}};
}
