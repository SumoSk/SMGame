import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const storage=db.storage.from('smcity-city-saves');
const appKey='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const newRoot='smcity2/v1',oldRoots=['legacy','simple'];
const originOK=(s:string|null)=>s==='https://sumosk.github.io'||!!s&&/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(s);
async function adminAllowed(token:string){
 if(!/^[a-f0-9]{64}$/i.test(token))return false;
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
 const s=await db.from('smgame_simple_sessions').select('user_id,expires_at').eq('token_hash',hash).maybeSingle();
 if(s.error||!s.data||!(Date.parse(s.data.expires_at)>Date.now()))return false;
 const a=await db.from('smgame_simple_accounts').select('id,username,disabled').eq('id',s.data.user_id).maybeSingle();
 if(a.error||!a.data||a.data.disabled||a.data.username.toLowerCase()!=='sumoskb')return false;
 const r=await db.from('smgame_creator_roles').select('role').eq('user_id',a.data.id).eq('role','developer').maybeSingle();
 return !r.error&&r.data?.role==='developer';
}
async function entries(prefix:string){
 const all:any[]=[];for(let offset=0;;offset+=100){
  const {data,error}=await storage.list(prefix,{limit:100,offset,sortBy:{column:'name',order:'asc'}});
  if(error||!data)throw Error('อ่านรายการไฟล์ไม่ได้');all.push(...data);if(data.length<100)return all;
 }
}
async function oldFiles(){
 const files:string[]=[];
 for(const prefix of oldRoots){for(const folder of await entries(prefix)){
  if(folder.id!==null||!UUID.test(folder.name))throw Error('พบโครงสร้างเซฟเก่าที่ไม่ตรงกับรูปแบบ หยุดลบเพื่อความปลอดภัย');
  const dir=prefix+'/'+folder.name;
  for(const file of await entries(dir)){
   if(!file.id||!file.name||file.name.includes('/')||file.name==='.'||file.name==='..')throw Error('พบไฟล์เก่าที่ไม่ตรงกับรูปแบบ');
   files.push(dir+'/'+file.name);
  }
 }}
 return files;
}
async function listNew(){
 const rows:any[]=[];
 const folders=(await entries(newRoot)).filter(x=>x.id===null&&UUID.test(x.name));
 for(let i=0;i<folders.length;i+=8){
  const chunk=folders.slice(i,i+8);
  await Promise.all(chunk.map(async folder=>{
   const [a,files]=await Promise.all([db.from('smgame_simple_accounts').select('username').eq('id',folder.name).maybeSingle(),entries(newRoot+'/'+folder.name)]);
   if(a.error)throw Error('อ่านชื่อบัญชีไม่ได้');
   for(const file of files)if(file.id&&/^[123]\.json\.gz$/.test(file.name))rows.push({ownerId:folder.name,ownerName:a.data?.username||'บัญชีที่ไม่พบชื่อ',slot:file.name[0],revision:file.updated_at,bytes:file.metadata?.size??null});
  }));
 }
 return rows.sort((a,b)=>String(b.revision).localeCompare(String(a.revision)));
}
async function legacyCounts(){
 const [a,b,c]=await Promise.all([db.from('smgame_saves').select('user_id',{head:true,count:'exact'}),db.from('smgame_simple_saves').select('user_id',{head:true,count:'exact'}),db.from('smgame_save_objects').select('object_path',{head:true,count:'exact'}).or('object_path.like.legacy/%,object_path.like.simple/%')]);
 if(a.error||b.error||c.error)throw Error('อ่านจำนวนเซฟเก่าไม่ได้');
 return {auth:a.count??0,simple:b.count??0,objects:c.count??0};
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin');
 const headers={'Access-Control-Allow-Origin':originOK(origin)?origin!:'https://sumosk.github.io','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'apikey, authorization, content-type','Vary':'Origin','Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8'};
 const reply=(status:number,value:unknown)=>new Response(JSON.stringify(value),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(req.method!=='POST'||!originOK(origin))return reply(403,{message:'Invalid request'});
 if(req.headers.get('apikey')!==appKey)return reply(401,{message:'Application key required'});
 try{
  const token=req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]||'';
  if(!await adminAllowed(token))return reply(403,{message:'เฉพาะบัญชี sumoskb ที่มีสิทธิ์ผู้สร้าง'});
  const raw=await req.text();if(raw.length>2000)return reply(413,{message:'Request too large'});
  const body=JSON.parse(raw);
  if(body.action==='list')return reply(200,{saves:await listNew()});
  if(body.action==='load'){
   const owner=String(body.ownerId||''),slot=String(body.slot||'');
   if(!UUID.test(owner)||!/^[123]$/.test(slot))return reply(400,{message:'เลือกเซฟไม่ถูกต้อง'});
   const folder=newRoot+'/'+owner;
   const file=(await entries(folder)).find(x=>x.id&&x.name===slot+'.json.gz');
   if(!file||file.updated_at!==body.revision)return reply(409,{message:'เซฟเปลี่ยนแล้ว โปรดรีเฟรชรายการ'});
   const result=await storage.download(folder+'/'+slot+'.json.gz');
   if(result.error||!result.data||result.data.size>15000000)return reply(503,{message:'ดาวน์โหลดเซฟไม่ได้'});
   return new Response(result.data,{headers:{...headers,'Content-Type':'application/gzip'}});
  }
  if(body.action==='legacy-count')return reply(200,{files:(await oldFiles()).length,...await legacyCounts()});
  if(body.action==='purge-legacy'){
   if(body.confirm!=='DELETE OLD SMCITY SAVES')return reply(400,{message:'ต้องยืนยันการลบเซฟเก่า'});
   const files=await oldFiles();const counts=await legacyCounts();
   if(files.length!==body.expectedFiles||counts.auth!==body.expectedAuth||counts.simple!==body.expectedSimple||counts.objects!==body.expectedObjects)return reply(409,{message:'จำนวนเซฟเก่าเปลี่ยน โปรดตรวจใหม่ก่อนลบ'});
   if(files.some(p=>!oldRoots.some(root=>p.startsWith(root+'/'))))throw Error('Invalid old path');
   for(let i=0;i<files.length;i+=100){const result=await storage.remove(files.slice(i,i+100));if(result.error)throw Error('ลบไฟล์เก่าไม่ครบ กรุณาตรวจใหม่');}
   if((await oldFiles()).length!==0)throw Error('ยังมีไฟล์เก่าค้างอยู่ กรุณาตรวจใหม่');
   const a=await db.from('smgame_saves').delete().not('user_id','is',null);if(a.error)throw Error('ล้างข้อมูลเซฟเดิมไม่สำเร็จ');
   const b=await db.from('smgame_simple_saves').delete().not('user_id','is',null);if(b.error)throw Error('ล้างข้อมูลเซฟสมาชิกเดิมไม่สำเร็จ');
   const c=await db.from('smgame_save_objects').delete().or('object_path.like.legacy/%,object_path.like.simple/%');if(c.error)throw Error('ล้างดัชนีเซฟเก่าไม่สำเร็จ');
   return reply(200,{removedFiles:files.length,remainingFiles:(await oldFiles()).length,remaining:await legacyCounts()});
  }
  return reply(400,{message:'Unknown action'});
 }catch(e){console.warn('creator saves',e instanceof Error?e.message:'unknown');return reply(503,{message:'ดำเนินการไม่สำเร็จ กรุณาตรวจรายการใหม่'});}
});
