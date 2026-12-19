import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CATALOG,lotSlots} from '../core/catalog.js';
import {gates,halfRoad} from '../core/plots.js';
import {frontageRow} from '../play/grid.js';
import {parkingLayout,parkingRows,parkingMedian,paintParkingLot} from '../render/parking-lot.js';
import {cityZoom,cityStartScale,minCityScale,MAX_CITY_SCALE} from '../render/camera.js';
import {cityDay} from '../render/city-day.js';
import {validateCitySave,readCitySave,writeCitySave} from '../play/local-save.js';

test('R37 all gates and rows use the simulation coordinates on every road width',()=>{
 const types=Object.values(CATALOG);
 assert.equal(types.length,41);
 for(const t of types){
  const l={key:t.key,x:21,y:23,id:5,angle:0};
  const slots=lotSlots(l),before=structuredClone(slots),rows=parkingRows(slots);
  assert.equal(rows.reduce((n,r)=>n+r.count,0),t.parkingCapacity);
  const median=parkingMedian(t);
  if(median)assert.ok(median.left>t.frontageEntranceU+.65&&median.right<t.frontageExitU-.65);
  for(const road of ['small','medium','large','oneway']){
   const gap=frontageRow(road)-halfRoad(road);
   const g=parkingLayout(t,gap);
   assert.ok(g.reach>=t.plotHeight+gap&&g.reach<t.plotHeight+gap+.065);
   for(const a of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    l.angle=a;
    const ref=gates(l);
    for(const d of g.gates){
     const point=d.sign<0?ref.entry:ref.exit;
     const u=(point.x-l.x)*Math.cos(a)+(point.y-l.y)*Math.sin(a)+t.plotWidth/2;
     assert.ok(Math.abs(d.u-u)<1e-6&&d.left<u-.18&&d.right>u+.18);
    }
   }
   let levels=0,arrows=0;
   const finite=(...xs)=>{if(!xs.every(Number.isFinite))assert.fail(t.key+' non-finite paint')};
   const ctx={fillRect:finite,beginPath(){},closePath(){},lineTo:finite,moveTo:finite,quadraticCurveTo:finite,
    save(){levels++},restore(){levels--},rotate(x){finite(x);arrows++},scale:finite,translate:finite,stroke(){},fill(){}};
   for(const px of [7,24,72])paintParkingLot(ctx,t,slots,gap,px);
   assert.ok(arrows>=9&&levels===0);
  }
  assert.deepEqual(slots,before);
 }
});

test('R37 time follows HUD minutes with smooth dawn, evening, lights, midnight and late-night occupancy',()=>{
 assert.deepEqual(cityDay(720),[0,0,0,0]);
 assert.equal(cityDay(1200)[2],1);
 assert.equal(cityDay(1440)[3],1);
 assert.ok(cityDay(360)[1]>.6&&cityDay(1080)[1]>.6);
 for(let i=0;i<1440;i++){
  const a=cityDay(i),b=cityDay(i+1);
  assert.deepEqual(a,cityDay(i+1440));
  assert.deepEqual(a,cityDay(i+.95));
  assert.ok(a.every((v,j)=>v>=0&&v<=1&&Math.abs(v-b[j])<.04));
 }
});

test('R37 ordinary zoom is bounded on desktop/portrait/landscape, and max zoom saves round trip',()=>{
 for(const [w,h] of [[390,844],[932,430],[1366,768],[1920,1080],[2560,1440]]){
  const lo=cityZoom(.01,w,h);
  assert.equal(lo,minCityScale(w,h));
  assert.ok(lo>=3&&lo<cityStartScale(w,h));
  assert.equal(cityZoom(999,w,h),190);
  assert.equal(cityZoom(76,w,h),76);
 }
 let text;
 const storage={setItem(k,s){text=s},getItem(){return text}};
 const map={roadStyle:'smcity',nodes:[{id:1,x:195,y:-8},{id:2,x:195,y:55}],edges:[{id:1,startNodeId:1,endNodeId:2,roadType:'large'}],lots:[]};
 for(const scale of [.08,76,MAX_CITY_SCALE]){
  const camera={center:{x:195,y:48},scale,yaw:.52,tilt:.71};
  writeCitySave({map,camera,seconds:110,speed:1},storage);
  const copy=readCitySave(storage);
  assert.deepEqual(copy.camera,camera);
  copy.camera.scale=MAX_CITY_SCALE+1;
  assert.equal(validateCitySave(copy),false);
 }
});

test('R37 every plot produces finite world-space lighting and keeps lamp posts clear of both openings',async()=>{
 const {document,Path2D}=globalThis;
 globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){} bezierCurveTo(){}};
 globalThis.document={createElement:()=>({getContext:()=>({})})};
 try{
  const {landscape}=await import('../play/andaman-world.js');
  for(const t of Object.values(CATALOG)){
   const l={key:t.key,id:1,x:0,y:0,angle:0};
   const map={nodes:[],edges:[],lots:[l]};
   const v=landscape(map,0,0,20,1,false,false);
   assert.ok(v.lights.length>=15&&v.lights.every(Number.isFinite)&&v.lights.length%5===0);
   assert.ok(v.vertices.every(Number.isFinite));
   assert.deepEqual(v.lights,landscape(map,0,0,20,1,false,false).lights);
  }
  // First streetlight would otherwise land on the home entry at x=2.5.
  const l={key:'home_starter',id:1,x:3.8,y:-2.625,angle:0,frontageGap:.215};
  const map={nodes:[{id:1,x:0,y:0},{id:2,x:18,y:0}],edges:[{startNodeId:1,endNodeId:2,roadType:'medium'}],lots:[]};
  const hasLamp=()=>{const v=landscape(map,0,0,20,1,false,false).vertices;
   for(let i=0;i<v.length;i+=12)if(Math.abs(v[i]-2.5)<.023&&Math.abs(v[i+1]+.98)<.023&&Math.abs(v[i+2]-1.29)<.01)return true;
   return false};
  assert.equal(hasLamp(),true);map.lots.push(l);assert.equal(hasLamp(),false);
 }finally{Object.assign(globalThis,{document,Path2D});}
});
