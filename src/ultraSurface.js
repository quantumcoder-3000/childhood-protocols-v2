import * as T from 'three';

// Tileable, octave-summed height, central differences for normal XY and
// independent pore roughness, packed into a single RGBA texture.
export function reliefMap(size = 2048) {
  const data = new Uint8Array(size * size * 4);
  const height = new Float32Array(size * size);
  let seed = 1984;
  const random = () => ((seed = Math.imul(1664525, seed) + 1013904223 | 0) >>> 0) / 4294967296;
  for (let step = 64; step >= 1; step /= 2) {
    const n = size / step, mask = n - 1;
    const values = Float32Array.from({length:n*n}, random);
    const weight = .079 + .18 / Math.sqrt(step);
    for (let y=0; y<size; y++) {
      const a = (y / step | 0) * n, b = (a + n) % values.length;
      const fy = y % step / step;
      for (let x=0; x<size; x++) {
        const i=x/step|0, j=(i+1)&mask, fx=x%step/step;
        height[y*size+x] += weight * (
          (1-fy)*(values[a+i]*(1-fx)+values[a+j]*fx) +
          fy*(values[b+i]*(1-fx)+values[b+j]*fx));
      }
    }
  }
  const byte = v => Math.round(255 * Math.max(0, Math.min(1,v)));
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const p=y*size+x, m=size-1;
    data[p*4] = byte(.5+1.32*(height[y*size+((x-1)&m)]-height[y*size+((x+1)&m)]));
    data[p*4+1] = byte(.5+1.32*(height[((y-1)&m)*size+x]-height[((y+1)&m)*size+x]));
    data[p*4+2] = byte(.18+.54*height[p]+random()*.28);
    data[p*4+3] = byte(height[p]);
  }
  const texture = new T.DataTexture(data,size,size);
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.anisotropy=8;
  texture.needsUpdate=true;
  return texture;
}

// A sparse journal holds stamps throughout the session. Only the 64 m window
// around the player lives on the GPU, including after revisiting a district.
export function tracks() {
  const cells = new Map(), centre = new T.Vector2(Infinity, Infinity);
  const canvas = document.createElement('canvas');
  canvas.width=canvas.height=2048;
  const ctx=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.flipY=false;
  let last=null, left=1;
  function stamp([x,z,angle,w,h,shoe,pool]) {
    ctx.save();
    ctx.translate(1024+(x-centre.x)*32,1024+(z-centre.y)*32);
    ctx.rotate(angle);
    if(pool){
      ctx.scale(w,h);
      const ring=ctx.createRadialGradient(0,0,.2,0,0,1);
      ring.addColorStop(0,'#1309ff');ring.addColorStop(1,'#0000ff00');
      ctx.fillStyle=ring;ctx.fillRect(-1,-1,2,2);ctx.restore();map.needsUpdate=true;return;
    }
    ctx.fillStyle=shoe?'#bb4600':'#be7600';
    ctx.fillRect(-w/2,-h/2,w,h);
    ctx.fillStyle='#532800';
    for (let i=1; i<h; i+=3) ctx.fillRect(-w/2,i-h/2,w,.8);
    ctx.restore();
    map.needsUpdate=true;
  }
  function record(mark) {
    const key=Math.floor(mark[0]/16)+','+Math.floor(mark[1]/16);
    if(!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(mark);
    stamp(mark);
  }
  function update(player, rain, seconds) {
    const vehicle=player.truck || (player.onBike && player.bike);
    const p=vehicle?vehicle.mesh.position:player.mesh.position;
    const cx=Math.round(p.x/16), cz=Math.round(p.z/16);
    if(centre.x!==cx*16 || centre.y!==cz*16) {
      centre.set(cx*16,cz*16);
      ctx.clearRect(0,0,2048,2048);
      for(let x=cx-3;x<=cx+2;x++)for(let z=cz-3;z<=cz+2;z++)
        cells.get(x+','+z)?.forEach(stamp);
      map.needsUpdate=true;
    }
    if(!vehicle && (!player.grounded || player.swimming || player.onBoat || !player.mesh.visible)){
      last=null;return;
    }
    if(!last || last.distanceTo(p)>12){ last=p.clone();return; }
    const dx=p.x-last.x,dz=p.z-last.z,d=Math.hypot(dx,dz);
    const stride=vehicle?.22:.54;
    if(d<stride) return;
    const yaw=Math.atan2(dx,dz);
    while(Math.hypot(p.x-last.x,p.z-last.z)>=stride){
      last.x+=dx/d*stride;last.z+=dz/d*stride;last.y=p.y;
      for(const side of player.truck?[-.88,.88]:[vehicle?0:left*.092])
        record([last.x+dz/d*side,last.z-dx/d*side,yaw,player.truck?9:vehicle?2:3,8,!vehicle]);
      left*=-1;
      if(rain>.5 && Math.sin(seconds*7)>.75) {
        const x=last.x+1.5*Math.cos(last.z), z=last.z+.94*Math.sin(last.x);
        record([x,z,yaw,17,24,false,true]);
      }
    }
  }
  return {map,centre,update};
}

export function surfaceSystem(journal, sky) {
  const relief=reliefMap();
  const original=new WeakMap();
  function patch(material) {
    if (!material?.isMeshStandardMaterial || material.transparent || original.has(material)) return;
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey;
    const signature=key.call(material);
    original.set(material,{compile,key});
    material.customProgramCacheKey=()=>signature+'-micro2';
    material.onBeforeCompile=function(s,r) {
      compile.call(this,s,r);
      Object.assign(s.uniforms,{
        uRelief:{value:relief},uRain:sky.rain,
        uTrack:{value:journal.map},uCentre:{value:journal.centre}
      });
      const common='varying vec3 microWorld; uniform sampler2D uRelief;\n';
      s.vertexShader=common+s.vertexShader.replace('#include <project_vertex>',`
        vec4 microPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          microPoint=instanceMatrix*microPoint;
        #endif
        microWorld=(modelMatrix*microPoint).xyz;
        #if !defined(USE_SKINNING) && !defined(USE_INSTANCING)
          float rise=texture2D(uRelief,microWorld.xz*.16+microWorld.y*.11).a-.5;
          transformed+=normal*rise*${material.userData.ground?'0.034':'0.003'};
        #endif
        #include <project_vertex>
      `);
      s.fragmentShader=common+'uniform sampler2D uTrack; uniform vec2 uCentre; uniform float uRain;\n'+
        s.fragmentShader.replace('#include <lights_physical_fragment>',`
          vec3 microN=normalize((vec4(normal,0.)*viewMatrix).xyz);
          vec3 weights=pow(abs(microN),vec3(5.));
          weights/=max(.001,weights.x+weights.y+weights.z);
          vec3 u=microWorld*.216;
          vec4 grit4=texture2D(uRelief,u.yz)*weights.x+texture2D(uRelief,u.xz)*weights.y+texture2D(uRelief,u.xy)*weights.z;
          vec2 inkUv=.5+(microWorld.xz-uCentre)/64.;
          vec4 marks=texture2D(uTrack,clamp(inkUv,0.,1.))*step(max(abs(inkUv.x-.5),abs(inkUv.y-.5)),.499)*smoothstep(.74,.96,microN.y);
          float pool=marks.b*uRain;
          float damp=uRain*smoothstep(.24,.92,microN.y);
          float bump=(1.-pool)*(.16+.27*roughnessFactor);
          vec3 hNormal=normalize(vec3((grit4.rg-.5)*bump,1.));
          vec3 axis=normalize(cross(normal,abs(normal.z)<.97?vec3(0.,0.,1.):vec3(0.,1.,0.)));
          normal=normalize(mat3(axis,cross(normal,axis),normal)*hNormal);
          diffuseColor.rgb*=mix(.84,1.14,grit4.a)*mix(vec3(1.),vec3(.39,.29,.19),marks.r*(.57+uRain*.37));
          roughnessFactor=clamp(roughnessFactor*(.6+grit4.b*.78)*(1.-damp*.37)-pool*.58,.046,1.);
          float specMask=max(metalnessFactor*.88,damp*(1.-roughnessFactor)*.75);
          #include <lights_physical_fragment>
        `).replace('#include <opaque_fragment>',`
          #include <opaque_fragment>
          gl_FragColor.a=1.-specMask;
        `);
    };
    material.needsUpdate=true;
  }
  function reset(material) {
    const saved=original.get(material);
    if(!saved)return;
    material.onBeforeCompile=saved.compile;
    material.customProgramCacheKey=saved.key;
    original.delete(material);
    material.needsUpdate=true;
  }
  return {patch,reset,dispose(){relief.dispose();}};
}
