import {geometryKey} from './road-geometry.js?v=r44.44-joins';
import {frontageRuns,homeAccess} from './home-frontage.js?v=r44.44-joins';
import {validGateSave} from './city-gate.js?v=r44.44-joins';
import {validDecorationState} from '../sm1/decoration.js?v=r44.19';
import {createVehiclesSoA,createOccupancyPool,MAX_VEHICLES} from '../core/traffic-kernel.js?v=r44.19';
import {createParkingManager} from '../core/parking-sim.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.19';
import {MIN_CITY_TILT,MAX_CITY_TILT,MAX_CITY_SCALE} from '../render/camera.js?v=r44.19';
import {coast} from './phuket-coast.js?v=r44.19';

const KEY='smcity2.phuket.local.v1';
const validId=id=>Number.isInteger(id)&&id>0&&id<2147483647;
const sizes=['small','medium','large'];
const xs=coast.map(p=>p[0]),ys=coast.map(p=>p[1]);
const bounds=[Math.floor(Math.min(...xs,195)),Math.ceil(Math.max(...xs,195)),
 Math.floor(Math.min(...ys,-8)),Math.ceil(Math.max(...ys,55))];

export function validateCitySave(v,report=()=>{}){
 const reject=reason=>{report(reason);return false;};
 if(![1,2].includes(v?.version))return reject('เวอร์ชันเซฟ');
 if(!Number.isFinite(v.seconds)||v.seconds<0||!Number.isSafeInteger(Math.floor(v.seconds*30)))return reject('เวลาในเซฟ');
 if(![1,2,5,10,20].includes(v.speed))return reject('ความเร็วในเซฟ');
 const m=v.map,c=v.camera;
 const free=m?.freeRoads===true;
 if((m?.freeRoads!==undefined&&typeof m.freeRoads!=='boolean')||m?.roadLab||v.management?.roadLab)return reject("ประเภทแผนที่");
 if(free&&[m.labNextNode,m.labNextEdge].some(id=>id!==undefined&&!validId(id)))return reject("เลขถนนอิสระ");
 if(m?.roadStyle!=='smcity'||!validDecorationState(m)||![m.nodes,m.edges,m.lots].every(a=>Array.isArray(a)&&a.length<=100000))return reject("โครงสร้างแผนที่หรือของตกแต่ง");
 if(![c?.center?.x,c?.center?.y,c?.scale,c?.yaw,c?.tilt].every(Number.isFinite)||
    !Number.isSafeInteger(Math.trunc(c.center.x))||!Number.isSafeInteger(Math.trunc(c.center.y))||
    c.scale<.00001||c.scale>MAX_CITY_SCALE||c.tilt<MIN_CITY_TILT||c.tilt>MAX_CITY_TILT)return reject("ค่ากล้อง");
 const nodes=new Map(),positions=new Set(),edges=new Map(),pairs=new Set(),used=new Set(),lots=new Set();
 for(const n of m.nodes){
  if(!validId(n?.id)||nodes.has(n.id)||(n.elevation??0)!==0||
     !(free?Number.isFinite(n.x)&&Number.isFinite(n.y):Number.isInteger(n.x)&&Number.isInteger(n.y))||
     n.x<bounds[0]||n.x>bounds[1]||n.y<bounds[2]||n.y>bounds[3])return reject("พิกัดหรือรหัสจุดถนน");
  const pos=n.x+','+n.y;if(positions.has(pos))return reject("จุดถนนซ้ำ");
  nodes.set(n.id,n);positions.add(pos);
 }
 const entrance=nodes.get(1);
 if(entrance?.x!==195||entrance.y!==-8)return reject("จุดเข้าเมือง");
 for(const e of m.edges){
  if(!validId(e?.id)||edges.has(e.id)||(!sizes.includes(e.roadType)&&!(free&&e.roadType==='oneway'))||(e.elevation??0)!==0)return reject("รหัสหรือประเภทถนน");
  const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
  if(!a||!b||a===b||(!free&&a.x!==b.x&&a.y!==b.y))return reject("จุดเชื่อมถนน");
  if(e.controlPoints){
   const {c1x,c1y,c2x,c2y}=e.controlPoints;
   if(!free||a.id===1||b.id===1||![c1x,c1y,c2x,c2y].every(Number.isFinite)||
      Math.hypot(c1x-a.x,c1y-a.y)>241||Math.hypot(c2x-b.x,c2y-b.y)>241)return reject("เส้นโค้ง");
  }else if(Math.hypot(a.x-b.x,a.y-b.y)<3-1e-7)return reject("ความยาวถนน");
  const pair=geometryKey(e,nodes);
  if(pairs.has(pair))return reject("ถนนซ้ำ");
  pairs.add(pair);edges.set(e.id,e);used.add(a.id);used.add(b.id);
 }
 if(used.size!==nodes.size)return reject("จุดถนนไม่มีเส้นเชื่อม");
 let runs;
 for(const l of m.lots){
  if(!validId(l?.id)||lots.has(l.id)||typeof l.key!=='string'||!Object.hasOwn(CATALOG,l.key)||!edges.has(l.edge))return reject("รหัสอาคารหรือถนนที่เชื่อม");
  if(![l.x,l.y,l.angle,l.frontageGap,l.portalGap].every(Number.isFinite)||
     l.x<bounds[0]||l.x>bounds[1]||l.y<bounds[2]||l.y>bounds[3]||
     (!free&&(![0,Math.PI/2,Math.PI,3*Math.PI/2].includes(l.angle)||l.labGates))||
     l.frontageGap<0||l.frontageGap>2||l.portalGap<0||l.portalGap>2||
     l.capacity!==CATALOG[l.key].parkingCapacity||!Number.isInteger(l.parked)||l.parked<0||l.parked>l.capacity)return reject("พิกัดหรือความจุอาคาร");
  const road=edges.get(l.edge),a=nodes.get(road.startNodeId),b=nodes.get(road.endNodeId);
  if(free&&(road.controlPoints||a.x!==b.x&&a.y!==b.y)){
   runs??=frontageRuns(m.edges,nodes);
   const bound=homeAccess(l,CATALOG[l.key],road,nodes,runs.get(l.edge),()=>0);
   if(!bound||![l.curbEntry,l.curbExit].every(Number.isFinite)||l.curbExit-l.curbEntry<.9)return reject("จุดเข้าออกอาคารบนถนนอิสระ");
   if(l.labGates?.exitEdge!==bound.labGates?.exitEdge)return reject("ถนนทางออกอาคารบนทางโค้ง");
   if(road.controlPoints){
    for(const k of ['entry','exit']){
     const g=l.labGates?.[k],expected=bound.labGates[k];
     if(!Number.isFinite(g?.x)||!Number.isFinite(g?.y)||Math.hypot(g.x-expected.x,g.y-expected.y)>.001)return reject("พิกัดประตูอาคารบนทางโค้ง");
    }
   }else if(l.labGates||Math.abs(Math.sin(l.angle-Math.atan2(b.y-a.y,b.x-a.x)))>1e-6)return reject("มุมอาคารบนถนนเฉียง");
   lots.add(l.id);continue;
  }
  if(l.labGates||![0,Math.PI/2,Math.PI,3*Math.PI/2].includes(l.angle))return reject("มุมหรือประตูอาคาร");
  const vertical=a.x===b.x,along=vertical?'y':'x';
  const half=CATALOG[l.key].plotWidth/2;
  if(vertical!==(l.angle===Math.PI/2||l.angle===3*Math.PI/2))return reject("ทิศอาคาร");
  const lo=Math.min(a[along],b[along]),hi=Math.max(a[along],b[along]);
  if(l.curbEntry!==undefined||l.curbExit!==undefined){
   const sign=Math.round(vertical?Math.sin(l.angle):Math.cos(l.angle));
   if(![l.curbEntry,l.curbExit].every(u=>Number.isFinite(u)&&
      l[along]+sign*u>=lo&&l[along]+sign*u<=hi)||l.curbExit-l.curbEntry<.9)return reject("ตำแหน่งประตูอาคาร");
  }
  if(l[along]-half<lo||l[along]+half>hi){
   if(l.curbEntry===undefined)return reject("ขอบเขตอาคาร");
   // A split can put the centre on the next edge. Both curb points must
   // still be on the saved host (checked above) and inside the frontage.
   if((l[along]<lo||l[along]>hi)&&(!free||l.curbEntry< -half||l.curbExit>half))return reject("ขอบเขตอาคาร");
   runs??=frontageRuns(m.edges,nodes);
   const run=runs.get(l.edge);
   if(l[along]-half<run.start||l[along]+half>run.end)return reject("ช่วงถนนรองรับอาคาร");
  }
  lots.add(l.id);
 }
 return true;
}
export function readCitySave(storage){
 try{const v=JSON.parse((storage||localStorage).getItem(KEY));return v?.version===1&&validateCitySave(v)?v:null;}catch{return null;}
}
export function writeCitySave(data,storage){
 const v={...data,version:1,savedAt:Date.now()};
 if(!validateCitySave(v))throw Error('ข้อมูลเมืองไม่สมบูรณ์');
 (storage||localStorage).setItem(KEY,JSON.stringify(v));return v;
}

// Derive the column types from the engine without allocating full-size vehicle pools.
const vehicleColumns=createVehiclesSoA(0);
const occupancyColumns=createOccupancyPool(0);
const parkingColumns=createParkingManager(0);

function validColumns(data,columns,size){
 return Object.entries(columns).every(([key,example])=>{
  const value=data?.[key];
  if(ArrayBuffer.isView(example))return value instanceof example.constructor&&value.length===size;
  if(Array.isArray(example))return Array.isArray(value);
  if(example instanceof Map)return value instanceof Map;
  return Number.isSafeInteger(value)&&value>=0;
 });
}

function validParking(p){
 const slots=MAX_VEHICLES*2;
 if(!validColumns(p.mgr,parkingColumns,slots)||p.gen.length!==slots||
    !(p.claimed instanceof Set)||![p.free,p.pendingRecycle,p.events].every(Array.isArray)||
    ![p.departures,p.sourceBySlot,p.destBySlot,p.rests,p.dailyIssued,p.barriers,p.exitGrants,p.exitWait]
      .every(value=>value instanceof Map))return false;
 if(p.departures.size!==p.lots.size||p.trips.size!==p.destBySlot.size||
    p.free.length+p.sourceBySlot.size+p.destBySlot.size+p.pendingRecycle.length!==slots)return false;
 for(const [id,f] of p.lots){
  const queue=p.departures.get(id);
  if(!f||!Array.isArray(queue)||![f.bays,f.movingSlots,f.aisleCars,f.entryQueue,f.exitQueue].every(Array.isArray)||
     f.bays.length!==f.capacity||f.bayColors?.length!==f.capacity||
     f.bayOwnerSlot?.length!==f.capacity||f.bayOwnerToken?.length!==f.capacity||
     f.freeCount+f.occupiedCount+f.reservedCount!==f.capacity)return false;
  if(queue.some(t=>!t||t.from!==id||t.state!=='queued'||p.trips.get(t.agent)!==t))return false;
 }
 // Travel fields are optional in R32. Reject invalid measurements before staging a save.
 if(p.travelOffset!=null&&!Number.isFinite(p.travelOffset))return false;
 if(p.travelDays!=null){
  if(!(p.travelDays instanceof Map)||p.travelDays.size>31)return false;
  for(const [day,a] of p.travelDays){
   if(!Number.isSafeInteger(day)||!a||!Number.isFinite(a.minutes)||a.minutes<0||
      !Number.isSafeInteger(a.count)||a.count<0||a.minutes>1440*a.count+1e-6)return false;
   for(const key of ['completed','active','cancelled'])if(a[key]!=null&&(!Number.isSafeInteger(a[key])||a[key]<0))return false;
   if((a.completed||0)+(a.active||0)+(a.cancelled||0)>a.count)return false;
  }
 }
 for(const [agent,t] of p.trips){
  if(t?.travelRecorded||t?.travelStartedAt!=null&&(!Number.isFinite(t.travelStartedAt)||t.travelStartedAt<0||t.travelStartedAt>p.elapsed+1e-6))return false;
  if(!t||t.agent!==agent||!p.lots.has(t.from)||!p.lots.has(t.to)||p.destBySlot.get(t.destSlot)!==t||
     p.mgr.resFacility[t.destSlot]!==t.to||t.state==='departing'&&p.sourceBySlot.get(t.sourceSlot)!==t)return false;
 }
 return true;
}

// Validate the worker snapshot against the map before replacing a live engine.
function validPlayState(v){
 const t=v.traffic,p=v.parking,i=v.intelligence,net=t?.net,soa=t?.soa;
 if(!net||!soa||!p?.mgr||!i?.guard||!i.flow||!i.li||!Number.isInteger(t.simFrame)||
    t.simFrame<0||t.nowSeconds!==v.seconds||!Number.isFinite(p.elapsed)||
    !(net.nodes instanceof Map)||!(net.edges instanceof Map)||!(net.portals instanceof Map)||
    !(p.lots instanceof Map)||!(p.trips instanceof Map)||
    !Array.isArray(net.lanes)||!Array.isArray(net.edgeGroups)||!net.bucketTable||
    !(p.gen instanceof Uint32Array)||
    !(i.gen instanceof Uint32Array)||!Array.isArray(i.events))return false;
 if(![i.gen,i.progress,i.urgency,i.guard.stalledSec,i.guard.blockerSlot,i.guard.blockerReason,
       i.li.mergeIntentLane,i.li.mergeIntentUrgency,i.li.lastLaneChangeAt,i.flow.lastRerouteAt]
    .every(column=>ArrayBuffer.isView(column)&&column.length===MAX_VEHICLES))return false;
 if(![i.flow.capacity,i.flow.accDist,i.flow.accTime,i.flow.emaSpeed,i.flow.emaDensity,i.flow.congestionMul]
    .every(column=>column instanceof Float32Array&&column.length===net.edgeGroups.length))return false;
 if(!validColumns(soa,vehicleColumns,MAX_VEHICLES)||soa.capacity!==MAX_VEHICLES||
    soa.highWater>soa.capacity||soa.groupPaths.length!==soa.capacity||soa.freeTop+soa.activeCount!==soa.capacity||
    !validColumns(t.pool,occupancyColumns,MAX_VEHICLES*2)||t.pool.capacity!==MAX_VEHICLES*2||
    !validParking(p)||!Array.isArray(net.junctions)||!(net.routeCache instanceof Map)||
    !(net.signalConfigs instanceof Map)||!(net.nodeToJunction instanceof Map))return false;
 let active=0;
 for(let slot=0;slot<soa.highWater;slot++){
  if(!soa.active[slot])continue;
  active++;
  const lane=net.lanes[soa.laneId[slot]],occ=soa.primaryOcc[slot];
  if(!lane||!(soa.groupPaths[slot] instanceof Int32Array)||!Number.isFinite(soa.s[slot])||!Number.isFinite(soa.speed[slot])||
     !t.pool.occAlive[occ]||t.pool.occVehicle[occ]!==slot||t.pool.occLane[occ]!==lane.id||
     p.trips.get(soa.agentId[slot])?.state!=='road')return false;
 }
 if(active!==soa.activeCount)return false;
 if(net.nodes.size!==v.map.nodes.length||net.edges.size!==v.map.edges.length||
    p.lots.size!==v.map.lots.length+(v.management?.gateVersion===1?2:0)||net.portals.size!==p.lots.size||!validGateSave(v))return false;
 for(const n of v.map.nodes){
  const saved=net.nodes.get(n.id);if(saved?.x!==n.x||saved.y!==n.y||(saved.elevation??0)!==0)return false;
 }
 for(const e of v.map.edges){
  const saved=net.edges.get(e.id);
  if(saved?.startNodeId!==e.startNodeId||saved.endNodeId!==e.endNodeId||saved.roadType!==e.roadType||
     ['c1x','c1y','c2x','c2y'].some(k=>saved.controlPoints?.[k]!==e.controlPoints?.[k]))return false;
 }
 return v.map.lots.every(l=>{
  const f=p.lots.get(l.id),portal=net.portals.get(l.id);
  return f?.capacity===l.capacity&&f.plot?.key===l.key&&f.bayState?.length===l.capacity&&
    p.mgr.facilities.get(l.id)===f&&portal?.access?.edge===l.edge&&
    (l.labGates?.exitEdge==null||(portal.access.exitEdge===l.labGates.exitEdge&&
     net.edgeGroups[portal.entryGroupId]?.edgeId===l.edge&&net.edgeGroups[portal.exitGroupId]?.edgeId===l.labGates.exitEdge));
 });
}

// IndexedDB commits the map and the worker's typed arrays together. Keep legacy saves readable.
async function cityRecord(mode,value,key='managed-v1'){
 const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('smcity2.phuket',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('city');
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('city',mode),store=tx.objectStore('city');
   const req=mode==='readonly'?store.get(key):value===undefined?store.get(key):store.put(value,key);
   let previous;
   if(mode==='readonly'&&key==='managed-v1')req.onsuccess=()=>{if(req.result===undefined)previous=store.get('latest');};
   if(mode==='readwrite'&&value===undefined)store.delete(key);
   tx.oncomplete=()=>resolve(req.result??previous?.result);
   tx.onabort=()=>reject(tx.error||req.error||Error('บันทึกไม่สำเร็จ'));
  });
 }finally{db.close();}
}
export function validManagementSave(d){
 if(!d||d.version!==1||!(d.people instanceof Map)||!(d.issues instanceof Map)||!(d.opened instanceof Set)||
    !Number.isFinite(d.money)||!Number.isFinite(d.start)||!d.current||!d.mayor||!d.quota||!Array.isArray(d.gifts)||
    !Array.isArray(d.history)||!Array.isArray(d.news)||!Array.isArray(d.mayor.issues)||!Array.isArray(d.mayor.effects)||
    !Number.isSafeInteger(d.nextId)||d.nextId<1)return false;
 for(const [id,c] of d.people){
  if(!Number.isSafeInteger(id)||id<1||id>=d.nextId||c?.id!==id||!Number.isInteger(c.profile?.trait)||c.profile.trait<0||c.profile.trait>3||
     !c.day||![c.day.total,c.day.ontime,c.day.tax].every(Number.isFinite)||c.day.total<0||c.day.ontime<0||c.day.ontime>c.day.total||
     !Number.isFinite(c.ready)||!Number.isFinite(c.due))return false;
 }
 return true;
}
function safePlayState(value){try{return validPlayState(value);}catch{return false;}}
export function decodePlaySave(value){
 let reason='เวอร์ชันเซฟ';
 if(!validateCitySave(value,r=>{reason=r;})||value.version!==2)throw Error('โหลดเซฟไม่ได้ · '+reason+' (เซฟต้นฉบับยังอยู่)');
 if(value.management&&!validManagementSave(value.management))throw Error('ข้อมูลการบริหารเมืองไม่สมบูรณ์');
 if(!safePlayState(value)){
  if(value.management)throw Error('ข้อมูลรถในเซฟเมืองไม่สมบูรณ์');
  const {map,camera,speed,seconds}=value;
  return {version:1,map,camera,speed,seconds,warning:'กู้แผนที่และเวลาแล้ว · เริ่มจำลองรถใหม่เพราะข้อมูลรถไม่สมบูรณ์'};
 }
 return value;
}
export async function readPlaySave(){
 const value=await cityRecord('readonly');
 return value===undefined?readCitySave():decodePlaySave(value);
}
export function backupFrontages(value){
 const key='before-frontage-'+(value.savedAt??value.seconds)+'-'+value.map.lots.length;
 return cityRecord('readwrite',value,key);
}
export function writePlaySave(value){
 if(decodePlaySave(value).version!==2)throw Error('ข้อมูลเมืองไม่สมบูรณ์');
 return cityRecord('readwrite',value);
}

// Open a cloud city once, leaving both the legacy and local city slots untouched.
export async function stageCloudSave(value,{developerOnly=false}={}){
 if(!decodePlaySave(value).management)throw Error('ต้องใช้เซฟ SM CITY II');
 const previous=sessionStorage.getItem('smcity2.incoming');
 const key='incoming-'+(developerOnly?'dev-':'')+crypto.randomUUID();
 await cityRecord('readwrite',value,key);
 try{sessionStorage.setItem('smcity2.incoming',key);}
 catch(e){await cityRecord('readwrite',undefined,key);throw e;}
 // Only discard the older staged import once the new one is safely registered.
 if(isIncomingKey(previous)&&previous!==key)await cityRecord('readwrite',undefined,previous).catch(()=>{});
}
const isIncomingKey=key=>/^incoming-(?:dev-)?[a-f0-9-]{36}$/.test(key||'');
export async function takeCloudSave({authorizeDeveloper}={}){
 let key;
 try{key=sessionStorage.getItem('smcity2.incoming');}catch{return null}
 if(!isIncomingKey(key))return null;
 // A developer-imported file must be authorized again after reload; cloud
 // loads use the original one-time staging path, independent of this gate.
 if(key.startsWith('incoming-dev-')&&!await authorizeDeveloper?.()){
  if(sessionStorage.getItem('smcity2.incoming')===key){
   sessionStorage.removeItem('smcity2.incoming');
   await cityRecord('readwrite',undefined,key).catch(()=>{});
  }
  throw Error('ไฟล์สำรองเปิดได้เฉพาะบัญชีผู้สร้าง');
 }
 if(sessionStorage.getItem('smcity2.incoming')!==key)return null;
 // Never delete an incoming snapshot before it has been read and validated.
 const value=decodePlaySave(await cityRecord('readonly',undefined,key));
 if(!value.management)throw Error('ต้องใช้เซฟ SM CITY II');
 if(sessionStorage.getItem('smcity2.incoming')===key){
  sessionStorage.removeItem('smcity2.incoming');
  await cityRecord('readwrite',undefined,key).catch(()=>{});
 }
 return value;
}
