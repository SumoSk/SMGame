import {createCoreRuntime} from '../core/worker-runtime.js?v=gw4ghost';
import {createRoadNetwork,addNode,addEdge,rebuildNetwork,computeNodeSetbacks,LANE_KIND} from '../core/road-network.js?v=gw4ghost';
import {findEdgeGroupRoute,processPathQueueBudget} from '../core/pathfinder.js?v=gw4ghost';
import {TL_STATE,PHASE,PATH_STATE,freeVehicleSlot,allocateVehicleSlot,insertOccSorted,removeOcc,hasJunctionConflict,packSignalFrame,tryCommitLaneChange,stepTrafficKernelTwoPhase} from '../core/traffic-kernel.js?v=gw4ghost';
import {buildArcTable,offsetCurveSafe,evalCurve} from '../core/math-curves.js?v=gw4ghost';
import {createMap,mapOps} from './scenarios.js?v=gw4ghost';
import {makeAudit} from './diagnostics.js?v=gw4ghost';
import {createLiveIntelligence} from '../core/live-intelligence.js?v=gw4ghost';
import {createLiveParking,selectExitYield,rearMergeSafe} from '../core/live-parking.js?v=gw4ghost';
import {validateFacilityFootprint,buildBays,samplePath,inside,roadHits} from '../core/plots.js?v=gw4ghost';
import {buildStraightCurve} from '../core/math-curves.js?v=gw4ghost';
import {CATALOG,parkingVisuals} from '../core/catalog.js';
import {projectGround,unprojectGround,anchoredCamera,angleDelta,clampTilt,CITY_YAW,CITY_TILT,MIN_CITY_TILT,MAX_CITY_TILT,focalLength,perspectiveProject,perspectiveUnproject,perspectiveOrigin,perspectiveSource} from './camera.js?v=persp1';
const check=(v,msg)=>{if(!v)throw Error(msg);};
const edit=(rt,ops)=>rt.handleMessage({type:'editBatch',ops},()=>{});
const make=(kind)=>{const rt=createCoreRuntime(),map=createMap(kind);edit(rt,mapOps(map));return rt;};
const flush=rt=>{while(processPathQueueBudget(rt.pathQueue,rt.getNet(),100)>0){}};
const trip=(rt,from,to,id=1)=>rt.spawnTrip({fromPortalId:from,toPortalId:to,agentId:id});
const tick=(rt,n=1)=>{for(let i=0;i<n;i++){processPathQueueBudget(rt.pathQueue,rt.getNet(),10);stepTrafficKernelTwoPhase(rt.soa,rt.pool,rt.getNet(),rt.pathQueue,1/30,i+1,(i+1)/30,rt.hooks);}};
function pair(rt){const p=[...rt.getNet().portals.values()].filter(x=>x.exitGroupId>=0);for(const a of p)for(const b of p)if(a.id!==b.id&&a.exitGroupId!==b.entryGroupId&&findEdgeGroupRoute(rt.getNet(),a.exitGroupId,b.entryGroupId))return [a.id,b.id];throw Error('no connected pair');}
function greenWave(kind,indices,reverse=false){
 const rt=createCoreRuntime();
 const district=kind==='district'||kind==='split';
 let from=0,to=kind==='uturn'?1:2;
 if(district){
   edit(rt,mapOps(createMap('district'))); from=10;to=14;
 }else{
   const ops=[{op:'addNode',id:1,x:0,y:0},{op:'addNode',id:2,x:-30,y:0},
     {op:'addEdge',id:1,startNodeId:2,endNodeId:1,roadType:'large'}];
   if(kind!=='uturn'){
     const y=kind==='right'?30:kind==='left'?-30:0;
     ops.push({op:'addNode',id:3,x:y?0:30,y},{op:'addEdge',id:2,startNodeId:1,endNodeId:3,roadType:kind==='merge'?'medium':'large'});
   }
   // Two additional incoming one-way arms give the straight four-lane test
   // a signal while preserving all four parallel exits.
   if(kind==='straight')for(const id of [4,5])ops.push({op:'addNode',id,x:0,y:id===4?-30:30},{op:'addEdge',id,startNodeId:id,endNodeId:1,roadType:'oneway'});
   edit(rt,ops);
 }
 const net=rt.getNet(),{soa,pool}=rt;
 const j=net.junctions.find(j=>j.nodeId===(district?5:1));
 const g=net.edgeGroups[from],lanes=indices.map(i=>net.lanes[g.lanes[i]]);
 const targets=indices.map(i=>kind==='split'&&i===1?7:to);
 const conns=lanes.map((l,i)=>net.lanes[l.outgoingByTargetGroup.get(targets[i])]);
 const slots=[],entered=[],exited=[];
 const order=lanes.map((_,i)=>i);
 // No destination curb in this fixture. Isolate each crossing from parking.
 if(reverse)order.reverse();
 for(const i of order){
  const l=lanes[i],s=allocateVehicleSlot(soa,i+1);slots[i]=s;
  soa.phase[s]=PHASE.DRIVING;soa.pathState[s]=PATH_STATE.READY;
  soa.groupPaths[s]=Int32Array.of(from,targets[i]);soa.groupPathIdx[s]=0;
  soa.s[s]=l.length-.43;soa.laneId[s]=l.id;soa.speed[s]=0;soa.speedMul[s]=1;
  soa.canOvertake[s]=0;soa.primaryOcc[s]=insertOccSorted(pool,net,s,l.id,soa.s[s],false);
 }
 const audit=makeAudit();let steps=0;
 const advance=()=>{
  steps++;stepTrafficKernelTwoPhase(soa,pool,net,rt.pathQueue,1/30,steps,steps/30,rt.hooks);
  const r=audit(rt,steps/30,true);
  check(!r.links&&!r.gap&&!r.overlaps&&!r.conflicts&&!r.invalid&&!r.jumps,kind+' tick '+steps+' '+JSON.stringify(r.examples));
 };
 j.mode='manual';j.state=TL_STATE.CHANGING;j.currentGroup=0;
 for(let i=0;i<5;i++)advance();
 check(slots.every((s,i)=>soa.laneId[s]===lanes[i].id&&soa.speed[s]<.001),'red light violation');
 j.currentGroup=conns[0].approachIndex;j.state=TL_STATE.ONGOING;
 for(let t=1;t<=240;t++){
   advance();
   slots.forEach((s,i)=>{
    if(soa.laneId[s]===conns[i].id)entered[i]??=t;
    if(soa.laneId[s]===conns[i].nextLaneId)exited[i]??=t;
   });
   if(slots.every((_,i)=>exited[i]))break;
 }
 check(slots.every((_,i)=>entered[i]&&exited[i]),kind+' incomplete '+JSON.stringify({entered,exited}));
 return {entered,exited,steps};
}

function parallel(kind,indices,exact=false){
 const {entered,exited}=greenWave(kind,indices);
 check(Math.max(...entered)<Math.min(...exited),kind+' unnecessarily serialized '+entered);
 if(exact)check(new Set(entered).size===1,kind+' stagger '+entered);
 return kind+' entry ticks '+entered.join(', ');
}
function exclusive(kind,indices){
 const {entered,exited}=greenWave(kind,indices);
 check(Math.max(...entered)>=Math.min(...exited),kind+' conflicting paths admitted');
 return kind+' entry ticks '+entered.join(', ');
}
export const tests=[
 ['01 Waiting / live edit',()=>{const rt=make('city'),[a,b]=pair(rt),s=trip(rt,a,b);check(s>=0,'spawn rejected');edit(rt,[{op:'addNode',id:9001,x:160,y:120},{op:'addEdge',id:9001,startNodeId:36,endNodeId:9001}]);flush(rt);check(rt.soa.active[s]&&rt.soa.pathState[s]===PATH_STATE.READY,'waiting trip not requeued');edit(rt,[{op:'removePortal',portalId:a}]);check(!rt.soa.active[s],'removed origin still active');return 'requeue and disconnected portal';}],
 ['02 ABA / slot reuse',()=>{const rt=make('city'),[a,b]=pair(rt),s=trip(rt,a,b);freeVehicleSlot(rt.soa,rt.pool,rt.getNet(),s);const r=allocateVehicleSlot(rt.soa,9);check(r===s,'slot not reused');flush(rt);check(rt.soa.groupPaths[r]===null&&rt.soa.pathState[r]===PATH_STATE.PENDING,'old callback mutated new slot');return 'stale callback ignored';}],
 ['03 Mixed lane mapping',()=>{const n=createRoadNetwork();addNode(n,0,0);addNode(n,30,0);addNode(n,60,0);addEdge(n,1,2,'small');addEdge(n,2,3,'large');rebuildNetwork(n);for(const l of n.lanes)if(l.kind!==LANE_KIND.EDGE){const g=n.edgeGroups[l.fromGroupId];check(g.lanes.some(id=>n.lanes[id].outgoingByTargetGroup.get(l.toGroupId)===l.id),'orphan connector '+l.id);}return 'all connectors reachable';}],
 ['04 One-way crossing',()=>{const rt=make('oneway'),n=rt.getNet(),j=n.junctions.find(j=>j.nodeId===1);check(j&&j.mode==='none','missing unsignalled junction');const l=j.connectors.map(id=>n.lanes[id]).find(l=>l.conflictBits.some(Boolean));
  check(l,'missing conflict');const i=j.connectors.findIndex((_,i)=>(l.conflictBits[i>>>5]>>>(i&31))&1);
  const slot=allocateVehicleSlot(rt.soa,1),occ=insertOccSorted(rt.pool,n,slot,j.connectors[i],0,false);
  check(hasJunctionConflict(n,l),'conflict not blocked');removeOcc(rt.pool,n,occ);
  check(!hasJunctionConflict(n,l),'conflict remained after clearance');return 'occupied and released';}],
 ['05 Same-road loop',()=>{const rt=make('loop'),n=rt.getNet(),a=n.portals.get(1),b=n.portals.get(2);check(a.exitGroupId===b.entryGroupId&&a.exitS>b.entryS,'bad fixture');const path=findEdgeGroupRoute(n,a.exitGroupId,b.entryGroupId,undefined,true);check(path&&path.length>1&&path[0]===path.at(-1),'loop route missing');const s=trip(rt,1,2);tick(rt,2);check(rt.soa.active[s],'premature arrival');return 'loop '+path.length+' groups; no immediate arrival';}],
 ['06 Setbacks / width change',()=>{const n=createRoadNetwork();addNode(n,0,0);addNode(n,30,0);addNode(n,60,0);addEdge(n,1,2,'small');addEdge(n,2,3,'large');const t=computeNodeSetbacks(n);check(t.endTrimMap.get(1)<3&&t.startTrimMap.get(2)<3,'excessive setback');return 'straight transition trim < 3 units';}],
 ['07 Tight curve geometry',()=>{const c=buildArcTable(0,0,0,2,2,2,2,0);for(const offset of [-2,-1,0,1,2]){const l=offsetCurveSafe(c,offset);check(l.length>0,'zero length');for(let j=0;j<=20;j++){const p=evalCurve(l,l.length*j/20,{dx:1,dy:0});check([p.x,p.y,p.dx,p.dy].every(Number.isFinite)&&Math.hypot(p.dx,p.dy)>.9,'invalid tangent');}}return '5 offsets, 105 sampled poses';}],
 ['08 Building arrival / curb',()=>{const rt=createCoreRuntime();edit(rt,[{op:'addNode',id:1,x:0,y:0},{op:'addNode',id:2,x:30,y:0},{op:'addEdge',id:1,startNodeId:1,endNodeId:2,roadType:'large'},{op:'addPortal',id:1,buildingId:1,x:5,y:-3},{op:'addPortal',id:2,buildingId:2,x:18,y:-3}]);let speed=null,slot=trip(rt,1,2);check(slot>=0,'spawn rejected');const old=rt.hooks.onVehicleArrived;rt.hooks.onVehicleArrived=i=>{speed=last;old(i);};let last=0;for(let f=1;f<=900&&rt.soa.active[slot];f++){last=rt.soa.speed[slot];processPathQueueBudget(rt.pathQueue,rt.getNet(),10);stepTrafficKernelTwoPhase(rt.soa,rt.pool,rt.getNet(),rt.pathQueue,1/30,f,f/30,rt.hooks);}check(speed!==null,'trip never arrived');check(speed<=1.5,'arrival speed '+speed.toFixed(2)+' > 1.5');return 'arrival speed '+speed.toFixed(2);}],
 ['09 Stable signal edge ID',()=>{const rt=make('junction'),n=rt.getNet(),f=packSignalFrame(n);for(let i=0;i<f.nodeIds.length;i++)if(f.activeEdgeIds[i]>=0)check(n.nodes.get(f.nodeIds[i]).edgeIds.has(f.activeEdgeIds[i]),'signal mapped to unrelated road');edit(rt,[{op:'removeEdge',edgeId:1}]);const p=packSignalFrame(rt.getNet());for(let i=0;i<p.nodeIds.length;i++)if(p.activeEdgeIds[i]>=0)check(rt.getNet().nodes.get(p.nodeIds[i]).edgeIds.has(p.activeEdgeIds[i]),'stale edge');return 'before and after edit';}],
 ['10 Atomic ID batch',()=>{const rt=createCoreRuntime();edit(rt,[{op:'addNode',id:10,x:0,y:0},{op:'addNode',id:20,x:30,y:0},{op:'addEdge',id:50,startNodeId:10,endNodeId:20},{op:'addPortal',id:70,buildingId:70,x:10,y:-3}]);check(rt.getNet().edges.has(50)&&rt.getNet().portals.get(70).exitGroupId>=0,'explicit batch failed');return 'nodes, edge and portal resolved';}],
 ['11 Bit 31 + junction >64',()=>{const rt=createCoreRuntime(),ops=[{op:'addNode',id:1,x:0,y:0}];for(let k=0;k<10;k++){const a=2*Math.PI*k/10;ops.push({op:'addNode',id:k+2,x:40*Math.cos(a),y:40*Math.sin(a)},{op:'addEdge',id:k+1,startNodeId:1,endNodeId:k+2,roadType:'large'});}edit(rt,ops);const n=rt.getNet(),j=n.junctions.find(x=>x.nodeId===1);check(hasJunctionConflict({junctions:[{connectors:[],activeBits:Uint32Array.of(0x80000000)}]},{junctionIdx:0,conflictBits:Uint32Array.of(0x80000000)}),'signed bit bug');check(j.connectors.length>64,'fixture not >64');const hi=65,other=j.connectors.findIndex((_,i)=>i!==hi&&((n.lanes[j.connectors[hi]].conflictBits[i>>>5]>>>(i&31))&1));check(other>=0,'fixture lacks high-bit conflict');const slot=allocateVehicleSlot(rt.soa,1);insertOccSorted(rt.pool,n,slot,j.connectors[hi],0,false);check(hasJunctionConflict(n,n.lanes[j.connectors[other]]),'overflow conflict unsafe');return j.connectors.length+' connectors';}],
 ['12 Natural trips + occupancy',()=>{const rt=make('city'),p=[...rt.getNet().portals.values()];let n=0;for(let i=0;i<300;i++)if(trip(rt,p[i%p.length].id,p[(i*7+3)%p.length].id,i+1)>=0)n++;check(n>0,'no trips');tick(rt,300);const a=makeAudit()(rt,10);check(!a.links&&!a.invalid&&!a.gap,'links='+a.links+', invalid='+a.invalid+', gap='+a.gap);check(!a.overlaps&&!a.conflicts,'sampled overlap='+a.overlaps+', conflicting connectors='+a.conflicts);return 'driving '+a.driving+', waiting '+a.waiting;}]
,
 ['13 Parking / actual curb arrival',()=>{const rt=make('parking');let result=null;rt.hooks.onVehicleArrived=i=>{result=i;};const s=trip(rt,1,2);check(s>=0,'spawn rejected');tick(rt,1800);const p=rt.getNet().portals.get(2);check(result,'never reached destination');check(result.laneId===p.entryLaneId,'wrong lane '+result.laneId+' expected '+p.entryLaneId);check(Math.abs(result.s-p.entryS)<=.5,'missed portal by '+Math.abs(result.s-p.entryS).toFixed(2));check(!result.changingLane,'lane change incomplete at arrival');check(result.speed<=1.5,'arrival too fast');return 'actual lane '+result.laneId+' / portal '+p.entryLaneId;}],
 ['14 Same portal / simultaneous departures',()=>{const rt=make('parking');for(let i=0;i<10;i++)check(trip(rt,1,2,i+1)>=0,'spawn rejected');const audit=makeAudit();for(let i=1;i<=180;i++){processPathQueueBudget(rt.pathQueue,rt.getNet(),10);stepTrafficKernelTwoPhase(rt.soa,rt.pool,rt.getNet(),rt.pathQueue,1/30,i,i/30,rt.hooks);if(i%5===0){const a=audit(rt,i/30);check(!a.links&&!a.gap&&!a.overlaps,'unsafe departure at tick '+i+' links='+a.links+' gap='+a.gap+' overlap='+a.overlaps);}}return '10 competing departures; 36 sampled checks';}],
 ['15 Disconnected destination / no false arrival',()=>{const rt=make('disconnected');let ev=null,arr=null;rt.hooks.onVehicleEvicted=i=>ev=i;rt.hooks.onVehicleArrived=i=>arr=i;check(trip(rt,1,6)>=0,'fixture failed to spawn');tick(rt,120);check(!arr,'unreachable destination counted as arrival');check(ev?.reason==='no_route','missing no_route eviction');return 'no_route reported';}],
 ['16 Width transition / actual trips',()=>{const rt=make('merge');let result=null;rt.hooks.onVehicleArrived=i=>result=i;check(trip(rt,1,3)>=0,'spawn rejected');tick(rt,2400);const p=rt.getNet().portals.get(3);check(result,'trip failed to finish');check(result.laneId===p.entryLaneId,'wrong destination lane '+result.laneId+' / '+p.entryLaneId);check(Math.abs(result.s-p.entryS)<=.5,'arrival offset too large');return '2 → 8 lane network; destination lane '+result.laneId;}],
 ['17 Lane change / occupied target',()=>{const rt=make('parking'),net=rt.getNet(),s=trip(rt,1,2,1);tick(rt,2);check(rt.soa.phase[s]===PHASE.DRIVING,'fixture not driving');const lane=net.lanes[rt.soa.laneId[s]],target=lane.leftLaneId>=0?lane.leftLaneId:lane.rightLaneId;check(target>=0,'no adjacent lane');const blocker=allocateVehicleSlot(rt.soa,2);rt.soa.phase[blocker]=PHASE.DRIVING;rt.soa.laneId[blocker]=target;rt.soa.s[blocker]=rt.soa.s[s];rt.soa.primaryOcc[blocker]=insertOccSorted(rt.pool,net,blocker,target,rt.soa.s[s],false);check(rt.soa.primaryOcc[blocker]>=0,'fixture blocker failed');check(!tryCommitLaneChange(rt.soa,rt.pool,net,s,target),'changed into occupied lane');return 'occupied lane refused';}]
,
 ['18 Wrong-lane fallback / false arrival',()=>{const rt=make('parking'),net=rt.getNet(),s=trip(rt,1,2,1);tick(rt,2);check(rt.soa.phase[s]===PHASE.DRIVING,'fixture not driving');const p=net.portals.get(2),curb=net.lanes[p.entryLaneId],group=net.edgeGroups[curb.groupId],inner=net.lanes[group.lanes[0]];check(inner.id!==curb.id&&inner.length-p.entryS>1,'fixture lacks interior lane or distance');removeOcc(rt.pool,net,rt.soa.primaryOcc[s]);const pos=inner.length-.02;rt.soa.s[s]=pos;rt.soa.laneId[s]=inner.id;rt.soa.primaryOcc[s]=insertOccSorted(rt.pool,net,s,inner.id,pos,false);rt.soa.speed[s]=1;rt.soa.canOvertake[s]=0;const neighbor=inner.leftLaneId>=0?inner.leftLaneId:inner.rightLaneId;check(neighbor>=0,'fixture no adjacent lane');const blocker=allocateVehicleSlot(rt.soa,2);rt.soa.phase[blocker]=PHASE.DRIVING;rt.soa.laneId[blocker]=neighbor;rt.soa.s[blocker]=Math.min(pos,net.lanes[neighbor].length);rt.soa.primaryOcc[blocker]=insertOccSorted(rt.pool,net,blocker,neighbor,rt.soa.s[blocker],false);let result=null;rt.hooks.onVehicleArrived=i=>{if(i.agentId===1)result=i;};tick(rt,1);check(!result||result.laneId===p.entryLaneId&&Math.abs(result.s-p.entryS)<=.5,'FALSE ARRIVAL: lane '+result?.laneId+' expected '+p.entryLaneId+' at offset '+Math.abs((result?.s??0)-p.entryS).toFixed(2));return 'no false arrival from blocked inner lane';}],
 ['19 Parcels / roads / duplicate placement',()=>{
  let total=0;
  for(const kind of ['district','city','large']){
   const m=createMap(kind),curves=new Map();
   for(const e of m.edges){
    const a=m.nodes[e.startNodeId-1],b=m.nodes[e.endNodeId-1];
    curves.set(e.id,buildStraightCurve(a.x,a.y,b.x,b.y));
   }
   for(const l of m.lots){
    const err=validateFacilityFootprint(l,m.lots,m.edges,curves);
    check(!err,kind+' '+l.id+' '+err);total++;
   }
   const l=m.lots[0];check(!!validateFacilityFootprint({...l},m.lots,m.edges,curves),'duplicate accepted');
   check(roadHits(l,{id:-1,roadType:'medium'},buildStraightCurve(l.x-10,l.y,l.x+10,l.y)),'road through building');
  }
  return total+' plots across three maps';
 }],
 ['20 Independent gates / bay paths',()=>{
  const m=createMap('district'),net=make('district').getNet();let n=0;
  for(const l of m.lots){
   const p=net.portals.get(l.id),bays=buildBays(l,net);
   check(p.entryLaneId>=0&&Math.abs(p.exitS-p.entryS)>.9,'gates '+l.id);
   check(bays.length===l.capacity&&parkingVisuals(l).length>0,'visuals');
   if(l.key==='home_starter')check(bays.length===6,'starter capacity');
   for(const b of bays){
    check(inside(l,b.x,b.y),'bay outside');
    for(const [path,lane,s,dist] of [[b.inbound,p.entryLaneId,p.entryS,0],[b.outbound,p.exitLaneId,p.exitS,b.outbound.length]]){
     const a={},q=evalCurve(net.lanes[lane].curve,s,{dx:1,dy:0});
     samplePath(path,dist,a);check(Math.hypot(a.x-q.x,a.y-q.y)<.001,'curb discontinuity');
    }n++;
   }
  }return n+' bays';
 }],
 ['21 Home → work → shop → same home',()=>{
  const m=createMap('district'),intel=createLiveIntelligence(),park=createLiveParking(intel),rt=createCoreRuntime([intel,park.plugin]);
  const group=['home_starter','office_small','shop_small'].map(key=>m.lots.find(l=>l.key===key));
  m.lots=group;edit(rt,mapOps(m));group.forEach(park.add);park.setCommute(true);
  let result,legs=[],secs=0;
  for(;secs<450;secs++){
   rt.handleMessage({type:'step',steps:30},msg=>rt.handleMessage({type:'returnBuffer',buffer:msg.buffer},()=>{}));
   result=park.snapshot({});check(!result.lost&&!result.evicted&&!result.accounting.invalidLots,'accounting');
   if(result.returned)break;
  }
  legs=result.events.filter(e=>e.type==='PARKED'&&e.agent===1).map(e=>e.portal);
  check(legs.join(',')===[group[1].id,group[2].id,group[0].id].join(','),'route '+legs);
  check(result.parked===4&&!result.arrivalWrong&&!result.arrivalOffset,'missing vehicle');
  return 'car #1 · '+legs.join(' → ')+' · '+(secs+1)+'s';
 }],
 ['22 District green, two parallel lanes',()=>{
  const r=greenWave('district',[0,1],true);
  check(r.entered[0]===r.entered[1],'slot-order bias');
  return parallel('district',[0,1],true);
 }],
 ['23 Four-lane green',()=>parallel('straight',[0,1,2,3],true)],
 ['24 Straight with separate turning lane',()=>parallel('split',[0,1])],
 ['25 Parallel turns, both directions',()=>parallel('left',[0,1])+' / '+parallel('right',[0,1,2,3])],
 ['26 Tight turns and U-turns',()=>exclusive('left',[2,3])+' / '+exclusive('uturn',[0,1])+' / '+parallel('uturn',[2,3])],
 ['27 Merge from four to two lanes',()=>exclusive('merge',[0,1])],
 ['28 Perpendicular crossings and bit removal',()=>{
   const rt=make('district'),n=rt.getNet(),j=n.junctions.find(j=>j.nodeId===5);
   const a=n.lanes[n.lanes[n.edgeGroups[10].lanes[0]].outgoingByTargetGroup.get(14)];
   const b=n.lanes[n.lanes[n.edgeGroups[6].lanes[0]].outgoingByTargetGroup.get(16)];
   check(a.junctionIdx===j.index&&b.junctionIdx===j.index,'fixture missing');
   for(const [first,second] of [[a,b],[b,a]]){
    const slot=allocateVehicleSlot(rt.soa,1);
    const occ=insertOccSorted(rt.pool,n,slot,first.id,0,false);
    check(hasJunctionConflict(n,second),'unprotected crossing');
    removeOcc(rt.pool,n,occ);check(!hasJunctionConflict(n,second),'stale reservation');
   }
   return 'both orders blocked until clear';
 }],
 ['29 Parking exit / braking-safe gap and fair yielding',()=>{
  const gap=1.13,car=(s,v=0,slot=1)=>({s,v,slot,gen:1,braking:4.8}),rearAt=a=>s=>a.filter(x=>x.s<s).sort((a,b)=>b.s-a.s)[0]||null;
  check(selectExitYield(rearAt([]),10,gap,false)?.pass.size===0,'empty lane refused');
  check(selectExitYield(rearAt([car(8,5)]),10,gap,false)===null,'unsafe braking');
  check(selectExitYield(rearAt([car(8.5)]),10,gap,false)?.pass.size===0,'stopped safe rear refused');
  const g=selectExitYield(rearAt([car(9,2,1),car(7.8,4,2),car(4,2,3)]),10,gap,true);
  check(g?.pass.has(1)&&g.pass.has(2)&&!g.pass.has(3),'committed road cars denied priority');
  check(!rearMergeSafe(car(8,4),10,gap)&&rearMergeSafe(car(6,2),10,gap),'dynamic rear gap');
  check(!selectExitYield(rearAt([]),1,gap,true),'invalid stop line');
  return 'moving rear, safe stop, fair follower, dynamic gap, lane start';
 }],
 ['30 Native district / multiple parking departures',()=>{
  const m=createMap('district'),intel=createLiveIntelligence(),park=createLiveParking(intel),rt=createCoreRuntime([intel,park.plugin]);
  const homes=m.lots.filter(l=>l.key==='home_starter').slice(0,3),office=m.lots.find(l=>l.key==='office_small');
  check(homes.length===3&&office,'native district fixture');m.lots=[...homes,office];edit(rt,mapOps(m));m.lots.forEach(park.add);
  let issued=0;for(const h of homes)issued+=park.dispatch(3,h.id,office.id);check(issued>=3,'no departures');
  const audit=makeAudit();let result;
  for(let sec=1;sec<=240;sec++){
   rt.handleMessage({type:'step',steps:30},msg=>rt.handleMessage({type:'returnBuffer',buffer:msg.buffer},()=>{}));
   result=park.snapshot({});const a=audit(rt,sec);
   check(!a.links&&!a.gap&&!a.overlaps,'road occupancy at '+sec+'s');
   check(!result.lost&&!result.evicted&&!result.accounting.invalidLots,'parking accounting at '+sec+'s');
   if(result.arrived===issued)break;
  }
  check(result.arrived===issued,'parking trips incomplete: '+result.arrived+'/'+issued);
  return issued+' native parking trips completed';
 }],
 ['31 Vehicle paint / source bay → road → destination → road',()=>{
  const m=createMap('district'),intel=createLiveIntelligence(),park=createLiveParking(intel),rt=createCoreRuntime([intel,park.plugin]);
  const home=m.lots.find(l=>l.key==='home_starter'),office=m.lots.find(l=>l.key==='office_small');m.lots=[home,office];edit(rt,mapOps(m));m.lots.forEach(park.add);
  const expected=park.lots.get(home.id).bayColors[0];check(expected!==0,'initial paint missing');
  check(park.dispatch(1,home.id,office.id)===1,'dispatch');let moving=false,driving=false,arrival=false;
  const verify=(agent)=>{for(const v of park.moving())if(v.agent===agent){check(v.colorRGBA===expected,'lot paint changed');moving=true;}
   for(let i=0;i<rt.soa.highWater;i++)if(rt.soa.active[i]&&rt.soa.agentId[i]===agent){check(rt.soa.colorRGBA[i]===expected,'road paint changed');driving=true;}};
  const step=()=>rt.handleMessage({type:'step',steps:1},msg=>{const u32=new Uint32Array(msg.buffer);for(let i=0;i<msg.count;i++)check(u32[i*6+5]===expected,'render buffer paint changed');rt.handleMessage({type:'returnBuffer',buffer:msg.buffer},()=>{});});
  for(let i=0;i<15000;i++){step();verify(1);if(park.snapshot({}).arrived===1){arrival=true;break;}}
  check(moving&&driving&&arrival,'incomplete first trip');const f=park.lots.get(office.id),b=f.bayState.indexOf(2);check(b>=0&&f.bayColors[b]===expected,'destination bay paint changed');
  check(park.dispatch(1,office.id,home.id)===1,'return dispatch');moving=false;driving=false;for(let i=0;i<15000;i++){step();verify(2);if(park.snapshot({}).arrived===2)break;}
  check(moving&&driving&&park.snapshot({}).arrived===2,'incomplete return');return 'one paint across parking, road, destination and return';
 }],
 ['32 Parking delta transport / no stale bay states',()=>{
  const m=createMap('district'),intel=createLiveIntelligence(),park=createLiveParking(intel),rt=createCoreRuntime([intel,park.plugin]);
  const h=m.lots.find(l=>l.key==='home_starter'),o=m.lots.find(l=>l.key==='office_small');m.lots=[h,o];edit(rt,mapOps(m));m.lots.forEach(park.add);
  const cache=new Map(),client=new Map();let sent=0,full=0;
  function compare(){const a=park.snapshot({},cache),b=park.snapshot({});for(const id of a.removedLots)client.delete(id);for(const x of a.lots)client.set(x.id,x);check(client.size===b.lots.length,'delta size');for(const x of b.lots)check(JSON.stringify(client.get(x.id))===JSON.stringify(x),'stale lot '+x.id);sent+=a.lots.length;full+=b.lots.length;}
  compare();check(park.snapshot({},cache).lots.length===0,'unchanged lots resent');check(park.dispatch(1,h.id,o.id)===1,'dispatch');
  for(let sec=0;sec<360;sec++){rt.handleMessage({type:'step',steps:30},msg=>rt.handleMessage({type:'returnBuffer',buffer:msg.buffer},()=>{}));compare();if(park.snapshot({}).arrived)break;}
  check(park.snapshot({}).arrived===1,'arrival missing');park.remove(o.id);compare();check(!client.has(o.id),'stale removed lot');check(sent<full,'no reduction');return sent+' changed records vs '+full+' full records';
 }],
 ['33 Save / parked colors round trip',()=>{
  const m=createMap('district'),intel=createLiveIntelligence(),park=createLiveParking(intel),rt=createCoreRuntime([intel,park.plugin]);
  const h=m.lots.find(l=>l.key==='home_starter');h.parked=2;h.parkedColors=[0x408cc7ff,0xe56447ff];m.lots=[h];edit(rt,mapOps(m));park.add(h);
  const v=park.snapshot({}).lots[0];check(v.colors[0]===h.parkedColors[0]&&v.colors[1]===h.parkedColors[1],'paint restore');check(v.parked===2,'parked count');return 'legacy map compatible, two colors restored';
 }],
 ['34 Balanced 12×12 stress city / 10,000 starting cars',()=>{
  const m=createMap('large'),counts={small:0,medium:0,large:0};for(const e of m.edges)counts[e.roadType]++;
  check(m.nodes.length===144&&m.edges.length===264,'grid');check(Object.values(counts).every(n=>n===88),'width balance');
  check(m.lots.reduce((n,l)=>n+l.parked,0)===10000,'starting fleet');
  check(m.lots.filter(l=>CATALOG[l.key].kind!=='home').reduce((n,l)=>n+l.capacity,0)>=10000,'destination capacity');
  const rt=createCoreRuntime();edit(rt,mapOps(m));const net=rt.getNet();check(m.lots.every(l=>{const p=net.portals.get(l.id);return p&&p.entryLaneId>=0&&p.exitLaneId>=0;}),'disconnected building');
  return '144 nodes · 88/88/88 roads · 10,000 parked · '+m.lots.length+' connected lots';
 }],
 ['35 3D camera / ground picking and orbit anchor',()=>{
  let cases=0;for(const yaw of [-Math.PI,-2,-.3,0,.8,Math.PI/2,Math.PI])for(const tilt of [.3,.58,1])for(const scale of [.15,4,60]){
   const p=projectGround(123,-85,230,180,scale,tilt,yaw),q=unprojectGround(p.x,p.y,230,180,scale,tilt,yaw);check(Math.hypot(q.x-123,q.y+85)<1e-8,'ground inverse');
   const n=anchoredCamera(p.x,p.y,230,180,scale,tilt,yaw,scale*1.1,.48,yaw+.9),r=projectGround(123,-85,n.ox,n.oy,scale*1.1,.48,yaw+.9);check(Math.hypot(r.x-p.x,r.y-p.y)<1e-8,'orbit anchor');cases++;
  }
  check(Math.abs(angleDelta(-Math.PI+.1,Math.PI-.1)-.2)<1e-8,'angle wrap');check(clampTilt(0)===.3&&clampTilt(2)===1,'pitch clamp');return cases+' inverse/anchor cases and angle wrap';
 }],
 ['36 SM CITY perspective / ray picking, orbit and ground coverage',()=>{
  let cases=0;for(const yaw of [-2,0,CITY_YAW,Math.PI/2,2.9])for(const tilt of [MIN_CITY_TILT,CITY_TILT,MAX_CITY_TILT])for(const scale of [.25,4,25])for(const [w,h] of [[390,600],[900,380]]){
   const ox=170,oy=150,rect=perspectiveSource(w,h,tilt);
   for(const [x,y] of [[0,0],[w,h],[w,0],[0,h],[w*.2,h*.7],[w/2,h/2]]){
    const p=perspectiveUnproject(x,y,w,h,ox,oy,scale,tilt,yaw),q=perspectiveProject(p.x,p.y,0,w,h,ox,oy,scale,tilt,yaw);
    check(q.depth>0&&Math.hypot(x-q.x,y-q.y)<1e-7,'perspective inverse');
    const flat=projectGround(p.x,p.y,ox,oy,scale,tilt,yaw);check(flat.x>=rect.x&&flat.y>=rect.y&&flat.x<=rect.x+rect.w&&flat.y<=rect.y+rect.h,'ground coverage');
    const n=perspectiveOrigin(p.x,p.y,x,y,w,h,scale*1.1,CITY_TILT,yaw+.3),v=perspectiveProject(p.x,p.y,0,w,h,n.ox,n.oy,scale*1.1,CITY_TILT,yaw+.3);
    check(Math.hypot(x-v.x,y-v.y)<1e-7,'perspective anchor');cases++;
   }
  }
  check(Math.abs(focalLength(600)-600/(2*Math.tan(17.5*Math.PI/180)))<1e-8,'FOV mismatch');return cases+' inverse/coverage/anchor cases, FOV 35°';
 }],
 ['37 Focused lab fields / physical buildings and scripted routes',()=>{
  let count=0;for(const kind of ['flow2','flow4','flow8','lanechange','parking-real']){
   const m=createMap(kind),intel=createLiveIntelligence(),park=createLiveParking(intel),rt=createCoreRuntime([intel,park.plugin]);edit(rt,mapOps(m));m.lots.forEach(park.add);
   const net=rt.getNet();check(m.lots.every(l=>l.key&&net.portals.get(l.id)?.entryLaneId>=0&&net.portals.get(l.id)?.exitLaneId>=0),kind+' disconnected lot');
   for(const [a,b,n] of m.labCase.trips){check(findEdgeGroupRoute(net,net.portals.get(a).exitGroupId,net.portals.get(b).entryGroupId),kind+' missing route');check(park.dispatch(n,a,b)===n,kind+' rejected trip');count+=n;}
  }return '5 fields · '+count+' accepted trips';
 }]
];
export function runTests(report){for(const [name,fn] of tests){const start=performance.now();try{report({name,pass:true,detail:fn(),ms:performance.now()-start});}catch(e){report({name,pass:false,detail:e.message,ms:performance.now()-start});}}}
