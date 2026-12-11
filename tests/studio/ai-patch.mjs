import {applyPatch,modelDiff,modelFingerprint} from '../../studio/ai-patch.js';
import {ASSETS,SOURCE_REVISION} from '../../supabase/functions/smgame-asset-studio/schema.js';
const assert=(v,msg)=>{if(!v)throw Error(msg)};
const key='home_starter',part={id:'p1',geometry:ASSETS[key].geometries[0],layer:'visual',role:'architecture',color:'#abcdef',finish:'glass',glow:false,x:1,y:1,z:1,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0};
const m={schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,parts:[part,{...part,id:'p2'},{...part,id:'p3',finish:'stone'}]};
const h={patchVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,baseFingerprint:modelFingerprint(m)},call=operations=>applyPatch(m,{...h,operations});
const r=call([{op:'update',match:{finish:'glass'},expectedCount:2,set:{color:'#123456'}},{op:'remove',ids:['p2']},{op:'add',parts:[{...part,id:'p4'}]}]);
assert(m.parts[0].color==='#abcdef'&&m.parts.length===3,'input mutated');
assert(r.parts[0].color==='#123456'&&r.parts[1].id==='p3'&&r.parts[1].color==='#abcdef'&&r.parts[2].id==='p4','patch wrong');
const d=modelDiff(m,r);assert(d.added.length===1&&d.removed.length===1&&d.updated.length===1,'diff wrong');
const bad=[
 {...h,baseFingerprint:'stale',operations:[{op:'remove',ids:['p1']}]},
 {...h,assetKey:'home_mahanakhon',operations:[{op:'remove',ids:['p1']}]},
 {...h,operations:[{op:'update',match:{finish:'glass'},expectedCount:3,set:{color:'#123456'}}]},
 {...h,operations:[{op:'remove',ids:['functional-0']}]},
 {...h,operations:[{op:'update',ids:['p1'],set:{layer:'functional'}}]},
 {...h,operations:[{op:'update',ids:['p1'],set:{id:'new'}}]},
 {...h,operations:[{op:'update',ids:['p1'],set:{sx:-1}}]},
 {...h,operations:[{op:'add',parts:[{...part,id:'p1'}]}]},
 {...h,operations:[{op:'remove',match:{},expectedCount:3}]},
 {...h,operations:[{op:'execute',code:'alert(1)'}]},
 {...h,operations:[{op:'update',ids:['p1'],set:{color:'#123456'}},{op:'remove',ids:['missing']}]}
];
for(const p of bad){let blocked=false;try{applyPatch(m,p)}catch{blocked=true}assert(blocked,'invalid patch accepted');}
assert(m.parts[0].color==='#abcdef','failed patch mutated original');
