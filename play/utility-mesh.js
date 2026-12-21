// Coordinates use the same local frontage and parking aisles as the factory plots.
export function utilityMesh(m,t,lod){
 const big=!t.starterTier,power=t.kind==='power',water=t.kind==='water';
 const trim=power?0xffba48:water?0x56ebff:0xaaf163,steel=0x395361,ivory=0xf2f1dc;
 const y=big?2.49:-.89,s=big?1:.24;
 const box=(x,v,z,w,d,h,c,mat=0)=>m.box(x*s,y+v*s,.024+z*s,w*s,d*s,h*s,c,mat);
 function drum(x,v,z,r,R,h,c,mat=0,cap=true){
  const n=[8,12,20,28][lod]||8;
  const pt=(a,r,z)=>[(x+r*Math.cos(a))*s,y+(v+r*Math.sin(a))*s,.024+z*s];
  for(let i=0;i<n;i++){
   const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,M=(a+b)/2;
   const A=pt(a,R,z+h),B=pt(b,R,z+h);
   m.quad(pt(a,r,z),pt(b,r,z),B,A,[Math.cos(M),Math.sin(M),0],c,mat);
   if(cap)m.quad(A,B,pt(b,0,z+h),pt(a,0,z+h),[0,0,1],c,mat);
  }
 }
 box(0,0,0,10,4.5,.15,steel);
 box(0,0,.15,9.8,4.3,.08,ivory);
 box(0,0,.23,3,3.72,big?2.6:3.15,0x307786,4);
 const roof=big?2.83:3.38;
 box(0,0,roof,3.28,3.94,.18,ivory);
 box(0,0,roof-.14,3.12,3.8,.12,trim,11);
 box(0,1.88,.23,1,.12,1.05,steel);
 box(0,2,1.3,1.5,.45,.09,ivory);
 for(const side of [-1,1]){
  const x=side*3.17;
  if(power){
   drum(x,0,.23,1.45,.86,2.5,0xb8cbd0);
   drum(x,0,2.73,.86,1.2,1.46,ivory);
   drum(x,0,4.19,1.23,1.23,.15,trim,11);
   drum(x,0,4.35,1.09,1.09,.03,steel);
   if(lod>1)for(let i=0;i<10;i++)box(x+.96*Math.cos(i*.628),.96*Math.sin(i*.628),4.39,.09,.09,.19,ivory);
  }else if(water){
   drum(x,0,.23,1.49,1.49,big?.69:2.69,ivory);
   drum(x,0,big?.92:2.92,1.39,1.39,.05,0x128dbd);
   drum(x,0,big?.98:2.98,1.22,1.22,.04,trim,9);
   if(lod>0)box(x,0,big?1.06:3.06,2.91,.13,.1,steel);
  }else{
   box(x,0,.23,2.7,3.24,1.89,steel);
   box(x,0,2.12,2.85,3.38,.19,ivory);
   box(x,1.65,.23,2.13,.12,1.45,0x203942);
   box(x,1.73,1.76,2.28,.1,.15,trim,11);
   drum(x,-.62,2.31,.55,.99,1.01,0x53a57d);
   box(x,.97,2.35,.92,2,.12,steel);
   if(lod)for(let i=0;i<8;i++)box(x,i*.23,2.48,1.04,.08,.05,ivory);
  }
  if(lod)for(let j=0;j<5;j++)box(side*1.52,j*.82-1.64,.23,.094,.11,roof-.24,ivory);
 }
 // Large power station: compact rear transformer and heat-recovery gallery.
 // Keep all additions inside the existing 10 x 4.5 equipment platform.
 if(big&&power){
  box(0,-1.88,.23,8.8,.64,.18,steel);
  for(const side of [-1,1]){
   const x=side*3.18;
   box(x,-1.88,.41,2.56,.62,.72,0x526c78);
   box(x,-1.88,1.13,2.64,.66,.10,ivory);
   box(x,-2.21,.77,2.35,.04,.12,trim,11);
   if(lod>0)for(let i=0;i<6;i++)
    box(x-1.02+i*.4,-2.22,.43,.07,.06,.62,steel);
   box(side*1.55,-1.85,.41,.46,.62,1.12,steel);
   box(side*1.55,-1.85,1.53,.52,.68,.09,trim,11);
  }
  box(0,-1.88,.41,2.44,.62,.88,0x395361);
  box(0,-1.88,1.29,2.56,.66,.12,ivory);
  box(0,-2.21,.96,2.16,.04,.13,0x56ebff,11);
  if(lod>1)for(let i=0;i<5;i++)
   box(-.84+i*.42,-1.88,1.41,.24,.38,.09,steel);
 }
 // Dedicated power yard on the open apron, outside the original platform.
 if(big&&power){
  const yard=(x,v,z,w,d,h,c,mat=0)=>box(x,v-y,z,w,d,h,c,mat);
  yard(0,-1.55,0,8.8,2.65,.10,0x52616a);
  for(const side of [-1,1]){
   const x=side*2.65;
   yard(x,-1.55,.10,3.1,2.22,.13,0xb8cbd0);
   yard(x,-1.55,.23,2.45,1.65,.88,steel);
   yard(x,-1.55,1.11,2.58,1.75,.13,ivory);
   yard(x,-2.43,.54,2.45,.09,.14,trim,11);
   for(const dx of [-.78,0,.78]){
    drum(x+dx,-1.55-y,1.24,.23,.23,.43,0x8299a6);
    drum(x+dx,-1.55-y,1.67,.30,.30,.09,trim,11);
   }
   if(lod>0)for(let j=0;j<7;j++)
    yard(x-1.05+j*.35,-2.39,.27,.10,.12,.66,0x263c49);
   yard(x,-.35,.10,2.55,.16,.18,trim,11);
  }
  yard(0,-1.55,.10,1.45,2.25,.12,0x293e49);
  for(const v of [-2.15,-1.02]){
   drum(0,v-y,.22,.53,.53,.88,0x8da5b1);
   drum(0,v-y,1.10,.55,.55,.12,0x56ebff,11);
  }
  yard(0,-1.55,.30,.15,1.1,.17,trim,11);
  yard(0,-.37,.10,7.8,.10,.11,0x56ebff,11);
  if(lod>1)for(const side of [-1,1])for(let j=0;j<5;j++)
   yard(side*4.15,-2.55+j*.46,.10,.08,.24,.025,trim);
 }
 if(power)drum(0,0,roof+.22,1.32,1.32,.23,trim,11,false);
 if(lod>1)for(const a of [-1,1])for(let i=0;i<6;i++)box(a*(1.84+i*.49),1.98,.23,.38,.32,.32,0x538551);
}
