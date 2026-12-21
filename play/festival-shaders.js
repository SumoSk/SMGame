import {DEPTH_NEAR_RATIO} from './andaman-shaders.js?v=r44.19';
// R39. Each show uses cached, instanced geometry, independent of the world atlas.
// aux carries a pivot or motion parameters. The shadow/terrain pass stays static.
export const showVertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 aux;
layout(location=2) in vec3 tint;
layout(location=3) in vec3 modeUV;
layout(location=4) in vec4 pose;
uniform vec4 camera,screen,show;
uniform vec2 angle;
out vec2 uv;
out vec3 colour;
flat out int effect;
out float energy;
mat2 spin(float a){float s=sin(a),c=cos(a);return mat2(c,s,-s,c);}
void main(){
 vec3 p=pos;
 effect=int(modeUV.x);
 uv=modeUV.yz;
 colour=tint;
 energy=1.;
 float seed=fract(dot(floor(pose.xy),vec2(.119,.321)))*6.283185;
 float t=show.x+seed, beat=show.y+seed, lively=show.w;
 mat2 lot=mat2(pose.z,pose.w,-pose.w,pose.z);
 mat2 view=mat2(angle.x,angle.y,-angle.y,angle.x);
 if(effect==11||effect==12)uv.x+=aux.x;
 if(effect==7&&aux.y>0.)uv.x=aux.x+uv.x*aux.y;
 if(effect==1||effect==2){
   // Wheel rim rotates as a rigid assembly. Cabins only translate.
   mat2 R=spin(t*.245);
   if(effect==1)p.xz=aux.xy+R*(p.xz-aux.xy);
   else p.xz+=R*aux.xy-aux.xy;
   energy=.84+.16*lively*sin(beat*3.9+aux.z);
 }else if(effect==3){
   p.xy=aux.xy+spin(t*.66)*(p.xy-aux.xy);
   if(aux.z>=0.)p.z+=.039*sin(t*2.7+aux.z);
 }else if(effect==4){
   // Same bank-free centreline and its derivative as the two physical rails.
   float a=t*1.16+aux.z;
   vec2 r=vec2(1.115,.545);
   vec3 track=vec3(aux.xy+r*vec2(cos(a),sin(a)),.755+.266*sin(2.*a)+.139*cos(3.*a));
   vec3 forward=normalize(vec3(-r.x*sin(a),r.y*cos(a),.532*cos(2.*a)-.417*sin(3.*a)));
   vec3 side=normalize(vec3(-forward.y,forward.x,0.));
   p=track+mat3(forward,side,cross(forward,side))*pos;
 }else if(effect==5){
   p.z=aux.x+(p.z-aux.x)*(.83+.22*sin(t*2.1+aux.y));
 }else if(effect==6){
   float dance=sin(t*7.2+aux.y);
   p.x+=aux.z*.021*dance;
   p.z+=aux.z*(.012+.012*cos(t*7.2+aux.y));
 }else if(effect==13){
   float walk=t*.67+aux.x;
   p.x+=sin(walk)*aux.y+aux.z*.028*cos(walk)*sin(walk*12.)*(1.-uv.y);
   p.z+=.006*abs(cos(walk)*sin(walk*12.));
 }else if(effect==14){
   float age=fract(t*.56+aux.y+aux.z);
   p.x+=aux.x*(.078*sin(age*5.+aux.y*6.)+(uv.x-.5)*(.28+.48*age));
   p.z+=aux.x*(age+.59*(uv.y-.5));
   energy=sin(age*3.141593);
 }else if(effect==8){
   energy=.76+.24*lively*sin(beat*7.1+aux.x);
 }else if(effect==9){
   // Camera-facing, tapered ribbons from the real light heads. The depth
   // buffer occludes each segment independently behind the stage or a roof.
   float sweep=sin(beat*.69+aux.y)*.49*lively;
   vec3 dir=vec3(lot*vec2(aux.x+sweep,.24*cos(beat*.52+aux.y)*lively-.09),1.);
   vec3 eye=vec3(angle.y*camera.w,angle.x*camera.w,camera.z);
   vec3 side=cross(dir,eye);
   side/=max(.04,length(side));
   p.xy=pose.xy+lot*p.xy;
   p+=dir*uv.y*aux.z+side*(uv.x-.5)*(.054+uv.y*aux.z*.192);
   energy=(.69+.28*lively*sin(beat*4.4+aux.y))*smoothstep(.05,.44,camera.w);
 }else if(effect==10){
   p.xy=pose.xy+lot*p.xy;
   vec2 q=(uv-.5)*aux.x;
   p+=vec3(angle.x,-angle.y,0.)*q.x+vec3(-angle.y*camera.z,-angle.x*camera.z,camera.w)*q.y;
   energy=.78+.22*lively*cos(beat*5.3+aux.y);
 }
 if(effect!=9&&effect!=10)p.xy=pose.xy+lot*p.xy;
 vec2 v=view*(p.xy-camera.xy);
 float depth=screen.w/screen.z-v.y*camera.w-p.z*camera.z;
 vec2 xy=vec2(v.x,p.z*camera.w-v.y*camera.z);
 gl_Position=screen.w>0.?vec4(xy*screen.w*2./screen.xy,depth-${2*DEPTH_NEAR_RATIO}*screen.w/screen.z,depth)
  :vec4(xy*screen.z*2./screen.xy,.7-p.z/70.,1.);
}`;
export const showFragment=`#version 300 es
precision highp float;
uniform vec4 show;
in vec3 colour;
in vec2 uv;
in float energy;
flat in int effect;
out vec4 frag;
void main(){
 float night=show.z;
 if(effect==14){
   vec2 q=(uv-.5)*2.;
   frag=vec4(colour,.42*energy*pow(max(0.,1.-dot(q,q)),2.));return;
 }
 if(effect==9){
   float d=abs(uv.x*2.-1.);
   float beam=(1.-smoothstep(.02,1.,d))*.59+.37*(1.-smoothstep(.0,.22,d));
   frag=vec4(colour,night*energy*beam*(1.-smoothstep(.0,1.,uv.y)));return;
 }
 if(effect==10){
   vec2 p=abs(uv-.5)*2.;
   float halo=pow(max(0.,1.-length(p)),3.);
   frag=vec4(colour,night*energy*(halo+.22*max(0.,1.-min(p.x,p.y)*38.)*max(0.,1.-length(p))));return;
 }
 vec3 c=colour;
 if(effect==11||effect==12){
   float d=abs(fract(uv.x*.217-show.y*.347)-.5);
   float pulse=show.w*(1.-smoothstep(.018,.184,d));
   if(effect==12){
     float halo=1.-smoothstep(.0,.5,abs(uv.y-.5));
     frag=vec4(c,halo*halo*night*(.48+.26*pulse));return;
   }
   c=mix(c*.72,c*(.93+.33*pulse)+vec3(.48*pulse),night);
 }else if(effect==7){
   float x=uv.x*6.2831853,theta=show.y;
   float wave=uv.y-.48-.19*sin(x+theta*1.42)-.078*sin(x*2.2-theta*1.32);
   float glow=1.-smoothstep(.008,.106,abs(wave));
   float bars=.5+.5*cos(36.*wave+theta*2.);
   c=mix(vec3(.18,.024,.47),colour,.47+.41*sin(x+theta+.5));
   c=mix(c,vec3(.03,.81,1.),bars*.61)+glow*.73;
 }else if(effect==8){
   float bulb=1.-smoothstep(.2,.48,abs(fract(uv.x)-.5));
   c*=energy*(.72+.37*bulb);
 }else if(effect==6||effect==4||effect==13){
   c*=mix(.94,.52,night);c+=vec3(.072,.024,.086)*night;
 }else{
   c*=mix(.87,1.1,night)*energy;
 }
 frag=vec4(c,1.);
}`;
