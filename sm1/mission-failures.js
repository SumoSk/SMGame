import {labels} from '../play/city-rules.js?v=r20';
export function failureReason(outcome,reason){return reason||(outcome==='late'?'ถึงหลังเวลาที่กำหนด':outcome==='unavailable'?'ไม่สามารถใช้บริการได้':outcome==='cancelled'?'ยกเลิกกิจกรรม':'ไม่สำเร็จภายในเวลาที่กำหนด');}
export function recordMissionFailure(day,kind,outcome,reason){
 if(outcome==='ontime')return;
 const raw=failureReason(outcome,reason),record=(day.outcomeDetails??={}).failed??={count:0,groups:[]};
 record.count++;const old=record.groups.find(g=>g.kind===kind&&g.reason===raw);
 if(old)old.count++;else record.groups.push({kind,reason:raw,count:1});
}
export function missionFailureLabel(kind,reason){
 const raw=String(reason||'').trim();const category=labels[kind]||kind||'อื่น ๆ';
 if(/บริการหรือที่จอดเต็ม|จำนวนผู้ใช้บริการและการจองเต็ม|ยังไม่มีอาคาร|ไม่มีอาคาร/.test(raw))return category+'ไม่พอ';
 if(raw.includes('ที่จอดปลายทางเต็ม'))return 'ที่จอด'+category+'ไม่พอ';
 if(/ไม่มีสถานที่เปิด|ปิดบริการ|สถานบริการปิด/.test(raw))return category+'ปิด';
 if(/ถนนเชื่อมไปไม่ถึง|ไม่มีเส้นทาง/.test(raw))return category+'ไปไม่ถึง';
 if(raw.includes('ที่จอดเต็ม'))return category+'ที่จอดเต็ม';
 if(/เลยเวลา|ช้ากว่า|มาสาย|ไปสาย|ไม่ทัน|ถึงหลังเวลา/.test(raw))return category+'สาย';
 if(/เวลาในตารางไม่พอ|หมดเวลา|เวลาใช้บริการไม่เพียงพอ/.test(raw))return category+'หมดเวลา';
 if(raw.includes('ยกเลิก'))return category+'ยกเลิก';
 return category==='อื่น ๆ'?'สาเหตุอื่น':(raw.split(' · ').pop()||'ไม่ระบุสาเหตุ').slice(0,42);
}
export function groupMissionFailures(rows=[]){const groups=new Map();for(const item of rows){if(!(item.count>0))continue;const label=missionFailureLabel(item.kind,item.reason);const group=groups.get(label)||{count:0,reason:item.reason};group.count+=item.count;groups.set(label,group);}return [...groups].sort((a,b)=>b[1].count-a[1].count||a[0].localeCompare(b[0],'th'));}
export function missionFailureSummary(day){const failed=Math.max(0,(day?.total||0)-(day?.ontime||0));const record=day?.outcomeDetails?.failed;const groups=new Map(groupMissionFailures(record?.groups));const unknown=Math.max(0,failed-(record?.count||0));if(unknown)groups.set('ไม่ทราบสาเหตุย้อนหลัง',{count:unknown,reason:'ข้อมูลก่อนเริ่มบันทึกสาเหตุ'});return [...groups].sort((a,b)=>b[1].count-a[1].count||a[0].localeCompare(b[0],'th'));}
