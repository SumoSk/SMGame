// R38 · Food Garden and Smart Works. Coordinates are in the buildable
// rectangle (8 m/unit), with +y toward the street. No traffic/parking writes.
import {finish as tx} from './venue-finishes.js?v=r36';
const cream=0xffefda, white=0xe7eee9, oak=0xab6035, teak=0x693f2b, charcoal=0x263943,
 teal=0x19606b, sea=0x448596, stone=0xdbcbb4, olive=0x618430, brass=0xe3ab59,
 lamp=0xffda89, clay=0xc06a44, orange=0xf97c29, zinc=0xa2b2b8, ice=0x91eeff;
const sides=[-1,1],tau=2*Math.PI;
export function drawCampus(m,t,bounds,lod,shrub,tree,palm,random){
 const {w,back,front}=bounds,d=front-back,half=w/2,base=.036;
 const tier=t.compactCottage?0:t.modelTier,food=t.kind==='restaurant';
 const far=lod===0,detail=lod>=2,close=lod===3;
 const point=(x,y,z)=>[x,y+back,z+base];
 const box=(x,y,z,W,D,H,c,id=0,top=c)=>m.box(x,y+back,z+base,W,D,H,c,id,top);
 const flat=(x,y,z,W,D,c,id=0)=>m.flat(x,y+back,z+base,W,D,c,id);
 function wall(x,y,z,W,H,c,id=0,side=0){
  const p=(s,h)=>side?point(x,y+s,z+h):point(x+s,y,z+h),r=W/2;
  const tile=id>=20;
  m.quad(p(-r,0),p(r,0),p(r,H),p(-r,H),side?[side,0,0]:[0,1,0],c,id,tile?1:W,tile?1:H);
 }
 function tile(x,y,z,W,D,id){
  const a=x-W/2,b=x+W/2,l=y-D/2,r=y+D/2;
  m.quad(point(a,l,z),point(b,l,z),point(b,r,z),point(a,r,z),[0,0,1],cream,id);
 }
 function round(x,y,z,r,h,c,cap=c,n=8,mat=0){
  const p=i=>point(x+r*Math.cos(i*tau/n),y+r*Math.sin(i*tau/n),z+h);
  for(let i=0;i<n;i++){
   const a=p(i),b=p(i+1),angle=(i+.5)*tau/n;
   m.quad([a[0],a[1],a[2]-h],[b[0],b[1],b[2]-h],b,a,[Math.cos(angle),Math.sin(angle),0],c,mat);
  }
  for(let i=1;i<n-1;i+=2)m.quad(p(0),p(i),p(i+1),p(Math.min(i+2,n-1)),[0,0,1],cap);
 }
 function planter(x,y,W,D=.19,z=0){
  if(far)return;
  box(x,y,z,W,D,.085,food?cream:zinc,0,olive);
  if(!detail)return;
  const n=Math.max(1,Math.round(W/.22));
  for(let i=0;i<n;i++)shrub(m,x+W*((i+.5)/n-.5),y+back,base+z+.076,Math.min(.225,D*1.1),
   i%2?0x49834c:olive,i%3===0?(food?0xef6087:0xffab28):0);
 }
 function shadeTree(x,y,size=.55){
  if(far)return;
  round(x,y,.003,.23,.065,cream,olive);
  tree(m,x,y+back,base+.066,size,random,detail?1:0);
 }
 function beacon(x,y){
  if(!detail)return;
  box(x,y,0,.053,.055,.222,charcoal);
  box(x,y,.215,.057,.058,.086,food?lamp:ice,11,brass);
 }
 function person(x,y,color,z=0){
  if(!close)return;
  for(const s of sides)box(x+s*.014,y,z,.019,.029,.092,charcoal);
  box(x,y,z+.088,.057,.039,.086,color);
  box(x,y,z+.174,.033,.035,.032,0xd69768,0,teak);
 }
 function cafeSet(x,y,color,z=0){
  if(!detail)return;
  wall(x,y,z,.031,.094,charcoal);
  wall(x,y,z,.031,.094,charcoal,0,1);
  flat(x,y,z+.101,.164,.146,oak);
  if(close&&z===0)flat(x,y,.006,.382,.182,food?0xad9782:0x9d9c8f);
  if(close){
   tile(x,y,z+.104,.162,.144,tx.table);
   for(const s of sides){
    flat(x+s*.131,y,z+.057,.062,.066,cream);
    wall(x+s*.159,y,z,.066,.111,oak,0,s);
   }
  }
  if(!color)return;
  wall(x,y,z+.103,.013,.237,charcoal);
  wall(x,y,z+.103,.013,.237,charcoal,0,1);
  const p=i=>point(x+.255*Math.cos(tau*i/8),y+.255*Math.sin(tau*i/8),z+.294),tip=point(x,y,z+.369);
  for(let i=0;i<8;i++){
   const a=tau*(i+.5)/8;
   m.quad(p(i),p(i+1),tip,tip,[.29*Math.cos(a),.29*Math.sin(a),.957],i%4===0?cream:color);
  }
 }
 function railing(x,y,z,W){
  box(x,y,z+.123,W,.023,.016,brass);
  if(!close)return;
  const n=Math.ceil(W/.23);
  for(let i=0;i<=n;i++)wall(x+W*(i/n-.5),y,z,.016,.126,charcoal);
  wall(x,y,z+.055,W,.008,white);
 }
 function footbridge(y,W,industrial){
  const z=.51;
  box(0,y,z-.055,W,.385,.055,industrial?charcoal:cream,0,industrial?zinc:oak);
  if(industrial){
   box(0,y,z,W,.35,.39,sea,15);
   box(0,y,z+.39,W,.406,.041,teal,0,white);
   if(detail)wall(0,y+.205,z+.387,W,.012,ice,11);
  }else{
   if(!far)for(const s of sides)railing(0,y+s*.178,z,W);
   if(detail){
    wall(0,y+.205,z+.348,W,.017,lamp,11);
    for(let i=-2;i<=2;i++){
     for(const s of sides)wall(i*W*.213,y+s*.141,z,.033,.37,teak);
     if(close)for(let j=0;j<3;j++)shrub(m,i*W*.21+(j-1)*.096,y+back+.242,base+z-.045-j*.043,.17,0x558136,j===0?0xea7481:0);
     planter(i*W*.21,y+.195,W*.165,.115,z-.047);
    }
    box(0,y,z+.37,W,.418,.029,teak,0,cream);
   }
  }
 }
 // A curved, lifted eave around a hipped ceramic roof. Each strip has its
 // own measured UV distance, so the tile coursing stays parallel to the rim.
 function roof(x,y,z,W,D,coat,flip){
  const n=close?6:detail?4:far?1:2;
  const rise=Math.min(.32,D*.21);
  const height=(u,v)=>z+.058+rise*(.50*u*u+.115*u*flip+.075*v);
  const rim=(u,v)=>{
   const bend=Math.pow(Math.abs(u*v),4),inset=far?0:Math.min(.131,D*.1);
   return point(x+u*(W/2-inset*bend),y+v*(D/2-inset*.76*bend),height(u,v));
  };
  function strip(a,b,c,e,normal,width,depth){
   m.quad(a,b,c,e,normal,coat,5,width,depth);
  }
  function lip(a,b,N,W){
   const lower=(p,h)=>[p[0],p[1],p[2]-h];
   m.quad(lower(a,.059),lower(b,.059),b,a,N,cream,0,W,.059);
   if(detail)m.quad(lower(a,.071),lower(b,.071),lower(b,.059),lower(a,.059),N,lamp,11);
  }
  for(const s of sides){
   for(let i=0;i<n;i++){
    const l=2*i/n-1,r=2*(i+1)/n-1,a=rim(l,s),b=rim(r,s);
    const ridge=u=>point(x+u*W*.34,y,z+.058+rise*(.79+.38*u*u+.11*u*flip));
    strip(a,b,ridge(r),ridge(l),[-.15*(l+r),s*.32,.92],W/n,D/2);
    if(!far)lip(a,b,[0,s,0],W/n);
   }
   const a=rim(s,-1),b=rim(s,1),peak=point(x+s*W*.34,y,z+.058+rise*(1.17+.11*s*flip));
   strip(a,b,peak,peak,[s*.43,0,.90],D,W*.16);
   if(!far)lip(a,b,[s,0,0],D);
  }
  if(!far){
   flat(x,y,z-.019,W-.16,D-.16,teak);
   // Close the scalloped fascia above the glazing on all sides.
   for(const s of sides){
    const cap=(a,b,N)=>m.quad([a[0],a[1],base+z-.02],[b[0],b[1],base+z-.02],
     [b[0],b[1],b[2]-.058],[a[0],a[1],a[2]-.058],N,oak,16,Math.hypot(a[0]-b[0],a[1]-b[1]),.15);
    for(let i=0;i<n;i++)cap(rim(2*i/n-1,s*.94),rim(2*(i+1)/n-1,s*.94),[0,s,0]);
    cap(rim(s*.96,-.94),rim(s*.96,.94),[s,0,0]);
   }
  }
 }
 function pavilion(x,y,W,D,floors,coat,badge){
  const h=.51*floors,F=y+D/2;
  box(x,y,0,W,D,h,0x596b65,15,teak);
  roof(x,y,h,W+.17,D+.16,coat,x<0?-1:1);
  if(far)return;
  box(x,y,h-.125,W+.04,D+.04,.115,oak,16);
  wall(x,F+.024,h-.117,Math.min(W*.57,.95),.105,teak,badge);
  if(floors>1){
   box(x,F+.145,.46,W+.039,.34,.05,cream,0,oak);
   railing(x,F+.303,.51,W);
   if(detail)for(const s of sides){
    planter(x+s*W*.306,F+.317,W*.31,.116,.51);
    cafeSet(x+s*W*.28,F+.152,0,.51);
   }
  }
  if(!detail)return;
  for(let f=0;f<floors;f++){
   const z=f*.51,panes=2*Math.floor(W/1.04)+1,pitch=W/panes;
   for(let i=0;i<panes;i++){
    const u=x-W/2+pitch*(i+.5),entry=f===0&&i===(panes-1)/2;
    wall(u,F+.008,z+.012,pitch-.014,.365,cream,entry?tx.door:tx.dining);
    if(close&&!entry){
     wall(u-pitch*.44,F+.021,z+.37,.019,.109,teak);
     wall(u,F+.019,z+.36,.084,.011,lamp,11);
    }
   }
   if(close)for(const s of sides){
    const count=Math.ceil(D/.63);
    for(let i=0;i<count;i++)wall(x+s*(W/2+.006),y+D*((i+.5)/count-.5),z+.025,D/count-.018,.35,cream,tx.dining,s);
    box(x+s*(W/2-.018),F+.01,z,.053,.076,.48,teak);
   }
  }
  if(close){
   wall(x+W*.39,F+.029,.14,.108,.16,cream,tx.menu);
   for(const s of sides){
    for(let i=0;i<3;i++)wall(x+s*(W/2-.086-i*.042),F+.028,.004,.019,.365,oak);
    if(tier>0)planter(x+s*(W/2-.226),F+.079,.377,.122);
   }
  }
 }
 function canopy(x,y){
  if(far)return;
  const p=(i,r)=>point(x+Math.cos(tau*i/8)*r,y+Math.sin(tau*i/8)*r, i%2?.585:.4);
  for(let i=0;i<8;i++){
   const a=p(i,.785),b=p(i+1,.785),tip=point(x,y,.88);
   m.quad(a,b,tip,tip,[Math.cos((i+.5)*tau/8)*.43,Math.sin((i+.5)*tau/8)*.43,.9],i%2?0xf4d59e:cream);
   if(i%2)box(a[0],a[1]-back,0,.022,.022,.595,teak);
   if(detail)m.quad([a[0],a[1],a[2]-.013],[b[0],b[1],b[2]-.013],b,a,[0,0,1],lamp,11);
  }
  if(detail)for(const s of sides)cafeSet(x+s*.286,y,0);
 }
 function foodGarden(){
  if(tier===0){
   pavilion(-.296,.47,1.98,.738,1,clay,24);
   cafeSet(1.017,.554,0xe75e3c);beacon(1.267,1.051);planter(-.922,1.066,.81);
   person(.23,1.037,teal);return;
  }
  if(tier===1){
   pavilion(-.45,.99,3.56,1.61,1,clay,25);
   planter(-1.61,2.71,1.47);shadeTree(1.936,.98,.57);
   for(let i=0;i<3;i++)cafeSet(-1.64+i*1.51,2.26,i%2?0xe88835:0xd85034);
   planter(1.911,.261,.953,.246);planter(1.719,2.707,1.329);
   cafeSet(1.946,1.798,0xf1be52);beacon(2.325,1.222);beacon(-2.243,2.313);
   if(detail)palm(m,-2.12,back+2.087,base,.275,random);
   person(.544,2.54,sea);return;
  }
  if(tier===2){
   pavilion(0,.798,2.99,1.245,2,cream,26);
   for(const s of sides){
    pavilion(s*2.796,1.193,2.105,1.651,1,s<0?clay:0x91765e,s<0?24:25);
    cafeSet(s*2.05,2.414,s<0?0xed5c44:0xe9a93a);
    cafeSet(s*3.14,2.414,0);cafeSet(s*1.118,1.991,0);
    planter(s*3.193,2.751,1.339);
    person(s*.734,2.426,s<0?teal:orange);
   }
   shadeTree(0,2.285,.546);
   for(const s of sides){
    cafeSet(s*1.102,2.552,0xd9813f);
    beacon(s*2.392,2.729);beacon(s*.424,2.676);
    if(detail)palm(m,s*3.666,back+2.359,base,.281,random);
   }
   return;
  }
  // Two dining terraces face a central sail. A small independent kiosk
  // leaves the main axis and both service lanes clear.
  for(const s of sides){
   pavilion(s*2.578,1.214,2.441,2.083,2,s<0?clay:cream,s<0?24:26);
   pavilion(s*2.953,3.916,1.727,1.538,1,s<0?clay:0x9f806b,s<0?25:24);
   planter(s*3.447,5.235,.919);
   cafeSet(s*2.516,5.049,s<0?0xe95538:0xeaae32);
   cafeSet(s*1.56,4.499,0xd77047);
   if(s>0)planter(1.613,3.521,.705,.302);
   planter(s*1.51,5.129,1.192,.265);
   planter(s*2.738,2.88,1.079,.345);
   beacon(s*.848,5.123);beacon(s*2.012,3.078);
   cafeSet(s*1.137,2.11,0);
   cafeSet(s*1.18,2.789,s>0?0xd45231:0xe5ad35);
   if(detail){
    palm(m,s*1.754,back+5.14,base+.076,.304,random);
    person(s*1.327,3.935,s>0?sea:teak);
   }
   shadeTree(s*.916,1.45,.521);
   person(s*.594,4.605,s<0?orange:sea);
  }
  footbridge(.805,2.776,false);
  canopy(0,2.852);
  if(!far){
   const n=close?21:detail?10:3;
   for(let i=0;i<n;i++){
    const y=2.55+(i+1)*1.126/n,h=.51*(1-i/n);
    flat(-1.71,y-.563/n,h,.323,1.126/n,stone);
    wall(-1.71,y,h-.51/n,.323,.51/n,teak);
   }
   for(const s of sides){
    const x=-1.71+s*.1615;
    m.quad(point(x,2.55,0),point(x,3.676,0),point(x,3.676,.51/n),point(x,2.55,.51),[s,0,0],oak);
   }
   const a=point(-1.535,2.55,.627),b=point(-1.535,3.676,.127);
   m.quad(a,b,[b[0],b[1],b[2]+.02],[a[0],a[1],a[2]+.02],[1,0,0],brass);
   if(detail)for(let i=0;i<5;i++)box(-1.535,2.55+i*.281,.5-i*.125,.013,.013,.135,teak);
   box(-.57,4.056,.004,.664,.371,.159,oak,16,cream);
   box(-.57,4.056,.348,.775,.485,.048,teak,0,clay);
   for(const s of sides)box(-.57+s*.304,4.056,.156,.027,.03,.2,teak);
   person(-.57,4.39,cream);
   if(detail){
    wall(-.57,4.302,.335,.734,.024,lamp,11);
    for(const s of sides)palm(m,s*3.52,back+2.916,base,.36,random);
    cafeSet(.472,4.08,0xe4ab4c);
    cafeSet(.533,3.59,0);
    planter(-.562,4.681,.801,.15);
   }
  }
 }
 function robot(x,y){
  box(x,y,0,.206,.195,.079,charcoal);
  box(x,y,.079,.151,.132,.133,0xffb127);
  // Articulated orange arm viewed through the open loading bay.
  const link=(a,b,h,k)=>{
   const p=(u,z)=>point(x+u,y,z);
   m.quad(p(a-.042,h),p(a+.042,h),p(b+.042,k),p(b-.042,k),[0,1,0],0xffa523);
   box(x+b,y,k-.043,.09,.076,.086,orange);
   wall(x+b,y+.04,k-.029,.058,.058,charcoal);
  };
  link(0,-.132,.172,.394);link(-.132,.113,.394,.32);
  box(x+.105,y,.222,.055,.069,.095,charcoal);
 }
 function workshop(x,y,W,D,H,count){
  const F=y+D/2,B=y-D/2,L=x-W/2,pitch=W/count,rise=Math.min(.293,pitch*.165);
  box(x,y,0,W,D,H,white,16,zinc);
  for(let j=0;j<count;j++){
   const a=L+j*pitch,b=a+pitch,X=(a+b)/2;
   const surface=(u,v,offset=0)=>point(a+pitch*u,B+D*v,H+.008+rise*u+offset);
   const normal=[-rise/pitch,0,.986];
   m.quad(surface(0,0),surface(1,0),surface(1,1),surface(0,1),normal,teal,17,pitch,D);
   if(far)continue;
   for(const s of sides){
    const v=s===1?1:0;
    m.quad(surface(0,v),surface(1,v,-rise),surface(1,v),surface(1,v),[0,s,0],teal);
   }
   wall(b,(B+F)*.5,H,D,rise+.008,sea,15,1);
   m.quad(surface(.075,.073,.009),surface(.93,.073,.009),surface(.93,.927,.009),surface(.075,.927,.009),normal,white,tx.solar);
   const opening=Math.min(.727,pitch*.705),height=Math.min(.652,H*.73);
   wall(X,F+.012,0,opening+.116,height+.062,orange);
   wall(X,F+.017,0,opening,height,charcoal);
   wall(X,F+.022,height+.01,opening,.016,ice,11);
   if(!detail)continue;
   wall(X,F+.023,height*.71,opening,.28*height,zinc,17);
   for(const s of sides){
    box(X+s*(opening/2+.026),F+.039,0,.055,.081,height+.026,orange);
    wall(X+s*(opening/2+.026),F+.083,.02,.05,.11,cream,tx.hazard);
   }
   flat(X,F+.167,.008,opening,.288,0x939c95,19);
   tile(X,F+.298,.011,opening,.045,tx.hazard);
   if(close){
    robot(X-.044,F+.132);
    for(const s of sides){
     box(X+s*(opening*.5+.061),F+.178,.005,.037,.038,.141,orange);
     wall(X+s*(opening*.5+.061),F+.199,.091,.038,.026,lamp,11);
    }
    box(X+.196,F+.126,.005,.147,.152,.137,zinc,16);
    wall(X+.196,F+.205,.069,.094,.052,sea);
    wall(X,F+.03,H-.13,pitch*.78,.089,sea,15);
   }
  }
  if(detail){
   for(const s of sides){
    wall(x+s*(W/2+.004),y,H*.61,D*.91,H*.232,sea,15,s);
    if(close)for(let i=0;i<=4;i++)box(x+s*W/2,y+D*(i/4-.5),0,.043,.05,H,zinc,7);
   }
   box(x,B-.02,.132,W,.035,.062,orange);
  }
 }
 function tanks(x,y,r,H){
  if(far){box(x,y,0,r*1.71,r*3.76,H,zinc,16);return;}
  for(const s of sides){
   const Y=y+s*r*1.16;
   round(x,Y,0,r,H,zinc,white,detail?12:6,7);
   if(detail){
    round(x,Y,H*.69,r+.008,.036,orange,orange);
    round(x,Y,H,.065,.051,charcoal,zinc);
   }
  }
  box(x,y,H+.048,.041,r*2.45,.041,orange);
 }
 function lab(x,y,W,D,floors){
  const H=floors*.51,F=y+D/2;
  box(x,y,.006,W,D,H,sea,15,white);
  if(far)return;
  box(x,y,H-.07,W+.054,D+.054,.088,white);
  wall(x,F+.03,H-.04,W*.917,.034,orange);
  wall(x,F+.021,.318,Math.min(.785,W*.89),.105,teal,20);
  if(!detail)return;
  for(const s of sides){
   wall(x+s*(W*.5+.005),y,H-.126,D*.896,.028,orange,0,s);
   if(close&&floors>1){
    for(let j=0;j<4;j++)wall(x+s*(W*.5-.159-.06*j),F+.022,.392,.027,H-.49,white);
   }
  }
  for(let f=1;f<floors;f++)box(x,y,.51*f-.04,W+.011,D+.013,.055,charcoal);
  const panes=Math.max(3,2*Math.floor(W/1.29)+1);
  for(let i=0;i<panes;i++){
   const u=x+W*((i+.5)/panes-.5);
   wall(u,F+.009,.009,W/panes-.016,.3,white,i===(panes-1)/2?tx.door:tx.office);
  }
  for(const s of sides)box(x+s*(W/2-.038),F+.011,0,.074,.058,H-.07,white);
  tile(x-W*.134,y,H+.023,W*.558,D*.743,tx.solar);
  if(close)for(const s of sides){
   const size=Math.min(.24,D*.285,W*.212);
   box(x+W*.299,y+s*D*.19,H+.02,size,size,.111,zinc,17);
   tile(x+W*.299,y+s*D*.19,H+.134,size,size,tx.fan);
  }
 }
 function smartWorks(){
  if(tier===0){
   workshop(-.522,.441,1.661,.701,.685,1);
   lab(.899,.556,.891,.864,1);
   return;
  }
  if(tier===1){
   workshop(-.954,.92,3.762,1.538,.874,2);
   lab(1.928,1.79,1.797,1.527,1);
   tanks(1.631,.57,.20,.955);
   planter(-1.793,2.59,1.523);shadeTree(-.63,2.559,.41);
   beacon(-2.617,2.582);beacon(.91,2.487);person(.321,2.396,orange);
   return;
  }
  const large=tier===3;
  if(large){
   for(const s of sides){
    workshop(s*2.453,1.348,3.716,2.367,1.08,3);
    tanks(s*.269,1.396,.218,1.247);
    if(!far){
     box(s*.457,1.396,1.293,.442,.045,.053,orange);
     box(s*.545,2.23,.051,.044,.061,.802,orange);
    }
   }
   lab(-2.789,4.308,2.466,1.59,2);
   lab(2.346,4.317,2.029,1.594,3);
   // Two enclosed ends enter the adjoining labs.
   footbridge(4.11,3.129,true);
   workshop(3.97,3.678,.903,1.608,.784,1);
   if(detail){
    for(let i=0;i<3;i++)box(-.007,1.878+i*.119,.855,1.261,.054,.051,i===1?zinc:orange);
    for(const s of sides)box(s*.535,2.058,.012,.063,.376,.843,charcoal);
   }
  }else{
   workshop(-.534,1.392,4.588,2.417,1.012,3);
   tanks(2.397,1.12,.316,1.105);
   if(!far){
    box(2.031,1.116,1.154,.781,.06,.061,orange);
    box(2.412,2.186,.022,.057,.057,.899,orange);
    box(2.12,2.186,.905,.646,.051,.057,orange);
   }
   lab(-1.803,4.228,2.029,1.592,2);
   lab(1.923,4.031,1.803,1.665,1);
   if(!far){
    box(.124,3.763,.414,1.849,.354,.038,teal,0,zinc);
    for(const s of sides)box(.119+s*.591,3.763,.001,.045,.045,.413,charcoal);
   }
  }
  const spread=large?1.048:.644;
  for(const s of sides){
   planter(s*(half-.798),5.286,1.282,.171);
   shadeTree(s*spread,4.768,.493);
   beacon(s*(spread-.114),5.259);
   if(detail){
    planter(s*spread,5.112,.49,.166);
    planter(s*(half-.436),3.038,.439,.257);
    person(s*1.269,3.126,orange);
   }
   person(s*.328,5.083,s<0?orange:teal);
  }
  cafeSet(.035,4.522,0);
  if(large){
   cafeSet(-.662,4.564,0);cafeSet(.601,4.564,0);
   if(detail)for(const s of sides)beacon(s*.51,3.123);
  }
 }
 if(far)flat(0,d/2,-.016,w,d,stone);
 else{
  box(0,d/2,-base,w,d,base,0x958e84,0,stone);
  flat(0,d/2,.002,w-.024,d-.024,food?0xdac9b0:0xc3c4bd,19);
  if(detail&&tier>=2){
   flat(0,d*.75,.004,.809,d*.493,food?0xeadbc3:0xcdcec7,19);
   for(const s of sides)flat(s*.412,d*.75,.005,.016,d*.493,food?oak:orange);
  }
 }
 if(food)foodGarden();else smartWorks();
}
