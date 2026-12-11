import {checkModel,ASSETS,SOURCE_REVISION} from './schema.js';
// Custom game sessions require the existing server-side creator check, not a client role flag.
const originAllowed=(origin:string|null)=>origin==='https://sumosk.github.io'||(origin!==null&&/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
const corsFor=(origin:string|null)=>({'Access-Control-Allow-Origin':originAllowed(origin)?origin!:'https://sumosk.github.io','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Vary':'Origin'});
const validUuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function createHandler(env:(name:string)=>string|undefined, fetcher:typeof fetch){
 return async(req:Request)=>{
 const origin=req.headers.get('Origin'),cors=corsFor(origin);
 const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
 if(!originAllowed(origin))return reply({message:'Origin not allowed'},403);
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({message:'Method not allowed'},405);
 try{
  const url=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),secret=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anon||!secret)return reply({message:'Workspace configuration missing'},503);
  const auth=req.headers.get('Authorization');
  // Both legacy Supabase Auth JWT and custom game sessions are validated by creator-presence.
  if(!auth||auth.length>16391||!/^Bearer (?:[a-f0-9]{64}|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.test(auth))return reply({message:'Unauthorized'},401);
  const access=await fetcher(url+'/functions/v1/smgame-creator-presence',{method:'POST',headers:{Authorization:auth,apikey:anon,'Content-Type':'application/json',Origin:origin!},body:JSON.stringify({action:'access'}),signal:AbortSignal.timeout(10000)});
  if(!access.ok||(await access.json()).developer!==true)return reply({message:'Forbidden'},403);
  // Stream cap, rather than trusting Content-Length alone.
  const cap=2000000,reader=req.body?.getReader();if(!reader)return reply({message:'Missing body'},400);
  const chunks:Uint8Array[]=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>cap){await reader.cancel();return reply({message:'Payload too large'},413);}chunks.push(value);}
  const all=new Uint8Array(size);let pos=0;for(const chunk of chunks){all.set(chunk,pos);pos+=chunk.byteLength;}
  let input:any;try{input=JSON.parse(new TextDecoder().decode(all));}catch{return reply({message:'Invalid JSON'},400);}
  if(!input||typeof input!=='object'||Array.isArray(input))return reply({message:'Invalid body'},400);
  const key=input.action==='save'?input.model?.assetKey:input.assetKey;
  if(typeof key!=='string'||!Object.hasOwn(ASSETS,key))return reply({message:'Invalid asset'},400);
  const table=url+'/rest/v1/smgame_asset_studio_revisions',headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  const q=new URL(table);q.searchParams.set('asset_key','eq.'+key);
  if(input.action==='list'){q.searchParams.set('select','id,created_at,source_revision');q.searchParams.set('order','created_at.desc,id.desc');q.searchParams.set('limit','50');const r=await fetcher(q,{headers});if(!r.ok)return reply({message:'Unable to list drafts'},502);return reply({revisions:await r.json()});}
  if(input.action==='get'){if(!validUuid(input.id))return reply({message:'Invalid revision'},400);q.searchParams.set('id','eq.'+input.id);q.searchParams.set('select','model');const r=await fetcher(q,{headers});if(!r.ok)return reply({message:'Unable to read draft'},502);const rows=await r.json();return rows.length?reply({model:rows[0].model}):reply({message:'Revision not found'},404);}
  if(input.action==='save'){
   if(!validUuid(input.requestId))return reply({message:'Invalid request ID'},400);
   let m;try{m=checkModel(input.model);}catch(e){return reply({message:e instanceof Error?e.message:'Invalid draft'},400);}
   const write=new URL(table);write.searchParams.set('on_conflict','id');
   const r=await fetcher(write,{method:'POST',headers:{...headers,Prefer:'resolution=ignore-duplicates,return=representation'},body:JSON.stringify({id:input.requestId,asset_key:key,source_revision:SOURCE_REVISION,model:m})});
   if(!r.ok)return reply({message:'Unable to save draft'},502);
   const inserted=await r.json();if(inserted.length)return reply({saved:true,id:input.requestId});
   q.searchParams.set('id','eq.'+input.requestId);q.searchParams.set('select','model');
   const prior=await fetcher(q,{headers});if(!prior.ok)return reply({message:'Unable to verify retry'},502);
   const rows=await prior.json();
   // JSONB may reorder object fields. Canonicalize recursively for idempotency checks.
   const canonical=(v:any):string=>v&&typeof v==='object'?Array.isArray(v)?'['+v.map(canonical).join(',')+']':'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}':JSON.stringify(v);
   return rows.length&&canonical(rows[0].model)===canonical(m)?reply({saved:true,id:input.requestId}):reply({message:'Revision conflict'},409);
  }
  return reply({message:'Unknown action'},400);
 }catch{return reply({message:'Workspace request failed'},500);}
 };
}
