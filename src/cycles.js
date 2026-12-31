import * as T from 'three';
import {hamlets,parking} from './hamlets.js';
import {makeSignTexture} from './textures.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// All stands share a single set of display cycles. The rider always keeps the
// animated bicycle, its headlamp, the story flags and the saved bike position.
export function cycleNetwork(scene,world,player,height,resolve){
  const group=new T.Group();group.visible=false;scene.add(group);
  const cycle=player.bike.mesh,bins=new Map();
  cycle.updateMatrixWorld(true);
  const inverse=cycle.matrixWorld.clone().invert();
  cycle.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));
    if(!bins.has(o.material))bins.set(o.material,[]);
    bins.get(o.material).push(g.index?g.toNonIndexed():g);
  });
  for(const [mat,parts] of bins){
    const geom=mergeGeometries(parts);
    if(!geom)continue;
    const rack=new T.InstancedMesh(geom,mat,3);
    for(let i=0;i<3;i++){
      rack.setMatrixAt(i,new T.Matrix4().makeRotationY(1.38).setPosition(0,0,(i-1)*.75));
      if(mat.clearcoat)rack.setColorAt(i,new T.Color().setRGB(...[[7,.49,.48],[1,1,1],[.69,2.1,6.9]][i]));
    }
    rack.castShadow=rack.receiveShadow=true;group.add(rack);
    parts.forEach(g=>g.dispose());
  }
  const pole=new T.MeshStandardMaterial({color:0x304947,metalness:.37});
  for(const dz of [-1.41,1.41]){
    const p=new T.Mesh(new T.CylinderGeometry(.047,.058,2.47,8),pole);
    p.position.set(.73,1.235,dz);group.add(p);
  }
  const sign=new T.Mesh(new T.PlaneGeometry(3.08,.96),new T.MeshStandardMaterial({side:T.DoubleSide,map:makeSignTexture('CYCLE STAND','E    /    BORROW A CYCLE','#1e5345','#fae9be')}));
  sign.rotation.y=-Math.PI/2;sign.position.set(.7,2.28,0);group.add(sign);
  for(const v of hamlets){
    const {x,z}=parking(v);
    world.wallIndex.add({type:'obb',x,z,hw:1,hd:1.49,cos:1,sin:0,label:'Cycle rack'});
    world.interactables.push({id:'cycles-'+v.id,type:'cycles',name:'Cycle stand',position:new T.Vector3(x,v.y,z),
      radius:3.61,prompt:'[E] Borrow bicycle  ·  '+v.name});
  }
  function mount(p,yaw){
    if(player.carriedItem||player.swimming||player.onBoat||player.truck||player.isStargazing||world.train.s.active)return false;
    const q=new T.Vector3(p.x,height(p.x,p.z),p.z);
    resolve(q,.68,world);
    if(Math.hypot(p.x-q.x,p.z-q.z)>.9||q.y<-.41)return false;
    const b=player.bike;b.yaw=yaw;b.lean=b.speed=0;
    b.mesh.position.set(q.x,height(q.x,q.z),q.z);b.mesh.rotation.set(0,yaw,0);
    player.mesh.position.copy(b.mesh.position);player.onBike=true;
    player.verticalVel=0;player.grounded=true;player.camYaw=yaw-Math.PI;player.camPitch=.16;
    return true;
  }
  return {mount,update(p){
    const active=hamlets.find(v=>Math.abs(p.x-v.x-63)<145&&Math.abs(p.z-v.z-35)<145);
    group.visible=!!active;
    if(active){const r=parking(active);group.position.set(r.x,active.y,r.z);}
  }};
}
