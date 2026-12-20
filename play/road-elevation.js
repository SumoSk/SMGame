// Citylab main run-ZMzjl2hB.js: jm=3, Xi=5, AV(level)=qm(level)*Xi.
// Heights are metres; conversion to SM City world units belongs at the adapter.
export const ROAD_LEVELS=Object.freeze([-3,-2,-1,0,1,2,3]);
export const LEVEL_METRES=5;
export function clampRoadLevel(level){
 if(!Number.isFinite(level))throw new TypeError('Invalid road level');
 return Math.max(-3,Math.min(3,Math.round(level)));
}
export function levelMetres(level){return clampRoadLevel(level)*LEVEL_METRES;}
export function roadStructure(level){const n=clampRoadLevel(level);return n>0?'bridge':n<0?'tunnel':'ground';}
export function elevationAt(start,end,fraction){
 if(![start,end,fraction].every(Number.isFinite))throw new TypeError('Invalid elevation profile');
 const t=Math.max(0,Math.min(1,fraction));return start+(end-start)*t;
}
// A configurable clearance is required; do not assume a universal road-class value.
export function crossingKind(a,b,clearance){
 if(![a,b,clearance].every(Number.isFinite)||clearance<=0)throw new TypeError('Invalid crossing clearance');
 const gap=Math.abs(a-b);
 return gap<1e-6?'junction':gap>=clearance?'separate':'conflict';
}
export function minimumRampLength(start,end,maxGrade){
 if(![start,end,maxGrade].every(Number.isFinite)||maxGrade<=0)throw new TypeError('Invalid ramp grade');
 return Math.abs(end-start)/maxGrade;
}
