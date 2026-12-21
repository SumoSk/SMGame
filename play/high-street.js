// R41 • retail and dining use the original paved rectangle. +y faces the road.
// Geometry is shared per catalog key and LOD, including the roof emblems.
import {finish} from './venue-finishes.js?v=r44.19';
const {cos,sin,PI}=Math,tau=PI*2,sides=[-1,1];
const cream=0xfff1d8,white=0xfffcf0,gold=0xffb945,warm=0xffde99,wood=0x864124,
 brass=0xc68436,brick=0xb74c31,leaf=0x3c8547,rose=0xe13560,red=0xeb3b28,
 sea=0x128c83,mint=0x1ae5b3,aqua=0x4befff,pink=0xff4ba6,glass=0x376275,
 ink=0x142039,steel=0x374263,smoke=0xeddccb,skin=0xe6ac7d;
const colours=[rose,gold,sea,white,0x6392cc,0xff763e,0x9958be];
// The build dock uses mall. Keep legacy shop keys drawable without making
// retired businesses available to the simulation again.
export const isHighStreet=t=>t.kind==='mall'||t.kind==='shop'||t.kind==='restaurant';
export function highStreet(m,t,bounds,lod,shrub,palm,rng){
 const {w,back,front}=bounds,d=front-back,R=w/2,h=.042;
 const k=t.compactCottage?0:t.modelTier,large=k===3,food=t.kind==='restaurant';
 const far=lod===0,fine=lod>=2,close=lod===3;
 const P=(x,y,z)=>[x,y+back,z+h];
 const box=(x,y,z,W,D,H,c,id=0,top=c)=>m.box(x,y+back,z+h,W,D,H,c,id,top);
 const flat=(x,y,z,W,D,c,id=0)=>m.flat(x,y+back,z+h,W,D,c,id);
 function face(x,y,z,W,H,c,id=0,n=1){
  m.quad(P(x-W/2,y,z),P(x+W/2,y,z),P(x+W/2,y,z+H),P(x-W/2,y,z+H),[0,1,0],c,id,n,1);
 }
 function line(A,B,W,c,id=0){
  const dx=B[0]-A[0],dz=B[2]-A[2],L=Math.hypot(dx,dz)||1;
  const q=(p,s)=>[p[0]+s*dz*W/(2*L),p[1],p[2]-s*dx*W/(2*L)];
  m.quad(q(A,-1),q(B,-1),q(B,1),q(A,1),[0,1,0],c,id);
 }
 // Upright discs tilt back a little so the emblem reads from above.
 function oval(x,y,z,rx,rz,c,id=0,n=far?8:fine?16:10,lean=0){
  const p=i=>P(x+rx*cos(i*tau/n),y-lean*rz*sin(i*tau/n),z+rz*sin(i*tau/n));
  for(let i=0;i<n;i+=2)m.quad(P(x,y,z),p(i),p(i+1),p(i+2),[0,1,0],c,id);
 }
 function drum(x,y,z,r,H,c,top=c,r2=r,n=far?6:10,id=0){
  const p=(i,a,b)=>P(x+a*cos(tau*i/n),y+a*sin(tau*i/n),z+b);
  for(let i=0;i<n;i++){
   const a=tau*(i+.5)/n;
   m.quad(p(i,r,0),p(i+1,r,0),p(i+1,r2,H),p(i,r2,H),[cos(a),sin(a),0],c,id);
  }
  for(let i=1;i<n-1;i+=2)m.quad(p(0,r2,H),p(i,r2,H),p(i+1,r2,H),p(Math.min(n-1,i+2),r2,H),[0,0,1],top,id===11?11:0);
 }
 function plant(x,y,W,D=.223){
  if(far)return;
  box(x,y,.004,W,D,.094,large?steel:cream,0,leaf);
  if(fine){
   const n=Math.ceil(W/.205);
   for(let i=0;i<n;i++)shrub(m,x+W*((i+.5)/n-.5),y+back,h+.085,Math.min(.209,D),leaf,i%2?rose:cream);
  }
 }
 function neon(x,y,z,W,c,phase=0){
  if(!large)return;
  const strip=(mesh,H,id)=>mesh.quad(P(x-W/2,y,z-H),P(x+W/2,y,z-H),P(x+W/2,y,z+H),P(x-W/2,y,z+H),[phase,0,0],c,id,W,1);
  if(!m.motion||far)face(x,y,z-.02,W,.04,c,11);
  else strip(m.motion,.019,11);
  if(fine&&m.rays)strip(m.rays,.137,12);
 }
 function scallop(x,y,z,W,c){
  const n=far?4:Math.ceil(W/.145);
  for(let j=0;j<n;j++){
   const a=x-W/2+W*j/n,b=a+W/n;
   m.quad(P(a,y,z),P(b,y,z),P(b,y+.207,z-.104),P(a,y+.207,z-.104),[0,.45,.89],j%2?cream:c);
   if(!far)face((a+b)/2,y+.207,z-.159,b-a,.055,j%2?cream:c,50);
  }
 }
 function gable(x,y,z,W,D,H,c){
  const l=x-W/2,r=x+W/2,b=y-D/2,f=y+D/2;
  for(const s of sides){
   const v=y+s*D/2;
   m.quad(P(l,v,z),P(r,v,z),P(x,v,z+H),P(x,v,z+H),[0,s,0],c,50);
   const u=x+s*W/2;
   m.quad(P(u,b,z),P(u,f,z),P(x,f,z+H),P(x,b,z+H),[s*.433,0,.901],c,5,D,W/2);
   if(!far)line(P(u,f+.004,z),P(x,f+.004,z+H),.041,cream,50);
  }
 }
 function bag(x,y,z,r){
  const p=(u,v,offset=0)=>P(x+r*u,y+offset-r*v*.21,z+r*v);
  const corners=[[-.52,0],[.52,0],[.435,.714],[-.435,.714]];
  const faceAt=o=>corners.map(([u,v])=>p(u,v,o));
  const a=faceAt(0),b=faceAt(-r*.237);
  for(let i=0;i<4;i++){
   const j=(i+1)%4;
   m.quad(a[i],a[j],b[j],b[i],[0,0,i===2?1:-1],sea,49);
   line(a[i],a[j],.068*r,warm,11);
  }
  m.quad(...faceAt(.003),[0,1,0],mint,11);
  m.quad(...b,[0,-1,0],mint,11);
  const n=far?6:12;
  for(const v of [0,-r*.237]){
   const loop=(i,s,offset=0)=>p((.237+.046*s)*cos(PI*i/n),.584+(.441+.046*s)*sin(PI*i/n),v+(v?-.018:.018)+offset);
   for(let i=0;i<n;i++){
    m.quad(loop(i,-1),loop(i+1,-1),loop(i+1,1),loop(i,1),[0,1,0],warm,11);
    if(fine&&!v)m.quad(loop(i,1),loop(i+1,1),loop(i+1,1,-r*.066),loop(i,1,-r*.066),[0,0,1],brass);
   }
  }
  if(!far)for(const s of sides)oval(x+s*.237*r,y-.122*r+.02,z+.584*r,.054*r,.054*r,brass,0,8);
 }
 function plate(x,y,z,r){
  oval(x,y,z,r,r,gold,11,far?10:24,.19);
  oval(x,y+.012,z,r*.864,r*.864,cream,11,far?10:24,.19);
  if(!far)oval(x,y+.021,z,r*.66,r*.66,0xffc571,11,16,.19);
  const p=(u,v)=>P(x+r*u,y-.19*r*v,z+r*v);
  for(const s of sides)line(p(s*1.396,-.935),p(s*1.396,.432),.156*r,warm,11);
  oval(x+r*1.396,y-.095*r,z+.51*r,r*.289,r*.467,warm,11,12,.19);
  for(let j=-1;j<=1;j++)line(p(-1.396+.211*j,.268),p(-1.396+.211*j,.968),.117*r,warm,11);
  line(p(-1.62,.258),p(-1.17,.258),r*.192,warm,11);
 }
 // Small pedestrians are decorative. They never reserve a route or a bay.
 function shopper(x,y,phase,range){
  if(!fine||!m.motion)return;
  const part=(u,v,W,H,c,stride=0)=>m.motion.quad(P(x+u-W/2,y,v),P(x+u+W/2,y,v),P(x+u+W/2,y,v+H),P(x+u-W/2,y,v+H),[phase,range,stride],c,13);
  for(const s of sides)part(s*.017,.009,.021,.098,ink,s);
  part(0,.101,.069,.086,colours[Math.floor(rng()*7)]);
  part(0,.187,.047,.051,skin);part(0,.227,.051,.019,wood);
  part(.057,.062,.056,.063,mint);part(.053,.118,.014,.043,skin);
 }
 function windowDisplay(x,y,W,type){
  face(x,y,.063,W,.426,cream,food?finish.dining:finish.boutique);
  if(!fine)return;
  if(type==='shelves'){
   for(let j=0;j<3;j++){
    const z=.086+j*.129,n=Math.floor(W/.097);
    face(x,y+.009,z,W,.023,cream,11);
    for(let i=0;i<n;i++)face(x+W*((i+.5)/n-.5),y+.014,z+.026,.067,.071+.018*((i+j)%2),colours[(j*4+i)%7],50);
   }
  }else if(type==='fashion'){
   for(let i=0;i<3;i++){
    const u=x+(i-1)*W*.279;
    face(u,y+.026,.097,.023,.234,cream,11);
    oval(u,y+.03,.379,.031,.036,cream,11,8);
    const pt=(a,b)=>P(u+a,y+.033,b);
    m.quad(pt(-.084,.151),pt(.084,.151),pt(.043,.334),pt(-.043,.334),[0,1,0],colours[i],50);
   }
  }else if(type==='bags'){
   for(const j of [0,1])for(let i=0;i<3;i++){
    const u=x+(i-1)*W*.283,z=.092+.186*j;
    face(u,y+.03,z,.121,.091,colours[3*j+i],11);
    if(close)for(const s of sides)line(P(u+s*.035,y+.03,z+.091),P(u,y+.03,z+.14),.011,cream,11);
   }
  }
 }
 function rail(x,y){
  if(!fine)return;
  for(const s of sides)box(x+.255*s,y,.012,.019,.038,.25,brass);
  box(x,y,.246,.551,.024,.027,brass);
  for(let i=0;i<7;i++){
   const u=x-.204+.068*i;
   box(u,y,.059,.059,.108,.154,colours[i],50);
   if(close)line(P(u,y,.22),P(u,y,.251),.009,brass);
  }
 }
 function boutique(x,W,F,c,type,tall){
  const H=tall?1.241:.848,D=F-.158;
  box(x,F-D/2,0,W,D,H,c,15,cream);
  box(x,F-D/2,H-.057,W+.037,D+.059,.089,cream,50);
  if(tall){
   gable(x,F-D/2,H+.035,W+.056,D+.101,.249,large?steel:brick);
   face(x,F+.012,.632,W,.562,c,51,3);
   if(!far){
    box(x,F+.073,.645,W+.052,.161,.073,cream,50);
    for(const s of sides)plantWindow(x+s*W*.246,F+.154,.72,W*.388);
    neon(x,F+.166,.691,W+.059,x<0?aqua:pink,x);
    neon(x,F+.076,H,W+.032,aqua,x);
   }
  }else{
   box(x,F-D/2,H+.031,W*.51,D*.411,.106,steel,0,sea);
   face(x,F+.023,.645,W,.143,sea,49);
  }
  if(far)return;
  for(const s of sides)box(x+s*(W/2-.052),F+.012,0,.09,.113,.637,large?ink:cream,50);
  windowDisplay(x,F+.081,W-.193,type);
  scallop(x,F+.052,.646,W-.057,large?0x167477:sea);
  if(fine)box(x,F+.077,.059,W-.196,.085,.032,warm,11);
 }
 function plantWindow(x,y,z,W){
  if(!close)return;
  box(x,y,z,W,.072,.055,leaf);
  for(let i=0;i<3;i++)shrub(m,x+(i-1)*W*.311,back+y,h+z+.039,.108,leaf,rose);
 }
 function arcadeWing(s){
  const x=s*3.631;
  boutique(x,1.45,3.773,s<0?0x72bbcd:0xe780ae,s<0?'bags':'fashion',true);
  // Windows along the inward-facing walk, looking onto a retail courtyard.
  if(far)return;
  for(let i=0;i<4;i++){
   const y=.652+i*.884;
   box(s*2.878,y,.012,.058,.056,1.134,ink);
   box(s*2.842,y,.066,.022,.033,.927,s<0?pink:aqua,11);
  }
  const u=s*1.846,y=4.047;
  box(u,y,0,1.243,.486,.31,steel,15);
  face(u,y+.252,.053,1.133,.222,cream,finish.boutique);
  for(const j of sides)box(u+j*.548,y,.312,.036,.038,.212,ink);
  box(u,y,.517,1.339,.626,.06,ink,0,steel);
  neon(u,y+.321,.546,1.336,s<0?pink:aqua,s);
  plant(s*2.47,5.057,2.591,.303);
  plant(s*3.814,4.448,.742,.391);
  if(close){
   palm(m,s*3.814,back+4.448,h+.068,.508,rng);
   rail(s*3.051,4.257);
   shopper(s*1.904,4.637,s,.669);
   shopper(s*.534,4.133,3*s,.336);
   for(let i=0;i<3;i++)box(s*.687,3.724+i*.581,.009,.074,.091,.063,aqua,11);
  }
 }
 function shops(){
  const mall=t.kind==='mall';
  if(!k){
   box(0,.461,.004,2.593,.762,.495,glass,15,cream);
   box(0,.468,.488,2.691,.812,.135,sea,49);
   face(0,.881,.497,2.683,.028,warm,11);
   bag(0,.912,.531,.488);
   if(far)return;
   for(const s of sides){
    windowDisplay(s*.731,.853,1.003,'shelves');
    box(s*1.239,.871,.014,.061,.084,.474,cream);
    plant(s*1.118,1.091,.477,.172);
   }
   face(0,.858,.009,.39,.449,cream,finish.door);
   if(close)for(let i=0;i<3;i++){
    box(.549+i*.129,1.006,.038,.114,.186,.079,steel,16,mint);
    face(.549+i*.129,1.102,.116,.126,.025,sea);
   }
   return;
  }
  if(k===1){
   for(const s of sides){
    boutique(s*(mall?1.134:.901),mall?2.014:1.54,1.751,s<0?cream:sea,'fashion',false);
    if(mall&&fine)palm(m,s*2.184,back+2.198,h+.016,.381,rng);
   }
   drum(0,1.53,.009,.601,.737,glass,steel,.601,16,15);
   drum(0,1.53,.746,.658,.129,cream,sea,.658,16,50);
   bag(0,2.224,.873,.851);
   if(!far){
    face(0,2.14,.006,.364,.473,cream,finish.door);
    rail(1.011,2.253);rail(-1.012,2.253);
    for(const s of sides)plant(s*1.579,2.579,.663);
    shopper(.053,2.637,1,.829);
   }
  }else if(k===2){
   for(let i=0;i<3;i++)boutique((i-1)*1.817,1.784,1.693,[0x89dcbb,0xff9a9e,0xfac65b][i],['fashion','bags','shelves'][i],true);
   if(mall)for(const s of sides){
    boutique(s*3.521,1.526,1.874,s<0?0x75bdda:0xffb296,s<0?'bags':'fashion',true);
    rail(s*3.654,2.356);
    shopper(s*3.694,2.678,s,.487);
   }
   bag(0,1.939,1.144,.878);
   for(const s of sides){
    rail(s*1.762,2.189);
    plant(s*2.194,2.673,.966);
    shopper(s*.818,2.569,s,.559);
   }
  }else{
   // Peranakan shopfronts flank a walk-through gate. The dark metal edge,
   // electric trims and a suspended bag are unique to the flagship.
   for(const s of sides){
    if(mall)arcadeWing(s);
    boutique(s*2.248,1.197,2.116,s<0?0x51c8c1:0x88b6e2,s<0?'fashion':'bags',true);
    boutique(s*1.039,1.154,1.893,s<0?0xf995ac:0xffc168,s<0?'shelves':'fashion',true);
    box(s*.535,1.084,0,.177,1.888,1.525,ink,16);
    face(s*.53,2.038,.035,.049,1.456,aqua,11);
    if(!far){
     rail(s*1.365,2.418);
     plant(s*2.369,3.134,1.008,.314);
     if(fine&&!mall)palm(m,s*2.683,back+2.812,h+.038,.411,rng);
     shopper(s*1.375,2.889,s,.685);
     shopper(s*.648,3.037,2+s,.491);
    }
   }
   box(0,1.118,1.309,1.231,1.911,.287,ink,16,steel);
   const n=far?8:20;
   for(let i=0;i<n;i++){
    const p=(j,r)=>P(r*cos(j*PI/n),2.101,.827+r*sin(j*PI/n));
    m.quad(p(i,.456),p(i+1,.456),p(i+1,.626),p(i,.626),[0,1,0],steel,16);
    const rim=(j,r)=>P(r*cos(j*PI/n),2.111,.827+r*sin(j*PI/n));
    line(rim(i,.488),rim(i+1,.488),.045,mint,11);
    if(fine)line(rim(i,.615),rim(i+1,.615),.019,pink,11);
   }
   neon(0,2.099,1.546,1.251,pink);
   bag(0,2.174,1.383,1.028);
   if(fine)for(const s of sides){
    for(let j=0;j<3;j++){
     const x=s*(.58+j*.867);
     box(x,3.21,.005,.06,.07,.242,ink);
     box(x,3.21,.247,.069,.077,.094,mint,11);
    }
    for(let j=0;j<4;j++)box(s*.436,.461+.409*j,.04,.034,.063,1.038,j%2?mint:warm,11);
   }
   if(!far)for(let i=0;i<(mall?8:5);i++)flat(0,.403+i*.63,.007,.857,.312,0xe5d7c3,19);
  }
 }
 function steam(x,y,z,size){
  if(!fine||!m.rays)return;
  const p=P(x,y,z);
  for(let j=0;j<3;j++)m.rays.quad(p,p,p,p,[size,j/3,x],smoke,14);
 }
 function cook(x,y){
  if(!fine)return;
  face(x,y,.104,.097,.133,white,11);
  face(x,y,.227,.058,.057,skin,50);
  face(x,y,.281,.082,.047,white,11);
  for(const s of sides)line(P(x+s*.036,y,.212),P(x+s*.082,y+.062,.169),.024,cream,50);
 }
 function table(x,y,shade=false){
  if(far)return;
  const r=large?.222:k?.171:.119;
  drum(x,y,.008,r,.111,wood,cream,r,8,50);
  if(fine){
   flat(x,y,.121,r*1.51,r*1.52,white,finish.table);
   if(large){
    flat(x,y,.124,.186,.137,red,11);
    for(const s of sides)flat(x+s*.115,y,.126,.057,.071,cream,11);
    face(x,y-.091,.121,.029,.077,warm,11);
   }
   for(const s of sides){
    const u=x+s*(r+.057);
    face(u,y,.012,.071,.093,wood);
    face(u,y,.082,.079,.093,s<0?0x3da9ba:rose,50);
    face(u,y,.174,.047,.049,skin,11);
    line(P(u,y,.146),P(x+s*.094,y+.029,.131),.019,skin,50);
    if(close){
     box(u,y,.2,.05,.049,.029,ink);
     box(x+s*.089,y,.122,.055,.06,.019,red);
    }
   }
  }
  if(shade){
   box(x,y-.065,.118,.021,.021,.394,brass);
   const p=i=>P(x+.35*cos(i*tau/12),y-.065+.35*sin(i*tau/12),.414),tip=P(x,y-.065,.558);
   for(let i=0;i<12;i++)m.quad(p(i),p(i+1),tip,tip,[0,0,1],i%2?cream:red,50);
  }
 }
 function kitchen(x,y,W){
  box(x,y-.216,.011,W,.401,.556,glass,15,wood);
  face(x,y,.092,W*.966,.421,cream,finish.dining);
  box(x,y+.116,.004,W,.142,.151,wood,16,cream);
  if(fine){
   cook(x+.253,y+.073);
   face(x,y+.193,.051,W,.032,warm,11);
   if(close)for(let i=0;i<7;i++){
    const u=x+W*(i-3)*.123;
    flat(u,y+.109,.158,.117,.096,white);
    oval(u,y+.147,.187,.046,.033,i%2?red:gold,50,6,.37);
   }
  }
 }
 function coffee(){
  box(0,.421,0,1.774,.634,.431,wood,16);
  kitchen(0,.739,1.688);
  gable(0,.451,.541,1.922,.786,.246,0x563429);
  plate(0,.924,.681,.163);
  drum(0,.468,.776,.311,.043,cream,white);
  drum(0,.468,.818,.162,.237,cream,wood,.257,16,50);
  const p=i=>P(.216+.113*sin(i*PI/8),.494,.929+.089*cos(i*PI/8));
  for(let i=0;i<8;i++)line(p(i),p(i+1),.036,cream,50);
  if(!far){
   drum(0,.468,1.052,.243,.013,cream,cream,.262,16,50);
   drum(0,.468,1.066,.222,.007,wood,wood,.222,16);
  }
  steam(0,.471,1.062,.404);
  if(far)return;
  for(const s of sides){
   table(s*1.147,.784);
   plant(s*1.173,.196,.405);
  }
  if(close)face(.733,.94,.004,.165,.198,white,finish.menu);
 }
 function pizza(){
  box(0,.811,.005,3.861,1.247,.623,brick,18,wood);
  for(const s of sides){
   kitchen(s*1.105,1.449,1.275);
   if(!far)scallop(s*1.105,1.451,.586,1.336,red);
   table(s*1.714,2.391,true);table(s*.704,2.141);
   plant(s*2.072,2.717,.662);
  }
  gable(0,.821,.608,4.106,1.489,.561,brick);
  oval(0,1.481,.278,.4,.279,ink);
  box(0,1.539,.007,.858,.238,.146,brick,18);
  if(!far){
   for(let i=0;i<9;i++)oval((i-4)*.063,1.524,.182,.044,.135+.072*sin(i*3),i%2?red:gold,11,6);
   steam(.011,1.58,.318,.29);
  }
  plate(0,1.61,.767,.259);
  const a=P(-.829,.654,1.533),b=P(.819,.611,1.533),c=P(-.16,1.193,1.026);
  m.quad(a,b,c,c,[0,.692,.722],gold,50);
  line(a,b,.138,0xe3782e,50);
  for(const [u,v] of [[-.466,.186],[.048,.193],[.46,.194],[-.245,.458],[.21,.422],[-.092,.69]]){
   oval(u,.646+v*.572,1.551-v*.507,.077,.062,red,50,8,1.04);
  }
  if(fine)for(let i=0;i<3;i++)face(-.111+i*.123,1.14-i*.071,.86+i*.107,.041,.236,gold,50);
 }
 function market(){
  for(const i of [-1,0,1]){
   const x=i*2.449,c=i===0?red:i<0?gold:sea;
   box(x,.835,.121,1.999,.883,.577,c,0,cream);
   box(x+.769,.872,.133,.527,.894,.439,c,15);
   for(const s of sides){
    oval(x+s*.646,1.305,.151,.134,.135,ink,0,8);
    oval(x+s*.646,1.316,.151,.074,.074,cream,0,8);
   }
   face(x-.212,1.291,.241,1.356,.327,cream,finish.dining);
   if(!far){
    scallop(x-.214,1.304,.648,1.386,c);
    box(x-.221,1.398,.244,1.342,.158,.048,cream);
    cook(x-.117,1.327);
    table(x-.468,2.219);table(x+.416,2.323);
   }
   if(!i)plate(0,1.169,1.054,.358);
   else if(i<0){
    for(let j=0;j<5;j++)drum(x,.82,.7+.061*j,.413,.061,[gold,wood,leaf,red,gold][j],gold,.407,10,50);
    drum(x,.82,1.005,.407,.116,gold,gold,.278,12,50);
   }else{
    drum(x,.82,.699,.199,.291,sea,gold,.437,14,50);
    for(let j=0;j<2;j++)line(P(x+.037+j*.112,.81,.991),P(x+.247+j*.127,.81,1.336),.049,wood);
    steam(x,.82,1.016,.489);
   }
  }
  if(far)return;
  for(const s of sides){
   plant(s*3.71,2.239,.406,.934);
   box(s*3.604,1.691,.004,.029,.029,.967,brass);
   if(fine)for(let i=0;i<14;i++){
    const a=i/14,u=s*3.604*a,z=.839-.217*sin(a*PI)+.103*a;
    line(P(u,1.691,z),P(s*3.604*(a+1/14),1.691,.839-.217*sin((a+1/14)*PI)+.103*(a+1/14)),.012,ink);
    face(u,1.693,z-.051,.044,.052,warm,11);
   }
  }
 }
 // Segmented shell and paired pincers on a sloping sign, readable from the
 // street as well as the elevated camera. The scalloped canopy sits behind it.
 function lobster(){
  const p=(a,b,depth=0)=>P(a,1.744-.604*b+depth,1.766+b);
  const disk=(x,z,rx,rz,c,v,n=12)=>oval(x,1.744-.604*z+v,1.766+z,rx,rz,c,50,n,.604);
  const n=far?4:8;
  for(let i=0;i<n;i++){
   const a=i/n,b=(i+1)/n;
   const edge=(u,s)=>p(-1.202+1.546*u,-.201+.327*sin(u*2.28)+s*(.112+.162*u),u*.121);
   m.quad(edge(a,-1),edge(b,-1),edge(b,1),edge(a,1),[0,.776,.63],i%2?red:0xff682d,50);
   if(!far){
    line(edge(a,-1),edge(a,1),.024,gold,11);
    const A=edge(a,.47),B=edge(b,.47);
    line([A[0],A[1]+.021,A[2]],[B[0],B[1]+.021,B[2]],.048,0xff7a35,11);
   }
  }
  for(const j of [-1,0,1])disk(-1.284,-.202+.126*j,.236,.097,red,.016,8);
  disk(.413,.041,.423,.302,0xeb3721,.137,16);
  disk(.328,.136,.281,.094,0xff7e32,.163);
  if(fine){
   // Domed carapace with a bright upper edge, and two raised claws.
   const shell=(x,z,rx,rz,y)=>{
    const n=12,pt=(j,r,v)=>p(x+r*rx*cos(j*tau/n),z+r*rz*sin(j*tau/n),v);
    for(let j=0;j<n;j++){
     const a=(j+.5)*tau/n;
     m.quad(pt(j,1,y),pt(j+1,1,y),pt(j+1,.62,y+.069),pt(j,.62,y+.069),
      [.6*cos(a),.7,.6*sin(a)],j<6?0xff602c:0xc8221b,50);
     m.quad(pt(j,.62,y+.069),pt(j+1,.62,y+.069),p(x,z,y+.094),p(x,z,y+.094),
      [0,.81,.59],0xff4921,50);
    }
    disk(x-.07,z+.051,.32*rx,.121*rz,0xffb75c,y+.126,8);
   };
   shell(.413,.041,.423,.302,.145);
   for(const s of sides)shell(1.012,.052+s*.274,.246,.151,.213);
  }
  for(const s of sides){
   const z=.052+s*.274;
   line(p(.548,.066,.184),p(.941,z,.192),.121,red,50);
   disk(1.012,z,.254,.156,red,.201);
   for(const j of sides){
    const a=p(1.061,z+.119*j,.208),b=p(1.469,z+.064*j,.205);
    m.quad(a,b,b,p(1.082,z+.016*j,.208),[0,.85,.52],0xff4921,50);
   }
   disk(.683,.047+s*.112,.05,.044,ink,.271,8);
   if(!far){
    for(let j=0;j<4;j++){
     const x=.411-j*.183;
     line(p(x,.081+s*.168,.137),p(x-.189,.063+s*(.402-j*.021),.163),.039,red,50);
    }
    const whisker=u=>p(.652+u*.985,.101+s*.087+u*.388+.143*sin(PI*u),.277);
    for(let i=0;i<6;i++)line(whisker(i/6),whisker((i+1)/6),.019,0xff7337,11);
   }
  }
 }
 function seafood(){
  box(0,1.02,.004,7.218,1.784,1.041,ink,15,steel);
  for(const s of sides){
   gable(s*2.726,.971,1.036,1.963,1.898,.299,steel);
   kitchen(s*2.71,1.957,1.662);
   plate(s*2.711,2.043,.861,.223);
   neon(s*2.706,1.996,1.041,1.913,pink,s);
   for(const j of sides)box(s*2.71+j*.854,1.995,0,.036,.041,1.036,aqua,11);
   plant(s*3.609,4.713,.616,.862);
   if(fine)palm(m,s*3.567,back+4.623,h+.054,.476,rng);
   for(const u of [.822,2.012,3.067]){
    table(s*u,2.868,u>3);table(s*u,4.061,u>3);
   }
   plant(s*2.209,5.153,1.949,.307);
  }
  kitchen(0,1.978,3.548);
  const f=(u,r)=>P(r*2.352*cos(u),1.985-r*.991*sin(u),1.037+r*(1.337+.149*sin(u*9))*sin(u));
  const n=far?18:54;
  for(let i=0;i<n;i++){
   const a=i*PI/n,b=(i+1)*PI/n;
   m.quad(f(a,0),f(a,1),f(b,1),f(b,0),[0,.778,.628],i%6<3?0xb69a91:cream,50);
   line(f(a,1),f(b,1),.036,gold,11);
   if(i%(n/9)===0)line(f(a,0),f(a,1),.029,pink,11);
  }
  lobster();
  box(0,2.061,.58,1.731,.155,.677,ink,16);
  plate(0,2.238,.916,.351);
  neon(0,2.165,.587,1.784,aqua);
  if(!far){
   // Lamp strings along the dining deck and an illuminated seafood counter.
   for(const s of sides){
    for(const j of [0,1]){
     const v=2.462+j*2.116;
     box(s*3.604,v,.012,.046,.046,.793,ink);
     box(s*3.604,v,.805,.088,.088,.128,warm,11);
    }
    if(fine){
     const lamp=i=>P(s*3.604,2.462+.176*i,.861-.226*sin(PI*i/12));
     for(let i=0;i<12;i++){
      const a=lamp(i),b=lamp(i+1);
      m.quad(a,b,[b[0],b[1],b[2]+.015],[a[0],a[1],a[2]+.015],[1,0,0],gold,11);
      face(s*3.604,2.462+.176*i,.798-.226*sin(PI*i/12),.054,.072,warm,11);
     }
     flat(s*1.81,3.506,.006,2.864,.024,brass,11);
     box(s*.355,3.711,.003,.027,2.632,.013,aqua,11);
    }
    cook(s*.911,2.038);
    steam(s*1.271,2.11,.185,.48);
    if(close)for(let i=0;i<6;i++)oval(s*(.782+.127*i),2.163,.209,.055,.061+.035*sin(i),i%2?red:gold,11,6);
    box(s*.611,5.091,.006,.067,.067,.286,steel);
    box(s*.611,5.091,.291,.099,.099,.122,warm,11);
   }
   if(close)face(-.401,4.873,.004,.174,.247,white,finish.menu);
  }
 }
 box(0,d/2,-h,w,d,h,steel,0,large?0x53627a:0xdac9af);
 if(!far)flat(0,d/2,.002,w-.031,d-.031,large?(food?0x99644f:0x778394):0xe0c9ad,19);
 if(!food)return shops();
 if(!k)return coffee();
 if(k===1)return pizza();
 if(k===2)return market();
 seafood();
}
