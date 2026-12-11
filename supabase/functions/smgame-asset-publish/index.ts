import {makePublisher} from './publisher.js';
const allowed=o=>o==='https://sumosk.github.io'||(typeof o==='string'&&/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o));
Deno.serve(async req=>{
 const origin=req.headers.get('Origin');const headers={'Access-Control-Allow-Origin':allowed(origin)?origin:'https://sumosk.github.io','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
 const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
 if(!allowed(origin))return reply({message:'Origin not allowed'},403);
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(req.method!=='POST')return reply({message:'Method not allowed'},405);
 try{
  const auth=req.headers.get('Authorization');if(!auth||auth.length>16391||!/^Bearer (?:[a-f0-9]{64}|[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.test(auth))return reply({message:'Unauthorized'},401);
  const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY');
  const access=await fetch(url+'/functions/v1/smgame-creator-presence',{method:'POST',headers:{Authorization:auth,apikey:anon,'Content-Type':'application/json',Origin:origin},body:'{"action":"access"}',signal:AbortSignal.timeout(10000)});
  if(!access.ok||(await access.json()).developer!==true)return reply({message:'Forbidden'},403);
  const reader=req.body?.getReader();if(!reader)return reply({message:'Missing body'},400);
  const chunks=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();return reply({message:'Payload too large'},413)}chunks.push(value)}
  const bytes=new Uint8Array(size);let pos=0;for(const chunk of chunks){bytes.set(chunk,pos);pos+=chunk.byteLength}
  let input;try{input=JSON.parse(new TextDecoder().decode(bytes))}catch{return reply({message:'Invalid JSON'},400)}
  if(!input||!['status','publish','rollback'].includes(input.action))return reply({message:'Unknown action'},400);
  const out=await makePublisher(name=>Deno.env.get(name),fetch)(input);return reply(out);
 }catch(e){return reply({message:e instanceof Error?e.message:'Publisher failed'},400)}
});
