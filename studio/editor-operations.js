// Pure editor operations; no production game or network dependencies.
const axes=['x','y','z'];
export function arrayCopies(parts,counts,steps,budget){
 if(counts.length!==3||steps.length!==3||counts.some(v=>!Number.isInteger(v)||v<1||v>100)||steps.some(v=>!Number.isFinite(v)))throw Error('จำนวน Array ต้องเป็น 1–100 และระยะเป็นตัวเลข');
 const total=counts.reduce((a,b)=>a*b,1)-1;if(total*parts.length>budget)throw Error('Array เกินงบชิ้นส่วนของอาคาร');
 const out=[];for(let x=0;x<counts[0];x++)for(let y=0;y<counts[1];y++)for(let z=0;z<counts[2];z++){if(!x&&!y&&!z)continue;for(const p of parts)out.push({...p,x:p.x+x*steps[0],y:p.y+y*steps[1],z:p.z+z*steps[2]})}return out;
}
export function alignParts(parts,axis,mode){
 if(!axes.includes(axis)||!['min','mid','max','distribute'].includes(mode))throw Error('Invalid alignment');if(parts.length<2)return;
 const sorted=[...parts].sort((a,b)=>a[axis]-b[axis]),lo=sorted[0][axis],hi=sorted.at(-1)[axis];
 if(mode==='distribute'){sorted.forEach((p,i)=>p[axis]=lo+(hi-lo)*i/(sorted.length-1));return}
 const target=mode==='min'?lo:mode==='max'?hi:(lo+hi)/2;for(const p of parts)p[axis]=target;
}
export function mirrorPositions(parts,axis,plane){
 if(!axes.includes(axis)||!Number.isFinite(plane))throw Error('ระนาบสะท้อนไม่ถูกต้อง');
 return parts.map(p=>({...p,[axis]:2*plane-p[axis]}));
}
