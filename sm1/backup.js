// Backups use the existing SM2 lossless codec, not a second save format.
import {unpackCity} from '../play/cloud-codec.js?v=r44.39-online-save';
import {decodePlaySave,stageCloudSave} from '../play/local-save.js?v=r44.39-online-save';
export async function readBackup(file){
 if(!file||!file.size||file.size>15000000)throw Error('ไฟล์สำรองต้องมีขนาดไม่เกิน 15 MB');
 const data=decodePlaySave(await unpackCity(file));
 if(!data.management)throw Error('ต้องใช้ไฟล์สำรอง SM City รุ่นเครื่องยนต์ SM2');
 return data;
}
export async function openBackup(file,stage=stageCloudSave){const data=await readBackup(file);await stage(data);return data;}
export function downloadBackup(blob){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='SMCity-'+new Date().toISOString().replace(/[:.]/g,'-')+'.smcity2.gz';
 document.body.appendChild(a);try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
