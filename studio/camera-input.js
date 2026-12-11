// Mouse pointerdown fires only for the first pressed button; inspect buttons on every move.
export function cameraDragMode(event,pointer){
 if(event.pointerType==='mouse'){
  if((event.buttons&3)===3||(event.buttons&6)!==0||event.shiftKey)return 'pan';
  return 'orbit';
 }
 return pointer.pan||event.shiftKey?'pan':'orbit';
}
