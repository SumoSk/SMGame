// Route bridge: Core EdgeGroup paths -> original city road IDs. Existing game remains owner of trips.
import {buildGameRoadNetwork} from './game-topology.js';
import {findDynamicRoute} from './dynamic-routing.js';
import {createPathfinderWorkspace} from './perf-index.js';
export function createCityRouteBridge(){
 let owner=null,version=-1,roadMap=null,graph=null,workspace=null,groupChains=null,groupByLink=null;
 const stats={rebuilds:0,coreRoutes:0,fallbacks:0,errors:0,lastError:null};
 function rebuild(city,width){
  graph=buildGameRoadNetwork({roads:[...city.roads].map(([id,r])=>[id,{type:r.type,links:[...r.links]}])},width);
  workspace=createPathfinderWorkspace(Math.max(16,graph.net.edgeGroups.length));
  groupChains=new Map();groupByLink=new Map();
  for(const e of graph.net.edges.values()){
   const p=graph.edgePaths.get(e.id);
   for(const [gid,chain] of [[e.forwardGroupId,p],[e.backwardGroupId,p.slice().reverse()]]){
    if(gid<0)continue;groupChains.set(gid,chain);
    for(let i=0;i+1<chain.length;i++)groupByLink.set(chain[i]+':'+chain[i+1],{gid,index:i});
   }
  }
  owner=city;version=city.version;roadMap=city.roads;stats.rebuilds++;
 }
 function route(city,width,start,end,firstNext,finalPrev,previousNode,isTurnaround){
  try{
   if(owner!==city||version!==city.version||roadMap!==city.roads)rebuild(city,width);
   const {net}=graph;const a=city.roads.get(start),b=city.roads.get(end);if(!a||!b)return null;
   let best=null,bestCost=Infinity;
   for(const next of a.links){if(next===previousNode||firstNext&&!firstNext.includes(next))continue;
    const from=groupByLink.get(start+':'+next);if(!from)continue;
    for(const prev of b.links){if(finalPrev&&!finalPrev.includes(prev))continue;
     const to=groupByLink.get(prev+':'+end);if(!to)continue;
     const loop=from.gid===to.gid&&from.index>to.index;
     const candidate=findDynamicRoute(net,null,workspace,from.gid,to.gid,{mustLoop:loop});
     if(!candidate)continue;
     const gs=candidate.path;if(!gs.length||gs[0]!==from.gid||gs[gs.length-1]!==to.gid||loop&&gs.length<2)continue;
     const path=[];let valid=true;
     for(let i=0;i<gs.length;i++){const chain=groupChains.get(gs[i]);if(!chain){valid=false;break;}
      const lo=i===0?from.index:0,hi=i===gs.length-1?to.index+1:chain.length-1;
      if(lo>=hi||path.length&&path[path.length-1]!==chain[lo]){valid=false;break;}
      for(let j=lo+(path.length?1:0);j<=hi;j++)path.push(chain[j]);
     }
     if(!valid||path.length<2||path[0]!==start||path[1]!==next||path.at(-1)!==end||path.at(-2)!==prev)continue;
     let cost=0;
     for(let j=1;j<path.length;j++){const r=city.roads.get(path[j-1]),dest=city.roads.get(path[j]);if(!r?.links.has(path[j])||!dest){valid=false;break;}
      const reverse=j>=2&&path[j]===path[j-2];if(reverse&&!isTurnaround(path[j-1])){valid=false;break;}
      const x=path[j]%width-path[j-1]%width,y=Math.floor(path[j]/width)-Math.floor(path[j-1]/width);
      cost+=Math.hypot(x,y)*(dest.type==='small'?6:dest.type==='medium'?1.2:1)+(reverse?3:0);
     }
     if(valid&&cost<bestCost){best=path;bestCost=cost;}
    }
   }
   if(best){stats.coreRoutes++;return best;}stats.fallbacks++;return null;
  }catch(e){stats.errors++;stats.lastError=String(e?.message||e);return null;}
 }
 return {route,status:()=>({...stats,topology:graph?.stats||null})};
}
