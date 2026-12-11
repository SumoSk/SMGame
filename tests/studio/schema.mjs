import {checkModel,ASSETS,SOURCE_REVISION} from '../../supabase/functions/smgame-asset-studio/schema.js';
const assert=(v,msg)=>{if(!v)throw Error(msg)};
const key='home_starter',part={id:'new-test',geometry:ASSETS[key].geometries[0],layer:'visual',role:'architecture',color:'#abcdef',finish:'matte',glow:false,x:1,y:1,z:1,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0};
const model={schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,parts:[part]};
assert(checkModel(model)===model,'valid model');
const bad=[{...model,assetKey:'unknown'},{...model,sourceRevision:'bad'},...['functional','other'].map(layer=>({...model,parts:[{...part,layer}]})),{...model,parts:[{...part,geometry:'g999'}]},{...model,parts:[{...part,sx:-1}]},{...model,parts:[part,part]},{...model,parts:[{...part,code:'alert(1)'}]},{...model,parts:[{...part,x:999}]},{...model,parts:Array(9999).fill(part)}];
for(const m of bad){let rejected=false;try{checkModel(m)}catch{rejected=true}assert(rejected,'invalid model accepted');}
console.log('Studio schema: valid model and '+bad.length+' rejected cases; '+Object.keys(ASSETS).length+' asset keys');
