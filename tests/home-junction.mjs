import {planRoad,starterCity} from '../play/roads.js';
import {planBuilding,lotPortal} from '../play/buildings.js';
import {frontageRow} from '../play/grid.js';
import {validateCitySave} from '../play/local-save.js';
import {CATALOG} from '../core/catalog.js';
import {residentSpeedLimit} from '../core/live-parking.js';
import * as R from '../core/road-network.js';
import assert from 'node:assert/strict';
let total=0,fail={};
function verify(map){
 const net=R.createRoadNetwork();
 for(const n of map.nodes)R.addNode(net,n.x,n.y,0,null,n.id);
 for(const e of map.edges)R.addEdge(net,e.startNodeId,e.endNodeId,e.roadType,null,e.id);
 for(const l of map.lots){const p=lotPortal(l);R.addBuildingPortal(net,l.id,p.x,p.y,0,l.id,p.access);}
 R.rebuildNetwork(net);
 for(const p of net.portals.values())assert(p.entryLaneId>=0&&p.exitLaneId>=0,'no lanes');
 assert(validateCitySave({version:1,seconds:10,map,camera:{center:{x:195,y:100},scale:1,yaw:0,tilt:.8},speed:1}),'save');
}
for(const type of ['small','medium','large']){
 const lane=R.DEFAULT_ROAD_SPECS[type],v=lane.speedLimit;
 assert.equal(residentSpeedLimit({},v,lane,1),v*.5);
 assert.equal(residentSpeedLimit({},.3,lane,1),.3);
 for(const person of [{tourist:true},null,...['smart','speed','fly','warp'].map(tech=>({tech}))])assert.equal(residentSpeedLimit(person,v,lane,1),v);
 for(const side of [-1,1])for(const vertical of [false,true])for(const arm of ['small','medium','large'])for(const t of Object.values(CATALOG).filter(t=>t.kind==='home')){
 const pos=(x,y)=>vertical?{x:195+y,y:150+x}:{x:195+x,y:150+y};
 const map=starterCity();map.nodes.push({id:3,...pos(-30,0)},{id:4,...pos(30,0)});map.edges.push({id:2,startNodeId:3,endNodeId:4,roadType:type});
 const target=pos((t.plotWidth%2)*.5,side*(frontageRow(type)+t.plotHeight/2));
 const road=m=>planRoad(m,pos(0,0),pos(0,-side*20),arm);
 for(const mode of ['first','after','corner']){
 total++;try{
 let result;
 if(mode==='first'){
 const house=planBuilding(map,t.key,target);assert(!house.error,house.error);
 result=road(house.map);
 }else{
 const r=road(map);assert(!r.error,r.error);
 const corner=pos(Math.ceil(frontageRow(arm))+t.plotWidth/2,-side*(frontageRow(type)+t.plotHeight/2));
 result=planBuilding(r.map,t.key,mode==='after'?target:corner);
 }
 assert(!result.error,result.error);verify(JSON.parse(JSON.stringify(result.map)));
 }catch(e){fail[mode+e.message]??=[];fail[mode+e.message].push([type,arm,t.key,side,vertical]);}
 }
 }}
console.log(total,Object.entries(fail).map(([k,a])=>[k,a.length,a[0]]));assert.equal(Object.keys(fail).length,0);
const map=starterCity();
map.nodes.push({id:3,x:160,y:150},{id:4,x:230,y:150});
map.edges.push({id:2,startNodeId:3,endNodeId:4,roadType:'small'});
const house=planBuilding(map,'home_starter',{x:195.5,y:148});
assert(house.lot);
assert(planRoad(house.map,{x:195,y:150},{x:195,y:130}).error);
assert(planBuilding(house.map,'home_starter',{x:195.5,y:148}).error);
const legacy=structuredClone(house.map);
delete legacy.lots[0].curbEntry;
delete legacy.lots[0].curbExit;
verify(legacy);
const joined=planRoad(legacy,{x:195,y:170},{x:195,y:150});
verify(joined.map);
assert(joined.ops.some(op=>op.op==='addPortal'&&op.id===house.lot.id));
assert(planRoad(joined.map,{x:195,y:150},{x:195,y:130}).error);
