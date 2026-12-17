import test from 'node:test';
import assert from 'node:assert/strict';
import {createRoadNetwork,addNode,addEdge,rebuildNetwork} from '../core/road-network.js?v=gw4ghost';
import {hasJunctionConflict,createOccupancyPool,insertOccSorted} from '../core/traffic-kernel.js?v=gw4ghost';
test('unsigned bit 31 is a conflict',()=>{
  assert.equal(hasJunctionConflict({junctions:[{connectors:[],activeBits:Uint32Array.of(0x80000000)}]},{junctionIdx:0,connectorBit:0,conflictBits:Uint32Array.of(0x80000000)}),true);
});
test('six-arm junction retains all 30 directed non-U-turn pairs',()=>{
 const n=createRoadNetwork();addNode(n,0,0);
 for(let i=0;i<6;i++){const a=i*Math.PI/3;addNode(n,30*Math.cos(a),30*Math.sin(a));addEdge(n,1,i+2,'large');}
 rebuildNetwork(n);
 const pairs=new Set(n.junctions[0].connectors.map(i=>n.edgeGroups[n.lanes[i].fromGroupId].edgeId+'>'+n.edgeGroups[n.lanes[i].toGroupId].edgeId));
 for(let i=1;i<=6;i++)for(let j=1;j<=6;j++)if(i!==j)assert(pairs.has(i+'>'+j));
});
test('ten-arm junction safely blocks overflow conflicts above bit 64',()=>{
  const n=createRoadNetwork(); addNode(n,0,0);
  for(let i=0;i<10;i++){let a=i*Math.PI/5;addNode(n,30*Math.cos(a),30*Math.sin(a));addEdge(n,1,i+2,'large');}
  rebuildNetwork(n);const j=n.junctions[0];assert(j.connectors.length>64);
  const hi=65,other=j.connectors.findIndex((_,i)=>i!==hi&&((n.lanes[j.connectors[hi]].conflictBits[i>>>5]>>>(i&31))&1));assert(other>=0);insertOccSorted(createOccupancyPool(4),n,0,j.connectors[hi],0,false);assert(hasJunctionConflict(n,n.lanes[j.connectors[other]]));
});

import {tests} from '../render/regression.js?v=gw4ghost';
for(const [name,fn] of tests)test(name,()=>{fn()});
