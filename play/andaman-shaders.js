// Camera basis is shared by projected street textures, scenery and vehicle instances.
// Keep more useful depth precision near the actual city, shared with sprite projection.
export const DEPTH_NEAR_RATIO=.02;
export const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec3 material;
layout(location=4) in vec4 pose;
layout(location=5) in vec4 paint;
uniform vec4 camera,screen,area;
uniform vec2 angle;
uniform highp int pass;
out vec3 P,N,C,L;
out vec2 uv;
flat out int mat;
void main(){
 P=pos;N=normal;C=color;mat=int(material.x);uv=material.yz;
 if(pass==2){
   mat=10;
   vec2 ndc=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);
   float d=1.-ndc.y*screen.y*.5*camera.w/(camera.z*screen.w);
   vec2 q=ndc*screen.xy*vec2(.5,-.5/camera.z)/screen.z;
   if(screen.w<0.)d=1.;
   P=vec3(camera.xy+mat2(angle.x,-angle.y,angle.y,angle.x)*q,0.);
   N=vec3(0,0,1);
   gl_Position=vec4(ndc,0.,1.);
   return;
 }
 if(pass==3){
   mat2 R=mat2(pose.z,pose.w,-pose.w,pose.z);
   P.xy=pose.xy+R*P.xy;P.z+=paint.w;N.xy=R*N.xy;
   if(mat==7)C=paint.rgb;
 }
 vec3 a=P-vec3(area.xy,0.);
 L=vec3((a.xy+vec2(.93,-.55)*a.z)/area.z+.5,.75-P.z/80.);
 if(pass==1){gl_Position=vec4(2.*L-1.,1.);return;}
 vec2 v=mat2(angle.x,angle.y,-angle.y,angle.x)*(P.xy-camera.xy);
 float z=screen.w/screen.z-v.y*camera.w-P.z*camera.z;
 vec2 p=vec2(v.x,P.z*camera.w-v.y*camera.z);
 gl_Position=screen.w>0.?vec4(p*screen.w*2./screen.xy,z-${2*DEPTH_NEAR_RATIO}*screen.w/screen.z,z)
   :vec4(p*screen.z*2./screen.xy,.7-P.z/70.,1.);
}`;
const start=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 P,N,C,L;
in vec2 uv;
flat in int mat;
uniform sampler2D foliage;
void cutout(){
 if(mat==1&&texture(foliage,uv).a<.41)discard;
 if(mat==2&&fract(uv.y*18.+abs(uv.x-.5)*2.)<.25&&abs(uv.x-.5)>.05&&fwidth(uv.y)<.08)discard;
}
`;
export const shadow=start+`void main(){cutout();}`;
export const fragment=start+`
uniform vec4 camera,screen,area;
uniform vec2 angle;
uniform sampler2D groundMap,shoreMap,noiseMap;
uniform sampler2DShadow lightMap;
uniform float grid;
uniform highp int pass;
out vec4 frag;
const vec3 sun=vec3(-.632,.374,.68);
float noise2d(vec2 p){return texture(noiseMap,p/256.).r;}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float shade(vec3 l){
 float b=max(.00018,area.z*.0000045);
 vec2 t=vec2(.43/area.w);
 return .25*(texture(lightMap,vec3(l.xy+t,l.z-b))+texture(lightMap,vec3(l.xy-t,l.z-b))
    +texture(lightMap,vec3(l.xy+vec2(t.x,-t.y),l.z-b))+texture(lightMap,vec3(l.xy+vec2(-t.x,t.y),l.z-b)));
}
vec3 lit(vec3 c,float diffuse,float visibility){
 return c*sqrt(vec3(.46,.49,.52)+vec3(.78,.76,.73)*diffuse*visibility);
}
float lines(vec2 v){
 vec2 f=abs(fract(v+.5)-.5)/max(fwidth(v),vec2(.0001));
 return 1.-smoothstep(.1,.85,min(f.x,f.y));
}
// World-anchored procedural rural parcels; no imported textures or per-plant mesh.
float parcelHash(vec2 k){
 float n=mod(k.x*17.+k.y*31.+113.,97.);
 return mod(n*n*13.+n*7.,97.)/97.;
}
vec3 rural(vec2 p,vec3 grass,float n,float grain){
 vec2 u=mat2(.96,.28,-.28,.96)*p;
 vec2 cell=floor(u/vec2(12.,9.)),f=fract(u/vec2(12.,9.));
 float cluster=parcelHash(floor(cell/3.));
 float seed=parcelHash(cell);
 if(cluster<.37||seed<.22)return grass;
 float rim=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
 float aa=clamp(max(fwidth(u.x/12.),fwidth(u.y/9.)),.006,.09);
 float interior=smoothstep(.045-aa,.045+aa,rim);
 float border=smoothstep(.015-aa,.015+aa,rim);
 float rowCoord=(seed<.5?u.x:u.y)*2.15;
 float row=cos(rowCoord*6.283185)*.5+.5;
 float detail=1.-smoothstep(.14,.55,fwidth(rowCoord));
 vec3 crop;
 // Subtle agricultural traces within the city's own ground palette.
 if(seed<.39)crop=grass*vec3(1.025,.96,.92);
 else if(seed<.69)crop=grass*vec3(.96,1.015,.98);
 else crop=grass*vec3(1.025,1.01,.96);
 crop+=(row-.5)*.027*detail+grain*.004;
 vec3 bund=grass*vec3(.97,.96,.93);
 return mix(grass,mix(bund,crop,interior),border*.42);
}
vec3 ground(vec2 p,float vis){
 vec2 q=(p-area.xy)/area.z+.5;
 float h=texture(shoreMap,q).r;
 vec4 a=texture(groundMap,q);
 float lo=noise2d(p*.12),med=noise2d(p*1.13),hi=noise2d(p*6.6),fine=noise2d(p*33.);
 float grain=hash(floor(p*83.))-.5;
 float n=lo*.36+med*.24+hi*.15+fine*.09+noise2d(p*.041)*.16;
 float edge=h+.052*(med-.5)+.041*(hi-.5)+.028*grain;
 vec3 color;
 if(edge<.75){
   vec2 r=mat2(.71,.7,-.7,.71)*p;
   float wave=noise2d(r*vec2(1.2,8.)+med*1.5)*.5+noise2d(r*vec2(3.,19.))*.31+fine*.19;
   float shoal=smoothstep(-.06,.8,edge+.15*(lo-.55));
   color=mix(vec3(.105,.315,.405),vec3(.25,.57,.62),shoal);
   color=mix(color,vec3(.57,.76,.74),smoothstep(.48,.76,edge));
   color+=vec3(.08,.13,.14)*(n-.52)+vec3(.07,.105,.13)*(wave-.5);
   float white=pow(max(0.,sin(edge*71.+med*3.8+hi*2.)),6.)*smoothstep(.51,.74,edge);
   color+=vec3(.26)*(white*smoothstep(.21,.68,hi)+smoothstep(.75,.92,wave+grain*.16));
   color*=mix(vec3(.65,.72,.77),vec3(1.),vis);
 }else{
   vec3 grass=mix(vec3(.32,.46,.30),vec3(.63,.70,.52),smoothstep(.04,.97,n));
   grass+=(hi-.5)*.060+(fine-.5)*.055+grain*.027;
   grass=mix(grass,rural(p,grass,n,grain),smoothstep(.975,.998,edge));
   vec3 sand=vec3(.88,.83,.72)+(n-.5)*.085+grain*.018;
   color=lit(mix(sand,grass,smoothstep(.84,.988,edge)),.68,vis);
   if(grid>0.&&h>.93)color=mix(color,vec3(1.,1.,.90),lines(p/grid)*.51+lines(p/(grid*5.))*.15);
   if(grid<0.&&h>.93){
     // HH2 construction grid: 16m medium, 80m major; suppress dense lines at distant zoom.
     float units=0.44/3.4;
     float mid=16.*units,major=80.*units;
     float px=1./max(max(fwidth(p.x),fwidth(p.y)),.0001);
     float midAlpha=min(.36,max(0.,(px*units-.45)*.3));
     color=mix(color,vec3(.20,.26,.27),lines(p/mid)*midAlpha);
     color=mix(color,vec3(.16,.22,.23),lines(p/major)*.38);
   }
 }
 if(a.a>.005){
   vec3 road=a.rgb;
   float lawn=step(road.b+.085,road.g)*step(road.r+.018,road.g);
   road=mix(road,vec3(.46,.60,.40)+(n-.5)*.15,lawn);
   if(road.b>road.r&&road.g>road.r&&road.r>.21)road+=vec3(.03);
   if(road.r<.48&&road.b<.52&&lawn<.5){float grey=dot(road,vec3(.2126,.7152,.0722));road=mix(road,vec3(grey),.76)*.92+vec3(.054,.054,.057);}
   // Keep painted lane lines clean and preserve their contrast in the distance.
   float paintMask=smoothstep(.52,.80,max(a.r,max(a.g,a.b)))*(1.-lawn);
   road+=((hi-.5)*.025+(fine-.5)*.042+grain*.022)*(1.-paintMask*.9);
   vec3 roadLit=lit(road,.68,vis);
   color=mix(color,mix(roadLit,road,paintMask*.32),a.a);
 }
 return color;
}
void main(){
 if(pass==4){
   // Lightweight translucent fill and thin ivory edge; terrain shows through.
   vec2 edge=min(uv,1.-uv);
   vec2 px=max(fwidth(uv),vec2(.0001));
   float rim=1.-smoothstep(.35,1.25,min(edge.x/px.x,edge.y/px.y));
   float alpha=mix(.13,.43,rim);
   frag=vec4(mix(C,vec3(.94,.95,.86),rim*.55),alpha);return;
 }
 if(mat==10){
   vec2 v=(gl_FragCoord.xy/screen.xy)*2.-1.;
   float d=screen.w>0.?1.-v.y*screen.y*.5*camera.w/(camera.z*screen.w):1.;
   vec2 q=v*screen.xy*vec2(.5,-.5/camera.z)/(screen.z*d);
   vec2 pos=camera.xy+mat2(angle.x,-angle.y,angle.y,angle.x)*q;
   vec3 c=ground(pos,shade(vec3((pos-area.xy)/area.z+.5,.75)));
   frag=vec4(c,1.);return;
 }
 cutout();
 vec3 c=C;
 if(mat==11){frag=vec4(c,1.);return;}
 float vis=shade(L),nd=max(0.,dot(N,sun)),ao=1.;
 vec3 view=vec3(angle.y*camera.w,angle.x*camera.w,camera.z);
 
 if(mat==1){
   float l=texture(foliage,uv).r;
   c*=.43+.91*l;
   nd=.38+l*.46;vis=mix(vis,1.,.32);
 }else if(mat==2){
   c*=.74+.24*hash(uv*7.);nd=.72;
 }else if(mat==3||mat==4){
   vec2 st=uv/vec2(mat==4?.48:.68,.56);
   vec2 f=fract(st);
   float seed=hash(floor(st)+floor(dot(P,N)+.001)*4.13);
   vec2 opening=mat==4?vec2(.456,.414):vec2(.356,.327);
   vec2 margin=opening-abs(f-.5);
   float pane=smoothstep(-.013,.019,min(margin.x,margin.y));
   vec3 reflection=mix(vec3(.082,.149,.17),vec3(.37,.55,.64),seed*.51+.45*fract(sin(dot(N,vec3(71,2,0)))*35.));
   reflection+=vec3(.095,.129,.145)*noise2d(P.xy*.39+P.z*.51);
   reflection*=.72+.28*smoothstep(.04,.113,margin.y);
   if(seed>.76)reflection=mix(reflection,vec3(.68,.701,.657),.6*smoothstep(.43,.47,f.y));
   if(mat==3&&abs(f.x-.5)<.016)reflection=C*.74;
   c=mix(c,reflection,pane);
   c*=.77+.23*smoothstep(.0,.17,1.-f.y);
   ao=.77+.23*smoothstep(.04,.78,P.z);

 }else if(mat==12){
   // Square 0.28-unit panes with a recessed reveal and beveled metal frame.
   // Directional sky gradients and subtle per-pane variation, without extra geometry.
   vec2 st=uv/vec2(.28);
   vec2 f=fract(st);
   vec2 e=min(f,1.-f);
   float d=min(e.x,e.y);
   float aa=clamp(max(fwidth(st.x),fwidth(st.y))*.42,.008,.065);
   float pane=smoothstep(.068-aa,.068+aa,d);
   float innerPane=smoothstep(.115-aa,.115+aa,d);
   float sky=clamp(.5+.5*dot(N.xy,vec2(-.55,.72)),0.,1.);
   float seed=hash(floor(st)+floor(dot(P,N)*9.)+floor(P.z/.56)*3.7);
   vec3 low=vec3(.12,.21,.27),high=vec3(.48,.60,.65);
   float cloud=noise2d(P.xy*.25+P.z*.23);
   float blend=clamp(.18+.36*sky+.26*seed+.13*cloud+.12*f.y,0.,1.);
   vec3 refl=mix(low,high,blend);
   refl=mix(refl,C,.18);
   refl+=.030*(noise2d(P.xy*.65+P.z*.38)-.5);
   // The upper/left lip catches light; lower/right inner edge casts a thin shadow.
   float lip=(e.x>=e.y)?step(.5,f.y):step(f.x,.5);
   vec3 frame=mix(vec3(.20,.27,.30),vec3(.47,.54,.54),.28+.42*sky);
   frame*=.72+.40*lip;
   vec3 reveal=refl*(.66+.20*lip);
   c=mix(frame,mix(reveal,refl,innerPane),pane);
   frag=vec4(c*mix(vec3(.70,.76,.80),vec3(1.),.40+.60*vis),1.);return;
 }else if(mat==5){
   c*=.87+.16*fract(uv.y*8.)+.07*sin(uv.x*85.);
 }else if(mat==6)c*=.75+.25*fract(uv.x*13.);
 else if(mat==8)c*=.76+.24*cos(160.*length(uv-.085));
 else if(mat==9)c+=.105*(noise2d(uv*16.)-.5);
 else if(mat==7)c+=.15*pow(max(0.,dot(normalize(view+sun),N)),12.);
 else c+=(noise2d((P.xy+P.z)*13.)-.5)*.045;
 if(mat!=1&&mat!=2&&mat!=7)ao*=.81+.19*smoothstep(.01,.37,P.z);
 vec3 result=lit(c,nd,vis)*ao;
 frag=vec4(result,1.);
}`;
