import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { mask } from './forest.js';
import { noise } from './land.js';
const glNoise=`
float hash2(vec2 p){vec3 p3=fract(p.xyx*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
float valueNoise(vec2 p){
  vec2 f=fract(p),i=floor(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
}`;
function worldUV(shader) {
  shader.vertexShader='varying vec3 wp; varying vec3 wn;\n'+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n wp=(modelMatrix*vec4(position,1.)).xyz; wn=normalize(mat3(modelMatrix)*normal);');
  shader.fragmentShader='varying vec3 wp; varying vec3 wn; uniform float wet;\n'+glNoise+'\n'+shader.fragmentShader;
}
export function groundMaterial(tex,sky,road=false){
  const m=new T.MeshStandardMaterial({map:road?tex.cobble:tex.grassTerrain,normalMap:road?tex.cobbleNormal:tex.grassTerrainNormal,roughness:.93});
  m.customProgramCacheKey=()=>road?'wet-street':'soil-snow';
  m.onBeforeCompile=s=>{
    worldUV(s);
    Object.assign(s.uniforms,{wet:sky.rain,earth:{value:tex.forestGround},earthN:{value:tex.forestGroundNormal},gravel:{value:tex.rock},stoneN:{value:tex.rockNormal}});
    s.fragmentShader='uniform sampler2D earth, earthN, gravel, stoneN;\n'+s.fragmentShader;
    s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
      vec2 g=wp.xz;
      float macro=valueNoise(.033*g);
      float mid=valueNoise(g*.26+macro*2.);
      float detail=valueNoise(g*2.3);
      vec2 q=g*vec2(1.,-1.)*.228;
      vec2 q2=mat2(.8,-.6,.6,.8)*q*.587;
      float cliff=smoothstep(.1,.55,1.-wn.y);
      float snow=smoothstep(395.,702.,wp.y+135.*mid+68.*macro)*smoothstep(.34,.81,wn.y);
      float dirt=clamp(smoothstep(.34,.69,mid*.68+macro*.32)+.68*(1.-smoothstep(-.4,1.,wp.y))+.5*cliff,0.,1.);
      float stones=max(cliff,smoothstep(.64,.94,mid*.57+detail*.43));
      float waterMask=smoothstep(.46,.72,valueNoise(g*.52)+.18*detail)*smoothstep(.975,1.,wn.y);
      float puddle=wet*wet*waterMask;
      vec3 Ntex;
      `+(road?`
      vec3 street=texture2D(map,vMapUv).rgb;
      float asphalt=smoothstep(.62,.87,macro*.57+mid*.43);
      diffuseColor.rgb*=mix(street,vec3(.084,.081,.072)*(.7+.4*detail),asphalt);
      Ntex=texture2D(normalMap,vNormalMapUv).xyz;
      `:`
      vec3 meadow=mix(texture2D(map,q).rgb,texture2D(map,q2).rgb,macro)*vec3(.53,.73,.34);
      vec3 soil=texture2D(earth,q*1.52).rgb;
      float roots=1.-smoothstep(.009,.061,abs(valueNoise(vec2(g.x*2.8,g.y*.71)+mid*3.)-.5));
      soil=mix(soil*vec3(.71,.57,.46),soil*vec3(1.21,1.05,.82),macro);
      soil=mix(soil,vec3(.072,.039,.021),roots*.55);
      vec3 stone=texture2D(gravel,mix(q*.93,q*.073,cliff)).rgb;
      vec3 base=mix(meadow,soil,dirt);
      base=mix(base,stone*vec3(.5,.48,.43),stones);
      base=mix(base,vec3(.75,.81,.89)*(.71+.4*detail),snow);
      diffuseColor.rgb*=base;
      Ntex=mix(mix(texture2D(normalMap,q).xyz,texture2D(earthN,q*1.52).xyz,dirt),texture2D(stoneN,q).xyz,stones);
      `)+`
      diffuseColor.rgb*=(.79+.31*macro+.13*detail)*(1.-wet*.29-puddle*.15);
      `).replace('#include <roughnessmap_fragment>',`
      float roughnessFactor=mix(.79+.16*mid-.29*wet,.077,puddle);
      `).replace('#include <normal_fragment_maps>',`
      vec3 tn=Ntex*2.-1.;
      tn.xy*=mix(.82,.028,puddle)*(1.-snow*.64);
      normal=normalize(tbn*tn);
      `);
  };
  return m;
}

export function reservoir(scene,sky){
  const river=new T.PlaneGeometry(5200,54,420,1);
  const p=river.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-165-55*Math.sin(p.getX(i)*.004));
  const lake=new T.CircleGeometry(34,80).scale(1.4,1,1).translate(-52,-68,0);
  const outlet=new T.PlaneGeometry(19,72).translate(-52,-122,0);
  const water=new Reflector(mergeGeometries([river,lake,outlet]),{
    textureWidth:640,textureHeight:360,multisample:0,clipBias:.0005,
    shader:{uniforms:{tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null}},
    vertexShader:`uniform mat4 textureMatrix;varying vec4 reflected;varying vec3 pos;
      void main(){reflected=textureMatrix*vec4(position,1.);pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,rain,sunGlow;uniform vec3 sunDir;
      varying vec4 reflected;varying vec3 pos;
      `+glNoise+`
      void main(){
        vec3 eye=normalize(cameraPosition-pos);
        vec2 q=pos.xz;
        vec2 ripples=vec2(valueNoise(q*1.21+uTime*.66),valueNoise(q*2.34-vec2(uTime*.67,.13)))-.5;
        ripples+=.23*(vec2(valueNoise(q*8.-uTime),valueNoise(q*7.+uTime))-.5);
        vec3 N=normalize(vec3(.083*ripples.x,1.,.078*ripples.y));
        vec2 uv=reflected.xy/reflected.w+ripples*(.032+.043*rain);
        vec3 reflectedColor=texture2D(tDiffuse,clamp(uv,.003,.997)).rgb;
        float fresnel=.25+.66*pow(1.-clamp(dot(eye,N),0.,1.),3.);
        vec3 rgb=mix(vec3(.011,.089,.092)*(.085+sunGlow),reflectedColor,fresnel);
        rgb+=vec3(3.,2.,1.2)*pow(max(dot(reflect(-eye,N),sunDir),0.),720.)*sunGlow*(1.-rain);
        gl_FragColor=vec4(rgb,1.);
      }` }
  });
  Object.assign(water.material.uniforms,sky);
  water.rotation.x=-Math.PI/2;water.position.y=-.5;
  const render=water.onBeforeRender;let count=0;
  water.onBeforeRender=function(renderer,scene,camera){
    const {x,z}=camera.position,quality=document.getElementById('quality').value;
    const dist=Math.min(Math.hypot((x+52)/1.4,z-68)-34,Math.abs(z-165-55*Math.sin(x*.004))-27);
    const interval=dist>38?32:dist>12?8:quality==='high'?1:quality==='lite'?4:2;
    if(count++%interval===0)render(renderer,scene,camera);
  };
  scene.add(water);
}

// Reconstruct each pixel's view ray from scene depth, integrate height-dependent
// extinction through drifting density and add forward-scattered sunlight.
export function valleyAir(composer,camera,quality){
  for(const target of [composer.renderTarget1,composer.renderTarget2]){
    target.depthTexture=new T.DepthTexture(target.width,target.height,T.UnsignedIntType);
  }
  const pass=new ShaderPass({
    uniforms:{tDiffuse:{value:null},depthMap:{value:null},invProj:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()},
      beamOrigin:{value:new T.Vector3()},beamDirection:{value:new T.Vector3()},sun:{value:new T.Vector3()},day:{value:1},rain:{value:0},seconds:{value:0},steps:{value:7},lens:{value:0}},
    vertexShader:`varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse,depthMap;uniform mat4 invProj,camWorld;uniform vec3 sun,beamOrigin,beamDirection;
      uniform float day,rain,seconds,lens;uniform int steps;varying vec2 tc;
      `+glNoise+`
      void main(){
        float depth=texture2D(depthMap,tc).r;
        vec4 v=invProj*vec4(tc*2.-1.,depth*2.-1.,1.);
        vec3 eye=camWorld[3].xyz;
        vec3 ray=mat3(camWorld)*(v.xyz/v.w);
        float dist=length(ray); vec3 dir=normalize(ray);
        vec3 rgb=texture2D(tDiffuse,tc).rgb;
        if(lens>.0){
          vec2 radius=vec2(.00065,.00112)*lens*smoothstep(14.,90.,dist);
          rgb=(rgb*4.+texture2D(tDiffuse,tc+radius).rgb+texture2D(tDiffuse,tc-radius).rgb+
          texture2D(tDiffuse,tc+vec2(radius.x,-radius.y)).rgb+texture2D(tDiffuse,tc+vec2(-radius.x,radius.y)).rgb)*.125;
        }
        float lengthStep=min(dist,4200.)/float(steps);
        float tau=0.;
        float dither=hash2(gl_FragCoord.xy)*.35;
        for(int i=0;i<12;i++){
          if(i>=steps)break;
          vec3 p=eye+dir*((float(i)+.27+dither)*lengthStep);
          float patchiness=.53+.75*valueNoise(p.xz*.007+p.y*.013+seconds*.012);
          tau+=lengthStep*exp(-max(p.y,0.)/(145.+rain*65.))*patchiness*(.00032+.0027*rain);
        }
        float scatter=pow(max(dot(dir,sun),0.),12.);
        vec3 light=mix(vec3(.012,.021,.052),vec3(.47,.57,.64)+vec3(.69,.39,.14)*scatter,day);
        float beam=0.;
        if((day<.6||rain>.45)&&distance(eye,beamOrigin)<80.){
          float dl=min(dist,60.)/12.;
          for(int i=0;i<12;i++){
            vec3 v=eye+dir*((float(i)+.32+dither)*dl)-beamOrigin;
            float along=dot(v,beamDirection);
            float radius=.18+.21*max(0.,along);
            float cone=1.-smoothstep(.38*radius,radius,length(v-beamDirection*along));
            beam+=dl*cone*step(0.,along)*(1.-smoothstep(8.,44.,along))/(1.+.09*along*along);
          }
        }
        gl_FragColor=vec4(mix(rgb,light,1.-exp(-tau))+vec3(1.,.79,.48)*beam*(.062+.095*rain),1.);
      }`
  });
  const render=pass.render.bind(pass);
  pass.render=(r,w,read,dt,mask)=>{
    const u=pass.uniforms;
    u.depthMap.value=read.depthTexture;u.invProj.value.copy(camera.projectionMatrixInverse);u.camWorld.value.copy(camera.matrixWorld);
    u.steps.value=quality.value==='high'?12:quality.value==='lite'?3:6;
    u.lens.value=quality.value==='high'?1:0;
    render(r,w,read,dt,mask);
  };
  composer.addPass(pass);
  return (sky,t)=>{
    const u=pass.uniforms;u.sun.value.copy(sky.sunDir.value);u.day.value=sky.sunGlow.value;
    u.beamOrigin.value.copy(sky.beamOrigin.value);
    u.beamDirection.value.copy(sky.beamDirection.value);
    u.rain.value=sky.rain.value;u.seconds.value=t;
  };
}

export function meadow(scene,world,height,landmarks){
  const pos=[],colors=[];
  for(let i=0;i<9;i++){
    const a=i*2.4,x=.144*Math.cos(a),z=.144*Math.sin(a),h=.21+.19*(i%4)/3;
    pos.push(x-.024*Math.sin(a),0,z+.024*Math.cos(a),x*1.76,h,z*1.76,x+.024*Math.sin(a),0,z-.024*Math.cos(a));
    colors.push(.09,.13,.024,.71,.79,.19,.09,.13,.024);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  mat.onBeforeCompile=s=>{
    s.uniforms.clock=world.skyUniforms.uTime;s.uniforms.sun=world.skyUniforms.sunDir;s.uniforms.day=world.skyUniforms.sunGlow;
    s.vertexShader='uniform float clock; varying float tip;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      tip=position.y*2.4;
      transformed.x+=tip*.081*sin(clock*2.24+origin.x*.71+sin(origin.z))*(1.-smoothstep(23.,48.,distance(cameraPosition,origin)));
    `);
    s.fragmentShader='uniform vec3 sun;uniform float day; varying float tip;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*day*(.13+.56*pow(max(dot(normalize(vViewPosition),-mat3(viewMatrix)*sun),0.),4.))*tip;
      #include <opaque_fragment>
    `.replace('normalize(vViewPosition)','vec3(0.,0.,1.)'));
  };
  let old='';
  const active=new Map();
  return (camera,quality)=>{
    const x=Math.floor(camera.position.x/16),z=Math.floor(camera.position.z/16);
    const key=x+','+z+quality;if(key===old)return;old=key;
    const radius=quality==='lite'?1:quality==='high'?4:3;
    for(const [id,m] of active)if(Math.hypot(m.userData.x-x,m.userData.z-z)>radius+.5){
      scene.remove(m);m.dispose();active.delete(id);
    }
    for(let i=x-radius;i<=x+radius;i++)for(let j=z-radius;j<=z+radius;j++){
      const d=Math.hypot(i-x,j-z),id=i+','+j;
      if(d>radius+.5)continue;
      if(!active.has(id)){
        let seed=Math.imul(i,738391)^Math.imul(j,247193)^643;
        const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
        const mesh=new T.InstancedMesh(geo,mat,512);mesh.userData={x:i,z:j};
        let n=0;
        for(let a=0;a<185;a++){
          const gx=(i+rand())*16,gz=(j+rand())*16;
          const zone=mask(gx,gz,world,height,landmarks,true);
          if(!zone||zone.y>530||noise(gx*.42,gz*.42)<.26)continue;
          for(let k=0;k<3&&n<512;k++){
            const px=gx+(rand()-.5)*.61,pz=gz+(rand()-.5)*.61;
            const m=new T.Matrix4().makeRotationY(rand()*6.28).scale(new T.Vector3(.87,.52+rand()*.69,.87)).setPosition(px,height(px,pz)-.025,pz);
            mesh.setMatrixAt(n,m);mesh.setColorAt(n++,new T.Color().setHSL(.2+.049*rand(),.42,.4+rand()*.21));
          }
        }
        mesh.userData.full=n;mesh.receiveShadow=true;active.set(id,mesh);scene.add(mesh);
      }
      const mesh=active.get(id);
      mesh.count=Math.floor(mesh.userData.full*(d<1.5?1:d<2.6?.45:.15));
      mesh.boundingSphere=null;
    }
  };
}
