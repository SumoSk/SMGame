// SMCITY actual-game topology adapter. Read-only: never mutates the city or writes a save.
import {createRoadNetwork,addNode,addEdge,rebuildNetwork} from './road-network.js';
export const GAME_ROAD_SPECS=Object.freeze({
 small:{id:'small',lanesPerSide:1,laneWidth:1.175/2,medianWidth:0,speedLimit:3,routePenalty:5},
 medium:{id:'medium',lanesPerSide:2,laneWidth:2.35/4,medianWidth:0,speedLimit:4.5,routePenalty:1.2},
 large:{id:'large',lanesPerSide:4,laneWidth:3.72/8,medianWidth:0,speedLimit:6,routePenalty:1}
});
export function buildGameRoadNetwork(snapshot,width=300){
 const city=typeof snapshot==='string'?JSON.parse(snapshot):snapshot;
 if(!Array.isArray(city?.roads)||!Number.isInteger(width)||width<1)throw Error('Invalid SM CITY road snapshot');
 const roads=new Map(city.roads),net=createRoadNetwork(GAME_ROAD_SPECS),adj=new Map(),warnings=[];
 const pos=i=>[i%width+.5,Math.floor(i/width)+.5];
 const typeOf=(a,b)=>{const x=roads.get(a)?.type,y=roads.get(b)?.type;return GAME_ROAD_SPECS[x].lanesPerSide<=GAME_ROAD_SPECS[y].lanesPerSide?x:y;};
 const key=(a,b)=>a<b?a+':'+b:b+':'+a;
 for(const [id,r] of roads){if(!Number.isInteger(id)||id<0||!GAME_ROAD_SPECS[r?.type])throw Error('Invalid road '+id);const links=[];for(const j of new Set(r.links)){if(!roads.has(j)||j===id||!roads.get(j).links.includes(id)){warnings.push({type:'nonreciprocal_link',id,to:j});continue;}links.push(j);}adj.set(id,links);}
 const anchors=new Set();for(const [id,links] of adj){if(links.length!==2){anchors.add(id);continue;}const [a,b]=links,[x,y]=pos(id),[ax,ay]=pos(a),[bx,by]=pos(b);if((ax-x)*(by-y)!==(ay-y)*(bx-x)||(ax-x)*(bx-x)+(ay-y)*(by-y)>=0||typeOf(id,a)!==typeOf(id,b)||roads.get(a).type!==roads.get(id).type||roads.get(b).type!==roads.get(id).type)anchors.add(id);}
 const visited=new Set(),edgeByLink=new Map(),edgePaths=new Map();let edgeId=1;
 const ensure=id=>{if(!net.nodes.has(id)){const [x,y]=pos(id);addNode(net,x,y,0,null,id);}};
 function walk(start,next){const chain=[start,next];visited.add(key(start,next));let prev=start,cur=next;while(!anchors.has(cur)){const other=adj.get(cur).find(n=>n!==prev);if(other===undefined||visited.has(key(cur,other)))break;chain.push(other);visited.add(key(cur,other));prev=cur;cur=other;}ensure(start);ensure(cur);const e=addEdge(net,start,cur,typeOf(chain[0],chain[1]),null,edgeId++);if(!e){warnings.push({type:'invalid_edge',chain});return;}edgePaths.set(e.id,chain);for(let k=1;k<chain.length;k++)edgeByLink.set(key(chain[k-1],chain[k]),e.id);}
 for(const id of anchors){ensure(id);for(const n of adj.get(id))if(!visited.has(key(id,n)))walk(id,n);}
 // Defensive handling of components with no anchors.
 for(const [id,links] of adj)for(const n of links)if(!visited.has(key(id,n))){anchors.add(id);walk(id,n);}
 rebuildNetwork(net);
 return {net,edgePaths,edgeByLink,warnings,stats:{sourceRoads:roads.size,nodes:net.nodes.size,edges:net.edges.size,lanes:net.lanes.length,junctions:net.junctions.length,mappedLinks:edgeByLink.size}};
}
export function inspectCurrentGame(){if(typeof window==='undefined'||typeof window.SMGameCaptureLiveSnapshot!=='function')throw Error('SM CITY game snapshot unavailable');return buildGameRoadNetwork(window.SMGameCaptureLiveSnapshot());}
