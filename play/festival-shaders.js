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
 if(effect>=15){
   float size=.16;
   vec3 right=vec3(angle.x,-angle.y,0.);
   vec3 vertical=vec3(-angle.y*camera.z,-angle.x*camera.z,camera.w);
   if(effect==15||effect==19){
     float cycle=fract(t/5.+aux.x*.2);
     float lift=2.8+1.4*fract(aux.x*.71+seed);
     if(effect==19){
       float age=cycle/.19-aux.y*.22;
       p.z+=lift*(1.-pow(1.-clamp(age,0.,1.),2.));
       energy=(1.-aux.y)*step(0.,age)*(1.-smoothstep(.92,1.,age));
       size=.21-.1*aux.y;
     }else{
       float age=(cycle-.19)/.445-aux.z*.019;
       float a=clamp(age,0.,1.);
       float azimuth=aux.y*391.74+aux.x;
       float h=aux.y*2.-1.;
       vec3 dir=vec3(vec2(cos(azimuth),sin(azimuth))*sqrt(max(0.,1.-h*h)),h);
       p+=dir*(1.-exp(-3.25*a))*(1.48+.67*fract(aux.x*.43+seed));
       p.z+=lift-1.68*a*a;
       energy=step(0.,age)*(1.-smoothstep(.32,1.,a))*(1.-aux.z*.22);
       size=.205-.027*aux.z;
       colour=mix(colour,vec3(1.),.86*(1.-smoothstep(0.,.14,a)));
     }
   }else if(effect==16){
     float x=aux.x+uv.x*aux.y;
     float band=floor(aux.z),halo=step(.2,fract(aux.z));
     float jitter=sin(119.*x+floor(t*9.)+band*83.)*.16+cos(51.*x+floor(t*7.))*.09;
     float arch=sin(x*3.141593);
     p.x+=6.28*(x-.5);
     p.y+=arch*(band-1.)*.53;
     p.z+=arch*(.95+band*.43+jitter+.16*sin(t*3.+band));
     p.xy=pose.xy+lot*p.xy;
     p+=vertical*(uv.y-.5)*mix(.063,.38,halo);
     energy=mix(.94,.29,halo)*(.77+.23*cos(t*4.+band));
   }else if(effect==17){
     float a=fract(t*.76+aux.y+aux.x*.21);
     float theta=aux.x+t*.42;
     float ht=aux.z==2.?1.05:1.65+.52*aux.z;
     p.xy+=vec2(cos(theta),sin(theta))*(.12+a*(aux.z==2.?.82:1.19));
     p.z+=4.*a*(1.-a)*ht-.17*a;
     size=.14+.1*a;energy=.68+.26*a;
   }else if(effect==18){
     float theta=t*1.6+aux.x+aux.y*1.68;
     p.xy+=vec2(cos(theta),sin(theta))*1.54;
     p.z+=.7+.47*sin(theta*3.-t);
     size=.18+.22*pow(aux.y,5.);energy=.42+.55*aux.y;
   }else{
     float a=fract(t*.58+aux.x);
     float theta=aux.x*135.6+t*1.2;
     p.xy+=vec2(cos(theta),sin(theta))*(.21+.57*a);
     p.z+=a*(1.03+aux.y*1.6);
     energy=sin(a*3.141593);size=.22;
   }
   energy*=mix(.38,1.,lively);
   if(effect!=16){
     p.xy=pose.xy+lot*p.xy;
     p+=(right*(uv.x-.5)+vertical*(uv.y-.5))*max(size,2.8/screen.z);
   }
 }
 if(effect!=9&&effect!=10&&effect<15)p.xy=pose.xy+lot*p.xy;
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
 if(effect>=15){
   vec2 q=(uv-.5)*2.;
   float d=effect==16?abs(q.y):length(q);
   float glow=1.-smoothstep(.0,1.,d);
   float core=1.-smoothstep(.0,.31,d);
   frag=vec4(colour+vec3(.42*core),energy*(glow*glow+.56*core));return;
 }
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
