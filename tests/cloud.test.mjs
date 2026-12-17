import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

test('private game slots authenticate, isolate owners and reject stale overwrites',async()=>{
 const source=readFileSync(new URL('../supabase/functions/smcity2-cloud/index.ts',import.meta.url),'utf8');
 const blobs=new Map(),paths=[],data=gzipSync('city'),hash=v=>createHash('sha256').update(v).digest('hex');
 let current='a',disabled=false,handle;
 const bucket={
  list:async folder=>({data:[...blobs.keys()].filter(k=>k.startsWith(folder+'/')).map(k=>({name:k.split('/').pop(),updated_at:'today'}))}),
  upload:async(p,b)=>{paths.push(p);blobs.set(p,new Blob([b]));return {data:{path:p}}},
  download:async p=>({data:blobs.get(p)}),remove:async p=>{blobs.delete(p[0]);return {}}
 };
 const fake={storage:{from:()=>bucket},from:t=>({select:()=>({eq:(k,v)=>({maybeSingle:async()=>({data:t.endsWith('sessions')&&v===hash('a'.repeat(64))?{user_id:current,expires_at:'2099-01-01'}:t.endsWith('accounts')?{disabled}:null})})})})};
 new Function('Deno','createClient',stripTypeScriptTypes(source.slice(source.indexOf('\n'))))({env:{get:()=>''},serve:fn=>handle=fn},()=>fake);
 function call(action,rev='empty',slot='1',token='a'.repeat(64)){
  return handle(new Request('https://example.com',{method:'POST',headers:{origin:'https://sumosk.github.io',apikey:source.match(/publishable='([^']+)/)[1],authorization:'Bearer '+token,
    'x-action':action,'x-slot':slot,'x-revision':rev,'content-type':'application/gzip','x-sha256':hash(data)},body:action==='save'?data:null}));
 }
 assert.equal((await call('list','empty','1','')).status,401);
 disabled=true;assert.equal((await call('save')).status,401);disabled=false;
 assert.equal((await call('save','empty','4')).status,400);
 assert.equal((await call('save')).status,200);assert.deepEqual(paths,['smcity2/v1/a/1.json.gz']);
 assert.equal((await call('save')).status,409);
 assert.equal(hash(new Uint8Array(await (await call('load','today')).arrayBuffer())),hash(data));
 current='b';assert.deepEqual((await (await call('list')).json()).slots,[]);
 assert.equal((await call('delete','today')).status,409);
 current='a';assert.equal((await call('delete','today')).status,200);assert.equal(blobs.size,0);
});
