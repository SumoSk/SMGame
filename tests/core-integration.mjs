// Run with: node --experimental-default-type=module tests/core-integration.mjs
import {createGameTrafficSession} from '../dist/core/game-traffic-session.js';
import {createBucketedLaneTable,createGuardedOccupancyPool,insertOccBucketed,removeOccBucketed,updateOccSBucketed,queryNeighborsAtSBucketed,setBucketNonEmptyBitSafe,findNextNonEmptyBucketSafe} from '../dist/core/perf-index.js';
const check=(condition,msg)=>{if(!condition)throw Error(msg);};
function roadsFixture(){const roads=new Map();function link(a,b,type='medium'){for(const [i,j]of [[a,b],[b,a]]){if(!roads.has(i))roads.set(i,{type,links:new Set()});roads.get(i).links.add(j);}}return {roads,link};}
function runToArrival(s,id,limit=3600){const events=[];for(let t=0;t<limit&&s.has(id);t++)events.push(...s.step(1/30).events);check(events.some(e=>e.id===id&&e.type==='arrived'),'Trip failed to arrive');check(s.status().poolUsed===0,'Occupancy leak');}
function pose(node,k){const d=[[1,0],[0,1],[-1,0],[0,-1]][k];return {x:node%300+.5+d[1]*.88125,y:Math.floor(node/300)+.5-d[0]*.88125};}
{
 const {roads,link}=roadsFixture();for(let x=0;x<90;x++)link(6000+x,6001+x);
 const city={roads,version:1},path=Array.from({length:76},(_,i)=>6005+i);
 const req={id:1,path,startPose:pose(6005,0),endPose:pose(6080,0)};
 let permit=false,early=0,commits=0,preview=0;
 const s=createGameTrafficSession(city,300,{canApproachArrival:()=>{preview++;return permit;},canArrive:()=>{commits++;if(s.get(1).pose.x<80.3)early++;return permit;}});
 check(s.admit(req).ok,'Road admission');check(!s.admit({...req,id:2}).ok,'Unsafe duplicate physical entry');
 for(let t=0;t<150;t++)s.step(1/30);
 const cp=JSON.parse(JSON.stringify(s.checkpoint(1)));
 const resumed=createGameTrafficSession(city,300);check(resumed.restore(1,cp).ok,'Save restore');check(Math.hypot(resumed.get(1).pose.x-cp.pose.x,resumed.get(1).pose.y-cp.pose.y)<.02,'Save position shifted');
 for(let t=0;t<1900;t++)s.step(1/30);check(s.has(1)&&s.get(1).pose.x>=80.3,'Portal hold failed');permit=true;runToArrival(s,1);check(early===0&&commits===1&&preview>0,'Arrival side effect before reaching portal');
 for(let y=15;y<20;y++)link(y*300+60,(y+1)*300+60);city.version++;
 const remapped=createGameTrafficSession(city,300);check(remapped.restore(1,cp).ok,'Road edit restore');runToArrival(remapped,1);
 console.log('PASS admission, physical checkpoint, road edit and arrival commit');
}
{
 const {roads,link}=roadsFixture(),C=30100;
 for(let x=75;x<125;x++)link(30000+x,30001+x);for(let y=75;y<125;y++)link(y*300+100,(y+1)*300+100);
 const city={roads,version:1},s=createGameTrafficSession(city,300),dirs=[1,300,-1,-300];
 let id=1;
 for(let k=0;k<4;k++)for(let j=0;j<8;j++){
  const i=dirs[k],out=(k+[0,1,3][j%3])%4,o=dirs[out],start=C-i*(8+j*2),end=C+o*(22-j%2),path=[];
  for(let x=start;x!==C;x+=i)path.push(x);path.push(C);for(let x=C+o;x!==end+o;x+=o)path.push(x);
  check(s.admit({id:id++,path,startPose:pose(start,k),endPose:pose(end,out)}).ok,'Intersection admission');
 }
 function overlap(a,b){const u=[a.dx,a.dy],v=[-a.dy,a.dx],w=[b.dx,b.dy],z=[-b.dy,b.dx],x=b.x-a.x,y=b.y-a.y;
  for(const ax of [u,v,w,z]){const dot=q=>Math.abs(q[0]*ax[0]+q[1]*ax[1]);if(Math.abs(x*ax[0]+y*ax[1])>=.28*(dot(u)+dot(w))+.16*(dot(v)+dot(z))-1e-5)return false;}return true;
 }
 let arrivals=0,ghost=null,connector=null;
 for(let t=0;t<3600&&s.status().active;t++){
  for(const e of s.step(1/30).events){check(e.type==='arrived','Unexpected eviction');arrivals++;}
  const active=[...s.ids()].map(id=>s.get(id));
  for(let i=0;i<active.length;i++){
   const a=active[i];if(!ghost||!connector){const cp=s.checkpoint(a.id);if(!ghost&&cp.oldLane>=0&&cp.changeProgress>.25&&cp.changeProgress<.75)ghost=cp;if(!connector&&cp.kind===1)connector=cp;}
   for(let j=i+1;j<active.length;j++){const b=active[j];if(Math.abs(a.pose.x-b.pose.x)>.8||Math.abs(a.pose.y-b.pose.y)>.8)continue;check(!overlap(a.pose,b.pose),'OBB overlap at tick '+t);}
  }
 }
 check(arrivals===32&&s.status().poolUsed===0,'Intersection completion');check(ghost&&connector,'Checkpoint phase coverage');
 for(const cp of [ghost,connector]){const t=createGameTrafficSession(city,300);check(t.restore(1,cp).ok,'Moving checkpoint restore');check(Math.hypot(t.get(1).pose.x-cp.pose.x,t.get(1).pose.y-cp.pose.y)<.02,'Checkpoint displacement');runToArrival(t,1);}
 console.log('PASS 32 trips at four-way junction, sampled OBB, lane-change and connector checkpoints');
}
{
 const net={lanes:[{length:400,junctionIdx:-1},{length:140,junctionIdx:-1}],junctions:[]},table=createBucketedLaneTable(net,1),pool=createGuardedOccupancyPool(1000),ids=[];
 let seed=17;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 check(insertOccBucketed(pool,table,net,0,0,NaN,false)===-1&&pool.freeTop===1000,'NaN consumed pool');check(!setBucketNonEmptyBitSafe(table,0,NaN,true)&&findNextNonEmptyBucketSafe(table,1,NaN)===-1,'NaN bucket');
 for(let t=0;t<2000;t++){
  const r=random();if(r<.42&&ids.length<900){const l=random()<.5?0:1;ids.push(insertOccBucketed(pool,table,net,t,l,random()*net.lanes[l].length,false));}
  else if(ids.length){const i=Math.floor(random()*ids.length),o=ids[i];if(r<.74)updateOccSBucketed(pool,table,o,random()*net.lanes[pool.occLane[o]].length);else{removeOccBucketed(pool,table,net,o);ids.splice(i,1);}}
  for(let l=0;l<2;l++){const a=ids.filter(o=>pool.occLane[o]===l).sort((a,b)=>pool.occS[a]-pool.occS[b]);const s=random()*net.lanes[l].length,nb=queryNeighborsAtSBucketed(pool,table,l,s,{});check(nb.frontOcc===(a.find(o=>pool.occS[o]>=s)??-1)&&nb.rearOcc===(a.filter(o=>pool.occS[o]<s).at(-1)??-1),'Bucket index mismatch');}
 }
 console.log('PASS 2,000 randomized occupancy operations / 4,000 neighbor queries');
}
