// Isolated creator-only road geometry laboratory. No city or cloud save imports.
import {creatorAllowed} from './creator.js?v=r37.1';
import {createRoadNetwork,addNode,addEdge,rebuildNetwork} from '../core/road-network.js';
import {evalCurve} from '../core/math-curves.js?v=gw4ghost';
const sessionKey='smcity2.session.v1';
const same=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.0001;
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
const at=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const clamp=t=>Math.max(0,Math.min(1,t));
export function buildLabNetwork(strokes){
 const segments=strokes.flatMap(s=>s.points.slice(1).map((b,i)=>({a:s.points[i],b,type:s.type,ts:[0,1]})));
 for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){
  const a=segments[i],b=segments[j],u=sub(a.b,a.a),v=sub(b.b,b.a),w=sub(b.a,a.a),d=cross(u,v);
  if(Math.abs(d)<1e-8){
   if(Math.abs(cross(w,u))>1e-7)continue;
   const param=(p,s)=>{const v=sub(s.b,s.a),q=sub(p,s.a);return (q.x*v.x+q.y*v.y)/(v.x*v.x+v.y*v.y);};
   const t0=param(b.a,a),t1=param(b.b,a);
   if(Math.min(1,Math.max(t0,t1))-Math.max(0,Math.min(t0,t1))>1e-6)throw Error('ถนนซ้อนทับกัน');
   continue;
  }
  const t=cross(w,v)/d,k=cross(w,u)/d;
  if(t>=-1e-7&&t<=1+1e-7&&k>=-1e-7&&k<=1+1e-7){a.ts.push(clamp(t));b.ts.push(clamp(k));}
 }
 const net=createRoadNetwork(),nodes=[];
 function node(p){let n=nodes.find(n=>same(n,p));if(!n){n=addNode(net,p.x,p.y);nodes.push(n);}return n;}
 for(const s of segments){
  const ts=s.ts.sort((a,b)=>a-b).filter((t,i,arr)=>i===0||t-arr[i-1]>1e-7);
  for(let i=1;i<ts.length;i++){
   const a=at(s.a,s.b,ts[i-1]),b=at(s.a,s.b,ts[i]);
   if(length(a,b)<.5)throw Error('จุดเชื่อมอยู่ใกล้กันเกินไป');
   if(!addEdge(net,node(a).id,node(b).id,s.type))throw Error('สร้างถนนไม่ได้');
  }
 }
 return rebuildNetwork(net);
}
export async function openRoadLab(user,token){
 if(!await creatorAllowed(user,token))throw Error('เฉพาะบัญชีผู้สร้างที่ได้รับอนุญาต');
 if(localStorage.getItem(sessionKey)!==token)throw Error('บัญชีเปลี่ยนแล้ว');
 if(document.getElementById('smcityRoadLab'))return;
 const d=document.createElement('dialog');d.id='smcityRoadLab';d.dataset.noLocalize='';
 d.style.cssText='width:min(1100px,96vw);max-height:94dvh;overflow:auto;background:#171b22;color:#f1f5f9;border:1px solid #64748b;border-radius:14px;padding:14px;box-sizing:border-box';
 d.innerHTML='<style>#smcityRoadLab::backdrop{background:#000b}#smcityRoadLab button,#smcityRoadLab select{font:inherit;color:inherit;background:#303946;border:1px solid #64748b;border-radius:7px;padding:8px}#smcityRoadLab .tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}#smcityRoadLab canvas{display:block;width:100%;height:auto;max-height:58dvh;object-fit:contain;background:#172a26;touch-action:none;margin:10px 0}#smcityRoadLab p{margin:8px 0;font-size:13px}</style><div class="tools"><strong style="flex:1">SM CITY · ห้องทดลองถนน</strong><button data-close>ปิด ✕</button></div><p>แผนที่ทดลองแยกจากเมืองจริง · แตะจุดเริ่มและปลายทาง (โค้ง: เพิ่มจุดควบคุมตรงกลาง)</p><div class="tools"><select data-type aria-label="ขนาดถนน"><option value="small">2 เลน</option><option value="medium" selected>4 เลน</option><option value="large">8 เลน</option><option value="oneway">ทางเดียว</option></select><select data-shape aria-label="รูปแบบถนน"><option value="straight">ตรง / เฉียง</option><option value="curve">โค้ง (ประมาณด้วยช่วงสั้น)</option></select><label><input type="checkbox" data-lanes checked> เส้นเลน / ทิศทาง</label><button data-demo>ตัวอย่างสี่แยก</button><button data-undo>ย้อนกลับ</button><button data-clear>ล้าง</button></div><canvas width="960" height="540" aria-label="แผนที่ทดลองถนน"></canvas><p data-status role="status"></p><p>สีฟ้า = เลนถนน · สีทอง = เส้นเชื่อมในแยก · จุดวิ่ง = ตัวอย่างทิศทางบนเลน ไม่ใช่การจำลองรถจริง</p>';
 document.body.append(d);
 const $=s=>d.querySelector(s),c=$('canvas'),ctx=c.getContext('2d'),scale=12;
 let strokes=[],pending=[],net=buildLabNetwork([]),frame=0,closed=false,cache=new WeakMap(),lastDraw=0;
 const status=t=>$('[data-status]').textContent=t;
 const summary=()=>status('ถนน '+net.edges.size+' ช่วง · จุดเชื่อม '+net.nodes.size+' · เลน '+net.lanes.length+' · แยก '+net.junctions.length);
 const xy=p=>({x:p.x*scale,y:p.y*scale});
 function line(points,color,width){if(points.length<2)return;ctx.beginPath();points.forEach((p,i)=>{const q=xy(p);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
 function sample(curve){if(!cache.has(curve))cache.set(curve,Array.from({length:25},(_,i)=>evalCurve(curve,curve.length*i/24,{x:0,y:0,dx:1,dy:0})));return cache.get(curve);}
 function draw(t){
  if(closed)return;
  if(t-lastDraw<50){frame=requestAnimationFrame(draw);return;}lastDraw=t;
  ctx.fillStyle='#172a26';ctx.fillRect(0,0,c.width,c.height);
  ctx.strokeStyle='#29433a';ctx.lineWidth=1;ctx.beginPath();for(let x=0;x<c.width;x+=scale){ctx.moveTo(x,0);ctx.lineTo(x,c.height);}for(let y=0;y<c.height;y+=scale){ctx.moveTo(0,y);ctx.lineTo(c.width,y);}ctx.stroke();
  for(const e of net.edges.values()){const spec=net.roadSpecs[e.roadType],w=(spec.medianWidth+spec.laneWidth*spec.lanesPerSide*(spec.oneWay?1:2))*scale;line(sample(e.centerCurve),'#69717a',w+2);line(sample(e.centerCurve),'#353b42',w);}
  if($('[data-lanes]').checked)for(const l of net.lanes){
   const col=l.kind===0?'#69d7ef':'#f7bf68';line(sample(l.curve),col,1);
   if(l.curve.length<1e-6)continue;const p=evalCurve(l.curve,(t*.001*2+l.id*.23)%l.curve.length,{x:0,y:0,dx:1,dy:0}),q=xy(p);ctx.fillStyle=col;ctx.beginPath();ctx.arc(q.x,q.y,2,0,Math.PI*2);ctx.fill();
  }
  for(const n of net.nodes.values()){const q=xy(n);ctx.fillStyle=n.edgeIds.size>=3?'#ffb56a':'#b6c4c1';ctx.beginPath();ctx.arc(q.x,q.y,3,0,Math.PI*2);ctx.fill();}
  line(pending,'#fff',2);for(const p of pending){const q=xy(p);ctx.fillStyle='#fff';ctx.fillRect(q.x-3,q.y-3,6,6);}
  frame=requestAnimationFrame(draw);
 }
 function replace(next){try{const result=buildLabNetwork(next);strokes=next;net=result;cache=new WeakMap();pending=[];summary();}catch(e){pending=[];status(e.message);}}
 c.addEventListener('pointerup',e=>{
  if(strokes.length>=40){status('จำกัด 40 เส้นต่อการทดลอง');return;}
  const r=c.getBoundingClientRect(),ratio=Math.min(r.width/c.width,r.height/c.height),x=(e.clientX-r.left-(r.width-c.width*ratio)/2)/ratio/scale,y=(e.clientY-r.top-(r.height-c.height*ratio)/2)/ratio/scale;
  if(x<0||y<0||x>80||y>45)return;
  let p={x:Math.round(x),y:Math.round(y)};
  for(const n of net.nodes.values())if(length(n,p)<.6){p={x:n.x,y:n.y};break;}
  if(pending.some(q=>same(p,q)))return;
  pending.push(p);const curved=$('[data-shape]').value==='curve';
  if(pending.length<(curved?3:2)){status(curved&&pending.length===1?'เลือกจุดควบคุมโค้ง':'เลือกปลายทาง');return;}
  let points=pending.slice();
  if(curved){const [a,b,c]=points;points=Array.from({length:9},(_,i)=>{const t=i/8;return at(at(a,b,t),at(b,c,t),t);});}
  replace([...strokes,{type:$('[data-type]').value,points}]);
 });
 $('[data-shape]').onchange=()=>{pending=[];summary();};
 $('[data-undo]').onclick=()=>{if(pending.length){pending.pop();summary();}else replace(strokes.slice(0,-1));};
 $('[data-clear]').onclick=()=>replace([]);
 $('[data-demo]').onclick=()=>replace([{type:'large',points:[{x:8,y:22},{x:72,y:22}]},{type:'medium',points:[{x:40,y:5},{x:40,y:40}]}]);
 $('[data-close]').onclick=()=>d.close();
 const check=()=>{if(localStorage.getItem(sessionKey)!==token)d.close();};
 window.addEventListener('storage',check);
 d.addEventListener('close',()=>{closed=true;cancelAnimationFrame(frame);window.removeEventListener('storage',check);d.remove();},{once:true});
 d.showModal();summary();frame=requestAnimationFrame(draw);
}
