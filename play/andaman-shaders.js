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
 // 5 = instanced buildings, 6 = their shadow map. Pose matches the lot basis.
 if(pass==5||pass==6){
   mat2 lot=mat2(pose.z,pose.w,-pose.w,pose.z);
   P.xy=pose.xy+lot*P.xy;N.xy=lot*N.xy;
 }
 if(pass==3){
   mat2 R=mat2(pose.z,pose.w,-pose.w,pose.z);
   P.xy=pose.xy+R*P.xy;P.z+=paint.w;N.xy=R*N.xy;
   if(mat==7||mat==55)C=paint.rgb;
 }
 vec3 a=P-vec3(area.xy,0.);
 L=vec3((a.xy+vec2(.93,-.55)*a.z)/area.z+.5,.75-P.z/80.);
 if(pass==1||pass==6){gl_Position=vec4(2.*L-1.,1.);return;}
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
uniform vec3 roadArea;
uniform sampler2D groundMap,shoreMap,noiseMap,venueSigns,venueFinishes,districtLights,outageMap;
uniform vec4 dayCycle;
float localLight;
uniform sampler2DShadow lightMap;
uniform float grid;
uniform highp int pass;
out vec4 frag;
const vec3 sun=vec3(-.632,.374,.68);
float noise2d(vec2 p){return texture(noiseMap,p/256.).r;}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
// x is darkness, y the warm horizon, z artificial lights and w late night.
vec3 weather(vec3 base){
 vec3 dusk=base*vec3(1.145,.933,.809)+vec3(.046,.012,.013);
 vec3 moon=base*vec3(.264,.368,.559)+vec3(.019,.033,.072);
 return mix(mix(base,dusk,dayCycle.y),moon,dayCycle.x);
}
vec3 bounce(vec2 world){
 return texture(districtLights,(world-area.xy)/area.z+.5).rgb;
}
vec3 room(vec3 base,vec2 f,float pane,float seed,float business){
 float threshold=mix(.80,.60,business)-dayCycle.w*mix(.43,.36,business);
 float on=1.-smoothstep(threshold-.075,threshold+.075,seed);
 float blinds=step(fract(seed*173.21),.3)*smoothstep(.57,.605,f.y);
 float edge=min(min(f.x,1.-f.x),min(f.y,1.-f.y));
 float reveal=smoothstep(.012,.105,edge);
 float mullion=1.-.68*(1.-smoothstep(.012,.027,abs(f.x-.5)));
 float sill=smoothstep(.175,.244,f.y);
 vec3 lamp=mix(vec3(1.,.634,.298),vec3(1.,.913,.681),fract(17.*seed));
 lamp=mix(lamp,vec3(.633,.852,1.),business*.81*step(.48,fract(11.97*seed)));
 float glow=(.49+.55*sill)*(.92+.08*cos(f.x*11.))*(1.-.58*blinds);
 vec3 night=weather(base);
 vec3 inside=lamp*glow*reveal*mullion+vec3(.064,.036,.012);
 return mix(night,inside,pane*on*localLight);
}
float shade(vec3 l){
 float b=max(.00018,area.z*.0000045);
 // Broaden the existing four shadow taps only in close views.
 vec2 t=vec2(min(.75,.38+.005*screen.z)/area.w);
 return .25*(texture(lightMap,vec3(l.xy+t,l.z-b))+texture(lightMap,vec3(l.xy-t,l.z-b))
    +texture(lightMap,vec3(l.xy+vec2(t.x,-t.y),l.z-b))+texture(lightMap,vec3(l.xy+vec2(-t.x,t.y),l.z-b)));
}
vec3 lit(vec3 c,float diffuse,float visibility){
 // The palette is already display encoded. Cool sky fill and warm direct sun.
 return c*(vec3(.555,.637,.731)+vec3(.812,.638,.392)*diffuse*visibility);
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
 vec4 a=texture(groundMap,(p-roadArea.xy)/roadArea.z+.5,-.38);
 float hi=noise2d(p*6.6);
 float grain=hash(floor(p*83.))-.5;
 // Opaque R27 asphalt covers the terrain. Skip the grass, parcel, water and
 // paint work here. Filtered markings and curbs use the normal R28 path.
 const vec3 asphalt=vec3(48.,54.,62.)/255.;
 vec2 detailUV=p*(33./256.);
 vec2 detailDx=dFdx(detailUV),detailDy=dFdy(detailUV);
 if(a.a>.999&&all(lessThan(abs(a.rgb-asphalt),vec3(.015)))){
   float fine=textureGrad(noiseMap,detailUV,detailDx,detailDy).r;
   float grey=dot(asphalt,vec3(.2126,.7152,.0722));
   vec3 surface=mix(asphalt,vec3(grey),.76)*.92+vec3(.054,.054,.057);
   surface+=(hi-.5)*.025+(fine-.5)*.042+grain*.022;
   return surface*sqrt(vec3(.46,.49,.52)+vec3(.78,.76,.73)*.68*vis);
 }
 float h=texture(shoreMap,q).r;
 float lo=noise2d(p*.052),med=noise2d(p*.63);
 float n=lo*.52+med*.29+hi*.19;
 float edge=h+.052*(med-.5)+.041*(hi-.5)+.028*grain;
 vec3 color;
 if(edge<.75){
   vec2 r=mat2(.71,.7,-.7,.71)*p;
   float wave=noise2d(r*vec2(1.2,8.)+med*1.5)*.65+noise2d(r*vec2(3.,19.))*.35;
   float shoal=smoothstep(-.06,.8,edge+.15*(lo-.55));
   color=mix(vec3(.04,.404,.56),vec3(.092,.737,.749),shoal);
   color=mix(color,vec3(.54,.86,.808),smoothstep(.48,.76,edge));
   color+=vec3(.08,.13,.14)*(n-.52)+vec3(.07,.105,.13)*(wave-.5);
   float white=pow(max(0.,sin(edge*71.+med*3.8+hi*2.)),6.)*smoothstep(.51,.74,edge);
   // Broad reflection lobe follows the camera. Wave crests stay anchored in world space.
   vec2 eye=vec2(angle.y,angle.x)*camera.w;
   if(screen.w>0.)eye+=(camera.xy-p)*(screen.z/screen.w);
   float gleam=clamp(.48-dot(eye,sun.xy),.08,1.);
   float crest=smoothstep(.70,.94,wave+grain*.07);
   color+=vec3(.28)*white*smoothstep(.21,.68,hi);
   color+=vec3(1.,.98,.84)*gleam*(.038+.66*crest);
   color*=mix(vec3(.65,.72,.77),vec3(1.),vis);
 }else{
   // Wide tonal patches, small grass tufts and fine sunlit tips. World UVs
   // keep the turf still when panning. Fade high frequencies with zoom.
   float meadow=smoothstep(.04,.97,.76*lo+.24*med);
   float tips=textureGrad(noiseMap,detailUV,detailDx,detailDy).r;
   float closeUp=smoothstep(14.,58.,screen.z);
   vec3 grass=mix(vec3(.365,.514,.258),vec3(.569,.659,.341),meadow);
   grass+=(hi-.5)*.063+(tips-.5)*.105+grain*.032*closeUp;
   grass+=vec3(.055,.051,.026)*smoothstep(.64,.92,hi+.29*(tips-.5))*closeUp;
   grass=mix(grass,rural(p,grass,n,grain),smoothstep(.975,.998,edge));
   vec3 sand=vec3(.888,.84,.714)+(n-.5)*.085+grain*.018;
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
   road=mix(road,vec3(.449,.588,.268)+(n-.5)*.13+(hi-.5)*.065+grain*.037,lawn);
   // Keep painted lane lines clean and preserve their contrast in the distance.
   float paintMask=smoothstep(.52,.80,max(a.r,max(a.g,a.b)))*(1.-lawn);
   road+=((hi-.5)*.045+grain*.027+(med-.5)*.018)*(1.-paintMask*.9);
   vec3 roadLit=lit(road,.68,vis);
   color=mix(color,mix(roadLit,road,paintMask*.32),a.a);
 }
 return color;
}
void main(){
 localLight=dayCycle.z;
 if(pass==4){
   // Lightweight translucent fill and thin ivory edge; terrain shows through.
   vec2 edge=min(uv,1.-uv);
   vec2 px=max(fwidth(uv),vec2(.0001));
   float rim=1.-smoothstep(.35,1.25,min(edge.x/px.x,edge.y/px.y));
   float alpha=mix(.13,.43,rim);
   frag=vec4(mix(C,vec3(.94,.95,.86),rim*.55),alpha);return;
 }
 if(mat==55){
   float r=length(uv);
   float halo=(1.-smoothstep(.25,1.,r))*.24;
   float ring=exp(-pow((r-.67)*13.,2.))*.52;
   frag=vec4(mix(C,vec3(1.),ring*.22),halo+ring);return;
 }
 if(mat==48){
   float side=abs(uv.y);
   float edge=1.-smoothstep(.55,1.,side);
   float pair=1.-smoothstep(.05,.43,abs(side-.55));
   float beam=(.20+.36*pair*(1.-uv.x))*edge*(1.-smoothstep(0.,1.,uv.x));
   frag=vec4(1.,.893,.65,beam*localLight);return;
 }
 if(mat==13){
   frag=vec4(.07,.10,.12,.44*(1.-smoothstep(.4,1.,dot(uv,uv))));
   return;
 }
 if(mat==10){
   vec2 v=(gl_FragCoord.xy/screen.xy)*2.-1.;
   float d=screen.w>0.?1.-v.y*screen.y*.5*camera.w/(camera.z*screen.w):1.;
   vec2 q=v*screen.xy*vec2(.5,-.5/camera.z)/(screen.z*d);
   vec2 pos=camera.xy+mat2(angle.x,-angle.y,angle.y,angle.x)*q;
   vec3 c=ground(pos,mix(shade(vec3((pos-area.xy)/area.z+.5,.75)),.67,dayCycle.x));
   localLight*=1.-texture(outageMap,(pos-area.xy)/area.z+.5).a;
   vec3 floorLight=weather(c);
   if(localLight>.0)floorLight+=localLight*bounce(pos)*(.192+c*.86);
   if(grid!=0.)floorLight=mix(floorLight,c,.36*dayCycle.x);
   c=floorLight;
   frag=vec4(c,1.);return;
 }
 cutout();
 float outage=pass==3?0.:texture(outageMap,(P.xy-area.xy)/area.z+.5).a;
 localLight*=1.-outage;
 vec3 c=C;
 if(mat==11){frag=vec4(c*(1.+.13*localLight)*(1.-.85*outage*dayCycle.z),1.);return;}
 float paneLight=0.,seedLight=0.,business=0.;
 vec2 paneUV=vec2(0.);
 float vis=shade(L),nd=max(0.,dot(N,sun)),ao=1.;
 vec3 view=vec3(angle.y*camera.w,angle.x*camera.w,camera.z);
 
 if(mat==51||mat==54){
   // Repeated palace lancets with a radial fanlight or straight residential
   // windows. Fade fine mullions as a bay shrinks to a few screen pixels.
   vec2 v=fract(uv),u=vec2(v.x-.5,v.y);
   float arch=mat==51?1.:0.;
   float radius=length(vec2(u.x,2.13*max(0.,u.y-.715)));
   float edge=max(mix(abs(u.x)-.463,radius-.348,arch),max(.079-u.y,u.y-.934));
   float aa=clamp(fwidth(uv.x)*.54,.008,.13);
   float opening=1.-smoothstep(-aa,aa,edge);
   vec3 trim=mix(c,vec3(.85,.62,.316),1.-smoothstep(.014,.042,abs(edge-.037)));
   float frame=min(abs(u.x),min(abs(u.y-.705),abs(u.y-.343)));
   if(mat==51&&u.y>.715)frame=min(frame,abs(abs(u.x)-(u.y-.715)*2.13)*.63);
   float bars=(1.-smoothstep(.008,.019+aa,frame))*(1.-smoothstep(.034,.166,aa));
   float seed=hash(floor(uv)+floor(3.2*P.z-uv.y)*vec2(.138,.717));
   vec3 sky=mix(vec3(.061,.128,.161),vec3(.362,.605,.687),.25+.62*v.y);
   sky+=.152*(1.-smoothstep(.01,.165,abs(u.x-.529*v.y+.19)));
   vec3 glow=mix(vec3(.89,.428,.155),vec3(1.,.906,.583),.47+.38*seed+.13*cos(9.*v.x));
   vec3 pane=mix(sky,glow*(.76+.24*v.y),localLight);
   pane=mix(pane,vec3(.294,.175,.081),bars*.843);
   vec3 wall=weather(lit(trim,nd,vis))+trim*vec3(.45,.295,.221)*localLight;
   frag=vec4(mix(wall,pane,opening),1.);return;
 }else if(mat==52){
   c+=.116*pow(max(0.,dot(N,normalize(view+sun))),11.);
 }else if(mat==53){
   c=mix(c,vec3(.372,.71,.767),.47)+.135*pow(1.-abs(dot(N,view)),2.);
 }else if(mat==1){
   float l=texture(foliage,uv).r;
   // N.xy carries each crown card's horizontal axis. Light the high, sun-facing leaves.
   float facing=dot(N.xy,sun.xy)*(uv.x-.5);
   c*=.41+1.02*l;
   nd=clamp(.86-.72*uv.y+facing+.24*l,0.,1.);
   vis=mix(vis,1.,.29);
 }else if(mat==2){
   float rib=abs(uv.x-.5);
   c*=.88+.22*(1.-2.*rib)+.09*hash(uv*7.);
   c+=vec3(.10,.077,.02)*(1.-smoothstep(.01,.055,rib));
 }else if(mat==3||mat==4){
   vec2 st=uv/vec2(mat==4?.48:.68,.56);
   vec2 f=fract(st);
   float seed=hash(floor(st)*vec2(2.371,4.782)+floor(dot(P,N)+.001)*4.13);
   vec2 opening=mat==4?vec2(.456,.414):vec2(.356,.327);
   vec2 margin=opening-abs(f-.5);
   float pane=smoothstep(-.013,.019,min(margin.x,margin.y));
   vec3 reflection=mix(vec3(.065,.147,.17),vec3(.46,.72,.79),seed*.51+.45*fract(sin(dot(N,vec3(71,2,0)))*35.));
   float sky=smoothstep(.04,.92,f.y);
   reflection*=.78+.28*sky;
   reflection+=vec3(.124,.139,.141)*(noise2d(P.xy*.39+P.z*.51)+.48*sky);
   reflection+=.082*pow(1.-clamp(abs(dot(N,view)),0.,1.),3.);
   reflection*=.72+.28*smoothstep(.04,.113,margin.y);
   if(seed>.76)reflection=mix(reflection,vec3(.68,.701,.657),.6*smoothstep(.43,.47,f.y));
   // Recessed frames, glass highlights, drawn curtains and a divided sash.
   float frame=smoothstep(.012,.041,min(margin.x,margin.y));
   float lip=smoothstep(.38,.49,abs(f.y-.5));
   reflection*=.73+.27*frame;
   reflection+=.074*(1.-smoothstep(.011,.056,abs(f.x-.32*f.y-.26)));
   if(mat==3&&abs(f.x-.5)<.016)reflection=C*.74;
   if(mat==4)reflection*=1.-.24*(1.-smoothstep(.007,.024,abs(f.y-.71)));
   reflection+=.10*lip;
   paneLight=pane;seedLight=seed;paneUV=f;business=mat==4?1.:0.;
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
   vec3 low=vec3(.10,.245,.33),high=vec3(.52,.74,.84);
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
   c*=mix(vec3(.70,.76,.80),vec3(1.),.40+.60*vis);
   frag=vec4(room(c,f,innerPane,seed,.35),1.);return;
 }else if(mat==15){
   // Recessed shopfront panes. The reflections stay anchored to the building.
   vec2 st=uv/vec2(.262,.486);
   vec2 edge=abs(fract(st)-.5);
   vec2 aa=clamp(.42*fwidth(st),.012,.25);
   vec2 border=smoothstep(vec2(.466)-aa,vec2(.466)+aa,edge);
   float sky=.43+.66*fract(st.y);
   float parallax=dot(vec3(N.y,-N.x,0.),view);
   float sheen=smoothstep(.85,1.,cos(uv.x*7.3-uv.y*2.3+parallax*.86));
   c+=.065*sheen+.07*hash(floor(st));
   float glare=.12*noise2d(P.xy*1.83+P.z*.3)+.14*(1.-abs(dot(N,view)));
   c=mix(c*sky+vec3(.7,.96,1.)*glare,vec3(.106,.17,.19),max(border.x,border.y));
   float seed=hash(floor(st)*vec2(1.845,5.773)+floor(dot(P,N)*3.+.001));
   if(seed>.76)c+=vec3(.18,.107,.029)*(1.-border.x);
   paneLight=1.-max(border.x,border.y);seedLight=seed;paneUV=fract(st);business=.75;
 }else if(mat==16||mat==17){
   float q=(mat==16?uv.x:uv.y)*16.;
   float ridge=fract(q),fade=1.-smoothstep(.38,.86,fwidth(q));
   float seam=fract(q*.2);
   float band=smoothstep(.43,.49,abs(seam-.5));
   c*=1.+(.075*cos(ridge*6.283)-.195*smoothstep(.62,1.,ridge)-.07*band)*fade;
   c+=.048*(noise2d(uv*vec2(23.,5.))-.5);
   c+=.105*pow(max(0.,dot(N,normalize(sun+view))),16.);
 }else if(mat==18||mat==19){
   vec2 st=uv/(mat==18?vec2(.109,.049):vec2(.285));
   if(mat==18)st.x+=.5*mod(floor(st.y),2.);
   vec2 rim=abs(fract(st)-.5);
   float f=1.-smoothstep(.32,.91,max(fwidth(uv.x),fwidth(uv.y))*(mat==18?20.:3.5));
   float edge=smoothstep(.426,.49,max(rim.x,rim.y));
   c*=1.+f*((hash(floor(st))-.5)*.08+edge*(mat==18?.245:-.165));
 }else if(mat>=32&&mat<=47){
   // Material indices match finishAtlas. Sample inside the padded tile.
   int id=mat-32;
   vec2 cell=vec2(float(id%4),float(id/4));
   vec2 coords=(cell+vec2(.03125)+vec2(uv.x,1.-uv.y)*.9375)*.25;
   vec3 finish=texture(venueFinishes,coords).rgb;
   if(id<4||id==15){
     float slant=dot(vec3(N.y,-N.x,0.),view);
     float fresnel=1.-abs(dot(view,N));
     float spec=1.-smoothstep(.013,.158,abs(fract(.63*uv.x-.21*uv.y+.18*slant)-.37));
     float horizon=smoothstep(.28,.69,uv.y+.20*noise2d(P.xy*.82));
     vec3 sky=mix(vec3(.07,.21,.23),vec3(.43,.71,.84),horizon);
     vec3 pane=mix(finish,sky,.19+.25*fresnel*fresnel)+.115*spec;
     float frame=smoothstep(.46,.493,max(abs(uv.x-.5),abs(uv.y-.5)));
     vec3 interior=finish*vec3(1.47,1.28,1.06)+vec3(.093,.043,.016);
     if(id==2)interior=finish*vec3(1.46,1.08,1.41)+vec3(.085,.025,.096);
     if(id==3)interior*=.64-.25*dayCycle.w;
     pane=mix(pane*(.88+.12*vis),interior,localLight);
     frag=vec4(mix(pane,weather(vec3(.08,.145,.17)),frame),1.);return;
   }
   c=finish;
   if(id==5||id==6)c+=.15*pow(max(0.,dot(N,normalize(sun+view))),12.);
   if(id==13){frag=vec4(c,1.);return;}
 }else if(mat>=20&&mat<32){
   vec2 coord=vec2(uv.x,1.-uv.y)/vec2(1.,16.);
   float letters=texture(venueSigns,coord+vec2(0.,float(mat-20)/16.)).r;
   float trim=smoothstep(.475,.488,abs(uv.y-.5));
   vec3 base=mix(c*(.69+.36*uv.y),vec3(.86,.64,.34),trim);
   vec3 luminous=mix(base,base*.58+vec3(.02,.012,.02),dayCycle.x);
   frag=vec4(mix(luminous,vec3(1.,.958,.868),letters),1.);return;
 }else if(mat==14){
   float stripe=fract(uv.x*9.);
   float aa=min(.24,fwidth(uv.x)*4.);
   c=mix(c,vec3(.98,.94,.844),smoothstep(.25-aa,.25+aa,abs(stripe-.5)));
   c*=.88+.12*cos(stripe*6.283185);
 }else if(mat==5){
   // Rows of terracotta or glazed blue tiles with shaded overlaps.
   vec2 tiles=uv*vec2(12.,9.);
   vec2 width=fwidth(tiles);
   float row=fract(tiles.y);
   float relief=cos(tiles.x*6.283185);
   c*=1.+(.11*relief-.05*relief*relief)*(1.-smoothstep(.3,.88,width.x));
   c*=(1.+(.08-.25*smoothstep(.65,1.,row))*(1.-smoothstep(.38,.95,width.y)));
   c+=.06*(noise2d(floor(tiles)*18.)-.5)*(1.-smoothstep(.5,.93,width.x));
 }else if(mat==6)c*=.75+.25*fract(uv.x*13.);
 else if(mat==8)c*=.76+.24*cos(160.*length(uv-.085));
 else if(mat==9)c+=.105*(noise2d(uv*16.)-.5);
 else if(mat==7){
   float sheen=clamp(dot(normalize(view+sun),N),0.,1.);
   float rim=1.-clamp(abs(dot(view,N)),0.,1.);
   c+=.18*pow(sheen,14.)+vec3(.081,.098,.11)*rim*rim;
 }
 else c+=(noise2d((P.xy+P.z)*13.)-.5)*.045;
 if(mat!=1&&mat!=2&&mat!=7)ao*=.81+.19*smoothstep(.01,.37,P.z);
 vec3 base=lit(c,nd,mix(vis,.59,dayCycle.x))*ao;
 vec3 result=weather(base);
 if(localLight>0.){
  if(mat==3||mat==4||mat==15)result=room(base,paneUV,paneLight,seedLight,business);
  if(P.z<1.12)result+=localLight*bounce(P.xy)*(.14+base*.61)*(1.-smoothstep(.06,1.12,P.z));
  if(mat==9)result+=vec3(.02,.29,.39)*localLight*(.77+.23*noise2d(P.xy*14.));
  // Festival stone catches warm uplight. Saturated glass has a lit inner rim.
  if(mat==52||mat==53)result+=C*vec3(.195,.386,.445)*localLight;
  if(mat==50)result+=localLight*C*vec3(.45,.295,.221)*(.83+.17*cos(P.z*7.));
  if(mat==49)result+=localLight*(.34*C+.13*vec3(.23,.34,1.))*(.69+.31*abs(N.z));
  if(mat==38)result+=vec3(.27,.23,.134)*localLight;
  if(pass==3){
   result+=base*.32*localLight;
   if(mat==0&&P.z<.175&&(C.r>.9||(C.r>.64&&C.g<.25)))result+=C*.61*localLight;
  }
 }
 frag=vec4(result,1.);
}`;
