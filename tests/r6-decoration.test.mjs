import test from 'node:test';import assert from 'node:assert/strict';
import {DECORATION_KEYS,appendDecoration,visibleDecorations,validDecorationState,decorationPoint,strokePoints} from '../sm1/decoration.js';
import modelData from '../sm1/decoration-models.js';
import {extraDecorationModels} from '../sm1/extra-decoration-models.js';
import {starterCity,planRoad} from '../play/roads.js';import {validateCitySave} from '../play/local-save.js';import {packCity,unpackCity} from '../play/cloud-codec.js';
test('all 157 SM1, coastal and restored legacy decoration model keys produce finite indexed geometry, near and far',()=>{
 assert.equal(DECORATION_KEYS.length,157);
 for(const key of ['restaurant_table','restaurant_menu','restaurant_lantern','mall_solar_panels','mall_air_conditioner','pub_bar','pub_stage','pub_neon_sign','pub_dance_floor','pub_drink_kiosk','pub_speaker','pub_dj_table','shop_display_case','shop_product_shelf','shop_rest_bench','industrial_pavilion'])assert.ok(DECORATION_KEYS.includes(key),key);
 for(const detail of [true,false])for(const kind of DECORATION_KEYS){const mesh={v:new Float32Array(12),i:new Uint32Array(3),n:0,m:0};appendDecoration(mesh,{x:195,y:40,rotation:1,kind},detail);assert.ok(mesh.n>0&&mesh.m>0,kind);assert.ok(mesh.v.subarray(0,mesh.n).every(Number.isFinite),kind);assert.ok(mesh.i.subarray(0,mesh.m).every(i=>i<mesh.n/12),kind);}
});

test('restored legacy props stay within realistic 1.7 m human-scale heights',()=>{
 const human=1.7/8,models=extraDecorationModels();
 for(const [name,instances] of Object.entries(models)){
  let low=Infinity,high=-Infinity;
  for(const [id,m] of instances){
   const g=modelData.geos[id];
   for(let i=0;i<g.p.length;i+=3){
    const y=m[1]*g.p[i]+m[5]*g.p[i+1]+m[9]*g.p[i+2]+m[13];
    low=Math.min(low,y);high=Math.max(high,y);
   }
  }
  assert.ok(high-low<=(name==='industrial_pavilion'?2.8/8:human*1.1),name+' exceeds the 1.7 m person reference');
 }
});

test('decoration survives road edit, local validation and cloud serialization',async()=>{
 const map={...starterCity(),decorations:[{x:200,y:40,kind:'fountain',rotation:2}],hiddenDecorCells:['200:42']};
 const next=planRoad(map,{x:195,y:55},{x:210,y:55},'medium').map;assert.deepEqual(next.decorations,map.decorations);assert.deepEqual(next.hiddenDecorCells,map.hiddenDecorCells);
 const save={version:1,map:next,seconds:0,speed:1,camera:{center:{x:195,y:40},scale:10,yaw:0,tilt:.7}};assert.ok(validateCitySave(save));assert.deepEqual(await unpackCity(await packCity(save)),save);
 assert.equal(validDecorationState({...map,decorations:[{x:Infinity,y:2,kind:'fountain',rotation:0}]}),false);
 assert.equal(validDecorationState({...map,decorations:[{x:0,y:2,kind:'absent',rotation:0}]}),false);
 assert.deepEqual(decorationPoint({x:201.3,y:44.9},true),{x:201.5,y:44.5});assert.deepEqual(decorationPoint({x:201.321,y:44.995},false),{x:201.32,y:45});
 const p=strokePoints({x:200,y:40},{x:210,y:40});assert.equal(p.length,6);assert.ok(strokePoints({x:200,y:40},{x:210,y:40},true).length>p.length);
});

test('decoration atlas protects memory without removing objects from the saved city',()=>{
 const items=Array.from({length:4000},(_,i)=>({x:195+i%5,y:40,kind:'temple_ubosot',rotation:0}));
 const result=visibleDecorations(items,195,40,50,true,450000);assert.ok(result.length>0&&result.length<items.length);assert.equal(items.length,4000);
 const mesh={v:new Float32Array(12),i:new Uint32Array(3),n:0,m:0};for(const d of result)appendDecoration(mesh,d.item,d.detail);assert.ok(mesh.n/12<=450000);
});
