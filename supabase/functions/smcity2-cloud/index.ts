import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
// Private, owner-checked save-file gateway; browser never receives a service key.
const url=Deno.env.get('SUPABASE_URL')!;
const db=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const bucket='smcity-city-saves',MAX_BYTES=15_000_000;
const publishable='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const textEncoder=new TextEncoder();
const validOrigin=(origin:string|null)=>origin==='https://sumosk.github.io'||!!origin&&/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin);
const hex=(buf:ArrayBuffer)=>Array.from(new Uint8Array(buf),n=>n.toString(16).padStart(2,'0')).join('');
const sha=async(bytes:Uint8Array|string)=>hex(await crypto.subtle.digest('SHA-256',typeof bytes==='string'?textEncoder.encode(bytes):bytes));
type Owner={kind:'simple'|'legacy';id:string};
async function authenticate(token:string):Promise<Owner|null>{
 if(/^[a-f0-9]{64}$/i.test(token)){
  const digest=await sha(token);
  const {data:session,error}=await db.from('smgame_simple_sessions').select('user_id,expires_at').eq('token_hash',digest).maybeSingle();
  if(error||!session||!(Date.parse(session.expires_at)>Date.now()))return null;
  const {data:account,error:accountError}=await db.from('smgame_simple_accounts').select('disabled').eq('id',session.user_id).maybeSingle();
  if(accountError||!account||account.disabled)return null;
  return{kind:'simple',id:session.user_id};
 }
 return null;
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin');
 const cors={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Access-Control-Allow-Origin':validOrigin(origin)?origin!:'https://sumosk.github.io','Access-Control-Allow-Headers':'apikey, authorization, content-type, x-action, x-slot, x-revision, x-sha256','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 const errorMessage=(_e:unknown)=>'unavailable';
 const reply=(code:number,data:Record<string,unknown>)=>new Response(JSON.stringify(data),{status:code,headers:cors});
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(!validOrigin(origin))return reply(403,{message:'Invalid origin'});
 if(req.method!=='POST')return reply(405,{message:'Method not allowed'});
 if(req.headers.get('apikey')!==publishable)return reply(401,{message:'Application key required'});
 const bearer=req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1]||'';
 let owner:Owner|null=null;
 try{owner=await authenticate(bearer);}catch(e){console.warn('Save authentication unavailable',errorMessage(e));return reply(503,{message:'ตรวจสอบบัญชีไม่ได้ กรุณาลองใหม่ค่ะ'});}
 if(!owner)return reply(401,{message:'กรุณาเข้าสู่ระบบอีกครั้งค่ะ'});
 // The caller cannot supply an account ID or an object path. Never use SMGame's index.
 const folder='smcity2/v1/'+owner.id;
 const storage=db.storage.from(bucket),action=req.headers.get('x-action'),slot=req.headers.get('x-slot')||'';
 try{
  const {data,error}=await storage.list(folder,{limit:10});
  if(error||!data)throw Error('list');
  const slots=data.filter(f=>/^[123]\.json\.gz$/.test(f.name)).map(f=>({slot:f.name[0],revision:f.updated_at,bytes:f.metadata?.size}));
  if(action==='list')return reply(200,{slots});
  if(!/^[123]$/.test(slot))return reply(400,{message:'เลือกช่อง 1 ถึง 3'});
  const path=folder+'/'+slot+'.json.gz',prior=slots.find(s=>s.slot===slot);
  if((prior?.revision||'empty')!==req.headers.get('x-revision'))return reply(409,{message:'เซฟเปลี่ยนแล้ว โปรดเปิดรายการใหม่'});
  if(action==='load'&&prior){
   const {data:file,error}=await storage.download(path);
   if(error||!file||file.size>MAX_BYTES)throw Error('read');
   return new Response(file,{headers:{...cors,'Content-Type':'application/gzip'}});
  }
  if(action==='delete'&&prior){
   const {error}=await storage.remove([path]);if(error)throw Error('delete');
   return reply(200,{ok:true});
  }
  if(action!=='save')return reply(400,{message:'ไม่พบช่องเซฟ'});
  const length=Number(req.headers.get('content-length'));
  if(length>MAX_BYTES||req.headers.get('content-type')!=='application/gzip')return reply(413,{message:'รองรับเซฟ gzip สูงสุด 15 MB'});
  const reader=req.body?.getReader();
  if(!reader)return reply(400,{message:'ไม่มีข้อมูล'});
  const chunks:Uint8Array[]=[];let size=0;
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   size+=value.length;if(size>MAX_BYTES){await reader.cancel();return reply(413,{message:'เซฟเกิน 15 MB'});}
   chunks.push(value);
  }
  const file=new Blob(chunks,{type:'application/gzip'}),bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes[0]!==31||bytes[1]!==139||await sha(bytes)!==req.headers.get('x-sha256'))return reply(400,{message:'ข้อมูลเซฟมาไม่ครบ'});
  const result=await storage.upload(path,bytes,{contentType:'application/gzip',upsert:!!prior,cacheControl:'0'});
  if(result.error||!result.data)throw Error('upload');
  return reply(200,{ok:true,slot,bytes:size});
 }catch{return reply(503,{message:'ติดต่อพื้นที่เก็บเซฟไม่ได้ กรุณาลองอีกครั้ง'});}
});
