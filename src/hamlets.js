// Village centres sit north of the local road junction. World units are metres.
// [name, road x, road z, signed distance along the feeder]
const junctions=[
  ['Sonapur',-89,-77,-234],['Palashpur',130,-3320,324],['Madhupur',-116,-6300,-310],
  ['Deogarh',187,-12200,370],['Kesarwadi',-432,-20700,-330],['Amarpur',183,-32500,320],
  ['Rampur',-345,-42800,-365],['Bishnupur',-1750,-1470,385],['Neemgaon',-5380,-3450,-338],
  ['Kalyanpur',-10700,-7980,328],['Sundarpur',-20800,-14600,-360],['Bansipur',-35500,-24320,394],
  ['Chandipur',1700,-1130,-360],['Jaitpur',4970,-4760,363],['Mayapur',15340,-16700,-380],
  ['Raghunathpur',29500,-31300,364],['Gopalpur',40500,-41200,-363],['Belgaon',1920,910,392],
  ['Kishanganj',5070,3130,-380],['Haripur',12200,6250,340],['Anandpur',22200,13940,-401],
  ['Sitapur',32500,18300,420],['Mohanpur',-2070,3970,324],['Shivgaon',-6400,12750,-364],
  ['Krishnapur',-12370,24200,358]
];
export const tractorFields=[0,2,6,10,13,17];
export const assembly={x:-180,z:-48155,y:4};
const cells=new Map(),key=(x,z)=>Math.floor(x/500)*256+Math.floor(z/500);
export const hamlets=junctions.map(([name,ax,az,dx],i)=>{
  const x=ax+dx,z=az-65,y=i?172+22*Math.sin(.001*x+.0015*z):4;
  const v={id:i?'gaon'+i:'sonapur',name,x,y,z,ax,az,i};
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)cells.set(key(x+500*a,z+500*b),v);
  return v;
});
export function townAt(x,z){return cells.get(key(x,z));}
export const villagePaths=hamlets.flatMap(({x,z,ax,az,i})=>[
  [i?6:4,[[ax,az],[x,z+65]]],
  [4,[[x,z+65],[x,z-62]]],
  ...[-30,30].map(u=>[3,[[x+u,z+62],[x+u,z-62]]]),
  ...[-62,-12,12,62].map(v=>[3,[[x-30,z+v],[x+30,z+v]]])
]);
export const houses=hamlets.flatMap(v=>Array.from({length:20},(_,j)=>{
  const id=v.i*20+j,col=j%4,side=col<2?-1:1;
  const x=v.x+[-42,-14.5,14.5,42][col]+1.43*Math.sin(id*5.1);
  const z=v.z+(Math.floor(j/4)-2)*24+1.64*Math.cos(id*9.2);
  const hut=(j+3*v.i)%4===0;
  return {id,v,x,y:v.y,z,hut,w:hut?7:9+id%4,d:hut?7:6.6+id%3,
    yaw:-side*Math.PI/2,style:(id*7+v.i)%11};
}));
