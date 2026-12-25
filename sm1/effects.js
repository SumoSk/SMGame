import {money,landAvailable,landPrice,landPlots,sheet,labels} from '../play/city-rules.js?v=r44.19';
import {coast} from '../play/phuket-coast.js?v=r44.19';
import {perspectiveProject,perspectiveUnproject,projectGround} from '../render/camera.js?v=r44.19';
const $=id=>document.getElementById(id);
export function createEffects(send,read,notify){const overlay=document.createElement('canvas');overlay.id='sm1-land-layer';$('world').after(overlay);const reduce=matchMedia('(prefers-reduced-motion: reduce)');let due=false,ack=0,selected=null,land=false,cityLevelCelebrationSignature='';const dissolving=new Map();
 function clearMood(){$('missionMoodFlights').replaceChildren();const el=$('missionFailureNotice');if(el)el.hidden=true;}
 function fly(batch,v,visible){const layer=$('missionMoodFlights'),collector=$('hudTrip');if(!collector||$('hudTop').hidden||document.hidden)return;for(const {x,y,amount,tourist,outcome,reason,f1} of batch){if(!visible&&!f1)continue;if(layer.childElementCount>=12)break;const q=v.perspective===false?{...projectGround(x,y,v.ox,v.oy,v.scale,v.tilt,v.yaw),depth:1}:perspectiveProject(x,y,0,v.w,v.h,v.ox,v.oy,v.scale,v.tilt,v.yaw);if(q.depth<=0||q.x<0||q.x>v.w||q.y<0||q.y>v.h)continue;const end=(!outcome?$('hudMoney'):collector).getBoundingClientRect(),dx=end.left+end.width/2-q.x,dy=end.top+end.height/2-q.y;const flight=document.createElement('span');flight.className='smcity-mood-flight'+(outcome?' is-failed':' is-success');flight.textContent=outcome?(reason||'การเดินทางหยุดชะงัก'):'+'+money(amount);flight.style.left=q.x+'px';flight.style.top=q.y+'px';for(const [key,val] of Object.entries({'dx':dx,'dy':dy,'dx28':dx*.28,'dy28':dy*.28,'dx87':dx*.87,'dy87':dy*.87}))flight.style.setProperty('--mood-'+key,val+'px');layer.append(flight);if(f1){
 flight.textContent='✦ +'+money(amount);
 Object.assign(flight.style,{color:'#ffe68a',fontWeight:'900',fontSize:'20px',textShadow:'0 0 8px #ffb800,0 2px 4px #402400',animation:'none'});
 flight.animate([{transform:'translate(-50%,-50%) scale(.55)',opacity:0},{transform:'translate(-50%,-95%) scale(1.22)',opacity:1,offset:.22},{transform:'translate(-50%,-180%) scale(1)',opacity:1,offset:.55},{transform:'translate('+dx+'px,'+dy+'px) scale(.35)',opacity:0}],{duration:1150,easing:'ease-in-out',fill:'forwards'});
 }window.SMCityLanguage?.refresh(flight);flight.addEventListener('animationend',()=>flight.remove(),{once:true});setTimeout(()=>flight.remove(),1300);}}
 function update(d,r){due=!!d.earned&&d.level>ack;if(r?.gift)notify('รับรางวัล · '+({money:'฿1,000,000',ai:'โควต้า AI',cars:'รถ F1'}[r.gift]||r.gift));if(r?.land){dissolving.set(r.land,performance.now());lastKey='';notify('ซื้อแปลง '+r.land+' แล้ว');}}
 function error(){}
 function choose(point){const id=sheet(point.x,point.y),d=read();if(!d||!landAvailable(id,d.opened))return notify('เลือกแปลงที่ยังไม่ได้ซื้อ');const price=landPrice(d.purchased);if(d.money<price)return notify('เงินไม่พอ · '+money(price));const msg='ซื้อที่ดินแปลง '+id+' · '+money(price)+'?';if(confirm(window.SMCityLanguage?.text(msg)??msg))send({op:'land',id,price});}
function showCityLevelCelebration(level,count=1){
 const pane=$('cityLevelCelebration');
 if(!pane)return;
 const signature=level+':'+count;
 if(!pane.hidden&&cityLevelCelebrationSignature===signature)return;
 cityLevelCelebrationSignature=signature;
 // A fixed, small particle set is created only on level change and removed
 // after the animation; never attached to the simulation or 3D renderer.
 const confetti=Array.from({length:40},(_,i)=>{
  const x=((i*47+13)%101),delay=((i*73)%830),duration=2500+(i%8)*185,tilt=((i*19)%150)-75;
  return '<i class="sm-level-confetti" style="--x:'+x+'%;--delay:'+delay+'ms;--duration:'+duration+'ms;--tilt:'+tilt+'deg;--tone:'+(i%5)+'"></i>';
 }).join('');
 pane.innerHTML='<div class="sm-level-celebration-halo" aria-hidden="true"></div>'+
 '<div class="sm-level-confetti-field" aria-hidden="true">'+confetti+'</div>'+
 '<div class="sm-level-celebration-card"><div class="sm-level-celebration-eyebrow">✦ SMCITY · พัฒนาเมือง ✦</div>'+
 '<div class="sm-level-celebration-rings" aria-hidden="true"><span class="sm-level-ring sm-level-ring-a"></span><span class="sm-level-ring sm-level-ring-b"></span><span class="sm-level-ring sm-level-ring-c"></span></div>'+
 '<div class="sm-level-celebration-crown" aria-hidden="true">👑</div>'+
 '<div class="sm-level-celebration-title">เลเวลอัป!</div>'+
 '<div class="sm-level-celebration-number">'+level+'</div>'+
 '<div class="sm-level-celebration-subtitle">เมืองของคุณเติบโตขึ้นอีกขั้น!</div>'+
 '<div class="sm-level-celebration-chest">🎁 ได้รับกล่องสุ่มรางวัล <strong>+'+count+'</strong> กล่อง</div>'+
 '<button type="button" class="sm-level-celebration-open">เปิดกล่องรางวัล ✨</button>'+
 '<button type="button" class="sm-level-celebration-later">ไว้เปิดภายหลัง</button>'+
 '</div>';
 pane.hidden=false;
 pane.querySelector?.('.sm-level-celebration-open')?.addEventListener('click',()=>{
  pane.hidden=true;due=false;send({op:'claim',remaining:read().gifts});
 });
 pane.querySelector?.('.sm-level-celebration-later')?.addEventListener('click',()=>{pane.hidden=true;due=false;send({op:'later'});});
}

 let lastKey='';
 const xs=coast.map(p=>Math.floor(p[0]/25)),ys=coast.map(p=>Math.floor(p[1]/25));
 const bounds={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
 function mode(active){land=active;overlay.hidden=false;lastKey='';}
 function paint(v,ratio,now=performance.now()){
  const d=read();if(!d?.opened)return;
  overlay.hidden=false;
  const {w,h,scale,tilt,yaw,ox,oy}=v,dpr=Math.min(1.25,ratio),motion=!reduce.matches;
  for(const [id,start] of dissolving)if(now-start>=650){dissolving.delete(id);lastKey='';}
  // Subtle energy shimmer on the separate canvas, at most 8 Hz while still.
  const key=[w,h,ox,oy,scale,tilt,yaw,v.perspective,dpr,d.purchased,d.opened.size,selected,motion?Math.floor(now/125):0].join('/');
  if(lastKey===key)return;lastKey=key;
  const width=Math.round(w*dpr),height=Math.round(h*dpr);
  if(overlay.width!==width||overlay.height!==height){overlay.width=width;overlay.height=height;}
  const c=overlay.getContext('2d');c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,w,h);
  const screen=(x,y)=>v.perspective===false?{...projectGround(x,y,ox,oy,scale,tilt,yaw),depth:1}:perspectiveProject(x,y,0,w,h,ox,oy,scale,tilt,yaw);
  // Clip sheets crossing the camera plane instead of dropping visible portions.
  const near=v.perspective===false?0:h/(2*Math.tan(35*Math.PI/360)*scale)*.08;
  function clipNear(vertices){
   const out=[];
   for(let k=0;k<vertices.length;k++){
    const a=vertices[k],b=vertices[(k+1)%vertices.length],da=screen(a.x,a.y).depth,db=screen(b.x,b.y).depth;
    if(da>=near)out.push(a);
    if((da>=near)!==(db>=near)){const t=(near-da)/(db-da);out.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});}
   }
   return out;
  }
  const corners=[[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>v.perspective===false?{x:(x-ox)/scale,y:(y-oy)/scale}:perspectiveUnproject(x,y,w,h,ox,oy,scale,tilt,yaw));
  const xs=corners.map(p=>Math.floor(p.x/25)),ys=corners.map(p=>Math.floor(p.y/25));
  const right=Math.min(bounds.right,Math.max(...xs)),bottom=Math.min(bounds.bottom,Math.max(...ys));
  const firstX=Math.max(bounds.left,Math.min(...xs)),firstY=Math.max(bounds.top,Math.min(...ys));
  const plots=landPlots(),phase=motion?now/1500:0;
  function outline(p){c.beginPath();c.moveTo(p[0].x,p[0].y);for(let k=1;k<p.length;k++)c.lineTo(p[k].x,p[k].y);c.closePath();}
  for(let i=firstX;i<=right;i++)for(let j=firstY;j<=bottom;j++){
   const id=i+':'+j,owned=d.opened.has(id),start=dissolving.get(id);
   if(!plots.has(id)||(owned&&start===undefined))continue;
   const x=i*25,y=j*25;
   const vertices=[{x,y},{x:x+25,y},{x:x+25,y:y+25},{x,y:y+25}];
   const intact=vertices.every(a=>screen(a.x,a.y).depth>=near);
   const p=(intact?vertices:clipNear(vertices)).map(a=>screen(a.x,a.y));
   if(p.length<3||p.some(a=>!Number.isFinite(a.x)||!Number.isFinite(a.y)))continue;
   if(p.every(a=>a.x<0)||p.every(a=>a.x>w)||p.every(a=>a.y<0)||p.every(a=>a.y>h))continue;
   const fade=start===undefined?1:Math.max(0,1-(now-start)/650),active=id===selected;
   c.save();c.globalAlpha=fade;
   outline(p);
   // A nearly clear, neutral silver-gray glass membrane. Broad soft light only:
   // no floating labels, icons, internal grid or corner marks.
   const low=Math.max(0,Math.min(...p.map(v=>v.y))),high=Math.min(h,Math.max(...p.map(v=>v.y)));
   if(high-low>8){
    const t=.5+.24*Math.sin(phase+i*.19+j*.16);
    const g=c.createLinearGradient(0,low,0,high);
    g.addColorStop(0,'rgba(170,170,170,.085)');
    g.addColorStop(Math.max(.01,t-.25),'rgba(170,170,170,.10)');
    g.addColorStop(t,active?'rgba(230,230,230,.23)':'rgba(230,230,230,.17)');
    g.addColorStop(Math.min(.99,t+.25),'rgba(170,170,170,.10)');
    g.addColorStop(1,'rgba(170,170,170,.085)');
    c.fillStyle=g;
   }else c.fillStyle='rgba(170,170,170,.10)';
   c.fill();
   c.lineJoin='round';
   c.lineWidth=active?2:1.5;c.strokeStyle=active?'rgba(244,244,244,.98)':'rgba(198,198,198,.82)';c.stroke();
   c.restore();
  }
 }

 return {fly,clearMood,update,choose,mode,paint,error,locked(point){const d=read();return !!d?.opened&&landAvailable(sheet(point.x,point.y),d.opened)},get open(){return !$('cityLevelCelebration').hidden},get due(){return due},celebrate(){ack=read().level;showCityLevelCelebration(read().level,read().earned);}};
}
