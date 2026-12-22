import test from 'node:test';
import assert from 'node:assert/strict';
import {frontageRow,roadFootprints,plotTouchesRoad} from '../play/grid.js';
import {planBuilding,lotRect,lotPortal,roadEditLotError} from '../play/buildings.js';
import {junctionBorders} from '../render/road-art.js';
import {junctionArt} from '../render/intersection.js';
import {buildStraightCurve,evalCurve} from '../core/math-curves.js';
import {halfRoad} from '../core/plots.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {mapOps} from '../render/scenarios.js';
import {validateCitySave} from '../play/local-save.js';
import {starterCity,planRoad} from '../play/roads.js';
const types=['small','medium','large'];
function layoutMap(types){return {roadStyle:'smcity',nodes:[{id:1,x:0,y:0},{id:2,x:20,y:0},{id:3,x:-20,y:0},{id:4,x:0,y:20},{id:5,x:0,y:-20}].slice(0,types.length+1),edges:types.map((t,i)=>({id:i+1,startNodeId:1,endNodeId:i+2,roadType:t})),lots:[]};}
function curves(m){const nodes=new Map(m.nodes.map(n=>[n.id,n]));return new Map(m.edges.map(e=>{const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);return [e.id,buildStraightCurve(a.x,a.y,b.x,b.y)];}));}
function inside(poly,x,y){let b=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,c]=poly[i],[d,e]=poly[j];if((c>y)!==(e>y)&&x<(d-a)*(y-c)/(e-c)+a)b=!b;}return b;}
function onRoad(l,x,y,curb=false){return inside(curb?l.curb:l.asphalt,x,y)||l.ports.some(q=>x*q.dx+y*q.dy>=q.extent-1e-6&&Math.abs(x*q.dy-y*q.dx)<=q.r+(curb?.14:0)+1e-6);}
test('2/4/8-lane frontage positions, exact hit rectangles and real lane portals on all four sides',()=>{
 for(const type of types)for(const vertical of [false,true])for(const sign of [-1,1]){
  const m={roadStyle:'smcity',nodes:[{id:1,x:vertical?195:160,y:vertical?60:100},{id:2,x:vertical?195:230,y:vertical?140:100}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:type}],lots:[]};
  const p=vertical?{x:195+sign*3,y:100}:{x:195,y:100+sign*3};const plan=planBuilding(m,'home_starter',p);assert.ok(plan.lot,plan.error);
  const r=plan.rect,axis=vertical?'x':'y',size=vertical?'width':'height',center=vertical?195:100;
  assert.equal(sign>0?r[axis]-center:center-r[axis]-r[size],frontageRow(type));
  assert.equal(frontageRow(type),{small:.625,medium:1.125,large:2}[type]);
  assert.deepEqual(lotRect(plan.lot),r);assert.equal(plotTouchesRoad(r.x,r.y,r.width,r.height,roadFootprints(m)),false);
  assert.equal(roadEditLotError(plan.map,plan.map),'');
  const rt=createCoreRuntime();rt.handleMessage({type:'editBatch',ops:[...mapOps(m),plan.op]},()=>{});const gate=rt.getNet().portals.get(plan.lot.id);assert.ok(gate.entryLaneId>=0&&gate.exitLaneId>=0);
  assert.ok(planBuilding(plan.map,'home_starter',p).error);
 }
});
test('mixed-width crosses use per-arm width and release the empty corner outside the road',()=>{
 const m=layoutMap(['large','large','small','small']),l=junctionArt(m,curves(m)).layouts.get(1);
 assert.equal(l.orthogonal,true);assert.deepEqual(l.ports.map(p=>p.extent),[.63,.63,1.98,1.98]);
 assert.equal(inside(l.asphalt,1.1,1.95),false);assert.equal(onRoad(l,1.1,1.1),true);
 assert.equal(plotTouchesRoad(1.1,2.1,.2,.2,roadFootprints(m)),false);
 // No painted border may close an approach face.
 for(const p of l.ports)for(const [a,b] of junctionBorders(l))assert.ok(!(Math.abs(a[0]*p.dx+a[1]*p.dy-p.extent)<1e-7&&Math.abs(b[0]*p.dx+b[1]*p.dy-p.extent)<1e-7&&Math.hypot(a[0]-b[0],a[1]-b[1])>p.r));
});
test('all 108 ordered T/cross size combinations cover actual core connector centerlines',()=>{
 let n=0;
 for(const count of [3,4])for(const a of types)for(const b of types)for(const c of types)for(const d of count===3?['small']:types){
  const m=layoutMap([a,b,c,d].slice(0,count)),l=junctionArt(m,curves(m)).layouts.get(1);const rt=createCoreRuntime();rt.handleMessage({type:'editBatch',ops:mapOps(m)},()=>{});
  for(const lane of rt.getNet().lanes.filter(l=>l.kind===1))for(let k=0;k<=100;k++){
   const p=evalCurve(lane.curve,lane.curve.length*k/100,{dx:1,dy:0});assert.ok(onRoad(l,p.x,p.y),`${a}/${b}/${c}/${d}: ${p.x},${p.y}`);
   for(const sign of [-1,1])assert.ok(onRoad(l,p.x-p.dy*.13*sign,p.y+p.dx*.13*sign,true),'sampled lateral clearance must remain within the road/curb footprint');
  }n++;
 }assert.equal(n,108);
});
test('new offset placement saves correctly, legacy lots keep their original centers',()=>{
 const map=planRoad(starterCity(),{x:195,y:55},{x:225,y:55},'medium').map;
 const p=planBuilding(map,'home_starter',{x:210,y:51});assert.ok(p.lot,p.error);
 const old={...p.lot,y:51.5,frontageGap:2-halfRoad('medium')};assert.equal(lotRect(old).centerY,51.5);
 const save=m=>({version:1,map:m,seconds:0,speed:1,camera:{center:{x:195,y:55},scale:16,yaw:0,tilt:.7}});
 assert.ok(validateCitySave(save(p.map)));assert.ok(validateCitySave(save({...p.map,lots:[old]})));
 const move=planBuilding(p.map,'home_starter',{x:218,y:51},undefined,p.lot);assert.ok(move.lot,move.error);assert.equal(move.lot.id,p.lot.id);assert.equal(move.lot.y,p.lot.y);
});
