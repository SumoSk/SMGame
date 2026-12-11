import {arrayCopies,alignParts,mirrorPositions} from '../../studio/editor-operations.js';
const assert=(x,msg)=>{if(!x)throw Error(msg)};
const src=[{x:1,y:2,z:3},{x:4,y:5,z:6}],before=JSON.stringify(src);
const copies=arrayCopies(src,[2,2,1],[3,4,1],6);
assert(copies.length===6&&copies.at(-1).x===7&&copies.at(-1).y===9,'array grid');
assert(JSON.stringify(src)===before,'array input mutation');
for(const [counts,steps,budget] of [[[2,2,1],[3,4,1],5],[[0,1,1],[1,1,1],100],[[1.1,1,1],[1,1,1],100],[[2,1,1],[NaN,1,1],100]]){
 let failed=false;try{arrayCopies(src,counts,steps,budget)}catch{failed=true}assert(failed,'invalid array accepted');
}
assert(arrayCopies(src,[1,1,1],[0,0,0],0).length===0,'no-op array');
const m=mirrorPositions(src,'x',2);assert(m[0].x===3&&m[1].x===0&&m[0].y===2,'mirror');
const q=[{x:1},{x:2},{x:7}];alignParts(q,'x','distribute');assert(q[1].x===4,'distribute');alignParts(q,'x','mid');assert(q.every(p=>p.x===4),'align center');
