import {frontageRow,roadFootprints,plotTouchesRoad,CURB} from './grid.js?v=r44.1';
// Sparse road-local zoning. Geometry is independent of DOM and the traffic worker.
export function buildRoadZones(map, isLand, widthFor, depth=4) {
  const nodes=new Map(map.nodes.map(n=>[n.id,n])), arms=new Map(map.nodes.map(n=>[n.id,[]]));
  const roads=[];
  for(const edge of map.edges){
    const a=nodes.get(edge.startNodeId),b=nodes.get(edge.endNodeId);
    if(!a||!b)continue;
    const length=Math.hypot(b.x-a.x,b.y-a.y);if(length<1e-8)continue;
    const dx=(b.x-a.x)/length,dy=(b.y-a.y)/length,r=widthFor(edge.roadType)+CURB;
    const road={edge,a,b,length,dx,dy,r};roads.push(road);
    arms.get(a.id).push({road,dx,dy});
    arms.get(b.id).push({road,dx:-dx,dy:-dy});
  }
  roads.sort((a,b)=>a.edge.id-b.edge.id);
  const box=(x,y,dx,dy,w,h)=>{
    const ex=Math.abs(dx)*w+Math.abs(dy)*h,ey=Math.abs(dy)*w+Math.abs(dx)*h;
    return {x,y,dx,dy,w,h,left:x-ex,right:x+ex,top:y-ey,bottom:y+ey};
  };
  const corners=b=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>({x:b.x+b.dx*b.w*u-b.dy*b.h*v,y:b.y+b.dy*b.w*u+b.dx*b.h*v}));
  function overlaps(a,b){
    const dx=b.x-a.x,dy=b.y-a.y;
    for(const k of [a,b]){
      const o=k===a?b:a,c=Math.abs(k.dx*o.dx+k.dy*o.dy),s=Math.abs(k.dx*o.dy-k.dy*o.dx);
      if(Math.abs(dx*k.dx+dy*k.dy)>=k.w+o.w*c+o.h*s-1e-7||
        Math.abs(dy*k.dx-dx*k.dy)>=k.h+o.w*s+o.h*c-1e-7)return false;
    }
    return true;
  }
  const buckets=new Map(),size=16;
  function keys(b){
    const list=[];
    for(let y=Math.floor(b.top/size);y<=Math.floor(b.bottom/size);y++)
      for(let x=Math.floor(b.left/size);x<=Math.floor(b.right/size);x++)list.push(x+':'+y);
    return list;
  }
  function insert(b){for(const key of keys(b)){if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(b);}}
  function blocked(b){const seen=new Set();for(const key of keys(b))for(const o of buckets.get(key)||[]){if(seen.has(o))continue;seen.add(o);if(overlaps(b,o))return true;}return false;}
  for(const road of roads){
    const {a,b,dx,dy,r,length}=road;
    insert(box((a.x+b.x)/2,(a.y+b.y)/2,dx,dy,length/2,r));
  }
  function endClear(id){
    const list=arms.get(id)||[];
    if(list.length===2 && list[0].dx*list[1].dx+list[0].dy*list[1].dy<-.999999 &&
      Math.abs(list[0].road.r-list[1].road.r)<1e-7)return 0;
    return Math.max(2.6,...list.map(a=>a.road.r+.6));
  }
  // Node clearances also protect the intersection interior, including diagonal corners.
  for(const [id,list] of arms){
    if(list.length<2||endClear(id)===0)continue;
    const n=nodes.get(id),r=Math.max(...list.map(a=>a.road.r))+.245;
    insert(box(n.x,n.y,1,0,r,r));
  }
  const cells=[];
  const footprint=roadFootprints(map);
  for(let row=0;row<depth;row++){
    for(const road of roads){
      const {edge,a,b,dx,dy,r,length}=road;
      const from=Math.ceil(endClear(a.id)),to=Math.floor(length-endClear(b.id)+1e-7);
      for(let col=from;col<to;col++){
        for(const side of [-1,1]){
          // Axis-aligned roads retain integer world cell boundaries; other
          // straight directions can use the same road-local coordinate basis.
          const offset=frontageRow(edge.roadType)+row+.5,s=col+.5;
          const cell=box(a.x+dx*s-dy*side*offset,a.y+dy*s+dx*side*offset,dx,dy,.5,.5);
          if(!corners(cell).every(isLand)||!isLand(cell)||blocked(cell)||plotTouchesRoad(cell.left,cell.top,cell.right-cell.left,cell.bottom-cell.top,footprint))continue;
          Object.assign(cell,{edgeId:edge.id,side,row,col,angle:Math.atan2(dy*side,dx*side),
            id:[edge.id,side,row,col].join(':')});
          cells.push(cell);insert(cell);
        }
      }
    }
  }
  const chunks=new Map();
  for(const cell of cells)for(const key of keys(cell)){if(!chunks.has(key))chunks.set(key,[]);chunks.get(key).push(cell);}
  return {cells,chunks,chunkSize:size};
}

export function drawRoadZones(c,w,h,scale,zones){
  if(!zones||!zones.cells.length)return;
  const inverse=c.getTransform().inverse(),corners=[[0,0],[w,0],[0,h],[w,h]].map(([x,y])=>inverse.transformPoint({x,y}));
  const left=Math.min(...corners.map(p=>p.x)),right=Math.max(...corners.map(p=>p.x));
  const top=Math.min(...corners.map(p=>p.y)),bottom=Math.max(...corners.map(p=>p.y));
  const seen=new Set(),visible=[],size=zones.chunkSize;
  for(let y=Math.floor(top/size);y<=Math.floor(bottom/size);y++)
    for(let x=Math.floor(left/size);x<=Math.floor(right/size);x++)
      for(const p of zones.chunks.get(x+':'+y)||[]){
        if(seen.has(p)||p.right<left||p.left>right||p.bottom<top||p.top>bottom)continue;
        seen.add(p);visible.push(p);
      }
  if(!visible.length)return;
  c.beginPath();
  for(const p of visible){
    for(const [i,[u,v]] of [[-1,-1],[1,-1],[1,1],[-1,1]].entries()){
      const x=p.x+p.dx*p.w*u-p.dy*p.h*v,y=p.y+p.dy*p.w*u+p.dx*p.h*v;
      if(i)c.lineTo(x,y);else c.moveTo(x,y);
    }
    c.closePath();
  }
  c.fillStyle='rgba(224,239,193,.38)';c.fill();
  // At island overview the zone band stays visible without noisy subpixel lines.
  if(scale>=3){c.lineWidth=.65/scale;c.strokeStyle='rgba(55,92,61,.52)';c.stroke();}
}
