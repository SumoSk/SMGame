import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planRoad,snap} from '../play/roads.js';
import {mapOps} from '../render/scenarios.js';
import {createCoreRuntime} from '../core/worker-runtime.js';

test('Phuket entrance remains continuous when a city street crosses it',()=>{
  const map=starterCity(),runtime=createCoreRuntime();
  const edit=ops=>runtime.handleMessage({type:'editBatch',ops},()=>{});
  edit(mapOps(map));
  const plan=planRoad(map,{x:180,y:43},{x:212,y:43});
  assert.ok(plan.map);
  edit(plan.ops);
  const net=runtime.getNet();
  const join=plan.map.nodes.find(n=>n.x===195 && n.y===43);
  assert.equal(net.nodes.get(join.id).edgeIds.size,4);
  assert.equal(net.edges.size,4);
  assert.equal(net.nodes.get(1).edgeIds.size,1);
  assert.equal(snap(plan.map,{x:195.2,y:43.1},1).id,join.id);
});
test('duplicate roads and offshore shortcuts leave the map intact',()=>{
  const map=starterCity(),before=structuredClone(map);
  assert.ok(planRoad(map,{x:195,y:30},{x:195,y:50}).error);
  assert.ok(planRoad(map,{x:195,y:55},{x:-195,y:55}).error);
  assert.deepEqual(map,before);
});

for (const [type,count] of [['small',2],['medium',4],['large',8]]) {
  test('road selection builds '+count+' lanes at the Phuket entrance',()=>{
    const map=starterCity(), runtime=createCoreRuntime();
    const edit=ops=>runtime.handleMessage({type:'editBatch',ops},()=>{});
    edit(mapOps(map));
    const plan=planRoad(map,map.nodes[1],{x:210,y:55},type);
    edit(plan.ops);
    const edge=plan.map.edges.at(-1);
    const groups=runtime.getNet().edgeGroups.filter(g=>g.edgeId===edge.id);
    assert.deepEqual(groups.map(g=>g.lanes.length),[count/2,count/2]);
    assert.equal(plan.map.edges[0].roadType,'large');
  });
}

test('grid-aligned road endpoints, junctions and future 3×3 plots use the same cells',async()=>{
  const {roadFootprints,plotTouchesRoad}=await import('../play/grid.js');
  const map=starterCity();
  const plan=planRoad(map,{x:179.6,y:42.8},{x:212.2,y:46.3},'medium');
  assert.ok(plan.map);
  assert.ok(plan.map.nodes.every(p=>Number.isInteger(p.x)&&Number.isInteger(p.y)));
  assert.ok(plan.map.nodes.some(p=>p.x===212&&p.y===43));
  assert.ok(plan.map.nodes.some(p=>p.x===195&&p.y===43));
  const occupied=roadFootprints(plan.map);
  assert.equal(plotTouchesRoad(200,44,3,3,occupied),true);
  assert.equal(plotTouchesRoad(200,45,3,3,occupied),false);
  assert.deepEqual(snap(map,{x:194.7,y:40.6},1),{x:195,y:41});
});


test('road demolition selects one segment, preserves the entrance and frees its grid cells',async()=>{
  const {roadAt,planRemoveRoad}=await import('../play/roads.js');
  const {roadFootprints,plotTouchesRoad}=await import('../play/grid.js');
  const initial=starterCity(),plan=planRoad(initial,{x:180,y:43},{x:212,y:43});
  assert.ok(plan.map);
  const target=roadAt(plan.map,{x:205,y:43},.1);
  assert.ok(target);assert.equal(roadAt(plan.map,{x:205,y:50},.1),null);
  const before=structuredClone(plan.map),removed=planRemoveRoad(plan.map,target.id);
  assert.ok(removed.map);assert.deepEqual(plan.map,before);
  assert.equal(removed.map.edges.length,plan.map.edges.length-1);
  assert.equal(plotTouchesRoad(205,42,1,1,roadFootprints(removed.map)),false);
  const entrance=plan.map.edges.find(e=>e.startNodeId===1||e.endNodeId===1);
  assert.ok(planRemoveRoad(plan.map,entrance.id).error);
  const runtime=createCoreRuntime(),edit=ops=>runtime.handleMessage({type:'editBatch',ops},()=>{});
  edit(mapOps(initial));edit(plan.ops);edit(removed.ops);
  assert.equal(runtime.getNet().edges.has(target.id),false);
  const rebuilt=planRoad(removed.map,{x:195,y:43},{x:212,y:43},'small');
  assert.ok(rebuilt.map);edit(rebuilt.ops);
  assert.equal(runtime.getNet().edges.size,plan.map.edges.length);
});


test('roadside zoning follows both sides, avoids overlap and disappears on demolition',async()=>{
  const {buildRoadZones}=await import('../play/zoning.js');
  const {onIsland,roadAt,planRemoveRoad}=await import('../play/roads.js');
  const {halfRoad}=await import('../core/plots.js');
  const plan=planRoad(starterCity(),{x:180,y:43},{x:212,y:43});
  assert.ok(plan.map);
  const result=buildRoadZones(plan.map,onIsland,halfRoad);
  const edge=roadAt(plan.map,{x:205,y:43});
  assert.ok(result.cells.some(c=>c.edgeId===edge.id&&c.side===1));
  assert.ok(result.cells.some(c=>c.edgeId===edge.id&&c.side===-1));
  assert.equal(new Set(result.cells.map(c=>c.x+':'+c.y)).size,result.cells.length);
  assert.ok(result.cells.every(c=>c.row<4&&onIsland(c)));
  const removed=planRemoveRoad(plan.map,edge.id);
  assert.ok(removed.map);
  assert.ok(!buildRoadZones(removed.map,onIsland,halfRoad).cells.some(c=>c.edgeId===edge.id));
  assert.deepEqual(buildRoadZones({...plan.map,edges:[]},onIsland,halfRoad).cells,[]);
});


test('three and four arm construction enables default traffic lights',()=>{
 const runtime=createCoreRuntime(),edit=ops=>runtime.handleMessage({type:'editBatch',ops},()=>{});
 const base=starterCity();edit(mapOps(base));
 const t=planRoad(base,{x:195,y:43},{x:212,y:43});assert.ok(t.map);edit(t.ops);
 const n=t.map.nodes.find(n=>n.x===195&&n.y===43);
 assert.equal(runtime.getNet().nodes.get(n.id).edgeIds.size,3);
 assert.equal(runtime.getNet().junctions.find(j=>j.nodeId===n.id).mode,'auto');
 const x=planRoad(t.map,{x:180,y:43},{x:195,y:43});assert.ok(x.map);edit(x.ops);
 assert.equal(runtime.getNet().nodes.get(n.id).edgeIds.size,4);
 assert.equal(runtime.getNet().junctions.find(j=>j.nodeId===n.id).mode,'auto');
 const extension=planRoad(x.map,{x:205,y:43},{x:220,y:43});assert.ok(extension.map);assert.equal(extension.start.x,212);
});


test('overlapping road widths are rejected unless the centerlines actually connect',()=>{
 const base=starterCity();
 const parallel=planRoad(base,{x:196,y:32},{x:196,y:50},'small');
 assert.ok(parallel.error);
 assert.ok(planRoad(base,{x:197,y:32},{x:197,y:50},'small').error);
 assert.ok(planRoad(base,{x:199,y:32},{x:199,y:50},'small').map);
 assert.ok(planRoad(base,{x:198,y:43},{x:212,y:43},'large').error);
 assert.ok(planRoad(base,{x:195,y:43},{x:212,y:43},'small').map);
 assert.ok(planRoad(base,{x:180,y:43},{x:212,y:43},'small').map);
});
test('bend surface, curb and guide share matching endpoints and curved borders',async()=>{
 const {junctionArt,bendGuide}=await import('../render/road-art.js');
 const {buildStraightCurve}=await import('../core/math-curves.js');
 const base=starterCity(),plan=planRoad(base,{x:195,y:55},{x:210,y:55},'large');
 assert.ok(plan.map);
 const nodes=new Map(plan.map.nodes.map(n=>[n.id,n])),curves=new Map();
 for(const e of plan.map.edges){const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);curves.set(e.id,buildStraightCurve(a.x,a.y,b.x,b.y));}
 const layout=junctionArt(plan.map,curves).layouts.get(2);
 assert.equal(layout.bend,true);assert.equal(layout.asphalt.length,50);
 const [a,b]=layout.ports,guide=bendGuide(a,b,0,0);
 assert.deepEqual(guide[0],[a.x,a.y]);assert.deepEqual(guide.at(-1),[b.x,b.y]);
 assert.ok(layout.borders.every(border=>border.length===25&&border.every(p=>p.every(Number.isFinite))));
});

test('wide short bend keeps a complete inner edge, but two cramped junctions are rejected',async()=>{
 const {junctionArt}=await import('../render/road-art.js');
 const {buildStraightCurve}=await import('../core/math-curves.js');
 const base=starterCity(),one=planRoad(base,{x:195,y:55},{x:198,y:55},'large');
 assert.ok(one.map);
 const nodes=new Map(one.map.nodes.map(n=>[n.id,n])),curves=new Map();
 for(const e of one.map.edges){const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);curves.set(e.id,buildStraightCurve(a.x,a.y,b.x,b.y));}
 const layout=junctionArt(one.map,curves).layouts.get(2);
 assert.ok(layout.ports.every(p=>p.extent>=p.r+.14));
 assert.ok(planRoad(one.map,{x:198,y:55},{x:198,y:64},'large').error);
});

test('road paint aligns with core lane boundaries and terminal edges',async()=>{
 const {laneMarkOffsets,terminalArc,bendLaneMarks,junctionBorders,junctionArt}=await import('../render/road-art.js');
 const {buildStraightCurve}=await import('../core/math-curves.js');
 assert.deepEqual(laneMarkOffsets('small'),[]);
 assert.ok(Math.abs(laneMarkOffsets('medium')[0]-.49)<1e-8);
 assert.equal(laneMarkOffsets('large').length,3);
 for(const [i,x] of laneMarkOffsets('large').entries())assert.ok(Math.abs(x-(.12+(i+1)*.42))<1e-8);
 const n={x:0,y:0},arm={dx:1,dy:0},arc=terminalArc(n,arm,1.8);
 assert.ok(arc.every(([x,y])=>x<=1e-8&&Math.abs(Math.hypot(x,y)-1.8)<1e-8));
 const base=starterCity(),plan=planRoad(base,{x:195,y:55},{x:210,y:55},'small');
 assert.ok(plan.map);
 const nodes=new Map(plan.map.nodes.map(n=>[n.id,n])),curves=new Map();
 for(const e of plan.map.edges){const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);curves.set(e.id,buildStraightCurve(a.x,a.y,b.x,b.y));}
 const layout=junctionArt(plan.map,curves).layouts.get(2),marks=bendLaneMarks(...layout.ports);
 assert.equal(marks.length,6);assert.ok(marks.every(m=>m.length<25&&m.length>2));
 assert.equal(junctionBorders(layout).length,2);
});


test('grid occupancy follows the visible road widths and junction footprint',async()=>{
 const {roadFootprints,plotTouchesRoad,gridPlot}=await import('../play/grid.js');
 const make=type=>({roadStyle:'smcity',nodes:[{id:1,x:0,y:0},{id:2,x:20,y:0}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:type}],lots:[]});
 for(const [type,cells] of [['small',1],['medium',2],['large',2]]){
  const fp=roadFootprints(make(type));
  for(const sign of [-1,1]){
   const y=sign>0?cells-1:-cells;
   assert.ok(plotTouchesRoad(8,y,1,1,fp));
   assert.equal(plotTouchesRoad(8,sign>0?cells:-cells-1,1,1,fp),false);
  }
 }
 const fp=roadFootprints(make('large'));
 assert.equal(plotTouchesRoad(21,1,1,1,fp),true);
 assert.equal(plotTouchesRoad(22,1,1,1,fp),false);
 const map=make('small');map.nodes.push({id:3,x:10,y:10},{id:4,x:10,y:0});
 map.edges=[{id:1,startNodeId:1,endNodeId:4,roadType:'small'},{id:2,startNodeId:4,endNodeId:2,roadType:'small'},{id:3,startNodeId:4,endNodeId:3,roadType:'large'}];
 const junction=roadFootprints(map);
 assert.ok(plotTouchesRoad(8,0,1,1,junction));
 assert.equal(plotTouchesRoad(5,1,1,1,junction),false);
 assert.deepEqual(gridPlot({x:10,y:10},3,3),{x:9,y:9,width:3,height:3,centerX:10.5,centerY:10.5,angle:0});
 assert.deepEqual(gridPlot({x:10,y:10},8,13,1),{x:4,y:6,width:13,height:8,centerX:10.5,centerY:10,angle:Math.PI/2});
});

test('road surface picks connect all lane sizes at maximum zoom without stealing free grid lines',async()=>{
 const {snapRoadEnd}=await import('../play/roads.js');
 const {halfRoad}=await import('../core/plots.js');
 const radius=12/76;
 for(const type of ['small','medium','large']){
  const map={roadStyle:'smcity',nodes:[{id:1,x:195,y:30},{id:2,x:195,y:60}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:type}],lots:[]};
  const r=halfRoad(type);
  for(const sign of [-1,1]){
   const start=snap(map,{x:195+sign*(r+.10),y:43.2},radius);
   assert.deepEqual(start,{x:195,y:43});
   assert.ok(planRoad(map,start,{x:195+sign*12,y:43},'small').map);
   const end=snapRoadEnd(map,{x:195+sign*12,y:43},{x:195+sign*(r+.10),y:43.2},radius);
   assert.deepEqual(end,{x:195,y:43});
   assert.ok(planRoad(map,{x:195+sign*12,y:43},end,'medium').map);
  }
  const free=type==='large'?3:type==='medium'?2:1;
  assert.deepEqual(snap(map,{x:195+free,y:43},radius),{x:195+free,y:43});
 }
 const map=starterCity();
 assert.deepEqual(snapRoadEnd(map,{x:200,y:43},{x:196.6,y:43.2},radius),{x:195,y:43});
 assert.deepEqual(snapRoadEnd(map,{x:199,y:30},{x:195.2,y:50},radius),{x:199,y:50});
});

test('all catalog lots align to grid and connect real parking portals',async()=>{
 const {CATALOG}=await import('../core/catalog.js');
 const {planBuilding,roadEditLotError}=await import('../play/buildings.js');
 for(const type of ['small','medium','large'])for(const t of Object.values(CATALOG)){
  const base={roadStyle:'smcity',nodes:[{id:1,x:155,y:100},{id:2,x:245,y:100}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:type}],lots:[]};
  for(const side of [-1,1]){
   const p=planBuilding(base,t.key,{x:195,y:100+side*(Math.ceil(({small:.45,medium:.91,large:1.8})[type]+.14)+t.plotHeight/2)});
   assert.ok(p.lot,t.key+' '+type+' '+p.error);assert.ok(Number.isInteger(p.rect.x));
   const row={small:.625,medium:1.125,large:2}[type];
   assert.ok(Math.abs((side>0?p.rect.y-100:100-(p.rect.y+p.rect.height))-row)<1e-8);
   assert.ok(!roadEditLotError(p.map,p.map));
   const rt=createCoreRuntime(),edit=ops=>rt.handleMessage({type:'editBatch',ops},()=>{});edit(mapOps(base));edit([p.op]);
   assert.ok(rt.getNet().portals.get(p.lot.id).entryLaneId>=0,t.key+' '+type+' portal');
   assert.ok(planBuilding(p.map,t.key,{x:p.lot.x,y:p.lot.y}).error);
   assert.ok(roadEditLotError(p.map,{...p.map,edges:[]}));
  }
 }
});

test('all 41 constructible original catalog models are present and finite',async()=>{
 const {CATALOG,lotSlots,parkingVisuals}=await import('../core/catalog.js');
 const {models}=await import('../render/models.js');
 const {importedGeometry}=await import('../render/imported-models.js');
 const original=Object.values(CATALOG).filter(t=>!t.utility);assert.equal(original.length,41);
 for(const t of original){
  assert.ok(models[t.key]?.length,t.key);
  assert.ok(models[t.key].every(p=>p.slice(2).every(Number.isFinite)&& (p[0]<10||importedGeometry[p[0]-10]?.length)),t.key);
  assert.equal(lotSlots({key:t.key}).length,t.parkingCapacity);
  assert.ok(parkingVisuals({key:t.key}).every(r=>[r.u,r.v,r.w,r.h].every(Number.isFinite)),t.key);
 }
});


test('resident daily timetable is deterministic and ends at home',async()=>{
 const {dailyPlan,activityTargets}=await import('../core/daily-routine.js');
 for(let day=0;day<7;day++)for(let i=0;i<80;i++){
 const p=dailyPlan(1,i,day);assert.deepEqual(p,dailyPlan(1,i,day));assert.equal(p.steps.at(-1).kind,'home');assert.ok(p.steps.every((s,i)=>!i||s.at>=p.steps[i-1].at));
 if(p.works)assert.ok(p.end>p.leave);}
 const lots=[{id:1,kind:'home'},{id:2,kind:'office'},{id:3,kind:'park'}];assert.deepEqual(activityTargets({kind:'work'},lots,x=>x.kind,1).map(f=>f.id),[2]);
});


test('starter avenue can be demolished to the dry protected landing and rebuilt in every width',async()=>{
 const {PROTECTED_LANDING_Y,planRemoveRoad}=await import('../play/roads.js');
 const {planDemolition}=await import('../play/demolition.js');
 const original=starterCity(),cut=planDemolition(original,{x:195,y:40});
 assert.ok(cut.map,cut.error);assert.equal(cut.map.edges.length,1);
 assert.ok(cut.map.nodes.some(n=>n.x===195&&n.y===PROTECTED_LANDING_Y));
 assert.ok(planDemolition(cut.map,{x:195,y:10}).error);
 assert.equal(original.nodes[1].y,55);
 for(const type of ['small','medium','large']){
  const rebuilt=planRoad(cut.map,{x:195,y:PROTECTED_LANDING_Y},{x:195,y:55},type);
  assert.ok(rebuilt.map,rebuilt.error);
  const branch=planRoad(rebuilt.map,{x:195,y:40},{x:215,y:40},type);assert.ok(branch.map,branch.error);
  const erased=planDemolition(branch.map,{x:205,y:40});assert.ok(erased.map,erased.error);
  assert.ok(planRoad(erased.map,{x:195,y:40},{x:215,y:40},type).map);
 }
 const divided=planRoad(original,{x:180,y:43},{x:212,y:43},'medium');
 const partial=planDemolition(divided.map,{x:195,y:34});assert.ok(partial.map,partial.error);
 assert.ok(partial.map.nodes.some(n=>n.y===PROTECTED_LANDING_Y&&n.x===195));
});

test('starter avenue accepts grid-aligned homes on both sides including its terminal',async()=>{
 const {planBuilding}=await import('../play/buildings.js');
 const {planDemolition}=await import('../play/demolition.js');
 const original=starterCity();
 for(const x of [191.5,198.5])for(const y of [30,40,50,53,55]){
  const plan=planBuilding(original,'home_starter',{x,y});assert.ok(plan.lot,plan.error);
 }
 const built=planBuilding(original,'home_starter',{x:198.5,y:35});
 const cut=planDemolition(built.map,{x:195,y:40});assert.ok(cut.map,cut.error);
 assert.equal(cut.target.lots.length,1);assert.equal(cut.map.lots.length,0);assert.equal(built.map.lots.length,1);
});
