// A plot cell spans [x,x+1] × [y,y+1]. Roads run along its boundaries.
import {halfRoad} from '../core/plots.js?v=gw4ghost';
import {buildStraightCurve,buildArcTable,evalCurve} from '../core/math-curves.js?v=gw4ghost';
import {junctionArt,terminalArc} from '../render/road-art.js?v=ground43';

export function gridPoint(p) {
  return {x:Math.round(p.x),y:Math.round(p.y)};
}

export function roadEnd(anchor,point) {
  const p=gridPoint(point);
  return Math.abs(p.x-anchor.x)>=Math.abs(p.y-anchor.y)
    ? {x:p.x,y:anchor.y} : {x:anchor.x,y:p.y};
}

// The world grid uses integer cell boundaries, while road surfaces use real widths.
export const CURB=.14;
const EPS=1e-8;
// Road-local frontage grid: eighth-cell offset from the integer centerline.
// Keep 8-lane placement unchanged, reclaim unused land along 2/4-lane roads.
export const frontageRow=type=>Math.ceil((halfRoad(type)+CURB-1e-8)*8)/8;
function footprintPolygon(points,edgeId=null){
  return {edgeId,left:Math.floor(Math.min(...points.map(p=>p[0]))),right:Math.ceil(Math.max(...points.map(p=>p[0]))),
    top:Math.floor(Math.min(...points.map(p=>p[1]))),bottom:Math.ceil(Math.max(...points.map(p=>p[1]))),points};
}
// Sparse polygon footprints match the very same junction geometry used by the renderer.
export function roadFootprints(map) {
  const nodes=new Map(map.nodes.map(n=>[n.id,n])),curves=new Map(),result=[];
  for(const e of map.edges){
    const a=nodes.get(e.startNodeId),b=nodes.get(e.endNodeId);
    if(!a||!b)continue;
    const p=e.controlPoints;curves.set(e.id,p?buildArcTable(a.x,a.y,p.c1x,p.c1y,p.c2x,p.c2y,b.x,b.y,64):buildStraightCurve(a.x,a.y,b.x,b.y));
  }
  const art=junctionArt(map,curves),trims=new Map();
  for(const layout of art.layouts.values())for(const port of layout.ports){
    const range=trims.get(port.edge.id)||[0,port.curve.length];
    if(port.start)range[0]=port.extent;else range[1]=port.curve.length-port.extent;
    trims.set(port.edge.id,range);
  }
  for(const e of map.edges){
    const c=curves.get(e.id);if(!c||c.length<EPS)continue;
    const [lo,hi]=trims.get(e.id)||[0,c.length],r=halfRoad(e.roadType)+CURB;
    // Allow for the model base and the chord error on the inside of a curve.
    const margin=((map.roadLab||map.freeRoads)&&e.controlPoints) ? .08 : 0;
    const at=(d,o)=>{const p=evalCurve(c,d,{});return [p.x-p.dy*o,p.y+p.dx*o];};
    if(hi>lo){const n=c.kind==='straight'?1:Math.max(8,Math.min(512,Math.ceil((hi-lo)/.35)));const points=[];for(let i=0;i<=n;i++)points.push(at(lo+(hi-lo)*i/n,r+margin));for(let i=n;i>=0;i--)points.push(at(lo+(hi-lo)*i/n,-r-margin));result.push({...footprintPolygon(points,e.id),startTrim:lo,endTrim:c.length-hi});}
  }
  for(const n of map.nodes){
    const layout=art.layouts.get(n.id),arms=art.arms.get(n.id)||[];
    if(layout)result.push(footprintPolygon(layout.curb));
    else if(arms.length===1)result.push(footprintPolygon(terminalArc(n,arms[0],arms[0].r+CURB)));
  }
  return result;
}
// Clip to a cell/plot rectangle. Positive area only: touching a boundary is legal.
function clipPolygon(points,axis,limit,greater){
  const out=[],inside=p=>greater?p[axis]>=limit:p[axis]<=limit;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],u=inside(a),v=inside(b);
    if(u)out.push(a);
    if(u!==v){const t=(limit-a[axis])/(b[axis]-a[axis]);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
  }
  return out;
}
export function plotTouchesRoad(x,y,width,height,footprints,exceptEdge=null) {
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return true;
  return footprints.some(r=>{
    if(exceptEdge!==null && r.edgeId===exceptEdge)return false;
    if(x>=r.right||x+width<=r.left||y>=r.bottom||y+height<=r.top)return false;
    if(!r.points)return true;
    let p=r.points;
    for(const [axis,limit,greater] of [[0,x,true],[0,x+width,false],[1,y,true],[1,y+height,false]]){
      p=clipPolygon(p,axis,limit,greater);if(p.length<3)return false;
    }
    let area=0;
    for(let k=1;k<p.length-1;k++)area+=(p[k][0]-p[0][0])*(p[k+1][1]-p[0][1])-(p[k][1]-p[0][1])*(p[k+1][0]-p[0][0]);
    return Math.abs(area)>EPS;
  });
}
// A building's anchor is its minimum world corner, not its model center.
// Odd-width buildings consequently have half-cell centers; even widths have integer centers.
export function gridPlot(point,width,height,quarterTurns=0){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||!Number.isInteger(quarterTurns)||!Number.isFinite(point?.x)||!Number.isFinite(point?.y))return null;
  const turn=((quarterTurns%4)+4)%4, w=turn%2?height:width,h=turn%2?width:height;
  const x=Math.round(point.x-w/2),y=Math.round(point.y-h/2);
  return {x,y,width:w,height:h,centerX:x+w/2,centerY:y+h/2,angle:turn*Math.PI/2};
}

export function drawGrid(c,w,h,scale,footprints) {
  const inverse=c.getTransform().inverse();
  const corners=[[0,0],[w,0],[0,h],[w,h]].map(([x,y])=>inverse.transformPoint({x,y}));
  const left=Math.floor(Math.min(...corners.map(p=>p.x))),right=Math.ceil(Math.max(...corners.map(p=>p.x)));
  const top=Math.floor(Math.min(...corners.map(p=>p.y))),bottom=Math.ceil(Math.max(...corners.map(p=>p.y)));
  c.fillStyle='rgba(74,86,70,.16)';
  for(const r of footprints) {
    if(r.right>left && r.left<right && r.bottom>top && r.top<bottom)
      if(r.points){c.beginPath();r.points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill();}else c.fillRect(r.left,r.top,r.right-r.left,r.bottom-r.top);
  }
  // Always snap at one unit, even when only larger grid squares are visible.
  let stride=1;
  while(scale*stride<3.5) stride*=5;
  for(const [step,opacity] of [[stride,.36],[stride*5,.50]]) {
    c.beginPath();
    for(let x=Math.ceil(left/step)*step;x<=right;x+=step){c.moveTo(x,top);c.lineTo(x,bottom);}
    for(let y=Math.ceil(top/step)*step;y<=bottom;y+=step){c.moveTo(left,y);c.lineTo(right,y);}
    c.strokeStyle='rgba(245,248,219,'+opacity+')';c.lineWidth=.8/scale;c.stroke();
  }
}
