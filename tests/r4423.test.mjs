import test from 'node:test';
import assert from 'node:assert/strict';
import {starterCity,planLabRoad,planLabRoundabout,edgeCurve} from '../play/roads.js';
import {previewAngles,planStreet} from '../play/road-drag.js';
import {syncSignals,signalList,changeSignal} from '../play/upgrades.js';
import {createCoreRuntime} from '../core/worker-runtime.js';
import {mapOps} from '../render/scenarios.js';
import {junctionArt,signalSites} from '../render/intersection.js';
import {signalVisualGroups} from '../play/signal-visuals.js';
import {packSignalFrame} from '../core/traffic-kernel.js';
import {cameraMotion} from '../play/key-camera.js';
test('signals, central AI, roundabout, keyboard and curve angles',()=>{
let m={...starterCity(),freeRoads:true},a={x:195,y:48},b={x:245,y:48};
function run(map){
 const rt=createCoreRuntime();rt.handleMessage({type:'editBatch',ops:mapOps(map)},()=>{});
 const net=rt.getNet(),d={ai:1,smartSignals:new Set()};
 syncSignals(net,d);
 const nodes=new Map(map.nodes.map(n=>[n.id,n])),curves=new Map(map.edges.map(e=>[e.id,edgeCurve(e,nodes.get(e.startNodeId),nodes.get(e.endNodeId))]));
 const art=junctionArt(map,curves),sites=signalSites(map,curves,art);
 return {net,d,art,sites,list:signalList(net)};
}
for(const t of ['oneway','small','medium','large']){
 const p=planStreet(m,a,b,t);assert.ok(p.map,p.error);
 const {net,d,art,sites,list}=run(p.map);
 assert.equal(list.length,1);const j=list[0],l=art.layouts.get(j.id);
 assert.equal(sites.get(j.id).length,t==='oneway'?2:3);
 assert.equal(j.mode,'auto');assert(l.ports.every(p=>p.bands.length>=3));
 changeSignal(net,d,j.id,'credit');
 const batch=signalVisualGroups(packSignalFrame(net),sites,signalList(net),{x:195,y:48,d:90}).slice(3).flat();
 assert.equal(batch.length,8*j.approaches.length);
 for(let i=0;i<batch.length;i+=8)assert(Math.hypot(batch[i]-195,batch[i+1]-48)<1e-7);
 syncSignals(run(m).net,d);syncSignals(run(m).net,d);assert.equal(d.ai,1);
}
const ring=planLabRoundabout(m,{x:220,y:85},{x:230,y:85});
const link=planLabRoad(ring.map,{x:230,y:85},{x:245,y:85},'small');assert(link.map,link.error);assert.equal(run(link.map).list.length,0);
assert.equal(previewAngles(m,a,b,0)[0],90);assert.equal(previewAngles(m,a,b,.25)[0],63);assert.equal(previewAngles(m,a,b,-.25)[0],63);assert.deepEqual(previewAngles(m,a,b,2),[360,0]);
assert(cameraMotion(new Set(['KeyW']),.02,Math.PI/2,20,800,false).x<0);
});
