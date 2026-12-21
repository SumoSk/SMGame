import {models} from './models.js?v=r44.19';
import {importedGeometry} from './imported-models.js?v=r44.19';
import {CATALOG} from '../core/catalog.js?v=r44.19';
import {FIXED_LIGHT} from './light-clock.js?v=r44.19';

// Expand the low-poly primitives once per model. Copies share one vertex buffer.
function geometry(key,far){
 const t=CATALOG[key],out=[];
 for(const [kind,color,x,y,z,w,h,d,ry,rx,rz] of models[key]){
  if(far&&Math.max(w,h,d)<.32)continue;
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255);
  function transform([a,b,c]){
   a*=w;b*=h;c*=d;
   const spin=(u,v,r)=>[u*Math.cos(r)-v*Math.sin(r),u*Math.sin(r)+v*Math.cos(r)];
   [a,b]=spin(a,b,rz);[c,a]=spin(c,a,ry);[b,c]=spin(b,c,rx);
   return [a+x-t.plotWidth/2,b+y,c+z-t.plotHeight/2];
  }
  function tri(a,b,c){
   const [u,v,s]=b.map((n,i)=>n-a[i]),[p,q,r]=c.map((n,i)=>n-a[i]);
   const nx=v*r-s*q,ny=s*p-u*r,nz=u*q-v*p,L=Math.hypot(nx,ny,nz)||1;
   for(const pos of [a,b,c])out.push(...pos,nx/L,ny/L,nz/L,...rgb);
  }
  if(kind>=10){const v=importedGeometry[kind-10];for(let i=0;i<v.length;i+=9)tri(transform(v.slice(i,i+3)),transform(v.slice(i+3,i+6)),transform(v.slice(i+6,i+9)));continue;}
  const rings=kind===2?[[0,-1],[.83,-.52],[1,.12],[.68,.78],[0,1]]:
    kind===1?[[0,-.5],[1,-.5],[1,.5],[0,.5]]:
    kind===4?[[0,-.5],[1,-.5],[0,.5]]:null;
  if(rings){
   let last;const n=far?5:8;
   for(const [radius,level] of rings){
    const row=[];for(let i=0;i<=n;i++){
     const a=i*Math.PI*2/n;row.push(transform([radius*Math.cos(a),level,radius*Math.sin(a)]));
     if(i&&last){tri(last[i-1],row[i-1],row[i]);tri(last[i-1],row[i],last[i]);}
    }last=row;
   }
  }else{
   const roof=kind===3;
   const corners=Array.from({length:8},(_,i)=>transform([
    i&1?.5:-.5,roof?(i&2?1:0):(i&2?.5:-.5),roof&&(i&2)?0:(i&4?.5:-.5)
   ]));
   for(const [i,j,k,l] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]]){
    tri(corners[i],corners[j],corners[k]);tri(corners[i],corners[k],corners[l]);
   }
  }
 }
 return new Float32Array(out);
}
export function architecture(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 const program=gl.createProgram();
 function shader(type,source){
  const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  gl.attachShader(program,sh);
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec3 color;
 layout(location=3) in vec4 plot;
 uniform vec4 view;
 uniform vec2 pixels;
 uniform vec2 cameraRot;
 uniform vec4 perspectiveCam;
 uniform vec2 clipPlanes;
 uniform int shadow;
 uniform vec4 lightStrength;
 uniform vec2 sunDirection;
 uniform vec3 shadowStyle;
 out vec4 col;
 void main(){
  mat2 rot=mat2(plot.z,plot.w,-plot.w,plot.z);
  vec2 p=plot.xy+rot*pos.xz;
  float h=pos.y;
  vec2 n=rot*normal.xz;
  float tilt=view.w;
  float lift=sqrt(max(0.,1.-tilt*tilt));
  float light=lightStrength.x+lightStrength.y*max(normal.y,0.)+lightStrength.z*max(0.,dot(n,sunDirection))+lightStrength.w*normal.y;
  col=vec4(color*light,1.);
  if(shadow==1){p+=shadowStyle.xy*h;h=0.;col=vec4(.04,.12,.13,shadowStyle.z);}
  p=mat2(cameraRot.x,cameraRot.y,-cameraRot.y,cameraRot.x)*p;
  vec2 screen=view.xy+view.z*vec2(p.x,p.y*tilt-h*lift);
  if(perspectiveCam.x>0.){
   float f=perspectiveCam.x,R=perspectiveCam.y;
   vec2 local=p-perspectiveCam.zw;
   float depth=R-local.y*lift-h*tilt;
   float n=clipPlanes.x,far=clipPlanes.y;
   gl_Position=vec4(2.*f*local.x/pixels.x,-2.*f*(local.y*tilt-h*lift)/pixels.y,((far+n)*depth-2.*far*n)/(far-n),depth);
  }else gl_Position=vec4(screen/pixels*vec2(2.,-2.)+vec2(-1.,1.),-(p.y*lift+h*tilt)/2048.,1.);
 }`);
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 in vec4 col;
 out vec4 frag;
 void main(){frag=vec4(col.rgb*col.a,col.a);}`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);const cache=new Map(),instances=gl.createBuffer();
 const uni=k=>gl.getUniformLocation(program,k);
 const view=uni('view'),pixels=uni('pixels'),shadow=uni('shadow'),cameraRot=uni('cameraRot'),perspectiveCam=uni('perspectiveCam'),clipPlanes=uni('clipPlanes'),lightStrength=uni('lightStrength'),sunDirection=uni('sunDirection'),shadowStyle=uni('shadowStyle');
 const bounds=new Map();
 const attr=(i,n,stride,offset)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride,offset)};
 return (lots,w,h,dpr,ox,oy,scale,tilt,yaw=0,pc=null,light=FIXED_LIGHT)=>{
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);
  gl.uniform4f(view,ox,oy,scale,tilt);gl.uniform2f(pixels,w,h);const c=Math.cos(yaw),s=Math.sin(yaw);gl.uniform2f(cameraRot,c,s);gl.uniform4f(perspectiveCam,pc?.f||0,pc?.R||0,pc?.u||0,pc?.v||0);gl.uniform2f(clipPlanes,pc?.near||.1,pc?.far||3800);
  gl.uniform4f(lightStrength,light.ambient,light.roof,light.direct,light.bottom);gl.uniform2f(sunDirection,light.dx,light.dy);gl.uniform3f(shadowStyle,light.sx,light.sy,light.alpha);
  const groups=new Map();
  for(const l of lots){
   if(!l.key)continue;const x=ox+(c*l.x-s*l.y)*scale,y=oy+(s*l.x+c*l.y)*scale*tilt;
   let b=bounds.get(l.key);if(!b){const t=CATALOG[l.key];let height=0;for(const model of models[l.key])height=Math.max(height,model[3]+Math.hypot(model[5],model[6],model[7]));b={r:Math.hypot(t.plotWidth,t.plotHeight)/2+2,height};bounds.set(l.key,b);}
   if(pc){
    const u=c*l.x-s*l.y-pc.u,v=s*l.x+c*l.y-pc.v,lift=Math.sqrt(1-tilt*tilt),depth=pc.R-v*lift;
    const r=Math.hypot(b.r,b.height),tx=w/(2*pc.f),ty=h/(2*pc.f);
    if(depth+r<pc.near||depth-r>pc.far||Math.abs(u)>depth*tx+r*Math.hypot(1,tx)||Math.abs(v*tilt)>depth*ty+r*Math.hypot(1,ty))continue;
   }else if(x<-b.r*scale||x>w+b.r*scale||y< -b.r*scale||y>h+(b.r+b.height)*scale)continue;
   if(!groups.has(l.key))groups.set(l.key,[]);
   groups.get(l.key).push(l.x,l.y,Math.cos(l.angle),Math.sin(l.angle));
  }
  for(const pass of light.alpha>0?[1,0]:[0]){
   gl.uniform1i(shadow,pass);
   if(!pass)gl.clear(gl.DEPTH_BUFFER_BIT);
   for(const [key,data] of groups){
    const lod=key+(scale<10?'_far':'');
    if(!cache.has(lod)){
     const vertices=geometry(key,scale<10),buffer=gl.createBuffer();
     gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
     cache.set(lod,{buffer,count:vertices.length/9});
    }
    const {buffer,count}=cache.get(lod);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);attr(0,3,36,0);attr(1,3,36,12);attr(2,3,36,24);
    gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);
    attr(3,4,16,0);gl.vertexAttribDivisor(3,1);
    gl.drawArraysInstanced(gl.TRIANGLES,0,count,data.length/4);
   }
  }
 };
}
