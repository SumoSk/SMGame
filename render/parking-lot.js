// R37. One ground pass for all parking layouts. u goes left to right across
// the street frontage. v increases out towards the city road. buildBays owns
// the routes, and every stripe uses the same local slot and gate coordinates.
import {paintVenueParking} from './venue-parking.js?v=r44.19';

const drive='#414241',bay='#555553',stone='#c6bdae',chalk='#f7f2de',gold='#edb759';
const rowsCache=new WeakMap();
export function parkingRows(slots){
 if(rowsCache.has(slots))return rowsCache.get(slots);
 const rows=[];
 for(const s of slots){
  let r=rows.at(-1);
  if(!r||r.v!==s.v||r.aisle!==s.aisle){
   r={v:s.v,aisle:s.aisle,first:s.u,last:s.u,count:0};
   rows.push(r);
  }
  r.last=s.u;r.count++;
 }
 rowsCache.set(slots,rows);
 return rows;
}
export function parkingMedian(t){
 if(!t.stackedParking||t.key==='home_mahanakhon')return null;
 // The vehicle sweeps inward by at most .285 at each gate, with the
 // remaining shoulder reserved for the body, curb and steering clearance.
 const left=t.frontageEntranceU+.678,right=t.frontageExitU-.678;
 return right-left>.47?{left,right,v:t.frontageV}:null;
}
export function parkingLayout(t,gap){
 const W=t.plotWidth,H=t.plotHeight,mini=!!t.compactCottage,stack=!!t.stackedParking;
 const front=stack?t.frontageV:t.parkingAisle;
 const tower=t.key==='home_mahanakhon';
 const reach=H+gap+.054; // interrupt the painted road edge only across each driveway
 const gates=[t.frontageEntranceU,t.frontageExitU].map((u,i)=>{
  const sign=i?1:-1;
  const inner=mini?.304:tower?.36:stack?.524:.393,outer=mini?.237:.36;
  return {u,sign,left:Math.max(.006,u-(i?inner:outer)),right:Math.min(W-.006,u+(i?outer:inner))};
 });
 return {W,H,front,reach,gates,mini,stack};
}
function arrow(c,x,y,a,s,color){
 c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);
 c.fillStyle=color;c.beginPath();c.moveTo(.5,0);c.lineTo(.026,-.356);
 c.lineTo(.026,-.12);c.lineTo(-.5,-.12);c.lineTo(-.5,.12);
 c.lineTo(.026,.12);c.lineTo(.026,.356);c.closePath();c.fill();c.restore();
}
export function paintParkingLot(c,t,slots,gap,px){
 const {W,H,front,reach,gates,mini,stack}=parkingLayout(t,gap);
 const fine=px>=18,large=px>=34,pitch=t.parkingPitch,rows=parkingRows(slots);
 const rect=(x,y,w,h,col)=>{if(w>0&&h>0){c.fillStyle=col;c.fillRect(x,y,w,h)}};
 const rounded=(x,y,w,h,r,col)=>{
  const a=Math.min(w*.5,h*.5,r),u=x+w,v=y+h;
  c.beginPath();c.moveTo(x+a,y);c.lineTo(u-a,y);c.quadraticCurveTo(u,y,u,y+a);
  c.lineTo(u,v-a);c.quadraticCurveTo(u,v,u-a,v);c.lineTo(x+a,v);
  c.quadraticCurveTo(x,v,x,v-a);c.lineTo(x,y+a);c.quadraticCurveTo(x,y,x+a,y);
  c.fillStyle=col;c.fill();
 };
 const stripe=Math.max(.025,Math.min(.048,1.05/px));
 const halfLane=mini?.277:.357;
 const rear=stack?t.parkingRearAisle:t.parkingAisle;
 const top=rows[0].v-(mini?.42:.51);
 // Stone paving under the buildings, grass borders and continuous footpath.
 rect(0,0,W,H,'#829957');
 if(!mini)rect(.06,stack?top:.058,W-.12,H-(stack?top:.058),stone);
 else rect(.061,.036,W-.122,top-.036,'#8ca264');
 const curb=H+Math.max(0,gap-.14);
 rect(0,front+halfLane,W,curb-front-halfLane+.012,stone);
 if(fine)for(let x=.01;x<W;x+=.436)rect(x,front+halfLane,.013,curb-front-halfLane,'#a39d92');
 // Asphalt down the banks, leaving real pavement between the rows.
 const baseStart=mini?.13:.069;
 rect(baseStart,top,W-2*baseStart,(mini?front+.229:rows.at(-1).v+(stack?.516:.49))-top,bay);
 if(!mini)rect(.055,top,W-.11,.043,'#ded6bf');
 const halfRow=mini?.415:.485;
 for(const r of rows){
  const lo=r.first-pitch/2,hi=r.last+pitch/2,side=r.v<r.aisle?-1:1;
  const y=r.v-halfRow,h=2*halfRow;
  rect(lo,y,hi-lo,h,'#50504e');
  if(fine)for(let i=1;i<r.count;i+=2)rect(lo+i*pitch,y,pitch,h,'#545451');
  // Buffer zones on the two ends of each bank, clipped to the spare width.
  if(!mini){
   for(const [x,end] of [[.93,lo-.067],[hi+.067,W-.93]]){
    const width=end-x;
    if(width<.106)continue;
    if(width>.61){
     rect(x,y+.032,width,h-.064,'#cbc5b4');
     rect(x+.061,y+.096,width-.122,h-.192,'#859e56');
     if(fine)rect(x+.086,y+.12,width-.172,.035,'#576837');
    }else if(px>=11){
     c.lineWidth=.027;c.strokeStyle='#d1b779';c.beginPath();
     for(let v=y+.044;v<y+h-.19;v+=.176){c.moveTo(x,v);c.lineTo(end,v+.151)}
     c.stroke();
    }
   }
  }
  // Single shared divider per pair of bays. Golden end strip and white side lines.
  rect(lo,r.v+side*halfRow-stripe/2,hi-lo,stripe,'#e6cd95');
  for(let i=0;i<=r.count;i++)rect(lo+i*pitch-stripe*.5,y,stripe,h,chalk);
 }
 // U-shaped circulation for stacked lots, direct entrances on hotels and cottages.
 const L=mini?.018:.45,R=mini?W-.018:W-.45;
 if(stack){
  const q=.438;
  function loop(width,col){
   c.lineWidth=width;c.strokeStyle=col;c.lineCap='butt';c.lineJoin='round';
   c.beginPath();c.moveTo(L,rear+.05);c.lineTo(L,front-q);
   c.quadraticCurveTo(L,front,L+q,front);c.lineTo(R-q,front);
   c.quadraticCurveTo(R,front,R,front-q);c.lineTo(R,rear+.05);c.stroke();
  }
  loop(.804,'#ece1c8');loop(.714,drive);
 }else if(!mini){
  for(const {u} of gates){
   rect(u-.393,front,.786,H-front,'#eadfc8');
   rect(u-.359,front,.718,H-front,drive);
  }
 }
 for(const v of new Set(rows.map(r=>r.aisle))){
  const x=mini?.015:.092;
  rect(x,v-halfLane,W-2*x,2*halfLane,drive);
  if(mini)arrow(c,W/2,v,0,.396,chalk);
  else{
   const n=Math.max(1,Math.floor((W-1.6)/2.55));
   for(let j=0;j<n;j++)arrow(c,.80+(W-1.60)*(j+.5)/n,v,0,.506,chalk);
  }
 }
 if(stack){
  const a=gates[0].u,b=gates[1].u;
  for(const x of [(a+L)/2,(b+R)/2])arrow(c,x,front,Math.PI,.436,chalk);
  if(front-t.parkingAisle>1.3){
   const v=.5*(t.parkingAisle+1.27+front);
   if(front-v>.34)for(const [x,sign] of [[L,-1],[R,1]])arrow(c,x,v,sign*Math.PI/2,.503,chalk);
  }
  // The gate-to-gate median is unused by the U-turn paths. Retain clear
  // shoulders for the curves, with a low planting bed between the two throats.
  const median=parkingMedian(t);
  if(median){
   const {left,right}=median;
   const y=front-.286;
   rect(left-.08,front-.37,right-left+.16,.746,stone);
   rounded(left-.044,y-.037,right-left+.088,.65,.25,'#999184');
   rounded(left,y,right-left,.575,.218,'#e1d7c6');
   rounded(left+.084,y+.081,right-left-.168,.41,.185,'#80974d');
   if(fine){
    for(let x=left+.21;x<right-.13;x+=.264){
     rounded(x-.108,y+.19,.226,.229,.112,'#556739');
     rounded(x-.105,y+.157,.209,.211,.104,'#718345');
     rect(x-.031,y+.187,.057,.049,'#efb65a');
    }
   }
  }
 }
 if(mini&&fine){
  const a=gates[0].right+.094,b=gates[1].left-.094,y=front+halfLane;
  rect(a,y,b-a,.029,'#fcf0d5');
  rect(a,curb-.038,b-a,.024,'#877c6b');
  if(curb-y>.18)for(const x of [a,b-.181]){
   rect(x,y+.064,.181,.071,'#665e52');
   if(large)for(let i=0;i<4;i++)rect(x+.025+i*.04,y+.066,.014,.066,'#c0b29f');
  }
 }
 // Surface details are underneath the exit markings, never obstacles.
 paintVenueParking(c,t,slots,fine);
 // Aprons cross the pavement all the way to the road, with a continuous dark
 // surface and flared kerbs. White arrows mark entry, ochre marks exit.
 for(const {u,left,right,sign} of gates){
  const y=mini?front+.005:stack?front-.045:front+.024;
  const flare=mini?.087:.135;
  const x0=Math.max(.002,left-flare),x1=Math.min(W-.002,right+flare);
  const bend=Math.max(y+.019,reach-.188);
  c.fillStyle=drive;c.beginPath();c.moveTo(left,y);c.lineTo(left,bend);
  c.quadraticCurveTo(left,reach,x0,reach);c.lineTo(x1,reach);
  c.quadraticCurveTo(right,reach,right,bend);c.lineTo(right,y);c.closePath();c.fill();
  c.strokeStyle='#f3ead4';c.lineWidth=stripe+.007;c.beginPath();
  const start=stack||mini?front+halfLane-.026:front+halfLane;
  if(start<bend){
   c.moveTo(left,start);c.lineTo(left,bend);c.quadraticCurveTo(left,reach,x0,reach);
   c.moveTo(right,start);c.lineTo(right,bend);c.quadraticCurveTo(right,reach,x1,reach);
   c.stroke();
  }
  const center=mini?(left+right)/2:u;
  const size=mini?.332:.465;
  arrow(c,center,Math.min(reach-size*.574,H-(mini?.061:.13)),sign*Math.PI/2,size,sign===1?gold:chalk);
 }
}
