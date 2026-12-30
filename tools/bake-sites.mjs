// Offline conversion of the two supplied GLBs. Run from the repo root.
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {Matrix4,Quaternion,Vector3} from 'three';
const dir=resolve('node_modules/three/examples/jsm/libs/draco/gltf');
const factory=new Function('module','require','__dirname',readFileSync(dir+'/draco_wasm_wrapper.js','utf8')+'\nreturn DracoDecoderModule;')({exports:{}},createRequire(import.meta.url),dir);
const D=await factory({wasmBinary:readFileSync(dir+'/draco_decoder.wasm')});
function decode(bytes,attr){
  const decoder=new D.Decoder(),m=new D.Mesh();
  const status=decoder.DecodeArrayToMesh(new Int8Array(bytes.buffer,bytes.byteOffset,bytes.length),bytes.length,m);
  if(!status.ok())throw Error(status.error_msg());
  const p=new Float32Array(m.num_points()*3),i=new Uint32Array(m.num_faces()*3);
  const ptr=D._malloc(Math.max(p.byteLength,i.byteLength));
  decoder.GetAttributeDataArrayForAllPoints(m,decoder.GetAttributeByUniqueId(m,attr),D.DT_FLOAT32,p.byteLength,ptr);
  p.set(new Float32Array(D.HEAPF32.buffer,ptr,p.length));
  decoder.GetTrianglesUInt32Array(m,i.byteLength,ptr);
  i.set(new Uint32Array(D.HEAPU32.buffer,ptr,i.length));
  D._free(ptr);D.destroy(m);D.destroy(decoder);
  return [p,i];
}
const station=[1,1,2,2,0,2,0,1,3,3,0,2,2,4,1,2,0,5,6,7,3,8,1,1,6,1,4,2,2,3,3,3,2,2,6,2,0,8];
const works={0:0,7:1,8:1,9:0,10:2,11:2,12:3,13:3,14:4,17:2,18:4,29:0};
function convert(path,name,palette,step){
  const src=readFileSync(path),size=src.readUInt32LE(12);
  const gl=JSON.parse(src.subarray(20,20+size)),data=src.subarray(28+size);
  function view(k){const v=gl.bufferViews[k],off=v.byteOffset||0;return data.subarray(off,off+v.byteLength);}
  function raw(k){
    const a=gl.accessors[k],b=view(a.bufferView),A=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType];
    return new A(b.buffer,b.byteOffset+(a.byteOffset||0),a.count*(a.type==='VEC3'?3:1));
  }
  const pts=[],bins=new Map(),groups=Array.from({length:9},()=>[]),tmp=new Vector3();
  function visit(k,parent=new Matrix4()){
    const n=gl.nodes[k],m=gl.meshes[n.mesh];
    const mat=new Matrix4().multiplyMatrices(parent,n.matrix?new Matrix4().fromArray(n.matrix):
      new Matrix4().compose(new Vector3(...n.translation||[]),new Quaternion(...n.rotation||[]),new Vector3(...n.scale||[1,1,1])));
    for(const child of n.children||[])visit(child,mat);
    if(!m||m.name.startsWith('Pad_Terrain'))return;
    for(const g of m.primitives){
      const col=palette[g.material];
      if(col===undefined)continue;
      const ext=g.extensions?.KHR_draco_mesh_compression;
      const [p,ii]=ext?decode(view(ext.bufferView),ext.attributes.POSITION):[raw(g.attributes.POSITION),raw(g.indices)];
      const map=new Uint32Array(p.length/3),tris=groups[col];
      for(let j=0;j<p.length;j+=3){
        tmp.fromArray(p,j).applyMatrix4(mat);
        const {x,y,z}=tmp,key=Math.round(x/step)+8192*(Math.round(z/step)+8192*(Math.round(y/step)+8192*col));
        let v=bins.get(key);
        if(v===undefined){v=pts.length;bins.set(key,v);pts.push([0,0,0,0]);}
        const pt=pts[v];pt[0]+=x;pt[1]+=y;pt[2]+=z;pt[3]++;
        map[j/3]=v;
      }
      const seen=new Set();
      for(let j=0;j<ii.length;j+=3){
        let a=map[ii[j]],b=map[ii[j+1]],c=map[ii[j+2]];
        if(a===b||a===c||b===c)continue;
        const lo=Math.min(a,b,c),hi=Math.max(a,b,c),id=lo+','+(a+b+c-lo-hi)+','+hi;
        if(!seen.has(id)){seen.add(id);tris.push(a,b,c);}
      }
    }
  }
  for(const k of gl.scenes[0].nodes)visit(k);
  // CP mesh v1. Zigzag deltas in first-use order, positions in centimetres.
  const buf=[],order=new Map(),indices=[];
  function word(d){let u=(d<<1)^(d>>31);while(u>=128){buf.push((u&127)|128);u>>>=7;}buf.push(u);}
  for(const group of groups)for(const p of group){
    if(!order.has(p))order.set(p,order.size);
    indices.push(order.get(p));
  }
  word(order.size);for(const g of groups)word(g.length);
  let prev=[0,0,0];
  for(const v of order.keys()){
    const p=pts[v];
    for(let j=0;j<3;j++){const q=Math.round(100*p[j]/p[3]);word(q-prev[j]);prev[j]=q;}
  }
  let last=0;for(const v of indices){word(v-last);last=v;}
  const out=gzipSync(Buffer.from(buf),{level:9});
  writeFileSync('public/'+name+'.bin',out);
  console.log(name,order.size,indices.length/3,out.length);
}
convert(process.argv[2],'starbase',station,.31);
convert(process.argv[3],'foundry',works,.415);
