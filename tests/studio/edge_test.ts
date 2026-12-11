import {createHandler} from '../../supabase/functions/smgame-asset-studio/handler.ts';
import {ASSETS,SOURCE_REVISION} from '../../supabase/functions/smgame-asset-studio/schema.js';
const assert=(v:unknown,msg:string)=>{if(!v)throw Error(msg)};
Deno.test('creator authorization and draft lifecycle',async()=>{
 const rows=new Map<string,any>();let writes=0,accesses=0;let allow=true;
 const mock=async (input:string|URL|Request,init?:RequestInit)=>{
  const u=new URL(String(input));const headers=new Headers(init?.headers);
  if(u.pathname.endsWith('/smgame-creator-presence')){accesses++;assert(headers.get('origin')==='https://sumosk.github.io','origin forwarded');return Response.json({developer:allow},{status:allow?200:403});}
  if(u.pathname.includes('/rest/v1/')){assert(headers.get('authorization')==='Bearer service-test','server-only key');if(init?.method==='POST'){writes++;const x=JSON.parse(String(init.body));if(rows.has(x.id))return Response.json([]);rows.set(x.id,x);return Response.json([x]);}
   const id=u.searchParams.get('id')?.slice(3);const key=u.searchParams.get('asset_key')?.slice(3);return Response.json([...rows.values()].filter(x=>(!id||id===x.id)&&key===x.asset_key));}
  throw Error('unexpected request');
 };
 const h=createHandler(k=>({SUPABASE_URL:'https://example.test',SUPABASE_ANON_KEY:'anon-test',SUPABASE_SERVICE_ROLE_KEY:'service-test'} as Record<string,string>)[k],mock as typeof fetch);
 const call=(body:unknown,opts:{origin?:string;auth?:string}={})=>h(new Request('https://example.test/functions/v1/studio',{method:'POST',headers:{Origin:opts.origin??'https://sumosk.github.io',Authorization:opts.auth??'Bearer '+'a'.repeat(64),'Content-Type':'application/json'},body:JSON.stringify(body)}));
 const key='home_starter',part={id:'part-1',geometry:ASSETS[key].geometries[0],layer:'visual',role:'architecture',color:'#abcdef',finish:'matte',glow:false,x:1,y:1,z:1,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0};
 const model={schemaVersion:1,sourceRevision:SOURCE_REVISION,assetKey:key,parts:[part]},requestId='a0000000-0000-4000-8000-000000000001',payload={action:'save',model,requestId};
 assert((await call(payload,{origin:'https://evil.test'})).status===403,'foreign origin');
 assert((await call(payload,{auth:'Bearer wrong'})).status===401,'bad session');
 assert(accesses===0&&writes===0,'unauthorized calls must not reach upstream');
 allow=false;assert((await call(payload)).status===403,'non-creator denied');allow=true;
 assert((await call({...payload,model:{...model,parts:[{...part,layer:'functional'}]}})).status===400,'functional edit denied');
 assert(writes===0,'invalid/unauthorized writes blocked');
 assert((await call(payload)).status===200,'valid write');
 assert((await call(payload)).status===200&&rows.size===1,'retry does not duplicate');
 assert((await call({...payload,model:{...model,parts:[{...part,color:'#000000'}]}})).status===409,'conflicting retry denied');
 assert((await call({action:'list',assetKey:key})).status===200,'list');
 assert((await call({action:'get',assetKey:key,id:requestId})).status===200,'get');
 assert((await call({action:'get',assetKey:'home_mahanakhon',id:requestId})).status===404,'cross-asset lookup denied');
});
