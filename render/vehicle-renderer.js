import {VEHICLE_MODELS} from './vehicle-models.js?v=drive1';
const COLORS=[0xf5f0dbff,0xe56447ff,0x408cc7ff,0xe4ab47ff,0xced7dbff,0x426173ff,0x9a5449ff,0xedeee6ff];
export function modelForColor(color){const n=color>>>0,i=COLORS.indexOf(n);return i>=0?i:((n>>>8)^(n>>>16))&7;}
export function createVehicleRenderer(canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true});if(!gl)return null;
 const program=gl.createProgram();
 function shader(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh);}
 shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 rawPos;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec4 paint;
 layout(location=3) in vec4 pose;
 layout(location=4) in vec3 tint;
 uniform vec4 camera;
 uniform vec4 projection;
 uniform vec2 screen;
 uniform vec4 daylight;
 uniform vec2 sun;
 out vec4 col;
 void main(){
 vec3 v=rawPos*.0001;mat2 rot=mat2(pose.z,pose.w,-pose.w,pose.z);
 vec2 p=pose.xy+rot*v.xz;
 vec2 n=rot*normal.xz;
 p=mat2(camera.z,camera.w,-camera.w,camera.z)*p-projection.zw;
 float tilt=camera.y,lift=sqrt(max(0.,1.-tilt*tilt)),depth=projection.y-p.y*lift-v.y*tilt;
 float f=projection.x;
 gl_Position=vec4(2.*f*p.x/screen.x,-2.*f*(p.y*tilt-v.y*lift)/screen.y,depth-.1,depth);
 float light=daylight.x+daylight.y*max(0.,normal.y)+daylight.z*max(0.,dot(n,sun))+daylight.w*normal.y;
 vec3 rgb=paint.rgb*mix(vec3(1.),tint,paint.a);
 col=vec4(pow(max(vec3(0.),rgb*light),vec3(.454545)),1.);
 }`);
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision mediump float;in vec4 col;out vec4 frag;void main(){frag=col;}`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const u=k=>gl.getUniformLocation(program,k),cam=u('camera'),proj=u('projection'),screen=u('screen'),day=u('daylight'),sun=u('sun');
 const meshes=new Map(),instances=gl.createBuffer();
 function mesh(id){if(meshes.has(id))return meshes.get(id);const m=VEHICLE_MODELS[id],raw=atob(m.data),bytes=Uint8Array.from(raw,x=>x.charCodeAt(0)),buffer=gl.createBuffer();
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);const item={buffer,count:m.count};meshes.set(id,item);return item;}
 function attr(i,n,type,normalized,stride,offset,divisor){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,type,normalized,stride,offset);gl.vertexAttribDivisor(i,divisor);}
 const linear=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;};
 return (cars,v,dpr,pc,light)=>{
 if(canvas.width!==Math.round(v.w*dpr)||canvas.height!==Math.round(v.h*dpr)){canvas.width=Math.round(v.w*dpr);canvas.height=Math.round(v.h*dpr);}
 gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);
 gl.uniform4f(cam,v.scale,v.tilt,Math.cos(v.yaw),Math.sin(v.yaw));gl.uniform4f(proj,pc.f,pc.R,pc.u,pc.v);gl.uniform2f(screen,v.w,v.h);
 gl.uniform4f(day,light.ambient,light.roof,light.direct,light.bottom);gl.uniform2f(sun,light.dx,light.dy);
 const groups=new Map();for(const c of cars){const id=c.model??modelForColor(c.color),n=c.color>>>0;if(!groups.has(id))groups.set(id,[]);groups.get(id).push(c.x,c.y,Math.cos(c.angle),Math.sin(c.angle),linear(n>>>24),linear((n>>>16)&255),linear((n>>>8)&255));}
 for(const [id,data] of groups){const m=mesh(id);gl.bindBuffer(gl.ARRAY_BUFFER,m.buffer);attr(0,3,gl.SHORT,false,16,0,0);attr(1,3,gl.SHORT,true,16,6,0);attr(2,4,gl.UNSIGNED_BYTE,true,16,12,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.DYNAMIC_DRAW);attr(3,4,gl.FLOAT,false,28,0,1);attr(4,3,gl.FLOAT,false,28,16,1);gl.drawArraysInstanced(gl.TRIANGLES,0,m.count,data.length/7);}
 };
}
