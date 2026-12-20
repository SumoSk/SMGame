import {isHighStreet,highStreet} from './high-street.js?v=r41';
import {isResidence,drawResidence,residentialBounds} from './residences.js?v=r40';
import {drawFestival,isFestival} from './festival.js?v=r39';
import {drawCampus} from './campus.js?v=r41';
import {finish} from './venue-finishes.js?v=r36';
// R39 venues. Axes: x across frontage, y from garden to street, z up.
// 8 m per world unit, matching the R34 tower terrace and a .56-unit sedan.
export const METRE=.125;
export const venues=new Set(['shop','factory','restaurant','mall','pub','park']);
const labels=['WORKS','ASSEMBLY','GALLERIA','GRAND MALL','CAFE','KITCHEN','FOOD GARDEN','VELVET','LOCAL PUB','LIVE HOUSE','NOVA','BAR'];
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
 if(isResidence(t))return residentialBounds(t);
 if(t.compactCottage)return {w:2.89,back:-1.45,front:-.24};
 const half=t.plotHeight/2;
 return {w:t.plotWidth-1.91,back:t.parkingZoneDepth+.06-half,front:t.frontageV-.465-half};
}
export function drawVenue(m,t,detail,close,shrub,tree,palm,rng,distant=false){
 if(isResidence(t))return drawResidence(m,t,distant?0:close?3:detail?2:1,shrub,tree,palm,rng);
 const {w,back,front}=venueBounds(t),d=front-back,L=-w/2,R=w/2;
 const tier=t.compactCottage?0:t.modelTier,mini=tier===0,large=tier===3;
 if(isFestival(t))return drawFestival(m,t,{w,back,front},distant?0:close?3:detail?2:1,shrub,tree,rng);
 if(isHighStreet(t))return highStreet(m,t,{w,back,front},distant?0:close?3:detail?2:1,shrub,palm,rng);
 if(t.kind==='factory'){
  const lod=distant?0:close?3:detail?2:1;
  drawCampus(m,t,{w,back,front},lod,shrub,tree,palm,rng);
  return;
 }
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
  if(t.kind==='mall'){
   const h=[.552,.717,.815,1.24][tier],r=Math.min(w*.174,d*.333);
   box(0,.455*d,0,.951*w,.54*d,h,glass,15,ivory);
   drum(0,.788*d-r,0,r,h+.235,teal,10,15,0x83b4bc);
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
 if(t.kind==='mall'){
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
 }
}
