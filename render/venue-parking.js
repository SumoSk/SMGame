// Lot coordinates in the same space as lotSlots. Only colour the spare
// depth beyond the parked vehicle. Keep both aisles and gate necks open.
export function parkingBeds(t,slots){
 const compact=t.compactCottage, W=t.plotWidth,pitch=t.parkingPitch;
 const first=slots[0], last=slots.at(-1), beds=[];
 if(!first)return beds;
 const edge=first.v-.42;
 if(compact)return [{x:first.u-pitch/2,y:1.267,w:t.parkingColumns*pitch,h:edge-1.267}];
 beds.push({x:.08,y:.08,w:W-.16,h:edge-.08});
 // Unused end of the final bank. Never cover a reserved parking position.
 const end=last.u+pitch/2+.04;
 if(W-1.12-end>.46)beds.push({x:end,y:last.v-.4,w:W-1.12-end,h:.91});
 return beds;
}
export function paintVenueParking(c,t,slots,fine){
 const rect=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(x,y,w,h)};
 const mini=t.compactCottage;
 for(const {x,y,w,h} of parkingBeds(t,slots)){
  rect(x,y,w,h,'#ddd6bc');
  rect(x+.046,y+.033,w-.092,h-.066,'#819f61');
  if(mini){
   rect(x+w/2-.21,y,.42,h,'#cec4ad');
   for(const u of [x,x+w-.33])rect(u,y,.33,h,'#cec4ad');
  }else if(fine){
   rect(x+.053,y+.05,w-.106,.046,'#597948');
  }
 }
 if(!fine)return;
 for(const slot of slots){
  const sign=slot.v<slot.aisle?-1:1;
  const y=slot.v+sign*.372;
  rect(slot.u-.127,y-.023,.254,.046,'#3e4847');
  rect(slot.u-.117,y-.025,.234,.033,'#e4cd95');
 }
 if(!mini){
  for(const u of [.45,t.plotWidth-.45]){
   for(let i=-2;i<=2;i++)rect(u+i*.122-.033,t.parkingZoneDepth+.095,.066,.308,'#cccabb');
  }
 }
}
