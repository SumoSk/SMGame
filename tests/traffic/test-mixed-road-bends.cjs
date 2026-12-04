'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../../dist/game.js'),'utf8');
const start=source.indexOf('const ROAD_MIXED_BEND_ERROR='),end=source.indexOf('function checkRoad(cells,type)',start);
assert(start>=0&&end>start);
const id=(x,y)=>y*300+x,xy=n=>[n%300,Math.floor(n/300)],ROADS={small:{lanes:2},medium:{lanes:4},large:{lanes:8}};
const {roadMixedBendError,ROAD_MIXED_BEND_ERROR}=new Function('xy','ROADS',source.slice(start,end)+';return {roadMixedBendError,ROAD_MIXED_BEND_ERROR}')(xy,ROADS);
function graph(){return new Map();}
const cells=points=>points.map(([x,y])=>id(x,y));
function line(r,points,type){
 const ns=cells(points);
 for(const n of ns)if(!r.has(n))r.set(n,{type,links:new Set()});
 for(let i=1;i<ns.length;i++){r.get(ns[i-1]).links.add(ns[i]);r.get(ns[i]).links.add(ns[i-1]);}
 return ns;
}
const horizontal=(a,b,y=100)=>Array.from({length:b-a+1},(_,i)=>[a+i,y]);
const vertical=(a,b,x=100)=>Array.from({length:b-a+1},(_,i)=>[x,a+i]);
let count=0;
for(const [a,b] of [['small','medium'],['medium','small'],['medium','large'],['large','medium'],['small','large'],['large','small']]){
 for(const distance of [0,1,2,3,4,5]){
  const r=graph();line(r,horizontal(90,100),a);line(r,vertical(100,100+distance),a);
  const expected=distance-(ROADS[b].lanes>ROADS[a].lanes&&distance>0?1:0);
  const result=roadMixedBendError(r,cells(vertical(100+distance,108)),b);
  assert.equal(result,expected<3?ROAD_MIXED_BEND_ERROR:null,a+'→'+b+' distance '+distance);
  assert.equal(r.get(id(100,100)).type,a);count++;
 }
 const straight=graph();line(straight,horizontal(90,100),a);assert.equal(roadMixedBendError(straight,cells(horizontal(100,110)),b),null);count++;
 const same=graph();line(same,horizontal(90,100),a);assert.equal(roadMixedBendError(same,cells(vertical(100,110)),a),null);count++;
 for(const d of [1,2,3,4,5]){
  const r=graph();line(r,horizontal(90,100),a);line(r,horizontal(101,100+d),b);
  r.get(id(100,100)).links.add(id(101,100));r.get(id(101,100)).links.add(id(100,100));
  assert.equal(roadMixedBendError(r,cells(vertical(100,110,100+d)),b),d-1<3?ROAD_MIXED_BEND_ERROR:null,'new bend '+a+'→'+b+' d='+d);count++;
 }
}
{const r=graph();line(r,horizontal(90,110),'large');assert.equal(roadMixedBendError(r,cells(vertical(100,110)),'medium'),null);line(r,vertical(100,110),'medium');assert.equal(roadMixedBendError(r,cells(vertical(90,100)),'medium'),null);count+=2;}
{const r=graph();line(r,horizontal(90,100),'medium');line(r,vertical(101,107),'large');r.get(id(100,100)).links.add(id(100,101));r.get(id(100,101)).links.add(id(100,100));assert.equal(roadMixedBendError(r,cells(horizontal(80,90)),'medium'),null);assert.equal(roadMixedBendError(r,cells(vertical(107,110)),'large'),null);count+=2;}
// Upgrade one tile on an existing bend or on its approach.
{const r=graph();line(r,horizontal(90,100),'small');line(r,vertical(100,110),'small');assert.equal(roadMixedBendError(r,[id(100,100)],'medium'),ROAD_MIXED_BEND_ERROR);assert.equal(roadMixedBendError(r,[id(100,102)],'medium'),ROAD_MIXED_BEND_ERROR);assert.equal(roadMixedBendError(r,[id(100,104)],'medium'),null);count+=3;}
console.log('Mixed road bend and three-block transition regression passed: '+count+' cases.');
