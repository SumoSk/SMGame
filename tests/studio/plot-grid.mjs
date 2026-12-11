import {plotGrid} from '../../studio/plot-grid.js';
import {CATALOG,lotPoint} from '../../studio/registry.js';
for(const t of Object.values(CATALOG)){
 const w=t.plotWidth,h=t.plotHeight,g=plotGrid(w,h);
 if(g.inner.length/6!==w+h-2||g.border.length!==24||![...g.inner,...g.border,...g.outerCenter].every(Number.isInteger))throw Error(t.key+' grid');
 for(const [u,v] of [[0,0],[w,h],[1,1]]){const p=lotPoint({key:t.key,x:0,y:0,rotation:0},u,v);if(p.x-.5!==u||p.y-.5!==v)throw Error(t.key+' coordinate');}
}
