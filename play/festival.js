// Starfall Park and Pulse Island. Local x runs along the street, y toward it.
// Geometry uses the buildable rectangle only. One unit is eight metres.
const tau=Math.PI*2,cos=Math.cos,sin=Math.sin,sides=[-1,1];
const shell=0xffebd2,peach=0xeebc9f,rose=0xf34e9f,teal=0x1a94af,blue=0x3673be,
 violet=0x935df6,night=0x221e43,ink=0x152437,brass=0xcd8639,gold=0xffcb64,
 ice=0x64efff,warm=0xffdf99,fuchsia=0xff45cf,orchid=0xb783ff,leaf=0x598439;
const jewel=[rose,0xff9265,gold,0x65efbf,ice,0x709aff,orchid,fuchsia];
export const isFestival=t=>t.kind==='park'||t.kind==='pub';
export function drawFestival(m,t,bounds,lod,shrub,tree,rng){
 const {w,back,front}=bounds,d=front-back,R=w/2,ground=.044;
 const k=t.compactCottage?0:t.modelTier,park=t.kind==='park',large=k===3;
 const fine=lod>=2,close=lod===3,far=lod===0;
 const fx=m.motion,rays=m.rays;
 const P=(x,y,z)=>[x,back+y,ground+z];
 const box=(x,y,z,W,D,H,c,id=0,top=c)=>m.box(x,y+back,z+ground,W,D,H,c,id,top);
 const flat=(x,y,z,W,D,c,id=0)=>m.flat(x,y+back,z+ground,W,D,c,id);
 function pane(x,y,z,W,H,c,id=0){
  m.quad(P(x-W/2,y,z),P(x+W/2,y,z),P(x+W/2,y,z+H),P(x-W/2,y,z+H),[0,1,0],c,id,id>=20?1:W,id>=20?1:H);
 }
 // A motion vertex stores its pivot/phase in the normal slot. Streams are
 // generated only for the shared local meshes, never for individual visitors.
 function move(A,B,C,D,c,id,aux,n=1){fx?.quad(A,B,C,D,aux,c,id,n,1)}
 function screen(x,y,z,W,H,c,id=7,phase=0){
  move(P(x-W/2,y,z),P(x+W/2,y,z),P(x+W/2,y,z+H),P(x-W/2,y,z+H),c,id,[phase,0,0],id===8?W*15:1);
 }
 function aura(x,y,z,c,size,phase=0){
  if(!rays||far)return;
  const p=P(x,y,z);rays.quad(p,p,p,p,[size,phase,0],c,10);
 }
 function spotlight(x,y,z,c,lean,phase,height){
  if(!rays)return;
  const p=P(x,y,z);rays.quad(p,p,p,p,[lean,phase,height],c,9);
  aura(x,y,z,c,.749,phase);
  if(!far)box(x,y,z-.075,.089,.089,.074,ink,0,c);
 }
 // A tapered, faceted drum, also used for the spires and tent roofs.
 function drum(x,y,z,r,h,c,top=c,r2=r,n=far?6:fine?14:9,mat=0){
  const pt=(i,a,b)=>P(x+a*cos(i*tau/n),y+a*sin(i*tau/n),z+b);
  const slope=(r-r2)/h,q=1/Math.hypot(1,slope);
  for(let i=0;i<n;i++){
   const a=(i+.5)*tau/n;
   m.quad(pt(i,r,0),pt(i+1,r,0),pt(i+1,r2,h),pt(i,r2,h),
    [q*cos(a),q*sin(a),slope*q],Array.isArray(c)?c[i%c.length]:c,mat,tau*r/n,h);
  }
  if(r2>.002)for(let i=1;i<n-1;i+=2)m.quad(pt(0,r2,h),pt(i,r2,h),pt(i+1,r2,h),pt(Math.min(n-1,i+2),r2,h),[0,0,1],top);
 }
 function bar(a,b,size,c,id=0,params=null,side=false){
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
  const length=Math.hypot(side?dy:dx,dz)||1;
  const X=dz*size/(2*length),Z=-(side?dy:dx)*size/(2*length);
  const p=(v,s)=>[v[0]+(side?0:s*X),v[1]+(side?s*X:0),v[2]+s*Z];
  const args=[p(a,-1),p(b,-1),p(b,1),p(a,1)];
  if(params)move(...args,c,id,params,id===8?length*16:1);
  else m.quad(...args,side?[1,0,0]:[0,1,0],c,id,length,size);
 }
 function star(x,y,z,r,c){
  for(let i=0;i<8;i++){
   const p=(a,s)=>P(x+cos(a)*s,y,z+sin(a)*s),a=i*tau/8;
   m.quad(p(a-.39,r*.25),p(a,r*(i%2?.66:1)),p(a+.39,r*.25),P(x,y,z),[0,1,0],c,11);
  }
  aura(x,y,z,c,r*4);
 }
 function bed(x,y,W,D=.255){
  if(far)return;
  box(x,y,.002,W,D,.079,park?peach:ink,0,leaf);
  if(!fine)return;
  const n=Math.ceil(W/.218);
  for(let i=0;i<n;i++)shrub(m,x+((i+.5)/n-.5)*W,back+y,ground+.065,Math.min(.237,D),i%2?0x4c7831:leaf,[rose,shell,0xff923b][i%3]);
 }
 function bollard(x,y){
  if(!fine)return;
  box(x,y,.01,.038,.038,.292,brass);
  box(x,y,.3,.082,.082,.086,park?warm:ice,11,brass);
  aura(x,y,.35,park?warm:ice,.486,x);
 }
 function fountain(x,y,r){
  drum(x,y,.006,r,.078,shell,teal);
  if(far)return;
  drum(x,y,.085,r*.864,.012,teal,0x51bde6,r*.864,16,9);
  for(let i=0;i<(fine?10:6);i++){
   const a=i*tau/(fine?10:6),p=u=>P(x+cos(a)*r*(.21+.55*u),y+sin(a)*r*(.21+.55*u),.102+r*(1-u)*(u*2.2+.29));
   const n=fine?5:2;
   for(let j=0;j<n;j++)bar(p(j/n),p((j+1)/n),.018,i%2?ice:orchid,5,[ground+.1,a,0],Math.abs(sin(a))>.71);
  }
  star(x,y,.11+r*.68,r*.34,gold);
 }
 function kiosk(x,y,W,color){
  box(x,y,0,W,.46,.33,park?peach:night,16);
  box(x,y,.337,W+.051,.549,.052,color);
  if(far)return;
  pane(x,y+.236,.112,W*.84,.196,shell,park?33:34);
  box(x,y+.242,.095,W*.92,.111,.031,brass);
  screen(x,y+.277,.33,W+.051,.028,warm,8,x);
  if(park)drum(x,y,.386,W*.566,.181,[color,shell],brass,.04,8);
 }
 function movingBox(x,y,z,W,D,H,c,cap,id,axis){
  const p=(a,b,h)=>[x+a*W/2,y+b*D/2,z+h];
  move(p(-1,-1,H),p(1,-1,H),p(1,1,H),p(-1,1,H),cap,id,axis);
  for(const s of sides){
   move(p(-1,s,0),p(1,s,0),p(1,s,H),p(-1,s,H),c,id,axis);
   move(p(s,-1,0),p(s,1,0),p(s,1,H),p(s,-1,H),c,id,axis);
  }
 }
 function wheel(x,y,r){
  const h=r+.284,n=far?12:fine?32:20,pivot=[x,h+ground,0];
  const p=(i,radius,offset=0)=>P(x+cos(i*tau/n)*radius,y+offset,h+sin(i*tau/n)*radius);
  for(const s of sides){
   for(const side of sides)bar(P(x+s*r*.495,y+side*.195,.02),P(x,y+side*.112,h),.065,brass);
   box(x+s*r*.495,y,0,.163,.558,.119,peach);
  }
  for(let i=0;i<n;i++){
   const color=jewel[Math.floor(i*8/n)],axis=[x,h+ground,i*tau/n*3];
   bar(p(i,r),p(i+1,r),far?.058:.033,warm,1,axis);
   bar(p(i,.038),p(i,r),fine?.013:.022,color,1,axis);
   if(!far)bar(p(i,r*.735),p(i+1,r*.735),.023,color,1,axis);
   if(fine){
    bar(p(i,r,-.103),p(i+1,r,-.103),.018,color,1,axis);
    bar(p(i,r*.94),p(i+1,r*.736),.013,warm,1,axis);
   }
   if(i%2===0&&!far){
    const q=p(i,r),cab=[q[0]-pivot[0],q[2]-pivot[1],axis[2]];
    movingBox(q[0],q[1],q[2]-.153,.153,.162,.125,color,warm,2,cab);
    if(fine)move(...[-1,1,1,-1].map((s,j)=>[q[0]+s*.059,q[1]+.082,q[2]-(j<2?.104:.048)]),night,2,cab);
   }
  }
  star(x,y+.128,h,r*.302,gold);
 }
 function carousel(x,y,r){
  const h=r*.705;
  drum(x,y,0,r,.091,brass,peach);
  drum(x,y,.09,r*.166,h,peach,gold);
  drum(x,y,h+.073,r*1.028,.096,brass,warm,r*1.04,16);
  drum(x,y,h+.167,r*1.04,r*.414,[shell,0xc73a61],gold,.028,16,50);
  if(far)return;
  star(x,y,h+.221+r*.414,.11,gold);
  if(fine)for(let i=0;i<16;i++){
   const a=i*tau/16;
   bar(P(x+cos(a)*r*1.046,y+sin(a)*r*1.046,h+.172),P(x,y,h+.178+r*.414),.012,gold,11,null,Math.abs(sin(a))>.71);
  }
  const n=fine?9:6;
  for(let i=0;i<n;i++){
   const a=tau*i/n,u=x+r*.688*cos(a),v=y+back+r*.688*sin(a),axis=[x,y+back,a];
   bar([u,v,ground+.1],[u,v,ground+h+.077],.021,gold,3,[x,y+back,-1]);
   movingBox(u,v,ground+.186,.175,.067,.079,i%2?warm:shell,rose,3,axis);
   if(fine){
    movingBox(u-.075*sin(a),v+.075*cos(a),ground+.231,.067,.065,.089,shell,gold,3,axis);
    for(const s of sides){
     const b=[u+.063*s*sin(a),v-.063*s*cos(a),ground+.194];
     bar(b,[b[0]+.025*s,b[1],ground+.133],.018,peach,3,axis);
    }
   }
   const p=b=>P(x+r*1.047*cos(b),y+r*1.047*sin(b),h+.12);
   const A=p(a),B=p(a+tau/n);
   move(A,B,[B[0],B[1],B[2]+.04],[A[0],A[1],A[2]+.04],warm,8,[a*2,0,0],6);
  }
 }
 function coaster(x,y){
  // Rail height matches the moving cars in festival-shaders.js.
  const n=far?20:fine?64:36;
  const p=(i,s=0)=>{const a=i*tau/n;return P(x+(1.115+s)*cos(a),y+(.545+s)*sin(a),.711+.266*sin(2*a)+.139*cos(3*a));};
  for(let i=0;i<n;i++){
   const a=p(i),b=p(i+1);
   if(i%4===0){
    box(a[0],a[1]-back,0,.041,.041,a[2]-ground,teal);
    if(fine)bar(P(a[0]+.133,a[1]-back,0),a,.032,brass);
   }
   if(!far)flat(a[0],a[1]-back,a[2]-ground,.173,.115,teal);
   for(const s of sides){
    const A=p(i,s*.055),B=p(i+1,s*.055);
    m.quad(A,B,[B[0],B[1],B[2]-.029],[A[0],A[1],A[2]-.029],[0,1,0],s>0?ice:gold,11);
   }
  }
  if(!far)for(let i=0;i<4;i++){
   const axis=[x,y+back,-.27*i];
   movingBox(0,0,.011,.123,.139,.079,i?rose:gold,night,4,axis);
   if(fine)movingBox(-.041,0,.087,.032,.137,.072,rose,gold,4,axis);
  }
 }
 // Gold ribs follow the changing radius of each fluted roof.
 function spire(x,y,r,h,H,color,tip){
  const n=far?8:fine?14:10;
  drum(x,y,.047,r,h-.047,shell,peach,r*.9,n,50);
  drum(x,y,h-.086,r*1.055,.092,peach,brass,r*1.093,n);
  if(!far){
   drum(x,y,h-.108,r*1.068,.028,warm,warm,r*1.068,n,11);
   const windows=fine?8:5;
   for(let i=0;i<windows;i++){
    const a=tau*i/windows,pt=(u,z)=>P(x+r*(.966*cos(a)-u*sin(a)),y+r*(.966*sin(a)+u*cos(a)),h+r*z);
    m.quad(pt(-.177,-1.83),pt(.177,-1.83),pt(.177,-.965),pt(-.177,-.965),[cos(a),sin(a),0],warm,11);
    m.quad(pt(-.177,-.965),pt(.177,-.965),pt(0,-.693),pt(0,-.693),[cos(a),sin(a),0],warm,11);
   }
  }
  const layers=far?[[1.16,0],[.01,1]]:[[1.16,0],[.87,.117],[.52,.32],[.21,.64],[.016,1]];
  for(let j=1;j<layers.length;j++){
   const [a,b]=layers[j-1],[u,v]=layers[j];
   drum(x,y,h+H*b,r*a,H*(v-b),[color,color,0x659ad9,color],brass,r*u,n,49);
   if(fine)for(let i=0;i<n;i+=2){
    const p=(s,l)=>P(x+(r*s+.006)*cos(i*tau/n),y+(r*s+.006)*sin(i*tau/n),h+l*H);
    bar(p(a,b),p(u,v),.013,gold,11,null,Math.abs(sin(i*tau/n))>.71);
   }
  }
  if(tip||close)star(x,y,h+H+.066,tip?.141:.067,gold);
 }
 function arch(x,y,z,r,H,color){
  for(const s of sides)box(x+s*r,y,z,.051,.074,H,color,11);
  const n=fine?18:8,p=i=>P(x+r*cos(i*Math.PI/n),y,z+H+r*sin(i*Math.PI/n));
  for(let i=0;i<n;i++)bar(p(i),p(i+1),.046,color,11);
 }
 function palace(){
  box(0,1.51,0,3.146,1.678,.858,peach,50,shell);
  box(0,1.35,.833,2.085,1.328,.614,shell,50,peach);
  box(0,1.77,.084,1.09,1.794,1.556,shell,50,peach);
  spire(0,1.266,.505,2.63,1.57,blue,true);
  for(const s of sides){
   spire(s*.824,1.062,.328,2.044,1.008,teal,true);
   spire(s*1.41,1.91,.326,1.404,.781,blue,false);
   spire(s*.613,2.378,.229,1.197,.748,rose,false);
   if(!far){
    spire(s*1.054,2.239,.176,.934,.562,violet,false);
    spire(s*.447,1.987,.228,1.842,.847,blue,false);
    pane(s*1.009,2.36,.034,.46,.551,night);
    arch(s*1.009,2.39,.04,.203,.349,warm);
    for(let i=0;i<5;i++)bar(P(s*.516,2.68,.503),P(s*(.561+.177*i),2.681,1.25-.041*i*i),.078,i%2?peach:shell);
   }
   for(let i=0;i<(far?1:3);i++)spotlight(s*(1.714+.087*i),1.04+i*.352,.85,[ice,gold,orchid][i],s*(.55-.34*i),i*2.14+s*.78,6.55);
  }
  if(fine)for(const s of sides){
   for(let i=0;i<4;i++){
    const u=s*(.721+i*.167);
    pane(u,2.373,.607,.085,.166,warm,11);
   }
   for(let i=0;i<3;i++){
    const u=s*(.16+i*.133);
    pane(u,2.679,.865,.069,.219,orchid,11);
   }
   bar(P(s*.49,2.683,.116),P(s*.49,2.683,.893),.025,gold,11);
  }
  pane(0,2.673,.008,.872,.763,night);
  arch(0,2.707,.013,.418,.43,gold);
  if(!far){
   arch(0,2.726,.012,.352,.403,warm);
   for(const s of sides)bar(P(0,2.705,1.798),P(s*.568,2.705,.908),.062,brass,11);
   drum(0,2.726,0,.619,.056,shell,peach);
  }
  star(0,2.742,1.232,.351,warm);
  aura(0,2.731,.482,gold,1.577);
 }
 // A planted perimeter leaves a broad path from the frontage to the rides.
 box(0,d/2,-.014,w,d,.014,ink,0,park?0xe0bd99:0x222039);
 if(park){
  if(!k){
   fountain(0,.597,.394);
   kiosk(-.916,.442,.571,rose);
   drum(.861,.56,0,.353,.052,peach,0x8ad2d1);
   for(const s of sides){
    box(.861+s*.22,.56,.052,.036,.036,.366,teal);
    box(.861+s*.098,.56,.168,.014,.021,.253,brass);
    bed(s*.953,1.033,.794);
   }
   box(.861,.56,.418,.5,.062,.046,rose);
   box(.861,.56,.123,.217,.087,.043,gold);
   return;
  }
  flat(0,d*.53,.002,.929,d*.932,shell);
  flat(0,d*.615,.004,w*.96,.381,peach);
  for(const s of sides){
   bed(s*(R-.234),d*.5,.298,d-.19);
   bed(s*R*.642,d-.208,R*.574,.282);
   for(let i=0;i<(large?5:3);i++){
    const y=.367+(d-.74)*i/(large?4:2);
    if(fine)tree(m,s*(R-.368),back+y,ground,.414,rng);
    bollard(s*.614,y);
   }
   if(!far)for(let i=0;i<4;i++)bollard(s*(.991+i*(R-1.444)/3),d-.231);
  }
  if(large){
   palace();wheel(3.019,1.559,1.199);coaster(-3.11,1.255);carousel(-3.008,3.59,.918);
   fountain(0,4.247,.667);
   for(const s of sides){
    if(fine)for(let i=0;i<12;i++){
     const u=i/11;
     performer(s*(.925+.215*sin(7*u)),3.198+1.493*u,.012,i*.44,jewel[i%8]);
    }
    bed(s*1.623,3.993,.597,1.207);
    bed(s*1.074,4.938,.67);
    kiosk(3.131+s*.565,3.638,.764,s<0?rose:blue);
    if(fine)tree(m,s*1.624,back+3.791,ground,.862,rng);
   }
  }else{
   carousel(0,1.11,k===2?.826:.885);
   if(k===2){wheel(2.933,1.039,1.029);coaster(-2.943,1.018)}
   for(const s of sides){
    kiosk(s*1.547,k===2?1.965:.993,.768,s<0?teal:rose);
    spotlight(s*1.26,.414,.31,s<0?ice:orchid,s*.322,s*2.33,k===2?4.677:3.2);
   }
  }
  return;
 }
 function lounge(x,y,W,D,floors){
  for(let i=0;i<floors;i++){
   const z=i*.536;
   box(x,y,z,W,D,.48,0x324363,15,night);
   box(x,y,z+.48,W+.074,D+.101,.056,ink,0,0x442d60);
   box(x,y,z+.482,W+.083,D+.109,.022,i?ice:fuchsia,11);
   if(!far){
    const Y=y+D*.5;
    pane(x,Y+.005,z+.055,W*.91,.368,peach,34);
    for(const s of sides)box(x+s*(W*.5-.037),Y+.017,z,.068,.071,.485,brass);
    screen(x,Y+.063,z+.503,W,.031,i?fuchsia:ice,8,x);
    if(i&&fine&&W<2){
     box(x,Y+.128,z,W,.281,.041,night);
     box(x,Y+.248,z+.048,W,.023,.125,teal,15);
     box(x,Y+.248,z+.173,W,.029,.014,warm,11);
    }
   }
  }
 }
 function performer(x,y,z,phase,color,dj=false){
  const p=(a,b)=>P(x+a,y,z+b),axis=[0,phase,1];
  for(const s of sides){
   bar(p(s*.024,.019),p(s*.012,.123),.021,ink,6,axis);
   if(!park&&(close||dj))bar(p(s*.025,.17),p(s*.067,dj?.123:.224+.043*sin(phase+s)),.016,peach,6,axis);
  }
  move(p(-.029,.109),p(.029,.109),p(.036,.185),p(-.036,.185),color,6,axis);
  move(p(-.023,.185),p(.023,.185),p(.023,.235),p(-.023,.235),peach,6,axis);
  if(!park&&(close||dj))bar(p(-.026,.236),p(.026,.236),.017,dj?ice:night,6,axis);
 }
 function booth(y,W){
  box(0,y,.006,W,.653,.188,night);
  box(0,y+.191,.195,.698,.159,.136,ink,0,gold);
  screen(0,y+.276,.201,.68,.123,fuchsia);
  screen(0,y+.331,.052,W,.044,ice,8);
  performer(0,y+.062,.193,1,shell,true);
  for(const s of sides){
   box(s*(W*.5-.123),y,.181,.216,.201,.461,0x101425);
   if(!far)for(let j=0;j<3;j++)pane(s*(W*.5-.123),y+.106,.221+.141*j,.149,.097,0x34344d);
  }
 }
 // Double-curved orchid panels with a luminous spine and metal edging.
 function petal(x,y,z,dx,dz,width,depth,c){
  const n=far?5:fine?15:9;
  const p=(i,s)=>{
   const a=i/n,b=Math.pow(Math.max(0,sin(Math.PI*a)),.79),L=Math.hypot(dx,dz);
   const q=width*(b*s-.38*sin(a*tau)*dx/L);
   return P(x+dx*a+dz/L*q,y+depth*b*(1-.57*Math.abs(s)),z+dz*a-dx/L*q);
  };
  for(let i=0;i<n;i++){
   for(const s of sides){
    const A=p(i,s),B=p(i+1,s);
    m.quad(p(i,0),A,B,p(i+1,0),[0,.88,.47],s<0?c:0x562d99,49);
    bar(A,B,.032,s<0?gold:c,11);
    if(fine)bar(p(i,s*.675),p(i+1,s*.675),.013,s<0?c:ice,11);
   }
   bar(p(i,0),p(i+1,0),.024,warm,11);
  }
 }
 function stage(){
  box(0,.577,.011,4.632,.891,1.071,night,15,ink);
  for(const s of sides){
   // The side walls curve toward the apron.
   const n=far?3:8;
   for(let i=0;i<n;i++){
    const p=(u,z)=>P(s*(.456+1.953*u),1.06+.633*u*u,z+.157*u);
    const a=i/n,b=(i+1)/n;
    move(p(a,.112),p(b,.112),p(b,1.153),p(a,1.153),s<0?fuchsia:orchid,7,[a,1/n,0]);
    for(const h of [.091,1.17])bar(p(a,h),p(b,h),.04,ice,11);
   }
   box(s*2.467,1.67,0,.161,.198,1.607,ink);
   box(s*2.469,1.773,.066,.048,.018,1.52,orchid,11);
   petal(0,1.322,1.238,s*2.584,.393,.455,.461,fuchsia);
   petal(0,1.292,1.255,s*1.649,1.183,.314,.524,ice);
   petal(s*.366,1.85,.133,s*.547,.445,.093,.105,gold);
   for(let j=0;j<(far?2:5);j++){
    const x=2.51-j*.483;
    spotlight(s*x,1.839-.22*j,1.939+.164*j,[ice,fuchsia,orchid,ice,fuchsia][j],s*(.49-.252*j),j*1.773+s*1.16,6.123+.321*j);
    if(!far)box(s*x,1.839-.22*j,.055,.046,.051,1.838+.164*j,ink);
   }
  }
  petal(0,1.403,1.304,0,1.661,.607,.476,ice);
  petal(0,1.764,1.34,0,.957,.415,.355,fuchsia);
  for(let i=0,n=far?4:10;i<n;i++){
   const a=i*Math.PI/n,b=(i+1)*Math.PI/n;
   drum(0,1.515,.963-.351*cos(a),.351*sin(a),.351*(cos(a)-cos(b)),i>5?warm:0xff9842,gold,.351*sin(b),far?8:16,11);
  }
  aura(0,1.876,1.011,0xff8b35,2.29);
  booth(1.617,1.581);
 }
 if(!k){
  lounge(-.409,.442,1.791,.671,1);
  kiosk(.938,.5,.696,fuchsia);
  screen(-.404,.853,.158,.98,.319,ice);
  for(const s of sides)bollard(s*1.281,1.077);
  return;
 }
 if(large){
  stage();
  arch(0,d-.21,0,.597,.321,gold);
  if(!far)arch(0,d-.37,0,.575,.302,ice);
 }else{
  const floors=k===2?2:1;
  lounge(0,.484,w-.413,.739,floors);
  screen(0,.932,.125,k===2?2.406:1.81,k===2?.842:.391,fuchsia);
  booth(1.152,k===2?1.837:1.463);
  if(k===1){
   for(const s of sides)petal(0,1.041,.598,s*1.025,.27,.207,.279,s<0?ice:fuchsia);
  }
  for(const s of sides)for(let j=0;j<k;j++){
   spotlight(s*(R-.595-j*.807),.641,.566*floors,s<0?ice:fuchsia,s*(.294-.549*j),s*(1.297+j*2.32),k===2?4.863:3.71);
  }
 }
 const start=large?2.119:1.609,end=d-(large?.89:.434),span=large?1.746:k===2?1.48:1.005;
 flat(0,(start+end)*.5,.011,span*2,end-start,0x483058,19);
 for(const s of sides){
  const x=s*(R-(k===1?.538:.701));
  if(large)lounge(x,3.141,1.041,1.359,2);
  else if(k===2)lounge(x,1.404,1.031,1.041,2);
  else kiosk(x,1.501,.645,orchid);
  bed(x,d-.211,k===1?.866:1.225,.33);
  if(fine)tree(m,x,back+d-.439,ground,k===1?.431:.51,rng);
  bollard(s*.773,d-.226);
  box(s*span,(start+end)*.5,.013,.027,end-start,.023,s<0?ice:fuchsia,11);
  if(large)spotlight(x,3.601,1.163,s<0?fuchsia:ice,-s*.338,s*.816,5.248);
 }
 if(!far){
  const n=large?10:4,cols=large?17:k===2?13:9;
  for(let row=0;row<n;row++){
   const y=start+(row+.5)*(end-start)/n;
   for(let i=0;i<cols;i++){
    if(rng()<.18||(!fine&&(i+row)%2))continue;
    const x=span*(2*(i+.22+.55*rng())/cols-1);
    performer(x,y+.055*rng(),.013,rng()*tau,jewel[Math.floor(rng()*8)]);
   }
  }
 }
}
