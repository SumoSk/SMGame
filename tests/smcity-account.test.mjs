// node --test tests/smcity-account.test.mjs (Node 24). No network or live credentials.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const city=source('play/city.js'),account=source('sm1/account.js'),creator=source('sm1/creator.js');
const edge=stripTypeScriptTypes(source('supabase/functions/smcity2-account/index.ts')).replace(/^import .*/m,'');
test('sign in never registers, registration is explicit and unique, sessions retain owner',async()=>{
 const tables={},activity=[];
 const db={
  rpc:async(name,data)=>{activity.push(data);return {data:true}},
  from(name){
   const list=tables[name]??=[];let rows=list;
   return {
    select(){return this},eq(k,v){rows=rows.filter(r=>r[k]===v);return this},
    maybeSingle(){return {data:rows[0]}},single(){return this.maybeSingle()},
    upsert(){return {}},insert(r){rows=[{id:crypto.randomUUID(),...r}];list.push(...rows);return this},
    delete(){return {eq(k,v){tables[name]=list.filter(r=>r[k]!==v);return {}}}}
   };
  }
 };
 let serve;
 new Function('Deno','createClient',edge)({serve:f=>serve=f,env:{get:()=>''}},()=>db);
 async function call(action,data={},token){
  const headers={origin:'https://sumosk.github.io',apikey:account.match(/const apikey='([^']+)'/)[1]};
  if(token)headers.authorization='Bearer '+token;
  const res=await serve(new Request('https://example.invalid/',{method:'POST',headers,body:JSON.stringify({action,...data})}));
  return {status:res.status,...await res.json()};
 }
 const input={username:'Test',password:'fixture-only'};
 assert.equal((await call('login',input)).status,401);
 assert.equal(tables.smgame_simple_accounts.length,0);
 const registered=await call('register',input);
 assert.equal(registered.created,true);
 assert.equal((await call('register',input)).status,409);
 assert.equal((await call('login',{...input,password:'other'})).status,401);
 const signed=await call('login',{...input,username:'test'});
 assert.equal(signed.created,false);assert.equal(signed.user.id,registered.user.id);
 assert.equal((await call('me',{},signed.token)).user.id,signed.user.id);
 assert.equal((await call('history',{},signed.token)).status,403);
 const event={sessionId:crypto.randomUUID(),visitId:crypto.randomUUID(),visitorId:crypto.randomUUID(),seq:1,activeSeconds:60};
 assert.equal((await call('activity',event,signed.token)).status,200);
 assert.equal(activity[0].p_account,signed.user.id);
 assert.equal((await call('logout',{},signed.token)).status,200);
 assert.equal((await call('activity',event,signed.token)).status,401);
 assert.equal((await call('activity',event)).status,200);
 assert.equal(activity[1].p_account,null);
});
test('single tracker across login, logout, tab background and pagehide',async()=>{
 assert.match(city,/import \{setupCloud,creatorActivity\} from/);
 assert.doesNotMatch(city,/from .*creator\.js/);
 const records=[],events={},data=new Map();let time=0;
 const addEventListener=(k,fn)=>{events[k]=fn};
 const doc={hidden:false,addEventListener};
 const localStorage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 const {creatorActivity:tick,endActivity:end}=new Function('window','document','localStorage','performance','fetch',
  creator.replace(/^import .*/m,'').replaceAll('export ','')+'\nreturn {creatorActivity,endActivity}')(
   {addEventListener},doc,localStorage,{now:()=>time*1000},async(_,req)=>{
    records.push({...JSON.parse(req.body),auth:req.headers.Authorization});return {ok:true,status:200}
   });
 const key='smcity2.session.v1';
 tick({level:1,current:{day:1}});time=10;data.set(key,'a');tick(null,'account');
 time=20;tick({level:1,current:{day:1}});assert.equal(records.length,2);
 time=30;doc.hidden=true;events.visibilitychange();
 time=50;doc.hidden=false;events.visibilitychange();
 time=80;await end();data.delete(key);
 assert.equal(new Set(records.map(r=>r.sessionId)).size,1);
 const first=records.at(-1);assert.equal(first.activeSeconds,60);assert.equal(first.closed,true);
 assert.equal(first.auth,'Bearer a');assert.equal(first.metrics.level,1);
 tick({level:2,current:{day:2}});time=85;data.set(key,'b');tick(null,'account');
 time=90;events.pagehide({persisted:false});
 const last=records.at(-1);assert.notEqual(last.sessionId,first.sessionId);
 assert.equal(last.visitId,first.visitId);assert.equal(last.activeSeconds,10);assert.equal(last.auth,'Bearer b');
});
test('creator loads 667 records including precise cursor, filters accounts and deduplicates visits',async()=>{
 const nodes=new Map();
 class Element{
  constructor(){this.value='';this.dataset={};this.style={};this.children=[]}
  append(...children){this.children.push(...children)}
  replaceChildren(...children){this.children=children}
  addEventListener(k,fn){this[k]=fn}
  setAttribute(k,v){this[k]=v}
  showModal(){this.open=true}
  querySelector(k){if(!nodes.has(k))nodes.set(k,new Element());return nodes.get(k)}
 }
 const doc={createElement:()=>new Element(),body:new Element(),getElementById:()=>null};
 const time='2026-12-20T00:00:00.123456+00:00';
 const rows=Array.from({length:667},(_,i)=>({session_id:i+1,city_visit_id:i<2?'shared':null,
  started_at:time,active_seconds:60,device:'iphone',city:'phuket',display_name:i%2?'member':'ผู้เยี่ยมชม #123',
  simple_account_id:i%2?'a':null,visitor_id:'b'}));
 const calls=[];
 const open=new Function('document','localStorage','Option','attachCreatorSaves','fetch',
  creator.replace(/^import .*/m,'').replaceAll('export ','')+'\nreturn openCreator')(
   doc,{getItem:()=> 'test'},Element,()=>{},async(_,req)=>{
    const v=JSON.parse(req.body);calls.push(v);
    return {ok:true,json:async()=>({developer:true,before:time,rows:v.cursor?rows.slice(500):rows.slice(0,500),
     nextCursor:v.cursor?null:{at:time,id:'cursor'}})}
   });
 await open({username:'sumoskb'},'test');await new Promise(r=>setImmediate(r));
 assert.equal(calls.length,3);assert.equal(calls.at(-1).cursor.at,time);
 const kpi=()=>nodes.get('[data-kpi]').children.map(el=>el.children[1].textContent);
 assert.deepEqual(kpi().slice(0,4),['666','666','1','1']);
 const filter=nodes.get('[data-member]');filter.value='member';filter.input();
 assert.equal(kpi()[1],'333');assert.equal(kpi()[3],'0');
});
