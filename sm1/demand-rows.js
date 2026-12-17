// Compact presentation only: all three original demand values are preserved.
const labels={home:'บ้าน',work:'งาน',mall:'ห้าง',park:'สวน',restaurant:'อาหาร',pub:'ผับ'};
const escape=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Math.round(n).toLocaleString('th-TH');
export function demandRows(demand,icon,name){
 return Object.entries(demand||{}).map(([k,q])=>{
  const full=name(k),values=[q.capacity,q.capacity-q.free,q.deficit].map(fmt);
  const title=full+' · ความจุ '+values[0]+' / จอง '+values[1]+' / ขาด '+values[2];
  return '<div class="mini-need" title="'+escape(title)+'" aria-label="'+escape(title)+'"><span class="demand-kind-icon" aria-hidden="true">'+escape(icon(k))+'</span><span class="demand-short-name">'+escape(labels[k]||full)+'</span><div class="mini-need-values"><b>'+values.join('/')+'</b></div></div>';
 }).join('');
}
