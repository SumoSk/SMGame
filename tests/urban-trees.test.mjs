import test from 'node:test';
import assert from 'node:assert/strict';
import {sheet} from '../play/city-rules.js';
import {visitGroveSites} from '../play/urban-trees.js';

// Use the real mesh generator with a straight test shoreline.
globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
globalThis.document={createElement:()=>({getContext:()=>({isPointInPath:(_,x,y)=>y<120})})};
const {landscape,random}=await import('../play/andaman-world.js');
const map={nodes:[],edges:[],lots:[],freeRoads:true};
const owned=new Set(['4:4']);
function sites(plots,x=112,low=false){
 const points=[];
 visitGroveSites(plots,x,112,38,low,random,(x,y,size)=>points.push([x,y,size]));
 return points;
}
function mesh(plots,changes={},edit=false,low=true){
 return landscape({...map,...changes},112,112,23,0,edit,!low,null,0,0,plots).vertices;
}

test('only unlocked plots gain trees, including when a grove crosses the boundary',()=>{
 const added=new Set(['4:4','5:4']);
 const initial=sites(owned);
 assert.ok(initial.length>20);
 assert.deepEqual(sites(new Set()),[]);
 assert.ok(initial.every(([x,y])=>sheet(x,y)==='4:4'));
 const expanded=sites(added);
 assert.ok(expanded.some(([x,y])=>sheet(x,y)==='5:4'));
 assert.deepEqual(expanded.filter(([x,y])=>sheet(x,y)==='4:4'),initial);
 assert.deepEqual(sites(new Set(owned),116),initial);
 assert.ok(sites(owned,112,true).length<initial.length);
});

test('unlocked greenery respects clearings, shoreline, obstacles and construction mode',()=>{
 const source=structuredClone(map);
 const trees=mesh(owned);
 assert.ok(trees.length>0);
 assert.deepEqual(mesh(new Set(owned)),trees);
 assert.equal(mesh(null).length,0);
 assert.equal(mesh(owned,{roadLab:true}).length,0);
 assert.equal(mesh(owned,{},true).length,0);
 assert.equal(mesh(owned,{roadBlocked:()=>true}).length,0);
 const hiddenDecorCells=[];
 for(let x=100;x<125;x++)for(let y=100;y<120;y++)hiddenDecorCells.push(x+':'+y);
 assert.equal(mesh(owned,{hiddenDecorCells}).length,0);
 assert.deepEqual(map,source);
});

test('roads displace trees, and clearing the road restores the same greenery',()=>{
 const street={nodes:[{id:1,x:95,y:110},{id:2,x:130,y:110}],
  edges:[{id:1,startNodeId:1,endNodeId:2,roadType:'large'}]};
 const before=mesh(owned);
 const pavement=mesh(null,street),withTrees=mesh(owned,street);
 assert.ok(withTrees.length>pavement.length);
 assert.ok(withTrees.length-pavement.length<before.length);
 assert.deepEqual(mesh(owned),before);
});

test('locked land keeps the original scenery at normal quality',()=>{
 assert.deepEqual(mesh(new Set(['1:1']),{},false,false),mesh(null,{},false,false));
 assert.ok(mesh(owned,{},false,false).length>mesh(null,{},false,false).length);
});
