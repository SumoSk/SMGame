import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {junctionArt,signalSites} from '../render/road-art.js';
import {junctionBounds,pickSignal,signalOutline} from '../play/signal-hit.js';
import {signalVisualGroups} from '../play/signal-visuals.js';
import {buildStraightCurve} from '../core/math-curves.js';
import {perspectiveProject,projectGround} from '../render/camera.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {mapOps} from '../render/scenarios.js';
import {signalList,changeSignal,syncSignals} from '../play/upgrades.js';
import {packSignalFrame} from '../core/traffic-kernel.js';
const types=['small','medium','large'];
function fixture(a,b,c,d){const m={roadStyle:'smcity',nodes:[{id:1,x:0,y:0},{id:2,x:20,y:0},{id:3,x:-20,y:0},{id:4,x:0,y:20},{id:5,x:0,y:-20}],edges:[a,b,c,d].filter(Boolean).map((roadType,i)=>({id:i+1,startNodeId:1,endNodeId:i+2,roadType})),lots:[]};const curves=new Map(m.edges.map(e=>{const b=m.nodes[e.endNodeId-1];return [e.id,buildStraightCurve(0,0,b.x,b.y)];}));return {m,curves,art:junctionArt(m,curves)};}
const v={w:900,h:700,ox:450,oy:350,scale:50,tilt:.77,yaw:Math.PI/4};
const project=(p,v)=>perspectiveProject(p.x,p.y,0,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);
test('R18 projected frame encloses all curb vertices for 108 mixed-width T/cross junctions and rotated cameras',()=>{
 for(const a of types)for(const b of types)for(const c of types)for(const d of [...types,null]){const {art}=fixture(a,b,c,d),bounds=junctionBounds(art),signal={id:1,x:0,y:0};for(const yaw of [0,Math.PI/4,Math.PI/2])for(const scale of [10,50,76]){const view={...v,yaw,scale};const frame=signalOutline(signal,project,view,36,bounds);assert.equal(frame.points.length,4);for(const [x,y] of art.layouts.get(1).curb){const p=project({x,y},view);assert.equal(pickSignal([signal],project,view,p.x,p.y,0,bounds),signal);}}}
});
test('R18 curb signal bases stay inside road reservation after tighter frontage placement',()=>{
 for(const a of types)for(const b of types)for(const c of types)for(const d of [...types,null]){const {m,curves,art}=fixture(a,b,c,d);const poles=signalSites(m,curves,art).get(1);assert.equal(poles.length,d?4:3);for(const s of poles){const arm=art.arms.get(1).find(a=>a.edge.id===s.edge);const lateral=-s.x*s.dy+s.y*s.dx;assert.ok(Math.abs(lateral-arm.r-.07)<1e-7);assert.ok(lateral+.06<=arm.r+.14+1e-8);}}
});
test('R18 purchase and refund change real junction phase batches; paused and all-red frames retain physical poles',()=>{
 const {m,curves,art}=fixture('large','large','small','small'),sites=signalSites(m,curves,art),rt=createCoreRuntime();rt.handleMessage({type:'editBatch',ops:mapOps(m)},()=>{});const net=rt.getNet(),d={ai:1,money:1000000,current:{spent:0},smartSignals:new Set()},atlas={x:0,y:0,d:30};syncSignals(net,d);
 const groups=()=>signalVisualGroups(packSignalFrame(net),sites,signalList(net),atlas);
 assert.equal(groups().slice(0,3).flat().length,32);assert.equal(groups().slice(3).flat().length,0);
 changeSignal(net,d,1,'credit');assert.equal(groups().slice(3).flat().length,32);assert.equal(groups().slice(0,3).flat().length,0);
 const paused=signalVisualGroups(null,sites,signalList(net),atlas);assert.equal(paused[3].length,32);
 const stale={nodeIds:[1],activeEdgeIds:[999],lightCode:[2]};assert.equal(signalVisualGroups(stale,sites,signalList(net),atlas)[3].length,32);
 changeSignal(net,d,1,'refund');assert.equal(groups().slice(0,3).flat().length,32);
 assert.equal(signalVisualGroups(null,sites,[],atlas).flat().length,0);
});
test('R18 AI mesh uses original phase palette and emissive beacon around the head',async()=>{
 const priorD=globalThis.document,priorP=globalThis.Path2D;globalThis.Path2D=class{moveTo(){}lineTo(){}closePath(){}bezierCurveTo(){}};globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{const {trafficSignal}=await import('../play/andaman-world.js');for(const [phase,color] of [0xff1745,0xffb51f,0x36f655].entries()){const a=trafficSignal(phase,true),b=trafficSignal(phase,false),vertices=a.vertices;assert.ok(a.indices.length>b.indices.length);assert.ok(vertices.every(Number.isFinite));let lit=0;for(let i=0;i<vertices.length;i+=12){if(vertices[i+9]===11&&Math.abs(vertices[i+6]-(color>>16)/255)<1e-6&&Math.abs(vertices[i+7]-(color>>8&255)/255)<1e-6&&Math.abs(vertices[i+8]-(color&255)/255)<1e-6)lit++;}assert.ok(lit>=32);}}finally{globalThis.document=priorD;globalThis.Path2D=priorP;}
});
test('R18 broken lane markings use darker paint without altering solid edges or yellow center',()=>{const s=fs.readFileSync(new URL('../render/district.js',import.meta.url),'utf8');assert.match(s,/laneDash='#85837e'/);assert.match(s,/road\(line,sign\*offset,\.025,laneDash,\[\.45,\.55\]\)/);assert.match(s,/road\(line,sign\*\(r-\.018\),\.025,'#a29e91'\)/);assert.match(s,/\.018,'#b8a064'/);});
