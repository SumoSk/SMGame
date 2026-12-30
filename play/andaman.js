import {roadCar} from '../render/road-cars.js?v=r44.29';
import {cityDay,lightPainter} from '../render/city-day.js?v=r44.19';
import {finishAtlas} from './venue-finishes.js?v=r44.19';
import {showVertex,showFragment} from './festival-shaders.js?v=r44.30';
import {signAtlas} from './city-venues.js?v=r44.19';
import {vehicleVisualKind,vehicleDisplayColor} from '../core/vehicle-visuals.js?v=r44.19';
import {fleetBatch,modelForColor} from '../render/fleet-selection.js?v=r44.19';
// Real-play graphics only. The CPU simulation and 2D HUD keep their own clocks.
import {renderDistrict,markDirty} from '../render/district.js?v=r44.44-joins';
import {perspectiveUnproject,focalLength} from '../render/camera.js?v=r44.19';
import {random,landscape,decorationPreviewMesh,campusMesh,buildingLevel,vehicle,trafficSignal,leaves,coastline} from './andaman-world.js?v=r44.47-trees';
import {signalVisualGroups} from './signal-visuals.js?v=r44.22';
import {vertex,shadow,fragment,DEPTH_NEAR_RATIO} from './andaman-shaders.js?v=f1aura1';

export function andaman(target,canvas=document.createElement('canvas')){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:true,stencil:false,preserveDrawingBuffer:true});
 if(!gl)return null;
 const G=gl;
 function shader(kind,src){
   const sh=G.createShader(kind);G.shaderSource(sh,src);G.compileShader(sh);
   if(!G.getShaderParameter(sh,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(sh));
   return sh;
 }
 function program(v,f){
   const p=G.createProgram();
   for(const [type,src] of [[G.VERTEX_SHADER,v],[G.FRAGMENT_SHADER,f]]){
     const s=shader(type,src);G.attachShader(p,s);G.deleteShader(s);
   }
   G.linkProgram(p);if(!G.getProgramParameter(p,G.LINK_STATUS))throw Error(G.getProgramInfoLog(p));
   const loc={};G.useProgram(p);
   for(const name of ['camera','screen','area','roadArea','angle','pass','grid','dayCycle','show'])loc[name]=G.getUniformLocation(p,name);
   ['foliage','noiseMap','lightMap','shoreMap','groundMap','still','zMap','moodImage','venueSigns','venueFinishes','districtLights','outageMap'].forEach((n,i)=>G.uniform1i(G.getUniformLocation(p,n),i));
   return {p,...loc};
 }
 const scene=program(vertex,fragment),sun=program(vertex,shadow),showProgram=program(showVertex,showFragment);
 const aiGlow=program(vertex,`#version 300 es
 precision highp float;
 in vec2 uv;
 uniform float pulse;
 out vec4 frag;
 void main(){
   float r=length(uv), aa=max(fwidth(r),.001);
   float halo=(1.-smoothstep(1.05-aa,1.05+aa,r))*.24*pulse;
   float ring=(1.-smoothstep(.96-aa,.96+aa,r))*smoothstep(.70-aa,.70+aa,r)*.83;
   float spark=(1.-smoothstep(.085-aa,.085+aa,length(abs(uv)-vec2(.71))))*.87;
   float a=halo+ring*(1.-halo); vec3 c=mix(vec3(.22,.74,1.),vec3(.34,.918,1.),ring/max(a,.0001));
   c=mix(c,vec3(.624,.98,1.),spark); a=a+spark*(1.-a);
   if(a<.005)discard; frag=vec4(c,a);
 }`);
 const aiPulse=G.getUniformLocation(aiGlow.p,'pulse');
 // A screen-size sprite must pass the same world depth as its vehicle.
 // Test its anchor as well as each sprite pixel, using the cached world depth.
 const moodProgram=program(`#version 300 es
 precision highp float;
 layout(location=0) in vec3 point;
 layout(location=1) in vec2 anchor;
 layout(location=2) in vec2 spriteUV;
 uniform vec2 viewport;
 out vec2 uv;
 flat out vec2 origin;
 flat out float objectDepth;
 void main(){
   uv=spriteUV;origin=vec2(anchor.x/viewport.x,1.-anchor.y/viewport.y);
   objectDepth=point.z;
   gl_Position=vec4(point.x/viewport.x*2.-1.,1.-point.y/viewport.y*2.,point.z*2.-1.,1.);
 }`,`#version 300 es
 precision highp float;
 uniform highp sampler2D zMap;
 uniform sampler2D moodImage;
 in vec2 uv;
 flat in vec2 origin;
 flat in float objectDepth;
 out vec4 frag;
 void main(){
   if(any(lessThan(origin,vec2(0.)))||any(greaterThanEqual(origin,vec2(1.))))discard;
   ivec2 dim=textureSize(zMap,0);
   ivec2 anchorPixel=clamp(ivec2(origin*vec2(dim)),ivec2(0),dim-1);
   if(texelFetch(zMap,anchorPixel,0).r+0.0000005<objectDepth)discard;
   if(texelFetch(zMap,ivec2(gl_FragCoord.xy),0).r+0.0000005<objectDepth)discard;
   vec4 rgba=texture(moodImage,uv);
   if(rgba.a<.015)discard;
   frag=rgba;
 }`);
 const moodViewport=G.getUniformLocation(moodProgram.p,'viewport');
 G.uniform1i(G.getUniformLocation(moodProgram.p,'moodImage'),7);
 const moodVao=G.createVertexArray(),moodBuffer=G.createBuffer();
 G.bindVertexArray(moodVao);G.bindBuffer(G.ARRAY_BUFFER,moodBuffer);
 for(const [i,n,offset] of [[0,3,0],[1,2,12],[2,2,20]]){
   G.enableVertexAttribArray(i);G.vertexAttribPointer(i,n,G.FLOAT,false,28,offset);
 }
 G.bindVertexArray(null);
 const moodTextures=new Map();
 const tex=G.TEXTURE_2D,fb=G.FRAMEBUFFER,limit=G.getParameter(G.MAX_TEXTURE_SIZE);
 const coarse=matchMedia('(pointer:coarse)').matches;
 const size=Math.min(limit,coarse?1536:2048);
 // Road paint has its own resolution budget; do not enlarge shadow/depth buffers.
 const basePaintSize=Math.min(limit,coarse?2048:3072);
 const anisotropy=G.getExtension('EXT_texture_filter_anisotropic');
 const textures=Array.from({length:12},()=>G.createTexture());
 function use(i){
   G.activeTexture(G.TEXTURE0+i);G.bindTexture(tex,textures[i]);
 }
 function param(key,val){G.texParameteri(tex,key,val)}
 function upload(i,source){
   use(i);G.texImage2D(tex,0,G.RGBA,G.RGBA,G.UNSIGNED_BYTE,source);
   param(G.TEXTURE_WRAP_S,G.CLAMP_TO_EDGE);param(G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
   param(G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);param(G.TEXTURE_MAG_FILTER,G.LINEAR);G.generateMipmap(tex);
   if(i===4&&anisotropy)G.texParameterf(tex,anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(8,G.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
 }
 upload(8,signAtlas());
 upload(9,finishAtlas());
 upload(0,leaves());
 const noise=new Uint8Array(256*256),r=random(81539);for(let i=0;i<noise.length;i++)noise[i]=r()*256;
 use(1);G.texImage2D(tex,0,G.R8,256,256,0,G.RED,G.UNSIGNED_BYTE,noise);
 param(G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);G.generateMipmap(tex);
 const shadowBuffer=G.createFramebuffer(),stillBuffer=G.createFramebuffer(),finalBuffer=G.createFramebuffer();
 const finalColor=G.createRenderbuffer(),finalDepth=G.createRenderbuffer();
 let moodDirty=false;
 function attach(i,w,h,depth){
   use(i);G.texImage2D(tex,0,depth?G.DEPTH_COMPONENT24:G.RGBA8,w,h,0,depth?G.DEPTH_COMPONENT:G.RGBA,depth?G.UNSIGNED_INT:G.UNSIGNED_BYTE,null);
   param(G.TEXTURE_MIN_FILTER,i===2?G.LINEAR:G.NEAREST);param(G.TEXTURE_MAG_FILTER,i===2?G.LINEAR:G.NEAREST);
   param(G.TEXTURE_WRAP_S,G.CLAMP_TO_EDGE);param(G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
   if(i===2){param(G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);param(G.TEXTURE_COMPARE_FUNC,G.LEQUAL)}
   G.framebufferTexture2D(fb,depth?G.DEPTH_ATTACHMENT:G.COLOR_ATTACHMENT0,tex,textures[i],0);
 }
 function check(){
   if(G.checkFramebufferStatus(fb)!==G.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer incomplete');
 }
 G.bindFramebuffer(fb,shadowBuffer);attach(2,size,size,true);G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);check();
 function geometry(){
   const vao=G.createVertexArray();G.bindVertexArray(vao);
   const vertex=G.createBuffer(),index=G.createBuffer();
   G.bindBuffer(G.ARRAY_BUFFER,vertex);G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,index);
   for(let i=0;i<4;i++){G.enableVertexAttribArray(i);G.vertexAttribPointer(i,3,G.FLOAT,false,48,i*12)}
   return {vao,load(data){
     G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,vertex);
     G.bufferData(G.ARRAY_BUFFER,data.vertices,G.STATIC_DRAW);
     G.bufferData(G.ELEMENT_ARRAY_BUFFER,data.indices,G.STATIC_DRAW);
     this.count=data.indices.length;
   }};
 }
 const world=geometry(),ghost=geometry();let ghostKey="";
 // Keep one copy of each campus mesh on the GPU. Only transforms change on pan.
 const campusCache=new Map(),campuses=[];
 function loadCampuses(groups,level){
   campuses.length=0;
   for(const [key,poses] of groups){
     const id=key+'/'+level;
     let batch=campusCache.get(id);
     if(!batch){
       const data=campusMesh(key,level),buffer=G.createBuffer();
       // All three VAOs use the same instance transform buffer.
       function stream(part){
         if(!part?.indices.length)return null;
         const mesh=geometry();mesh.load(part);
         G.bindBuffer(G.ARRAY_BUFFER,buffer);
         G.enableVertexAttribArray(4);G.vertexAttribPointer(4,4,G.FLOAT,false,16,0);G.vertexAttribDivisor(4,1);
         return mesh;
       }
       batch={landmark:!!data.rays&&!data.motion&&!key.startsWith('restaurant_'),steam:key.startsWith('restaurant_')&&level>=2,neonOnly:key==='home_grand',mesh:stream(data),motion:stream(data.motion),rays:stream(data.rays),buffer,count:0};
       campusCache.set(id,batch);
     }
     batch.count=poses.length/4;
     G.bindBuffer(G.ARRAY_BUFFER,batch.buffer);
     G.bufferData(G.ARRAY_BUFFER,new Float32Array(poses),G.DYNAMIC_DRAW);
     campuses.push(batch);
   }
 }
 let elapsed=0,lastShowTime=null,lastTick=-1,wasReduced=false;
 function drawShows(v,center,W,H,ratio,night,reduceLights){
   const p=showProgram;
   G.useProgram(p.p);
   G.uniform4f(p.camera,center.x,center.y,v.tilt,Math.sqrt(1-v.tilt*v.tilt));
   G.uniform4f(p.screen,W,H,v.scale*ratio,v.perspective===false?-1:focalLength(v.h)*ratio);
   G.uniform2f(p.angle,Math.cos(v.yaw),Math.sin(v.yaw));
   G.uniform4f(p.show,elapsed,reduceLights?0:elapsed,night,reduceLights?0:1);
   function draw(part){
     for(const batch of campuses){
       const mesh=batch[part];if(!mesh)continue;
       G.bindVertexArray(mesh.vao);
       G.drawElementsInstanced(G.TRIANGLES,mesh.count,G.UNSIGNED_INT,0,batch.count);
     }
   }
   draw('motion');
   if(night>.01||campuses.some(b=>b.steam||b.landmark)){
     G.depthMask(false);G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE);
     draw('rays');
     G.disable(G.BLEND);G.depthMask(true);
   }
 }
 function drawCampuses(program,pass){
   if(!campuses.length)return;
   G.uniform1i(program.pass,pass);
   for(const {mesh,count} of campuses){
     if(!mesh)continue;
     G.bindVertexArray(mesh.vao);
     G.drawElementsInstanced(G.TRIANGLES,mesh.count,G.UNSIGNED_INT,0,count);
   }
 }
 const aiMesh=geometry(),aiInstances=G.createBuffer();
 aiMesh.load({vertices:new Float32Array([[-1.15,-1.15],[1.15,-1.15],[1.15,1.15],[-1.15,1.15]].flatMap(([x,y])=>[x,y,.035,0,0,1,0,0,0,0,x,y])),indices:new Uint32Array([0,1,2,0,2,3])});
 G.bindBuffer(G.ARRAY_BUFFER,aiInstances);
 for(const i of [4,5]){G.enableVertexAttribArray(i);G.vertexAttribPointer(i,4,G.FLOAT,false,32,(i-4)*16);G.vertexAttribDivisor(i,1)}
 let aiDetails=null,aiSites=null,aiCount=0;
 function drawAI(details,sites,v,center,W,H,ratio){
   if(aiDetails!==details||aiSites!==sites){aiDetails=details;aiSites=sites;const data=(details||[]).filter(j=>(j.smart||j.mode==='smart')&&Number.isFinite(j.x)&&Number.isFinite(j.y)).flatMap(j=>{
     const p=sites?.get(j.id)?.[0]?.center;
     return p?[p.x,p.y,p.scale,0,0,0,0,0]:[];
   });aiCount=data.length/8;G.bindBuffer(G.ARRAY_BUFFER,aiInstances);G.bufferData(G.ARRAY_BUFFER,new Float32Array(data),G.DYNAMIC_DRAW);}
   if(!aiCount)return;
   G.useProgram(aiGlow.p);G.uniform1i(aiGlow.pass,3);G.uniform4f(aiGlow.camera,center.x,center.y,v.tilt,Math.sqrt(1-v.tilt*v.tilt));G.uniform4f(aiGlow.screen,W,H,v.scale*ratio,v.perspective===false?-1:focalLength(v.h)*ratio);G.uniform2f(aiGlow.angle,Math.cos(v.yaw),Math.sin(v.yaw));G.uniform1f(aiPulse,.78+.18*Math.sin(performance.now()*.0024));
   G.enable(G.DEPTH_TEST);G.depthFunc(G.LEQUAL);G.depthMask(false);G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA);
   G.bindVertexArray(aiMesh.vao);G.drawElementsInstanced(G.TRIANGLES,aiMesh.count,G.UNSIGNED_INT,0,aiCount);
   G.disable(G.BLEND);G.depthMask(true);G.depthFunc(G.LESS);G.bindVertexArray(null);
 }
 function carBatch(source){
   const mesh=geometry();mesh.load(source);
   const buffer=G.createBuffer();G.bindBuffer(G.ARRAY_BUFFER,buffer);
   for(const i of [4,5]){G.enableVertexAttribArray(i);G.vertexAttribPointer(i,4,G.FLOAT,false,32,(i-4)*16);G.vertexAttribDivisor(i,1)}
   return {mesh,buffer,data:new Float32Array(256),used:0};
 }
 function reserveCar(b){
   if(b.used+8>b.data.length){const a=new Float32Array(b.data.length*2);a.set(b.data);b.data=a;}
   const offset=b.used;b.used+=8;
   return offset;
 }
 function drawBatch(b){
   G.bindVertexArray(b.mesh.vao);G.bindBuffer(G.ARRAY_BUFFER,b.buffer);
   G.bufferData(G.ARRAY_BUFFER,b.data.subarray(0,b.used),G.DYNAMIC_DRAW);
   G.drawElementsInstanced(G.TRIANGLES,b.mesh.count,G.UNSIGNED_INT,0,b.used/8);
 }
 // A single soft contact-shadow pass for all detailed cars touching the ground.
 const contact=carBatch({
   vertices:new Float32Array([[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>
     [x*.34,y*.187,.003,0,0,1,0,0,0,13,x,y])),
   indices:new Uint32Array([0,1,2,0,2,3])
 });
 // One instanced, depth-tested pass for moving vehicles. No lights on
 // empty bays, parked cars or flying vehicles. The cones stay on the ground.
 const beams=carBatch({
   vertices:new Float32Array([[0,-1],[1,-1],[1,1],[0,1]].flatMap(([u,v])=>
    [.252+u*1.013,v*(.153+u*.272),.006,0,0,1,1,1,1,48,u,v])),
   indices:new Uint32Array([0,1,2,0,2,3])
 });
 const aura=carBatch({
   vertices:new Float32Array([[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>[x*.48,y*.30,.008,0,0,1,1,1,1,55,x,y])),
   indices:new Uint32Array([0,1,2,0,2,3])
 });
 const carBatches=[0,1,2].map(kind=>carBatch(vehicle(kind)));carBatches[33]=carBatch(vehicle(4));
 // Load in parallel with the scene. A missing asset must not stop gameplay.
 let originalVehicle=null;
 import('../render/original-fleet.js?v=r44.19').then(fleet=>{
   originalVehicle=fleet.originalVehicle;
 }).catch(error=>console.warn('Using simplified SM City vehicles',error));
 // Reuse phase instance buffers until signal state or atlas changes.
 const signalBatches=Array.from({length:6},(_,i)=>{
   const mesh=geometry();mesh.load(trafficSignal(i%3,i>=3));
   const buffer=G.createBuffer();G.bindBuffer(G.ARRAY_BUFFER,buffer);
   for(const i of [4,5]){G.enableVertexAttribArray(i);G.vertexAttribPointer(i,4,G.FLOAT,false,32,(i-4)*16);G.vertexAttribDivisor(i,1)}
   return {mesh,buffer,count:0};
 });
 G.bindVertexArray(null);
 let signalAtlas=null,signalSitesRef=null,signalKey='',signalDetailsRef=null,modeKey='';
 function updateSignals(signals,sites,details){
   if(signalDetailsRef!==details){signalDetailsRef=details;modeKey=(details||[]).map(j=>j.id+':'+!!j.smart).join('/');}
   const key=modeKey+'|'+(signals?Array.from(signals.nodeIds,(id,i)=>id+':'+signals.activeEdgeIds[i]+':'+signals.lightCode[i]).join('/'):'');
   if(signalAtlas===atlas&&signalSitesRef===sites&&signalKey===key)return false;
   signalAtlas=atlas;signalSitesRef=sites;signalKey=key;
   const groups=signalVisualGroups(signals,sites,details,atlas);
   for(let i=0;i<signalBatches.length;i++){
     const b=signalBatches[i],group=groups[i];
     if(!b.count&&!group.length)continue;
     b.count=group.length/8;
     G.bindBuffer(G.ARRAY_BUFFER,b.buffer);G.bufferData(G.ARRAY_BUFFER,new Float32Array(group),G.DYNAMIC_DRAW);
   }
   return true;
 }
 const blank=document.createElement('canvas');blank.width=blank.height=1;
 let roads=null;
 const paintLights=lightPainter(coarse?512:768);
 const mask=document.createElement('canvas');mask.width=mask.height=512;
 const ink=mask.getContext('2d');let lastMask='',maskArea;
 function paintOutages(flags){
  const dark=flags.filter(f=>f.power),key=dark.map(f=>f.id).join(',');
  if(maskArea===atlas&&key===lastMask)return;
  lastMask=key;maskArea=atlas;cached='';
  ink.clearRect(0,0,512,512);ink.fillStyle='#fff';
  const k=512/atlas.d;
  for(const f of dark){
   ink.save();ink.translate(256+(f.x-atlas.x)*k,256+(f.y-atlas.y)*k);ink.rotate(f.angle);
   ink.fillRect(-k*(f.w/2+.6),-k*(f.h/2+.6),k*(f.w+1.2),k*(f.h+3.6));ink.restore();
  }
  upload(11,mask);
 }
 let quality='medium';
 let first=true,atlas=null,cached='',moving=false;
 function update(map,curves,v,edit,opened){
   const {w,h,scale,tilt,yaw,ox,oy}=v;
   const corners=[[0,0],[w,0],[w,h],[0,h]].map(([x,y])=>perspectiveUnproject(x,y,w,h,ox,oy,scale,tilt,yaw));
   const X=corners.map(c=>c.x),Y=corners.map(c=>c.y);
   const x0=Math.min(...X),x1=Math.max(...X),y0=Math.min(...Y),y1=Math.max(...Y);
   const span=Math.max(x1-x0,y1-y0);
   // Rotation alone must not flip the geometry detail level at each threshold.
   const threshold=quality==='veryHigh'?225:148;
   const detail=quality==='low'?0:span<threshold*(atlas?(atlas.detail?1.12:.88):1)?1:0;
   const level=buildingLevel(scale,quality,edit,atlas?.level,map.lots.length>500,Math.max(w,h));
   const buildingDetail=level>=2;
   const covered=atlas&&atlas.level===level&&atlas.buildingDetail===buildingDetail&&atlas.detail===detail&&atlas.d<Math.max(20,span*2.65)&&
     Math.max(Math.abs(x0-atlas.x),Math.abs(x1-atlas.x),Math.abs(y0-atlas.y),Math.abs(y1-atlas.y))<atlas.d*.494;
   // Keep the lane texture focused on the visible ground. Zooming in
   // can refresh paint alone without rebuilding terrain or shadow meshes.
   const extent=roads&&Math.max(Math.abs(x0-roads.x),Math.abs(x1-roads.x),Math.abs(y0-roads.y),Math.abs(y1-roads.y));
   if(!roads||roads.map!==map||roads.d>span*1.78||extent>roads.d*.495){
     const x=(x0+x1)/2,y=(y0+y1)/2,d=span*1.31;
     roads={map,x,y,d};cached='';
     if(!map.edges.length&&!map.lots.length&&!map.nodes.length)upload(4,blank);
     else{
       const size=Math.min(limit,basePaintSize+(quality==='veryHigh'?512:0));
       const k=size/d;
       const groundNodes=map.roadLab?map.nodes.filter(n=>!(n.elevation||0)):map.nodes;
       const groundIds=map.roadLab?new Set(groundNodes.map(n=>n.id)):null;
       const groundMap=map.roadLab?{...map,nodes:groundNodes,edges:map.edges.filter(e=>groundIds.has(e.startNodeId)&&groundIds.has(e.endNodeId))}:map;
       markDirty();
       const layer=renderDistrict(null,groundMap,curves,size,size,1,size/2-x*k,size/2-y*k,k,1,true,0,false,true,scale);
       upload(4,layer);
     }
   }
   // Purchases update the ledger without replacing the street map. Avoid
   // rebuilding for identical sets cloned in subsequent worker snapshots.
   const sameWorld=covered&&atlas.map===map&&atlas.edit===edit&&
     atlas.openedCount===(opened?.size??0)&&
     (atlas.opened===opened||!opened?.size||Array.from(opened).every(id=>atlas.opened.has(id)));
   if(sameWorld){atlas.opened=opened;return;}
   if(!sameWorld){
   if(!covered){
     const d=Math.max(19,span*1.55),x=(x0+x1)/2,y=(y0+y1)/2;
     atlas={x,y,d,detail,level,buildingDetail};
     upload(3,coastline(x,y,d));
   }
   atlas.map=map;atlas.edit=edit;atlas.opened=opened;atlas.openedCount=opened?.size??0;cached='';
   const {x,y,d}=atlas;
   const groups=new Map();
   const geometry=landscape(map,x,y,d*.5,detail,edit,quality!=='low',groups,level,buildingDetail,opened);
   world.load(geometry);
   loadCampuses(groups,level);
   upload(10,paintLights(geometry.lights,x,y,d));
   }
   const {x,y,d}=atlas;cached='';
   G.bindFramebuffer(fb,shadowBuffer);G.viewport(0,0,size,size);G.enable(G.DEPTH_TEST);
   G.depthFunc(G.LESS);G.clear(G.DEPTH_BUFFER_BIT);G.useProgram(sun.p);
   G.uniform4f(sun.area,x,y,d,size);G.uniform1i(sun.pass,1);G.bindVertexArray(world.vao);
   G.drawElements(G.TRIANGLES,world.count,G.UNSIGNED_INT,0);
   drawCampuses(sun,6);
 }
 function frame(map,curves,v,center,pixelRatio,cars,edit,showGrid,signals,sites,details,showAI=true,minute=720,now=performance.now(),paused=false,reduceLights=false,flags=[],preview=[],opened=null){
   if(G.isContextLost())return;
   const {w,h,scale,tilt,yaw}=v;
   const ratio=Math.min(pixelRatio,Math.sqrt(3550000/(w*h)),limit/w,limit/h);
   const W=Math.round(w*ratio),H=Math.round(h*ratio);
   if(canvas.width!==W||canvas.height!==H||!cached&&!atlas){
     canvas.width=W;canvas.height=H;G.bindFramebuffer(fb,stillBuffer);attach(5,W,H,false);attach(6,W,H,true);check();
     G.bindFramebuffer(fb,finalBuffer);
     G.bindRenderbuffer(G.RENDERBUFFER,finalColor);G.renderbufferStorage(G.RENDERBUFFER,G.RGBA8,W,H);
     G.framebufferRenderbuffer(fb,G.COLOR_ATTACHMENT0,G.RENDERBUFFER,finalColor);
     G.bindRenderbuffer(G.RENDERBUFFER,finalDepth);G.renderbufferStorage(G.RENDERBUFFER,G.DEPTH_COMPONENT24,W,H);
     G.framebufferRenderbuffer(fb,G.DEPTH_ATTACHMENT,G.RENDERBUFFER,finalDepth);check();
     G.bindRenderbuffer(G.RENDERBUFFER,null);cached='';
   }
   update(map,curves,v,edit,opened);
   paintOutages(flags);const cycle=cityDay(minute);
   const key=[center.x,center.y,yaw,tilt,scale,w,h,showGrid,v.perspective,...cycle].join('/');
   const signalsChanged=updateSignals(signals,sites,details);
   const shows=campuses.some(b=>b.landmark||b.steam||b.motion||(b.rays&&cycle[2]>.01));
   if(!paused&&lastShowTime!==null)elapsed+=Math.min(.1,Math.max(0,(now-lastShowTime)/1000));
   lastShowTime=now;
   const tick=Math.floor(elapsed*(quality==='low'?20:30));
   // A district with only residential lights can reuse its daytime frame.
   const animate=shows&&campuses.some(b=>b.landmark||b.steam||b.motion&&(!b.neonOnly||(cycle[2]>.01&&!reduceLights)));
   const showChanged=(animate&&lastTick!==tick)||(shows&&wasReduced!==reduceLights);
   const stamp=preview.map(d=>[d.kind,d.rotation,d.x,d.y].join(",")).join("|"),ghostChanged=stamp!==ghostKey;
   if(ghostChanged){ghostKey=stamp;if(preview.length)ghost.load(decorationPreviewMesh(preview));}
   if(!ghostChanged&&cached===key&&!cars.length&&!moving&&!signalsChanged&&!moodDirty&&!showChanged)return;
   lastTick=tick;wasReduced=reduceLights;
   const dirty=key!==cached;
   G.viewport(0,0,W,H);G.enable(G.DEPTH_TEST);
   if(dirty){
     cached=key;G.bindFramebuffer(fb,stillBuffer);G.useProgram(scene.p);
     G.uniform4fv(scene.dayCycle,cycle);
     G.uniform4f(scene.camera,center.x,center.y,tilt,Math.sqrt(1-tilt*tilt));
     G.uniform4f(scene.screen,W,H,scale*ratio,v.perspective===false?-1:focalLength(h)*ratio);
     G.uniform4f(scene.area,atlas.x,atlas.y,atlas.d,size);
     G.uniform3f(scene.roadArea,roads.x,roads.y,roads.d);
     G.uniform2f(scene.angle,Math.cos(yaw),Math.sin(yaw));
     let grid=1;while(grid*scale<3.5)grid*=5;
     G.uniform1f(scene.grid,showGrid<0?-grid:showGrid?grid:0);
     G.clear(G.DEPTH_BUFFER_BIT);G.disable(G.DEPTH_TEST);
     G.bindVertexArray(null);G.uniform1i(scene.pass,2);G.drawArrays(G.TRIANGLES,0,3);
     G.enable(G.DEPTH_TEST);G.depthFunc(G.LESS);
     G.uniform1i(scene.pass,0);G.bindVertexArray(world.vao);
     G.drawElements(G.TRIANGLES,world.count,G.UNSIGNED_INT,0);
     drawCampuses(scene,5);
   }
   // Copy the actual 24-bit depth attachment, not a shader approximation into
   // the implementation-dependent default framebuffer. All dynamic geometry
   // and sprites share finalBuffer until the color-only present at frame end.
   G.bindFramebuffer(G.READ_FRAMEBUFFER,stillBuffer);
   G.bindFramebuffer(G.DRAW_FRAMEBUFFER,finalBuffer);
   G.blitFramebuffer(0,0,W,H,0,0,W,H,G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT,G.NEAREST);
   G.bindFramebuffer(fb,finalBuffer);
   G.enable(G.DEPTH_TEST);G.depthMask(true);G.depthFunc(G.LESS);moodDirty=false;
   moving=!!cars.length;
   if(moving){
     contact.used=0;beams.used=0;aura.used=0;
     for(const b of carBatches)if(b)b.used=0;
     const focal=focalLength(h),radius=focal/scale;
     const lift=v.perspective===false?0:Math.sqrt(1-tilt*tilt);
     const alongX=Math.sin(yaw)*lift,alongY=Math.cos(yaw)*lift;
     for(const c of cars){
       if((c.roadHeight||0)<-.001)continue; // Underground traffic is hidden until tunnel view exists.
       const n=(vehicleDisplayColor(c.color)>>>0)||0xf5f0dbff;
       const depth=radius-(c.x-center.x)*alongX-(c.y-center.y)*alongY;
       const pixels=.56*focal*ratio/Math.max(.01,depth);
       const kind=c.f1?2:vehicleVisualKind(n);
       let slot=c.waste?33:kind===2?2:originalVehicle?fleetBatch(n,pixels,quality,cars.length):kind;
       if(!c.waste&&kind===0){
         const detailed=pixels>=(quality==='low'?36:quality==='veryHigh'?14:22);
         slot=pixels<5&&cars.length>150?0:(detailed?3:13)+modelForColor(n);
       }
       const b=carBatches[slot]??=carBatch(slot>=13?roadCar(slot-13,true):slot<11?roadCar(slot-3):originalVehicle(slot-3));
       let i=reserveCar(b);
       const data=b.data,dx=Math.cos(c.angle),dy=Math.sin(c.angle);
       data[i++]=c.x;data[i++]=c.y;data[i++]=dx;data[i++]=dy;
       if(!c.waste&&slot>=3&&quality!=='low'&&!c.air?.altitude&&!c.roadHeight&&pixels>=8){
         const j=reserveCar(contact),d=contact.data;
         d[j]=c.x;d[j+1]=c.y;d[j+2]=dx;d[j+3]=dy;
       }
       if(cycle[2]>.01&&c.id&&!c.air?.altitude&&!c.roadHeight&&pixels>=4){
         const k=reserveCar(beams),beam=beams.data;
         beam[k]=c.x;beam[k+1]=c.y;beam[k+2]=dx;beam[k+3]=dy;
       }
       if(kind===2&&!c.waste){
         const j=reserveCar(aura),d=aura.data;
         const pulse=1+.045*Math.sin(performance.now()*.003+c.x*2+c.y);
         d[j]=c.x;d[j+1]=c.y;d[j+2]=dx*pulse;d[j+3]=dy*pulse;
         d[j+4]=(n>>>24)/255;d[j+5]=(n>>>16&255)/255;d[j+6]=(n>>>8&255)/255;
         d[j+7]=(c.air?.altitude||0)*5+(c.roadHeight||0);
       }
       const charge=c.air?.air==='warp'?.18+.52*(c.air.fraction||0):0;
       data[i++]=(n>>>24)/255*(1-charge)+charge;data[i++]=(n>>>16&255)/255*(1-charge)+charge;data[i++]=(n>>>8&255)/255*(1-charge)+charge;
       data[i++]=(c.air?.altitude||0)*5+(c.roadHeight||0);
     }
     G.useProgram(scene.p);G.uniform1i(scene.pass,3);G.depthFunc(G.LESS);
     if(contact.used){
       G.depthMask(false);G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA);
       drawBatch(contact);
       G.disable(G.BLEND);G.depthMask(true);
     }
     if(beams.used){
       G.depthMask(false);G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE);
       drawBatch(beams);
       G.disable(G.BLEND);G.depthMask(true);
     }
     if(aura.used){
       G.depthMask(false);G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE);
       drawBatch(aura);
       G.disable(G.BLEND);G.depthMask(true);
     }
     for(const b of carBatches)if(b?.used)drawBatch(b);
   }
   // The cached world depth is now present in the same 24-bit attachment.
   if(signalBatches.some(b=>b.count)){
     G.useProgram(scene.p);G.uniform1i(scene.pass,3);G.depthFunc(G.LESS);
     for(const b of signalBatches)if(b.count){
       G.bindVertexArray(b.mesh.vao);
       G.drawElementsInstanced(G.TRIANGLES,b.mesh.count,G.UNSIGNED_INT,0,b.count);
     }
   }
   if(shows)drawShows(v,center,W,H,ratio,cycle[2],reduceLights);
   if(preview.length&&ghost.count){
     G.useProgram(scene.p);G.uniform1i(scene.pass,0);
     G.enable(G.BLEND);G.blendColor(0,0,0,.74);G.blendFunc(G.CONSTANT_ALPHA,G.ONE_MINUS_CONSTANT_ALPHA);
     G.bindVertexArray(ghost.vao);G.drawElements(G.TRIANGLES,ghost.count,G.UNSIGNED_INT,0);
     G.disable(G.BLEND);
   }
   if(showAI)drawAI(details,sites,v,center,W,H,ratio);
   if(first&&G.getError()!==G.NO_ERROR)throw Error('Scene render failed');
   first=false;
 }
 function drawMood(entries,v){
   if(G.isContextLost()||!entries.length)return;
   moodDirty=true;
   const groups=new Map(),R=focalLength(v.h)/v.scale;
   for(const {sprite,q,anchor,size} of entries){
     const depth=v.perspective===false?.85-(R-anchor.depth)/140:1-DEPTH_NEAR_RATIO*R/anchor.depth;
     if(!(depth>=0&&depth<=1))continue;
     let a=groups.get(sprite);if(!a)groups.set(sprite,a=[]);
     const x=q.x-size/2,y=q.y-size/2;
     for(const [u,t] of [[0,0],[1,0],[0,1],[0,1],[1,0],[1,1]])
       a.push(x+u*size,y+t*size,depth,anchor.x,anchor.y,u,t);
   }
   G.bindFramebuffer(fb,finalBuffer);G.useProgram(moodProgram.p);
   G.uniform2f(moodViewport,v.w,v.h);
   G.bindVertexArray(moodVao);G.bindBuffer(G.ARRAY_BUFFER,moodBuffer);
   G.enable(G.DEPTH_TEST);G.depthFunc(G.LEQUAL);G.depthMask(false);
   G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA);
   try{
     for(const [sprite,vertices] of groups){
       G.activeTexture(G.TEXTURE7);
       let texture=moodTextures.get(sprite);
       if(!texture){
         if(moodTextures.size>=8){const old=moodTextures.keys().next().value;G.deleteTexture(moodTextures.get(old));moodTextures.delete(old);}
         texture=G.createTexture();moodTextures.set(sprite,texture);G.bindTexture(tex,texture);
         G.texImage2D(tex,0,G.RGBA,G.RGBA,G.UNSIGNED_BYTE,sprite);
         G.texParameteri(tex,G.TEXTURE_MIN_FILTER,G.LINEAR);G.texParameteri(tex,G.TEXTURE_MAG_FILTER,G.LINEAR);
         G.texParameteri(tex,G.TEXTURE_WRAP_S,G.CLAMP_TO_EDGE);G.texParameteri(tex,G.TEXTURE_WRAP_T,G.CLAMP_TO_EDGE);
       }else G.bindTexture(tex,texture);
       G.bufferData(G.ARRAY_BUFFER,new Float32Array(vertices),G.DYNAMIC_DRAW);
       G.drawArrays(G.TRIANGLES,0,vertices.length/7);
     }
   }finally{
     G.disable(G.BLEND);G.depthMask(true);G.depthFunc(G.LESS);G.bindVertexArray(null);
     G.activeTexture(G.TEXTURE0);
   }
 }
 function present(){
   if(G.isContextLost())return;
   const W=canvas.width,H=canvas.height;
   G.bindFramebuffer(G.READ_FRAMEBUFFER,finalBuffer);G.bindFramebuffer(G.DRAW_FRAMEBUFFER,null);
   G.blitFramebuffer(0,0,W,H,0,0,W,H,G.COLOR_BUFFER_BIT,G.NEAREST);
   G.bindFramebuffer(fb,null);
 }
 canvas.dataset.renderer='webgl-depth24-v2';
 canvas.setAttribute('aria-hidden','true');
 canvas.style.cssText='position:absolute;inset:0;width:100%;height:100dvh;pointer-events:none';
 target.before(canvas);target.style.position='relative';
 return {canvas,isLost:()=>G.isContextLost(),frame,drawMood,present,setQuality(value){if(quality!==value){quality=value;atlas=null;roads=null;cached='';}}};
}
