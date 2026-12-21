import {isHighStreet,highStreet} from './high-street.js?v=r44.19';
import {isResidence,drawResidence,residentialBounds} from './residences.js?v=r44.19';
import {drawFestival,isFestival} from './festival.js?v=r44.19';
import {drawCampus} from './campus.js?v=r44.19';
// R39 venues. Axes: x across frontage, y from garden to street, z up.
// 8 m per world unit, matching the R34 tower terrace and a .56-unit sedan.
export const METRE=.125;
export const venues=new Set(['shop','factory','restaurant','mall','pub','park']);
const labels=['WORKS','ASSEMBLY','GALLERIA','GRAND MALL','CAFE','KITCHEN','FOOD GARDEN','VELVET','LOCAL PUB','LIVE HOUSE','NOVA','BAR'];
export function signAtlas(){
 const c=document.createElement('canvas');c.width=512;c.height=1024;
 const g=c.getContext('2d');g.fillStyle='black';g.fillRect(0,0,512,1024);
 g.textAlign='center';g.textBaseline='middle';g.fillStyle='white';
 g.font='900 46px Arial, sans-serif';
 labels.forEach((s,i)=>{
  g.save();g.translate(256,32+64*i);g.scale(449/g.measureText(s).width,1);
  g.fillText(s,0,1);g.restore();
 });
 return c;
}
export function venueBounds(t){
 if(isResidence(t))return residentialBounds(t);
 if(t.compactCottage)return {w:2.89,back:-1.45,front:-.24};
 const half=t.plotHeight/2;
 return {w:t.plotWidth-1.91,back:t.parkingZoneDepth+.06-half,front:t.frontageV-.465-half};
}
export function drawVenue(m,t,detail,close,shrub,tree,palm,rng,distant=false){
 if(isResidence(t))return drawResidence(m,t,distant?0:close?3:detail?2:1,shrub,tree,palm,rng);
 const bounds=venueBounds(t),lod=distant?0:close?3:detail?2:1;
 if(isFestival(t))return drawFestival(m,t,bounds,lod,shrub,tree,rng);
 if(isHighStreet(t))return highStreet(m,t,bounds,lod,shrub,palm,rng);
 if(t.kind==='factory')return drawCampus(m,t,bounds,lod,shrub,tree,palm,rng);
}
