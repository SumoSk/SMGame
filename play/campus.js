// R38 · Smart Works. Coordinates are in the buildable
// rectangle (8 m/unit), with +y toward the street. No traffic/parking writes.
import {finish as tx} from './venue-finishes.js?v=r44.19';
const cream=0xffefda, white=0xe7eee9, oak=0xab6035, teak=0x693f2b, charcoal=0x263943,
 teal=0x19606b, sea=0x448596, stone=0xdbcbb4, olive=0x618430, brass=0xe3ab59,
 lamp=0xffda89, clay=0xc06a44, orange=0xf97c29, zinc=0xa2b2b8, ice=0x91eeff;
const sides=[-1,1],tau=2*Math.PI;
export function drawCampus(m,t,bounds,lod,shrub,tree,palm,random){
 const {w,back,front}=bounds,d=front-back,half=w/2,base=.036;
 const tier=t.compactCottage?0:t.modelTier;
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
  box(x,y,z,W,D,.085,zinc,0,olive);
  if(!detail)return;
  const n=Math.max(1,Math.round(W/.22));
  for(let i=0;i<n;i++)shrub(m,x+W*((i+.5)/n-.5),y+back,base+z+.076,Math.min(.225,D*1.1),
   i%2?0x49834c:olive,i%3===0?(0xffab28):0);
 }
 function shadeTree(x,y,size=.55){
  if(far)return;
  round(x,y,.003,.23,.065,cream,olive);
  tree(m,x,y+back,base+.066,size,random,detail?1:0);
 }
 function beacon(x,y){
  if(!detail)return;
  box(x,y,0,.053,.055,.222,charcoal);
  box(x,y,.215,.057,.058,.086,ice,11,brass);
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
  if(close&&z===0)flat(x,y,.006,.382,.182,0x9d9c8f);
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
 function footbridge(y,W){
  const z=.51;
  box(0,y,z-.055,W,.385,.055,charcoal,0,zinc);
  box(0,y,z,W,.35,.39,sea,15);
  box(0,y,z+.39,W,.406,.041,teal,0,white);
  if(detail)wall(0,y+.205,z+.387,W,.012,ice,11);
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
   footbridge(4.11,3.129);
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
  flat(0,d/2,.002,w-.024,d-.024,0xc3c4bd,19);
  if(detail&&tier>=2){
   flat(0,d*.75,.004,.809,d*.493,0xcdcec7,19);
   for(const s of sides)flat(s*.412,d*.75,.005,.016,d*.493,orange);
  }
 }
 smartWorks();
}
