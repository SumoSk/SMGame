const factors={
 traffic:['การเดินทาง','Traffic'],work:['งาน','Jobs'],power:['ไฟฟ้า','Power'],water:['ประปา','Water'],waste:['ขยะ','Waste'],
 restaurant:['ร้านอาหาร','Dining'],mall:['ห้าง','Shopping'],park:['สวน','Parks'],pub:['ผับ','Nightlife']
};
export function moodLevel(value){
 const n=Math.max(0,Math.min(100,Math.floor(value??60)));
 const tier=n<45?'low':n<75?'mid':'high';
 const label={low:['ไม่พอใจ','Unhappy'],mid:['ปานกลาง','Fair'],high:['มีความสุข','Happy']}[tier];
 return {n,tier,label};
}
export function face(tier){
 const mouth={low:'M7.5 17Q12 12 16.5 17',mid:'M8 16H16',high:'M7 14Q12 21 17 14'}[tier];
 return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M8.5 9v.7M15.5 9v.7'+mouth+'"/></svg>';
}
export function happinessPanel(data,en=false){
 const {n,tier,label}=moodLevel(data.happiness),i=en?1:0;
 const tr=(th,eng)=>en?eng:th;
 const scores=new Map(data.reasons||[]),rows=[],today=[];
 for(const [key,names] of Object.entries(factors)){
  const v=Number(scores.get(key))||0;
  if(Math.abs(v)>=.05)rows.push({name:names[i],v});
  const hit=['water','power','waste'].includes(key)?(data.flags||[]).filter(f=>f[key]).length:0;
  const deficit=key==='work'?data.unemployed:data.demand?.[key]?.deficit;
  if(hit)today.push(names[i]+' · '+hit+tr(' อาคาร',' buildings'));
  else if(deficit>0)today.push(names[i]+tr(' ขาด ',' short by ')+Number(deficit));
 }
 const group=(positive,title)=>{
  const items=rows.filter(r=>(r.v>0)===positive).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v));
  return items.length?'<section data-mood="'+(positive?'high':'low')+'"><h3>'+title+'</h3>'+items.map(({name,v})=>
   '<div class="mood-row"><span>'+name+'</span><b>'+(v>0?'+':'−')+Math.abs(v).toFixed(1)+'</b></div>').join('')+'</section>':'';
 };
 return '<div class="mood-panel" data-no-localize data-mood="'+tier+'"><h2>'+tr('ความพึงพอใจประชาชน','Resident happiness')+'</h2>'+
  '<div class="mood-summary">'+face(tier)+'<b>'+n+'%</b> '+label[i]+'</div>'+
  (data.residentTax&&data.taxMultiplier?'<div>'+tr('ภาษีประชาชน','Resident tax')+' ×'+data.taxMultiplier.toFixed(1)+' · ฿'+Math.round(data.residentTax*data.taxMultiplier).toLocaleString('en-US')+tr(' / คน / วัน',' / resident / day')+'</div>':'')+
  '<div class="mood-scale"><i style="left:'+n+'%"></i></div><div class="mood-range"><span>0–44</span><span>45–74</span><span>75–100</span></div>'+
  (today.length?'<section data-mood="low"><h3>'+tr('ปัญหาตอนนี้','Current shortages')+'</h3>'+today.join(' · ')+'</section>':'')+
  (rows.length?'<small>'+tr('ผลเฉลี่ยต่อคนจากรอบ 06:00 ล่าสุด','Average impact per resident at the last 06:00 review')+'</small>'+
   group(false,tr('ลดความสุข','Negative factors'))+group(true,tr('เพิ่มความสุข','Positive factors')):
   '<p>'+(!data.pop?tr('รอประชาชนย้ายเข้าเมือง','Waiting for residents'):tr('จะแสดงสาเหตุหลังประเมินเวลา 06:00','Factors appear after the 06:00 review'))+'</p>')+
  '<footer><button class="action" id="homeMoodMap">'+tr('แผนที่ความสุข','Happiness map')+'</button><button class="action" id="moodReport">'+tr('รายงานเมือง','City report')+'</button></footer></div>';
}
