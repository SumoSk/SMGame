
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const publishable='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const encoder=new TextEncoder();
const hex=(bytes:Uint8Array)=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const sha=async(s:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(s))));
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hashPassword=async(password:string,salt:string)=>{
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:encoder.encode(salt),iterations:160000,hash:'SHA-256'},key,256)));
};
const authClient=()=>createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
async function oldEmail(input:string){const name=input.trim().normalize('NFC').toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)&&!name.endsWith('@names.smcity.invalid')?name:'u-'+await sha(name)+'@names.smcity.invalid';}
async function verifiedLegacyId(input:string,password:string){const email=await oldEmail(input);const result=await authClient().auth.signInWithPassword({email,password});return result.error?null:result.data.user?.id||null;}
const newHash=async(password:string)=>{const salt=random();return{password_text:null,password_salt:salt,password_hash:await hashPassword(password,salt),password_changed_at:new Date().toISOString()};};
const allowed=(o:string|null)=>o==='https://sumosk.github.io'||o!==null&&/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(o);
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('origin');
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
  'Access-Control-Allow-Origin':allowed(origin)?origin!:'https://sumosk.github.io',
  'Access-Control-Allow-Headers':'apikey, authorization, content-type, x-client-info',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
 const reply=(code:number,payload:unknown)=>new Response(JSON.stringify(payload),{status:code,headers});
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(!allowed(origin))return reply(403,{message:'Invalid origin'});
 if(req.method!=='POST')return reply(405,{message:'Method not allowed'});
 if(req.headers.get('apikey')!==publishable)return reply(401,{message:'Application key required'});
 let body:Record<string,unknown>;
 try {
  const raw=await req.text();
  if(raw.length>18000)return reply(413,{message:'ข้อมูลยาวเกินไป'});
  body=JSON.parse(raw);
  if(!body||typeof body!=='object'||Array.isArray(body))throw Error('json');
 }catch{return reply(400,{message:'ข้อมูลไม่ถูกต้อง'});}
 const action=String(body.action||'');
 try {
  if(action==='login'||action==='register'){
   const username=String(body.username??'').trim().normalize('NFC');
   const password=typeof body.password==='string'?body.password:'';
   if(!username||username.length>80||!password||password.length>2048)
    return reply(400,{message:'กรอกชื่อผู้ใช้และรหัสผ่านได้ตามต้องการ (ต้องไม่เว้นว่าง)'});
   const key=username.toLocaleLowerCase('en').normalize('NFC');
   const ip=req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'unknown';
   const keys=[['ip-account:'+await sha(ip+':'+key),20,900000],['account:'+await sha(key),60,3600000]];
   for(const [bucket,limit,ms] of keys as [string,number,number][]){
    const {data,error}=await db.from('smgame_simple_login_limits').select('window_start,attempts').eq('bucket',bucket).maybeSingle();
    if(error)return reply(503,{message:'ระบบเข้าสู่ระบบไม่พร้อม'});
    const reset=!data||Date.now()-new Date(data.window_start).getTime()>ms;
    if(!reset&&data.attempts>=limit)return reply(429,{message:'ลองเข้าสู่ระบบถี่เกินไป กรุณาลองใหม่ภายหลัง'});
    const next=await db.from('smgame_simple_login_limits').upsert({bucket,window_start:reset?new Date().toISOString():data.window_start,attempts:reset?1:data.attempts+1});
    if(next.error)return reply(503,{message:'ไม่สามารถตรวจจำนวนครั้งเข้าสู่ระบบได้'});
   }
   const {data:existing,error:lookupError}=await db.from('smgame_simple_accounts')
      .select('id,username,password_salt,password_hash,password_text,disabled,legacy_auth_id').eq('username_key',key).maybeSingle();
   if(lookupError)return reply(503,{message:'ระบบบัญชีไม่พร้อม'});
   if(action==='register' && username.includes('@'))return reply(400,{message:'กรุณาตั้งชื่อผู้เล่นโดยไม่ใช้ @'});
   if(action==='register' && existing)return reply(409,{message:'ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเข้าสู่ระบบใหม่'});
   let account=existing,created=false;
   // The legacy email is accepted only after the old Auth server verifies the
   // credentials. All migrated accounts retain their original verified UUID.
   if(!account&&username.includes('@')){
    const id=await verifiedLegacyId(username,password);
    if(!id)return reply(401,{code:'INVALID_PASSWORD',message:'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้องค่ะ'});
    const linked=await db.from('smgame_simple_accounts')
      .select('id,username,password_salt,password_hash,password_text,disabled,legacy_auth_id')
      .eq('legacy_auth_id',id).maybeSingle();
    if(linked.error||!linked.data)return reply(503,{message:'ยังไม่พบข้อมูลบัญชีเดิมที่ย้ายมา'});
    account=linked.data;
   }
   if(!account && action==='login')return reply(401,{code:'INVALID_PASSWORD',message:'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้องค่ะ'});
   if(!account){
    if(action!=='register')return reply(400,{message:'Invalid action'});
    const creds=await newHash(password);
    const {data:newAccount,error:createError}=await db.from('smgame_simple_accounts')
      .insert({username_key:key,username,...creds})
      .select('id,username,password_salt,password_hash,password_text,disabled').single();
    if(createError)return reply(createError.code==='23505'?409:503,{message:'ชื่อผู้ใช้นี้ถูกใช้แล้ว กรุณาเข้าสู่ระบบใหม่'});
    account=newAccount;created=true;
   }else {
    if(account.disabled)return reply(403,{message:'บัญชีนี้ถูกระงับ'});
    let ok=false,rehash=false;
    if(account.legacy_auth_id&&account.password_text===null&&!account.password_hash){
      ok=(await verifiedLegacyId(username,password))===account.id;
      rehash=ok;
    }else if(typeof account.password_text==='string'){
      ok=password===account.password_text;rehash=ok;
    }else if(account.password_hash?.startsWith('bcrypt:')){
      const verified=await db.rpc('smgame_verify_bcrypt',{p_account_id:account.id,p_candidate:password});
      if(verified.error)return reply(503,{message:'ระบบตรวจสอบรหัสผ่านไม่พร้อม'});
      ok=verified.data===true;rehash=ok;
    }else if(account.password_salt&&account.password_hash){
      ok=await hashPassword(password,account.password_salt)===account.password_hash;
    }
    if(!ok)return reply(401,{code:'INVALID_PASSWORD',message:'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้องค่ะ'});
    if(rehash){
      const creds=await newHash(password);
      const updated=await db.from('smgame_simple_accounts').update(creds).eq('id',account.id);
      if(updated.error)return reply(503,{message:'ปรับปรุงความปลอดภัยของรหัสผ่านไม่สำเร็จ'});
    }
   }
   const token=random(),expiresAt=new Date(Date.now()+30*86400000).toISOString();
   const session=await db.from('smgame_simple_sessions').insert({token_hash:await sha(token),user_id:account!.id,expires_at:expiresAt});
   if(session.error)return reply(503,{message:'สร้างเซสชันไม่สำเร็จ'});
   return reply(200,{ok:true,token,expiresAt,created,user:{id:account!.id,username:account!.username}});
  }
  const token=req.headers.get('authorization')?.match(/^Bearer\s+([a-f0-9]{64})$/i)?.[1]||'';
  if(action==='activity'&&!req.headers.has('authorization'))return await activity(body,null,reply);
  if(!token)return reply(401,{message:'กรุณาเข้าสู่ระบบ'});
  const {data:session,error:sessionError}=await db.from('smgame_simple_sessions')
   .select('user_id,expires_at').eq('token_hash',await sha(token)).maybeSingle();
  if(sessionError)return reply(503,{message:'ตรวจสอบเซสชันไม่ได้'});
  if(!session||new Date(session.expires_at).getTime()<=Date.now())
   return reply(401,{message:'เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง'});
  const uid=session.user_id;
  const {data:account,error:accountError}:any=await db.from('smgame_simple_accounts')
    .select(action==='change-password'?'id,username,password_salt,password_hash,password_text,disabled,legacy_auth_id':'id,username,disabled,legacy_auth_id').eq('id',uid).single();
  if(accountError)return reply(503,{message:'ตรวจสอบบัญชีไม่ได้'});
  if(!account||account.disabled)return reply(401,{message:'บัญชีไม่พร้อมใช้งาน'});
  if(action==='activity')return await activity(body,uid,reply);
  if(action==='access'||action==='history'){
   const role=await db.from('smgame_creator_roles').select('role').eq('user_id',uid).eq('role','developer').maybeSingle();
   if(role.error)return reply(503,{message:'ตรวจสอบสิทธิ์ไม่ได้'});
   if(!role.data||account.legacy_auth_id!==uid)return reply(403,{message:'เฉพาะผู้สร้าง'});
   if(action==='access')return reply(200,{developer:true});
   return await historyPage(body,reply);
  }
  if(action==='me')return reply(200,{user:{id:uid,username:account.username}});
  if(action==='logout'){
   const revoked=await db.from('smgame_simple_sessions').delete().eq('token_hash',await sha(token));
   if(revoked.error)return reply(503,{message:'ออกจากระบบไม่สำเร็จ'});
   return reply(200,{ok:true});
  }
  if(action==='change-password'){
   const oldPassword=typeof body.oldPassword==='string'?body.oldPassword:'';
   const newPassword=typeof body.newPassword==='string'?body.newPassword:'';
   if(!oldPassword||!newPassword||newPassword.length>2048)return reply(400,{message:'กรุณากรอกรหัสผ่านเดิมและรหัสผ่านใหม่'});
   let matches=typeof account.password_text==='string'
     ? oldPassword===account.password_text
     : account.password_hash?.startsWith('bcrypt:')
       ? (await db.rpc('smgame_verify_bcrypt',{p_account_id:uid,p_candidate:oldPassword})).data===true
       : !!account.password_salt&&await hashPassword(oldPassword,account.password_salt)===account.password_hash;
   if(!matches)return reply(403,{message:'รหัสผ่านเดิมไม่ถูกต้อง'});
   const updated=await db.from('smgame_simple_accounts').update(
     await newHash(newPassword)
   ).eq('id',uid);
   if(updated.error)return reply(503,{message:'เปลี่ยนรหัสผ่านไม่สำเร็จ'});
   await db.from('smgame_simple_sessions').delete().eq('user_id',uid).neq('token_hash',await sha(token));
   return reply(200,{ok:true});
  }
  return reply(400,{message:'ไม่รู้จักคำสั่ง'});
 }catch(e){console.error('simple account error',String(e));return reply(500,{message:'ระบบบัญชีขัดข้อง'});}
});

type Reply=(status:number,data:unknown)=>Response;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
async function activity(b:Record<string,unknown>, uid:string|null, reply:Reply){
 const devices=['desktop','ipad','iphone','android','tablet','other'];
 if(![b.sessionId,b.visitId,b.visitorId].every(v=>typeof v==='string'&&uuid.test(v))||
   !Number.isSafeInteger(b.seq)||Number(b.seq)<1||Number(b.seq)>2147483647||
   !Number.isSafeInteger(b.activeSeconds)||Number(b.activeSeconds)<0)
   return reply(400,{message:'Invalid activity'});
 const m=(b.metrics??{}) as Record<string,unknown>;
 const positive=(v:unknown,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(1,Math.floor(v))):null;
 const {error}=await db.rpc('smcity_record_activity',{
   p_session:b.sessionId,p_visitor:b.visitorId,p_visit:b.visitId,p_account:uid,
   p_device:devices.includes(String(b.device))?b.device:'other',
   p_seconds:Math.min(Number(b.activeSeconds),864000),p_closed:b.closed===true,
   p_visible:b.isVisible===true,p_metrics:{level:positive(m.level,100000),gameDay:positive(m.gameDay,10000000)},p_seq:b.seq
 });
 return error?reply(503,{message:'Activity unavailable'}):reply(200,{ok:true});
}

async function historyPage(b:Record<string,unknown>,reply:Reply){
 const before=String(b.before??new Date().toISOString());
 const cursor=b.cursor as {at:string,id:string}|null;
 // Keep PostgreSQL microseconds for keyset pagination.
 const stamp=(v:string)=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(v)&&Number.isFinite(Date.parse(v));
 if(!stamp(before)||(cursor&&(!stamp(cursor.at)||!uuid.test(cursor.id))))return reply(400,{message:'Invalid cursor'});
 let q=db.from('smgame_visitor_sessions')
  .select('session_id,city_visit_id,simple_account_id,user_id,visitor_id,display_name,device,city,started_at,last_seen_at,active_seconds,metrics')
  .lte('started_at',before).order('started_at',{ascending:false}).order('session_id',{ascending:false});
 if(!b.all)q=q.gte('started_at',new Date(Date.parse(before)-30*86400000).toISOString());
 if(cursor)q=q.or('started_at.lt.'+cursor.at+',and(started_at.eq.'+cursor.at+',session_id.lt.'+cursor.id+')');
 const {data,error}=await q.limit(501);
 if(error||!data)return reply(503,{message:'โหลดประวัติไม่สำเร็จ'});
 const rows=data.slice(0,500),last=rows.at(-1);
 return reply(200,{before,rows,nextCursor:data.length>500&&last?{at:last.started_at,id:last.session_id}:null});
}
