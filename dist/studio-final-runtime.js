import {checkModel,PART_KEYS,SOURCE_REVISION} from './studio-final-schema.js';
export function finalFingerprint(m){let h=2166136261;const s=JSON.stringify([m.schemaVersion,m.sourceRevision,m.assetKey,m.parts.map(p=>PART_KEYS.map(k=>p[k]))]);for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return (h>>>0).toString(16).padStart(8,'0')+'-'+s.length;}
export function originalEnvelope(key,capture){return {schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,parts:capture.editable};}
// A missing, invalid or outdated release always uses the original renderer.
// A release record never modifies the functional layer.
export function resolveFinal(key,registry,capture){
 try{
  if(!Object.hasOwn(registry,key))return null;
  const record=registry[key];if(!record||typeof record.active!=='string'||!record.versions||!Object.hasOwn(record.versions,record.active))return null;
  const version=record.versions[record.active];
  if(!version||version.releaseVersion!==1||version.originalFingerprint!==finalFingerprint(originalEnvelope(key,capture))||capture.effects?.length)return null;
  const m=checkModel(version.model);
  if(m.assetKey!==key||!m.parts.length||m.parts.some(p=>!capture.geometries.has(p.geometry)))return null;
  return {id:record.active,parts:m.parts,geometries:capture.geometries};
 }catch{return null;}
}
