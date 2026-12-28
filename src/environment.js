import * as THREE from 'three';

export function panorama() {
  const tex = new THREE.TextureLoader().load('/peaks.jpg');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.MirroredRepeatWrapping;
  return tex;
}

// Both the water and the sky sample the same horizon in linear space.
export const horizon = `
  uniform sampler2D rangeMap;
  uniform float rain, sunGlow;
  uniform vec3 sunDir;
  vec3 distant(vec3 d) {
    vec2 uv = vec2(atan(d.x, d.z) / 3.14159265 + 0.62, 0.01 + asin(clamp(d.y,-1.,1.)) * 1.74);
    vec3 ridge = texture2D(rangeMap, uv).rgb;
    ridge = mix(vec3(.033,.078,.098),ridge,smoothstep(.08,.24,uv.y));
    float luma = dot(ridge, vec3(.2126,.7152,.0722));
    ridge = mix(ridge, vec3(.56,.71,.82)*luma, rain*.8);
    vec3 tint = mix(vec3(0.016,0.027,0.065), vec3(1.12,1.03,.93), sunGlow);
    float sun = pow(max(0.,dot(d, sunDir)), 220.);
    return ridge*tint + vec3(1.,.57,.24)*sun*sunGlow*(1.-rain)*1.2;
  }
`;

export function lakeSurface(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 p;
      void main() {
        p = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
      }`,
    fragmentShader: horizon + `
      uniform float uTime;
      varying vec3 p;
      void main() {
        vec2 q = p.xz;
        vec3 eye = normalize(cameraPosition-p);
        float t = uTime;
        float w = sin(q.x*1.7+sin(q.y*2.4+t)+t*1.9)+.32*sin(dot(q,vec2(9.3,4.1))-t*3.);
        float r = sin(q.y*4.2+sin(q.x*1.1-t)+t*1.7)+.4*sin(dot(q,vec2(7.2,12.))-t*3.8);
        vec3 n = normalize(vec3(.025*w,1.,.038*r)*(1.+vec3(.85,0.,.85)*rain));
        vec3 ray = reflect(-eye,n);
        float fresnel = pow(1.-max(0.,dot(n,eye)),4.);
        vec3 deep = vec3(.012,.087,.095)*(.1+sunGlow);
        vec3 color = mix(deep,distant(ray),.34+.56*fresnel);
        color += vec3(3.,2.,1.2)*pow(max(dot(ray,sunDir),0.),650.)*sunGlow*(1.-rain);
        gl_FragColor = vec4(color,1.);
      }`
  });
}

export function plantForest(scene, world, height, bark, collider) {
  const pine = new THREE.TextureLoader().load('/pine.png');
  pine.colorSpace = THREE.SRGBColorSpace;
  const leaves = new THREE.MeshStandardMaterial({map:pine, alphaTest:.48, side:THREE.DoubleSide, roughness:.95});
  // Curved crowns catch light across their width. The three intersecting
  // surfaces share a textured, solid trunk and a single instance buffer.
  const crown = new THREE.PlaneGeometry(7,12,6,2);
  const pos = crown.attributes.position;
  for (let i=0;i<pos.count;i++) pos.setZ(i,.09*pos.getX(i)**2);
  crown.computeVertexNormals();
  const canopy = new THREE.InstancedMesh(crown,leaves,6000);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.09,.29,6,8),bark,2000);
  const dummy = new THREE.Object3D();
  let count = 0;
  for (let i=0;i<2000;i++) {
    const a=i*2.39996;
    const r=26+Math.pow((i+.5)/2000,1.17)*950;
    const x=Math.cos(a)*r, z=Math.sin(a)*r, y=height(x,z);
    if (Math.abs(x)<7 || Math.abs(z-8)<6 && Math.abs(x)<52 ||
        world.isNavigableWater(x,z) || Math.hypot((x+52)/1.4,z-68)<36 ||
        Math.abs(x-45)<8 && z>0 && z<165 ||
        Math.hypot(x-85,z+64)<28 || Math.hypot(x-18,z+34)<14 ||
        Math.hypot(x-6,z+16)<17 || Math.abs(x+46)<6 && z>24 && z<60 ||
        world.buildingFootprints.some(b => Math.abs(x-b.x)<b.w+3 && Math.abs(z-b.z)<b.d+3)) continue;
    const scale=.7+.82*(.5+.5*Math.sin(i*32.712));
    dummy.scale.setScalar(scale);
    dummy.position.set(x,y+2.6*scale,z);
    dummy.rotation.y=a;
    dummy.updateMatrix();
    trunks.setMatrixAt(count,dummy.matrix);
    dummy.position.y=y+5.7*scale;
    for (let j=0;j<3;j++) {
      dummy.rotation.y=a+j*Math.PI/3;
      dummy.updateMatrix();
      canopy.setMatrixAt(count*3+j,dummy.matrix);
    }
    collider(x,z,.3*scale,'Cedar');
    count++;
  }
  trunks.count=count;
  canopy.count=count*3;
  for (const mesh of [canopy,trunks]) {
    mesh.castShadow=mesh.receiveShadow=true;
    scene.add(mesh);
  }
}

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
    scene.fog.density+=wet*.004;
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
