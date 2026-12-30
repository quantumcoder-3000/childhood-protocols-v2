import * as T from 'three';
const {clamp,smoothstep,lerp}=T.MathUtils;
function hash(x,z) {
  let n=Math.imul(x,374761393)+Math.imul(z,668265263);
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296;
}
export function noise(x,z) {
  let i=Math.floor(x),j=Math.floor(z),u=x-i,v=z-j;
  u*=u*(3-2*u);v*=v*(3-2*v);
  return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v);
}
export function mountain(x,z){
  const r=Math.hypot(x,z);
  if(r<940)return 0;
  const blend=smoothstep(r,940,2020);
  const px=x+330*noise(x/590,z/710),pz=z+290*noise(z/750,x/640);
  let ridges=0,amp=1;
  for(let k=0,f=1/1040;k<6;k++,f*=2.17,amp*=.49){
    ridges+=amp*(1-Math.abs(2*noise(px*f+8,pz*f+37)-1))**2;
  }
  const rim=1-Math.min(1,Math.abs(r-3960+820*(noise(x/1650,z/1650)-.5))/2270);
  return blend*(80+150*noise(x/450,z/450)+rim*(290+535*ridges)+110*ridges);
}

// Adjacent tiles share border vertices. Finer edges interpolate the coarser edge.
const div=(x,z)=>Math.max(Math.abs(x+.5),Math.abs(z+.5))<1?256:
  Math.max(Math.abs(x+.5),Math.abs(z+.5))<2?64:32;
export function heightField(raw){
  const tiles=new Map(),central=new Map();
  function tile(i,j){
    const key=i*256+j;
    if(central.has(key))return central.get(key);
    if(tiles.has(key))return tiles.get(key);
    const n=div(i,j),step=500/n,values=new Float32Array((n+1)**2);
    for(let b=0;b<=n;b++)for(let a=0;a<=n;a++){
      let x=i*500+a*step,z=j*500+b*step;
      const adj=a===0||a===n?div(i+(a===0?-1:1),j):b===0||b===n?div(i,j+(b===0?-1:1)):n;
      let y;
      if(adj<n){
        const s=500/adj,axis=a===0||a===n?z:x,t=axis/s-Math.floor(axis/s);
        const lo=axis-t*s;
        y=a===0||a===n?lerp(raw(x,lo),raw(x,lo+s),t):lerp(raw(lo,z),raw(lo+s,z),t);
      } else y=raw(x,z);
      values[b*(n+1)+a]=y;
    }
    const data={values,n,step};
    if(n>=64){central.set(key,data);return data;}
    if(tiles.size>=124)tiles.delete(tiles.keys().next().value);
    tiles.set(key,data);return data;
  }
  function sample(x,z){
    x=clamp(x,-50000,49999.999);z=clamp(z,-50000,49999.999);
    const i=Math.floor(x/500),j=Math.floor(z/500);
    const {values:h,n,step}=tile(i,j);
    const a=(x-500*i)/step,b=(z-500*j)/step;
    const u=a%1,v=b%1,k=Math.floor(b)*(n+1)+Math.floor(a);
    return u+v<=1?h[k]*(1-u-v)+h[k+1]*u+h[k+n+1]*v:
      h[k+n+2]*(u+v-1)+h[k+1]*(1-v)+h[k+n+1]*(1-u);
  }
  function render(scene,material){
    const active=new Map();
    function build(i,j,near){
      const data=near?tile(i,j):null;
      const n=near?data.n:16;
      const geo=new T.PlaneGeometry(500,500,n,n);
      geo.rotateX(-Math.PI/2);geo.translate(i*500+250,0,j*500+250);
      const p=geo.attributes.position;
      for(let k=0;k<p.count;k++){
        const x=p.getX(k),z=p.getZ(k);
        p.setY(k,near?data.values[k]:raw(x,z));
        geo.attributes.uv.setXY(k,x/8,-z/8);
      }
      // Match the border to the 16-interval horizon beyond the active ring.
      if(near)for(let side=0;side<4;side++){
        const neighbor=active.get((i+[-1,1,0,0][side])*256+j+[0,0,-1,1][side]);
        if(neighbor?.near)continue;
        const stride=n/16,idx=v=>side<2?v*(n+1)+side*n:(side-2)*n*(n+1)+v;
        for(let a=1;a<n;a++){
          const lo=a-a%stride;
          p.setY(idx(a),lerp(p.getY(idx(lo)),p.getY(idx(lo+stride)),(a-lo)/stride));
        }
      }
      geo.computeVertexNormals();
      return geo;
    }
    let cx,cz,pending=[];
    return camera=>{
      const x=Math.floor(camera.position.x/500),z=Math.floor(camera.position.z/500);
      if(cx!==x||cz!==z){
        cx=x;cz=z;
        const seen=new Set(),dirty=new Set();
        for(let i=Math.max(-100,x-12);i<=Math.min(99,x+12);i++)
        for(let j=Math.max(-100,z-12);j<=Math.min(99,z+12);j++){
          const key=i*256+j,d=Math.hypot(i-x,j-z);
          if(d>12.65)continue;
          seen.add(key);
          const t=active.get(key)||{i,j};
          active.set(key,t);t.d=d;
          if(t.near!==(d<=3.2)){
            t.near=d<=3.2;
            for(const k of [key,key-1,key+1,key-256,key+256])dirty.add(k);
          }
        }
        pending=[];
        for(const [k,t] of active){
          if(!seen.has(k)){
            if(t.mesh){scene.remove(t.mesh);t.mesh.geometry.dispose();}
            active.delete(k);continue;
          }
          if(!t.mesh||t.refresh||t.near&&dirty.has(k)||t.mesh.userData.near!==t.near){
            t.refresh=true;pending.push(t);
          }
        }
        pending.sort((a,b)=>b.d-a.d);
      }
      const start=performance.now();
      while(pending.length&&(pending.at(-1).d<2||performance.now()-start<3)){
        const t=pending.pop(),g=build(t.i,t.j,t.near);
        if(!t.mesh){t.mesh=new T.Mesh(g,material);scene.add(t.mesh);}
        else {t.mesh.geometry.dispose();t.mesh.geometry=g;}
        t.mesh.receiveShadow=t.mesh.userData.near=t.near;t.refresh=false;
      }
    };
  }
  return {tile,sample,render};
}

export const capsule={radius:.36,height:1.72,step:.34,snap:.4,slope:46,substep:.085};
export function sweep(pos,dx,dz,body,surface,resolve,radius=capsule.radius){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/capsule.substep));
  const limit=Math.tan(capsule.slope*Math.PI/180);
  let blocked=false;
  for(let i=0;i<steps;i++){
    const before=pos.clone(),old=surface(pos.x,pos.z);
    pos.x=clamp(pos.x+dx/steps,-49998,49998);pos.z=clamp(pos.z+dz/steps,-49998,49998);
    resolve(pos,radius);
    const base=surface(pos.x,pos.z), rise=base-old;
    if(base>pos.y+capsule.step && rise>0){pos.copy(before);blocked=true;break;}
    if(rise>.001){
      const e=.12,gx=(surface(pos.x+e,pos.z)-surface(pos.x-e,pos.z))/(2*e);
      const gz=(surface(pos.x,pos.z+e)-surface(pos.x,pos.z-e))/(2*e);
      const steep=Math.hypot(gx,gz)>limit;
      // A short discontinuity is a step only if the landing beyond it is level.
      const len=Math.hypot(dx,dz)||1;
      const beyond=surface(pos.x+dx/len*.32,pos.z+dz/len*.32);
      if(steep && beyond-base>.088 && body.grounded){pos.copy(before);blocked=true;break;}
    }
    if(body.grounded && pos.y-base>capsule.snap) {body.grounded=false;body.verticalVel=0;}
    if(body.grounded||pos.y<base)pos.y=base;
  }
  return blocked;
}

export function debugProbe(scene,player,surface){
  const g=new T.Group(), mat=new T.MeshBasicMaterial({color:0x4dffaf,wireframe:true,depthTest:false,transparent:true,opacity:.42});
  const shell=new T.Mesh(new T.CapsuleGeometry(capsule.radius,capsule.height-2*capsule.radius,4,10),mat);
  shell.position.y=capsule.height/2;g.add(shell);
  const circle=new T.Mesh(new T.RingGeometry(.33,.38,24),new T.MeshBasicMaterial({color:0xff8844,side:T.DoubleSide,depthTest:false}));
  circle.rotation.x=-Math.PI/2;g.add(circle);
  scene.add(g);g.visible=false;
  const normal=new T.ArrowHelper(new T.Vector3(0,1,0),new T.Vector3(),1.1,0xffff00);
  g.add(normal);
  return {g,update(){
    if(!g.visible)return '';
    const p=player.mesh.position;g.position.copy(p);
    const x=p.x,z=p.z,y=surface(x,z);
    const n=new T.Vector3(surface(x-.1,z)-surface(x+.1,z),.2,surface(x,z-.1)-surface(x,z+.1)).normalize();
    normal.setDirection(n);circle.position.y=y-p.y+.025;
    return 'Ground '+y.toFixed(2)+' m · gap '+(p.y-y).toFixed(2)+' m · '+Math.round(Math.acos(n.y)*180/Math.PI)+'°';
  }};
}
