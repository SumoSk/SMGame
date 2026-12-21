import test from 'node:test';
import assert from 'node:assert/strict';
import {garageView,signalStore,checkoutView} from '../sm1/tech-store.js';

const d={money:500000,ai:1,signals:[],garage:{population:[0,2,0,0],drivers:[{trait:1,id:4,key:'fly'}]},
 vehicles:[{},{fly:1},{},{}],assigned:[{},{fly:1},{},{}]};
test('Technology store payment choices and driver selection',t=>{
 const original=globalThis.document;
 t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
 globalThis.document={documentElement:{lang:'th'}};
 const fly=garageView(d,'fly');
 assert.match(fly,/data-tech-key="fly" data-tech-trait="1" disabled/);
 assert.match(fly,/ขาดอีก ฿500,000/);
 assert.match(fly,/data-f1-driver="4"/);
 assert.match(garageView(d,'speed',0),/data-tech-trait="0" disabled/);
 assert.doesNotMatch(garageView(d,'smart',1),/disabled/);
 assert.match(signalStore(d),/ยังไม่มีแยก/);
 assert.match(signalStore({...d,signals:[{id:6,approaches:[{queue:2},{queue:3}]}]}),/รถรอ 5 คัน/);
 const free=checkoutView(d,6,true);
 assert.match(free,/id="confirmAiCredit" >/);
 assert.match(free,/id="confirmDialog" disabled/);
 globalThis.document.documentElement.lang='en';
 const cash=checkoutView({...d,ai:0,money:1000000},6,false);
 assert.doesNotMatch(cash,/confirmAiCredit|disabled/);
 assert.match(cash,/Junction #6/);
 assert.match(cash,/Pay ฿1,000,000/);
});
