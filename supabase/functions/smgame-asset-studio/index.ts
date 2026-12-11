// Deploy separately only after verifying the existing creator authorization endpoint.
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS'};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return reply({message:'Method not allowed'},405);
 try{
  const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if(!url||!anon||!secret)return reply({message:'Workspace configuration missing'},503);
  const auth=req.headers.get('Authorization');if(!auth?.startsWith('Bearer '))return reply({message:'Unauthorized'},401);
  const access=await fetch(url+'/functions/v1/smgame-creator-presence',{method:'POST',headers:{Authorization:auth,apikey:anon,'Content-Type':'application/json'},body:JSON.stringify({action:'access'})});
  if(!access.ok||(await access.json()).developer!==true)return reply({message:'Forbidden'},403);
  const raw=await req.text();if(raw.length>4000000)return reply({message:'Payload too large'},413);
  const input=JSON.parse(raw),key=input.action==='save'?input.model?.assetKey:input.assetKey;
  if(typeof key!=='string'||! /^[a-z][a-z0-9_]{1,79}$/.test(key))return reply({message:'Invalid asset'},400);
  const table=url+'/rest/v1/smgame_asset_studio_revisions',headers={apikey:secret,Authorization:'Bearer '+secret,'Content-Type':'application/json'};
  const q=new URL(table);q.searchParams.set('asset_key','eq.'+key);
  if(input.action==='list'){q.searchParams.set('select','id,created_at,source_revision');q.searchParams.set('order','created_at.desc');q.searchParams.set('limit','50');const r=await fetch(q,{headers});if(!r.ok)return reply({message:'Unable to list drafts'},502);return reply({revisions:await r.json()});}
  if(input.action==='get'){if(typeof input.id!=='string'||! /^[0-9a-f-]{36}$/i.test(input.id))return reply({message:'Invalid revision'},400);q.searchParams.set('id','eq.'+input.id);q.searchParams.set('select','model');const r=await fetch(q,{headers});if(!r.ok)return reply({message:'Unable to read draft'},502);const rows=await r.json();return rows.length?reply({model:rows[0].model}):reply({message:'Revision not found'},404);}
  if(input.action==='save'){const m=input.model;if(m?.schemaVersion!==1||typeof m.sourceRevision!=='string'||! /^[0-9a-f]{40}$/.test(m.sourceRevision)||!Array.isArray(m.parts)||m.parts.length>20000||m.parts.some((p:any)=>!p||p.layer!=='visual'))return reply({message:'Invalid draft'},400);
   const r=await fetch(table,{method:'POST',headers:{...headers,Prefer:'return=minimal'},body:JSON.stringify({asset_key:key,source_revision:m.sourceRevision,model:m})});return r.ok?reply({saved:true}):reply({message:'Unable to save draft'},502);}
  return reply({message:'Unknown action'},400);
 }catch{return reply({message:'Workspace request failed'},500);}
});
