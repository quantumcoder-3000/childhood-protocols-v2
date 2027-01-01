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
function roughnessTexture(){
  const a=new Uint8Array(256*256*4);
  for(let i=0;i<a.length;i+=4){
    const x=(i/4)%256,z=Math.floor(i/1024);
    let v=.0;
    for(const f of [8,32,128]){
      const q=x*f/256,p=z*f/256;
      const periodic=(u,w)=>noise(u,w)*(1-u/f)*(1-w/f)+noise(u-f,w)*(u/f)*(1-w/f)+
        noise(u,w-f)*(1-u/f)*(w/f)+noise(u-f,w-f)*(u/f)*(w/f);
      v+=periodic(q,p)/3;
    }
    a[i]=a[i+1]=a[i+2]=255*v;a[i+3]=255;
  }
  const t=new T.DataTexture(a,256,256);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.needsUpdate=true;return t;
}
let grainMap;
export function groundMaterial(tex,sky,road=false,trails=null){
  const m=new T.MeshPhysicalMaterial({clearcoat:.02,clearcoatRoughness:.14,roughnessMap:grainMap??=roughnessTexture(),map:road?tex.cobble:tex.grassTerrain,normalMap:road?tex.cobbleNormal:tex.grassTerrainNormal,roughness:.93});
  m.customProgramCacheKey=()=>road?'wet-street':'soil-snow';
  m.onBeforeCompile=s=>{
    worldUV(s);
    if(trails){
      s.uniforms.trailMap={value:trails.map};s.uniforms.trailCentre={value:trails.centre};
      s.fragmentShader='uniform sampler2D trailMap;uniform vec2 trailCentre;\n'+s.fragmentShader;
    }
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
      float bank=0.,track=0.;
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
      float channel=abs(g.y-165.-55.*sin(g.x*.004));
      float lakeEdge=length((g-vec2(-52.,68.))/vec2(1.4,1.));
      bool riparian=(channel<30.&&abs(g.x)<2600.)||lakeEdge<35.||
                    (abs(g.x+52.)<11.&&g.y>87.&&g.y<161.)||g.y<-48540.;
      bank=riparian?1.-smoothstep(-.49,.44,wp.y+.19*(detail-.5)+.11*(mid-.5)):0.;
      float grit=texture2D(roughnessMap,g*.95).g;
      vec3 base=mix(meadow,soil,dirt);
      if(cliff>.01||wp.y>290.){
        vec3 axes=pow(abs(wn),vec3(5.));
        axes/=max(.001,axes.x+axes.y+axes.z);
        float layer=wp.y+.16*wp.x+.09*wp.z+macro*2.8;
        vec3 outcrop=texture2D(gravel,vec2(wp.z,layer)*.084).rgb*axes.x+
          texture2D(gravel,vec2(wp.x,layer)*.079).rgb*axes.z+stone*axes.y;
        float seam=smoothstep(.75,.99,sin(layer*2.18+mid*1.3));
        stone=mix(stone,outcrop,.79)*mix(vec3(.76,.72,.68),vec3(1.23,1.1,.97),macro)*(1.-seam*.29);
        snow=clamp(snow+(.7*mid+.3*grit-.5)*.44*smoothstep(302.,544.,wp.y),0.,1.);
      }
      base=mix(base,stone*vec3(.5,.48,.43),stones);
      base=mix(base,vec3(.75,.81,.89)*(.71+.4*detail),snow);
      float coast=1.-smoothstep(-48597.,-48519.,wp.z+macro*15.);
      if(coast>.0){
        float sandGrain=texture2D(roughnessMap,q*2.5).g;
        float tide=smoothstep(-.44,.68,wp.y+.1*mid);
        vec3 sand=vec3(.49,.374,.224)*(.62+.18*detail+.45*sandGrain)*(.42+.58*tide);
        base=mix(base,sand,coast);
      }
      vec2 rel=g-trailCentre;
      if(max(abs(rel.x),abs(rel.y))<511.){
        vec3 r=texture2D(trailMap,.5+(rel+vec2(grit-.5,detail-.5)*.11)/1024.).rgb;
        float margin=1.-smoothstep(268.,509.,max(abs(rel.x),abs(rel.y)));
        track=smoothstep(.13,.79,r.r+.32*(detail-.5))*margin*(1.-bank);
        vec3 trail=mix(soil*vec3(1.52,1.32,1.11),stone*.78,.13+.32*grit);
        vec3 tar=vec3(.103,.102,.097)*(.68+grit*.38+detail*.28+macro*.21)*(1.-.41*wet);
        tar=mix(tar,vec3(.8,.72,.48)*(.78+.2*detail),smoothstep(.1,.79,r.g));
        base=mix(base,mix(trail*(1.-r.g*(.21+.26*wet))*(.9+.28*detail),tar,smoothstep(.05,.44,r.b)),track);
      }
      if(abs(wp.x-260.)<16. && wp.z>-170. && wp.z<-86.){
        float path=abs(wp.x-260.-.9*sin(wp.z*.12));
        float track=1.-smoothstep(.24,.52,abs(path-1.54));
        float fade=(1.-smoothstep(3.,5.,path+mid))*(1.-smoothstep(-117.,-86.,wp.z));
        base=mix(base,mix(soil*vec3(1.08,.92,.72),stone*.38,.32)*(.97-.43*track),fade);
      }
      if(riparian){
        float pebbles=smoothstep(.61,.85,grit+.11*detail);
        base=mix(base,mix(soil*vec3(.83,.69,.56),stone*.7,pebbles),bank*(1.-coast)*.68);
        base*=1.-bank*.53;
      }
      diffuseColor.rgb*=base*(.86+.27*grit);
      puddle=max(puddle,bank*.87);
      Ntex=mix(mix(texture2D(normalMap,q).xyz,texture2D(earthN,q*1.52).xyz,dirt),texture2D(stoneN,q).xyz,stones);
      Ntex=mix(Ntex,texture2D(earthN,q*2.34).xyz,track*.57);
      `)+`
      diffuseColor.rgb*=(.79+.31*macro+.13*detail)*(1.-wet*.29-puddle*.15);
      `).replace('#include <roughnessmap_fragment>',`
      float grain=texture2D(roughnessMap,wp.xz*.37).g;
      float roughnessFactor=mix(.68+.13*mid+.16*grain-.29*wet,.077,puddle);
      
      `).replace('#include <normal_fragment_maps>',`
      vec3 tn=Ntex*2.-1.;
      tn.xy*=mix(.82,.028,puddle)*(1.-snow*.64);
      normal=normalize(tbn*tn);
      `);
  };
  m.userData.ground=true;return m;
}

export function reservoir(scene,sky,bed){
  const river=new T.PlaneGeometry(5200,54,1600,20);
  const p=river.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)-165-55*Math.sin(p.getX(i)*.004));
  const lake=new T.RingGeometry(0,34,120,28).scale(1.4,1,1).translate(-52,-68,0);
  const outlet=new T.PlaneGeometry(19,72,10,36).translate(-52,-122,0);
  for(const geo of [river,lake,outlet]){
    const pos=geo.attributes.position,depth=new Float32Array(pos.count);
    for(let k=0;k<depth.length;k++)depth[k]=-.5-bed(pos.getX(k),-pos.getY(k));
    geo.setAttribute('waterDepth',new T.BufferAttribute(depth,1));
  }
  const water=new Reflector(mergeGeometries([river,lake,outlet]),{
    textureWidth:640,textureHeight:360,multisample:0,clipBias:.0005,
    shader:{uniforms:{tDiffuse:{value:null},color:{value:null},textureMatrix:{value:null}},
    vertexShader:`
      #ifdef ULTRA_WATER
        uniform float uTime,rain;
        vec3 swell(vec2 q,vec2 dir,float period,float a,float speed){
          float phase=dot(q,dir)*period-uTime*speed;
          return vec3(dir.x*cos(phase)*.63,sin(phase),dir.y*cos(phase)*.63)*a;
        }
      #endif
      uniform mat4 textureMatrix;attribute float waterDepth;varying float localDepth;varying vec4 reflected;varying vec3 pos;
      void main(){localDepth=waterDepth;reflected=textureMatrix*vec4(position,1.);pos=(modelMatrix*vec4(position,1.)).xyz;
      #ifdef ULTRA_WATER
        bool sea=pos.z<-47000.;
        float fade=sea?1.:smoothstep(.01,.72,waterDepth);
        float amp=sea?.24:.043;
        pos+=fade*amp*(.76+rain*.67)*(
          swell(pos.xz,vec2(.6,.8),1.74,1.,2.2)+swell(pos.xz,vec2(-.8,.6),2.61,.45,2.8)
          +swell(pos.xz,vec2(0.,1.),5.7,.17,3.7)+swell(pos.xz,vec2(1.,0.),9.7,.07,4.8));
      #endif
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,rain,sunGlow;uniform vec3 sunDir;
      uniform vec3 wake;varying float localDepth;
      #ifdef ULTRA_WATER
        uniform sampler2D submergedScene;
        uniform vec2 outputSize;
      #endif
      varying vec4 reflected;varying vec3 pos;
      `+glNoise+`
      void main(){
        vec3 eye=normalize(cameraPosition-pos);
        if(cameraPosition.y<-.5){
          gl_FragColor=vec4(mix(vec3(.018,.13,.18),vec3(.51,.873,.81),max(0.,-eye.y))*(.46+sunGlow*.68),1.);return;
        }
        vec2 q=pos.xz;
        bool sea=q.y<-47000.;
        float shore=q.y+48628.+min(1.,abs(q.x)/440.)*32.*sin(q.x*.007);
        float depth=sea?clamp(-shore*.087,0.,26.):max(localDepth,0.);
        float chop=sin(shore*1.28-uTime*1.62+valueNoise(q*.23)*2.7);
        float shorePhase=sea?chop:sin(depth*13.-uTime*2.4+valueNoise(q*.63)*3.);
        float breaker=smoothstep(.29,.98,shorePhase)*(1.-smoothstep(.02,sea?1.28:.48,depth));
        float dist=distance(pos,cameraPosition);
        vec2 flow=vec2(-uTime*.57,.17*sin(uTime));
        if(!sea&&q.y>110.)q+=flow;
        vec2 delta=pos.xz-wake.xy;
        float r=length(delta);
        float ring=sin(r*12.-5.4*uTime)*exp(-r*.96)*wake.z;
        vec2 ripples=vec2(valueNoise(q*1.21+uTime*.66),valueNoise(q*2.34-vec2(uTime*.67,.13)))-.5;
        ripples+=.23*(vec2(valueNoise(q*8.-uTime),valueNoise(q*7.+uTime))-.5);
        if(pos.z<-47000.)ripples+=vec2(.24*sin(q.x*.51+uTime*.63),.6*sin(q.y*1.42+uTime*1.53+2.*valueNoise(q*.08)));
        if(dist<62.){
          vec2 waveUV=mat2(.83,-.56,.56,.83)*q;
          ripples+=.13*vec2(sin(waveUV.x*3.+uTime*1.42),cos(waveUV.y*2.4+uTime*1.67));
          ripples+=delta/max(.01,r)*ring*2.3;
          if(rain>.05){
            vec2 c=floor(q*2.);
            float a=fract(hash2(c)+uTime*1.8);
            vec2 offset=fract(q*2.)-.5;
            ripples+=rain*offset*4.*(1.-a)*(1.-smoothstep(.015,.073,abs(length(offset)-a*.47)));
          }
        }
        ripples*=1.-.87*smoothstep(50.,420.,dist);
        vec3 N=normalize(vec3(.133*ripples.x,1.,.125*ripples.y));
        #ifdef ULTRA_WATER
          vec3 waveN=normalize(cross(dFdx(pos),dFdy(pos)));
          N=normalize(N+waveN*sign(waveN.y));
          ripples+=N.xz;
        #endif
        float distanceFade=1.-smoothstep(38.,370.,distance(cameraPosition,pos));
        vec2 uv=reflected.xy/reflected.w+ripples*(.032+.043*rain)*distanceFade;
        #ifdef ULTRA_WATER
          vec3 reflectedColor=mix(vec3(.35,.47,.61),vec3(.64,.69,.73),pow(1.-abs(eye.y),3.))*(.06+.8*sunGlow);
        #else
          vec3 reflectedColor=texture2D(tDiffuse,clamp(uv,.003,.997)).rgb;
        #endif
        if(pos.z<-47000.)reflectedColor=mix(vec3(.31,.447,.545)*(.04+sunGlow*.92),reflectedColor,distanceFade);
        float incidence=clamp(dot(eye,N),0.,1.);
        float fresnel=.042+.94*pow(1.-incidence,4.);
        float path=depth/max(.29,incidence);
        vec3 transmission=exp(-vec3(.79,.33,.24)*path);
        vec3 scatter=mix(sea?vec3(.012,.105,.153):vec3(.008,.061,.076),vec3(.14,.31,.224),transmission);
        float foamNoise=valueNoise(q*6.8+uTime*.37);
        float foam=clamp((.31+foamNoise)*breaker*(sea?.95:.38)+
          (1.-smoothstep(.007,.102,depth))*(.13+foamNoise*.32)+.19*abs(ring),0.,.97);
        vec3 rgb=mix(scatter*(.052+sunGlow),reflectedColor,.14+.84*fresnel);
        rgb+=vec3(3.,2.,1.2)*pow(max(dot(reflect(-eye,N),sunDir),0.),720.)*sunGlow*(1.-rain);
        rgb=mix(rgb,vec3(.76,.86,.82)*(.057+sunGlow),foam);
        float alpha=clamp(.12+.85*(1.-exp(-path*.77))+.79*fresnel+.7*foam,.14,1.);
        #ifdef ULTRA_WATER
          vec2 bend=gl_FragCoord.xy/outputSize+N.xz*.043*smoothstep(.0,.84,path);
          vec3 bedRGB=texture2D(submergedScene,clamp(bend,.001,.999)).rgb;
          float froth=smoothstep(.62,1.,foamNoise)*smoothstep(.04,.24,length(N.xz));
          rgb=mix(bedRGB*mix(vec3(1.),transmission,.46),rgb,alpha);
          rgb+=vec3(.54,.61,.63)*froth*(.1+sunGlow);
          gl_FragColor=vec4(rgb,.21+.32*foam);
        #else
          gl_FragColor=vec4(rgb,alpha);
        #endif
      }` }
  });
  const wake=new T.Vector3();
  Object.assign(water.material.uniforms,sky,{wake:{value:wake}});
  water.material.transparent=true;water.material.depthWrite=true;
  water.wake=wake;
  water.rotation.x=-Math.PI/2;water.position.y=-.5;
  const valley=water.geometry,sea=new T.PlaneGeometry(122000,15000).translate(0,56075,0);
  sea.setAttribute('waterDepth',new T.BufferAttribute(new Float32Array(4),1));
  let coast=false, denseLake, denseSea;
  water.setUltra=target=>{
    if(target){
      const disk=new T.RingGeometry(0,34,512,164).scale(1.4,1,1).translate(-52,-68,0);
      const pos=disk.attributes.position,depth=new Float32Array(pos.count);
      for(let k=0;k<depth.length;k++)depth[k]=-.5-bed(pos.getX(k),-pos.getY(k));
      disk.setAttribute('waterDepth',new T.BufferAttribute(depth,1));
      denseLake=mergeGeometries([river,disk,outlet]);disk.dispose();
      denseSea=new T.PlaneGeometry(2,2,768,384);
      const verts=denseSea.attributes.position;
      for(let j=0;j<verts.count;j++){
        const x=verts.getX(j),y=(verts.getY(j)+1)*.5;
        verts.setXYZ(j,130*x+61000*x**9,48575+178*y+14822*y**9,0);
      }
      denseSea.setAttribute('waterDepth',new T.BufferAttribute(new Float32Array(verts.count),1));
      water.material.defines.ULTRA_WATER=1;
      water.material.uniforms.submergedScene={value:target.texture};
      water.material.uniforms.outputSize={value:new T.Vector2(target.width,target.height)};
      water.material.blending=T.NoBlending;
    }else{
      denseLake?.dispose();denseSea?.dispose();denseLake=denseSea=null;
      delete water.material.defines.ULTRA_WATER;
      delete water.material.uniforms.submergedScene;delete water.material.uniforms.outputSize;
      water.material.blending=T.NormalBlending;
    }
    water.material.needsUpdate=true;
    water.geometry=coast?(denseSea||sea):(denseLake||valley);
    water.position.x=0;
    count=0;
  };
  water.region=(z,x=0)=>{
    water.position.x=denseSea&&z<-41000?Math.round(x/8)*8:0;
    if(coast===(z<-41000))return;
    coast=!coast;water.geometry=coast?(denseSea||sea):(denseLake||valley);count=0;
  };
  const render=water.onBeforeRender;let count=0;
  water.onBeforeRender=function(renderer,scene,camera){
    const {x,z}=camera.position,quality=document.getElementById('quality').value;
    if(denseLake)return; // Current frame SSR replaces the planar mirror.
    if(!coast&&Math.abs(z)>6850)return;
    const dist=coast?z+48628:Math.min(Math.hypot((x+52)/1.4,z-68)-34,Math.abs(z-165-55*Math.sin(x*.004))-27);
    const interval=dist>38?32:dist>12?8:quality==='high'?1:quality==='lite'?4:2;
    if(count++%interval===0)render(renderer,scene,camera);
  };
  water.material.side=T.DoubleSide;water.material.forceSinglePass=true;
  scene.add(water);return water;
}

// Reconstruct each pixel's view ray from scene depth, integrate height-dependent
// extinction through drifting density and add forward-scattered sunlight.
export function valleyAir(composer,camera,quality){
  for(const target of [composer.renderTarget1,composer.renderTarget2]){
    target.depthTexture=new T.DepthTexture(target.width,target.height,T.UnsignedIntType);
  }
  const pass=new ShaderPass({
    uniforms:{tDiffuse:{value:null},depthMap:{value:null},invProj:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()},
      proj:{value:new T.Matrix4()},previous:{value:new T.Matrix4()},motion:{value:0},tracing:{value:0},submerged:{value:0},mist:{value:0},
      beamOrigin:{value:new T.Vector3()},beamDirection:{value:new T.Vector3()},sun:{value:new T.Vector3()},day:{value:1},rain:{value:0},seconds:{value:0},steps:{value:7},lens:{value:0}},
    vertexShader:`varying vec2 tc; void main(){tc=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`uniform sampler2D tDiffuse,depthMap;uniform mat4 invProj,camWorld;uniform vec3 sun,beamOrigin,beamDirection;
      uniform mat4 proj,previous;
      uniform float motion,tracing,submerged,mist;
      uniform float day,rain,seconds,lens;uniform int steps;varying vec2 tc;
      `+glNoise+`
      void main(){
        float depth=texture2D(depthMap,tc).r;
        vec4 v=invProj*vec4(tc*2.-1.,depth*2.-1.,1.);
        vec3 eye=camWorld[3].xyz;
        vec3 ray=mat3(camWorld)*(v.xyz/v.w);
        float dist=length(ray); vec3 dir=normalize(ray);
        vec3 rgb=texture2D(tDiffuse,tc).rgb;
        vec3 viewP=v.xyz/v.w;
        vec3 n=normalize(cross(dFdx(viewP),dFdy(viewP)));
        vec3 nw=mat3(camWorld)*n;
        vec3 hit=eye+ray;
        if(tracing>.5 && rain>.12 && dist<46. && nw.y>.84 && dir.y<-.025 && submerged<.5){
          // Screen-space specular rays, traced against the opaque depth buffer.
          vec3 rd=reflect(normalize(viewP),n);
          vec3 q=viewP+n*.055;
          for(int k=1;k<=20;k++){
            q+=rd*(.1+.077*float(k));
            vec4 clip=proj*vec4(q,1.);
            vec2 uv=.5+.5*clip.xy/clip.w;
            if(clip.w<=.1||any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998))))break;
            vec4 behind=invProj*vec4(uv*2.-1.,texture2D(depthMap,uv).r*2.-1.,1.);
            float gap=behind.z/behind.w-q.z;
            if(gap>.015&&gap<.18+.061*float(k)){
              float edge=smoothstep(0.,.135,min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y)));
              float wetPatch=smoothstep(.43,.73,valueNoise(hit.xz*.52)+.18*valueNoise(hit.xz*2.3));
              rgb=mix(rgb,texture2D(tDiffuse,uv).rgb,.55*edge*wetPatch*rain*rain*(1.-abs(dir.y)));
              break;
            }
          }
        }
        if(lens>.0){
          vec2 radius=vec2(.00065,.00112)*lens*smoothstep(14.,90.,dist);
          rgb=(rgb*4.+texture2D(tDiffuse,tc+radius).rgb+texture2D(tDiffuse,tc-radius).rgb+
          texture2D(tDiffuse,tc+vec2(radius.x,-radius.y)).rgb+texture2D(tDiffuse,tc+vec2(-radius.x,radius.y)).rgb)*.125;
        }
        if(motion>.0&&dist>.8){
          vec4 prev=previous*vec4(hit,1.);
          vec2 vel=clamp((tc-(prev.xy/prev.w*.5+.5))*motion,vec2(-.014),vec2(.014));
          if(prev.w>0.&&length(vel)>.0006){
            for(int j=1;j<=4;j++) rgb+=texture2D(tDiffuse,clamp(tc-vel*float(j)*.25,.001,.999)).rgb;
            rgb*=.2;
          }
        }
        if(submerged>.5){
          vec3 caustic=vec3(.12,.54,.44)*pow(1.-abs(2.*valueNoise(hit.xz*2.+seconds*.44)-1.),9.);
          vec3 attenuation=exp(-dist*vec3(.32,.127,.092));
          vec3 haze=vec3(.017,.184,.212)*(.18+.82*day);
          gl_FragColor=vec4((rgb+caustic*day)*attenuation+haze*(1.-attenuation),1.);
          return;
        }
        float lengthStep=min(dist,4200.)/float(steps);
        float tau=0.;
        float dither=hash2(gl_FragCoord.xy)*.35;
        for(int i=0;i<12;i++){
          if(i>=steps)break;
          vec3 p=eye+dir*((float(i)+.27+dither)*lengthStep);
          float patchiness=.53+.75*valueNoise(p.xz*.007+p.y*.013+seconds*.012);
          tau+=lengthStep*exp(-max(p.y,0.)/(145.+rain*65.))*patchiness*(.00032+.0027*rain+mist*.0062);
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
    u.proj.value.copy(camera.projectionMatrix);
    render(r,w,read,dt,mask);
    u.previous.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  };
  composer.addPass(pass);
  return (sky,t,underwater)=>{
    const u=pass.uniforms;u.sun.value.copy(sky.sunDir.value);u.day.value=sky.sunGlow.value;
    u.beamOrigin.value.copy(sky.beamOrigin.value);
    u.beamDirection.value.copy(sky.beamDirection.value);
    u.tracing.value=document.getElementById('rays').checked?1:0;
    u.motion.value=document.getElementById('blur').checked?.39:0;
    u.mist.value=sky.mist?.value||0;u.submerged.value=underwater?1:0;
    u.rain.value=sky.rain.value;u.seconds.value=t;
  };
}

export function meadow(scene,world,height,landmarks){
  // Fine lawn, oat tufts, broad hillside grass, dry spikes, sedge and bent grass.
  const variants=[
    [12,.74,.70,.85,[.38,.58,.17]],[9,1.19,.6,1.08,[.54,.59,.22]],
    [8,1,1.57,1.39,[.29,.46,.13]],[10,1.14,.85,.8,[.63,.49,.23]],
    [11,1.16,1.06,.68,[.35,.55,.21]],[12,.83,1.1,1.52,[.48,.57,.17]]
  ].map(([count,length,width,bend,tint],kind)=>{
  const pos=[],colors=[];
  for(let i=0;i<count;i++){
    const a=i*2.4+kind*.56,spread=.054+.119*((i*7)%11)/10;
    const x=spread*Math.cos(a),z=spread*Math.sin(a),h=length*(.17+.31*((i*13)%11)/10);
    const u=width*.015*Math.sin(a),v=width*.015*Math.cos(a);
    const l=[x-u,0,z+v],r=[x+u,0,z-v],lm=[x*1.17-u*.66,h*.6,z*1.17+v*.66],rm=[x*1.17+u*.66,h*.6,z*1.17-v*.66];
    pos.push(...l,...lm,...r,...lm,...rm,...r,...lm,x*(1+bend*(.55+.66*Math.sin(i))),h,z*(1+bend*(.8+.7*Math.cos(3*i))),...rm);
    const root=[.051,.079,.018],mid=i%4?tint:[.58,.51,.196];
    colors.push(...root,...mid,...root,...mid,...mid,...root,...mid,.72,.82,.26,...mid);
    if((kind===1||kind===3)&&i%3===1){
      const seed=[.84,.73,.38],tip=pos.slice(-6,-3);
      pos.push(tip[0]-.017,h-.025,tip[2],tip[0]+.017,h-.025,tip[2],tip[0]+x*.24,h+.117,tip[2]+z*.24);
      colors.push(...seed,...seed,...seed);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
  });
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
  mat.userData.blades=true;
  mat.onBeforeCompile=s=>{
    s.uniforms.allWind=world.skyUniforms.stress;s.uniforms.clock=world.skyUniforms.uTime;s.uniforms.sun=world.skyUniforms.sunDir;s.uniforms.day=world.skyUniforms.sunGlow;
    s.vertexShader='uniform float clock,allWind; varying float tip;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 origin=instanceMatrix[3].xyz;
      tip=position.y*2.4;
      float wind=tip*tip*max(allWind,1.-smoothstep(23.,48.,distance(cameraPosition,origin)));
      float gust=sin(.93*clock+origin.x*.29+origin.z*.23);
      transformed.x+=wind*(.065*sin(clock*2.24+origin.x*.71+sin(origin.z))+.044*gust);
      transformed.z+=wind*.036*sin(clock*1.7+origin.z*.83+gust);
    `);
    s.fragmentShader='uniform vec3 sun;uniform float day,allWind; varying float tip;\n'+s.fragmentShader.replace('#include <alphatest_fragment>',`
      if(allWind>.5 && tip>.22 && fract(sin(dot(gl_FragCoord.xy,vec2(17.41,28.3)))*3456.)<.12*tip)discard;
      #include <alphatest_fragment>
    `).replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*day*(.13+.56*pow(max(dot(normalize(vViewPosition),-mat3(viewMatrix)*sun),0.),4.))*tip;
      #include <opaque_fragment>
    `.replace('normalize(vViewPosition)','vec3(0.,0.,1.)'));
  };
  let old='';
  const active=new Map();
  return (camera,quality)=>{
    const x=Math.floor(camera.position.x/16),z=Math.floor(camera.position.z/16);
    const key=x+','+z+quality;if(key===old)return;old=key;
    const radius=quality==='stress'?6:quality==='lite'?2:quality==='high'?4:3;
    for(const [id,m] of active)if(Math.hypot(m.userData.x-x,m.userData.z-z)>radius+.5){
      scene.remove(m);m.dispose();active.delete(id);
    }
    for(let i=x-radius;i<=x+radius;i++)for(let j=z-radius;j<=z+radius;j++){
      const d=Math.hypot(i-x,j-z),id=i+','+j;
      if(d>radius+.5)continue;
      if(!active.has(id)){
        let seed=Math.imul(i,738391)^Math.imul(j,247193)^643;
        const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
        const kind=Math.abs(seed^(seed>>>11))%variants.length;
        const mesh=new T.InstancedMesh(variants[kind],mat,512);mesh.userData={x:i,z:j};
        let n=0;
        for(let a=0;a<185;a++){
          const gx=(i+rand())*16,gz=(j+rand())*16;
          const zone=mask(gx,gz,world,height,landmarks,true);
          if(!zone||zone.y>530||noise(gx*.42,gz*.42)<.26)continue;
          for(let k=0;k<3&&n<512;k++){
            const px=gx+(rand()-.5)*.61,pz=gz+(rand()-.5)*.61;
            const lush=zone.moisture*.72+.28*noise(px*.32,pz*.32);
            const m=new T.Matrix4().makeRotationY(rand()*6.28).scale(new T.Vector3(.96,.25+lush*.94+rand()*.69,.96)).setPosition(px,height(px,pz)-.035,pz);
            mesh.setMatrixAt(n,m);mesh.setColorAt(n++,new T.Color().setHSL(.128+.125*lush+.033*rand(),.42,.39+rand()*.26));
          }
        }
        mesh.userData.full=n;mesh.receiveShadow=true;active.set(id,mesh);scene.add(mesh);
      }
      const mesh=active.get(id);
      mesh.count=Math.floor(mesh.userData.full*(quality==='stress'?1:d<1.5?1:d<2.6?.28:.08));
      mesh.boundingSphere=null;
    }
  };
}
