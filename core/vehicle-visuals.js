// Keep R29 save data compatible; render warp in its original green.
export const F1_COLORS=Object.freeze({speed:0xff1744ff,smart:0x00bfffff,fly:0xffe600ff,warp:0xb34affff});
export const TOURIST_TAXI_COLOR=0xffd127ff;
export function vehicleVisualKind(color){
 const n=color>>>0;
 if(n===TOURIST_TAXI_COLOR)return 1;
 return n===0xff1744ff||n===0x00bfffff||n===0xffe600ff||n===0xb34affff||n===0x00ff66ff?2:0;
}
export function vehicleMotionKind(v){return v.air==='warp'?3:v.air==='fly'?2:1;}
export function vehicleDisplayColor(color){return (color>>>0)===0xb34affff?0x00ff66ff:color;}
