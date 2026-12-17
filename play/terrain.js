import {drawGrid} from './grid.js?v=r17';
import {visibleTiles} from './world-tiles.js?v=tiles1';
import {coast,islandScale,landfall} from './phuket-coast.js?v=island4';

const island=new Path2D();
coast.forEach(([x,y],i)=>i?island.lineTo(x,y):island.moveTo(x,y));
island.closePath();
const mainland=new Path2D();
mainland.moveTo(159,-18);
mainland.bezierCurveTo(164,-13,173,-10,178,-7);
mainland.bezierCurveTo(186,-5,189,2,196,1);
mainland.bezierCurveTo(210,0,211,-10,225,-12);
mainland.bezierCurveTo(238,-21,215,-39,199,-40);
mainland.bezierCurveTo(183,-42,166,-30,159,-18);
mainland.closePath();
// Cache only the transparent, immutable land art. Water is composited at
// the viewport's original gradient in the warp shader, never baked into tiles.
const SIZE=512,GUTTER=2,MAX_TILES=32;
const tiles=new Map();let styleKey='';
function paintLand(c,w,h,dpr,ox,oy,scale,tilt,yaw,showGrid){
    c.setTransform(dpr*scale,0,0,dpr*scale*tilt,dpr*ox,dpr*oy);
    c.rotate(yaw);
    c.lineJoin='round';
    for (const land of [mainland,island]) {
      for (const [width,color] of [[13,'#81b8b8'],[7,'#a3cbbe'],[3.5,'#d7e4ca'],[2.2,'#e8d9ad']]) {
        c.strokeStyle=color;c.lineWidth=width;c.stroke(land);
      }
      const green=c.createLinearGradient(125,0,285,230);
      green.addColorStop(0,'#a7bf83');green.addColorStop(.52,'#c4ce93');green.addColorStop(1,'#a5bc82');
      c.fillStyle=green;c.fill(land);
      c.save();c.clip(land);
      if (land===island) {
        c.translate(landfall.x,landfall.y);c.scale(islandScale,islandScale);c.translate(-landfall.x,-landfall.y);
      }
      for (const [x,y,rx,ry] of [[151,60,20,43],[166,144,29,65],[183,230,20,51],[176,-27,26,16]]) {
        c.save();c.translate(x,y);c.rotate(-.18);c.scale(rx,ry);
        const hill=c.createRadialGradient(-.2,-.15,.07,0,0,1);
        hill.addColorStop(0,'#768f6080');hill.addColorStop(.72,'#8aa56860');hill.addColorStop(1,'#93ab7100');
        c.fillStyle=hill;c.fillRect(-1,-1,2,2);c.restore();
      }
      c.restore();
    }
    if(showGrid){
      c.save();c.clip(island);drawGrid(c,w,h,scale,[]);c.restore();
    }
    // Bridge footings and deck sit below the continuous eight-lane road.
    c.fillStyle='#4a787b';for(let y=2;y<20;y+=4)c.fillRect(192.35,y,5.3,.65);
    c.fillStyle='#d7d4bb';c.fillRect(192.7,0,4.6,21);
  c.resetTransform();
}
export function terrain(ctx,w,h,dpr,ox,oy,scale,tilt,yaw,showGrid=false){
 const key=[dpr,scale,tilt,yaw,showGrid].join('/');
 if(key!==styleKey){tiles.clear();styleKey=key;}
 const W=ctx.canvas.width,H=ctx.canvas.height;
 ctx.resetTransform();ctx.clearRect(0,0,W,H);
 for(const p of visibleTiles(W,H,ox*dpr,oy*dpr,SIZE)){
  const k=p.x+'/'+p.y;let tile=tiles.get(k);
  if(tile){tiles.delete(k);tiles.set(k,tile);}
  else{
   tile=document.createElement('canvas');tile.width=tile.height=SIZE+GUTTER*2;
   paintLand(tile.getContext('2d'),tile.width,tile.height,dpr,(GUTTER-p.x*SIZE)/dpr,(GUTTER-p.y*SIZE)/dpr,scale,tilt,yaw,showGrid);
   tiles.set(k,tile);
   if(tiles.size>MAX_TILES){const oldest=tiles.keys().next().value;tiles.delete(oldest);}
  }
  ctx.drawImage(tile,GUTTER,GUTTER,SIZE,SIZE,p.dx,p.dy,SIZE,SIZE);
 }
}
