import {unpackCity} from '../play/cloud-codec.js?v=r15';
import {stageCloudSave} from '../play/local-save.js?v=r15';
import {creatorAllowed,openCreator,creatorActivity} from './creator.js?v=r23-creator1';

const base='https://jeqbyhzbpivscsduwkcj.supabase.co/functions/v1/';
const apikey='sb_publishable_yEaGo1wDqb4qehdi702eMQ_ZqyVcHuf';
const sessionKey='smcity2.session.v1';
const digest=async blob=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
export async function requestCloud(token,action,slot,blob){
 const headers={apikey,Authorization:'Bearer '+token,'x-action':action,'x-slot':slot?.slot||'','x-revision':slot?.revision||'empty'};
 if(blob){headers['Content-Type']='application/gzip';headers['x-sha256']=await digest(blob);}
 const r=await fetch(base+'smcity2-cloud',{method:'POST',headers,body:blob||null,signal:AbortSignal.timeout(60000),cache:'no-store'});
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).message||'เชื่อมต่อเซฟไม่สำเร็จ');
 if(action==='load')return r.blob();
 const data=await r.json();
 if(action==='save'&&(!data.ok||data.slot!==slot.slot||data.bytes!==blob.size))throw Error('ยังไม่ได้รับการยืนยันเซฟ');
 return data;
}
async function account(token,action,fields={}){
 const headers={apikey,'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 const r=await fetch(base+'smgame-simple-account',{method:'POST',headers,body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(30000)});
 const data=await r.json();
 if(!r.ok)throw Error(data.message||'เชื่อมต่อบัญชีไม่ได้');
 return data;
}

const $=id=>document.getElementById(id);
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setupCloud(capture){
 const gate=$('memberGate'),form=$('memberForm'),note=$('memberNotice'),dialog=$('dialog'),content=$('dialogContent');
 let token='',user=null,busy=false,mode='account',revision=0;
 const active=(r)=>dialog.open&&revision===r;
 function session(t){token=t||'';try{if(token)localStorage.setItem(sessionKey,token);else localStorage.removeItem(sessionKey);}catch{}}
 function closeGate(){if(gate.open)gate.close();gate.hidden=true;}
 function closeDialog(){revision++;if(dialog.open)dialog.close();}
 function close(){if(!busy)closeGate();}
 $('memberClose').onclick=$('memberBack').onclick=close;gate.oncancel=e=>{e.preventDefault();close()};
 function modal(html){revision++;content.onclick=null;content.innerHTML=html;if(!dialog.open)dialog.showModal();return revision;}
 function login(){if(dialog.open)closeDialog();form.hidden=false;$('memberTitle').textContent='บัญชีผู้ใช้';$('memberSubmit').textContent='เข้าสู่ระบบ';note.textContent='';gate.hidden=false;if(!gate.open)gate.showModal();}
 function openAccount(){
  const r=modal(`<span class="eyebrow">บัญชีของฉัน</span><h2>บัญชีผู้ใช้</h2>
 <p class="account-identity"><span class="account-avatar">◉</span><strong>${esc(user?.username||user?.displayName||user?.email||'ผู้เล่น')}</strong><small>เชื่อมต่อบัญชีแล้ว</small></p>
 <details class="account-password"><summary>เปลี่ยนรหัสผ่าน</summary>
 <label for="accountOldPassword">รหัสผ่านปัจจุบัน</label><input id="accountOldPassword" type="password" autocomplete="current-password" style="display:block;width:100%;box-sizing:border-box;margin:7px 0 12px;padding:9px" required>
 <label for="accountNewPassword">รหัสผ่านใหม่</label><input id="accountNewPassword" type="password" autocomplete="new-password" style="display:block;width:100%;box-sizing:border-box;margin:7px 0 12px;padding:9px" required>
 <label for="accountConfirmPassword">ยืนยันรหัสผ่านใหม่</label><input id="accountConfirmPassword" type="password" autocomplete="new-password" style="display:block;width:100%;box-sizing:border-box;margin:7px 0 12px;padding:9px" required>
 <p id="accountChangeNotice" role="status" aria-live="polite"></p><div class="actions"><button id="accountChangePassword" class="primary">บันทึกรหัสผ่านใหม่</button></div></details><div class="actions account-footer"><button id="accountSignOut">ออกจากระบบ</button><button id="accountClose" class="primary">กลับไปเล่น</button></div>`);
  $('accountClose').onclick=closeDialog;
  const creatorUser=user,creatorToken=token;
  if(String(creatorUser?.username||'').trim().toLowerCase()==='sumoskb'){const btn=document.createElement('button');btn.type='button';btn.textContent='ผู้สร้าง · ดูสถิติ';btn.hidden=true;btn.disabled=true;$('accountClose').before(btn);void creatorAllowed(creatorUser,creatorToken).then(ok=>{if(ok&&active(r)&&token===creatorToken){btn.hidden=false;btn.disabled=false;btn.onclick=async()=>{btn.disabled=true;try{if(active(r)&&token===creatorToken)await openCreator(creatorUser,creatorToken);}catch(e){alert(e.message);}finally{btn.disabled=false;}};}}).catch(()=>{});}
  $('accountChangePassword').onclick=async()=>{const old=$('accountOldPassword').value,next=$('accountNewPassword').value,repeat=$('accountConfirmPassword').value,notice=$('accountChangeNotice'),button=$('accountChangePassword');if(!old||!next){notice.textContent='กรุณากรอกรหัสผ่านปัจจุบันและรหัสผ่านใหม่';return;}if(next!==repeat){notice.textContent='ยืนยันรหัสผ่านใหม่ไม่ตรงกันค่ะ';return;}if(old===next){notice.textContent='กรุณาตั้งรหัสผ่านใหม่ที่ต่างจากเดิมค่ะ';return;}button.disabled=true;notice.textContent='กำลังเปลี่ยนรหัสผ่าน…';try{await account(token,'change-password',{oldPassword:old,newPassword:next});if(active(r)&&$('accountChangeNotice')===notice){for(const id of ['accountOldPassword','accountNewPassword','accountConfirmPassword'])$(id).value='';notice.textContent='เปลี่ยนรหัสผ่านสำเร็จแล้วค่ะ';}}catch(e){notice.textContent='เปลี่ยนรหัสผ่านไม่สำเร็จ: '+e.message;}finally{button.disabled=false;}};
  $('accountSignOut').onclick=async()=>{if(!confirm(window.SMCityLanguage?.text('ออกจากบัญชีโดยไม่ปิดเมืองปัจจุบัน?')??'ออกจากบัญชีโดยไม่ปิดเมืองปัจจุบัน?'))return;const btn=$('accountSignOut');btn.disabled=true;try{await account(token,'logout');session('');user=null;creatorActivity(null,'account');if(active(r))closeDialog();}catch(e){btn.disabled=false;alert(e.message);}};
 }
 async function openSaves(){
  const r=modal('<div class="save-workspace save-compact"><header class="save-panel-head"><h2>เซฟเกม</h2></header><p class="save-mini-state" role="status">กำลังโหลดรายการเซฟ…</p><div class="save-panel-footer"><button id="saveLoadingClose">ปิด</button></div></div>');$('saveLoadingClose').onclick=closeDialog;
  let result;try{result=await requestCloud(token,'list');}catch(e){if(active(r)&&$('saveLoadingClose')){$('dialogContent').querySelector('.save-mini-state').textContent=e.message;$('saveLoadingClose').textContent='ปิด';}return;}
  if(!active(r)||!$('saveLoadingClose'))return;
  if(!Array.isArray(result?.slots)){const status=content.querySelector('.save-mini-state');if(status)status.textContent='รายการเซฟออนไลน์ไม่สมบูรณ์';return;}
  const slots=['1','2','3'].map(slot=>({slot,previous:result.slots.find(s=>String(s.slot)===slot)}));
  const rr=modal('<div class="save-workspace save-compact"><header class="save-panel-head"><div><h2>เซฟเกม</h2><p>บันทึกและโหลดเมืองของคุณ</p></div></header><section class="save-list-section"><div class="save-list-heading"><h3>เซฟของฉัน</h3><span>'+slots.filter(s=>s.previous).length+' / 3 ช่อง</span></div><div class="save-slot-list" role="list">'+slots.map(({slot,previous},i)=>'<article class="save-slot-card" role="listitem"><div class="save-slot-heading"><div><h3>ช่อง '+slot+'</h3><time>'+esc(previous?new Date(previous.revision).toLocaleString('th-TH'):'ว่าง')+'</time></div></div><div class="save-slot-controls">'+(previous?'<button type="button" class="primary" id="onlineLoad'+i+'">โหลด</button><details class="save-slot-more"><summary aria-label="จัดการเซฟ">⋯</summary><div class="save-slot-actions"><button id="onlineOverwrite'+i+'">เขียนทับ</button><button class="danger" id="onlineDelete'+i+'">ลบเซฟ</button></div></details>':'<button type="button" class="primary" id="onlineCreate'+i+'">บันทึก</button>')+'</div></article>').join('')+'</div></section><p id="onlineSaveError" role="status" aria-live="polite"></p><div class="save-panel-footer"><button id="onlineClose">ปิด</button></div></div>');
  $('onlineClose').onclick=closeDialog;
  const run=async(button,fn)=>{if(busy)return;busy=true;button.disabled=true;const status=$('onlineSaveError');status.textContent='กำลังดำเนินการ…';try{await fn();if(active(rr)&&$('onlineSaveError')===status)await openSaves();}catch(e){status.textContent=e.message;}finally{button.disabled=false;busy=false;}};
  slots.forEach(({slot,previous},i)=>{const save=$((previous?'onlineOverwrite':'onlineCreate')+i);save.onclick=()=>{if(previous&&!confirm(window.SMCityLanguage?.text('เขียนทับเซฟออนไลน์ช่อง '+slot+'?')??('เขียนทับเซฟออนไลน์ช่อง '+slot+'?')))return;run(save,async()=>{await requestCloud(token,'save',previous||{slot},await capture());});};if(previous){const load=$('onlineLoad'+i),del=$('onlineDelete'+i);load.onclick=()=>{if(!confirm(window.SMCityLanguage?.text('โหลดเซฟช่อง '+slot+'?')??('โหลดเซฟช่อง '+slot+'?')))return;run(load,async()=>{await stageCloudSave(await unpackCity(await requestCloud(token,'load',previous)));location.reload();});};del.onclick=()=>{if(!confirm(window.SMCityLanguage?.text('ลบเซฟช่อง '+slot+' ถาวร?')??('ลบเซฟช่อง '+slot+' ถาวร?')))return;run(del,()=>requestCloud(token,'delete',previous));};}});
 }
 const show=()=>mode==='saves'?openSaves():openAccount();
 form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const b=$('memberSubmit');b.disabled=true;note.textContent='กำลังเชื่อมต่อ…';try{const result=await account('','login',{username:$('memberEmail').value.trim().normalize('NFC'),password:$('memberPassword').value});$('memberPassword').value='';session(result.token);user=result.user;creatorActivity(null,'account');closeGate();await show();}catch(e){note.textContent=e.message;}finally{busy=false;b.disabled=false;}};
 return async (which='account')=>{if(busy)return;mode=which==='saves'?'saves':'account';try{token=localStorage.getItem(sessionKey)||'';}catch{}if(!token){login();return;}busy=true;try{user=(await account(token,'me')).user;if(!user)throw Error('ไม่พบบัญชี');await show();}catch(e){login();note.textContent=e.message;}finally{busy=false;}};
}
