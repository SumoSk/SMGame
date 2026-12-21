// Local coordinates use the city mesh's ground plane and Z-up axis.
export const COASTAL=[
 ['tide','น้ำพุลากูน','Lagoon fountain','⛲'],
 ['orbit','ประติมากรรมวงแสง','Halo sculpture','🪐'],
 ['canopy','ศาลาโซลาร์','Solar pavilion','☀️'],
 ['terrace','สวนม้านั่ง','Garden seat','🌿'],
 ['beacon','โคมไฟริมทาง','Path lantern','💡'],
 ['sorting','จุดแยกขยะ','Sorting station','♻️']
].map(([key,name,en,icon])=>({key:'coast_'+key,name,en,icon}));

export function coastalMesh(m,key,detail){
 const ivory=0xf3ede1,metal=0x294850,wood=0xc28756,teal=0x38dfce,gold=0xffc76a;
 const box=(...a)=>m.box(...a);
 // Rings can stand upright or lie flat. Each segment has an outer skin
 // and a cap, plus the inner edge when viewed up close.
 function ring(x,y,z,r,t,h,col,vertical=false,lit=false){
  const count=detail?24:10,mat=lit?11:0;
  const xyz=(u,v,w)=>vertical?[x+u,y+w,z+v]:[x+u,y+v,z+w];
  const normal=(u,v,w)=>vertical?[u,w,v]:[u,v,w];
  for(let i=0;i<count;i++){
   const a=i*2*Math.PI/count,b=(i+1)*2*Math.PI/count,mid=(a+b)/2;
   const pt=(angle,R,H)=>xyz(Math.cos(angle)*R,Math.sin(angle)*R,H);
   const shell=(R,sign)=>m.quad(pt(a,R,0),pt(b,R,0),pt(b,R,h),pt(a,R,h),normal(sign*Math.cos(mid),sign*Math.sin(mid),0),col,mat);
   shell(r,1);
   if(detail&&r>t)shell(r-t,-1);
   for(const H of vertical?[0,h]:[h])m.quad(pt(a,r,H),pt(b,r,H),pt(b,r-t,H),pt(a,r-t,H),normal(0,0,H?1:-1),col,mat);
  }
 }
 function bench(x,y){
  for(const side of [-1,1])box(x+side*.37,y,.03,.08,.31,.19,metal);
  box(x,y,.22,1.08,.34,.06,wood);
  if(detail)for(const v of [-.07,.07])box(x,y+v,.28,1.02,.012,.006,metal);
 }
 if(key==='coast_tide'){
  ring(0,0,.01,1.02,1.02,.09,metal);
  ring(0,0,.1,.98,.13,.14,ivory);
  ring(0,0,.1,.85,.85,.08,0x228eb2);
  ring(0,0,.18,.32,.32,.13,teal,false,true);
  ring(0,0,.31,.07,.07,.58,0xa9f6ff,false,true);
  if(detail)for(let j=0;j<8;j++){
   const c=Math.cos(j*Math.PI/4),s=Math.sin(j*Math.PI/4);
   for(let i=0;i<9;i++){
    const q=i/8,r=.12+q*.61;
    box(c*r,s*r,.18+.49*(1-q*q),.037,.037,.062,0x9aedff,11);
   }
  }
  m.light(0,0,1.8,1,.8);
 }else if(key==='coast_orbit'){
  box(0,0,.01,1.58,.9,.19,metal);
  box(0,0,.2,1.44,.78,.05,ivory);
  ring(0,-.09,1.09,.91,.11,.18,ivory,true);
  ring(0,-.1,1.09,.8,.036,.2,teal,true,true);
  ring(.16,-.13,1.02,.37,.37,.26,gold,true,true);
  m.light(0,0,2,1,.82);
 }else if(key==='coast_canopy'){
  box(0,0,.01,2.26,1.48,.065,ivory);
  for(const x of [-.86,.86])box(x,-.25,.07,.083,.16,1.37,metal);
  bench(0,-.27);
  box(0,0,1.41,2.36,1.57,.09,ivory);
  box(0,0,1.5,2.29,1.5,.034,0x21456c);
  if(detail){
   for(let i=-3;i<=3;i++)box(i*.29,0,1.535,.015,1.5,.01,0x84abc3);
   for(let i=-1;i<=1;i++)box(0,i*.38,1.535,2.29,.013,.01,0x84abc3);
  }
  box(0,.68,1.373,2.2,.054,.035,gold,11);m.light(0,.45,1.6,0,.62);
 }else if(key==='coast_terrace'){
  box(0,-.15,.02,1.92,.61,.34,ivory);bench(0,.32);
  for(let i=-3;i<=3;i++){
   const x=i*.245,h=.25+.16*Math.cos(i*2);
   box(x,-.15,.36,.24,.48,h,i%2?0x48895d:0x81ac56);
   if(detail)box(x,-.12,.36+h,.096,.12,.073,i%2?0xff8272:gold);
  }
 }else if(key==='coast_beacon'){
  box(0,0,.01,.3,.3,.13,metal);box(0,0,.14,.11,.11,1.24,metal);
  box(0,0,1.38,.21,.21,.38,gold,11);box(0,0,1.76,.32,.32,.055,ivory);
  if(detail)box(0,0,.25,.127,.127,.08,teal,11);
  m.light(0,0,1.82,0,.85);
 }else if(key==='coast_sorting'){
  box(0,0,.01,1.39,.59,.07,metal);
  for(const [i,col] of [0x2fa798,0x418ad4,0xe6a633].entries()){
   const x=(i-1)*.434;
   box(x,0,.08,.4,.46,.58,ivory);box(x,0,.66,.41,.48,.12,col);
   box(x,0,.781,.28,.14,.009,metal);
   if(detail)box(x,.234,.34,.21,.01,.16,col);
  }
 }
}
