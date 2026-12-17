import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {demandRows} from '../sm1/demand-rows.js';
import {pickSignal,signalOutline} from '../play/signal-hit.js';
test('demand uses short names and keeps all three counts in one non-breaking value',()=>{
 const s=demandRows({home:{capacity:690,free:73,deficit:0},work:{capacity:593,free:126,deficit:0},mall:{capacity:224,free:224,deficit:0}},()=> '🏡',k=>k);
 assert.match(s,/>บ้าน<\/span><div class="mini-need-values"><b>690\/617\/0<\/b>/);
 assert.match(s,/>งาน<\/span><div class="mini-need-values"><b>593\/467\/0<\/b>/);
 assert.match(s,/>ห้าง<\/span><div class="mini-need-values"><b>224\/0\/0<\/b>/);
 assert.match(demandRows({home:{capacity:12345,free:1,deficit:5}},()=>'',()=> 'บ้าน'),/12,345\/12,344\/5/);
 const h=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');assert.match(h,/id="r16-demand-single-line"[\s\S]*?white-space:nowrap!important/);
});
test('junction outline and click use same projected center, reject hidden and invalid points',()=>{
 const j={id:1,x:100,y:120};const view={w:500,h:500};const project=p=>({...p,depth:p.hidden?-1:1});
 const hit=pickSignal([j],project,view,101,119);assert.equal(hit,j);
 assert.deepEqual(signalOutline(hit,project,view),{x:82,y:102,size:36});
 assert.equal(signalOutline({...j,hidden:true},project,view),null);
 assert.equal(signalOutline({...j,x:600},project,view),null);
 assert.equal(signalOutline({...j,x:NaN},project,view),null);
});
