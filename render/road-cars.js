// Local +X forward, +Z up. Stations describe half-width, shoulder height,
// roof width and roof height. The eight persistent paint codes select five families.
const profiles=[
 // executive saloon
 [[-1,.81, .097,.69,.103],[-.89,.96,.112,.79,.118],[-.68,1,.116,.83,.121],[-.43,.99,.117,.72,.166],[-.28,.98,.117,.74,.176],[.15,.97,.115,.75,.175],[.49,.99,.113,.84,.119],[.8,.97,.103,.82,.114],[1,.86,.09,.77,.104]],
 // mid-engine wedge
 [[-1,.89,.091,.84,.102],[-.86,1,.099,.9,.107],[-.56,1,.094,.74,.115],[-.32,.92,.084,.64,.135],[-.04,.91,.082,.66,.143],[.15,.93,.08,.68,.137],[.56,1,.078,.75,.085],[.81,.96,.069,.79,.074],[1,.71,.043,.67,.052]],
 // sport coupe
 [[-1,.85,.092,.74,.102],[-.82,.99,.109,.82,.117],[-.64,1,.108,.84,.12],[-.34,.96,.106,.73,.157],[-.15,.96,.107,.75,.166],[.18,.98,.106,.73,.164],[.48,1,.101,.83,.112],[.78,1,.093,.84,.105],[1,.84,.081,.76,.094]],
 // rounded rear-engine fastback
 [[-1,.7,.075,.62,.082],[-.91,.94,.086,.8,.099],[-.72,1,.103,.79,.112],[-.56,1,.1,.73,.126],[-.32,.95,.095,.69,.151],[-.12,.92,.094,.69,.161],[.1,.92,.094,.71,.161],[.26,.94,.09,.76,.146],[.48,.99,.086,.82,.103],[.71,1,.083,.77,.089],[.91,.89,.067,.71,.076],[1,.69,.05,.61,.059]],
 // two-tone hypercar
 [[-1,.86,.082,.73,.095],[-.85,.99,.099,.86,.106],[-.63,1,.101,.81,.108],[-.45,.97,.093,.71,.118],[-.24,.92,.09,.68,.145],[.02,.91,.088,.69,.15],[.22,.93,.085,.73,.141],[.51,.99,.081,.78,.09],[.76,1,.081,.83,.086],[.94,.92,.066,.77,.079],[1,.8,.054,.72,.072]]
];
const family=[0,1,2,3,4,0,2,3];
export function roadCar(index,small=false){
 const type=family[index]??0,row=profiles[type],V=[],I=[];
 const paint=0xffffff,ink=0x101721,carbon=0x252d38,alloy=0xc2d1d6,bronze=0xe5b469,led=0xdfffff,red=0xff243b;
 const wide=[.113,.128,.117,.12,.129][type],rim=type===4||index===6?bronze:alloy;
 function face(a,b,c,d,col,axis,mat=col===paint?7:0){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],u=c[0]-a[0],v=c[1]-a[1],w=c[2]-a[2];
  let X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u;
  const len=Math.hypot(X,Y,Z);if(len<1e-9)return;
  const reverse=X*axis[0]+Y*axis[1]+Z*axis[2]<0,k=(reverse?-1:1)/len,n=V.length/12;
  for(const p of [a,b,c,d])V.push(...p,X*k,Y*k,Z*k,(col>>16)/255,(col>>8&255)/255,(col&255)/255,mat,0,0);
  if(reverse)I.push(n,n+2,n+1,n,n+3,n+2);else I.push(n,n+1,n+2,n,n+2,n+3);
 }
 const up=[0,0,1],front=[1,0,0],back=[-1,0,0];
 function station([x,b,h,g,r],s){
  return [[x*.28,s*wide*b*.88,.024],[x*.28,s*wide*b,.052],[x*.28,s*wide*b,h],[x*.28,s*wide*g,r],[x*.28,0,r+.004]];
 }
 const ranges=[[3,5],[3,5],[3,5],[4,7],[4,6]], [start,end]=ranges[type];
 for(const s of [-1,1]){
  const out=[0,s,0],P=row.map(a=>station(a,s));
  for(let i=1;i<P.length;i++){
   const a=P[i-1],b=P[i],glass=i>=start&&i<=end+1;
   face(a[0],b[0],b[1],a[1],type===4&&i<5?ink:carbon,out);
   face(a[1],b[1],b[2],a[2],type===4&&i<5?0x173951:paint,out);
   face(a[2],b[2],b[3],a[3],glass?0x162936:paint,out);
   face(a[3],b[3],b[4],a[4],i===start?0x254156:i===end+1?0x355b71:glass&&type!==3?ink:paint,up);
   if(!small&&i>end+1){
    const crease=(p,t)=>[p[3][0],p[3][1]*t,p[4][2]-.004*t+.0008];
    face(crease(a,.65),crease(a,.68),crease(b,.68),crease(b,.65),type===1?carbon:alloy,up);
   }
   if(!small&&glass){
    const line=(p,h)=>[p[0],p[1]+s*.001,p[2]+h];
    face(line(a[2],0),line(b[2],0),line(b[2],.003),line(a[2],.003),type===0?alloy:carbon,out);
    if(i===end&&type!==1){
     const dx=p=>[p[0]+.006,p[1]+s*.001,p[2]];
     face(a[2],a[3],dx(a[3]),dx(a[2]),ink,out);
    }
   }
  }
  for(const j of [0,P.length-1]){
   const p=P[j],axis=j?front:back;
   const mid=[p[0][0],0,p[2][2]];
   face(p[0],p[2],mid,[p[0][0],0,.024],paint,axis);
   face(p[2],p[3],p[4],mid,paint,axis);
  }
  // Splitters, sill inserts and side intakes.
  const side=(x,h,w=1)=>[x,s*wide*w,h];
  face(side(-.14,.026),side(.145,.026),side(.135,.036),side(-.14,.041),ink,out);
  if(type===1||type===4){
   face(side(-.133,.04),side(-.03,.056,.94),side(-.108,.086,.99),side(-.139,.088),ink,out);
   face(side(-.138,.038,1.01),side(-.13,.04,1.01),side(-.136,.092,1.01),side(-.145,.093,1.01),rim,out);
  }
  if(!small){
   const m=side(.081,.105,1.1);
   face(side(.065,.094,.84),side(.09,.096,.82),m,side(.058,.104,1.06),carbon,up);
  }
  // Each axle has a tread, dark sidewall, machined rim and five spokes.
  for(const x of [-.176,.176]){
   const radius=type===0?.041:.044,n=small?6:16;
   const pt=(a,r,y=1.026)=>[x+Math.cos(a)*radius*r,wide*s*y,radius*(1+Math.sin(a)*r)];
   for(let k=0;k<n;k++){
    const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n;
    face(pt(a,1,.79),pt(b,1,.79),pt(b,1),pt(a,1),0x161922,[Math.cos(a),0,Math.sin(a)]);
    face(pt(a,1),pt(b,1),pt(b,.7),pt(a,.7),0x0b0e14,out);
    face(pt(a,.7),pt(b,.7),pt(b,0),pt(a,0),small?rim:carbon,out);
    if(!small)face(pt(a,.73,1.03),pt(b,.73,1.03),pt(b,.64,1.03),pt(a,.64,1.03),rim,out);
   }
   if(!small)for(let k=0;k<5;k++){
    const a=k*Math.PI*.4;
    face(pt(a,.1,1.04),pt(a+.32,.69,1.04),pt(a+.54,.69,1.04),pt(a+1.25,.1,1.04),rim,out);
   }
  }
  const strip=(x,y,z,w,h,col,mat=0)=>face([x,s*y,z],[x,s*(y+w),z],[x,s*(y+w),z+h],[x,s*y,z+h],col,x>0?front:back,mat);
  strip(-.2805,.002,.034,.078,.027,ink);
  strip(-.281,type===3||type===4?0:.037,row[0][2]-.018,type===3||type===4?.082:.044,.009,red,11);
  strip(.281,.002,.028,.075,.01,ink);
  if(type===0||type===2){
   const w=type===0?.051:.031;
   strip(.281,.003,.046,w,.041,alloy);strip(.282,.006,.049,w-.006,.035,ink);
   if(!small)for(let i=0;i<4;i++)strip(.283,.01+i*(w-.01)/4,.051,.002,.032,alloy);
   strip(.282,w+.005,.071,.089-w,.011,led,11);
  }else if(type===3){
   const p=a=>[.229+.021*Math.cos(a),s*(.077+.015*Math.sin(a)),.088-.007*Math.cos(a)];
   for(let j=0;j<10;j++)face(p(j*.62832),p((j+1)*.62832),[.229,s*.077,.088],[.229,s*.077,.088],led,up,11);
  }else if(type===1){
   face([.226,s*.056,.079],[.26,s*.064,.064],[.213,s*.103,.083],[.205,s*.10,.085],led,up,11);
   face([-.235,s*.13,.127],[-.21,s*.125,.126],[-.21,0,.126],[-.235,0,.127],ink,up);
   face([-.23,s*.071,.105],[-.215,s*.071,.105],[-.215,s*.071,.127],[-.23,s*.071,.127],carbon,out);
  }else{
   strip(.281,0,.03,.028,.04,alloy);strip(.282,0,.031,.023,.035,ink);
   for(let i=0;i<4;i++)strip(.282,.038+i*.014,.055,.009,.01,led,11);
  }
 }
 // Keep bumper trim and grille inside the simulation's .56 body length.
 for(let i=0;i<V.length;i+=12)V[i]*=.28/.283;
 return {vertices:new Float32Array(V),indices:new Uint32Array(I)};
}
