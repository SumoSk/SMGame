// R40. Catalog keys predate the current house names. Mahanakhon keeps its
// dedicated model, including the drive-through parking beneath its podium.
const homes=new Set(['home_starter','home_large','home_dual','home_grand']);
export const isResidence=t=>homes.has(t.key);
export function residentialBounds(t){
 if(t.compactCottage)return {w:2.89,back:-1.45,front:-.24};
 const half=t.plotHeight*.5;
 return {w:t.plotWidth-2.18,back:(t.parkingZoneDepth??6.5)+.1-half,front:t.frontageV-half-.53};
}
const sides=[-1,1],tau=Math.PI*2,{sin,cos}=Math;
const cream=0xffefd7,stone=0xd6b692,pearl=0xfffbec,brass=0xbe8841,gold=0xffcb6d,
 wood=0x8e4c2b,bronze=0x846043,glass=0x538793,slate=0x24455c,sea=0x18899a,
 water=0x28bad0,leaf=0x387246,warm=0xffdd97,rose=0xe34281,white=0xfff5da,
 ink=0x171c33,alloy=0x354665,cyan=0x44eeff,pink=0xff42ba;
export function drawResidence(m,t,lod,shrub,tree,palm,rng){
 const {w,back,front}=residentialBounds(t),d=front-back,base=.043;
 const far=lod===0,fine=lod>=2,close=lod===3;
 const P=(x,y,z)=>[x,y+back,z+base];
 const box=(x,y,z,W,D,H,c,id=0,top=c)=>m.box(x,back+y,base+z,W,D,H,c,id,top);
 const flat=(x,y,z,W,D,c,id=0)=>m.flat(x,back+y,base+z,W,D,c,id);
 function pane(x,y,z,W,H,c,id=0,n=1){
  m.quad(P(x-W/2,y,z),P(x+W/2,y,z),P(x+W/2,y,z+H),P(x-W/2,y,z+H),[0,1,0],c,id,n,1);
 }
 function strip(a,b,size,c,id=0){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],side=Math.abs(y)>Math.abs(x);
  const f=size*.5/(Math.hypot(side?y:x,z)||1);
  const offset=(p,k)=>[p[0]+(side?0:k*z*f),p[1]+(side?k*z*f:0),p[2]-k*(side?y:x)*f];
  m.quad(offset(a,-1),offset(b,-1),offset(b,1),offset(a,1),side?[1,0,0]:[0,1,0],c,id);
 }
 function drum(x,y,z,r,h,c,R=r,n=fine?16:8,id=0,cap=c){
  const pt=(j,a,b)=>P(x+a*cos(tau*j/n),y+a*sin(tau*j/n),z+b);
  const slope=(r-R)/h,s=1/Math.hypot(1,slope);
  for(let i=0;i<n;i++){
   const a=tau*(i+.5)/n;
   m.quad(pt(i,r,0),pt(i+1,r,0),pt(i+1,R,h),pt(i,R,h),[s*cos(a),s*sin(a),s*slope],c,id,1,h);
  }
  if(R>0)for(let i=1;i<n-1;i+=2)
   m.quad(pt(0,R,h),pt(i,R,h),pt(i+1,R,h),pt(Math.min(i+2,n-1),R,h),[0,0,1],cap,id===11?11:0);
 }
 function planter(x,y,z,W,D,H=.098){
  if(far)return;
  box(x,y,z,W,D,H,stone,0,leaf);
  if(!fine)return;
  const n=Math.max(1,Math.floor(W/.195)),r=Math.min(.19,D*.9);
  for(let j=0;j<n;j++)shrub(m,x+W*((j+.5)/n-.5),back+y,base+z+H-.017,r,j%2?0x5d8839:leaf,j%3?rose:white);
 }
 function lamp(x,y,z){
  box(x,y,z,.058,.058,.245,bronze);
  box(x,y,z+.245,.085,.085,.109,warm,11);
  box(x,y,z+.354,.101,.101,.025,brass);
 }
 // Round the slab corners without increasing the number of floors or
 // extending a balcony above either driveway.
 function slab(x,y,z,W,D,h,r,c,id=0,cap=c){
  const n=close?5:fine?3:1,p=[];
  for(let j=0;j<4;j++)for(let i=0;i<=n;i++){
   const a=(j+i/n)*tau/4;
   p.push([x+(j===0||j===3?1:-1)*(W/2-r)+r*cos(a),y+(j<2?1:-1)*(D/2-r)+r*sin(a)]);
  }
  const v=(i,h)=>P(...p[i%p.length],z+h);
  for(let i=0;i<p.length;i++){
   const A=v(i,0),B=v(i+1,0),dx=B[0]-A[0],dy=B[1]-A[1],l=Math.hypot(dx,dy);
   m.quad(A,B,v(i+1,h),v(i,h),[dy/l,-dx/l,0],c,id,l,h);
  }
  for(let i=1;i<p.length-1;i+=2)m.quad(v(0,h),v(i,h),v(i+1,h),v(i+2,h),[0,0,1],cap);
 }
 const grand=t.key==='home_grand';
 box(0,d/2,-base,w,d,base,stone,0,grand?alloy:0xdcc9b1);
 function cottage(){
  // Same single-storey silhouette, offset porch and flower window as R39.
  const x=-.488,y=.536;
  box(0,y,0,1.987,.889,.527,cream,50);
  box(0,y,.516,2.147,1.028,.059,pearl);
  const h=.575,H=.894,l=1.086,b=.53,roof=0xc75a33;
  for(const s of sides){
   m.quad(P(-l,y+s*b,h),P(l,y+s*b,h),P(.462,y,H),P(-.462,y,H),[0,s*.516,.856],roof,5,2.17,.618);
   m.quad(P(s*l,y-b,h),P(s*l,y+b,h),P(s*.462,y,H),P(s*.462,y,H),[s*.455,0,.89],roof,5,1.06,.688);
   if(fine)for(const j of sides)strip(P(s*l,y+j*b,h+.009),P(s*.462,y,H+.009),.022,0xe68957);
  }
  box(0,y,H-.003,.955,.041,.028,roof);
  box(x,1.008,.018,.243,.059,.391,wood,16);
  box(x,1.077,.417,.53,.244,.044,pearl);
  if(far)return;
  for(const j of sides)box(j*.998,.48,.089,.019,.494,.284,glass,15);
  pane(-.845,.992,.107,.186,.299,bronze,54);
  box(x,1.085,.001,.56,.217,.044,stone,0,cream);
  pane(.401,.993,.113,.816,.313,glass,54,3);
  box(.401,1.003,.421,.852,.079,.031,bronze);
  planter(.401,1.088,.043,.893,.18,.078);
  for(const s of sides){
   box(x+s*.213,1.156,.044,.034,.039,.375,wood);
   box(x+s*.167,1.014,.26,.034,.046,.087,warm,11);
   planter(s*1.234,.606,0,.319,1.146);
   if(fine)for(let j=0;j<4;j++)shrub(m,s*1.232,back+.387+j*.209,base+.112,.217,leaf,j%2?rose:white);
   if(fine)tree(m,s*1.18,back+.486,base+.072,.323,rng);
  }
  if(close){
   box(x+.076,1.039,.181,.012,.015,.086,gold);
   for(let i=0;i<6;i++)shrub(m,.943,back+.985,base+.076+i*.077,.155,leaf,i%2?rose:white);
  }
 }
 function residence(){
  const y=1.153;
  box(0,y,0,4.179,1.575,2.013,glass,15,stone);
  for(const s of sides){
   box(s*1.426,y,.018,1.535,1.757,1.991,0x356171,15);
   if(!far)for(let i=0;i<4;i++)box(s*(.473+.078*i),2.072,.035,.043,.209,2.003,bronze,16,brass);
  }
  for(let i=1;i<=4;i++){
   const h=.503*i;
   if(far){box(0,y,h-.067,4.965,2.157,.067,cream);continue}
   if(i===4)slab(0,y,h-.067,5.051,2.215,.082,.421,cream,50,stone);
   else for(const s of sides){
    const x=s*1.521;
    slab(x,y,h-.064,2.01,2.235,.071,.348,pearl,50);
    if(fine){
     slab(x,y,h+.008,1.969,2.202,.128,.343,glass,53);
     slab(x,y,h+.136,1.978,2.207,.016,.344,bronze,0,0xd2b394);
     planter(x+s*.383,2.157,h+.016,.583,.181,.093);
    }
   }
  }
  box(0,2.24,.387,1.336,.703,.065,bronze,0,cream);
  pane(0,1.968,.005,.854,.376,warm,54,4);
  const z=2.029;
  slab(-.56,1.577,z,2.814,1.019,.128,.214,pearl,50,water);
  flat(-.56,1.577,z+.129,2.568,.862,water,9);
  if(far)return;
  for(const s of sides){
   box(s*.531,2.474,0,.056,.056,.389,bronze);
   planter(s*1.716,2.53,0,1.746,.366);
   if(fine)palm(m,s*2.446,back+2.396,base+.062,.416,rng);
   planter(s*2.236,1.312,z,.306,1.397);
   if(fine)tree(m,s*2.175,back+.852,base+z+.098,.376,rng);
   for(const j of sides)box(1.416+s*.51,.749+j*.385,z,.046,.046,.418,wood);
  }
  box(1.416,.755,z+.41,1.264,.953,.041,bronze);
  if(fine){
   for(const s of sides){
    box(2.482*s,1.284,z+.1,.026,1.715,.137,glass,53);
    for(let i=0;i<3;i++)box(s*(.469+i*.091),2.224,.027,.023,.026,1.919,brass,11);
   }
   for(let i=0;i<11;i++)box(.816+.12*i,.755,z+.451,.069,.968,.029,wood);
   for(let i=0;i<3;i++){
    box(1.085+i*.289,1.673,z,.181,.431,.074,cream);
    box(1.085+i*.289,1.519,z+.067,.183,.113,.045,white);
   }
   pane(0,2.599,.409,1.263,.018,warm,11);
  }
 }
 // A ceremonial court enclosed by two projecting galleries. The principal
 // dome sits above the throne hall, with smaller cupolas over the corner halls.
 function palace(){
  const marble=0xffefd1,patina=0x157588;
  function dome(x,y,z,r,h,main){
   const n=far?8:main&&fine?24:12,steps=far?2:fine?6:4;
   drum(x,y,z,r*.906,r*.43,cream,r*.906,n,50);
   drum(x,y,z+r*.403,r*1.016,r*.092,brass,r*1.016,n,11);
   const baseZ=z+r*.495;
   const point=(i,a)=>P(x+(r+.009)*cos(a)*cos(tau*i/n),y+(r+.009)*cos(a)*sin(tau*i/n),baseZ+h*sin(a));
   for(let j=0;j<steps;j++){
    const a=j*1.413/steps,b=(j+1)*1.413/steps;
    drum(x,y,baseZ+h*sin(a),r*cos(a),h*(sin(b)-sin(a)),patina,r*cos(b),n,52);
    if(!far)for(let i=0;i<n;i+=2)strip(point(i,a),point(i,b),main?.026:.016,gold,11);
   }
   const top=baseZ+h*.984;
   drum(x,y,top,r*.198,r*.236,gold,r*.146,8,11);
   if(!main||far)drum(x,y,top+r*.236,r*.181,r*.351,brass,.008,8,11);
   if(!far){
    drum(x,y,z+.012,r*.964,r*.04,brass,r*.964,n,11);
    if(main){
     drum(x,y,top+.201,.195,.044,brass,.184,12,11);
     drum(x,y,top+.245,.14,.263,marble,.127,12,50);
     drum(x,y,top+.502,.174,.213,brass,.028,12,11);
     drum(x,y,top+.712,.032,.211,gold,.004,8,11);
     if(fine)for(let i=0;i<8;i++)
      box(x+.139*cos(i*tau/8),y+.139*sin(i*tau/8),top+.27,.044,.044,.204,warm,11);
    }
    if(fine)for(let i=0;i<n;i+=2){
     const a=tau*i/n;
     box(x+r*.904*cos(a),y+r*.904*sin(a),z+r*.064,r*.105,r*.105,r*.291,warm,11);
    }
   }
  }
  function column(x,y,z,h,r){
   if(lod<2){box(x,y,z,2*r,2*r,h,marble);return}
   drum(x,y,z,r,h,pearl,r*.847,close?10:6,50);
   for(const v of [z,z+h-.074]){
    box(x,y,v,r*2.681,r*2.681,.074,marble,50);
    if(fine)box(x,y,v+.046,r*2.763,r*2.763,.02,brass,11);
   }
  }
  function hall(x,y,W,D,H,bays){
   box(x,y,.084,W,D,H-.084,marble,50);
   box(x,y,H-.048,W+.086,D+.086,.079,cream,50,slate);
   box(x,y,H+.031,W-.06,D-.06,.113,slate,17);
   const f=y+D/2;
   if(!far){
    box(x,y,H-.104,W+.062,D+.062,.029,gold,11);
    box(x,y,.726,W+.066,D+.066,.056,stone,50);
    for(const s of sides){
     const u=x+s*(W/2+.006);
     m.quad(P(u,y-D/2,.183),P(u,f,.183),P(u,f,H-.168),P(u,y-D/2,H-.168),[s,0,0],marble,51,Math.round(D/.345),2);
    }
   }
   for(const s of sides)pane(x,y+s*(D/2+.01),.169,W-.051,H-.302,marble,51,bays);
   if(!far){
    box(x,f+.041,.212,W+.023,.098,.052,brass);
    box(x,f+.041,1.033,W+.043,.062,.031,stone,50);
    box(x,f+.019,H+.121,W+.043,.056,.019,brass,11);
    if(close)for(let i=0;i<bays;i++){
     const u=x+W*((i+.5)/bays-.5);
     box(u,f+.042,H-.147,.064,.057,.12,brass,11);
     box(u,f+.063,.681,.217,.069,.063,bronze);
     for(const j of sides)box(u+.072*j,f+.079,.708,.021,.029,.134,gold,11);
    }
   }
   if(close)for(let i=0;i<=bays;i++){
    const u=x+W*(i/bays-.5);
    box(u,f+.023,.137,.057,.066,H-.253,pearl,50);
    box(u,f+.023,H-.185,.091,.087,.074,brass);
    if(close)drum(u,f,H+.044,.043,.119,brass,.009,6,11);
   }
  }
  box(0,1.361,0,5.723,2.553,.12,stone,19,marble);
  hall(0,.813,5.452,1.311,1.454,15);
  hall(0,1.152,2.184,1.952,1.972,5);
  dome(0,1.105,2.091,.913,.936,true);
  for(const s of sides){
   hall(s*2.301,1.699,.935,2.601,1.277,3);
   hall(s*2.297,2.725,1.055,.997,1.602,3);
   dome(s*2.297,2.734,1.745,.462,.451,false);
   if(!far){
    for(let i=0;i<4;i++)column(s*1.731,1.598+.312*i,.104,1.018,.054);
    box(s*1.783,2.028,1.121,.356,1.33,.084,cream,50);
    box(s*1.627,2.028,1.194,.045,1.31,.036,gold,11);
    // Gilded roof balustrade and urns crown each gallery.
    if(fine)for(let i=0;i<4;i++){
     const u=s*(1.313+i*.388);
     box(u,1.517,1.501,.119,.1,.231,marble,50);
     drum(u,1.517,1.73,.061,.095,brass,.098,8,11);
     drum(u,1.517,1.825,.098,.115,brass,.019,8,11);
    }
    for(const j of sides)column(s*2.297+j*.417,3.308,.093,1.386,.055);
   }
  }
  // Deep portico, double stairs and a triangular sculpted pediment.
  const y=2.635;
  for(let i=0;i<6;i++)box(0,2.558+.084*i,.003,2.352+.061*i,.551,.239-.038*i,marble,50);
  if(!far)for(let i=0;i<6;i++)flat(0,2.772+.084*i,.244-.038*i,.568,.114,0xa31f41);
  pane(0,2.143,.251,.643,1.252,gold,51);
  for(const s of sides)for(let i=0;i<3;i++)column(s*(.37+i*.32),y,.242,1.498,.086);
  box(0,2.411,1.734,2.352,.755,.177,cream,50);
  box(0,2.418,1.881,2.447,.773,.052,brass,11);
  const peak=P(0,2.812,2.385);
  for(const s of sides){
   const p=P(s*1.21,2.812,1.925);
   m.quad(P(0,2.812,1.925),p,peak,peak,[0,1,0],stone,50);
   strip(p,peak,.054,white,50);
   if(!far)strip(P(s*1.047,2.832,1.968),P(0,2.832,2.333),.021,gold,11);
   m.quad(p,peak,P(0,2.109,2.385),P(s*1.21,2.109,1.925),[s*.34,0,.94],slate,5,1.22,.742);
  }
  if(fine){
   for(let j=0;j<12;j++){
    const a=tau*j/12;
    strip(P(0,2.854,2.099),P(.22*cos(a),2.854,2.099+.138*sin(a)),.023,gold,11);
   }
   for(let i=0;i<25;i++)box((i-12)*.09,2.81,1.77,.044,.039,.082,brass);
  }
  // Formal parterres flank the axial fountain and the gate.
  const Y=4.179;
  drum(0,Y,.002,.908,.064,stone,.924,far?10:24,0,cream);
  drum(0,Y,.067,.781,.021,sea,.781,far?10:24,9,water);
  for(let j=0;j<3;j++){
   const z=.082+.209*j;
   drum(0,Y,z,.078,.169,cream,.051,8,50);
   drum(0,Y,z+.161,.077,.052,brass,.289-.092*j,12,11,water);
  }
  if(!far)for(let i=0;i<10;i++){
   const a=tau*i/10,pt=u=>P(u*cos(a),Y+u*sin(a),.105+.576*(1-u/.681)+.731*u*(.681-u));
   for(let j=0;j<4;j++)strip(pt(j*.17),pt((j+1)*.17),.012,0x9ffaff,11);
  }
  for(const s of sides){
   for(let i=0;i<2;i++){
    const x=s*(1.508+i*.808);
    flat(x,4.327,.005,.744,1.746,leaf);
    if(far)continue;
    for(const j of sides){
     planter(x,4.327+j*.633,.012,.675,.18,.086);
     box(x+j*.273,4.327,.013,.111,1.28,.131,leaf);
    }
    drum(x,4.327,.015,.238,.236,0x357c48,.199,8);
    drum(x,4.327,.246,.211,.496,0x367245,.012,8);
    if(fine)for(const j of sides)lamp(x+j*.256,5.148,.013);
   }
   if(!far){
    box(s*1.796,5.247,0,2.042,.081,.121,cream,50);
    box(s*1.796,5.247,.306,1.992,.021,.022,brass,11);
    if(close)for(let j=0;j<16;j++)box(s*(.921+j*.117),5.247,.108,.018,.021,.204,brass);
    for(let j=0;j<3;j++){
     const u=s*(.833+j*.962);
     box(u,5.198,0,.171,.162,.419,marble,50);
     drum(u,5.198,.418,.092,.147,gold,.024,8,11);
    }
   }
  }
 }
 // The chase advances by distance around bends, so segments of different
 // lengths have one speed. A static strip is sufficient at the farthest LOD.
 function trace(points,color,width=.044){
  let distance=0;
  for(let i=1;i<points.length;i++){
   const a=P(...points[i-1]),b=P(...points[i]),dx=b[0]-a[0],dz=b[2]-a[2],l=Math.hypot(dx,dz);
   if(far||!m.motion)strip(a,b,width,color,11);
   else{
    const pt=(p,j)=>[p[0]+j*dz*width/(2*l),p[1],p[2]-j*dx*width/(2*l)];
    m.motion.quad(pt(a,-1),pt(b,-1),pt(b,1),pt(a,1),[distance,0,0],color,11,l,1);
    if(fine&&m.rays)m.rays.quad(pt(a,-5),pt(b,-5),pt(b,5),pt(a,5),[distance,0,0],color,12,l,1);
   }
   distance+=l;
  }
 }
 function neonHeights(){
  const z=.61;
  box(0,2.204,0,7.933,3.992,z,ink,15,alloy);
  box(0,2.327,z,8.038,4.298,.122,ink,0,alloy);
  const bridge=3.48;
  function tower(x,W,y,D,floors,s){
   const bottom=z+.122,H=floors*.493,top=bottom+H,F=y+D/2;
   box(x,y,bottom,W,D,H,0x3c6274,15,alloy);
   box(x+s*(W*.5-.114),y-.121,bottom,.424,D+.133,H+.312,ink,16);
   box(x-s*.437,y-.322,top,W*.597,D*.593,.492,slate,15);
   box(x-s*.437,y-.322,top+.492,W*.632,D*.628,.129,ink,0,alloy);
   const spine=x+s*W*.272;
   box(spine,F+.107,bottom,.411,.336,H+.244,ink,16);
   for(let i=1;i<=floors;i++){
    const u=bottom+i*.493;
    const step=(i%4===0||i===floors);
    if(far&&!step)continue;
    const thick=step?.127:.062;
    box(x,y,u-thick,W+(step?.486:.191),D+(step?.586:.177),thick,ink,0,alloy);
    if(step){
     box(x,y,u-.037,W+.491,D+.593,.019,s<0?cyan:pink,11);
     if(fine){
      const v=x-s*.436;
      planter(v,F+.171,u,1.193,.212);
      tree(m,v,back+F+.119,base+u+.056,.359,rng);
     }
    }else if(fine){
     const v=x-s*.531;
     box(v,F+.098,u,1.173,.113,.127,slate,53);
     box(v,F+.098,u+.127,1.178,.12,.017,alloy);
    }
   }
   for(const j of sides){
    const v=x-s*.337+j*.494;
    box(v,y-.407,top+.622,.039,.04,j<0?.468:.782,alloy);
    box(v,y-.407,top+(j<0?1.09:1.404),.065,.06,.075,pink,11);
    box(x+j*W*.496,y-D*.502,bottom,.04,.041,H,cyan,11);
   }
   // Offset neon risers and the penthouse crown, clear of the sky bridge.
   const v=F+.335;
   trace([[spine-s*.638,v,bottom],[spine-s*.638,v,2.115],[spine,v,2.743],
    [spine,v,top-.482],[spine-s*.479,v,top],[x-s*(W*.5+.178),v,top]],pink,.071);
   trace([[spine+s*.142,v,bottom],[spine+s*.142,v,top+.206]],cyan);
   trace([[x-s*.437-W*.306,y-.322+D*.316,top+.585],[x-s*.437+W*.306,y-.322+D*.316,top+.585]],cyan);
   if(!far){
    for(const j of sides){
     const u=x+j*(W*.5+.101);
     box(u,y-.387,top,.411,1.813,.393,ink,16);
     box(u,y-.387,top+.392,.434,1.833,.039,alloy);
     box(u,y-.387,top+.373,.444,1.839,.017,s<0?pink:cyan,11);
    }
    if(fine){
     for(let i=0;i<7;i++)box(spine,F+.286,top-.912+.11*i,.224,.017,.036,cyan,11);
     for(let i=0;i<4;i++){
      const u=x+s*W*.439;
      box(u,F+.065,1.161+i*.806,.198,.16,.711,alloy,17);
      box(u,F+.151,1.312+i*.806,.032,.018,.404,pink,11);
     }
    }
    for(let i=0;i<3;i++){
     const u=x-s*(W/2-.037-.075*i);
     box(u,F+.13,bottom,.037,.214,H,alloy,16);
    }
    for(const j of sides)box(x+j*(W*.5+.115),y-.385,bottom,.049,.102,H,j<0?pink:cyan,11);
   }
  }
  tower(-2.231,2.921,1.886,2.931,13,-1);
  tower(2.409,2.763,2.006,2.656,8,1);
  box(.108,2.631,bridge,2.166,.789,.542,glass,15);
  for(const j of [0,1]){
   const h=bridge+j*.535;
   box(.108,2.631,h,2.224,.898,.084,alloy);
   trace([[-.887,3.088,h+.046],[1.101,3.088,h+.046]],j?pink:cyan);
  }
  // Sunken glass lobby, pool terrace and angled porte cochere.
  box(0,4.164,0,3.768,.692,.608,glass,15);
  pane(0,4.517,.004,2.143,.549,bronze,54,7);
  box(0,4.427,.609,4.785,1.231,.13,ink,0,alloy);
  flat(0,4.419,.74,4.423,.946,water,9);
  box(0,5.02,.738,4.627,.045,.139,sea,53);
  trace([[-2.36,5.047,.683],[2.36,5.047,.683]],cyan,.054);
  for(const s of sides){
   strip(P(2.673*s,4.97,.059),P(s*2.253,4.97,.672),.197,ink);
   trace([[s*2.657,5.055,.041],[s*2.249,5.055,.64],[s*1.396,5.055,.64]],pink);
   planter(s*3.53,4.916,.002,1.419,.701,.166);
   if(!far)for(const j of sides)palm(m,s*3.551+j*.245,back+4.708,base+.125,.597,rng);
   if(fine){
    for(let i=0;i<5;i++){
     const x=s*(1.831+.399*i);
     box(x,4.254,.811,.183,.172,.534,ink);
     box(x,4.349,.853,.091,.031,.447,i%2?cyan:pink,11);
    }
    for(let i=0;i<6;i++)box(s*(1.487+.146*i),4.516,.016,.043,.051,.573,bronze);
    for(let i=0;i<4;i++)lamp(s*(.669+i*.428),5.213,0);
   }
  }
 }
 switch(t.key){
  case 'home_starter':return cottage();
  case 'home_large':return residence();
  case 'home_dual':return palace();
  case 'home_grand':return neonHeights();
 }
}
