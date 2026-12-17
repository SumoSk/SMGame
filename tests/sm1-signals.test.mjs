import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoadNetwork,addNode,addEdge,rebuildNetwork} from '../core/road-network.js';
import {TL_STATE,stepSignals,resolveLaneSignal,LANE_SIGNAL} from '../core/traffic-kernel.js';
import {syncSignals,controlSM1Signal,signalTimingTick,signalList,changeSignal} from '../play/upgrades.js';
function cross(){const n=createRoadNetwork();for(const [i,x,y] of [[1,0,0],[2,20,0],[3,-20,0],[4,0,20],[5,0,-20]])addNode(n,x,y,0,null,i);for(let i=2;i<=5;i++)addEdge(n,1,i,'medium');rebuildNetwork(n);return n;}
const ledger=()=>({ai:1,money:2000000,current:{spent:0},smartSignals:new Set()});
test('SM1 manual control retains kernel yellow and all-red clearance',()=>{const n=cross(),d=ledger(),j=n.junctions[n.nodeToJunction.get(1)];syncSignals(n,d);stepSignals(n,1/30,1);stepSignals(n,1/30,2);const start=j.currentGroup;assert.equal(controlSM1Signal(n,d,{id:1,action:'manual'}),'');stepSignals(n,30,32);assert.equal(j.currentGroup,start);assert.equal(controlSM1Signal(n,d,{id:1,action:'switch'}),'');assert.equal(j.state,TL_STATE.ENDING);assert.equal(resolveLaneSignal(j,start),LANE_SIGNAL.SAFE_STOP);assert.notEqual(controlSM1Signal(n,d,{id:1,action:'switch'}),'');stepSignals(n,2,34);assert.equal(j.state,TL_STATE.CHANGING);assert.ok(j.approachGroupIds.every((_,i)=>resolveLaneSignal(j,i)===LANE_SIGNAL.STOP));stepSignals(n,4,38);stepSignals(n,.1,38.1);assert.equal(j.currentGroup,(start+1)%4);assert.equal(resolveLaneSignal(j,j.currentGroup),LANE_SIGNAL.GO);});
test('SM1 signal defaults preserve existing, persist manual and respect AI',()=>{const n=cross(),d=ledger(),j=n.junctions[n.nodeToJunction.get(1)];syncSignals(n,d);assert.equal(controlSM1Signal(n,d,{action:'defaults-save',eastWest:15,northSouth:25}),'');assert.equal(j.greenSeconds,8);assert.equal(controlSM1Signal(n,d,{id:1,action:'save',eastWest:10,northSouth:20}),'');j.currentGroup=signalList(n)[0].approaches.findIndex(a=>a.axis==='northSouth');signalTimingTick(n);assert.equal(j.greenSeconds,20);assert.equal(controlSM1Signal(n,d,{id:1,action:'manual'}),'');const restored=structuredClone(d),n2=cross();syncSignals(n2,restored);assert.equal(signalList(n2)[0].mode,'manual');assert.notEqual(controlSM1Signal(n2,restored,{action:'defaults-apply',eastWest:2,northSouth:8}),'');changeSignal(n2,restored,1,'credit');assert.equal(signalList(n2)[0].smart,true);controlSM1Signal(n2,restored,{action:'defaults-reset'});assert.equal(signalList(n2)[0].smart,true);changeSignal(n2,restored,1,'refund');assert.equal(signalList(n2)[0].mode,'auto');});

test('R9 AI cash and quota cannot be charged twice, invalid requests do not change balances, refunds survive reload',()=>{
 const n=cross(),d=ledger();syncSignals(n,d);const original=d.money;
 assert.match(changeSignal(n,d,999,'cash'),/ไม่พบ/);assert.equal(d.money,original);
 assert.match(changeSignal(n,d,1,'cash'),/ติดตั้ง/);assert.equal(d.money,original-1000000);assert.equal(d.current.spent,1000000);
 assert.match(changeSignal(n,d,1,'cash'),/แล้ว/);assert.equal(d.money,original-1000000);
 assert.match(changeSignal(n,d,1,'credit'),/แล้ว/);assert.equal(d.ai,1);
 const n2=cross(),d2=structuredClone(d);syncSignals(n2,d2);assert.equal(signalList(n2)[0].smart,true);
 changeSignal(n2,d2,1,'refund');changeSignal(n2,d2,1,'refund');assert.equal(d2.ai,2);assert.equal(signalList(n2)[0].smart,false);
 changeSignal(n2,d2,1,'credit');assert.equal(d2.ai,1);assert.equal(d2.money,original-1000000);
});
