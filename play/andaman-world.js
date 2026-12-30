import {visitGroveSites} from './urban-trees.js?v=r44.47-trees';
import {landmarkShow} from './landmark-show.js?v=r44.30';
import {parkingMedian} from '../render/parking-lot.js?v=r44.19';
import {venues,drawVenue} from './city-venues.js?v=r44.19';
import {isHighStreet} from './high-street.js?v=r44.19';
import {isResidence} from './residences.js?v=r44.19';
import {isFestival} from './festival.js?v=r44.19';
import {appendDecoration,cellKey,visibleDecorations} from '../sm1/decoration.js?v=r44.22';
// SM CITY II · world-space scenery. All coordinates remain in simulation units.
import {CATALOG} from '../core/catalog.js?v=r44.19';
import {halfRoad,gates} from '../core/plots.js?v=r44.19';
import {laneMarkOffsets,junctionArt} from '../render/road-art.js?v=r44.44-joins';
import {buildArcTable,evalCurve,projectPointOnCurve} from '../core/math-curves.js?v=r44.19';
import {coast} from './phuket-coast.js?v=r44.19';

const TAU=Math.PI*2,cos=Math.cos,sin=Math.sin;
const seedAt=(x,y)=>Math.imul(x,374761393)^Math.imul(y,668265263);
export function random(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}
function surface(w,h=w){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 return canvas.getContext('2d');
}
// Cutout crowns have a sunlit upper canopy, shaded branches and open edges.
export function leaves(){
 const c=surface(512),r=random(417);
 c.translate(256,270);c.lineCap='round';
 function twig(x,y,d,a,h){
   const X=x+cos(a)*d,Y=y+sin(a)*d;
   c.lineWidth=h*h*.55;c.strokeStyle='#594436';c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
   if(h>1)for(let j=-1;j<=1;j++)twig(X,Y,d*(.49+r()*.28),a+j*.69+(r()-.5)*.67,h-1);
   if(h<3){
     const intensity=81-Y*.29+88*r();
     for(let j=0;j<27;j++){
       const b=r()*TAU,l=Math.pow(r(),.7)*33,e=2+r()*4,shade=Math.min(255,Math.floor(intensity+75*r()-l*.8-30*sin(b)));
       c.fillStyle='rgb('+shade+','+shade+','+shade+')';
       c.beginPath();c.ellipse(X+cos(b)*l,Y+sin(b)*l,e,e*.48,b+r(),0,TAU);c.fill();
     }
   }
 }
 // Inner leaves fill the spaces between the branch tips at steep camera angles.
 for(let i=0;i<370;i++){
   const a=r()*TAU,b=r()**.62*128,v=95+Math.floor(111*r()-sin(a)*b*.29);
   c.fillStyle='rgb('+v+','+v+','+v+')';
   c.beginPath();c.ellipse(cos(a)*b,sin(a)*b,13+r()*10,9,a,0,TAU);c.fill();
 }
 for(let j=0;j<11;j++)twig(0,0,56+r()*26,j*TAU/11,4);
 return c.canvas;
}
const shore=new Path2D();
for(const [i,p] of coast.entries())i?shore.lineTo(...p):shore.moveTo(...p);
shore.closePath();shore.moveTo(159,-18);
for(const p of [[164,-13,173,-10,178,-7],[186,-5,189,2,196,1],[210,0,211,-10,225,-12],[238,-21,215,-39,199,-40],[183,-42,166,-30,159,-18]])shore.bezierCurveTo(...p);
shore.closePath();
const detector=surface(1);
export const land=(x,y)=>detector.isPointInPath(shore,x,y);
export function coastline(x,y,size){
 const res=1024,c=surface(res),k=res/size;
 c.setTransform(k,0,0,k,res/2-x*k,res/2-y*k);c.lineJoin='round';
 c.fillStyle='#000';c.fillRect(x-size/2,y-size/2,size,size);
 for(let i=40;i>=1;i--){
   const v=Math.round(210-5.1*i);
   c.lineWidth=2*i*.29;c.strokeStyle='rgb('+v+','+v+','+v+')';c.stroke(shore);
 }
 c.fillStyle='#fff';c.fill(shore);return c.canvas;
}
const colors=new Map();
function rgb(c){
 if(typeof c!=='number')return c;
 if(!colors.has(c))colors.set(c,[(c>>16)/255,((c>>8)&255)/255,(c&255)/255]);
 return colors.get(c);
}
// Indexed mesh with palette, material id and local coordinates.
class Mesh {
 constructor(){this.v=new Float32Array(12*8192);this.i=new Uint32Array(12288);this.lights=[];this.n=this.m=0;this.at(0,0)}
 at(x,y,a=0){this.x=x;this.y=y;this.c=cos(a);this.s=sin(a)}
 light(u,v,r,tone=0,power=.72){
   this.lights.push(this.x+u*this.c-v*this.s,this.y+u*this.s+v*this.c,r,tone,power);
 }
 quad(A,B,C,D,N,col,mat=0,w=1,h=1){
   const c=this.c,s=this.s,k=this.n/12,t=rgb(col);
   // Architectural finish atlas tiles cover one face, unlike repeating wall textures.
   if(mat>=32&&mat<=47){w=1;h=1;}
   if(this.n+48>this.v.length){const b=new Float32Array(this.v.length*2);b.set(this.v);this.v=b}
   if(this.m+6>this.i.length){const b=new Uint32Array(this.i.length*2);b.set(this.i);this.i=b}
   const v=this.v,ix=this.i;
   let n=this.n;
   for(let j=0;j<4;j++){
     const p=j===0?A:j===1?B:j===2?C:D;
     v[n++]=this.x+p[0]*c-p[1]*s;v[n++]=this.y+p[1]*c+p[0]*s;v[n++]=p[2];
     v[n++]=N[0]*c-N[1]*s;v[n++]=N[1]*c+N[0]*s;v[n++]=N[2];
     v[n++]=t[0];v[n++]=t[1];v[n++]=t[2];v[n++]=mat;v[n++]=j===1||j===2?w:0;v[n++]=j<2?0:h;
   }
   this.n=n;ix[this.m++]=k;ix[this.m++]=k+1;ix[this.m++]=k+2;ix[this.m++]=k;ix[this.m++]=k+2;ix[this.m++]=k+3;
 }
 flat(x,y,z,w,d,col,mat=0){
   this.quad([x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z],[0,0,1],col,mat,w,d);
 }
 box(x,y,z,w,d,h,col,mat=0,top=col){
   const a=x-w/2,b=x+w/2,l=y-d/2,r=y+d/2,t=z+h;
   this.flat(x,y,t,w,d,top,mat===7||mat===11?mat:0);
   for(const s of [-1,1]){
     const u=s<0?a:b,v=s<0?l:r;
     this.quad([a,v,z],[b,v,z],[b,v,t],[a,v,t],[0,s,0],col,mat,w,h);
     this.quad([u,l,z],[u,r,z],[u,r,t],[u,l,t],[s,0,0],col,mat,d,h);
   }
 }
 end(){return {vertices:this.v.subarray(0,this.n),indices:this.i.subarray(0,this.m)}}
}
function tree(m,x,y,z,s,r,detail=1){
 const color=[0x699439,0x447936,0x749e35,0x377842,0x9cb84c,0x5c8b32,0x568634][Math.floor(r()*7)];
 const phase=r()*TAU;
 if(detail>0)m.box(x,y,z,.058*s,.06*s,s*.83,0x735b40);
 const count=detail>0?6:3;
 for(let j=0;j<count;j++){
   const a=phase+j*2.31,b=j<2?0:s*.262,w=s*(j<2?.658:.447),u=x+cos(a)*b,v=y+sin(a)*b;
   const dx=cos(a),dy=sin(a),X=dx*w,Y=dy*w,h=z+s*(j===0?1.06:.895),q=w*(j===1?.49:.54),H=j===1?.66*w:.80*w;
   m.quad([u-X+q*dy,v-Y-q*dx,h+H],[u+X+q*dy,v+Y-q*dx,h+H],
     [u+X-q*dy,v+Y+q*dx,h-H],[u-X-q*dy,v-Y+q*dx,h-H],[dx,dy,0],color,1);
 }
}
function palm(m,x,y,z,s,r){
 m.box(x,y,z,.069*s,.069*s,1.8*s,0x867358);
 const h=z+s*1.8,phase=r()*TAU;
 for(let j=0;j<12;j++){
   const a=phase+j*2.4,dx=cos(a),dy=sin(a),X=dx*s,Y=dy*s,d=.62+.25*r(),k=h+(.15-j*.057)*s;
   const v=(f,b,H)=>[x+X*f-Y*b,y+Y*f+X*b,H],p=h+s*(.3-j*.025);
   const col=j%2?0x83a93a:0x50823c;
   m.quad(v(0,-.015,h),v(0,.015,h),v(d*.46,.112,p),v(d*.46,-.112,p),[0,0,1],col,2);
   m.quad(v(d*.46,-.112,p),v(d*.46,.112,p),v(d,.01,k),v(d,-.01,k),[dx*.60,dy*.60,.80],col,2);
 }
}
function block(m,x,y,z,w,d,f,r,kind,detail){
 const h=.56*f,C=[0xf4ebdc,0xe2dac6,0xe8ded0,0xc9c8bb,0xe0d3bf,0xfff9e9][Math.floor(r()*6)];
 const glazed=kind==='office'||kind==='mall'||kind==='pub'||(f>=10&&r()>.53);
 const slab=glazed?0xd5e2dd:C,wall=glazed?0x9fbfca:C;
 m.box(x,y,z,w,d,h,wall,glazed?4:3,0xbcbab1);
 const t=z+h;
 if(detail===0)return;
 // Recessed window bays behind continuous terrace edges and handrails.
 
 for(let j=1;j<=f;j++){
   const a=z+j*.56;
   m.box(x,y,a-.05,w+.11,d+.11,.055,slab);
   if(!glazed&&kind!=='factory'&&j<f){
     for(const sign of [-1,1]){
       m.box(x,y+sign*(d/2+.105),a,w*.71,.215,.038,0xe5e2da);
       m.box(x,y+sign*(d/2+.203),a+.034,w*.71,.028,.139,0x719199,0,0xe9e3db);
       if(j%3===1)m.box(x+sign*.23*w,y+sign*(d/2+.13),a+.055,.32,.13,.15,0x618040);
     }
   }
 }
 if(glazed){
   for(const sign of [-1,1])for(let u=-w/2;u<w/2+.02;u+=w/Math.ceil(w/.65))
     m.box(x+u,y+sign*d*.51,z,.053,.10,h+.09,0xf2f0e7);
 }else{
   const sign=r()>.5?1:-1;
   m.box(x+sign*w*.36,y,z,.27,d+.22,h+.15,0xaa7552,6);
 }
 for(const j of [-1,1]){
   m.box(x,y+j*d*.49,t,w,.055,.13,C);m.box(x+j*w*.49,y,t,.055,d,.13,C);
 }
 // Separate the lobby and roofline from residential or office floors.
 const trim=kind==='casino'?0xff997c:kind==='office'?0xaddcef:0xffdeb0;
 const lobby=Math.min(w*.487,1.15);
 for(const side of [-1,1]){
  const v=y+side*(d/2+.042);
  m.box(x,v,z+.021,lobby,.091,.372,0x2d5763,15);
  m.box(x,v,z+.397,lobby+.094,.165,.038,0x836246,0,0xe5dbc3);
  m.box(x,v+side*.085,z+.394,lobby+.083,.012,.017,trim,11);
  m.box(x,y+side*(d*.49+.032),t+.057,w*.911,.014,.018,trim,11);
  for(const j of [-1,1])m.box(x+j*lobby*.44,v+side*.051,z+.014,.023,.023,.382,0xd4b994);
 }
 m.box(x-w*.16,y-d*.14,t,.29*w,.34*d,.35,0xb1aea5,0,0xe1ddd2);
 if(w>2.65&&d>1.65){
   for(let i=0;i<3;i++){
     const a=x-w*.355+i*w*.127;
     m.box(a,y+d*.23,t,.113*w,.17*d,.044,0x919591,0,0x344756);
     const dx=w*.055,dy=d*.084,v=y+d*.23,h=t+.047;
   m.quad([a-dx,v-dy,h],[a+dx,v-dy,h],[a+dx,v+dy,h],[a-dx,v+dy,h],[0,0,1],0xffffff,37);
   }
   m.box(x+w*.05,y,t,.035,d*.68,.064,0x969894);
   m.box(x+w*.12,y-d*.29,t,w*.155,.04,.065,0x969894);
 }
 for(let j=0;j<Math.min(5,Math.floor(w));j++){
   const X=x+w*.22,Y=y-d*.32+j*.31;
   if(Y>y+.38*d)break;
   m.box(X,Y,t,.36,.23,.142,0x8a8d86,0,0xe5e0d7);
   const z=t+.145;
   m.quad([X-.104,Y-.104,z],[X+.104,Y-.104,z],[X+.104,Y+.104,z],[X-.104,Y+.104,z],[0,0,1],0xffffff,36);
 }
 if(f>8){
   m.box(x-w*.18,y-d*.17,t+.35,.026,.026,.79,0x78766d);
   m.box(x-w*.18,y-d*.17,t+1.14,.042,.042,.042,0xd6553d,11);
 }
}
function mahanakhon(m,detail){
 // MahaNakhon II: 25 storeys, square framed glazing and two carved ribbons.
 // Parking surface and all 80 bays remain owned by the simulation.
 const stone=0x9baba8,trim=0xb8c4c1,wood=0xa88b60,rail=0x63818a,glass=0x557788,inner=0x38515d;
 const z=.74,deck=.88,cy=-.42;
 // Four slender supports outside the marked stall rows; no ground-level new walls.
 for(const x of [-2.85,2.85])for(const y of [-3.48,2.50]){
   m.box(x,y,0,.16,.16,z,0x83959a);
   m.box(x,y,z-.09,.28,.25,.09,stone);
 }
 // Reference-inspired parking enclosure: open metal fence, stone piers and twin portals.
 // Coordinates are from the authoritative 14x8 lot. Side service lanes remain open.
 const metal=0x344a4d,cap=0x849591,bronze=0xa78b62;
 function fence(x0,y0,x1,y1){
   const L=Math.hypot(x1-x0,y1-y0),horizontal=Math.abs(x1-x0)>Math.abs(y1-y0);
   const x=(x0+x1)/2,y=(y0+y1)/2;
   m.box(x,y,0,horizontal?L:.045,horizontal?.045:L,.075,stone);
   for(const z of [.10,.34])m.box(x,y,z,horizontal?L:.025,horizontal?.025:L,.025,metal);
   if(detail){const count=Math.ceil(L/.28);for(let i=0;i<=count;i++){
     const t=i/count;m.box(x0+(x1-x0)*t,y0+(y1-y0)*t,.075,.025,.025,.29,metal);
   }}
 }
 fence(-6.95,-3.91,6.95,-3.91);
 for(const s of [-1,1]){
   fence(s*6.95,-3.91,s*6.95,3.91);
   fence(s*6.95,3.91,s*1.47,3.91);
   for(const y of [-3.91,-.15,3.91])m.box(s*6.95,y,0,.075,.075,.44,cap);
   // Two generous open portals in the original gate necks. Posts outside the .69 road width.
   const x=s;
   for(const dx of [-.46,.46]){
     m.box(x+dx,3.91,0,.13,.12,.85,0x657b7d);
     m.box(x+dx,3.91,0,.15,.13,.14,stone);
     m.box(x+dx,3.91,.14,.08,.13,.64,metal);
     m.box(x+dx,3.975,.23,.035,.02,.48,bronze);
     m.box(x+dx,3.91,.79,.15,.13,.06,bronze);
   }
   // Raised gardens behind the parking bank, outside the marked stall and side-spine footprints.
   for(const u of [4.25,5.20]){
     m.box(s*u,-3.65,0,.72,.30,.11,stone,0,0x668b46);
     if(detail){const g=random(771+Math.round(u*100)+s*18);tree(m,s*u,-3.65,.11,.19,g,0);}
     m.box(s*u,-3.83,.11,.58,.035,.025,bronze);
   }
   // Low-profile planting on the frontage boundary, wholly outside the connector road.
   m.box(s*5.40,3.91,0,.82,.12,.10,stone,0,0x6c874e);
   m.box(s*3.75,3.91,0,.83,.12,.10,stone,0,0x789852);

 }
 // One unified entrance pavilion, not two isolated bars; all beams clear the cars.
 fence(-.53,3.91,.53,3.91);
 m.box(0,3.91,0,.29,.12,.85,metal);
 m.box(0,3.91,0,.32,.13,.15,stone);
 m.box(0,3.975,.20,.19,.02,.53,0x8eaaa9);
 m.box(0,3.986,.30,.14,.012,.33,bronze);
 m.box(0,3.71,.85,3.36,.53,.095,0x32494e,0,0x728789);
 m.box(0,3.71,.945,3.42,.54,.035,bronze,0,0xb2b7ad);
 m.box(0,3.969,.86,3.36,.035,.085,0x415960);
 m.box(0,3.987,.88,3.28,.02,.025,bronze);
 for(const s of [-1,1]){
   m.box(s,3.96,.865,.70,.028,.065,0x31494c);
   m.box(s,3.978,.881,.43,.012,.020,s<0?0x8ac4a0:0xe1bd84);
   for(const dx of [-.28,0,.28])m.box(s+dx,3.62,.836,.11,.075,.014,0xffdcac);
 }
 // Glass-like center monument with a small raised crown (opaque reflective finish).
 m.box(0,3.83,.98,.43,.27,.13,0x536f77,0,0xa0b6b3);
 m.box(0,3.83,1.11,.49,.31,.035,bronze);
 // Architectural parking podium, modeled after the original enclosed base.
 // The upper screen is suspended above vehicle height: no added solid walls in driving lanes.
 // Use physical fins and shadow lines, no changes to the working Andaman shader.
 function screen(x,y,L,horizontal){
   const low=.36,high=.74,thick=.09;
   m.box(x,y,low,horizontal?L:thick,horizontal?thick:L,high-low,0x38535d,0,0x7e9694);
   m.box(x,y,low-.025,horizontal?L:.12,horizontal?.12:L,.035,0xa6b4b0);
   m.box(x,y,high-.04,horizontal?L:.13,horizontal?.13:L,.05,bronze);
   if(detail){
     const count=Math.ceil(L/.28);
     for(let i=0;i<count;i++){
       const p=-L/2+(i+.5)*L/count;
       const xx=x+(horizontal?p:0),yy=y+(horizontal?0:p);
       m.box(xx,yy,low+.035,horizontal?.028:.115,horizontal?.115:.028,.31,0x829b9e);
     }
   }
 }
 // Continuous side and rear screens; front wings frame a deliberately open center bay.
 screen(0,-3.36,6.8,true);
 for(const s of [-1,1]){
   screen(s*3.36,0,6.72,false);
   screen(s*2.28,3.36,2.20,true);
   screen(s*1.19,2.55,1.62,false);
   // Stone-clad existing supports at the two ends, with thin light-colored reveals.
   for(const y of [-3.48,2.50]){
     m.box(s*2.85,y,0,.17,.17,.70,0x758b8c);
     m.box(s*2.85,y,.66,.21,.21,.08,bronze);
   }
 }
 screen(0,1.74,2.34,true);
 // Square raised architectural podium, with a deep notch revealing the parking.
 m.box(0,-.83,z,6.8,5.14,.14,stone,0,0xadb8aa);
 for(const s of [-1,1])m.box(s*2.28,2.55,z,2.24,1.70,.14,stone,0,0xaeb9a8);
 m.box(0,-3.36,z-.09,6.8,.09,.14,metal);
 m.box(0,-3.36,z+.05,6.8,.10,.04,trim);
 for(const s of [-1,1]){
   m.box(s*3.365,0,z-.09,.09,6.8,.14,metal);
   m.box(s*3.365,0,z+.05,.10,6.8,.04,trim);
   m.box(s*2.28,3.365,z-.09,2.24,.09,.14,metal);
   m.box(s*2.28,3.365,z+.05,2.24,.10,.04,trim);
   // Generous green beds, rather than isolated pots on a concrete sheet.
   m.box(s*2.58,-.78,deck,1.32,4.76,.10,stone,0,0x799750);
   m.box(s*2.58,2.49,deck,1.31,1.47,.10,stone,0,0x799750);
   m.box(s*2.88,-1.54,deck+.1,.70,2.64,.13,stone,0,0x617f3d);
   m.box(s*2.87,2.82,deck+.1,.67,.80,.12,stone,0,0x638640);
   // Podium planting and warm recessed path lights; all above existing parking.
   for(const y of [-2.28,-1.08,.12,1.32,2.66]){
     m.box(s*3.17,y,deck+.10,.24,.25,.075,stone,0,0x53783d);
     if(detail){
       m.box(s*3.10,y,deck+.175,.055,.055,.10,0x597d43);
       m.box(s*2.04,y,deck+.012,.05,.05,.07,metal);
       m.box(s*2.04,y,deck+.082,.065,.065,.018,0xffdfad);
     }
   }
   // More readable stone walkway beside the garden, with short timber viewing decks.
   m.flat(s*1.94,-.93,deck+.012,.24,4.65,0xc4c5b5);
   for(const y of [-2.35,-1.05,.25,1.35]){
     m.flat(s*1.94,y,deck+.014,.24,.025,0x81948d);
   }
   for(const y of [-1.75,.55]){
     m.box(s*2.17,y,deck+.014,.30,.52,.045,wood,0,0xbda783);
     if(detail)for(let k=0;k<4;k++)m.flat(s*2.17,y-.195+k*.13,deck+.061,.29,.014,0x806a4e);
   }
   m.flat(s*1.43,1.76,deck+.014,.55,1.08,wood);
   // Thin, muted railing edging the outdoor terraces.
   m.box(s*3.36,0,deck,.035,6.72,.14,rail);
   m.box(s*2.28,3.36,deck,2.18,.035,.14,rail);
   m.box(s*1.19,2.56,deck,.035,1.60,.14,rail);
   const r=random(981+s*39);
   for(const y of [-2.58,-1.64,-.66,.38,1.24,2.58]){
     const x=s*(2.62+.15*(r()-.5));
     if(detail){
       if(y===2.58||y===-2.58)palm(m,x,y,deck+.13,.38,r);
       else tree(m,x,y,deck+.11,.34+r()*.10,r);
       m.box(s*2.16,y,deck+.012,.23,.43,.075,wood);
       m.box(s*2.24,y,deck+.087,.035,.43,.065,wood);
     }else tree(m,x,y,deck+.11,.36,r,0);
   }
 }
 m.box(0,-3.36,deck,6.72,.035,.14,rail);
 // Rear garden links both sides; central stone entrance plaza and a shallow reflecting pool.
 for(const s of [-1,1]){
   m.box(s*1.24,-2.90,deck,1.52,.67,.105,stone,0,0x799951);
   m.box(s*1.28,-2.90,deck+.105,1.1,.40,.065,stone,0,0x5c7a39);
   m.box(s*1.45,1.26,deck, .46,.68,.075,trim,0,0x92a960);
 }
 m.box(0,-2.78,deck,.67,.82,.09,stone,0,0x609da2);
 m.flat(0,-2.78,deck+.092,.55,.70,0x459fae,9);
 // Pedestrian stair is entirely above the car clearance, with open parking below.
 for(let i=0;i<6;i++)m.box(0,1.67-i*.115,deck,1.37,.115,.027*(i+1),trim);
 m.box(0,1.06,deck,1.43,.49,.162,stone,0,trim);
 // Square pixel grid: .28 x .28 glazing, two rows per .56-unit storey.
 const n=13,c=.28,F=25,fh=.56,z0=1.04;
 const ring=[];
 for(let i=0;i<n;i++)ring.push([i,0,0,1]);
 for(let j=1;j<n;j++)ring.push([n-1,j,-1,0]);
 for(let i=n-2;i>=0;i--)ring.push([i,n-1,0,-1]);
 for(let j=n-2;j>0;j--)ring.push([0,j,1,0]);
 const layers=Array.from({length:F},(_,f)=>{
   const a=Array(n*n).fill(true),start=2+Math.floor(f/2)*5+(f%2);
   // Broad, irregular ribbon, with two- and three-cell deep terraces.
   const width=[8,11,9,12,8,10][f%6];
   const cut=(k,depth)=>{
     const [i,j,dx,dy]=ring[(start+k+ring.length*2)%ring.length];
     for(let b=0;b<depth;b++){
       const u=i+dx*b,v=j+dy*b;
       if(u>=0&&u<n&&v>=0&&v<n&&!(u>=4&&u<=8&&v>=4&&v<=8))a[v*n+u]=false;
     }
   };
   for(let k=0;k<width;k++)cut(k,k===0||k===width-1?1:(k%4===1?3:2));
   if(f%4===1||f%4===2)cut(width+1,1);
   if(f%5===2)cut(-2,2);
   // A distinct upper ribbon on the opposite side of the original spiral.
   // Steps cross the front/right corner and then the left face, leaving a full crown.
   if(f>=16&&f<=23){
     const start2=17+Math.floor((f-16)*2.5);
     const width2=[4,6,8,9,9,8,6,4][f-16];
     for(let k=0;k<width2;k++)cut(start2+k-start,k===0||k===width2-1?1:2+(k%4===2?1:0));
   }
   if(f===F-1)a.fill(true); // full crown supports the full-width roof terrace
   return a;
 });
 const X=i=>(i-n/2)*c,Y=j=>cy+(j-n/2)*c;
 const occ=(f,i,j)=>f>=0&&f<F&&i>=0&&i<n&&j>=0&&j<n&&layers[f][j*n+i];
 // Continuous full-height glass on exterior faces; darker recessed glass.
 for(let f=0;f<F;f++){
   const h=z0+f*fh,H=h+fh;
   for(const s of [-1,1])for(let j=0;j<n;j++){
     for(let i=0;i<n;){
       if(!occ(f,i,j)||occ(f,i,j+s)){i++;continue;}
       const a=i;while(i<n&&occ(f,i,j)&&!occ(f,i,j+s))i++;
       const y=Y(j+(s>0?1:0)),col=(j===0&&s<0||j===n-1&&s>0)?glass:inner;
       m.quad([X(a),y,h],[X(i),y,h],[X(i),y,H],[X(a),y,H],[0,s,0],col,12,(i-a)*c,fh);
     }
   }
   for(const s of [-1,1])for(let i=0;i<n;i++){
     for(let j=0;j<n;){
       if(!occ(f,i,j)||occ(f,i+s,j)){j++;continue;}
       const a=j;while(j<n&&occ(f,i,j)&&!occ(f,i+s,j))j++;
       const x=X(i+(s>0?1:0)),col=(i===0&&s<0||i===n-1&&s>0)?glass:inner;
       m.quad([x,Y(a),h],[x,Y(j),h],[x,Y(j),H],[x,Y(a),H],[s,0,0],col,12,(j-a)*c,fh);
     }
   }
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
     if(!occ(f,i,j))continue;
     const x=X(i)+c/2,y=Y(j)+c/2;
     if(!occ(f+1,i,j)){
       m.flat(x,y,H,c,c,f===F-1?0x8c9d9e:0xb0bdbc);
       if(f<F-1){
         // Narrow silver slab fascia and blue-green balustrades emphasize the carved ribbon.
         for(const s of [-1,1]){
           if(!occ(f,i+s,j)&&!occ(f+1,i+s,j)){
             m.box(x+s*(c/2-.012),y,H-.022,.024,c,.032,trim);
             if(detail)m.box(x+s*(c/2-.014),y,H+.01,.019,c,.11,rail);
           }
           if(!occ(f,i,j+s)&&!occ(f+1,i,j+s)){
             m.box(x,y+s*(c/2-.012),H-.022,c,.024,.032,trim);
             if(detail)m.box(x,y+s*(c/2-.014),H+.01,c,.019,.11,rail);
           }
         }
         if(detail&&(i*3+j+f)%5===0){
           m.box(x,y,H,.17,.17,.065,stone,0,0x6b914d);
           if(!occ(f+1,i,j)&&!occ(f+2,i,j)&&(i+j+f)%3===0){
             const tr=random(220+f*169+j*13+i);tree(m,x,y,H+.065,.115,tr,0);
           }
         }
       }
     }
     if(f>0&&!occ(f-1,i,j))m.quad([X(i),Y(j),h],[X(i+1),Y(j),h],[X(i+1),Y(j+1),h],[X(i),Y(j+1),h],[0,0,-1],0x82969c);
   }
 }
 // Luxury sky lounge: use car-relative human scale (~.125 world unit/metre).
 // Existing roof footprint and tower are untouched. Material 11 is the
 // existing unlit color path: architectural luminous strips, not new shaders.
 const roof=z0+F*fh,rz=roof+.075,R=n*c-.07,half=R/2;
 const limestone=0xb0b9b6,porcelain=0x8c9c9e,graphite=0x304750,
 champagne=0xb5a68b,linen=0xe1dfd6,blueGlass=0x638e9d,warm=0xffdfa4,cool=0xb4e6ec;
 m.box(0,cy,roof,R,R,.075,graphite,0,limestone);
 m.flat(0,cy,rz+.002,R-.12,R-.12,porcelain);
 // Fine stone paving joints with a central unobstructed promenade.
 if(detail){
   for(let i=-4;i<=4;i++){
     m.flat(i*.36,cy,rz+.003,.007,R-.14,0x78898b);
     m.flat(0,cy+i*.36,rz+.003,R-.14,.007,0x78898b);
   }
 }
 // Slender glass-and-metal sky pavilion. Door ~2.4m, pavilion ~3m.
 const px=-.64,py=cy-1.01,pw=1.46,pd=1.12,ph=.38;
 m.box(px,py,rz,pw,pd,.035,graphite,0,limestone);
 m.box(px,py,rz+.035,pw-.08,pd-.08,ph,0x46626e,12,0x647c80);
 for(const x of [px-pw/2+.022,px+pw/2-.022])
   for(const y of [py-pd/2+.022,py+pd/2-.022])
     m.box(x,y,rz+.035,.038,.038,ph+.018,champagne);
 // Thin metallic cantilever canopy, no wooden finish.
 m.box(px,py,rz+.415,pw+.10,pd+.10,.034,graphite,0,0x75878d);
 m.box(px,py,rz+.449,pw+.05,pd+.05,.016,champagne,0,0x9aa8aa);
 m.box(px,py+pd/2+.037,rz+.395,pw+.035,.012,.012,warm,11);
 m.box(px,py-pd/2-.037,rz+.395,pw+.035,.012,.012,warm,11);
 m.box(px,py+pd/2-.033,rz+.035,.14,.022,.30,0x243c46);
 m.box(px,py+pd/2-.020,rz+.035,.106,.008,.28,blueGlass);
 m.box(px,py+pd/2-.013,rz+.09,.009,.009,.08,champagne);
 // Raised stone observation platform and five human-sized steps.
 const tx=.84,ty=cy-.77,tw=1.36,td=1.38,th=.115;
 m.box(tx,ty,rz,tw,td,th,graphite,0,limestone);
 m.flat(tx,ty,rz+th+.002,tw-.08,td-.08,0xbfc6c2);
 for(let i=0;i<5;i++){
   const h=th-i*.021,yy=ty+td/2+.045+i*.085;
   m.box(tx,yy,rz,.83,.085,h,porcelain,0,limestone);
   m.box(tx,yy+.043,rz+h-.011,.76,.008,.009,warm,11);
 }
 // Skywalk glass floor with thin structural grid and cool luminous outline.
 const sx=-.81,sy=cy+1.01,sw=1.34,sd=1.12;
 m.box(sx,sy,rz,sw,sd,.035,graphite,0,0x456d7b);
 for(let i=0;i<5;i++)for(let j=0;j<4;j++){
   const dx=sw/5,dy=sd/4;
   m.flat(sx-sw/2+(i+.5)*dx,sy-sd/2+(j+.5)*dy,rz+.037,dx-.013,dy-.013,
     [0x5d8692,0x688f9b,0x527986][(i*3+j)%3]);
 }
 for(const s of [-1,1]){
   m.flat(sx+s*(sw/2-.014),sy,rz+.039,.013,sd-.02,cool,11);
   m.flat(sx,sy+s*(sd/2-.014),rz+.039,sw-.02,.013,cool,11);
 }
 // Human-scale lounge furniture: .055 seat height, .095 table height.
 function sofa(x,y,z,len,dir=1){
   m.box(x,y,z,len,.102,.025,graphite);
   m.box(x,y,z+.025,len-.012,.095,.031,linen);
   m.box(x,y+dir*.047,z+.027,len,.025,.075,0xc3c9c5);
   for(const s of [-1,1])m.box(x+s*(len/2-.012),y,z+.032,.024,.10,.047,champagne);
   if(detail)for(let i=1;i<Math.round(len/.10);i++)
     m.flat(x-len/2+i*len/Math.round(len/.10),y,z+.057,.004,.080,0x9fa9a6);
 }
 function table(x,y,z){
   m.box(x,y,z,.045,.045,.076,graphite);
   m.box(x,y,z+.076,.13,.13,.019,champagne,0,0xe1e3dc);
 }
 // Lounge niches, not oversized café sets. Uninterrupted center aisle.
 for(const y of [cy+.84,cy+1.39])sofa(.80,y,rz,.51,y>cy+1?1:-1);
 table(.68,cy+1.11,rz);table(.93,cy+1.11,rz);
 sofa(.84,ty-.36,rz+th,.57,-1);
 table(.84,ty-.13,rz+th);
 if(detail){
   for(const x of [.51,1.20]){
     m.box(x,ty+.18,rz+th,.085,.096,.055,linen);
     m.box(x,ty+.218,rz+th+.049,.085,.017,.047,0xc3c9c5);
   }
 }
 // Substantial trees (roughly 3–4 m tall) contrasted with small seats and tables.
 const r=random(428);
 for(const s of [-1,1]){
   const x=s*(half-.27);
   for(const y of [cy-.35,cy+.31]){
     m.box(x,y,rz,.43,.46,.073,graphite,0,0x678a52);
     m.box(x,y,rz+.073,.38,.41,.025,limestone,0,0x547a42);
     tree(m,x,y,rz+.098,.26,r,detail?1:0);
     // Warm luminous surface and nearby softly tinted stone, no dynamic light cost.
     m.flat(x-s*.18,y,rz+.101,.055,.072,0xf5cd90,11);
     m.flat(x-s*.24,y,rz+.006,.045,.13,0xc4ae88);
   }
 }
 // Slim glazed parapets with brushed-metal cap and subtle architectural lighting.
 for(const s of [-1,1]){
   m.box(s*(half-.017),cy,rz,.026,R-.035,.14,blueGlass);
   m.box(0,cy+s*(half-.017),rz,R-.035,.026,.14,blueGlass);
   m.box(s*(half-.017),cy,rz+.14,.031,R-.035,.013,champagne);
   m.box(0,cy+s*(half-.017),rz+.14,R-.035,.031,.013,champagne);
   m.flat(s*(half-.061),cy,rz+.006,.014,R-.15,warm,11);
   m.flat(0,cy+s*(half-.061),rz+.006,R-.15,.014,warm,11);
   if(detail)for(let i=-5;i<=5;i++){
     m.box(s*(half-.019),cy+i*.30,rz,.033,.017,.14,champagne);
     m.box(i*.30,cy+s*(half-.019),rz,.017,.033,.14,champagne);
   }
 }
 // Recessed twin light ribbons stay below the existing crown.
 for(const s of [-1,1])for(const [dz,c] of [[-.065,0x61e5ff],[-.12,0xffcb76]]){
   m.box(s*half,cy,roof+dz,.022,R-.04,.022,c,11);
   m.box(0,cy+s*half,roof+dz,R-.04,.022,.022,c,11);
 }
 for(const s of [-1,1]){
   m.box(s*(half-.005),cy,roof+.033,.013,R-.04,.012,warm,11);
   m.box(0,cy+s*(half-.005),roof+.033,R-.04,.013,.012,warm,11);
 }
}
// Curbside gardens use fixed lot seeds and never feed back into the map.
// Crossed cutouts share the existing tree atlas, material and shadow pass.
function shrub(m,x,y,z,size,leaf,flower=0){
 const w=size*.63,h=size*.86;
 m.quad([x-w,y,z+h],[x+w,y,z+h],[x+w,y,z],[x-w,y,z],[1,0,0],leaf,1);
 m.quad([x,y-w,z+h],[x,y+w,z+h],[x,y+w,z],[x,y-w,z],[0,1,0],leaf,1);
 if(size>.21)m.quad([x-w,y-w,z+h*.46],[x+w,y-w,z+h*.46],[x+w,y+w,z+h*.46],[x-w,y+w,z+h*.46],[1,0,0],leaf,1);
 if(flower)m.quad([x-w*.6,y-w*.6,z+h*.8],[x+w*.6,y-w*.6,z+h*.8],
   [x+w*.6,y+w*.6,z+h*.65],[x-w*.6,y+w*.6,z+h*.65],[0,0,1],flower,1);
}
function starterGarden(m,l,kind){
 const r=random(seedAt(l.id,681)),petal=[0xec507a,0xffab43,0xfff6c9,0xea739d][Math.floor(r()*4)];
 const foliage=[0x52772d,0x6c9431,0x457035];
 if(kind==='office'||kind==='hotel'){
   // A planted ledge on one upper-floor bay, including the visible rear facade.
   for(const side of [-1,1]){
     const x=side*.535,y=-.83+side*.591;
     m.box(x,y,.528,.72,.129,.084,0xad714a);
     for(let i=0;i<4;i++)shrub(m,x-.246+i*.162,y,.59,.193,foliage[i%3],i%2?petal:0);
   }
 }
 const scale=.68+r()*.34;
 if(r()<.32)palm(m,1.263,-.978,0,scale*.91,r);
 else tree(m,1.263,-.978,0,scale,r);
 m.box(-1.29,-.856,0,.245,1.072,.089,0xb5aa88);
 for(let i=0;i<5;i++)shrub(m,-1.287,-1.28+i*.211,.076,.29+r()*.045,foliage[i%3],i%2?petal:0);
 shrub(m,1.284,-.46,0,.354,0x628b2c,petal);
 // Narrow side planting strips are entirely outside the six compact bays.
 for(const side of [-1,1]){
   const x=side*1.425;
   m.box(x,.257,0,.137,.907,.083,0x576c33,0,0x627b39);
   for(let i=0;i<4;i++)shrub(m,x,-.075+i*.22,.076,.107+r()*.012,foliage[i%3],i===1?petal:0);
 }
}
function frontageGarden(m,t,detail){
 const island=parkingMedian(t);
 if(!island)return;
 const y=island.v-t.plotHeight/2;
 const left=island.left+.226-t.plotWidth/2,right=island.right-.226-t.plotWidth/2;
 const n=Math.max(2,Math.ceil((right-left-.28)/.226));
 for(let i=0;i<n;i++){
  const x=left+.14+(right-left-.28)*(i+.5)/n;
  const size=i%3===0?.255:.206;
  shrub(m,x,y+(i%2?.038:-.035),.012,size,i%2?0x3a693b:0x63913d,detail&&i%3===1?0xf19752:0);
 }
 if(detail)for(const x of [left,right]){
  m.box(x,y,.005,.088,.088,.147,0x4c443c);
  m.box(x,y,.152,.096,.096,.035,0xffdfa2,11,0xaf8a50);
 }
}
// These building families reuse one local-space buffer per model and LOD.
// Lights stay in world space so the street and parking atlas can be reused.
import {utilityMesh} from './utility-mesh.js?v=r44.28';
export function campusMesh(key,lod){
 const m=new Mesh();
 if(key==='home_grand'&&lod>0){m.motion=new Mesh();if(lod>=2)m.rays=new Mesh()}
 const t=CATALOG[key];
 if(isHighStreet(t)){
   const animatedTrim=t.modelTier===3&&lod>0;
   if(animatedTrim||(lod>=2&&t.kind!=='restaurant'&&!t.compactCottage))m.motion=new Mesh();
   if(lod>=2&&(t.kind==='restaurant'||animatedTrim))m.rays=new Mesh();
 }
 if(isFestival(CATALOG[key])){m.motion=new Mesh();m.rays=new Mesh()}
 if(key==='home_mahanakhon'||(t.utility&&!t.starterTier)){
   m.rays=new Mesh();landmarkShow(m.rays,key,lod);
   if(key==='home_mahanakhon')return {...m.end(),rays:m.rays.end()};
 }
 if(t.utility)utilityMesh(m,t,lod);else drawVenue(m,CATALOG[key],lod>=2,lod===3,shrub,tree,palm,random(1927),lod===0);
 return {...m.end(),motion:m.motion?.end(),rays:m.rays?.end()};
}
function building(m,l,detail,close,instances,lod){
 const t=CATALOG[l.key];if(!t)return;
 const w=t.plotWidth,d=t.plotHeight,r=random(seedAt(l.id,1927)),k=t.kind;
 m.at(l.x,l.y,l.angle);
 // All 41 plots share gate and parking illumination. Coordinates are local
 // to the rotated plot, including the undercroft and the hotel forecourt.
 const tone=k==='pub'||l.key==='home_grand'?2:k==='office'||k==='factory'?1:k==='mall'||k==='shop'?3:0;
 const curb=(t.stackedParking?t.frontageV:t.parkingAisle)-d/2;
 const landing=t.compactCottage?-.30:t.stackedParking?curb-.72:curb-t.parkingRowOffset-.67;
 m.light(0,landing,t.compactCottage?1.44:2.24,tone,.92);
 for(const x of [t.frontageEntranceU,t.frontageExitU])m.light(x-w/2,d/2-.18,t.compactCottage?.84:1.39,3,.72);
 if(!t.compactCottage){
  for(const s of [-1,1])m.light(s*(w*.5-1.13),landing,1.92,tone,.74);
  const n=Math.max(2,Math.floor(w/3));
  for(const aisle of (t.stackedParking&&t.parkingRearAisle!==t.parkingAisle?[t.parkingRearAisle,t.parkingAisle]:[t.parkingAisle]))
   for(let i=0;i<n;i++)m.light(w*((i+.5)/n-.5),aisle-d/2,2.63,3,.78);
 }
 if(t.utility){
   if(instances){if(!instances.has(t.key))instances.set(t.key,[]);instances.get(t.key).push(l.x,l.y,m.c,m.s);}
   else utilityMesh(m,t,lod);
   return;
 }
 if(venues.has(k)||isResidence(t)){
  if(lod>=2&&!t.compactCottage)frontageGarden(m,t,lod===3);
  if(k==='factory'||isHighStreet(t)||isFestival(t)||isResidence(t)){
   const mid=t.compactCottage?-.86:((t.parkingZoneDepth??6.5)+t.frontageV-.465-d)*.5;
   m.light(0,mid,t.compactCottage?.87:2.51,tone,.86);
   if(isHighStreet(t)&&t.modelTier===3){
    for(const s of [-1,1]){
     m.light(s*1.897,mid+.887,2.154,k==='restaurant'?0:1,.79);
     m.light(s*2.328,mid-.381,1.577,2,.472);
    }
   }
   if(!t.compactCottage){
    for(const s of [-1,1])m.light(s*w*.246,mid,1.936,tone,.7);
    if(lod>=2){
     const count=Math.floor(w/1.36),v=.391-d*.5;
     for(let i=0;i<count;i++)tree(m,w*((i+.5)/count-.5),v,.008,.402+.048*r(),r);
    }
   }
   if(instances){
    let batch=instances.get(l.key);
    if(!batch){batch=[];instances.set(l.key,batch);}
    batch.push(l.x,l.y,m.c,m.s);
    return;
   }
  }
  drawVenue(m,t,lod>=2,lod===3,shrub,tree,palm,r,lod===0);return;
 }
 if(detail&&!t.compactCottage)frontageGarden(m,t,close);
 if(l.key==='home_mahanakhon'){
   mahanakhon(m,detail);
   if(instances){if(!instances.has(l.key))instances.set(l.key,[]);instances.get(l.key).push(l.x,l.y,m.c,m.s);}
   return;
 }
 if(t.compactCottage){
   block(m,0,-.83,.015,2.13,1.04,2,r,k,detail);
   if(close)starterGarden(m,l,k);
   else if(detail){
     tree(m,1.24,-.94,0,.51,r);
     m.box(-1.26,-.87,0,.25,1.03,.12,0x587135);
     m.box(-.65,-1.401,.03,.43,.22,.21,0xadac9d);
     for(let j=0;j<4;j++)m.box(-1.31+(.019*j),-.34,.02,.01,.42,.22,0x78553e);
   }
   return;
 }
 // Use the same parking banks, side drives and front connector as the simulation.
 const elevated=l.key==='home_mahanakhon',stacked=t.stackedParking;
 const W=stacked?w-2.18:w-.68;
 const rear=elevated?-d*.5+.4:stacked?(t.parkingZoneDepth??6.5)-d*.5+.1:-d*.5+.12;
 const front=elevated?d*.5-1.1:stacked?t.frontageV-d*.5-.53:t.parkingAisle-d*.5-t.parkingRowOffset-.75;
 const D=front-rear,Y=(rear+front)/2,z=elevated?.74:.055;
 if(elevated){
   for(const side of [-1,1])for(const row of [-1,1])m.box(side*(W/2+.23),Y+row*D*.37,0,.18,.18,z,0x959894);
 }
 m.box(0,Y,z-.055,W,D,.055,0xb7b2a8,0,0xc9c3b6);
 const floors=k==='home'?({home_large:4,home_dual:8,home_grand:13,home_mahanakhon:22}[l.key]||4)
   :Math.max(3,Math.floor(W*.86));
 const terrace=D>4.4&&k==='home';
 const y=terrace?Y-.62:Y;
 const depth=terrace?D-1.42:D;
 if(floors>6){
   block(m,-W*.16,y,z,W*.50,depth*.79,floors,r,k,detail);
   block(m,W*.27,y+.06,z,W*.27,depth*.66,Math.floor(floors*.56),r,'office',detail);
 }else block(m,0,y,z,W*.78,depth*.75,floors,r,k,detail);
 if(terrace){
   const p=front-.69;
   m.box(0,p,z,W*.49,1.13,.052,0xece0c8);
   m.flat(0,p,z+.06,W*.46,.99,0x28b9c7,9);
   if(detail)for(const j of [-1,1])for(let i=0;i<2;i++)palm(m,j*W*.36,p-.28+i*.56,z,.62+r()*.16,r);
 }
 if(detail){
   for(const j of [-1,1]){
     const a=j*(W/2-.22);
     m.box(a,Y,z,.32,D*.78,.12,0x96978b);
     for(let i=0;i<4;i++)tree(m,a,rear+D*(.2+.19*i),z+.09,.31+r()*.37,r);
   }
   if(!terrace){
     m.box(0,front-.112,z,.87,.19,.39,0x334757);
     m.box(0,front-.14,z+.39,1.28,.32,.042,0x995d3d);
   }
 }
}
function span(m,a,b,w,col){
 const L=Math.hypot(b[1]-a[1],b[2]-a[2]),u=(b[2]-a[2])*w/L,v=(a[1]-b[1])*w/L;
 m.quad([a[0]-w,a[1],a[2]],[b[0]-w,b[1],b[2]],[b[0]+w,b[1],b[2]],[a[0]+w,a[1],a[2]],[0,0,1],col);
 m.quad([a[0],a[1]-u,a[2]-v],[b[0],b[1]-u,b[2]-v],[b[0],b[1]+u,b[2]+v],[a[0],a[1]+u,a[2]+v],[-1,0,0],col);
}
// Local scenery only. The protected six-lane road and the two trip portals
// stay where they are. The canopy hides the turnaround beyond the tunnel.
function headland(m,detail){
 m.at(195,0);
 const r=random(8134),stone=0xeee5cf,gold=0xffc275,teal=0x105666;
 function crag(x,y,w,d,h,n,base=0){
  const phase=r()*TAU,steps=detail?16:10;
  let prev;
  for(const [height,scale] of [[0,1],[.28,.89],[.73,.65],[.94,.48],[1,.28],[1.02,0]]){
   const ring=[];
   for(let i=0;i<steps;i++){
    const a=phase+i*TAU/steps,f=scale*(.85+r()*.15);
    ring.push([x+w*(cos(a)*f+height*.09),y+sin(a)*d*f,base+(h-base)*height*(1+f*.14*r())]);
   }
   if(prev)for(let i=0;i<steps;i++){
    const j=(i+1)%steps,a=phase+(i+.5)*TAU/steps;
    const palette=height>.9?[0x365b36,0x527638,0x426b39]:[0x8d9183,0xb2afa0,0x717b75,0x9f9f8f];
    const z=height>.9?.86:.36,l=Math.sqrt(1-z*z);
    m.quad(prev[i],prev[j],ring[j],ring[i],[cos(a)*l,sin(a)*l,z],palette[Math.floor(r()*palette.length)]);
   }
   prev=ring;
  }
  for(let i=0;i<(detail?n:n>>1);i++){
   const a=r()*TAU,f=Math.sqrt(r())*.47;
   tree(m,x+w*(.09+cos(a)*f),y+sin(a)*d*f,base+(h-base)*(.93-.59*f*f),.72+r()*1.25,r,0);
  }
 }
 crag(-3,-15,10,9,7.8,50);crag(5,-14,8,8,5.1,42);
 crag(-10,-13,6,5,4.3,24);crag(10,-16,6,5,7,28);
 crag(0,-8.7,5.1,6.2,4.3,42,1.94);
 for(const j of [-1,1]){
  crag(j*5.8,-6.8,3.6,4.4,j<0?4.7:3.4,24);
  crag(j*8.4,-6.4,2.6,2.6,2,14);
  for(let k=0;k<(detail?46:16);k++){
   const x=3+r()*8,y=-1.95-(x-3)*.68-r()*2.3;
   tree(m,j*x,y,0,.64+r()*1.25,r,0);
  }
  for(let k=0;k<5;k++)palm(m,j*(3.25+k*1.16),-1.35-k*.68,0,.78+r()*.53,r);
 }
 // Double portals with inset soffits, luminous ribs and a solid planted roof.
 const y=-1.83;
 m.box(0,y-4.42,1.5,5.9,8.8,.48,0xb6aa91,0,0x556d3e);
 m.box(0,y-4.1,0,5.9,.15,1.55,0x080e19);
 m.flat(0,y-2.8,.014,4.08,5.4,0x222932);
 for(const j of [-1,1]){
  m.box(2.58*j,y-4.38,0,.82,8.88,1.58,stone);
  m.box(2.49*j,y+.085,0,.22,.06,1.54,teal);
  m.box(2.49*j,y+.125,.15,.045,.035,1.23,gold,11);
  const x=j*1.075;
  for(let k=0;k<12;k++){
   const point=(i,depth,expand=0)=>[x+(1.025+expand)*cos(i*Math.PI/12),y-depth,.74+(.58+expand)*sin(i*Math.PI/12)];
   const a=point(k,0),b=point(k+1,0),top=p=>[p[0],y,1.52];
   m.quad(a,b,top(b),top(a),[0,1,0],stone);
   m.quad(a,b,point(k+1,5.4),point(k,5.4),[0,0,-1],0x303536);
   for(const [depth,width,tint] of [[-.025,.11,teal],[-.036,.026,gold]]){
    m.quad(point(k,depth),point(k+1,depth),point(k+1,depth,width),point(k,depth,width),[0,1,0],tint,tint===gold?11:0);
   }
  }
  for(let k=0;k<6;k++)for(const s of [-1,1])m.box(x+s*.65,y-.36-k*.83,1.09,.1,.34,.035,gold,11);
  for(let k=0;k<3;k++)m.box(x+(k-1)*.64,y+.048,1.38,.12,.03,.044,0x62ffca,11);
  m.light(x,y+.22,1.26,3,.84);
 }
 m.box(0,y-3,0,.1,6.05,1.54,stone);
 m.box(0,y,1.5,6.15,.38,.47,teal);
 m.box(0,y,1.965,6.32,.53,.048,stone);
 m.box(0,y+.27,1.965,6.32,.025,.04,gold,11);
 m.box(0,y,1.48,6.3,.48,.05,stone);
 lettering(m,'PHANG NGA',y+.2,1.74,.051,1);
 for(let i=0;i<35;i++)tree(m,r()*5.7,y-.65-r()*2.1,1.93,.43+r()*.82,r,0);
}
// Thin vector strokes stay crisp without another texture or render pass.
function lettering(m,label,y,z,u,face){
 const paths={P:'040030413202',H:'0004 4044 0242',A:'04103044 1232',N:'04004440',G:'4010010314444222',U:'000314344340',K:'0004 400244',E:'40000444 0232',T:'0040 2024'};
 for(let i=0;i<label.length;i++){
  if(label[i]===' ')continue;
  const x=(i-(label.length-1)/2)*7;
  for(const path of paths[label[i]].split(' ')){
   for(let k=2;k<path.length;k+=2){
    const dx=path[k]-path[k-2],dz=path[k-1]-path[k+1],f=.42/Math.hypot(dx,dz);
    const p=(a,b)=>[face*u*(x+Number(path[a])-2+b*dz*f),y,z+u*(2-path[a+1]-b*dx*f)];
    m.quad(p(k-2,1),p(k,1),p(k,-1),p(k-2,-1),[0,face,0],0xffedb7,11);
   }
  }
 }
}

function bridge(m){
 m.at(195,0);
 for(const j of [-1,1]){
   const x=j*2.08;
   m.box(x,10,-.07,.31,20.7,.085,0xc9c8bd);
   for(let i=0;i<40;i++)m.box(x,i*.51,.01,.052,.055,.175,0x757c7f);
   m.box(x,10,.17,.065,20.4,.04,0xf8f6ef,11);
   for(let y=1;y<20;y+=3)m.light(x*.73,y,2.17,3,.81);
   for(const y of [5,15]){
     m.box(x,y,.01,.26,.42,4.5,0xeceae2);
     m.box(x,y,4.5,.25,.4,.065,0xffb557,11);
     for(let i=1;i<=7;i++)for(const s of [-1,1])span(m,[x,y,2.35+i*.28],[x,y+s*(1+i*.53),.1],.018,0xfaf6df);
   }
 }
 for(const y of [5,15]){
   for(const j of [-1,1]){
    const x=j*2.08;
    m.box(x,y,.02,.36,.68,.49,0x155b66);
    m.box(x,y,.51,.38,.7,.06,0xffbf60,11);
    m.box(x,y,4.13,.3,.46,.33,0x155b66);
    m.box(x,y,4.09,.32,.48,.045,0xffbf60,11);
    m.box(x+j*.14,y,.64,.035,.1,3.42,0xffcf85,11);
    m.box(x,y,4.57,.12,.16,.32,0xfef2da);
   }
   for(let i=-10;i<10;i++){
    const p=(k,b,h)=>[k*.208,y+b,3.49-.86*(k/10)**2+h];
    m.quad(p(i,-.19,0),p(i+1,-.19,0),p(i+1,.19,0),p(i,.19,0),[0,0,1],0xfff5da);
    for(const j of [-1,1])for(const [h,t,c] of [[-.19,0,0xfbf4df],[-.23,-.19,0xffc566]])
     m.quad(p(i,j*.19,h),p(i+1,j*.19,h),p(i+1,j*.19,t),p(i,j*.19,t),[0,j,0],c,h<-.2?11:0);
   }
   if(y===15){
    m.box(0,y,2.95,2.68,.42,.54,0x125667);
    m.box(0,y,2.94,2.72,.45,.04,0xffcf85,11);
    for(const j of [-1,1])lettering(m,'PHUKET',y+j*.218,3.21,.059,j);
   }
 }
}
// Match the procedural ground parcels so natural trees do not fill the crop rows.
function ruralParcel(x,y){
 const u=.96*x-.28*y,v=.28*x+.96*y;
 const i=Math.floor(u/12),j=Math.floor(v/9);
 const hash=(a,b)=>{const n=((a*17+b*31+113)%97+97)%97;return ((n*n*13+n*7)%97)/97};
 const fx=u/12-i,fy=v/9-j;
 return hash(Math.floor(i/3),Math.floor(j/3))>=.37&&hash(i,j)>=.22&&Math.min(fx,1-fx,fy,1-fy)>.035;
}
// Use the visible span, not the padded terrain cache size. The four bands
// keep the original close, detailed, standard and silhouette order.
export function venueLevel(radius,detail,edit,previous){
 // A small overlap prevents a pinch or rotation from thrashing the scene cache.
 const within=(distance,level)=>radius<distance*(previous==null?1:previous>=level?1.045:.955);
 if(!within(220,1))return 0;
 if(!detail||!within(122,2))return 1;
 return !edit&&within(66,3)?3:2;
}
// A world cell projects to scale CSS pixels at the camera focus.
 // Keep building detail stable on rotation, independently of terrain padding.
export function buildingLevel(scale,quality,edit,previous,dense=false,viewport=800){
 const reference=Math.max(quality==='veryHigh'?440:540,viewport*(quality==='veryHigh'?.40:.50));
 const radius=(dense?reference*1.3:reference)/scale;
 return venueLevel(radius,quality!=='low',edit,previous);
}
const canopyTypes={shade:1,pine:1.1,banyan:1.28,oak:1.13,rain:1.32,willow:1.06,cherry:.94,maple:1,jacaranda:1.13,cedar:1.17,cypress:.93,temple_bodhi:1.4,nature_bush_pine:.56,nature_bush_banyan:.68};
export function decorationPreviewMesh(items){
 const m=new Mesh();
 for(const d of items)islandDecor(m,d,true);
 return m.end();
}
function islandDecor(m,d,detail){
 const k=d.kind,r=random(seedAt(Math.round(d.x*100),Math.round(d.y*100))+d.rotation*37);
 const leaf=[0x45753e,0x77a847,0x36694a],petals=[0xff776f,0xffde8a,0xfff4d5,0xc195ed];
 m.at(d.x,d.y,-d.rotation*Math.PI/2);
 const bush=(x,y,s,c=0,z=.012)=>shrub(m,x,y,z,s,leaf[Math.floor(r()*3)],c);
 if(k==='palm')palm(m,0,0,0,.91,r);
 else if(canopyTypes[k]){
  const size=canopyTypes[k],narrow=/pine|cedar|cypress/.test(k);
  const tint=({cherry:0xffa6c0,maple:0xee8243,jacaranda:0xb58bde})[k];
  const start=m.n;
  tree(m,0,0,0,size,r,detail?1:0);
  for(let i=start;i<m.n;i+=12){
   if(narrow){m.v[i]=d.x+(m.v[i]-d.x)*.55;m.v[i+1]=d.y+(m.v[i+1]-d.y)*.55;m.v[i+2]*=1.42;}
   if(tint&&m.v[i+2]>size*.86){m.v[i+6]=(tint>>16)/255;m.v[i+7]=(tint>>8&255)/255;m.v[i+8]=(tint&255)/255;}
  }
  if(detail)for(let j=0;j<4;j++)bush(.26*cos(j*1.57),.26*sin(j*1.57),.21+r()*.15,tint);
 }else if(/^(shrub|flower|flower_bed|flowers_.*|lavender|sunflower|tulips|clover|hedge|hedge_flower|nature_short_hedge|nature_thai_flower|fern)$/.test(k)){
  const hedge=k.includes('hedge'),col=({flowers_red:0xff5148,flowers_blue:0x6199ff,flowers_white:0xfff5dd,sunflower:0xffc527,lavender:0xb68fff})[k];
  for(let j=0;j<(detail?12:5);j++){
   const a=j*2.4,h=k==='flowers_ring'?.41:.38*Math.sqrt(r());
   bush(hedge?(j%5-2)*.21:h*cos(a),hedge?(r()-.5)*.21:h*sin(a),hedge?.46:.2+r()*.24,/^(fern|shrub|hedge|clover|nature_short_hedge)$/.test(k)?0:col||petals[j%4]);
  }
 }else{
  m.at(0,0);const start=m.n;
  appendDecoration(m,d,detail);
  // Grade existing unique silhouettes into the island palette. Preserve
  // UVs, metal highlights and emissive channels on the coastal collection.
  const wet=/water|pond|stream|fountain|lotus|tide/.test(k),lit=/lamp|lantern|light|beacon|crystal|candle/.test(k);
  for(let i=start;i<m.n;i+=12){
   const v=m.v,R=v[i+6],G=v[i+7],B=v[i+8],a=.89+.11*Math.min(1,Math.max(0,v[i+2]*3));
   v[i+6]=(.89*R+.075*G+.025)*a;v[i+7]=(.92*G+.045*B+.036)*a;v[i+8]=(.84*B+.09*G+.048)*a;
   if(wet&&B>R*1.3&&B>.38){v[i+6]=.065;v[i+7]=.68;v[i+8]=.74;}
   if(lit&&R>.7&&G>.5&&v[i+2]>.16)v[i+9]=11;
  }
  m.at(d.x,d.y,-d.rotation*Math.PI/2);
  if(lit)m.light(0,0,1.25,0,.67);
  if(detail&&/^(temple_|landmark_|thai_.*shop|thai_grocery|street_bus_stop|industrial_guardhouse)/.test(k)){
   for(const side of [-1,1]){
    m.box(side*.49,.35,0,.22,.38,.12,0xd7c5a0);
    bush(side*.49,.35,.35,0xffb663,.12);
   }
   m.light(0,.38,1.14,0,.54);
  }else if(detail&&(/rock|pond|stream|waterfall|planter|park_cluster|garden|pebble|terrace/.test(k))){
   for(let i=0;i<4;i++)bush(.42*cos(i*1.8),.42*sin(i*1.8),.18+r()*.18,i%2?0xffd892:0);
  }
 }
 m.at(0,0);
}

export function landscape(map,cx,cy,radius,detail,edit,naturalTrees=true,instances=null,lod=venueLevel(radius,detail,edit),buildingDetail=detail,opened=null){
 const m=new Mesh(),avoid=new Map(),nodes=new Map(map.nodes.map(n=>[n.id,n])),hidden=new Set(map.hiddenDecorCells||[]);
 const near=(x,y,pad)=>Math.abs(x-cx)<radius+pad&&Math.abs(y-cy)<radius+pad;
 const id=(x,y)=>x+y*1048576;
 function reserve(x,y,w,d){
   const a=x-w/2,b=x+w/2,c=y-d/2,e=y+d/2;
   for(let u=Math.floor((a-2)/6);u<=Math.floor((b+2)/6);u++)for(let v=Math.floor((c-2)/6);v<=Math.floor((e+2)/6);v++){
     const k=id(u,v);if(!avoid.has(k))avoid.set(k,[]);avoid.get(k).push([a,b,c,e]);
   }
 }
 const blocked=(x,y,r)=>avoid.get(id(Math.floor(x/6),Math.floor(y/6)))?.some(([a,b,c,d])=>x>a-r&&x<b+r&&y>c-r&&y<d+r);
 // Test the foot of each streetlight against the actual verge openings.
 // Spatial bins keep this independent of the number of roads times lots.
 const openings=new Map();
 if(radius<225)for(const l of map.lots){
   if(!CATALOG[l.key]||!near(l.x,l.y,14))continue;
   const q=gates(l);
   for(const p of [q.entry,q.exit]){
     const gap=(l.frontageGap??.35)-.07;
     const x=p.x-sin(l.angle)*gap,y=p.y+cos(l.angle)*gap;
     for(let u=Math.floor(x-.76);u<=Math.floor(x+.76);u++)
      for(let v=Math.floor(y-.76);v<=Math.floor(y+.76);v++){
       const key=id(u,v);
       if(!openings.has(key))openings.set(key,[]);
       openings.get(key).push({x,y});
      }
   }
 }
 function inOpening(x,y){
  return openings.get(id(Math.floor(x),Math.floor(y)))?.some(p=>(x-p.x)**2+(y-p.y)**2<.76**2);
 }
 // Ground obstacles are indexed once per scenery rebuild, not per frame.
 const groundObstacles=(map.roadLab||map.freeRoads)?map.edges.flatMap(e=>{
   const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
   if(!a||!b||a.elevation||b.elevation)return [];
   const p=e.controlPoints||{c1x:a.x+(b.x-a.x)/3,c1y:a.y+(b.y-a.y)/3,c2x:a.x+2*(b.x-a.x)/3,c2y:a.y+2*(b.y-a.y)/3};
   const pad=halfRoad(e.roadType)+.35;
   return [{edge:e,curve:buildArcTable(a.x,a.y,p.c1x,p.c1y,p.c2x,p.c2y,b.x,b.y,64),pad,minX:Math.min(a.x,b.x,p.c1x,p.c2x)-pad,maxX:Math.max(a.x,b.x,p.c1x,p.c2x)+pad,minY:Math.min(a.y,b.y,p.c1y,p.c2y)-pad,maxY:Math.max(a.y,b.y,p.c1y,p.c2y)+pad}];
 }):[];
 // Use the same pavement cuts as the ground atlas, including skew junctions.
 const cuts=new Map();
 if((map.roadLab||map.freeRoads)&&radius<225){
  const curves=new Map(groundObstacles.map(o=>[o.edge.id,o.curve]));
  const art=junctionArt(map,curves);
  for(const layout of art.layouts.values()){
   if(layout.ports.length<3)continue;
   const xs=layout.curb.map(v=>v[0]),ys=layout.curb.map(v=>v[1]);
   const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
   reserve(x+w/2,y+h/2,w,h);
  }
  for(const layout of art.layouts.values())for(const port of layout.ports){
   const bounds=cuts.get(port.edge.id)||[0,port.curve.length];
   if(port.start)bounds[0]=port.extent+.55;
   else bounds[1]=port.curve.length-port.extent-.55;
   cuts.set(port.edge.id,bounds);
  }
 }
 const pierBlocked=(x,y)=>groundObstacles.some(o=>x>=o.minX&&x<=o.maxX&&y>=o.minY&&y<=o.maxY&&projectPointOnCurve(o.curve,x,y,32).dist<o.pad)||map.lots.some(l=>{
   const t=CATALOG[l.key];if(!t)return false;
   const dx=x-l.x,dy=y-l.y,c=cos(l.angle),s=sin(l.angle);
   return Math.abs(dx*c+dy*s)<t.plotWidth/2+.2&&Math.abs(-dx*s+dy*c)<t.plotHeight/2+.2;
 });
 if(!map.naturalOnly&&near(195,10,14))bridge(m);
 if(!map.naturalOnly&&!map.roadLab&&near(195,-11,19))headland(m,detail);
 for(const edge of map.edges){
   const a=nodes.get(edge.startNodeId),b=nodes.get(edge.endNodeId);if(!a||!b)continue;
   const width=halfRoad(edge.roadType)*2+.32;
   const cut=cuts.get(edge.id);
   if(map.roadLab&&((a.elevation||0)!==0||(b.elevation||0)!==0)){
     const z0=(a.elevation||0)/8,z1=(b.elevation||0)/8;
     if(Math.max(z0,z1)<=0)continue;
     const p=edge.controlPoints||{c1x:a.x+(b.x-a.x)/3,c1y:a.y+(b.y-a.y)/3,c2x:a.x+2*(b.x-a.x)/3,c2y:a.y+2*(b.y-a.y)/3};
     const c=buildArcTable(a.x,a.y,p.c1x,p.c1y,p.c2x,p.c2y,b.x,b.y,64),n=Math.max(1,Math.ceil(c.length/1.5));
     const half=width*.5-.12;
     m.at(0,0);
     const section=t=>{const q=evalCurve(c,c.length*t,{}),z=z0+(z1-z0)*t;return {q,z,L:[q.x-q.dy*half,q.y+q.dx*half,z],R:[q.x+q.dy*half,q.y-q.dx*half,z]};};
     for(let k=0;k<n;k++){
       const u=section(k/n),v=section((k+1)/n);
       if(Math.min(u.z,v.z)<0||!near((u.q.x+v.q.x)/2,(u.q.y+v.q.y)/2,2))continue;
       m.quad(u.R,v.R,v.L,u.L,[0,0,1],0x45494c);
       for(const side of ['L','R']){
         const A=u[side],B=v[side],d=side==='L'?1:-1;
         m.quad(A,B,[B[0],B[1],B[2]-.10],[A[0],A[1],A[2]-.10],[-u.q.dy*d,u.q.dx*d,0],0x8a9094);
       }
     }
     // Continuous edge lines and dashed lane dividers follow the same arc as the deck.
     const stripe=(from,to,offset,w,col)=>{
       const u=section(from/c.length),v=section(to/c.length);
       if(Math.min(u.z,v.z)<0||!near((u.q.x+v.q.x)/2,(u.q.y+v.q.y)/2,2))return;
       const point=(t,o)=>[t.q.x-t.q.dy*o,t.q.y+t.q.dx*o,t.z+.012];
       m.quad(point(u,offset-w/2),point(v,offset-w/2),point(v,offset+w/2),point(u,offset+w/2),[0,0,1],col);
     };
     for(let k=0;k<n;k++){
       const from=c.length*k/n,to=c.length*(k+1)/n;
       for(const side of [-1,1])stripe(from,to,side*(half-.065),.025,0xe3e7e7);
       if(edge.roadType!=='oneway')stripe(from,to,0,.035,0xd5b963);
     }
     const offsets=laneMarkOffsets(edge.roadType).flatMap(o=>o===0?[0]:[-o,o]);
     for(let d=.65;d<c.length-.3;d+=1.6)for(const o of offsets)stripe(d,Math.min(d+.75,c.length-.1),o,.026,0xe3e7e7);
     for(let d=4;d<c.length-2;d+=6){
       const t=section(d/c.length);if(t.z>.35&&near(t.q.x,t.q.y,1)&&!pierBlocked(t.q.x,t.q.y))m.box(t.q.x,t.q.y,0,.20,.20,t.z-.10,0x969b9e);
     }
     continue;
   }
   if((map.roadLab||map.freeRoads)&&edge.controlPoints){
     const p=edge.controlPoints,c=buildArcTable(a.x,a.y,p.c1x,p.c1y,p.c2x,p.c2y,b.x,b.y,64);
     const n=Math.max(1,Math.ceil(c.length/1.5));
     let prev=evalCurve(c,0,{});
     for(let k=1;k<=n;k++){
       const q=evalCurve(c,c.length*k/n,{});
       reserve((prev.x+q.x)/2,(prev.y+q.y)/2,Math.abs(q.x-prev.x)+width,Math.abs(q.y-prev.y)+width);
       prev=q;
     }
     if(radius<225)for(let i=2.5;i<c.length-2;i+=4.3){
       if(cut&&(i<cut[0]||i>cut[1]))continue;
       const q=evalCurve(c,i,{});if(!near(q.x,q.y,1))continue;
       m.at(q.x,q.y,Math.atan2(q.dy,q.dx));
       for(const j of [-1,1]){
         if(edge.roadType==='small'&&j===(Math.round((i-2.5)/4.3)%2?1:-1))continue;
         const y=j*(width*.5-.09);
         if(inOpening(q.x-y*m.s,q.y+y*m.c))continue;
         const h=edge.roadType==='small'?.693:1.29;
         m.box(0,y,0,.034,.034,h,0x454f52);
         const arm=Math.min(.37,halfRoad(edge.roadType)*.5);
         m.box(0,y-j*arm/2,h-.035,.045,arm+.035,.035,0x59666c);
         m.box(0,y-j*arm,h-.055,.092,.10,.055,0xffebc2,11);
         m.light(0,y-j*arm,2.49,0,.82);
       }
     }
     continue;
   }
   // A diagonal reserves its corridor, leaving the rest of the block free.
   const dx=b.x-a.x,dy=b.y-a.y,n=dx&&dy?Math.ceil(Math.hypot(dx,dy)/1.5):1;
   for(let k=0;k<n;k++)reserve(a.x+dx*(k+.5)/n,a.y+dy*(k+.5)/n,Math.abs(dx)/n+width,Math.abs(dy)/n+width);
   if(radius<225){
     m.at(a.x,a.y,Math.atan2(b.y-a.y,b.x-a.x));
     const L=Math.hypot(a.x-b.x,a.y-b.y);
     for(let i=2.5;i<L-2;i+=4.3){
       if(cut&&(i<cut[0]||i>cut[1]))continue;
       if(!near(a.x+i*m.c,a.y+i*m.s,1))continue;
       for(const j of [-1,1]){
         const y=j*(width*.5-.09);
         if(edge.roadType==='small'){
           if(j===(Math.round((i-2.5)/4.3)%2?1:-1))continue;
           if(!inOpening(a.x+i*m.c-y*m.s,a.y+i*m.s+y*m.c)){
            m.box(i,y,0,.026,.026,.693,0x454f52);
            m.box(i,y,.693,.074,.074,.048,0xffe8b5,11);
            m.light(i,y*.56,2.49,0,.91);
           }
           continue;
         }
         if(inOpening(a.x+i*m.c-y*m.s,a.y+i*m.s+y*m.c))continue;
         m.box(i,y,0,.034,.034,1.29,0x454f52);
         m.box(i,y-j*.19,1.28,.055,.43,.04,0x59666c);
         m.box(i,y-j*.37,1.26,.092,.19,.055,0xffebc2,11);
         m.light(i,y-j*.53,2.51,0,.82);
       }
     }
   }
 }
 const rich=buildingDetail&&map.lots.length<2500;
 for(const l of map.lots){
   const t=CATALOG[l.key];if(!t||!near(l.x,l.y,24))continue;
   const w=t.plotWidth,h=t.plotHeight,turn=Math.abs(sin(l.angle))>.5;
   if((map.roadLab||map.freeRoads))reserve(l.x,l.y,Math.abs(cos(l.angle))*w+Math.abs(sin(l.angle))*h,Math.abs(sin(l.angle))*w+Math.abs(cos(l.angle))*h);
   else reserve(l.x,l.y,turn?h:w,turn?w:h);
   // Reserve first. Allow room for the castle and the projected sky show.
   if(venues.has(t.kind)&&!near(l.x,l.y,.5*Math.hypot(w,h)+(isFestival(t)?14:isHighStreet(t)&&t.modelTier===3?8:6)))continue;
   // Keep tall residential silhouettes visible even at shallow tilt.
   if(isResidence(t)&&!near(l.x,l.y,.5*Math.hypot(w,h)+(t.key==='home_grand'?15:8)))continue;
   building(m,l,rich,rich&&lod===3,instances,lod);
 }
 // Stable world seeds, clustered groves, and an empty construction corridor.
 m.at(0,0);
 // Keep auto-generated vegetation clear of the new props. Player trees
 // still render independently, and deleting or moving a prop frees its site.
 const decor=visibleDecorations(map.decorations||[],cx,cy,radius,detail);
 for(const {item} of decor)if(!item.kind.startsWith('coast_'))reserve(item.x,item.y,1,1);else{
  const size=item.kind==='coast_beacon'?.75:item.kind==='coast_sorting'?1.6:2.45;
  reserve(item.x,item.y,size,size);
 }
 const occupied=new Set(),tile=(x,y)=>id(Math.floor(x/1.6),Math.floor(y/1.6));
 if(naturalTrees&&!edit&&radius<235){
   const stride=detail?5:8;
   for(let i=Math.floor((cx-radius)/stride);i<=(cx+radius)/stride;i++)for(let j=Math.floor((cy-radius)/stride);j<=(cy+radius)/stride;j++){
     const r=random(seedAt(i,j)^1347);r();r();
     const X=(i+r())*stride,Y=(j+r())*stride;
     if(!land(X,Y))continue;
     const lush=.48+.25*sin(.21*X+.08*Y)+.18*cos(.31*Y-.11*X)+.27*(r()-.5);
     const count=Math.floor(20*Math.max(0,lush-.20));
     for(let k=0;k<count;k++){
       const a=r()*TAU,L=r()*stride*.78,x=X+cos(a)*L,y=Y+sin(a)*L,s=(.48+r()*1.2)*(detail?1:1.5);
       if(hidden.has(cellKey(x,y))||!land(x,y)||ruralParcel(x,y)||map.roadBlocked?.(x,y,s*.83+.22)||blocked(x,y,s*.83+.22)||(!map.naturalOnly&&Math.abs(x-195)<3.6&&y<21))continue;
       occupied.add(tile(x,y));
       if(r()<.13&&detail)palm(m,x,y,0,s*.87,r);else tree(m,x,y,0,s,r,detail);
       // Never consume the parent random stream or change tree positions.
       if(detail&&radius<33&&s>.97){
         const under=random(seedAt(i*41+k,j*23-k));
         for(let b=0;b<3;b++){
           const phase=b*2.24+a;
           shrub(m,x+.32*cos(phase),y+.32*sin(phase),0,.32+.27*under(),
             b===1?0x8caa3f:0x50752e,b===0&&under()<.38?0xf78c7b:0);
         }
       }
     }
   }
   // A second seeded layer keeps established groves and erased cells intact.
   if(!map.roadLab){
    const step=detail?1.62:radius<115?2.35:3.3;
    const limit=detail?5200:6500;
    let planted=0;
    for(let i=Math.floor((cx-radius)/step);i<=(cx+radius)/step&&planted<limit;i++)
     for(let j=Math.floor((cy-radius)/step);j<=(cy+radius)/step&&planted<limit;j++){
      const r=random(seedAt(i,j)^0x51ab99);r();r();
      const x=(i+.08+r()*.84)*step,y=(j+.08+r()*.84)*step;
      const patch=.68+.19*sin(.18*x+.16*y)+.17*cos(.23*y-.12*x);
      if(r()>patch||occupied.has(tile(x,y))||hidden.has(cellKey(x,y))||!land(x,y))continue;
      const urban=avoid.has(id(Math.floor(x/6),Math.floor(y/6)));
      if(!urban&&ruralParcel(x,y)||!map.naturalOnly&&Math.abs(x-195)<4.1&&y<55)continue;
      const size=urban?.49+r()*.56:.67+r()*.96,pad=size*.84+.25;
      if(inOpening(x,y)||blocked(x,y,pad)||map.roadBlocked?.(x,y,pad))continue;
      occupied.add(tile(x,y));planted++;
      if(detail&&r()<.16)palm(m,x,y,0,size*.82,r);
      else tree(m,x,y,0,size,r,detail&&radius<68?1:0);
     }
   }
   // Seed smaller trees in unused urban cells, including previously built cities.
   if(!map.naturalOnly&&!map.roadLab){
    const stride=2.35;
    for(let i=Math.floor((cx-radius)/stride);i<=(cx+radius)/stride;i++)
     for(let j=Math.floor((cy-radius)/stride);j<=(cy+radius)/stride;j++){
      const r=random(seedAt(i,j)^0x659ad);r();r();
      const x=(i+.16+.68*r())*stride,y=(j+.16+.68*r())*stride;
      if(y<21||!avoid.has(id(Math.floor(x/6),Math.floor(y/6)))||hidden.has(cellKey(x,y))||occupied.has(tile(x,y)))continue;
      const s=.5+r()*.55,pad=.83*s+.18;
      if(r()>(detail?.87:.48)||blocked(x,y,pad)||inOpening(x,y)||map.roadBlocked?.(x,y,pad)||!land(x,y))continue;
      if(Math.abs(Math.abs(x-195)-3.26)<1&&y<55)continue;
      occupied.add(tile(x,y));
      tree(m,x,y,0,s,r,detail&&radius<65?1:0);
     }
   }
   if(!map.naturalOnly)for(let i=0;i<=11;i++)for(let j=-1;j<=1;j+=2){
     const x=195+j*3.26,y=22+i*2.95;
     if(!hidden.has(cellKey(x,y))&&y>=21&&y<=53&&land(x,y)&&!blocked(x,y,.83)&&near(x,y,1))palm(m,x,y,0,1.14,random(i+84));
   }
 }
 // Additional greenery uses only owned land. Keep plots buildable and
 // preserve the normal erase tool without adding any saved decorations.
 if(!edit&&!map.naturalOnly&&!map.roadLab&&opened?.size&&radius<225){
   const richTrees=naturalTrees&&detail&&radius<58;
   visitGroveSites(opened,cx,cy,radius,!naturalTrees,random,(x,y,size,r)=>{
     const pad=size*.88+.23,key=tile(x,y);
     if(occupied.has(key)||hidden.has(cellKey(x,y))||inOpening(x,y)||
        blocked(x,y,pad)||map.roadBlocked?.(x,y,pad)||!land(x,y))return;
     occupied.add(key);
     if(richTrees&&r()<.12)palm(m,x,y,0,size*.84,r);
     else tree(m,x,y,0,size,r,richTrees?1:0);
   });
 }
 for(const d of decor)islandDecor(m,d.item,d.detail);
 return {...m.end(),lights:m.lights};
}
export function vehicle(kind=0){
 if(kind===4){
  const m=new Mesh();
  for(let i=0;i<5;i++){
   const x=(i%3-1)*.24,y=i<3?-.11:.1,z=i%2?.22:.16;
   m.box(x,y,.015,.22,.21,z,i%2?0x514640:0x323e3c);
   m.box(x,y,z,.09,.08,.055,0x7d7363);
  }
  return m.end();
 }
 if(kind===1)return legacyTaxi();
 if(kind===2)return legacyF1();
 const m=new Mesh(),paint=0xffffff;
 m.flat(.022,-.014,.004,.64,.309,0x323338,11);
 m.box(0,0,.024,.57,.255,.105,paint,7);
 m.box(0,0,.129,.55,.25,.018,paint,7);
 const glass=0x273945;
 for(const j of [-1,1]){
   m.quad([j*.205,-.117,.145],[j*.205,.117,.145],[j*.116,.105,.224],[j*.116,-.105,.224],[j*.68,0,.73],glass);
   m.quad([-.192,j*.119,.144],[.19,j*.119,.144],[.116,j*.105,.224],[-.116,j*.105,.224],[0,j,.1],glass);
   for(const k of [-1,1])m.box(j*.18,k*.119,.009,.10,.04,.063,0x17191c);
   m.box(.269,j*.085,.102,.025,.062,.03,0xfffdee);
   m.box(-.28,j*.085,.094,.018,.071,.041,0xe2472b);
 }
 m.box(0,0,.22,.24,.214,.015,paint,7);
 return m.end();
}

// Legacy SM City v7.4.4 low-detail taxi and F1 silhouettes, adapted from
// dist/renderer3d.js to R29's XY-ground coordinate system and lane envelope.
function legacyVehicleBuilder(sx,sy,sz,base){
 const m=new Mesh();
 const box=(paint,x,y,z,l,h,w)=>{
   const col=parseInt(paint.slice(1),16),mat=col===0xffffff?7:0;
   m.box(x*sx,z*sy,Math.max(0,(y-h/2-base)*sz),l*sx,w*sy,h*sz,col,mat);
 };
 const wedge=(x0,x1,y0,y1,w0,w1)=>{
   const point=(x,y,z)=>[x*sx,z*sy,(y-base)*sz],a=point(x0,y0,-w0/2),b=point(x0,y0,w0/2),c=point(x1,y0,w1/2),d=point(x1,y0,-w1/2),e=point(x0,y1,-w0/2),f=point(x0,y1,w0/2),g=point(x1,y1,w1/2),h=point(x1,y1,-w1/2);
   for(const [A,B,C,D,N] of [[e,h,g,f,[0,0,1]],[a,d,h,e,[0,-1,0]],[b,f,g,c,[0,1,0]],[a,e,f,b,[-1,0,0]],[d,c,g,h,[1,0,0]]])m.quad(A,B,C,D,N,0xffffff,7);
 };
 return {m,box,wedge};
}
function legacyTaxi(){
 const {m,box}=legacyVehicleBuilder(.96,.96,.96,.063);
 box('#ffffff',0,.169,0,.600,.106,.263);
 box('#ffffff',-.026,.274,0,.330,.125,.224);
 box('#ffffff',-.237,.224,0,.132,.052,.239);
 box('#ffffff',.234,.219,0,.126,.044,.237);
 box('#274353',-.026,.292,0,.322,.073,.227);
 box('#ffffff',-.026,.361,0,.282,.014,.220);
 box('#f8faf5',-.026,.402,0,.117,.051,.090);
 box('#162735',.298,.178,0,.014,.054,.156);
 box('#d54546',-.307,.202,0,.011,.031,.219);
 for(const sign of [-1,1]){
   box('#192b35',-.026,.203,sign*.133,.018,.067,.007);
   box('#182a36',-.026,.412,sign*.048,.091,.023,.006);
   for(const xx of [-.186,.184])box('#17232c',xx,.112,sign*.144,.093,.098,.053);
   box('#fff2cb',.309,.212,sign*.085,.010,.033,.050);
 }
 return m.end();
}
function legacyF1(){
 const {m,box,wedge}=legacyVehicleBuilder(.72,.61,.96,.076);
 wedge(-.29,.055,.135,.202,.175,.158);
 wedge(.048,.373,.142,.194,.139,.032);
 box('#ffffff',-.185,.180,0,.245,.075,.158);
 box('#17212c',-.23,.124,0,.27,.024,.186);
 box('#0a1722',-.095,.249,0,.190,.012,.116);
 box('#f4f8ff',-.115,.274,0,.065,.065,.065);
 box('#121c27',-.070,.308,0,.138,.015,.016);
 box('#ffffff',-.244,.268,0,.076,.081,.112);
 box('#ffffff',.386,.114,0,.090,.025,.375);
 box('#19232e',.423,.104,0,.028,.013,.404);
 box('#ffffff',.326,.134,0,.041,.013,.321);
 box('#18212d',-.392,.319,0,.102,.022,.355);
 box('#ffffff',-.375,.337,0,.080,.014,.321);
 for(const sign of [-1,1]){
   box('#ffffff',-.085,.184,sign*.110,.288,.056,.085);
   box('#e4be79',-.095,.216,sign*.131,.258,.008,.015);
   box('#101a2b',.13,.167,sign*.064,.185,.018,.023);
   box('#d1faff',.378,.135,sign*.135,.042,.012,.064);
   box('#f72d49',-.441,.319,sign*.126,.009,.021,.079);
   box('#1b2734',-.044,.207,sign*.158,.068,.029,.024);
   box('#222b38',-.115,.127,sign*.154,.256,.016,.053);
   box('#141d27',.382,.135,sign*.196,.106,.056,.013);
   box('#17212a',-.393,.307,sign*.175,.110,.084,.015);
   box('#253544',-.342,.244,sign*.086,.022,.137,.016);
   // Round slick tyres, bevelled shoulders and recessed alloy hubs.
   for(const [xx,rx,rz,width] of [[.292,.17*.72/2,.077*.96/2,.069*.61],[-.277,.19*.72/2,.085*.96/2,.071*.61]]){
     const x=xx*.72,y=.213*.61,z=(.119-.076)*.96,n=20;
     const p=(a,r,d)=>[x+Math.cos(a)*rx*r,sign*(y+d*width/2),z+Math.sin(a)*rz*r];
     const face=(a,b,c,d,normal,col)=>m.quad(...(sign>0?[a,b,c,d]:[d,c,b,a]),normal,col);
     for(let k=0;k<n;k++){
       const a=k*2*Math.PI/n,b=(k+1)*2*Math.PI/n,t=(a+b)/2;
       const nx=Math.cos(t)/rx,nz=Math.sin(t)/rz,l=Math.hypot(nx,nz);
       const normal=[nx/l,0,nz/l],out=[0,sign,0];
       face(p(a,1,-.78),p(b,1,-.78),p(b,1,.78),p(a,1,.78),normal,0x151a20);
       face(p(a,.91,-1),p(b,.91,-1),p(b,1,-.78),p(a,1,-.78),[normal[0]*.707,-sign*.707,normal[2]*.707],0x20262e);
       face(p(a,1,.78),p(b,1,.78),p(b,.91,1),p(a,.91,1),[normal[0]*.707,sign*.707,normal[2]*.707],0x252b32);
       face(p(a,.91,1),p(b,.91,1),p(b,.60,1),p(a,.60,1),out,0x111820);
       face(p(a,.60,1),p(b,.60,1),p(b,.49,1),p(a,.49,1),out,0xa7b4c1);
       face(p(a,.49,1),p(b,.49,1),p(b,.18,1),p(a,.18,1),out,k%4===0?0x8999a8:0x303c49);
       face(p(a,.18,1),p(b,.18,1),p(b,0,1),p(a,0,1),out,0xc3cbd3);
       face(p(b,.91,-1),p(a,.91,-1),p(a,0,-1),p(b,0,-1),[0,-sign,0],0x171e27);
     }
   }
 }
 return m.end();
}

// Immutable phase meshes; local +Y faces the approaching driver.
export function trafficSignal(phase,smart=false){
 const m=new Mesh();
 if(smart){
  const oct=(x,y,z,r0,r1,h,color,mat=0)=>{
   const pt=(i,r,z)=>[x+r*cos((i+.5)*TAU/8),y+r*sin((i+.5)*TAU/8),z];
   for(let i=0;i<8;i++){const a=(i+1)*TAU/8;m.quad(pt(i,r0,z),pt(i+1,r0,z),pt(i+1,r1,z+h),pt(i,r1,z+h),[cos(a),sin(a),0],color,mat);}
   for(let i=0;i<8;i+=2)m.quad([x,y,z+h],pt(i,r1,z+h),pt(i+1,r1,z+h),pt(i+2,r1,z+h),[0,0,1],color,mat);
  };
  const graphite=0x292d3b,armor=0x414759,active=[0xff1745,0xffb51f,0x36f655][phase]||0xff1745;
  // Suspended controller with one face per approach and no post in traffic.
  oct(0,0,1.32,.11,.17,.06,graphite);
  oct(0,0,1.38,.17,.17,.045,0x45e7fb,11);
  oct(0,0,1.425,.17,.15,.14,armor);
  oct(0,0,1.565,.15,.095,.045,graphite);
  oct(0,0,1.61,.072,.072,.012,0x65eaff,11);
  m.box(0,.235,1.424,.065,.22,.072,graphite);
  oct(0,.35,1.354,.081,.113,.05,graphite);
  oct(0,.35,1.404,.106,.106,.14,active,11);
  oct(0,.35,1.544,.113,.087,.033,armor);
  oct(0,.35,1.577,.08,.08,.012,active,11);
  return m.end();
 }
 m.box(0,0,.055,.12,.12,.12,0xc9c8b5);
 m.box(0,0,.10,.076,.076,1.50,0x3e5356);
 m.box(0,0,.15,.106,.106,.16,0xa8b8ae);
 m.box(0,0,.447,.084,.084,.085,0xe5dfc9);
 m.box(0,0,1.225,.29,.105,.69,0xd0ae64);
 m.box(0,.018,1.25,.245,.14,.64,0x203337);
 const active=[0xff6855,0xffd56b,0x9eeb96],dim=[0x4d302e,0x494230,0x2b473f];
 m.flat(0,0,1.918,.10,.065,active[phase]||active[0],11);
 for(let i=0;i<3;i++){
   const z=[1.76,1.57,1.38][i],color=phase===i?active[i]:dim[i];
   m.box(0,.10,z+.05,.16,.14,.035,0x17292e);
   const center=[0,.105,z],point=k=>[.057*Math.cos(k*Math.PI/4),.105,z+.057*Math.sin(k*Math.PI/4)];
   for(let k=0;k<8;k+=2)m.quad(center,point(k),point(k+1),point(k+2),[0,1,0],color,11);
 }
 return m.end();
}
