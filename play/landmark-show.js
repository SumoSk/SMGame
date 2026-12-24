// Immutable particle seeds. All displacement and fading run on the GPU.
export function landmarkShow(m,key,lod){
 const dot=(mode,p,aux,col)=>m.quad(p,p,p,p,aux,col,mode);
 const fine=lod>=2,steps=fine?32:16,tau=Math.PI*2;
 if(key==='home_mahanakhon'){
  const colors=[0xffba48,0x4adeff,0xff5479,0xb881ff,0x45ffbb];
  const count=fine?68:32;
  for(let b=0;b<5;b++){
   const p=[1.1*Math.cos(b*2.4),-.42+1.06*Math.sin(b*2.4),15.65];
   for(let k=0;k<10;k++)dot(19,p,[b,k/10,0],0xffdc91);
   for(let i=0;i<count;i++)for(let k=0;k<(fine?4:2);k++)
    dot(15,p,[b,(i+.5)/count,k],i%7?colors[b]:0xfff4c8);
  }
 }else if(key==='power_large'){
  // Two nested arcs between the cooling towers, with luminous corona.
  for(let arc=0;arc<3;arc++)for(let i=0;i<steps;i++)for(const width of [1,4])
   dot(16,[0,2.33,4.48],[i/steps,1/steps,arc+width*.1],width===1?0xe2fcff:arc===1?0xad71ff:0x268aff);
  for(const x of [-3.14,3.14])for(let i=0;i<steps;i++)
   dot(20,[x,2.33,4.46],[i/steps,0,0],i%3?0x50baff:0xffcd6c);
 }else if(key==='water_large'){
  for(const x of [-3.16,3.16])for(let j=0;j<8;j++)for(let i=0;i<steps;i++)
   dot(17,[x,2.49,1.28],[tau*j/8,i/steps,j%2],i%4?0x34ccff:0xe2ffff);
  for(const x of [-3.27,3.27])for(let j=0;j<4;j++)for(let i=0;i<steps/2;i++)
   dot(17,[x,-1.53,1.28],[tau*j/4,i*2/steps,2],0x70faff);
 }else if(key==='waste_large'){
  // Three chasing streams of recovered material above the sorting hall.
  for(let j=0;j<3;j++)for(let i=0;i<steps;i++)
   dot(18,[-1.1,2.59,2.94],[tau*j/3,i/steps,0],[0x42ffc2,0xc5ff4f,0xffbe57][j]);
  for(let j=0;j<2;j++)for(let i=0;i<steps;i++)
   dot(20,[3.31,2.49+(j?1.02:-1.02),3.37],[i/steps,1,0],i%4?0x66ffac:0xffde70);
 }
}
