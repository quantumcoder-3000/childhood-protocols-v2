// Village centres sit north of the local road junction. World units are metres.
// [name, road x, road z, signed distance along the feeder]
const junctions=[
  ['Sonapur',-685,-506,-335],['Palashpur',130,-3320,324],['Madhupur',-116,-6300,-310],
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
  const x=ax+dx,z=az-65,grade=Math.min(1,Math.max(0,(Math.hypot(x,z)-1020)/1220));
  const y=({11:190,16:336,21:245})[i]??(i?grade*grade*(3-2*grade)*(172+22*Math.sin(.001*x+.0015*z)):4);
  const v={id:i?'gaon'+i:'sonapur',name,x,y,z,ax,az,i};
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)cells.set(key(x+500*a,z+500*b),v);
  return v;
});
export function townAt(x,z){return cells.get(key(x,z));}
export const villagePaths=hamlets.flatMap(({x,z,ax,az,i})=>[
  [6,[[ax,az],[x+92*Math.sign(ax-x),z+65],[x+60*Math.sign(ax-x),z+65],[x,z+65]]],
  ...[-1,1].flatMap(s=>[
    [3,[[x,z+65],[x+s*60,z+65],[x+s*92,z+65],[x+s*92,z+12],[x+s*92,z-65],[x+s*60,z-65],[x,z-65]]],
    [3,[[x+s*60,z+65],[x+s*60,z+12],[x+s*60,z-65]]],
    [3,[[x+s*30,z+12],[x+s*60,z+12],[x+s*92,z+12]]]
  ]),
  [4,[65,62,12,-12,-62,-65].map(q=>[x,z+q])],
  ...[-30,30].map(u=>[3,[62,12,-12,-62].map(q=>[x+u,z+q])]),
  ...[-62,-12,12,62].map(v=>[3,[[x-30,z+v],[x,z+v],[x+30,z+v]]])
]);
export const houses=hamlets.flatMap(v=>Array.from({length:30},(_,j)=>{
  const id=j<20?v.i*20+j:500+v.i*10+j-20,col=j<20?j%4:j%2?3:0,side=col<2?-1:1;
  const x=v.x+(j<20?[-42,-14.5,14.5,42][col]:106*side)+1.43*Math.sin(id*5.1);
  const z=v.z+(j<20?Math.floor(j/4)-2:Math.floor((j-20)/2)-2)*24+1.64*Math.cos(id*9.2);
  const hut=j<20?(j+3*v.i)%4===0:(j+v.i)%5===0;
  return {id,v,x,y:v.y,z,hut,w:hut?7:9+id%4,d:hut?7:6.6+id%3,
    yaw:-side*Math.PI/2,style:(id*7+v.i)%11};
}));

// The two main streets share a palette of services, with a regional workshop.
const core=[
  ['Primary school','Teacher','inspect','Classes finish at four. We share the playground with the next village.',0xe0a947],
  ['Health centre','Nurse','inspect','The morning clinic is open. The pharmacy is at the counter.',0x338e87],
  ['Post office','Postal clerk','sell','The afternoon mail leaves on the district bus.',0xb63a2d],
  ['Panchayat','Village secretary','inspect','We keep land records and organise repairs to the water pump.',0x3c6383],
  ['Water works','Pump operator','fit','The raised tank supplies both sides of the village.',0x487f9b],
  ['Grain store','Grain merchant','sell','The new harvest is weighed and bagged here.',0xa25f36],
  ['Farm dairy','Dairy worker','sell','Fresh milk goes to the cooperative before sunrise.',0x3a728c],
  ['Cycle stand','Cycle mechanic','fit','Take a cycle from the rack, or choose Ride from the atlas.',0xa93c24],
  ['Tea house','Tea seller','sell','Tea is on the stove. Have a seat in the shade.',0x41784b]
];
const local=[
  ['Handloom','Weaver','sell','Local cotton goes into our checked cloth.',0x8a4b78],
  ['Pottery','Potter','sell','These water jars take two days to dry.',0x9b4827],
  ['Joinery','Carpenter','fit','We are making new benches for the school.',0x975532],
  ['Wheelwright','Wheelwright','fit','I fit spokes and repair the wooden wheels on farm carts.',0x335d66],
  ['Seed bank','Seed keeper','inspect','We trade local seeds with the farms along the river.',0x558241]
];
export const services=hamlets.flatMap(v=>[...core,local[v.i%local.length]].map(([name,job,task,line,color],j)=>{
  const side=j<5?-1:1;
  return {v,j,name,job,task,line,color,side,x:v.x+side*76,z:v.z+(j%5-2)*24};
}));
export const parking=v=>({x:v.x+62.85,z:v.z+35,yaw:Math.PI});
