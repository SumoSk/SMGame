// R36. Paint small architectural finishes once, with a gutter for mip filtering.
// Each tile fills a single quad. Repetitions are set by the model, in lot space.
export const finish=Object.freeze({
 boutique:32,dining:33,bottles:34,office:35,
 fan:36,solar:37,skylight:38,timber:39,
 hazard:40,menu:41,table:42,poster:43,
 speaker:44,neon:45,steel:46,door:47
});
export function finishAtlas(){
 const c=document.createElement('canvas'),n=192;
 c.width=c.height=4*n;
 const g=c.getContext('2d');
 const rect=(x,y,w,h,col)=>{g.fillStyle=col;g.fillRect(x,y,w,h)};
 const disk=(x,y,r,col)=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()};
 const line=(x,y,X,Y,col,a=1)=>{
  g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.lineWidth=a;g.strokeStyle=col;g.stroke();
 };
 function grad(top,bottom){
  const l=g.createLinearGradient(0,0,0,180);l.addColorStop(0,top);l.addColorStop(1,bottom);
  rect(-6,-6,n,n,l);
 }
 const label=(t,x,y,h,col)=>{
  g.font='bold '+h+'px sans-serif';g.textAlign='center';g.fillStyle=col;g.fillText(t,x,y,162);
 };
 function tile(id,draw){
  const i=id-32;g.save();g.translate(i%4*n+6,Math.floor(i/4)*n+6);
  g.beginPath();g.rect(-6,-6,n,n);g.clip();draw();g.restore();
 }
 const gold='#edbc7d',cream='#ffedcb',brass='#b58247',dark='#152330',rim='#62747c';
 function lamp(x,y,col){
  line(x,0,x,y,dark,2);disk(x,y,5,col);
  const q=g.createRadialGradient(x,y,0,x,y,27);q.addColorStop(0,'#ffc05ca0');q.addColorStop(1,'#ffb06000');
  disk(x,y,27,q);disk(x,y,3,'#fffcea');
 }
 // Warm interiors sit behind shader-drawn glass and exterior reflections.
 for(const id of [finish.boutique,finish.dining,finish.bottles,finish.office,finish.door])tile(id,()=>{
  const bar=id===finish.bottles,shop=id===finish.boutique,office=id===finish.office;
  grad(bar?'#1e1836':office?'#354755':'#594439',bar?'#544164':office?'#729299':'#b08a63');
  rect(0,0,180,20,'#1b242a');
  for(let x=0;x<180;x+=18)line(x,0,x*.7+27,26,'#95765a',2);
  if(bar){
   for(let j=0;j<3;j++){
    const y=54+30*j;
    rect(4,y,172,4,brass);rect(4,y+4,172,2,'#ffcb89');
    for(let i=0;i<14;i++){
     const x=9+12*i,h=8+(i*7+j*3)%10;
     rect(x-2,y-h-5,4,7,gold);
     rect(x-4,y-h,8,h,['#ab6a34','#487560','#a43552','#5991a1'][(j+i)%4]);rect(x-4,y-h*.68,8,4,cream);
    }
   }
   rect(0,126,180,55,'#362237');rect(0,126,180,5,'#e09c55');
  }else if(shop){
   for(let j=0;j<3;j++){
    const x=10+j*56;
    rect(x,36,48,96,'#382e29');rect(x+2,39,44,89,['#b8765a','#977a54','#477179'][j]);
    rect(x+2,39,44,4,cream);
    for(let k=0;k<3;k++){
     const y=63+k*28;
     rect(x+2,y,44,3,gold);
     for(let i=0;i<3;i++)rect(x+6+i*12,y-10-(i+j)%3*3,9,11+(i+j)%3*3,[dark,cream,'#bc6551'][(k+i+j)%3]);
    }
   }
   for(const x of [61,121]){
    rect(x-17,139,34,18,'#e8d8be');disk(x,77,8,cream);
    line(x,90,x,132,x===61?dark:'#ae5544',21);
    line(x-11,91,x+11,91,x===61?dark:'#ae5544',9);
   }
  }else if(office){
   for(let y=32;y<91;y+=7)rect(7,y,166,3,'#b8c7bd');
   for(const x of [49,126]){
    rect(x-24,87,48,33,dark);rect(x-2,118,4,12,dark);rect(x-39,130,78,7,'#cab294');
   }
  }else{
   for(let x=9;x<180;x+=9)rect(x,24,3,102,'#6a4932');
   for(const x of [42,139]){
    rect(x-27,103,54,30,'#633b2c');rect(x-31,116,62,6,gold);
    rect(x-3,122,6,33,dark);rect(x-12,152,24,3,dark);
    rect(x-6,108,12,8,cream);
    disk(x,101,8,'#5e7737');
   }
  }
  for(const x of [30,90,150])lamp(x,office?24:shop?29:bar?26:48,cream);
  rect(0,159,180,21,'#121e23a8');
  for(const x of [0,90,180])line(x,0,x,180,'#1a252a',5);
  if(id===finish.door){rect(0,0,180,180,'#0b293d7c');rect(0,103,180,4,'#e6e8d88e')}
 });
 tile(finish.fan,()=>{
  grad('#bbc2be','#7a8989');
  for(const r of [83,78,74])disk(90,90,r,r===78?'#859496':'#26343b');
  for(let i=0;i<9;i++){
   g.save();g.translate(90,90);g.rotate(i*Math.PI*2/9);
   g.beginPath();g.ellipse(35,-14,36,11,-.36,0,Math.PI*2);g.fillStyle='#647478';g.fill();g.restore();
  }
  for(let r=18;r<74;r+=9){g.strokeStyle='#222e33';g.lineWidth=3;g.beginPath();g.arc(90,90,r,0,Math.PI*2);g.stroke()}
  for(let i=0;i<4;i++){let a=i*Math.PI/4;line(90+Math.cos(a)*75,90+Math.sin(a)*75,90-Math.cos(a)*75,90-Math.sin(a)*75,dark,3)}
  disk(90,90,13,'#abb3ae');
 });
 for(const id of [finish.solar,finish.skylight])tile(id,()=>{
  const sun=id===finish.solar;
  grad(sun?'#143355':'#28697b',sun?'#38587b':'#9dc9ca');
  for(let i=0;i<=180;i+=sun?15:45)rect(i,0,1,180,sun?'#a6bbcd88':'#254b5c');
  for(let i=0;i<=180;i+=sun?30:45)rect(0,i,180,1,'#d6e2d6af');
  for(let i=0;i<=180;i+=90)rect(i-1.5,0,3,180,'#e3ebe2');
  for(const y of [0,180])rect(0,y-3,180,6,'#d1dcd9');
  line(35,190,107,-10,'#dceffc26',32);line(74,190,146,-10,'#dceffc1c',7);
 });
 function planks(){
  grad('#975432','#be8350');
  for(let i=0;i<180;i+=22.5){
   rect(0,i,180,2,'#693f29');
   for(let j=3;j<22;j+=3)line(0,i+j,180,i+j+Math.sin(i+j)*2,'#5f2d173d');
   for(const x of [7,173])disk(x,i+11,1,'#5c3a21');
  }
 }
 tile(finish.timber,planks);
 tile(finish.table,()=>{
  planks();
  for(const x of [38,142]){
   rect(x-29,46,58,88,'#2e615b');disk(x,90,23,cream);disk(x,90,17,'#ceceba');
   disk(x,90,14,'#fbfaf0');disk(x,90,9,'#d78846');disk(x-7,94,5,'#4f8e36');
   disk(x,57,7,'#fff3d8');disk(x,57,5,'#915239');
  }
 });
 tile(finish.hazard,()=>{
  grad('#ffbf3d','#ed9929');
  for(let i=-180;i<370;i+=40)line(i,0,i-40,180,'#242528',21);
 });
 tile(finish.menu,()=>{
  grad('#ac7140','#744827');rect(8,9,164,163,'#143633');
  label('MENU',90,42,29,cream);rect(21,53,138,2,brass);
  for(let i=0;i<5;i++){rect(22,69+19*i,68+i*8,4,cream);rect(137,69+19*i,17,4,gold)}
 });
 tile(finish.poster,()=>{
  grad('#005f6a','#203d50');disk(120,44,49,'#eab464');disk(48,98,57,'#ab5943');
  for(let x=14;x<80;x+=8)line(x,0,x,90,'#eec185',2);
  label('GALLERIA',90,150,25,cream);
 });
 tile(finish.speaker,()=>{
  grad('#252436','#11151e');
  for(const [y,r] of [[49,33],[125,47]]){
   disk(90,y,r,'#535261');disk(90,y,r-3,'#111019');disk(90,y,r-7,'#3d3c47');disk(90,y,r*.36,'#12141b');
  }
 });
 tile(finish.neon,()=>{
  grad('#18122b','#302044');
  for(let i=0;i<5;i++){
   g.shadowBlur=10;g.shadowColor=i%2?'#fa51da':'#4dccfa';
   line(15+i*33,116,44+i*33,56,i%2?'#ee8dfc':'#8becff',8);
  }
 });
 tile(finish.steel,()=>{
  grad('#829398','#a8b2b2');
  for(let y=0;y<180;y+=12){rect(0,y,180,3,'#45545a');rect(0,y+3,180,1,cream)}
  for(const x of [0,175])rect(x,0,5,180,rim);
 });
 return c;
}
