import {buildStraightCurve} from '../core/math-curves.js?v=r44.19';
import {place,portalOp,validateFacilityFootprint} from '../core/plots.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.19';
export function createMap(kind='district') {
 if(kind==='large')return largeDistrict();
 if(['flow2','flow4','flow8','lanechange','parking-real'].includes(kind))return focusedDistrict(kind);
 if(['district','city'].includes(kind))return district(kind);
 const nodes=[],edges=[],lots=[];let ni=1,ei=1,pi=1;
 const node=(x,y)=>{const n={id:ni++,x,y};nodes.push(n);return n;};
 const edge=(a,b,roadType='medium',controlPoints=null)=>{const e={id:ei++,startNodeId:a.id,endNodeId:b.id,roadType,controlPoints};edges.push(e);return e;};
 const lot=(x,y,capacity=24,parked=12)=>lots.push({id:pi++,x,y,capacity,parked});
 const populate=(a,b,n=2,cap=24)=>{const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);for(let i=1;i<=n;i++){const t=i/(n+1);for(const side of [-1,1])lot(a.x+t*dx+side*dy/len*3.4,a.y+t*dy-side*dx/len*3.4,cap,Math.floor(cap*(side===1?.75:.25)));}};
 if(kind==='blank')return {nodes,edges,lots};
 if(kind==='parking'||kind==='merge'||kind==='blocked'||kind==='disconnected'){
  const a=node(0,0),b=node(32,0),c=node(64,0),d=node(64,24),e=node(0,24);
  edge(a,b,kind==='merge'?'small':'large');edge(b,c,kind==='merge'?'large':'medium');edge(c,d,'medium');edge(d,e,'medium');edge(e,a,'medium');
  lot(8,-2.8,40,30);lot(23,-2.8,40,0);lot(42,-2.8,40,kind==='blocked'?40:0);lot(55,2.8,40,20);lot(8,2.8,40,0);
  if(kind==='disconnected'){const x=node(80,20),y=node(110,20);edge(x,y,'medium');lot(95,17,40,0);}
 }else if(kind==='junction'||kind==='oneway'){
  const c=node(0,0),n=kind==='junction'?6:4;
  for(let i=0;i<n;i++){const angle=i*2*Math.PI/n,a=node(Math.cos(angle)*38,Math.sin(angle)*38);const isIn=i%2===0;
   edge(isIn?a:c,isIn?c:a,kind==='oneway'?'oneway':'large');populate(c,a,3);}
 }else if(kind==='curve'){
  const a=node(0,0),b=node(30,0),c=node(65,20),d=node(90,0);
  edge(a,b,'small');edge(b,c,'large',{c1x:42,c1y:-20,c2x:53,c2y:45});edge(c,d,'medium');
  populate(a,b,3);populate(c,d,3);lot(44,1,32,24);lot(52,18,32,4);
 }else if(kind==='loop'){
  const a=node(0,0),b=node(48,0),c=node(48,32),d=node(0,32);
  edge(a,b,'oneway');edge(b,c,'oneway');edge(c,d,'oneway');edge(d,a,'oneway');
  lot(35,-2.1,40,35);lot(8,-2.1,40,0);populate(c,d,2);
 }else{
  const size=kind==='large'?12:6,space=24,grid=[];
  for(let r=0;r<size;r++)for(let c=0;c<size;c++)grid.push(node(c*space,r*space));
  for(let r=0;r<size;r++)for(let c=0;c<size;c++){
   const a=grid[r*size+c],type=(r===0||r===size-1||c===0||c===size-1)?'large':'medium';
   if(c+1<size){const b=grid[r*size+c+1];edge(a,b,type);populate(a,b,kind==='large'?2:1,kind==='large'?36:24);}
   if(r+1<size){const b=grid[(r+1)*size+c];edge(a,b,type);populate(a,b,kind==='large'?2:1,kind==='large'?36:24);}
  }
 }
 return {nodes,edges,lots};
}
export function mapOps(m){return [...m.nodes.map(n=>({...n,op:'addNode'})),...m.edges.map(e=>({...e,op:'addEdge'})),...m.lots.map(portalOp)];}

function district(kind){
 const n=kind==='large'?12:kind==='city'?6:3,step=30;
 const nodes=[],edges=[],lots=[],curves=new Map();
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)nodes.push({id:nodes.length+1,x:i*step,y:j*step});
 for(const a of nodes)for(const k of [1,n]){
  const b=nodes[a.id-1+k];if(!b||b.x<a.x)continue;
  const id=edges.length+1,roadType=(k===1?a.y:a.x)===step?'medium':'small';
  edges.push({id,startNodeId:a.id,endNodeId:b.id,roadType});curves.set(id,buildStraightCurve(a.x,a.y,b.x,b.y));
 }
 const mix=['office_small','home_large','shop_small','mall_small','factory_small','home_dual','restaurant_small','park_small','office_small','home_mahanakhon'];
 function add(e,d,side,key){
  const a=nodes[e.startNodeId-1],b=nodes[e.endNodeId-1],u=(b.x-a.x)/step,v=(b.y-a.y)/step;
  const t=CATALOG[key],count=t.kind==='home'?(t.compactCottage?4:Math.ceil(t.parkingCapacity*.48)):0;
  const l=place(e,curves.get(e.id),a.x+u*d+side*v*3,a.y+v*d-side*u*3,key,lots.length+1,count);
  if(l&&!validateFacilityFootprint(l,lots,edges,curves))lots.push(l);
 }
 for(const e of edges){
  for(const side of [1,-1]){
   if(e.id===1&&side===1){for(let d=5;d<27;d+=4)add(e,d,side,'home_starter');continue;}
   const key=mix[(e.id-1+(side===1?3:0))%mix.length];
   add(e,15,side,key);
  }
 }
 if(n===3)for(const e of edges)for(const side of [1,-1])for(const d of [5,9,21,25])
  add(e,d,side,(e.id+d)%5===0?'shop_starter':'home_starter');
 return {kind,nodes,edges,lots};
}

function largeDistrict(){
 const n=12,step=60,nodes=[],edges=[],lots=[],curves=new Map(),types=['small','medium','large'];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)nodes.push({id:nodes.length+1,x:x*step,y:y*step});
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const a=nodes[y*n+x];
  for(const axis of [0,1]){
   if(axis===0?x===n-1:y===n-1)continue;
   const b=nodes[y*n+x+(axis===0?1:n)],id=edges.length+1;
   const roadType=types[(axis===0?y+Math.floor(x/4):x+Math.floor(y/4))%3];
   edges.push({id,startNodeId:a.id,endNodeId:b.id,roadType});curves.set(id,buildStraightCurve(a.x,a.y,b.x,b.y));
  }
 }
 function add(e,d,side,key){
  const a=nodes[e.startNodeId-1],b=nodes[e.endNodeId-1],u=(b.x-a.x)/step,v=(b.y-a.y)/step;
  const l=place(e,curves.get(e.id),a.x+u*d+side*v*3,a.y+v*d-side*u*3,key,lots.length+1,0);
  if(l&&!validateFacilityFootprint(l,lots,edges,curves))lots.push(l);
 }
 const jobs=['office_small','factory_small','mall_small','shop_small','restaurant_small','park_small'];
 for(const e of edges){
  const side=e.id%2?1:-1;
  add(e,18,side,e.id%4===0?'home_dual':'home_mahanakhon');add(e,42,side,e.id%4===1?'home_dual':'home_mahanakhon');
  for(let i=0;i<3;i++)add(e,[16,30,44][i],-side,jobs[(e.id+i)%jobs.length]);
 }
 // Exactly 10,000 starting cars, distributed proportionally to residential parking capacity.
 const homes=lots.filter(l=>CATALOG[l.key].kind==='home'),capacity=homes.reduce((s,l)=>s+l.capacity,0);let allocated=0;
 for(const l of homes){l.parked=Math.floor(l.capacity*10000/capacity);allocated+=l.parked;}
 for(const l of homes){if(allocated>=10000)break;if(l.parked<l.capacity){l.parked++;allocated++;}}
 return {kind:'large',nodes,edges,lots};
}

// Visual test fields use actual catalog buildings and the same road/parking runtime.
function focusedDistrict(kind){
 const nodes=[],edges=[],lots=[],curves=new Map();
 const node=(x,y)=>{const n={id:nodes.length+1,x,y};nodes.push(n);return n;};
 const edge=(a,b,roadType)=>{const e={id:edges.length+1,startNodeId:a.id,endNodeId:b.id,roadType};edges.push(e);curves.set(e.id,buildStraightCurve(a.x,a.y,b.x,b.y));return e;};
 const add=(e,d,side,key,parked)=>{
  const a=nodes[e.startNodeId-1],b=nodes[e.endNodeId-1],c=curves.get(e.id),u=(b.x-a.x)/c.length,v=(b.y-a.y)/c.length;
  const l=place(e,c,a.x+u*d+side*v*3,a.y+v*d-side*u*3,key,lots.length+1,parked);
  if(!l||validateFacilityFootprint(l,lots,edges,curves))throw Error('Invalid lab fixture '+kind+' / '+key);
  lots.push(l);return l.id;
 };
 const type=kind==='flow2'?'small':kind==='flow8'||kind==='lanechange'?'large':'medium';
 const west=node(-64,0),center=node(0,0),east=node(64,0),north=node(0,-48),south=node(0,48);
 const w=edge(west,center,type),e=edge(center,east,kind==='lanechange'?'medium':type),n=edge(center,north,kind==='lanechange'?'medium':type),s=edge(center,south,type);
 // Building side +1 follows the edge direction; all portals are real curb accesses.
 const a=add(w,17,1,'home_large',16),b=add(w,41,1,'home_large',16);
 const straight=add(e,35,1,'office_small',0),turn=add(n,27,1,'office_small',0);
 const opposing=add(s,28,-1,'home_large',12),cross=add(n,27,-1,'shop_small',0);
 let trips,focus,title,description;
 if(kind==='parking-real'){
  const cottage=add(e,10,1,'home_starter',4),shop=add(e,52,1,'shop_starter',2);
  trips=[[cottage,shop,4],[a,straight,6],[b,turn,6]];focus=[32,-2];title='ลานจอดจริง';description='บ้านเล็กและอาคารใหญ่ · ดูรถออกจากช่อง เข้าถนน และจอดปลายทาง';
 }else if(kind==='lanechange'){
  trips=[[a,turn,12],[b,straight,12],[opposing,cross,8]];focus=[-12,0];title='เปลี่ยนเลน / คอขวด';description='ถนน 8 → 4 เลน มีรถตรงและเลี้ยว · ดูการเบรกและคืนพื้นที่เลนเดิม';
 }else{
  trips=[[a,straight,6],[b,turn,6],[opposing,cross,6]];focus=[0,0];title='ไฟเขียว '+({flow2:2,flow4:4,flow8:8}[kind])+' เลน';description='รถจากสามต้นทาง ตรงและเลี้ยวผ่านแยกเดียว · ดูคิวไฟเขียวและขาออก';
 }
 return {kind,nodes,edges,lots,labCase:{title,description,trips,focus}};
}
