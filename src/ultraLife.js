import * as T from 'three';

// Dense rain queries an orthographic depth capture of terrain and roofs.
// The last fraction of each flight expands into a ring tangent to the impact.
export function downpour(scene, samples) {
  const size=1024;
  const target=new T.WebGLRenderTarget(size,size,{samples,depthTexture:new T.DepthTexture(size,size)});
  const cam=new T.OrthographicCamera(-26,26,26,-26,.1,128.1);
  cam.up.set(0,0,-1);cam.layers.set(22);
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide});
  const uniforms={roof:{value:target.depthTexture},now:{value:0},centre:{value:cam.position}};
  const g=new T.InstancedBufferGeometry();
  const quad=new T.PlaneGeometry(1,1);
  g.setIndex(quad.index);g.setAttribute('position',quad.attributes.position);
  const drops=28000;
  const random=Float32Array.from({length:drops*4},Math.random);
  g.setAttribute('seed',new T.InstancedBufferAttribute(random,4));
  g.instanceCount=drops;
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,uniforms,
    vertexShader:`
      attribute vec4 seed;
      uniform float now;
      uniform vec3 centre;
      uniform sampler2D roof;
      varying vec3 splash;
      void main(){
        vec2 xz=floor(centre.xz)+(seed.xy-.5)*48.;
        float cycle=fract(now*(.91+seed.z*.38)+seed.w);
        vec2 uv=(xz-centre.xz)*vec2(1.,-1.)/52.+.5;
        float floorY=centre.y-.1-texture2D(roof,uv).r*128.;
        float impact=clamp((cycle-.887)/.113,0.,1.);
        vec2 p=position.xy;
        splash=vec3(2.*p,impact);
        vec3 hit=vec3(xz.x,floorY+.023,xz.y);
        if(impact>0.){
          vec2 shift=p*(.043+.29*impact);
          hit.xz+=shift;
          hit.y=centre.y-.072-texture2D(roof,uv+shift*vec2(1.,-1.)/52.).r*128.;
        }else{
          float h=(.887-cycle)*24.+(p.y+.5)*(.24+.42*seed.z);
          hit+=vec3(-.12*h,h,.033*h)+vec3(viewMatrix[0].x,0.,viewMatrix[2].x)*p.x*.012;
        }
        gl_Position=projectionMatrix*viewMatrix*vec4(hit,1.);
      }`,
    fragmentShader:`
      varying vec3 splash;
      void main(){
        float a=.34*(1.-abs(splash.y));
        if(splash.z>0.) a=.59*(1.-splash.z)*(1.-smoothstep(.04,.21,abs(length(splash.xy)-.81)));
        gl_FragColor=vec4(.61,.78,.91,a);
      }`
  });
  mat.forceSinglePass=true;
  const rain=new T.Mesh(g,mat);rain.frustumCulled=false;rain.renderOrder=1200;scene.add(rain);
  return {
    update(renderer,eye,t){
      uniforms.now.value=t;
      cam.position.copy(eye);cam.position.y+=64;cam.lookAt(eye);
      const old=scene.overrideMaterial;
      scene.overrideMaterial=depth;
      try{renderer.setRenderTarget(target);renderer.render(scene,cam);}
      finally{scene.overrideMaterial=old;renderer.setRenderTarget(null);}
    },
    dispose(){scene.remove(rain);mat.dispose();depth.dispose();target.dispose();g.dispose();quad.dispose();}
  };
}

// A player-relative voxel volume. Re-inject the sky, terrain occlusion, lamps
// and emissive windows every frame, then perform three diffuse transfers.
export function irradiance(height, buildings) {
  const X=24,Y=12,Z=24,N=X*Y*Z;
  const data=new Uint8Array(N*4), field=new T.Data3DTexture(data,X,Y,Z);
  field.minFilter=field.magFilter=T.LinearFilter;
  const light=new Float32Array(N*3),A=light.slice(),B=light.slice(),solid=new Uint8Array(N);
  const origin=new T.Vector3(),p=new T.Vector3(),rgb=new T.Color();
  const idx=(x,y,z)=>x+X*(y+Y*z);
  function inject(x,y,z,color,power){
    const i=Math.floor((x-origin.x)/3),j=Math.floor((y-origin.y)/3),k=Math.floor((z-origin.z)/3);
    if(i<0||j<0||k<0||i>=X||j>=Y||k>=Z)return;
    const q=idx(i,j,k)*3;
    light[q]+=power*color.r; light[q+1]+=power*color.g; light[q+2]+=power*color.b;
  }
  function update(eye,sky,lights) {
    origin.set(Math.floor(eye.x/3)*3-36,Math.floor(eye.y/3)*3-12,Math.floor(eye.z/3)*3-36);
    const sun=sky.sunGlow.value*(1.-.53*sky.rain.value);
    light.fill(0);
    for(let z=0;z<Z;z++)for(let x=0;x<X;x++){
      const h=height(origin.x+x*3+1.5,origin.z+z*3+1.5);
      for(let y=0;y<Y;y++){
        const i=idx(x,y,z);
        solid[i]=origin.y+(y+.5)*3<h;
        const energy=(solid[i]?.012:.038)*(.13+sun);
        light[i*3]=energy;light[i*3+1]=energy*1.16;light[i*3+2]=energy*1.42;
      }
    }
    rgb.setHex(0xffb161);
    for(const b of buildings){
      if(Math.abs(b.x-eye.x)>45||Math.abs(b.z-eye.z)>45)continue;
      const floor=height(b.x,b.z);
      for(let x=-b.w/2;x<=b.w/2;x+=3) for(let z=-b.d/2;z<=b.d/2;z+=3){
        const u=Math.floor((b.x+x-origin.x)/3),v=Math.floor((b.z+z-origin.z)/3),y=Math.floor((floor+2-origin.y)/3);
        if(u>=0&&v>=0&&y>=0&&u<X&&v<Z&&y<Y)solid[idx(u,y,v)]=1;
      }
      if(!b.windows) inject(b.x,floor+2,b.z+b.d*.51,rgb,.09+(1.-sun)*.48);
    }
    for(const o of lights){
      o.getWorldPosition(p);
      if(o.isLight)inject(p.x,p.y,p.z,o.color,Math.min(2,o.intensity*.17));
      else inject(p.x,p.y,p.z,o.material.emissive,Math.min(1.8,o.material.emissiveIntensity*.62));
    }
    A.set(light);
    let src=A,dst=B;
    for(let n=0;n<3;n++){
      dst.set(light);
      for(let z=1;z<Z-1;z++)for(let y=1;y<Y-1;y++)for(let x=1;x<X-1;x++){
        const i=idx(x,y,z);
        for(let c=0;c<3;c++){
          const k=i*3+c,b=X*3,d=X*Y*3;
          dst[k]+=(solid[i]?[.061,.046,.031][c]:.112)*(src[k-3]+src[k+3]+src[k-b]+src[k+b]+src[k-d]+src[k+d]);
        }
      }
      [src,dst]=[dst,src];
    }
    for(let i=0;i<N;i++)for(let c=0;c<3;c++)data[i*4+c]=Math.min(255,Math.floor(src[i*3+c]*210));
    field.needsUpdate=true;
  }
  return {field,origin,update};
}

export function fabric(width,height,cols,rows,flag=false) {
  const geometry=new T.PlaneGeometry(width,height,cols,rows);
  const a=geometry.attributes.position;
  const prev=a.array.slice(),rest=a.array.slice(),edges=[];
  for(let i=0;i<a.count;i++){
    const x=i%(cols+1),y=Math.floor(i/(cols+1));
    if(x)edges.push([i-1,i,width/cols]);
    if(y)edges.push([i-cols-1,i,height/rows]);
    if(y&&x)edges.push([i-cols-2,i,Math.hypot(width/cols,height/rows)]);
    if(y&&x<cols)edges.push([i-cols,i,Math.hypot(width/cols,height/rows)]);
  }
  const fixed=i=>flag?i%(cols+1)===0:i<=cols;
  const delta=new T.Vector3();
  function step(dt,t,force){
    const d=Math.min(.032,dt),p=a.array;
    for(let i=0;i<a.count;i++){
      if(fixed(i))continue;
      const k=i*3;
      for(let j=0;j<3;j++){
        const next=p[k+j]+.956*(p[k+j]-prev[k+j]);
        prev[k+j]=p[k+j];p[k+j]=next;
      }
      p[k]+=(flag?12:.12)*d*d;
      p[k+1]-=(flag?3:9.8)*d*d;
      p[k+2]+=(Math.sin(4*t+rest[k]*12+rest[k+1]*7)*(flag?18:1.2)+force)*d*d;
    }
    for(let s=0;s<7;s++){
      for(const [i,j,length] of edges){
        delta.set(p[3*j]-p[3*i],p[3*j+1]-p[3*i+1],p[3*j+2]-p[3*i+2]);
        delta.multiplyScalar((1-length/Math.max(1e-6,delta.length()))*(fixed(i)||fixed(j)?1:.5));
        if(!fixed(i)){p[3*i]+=delta.x;p[3*i+1]+=delta.y;p[3*i+2]+=delta.z;}
        if(!fixed(j)){p[3*j]-=delta.x;p[3*j+1]-=delta.y;p[3*j+2]-=delta.z;}
      }
      if(!flag)for(let i=cols+1;i<a.count;i++)p[i*3+2]=T.MathUtils.clamp(p[i*3+2],-.052,.012);
    }
    a.needsUpdate=true;geometry.computeVertexNormals();
  }
  return {geometry,step};
}

export function garments(scene,world,player,height) {
  const rigs=new Map(),flags=[];
  function add(parent,w,h,x,y,z,color,flag=false) {
    const sheet=fabric(w,h,flag?14:w<.05?2:7,flag?8:6,flag);
    const mat=new T.MeshStandardMaterial({color,roughness:.89,side:T.DoubleSide});
    const mesh=new T.Mesh(sheet.geometry,mat);
    mesh.position.set(x,y,z);mesh.castShadow=true;mesh.frustumCulled=false;
    parent.add(mesh);
    return {step:sheet.step,dispose(){mesh.removeFromParent();sheet.geometry.dispose();mat.dispose();}};
  }
  for(const b of world.buildingFootprints.slice(0,6)){
    const pole=new T.Mesh(new T.CylinderGeometry(.025,.029,2),new T.MeshStandardMaterial({color:0x45382b}));
    pole.position.set(b.x,height(b.x,b.z)+(b.roofHeight||6)+.48,b.z);
    scene.add(pole);
    flags.push(add(pole,1.38,.67,.69,.58,0,flags.length%2?0x319689:0xe47a3b,true));
    flags.push({step(){},dispose(){pole.removeFromParent();pole.geometry.dispose();pole.material.dispose();}});
  }
  function update(dt,t,eye){
    const actors=new Set([player.rig,...world.npcs.filter(n=>n.rig.torsoGroup&&n.pos.distanceToSquared(eye)<32**2).map(n=>n.rig)]);
    for(const [rig,items] of rigs)if(!actors.has(rig)){items.forEach(i=>i.dispose());rigs.delete(rig);}
    for(const rig of actors){
      if(!rigs.has(rig)){
        const main=rig===player.rig, torso=rig.torsoGroup;
        const items=[add(torso,.358,main?.31:.22,0,.083,-.12,main?0x994028:0x346760)];
        if(main)for(const side of [-1,1])items.push(add(torso,.026,.27,side*.105,.123,-.285,0x5c4127));
        rigs.set(rig,items);
      }
      for(const item of rigs.get(rig))item.step(dt,t,rig===player.rig?-Math.abs(Math.sin(player.walkCycle||0))*2:-.8);
    }
    flags.forEach(f=>f.step(dt,t,0));
  }
  return {update,dispose(){for(const items of rigs.values())items.forEach(i=>i.dispose());flags.forEach(f=>f.dispose());}};
}
