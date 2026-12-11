// Studio-only manipulator. Production renderer and traffic engine are untouched.
export function createTransformGizmo(T,scene,camera,canvas){
 const root=new T.Group();root.visible=false;scene.add(root);
 const axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)], colors=[0xf46a6a,0x68df92,0x65a6ff];
 const modeGroups={};
 function mesh(group,geometry,color,handle){
  const m=new T.Mesh(geometry,new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,transparent:true,opacity:.95}));
  m.renderOrder=200;m.userData.handle=handle;group.add(m);return m;
 }
 for(const mode of ['move','rotate','scale']){
  const group=new T.Group();root.add(group);modeGroups[mode]=group;group.visible=false;
  axes.forEach((a,i)=>{
   const h=String(i);
   if(mode==='rotate'){
    const ring=mesh(group,new T.TorusGeometry(.82,.035,8,48),colors[i],h);ring.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),a);
   }else{
    const shaft=mesh(group,new T.CylinderGeometry(.018,.018,.65,8),colors[i],h);shaft.position.copy(a).multiplyScalar(.39);shaft.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),a);
    const end=mesh(group,mode==='move'?new T.ConeGeometry(.085,.22,12):new T.BoxGeometry(.15,.15,.15),colors[i],h);end.position.copy(a).multiplyScalar(.78);end.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),a);
   }
  });
  if(mode==='scale')mesh(group,new T.BoxGeometry(.19,.19,.19),0xffffff,'uniform');
 }
 let currentMode='move';
 function resize(){
  if(!root.visible)return;
  const distance=camera.position.distanceTo(root.position),height=Math.max(1,canvas.clientHeight);
  root.scale.setScalar(Math.max(.035,2*distance*Math.tan(camera.fov*Math.PI/360)*92/height));
 }
 function show(p,mode,localMove=false){
  currentMode=mode;root.visible=true;root.position.set(p.x,p.y,p.z);
  root.rotation.set(mode==='move'&&!localMove?0:p.rx,mode==='move'&&!localMove?0:p.ry,mode==='move'&&!localMove?0:p.rz);
  for(const k of Object.keys(modeGroups))modeGroups[k].visible=k===mode;
  resize();root.updateMatrixWorld(true);
 }
 function hide(){root.visible=false}
 function pick(raycaster){
  if(!root.visible)return null;
  return raycaster.intersectObjects(modeGroups[currentMode].children,false)[0]?.object.userData.handle??null;
 }
 function project(v){const n=v.clone().project(camera);return new T.Vector2(n.x*canvas.clientWidth/2,-n.y*canvas.clientHeight/2)}
 const cap=(n,a,b)=>Math.max(a,Math.min(b,n)),round=(v,step)=>Math.round(v/step)*step;
 function begin(p,mode,handle,e,ray,localMove=false){
  const origin=new T.Vector3(p.x,p.y,p.z),q=new T.Quaternion().setFromEuler(new T.Euler(p.rx,p.ry,p.rz));
  const g={p:{...p},mode,handle,origin,q,x:e.clientX,y:e.clientY,size:root.scale.x};
  if(handle==='ground'){
   g.plane=new T.Plane(new T.Vector3(0,1,0),-p.y);g.start=ray.intersectPlane(g.plane,new T.Vector3());return g.start?g:null;
  }
  if(handle==='uniform')return g;
  const index=Number(handle);if(!axes[index])return null;g.index=index;
  const axis=axes[index].clone();if(mode!=='move'||localMove)axis.applyQuaternion(q);g.axis=axis;
  const screen=project(origin.clone().addScaledVector(axis,g.size)).sub(project(origin));
  g.screen=screen;g.length=screen.length();
  if(mode==='rotate'){
   g.plane=new T.Plane().setFromNormalAndCoplanarPoint(axis,origin);
   const start=ray.intersectPlane(g.plane,new T.Vector3());if(start&&start.distanceTo(origin)>1e-5)g.start=start.sub(origin).normalize();
  }
  return g;
 }
 function apply(g,e,ray,snap){
  const p={...g.p},dx=e.clientX-g.x,dy=e.clientY-g.y;
  const delta=g.length>7?(dx*g.screen.x+dy*g.screen.y)/(g.length*g.length):(-dy)/92;
  if(g.handle==='ground'){
   const pt=ray.intersectPlane(g.plane,new T.Vector3());if(!pt)return null;const d=pt.sub(g.start);
   p.x=cap(snap?round(p.x+d.x,.1):p.x+d.x,-500,500);p.z=cap(snap?round(p.z+d.z,.1):p.z+d.z,-500,500);
  }else if(g.mode==='move'){
   const d=g.axis.clone().multiplyScalar(snap?round(delta*g.size,.1):delta*g.size);for(const k of ['x','y','z'])p[k]=cap(p[k]+d[k],-500,500);
  }else if(g.mode==='scale'){
   const factor=Math.exp(cap(g.handle==='uniform'?(dx-dy)/110:delta,-6,6));
   if(g.handle==='uniform'){
    // Apply one common factor, respecting the schema limits and aspect ratio.
    const ks=['sx','sy','sz'],lo=Math.max(...ks.map(k=>.001/p[k])),hi=Math.min(...ks.map(k=>500/p[k]));
    const f=cap(snap?Math.max(.1,round(factor,.1)):factor,lo,hi);for(const k of ks)p[k]*=f;
   }else{
    const k=['sx','sy','sz'][g.index],v=p[k]*factor;p[k]=cap(snap?round(v,.1):v,.001,500);
   }
  }else if(g.mode==='rotate'){
   let angle=(dx-dy)/92;
   if(g.start){
    const pt=ray.intersectPlane(g.plane,new T.Vector3());
    if(pt&&pt.distanceTo(g.origin)>1e-5){const now=pt.sub(g.origin).normalize();angle=Math.atan2(g.axis.dot(g.start.clone().cross(now)),g.start.dot(now))}
   }
   if(snap)angle=round(angle,Math.PI/12);
   if(Math.abs(angle)<1e-9)return p;
   const q=g.q.clone().multiply(new T.Quaternion().setFromAxisAngle(axes[g.index],angle)),r=new T.Euler().setFromQuaternion(q);
   p.rx=r.x;p.ry=r.y;p.rz=r.z;
  }
  return p;
 }
 return {show,hide,resize,pick,begin,apply};
}
