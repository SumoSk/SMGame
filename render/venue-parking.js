// Lot coordinates in the same space as lotSlots. Only colour the spare
// depth beyond the parked vehicle. Keep both aisles and gate necks open.
export function parkingBeds(t,slots){
 const compact=t.compactCottage, W=t.plotWidth,pitch=t.parkingPitch;
 const first=slots[0], last=slots.at(-1), beds=[];
 if(!first)return beds;
 const edge=first.v-.42;
 if(compact)return edge<1.34?[]:[{x:first.u-pitch/2,y:1.267,w:t.parkingColumns*pitch,h:edge-1.267}];
 if(!t.stackedParking||!t.parkingZoneDepth)return beds;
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
 // Flush edging, inset channels and segmented kerbs. Everything here is
 // under the wheels on the existing lot texture, never a collision surface.
 const W=t.plotWidth,edge=slots[0].v-.42;
 const drain=(x,y)=>{
  rect(x-.108,y-.037,.216,.074,'#354447');
  for(let i=-3;i<=3;i++)rect(x+i*.027-.006,y-.034,.012,.068,'#838c87');
 };
 if(mini){
  for(const u of [.215,W-.215])drain(u,t.parkingAisle-.308);
  for(const u of [.57,1.02,1.92,2.37])rect(u,1.271,.024,.199,'#ccbfa9');
 }else if(t.stackedParking&&t.parkingZoneDepth){
  for(const u of [.45,W-.45]){
   drain(u,edge+.21);drain(u,t.parkingZoneDepth-.148);
   const D=t.frontageV-t.parkingZoneDepth-.561;
   rect(u-.347,t.parkingZoneDepth,.024,D,'#a5abab');
   rect(u+.322,t.parkingZoneDepth,.024,D,'#a5abab');
  }
  for(let i=0;i<Math.floor((W-.24)/.32);i++){
   rect(.108+i*.32,edge-.046,.302,.046,i%2?'#f0dfb9':'#8a918a');
  }
 }

 for(const slot of slots){
  const sign=slot.v<slot.aisle?-1:1;
  const y=slot.v+sign*.372;
  rect(slot.u-.127,y-.023,.254,.046,'#3e4847');
  rect(slot.u-.117,y-.025,.234,.033,'#e4cd95');
  for(const a of [-.069,.069])rect(slot.u+a-.019,y-.025,.038,.033,'#5a6562');
 }
 if(!mini&&t.stackedParking&&t.parkingZoneDepth){
  for(const u of [.45,t.plotWidth-.45]){
   for(let i=-2;i<=2;i++)rect(u+i*.122-.033,t.parkingZoneDepth+.095,.066,.308,'#cccabb');
  }
 }
}
