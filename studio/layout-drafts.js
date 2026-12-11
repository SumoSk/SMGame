// Local layout coordinates only; no traffic simulation.
const copy=v=>JSON.parse(JSON.stringify(v)),finite=Number.isFinite;

export function defaultLayout(t,slots){
 return {version:1,assetKey:t.key,entry:t.frontageEntranceU??.45,exit:t.frontageExitU??(t.dualParking?t.parkingExitB:t.plotWidth-.45),spineIn:t.compactCottage?t.frontageEntranceU:.45,spineOut:t.parkingExitU??t.plotWidth-.45,frontage:t.frontageV??t.plotHeight-.4,width:.64,slots:slots.map(s=>({index:s.index,u:s.u,v:s.v,aisle:s.aisle,row:s.row,zone:s.zone??null}))};
}
export function validateLayout(t,base,l){
 if(!l||l.version!==1||l.assetKey!==t.key||!Array.isArray(l.slots)||l.slots.length!==base.slots.length)throw Error('Layout ไม่ตรงกับอาคาร');
 const bound=(v,min,max)=>finite(v)&&v>=min&&v<=max;
 if(![l.entry,l.exit,l.spineIn,l.spineOut].every(v=>bound(v,.1,t.plotWidth-.1))||!bound(l.frontage,.1,t.plotHeight)||!bound(l.width,.25,2)||Math.abs(l.entry-l.exit)<.4)throw Error('ตำแหน่งประตูหรือถนนไม่ถูกต้อง');
 for(let i=0;i<l.slots.length;i++){const s=l.slots[i],b=base.slots[i];if(!s||s.index!==i||s.row!==b.row||s.zone!==b.zone||!bound(s.u,.1,t.plotWidth-.1)||!bound(s.v,.1,t.plotHeight-.1)||!bound(s.aisle,.1,t.plotHeight-.1)||Math.abs(s.v-s.aisle)<.2)throw Error('ช่องจอด '+(i+1)+' ไม่ถูกต้อง');}
 return l;
}
