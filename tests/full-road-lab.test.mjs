import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planLabRoad,planLabCurve} from '../play/roads.js';
import {newLedger,quote} from '../play/city-rules.js';
test('lab rules accept diagonal roads without changing normal rules',()=>{
 const map=starterCity(),a={x:195,y:55},b={x:205,y:65},road={a,b,type:'small',length:Math.hypot(10,10)};
 assert.ok(quote({road},newLedger(map)).error);
 assert.equal(quote({road},newLedger({...map,roadLab:true})).cost,0);
});
test('free angle edit preserves original map and connects starter endpoint',()=>{
 const map=starterCity(),result=planLabRoad(map,{x:195,y:55},{x:205,y:65},'small');
 assert.equal(result.error,undefined);assert.equal(map.edges.length,1);
 assert.ok(result.map.edges.some(e=>e.startNodeId===2||e.endNodeId===2));
});

test('curved road uses one native Bezier edge',()=>{
 const map={...starterCity(),roadLab:true};
 const result=planLabCurve(map,{x:195,y:55},{x:195,y:95},'small',.3);
 assert.equal(result.error,undefined);
 assert.equal(result.map.edges.length,2);
 assert.ok(result.map.edges.some(e=>e.controlPoints));
 const finalIds=new Set(result.map.edges.map(e=>e.id));
 assert.ok(result.ops.filter(o=>o.op==='addEdge').every(o=>finalIds.has(o.id)));
 assert.equal(map.edges.length,1);
});

test('native curve is accepted by the traffic network and has a curved footprint',async()=>{
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork}=await import('../core/road-network.js');
 const {roadFootprints}=await import('../play/grid.js');
 const result=planLabCurve({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:95},'small',.3);
 assert.equal(result.error,undefined);
 const net=createRoadNetwork();
 for(const n of result.map.nodes)addNode(net,n.x,n.y,0,null,n.id);
 for(const e of result.map.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints??null,e.id);
 rebuildNetwork(net);
 assert.ok(net.edgeGroups.length>=4);
 const edge=result.map.edges.find(e=>e.controlPoints);
 assert.ok(roadFootprints(result.map).find(f=>f.edgeId===edge.id).points.length>4);
});
test('diagonal street supports rotated home with two curb gates',async()=>{
 const {planBuilding}=await import('../play/buildings.js');
 const r=planLabRoad({...starterCity(),roadLab:true},{x:195,y:55},{x:225,y:85},'small');
 assert.equal(r.error,undefined);
 const b=planBuilding(r.map,'home_starter',{x:213,y:67});
 assert.equal(b.error,undefined);
 assert.ok(Math.abs(Math.sin(2*b.lot.angle))>.5);
 assert.ok(b.lot.curbExit-b.lot.curbEntry>=1-1e-7);
});

test('straight crossing splits native curve into two cubic edges',()=>{
 const r=planLabCurve({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:95},'small',.3);
 assert.equal(r.error,undefined);
 const q=planLabRoad(r.map,{x:175,y:75},{x:210,y:75},'small');
 assert.equal(q.error,undefined);
 assert.equal(q.map.edges.filter(e=>e.controlPoints).length,2);
 assert.ok(q.map.nodes.some(n=>q.map.edges.filter(e=>e.startNodeId===n.id||e.endNodeId===n.id).length===4));
});

test('curved roadside home binds both driveway gates to a real traffic lane',async()=>{
 const {planBuilding}=await import('../play/buildings.js');
 const {createRoadNetwork,addNode,addEdge,addBuildingPortal,rebuildNetwork}=await import('../core/road-network.js');
 const r=planLabCurve({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:95},'small',.3);
 assert.equal(r.error,undefined);
 const b=planBuilding(r.map,'home_starter',{x:185,y:75});
 assert.equal(b.error,undefined);
 assert.ok(b.lot.labGates);
 const net=createRoadNetwork();
 for(const n of r.map.nodes)addNode(net,n.x,n.y,0,null,n.id);
 for(const e of r.map.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints??null,e.id);
 const p=b.op;addBuildingPortal(net,p.buildingId,p.x,p.y,0,p.id,p.access);
 rebuildNetwork(net);
 const portal=net.portals.get(p.id);
 assert.ok(portal.entryLaneId>=0);
 assert.equal(portal.entryLaneId,portal.exitLaneId);
 assert.ok(Math.abs(portal.entryS-portal.exitS)>=.9);
});

test('live traffic dispatches along a curved road and survives snapshot round trip',async()=>{
 const {planBuilding,lotPortal}=await import('../play/buildings.js');
 const {createCoreRuntime}=await import('../core/worker-runtime.js');
 const {createLiveIntelligence}=await import('../core/live-intelligence.js');
 const {createLiveParking}=await import('../core/live-parking.js');
 const {mapOps}=await import('../render/scenarios.js');
 const {packCity,unpackCity}=await import('../play/cloud-codec.js');
 const road=planLabCurve({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:115},'small',.3);
 assert.ok(road.map,road.error);
 const home=planBuilding(road.map,'home_starter',{x:181,y:80});
 assert.ok(home.map,home.error);
 const shop=planBuilding(home.map,'shop_starter',{x:181,y:100});
 assert.ok(shop.map,shop.error);
 const map=shop.map,intel=createLiveIntelligence(),parking=createLiveParking(intel),r=createCoreRuntime([intel,parking.plugin]);
 r.handleMessage({type:'editBatch',ops:[...mapOps({...map,lots:[]}),...map.lots.map(lotPortal)]},()=>{});
 parking.setCommute(false,true);for(const l of map.lots)parking.add(l);
 assert.ok(parking.dispatch(1,home.lot.id,shop.lot.id)>0);
 r.handleMessage({type:'step',steps:120,simDt:1/30},m=>{if(m.type==='frame')r.handleMessage({type:'returnBuffer',buffer:m.buffer},()=>{});});
 assert.ok(r.soa.activeCount>0);
 const saved=await unpackCity(await packCity({map,traffic:r.captureTraffic(),parking:parking.capture(),intelligence:intel.capture(),management:newLedger(map)}));
 assert.deepEqual(saved.map,map);
 assert.equal(saved.management.roadLab,true);
 const i2=createLiveIntelligence(),p2=createLiveParking(i2),r2=createCoreRuntime([i2,p2.plugin]);
 r2.restoreTraffic(saved.traffic);i2.restore(saved.intelligence);p2.restore(saved.parking);
 assert.equal(r2.soa.activeCount,r.soa.activeCount);
 assert.ok(r2.getNet().edges.get(map.edges.find(e=>e.controlPoints).id));
});

test('curved road demolition selects actual pavement, protects bridge and removes attached portals atomically',async()=>{
 const {planBuilding}=await import('../play/buildings.js');
 const {demolitionTarget,planDemolition}=await import('../play/demolition.js');
 const {edgeCurve}=await import('../play/roads.js');
 const {evalCurve}=await import('../core/math-curves.js');
 const r=planLabCurve({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:95},'small',.3);
 assert.ok(r.map,r.error);
 const b=planBuilding(r.map,'home_starter',{x:185,y:75});assert.ok(b.map,b.error);
 const e=b.map.edges.find(e=>e.controlPoints),nodes=new Map(b.map.nodes.map(n=>[n.id,n]));
 const c=edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId)),p=evalCurve(c,c.length/2,{});
 assert.equal(demolitionTarget(b.map,p).edge.id,e.id);
 assert.ok(planDemolition(b.map,{x:195,y:0}).error);
 const d=planDemolition(b.map,p);
 assert.ok(d.map,d.error);assert.equal(d.map.lots.length,0);
 assert.equal(d.map.edges.length,1);assert.ok(d.removed.has(b.lot.id));
 assert.ok(d.ops.some(o=>o.op==='removePortal'&&o.portalId===b.lot.id));
 assert.equal(b.map.lots.length,1);
});

test('production save validator refuses lab-only markers even on an orthogonal starter map',async()=>{
 const {validateCitySave}=await import('../play/local-save.js');
 const map=starterCity(),v={version:1,seconds:0,speed:1,map,camera:{center:{x:195,y:55},scale:1,yaw:0,tilt:.7}};
 assert.equal(validateCitySave(v),true);
 assert.equal(validateCitySave({...v,map:{...map,roadLab:true}}),false);
 assert.equal(validateCitySave({...v,management:{roadLab:true}}),false);
 assert.equal(validateCitySave({...v,map:{...map,edges:map.edges.map(e=>({...e,controlPoints:{c1x:195,c1y:0,c2x:195,c2y:30}}))}}),false);
});

test('small side street joins a large avenue at a single three-arm node',async()=>{
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork}=await import('../core/road-network.js');
 const r=planLabRoad({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:115},'large');
 assert.ok(r.map,r.error);
 const q=planLabRoad(r.map,{x:195,y:85},{x:210,y:85},'small');
 assert.ok(q.map,q.error);
 const center=q.map.nodes.find(n=>Math.hypot(n.x-195,n.y-85)<1e-6);
 assert.ok(center);
 const arms=q.map.edges.filter(e=>e.startNodeId===center.id||e.endNodeId===center.id);
 assert.equal(arms.length,3);
 assert.equal(arms.filter(e=>e.roadType==='large').length,2);
 const net=createRoadNetwork();
 for(const n of q.map.nodes)addNode(net,n.x,n.y,0,null,n.id);
 for(const e of q.map.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints??null,e.id);
 rebuildNetwork(net);
 assert.ok(net.junctions.some(j=>j.nodeId===center.id&&j.connectors.length>0));
});
test('sub-minimum connector is rejected without changing the existing road graph',()=>{
 const map={...starterCity(),roadLab:true},before=structuredClone(map);
 const r=planLabRoad(map,{x:195,y:55},{x:197,y:55},'small');
 assert.ok(r.error);assert.deepEqual(map,before);
});

test('free road snapping prefers the existing wide junction over a nearby arm',async()=>{
 const {snapLabRoad}=await import('../play/roads.js');
 const map={nodes:[{id:1,x:0,y:0},{id:2,x:20,y:0},{id:3,x:20,y:20},{id:4,x:40,y:0}],edges:[
 {id:1,startNodeId:1,endNodeId:2,roadType:'large'},
 {id:2,startNodeId:2,endNodeId:3,roadType:'small'},
 {id:3,startNodeId:2,endNodeId:4,roadType:'large'}],lots:[],roadLab:true};
 assert.equal(snapLabRoad(map,{x:21.2,y:1.2}).id,2);
 assert.deepEqual(snapLabRoad(map,{x:30,y:1}),{x:30,y:0});
});
test('free road snapping selects the nearer terminal on a short wide road',async()=>{
 const {snapLabRoad}=await import('../play/roads.js');
 const map={nodes:[{id:1,x:0,y:0},{id:2,x:3,y:0}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:'large'}],lots:[],roadLab:true};
 assert.equal(snapLabRoad(map,{x:1.8,y:0}).id,2);
});

test('lab free placement retains fractional coordinates instead of integer grid snapping',async()=>{
 const {snapLabRoad}=await import('../play/roads.js');
 const p=snapLabRoad({...starterCity(),roadLab:true},{x:207.375,y:65.625});
 assert.deepEqual(p,{x:207.375,y:65.625});
 const result=planLabRoad({...starterCity(),roadLab:true},{x:195,y:55},p,'small');
 assert.ok(result.map,result.error);
 assert.ok(result.map.nodes.some(n=>n.x===p.x&&n.y===p.y));
});
test('curve preview controls match built road and ledger uses arc length',async()=>{
 const {labCurveControls,edgeCurve}=await import('../play/roads.js');
 const {roadInfo}=await import('../play/city-rules.js');
 const a={x:195,y:55},b={x:220,y:80},bend=.3;
 const r=planLabCurve({...starterCity(),roadLab:true},a,b,'small',bend);
 assert.ok(r.map,r.error);
 const e=r.map.edges.find(e=>e.controlPoints);
 assert.ok(e);
 const cp=labCurveControls(a,b,bend);
 for(const k of Object.keys(cp))assert.ok(Math.abs(cp[k]-e.controlPoints[k])<1e-8);
 const c=edgeCurve(e,a,b);
 assert.ok(c.length>Math.hypot(b.x-a.x,b.y-a.y));
 assert.ok(Math.abs(roadInfo(r.map).length-c.length)<1e-6);
});

test('oblique junction art and signal positions use finite actual road tangents',async()=>{
 const {junctionArt,signalSites}=await import('../render/road-art.js');
 const {edgeCurve}=await import('../play/roads.js');
 const map={roadLab:true,roadStyle:'smcity',nodes:[{id:1,x:0,y:0},{id:2,x:20,y:0},{id:3,x:40,y:0},{id:4,x:32,y:18}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:'large'},{id:2,startNodeId:2,endNodeId:3,roadType:'large'},{id:3,startNodeId:2,endNodeId:4,roadType:'small'}],lots:[]};
 const nodes=new Map(map.nodes.map(n=>[n.id,n])),curves=new Map(map.edges.map(e=>[e.id,edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId))]));
 const art=junctionArt(map,curves),layout=art.layouts.get(2);
 assert.equal(layout.ports.length,3);
 assert.ok(layout.oblique&&!layout.orthogonal);
 assert.ok(layout.ports.find(p=>p.edge.id===3).extent>2);
 assert.ok(layout.curb.length>6);
 for(const poly of [layout.asphalt,layout.curb]){assert.ok(poly.length>=3);assert.ok(poly.flat().every(Number.isFinite));}
 const sites=signalSites(map,curves,art).get(2);
 assert.equal(sites.length,3);assert.ok(sites.every(p=>[p.x,p.y,p.dx,p.dy].every(Number.isFinite)));
});

test('one-way lab road retains drag direction across successive extensions',async()=>{
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork}=await import('../core/road-network.js');
 const a=planLabRoad({...starterCity(),roadLab:true},{x:195,y:55},{x:215,y:55},'oneway');
 assert.ok(a.map,a.error);
 const b=planLabRoad(a.map,{x:215,y:55},{x:235,y:55},'oneway');
 assert.ok(b.map,b.error);
 const nodes=new Map(b.map.nodes.map(n=>[n.id,n])),edges=b.map.edges.filter(e=>e.roadType==='oneway');
 assert.equal(edges.length,2);
 assert.ok(edges.every(e=>nodes.get(e.endNodeId).x>nodes.get(e.startNodeId).x));
 const net=createRoadNetwork();
 for(const n of b.map.nodes)addNode(net,n.x,n.y,0,null,n.id);
 for(const e of b.map.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints??null,e.id);
 rebuildNetwork(net);
 for(const e of edges){const live=net.edges.get(e.id);assert.ok(live.forwardGroupId>=0);assert.equal(live.backwardGroupId,-1);}
});
test('one-way frontage refuses the curb without a traffic lane',async()=>{
 const {homeAccess,frontageRuns}=await import('../play/home-frontage.js');
 const e={id:1,startNodeId:1,endNodeId:2,roadType:'oneway'},nodes=new Map([[1,{id:1,x:0,y:0}],[2,{id:2,x:30,y:0}]]),run=frontageRuns([e],nodes).get(1),t={plotWidth:4,plotHeight:4,frontageEntranceU:1,frontageExitU:3};
 assert.ok(homeAccess({x:15,y:-3,angle:0},t,e,nodes,run,()=>0));
 assert.equal(homeAccess({x:15,y:3,angle:Math.PI},t,e,nodes,run,()=>0),null);
});

test('roundabout creates an atomic clockwise ring with real forward-only lanes',async()=>{
 const {planLabRoundabout}=await import('../play/roads.js');
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork}=await import('../core/road-network.js');
 const map={...starterCity(),roadLab:true},center={x:220,y:85},rim={x:230,y:85};
 const result=planLabRoundabout(map,center,rim);
 assert.ok(result.map,result.error);assert.equal(map.edges.length,1);
 const ring=result.map.edges.filter(e=>e.roadType==='oneway');assert.equal(ring.length,4);
 assert.ok(Math.abs(result.addedLength-2*Math.PI*10)<.1);
 const nodes=new Map(result.map.nodes.map(n=>[n.id,n]));
 for(const e of ring){const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);assert.ok((a.x-center.x)*(b.y-center.y)-(a.y-center.y)*(b.x-center.x)>0);assert.ok(ring.some(f=>f.startNodeId===e.endNodeId));}
 const net=createRoadNetwork();
 for(const n of result.map.nodes)addNode(net,n.x,n.y,0,null,n.id);
 for(const e of result.map.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints??null,e.id);
 rebuildNetwork(net);
 for(const e of ring){assert.ok(net.edges.get(e.id).forwardGroupId>=0);assert.equal(net.edges.get(e.id).backwardGroupId,-1);}
 const approach=planLabRoad(result.map,{x:230,y:85},{x:245,y:85},'small');
 assert.ok(approach.map,approach.error);
});
test('roundabout rejects small radius and overlap without modifying existing city',async()=>{
 const {planLabRoundabout}=await import('../play/roads.js');
 const map={...starterCity(),roadLab:true},before=JSON.stringify(map);
 assert.ok(planLabRoundabout(map,{x:220,y:85},{x:222,y:85}).error);
 assert.ok(planLabRoundabout(map,{x:195,y:45},{x:205,y:45}).error);
 assert.equal(JSON.stringify(map),before);
});

test('elevated and underground crossings retain independent graph nodes and lanes',async()=>{
 const {planLabElevatedRoad}=await import('../play/roads.js');
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork}=await import('../core/road-network.js');
 const ground=planLabRoad({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:115},'large');
 assert.ok(ground.map,ground.error);
 const bridge=planLabElevatedRoad(ground.map,{x:180,y:85},{x:210,y:85},'small',1);
 assert.ok(bridge.map,bridge.error);
 const tunnel=planLabElevatedRoad(bridge.map,{x:180,y:85},{x:210,y:85},'small',-1);
 assert.ok(tunnel.map,tunnel.error);
 assert.equal(tunnel.map.edges.length,ground.map.edges.length+2);
 assert.equal(tunnel.map.nodes.filter(n=>n.x===180&&n.y===85).length,2);
 const net=createRoadNetwork();
 for(const n of tunnel.map.nodes)addNode(net,n.x,n.y,n.elevation||0,null,n.id);
 for(const e of tunnel.map.edges)addEdge(net,e.startNodeId,e.endNodeId,e.roadType,e.controlPoints??null,e.id);
 rebuildNetwork(net);
 assert.ok(!net.junctions.some(j=>j.x===195&&j.y===85));
 const raised=[...net.edges.values()].filter(e=>e.elevation!==0);
 assert.deepEqual(raised.map(e=>e.elevation).sort((a,b)=>a-b),[-5,5]);
});
test('elevation planner rejects excessive ramp grade and preserves ramp endpoints',async()=>{
 const {planLabElevatedRoad}=await import('../play/roads.js');
 const map={...starterCity(),roadLab:true};
 assert.ok(planLabElevatedRoad(map,{x:220,y:85},{x:225,y:85},'small',0,1).error);
 const ramp=planLabElevatedRoad(map,{x:220,y:85},{x:240,y:85},'small',0,1);
 assert.ok(ramp.map,ramp.error);
 assert.ok(ramp.map.nodes.some(n=>n.x===240&&n.elevation===5));
 const deck=planLabElevatedRoad(ramp.map,{x:240,y:85},{x:260,y:85},'small',1);
 assert.ok(deck.map,deck.error);
 assert.equal(deck.map.edges.length,3);
});

test('lab rejects overlapping acute junction arms but accepts perpendicular approaches',()=>{
 const base=planLabRoad({...starterCity(),roadLab:true},{x:195,y:55},{x:195,y:115},'large');
 assert.ok(base.map,base.error);
 const before=JSON.stringify(base.map);
 const acute=planLabRoad(base.map,{x:195,y:85},{x:201,y:110},'small');
 assert.match(acute.error,/มุมทางแยกแคบ|ถนนซ้อน/);
 assert.equal(JSON.stringify(base.map),before);
 const right=planLabRoad(base.map,{x:195,y:85},{x:215,y:85},'small');
 assert.ok(right.map,right.error);
});
test('lab rejects nonfinite coordinates and excessive drag before sampling',()=>{
 const map={...starterCity(),roadLab:true};
 assert.ok(planLabRoad(map,{x:195,y:55},{x:Infinity,y:80},'small').error);
 assert.match(planLabRoad(map,{x:195,y:55},{x:195,y:355},'small').error,/240/);
});
test('lab rejects same-level duplicate pavement but permits separated decks',async()=>{
 const {planLabElevatedRoad}=await import('../play/roads.js');
 const a={x:220,y:85},b={x:250,y:85},map={...starterCity(),roadLab:true};
 const ground=planLabRoad(map,a,b,'small');assert.ok(ground.map,ground.error);
 assert.ok(planLabRoad(ground.map,a,b,'small').error);
 const deck=planLabElevatedRoad(ground.map,a,b,'small',1);assert.ok(deck.map,deck.error);
 assert.ok(planLabElevatedRoad(deck.map,a,b,'small',1).error);
});

test('ground building access never binds to an elevated deck, tunnel or ramp',async()=>{
 const {homeAccess,frontageRuns}=await import('../play/home-frontage.js');
 const edge={id:1,startNodeId:1,endNodeId:2,roadType:'small'},lot={x:15,y:-3,angle:0},t={plotWidth:4,plotHeight:4,frontageEntranceU:1,frontageExitU:3};
 for(const [z1,z2] of [[5,5],[-5,-5],[0,5],[-5,0]]){
  const nodes=new Map([[1,{id:1,x:0,y:0,elevation:z1}],[2,{id:2,x:30,y:0,elevation:z2}]]);
  assert.equal(frontageRuns([edge],nodes).has(1),false);
  assert.equal(homeAccess(lot,t,edge,nodes,{axis:'x',lo:0,hi:30,start:0,end:30},()=>0),null);
 }
 const nodes=new Map([[1,{id:1,x:0,y:0}],[2,{id:2,x:30,y:0}]]);
 assert.ok(homeAccess(lot,t,edge,nodes,frontageRuns([edge],nodes).get(1),()=>0));
});

test('stacked roads snap and select only at the requested elevation',async()=>{
 const {snapLabRoad,roadAt,planLabElevatedRoad}=await import('../play/roads.js');
 const a={x:220,y:85},b={x:250,y:85},p={x:235,y:85.1};
 const ground=planLabRoad({...starterCity(),roadLab:true},a,b,'small');
 assert.ok(ground.map,ground.error);
 const deck=planLabElevatedRoad(ground.map,a,b,'small',1);
 assert.ok(deck.map,deck.error);
 const tunnel=planLabElevatedRoad(deck.map,a,b,'small',-1);
 assert.ok(tunnel.map,tunnel.error);
 const nodes=new Map(tunnel.map.nodes.map(n=>[n.id,n]));
 for(const z of [-5,0,5]){
  const q=snapLabRoad(tunnel.map,p,z),edge=roadAt(tunnel.map,p,.2,z);
  assert.equal(q.y,85);assert.equal(q.elevation||0,z);
  assert.ok(edge);assert.equal(nodes.get(edge.startNodeId).elevation||0,z);
 }
 assert.equal(roadAt(tunnel.map,p,.2,10),null);
});

test('opposite one-way directions cannot share a continuous building frontage',async()=>{
 const {frontageRuns}=await import('../play/home-frontage.js');
 const nodes=new Map([[1,{id:1,x:0,y:0}],[2,{id:2,x:10,y:0}],[3,{id:3,x:20,y:0}]]);
 const a={id:1,startNodeId:1,endNodeId:2,roadType:'oneway'},b={id:2,startNodeId:3,endNodeId:2,roadType:'oneway'};
 const runs=frontageRuns([a,b],nodes);
 assert.equal(runs.get(1).end,10);assert.equal(runs.get(2).start,10);
 const same=frontageRuns([a,{...b,startNodeId:2,endNodeId:3}],nodes);
 assert.equal(same.get(1).end,20);
});

test('curved elevated road preserves native cubic and correct grade scale',async()=>{
 const {planLabElevatedRoad}=await import('../play/roads.js');
 const map={...starterCity(),roadLab:true};
 const a={x:220,y:85},b={x:250,y:85};
 const deck=planLabElevatedRoad(map,a,b,'small',1,1,8,.3);
 assert.ok(deck.map,deck.error);
 const nodes=new Map(deck.map.nodes.map(n=>[n.id,n]));
 assert.ok(deck.map.edges.some(e=>e.controlPoints&&nodes.get(e.startNodeId).elevation===5&&nodes.get(e.endNodeId).elevation===5));
 const ramp=planLabElevatedRoad(map,a,b,'small',0,1,8,.3);
 assert.ok(ramp.map,ramp.error);
 assert.ok(planLabElevatedRoad(map,a,{x:225,y:85},'small',0,1).error);
});
test('elevated demolition selection ignores ground buildings beneath deck',async()=>{
 const {demolitionTarget}=await import('../play/demolition.js');
 const map={roadLab:true,lots:[{id:1,key:'home_starter',x:15,y:0,angle:0}],nodes:[{id:10,x:0,y:0,elevation:5},{id:11,x:30,y:0,elevation:5}],edges:[{id:1,startNodeId:10,endNodeId:11,roadType:'small'}]};
 assert.equal(demolitionTarget(map,{x:15,y:0}).lots[0].id,1);
 const target=demolitionTarget(map,{x:15,y:0,elevation:5});
 assert.equal(target.edge?.id,1);assert.equal(target.lots.length,0);
});

test('ramp lane elevation rises and falls with travel direction and connects continuously',async()=>{
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork,laneElevationAt}=await import('../core/road-network.js');
 const net=createRoadNetwork();
 addNode(net,0,0,0,null,1);addNode(net,30,0,5,null,2);addNode(net,60,0,5,null,3);
 addEdge(net,1,2,'small',null,1);addEdge(net,2,3,'small',null,2);rebuildNetwork(net);
 const ramp=net.edges.get(1),up=net.lanes[net.edgeGroups[ramp.forwardGroupId].lanes[0]],down=net.lanes[net.edgeGroups[ramp.backwardGroupId].lanes[0]];
 assert.ok(laneElevationAt(up,0)<laneElevationAt(up,up.length));
 assert.ok(laneElevationAt(down,0)>laneElevationAt(down,down.length));
 assert.ok(Math.abs(laneElevationAt(up,up.length/2)-laneElevationAt(down,down.length/2))<.001);
 for(const c of net.lanes.filter(l=>l.fromGroupId===up.groupId&&l.toGroupId===net.edges.get(2).forwardGroupId)){
  assert.equal(laneElevationAt(c,0),laneElevationAt(up,up.length));
  assert.equal(laneElevationAt(c,c.length),5);
 }
});

test('vehicle render buffer carries ramp height without changing its stride',async()=>{
 const {createRoadNetwork,addNode,addEdge,rebuildNetwork,laneElevationAt}=await import('../core/road-network.js');
 const {createVehiclesSoA,allocateVehicleSlot,PHASE,writeDualViewRenderBuffer,RENDER_STRIDE_BYTES}=await import('../core/traffic-kernel.js');
 const net=createRoadNetwork();addNode(net,0,0,0,null,1);addNode(net,30,0,5,null,2);
 addEdge(net,1,2,'small',null,1);rebuildNetwork(net);
 const lane=net.lanes[net.edgeGroups[net.edges.get(1).forwardGroupId].lanes[0]];
 const soa=createVehiclesSoA(4),i=allocateVehicleSlot(soa,1),buf=new ArrayBuffer(RENDER_STRIDE_BYTES*4);
 soa.phase[i]=PHASE.DRIVING;soa.laneId[i]=lane.id;
 for(const fraction of [0,.5,1]){
  soa.s[i]=lane.length*fraction;
  assert.equal(writeDualViewRenderBuffer(soa,net,buf),1);
  assert.ok(Math.abs(new Float32Array(buf)[3]-laneElevationAt(lane,soa.s[i])/8)<1e-6);
 }
 assert.equal(RENDER_STRIDE_BYTES,24);
});

test('height-aware road picking inverts camera projection at all seven levels',async()=>{
 const {perspectiveProject,perspectiveUnprojectHeight}=await import('../render/camera.js');
 for(const tilt of [.35,.65,.9])for(const yaw of [0,.7,2.1])for(let level=-3;level<=3;level++){
  const h=level*5/8,args=[1440,900,720,450,14,tilt,yaw];
  const p=perspectiveProject(12,-8,h,...args);
  const q=perspectiveUnprojectHeight(p.x,p.y,h,...args);
  assert.ok(Math.hypot(q.x-12,q.y+8)<1e-8);
 }
});

test('inner and outer lots clear the sampled curb and each apron follows the road',async()=>{
 const {planBuilding}=await import('../play/buildings.js');
 const {edgeCurve}=await import('../play/roads.js');
 const {curvedAprons}=await import('../render/road-art.js');
 const {parkingLayout}=await import('../render/parking-lot.js');
 const {CATALOG}=await import('../core/catalog.js');
 const {halfRoad}=await import('../core/plots.js');
 const {evalCurve,projectPointOnCurve}=await import('../core/math-curves.js');
 const a={x:195,y:55},b={x:195,y:95};
 for(const bend of [.3,-.3]){
  const {map}=planLabCurve({...starterCity(),roadLab:true},a,b,'small',bend);
  const edge=map.edges.find(e=>e.controlPoints),curve=edgeCurve(edge,a,b),r=halfRoad('small');
  for(const side of [-1,1])for(const key of ['home_starter','mall_small']){
   const x=195-20*bend+side*4;
   const {lot:l,error}=planBuilding(map,key,{x,y:75});
   assert.ok(l?.labGates,error);
   const t=CATALOG[key],{W,H,gates}=parkingLayout(t,l.frontageGap),c=Math.cos(l.angle),s=Math.sin(l.angle);
   for(let i=0;i<=500;i++){
    const p=evalCurve(curve,curve.length*i/500,{}),dx=p.x-l.x,dy=p.y-l.y;
    const d=Math.hypot(Math.max(0,Math.abs(dx*c+dy*s)-W/2),Math.max(0,Math.abs(dy*c-dx*s)-H/2));
    assert.ok(d>=r+.21,key+' '+d);
   }
   for(const apron of curvedAprons(l,W,H,gates,curve,r)){
    for(const [u,v] of apron.slice(1,-1)){
     const q=projectPointOnCurve(curve,l.x+(u-W/2)*c-(v-H/2)*s,l.y+(u-W/2)*s+(v-H/2)*c,512);
     assert.ok(Math.abs(q.dist-r+.045)<.003);
    }
   }
  }
 }
});
