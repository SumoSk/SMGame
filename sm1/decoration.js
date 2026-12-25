import {COASTAL,coastalMesh} from './coastal-decor.js?v=r44.19';
const coastalKeys=new Set(COASTAL.map(t=>t.key));
import data from './decoration-models.js?v=r44.19';
import {extraDecorationModels} from './extra-decoration-models.js?v=r44.21';
const extraModels=extraDecorationModels();
// Original SM1 model recipes, pre-extracted from the supplied renderer.
// Only static atlas geometry is produced; no traffic/parking/citizen mutations.
export const DECORATION_KEYS=Object.freeze([...Object.keys(data.models),...Object.keys(extraModels),...coastalKeys]);
export const MAX_DECORATIONS=4000,MAX_HIDDEN_CELLS=6000;
// Legacy atlas recipes are authored in metres; the simulation uses 0.125 world units per metre.
// Newly restored extraModels already apply this conversion in their recipe helper.
export const LEGACY_DECORATION_WORLD_SCALE=.125;
export const hasDecoration=k=>coastalKeys.has(k)||Object.hasOwn(data.models,k)||Object.hasOwn(extraModels,k);
export const cellKey=(x,y)=>`${Math.floor(x)}:${Math.floor(y)}`;
export function decorationPoint(p,snap){return {x:snap?Math.floor(p.x)+.5:Math.round(p.x*100)/100,y:snap?Math.floor(p.y)+.5:Math.round(p.y*100)/100};}
export function validDecorationState(map){
 const a=map.decorations??[],hidden=map.hiddenDecorCells??[];
 return Array.isArray(a)&&a.length<=MAX_DECORATIONS&&a.every(t=>t&&Number.isFinite(t.x)&&Number.isFinite(t.y)&&Math.abs(t.x)<1e4&&Math.abs(t.y)<1e4&&hasDecoration(t.kind)&&Number.isInteger(t.rotation)&&t.rotation>=0&&t.rotation<4)&&Array.isArray(hidden)&&hidden.length<=MAX_HIDDEN_CELLS&&hidden.every(k=>typeof k==='string'&&/^-?\d{1,5}:-?\d{1,5}$/.test(k));
}
const costs=Object.fromEntries([['near',data.models],['far',data.farModels]].map(([key,models])=>[key,Object.fromEntries(Object.entries(models).map(([kind,instances])=>[kind,instances.reduce((n,[id])=>n+data.geos[id].p.length/3,0)]))]));
for(const [kind,instances] of Object.entries(extraModels)){const vertices=instances.reduce((n,[id])=>n+data.geos[id].p.length/3,0);costs.near[kind]=vertices;costs.far[kind]=vertices;}
// Count vertices with the same recipes used for the two levels of detail.
for(const key of coastalKeys)for(const detail of [false,true]){
 let vertices=0;
 coastalMesh({box(){vertices+=20;},quad(){vertices+=4;},light(){}},key,detail);
 costs[detail?'near':'far'][key]=vertices;
}
// Explicit atlas budget prevents dense stacked decorations exhausting tablet memory.
// Never delete saved decorations: prefer nearby objects and original far-detail models.
export function visibleDecorations(items,cx,cy,radius,detail,budget=450000){
 const visible=items.filter(d=>Math.abs(d.x-cx)<radius+12&&Math.abs(d.y-cy)<radius+12);
 if(visible.reduce((n,d)=>n+(costs[detail?'near':'far'][d.kind]||0),0)>budget)visible.sort((a,b)=>((a.x-cx)**2+(a.y-cy)**2)-((b.x-cx)**2+(b.y-cy)**2));
 const out=[];
 for(const item of visible){let high=!!detail,cost=costs[high?'near':'far'][item.kind];if(!cost)continue;if(cost>budget&&high){high=false;cost=costs.far[item.kind];}if(cost>budget)continue;budget-=cost;out.push({item,detail:high});}
 return out;
}
export function appendDecoration(mesh,item,detail=true){
 if(coastalKeys.has(item.kind)){
  mesh.at(item.x,item.y,-item.rotation*Math.PI/2);
  coastalMesh(mesh,item.kind,detail);
  mesh.at(0,0);return;
 }
 const a=item.rotation*Math.PI/2,c=Math.cos(a),s=Math.sin(a),legacy=Object.hasOwn(data.models,item.kind),modelScale=legacy?LEGACY_DECORATION_WORLD_SCALE:1,instances=(detail?data.models:data.farModels)[item.kind]||extraModels[item.kind];if(!instances)return;
 for(const [id,m,n,col] of instances){
  const g=data.geos[id],count=g.p.length/3,offset=mesh.n/12;
  if(mesh.n+count*12>mesh.v.length){const b=new Float32Array(Math.max(mesh.n+count*12,mesh.v.length*2));b.set(mesh.v);mesh.v=b;}
  if(mesh.m+g.i.length>mesh.i.length){const b=new Uint32Array(Math.max(mesh.m+g.i.length,mesh.i.length*2));b.set(mesh.i);mesh.i=b;}
  const v=mesh.v;
  for(let j=0;j<g.p.length;j+=3){
   const x=g.p[j],y=g.p[j+1],z=g.p[j+2],u=(m[0]*x+m[4]*y+m[8]*z+m[12])*modelScale,h=(m[1]*x+m[5]*y+m[9]*z+m[13])*modelScale,w=(m[2]*x+m[6]*y+m[10]*z+m[14])*modelScale;
   const nx=g.n[j],ny=g.n[j+1],nz=g.n[j+2],nu=n[0]*nx+n[3]*ny+n[6]*nz,nh=n[1]*nx+n[4]*ny+n[7]*nz,nw=n[2]*nx+n[5]*ny+n[8]*nz,L=Math.hypot(nu,nh,nw)||1;
   let k=mesh.n;v[k++]=item.x+c*u+s*w;v[k++]=item.y-s*u+c*w;v[k++]=h;
   v[k++]=(c*nu+s*nw)/L;v[k++]=(-s*nu+c*nw)/L;v[k++]=nh/L;v[k++]=col[0];v[k++]=col[1];v[k++]=col[2];v[k++]=0;v[k++]=0;v[k++]=0;mesh.n=k;
  }
  // THREE (X, Y-up, Z) becomes Andaman (X, Z, Y-up), which reverses winding.
  for(let j=0;j<g.i.length;j+=3){mesh.i[mesh.m++]=offset+g.i[j];mesh.i[mesh.m++]=offset+g.i[j+2];mesh.i[mesh.m++]=offset+g.i[j+1];}
 }
}
export function strokePoints(start,end,brush=false){
 const steps=Math.max(Math.abs(end.x-start.x),Math.abs(end.y-start.y)),count=Math.max(1,Math.ceil(steps/(brush?1:2))),out=[],seen=new Set();
 for(let i=0;i<=Math.min(400,count);i++){
  const x=Math.round(start.x+(end.x-start.x)*i/count),y=Math.round(start.y+(end.y-start.y)*i/count);
  const add=(x,y)=>{const key=cellKey(x,y);if(!seen.has(key)){seen.add(key);out.push({x,y});}};
  if(!brush)add(x,y);else for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)if(dx*dx+dy*dy<=4&&(i+dx*5+dy*3)%3!==0)add(x+dx,y+dy);
 }
 return out;
}
