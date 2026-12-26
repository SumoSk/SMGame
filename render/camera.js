// Shared orthographic 3D camera. World X/Y are the ground; height is vertical.
export function projectGround(x,y,ox,oy,scale,tilt,yaw=0){
 const c=Math.cos(yaw),s=Math.sin(yaw);
 return {x:ox+scale*(c*x-s*y),y:oy+scale*tilt*(s*x+c*y)};
}
export function unprojectGround(x,y,ox,oy,scale,tilt,yaw=0){
 const c=Math.cos(yaw),s=Math.sin(yaw),u=(x-ox)/scale,v=(y-oy)/(scale*tilt);
 return {x:c*u+s*v,y:-s*u+c*v};
}
export function anchoredCamera(x,y,ox,oy,scale,tilt,yaw,newScale,newTilt,newYaw){
 const p=unprojectGround(x,y,ox,oy,scale,tilt,yaw);
 const q=projectGround(p.x,p.y,0,0,newScale,newTilt,newYaw);
 return {ox:x-q.x,oy:y-q.y};
}
export function angleDelta(a,b){return Math.atan2(Math.sin(a-b),Math.cos(a-b));}
export function clampTilt(t){return Math.max(.30,Math.min(1,t));}

// SM CITY main-game camera: vertical FOV 35°, azimuth 45°, elevation 50°.
export const CITY_YAW=Math.PI/4;
// New-city view: focus the island-side starter road endpoint at (195,55).
export const CITY_START_CENTER=Object.freeze({x:195,y:48});
export const MAX_CITY_SCALE=190;
export const cityStartScale=(w,h)=>Math.min(76,Math.max(0,2.1*Math.min(w/73,h/100)));
// Keep the original starting view and cap ordinary zoom-out by viewport size.
// The explicit island overview is independent of interactive city navigation.
export const minCityScale=(w,h)=>Math.min(Math.min(76,Math.max(0,1.5*Math.min(w/73,h/100))),Math.max(w,h)/205);
export function cityZoom(scale,w,h){
 return Math.min(MAX_CITY_SCALE,Math.max(minCityScale(w,h),scale));
}
export const CITY_TILT=Math.sin(50*Math.PI/180);
export const MIN_CITY_TILT=Math.sin(35*Math.PI/180);
export const MAX_CITY_TILT=Math.sin(78*Math.PI/180);
export const focalLength=h=>h/(2*Math.tan(35*Math.PI/360));
export function perspectiveProject(x,y,height,w,h,ox,oy,scale,tilt,yaw){
 const p=projectGround(x,y,ox,oy,scale,tilt,yaw),f=focalLength(h),lift=Math.sqrt(Math.max(0,1-tilt*tilt)),R=f/scale;
 const u=(p.x-w/2)/scale,v=(p.y-h/2)/(scale*tilt),depth=R-v*lift-height*tilt;
 return {x:w/2+f*u/depth,y:h/2+f*(v*tilt-height*lift)/depth,depth};
}
export function perspectiveFlat(x,y,w,h,tilt){
 const f=focalLength(h),lift=Math.sqrt(Math.max(0,1-tilt*tilt)),d=1/(1+(y-h/2)*lift/(f*tilt));
 return {x:w/2+(x-w/2)*d,y:h/2+(y-h/2)*d};
}
export function perspectiveUnproject(x,y,w,h,ox,oy,scale,tilt,yaw){
 const p=perspectiveFlat(x,y,w,h,tilt);return unprojectGround(p.x,p.y,ox,oy,scale,tilt,yaw);
}
export function perspectiveOrigin(x,y,screenX,screenY,w,h,scale,tilt,yaw){
 const p=perspectiveFlat(screenX,screenY,w,h,tilt),q=projectGround(x,y,0,0,scale,tilt,yaw);return {ox:p.x-q.x,oy:p.y-q.y};
}
export function perspectiveSource(w,h,tilt){
 const a=perspectiveFlat(0,0,w,h,tilt),b=perspectiveFlat(w,h,w,h,tilt),c=perspectiveFlat(w,0,w,h,tilt),d=perspectiveFlat(0,h,w,h,tilt);
 const x=Math.floor(Math.min(a.x,b.x,c.x,d.x))-2,y=Math.floor(Math.min(a.y,b.y,c.y,d.y))-2;
 return {x,y,w:Math.ceil(Math.max(a.x,b.x,c.x,d.x))-x+2,h:Math.ceil(Math.max(a.y,b.y,c.y,d.y))-y+2};
}

// Inverse projection on a horizontal plane at the selected road height.
export function perspectiveUnprojectHeight(x,y,height,w,h,ox,oy,scale,tilt,yaw){
 if(!height)return perspectiveUnproject(x,y,w,h,ox,oy,scale,tilt,yaw);
 const f=focalLength(h),lift=Math.sqrt(Math.max(0,1-tilt*tilt)),R=f/scale;
 const X=(x-w/2)/f,Y=(y-h/2)/f;
 const v=(Y*R+height*(lift-Y*tilt))/(tilt+Y*lift);
 const u=X*(R-v*lift-height*tilt);
 return unprojectGround(w/2+u*scale,h/2+v*scale*tilt,ox,oy,scale,tilt,yaw);
}
