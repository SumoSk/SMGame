/*! SMCITY by sumoskb | Copyright (c) 2026 sumoskb. All rights reserved. Unauthorized copying prohibited. See LICENSE. Source provenance: SM-01af58d4c89efabb */
// Adapted from v3.2.3 monotonic allocation for screen coordinates (y down).
export function allocateApproachLanes(inLanes, arms) {
 const n=inLanes.length,m=arms.length,result=new Map(arms.map(a=>[a.id,[]]));
 if(!n||!m)return result;
 if(m===1){result.set(arms[0].id,inLanes.slice());return result;}
 if(n===1){for(const a of arms)result.set(a.id,[inLanes[0]]);return result;}
 if(n===2&&m===3&&Math.abs(arms[1].angle)<.45){result.set(arms[0].id,[inLanes[0]]);result.set(arms[1].id,inLanes.slice());result.set(arms[2].id,[inLanes[1]]);return result;}
 if(n===2&&m===2){const straight=arms.findIndex(a=>Math.abs(a.angle)<.45&&a.lanes.length>=2);if(straight>=0&&Math.abs(arms[1-straight].angle)>=.45){result.set(arms[straight].id,inLanes.slice());result.set(arms[1-straight].id,[inLanes[straight===0?1:0]]);return result;}}
 if(n<m){for(let j=0;j<m;j++)result.get(arms[j].id).push(inLanes[Math.floor(j*n/m)]);return result;}
 const counts=Array(m).fill(1);for(let k=m;k<n;k++){let best=0;for(let j=1;j<m;j++){const w=a=>a.lanes.length*(Math.abs(a.angle)<.45?1.35:1);if(w(arms[j])/counts[j]>w(arms[best])/counts[best])best=j;}counts[best]++;}
 let cursor=0;for(let j=0;j<m;j++){result.set(arms[j].id,inLanes.slice(cursor,cursor+counts[j]));cursor+=counts[j];}return result;
}
export function mapAllowedLanes(inLanes,outLanes,turn){
 const pairs=[],n=inLanes.length,m=outLanes.length;if(!n||!m)return pairs;
 for(let k=0;k<n;k++){const j=turn===2?Math.min(m-1,k):turn===3?Math.max(0,m-n+k):turn===1?Math.min(m-1,k):Math.min(m-1,Math.floor((k+.5)*m/n));pairs.push([inLanes[k],outLanes[j]]);}return pairs;
}