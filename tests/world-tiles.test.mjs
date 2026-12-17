import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleTiles,overlayBounds} from '../play/world-tiles.js';
test('integer device-pixel tiles cover viewport and reuse world addresses during pan',()=>{for(const [w,h] of [[320,200],[956,440],[1434,660],[1920,1080]])for(const x of [-1200,-512.5,-1,0,1,512.25,1800])for(const y of [-860,-1,0,1,900]){const ts=visibleTiles(w,h,x,y);for(const [px,py] of [[0,0],[w-1,0],[0,h-1],[w-1,h-1],[Math.floor(w/2),Math.floor(h/2)]])assert.equal(ts.filter(p=>px>=p.dx&&px<p.dx+512&&py>=p.dy&&py<p.dy+512).length,1);}
assert.deepEqual(visibleTiles(1000,700,10,20).map(({x,y})=>[x,y]),visibleTiles(1000,700,20,25).map(({x,y})=>[x,y]));});
test('dynamic overlay covers only visible car bounds',()=>{const r={x:0,y:0,w:1000,h:1000};assert.equal(overlayBounds([],r,0,0,1,1,0),null);assert.deepEqual(overlayBounds([{x:10,y:10}],r,0,0,1,1,0),{x:0,y:0,w:64,h:64});});
