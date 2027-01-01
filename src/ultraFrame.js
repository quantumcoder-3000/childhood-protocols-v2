import * as T from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Choose only a sample count supported by both attachments. Keep enough
// space for scene assets, shadow depth and the optional water prepass.
export function budget(width,height,dpr,limit,software=false) {
  const pixels=software?600000:8460000;
  const scale=Math.min(2*Math.max(1,dpr),limit/width,limit/height,Math.sqrt(pixels/(width*height)));
  return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale)),scale};
}
export function targets(renderer,device) {
  const gl=renderer.getContext();
  const software=/swiftshader|llvmpipe|software|basic render/i.test(device);
  const limit=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
  const hdr=!!gl.getExtension('EXT_color_buffer_float');
  const sizes=fmt=>Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,fmt,gl.SAMPLES)||[]);
  const depth=sizes(gl.DEPTH_COMPONENT24),color=sizes(hdr?gl.RGBA16F:gl.RGBA8);
  const samples=Math.max(0,...color.filter(s=>s<=4&&depth.includes(s)));
  const target=withDepth=>new T.WebGLRenderTarget(1,1,{
    samples,type:hdr?T.HalfFloatType:T.UnsignedByteType,
    depthTexture:withDepth?new T.DepthTexture(1,1,T.UnsignedIntType):null
  });
  const scene=target(true), refract=target(false);
  function resize() {
    const fit=budget(innerWidth,innerHeight,devicePixelRatio,limit,software);
    renderer.setPixelRatio(fit.scale);
    renderer.setSize(innerWidth,innerHeight);
    scene.setSize(fit.width,fit.height);
    refract.setSize(fit.width,fit.height);
  }
  return {scene,refract,resize,samples,hdr,shadow:Math.min(software?2048:8192,limit),
    dispose(){scene.dispose();refract.dispose();}};
}

export function finishPass(target, probes, camera, sky) {
  const uniforms={
    screenColor:{value:target.texture},screenDepth:{value:target.depthTexture},
    inv:{value:camera.projectionMatrixInverse},projection:{value:camera.projectionMatrix},
    toWorld:{value:camera.matrixWorld},toEye:{value:camera.matrixWorldInverse},
    volume:{value:probes.field},lower:{value:probes.origin},time:sky.uTime,
    rain:sky.rain,day:sky.sunGlow,sun:sky.sunDir,mist:sky.mist,submerged:{value:0}
  };
  const material=new T.ShaderMaterial({
    uniforms,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 tc; void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 tc;
      uniform sampler2D screenColor,screenDepth;
      uniform highp sampler3D volume;
      uniform mat4 inv,projection,toWorld,toEye;
      uniform vec3 sun,lower;
      uniform float time,rain,day,mist,submerged;
      float h(vec2 x) {
        vec3 k=fract(vec3(x.xyx)*.1031); k+=dot(k,k.yzx+33.33);
        return fract((k.x+k.y)*k.z);
      }
      float noiseFog(vec2 p) {
        vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(a),h(a+vec2(1,0)),f.x),mix(h(a+vec2(0,1)),h(a+1.),f.x),f.y);
      }
      vec3 positionAt(vec2 uv) {
        vec4 v=inv*vec4(uv*2.-1.,texture2D(screenDepth,uv).x*2.-1.,1.);
        return v.xyz/v.w;
      }
      vec2 projectPt(vec3 p) {
        vec4 q=projection*vec4(p,1.);
        return .5+.5*q.xy/max(.001,q.w);
      }
      bool outside(vec2 uv) {return any(greaterThan(abs(uv-.5),vec2(.499)));}

      // No history: march the current resolved depth, refine an intersection.
      vec3 reflectScreen(vec3 base,vec3 viewPos,vec3 n,float mask) {
        vec3 ray=reflect(normalize(viewPos),n);
        vec3 q=viewPos+.042*n;
        for(int i=0;i<72;i++) {
          vec3 stride=ray*(.075+.00055*float(i*i));
          q+=stride;
          vec2 uv=projectPt(q);
          if(q.z>-.12||outside(uv))break;
          float gap=positionAt(uv).z-q.z;
          if(gap>.009 && gap<.17+length(stride)*1.4){
            for(int j=0;j<5;j++){
              stride*=.5;q+=stride*(gap>0.?-1.:1.);
              uv=projectPt(q);gap=positionAt(uv).z-q.z;
            }
            float edge=1.-smoothstep(.36,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
            float fresnel=pow(1.-abs(dot(normalize(viewPos),n)),3.);
            return mix(base,texture2D(screenColor,uv).rgb,mask*edge*(.26+.72*fresnel));
          }
        }
        return base;
      }
      void main() {
        vec4 raw=texture2D(screenColor,tc);
        vec3 viewPos=positionAt(tc);
        vec3 eye=toWorld[3].xyz;
        vec3 dir=normalize(mat3(toWorld)*viewPos);
        vec3 world=eye+mat3(toWorld)*viewPos;
        float distanceM=length(viewPos);
        vec3 normalFrag=cross(dFdx(viewPos),dFdy(viewPos));
        vec3 normal=normalFrag/max(1e-8,length(normalFrag));
        vec3 rgb=raw.rgb;
        float spec=1.-raw.a;
        if(spec>.025 && distanceM<1400. && submerged<.5)
          rgb=reflectScreen(rgb,viewPos,normal,spec);
        vec3 probe=(world-lower)/vec3(72.,36.,72.);
        vec3 edge=abs(probe-.5);
        float weight=1.-smoothstep(.36,.49,max(edge.x,max(edge.y,edge.z)));
        vec3 bounced=texture(volume,probe).rgb;
        rgb+=weight*bounced*(rgb*.54+.19);

        float rand=h(gl_FragCoord.xy);
        float fogD=min(3600.,distanceM)/36.;
        float trans=1.;
        vec3 haze=vec3(0.);
        float mu=max(0.,dot(dir,sun));
        vec3 lightDir=mat3(toEye)*sun;
        float phase=.21+.79*pow(mu,10.);
        vec3 skyLight=mix(vec3(.009,.019,.049),vec3(.43,.54,.63),day);
        for(int i=0;i<36;i++){
          float r=(float(i)+rand)*fogD;
          vec3 p=eye+dir*r;
          float f=noiseFog(p.xz*.017+time*.047+p.y*.023);
          float low=exp(-max(0.,p.y-eye.y+5.)*.132)*(.4+noiseFog(p.xz*.061-time*.027));
          float high=exp(-max(0.,p.y)*.003)*(.3+f*f);
          float tau=fogD*((.00037+.0034*rain+.0041*mist)*high+.005*low);
          vec3 sampleP=normalize(viewPos)*r+lightDir*(1.+r*.13);
          vec2 suv=projectPt(sampleP);
          float facing=1.;
          if(sampleP.z<0.&&!outside(suv))
            facing=smoothstep(-.2,1.,sampleP.z-positionAt(suv).z);
          vec3 scatter=skyLight+day*phase*vec3(1.13,.86,.52)*facing;
          float atten=exp(-tau);
          haze+=trans*(1.-atten)*scatter;trans*=atten;
        }
        rgb=rgb*trans+haze;
        vec2 aspect=vec2(textureSize(screenColor,0));
        float coc=clamp(abs(1.-7./max(.2,distanceM))-.58,0.,1.);
        vec3 bloom=vec3(0.),lens=vec3(0.);
        vec2 stepSize=vec2(1.)/aspect;
        for(int i=0;i<32;i++){
          float theta=float(i)*2.39996;
          vec2 axis=vec2(cos(theta),sin(theta))*sqrt((float(i)+.5)/32.);
          vec3 tap=texture2D(screenColor,tc+axis*stepSize*43.).rgb;
          bloom+=max(tap-.86,vec3(0.));
          lens+=texture2D(screenColor,tc+axis*stepSize*(1.+coc*8.)).rgb;
        }
        vec2 offset=(tc-.5)*length(tc-.5)*.0035;
        vec3 split=vec3(texture2D(screenColor,tc+offset).r,raw.g,texture2D(screenColor,tc-offset).b);
        rgb+=trans*((lens/32.-raw.rgb)*coc*.47+(split-raw.rgb)*.43);
        float dirt=smoothstep(.56,.83,noiseFog(tc*154.)*.65+.35*noiseFog(tc*41.));
        rgb+=bloom/32.*(.39+.75*dirt)*(.38+.62*trans);
        rgb+=(h(gl_FragCoord.xy+mod(time,7.))-.5)*.016;
        if(submerged>.5)rgb=mix(vec3(.007,.105,.13),rgb,exp(-distanceM*vec3(.32,.127,.092)));
        gl_FragColor=vec4(max(vec3(0.),rgb),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const quad=new FullScreenQuad(material);
  return {render(renderer,submerged){
    uniforms.submerged.value=Number(submerged);
    renderer.setRenderTarget(null);quad.render(renderer);
  },dispose(){quad.dispose();material.dispose();}};
}
