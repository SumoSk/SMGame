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
 const dark=0x172f40,glass=0x236477,silver=0xb6cdd2,bronze=0xcf9257;
 const sides=[-1,1],fine=lod>1;
 function hall(x,v,w,d,h){
  box(x,v,.18,w,d,h,dark);
  for(let i=0;i<3;i++){
   box(x,v,.22+i*h/3,w+.04,d+.05,h*.245,glass,4);
   box(x,v,.22+(i+.78)*h/3,w+.11,d+.11,.063,i===2?trim:silver,i===2?11:0);
  }
  box(x,v,h+.2,w+.24,d+.22,.11,ivory);
  box(x,v,h+.32,w-.16,d-.18,.05,steel);
  if(lod)for(let i=-3;i<=3;i++)for(const j of sides)
   box(x+i*w*.15,v+j*(d*.5+.06),.2,.06,.09,h,bronze);
  if(fine)for(let j=-1;j<=1;j++)box(x+w*.26*j,v,h+.38,w*.23,d*.68,.035,0x224862,4);
 }
 function vessel(x,v,z,r,profile){
  for(let i=1;i<profile.length;i++){
   const [base,a]=profile[i-1],[top,b,c,mat]=profile[i];
   drum(x,v,z+base,r*a,r*b,top-base,c,mat||0,i===profile.length-1);
  }
 }
 function basin(x,v,r){
  vessel(x,v,.18,r,[[0,.94],[.22,1,steel],[.74,1,ivory],[.82,1,trim,11],[.87,.92,silver],[.88,.91,0x127ea2]]);
  drum(x,v,1.07,r*.78,r*.78,.01,0x23b4bf);
  drum(x,v,1.09,.21,.21,.18,dark);
  box(x,v,1.25,r*1.98,.15,.07,ivory);
  if(lod)for(let i=0;i<12;i++){
   const a=i*Math.PI/6;box(x+r*.96*Math.cos(a),v+r*.96*Math.sin(a),1.04,.04,.04,.16,steel);
  }
 }
 box(0,0,0,10,4.46,.18,dark);
 box(0,0,.18,9.94,4.39,.035,silver);
 if(power){
  hall(0,0,2.46,3.35,1.94);
  for(const j of sides){
   const x=j*3.14;
   vessel(x,-.16,.22,1.4,[[0,.89],[.29,1,steel],[.43,.95,trim,11],[1.3,.70,ivory],[2.12,.57,silver],[2.75,.55,steel],[3.36,.62,silver],[3.98,.82,ivory],[4.08,.84,trim,11],[4.19,.77,dark],[4.2,.69,steel]]);
   drum(x,-.16,4.43,.88,.88,.025,dark);
   if(lod)for(let k=0;k<12;k++){
    const a=k*Math.PI/6;
    box(x+Math.cos(a)*1.29,-.16+Math.sin(a)*1.29,.22,.09,.09,.52,steel);
    if(fine)box(x+Math.cos(a)*.73,-.16+Math.sin(a)*.73,4.46,.15,.13,.04,bronze);
   }
   for(let i=0;i<2;i++)box(x,1.5+i*.23,.29,2.97,.13,.12,i?bronze:dark);
  }
  drum(0,0,2.34,.8,.68,.34,dark);
  drum(0,0,2.68,.72,.72,.06,trim,11);
 }else if(water){
  basin(-3.16,0,1.55);basin(3.16,0,1.55);
  vessel(0,0,.22,1.1,[[0,.82],[.34,.58,steel],[2.25,.37,ivory],[2.52,.94,silver],[2.92,1.31,glass,4],[3.05,1.32,trim,11],[3.64,1.32,glass,4],[3.77,1.39,ivory],[4.14,.84,silver],[4.26,.2,ivory]]);
  for(const j of sides){
   box(j*1.62,1.84,.25,3.3,.17,.14,0x168196);
   box(j*.54,0,.28,.11,.19,2.35,trim,11);
  }
 }else{
  hall(-1.1,.1,5.7,3.22,1.89);
  for(let i=0;i<4;i++){
   const x=-3.26+i*1.43;
   box(x,1.8,.24,1.18,.12,1.12,dark);
   box(x,1.9,1.38,1.32,.44,.09,[trim,0xffac48,0x47d5ff,ivory][i],11);
   if(lod)for(let n=0;n<5;n++)box(x,1.88,.31+n*.19,1.06,.04,.045,steel);
   for(let n=0;n<5;n++)box(x,-1.12+n*.54,2.25+n*.083,1.36,.56,.08,n===4?trim:0x46776c);
  }
  for(const j of sides){
   vessel(3.31,j*1.02,.22,.93,[[0,.55],[.8,.96,steel],[2.45,.96,ivory],[2.58,.99,trim,11],[2.98,.65,0x499679],[3.14,.18,0x286d5a]]);
   box(2.29,j*1.02,1.8,1.02,.33,.26,dark);
  }
  box(-4.48,0,.23,.51,3.75,2.68,steel);
  box(-4.48,0,2.91,.53,3.8,.11,trim,11);
 }
 if(big){
  box(0,-4.01,0,9.8,2.72,.14,steel);
  if(water){for(const j of sides)basin(j*3.27,-4.02,1.18);hall(0,-4,3.25,1.8,1.07);}
  else if(power){
   for(const j of sides){
    const x=j*2.97;
    box(x,-4,.14,3,1.95,1,dark);
    for(let k=-2;k<=2;k++){
     box(x+k*.53,-4,.17,.36,2,1.05,silver);
     drum(x+k*.53,-4,1.22,.13,.13,.43,steel);
     drum(x+k*.53,-4,1.65,.16,.16,.09,trim,11);
    }
   }
   hall(0,-4,2,2,1.28);
  }else{
   for(let i=0;i<5;i++){
    const x=-3.8+i*1.9;
    box(x,-4,.14,1.62,2,.95,[0x296378,0xa85b39,0x4b8a68,0xd69d42,0x45686b][i]);
    if(lod)for(let k=0;k<6;k++)box(x,-4.85+k*.33,1.09,1.62,.05,.04,silver);
   }
  }
 }
 if(lod)for(const j of sides)for(let i=0;i<5;i++)box(j*(4.61-i*.39),2.05,.22,.34,.23,.23,i%2?0x5a943e:0x357451);
}
