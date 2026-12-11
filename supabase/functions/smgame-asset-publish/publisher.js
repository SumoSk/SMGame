import {checkModel,ASSETS} from './schema.js';
import {BASELINES,GUARD} from './baselines.js';
const repo='https://api.github.com/repos/SumoSk/SMGame';
const path='dist/studio-final-models.js';
const prefix='export const STUDIO_FINAL_MODELS=Object.freeze(';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
export function parseRegistry(text){
 const at=text.indexOf(prefix);if(at<0)throw Error('Registry format changed');
 const rest=text.slice(at+prefix.length).trim();if(!rest.endsWith(');'))throw Error('Registry format changed');
 const r=JSON.parse(rest.slice(0,-2));if(!object(r))throw Error('Invalid registry');
 for(const [key,entry] of Object.entries(r)){if(!Object.hasOwn(ASSETS,key)||!object(entry)||!object(entry.versions)||(entry.active!==null&&!Object.hasOwn(entry.versions,entry.active)))throw Error('Invalid registry entry');}
 return r;
}
export function registryText(registry){return '// Published Studio models. Old versions are retained.\n'+prefix+JSON.stringify(registry,null,2)+');\n'}
export function applyRelease(registry,input){
 const key=input.assetKey;if(!Object.hasOwn(BASELINES,key))throw Error('Asset not supported for publishing');
 const existing=Object.hasOwn(registry,key)?registry[key]:{active:null,versions:{}};
 if(input.expectedActive!==existing.active)throw Error('Published version changed; reload Studio first');
 if(input.action==='rollback'){
  if(input.revisionId!==null&&(!uuid(input.revisionId)||!Object.hasOwn(existing.versions,input.revisionId)))throw Error('Unknown previous version');
  if(input.revisionId!==null){const p=existing.versions[input.revisionId];checkModel(p.model);if(p.model.assetKey!==key||p.originalFingerprint!==BASELINES[key])throw Error('Previous version no longer compatible');}
  if(existing.active===input.revisionId)return false;
  registry[key]={...existing,active:input.revisionId};return true;
 }
 if(input.action!=='publish'||!uuid(input.revisionId))throw Error('Invalid publish request');
 const model=checkModel(input.model);
 if(model.assetKey!==key||!model.parts.length||input.originalFingerprint!==BASELINES[key])throw Error('Model or baseline mismatch');
 // A release must not enlarge beyond original plot bounds at ground level. Full traffic validation remains a separate task.
 if(model.parts.some(p=>p.y<-.15||p.x<0||p.x>ASSETS[key].width||p.z<0||p.z>ASSETS[key].depth))throw Error('Model center outside plot');
 const release={releaseVersion:1,revisionId:input.revisionId,originalFingerprint:BASELINES[key],model};
 if(Object.hasOwn(existing.versions,input.revisionId)){
  if(JSON.stringify(existing.versions[input.revisionId])!==JSON.stringify(release))throw Error('Revision ID already contains a different model');
 }else existing.versions[input.revisionId]=release;
 if(existing.active===input.revisionId)return false;
 registry[key]={...existing,active:input.revisionId};return true;
}
export function makePublisher(env,fetcher){
 return async function publish(input){
  const secret=env('SMGAME_STUDIO_GITHUB_TOKEN');
  if(input.action==='status')return {ready:!!secret};
  if(!secret)throw Error('Publisher not configured: SMGAME_STUDIO_GITHUB_TOKEN');
  const api=async(s,method='GET',body)=>{const r=await fetcher(repo+s,{method,headers:{Authorization:'Bearer '+secret,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'SM-CITY-Studio','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('GitHub request failed ('+r.status+')');return r.json()};
  const ref=await api('/git/ref/heads/main'),head=ref.object.sha,commit=await api('/git/commits/'+head),tree=await api('/git/trees/'+commit.tree.sha+'?recursive=1');
  if(tree.truncated)throw Error('Repository tree too large; manual publish required');
  const entries=new Map(tree.tree.map(e=>[e.path,e.sha]));
  for(const [file,sha] of Object.entries(GUARD))if(entries.get(file)!==sha)throw Error('Game renderer baseline changed; revalidate publisher before releasing');
  const blob=await api('/git/blobs/'+entries.get(path));
  if(blob.encoding!=='base64'||blob.size>6000000)throw Error('Registry too large; use manual release');
  const txt=new TextDecoder().decode(Uint8Array.from(atob(blob.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));
  const registry=parseRegistry(txt),changed=applyRelease(registry,input);
  if(!changed)return {published:true,commit:head,active:registry[input.assetKey]?.active??null,unchanged:true};
  const content=registryText(registry);if(new TextEncoder().encode(content).length>6000000)throw Error('Registry size limit; use manual release');
  const newTree=await api('/git/trees','POST',{base_tree:commit.tree.sha,tree:[{path,mode:'100644',type:'blob',content}]});
  const newCommit=await api('/git/commits','POST',{message:'Studio '+input.action+': '+input.assetKey,tree:newTree.sha,parents:[head]});
  await api('/git/refs/heads/main','PATCH',{sha:newCommit.sha,force:false});
  const verify=await api('/git/ref/heads/main');
  if(verify.object.sha!==newCommit.sha)throw Error('Publish commit could not be verified; check GitHub');
  return {published:true,commit:newCommit.sha,active:registry[input.assetKey].active};
 }
}
