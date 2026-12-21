import {vehicleVisualKind} from '../core/vehicle-visuals.js?v=r44.19';

// Parking, road and flight packets all retain RGBA, including after reload.
// Parked cars don't always have an agent ID, so use the same key throughout.
const colors=[0xf5f0dbff,0xe56447ff,0x408cc7ff,0xe4ab47ff,0xced7dbff,0x426173ff,0x9a5449ff,0xedeee6ff];
export function modelForColor(color){
 const n=color>>>0,kind=vehicleVisualKind(n);
 if(kind)return 7+kind;
 const i=colors.indexOf(n);
 return i>=0?i:((n>>>8)^(n>>>16))&7;
}

// Batch 0..2 are the distant proxies. 3..12 are the ten original models.
// Keep F1 distinct even in the low preset. Limit full meshes in wide views.
export function fleetBatch(color,pixels,quality,visible){
 const kind=vehicleVisualKind(color);
 if(kind===2)return pixels<6&&visible>48?2:12;
 const threshold=quality==='low'?26:quality==='veryHigh'?9:16;
 if(pixels>=threshold||(visible<=48&&quality!=='low')||(kind===1&&pixels>=8)){
   return 3+modelForColor(color);
 }
 return kind;
}
