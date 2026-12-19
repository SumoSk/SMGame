import {finish} from './venue-finishes.js?v=r36';
// Original R36 meshes. Axes: x across frontage, y from garden to street, z up.
// 8 m per world unit, matching the R34 tower terrace and a .56-unit sedan.
export const METRE=.125;
export const venues=new Set(['factory','restaurant','mall','pub']);
const labels=['WORKS','ASSEMBLY','GALLERIA','GRAND MALL','BLUE','BLUE BISTRO','BLUE GARDEN','VELVET','LOCAL PUB','LIVE HOUSE','NOVA','BAR'];
const ivory=0xf3ebd9,concrete=0xbeb9aa,ink=0x233340,bronze=0xb77b43,gold=0xefbd6d,
 glass=0x458597,teal=0x1b5364,navy=0x164c80,wood=0xa36339,warm=0xffdf99,plum=0x322442,
 violet=0xa66aff,pink=0xff6ac0,cyan=0x6be1fb;
const sides=[-1,1],tau=Math.PI*2;
export function signAtlas(){
 const c=document.createElement('canvas');c.width=512;c.height=1024;
 const g=c.getContext('2d');g.fillStyle='black';g.fillRect(0,0,512,1024);
 g.textAlign='center';g.textBaseline='middle';g.fillStyle='white';
 g.font='900 46px Arial, sans-serif';
 labels.forEach((s,i)=>{
  g.save();g.translate(256,32+64*i);g.scale(449/g.measureText(s).width,1);
  g.fillText(s,0,1);g.restore();
 });
 return c;
}
export function venueBounds(t){
 if(t.compactCottage)return {w:2.89,back:-1.45,front:-.24};
 const half=t.plotHeight/2;
 return {w:t.plotWidth-1.91,back:t.parkingZoneDepth+.06-half,front:t.frontageV-.465-half};
}
export function drawVenue(m,t,detail,close,shrub,tree,palm,rng,distant=false){
 const {w,back,front}=venueBounds(t),d=front-back,L=-w/2,R=w/2;
 const tier=t.compactCottage?0:t.modelTier,mini=tier===0,large=tier===3;
 const base=.036,box=(x,y,z,W,D,H,c,mat=0,cap=c)=>m.box(x,y+back,z+base,W,D,H,c,mat,cap);
 const flat=(x,y,z,W,D,c,mat=0)=>m.flat(x,y+back,z+base,W,D,c,mat);
 function face(x,y,z,W,H,c,mat=0){
  const l=x-W/2,r=x+W/2,b=z+base,u=b+H,v=y+back;
  m.quad([l,v,b],[r,v,b],[r,v,u],[l,v,u],[0,1,0],c,mat,W,H);
 }
 // Unit UVs keep drawings in proportion on façades and roofs. Drawing just
 // the visible sheet avoids a box and four hidden faces on each detail.
 function panel(x,y,z,W,H,id,side=0){
  const l=W*.5,v=back+y,b=base+z,u=b+H;
  const p=(a,h)=>side?[x,v+a,h]:[x+a,v,h];
  m.quad(p(-l,b),p(l,b),p(l,u),p(-l,u),side?[side,0,0]:[0,1,0],ivory,id);
 }
 function surface(x,y,z,W,D,id){
  const l=x-W/2,r=x+W/2,a=back+y-D/2,b=a+D,h=base+z;
  m.quad([l,a,h],[r,a,h],[r,b,h],[l,b,h],[0,0,1],ivory,id);
 }
 function condenser(x,y,z,a){
  box(x,y,z,a,a,a*.48,0x8e999a,17,0xc5c5bb);
  surface(x,y,z+a*.48+.003,a*.92,a*.92,finish.fan);
 }
 function rack(x,y,z,W,D){
  box(x,y,z,W,D,.036,ink);
  surface(x,y,z+.039,W-.017,D-.017,finish.solar);
 }
 function lanterns(x,y,z,W,count){
  box(x,y,z,W,.017,.025,ink);
  for(let i=0;i<count;i++){
   const u=x+W*((i+.5)/count-.5);
   face(u,y+.012,z-.046,.005,.053,ink);
   face(u,y+.016,z-.069,.031,.037,warm,11);
  }
 }
 function placard(x,y,id){
  box(x,y,.004,.145,.036,.224,wood);
  panel(x,y+.02,.02,.127,.194,id);
 }
 function ribbon(x,y,z,W,D,c){
  const v=back+y,b=base+z;
  for(const i of sides){
   m.quad([x+i*W/2,v-D/2,b],[x+i*W/2,v+D/2,b],[x+i*W/2,v+D/2,b+.027],
    [x+i*W/2,v-D/2,b+.027],[i,0,0],c);
   const q=v+i*D/2;
   m.quad([x-W/2,q,b],[x+W/2,q,b],[x+W/2,q,b+.027],[x-W/2,q,b+.027],[0,i,0],c);
  }
 }
 function sign(x,y,z,W,key,c=ink){
  const h=W/Math.max(3.9,labels[key].length*.73);
  box(x,y,z,W,.034,h,c);
  const l=x-W/2,r=x+W/2,b=z+base,u=b+h,v=y+back+.018;
  m.quad([l,v,b],[r,v,b],[r,v,u],[l,v,u],[0,1,0],c,20+key);
 }
 function drum(x,y,z,r,h,c,n=10,mat=0,top=c,r2=r){
  const p=(i,a,H)=>[x+Math.cos(i*tau/n)*a,back+y+Math.sin(i*tau/n)*a,base+z+H];
  for(let i=0;i<n;i++){
   const a=(i+.5)*tau/n;
   m.quad(p(i,r,0),p(i+1,r,0),p(i+1,r2,h),p(i,r2,h),[Math.cos(a),Math.sin(a),0],c,mat,r*tau/n,h);
   if(i%2===0&&r2>0)m.quad(p(i,r2,h),p(i+1,r2,h),p(i+2,r2,h),p(0,0,h),[0,0,1],top);
  }
 }
 function gable(x,y,z,W,D,rise,c,wall,metal=false){
  const l=x-W/2,r=x+W/2,b=y+back-D/2,f=b+D,e=z+base,u=e+rise;
  for(const s of sides){
   const a=s<0?l:r,v=s<0?b:f;
   m.quad([l,v,e],[r,v,e],[x,v,u],[x,v,u],[0,s,0],wall);
   const len=Math.hypot(W/2,rise);
   m.quad([a,b,e],[a,f,e],[x,f,u],[x,b,u],[s*rise/len,0,W/(2*len)],c,metal?16:5,D,len);
  }
  if(detail)box(x,y,z+rise-.009,.039,D,.028,metal?0xa8c0c4:c);
  if(close){
   // Flashing along both sloped gable ends and metal gutters below the tiles.
   for(const s of sides){
    const a=x+s*W/2;
    box(a,y,z-.024,.028,D,.033,metal?teal:bronze);
    for(const v of [b-.003,f+.003])
     m.quad([a,v,e-.031],[x,v,u-.031],[x,v,u+.005],[a,v,e+.005],[0,v<f?-1:1,0],metal?ink:ivory);
   }
  }
 }
 function plant(x,y,W,D=.16){
  box(x,y,0,W,D,.075,concrete,0,0x526937);
  if(!detail)return;
  const n=Math.max(1,Math.round(W/.184));
  for(let i=0;i<n;i++)shrub(m,x+W*((i+.5)/n-.5),back+y,base+.058,Math.min(.20,D*1.28),
     i%2?0x70943b:0x406b36,i%3===0?0xff8461:0);
 }
 function door(x,y,frame=bronze){
  box(x,y,.001,.315,.04,.305,frame);
  if(detail)panel(x,y+.023,.006,.27,2.18*METRE,finish.door);
  else face(x,y+.023,.006,.27,2.18*METRE,0x183843);
  if(detail){
   face(x,y+.025,.012,.012,.263,frame);
   for(const s of sides)face(x+s*.023,y+.027,.103,.008,.063,gold);
   flat(x,y+.048,.006,.35,.07,0x6e7874);
  }
 }
 function guest(x,y,shirt=0xd68e3b){
  if(!close)return;
  for(const s of sides)box(x+s*.015,y+s*.007,.002,.019,.023,.093,ink);
  box(x,y,.09,.052,.036,.077,shirt);
  for(const s of sides)box(x+s*.033,y,.091,.013,.031,.069,shirt);
  box(x,y,.167,.036,.037,.038,0xca8a5e,0,0x45312c);
  box(x,y-.004,1.72*METRE-.014,.039,.04,.014,0x392c26);
  face(x,y+.019,.141,.012,.023,0xebc698);
  face(x,y+.02,.188,.03,.004,0x4c342f);
 }
 function table(x,y){
  box(x,y,0,.042,.042,.09,ink);
  box(x,y,.09,.183,.143,.014,wood,0,0xe2b678);
  if(close)surface(x,y,.106,.181,.141,finish.table);
  for(const s of sides){
   box(x+s*.145,y,0,.063,.07,.058,0x654734,0,0xe1b376);
   if(close)box(x+s*.176,y,.056,.012,.07,.061,wood);
  }
 }
 function sunshade(x,y,c){
  box(x,y,.103,.016,.016,.213,wood);
  for(let i=0;i<8;i++){
   const p=j=>[x+.242*Math.cos(j*tau/8),y+back+.242*Math.sin(j*tau/8),base+.278];
   const tip=[x,y+back,base+.358];
   m.quad(p(i),p(i+1),tip,tip,[0,0,1],i%2?ivory:c);
  }
 }
 function awning(x,y,z,W,c){
  const b=y+back,f=b+.134,l=x-W/2,r=x+W/2,h=z+base;
  m.quad([l,b,h],[r,b,h],[r,f,h-.055],[l,f,h-.055],[0,.38,.925],c,14);
  face(x,y+.134,z-.087,W,.032,c,14);
 }
 function court(x,y,W,D){
  flat(x,y,.003,W,D,0xc8bdab,19);
 }
 // At city scale, retain roof silhouettes and materials without the street furniture.
 if(distant){
  flat(0,d*.5,-.025,w,d,0xd9cfba);
  if(t.kind==='factory'){
   const n=[1,2,2,3][tier],W=.66*w/n,h=[.67,.807,.992,1.15][tier];
   box(-.16*w,d*.45,0,.66*w,.66*d,h,0xd5dcd6,16);
   for(let i=0;i<n;i++)gable(-.49*w+W*(i+.5),d*.45,h,W,.66*d,W*.144,0x91a7a8,ivory,true);
   box(.34*w,.63*d,0,.28*w,.385*d,tier<2?.48:.945,teal,15,ivory);
   drum(.34*w,.218*d,0,Math.min(.074*w,.14*d),h*1.37,0xc2cdca,6,0,bronze);
  }else if(t.kind==='mall'){
   const h=[.552,.717,.815,1.24][tier],r=Math.min(w*.174,d*.333);
   box(0,.455*d,0,.951*w,.54*d,h,glass,15,ivory);
   drum(0,.788*d-r,0,r,h+.235,teal,10,15,0x83b4bc);
  }else if(t.kind==='restaurant'){
   const D=d*(mini?.564:large?.382:.56),h=mini?.46:.54;
   box(0,.14+D/2,0,.913*w,D,h,teal,15);
   for(const side of sides)gable(side*.23*w,.14+D/2,h,w*.46,D+.08,Math.min(.446,w*.085),navy,ivory);
   if(large)box(-w*.286,.712*d,0,.32*w,1.21,.52,wood,0,navy);
  }else if(tier===1){
   box(-w*.148,d*.408,0,w*.577,d*.637,.869,0x9f5540,18);
   gable(-w*.148,d*.408,.869,w*.577,d*.637,.539,0x344352,0x9c5940);
  }else{
   const H=mini?.528:large?1.248:.789;
   const W=w*(mini?.844:large?.425:.681),D=d*(mini?.714:large?.436:.57)-.082;
   box(large?-.04*w:0,D/2+.082,0,W,D,H+.19,plum,16,0x784c92);
   if(large)box(-w*.385,.479*d,0,.201*w,.801*d,1.003,0x342844,15,0x664576);
  }
  return;
 }
 m.box(0,(front+back)*.5,0,w,d,base,0x988f7e,0,0xd9cfba);
 court(0,d/2,w-.022,d-.022);
 // Plant the old paved setback without moving slot centres or the circulation loop.
 if(detail){
  if(mini){
   for(const side of sides){
    const u=side*1.425;
    m.box(u,.227,0,.131,.888,.081,concrete,0,0x617f42);
    for(let i=0;i<4;i++)shrub(m,u,-.117+i*.225,.075,.106,0x4b7437,i%2?0xee8757:0);
   }
  }else{
   const n=Math.floor(t.plotWidth/1.37),v=.444-t.plotHeight*.5;
   if(close)for(const side of sides){
    const u=side*t.plotWidth*(.5-1/n);
    m.box(u,v,0,.032,.032,.656,ink);
    m.box(u,v+.067,.641,.086,.207,.029,ink);
    m.flat(u,v+.123,.639,.067,.081,warm,11);
   }
   for(let i=0;i<n;i++){
    const u=t.plotWidth*((i+.5)/n-.5);
    tree(m,u,v,.008,.477+.049*rng(),rng);
    if(close)for(const side of sides)shrub(m,u+side*.34,v,.006,.208,0x5a862e);
   }
  }
 }
 function palmBed(x,y,S=.38){
  drum(x,y,.004,.204,.084,ivory,8,0,0x66863d);
  palm(m,x,y+back,base+.088,S,rng);
 }
 if(t.kind==='factory'){
  // Folded zinc sheds, a teal control block and insulated process tanks.
  const bays=[1,2,2,3][tier],span=w*.666/bays,H=[.67,.807,.992,1.15][tier];
  const frontY=.77*d,D=frontY-.12;
  for(let i=0;i<bays;i++){
   const x=L+.068+span*(i+.5);
   box(x,.12+D/2,0,span-.027,D,H,0xd5dcd6,16);
   gable(x,.12+D/2,H,span-.006,D+.095,span*.144,0x91a7a8,0xe1e6e1,true);
   face(x,frontY+.005,H-.178,span-.064,.134,teal,15);
   face(x,frontY+.012,H-.219,span-.038,.038,0xe67a34);
   const gate=Math.min(.61,span*.53);
   if(detail)face(x,frontY+.145,.449,gate+.12,.018,0xffdc95,11);
   face(x,frontY+.01,.002,gate+.082,.466,ink);
   face(x,frontY+.016,.005,gate,.424,0x77888b,17);
   if(close){
    panel(x,frontY+.018,.015,gate,.042,finish.hazard);
    for(const s of [-1,0,1])face(x+s*.168,frontY+.019,.279,.133,.066,teal,15);
    for(const s of sides){
     face(x+s*(gate*.5+.029),frontY+.023,.002,.036,.432,0xe99835);
     face(x+s*(gate*.5+.027),frontY+.026,.394,.023,.021,warm,11);
    }
    // Front wall vents, split clerestory and a high-level side window band.
    panel(x+span*.36,frontY+.008,.206,.192,.138,finish.steel);
    if(i===0||i===bays-1)for(const side of sides){
     if(side<0?i>0:i<bays-1)continue;
     const u=x+side*(span*.5-.011);
     const n=mini?1:3;
     for(let j=0;j<n;j++)panel(u,.12+D*(j+.5)/n,H-.327,D*.81/n,.246,finish.office,side);
    }
    if(!mini){
     const y=.12+.5*D;
     box(x,y,H+span*.144,.157,D*.67,.071,0x56626a,17,0xc1cccc);
     box(x,y,H+span*.144+.07,.21,D*.69,.026,ivory);
    }
   }
   if(detail){
    for(const s of sides){
     box(x+s*(span/2-.066),frontY+.015,0,.065,.066,H,0x425e61);
     box(x+s*(gate*.5+.064),frontY+.072,0,.028,.028,.109,0xf2b52f);
     const u=x+s*span*.207;
     const panePoint=(a,b)=>[u+a,back+.12+D*(.5+b),base+H+.144*(span-.006)-.288*Math.abs(u+a-x)+.008];
     m.quad(panePoint(-.065,-.332),panePoint(.065,-.332),panePoint(.065,.332),panePoint(-.065,.332),
       [s*.277,0,.961],0x51969c);
    }
    box(x,frontY+.07,.46,gate+.17,.145,.028,0xe58b38);
   }
  }
  const a=R-.16*w,B=w*.276,office=tier<2?.48:.945;
  box(a,.63*d,0,B,.385*d,office,0x2e6270,15);
  box(a,.63*d,office,B+.057,.385*d+.066,.043,ivory);
  if(tier>=2)box(a,.63*d,.464,B+.035,.385*d+.02,.041,ivory);
  if(close){
   const z=office+.044;
   ribbon(a,.63*d,z,B+.055,.385*d+.06,teal);
   condenser(a-.28*B,.64*d,z,mini?.178:.294);
   rack(a+.158*B,.62*d,z,B*.54,.234*d);
   for(const side of sides)panel(a+side*B*.502,.641*d,.041,d*.267,.337,finish.office,side);
   if(!mini)for(const side of sides)panel(a+side*.29*B,.824*d,.049,B*.319,.256,finish.office);
  }
  door(a,.823*d,0xe69542);
  sign(a,.824*d,.317,Math.min(.68,B*.88),0,0xc55422);
  for(let i=0;i<(mini?1:2);i++){
   const X=a+(mini?0:(i-.5)*B*.49),r=Math.min(B*.198,d*.14),H2=H*(1.28+.23*i);
   drum(X,.218*d,.018,r,H2,0xc2cdca,detail?12:6,0,0xe1e2d7);
   drum(X,.218*d,H2-.133,r+.009,.079,0xd56a30,detail?12:6);
   if(detail)drum(X,.218*d,H2+.02,r*.48,.041,0x576d6e,8);
   if(close){
    drum(X,.218*d,H2*.42,r+.006,.021,0x697777,10);
    drum(X,.218*d,H2+.06,r*.26,.047,ink,8);
    const u=X+r*.23,y=.218*d+r+.006;
    for(const side of sides)face(u+side*.039,y,.04,.009,.97*H2,0x576665);
    for(let j=.116;j<H2;j+=.078)face(u,y+.004,j,.092,.009,0x566063);
   }
  }
  if(!mini){
   plant(a,d-.145,B*.87);sign(L+.07+span*.5,frontY+.067,H+.017,span*.55,1,0x245361);
   if(detail){
    palmBed(a-B*.377,d-.447,.344);
    palmBed(a+B*.377,d-.447,.344);
    for(let j=0;j<bays;j++){
     const u=L+.068+span*(j+.5);
     for(const side of sides)flat(u+side*.352,frontY+.355,.008,.029,.558,0xdea34e);
    }
   }
   if(detail)for(let i=0;i<4;i++)box(L+.2+i*.166,d-.247,0,.147,.156,.151,i%2?wood:0xc29361);
  }
  guest(a-.217,.899*d,0xfaab2c);
 }else if(t.kind==='mall'){
  // Curved daylit entrance between slim glazed galleries.
  const H=[.552,.717,.815,1.24][tier],r=Math.min(w*.174,d*.333);
  const Y=d*.455,D=d*.54,B=w*.409;
  for(const s of sides){
   const x=s*w*.27;
   box(x,Y,0,B,D,H,glass,15);
   box(x,Y,H,B+.083,D+.095,.046,ivory,0,0xe5dfd0);
   box(x,Y,H+.046,B-.07,D-.067,.012,0xb5c5c1);
   if(detail)face(x,Y+D/2+.051,H+.006,B+.055,.014,0xffe4ad,11);
   if(large)box(x,Y,H*.49,B+.05,D+.07,.065,ivory);
   if(close){
    const F=Y+D/2,div=mini?2:5;
    const V=mini?.329:large?.476:.426;
    // Recessed window displays run between the stone fins and turn the corner.
    for(let j=1;j<div;j++){
     const u=x+B*(j/div-.5);
     if(Math.abs(u)>w*.125)panel(u,F+.005,.029,B/div-.047,V,finish.boutique);
    }
    const u=x+s*(B/2+.003),N=mini?1:large?5:3;
    for(let i=0;i<N;i++)panel(u,Y+D*((i+.5)/N-.5),.029,D/N-.046,V,i===1?finish.poster:finish.boutique,s);
    box(x,F+.057,V+.033,B,.134,.028,teal,0,bronze);
    face(x,F+.126,V+.037,B,.011,warm,11);
    ribbon(x,Y,H+.041,B+.084,D+.095,0xbda482);
    if(!mini){
     const u=x+s*B*.325;
     panel(u,F+.071,H*.565,B*.14,H*.398,finish.poster);
     for(let i=0;i<2;i++)condenser(x+s*(B*.341-i*.27),Y-D*.34,H+.058,.215);
     rack(x-s*B*.16,Y-D*.34,H+.058,.419*B,D*.185);
     for(const j of sides)box(x+j*B*.325,F+.112,0,.034,.033,V+.03,bronze);
    }
   }
   if(detail){
    for(let i=0;i<(mini?2:5);i++){
     const u=x+B*((i+.5)/(mini?2:5)-.5);
     box(u,Y+D/2+.024,0,.046,.091,H,ivory);
     if(large)box(u+.036,Y+D/2+.037,0,.021,.052,H,bronze);
    }
    for(const j of sides){
     box(x+j*B*.238,Y,H+.06,B*.34,D*.41,.047,0x66878c,0,0x83b4bc);
     if(close)surface(x+j*B*.238,Y,H+.11,B*.338,D*.408,finish.skylight);
     else for(const f of sides)flat(x+j*B*.238+f*.059*B,Y,H+.109,.016,D*.41,ivory);
    }
   }
  }
  const y=.788*d-r;
  drum(0,y,0,r,H+.158,0x538d9f,detail?24:12,15);
  drum(0,y,H+.126,r+.03,.047,bronze,detail?24:12);
  drum(0,y,H+.171,r+.065,.059,ivory,detail?24:12);
  if(detail)drum(0,y,H+.166,r+.044,.013,warm,24,11);
  drum(0,y,H+.232,r*.82,.025,0x49767a,detail?24:12,0,0x88c9ce);
  if(detail){
   const n=mini?8:16;
   for(let i=0;i<n;i++){
    const p=(a,dz)=>[Math.cos(a)*r*.803,back+y+Math.sin(a)*r*.803,base+H+.26+dz];
    const a=tau*i/n,peak=[0,back+y,base+H+.26+r*.144];
    m.quad(p(a,0),p(a+tau/n,0),peak,peak,[.17*Math.cos(a),.17*Math.sin(a),.985],i%2?0x91c8ca:0x71b3bd);
    m.quad(p(a,.006),p(a+.022,.006),peak,peak,[0,0,1],ivory);
   }
   drum(0,y,H+.253,r*.119,r*.144+.037,bronze,8,0,ivory);
  }
  if(detail)for(let j=-3;j<=3;j++){
   const a=j*Math.PI/9;
   box((r+.01)*Math.sin(a),y+(r+.01)*Math.cos(a),0,.027,.036,H+.123,0xd7c3a3);
  }
  door(0,y+r+.025,bronze);
  box(0,y+r+.064,.319,r*1.36,.16,.029,bronze,0,0xe3d3b2);
  sign(0,y+r+.054,H*.65+.04,Math.min(1.58,r*1.61),large?3:2,teal);
  if(mini&&close)awning(0,y+r+.025,.383,.63,teal);
  for(const s of sides)plant(s*w*.325,d*(mini?.87:.903),w*.212,mini?.135:.235);
  if(!mini&&detail){
   for(const s of sides)palmBed(s*(R-(large?.51:.4)),d*.865,large?.542:.423);
   for(const s of sides)for(let i=0;i<(large?5:3);i++){
    const X=s*(.194*w+.192*i);
    box(X,d*.845,0,.053,.053,.36,wood);box(X,d*.845,.36,.101,.101,.037,warm,11);
   }
   if(large)for(const s of sides){
    drum(s*.16*w,d*.898,0,.409,.085,concrete,16);
    drum(s*.16*w,d*.898,.085,.352,.005,0x58b7be,16,9,0x50c4c9);
    m.light(s*.16*w,back+d*.898,.902,1,.88);
    if(close){
     const X=s*.16*w,Y=d*.898;
     drum(X,Y,.091,.134,.068,ivory,10,0,0x529fa8);
     drum(X,Y,.158,.084,.118,0x92d4da,10,0,0xb7ecdf,.023);
     drum(X,Y,.272,.061,.037,0xc2f4ec,8);
     for(const j of sides){
      const v=X+j*.206;
      drum(v,Y,.091,.021,.081,0x9dd5db,6);
     }
    }
   }
  }
  if(close&&!mini){
   for(const s of sides){
    const u=s*w*(tier===1?.332:.307);
    box(u,d*.805,.006,.574,.118,.069,ink);
    surface(u,d*.805,.077,.574,.118,finish.timber);
    placard(s*(r*.706+.146),d*.813,finish.poster);
   }
  }
  guest(.214,d*.929,0xb95443);guest(-.31,d*.939,0x197fa7);
 }else if(t.kind==='restaurant'){
  // Indigo seaside dining rooms and a timber courtyard. Roof silhouette
  // changes independently of floor height and the furniture scale.
  const H=mini?.415:.503;
  const pavilion=(x,y,B,D,roof,open)=>{
   const f=y+D/2;
   if(!open){
    box(x,y,0,B,D,H,0x306074,15);
    if(close){
     for(const side of sides){
      const n=mini?1:tier===1?2:3;
      const bw=(B*.5-.235)/n;
      for(let i=0;i<n;i++)panel(x+side*(.176+bw*(i+.5)),f+.006,.058,bw-.012,H-.139,finish.dining);
      const N=mini?1:3;
      for(let j=0;j<N;j++)panel(x+side*(B*.5+.003),y+D*((j+.5)/N-.5),.058,D/N-.045,H-.139,finish.dining,side);
      box(x+side*(.5*B-.068),y,.039,.062,D,.039,bronze);
      box(x+side*.285*B,f+.017,.024,B*.39,.048,.038,wood);
     }
     // Slim exhaust flue above the kitchen at the back of the tiled roof.
     const top=H+.037+Math.min(.446,B*.181);
     const u=x-B*.272,v=y-D*.29;
     box(u,v,top-.31,.115,.118,.314,0x7b8281,17);
     box(u,v,top+.005,.156,.15,.032,0x554b43);
     if(!mini){
      awning(x,f+.048,.386,Math.min(1.11,B*.72),navy);
      placard(x-.372,f+.247,finish.menu);
     }
    }
    door(x,f+.016,wood);
   }else flat(x,y,.006,B,D,0xb9916b,19);
   for(const s of sides){
    box(x+s*(B/2-.03),f,0,.054,.057,H,wood);
    if(open)box(x+s*(B/2-.03),y-D/2,0,.054,.057,H,wood);
   }
   box(x,y,H,B+.064,D+.087,.037,ivory);
   gable(x,y,H+.037,B+.102,D+.133,Math.min(.446,B*.181),roof,ivory);
   if(detail)face(x,f+.049,H-.051,B+.062,.026,warm,11);
   if(close&&open){
    lanterns(x,f+.009,H-.102,B-.074,9);
    surface(x,y,.009,B,D,finish.timber);
    for(const side of sides)box(x+side*(B*.5-.037),y,.12,.024,D,.027,wood);
    // Back counter with wood facing and a shelf, visible between columns.
    box(x,y-D*.318,.009,B*.808,.138,.139,wood);
    for(let i=-1;i<=1;i++)panel(x+i*B*.269,y-D*.318+.072,.016,B*.267,.127,finish.timber);
   }
  };
  const X=-w*.227,B=w*.465,F=mini?.687*d:large?.424*d:.625*d;
  pavilion(X,(.14+F)/2,B,F-.14,navy,false);
  sign(X,F+.054,H+.062,Math.min(B*.68,1.46),mini?4:large?6:5,navy);
  if(mini&&close)awning(X,F+.04,.376,.847,navy);
  if(tier>=2)pavilion(w*.242,(.14+F)/2,w*.403,F-.14,0x2e6c96,true);
  else{
   const x=.245*w,b=w*.374;
   for(const s of sides)for(const e of sides)box(x+s*b*.469,.456*d+e*.306*d,0,.043,.043,.413,wood);
   for(const e of sides)box(x,.456*d+e*.306*d,.414,b,.061,.047,wood);
   for(let i=0;i<(detail?9:4);i++)box(x+b*(i/(detail?8:3)-.5)*.94,.457*d,.462,.052,.70*d,.034,0xb68251);
   if(detail)for(let i=0;i<2;i++)table(x+(.5-i)*b*.47,d*.502);
   if(close){
    surface(x,d*.456,.008,b,.693*d,finish.timber);
    lanterns(x,d*.762,.372,b*.941,mini?5:7);
    for(const side of sides)box(x+side*.469*b,d*.456,.113,.022,d*.61,.022,wood);
    if(mini)placard(x-b*.369,.857*d,finish.menu);
    else for(const side of sides)table(x+side*b*.234,d*.278);
   }
  }
  if(large){
   const x=L+.214*w,y=d*.712;
   flat(x,y,.007,w*.336,1.847,0xc49d72,19);
   box(x,y-.16,0,w*.285,.186,.14,teal,0,wood);
   for(const s of sides)for(const j of sides)box(x+s*.137*w,y+j*.514,0,.051,.051,.496,wood);
   box(x,y,.492,w*.321,1.21,.037,navy);
   sign(x,y+.611,.379,.66,11,teal);
   if(close){
    for(const side of sides){
     panel(x+side*.446,y-.283,.091,.881,.346,finish.bottles);
     surface(x+side*.633,y,.533,1.246,1.197,finish.solar);
    }
    lanterns(x,y+.515,.434,w*.271,8);
    ribbon(x,y,.519,w*.322,1.211,bronze);
   }
   for(let i=0;i<5;i++)box(x+.38*(i-2),y+.078,0,.103,.103,.088,wood);
   for(const s of sides){
    const u=X+s*B*.39;
    drum(u,.399*d,0,.27,.813,ivory,8);
    drum(u,.399*d,.811,.323,.607,navy,8,0,navy,0);
    drum(u,.399*d,1.411,.028,.087,gold,6);
   }
  }
  if(!mini&&detail){
   const cols=tier===1?3:4;
   for(let i=0;i<cols;i++){
    const x=large?w*(.078+i*.105):w*((i+.5)/cols-.5)*.839,y=d*(large?.68:.818);
    table(x,y);sunshade(x,y,i%2?0x2c72a2:0xb4773d);
    if(large){
     table(x,y+.629);
     if(i%2===0)guest(x+.261,y+.633,i?teal:bronze);
    }
   }
  }
  if(large&&detail){
   for(const u of [.087,.279,.437])palmBed(w*u,d-.457,.482);
   for(const u of [-.447,-.134,.042,.436])palmBed(w*u,.522*d,.407);
   plant(w*.173,d-.213,w*.127);
   for(let i=0;i<3;i++)table(w*(.114+i*.122),d*.323);
  }
  if(tier===2&&detail)for(let i=0;i<3;i++)table(w*(.128+i*.117),d*.447);
  for(const s of sides)plant(s*w*.41,d-.131,w*.142);
  guest(X+.234,F+.192,0xe08348);
 }else{
  const local=tier===1;
  if(local){
   const x=-w*.148,B=w*.577,y=d*.408,D=d*.637,F=y+D/2;
   box(x,y,0,B,D,.831,0x9f5540,18);
   box(x,y,.831,B+.083,D+.056,.038,ivory);
   gable(x,y,.869,B+.137,D+.107,.539,0x344352,0x9c5940);
   box(x-B*.316,y-.211,.74,.161,.177,.592,0x88503d,18);
   for(const s of sides){
    if(close){
     panel(x+s*.27*B,F+.01,.075,.506,.304,finish.bottles);
     for(let j=0;j<3;j++){
      const v=y+D*((j+.5)/3-.5);
      panel(x+s*(B*.5+.004),v,.078,.418,.29,finish.dining,s);
      panel(x+s*(B*.5+.004),v,.512,.356,.243,finish.door,s);
     }
     box(x+s*.27*B,F+.046,.063,.556,.093,.026,ivory);
     box(x+s*.27*B,F+.048,.386,.546,.108,.021,0x144334);
     box(x+s*.198,F+.05,.294,.051,.064,.084,warm,11);
    }else face(x+s*.27*B,F+.007,.075,.506,.304,0x24505a,15);
    face(x+s*.27*B,F+.007,.522,.506,.223,0x285461,15);
    box(x+s*(B*.5-.057),F,0,.091,.112,.849,ivory);
   }
   door(x,F+.016,0x412b24);sign(x,F+.056,.385,1.139,8,0x13403a);
   plant(.373*w,d*.913,.81);
   if(close){
    box(x,F+.071,.529,1.076,.167,.057,wood);
    for(const side of sides)shrub(m,x+.318*side,back+F+.087,base+.576,.147,0x427436,0xf05d5a);
    face(x,F+.162,.522,1.076,.01,warm,11);
    placard(x-.379,F+.282,finish.menu);
    box(x-B*.316,y-.211,1.329,.216,.224,.044,ivory);
    for(const side of sides)box(x-B*.316+side*.049,y-.211,1.373,.066,.067,.087,0x814838);
    surface(w*.319,d*.41,.006,w*.272,d*.766,finish.timber);
    plant(x+.279*B,F+.171,.506,.123);
   }
   if(detail)for(let i=0;i<3;i++){
    table(w*.317,.49+i*.752);sunshade(w*.317,.49+i*.752,0x326449);
   }
   guest(x+.24,F+.305,0x4f8696);
  }else{
   const light=large?cyan:pink;
   const cx=large?-.04*w:0,B=mini?w*.844:large?w*.425:w*.681,H=mini?.528:large?1.248:.789;
   const F=d*(mini?.714:large?.436:.57),Y=.082;
   box(cx,(Y+F)*.5,0,B,F-Y,H,plum,16);
   box(cx,(Y+F)*.5,H,B+.045,F-Y+.066,.061,0x544667,0,0x40364d);
   const ribs=mini?7:large?13:9;
   for(let i=0;i<ribs;i++){
    const x=cx+B*((i+.5)/ribs-.5),v=Math.cos((i+.5)/ribs*tau);
    const h=.092+(.5+.5*v)*(mini?.115:.362);
    box(x,(Y+F)*.5,H+.058,B/ribs*.362,F-Y+.061,h,0x633f82,0,0x9f7cb8);
    face(x,F+.033,H+.057,B/ribs*.229,h,i%2?violet:light,11);
    if(close){
     surface(x,(Y+F)*.5,H+.061+h,B/ribs*.326,F-Y+.042,finish.steel);
     // Narrow skylights between the deep vertical stage fins.
     if(i<ribs-1)surface(x+B/ribs*.5,(Y+F)*.5,H+.064,B/ribs*.498,(F-Y)*.812,finish.solar);
    }
   }
   face(cx,F+.005,.033,B*.79,H*.76,0x161721);
   for(const side of sides){
    box(cx+side*B*.405,F+.044,.014,.054,.094,H,0x583878);
    face(cx+side*B*.405,F+.094,.034,.022,H*.966,light,11);
   }
   face(cx,F+.014,H-.039,B+.043,.035,light,11);
   if(close){
    for(const s of sides){
     const u=cx+s*B*.405;
     const D=F-Y;
     panel(cx+s*(B*.5+.004),Y+D*.52,H*.17,D*.452,H*.605,finish.neon,s);
     const top=H*.707;
     if(mini)panel(cx+s*B*.241,F+.011,.072,B*.239,.256,finish.bottles);
     else{
      panel(u-s*.137,F+.097,H*.084,.199,top,finish.speaker);
      box(u,F+.063,H*.809,.071,.096,.073,ink);
      face(u,F+.115,H*.816,.054,.049,light,11);
     }
    }
    lanterns(cx,F+.063,H-.068,B*.772,mini?6:12);
   }
   if(mini){
    door(cx,F+.014,bronze);
    if(close)awning(cx,F+.042,.373,.694,0x7d3a9c);
    sign(cx,F+.067,.365,.742,7,0x673077);
   }else{
    const y=F+.172;
    box(cx,y,0,B*.784,.437,.115,0x303148);
    m.light(cx,y+back+.586,1.91,2,.82);
    sign(cx,F+.065,H*.704,Math.min(1.64,B*.764),large?10:9,0x542d77);
    if(detail){
     for(let i=-5;i<=5;i++){
      const h=.052+.175*(.5+.5*Math.cos(i*1.84))*(large?2:1);
      face(cx+i*B*.052,F+.027,.168,B*.029,h,i%2?light:violet,11);
     }
     for(const s of sides){
      const u=cx+s*B*.315;
      box(u,y,.115,.17,.175,.284,0x151c2a);
      if(close)panel(u,y+.09,.119,.161,.274,finish.speaker);
     }
     if(close){
      box(cx,F+.211,.115,.647,.169,.142,ink);
      panel(cx,F+.299,.122,.641,.129,finish.neon);
      for(const s of sides)box(cx+s*.151,F+.221,.257,.118,.076,.016,0x34475b,0,0x9bb1c6);
      face(cx,F+.394,.071,.772*B,.013,light,11);
     }
     const count=large?8:4;
     for(let i=0;i<count;i++)for(let j=0;j<3;j++)
      flat(cx+(i-(count-1)/2)*.233,F+.547+j*.188,.008,.22,.177,[0x83599e,0x416391,0xa75697][(i+j)%3],11);
    }
    if(large){
     const x=L+w*.115,B2=.201*w;
     box(x,.479*d,0,B2,.801*d,1.003,0x342844,15);
     for(let i=1;i<=2;i++)box(x,.479*d,.497*i,B2+.046,.816*d,.054,0x744c8b,0,0x665373);
     if(detail){
      for(const side of sides){
       const u=cx+side*1.165;
       palmBed(u,d-.427,.455);
       table(u,d*.705);table(u,d*.802);
       plant(u,d*.58,.363);
       guest(cx+.31*side,d*.747,side===1?pink:teal);
       guest(cx+.57*side,d*.815,side===1?navy:bronze);
      }
      for(let i=0;i<5;i++)flat(cx,d-.237-i*.203,.008,1.254,.096,0x897475);
      for(const j of [1,2,3]){
       const v=d*(.231+.135*j);
       box(x,v,1.052,B2*.71,.324,.057,ink,0,0x667890);
       if(close)surface(x,v,1.112,B2*.698,.314,finish.skylight);
      }
      if(close){
       for(const s of sides){
        for(let j=0;j<6;j++)panel(x+s*(B2*.5+.002),d*(.15+j*.13),.082,.644,.348,finish.bottles,s);
        condenser(x+s*.186,d*.762,1.052,.273);
       }
       placard(x+B2*.29,d*.918,finish.menu);
      }
     }
     door(x,.88*d,bronze);sign(x,.888*d,.552,.81,11,plum);
     for(let i=0;i<3;i++){
      const X=w*.35,y=d*(.174+i*.281);
      box(X,y,0,.939,.883,.41,0x4b3d60);
      if(close)panel(X,y+.447,.147,.819,.209,finish.bottles);
      else face(X,y+.447,.147,.819,.209,ink);
      box(X,y+.495,.145,.851,.163,.034,wood);
      gable(X,y,.41,1.025,.996,.255,i===1?0x236888:0x794483,plum);
      face(X,y+.499,.41,.974,.025,i===1?cyan:pink,11);
     }
    }else{
     for(const s of sides){
      box(s*w*.415,d*.526,0,.364,d*.724,.145,0x664576,0,wood);
      if(detail)for(let j=0;j<3;j++)table(s*w*.263,d*.69+j*.315);
      if(close){
       const u=s*w*.415;
       surface(u,d*.526,.149,.354,d*.719,finish.timber);
       for(let j=0;j<3;j++)panel(u+s*.185,d*(.31+.209*j),.017,.568,.118,finish.neon,s);
       plant(u,d*.949,.391);
      }
     }
    }
   }
   if(close&&!mini&&!large){
    for(const s of sides)plant(s*w*.115,d-.106,w*.167,.112);
   }else for(const s of sides)plant(s*w*.337,d-.133,w*.161);
   guest(cx+(mini||large?.23:0),d-.114,0xb54d6f);
  }
 }
}
