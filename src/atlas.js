import {links} from './trails.js';
import {services,hamlets,houses,assembly} from './hamlets.js';
import {route as railway} from './rail.js';
import {noise} from './land.js';
import {plots} from './rural.js';

const limit=(x,a,b)=>Math.max(a,Math.min(b,x));
export const distanceLabel=d=>d<1000?Math.round(d)+' m':(d/1000).toFixed(1)+' km';
const colours={Villages:'#e1c88a',Services:'#88e3cf',Industry:'#ffa176',Farms:'#d0dc7f',Places:'#ece9d9'};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const nodes=new Map(),segments=[];
function node(x,z){
  const key=x+'/'+z;
  if(!nodes.has(key))nodes.set(key,{x,z,edges:new Map()});
  return nodes.get(key);
}
for(const [,line] of links){
  for(let i=1;i<line.length;i++){
    const a=node(...line[i-1]),b=node(...line[i]);
    const len=distance(a,b);if(!len)continue;
    a.edges.set(b,len);b.edges.set(a,len);segments.push({a,b,len});
  }
}
function join(p){
  let best=Infinity,point;
  for(const s of segments){
    const {a,b,len}=s,dx=b.x-a.x,dz=b.z-a.z;
    const t=limit(((p.x-a.x)*dx+(p.z-a.z)*dz)/(len*len),0,1);
    const q={x:a.x+t*dx,z:a.z+t*dz};
    const d=distance(q,p);
    if(d<best){best=d;point={q,s};}
  }
  return point;
}
// Project onto the path instead of snapping to a junction kilometres away.
export function directions(from,to){
  const start=join(from),end=join(to);
  const path=[{x:from.x,z:from.z},start.q];
  if(start.s!==end.s){
    const pending=new Map(),cost=new Map(),previous=new Map();
    function offer(n,d,prev){
      if((cost.get(n)??Infinity)<=d)return;
      pending.set(n,d);cost.set(n,d);previous.set(n,prev);
    }
    for(const n of [start.s.a,start.s.b])offer(n,distance(start.q,n),null);
    let best=Infinity,last;
    while(pending.size){
      let here,d=Infinity;
      for(const [n,l] of pending)if(l<d){here=n;d=l;}
      if(d>=best)break;
      pending.delete(here);
      if(here===end.s.a||here===end.s.b){
        const total=d+distance(here,end.q);
        if(total<best){best=total;last=here;}
      }
      for(const [other,len] of here.edges)offer(other,d+len,here);
    }
    if(!last)return null;
    const rev=[];
    for(let p=last;p;p=previous.get(p))rev.push({x:p.x,z:p.z});
    path.push(...rev.reverse());
  }
  path.push(end.q,{x:to.x,z:to.z});
  let length=0;
  for(let i=1;i<path.length;i++)length+=distance(path[i-1],path[i]);
  return {path,length,to};
}
export function waypoints(landmarks){
  const pins=landmarks.map(p=>{
    const village=hamlets.find(v=>v.id===p.id);
    const kind=village||p.id.startsWith('settle')||p.id==='village'?'Villages':
      ['coast','hangars','line','mill','works','apron','freight','depot','highway','bus'].includes(p.id)?'Industry':
      ['fields','tractors','windmill'].includes(p.id)?'Farms':['cycle','market','station'].includes(p.id)?'Services':'Places';
    return {...p,z:p.id==='lake'?46.3:p.z+3.5,name:village?.name||p.name.replace(/^Ch[.][^:]+: /,''),kind,
      desc:village?'30 homes · School, clinic, cycle stand and '+services[village.i*10+9].name.toLowerCase():p.desc};
  });
  for(const s of services)pins.push({id:'svc-'+s.v.i+'-'+s.j,name:s.name,kind:'Services',desc:s.v.name+' · '+s.job,
    x:s.x-s.side*11.42,z:s.z,yaw:-s.side*Math.PI/2,pitch:.04,local:s.v.name});
  return pins;
}
export function drawLots(ctx,cx,cz,k,span){
  const rect=(x,z,w,d,c)=>{
    if(Math.abs(x-cx)>span+w||Math.abs(z-cz)>span+d)return;
    ctx.fillStyle=c;ctx.fillRect((x-cx-w/2)*k,(z-cz-d/2)*k,w*k,d*k);
  };
  if(k<.056)return;
  for(const h of houses)rect(h.x,h.z,h.d,h.w,h.hut?'#b77f50':'#cbb598');
  for(const s of services)rect(s.x,s.z,10.2,15.3,'#67ae9f');
  for(const p of plots)rect(p.x,p.z,52,54,'#829245');
  for(const x of [-80,0,80])rect(assembly.x+x,assembly.z-10,70,94,'#899597');
  rect(260,-213,84,47,'#b2826c');
  rect(0,-48510,80,90,'#899597');
}
export function openAtlas(host,pins,origin,active,go,close){
  host.innerHTML=`<section id="atlas">
    <header><div><small>CHILDHOOD PROTOCOLS &nbsp; / &nbsp; DISTRICT GUIDE</small><h2>Valley atlas</h2></div>
    <button id="m-close" aria-label="Close map">Esc &nbsp; ×</button></header>
    <div class="mapbody">
      <div class="cartography">
        <canvas id="valley-map" aria-label="Map of villages, cycle paths, railway and North Cape"></canvas>
        <div class="mapview"><button data-map="local">Local</button><button data-map="region">100 km</button><button data-map="player">Locate me</button></div>
        <div class="mapzoom"><button data-map="in" aria-label="Zoom in">+</button><button data-map="out" aria-label="Zoom out">−</button></div>
        <div class="keyline"><span>● You</span><span>━ Paths</span><span>━ Highway</span><span>┅ Rail</span></div>
      </div>
      <aside><input type="search" aria-label="Find a place" placeholder="Search villages, services, jobs…" autocomplete="off">
      <div class="filters">${['All',...Object.keys(colours)].map((n,i)=>'<button aria-pressed="'+(!i)+'" data-kind="'+n+'">'+n+'</button>').join('')}</div>
      <div class="atlas-list"></div><div class="chosen"></div></aside>
    </div></section>`;
  const $=s=>host.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d');
  const nearest=[...pins].sort((a,b)=>distance(origin,a)-distance(origin,b));
  const village=hamlets.find(v=>distance(origin,v)<144);
  let selected=active?.to||nearest[0],focus=village?{x:village.x,z:village.z}:{...origin},mode='All',ratio=1,zoom=village?2.54:.62,w=0,h=0;
  let markers=[],drag=null,proposal=active||directions(origin,selected),basemap;
  const maxZoom=5.4,minZoom=()=>Math.min(w,h)/110000;
  function paint(){
    const rect=canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    w=rect.width;h=rect.height;ratio=Math.min(2,window.devicePixelRatio||1);
    canvas.width=Math.floor(w*ratio);canvas.height=Math.floor(h*ratio);
    zoom=limit(zoom,minZoom(),maxZoom);
    const k=zoom,span=Math.max(w,h)/k*.55;
    const X=x=>w*.5+(x-focus.x)*k,Z=z=>h*.5+(z-focus.z)*k;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    // Low-resolution shaded relief is sampled in world coordinates and cached while selecting pins.
    const key=[focus.x,focus.z,k,w,h].join('/');
    if(!basemap||basemap.key!==key){
      const b=document.createElement('canvas');b.width=Math.ceil(w/3);b.height=Math.ceil(h/3);
      const g=b.getContext('2d'),pix=g.createImageData(b.width,b.height);
      for(let j=0;j<b.height;j++)for(let i=0;i<b.width;i++){
        const x=focus.x+(3*i-w/2)/k,z=focus.z+(3*j-h/2)/k;
        const n=noise(x/1800,z/1800)*.33+noise(x/445,z/445)*.27+noise(x/96,z/96)*.19+noise(x/22,z/22)*.21;
        const t=Math.floor(n*8)*3.6+(n*13%1<.111?4:0),a=(j*b.width+i)*4;
        const outside=Math.max(Math.abs(x),Math.abs(z))>50000;
        pix.data.set(outside?[14,28,30,255]:z<-48628?[33,82,108,255]:[17+t,41+t*1.6,35+t*1.17,255],a);
      }
      g.putImageData(pix,0,0);basemap={key,b};
    }
    ctx.drawImage(basemap.b,0,0,w,h);
    function line(points,c,width,dashes=[]){
      ctx.beginPath();ctx.strokeStyle=c;ctx.lineWidth=width;ctx.setLineDash(dashes);
      points.forEach(([x,z],i)=>i?ctx.lineTo(X(x),Z(z)):ctx.moveTo(X(x),Z(z)));
      ctx.stroke();ctx.setLineDash([]);
    }
    const step=10**Math.ceil(Math.log10(65/k));
    ctx.strokeStyle='#bde4ce17';ctx.lineWidth=1;
    for(let x=Math.ceil((focus.x-span)/step)*step;x<focus.x+span;x+=step)ctx.strokeRect(X(x),0,.1,h);
    for(let z=Math.ceil((focus.z-span)/step)*step;z<focus.z+span;z+=step)ctx.strokeRect(0,Z(z),w,.1);
    line(Array.from({length:521},(_,i)=>[i*10-2600,165+55*Math.sin(.004*(i*10-2600))]),'#4c91b0',Math.max(1,47*k));
    ctx.fillStyle='#4c91b0';ctx.beginPath();ctx.ellipse(X(-52),Z(68),47*k,34*k,0,0,Math.PI*2);ctx.fill();
    ctx.save();ctx.translate(w/2,h/2);drawLots(ctx,focus.x,focus.z,k,span);ctx.restore();
    for(const [width,points] of links){
      if(width<5&&k<.043||width<4&&k<.176)continue;
      line(points,width>=8?'#e3ab65':'#bbaa8b',Math.max(width>=8?2:1,width*k));
    }
    if(k>.027)line([...railway,railway[0]],'#c8d4cf',Math.max(1.1,k),[4,4]);
    if(proposal&&proposal.length>5)line(proposal.path.map(p=>[p.x,p.z]),'#ffcf57',3.4);
    markers=[];const used=[];
    const shown=[selected,...nearest.filter(p=>p.id!==selected.id&&(mode==='All'||p.kind===mode))];
    ctx.font='600 12px "Segoe UI",sans-serif';ctx.textBaseline='middle';
    const dot=(x,y,r,fill,edge)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();};
    for(const p of shown){
      const x=X(p.x),y=Z(p.z),sel=p===selected;
      if(x<4||x>w-4||y<6||y>h-6||(!sel&&p.local&&k<1))continue;
      if(!sel&&(markers.some(m=>Math.hypot(m.x-x,m.y-y)<18)||used.some(b=>x>b.start-4&&x<b.end+4&&Math.abs(y-b.y)<14)))continue;
      markers.push({x,y,p});
      const label=k>.09?p.name.split(' · ').at(-1):p.name.split(' · ')[0],len=ctx.measureText(label).width+11;
      const left=x+len+12>w?x-len-10:x+10;
      if(y>56&&y<h-37&&(sel||(!markers.some(m=>m.x>left-3&&m.x<left+len+3&&Math.abs(m.y-y)<13)&&!used.some(b=>left<b.end+4&&left+len>b.start-4&&Math.abs(y-b.y)<24)))){
        ctx.fillStyle=sel?'#ffdc8e':'#142822e8';ctx.fillRect(left,y-10,len,20);
        ctx.fillStyle=sel?'#19281f':'#f5edd6';ctx.fillText(label,left+5,y);
        used.push({start:left,end:left+len,y});
      }
      dot(x,y,sel?6.4:4,sel?'#ffda78':colours[p.kind],'#13231f');
    }
    dot(X(origin.x),Z(origin.z),5,'#43f6c0','#fff');
    ctx.fillStyle='#fbf5d9';ctx.font='bold 12px "Segoe UI"';
    ctx.fillText('N',w-30,21);ctx.beginPath();ctx.moveTo(w-26,31);ctx.lineTo(w-31,44);ctx.lineTo(w-21,44);ctx.fill();
    const bar=step*k>145?step/5:step;
    ctx.fillRect(17,h-53,bar*k,2);ctx.fillText(distanceLabel(bar),17,h-65);
  }
  function center(p,scale){focus={x:p.x,z:p.z};zoom=scale;paint();}
  function zoomBy(f,x=w/2,y=h/2){
    const k=limit(zoom*f,minZoom(),maxZoom);
    focus.x+=(x-w/2)*(1/zoom-1/k);focus.z+=(y-h/2)*(1/zoom-1/k);
    zoom=k;paint();
  }
  function preview(p){
    selected=p;proposal=directions(origin,p);panel();list();
    if(distance(origin,p)<1900||p.local)center(p,p.local?3.5:p.kind==='Villages'?1.85:.7);
    else center({x:(origin.x+p.x)/2,z:(origin.z+p.z)/2},Math.min(w/(Math.abs(origin.x-p.x)+100),h/(Math.abs(origin.z-p.z)+100))*.66);
  }
  function panel(){
    const p=selected;
    $('.chosen').innerHTML=`<small>${p.local||p.kind} &nbsp; / &nbsp; ${distanceLabel(proposal?.length??distance(origin,p))} ${proposal?'via paths':'away'}</small>
      <h3>${p.name}</h3><p>${p.desc||''}</p>
      <div><button data-go="travel">Travel</button><button data-go="cycle" ${['swim','lake'].includes(p.id)?'hidden':''}>Ride bicycle</button>
      <button data-go="route" ${proposal?'':'disabled'}>${active?.to.id===p.id?'Clear route':'Route'}</button></div>`;
    for(const b of host.querySelectorAll('[data-go]'))b.onclick=()=>go(p,b.dataset.go,proposal);
  }
  function list(){
    const q=$('input').value.toLowerCase().trim();
    const found=nearest.filter(p=>(mode==='All'||mode===p.kind)&&
      (!q||[p.name,p.kind,p.desc].join(' ').toLowerCase().includes(q)));
    if(q)found.sort((a,b)=>Number(!a.name.toLowerCase().startsWith(q))-Number(!b.name.toLowerCase().startsWith(q)));
    $('.atlas-list').innerHTML=found.map(p=>`<button data-tp="${p.id}" aria-pressed="${selected.id===p.id}">
      <i style="background:${colours[p.kind]}"></i><span>${p.name}<small>${p.local||p.kind}</small></span><b>${distanceLabel(distance(origin,p))}</b></button>`).join('')||'<p>No places found</p>';
    for(const b of host.querySelectorAll('[data-tp]'))b.onclick=()=>preview(pins.find(p=>p.id===b.dataset.tp));
  }
  for(const b of host.querySelectorAll('[data-kind]'))b.onclick=()=>{
    mode=b.dataset.kind;
    for(const t of host.querySelectorAll('[data-kind]'))t.setAttribute('aria-pressed',String(t===b));
    list();$('.atlas-list').scrollTop=0;paint();
  };
  $('input').oninput=()=>{
    list();$('.atlas-list').scrollTop=0;
    const first=$('[data-tp]');
    if(first&&$('input').value.trim()&&first.dataset.tp!==selected.id){
      preview(pins.find(p=>p.id===first.dataset.tp));
    }
  };
  $('input').onkeydown=e=>{if(e.key==='Enter')$('[data-tp]')?.click();};
  $('#m-close').onclick=close;
  for(const b of host.querySelectorAll('[data-map]'))b.onclick=()=>{
    const a=b.dataset.map;
    if(a==='region')center({x:0,z:0},minZoom());
    else if(a==='local')center(selected,1.72);
    else if(a==='player')center(origin,1.36);
    else zoomBy(a==='in'?1.85:1/1.85);
  };
  canvas.onwheel=e=>{e.preventDefault();zoomBy(e.deltaY<0?1.42:1/1.42,e.offsetX,e.offsetY);};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.offsetX,z:e.offsetY,cx:focus.x,cz:focus.z};};
  canvas.onpointermove=e=>{
    if(!drag)return;
    focus.x=limit(drag.cx-(e.offsetX-drag.x)/zoom,-50000,50000);
    focus.z=limit(drag.cz-(e.offsetY-drag.z)/zoom,-50000,50000);paint();
  };
  canvas.onpointerup=e=>{
    if(drag&&Math.hypot(e.offsetX-drag.x,e.offsetY-drag.z)<6){
      const m=markers.find(m=>Math.hypot(m.x-e.offsetX,m.y-e.offsetY)<12);
      if(m)preview(m.p);
    }
    drag=null;
  };
  canvas.onpointercancel=()=>{drag=null;};
  panel();list();paint();
  const observer=new ResizeObserver(()=>paint());observer.observe(canvas);
  return ()=>observer.disconnect();
}
