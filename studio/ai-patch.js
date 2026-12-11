import {checkModel,PART_KEYS} from '../supabase/functions/smgame-asset-studio/schema.js';
const fields=PART_KEYS.filter(k=>!['id','layer'].includes(k)), own=(o,k)=>Object.hasOwn(o,k), obj=o=>o!==null&&typeof o==='object'&&!Array.isArray(o);
const exact=(o,req,opt=[])=>obj(o)&&req.every(k=>own(o,k))&&Object.keys(o).every(k=>req.includes(k)||opt.includes(k));
export function modelFingerprint(m){let h=2166136261;const s=JSON.stringify([m.schemaVersion,m.sourceRevision,m.assetKey,m.parts.map(p=>PART_KEYS.map(k=>p[k]))]);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16).padStart(8,'0')+'-'+s.length;}
export function modelDiff(a,b){const old=new Map(a.parts.map(p=>[p.id,p])),next=new Set(b.parts.map(p=>p.id));return {added:b.parts.filter(p=>!old.has(p.id)).map(p=>p.id),removed:a.parts.filter(p=>!next.has(p.id)).map(p=>p.id),updated:b.parts.filter(p=>old.has(p.id)&&PART_KEYS.some(k=>p[k]!==old.get(p.id)[k])).map(p=>({id:p.id,fields:PART_KEYS.filter(k=>p[k]!==old.get(p.id)[k])}))};}
export function applyPatch(m,p){
 checkModel(m);
 if(!exact(p,['patchVersion','sourceRevision','assetKey','baseFingerprint','operations'])||p.patchVersion!==1||p.sourceRevision!==m.sourceRevision||p.assetKey!==m.assetKey||p.baseFingerprint!==modelFingerprint(m))throw Error('Patch belongs to a different or stale draft');
 if(!Array.isArray(p.operations)||!p.operations.length||p.operations.length>512)throw Error('Invalid operation count');
 let parts=m.parts.map(v=>({...v}));const used=new Set(parts.map(v=>v.id));
 for(const op of p.operations){
  if(!obj(op))throw Error('Invalid operation');
  if(op.op==='add'){
   if(!exact(op,['op','parts'])||!Array.isArray(op.parts)||!op.parts.length)throw Error('Invalid add');
   for(const v of op.parts){if(!obj(v)||typeof v.id!=='string'||used.has(v.id))throw Error('Duplicate or invalid new ID');used.add(v.id);parts.push({...v});}
  }else if(op.op==='update'||op.op==='remove'){
   if(!exact(op,op.op==='update'?['op','set']:['op'],['ids','match','expectedCount'])||own(op,'ids')===own(op,'match'))throw Error('Invalid operation fields');
   let found;
   if(own(op,'ids')){if(!Array.isArray(op.ids)||!op.ids.length||op.ids.some(v=>typeof v!=='string')||new Set(op.ids).size!==op.ids.length)throw Error('Invalid IDs');const ids=new Set(op.ids);found=parts.filter(v=>ids.has(v.id));if(found.length!==ids.size)throw Error('Unknown or locked part ID');}
   else{if(!obj(op.match)||!Object.keys(op.match).length||Object.keys(op.match).some(k=>!['id',...fields].includes(k)))throw Error('Invalid exact match');found=parts.filter(v=>Object.entries(op.match).every(([k,x])=>v[k]===x));if(!found.length||!Number.isInteger(op.expectedCount)||op.expectedCount!==found.length)throw Error('Match count differs');}
   const ids=new Set(found.map(v=>v.id));
   if(op.op==='remove')parts=parts.filter(v=>!ids.has(v.id));
   else{if(!obj(op.set)||!Object.keys(op.set).length||Object.keys(op.set).some(k=>!fields.includes(k)))throw Error('Cannot edit ID, layer or unknown field');parts=parts.map(v=>ids.has(v.id)?{...v,...op.set}:v);}
  }else throw Error('Unsupported operation');
  checkModel({...m,parts});
 }
 return checkModel({...m,parts});
}
