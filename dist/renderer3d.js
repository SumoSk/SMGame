import * as THREE from './vendor/three.module.js';
import {STUDIO_FINAL_MODELS} from './studio-final-models.js';
import {resolveFinal} from './studio-final-runtime.js';

const BOX=new THREE.BoxGeometry(1,1,1),CYL=new THREE.CylinderGeometry(1,1,1,10),CYL_SMOOTH=new THREE.CylinderGeometry(1,1,1,32),CONE=new THREE.ConeGeometry(1,1,6),LEAF=new THREE.IcosahedronGeometry(1,1),BALL=new THREE.SphereGeometry(1,12,8);
// Shared eight-sided housing and bevel for the AI beacon.
const SIGNAL_OCT_GEO=new THREE.CylinderGeometry(1,1,1,8);
const SIGNAL_BEVEL_GEO=new THREE.CylinderGeometry(.79,1,1,8);
// A closed roof prism avoids intersecting roof planes at rotated plots.
const PITCHED_ROOF=(()=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,-.5,-.5,0,.5,-.5,1,0,.5,0,-.5,.5,0,.5,.5,1,0],3));g.setIndex([0,1,2,3,5,4,0,2,5,0,5,3,2,1,4,2,4,5,0,3,4,0,4,1]);const flat=g.toNonIndexed();flat.computeVertexNormals();g.dispose();return flat;})();
// Shared landscape primitives are GPU-instanced, never created for individual trees.
const LEAF_FINE=new THREE.SphereGeometry(1,12,9);
const TWIG=new THREE.CylinderGeometry(.68,1,1,8);
const PINE_FINE=new THREE.ConeGeometry(1,1,12,4);
const HEDGE_LEAF=new THREE.SphereGeometry(1,12,8),FLOWER_PETAL=new THREE.IcosahedronGeometry(1,1);
const PALM_FROND=(()=>{
 const positions=[],indices=[],segments=9;
 for(let i=0;i<=segments;i++){
  const t=i/segments,spread=Math.sin(Math.PI*t)*(.14+.045*Math.sin(t*11)),y=.10*Math.sin(Math.PI*t)-.40*t*t;
  positions.push(t,y,-spread,t,y+.025+spread*.10,spread);
  if(i<segments){const k=i*2;indices.push(k,k+1,k+2,k+1,k+3,k+2);}
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setIndex(indices);geometry.computeVertexNormals();
 return geometry;
})();
// Instanced, low-polygon bitten-apple silhouette used by the medium mall's
// rooftop identity. Cached globally: no per-building geometry allocations.
const APPLE_MALL_MARK=(()=>{
 const fruit=new THREE.Shape();
 fruit.moveTo(-.07,.43);
 fruit.bezierCurveTo(-.32,.56,-.54,.42,-.57,.13);
 fruit.bezierCurveTo(-.64,-.17,-.47,-.48,-.30,-.59);
 fruit.bezierCurveTo(-.16,-.68,-.05,-.57,.03,-.55);
 fruit.bezierCurveTo(.18,-.65,.30,-.58,.43,-.35);
 fruit.bezierCurveTo(.52,-.20,.57,-.03,.52,.07);
 // Concave upper-right bite, an unmistakable part of the silhouette.
 fruit.bezierCurveTo(.34,.04,.25,.17,.28,.29);
 fruit.bezierCurveTo(.31,.42,.43,.43,.42,.44);
 fruit.bezierCurveTo(.27,.54,.12,.45,.03,.40);
 fruit.bezierCurveTo(-.01,.41,-.04,.43,-.07,.43);
 const leaf=new THREE.Shape();
 leaf.moveTo(-.025,.54);
 leaf.bezierCurveTo(.10,.82,.30,.87,.36,.79);
 leaf.bezierCurveTo(.25,.60,.11,.52,-.025,.54);
 return {fruit:new THREE.ShapeGeometry(fruit,9),leaf:new THREE.ShapeGeometry(leaf,6)};
})();
// Sharp 7-Eleven badge: one 512px canvas texture shared by all sizes and LODs.
// Logo is static, instanced and independent of frame updates.
const SHOP_SIGN_FACE=(()=>{
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
 const ctx=canvas.getContext('2d',{alpha:false});
 ctx.fillStyle='#087445';ctx.fillRect(0,0,512,512);
 ctx.fillStyle='#fffefa';ctx.fillRect(32,32,448,448);
 // A clear orange cap and large red 7, separated from the green wordmark.
 ctx.fillStyle='#ff8900';ctx.beginPath();
 ctx.moveTo(109,113);ctx.lineTo(397,113);ctx.lineTo(387,178);ctx.lineTo(123,178);ctx.closePath();ctx.fill();
 ctx.fillStyle='#ed2137';ctx.beginPath();
 ctx.moveTo(133,190);ctx.lineTo(392,190);ctx.lineTo(284,365);
 ctx.lineTo(211,365);ctx.lineTo(309,241);ctx.lineTo(133,241);ctx.closePath();ctx.fill();
 ctx.font='900 94px Arial Black,Arial,Helvetica,sans-serif';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#006b40';
 ctx.fillText('ELEVEN',256,426,415);
 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;texture.generateMipmaps=true;
 texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.magFilter=THREE.LinearFilter;texture.anisotropy=4;
 return {geometry:new THREE.PlaneGeometry(1,1),texture};
})();
// Painted retail interiors share one small, mipmapped storefront atlas.
const RETAIL_WINDOW_TEXTURES=['shop','mall'].map(kind=>{
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
 const ctx=canvas.getContext('2d',{alpha:false});
 const paint=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
 if(kind==='shop'){
  const shape=(color,points)=>{
   ctx.fillStyle=color;ctx.beginPath();
   points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
   ctx.closePath();ctx.fill();
  };
  paint('#f1e5cb',0,0,256,128);
  shape('#b6b6a7',[[0,128],[77,77],[179,77],[256,128]]);
  shape('#fff3d7',[[0,0],[256,0],[179,22],[77,22]]);
  paint('#dcf4ef',91,27,75,50);
  for(let door=0;door<4;door++){
   const x=94+door*18;
   paint('#46676c',x,29,16,47);
   paint('#b9dcd6',x+2,31,12,40);
   for(let row=0;row<4;row++){
    const y=37+row*8;
    paint('#607f77',x+2,y+5,12,1);
    for(let item=0;item<3;item++)
     paint(['#bf5d4b','#f6edba','#629385','#e5ac51'][(door+row+item)%4],x+3+item*4,y,2,5);
   }
  }
  for(const side of [0,1]){
   ctx.save();
   if(side){ctx.translate(256,0);ctx.scale(-1,1);}
   shape('#8e7963',[[6,50],[76,35],[76,80],[6,110]]);
   for(let row=0;row<3;row++){
    const y=58+row*16;
    shape('#f0c78a',[[6,y],[76,41+row*12],[76,44+row*12],[6,y+4]]);
    for(let item=0;item<9;item++){
     const x=9+item*7,top=y-((y-41-row*12)*x/76);
     const color=['#e89745','#b65a52','#e9d797','#659279','#8da8b1'][(item+row+side)%5];
     paint(color,x,top-8,4,8);
    }
   }
   ctx.restore();
  }
  // A painted sliding entrance stays aligned with the aisle behind the glass.
  for(const x of [101,128,155])paint('#526461',x,5,2,117);
  paint('#526461',101,5,56,2);paint('#526461',101,120,56,2);
  paint('#e37b2e',103,53,52,2);paint('#168454',103,55,52,2);
  paint('#e9eee7',121,67,2,12);paint('#e9eee7',134,67,2,12);
  paint('#f7f2dc',106,59,9,7);paint('#cae0dc',142,62,8,10);
 }else{
  paint('#695343',0,0,256,128);
  paint('#b99769',0,14,256,89);
  paint('#8e7860',0,104,256,24);
  paint('#f7d7a1',0,9,256,5);
  const palette=['#a96355','#c2a478','#78918c','#ded1b6'];
  for(let bay=0;bay<4;bay++){
   const x=10+bay*64;
   paint('#594a3e',x,29,45,75);
   for(let row=0;row<3;row++){
    const y=40+row*21;
    for(let item=0;item<3;item++){
     const pitch=12,height=8+(bay+item+row)%5;
     paint(palette[(item+row*2+bay)%palette.length],x+4+item*pitch,y-height,pitch-2,height);
    }
    paint('#e3bf89',x,y,45,3);
   }
  }
 }
 const reflection=ctx.createLinearGradient(0,0,0,128);
 reflection.addColorStop(0,'rgba(151,190,209,.30)');
 reflection.addColorStop(1,'rgba(71,112,136,.10)');
 ctx.fillStyle=reflection;ctx.fillRect(0,0,256,128);
 const texture=new THREE.CanvasTexture(canvas);
 texture.colorSpace=THREE.SRGBColorSpace;
 return texture;
});
const SOFT_LIGHT_GROUND=new THREE.PlaneGeometry(1,1);SOFT_LIGHT_GROUND.rotateX(-Math.PI/2);
// Shared 12-sided ground ellipse: one instanced pass replaces heavy per-car shadow casting.
const CAR_CONTACT_SHADOW_GEO=new THREE.CircleGeometry(1,12);CAR_CONTACT_SHADOW_GEO.rotateX(-Math.PI/2);
const SOFT_LIGHT_BILLBOARD=new THREE.PlaneGeometry(1,1);
// Tiny lamp lenses keep their smooth normals without the full building-sphere
// tessellation. More poles still use fewer total lamp triangles than before.
const STREET_LAMP_LENS=new THREE.SphereGeometry(1,10,5);
const SHARED_RENDER_GEOMETRIES=[BOX,CYL,CYL_SMOOTH,CONE,LEAF,BALL,SIGNAL_OCT_GEO,SIGNAL_BEVEL_GEO,PITCHED_ROOF,LEAF_FINE,TWIG,PINE_FINE,HEDGE_LEAF,FLOWER_PETAL,PALM_FROND,APPLE_MALL_MARK.fruit,APPLE_MALL_MARK.leaf,SHOP_SIGN_FACE.geometry,SOFT_LIGHT_GROUND,SOFT_LIGHT_BILLBOARD,STREET_LAMP_LENS];
// Generate a monochrome falloff in the shader. Never sample RGB from a canvas
// glow image: texture colour variation must not become coloured road speckles.
// The billboard variant also keeps camera motion off the CPU instance buffers.
function softLightMaterial(color,billboard=false){
 return new THREE.ShaderMaterial({
  uniforms:{lightColor:{value:new THREE.Color(color)},lightOpacity:{value:0}},
  vertexShader:`varying vec2 vLightUv;
   void main(){
    vLightUv=uv;
    ${billboard?`
    vec4 centre=modelViewMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0);
    vec2 size=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
    centre.xy+=position.xy*size;
    gl_Position=projectionMatrix*centre;
    `:`gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.0);`}
   }`,
  fragmentShader:`uniform vec3 lightColor;uniform float lightOpacity;varying vec2 vLightUv;
   void main(){
    vec2 delta=vLightUv*2.0-1.0;
    float falloff=max(0.0,1.0-dot(delta,delta));
    falloff*=falloff;falloff*=falloff;
    gl_FragColor=vec4(lightColor,.72*falloff*lightOpacity);
    #include <colorspace_fragment>
   }`,
  transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false
 });
}
function setSoftLightOpacity(material,opacity){
 material.opacity=opacity;material.uniforms.lightOpacity.value=opacity;
}

// One tapered GPU-instanced light streak per beam; no floating glow spheres.
const CAR_TECH_STREAK=(()=>{const g=new THREE.ConeGeometry(.044,.60,4,1,true);g.rotateZ(-Math.PI/2);return g;})();
const CAR_WARP_BEAM=new THREE.CylinderGeometry(1,1,1,16,1,true);
const VEHICLE_TECH_COLORS=Object.freeze({speed:'#FF1744',smart:'#00BFFF',fly:'#FFE600',warp:'#00FF66'});
const UP=new THREE.Vector3(0,1,0),TAU=Math.PI*2;
const DAYLIGHT=[
 [0,'#081322','#91a7cd',.19,.55,.61,1],[180,'#07101e','#879dc4',.14,.49,.56,1],
 [240,'#081321','#899ec7',.17,.52,.58,1],[330,'#425677','#d0d7de',.7,1.02,.72,.86],
 [390,'#d5a383','#ffe6b8',1.7,1.64,.91,.30],[510,'#8cc6d4','#fff4df',3.15,2.23,1.03,0],
 [720,'#98d1de','#fff5e0',3.67,2.44,1.09,0],[900,'#92c3c9','#ffe8c2',2.95,2.14,1.02,0],
 [1020,'#e9a475','#ffcc90',1.98,1.63,.94,.15],[1080,'#b47c88','#ffbe9d',.93,1.19,.8,.54],
 [1140,'#172942','#9cb7df',.36,.72,.67,.98],[1260,'#0c1b2d','#8aa8d6',.24,.61,.62,1],
 [1440,'#081322','#91a7cd',.19,.55,.61,1]
];
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
function lightAt(time){
 const minute=((time%1440)+1440)%1440;
 for(let i=1;i<DAYLIGHT.length;i++)if(minute<=DAYLIGHT[i][0]){
  const a=DAYLIGHT[i-1],b=DAYLIGHT[i],f=smooth((minute-a[0])/(b[0]-a[0]));
  return{minute,sky:new THREE.Color(a[1]).lerp(new THREE.Color(b[1]),f),
   sun:new THREE.Color(a[2]).lerp(new THREE.Color(b[2]),f),
   strength:THREE.MathUtils.lerp(a[3],b[3],f),ambient:THREE.MathUtils.lerp(a[4],b[4],f),
   exposure:THREE.MathUtils.lerp(a[5],b[5],f),lamps:THREE.MathUtils.lerp(a[6],b[6],f)};
 }
}
// Surface visibility is independent of the original sun/shadow trajectory.
// Headline hours: bright buildings through 22:00, deepest night at 04:00,
// blue-hour recovery from 05:00 and the original sunrise from 06:00 onward.
const CITY_VISIBILITY=[
 [0,.96,.94,.085,.13,.07],[180,.91,.93,.075,.12,.06],
 [240,.88,.93,.07,.11,.06],[300,.94,.94,.08,.12,.07],
 [330,.97,.86,.12,.13,.09],[360,1.20,.90,.13,.18,.10],
 [390,1.50,.93,.09,.15,.06],[510,1.96,1.01,0,0,0],
 [720,2.03,1.04,0,0,0],[900,1.91,1.01,0,0,0],
 [1020,1.63,.94,.08,.10,.04],[1080,1.02,.88,.14,.17,.08],
 [1140,1.02,.95,.10,.14,.08],[1260,1.00,.95,.095,.14,.08],
 [1320,.98,.94,.085,.13,.07],[1440,.96,.94,.085,.13,.07]
];
function cityVisibilityAt(time){
 const minute=((time%1440)+1440)%1440;
 for(let i=1;i<CITY_VISIBILITY.length;i++)if(minute<=CITY_VISIBILITY[i][0]){
  const a=CITY_VISIBILITY[i-1],b=CITY_VISIBILITY[i],f=smooth((minute-a[0])/(b[0]-a[0]));
  const mix=k=>THREE.MathUtils.lerp(a[k],b[k],f);
  return{ambient:mix(1),exposure:mix(2),building:mix(3),road:mix(4),marking:mix(5)};
 }
}
function climateAt(time,city){
 // Render-only deterministic weather; never writes to city state or randomizes citizen behavior.
 const day=Math.floor(time/1440),minute=((time%1440)+1440)%1440;
 const seed=city==='phuket'?12:city==='chiangmai'?31:city==='bangkok'?67:83;
 const clouds=d=>.08+.65*hash(d*19+seed,11);
 const cloud=THREE.MathUtils.lerp(clouds(day),clouds(day+1),smooth(minute/1440));
 function rainfall(d,after=0){const chance=hash(d*31+seed,29);if(chance<.49)return 0;
  const start=370+hash(d*17+seed,41)*680,end=start+130+hash(d*23+seed,47)*150;
  const local=time-d*1440;
  return smooth((local-start)/65)*(1-smooth((local-end-after)/100))*(.48+.52*chance);
 }
 const rain=Math.max(rainfall(day),rainfall(day-1));
 const wet=Math.max(rain,rainfall(day,150),rainfall(day-1,150)*.7);
 return{cloud,rain,wet};
}
function hash(a,b=0){return ((Math.sin(a*127.1+b*311.7)*43758.5453)%1+1)%1;}

// v2.4.3 landscape materials. All detail is render-only, world anchored and
// deterministic. One mipmapped noise atlas serves every surface (no downloads,
// per-frame geometry, game RNG or changes to the buildable grid).
const TERRAIN_PALETTES={
 phuket:['#52764c','#8faa71','#c2b589','#968363'],
 bangkok:['#597858','#91a77a','#b7b398','#96896c'],
 chiangmai:['#476b4b','#87a477','#a7ae83','#8a7e64'],
 korat:['#748556','#a6b47d','#c3b58b','#a49473']
};
function landscapeNoise(){
 const size=128,data=new Uint8Array(size*size*4);let seed=743923;
 for(let i=0;i<data.length;i+=4){for(let c=0;c<3;c++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;data[i+c]=seed>>>24;}data[i+3]=255;}
 const texture=new THREE.DataTexture(data,size,size,THREE.RGBAFormat);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=THREE.LinearFilter;
 texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;
 texture.needsUpdate=true;return texture;
}
const LANDSCAPE_GLSL=`
 varying vec3 vLandscapeWorld;
 uniform sampler2D landscapeNoiseMap;
 float landNoise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return texture2D(landscapeNoiseMap,(i+f+0.5)/128.0).r;
 }
 float coastX(float z){
  float zn=(z-150.0)/175.0;
  float taper=4.5*zn*zn;
  float patong=5.5*exp(-pow((z-182.0)/16.0,2.0));
  float karon=4.2*exp(-pow((z-222.0)/15.0,2.0));
  float bangtao=4.8*exp(-pow((z-96.0)/18.0,2.0));
  float bays=4.2*sin(z*.046+.4)+2.8*cos(z*.092-.7)+1.6*sin(z*.15+1.1);
  #ifdef NORTH_ENTRY
  float bridgeCape=0.0;
  #else
  float bridgeCape=-14.5*exp(-pow((z-150.0)/22.0,2.0));
  #endif
  float nMargin=-6.0*exp(-pow(z/24.0,2.0));
  float sMargin=-6.0*exp(-pow((z-300.0)/24.0,2.0));
  return 84.0+taper+bays+patong+karon+bangtao+bridgeCape+nMargin+sMargin;
 }
 float coastEastX(float z){
  float zn=(z-150.0)/170.0,zn2=zn*zn;
  float taper=-22.0*zn2-12.0*zn2*zn2;
  float chalong=-16.0*exp(-pow((z-258.0)/22.0,2.0));
  float panwa=14.0*exp(-pow((z-216.0)/20.0,2.0));
  float yamu=12.0*exp(-pow((z-95.0)/22.0,2.0));
  float eastGate=8.0*exp(-pow((z-150.0)/22.0,2.0));
  float waves=3.2*sin(z*.039+1.1)+1.8*cos(z*.082);
  return 296.0+taper+chalong+panwa+yamu+eastGate+waves;
 }
 float coastNorthZ(float x){
  float xn=(x-190.0)/135.0,xn2=xn*xn;
  float arch=14.0*xn2+8.0*xn2*xn2;
  #ifdef NORTH_ENTRY
  float northGate=12.0*exp(-pow((x-195.0)/30.0,2.0));
  #else
  float northGate=-8.0*exp(-pow((x-150.0)/28.0,2.0));
  #endif
  float waves=2.4*sin(x*.042+.7)+1.4*cos(x*.088);
  return 3.0+arch+northGate+waves;
 }
 float coastSouthZ(float x){
  float xn=(x-190.0)/135.0,xn2=xn*xn;
  float arch=-14.0*xn2-8.0*xn2*xn2;
  float phromthep=12.0*exp(-pow((x-150.0)/26.0,2.0));
  float chalong=-11.0*exp(-pow((x-192.0)/20.0,2.0));
  float panwa=13.0*exp(-pow((x-232.0)/20.0,2.0));
  float waves=2.4*sin(x*.038+2.1)+1.4*cos(x*.081);
  return 297.0+arch+phromthep+chalong+panwa+waves;
 }
 // Phang Nga roadside headland reaches a little beyond the west car spawn,
 // but the peninsula remains compact and never touches the Phuket buildable area.
 float phangNgaShoreX(float z){
  float t=max(0.0,1.0-pow((z-150.0)/30.0,2.0));
  return 22.0*pow(t,1.25);
 }
 float phangNgaWestX(float z){
  float t=max(0.0,1.0-pow((z-150.0)/30.0,2.0));
  return -12.0*pow(t,0.72);
 }
 float phangNgaOutward(vec2 p){
  #ifdef NORTH_ENTRY
  float t=max(0.0,1.0-pow((p.x-195.0)/32.0,2.0));
  return max(max(p.y-(-16.0+18.0*pow(t,1.25)),(-16.0-24.0*pow(t,.72))-p.y),abs(p.x-195.0)-32.0);
  #else
  return max(max(p.x-phangNgaShoreX(p.y),phangNgaWestX(p.y)-p.x),abs(p.y-150.0)-30.0);
  #endif
 }
 float phuketIslandOutward(vec2 p){
  float r=22.0;
  float dx=max(coastX(p.y)-p.x,p.x-coastEastX(p.y));
  float dz=max(coastNorthZ(p.x)-p.y,p.y-coastSouthZ(p.x));
  vec2 q=vec2(dx+r,dz+r);
  float island=length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;
  float phangNga=phangNgaOutward(p);
  float kohHe=length((p-vec2(214.0,326.0))*vec2(0.9,1.15))-16.5+1.8*sin(p.x*.25+p.y*.2);
  float kohMaprao=length((p-vec2(322.0,202.0))*vec2(1.05,0.95))-15.0+1.5*cos(p.y*.25-p.x*.2);
  float kohPu=length((p-vec2(58.0,225.0))*vec2(1.1,0.9))-9.5+1.2*sin(p.x*.3-p.y*.25);
  return min(min(island,phangNga),min(min(kohHe,kohMaprao),kohPu));
 }
`;
function landscapeShader(material,noise,fragment,extra='',uniforms={},northEntry=false){
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{landscapeNoiseMap:{value:noise}},uniforms);
  shader.vertexShader='varying vec3 vLandscapeWorld;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvLandscapeWorld=(modelMatrix*vec4(position,1.0)).xyz;');
  shader.fragmentShader=(northEntry?'#define NORTH_ENTRY\n':'')+LANDSCAPE_GLSL+extra+'\n'+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
   '#include <color_fragment>\n'+fragment);
 };
 // City and material kind are encoded in this key, so Three never reuses a
 // compiled grass program for water or a different city's palette.
 material.customProgramCacheKey=()=>fragment+extra+(northEntry?'north':'legacy');
 return material;
}
function landscapeMaterial(city,kind,noise,detailUniform={value:1},mapSheetMaskUniform=null,northEntry=false){
 const palette=TERRAIN_PALETTES[city]||TERRAIN_PALETTES.korat;
 const c=hex=>{const a=new THREE.Color(hex);return `vec3(${a.r.toFixed(5)},${a.g.toFixed(5)},${a.b.toFixed(5)})`;};
 const material=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:kind==='wetSand'?.75:.97});
 material.userData.landscapeKind=kind;
 let fragment=`vec2 p=vLandscapeWorld.xz;
  float broad=landNoise(p/24.0+vec2(17.0,43.0));
  float speckle=landNoise(p/4.5+vec2(41.0,9.0));
  float fine=landNoise(p/.48);
  float grain=texture2D(landscapeNoiseMap,p/3.7).g;
 `;
 if(kind==='grass'){
  fragment+=`vec3 turf=mix(${c(palette[0])},${c(palette[1])},.28+broad*.65);
   float dry=smoothstep(.54,.79,landNoise(p/11.0+vec2(93.0,21.0)))*.62;
   turf=mix(turf,${c(palette[2])},dry);
   float soil=smoothstep(.70,.87,speckle)*(.24+dry*.4);
   turf=mix(turf,${c(palette[3])},soil);
   // Large, soft vegetation islands connect parks, verges and empty plots
   // without additional draw calls, textures or changes to the game map.
   float meadow=smoothstep(.36,.79,landNoise(p/19.0+vec2(8.0,24.0)));
   turf=mix(turf,${c(palette[1])},meadow*.13);
   float organicEdge=sin(p.x*.37+sin(p.y*.23)*.6)*sin(p.y*.31+sin(p.x*.19)*.7);
   turf*=.97+.045*organicEdge;
   // Occasional soft lawn clearings, with restrained mowing bands.
   float lawn=smoothstep(.70,.88,broad)*(1.0-dry);
   float mowing=.5+.5*sin((p.x*.71+p.y*.34)*3.14159);
   turf=mix(turf,mix(${c(palette[0])},${c(palette[1])},.70+(mowing-.5)*.08*landscapeDetail),lawn*.58);
   // Fractal soil, clover and slender close-up blades without extra meshes.
    float micro=landNoise(p/.16+vec2(19.0,71.0));
    vec2 bladeUV=fract(p*9.0+vec2(landNoise(floor(p*9.0)),grain));
    float blade=(1.0-smoothstep(.04,.12,abs(bladeUV.x-.5)))*(1.0-smoothstep(.55,.95,bladeUV.y));
    float clover=smoothstep(.79,.90,landNoise(p/.85+vec2(3.0,31.0)))*.10;
    turf*=.89+speckle*.13+mix(.035,fine*.07,landscapeDetail)+mix(.0325,micro*.065,landscapeDetail)+(grain-.5)*.06*landscapeDetail+mix(.0225,blade*.045,landscapeDetail);
    turf=mix(turf,turf*1.13,clover);
  `;
  if(city==='phuket')fragment+=`float shore=1.0-smoothstep(1.6,5.8,-phuketIslandOutward(p));
   turf=mix(turf,${c('#b5aa7b')},shore*.76);`;
  if(city==='bangkok')fragment+=`float bank=abs(p.x-(125.0+sin(p.y*.047)*5.0))-4.0;
   turf=mix(turf,${c('#827c59')},(1.0-smoothstep(0.0,1.6,bank))*.68);`;
  if(city==='korat')fragment+=`// Fine cultivated-field texture for the drier Northeast biome.
   float farm=smoothstep(.57,.84,landNoise(p/25.0+vec2(34.0,16.0)));
   float rows=.5+.5*sin(p.x*2.75+sin(p.y*.19)*.75);
   turf*=1.0-farm*rows*.045*landscapeDetail;`;
  fragment+='diffuseColor.rgb*=turf;';
 }else if(kind==='sand'||kind==='wetSand'){
  const wet=kind==='wetSand';
  fragment+=`vec3 sand=mix(${c(wet?'#a29670':'#c8b58a')},${c(wet?'#c2b48b':'#eddfb2')},.32+broad*.48+speckle*.16);
   float ripple=sin(p.y*17.0+sin(p.x*1.7)*2.4+speckle*3.0);
   float pebbles=smoothstep(.82,.96,landNoise(p/.13+vec2(13.0,8.0)));
    sand*=.955+mix(.026,fine*.052,landscapeDetail)+(grain-.5)*.052*landscapeDetail+ripple*.012*landscapeDetail+pebbles*.019*landscapeDetail;
   diffuseColor.rgb*=sand;`;
 }else fragment+=`diffuseColor.rgb*=.88+speckle*.16+fine*.08;`;
 // Sample map-purchase tint on the actual terrain material: no extra coplanar plane.
 const extra='uniform float landscapeDetail;'+(mapSheetMaskUniform?'\nuniform sampler2D mapSheetMask;':'');
 const uniforms={landscapeDetail:detailUniform};
 if(mapSheetMaskUniform){
  uniforms.mapSheetMask=mapSheetMaskUniform;
  fragment+=`if(p.x>=0.0&&p.x<300.0&&p.y>=0.0&&p.y<300.0){
   vec2 sheetUV=(floor(p/25.0)+vec2(0.5))/12.0;
   float sheetLocked=texture2D(mapSheetMask,sheetUV).r;
   diffuseColor.rgb=mix(diffuseColor.rgb,${c('#5f7882')},sheetLocked*0.23);
  }`;
 }
 return landscapeShader(material,noise,fragment,extra,uniforms,northEntry);
}
function landscapeWater(city,river,noise,clock,northEntry=false){
 const material=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:river?.36:.27,metalness:.08});
 material.userData.landscapeKind=river?'river':'sea';
 const c=hex=>{const a=new THREE.Color(hex);return `vec3(${a.r.toFixed(5)},${a.g.toFixed(5)},${a.b.toFixed(5)})`;};
 const fragment=`vec2 p=vLandscapeWorld.xz;
  float drift=landscapeTime*.16;
  float shimmer=sin(p.x*3.8+p.y*2.1+drift*2.0)*sin(p.y*4.7-p.x*1.5-drift);
  float variation=landNoise(p/9.0+vec2(drift*.04,0.0));
  ${river?`
   float depth=1.0-smoothstep(1.8,4.05,abs(p.x-(125.0+sin(p.y*.047)*5.0)));
   vec3 water=mix(${c('#879f82')},${c('#386b69')},depth*.83);
   float current=pow(max(0.0,sin(p.y*8.0+p.x*1.8-drift*3.0)),18.0)*.035;
   water+=current;
  `:`
   float offshore=max(0.0,phuketIslandOutward(p)-2.2);
   #ifdef NORTH_ENTRY
   float bridgeChannel=max(abs(p.x-195.0)-3.1,max(-2.0-p.y,p.y-18.0));
   #else
   float bridgeChannel=max(abs(p.y-150.0)-3.1,max(5.2-p.x,p.x-117.5));
   #endif
   vec3 water=mix(${c('#86dcd0')},${c('#47b6be')},smoothstep(0.0,6.5,offshore));
   water=mix(water,${c('#2d8e9c')},smoothstep(5.5,18.0,offshore));
   water=mix(water,${c('#245d79')},smoothstep(16.0,65.0,offshore));
   water=mix(water,${c('#1c4c66')},smoothstep(60.0,185.0,offshore)*.55);
   float along=p.x*.85+p.y*.85;
   float wave=sin(offshore*4.5-landscapeTime*1.25+sin(along*.8)*.65);
   float wave2=sin(offshore*2.8-landscapeTime*.95+cos(along*.55)*.8);
   float foam=pow(max(0.0,wave),10.0)*(1.0-smoothstep(.15,3.8,offshore));
   float swash=(1.0-smoothstep(0.0,.82,offshore))*(.55+.45*sin(landscapeTime*1.6+along*.4));
   foam=max(foam,swash*.78)+pow(max(0.0,wave2),14.0)*(1.0-smoothstep(1.5,7.5,offshore))*.38;
   foam*=.48+.36*landNoise(vec2(along*1.5,offshore*3.0));
   float pierWake=(1.0-smoothstep(0.0,1.8,max(0.0,bridgeChannel)))*(.20+.14*sin(p.x*1.8-landscapeTime*2.0));
   water=mix(water,${c('#ebf7f2')},clamp(foam*.74+pierWake,0.0,1.0));
  `}
  water*=.94+variation*.1+shimmer*.018;
  diffuseColor.rgb*=water;
 `;
 landscapeShader(material,noise,fragment,'uniform float landscapeTime;', {landscapeTime:clock},northEntry);
 const compile=material.onBeforeCompile;
 material.onBeforeCompile=shader=>{
  compile(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
   `#include <normal_fragment_begin>
    vec2 wp=vLandscapeWorld.xz;
    float wt=landscapeTime;
    vec3 rippleNormal=vec3(sin(wp.x*2.1+wp.y*1.4+wt*.7)*.045,0.0,cos(wp.y*2.9-wp.x*.8-wt*.55)*.055);
    normal=normalize(normal+mat3(viewMatrix)*rippleNormal);`);
 };
 return material;
}

function mountainHeight(x,z){
 // Same scenery footprint as the old Chiang Mai peaks; the city stays flat.
 let h=0;
 for(let n=0;n<12;n++){
  const px=100+n%4*8+(hash(n,7)-.5)*3,pz=105+Math.floor(n/4)*15+(hash(n,19)-.5)*3;
  const dx=(x-px)/9.5,dz=(z-pz)/10;
  const shape=Math.max(0,1-Math.hypot(dx,dz));
  const ridge=1+Math.sin(x*.61+z*.39)*.12+Math.sin(z*.89-x*.4)*.07;
  h=Math.max(h,Math.pow(shape,1.28)*(5.8+hash(n,17)*7)*ridge);
 }
 return h;
}

// SMCITY modern luxury fleet 2026-11-17.
// Eight original citizen vehicle classes + one dedicated VISUAL taxi variant.
// Citizen trait weights are intentionally untouched; tourist taxi is not a
// ninth random citizen class.
const VEHICLE_TYPES=['compact','sedan','pickup','suv','premium','sport','luxury','van','touristTaxi','f1','truck6','truck8','roadTrain'];
// Render-only scaling for all moving/parked cars and LOD models. No physics changes.
// Increase the existing 80% models by exactly 20%; every fleet/LOD shares this scale.
const VEHICLE_VISUAL_SCALE=.96;
// Keep model detail 25% farther out before a distance-based LOD downgrade.
const CAR_LOD_DISTANCE_SCALE=1.25;
const VEHICLE_WEIGHTS=[[26,36,20,10,4,1,1,2],[11,16,42,20,5,1,1,4],[7,12,11,24,33,6,5,2],[2,4,5,10,25,24,28,2]];
const VEHICLE_STYLES=[
 [.49,.238,.125,-.028,.303,.118], // compact hatchback
 [.59,.258,.133,-.042,.336,.136], // family sedan
 [.67,.281,.164,.130,.274,.153], // pickup and open rear tray
 [.635,.283,.161,-.025,.385,.179], // high SUV
 [.65,.286,.135,-.046,.353,.148], // executive premium sedan
 [.615,.285,.104,-.077,.272,.089], // low sport coupe
 [.735,.308,.164,-.080,.408,.186], // long luxury limousine
 [.690,.300,.162,-.019,.478,.218], // ordinary minivan
 [.615,.274,.133,-.042,.337,.135], // four-door yellow tourist TAXI sedan
 [.745,.300,.076,-.020,.205,.075], // low orange-red F1 open-wheel racecar
 [.745,.300,.240,.22,.22,.175], // compact six-wheel delivery truck, F1 road footprint
 [.745,.300,.240,.22,.22,.175], // compact eight-wheel delivery truck, same footprint
 [.620,.300,.30,.220,.170,.175], // compact two-trailer road train: centered medium LOD cab
 [.620,.300,.30,.200,.170,.12], // compact LOW-detail road train
 [.615,.274,.133,-.042,.337,.135] // low-poly yellow taxi sedan with roof sign
];
const VEHICLE_PALETTES=[
 ['#eff2ec','#344c63','#a7b4bd','#263039','#a92f3d','#ceb993'],
 ['#f0f3f3','#243b53','#394650','#a4b1b8','#c8b99d','#5e7377'],
 ['#edece5','#25343e','#73848c','#344f66','#b5a082','#3e5e50'],
 ['#e7edf0','#263440','#70858f','#9d9890','#354c42','#633f49'],
 ['#173e58','#edf1f0','#303941','#a8bdc5','#812c3c','#b5bec6'],
 ['#f3343d','#efbd37','#255cb5','#f4f4ee','#ed6b2f','#343d49'],
 ['#202c39','#f0eee5','#354252','#b9a78a','#592d3d','#b7c9d1'],
 ['#edeeea','#28343f','#a4adb1','#bcb4a6','#4c6570','#354250'],
 ['#ffd127'], // Bangkok-style yellow taxi van: tourists only.
 ['#fc442a','#fd7129','#fb5727'], // three red-orange F1 finishes
 ['#19bac7','#f3f5ec'], // six-wheel freight
 ['#f5b13f','#f3f5ec'], // eight-wheel freight
 ['#e9f1fc','#f4c75f','#6ccce0','#f6eee1'] // intercity two-trailer road train
];
function carClassFor(c,id,tech=null,v=null){
 if(v?.kind==='intercity')return 12;
 if(v?.kind==='delivery')return v.delivery?.axles===8?11:10;
 if(Object.hasOwn(VEHICLE_TECH_COLORS,tech))return 9;
 if(c?.tourist)return 8;
 const group=Math.max(0,Math.min(3,c?.profile?.trait??0)),weights=VEHICLE_WEIGHTS[group];
 let n=hash((c?.id??id)*1.013+37,59)*100;
 for(let i=0;i<weights.length;i++){n-=weights[i];if(n<0)return i;}
 return 0;
}
function carPaintFor(c,id,kind,fallback){
 if(c?.tourist)return '#ffd127';
 if(!c)return fallback||'#c5d4d9';
 const p=VEHICLE_PALETTES[kind]||VEHICLE_PALETTES[0];
 return p[Math.floor(hash(c.id*1.117+71,43)*p.length)%p.length];
}
// Shared detailed low-poly geometry is built ONCE per type and rendered via
// instancing. Geometric details are fixed-color vertex trims; only the body
// tint varies per citizen. No thousands of independent wheel/light meshes.
// Eight original modern luxury silhouettes. These are visual styles only:
// citizen classes, trait weights and road/parking footprints remain unchanged.
// Chamfered bodies, swept glass and alloy faces are baked once into two batches.
const CITIZEN_CAR_FAMILIES=[0,1,2,3,4,5,6,7];
const CITIZEN_CAR_DESIGNS=[
 {name:'Aster GT',roof:.72,cabin:[-.425,-.255,.015,.245],pillar:-.115,tail:-.026,nose:-.036,headlamp:.169,rearWidth:.425,frontWidth:.425,grille:'gt'},
 {name:'Regent S',roof:.73,cabin:[-.345,-.200,.055,.250],pillar:-.085,tail:-.023,nose:-.024,headlamp:.183,rearWidth:.438,frontWidth:.438,grille:'saloon'},
 {name:'Atlas R',roof:.82,cabin:[-.085,-.025,.165,.315],pillar:.070,tail:-.010,nose:-.020,headlamp:.185,rearWidth:.460,frontWidth:.450,grille:'pickup'},
 {name:'Summit X',roof:.82,cabin:[-.415,-.295,.080,.295],pillar:-.090,tail:-.014,nose:-.024,headlamp:.185,rearWidth:.445,frontWidth:.450,grille:'split'},
 {name:'Vela GT',roof:.65,cabin:[-.435,-.240,.005,.245],pillar:-.130,tail:-.016,nose:-.045,headlamp:.166,rearWidth:.445,frontWidth:.420,grille:'gt'},
 {name:'Vortex R',roof:.62,cabin:[-.275,-.145,.035,.265],pillar:-.120,tail:-.005,nose:-.055,headlamp:.146,rearWidth:.455,frontWidth:.420,grille:'exotic'},
 {name:'Sovereign L',roof:.72,cabin:[-.385,-.255,.075,.270],pillar:-.100,tail:-.015,nose:-.021,headlamp:.185,rearWidth:.450,frontWidth:.450,grille:'flagship'},
 {name:'Monarch V',roof:.86,cabin:[-.450,-.365,.155,.375],pillar:-.070,tail:-.010,nose:-.023,headlamp:.185,rearWidth:.455,frontWidth:.440,grille:'van'}
];
function citizenCarGeometries(style){
 const [length,width,height,,,cabinH]=VEHICLE_STYLES[style];
 const family=CITIZEN_CAR_FAMILIES[style],design=CITIZEN_CAR_DESIGNS[style];
 const compact=style===0||style===4||style===5,pickup=style===2,suv=style===3||style===7,exotic=style===5,flagship=style===6;
 const top=.165+height*.5,belt=top-.006,roof=top+cabinH*design.roof;
 const radius=exotic?.069:pickup||suv?.083:.076,axle=length*(flagship?.315:pickup?.305:.295),arch=radius+.007;
 const paint={p:[],n:[],c:[]},trim={p:[],n:[],c:[]},tints=new Map();
 const color=value=>{if(!tints.has(value))tints.set(value,new THREE.Color(value));return tints.get(value);};
 const tri=(parts,tint,a,b,c,out)=>{
  const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]];
  let nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
  const magnitude=Math.hypot(nx,ny,nz);if(magnitude<1e-11)return;
  if(out&&nx*out[0]+ny*out[1]+nz*out[2]<0){const swap=b;b=c;c=swap;nx=-nx;ny=-ny;nz=-nz;}
  const rgb=color(tint);for(const point of [a,b,c]){parts.p.push(...point);parts.n.push(nx/magnitude,ny/magnitude,nz/magnitude);parts.c.push(rgb.r,rgb.g,rgb.b);}
 };
 const quad=(parts,tint,a,b,c,d,out)=>{tri(parts,tint,a,b,c,out);tri(parts,tint,a,c,d,out);};
 const white='#ffffff',glass='#142833',rubber='#111820',alloy=flagship?'#d8d9ce':'#c4d1d8',carbon='#18252e';
 const box=(parts,tint,x,y,z,l,h,w)=>{
  const x0=x-l/2,x1=x+l/2,y0=y-h/2,y1=y+h/2,z0=z-w/2,z1=z+w/2;
  quad(parts,tint,[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[0,0,-1]);
  quad(parts,tint,[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]);
  quad(parts,tint,[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]);
  quad(parts,tint,[x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[1,0,0]);
  quad(parts,tint,[x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[0,1,0]);
  quad(parts,tint,[x0,y0,z0],[x0,y0,z1],[x1,y0,z1],[x1,y0,z0],[0,-1,0]);
 };
 // Crown and shoulder taper at both ends. The long hood is a surface slope,
 // rather than another cuboid sitting on a box-shaped chassis.
 const profile=[[-.5,top+design.tail,design.rearWidth],[-.455,top-.006,.475],[-.31,top+(exotic?.005:0),.490],
  [.22,top,.485],[.435,top+design.nose*.48,.467],[.5,top+design.nose,design.frontWidth]];
 const section=x=>{
  const u=x/length;
  for(let i=1;i<profile.length;i++)if(u<=profile[i][0]+1e-7){
   const a=profile[i-1],b=profile[i],t=Math.max(0,Math.min(1,(u-a[0])/(b[0]-a[0])));
   return {y:a[1]+(b[1]-a[1])*t,z:width*(a[2]+(b[2]-a[2])*t)};
  }
  return {y:profile.at(-1)[1],z:width*profile.at(-1)[2]};
 };
 const lower=x=>{
  let y=.109;
  for(const center of [-axle,axle])if(Math.abs(x-center)<arch+1e-7)y=Math.max(y,.105+Math.sqrt(Math.max(0,arch*arch-(x-center)**2)));
  return y;
 };
 const bedFront=-length*.105,stations=profile.map(p=>p[0]*length);
 if(pickup)stations.push(bedFront);
 for(const center of [-axle,axle])for(let n=0;n<=6;n++)stations.push(center+Math.cos(n*Math.PI/6)*arch);
 const xs=[...new Set(stations.map(x=>Math.max(-length*.5,Math.min(length*.5,x))))].sort((a,b)=>a-b);
 for(let i=1;i<xs.length;i++){
  const x0=xs[i-1],x1=xs[i];if(x1-x0<1e-7)continue;
  const a=section(x0),b=section(x1),aLow=lower(x0),bLow=lower(x1);
  for(const sign of [-1,1]){
   // The bottom boundary follows the wheel openings; there is no hidden
   // full-width body box crossing through the four tyres.
   const ay=Math.max(aLow,a.y-.043),by=Math.max(bLow,b.y-.043);
   quad(paint,white,[x0,aLow,sign*a.z*.91],[x1,bLow,sign*b.z*.91],[x1,by,sign*b.z],[x0,ay,sign*a.z],[0,0,sign]);
   quad(paint,white,[x0,ay,sign*a.z],[x1,by,sign*b.z],[x1,b.y-.013,sign*b.z*.96],[x0,a.y-.013,sign*a.z*.96],[0,.2,sign]);
   quad(paint,white,[x0,a.y-.013,sign*a.z*.96],[x1,b.y-.013,sign*b.z*.96],[x1,b.y,sign*b.z*.77],[x0,a.y,sign*a.z*.77],[0,1,sign]);
  }
  if(!pickup||x0>=bedFront-1e-7)for(const sign of [-1,1])
   quad(paint,white,[x0,a.y,sign*a.z*.77],[x1,b.y,sign*b.z*.77],[x1,b.y+.004,0],[x0,a.y+.004,0],[0,1,0]);
 }
 // Local bumper fascia joins the original hood ends to the fixed night-lamp
 // locations. Two shallow chamfer rings keep the lenses attached to the body;
 // this short nose/tail addition never spans or closes a wheel opening.
 for(const sign of [-1,1]){
  const end=sign*length*.5,s=section(end),z=s.z,bend=length*(sign===1?.035:.025);
  const rings=[
   {x:end,bend:0,points:[[.109,-z],[.109,z],[s.y-.018,z],[s.y,z*.91],[s.y,-z*.91],[s.y-.018,-z]]},
   {x:end+sign*.014,bend:bend*.45,points:[[.113,-z*.99],[.113,z*.99],[s.y-.018,z*.99],[s.y-.001,z*.91],[s.y-.001,-z*.91],[s.y-.018,-z*.99]]},
   {x:end+sign*.022,bend,points:[[.123,-z*.93],[.123,z*.93],[s.y-.020,z*.985],[s.y-.004,z*.90],[s.y-.004,-z*.90],[s.y-.020,-z*.985]]}
  ];
  for(let k=1;k<rings.length;k++){
   const a=rings[k-1],b=rings[k];
   for(let i=0;i<6;i++){
    const next=(i+1)%6,p=a.points[i],q=a.points[next],r=b.points[next],t=b.points[i];
    const at=(ring,point)=>[ring.x-sign*ring.bend*(point[1]/(width*.46))**2,...point];
    quad(paint,white,at(a,p),at(a,q),at(b,r),at(b,t),[0,p[1]-q[1],q[0]-p[0]]);
   }
  }
  const face=rings[2],center=[face.x,(.123+s.y-.004)/2,0];
  const cap=point=>[face.x-sign*bend*(point[1]/(width*.46))**2,...point];
  for(let i=0;i<6;i++)tri(paint,white,center,cap(face.points[i]),cap(face.points[(i+1)%6]),[sign,0,0]);
 }
 // Narrow recessed chassis: the underside does not fill the wheel openings.
 box(trim,carbon,0,.118,0,length*.78,.025,width*.57);
 const rockerLength=Math.max(.025,2*(axle-arch-.009));
 for(const sign of [-1,1])box(trim,suv||pickup?'#26343a':'#637780',0,.112,sign*width*.469,rockerLength,.014,.012);
 // A swept five-station canopy and crowned roof replace the old flat box.
 // Glass follows the same tapered shell, including the curved roof shoulder.
 const [back,roofBack,roofFront,front]=design.cabin.map(x=>x*length);
 const roofMid=Math.max(roofBack+.005,Math.min(roofFront-.005,length*design.pillar));
 const beltW=width*(suv?.405:.395),topW=width*(suv?.325:exotic?.285:.305);
 const roofSections=[
  {x:roofBack,y:roof-.026,z:topW*.94},
  {x:roofMid,y:roof-.012,z:topW},
  {x:roofFront,y:roof-.023,z:topW*.94}
 ];
 const roofAt=x=>{
  const i=x<roofMid?0:1,a=roofSections[i],b=roofSections[i+1],t=Math.max(0,Math.min(1,(x-a.x)/(b.x-a.x)));
  return {y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t};
 };
 for(const sign of [-1,1]){
  const contour=[[back,belt,beltW],...roofSections.map(p=>[p.x,p.y,p.z]),[front,belt,beltW]];
  for(let i=1;i<contour.length;i++){
   const a=contour[i-1],b=contour[i];
   quad(paint,white,[a[0],belt,sign*beltW],[b[0],belt,sign*beltW],
    [b[0],b[1],sign*b[2]],[a[0],a[1],sign*a[2]],[0,.1,sign]);
  }
  const side=(x,y)=>{const edge=roofAt(x),t=Math.max(0,Math.min(1,(y-belt)/(edge.y-belt)));return [x,y,sign*(beltW+(edge.z-beltW)*t+.0012)];};
  const glassBottom=belt+.010,pillar=roofMid,gap=length*(exotic?.005:.008);
  const rb=back+length*.035,rt=roofBack+length*.018,ft=roofFront-length*.018,fb=front-length*.037;
  quad(trim,glass,side(rb,glassBottom),side(rt,roofAt(rt).y-.009),
   side(pillar-gap,roofAt(pillar-gap).y-.009),side(pillar-gap,glassBottom),[0,0,sign]);
  quad(trim,'#1d3947',side(pillar+gap,glassBottom),side(pillar+gap,roofAt(pillar+gap).y-.009),
   side(ft,roofAt(ft).y-.009),side(fb,glassBottom),[0,0,sign]);
  quad(trim,flagship?alloy:'#69818f',side(rb,glassBottom-.002),side(fb,glassBottom-.002),
   side(fb-.004,glassBottom+.001),side(rb+.004,glassBottom+.001),[0,0,sign]);
  const seamTop=top-.030,seamBottom=Math.max(.120,lower(pillar)+.004),seamZ=sign*width*.477;
  if(!exotic&&seamTop>seamBottom)quad(trim,'#435b65',[pillar-.0008,seamBottom,seamZ],[pillar+.0008,seamBottom,seamZ],
   [pillar+.0008,seamTop,seamZ],[pillar-.0008,seamTop,seamZ],[0,0,sign]);
  for(const x of (exotic?[front-length*.10]:[pillar-length*.075,front-length*.08]))
   box(trim,flagship?alloy:'#92a6b1',x,top-.035,sign*width*.481,length*.041,.003,.003);
  if(exotic){
   const at=(x,y)=>[x,y,sign*(section(x).z*.982+.0013)];
   quad(trim,carbon,at(-length*.235,top-.064),at(-length*.045,top-.052),
    at(-length*.095,top-.016),at(-length*.260,top-.024),[0,0,sign]);
  }
  const mirrorX=front-length*.050,mirrorY=belt+.023,mirrorZ=sign*width*.505;
  box(trim,carbon,mirrorX,mirrorY-.002,sign*width*.435,length*.024,.006,width*.075);
  box(paint,white,mirrorX,mirrorY,mirrorZ,length*.052,.014,width*.105);
  box(trim,'#344f5e',mirrorX,mirrorY,sign*width*.560,length*.039,.008,.002);
 }
 const cabFace=(base,edge,sign,tint)=>{
  const p=(t,z,offset=0)=>[base+(edge.x-base)*t+sign*offset,belt+(edge.y-belt)*t+offset*.4,(beltW+(edge.z-beltW)*t)*z];
  quad(paint,white,p(0,-1),p(0,1),p(1,1),p(1,-1),[sign,.4,0]);
  quad(trim,tint,p(.10,-.94,.0012),p(.10,.94,.0012),p(.92,.94,.0012),p(.92,-.94,.0012),[sign,.4,0]);
  quad(trim,'#5f8798',p(.83,-.89,.0015),p(.83,.89,.0015),p(.865,.89,.0015),p(.865,-.89,.0015),[sign,.4,0]);
 };
 cabFace(front,roofSections[2],1,'#284c5c');cabFace(back,roofSections[0],-1,'#233f50');
 for(let i=1;i<roofSections.length;i++){
  const a=roofSections[i-1],b=roofSections[i];
  for(const sign of [-1,1]){
   quad(paint,white,[a.x,a.y,sign*a.z],[b.x,b.y,sign*b.z],
    [b.x,b.y+.009,sign*b.z*.72],[a.x,a.y+.009,sign*a.z*.72],[0,1,sign]);
   quad(pickup?paint:trim,pickup?white:'#172e3a',[a.x,a.y+.009,sign*a.z*.72],[b.x,b.y+.009,sign*b.z*.72],
    [b.x,b.y+.012,0],[a.x,a.y+.012,0],[0,1,0]);
  }
 }
 // Close both crown ends; no floating sunroof plane is placed over the shell.
 for(const [p,sign] of [[roofSections[0],-1],[roofSections[2],1]])for(const side of [-1,1])
  tri(paint,white,[p.x,p.y,side*p.z],[p.x,p.y+.009,side*p.z*.72],[p.x,p.y+.012,0],[sign,.2,0]);
 if(suv)for(const sign of [-1,1])for(let i=1;i<roofSections.length;i++){
  const a=roofSections[i-1],b=roofSections[i],z=sign*width*.300;
  quad(trim,'#81949f',[a.x,a.y+.005,z-.002],[b.x,b.y+.005,z-.002],
   [b.x,b.y+.005,z+.002],[a.x,a.y+.005,z+.002],[0,1,0]);
 }
 if(compact||suv)box(paint,white,roofBack+length*.007,roofSections[0].y+.006,0,length*.035,.007,width*.61);
 if(pickup){
  // A genuinely open, recessed bed: no body top spans the cargo opening.
  const rear=-length*.452,bedY=.157,inner=width*.365;
  box(trim,'#29343a',(rear+bedFront)/2,bedY,0,bedFront-rear,.008,inner*2);
  for(const sign of [-1,1]){
   quad(trim,'#344147',[rear,bedY,sign*inner],[bedFront,bedY,sign*inner],
    [bedFront,top-.002,sign*inner],[rear,top-.002,sign*inner],[0,0,-sign]);
   box(trim,'#49565b',(rear+bedFront)/2,top+.002,sign*width*.39,bedFront-rear,.009,width*.065);
  }
  for(const [x,sign] of [[rear,1],[bedFront,-1]])quad(trim,'#344147',[x,bedY,-inner],[x,bedY,inner],[x,top-.004,inner],[x,top-.004,-inner],[sign,0,0]);
  for(const z of [-.22,0,.22])box(trim,'#455157',(rear+bedFront)/2,bedY+.006,z*width,(bedFront-rear)*.87,.003,.005);
  box(trim,'#9aadb4',-length*.502,top-.038,0,.005,.008,width*.15);
 }
 // Low-poly tyres with chamfered outer shoulders and five-spoke alloy faces.
 const wheelCenters=[];
 for(const sign of [-1,1])for(const x of [-axle,axle]){
  const y=.105,z=sign*width*.452,inside=z-sign*width*.037,outside=z+sign*width*.037,rimZ=outside+sign*.001;
  wheelCenters.push([x,y,z]);
  for(let i=0;i<10;i++){
   const a=-Math.PI/2+i*Math.PI/5,b=-Math.PI/2+(i+1)*Math.PI/5,point=(angle,r,zz)=>[x+Math.cos(angle)*r,y+Math.sin(angle)*r,zz];
   const mid=[Math.cos((a+b)/2),Math.sin((a+b)/2),0];
   quad(trim,rubber,point(a,radius,inside),point(b,radius,inside),point(b,radius,outside-sign*.006),point(a,radius,outside-sign*.006),mid);
   quad(trim,'#202a30',point(a,radius,outside-sign*.006),point(b,radius,outside-sign*.006),point(b,radius*.91,outside),point(a,radius*.91,outside),[mid[0],mid[1],sign]);
   tri(trim,rubber,[x,y,outside],point(a,radius*.91,outside),point(b,radius*.91,outside),[0,0,sign]);
   tri(trim,rubber,[x,y,inside],point(a,radius,inside),point(b,radius,inside),[0,0,-sign]);
   quad(trim,alloy,point(a,radius*.73,rimZ),point(b,radius*.73,rimZ),point(b,radius*.59,rimZ),point(a,radius*.59,rimZ),[0,0,sign]);
  }
  for(let i=0;i<5;i++){
   const a=i*Math.PI*.4,b=a+.16,point=(angle,r)=>[x+Math.cos(angle)*r,y+Math.sin(angle)*r,rimZ+sign*.001];
   quad(trim,'#aebfc9',point(a-.15,radius*.19),point(b-.03,radius*.67),point(b+.13,radius*.67),point(a+.15,radius*.19),[0,0,sign]);
   tri(trim,'#7b939e',[x,y,rimZ+sign*.002],point(a,radius*.20),point(a+Math.PI*.4,radius*.20),[0,0,sign]);
  }
  // Painted arch lips follow the actual open side boundary above the tyres.
  const archZ=sign*(width*.485);
  for(let i=0;i<6;i++){
   const a=i*Math.PI/6,b=(i+1)*Math.PI/6,point=(angle,r)=>[x+Math.cos(angle)*r,.105+Math.sin(angle)*r,archZ];
   quad(paint,white,point(a,arch),point(b,arch),point(b,arch+.005),point(a,arch+.005),[0,0,sign]);
  }
 }
 // Sculpted fascias, thin LED signatures and restrained trim; no textures,
 // separate meshes or extra runtime lights are needed for these details.
 const frontX=length*.5+.024,rearX=-length*.5-.024;
 const endQuad=(tint,x,y,z,w,h,sign,slant=0)=>{
  const at=(yy,zz)=>[x-sign*length*(sign===1?.035:.025)*(zz/(width*.46))**2,yy,zz];
  quad(trim,tint,at(y-h/2,z-w/2),at(y-h/2,z+w/2),at(y+h/2,z+w/2-slant),at(y+h/2,z-w/2+slant),[sign,0,0]);
 };
 const grille=design.grille,headY=design.headlamp,lowerY=exotic?.129:style===4?.141:style===0?.144:.150;
 if(grille==='split'){
  for(const side of [-1,1]){
   endQuad(alloy,frontX+.0005,.153,side*width*.105,width*.195,.061,1,.004);
   endQuad(carbon,frontX+.001,.153,side*width*.105,width*.165,.052,1,.004);
   for(const offset of [-.06,0,.06])endQuad('#526974',frontX+.002,.153,side*width*.105+offset*width,width*.012,.044,1);
  }
 }else if(grille==='flagship'){
  endQuad(alloy,frontX+.0005,.155,0,width*.40,.067,1,.003);
  endQuad(carbon,frontX+.001,.155,0,width*.36,.057,1,.003);
  for(let n=-3;n<=3;n++)endQuad(alloy,frontX+.002,.155,n*width*.044,width*.013,.050,1);
 }else if(grille==='van'){
  endQuad(carbon,frontX+.001,.148,0,width*.69,.052,1,.004);
  for(const y of [.130,.143,.156,.169])endQuad(alloy,frontX+.002,y,0,width*.61,.0035,1,.004);
 }else if(grille==='pickup'){
  endQuad(carbon,frontX+.001,.157,0,width*.58,.056,1,.004);
  for(const y of [.145,.165])endQuad(alloy,frontX+.002,y,0,width*.49,.004,1);
 }else{
  endQuad(carbon,frontX+.001,lowerY,0,width*(exotic?.76:.62),exotic?.020:.030,1,.006);
  if(grille==='saloon')for(const y of [.143,.156])endQuad(alloy,frontX+.002,y,0,width*.48,.003,1);
  else for(const side of [-1,1])endQuad('#4c6470',frontX+.002,lowerY,side*width*.19,width*.009,exotic?.014:.022,1);
 }
 for(const sign of [-1,1]){
  // The opaque lenses stay aligned with the existing instanced night lamps.
  endQuad('#192c36',frontX+.001,headY,sign*width*.31,width*.21,.021,1,.004);
  endQuad('#eff7f5',frontX+.002,headY,sign*width*.31,width*.18,.010,1,.003);
  endQuad('#bde5ec',frontX+.003,headY+.006,sign*width*.31,width*.185,.0035,1);
  endQuad(carbon,frontX+.001,exotic?.126:.134,sign*width*.32,width*.11,exotic?.009:.012,1,.002);
  endQuad('#742532',rearX-.001,.170,sign*width*.33,width*.23,.023,-1,.003);
  endQuad('#f1565d',rearX-.002,.173,sign*width*.33,width*.205,.009,-1,.002);
  endQuad('#c4cdd1',rearX-.001,.129,sign*width*.29,width*.11,.008,-1);
 }
 // The uninterrupted tail signature is part of the same two baked meshes.
 endQuad('#8b2e3b',rearX-.0005,.179,0,width*.74,.009,-1);
 endQuad('#f56d70',rearX-.0015,.180,0,width*.70,.003,-1);
 endQuad(carbon,rearX-.001,.123,0,width*.57,.012,-1);
 if(!exotic)endQuad('#d3dcdd',frontX+.004,.126,0,width*.16,.010,1);
 endQuad('#d0dbdf',rearX-.004,.143,0,width*.16,.011,-1);
 const bake=parts=>{
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(parts.p,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(parts.n,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(parts.c,3));
  geo.computeBoundingBox();geo.computeBoundingSphere();return geo;
 };
 const model={body:bake(paint),trim:bake(trim)};
 model.tyreBottom=model.trim.boundingBox.min.y;
 const proxyTop=.163+height*.41;
 const lodCabin={x:(back+front)*.5,y:(proxyTop+roof)*.5,length:(front-back)*.82,height:roof-proxyTop,width:width*.74};
 const lamps={side:width*.31,front:{x:frontX-length*.035*(.31/.46)**2,y:headY},rear:{x:rearX+length*.025*(.33/.46)**2,y:.170}};
 Object.defineProperties(model,{lamps:{value:lamps},family:{value:family},design:{value:design.name},wheelRadius:{value:radius},wheelCenters:{value:wheelCenters},lodCabin:{value:lodCabin}});
 return model;
}

function carGeometries(style){
 if(style>=0&&style<8)return citizenCarGeometries(style);
 const [length,width,height,cabinX,cabinL,cabinH]=VEHICLE_STYLES[style],paint=[],detail=[];
 const truck=style===10||style===11,roadTrain=style===12,roadTrainLow=style===13,taxiLow=style===14,
  compact=style===0,sedan=style===1||style===8,pickup=style===2,suv=style===3,
  premium=style===4,sport=style===5||style===9,f1=style===9,luxury=style===6,
  van=style===7,taxi=style===8;
 const chromed=premium||luxury,front=length*.5,rear=-front;
 const top=.165+height*.5,roofY=top+cabinH*.49,roofTop=roofY+cabinH*.5;
 const glass=taxi?'#264653':'#263e54',windshield='#739aa9';
 const metal=luxury?'#eadbb9':chromed?'#c7dbe2':'#9aaab4';
 const wheelR=(pickup||suv||van)?.083:sport?.069:.076;
 let tyreBottom=Infinity;
 const tyreContact=geo=>{geo.computeBoundingBox();tyreBottom=Math.min(tyreBottom,geo.boundingBox.min.y);};
 const box=(parts,color,x,y,z,l,h,w,rot=0)=>{
  // Keep all freight sections inside the road collision capsule (~.64 long).
  if(roadTrain){x*=.24;l*=.24;}
  if(roadTrainLow){x*=.80;l*=.80;}
  const geo=new THREE.BoxGeometry(l,h,w);
  if(rot)geo.rotateZ(rot);geo.translate(x,y,z);
  parts.push({color,geo});return geo;
 };
 // SMCITY 4.2.1: custom F1-only silhouette (no saloon cabin, doors or roof).
 // This changes visual geometry only, never vehicle physics or collision rules.
 if(taxiLow){
  // Dedicated lightweight four-door taxi: three solid silhouettes (bonnet,
  // sedan cabin, separate rear boot) + iconic roof TAXI sign and window slabs.
  // Geometry is baked once and GPU-instanced for all tourist vehicles on Low.
  box(paint,'#ffffff',0,.169,0,.600,.106,.263);
  box(paint,'#ffffff',-.026,.274,0,.330,.125,.224);
  box(paint,'#ffffff',-.237,.224,0,.132,.052,.239); // rear boot
  box(paint,'#ffffff',.234,.219,0,.126,.044,.237); // long front hood
  box(detail,'#274353',-.026,.292,0,.322,.073,.227); // window cabin
  box(detail,'#223c4c',.143,.292,0,.015,.073,.210); // windshield
  box(detail,'#425b67',-.197,.289,0,.012,.070,.206); // rear window
  box(paint,'#ffffff',-.026,.361,0,.282,.014,.220); // yellow roofline
  box(detail,'#f8faf5',-.026,.402,0,.117,.051,.090); // TAXI rooftop placard
  box(detail,'#182a36',-.026,.412,.048,.091,.023,.006); // sign lettering at game scale
  box(detail,'#182a36',-.026,.412,-.048,.091,.023,.006);
  box(detail,'#162735',.298,.178,0,.014,.054,.156); // grille
  box(detail,'#d54546',-.307,.202,0,.011,.031,.219); // taillights
  for(const sign of [-1,1]){
   const side=sign*.133;
   box(detail,'#192b35',-.026,.203,side,.018,.067,.007); // two-door gap
   box(detail,'#354b55',-.026,.295,sign*.116,.009,.067,.009); // B-pillar
   // Visible black checkerboard stripe across both passenger doors.
   for(let i=0;i<6;i++)
    box(detail,'#243342',-.185+i*.056,.218+(i%2)*.020,side+sign*.005,.027,.014,.009);
   for(const xx of [-.186,.184])
    tyreContact(box(detail,'#17232c',xx,.112,sign*.144,.093,.098,.053)); // chunky low-poly wheels
   box(detail,'#fff2cb',.309,.212,sign*.085,.010,.033,.050);
  }
 }else if(roadTrainLow){
  // LOW preset: only three cargo/cab solids and minimal landmark trim.
  // Keep both trailers and tractor within a compact ~.60-unit silhouette.
  box(paint,'#ffffff',-.242,.325,0,.226,.25,.276); // rear trailer
  box(paint,'#ffffff',.002,.325,0,.216,.25,.276); // forward trailer
  box(paint,'#ffffff',.251,.247,0,.222,.191,.271); // tractor cab
  box(detail,'#283e50',.364,.264,0,.008,.105,.212); // windshield
  box(detail,'#253844',-.242,.166,0,.219,.025,.264); // rear chassis
  box(detail,'#253844',.002,.166,0,.210,.025,.264); // front chassis
  for(const sign of [-1,1]){
   const side=sign*.144;
   box(detail,'#b4dae2',-.242,.290,side,.184,.024,.010);
   box(detail,'#b4dae2',.002,.290,side,.178,.024,.010);
   for(const axle of [-.302,-.158,.058,.278])
    tyreContact(box(detail,'#15232c',axle*.80,.115,sign*.132,.056,.080,.036));
  }
 }else if(roadTrain){
  // Compact tractor + TWO distinct cargo bodies, all within an F1-length silhouette.
  // Pre-merged/instanced: no separate animated meshes for each trailer.
  const bodyWidth=width*.95;
  box(detail,'#263746',.01,.145,0,2.40,.04,width*.88);
  // Tractor forward (+X)
  box(paint,'#ffffff',.922,.260,0,.560,.275,width*.94);
  box(paint,'#ffffff',.903,.409,0,.515,.018,width*.90);
  box(detail,'#254353',1.209,.294,0,.015,.155,width*.71);
  for(const sign of [-1,1]){
   box(detail,'#37657c',.976,.297,sign*width*.485,.21,.143,.012);
   box(detail,'#e7eef1',.993,.393,sign*width*.42,.28,.014,.010);
   box(detail,'#172d3b',.66,.312,sign*width*.52,.04,.092,.042);
   box(detail,'#fff2c2',1.215,.197,sign*.107,.022,.043,.050);
  }
  // First and second trailer bodies are separated by a real open coupling.
  for(const [center,tint] of [[.174,'#2b83ac'],[-.746,'#486779']]){
   box(paint,'#ffffff',center,.356,0,.805,.362,bodyWidth);
   box(detail,'#edf6f7',center,.543,0,.784,.015,bodyWidth*.96);
   for(const sign of [-1,1]){
    const side=sign*width*.47;
    box(detail,tint,center,.310,side+sign*.006,.675,.071,.013);
    for(const xx of [center-.260,center,center+.260])
     box(detail,'#a9bec7',xx,.355,side,.008,.34,.010);
    box(detail,'#dce5e8',center,.523,side,.73,.009,.012);
   }
   box(detail,'#ced8df',center-.395,.340,0,.012,.295,bodyWidth*.88);
  }
  // Articulated couplings and turntables, visually separated by gaps.
  for(const x of [-.285,.635]){
   box(detail,'#1b2734',x,.151,0,.145,.057,.120);
   box(detail,'#c5cdd0',x,.185,0,.080,.028,.086);
  }
  // Multiple physical wheel pairs; high contrast even at normal game zoom.
  for(const axle of [-1.103,-.902,-.481,-.186,.650,.999]){
   for(const sign of [-1,1]){
    const zz=sign*.135;
    const wheel=new THREE.CylinderGeometry(.034,.034,.043,12);
    wheel.rotateX(Math.PI/2);wheel.translate(axle*.24,.112,zz);
    tyreContact(wheel);
    detail.push({color:'#161f27',geo:wheel});
    const rim=new THREE.CylinderGeometry(.022,.022,.047,12);
    rim.rotateX(Math.PI/2);rim.translate(axle*.24,.112,zz+sign*.006);
    detail.push({color:'#b8cbd4',geo:rim});
   }
  }
  box(detail,'#fb4c53',-1.162,.285,0,.022,.069,width*.82);
  box(detail,'#f4eac2',1.239,.159,0,.015,.033,width*.70);
 }else if(truck){
  // Compact, honest 3D truck proportions: F1-length wheelbase envelope,
  // a separate driver's cab and closed cargo body. Static instanced geometry.
  box(detail,'#1e2d37',0,.115,0,.69,.035,width*.94);
  box(paint,'#ffffff',-.146,.304,0,.438,.246,width*.94);
  box(detail,'#e0edf0',-.146,.429,0,.425,.011,width*.91);
  box(paint,'#ffffff',.251,.234,0,.231,.197,width*.91);
  box(paint,'#ffffff',.241,.337,0,.216,.012,width*.89);
  box(detail,'#254459',.365,.266,0,.012,.122,width*.73);
  for(const sign of [-1,1]){
   const side=sign*width*.48;
   box(detail,'#315466',.270,.263,side,.121,.106,.010);
   box(detail,'#b4e5e8',.236,.313,side+sign*.007,.091,.008,.012);
   box(detail,'#eff6f6',.273,.193,side+sign*.01,.073,.009,.014);
   // Cargo panel seams, refrigeration-like ribs, and corporate stripe.
   for(const xx of [-.30,-.12,.06])box(detail,'#b9c8cb',xx,.305,side,.009,.22,.007);
   box(detail,style===11?'#c87921':'#127b91',-.155,.282,side+sign*.006,.400,.031,.012);
   box(detail,'#f8f0cb',.378,.190,sign*width*.31,.015,.032,.041);
   box(detail,'#eb4b51',-.378,.211,sign*width*.34,.016,.041,.044);
  }
  box(detail,'#354b5a',.382,.155,0,.016,.050,width*.65);
  box(detail,'#c7d7dd',.394,.156,0,.010,.026,width*.38);
  box(detail,'#24303b',-.376,.172,0,.012,.045,width*.71);
  const axles=style===11?[-.315,-.20,.162,.31]:[-.30,-.17,.30];
  for(const xx of axles)for(const sign of [-1,1]){
   const z=sign*.160;
   const wheel=new THREE.CylinderGeometry(.062,.062,.047,12);
   wheel.rotateX(Math.PI/2);wheel.translate(xx,.106,z);
   tyreContact(wheel);
   detail.push({color:'#101820',geo:wheel});
   const rim=new THREE.CylinderGeometry(.036,.036,.052,12);
   rim.rotateX(Math.PI/2);rim.translate(xx,.106,z+sign*.005);
   detail.push({color:'#c3d2da',geo:rim});
   const hub=new THREE.CylinderGeometry(.011,.011,.053,10);
   hub.rotateX(Math.PI/2);hub.translate(xx,.106,z+sign*.007);
   detail.push({color:'#384e5a',geo:hub});
  }
 }else if(f1){
  const wedge=(parts,color,x0,x1,y0,y1,w0,w1)=>{
   const vertices=[
    x0,y0,-w0/2, x0,y0,w0/2, x1,y0,-w1/2, x1,y0,w1/2,
    x0,y1,-w0/2, x0,y1,w0/2, x1,y1,-w1/2, x1,y1,w1/2
   ];
   const geom=new THREE.BufferGeometry();
   geom.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
   geom.setIndex([0,2,1,1,2,3,4,5,6,5,7,6,0,4,2,4,6,2,1,3,5,5,3,7,0,1,4,4,1,5,2,6,3,6,7,3]);
   geom.computeVertexNormals();parts.push({color,geo:geom});
  };
  // Tapered carbon monocoque and visibly pointed nose.
  wedge(paint,'#ffffff',-.29,.055,.135,.202,.175,.158);
  wedge(paint,'#ffffff',.048,.373,.142,.194,.139,.032);
  box(paint,'#ffffff',-.185,.180,0,.245,.075,.158);
  box(detail,'#17212c',-.23,.124,0,.27,.024,.186); // floor / diffuser
  // Prominent sidepods, aero inlets and lower side wings.
  for(const sign of [-1,1]){
   box(paint,'#ffffff',-.085,.184,sign*.110,.288,.056,.085);
   box(detail,'#1b2734',-.044,.207,sign*.158,.068,.029,.024);
   box(detail,'#222b38',-.115,.127,sign*.154,.256,.016,.053);
   box(detail,'#dce8ec',.080,.199,sign*.116,.146,.012,.012);
   box(detail,'#141e29',-.32,.154,sign*.118,.112,.047,.027);
  }
  // Open cockpit, driver helmet and F1 halo safety structure.
  box(detail,'#0a1722',-.095,.249,0,.190,.012,.116);
  const helmet=new THREE.SphereGeometry(.039,10,7);helmet.translate(-.115,.274,0);
  detail.push({color:'#f4f8ff',geo:helmet});
  box(detail,'#121c27',-.070,.308,0,.138,.015,.016);
  for(const sign of [-1,1]){
   box(detail,'#121c27',-.007,.278,sign*.049,.017,.072,.015,.23);
   box(detail,'#18232d',-.235,.298,sign*.022,.090,.014,.016);
  }
  box(paint,'#ffffff',-.244,.268,0,.076,.081,.112); // airbox
  box(detail,'#131e29',-.209,.313,0,.032,.019,.076);
  // Three-element front wing: colored main blade, black splitter and endplates.
  box(paint,'#ffffff',.386,.114,0,.090,.025,.375);
  box(detail,'#19232e',.423,.104,0,.028,.013,.404);
  box(paint,'#ffffff',.326,.134,0,.041,.013,.321);
  for(const sign of [-1,1]){
   box(detail,'#141d27',.382,.135,sign*.196,.106,.056,.013);
   box(detail,'#212d39',.302,.128,sign*.115,.071,.011,.038);
  }
  // Elevated rear wing, twin uprights and diffuser vanes.
  box(detail,'#18212d',-.392,.319,0,.102,.022,.355);
  box(paint,'#ffffff',-.375,.337,0,.080,.014,.321);
  for(const sign of [-1,1]){
   box(detail,'#17212a',-.393,.307,sign*.175,.110,.084,.015);
   box(detail,'#253544',-.342,.244,sign*.086,.022,.137,.016);
   box(detail,'#1b2732',-.353,.139,sign*.100,.100,.012,.065);
  }
  box(detail,'#ff4b49',-.424,.234,0,.013,.032,.034); // rain light
  // Four separate exposed Pirelli-style tyres with wheel faces and center hubs.
  for(const axle of [.244,-.234])for(const sign of [-1,1]){
   const zz=sign*.188;
   const tyre=new THREE.CylinderGeometry(.072,.072,.064,14);
   tyre.rotateX(Math.PI/2);tyre.translate(axle,.114,zz);
   tyreContact(tyre);
   detail.push({color:'#0d131b',geo:tyre});
   const rim=new THREE.CylinderGeometry(.039,.039,.067,12);
   rim.rotateX(Math.PI/2);rim.translate(axle,.114,zz+sign*.004);
   detail.push({color:'#82949c',geo:rim});
   const hub=new THREE.CylinderGeometry(.014,.014,.070,10);
   hub.rotateX(Math.PI/2);hub.translate(axle,.114,zz+sign*.007);
   detail.push({color:'#283d49',geo:hub});
   for(const ang of [0,Math.PI/3,2*Math.PI/3]){
    const spoke=new THREE.BoxGeometry(.062,.008,.008);
    spoke.rotateZ(ang);spoke.translate(axle,.114,zz+sign*.039);
    detail.push({color:'#d2e4eb',geo:spoke});
   }
  }
 }else{
 // Layered, slightly tapered body with rocker, hood, rear boot and bumpers.
 box(paint,'#ffffff',0,.163,0,length,height*.82,width*.955);
 box(paint,'#ffffff',0,top-.038,0,length*.94,.055,width*.93);
 box(paint,'#ffffff',front*.71,top-.035,0,length*.28,.034,width*.84);
 if(!van&&!pickup){
  box(paint,'#ffffff',rear*.78,top-.026,0,length*.22,.033,width*.84);
 }
 box(detail,'#1d2b35',0,.108,0,length*.86,.022,width*.965);
 for(const x of [front-.015,rear+.015]){
  box(detail,x>0?'#a4b0b9':'#33404c',x,.126,0,.018,.06,width*.96);
  box(detail,'#52616b',x,.093,0,.032,.015,width*.93);
 }
 // All cars have separate cabin, bright roof highlight and four real windows.
 box(paint,'#ffffff',cabinX,roofY,0,cabinL,cabinH,width*.85);
 box(paint,'#ffffff',cabinX,roofTop-.005,0,cabinL*.91,.014,width*.82);
 box(detail,glass,cabinX+cabinL*.51,roofY-.012,0,.015,cabinH*.75,width*.71,-.32);
 box(detail,'#39566a',cabinX-cabinL*.51,roofY-.011,0,.015,cabinH*.71,width*.69,.26);
 box(detail,windshield,cabinX+cabinL*.51,roofY+cabinH*.25,0,.006,.018,width*.64,-.32);
 // Side windows, door frames, window surrounds, body creases and door handles.
 for(const sign of [-1,1]){
  const side=sign*width*.431;
  box(detail,glass,cabinX,roofY-.005,side,cabinL*.80,cabinH*.66,.010);
  box(detail,'#bcd0d5',cabinX,roofY+cabinH*.32,side+sign*.004,cabinL*.82,.010,.009);
  box(detail,'#243b4a',cabinX,roofY-cabinH*.34,side+sign*.004,cabinL*.82,.012,.009);
  for(const x of [cabinX-cabinL*.18,cabinX+cabinL*.23]){
   box(detail,'#aec2ca',x,roofY-.013,side+sign*.006,.010,cabinH*.68,.013);
  }
  box(detail,metal,cabinX+.04,top-.052,sign*width*.485,.047,.008,.008);
  box(detail,'#d2dbdd',cabinX-.17,top-.052,sign*width*.483,.033,.007,.007);
  box(detail,chromed?'#cfdee0':'#455968',0,.157,sign*width*.481,length*.74,.006,.009);
  box(detail,'#aec3c8',cabinX+cabinL*.32,top+.012,sign*width*.57,.071,.025,.047);
  box(detail,'#203a48',cabinX+cabinL*.35,top+.025,sign*width*.595,.047,.012,.018);
 }
 // Distinct front end: daytime running lights, rear clusters, intake and grille.
 box(detail,'#233543',front+.011,.177,0,.019,.058,width*.70);
 const grilleW=luxury?width*.43:premium?width*.45:sport?width*.72:pickup?width*.60:width*.52;
 box(detail,chromed?'#d6dce0':'#596c76',front+.018,.185,0,.012,.053,grilleW);
 for(const sign of [-1,1]){
  box(detail,'#fbf7e7',front+.018,top-.025,sign*width*.355,.021,.033,width*.235);
  box(detail,'#d3eafa',front+.030,top-.020,sign*width*.34,.007,.011,width*.18);
  box(detail,'#e6444b',rear-.019,top-.026,sign*width*.345,.019,.040,width*.245);
  box(detail,'#ffa39a',rear-.027,top-.007,sign*width*.357,.008,.014,width*.17);
  box(detail,'#1d2a30',front*.57,.145,sign*width*.51,length*.23,.023,.019);
 }
 // Four wheels with rubber, silver alloys, axle hubs and visible spoke detail.
 for(const sign of [-1,1])for(const axle of [length*.29,-length*.29]){
  const z=sign*width*.51,y=.105;
  const tyre=new THREE.CylinderGeometry(wheelR,wheelR,.041,12);
  tyre.rotateX(Math.PI/2);tyre.translate(axle,y,z);
  tyreContact(tyre);
  detail.push({color:'#161e25',geo:tyre});
  const rim=new THREE.CylinderGeometry(wheelR*.64,wheelR*.64,.043,12);
  rim.rotateX(Math.PI/2);rim.translate(axle,y,z+sign*.013);
  detail.push({color:chromed?'#d5d9da':'#91a9b4',geo:rim});
  const hub=new THREE.CylinderGeometry(wheelR*.23,wheelR*.23,.046,10);
  hub.rotateX(Math.PI/2);hub.translate(axle,y,z+sign*.017);
  detail.push({color:'#374955',geo:hub});
  // Fine alloy-spoke cross, clear at zoom without per-frame animations.
  for(const angle of [0,Math.PI/3,2*Math.PI/3]){
   const spoke=new THREE.BoxGeometry(wheelR*1.08,.009,.006);
   spoke.rotateZ(angle);spoke.translate(axle,y,z+sign*.037);
   detail.push({color:luxury?'#eee0be':'#dee9ec',geo:spoke});
  }
 }
 // Model-specific silhouette and trim; premium and luxury are intentionally
 // two different families (executive vs chauffeur-driven limousine).
 if(compact){
  box(detail,'#2c444f',rear-.012,top+.014,0,.018,.068,width*.74);
  box(detail,'#9babb0',rear+.034,roofTop+.006,0,.055,.009,width*.67);
  box(detail,'#dcebf1',front*.76,top+.004,0,.095,.008,width*.33);
 }
 if(sedan){
  box(detail,'#c9dbe0',rear+.025,top+.006,0,.11,.008,width*.47);
  box(detail,'#475f70',cabinX,roofTop+.006,0,cabinL*.55,.008,width*.53);
 }
 if(pickup){
  // Bed floor is dark and visibly recessed, with painted bed rails and tailgate.
  box(detail,'#2b343b',rear*.56,top+.018,0,length*.37,.009,width*.69);
  for(const sign of [-1,1]){
   box(paint,'#ffffff',rear*.55,top+.052,sign*width*.40,length*.42,.085,.030);
   box(detail,'#bac7c9',rear*.55,top+.096,sign*width*.40,length*.42,.010,.032);
  }
  box(paint,'#ffffff',rear+.024,top+.054,0,.034,.084,width*.87);
  box(detail,'#3b494c',front+.025,.147,0,.025,.066,width*.57);
 }
 if(suv){
  for(const sign of [-1,1]){
   box(detail,'#cdd8db',cabinX,roofTop+.015,sign*width*.30,cabinL*.83,.017,.017);
   box(detail,'#26353c',0,.115,sign*width*.47,length*.71,.022,.018);
  }
  box(detail,'#ccd6d8',rear-.023,.144,0,.028,.030,width*.78);
 }
 if(premium){
  // Executive sedan: twin horizontal chrome kidneys and quiet window chrome.
  for(const sign of [-1,1]){
   box(detail,'#25323b',front+.034,.188,sign*width*.14,.009,.055,width*.21);
   for(let k=0;k<3;k++)box(detail,'#bed2d8',front+.040,.167+k*.018,sign*width*.14,.006,.005,width*.20);
   box(detail,'#d6e7ed',0,top+.010,sign*width*.437,cabinL*.81,.010,.010);
  }
  box(detail,'#ecf0ed',rear-.027,.153,0,.008,.026,width*.19);
 }
 if(sport){
  // Low wedge nose, broad intakes, aero sills, rear diffuser and twin exhausts.
  box(paint,'#ffffff',front*.77,top+.007,0,length*.22,.025,width*.92);
  box(detail,'#1a232d',front+.020,.139,0,.024,.047,width*.81);
  for(const sign of [-1,1]){
   box(detail,'#1b2930',front*.43,top+.006,sign*width*.28,.10,.009,.043);
   box(detail,'#27333c',rear-.026,.126,sign*width*.32,.022,.035,.045);
   box(detail,'#c7d5dc',rear-.037,.13,sign*width*.32,.009,.012,.016);
   box(detail,'#26313a',0,.120,sign*width*.51,length*.78,.022,.015);
  }
  box(paint,'#ffffff',rear+.039,roofTop+.035,0,.066,.019,width*1.12);
  for(const sign of [-1,1])box(detail,'#282d33',rear+.036,roofTop+.015,sign*width*.37,.017,.050,.017);
 }
 if(f1){
  // Low racing silhouette with broad front/rear aero wings and exposed tires.
  box(paint,'#ffffff',front+.054,.151,0,.09,.018,width*1.55);
  box(detail,'#1b2830',front+.068,.148,0,.018,.012,width*1.66);
  box(detail,'#222c35',rear-.052,roofTop+.068,0,.08,.018,width*1.75);
  for(const sign of [-1,1]){
   box(detail,'#171e27',front-.08,.119,sign*width*.71,.17,.077,.069);
   box(detail,'#171e27',rear+.095,.119,sign*width*.71,.19,.085,.071);
   box(detail,'#ffe08a',0,top+.020,sign*width*.30,length*.26,.016,.018);
  }
  box(detail,'#131e28',cabinX,roofTop+.021,0,cabinL*.62,.026,width*.73);
  box(detail,'#ffb73f',front*.48,top+.018,0,length*.13,.010,.035);
 }
 if(luxury){
  // Chauffeur limousine: tall upright waterfall grille, long formal roof,
  // polished window surround, strong shoulder line and hood ornament.
  box(detail,'#28323a',front+.039,.188,0,.015,.083,width*.49);
  for(let k=-3;k<=3;k++)box(detail,'#e5d4ad',front+.052,.187,k*width*.056,.009,.079,.009);
  for(const sign of [-1,1]){
   box(detail,'#eddeb9',cabinX,roofTop+.011,sign*width*.36,cabinL*.90,.012,.016);
   box(detail,'#c9b38d',0,top-.038,sign*width*.493,length*.84,.011,.010);
   box(detail,'#dfd7bf',rear+.021,top+.009,sign*width*.36,.082,.013,.017);
  }
  box(detail,'#e8d6a9',front*.80,top+.042,0,.012,.059,.012);
  box(detail,'#e8d6a9',front*.80,top+.072,0,.036,.007,.009);
  box(detail,'#eddab3',rear-.027,.145,0,.012,.020,width*.23);
 }
 if(van){
  // Tall multi-row glass cabin with a visible slider-door seam.
  for(const sign of [-1,1]){
   box(detail,'#1e3441',cabinX-.12,roofY-.011,sign*width*.437,.014,cabinH*.73,.013);
   box(detail,'#c0d0d5',cabinX+.065,top-.034,sign*width*.490,.012,.11,.008);
   box(detail,'#273b43',cabinX-.095,.160,sign*width*.492,.125,.009,.010);
  }
  box(detail,'#1b303b',rear-.029,roofY-.017,0,.014,cabinH*.73,width*.69);
  box(detail,'#b9cbd0',rear-.033,.136,0,.015,.022,width*.54);
 }
 if(taxi){
  // High/medium taxi: true four-door sedan shell from the normal sedan
  // branch, yellow paint, black checker strip, dark window pillars and
  // a luminous TAXI roof placard. No change to road/collision dimensions.
  box(detail,'#fff9e2',cabinX,roofTop+.043,0,.116,.060,.150);
  // Small black TAXI lettering is baked into each side of the sign.
  // Geometry is generated once, then all tourist cars share the same mesh.
  for(const sign of [-1,1]){
   const zz=sign*.079,cy=roofTop+.051;
   const stroke=(dx,dy,l,h,rot=0)=>
    box(detail,'#172b39',cabinX+dx,cy+dy,zz,l,h,.006,rot);
   // T
   stroke(-.039,.011,.019,.004);stroke(-.039,0,.004,.022);
   // A
   stroke(-.013,0,.004,.025,-.27);
   stroke(-.002,0,.004,.025,.27);
   stroke(-.007,-.004,.016,.004);
   // X
   stroke(.018,0,.004,.027,-.61);
   stroke(.018,0,.004,.027,.61);
   // I
   stroke(.042,0,.004,.024);
   stroke(.042,.011,.014,.004);
   stroke(.042,-.011,.014,.004);
  }
  box(detail,'#fff5cc',cabinX,roofTop+.084,0,.105,.013,.113);
  for(const sign of [-1,1]){
   const side=sign*width*.493;
   // Four passenger doors, checked stripe and two distinct door handles.
   box(detail,'#2e4350',cabinX,top-.045,side,.010,.091,.009);
   for(const xx of [cabinX-.112,cabinX+.080])
    box(detail,'#263b48',xx,.165,side+sign*.005,.040,.010,.010);
   for(let k=0;k<8;k++)
    box(detail,'#142a35',rear+.112+k*.057,.207+(k%2)*.022,side+sign*.008,.028,.019,.012);
  }
 }
 }
 const merge=parts=>{
  const positions=[],normals=[],colors=[];
  for(const {color,geo:original} of parts){
   const geo=original.index?original.toNonIndexed():original,p=geo.getAttribute('position'),n=geo.getAttribute('normal'),c=new THREE.Color(color);
   for(let i=0;i<p.count;i++){
    positions.push(p.getX(i),p.getY(i),p.getZ(i));
    normals.push(n.getX(i),n.getY(i),n.getZ(i));
    colors.push(c.r,c.g,c.b);
   }
   if(geo!==original)geo.dispose();original.dispose();
  }
  const out=new THREE.BufferGeometry();
  out.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  out.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  out.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  out.computeBoundingSphere();return out;
 };
 return{body:merge(paint),trim:merge(detail),tyreBottom};
}

class Batch{
 constructor({detailGroups=false,lowDetail=false}={}){this.data=new Map();this.group=new THREE.Group();this.detailGroups=detailGroups;this.lowDetail=lowDetail;}
 add(geo,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,buildingId=null,glow=false,finish='matte'){
 buildingId??=this.pickId??null;
 const maxSize=Math.max(Math.abs(sx),Math.abs(sy),Math.abs(sz));
 const minSize=Math.min(Math.abs(sx),Math.abs(sy),Math.abs(sz));
 // Separate only tiny architectural trims, not walls, roofs, windows, parking paint or doors.
 const paneArea=Math.max(Math.abs(sx*sy),Math.abs(sy*sz),Math.abs(sx*sz));
 // Keep visible door and window panels in LOW; thin panes used to vanish
 // because their depth alone classified them as disposable micro-trim.
 const structuralPane=!glow&&(finish==='glass'||finish==='wood')&&maxSize>=.46&&paneArea>=.14;
 const fine=this.detailGroups&&buildingId!=null&&!structuralPane&&!finish.startsWith('building-sign-')&&!finish.startsWith('night-')&&!finish.startsWith('factory-night-')&&!finish.startsWith('mall-night-')&&finish!=='mall-sign'&&!finish.startsWith('shop-night-')&&!finish.startsWith('shop-brand-')&&!finish.startsWith('shop-roof-')&&!finish.startsWith('shop-sign-')&&finish!=='lod-landmark'&&finish!=='rear-service-essential'&&
   ((minSize<.045&&maxSize<.85)||(maxSize<.35&&Math.abs(sx*sy*sz)<.00065));
 // LOW builds only the geometry that will actually be drawn. Keep roof signs,
 // entrances, facades, solar panels and essential night strips at all presets.
 if(this.lowDetail&&(fine||finish==='bark'||
    (finish==='foliage'&&(maxSize<.33||paneArea<.085))||
    /^(?:factory|mall|shop)-night-(?:detail|reactor)$/.test(finish)))return;
 const key=geo.uuid+color+(glow?'@light':'')+finish+(this.detailGroups?(fine?'@detail':'@base'):'');
 if(!this.data.has(key))this.data.set(key,{geo,color,glow,finish,fine,items:[]});
 this.data.get(key).items.push({x,y,z,sx,sy,sz,rx,ry,rz,buildingId});
}
 box(color,x,y,z,sx,sy,sz,ry=0,id=null,glow=false,finish='matte'){this.add(BOX,color,x,y,z,sx,sy,sz,0,ry,0,id,glow,finish);}
 build(shadow=true){const dummy=new THREE.Object3D();for(const {geo,color,glow,finish,fine=false,items} of this.data.values()){const roughness=finish==='glass'?.22:finish==='metal'?.36:finish==='water'?.21:finish==='wood'?.79:finish==='stone'?.90:.78;const metalness=finish==='glass'?.14:finish==='metal'?.48:finish==='water'?.08:0;const material=finish==='shop-sign-face'?
 new THREE.MeshBasicMaterial({map:SHOP_SIGN_FACE.texture,side:THREE.FrontSide,toneMapped:false,depthWrite:true}):
 finish==='retail-window-shop'||finish==='retail-window-mall'?
 new THREE.MeshBasicMaterial({map:RETAIL_WINDOW_TEXTURES[finish==='retail-window-mall'?1:0]}):
 new THREE.MeshStandardMaterial({color,roughness:glow?.4:roughness,metalness,transparent:!!glow,opacity:glow?0:1,depthWrite:!glow});if(glow){
  material.emissive.set(color);material.emissiveIntensity=1.6;
  material.toneMapped=false;
  // Factory lighting uses additive batched emissive geometry rather than
  // faint transparent paint. No actual scene point lights are needed.
  if(finish.startsWith('factory-night-')||finish.startsWith('mall-night-')||finish.startsWith('shop-night-')){
   material.blending=THREE.AdditiveBlending;
   material.depthWrite=false;
   material.emissiveIntensity=2.25;
  }
 }
 if(finish==='foliage'||finish==='bark'){
  material.roughness=finish==='foliage'?.95:.92;
  if(finish==='foliage')material.side=THREE.DoubleSide;
  material.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 vNatureLocal;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvNatureLocal=position;');
   shader.fragmentShader='varying vec3 vNatureLocal;\n'+shader.fragmentShader;
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
    '#include <color_fragment>\n'+(finish==='bark'?
     'float ridges=sin(vNatureLocal.y*39.0+sin(vNatureLocal.x*7.0)*1.8)*.043;diffuseColor.rgb*=.92+ridges+abs(sin(vNatureLocal.z*21.0))*.035;':
     'float mottling=sin(vNatureLocal.x*21.0+vNatureLocal.y*11.0)*sin(vNatureLocal.z*24.0-vNatureLocal.y*14.0);diffuseColor.rgb*=.96+mottling*.055;'));
  };
  material.customProgramCacheKey=()=>finish==='bark'?'landscape-bark-v1':'landscape-foliage-v1';
 }
 const mesh=new THREE.InstancedMesh(geo,material,items.length);const isMallAppleLogo=finish==='mall-sign'&&geo.type==='ShapeGeometry';if(isMallAppleLogo){material.side=THREE.DoubleSide;material.emissive.set(color);material.emissiveIntensity=1.15;material.toneMapped=false;}if(glow&&(finish.startsWith('factory-night-')||finish.startsWith('mall-night-')||finish.startsWith('shop-night-')))mesh.renderOrder=2;mesh.castShadow=shadow&&!glow&&finish!=='shop-sign-face'&&!finish.startsWith('retail-window-');mesh.receiveShadow=!glow&&finish!=='shop-sign-face';mesh.userData.ids=[];mesh.userData.nightGlow=!!glow;mesh.userData.fineBuildingDetail=!!fine;mesh.userData.isBuildingTree=this.detailGroups&&(finish==='foliage'||finish==='bark');mesh.userData.baseColor=color;mesh.userData.mallAppleLogo=isMallAppleLogo;mesh.userData.buildingSurface=!!this.detailGroups&&!glow&&!['foliage','bark','shop-sign-face'].includes(finish);mesh.userData.nightRole=finish.startsWith('night-')?finish.slice(6):null;mesh.userData.factoryNightTier=finish.startsWith('factory-night-')?finish.slice(14):null;mesh.userData.mallNightTier=finish.startsWith('mall-night-')?finish.slice(11):null;mesh.userData.shopNightTier=finish.startsWith('shop-night-')?finish.slice(11):null;if(glow)mesh.visible=false;items.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.rx,p.ry,p.rz);dummy.scale.set(p.sx,p.sy,p.sz);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.userData.ids.push(p.buildingId);});mesh.computeBoundingSphere();this.group.add(mesh);}return this.group;}
}

const CLASSIC_SIGNAL_COLORS={red:'#ff6855',yellow:'#ffd56b',green:'#9eeb96'};
const CLASSIC_SIGNAL_DIM={red:'#4d302e',yellow:'#494230',green:'#2b473f'};
const AI_SIGNAL_COLORS={red:'#ff1745',yellow:'#ffb51f',green:'#36f655'};

function addClassicSignal(batch,group,x,z,vx,vz){
 const yaw=Math.atan2(vx,vz);
 batch.box('#c9c8b5',x,.115,z,.26,.12,.26);
 batch.add(CYL,'#3e5356',x,.85,z,.038,1.5,.038);
 batch.add(CYL,'#a8b8ae',x,.23,z,.053,.16,.053);
 batch.add(CYL,'#e5dfc9',x,.49,z,.042,.085,.042);
 batch.box('#d0ae64',x,1.57,z,.29,.69,.105,yaw);
 batch.box('#203337',x+vx*.018,1.57,z+vz*.018,.245,.64,.14,yaw);
 const bulbs={};
 for(const [phase,y] of [['red',1.76],['yellow',1.57],['green',1.38]]){
  batch.box('#17292e',x+vx*.1,y+.067,z+vz*.1,.16,.035,.14,yaw);
  const bulb=new THREE.Mesh(STREET_LAMP_LENS,new THREE.MeshBasicMaterial({color:CLASSIC_SIGNAL_DIM[phase]}));
  bulb.scale.set(.057,.057,.026);
  bulb.rotation.y=yaw;
  bulb.position.set(x+vx*.099,y,z+vz*.099);
  group.add(bulb);
  bulbs[phase]=bulb;
 }
 return bulbs;
}

function addCyberSignal(batch,group,x,z,armX,armZ){
 const graphite='#292d3b',armor='#414759';
 // Faceted base with a yellow stripe, a narrow post, and a cyan collar at the joint.
 batch.add(SIGNAL_OCT_GEO,graphite,x,.095,z,.172,.085,.172);
 batch.add(SIGNAL_BEVEL_GEO,armor,x,.197,z,.147,.122,.147);
 batch.add(SIGNAL_OCT_GEO,'#eab538',x,.224,z,.128,.035,.128);
 batch.add(SIGNAL_BEVEL_GEO,graphite,x,.875,z,.076,1.27,.076);
 batch.add(SIGNAL_OCT_GEO,armor,x,1.475,z,.106,.13,.106);
 batch.add(SIGNAL_OCT_GEO,'#45e7fb',x,1.489,z,.109,.034,.109);

 // A short rising arm carries the beacon towards the road, with the post on the verge.
 const reach=.228,rise=.156,armAngle=Math.atan2(reach,rise);
 batch.add(BOX,graphite,x+armX*reach*.5,1.475+rise*.5,z+armZ*reach*.5,
  .094,Math.hypot(reach,rise)+.05,.094,armZ*armAngle,0,-armX*armAngle);
 const headX=x+armX*reach,headZ=z+armZ*reach,bandY=1.8;
 batch.add(SIGNAL_BEVEL_GEO,graphite,headX,bandY-.104,headZ,.285,.084,.285,Math.PI);
 batch.add(SIGNAL_OCT_GEO,graphite,headX,bandY+.075,headZ,.285,.027,.285);
 batch.add(SIGNAL_BEVEL_GEO,armor,headX,bandY+.121,headZ,.285,.075,.285);
 for(const [bx,bz] of [[1,0],[0,1],[-1,0],[0,-1]]){
  batch.box(armor,headX+bx*.266,bandY,headZ+bz*.266,.039,.168,.035,Math.atan2(bx,bz));
 }

 const beacon=new THREE.Mesh(SIGNAL_OCT_GEO,new THREE.MeshStandardMaterial({
  color:'#241c2a',emissive:AI_SIGNAL_COLORS.red,emissiveIntensity:1.24,
  roughness:.38,toneMapped:false
 }));
 beacon.position.set(headX,bandY,headZ);
 beacon.scale.set(.261,.14,.261);
 group.add(beacon);
 return beacon;
}

// Scale only the requested two old decoration categories: paths/fences and street furniture.
// These keys and existing saves are unchanged; new street props share the same 50% scale.
const COMPACT_DECORATION_KEYS=new Set(["fence_white","fence_wood","fence_iron","gate","wood_deck","stone_path","tiles","trash","mailbox","bollard","flag","signpost"]);
const EXTRA_DECORATION_KEYS=new Set(["thai_canvas_awning","thai_cold_display","thai_icebox","thai_vegetable_baskets","thai_drink_crates","thai_motorbike","thai_metal_table","thai_plastic_chair","industrial_forklift","industrial_cone","industrial_barrier","industrial_zone_sign","industrial_floodlight","industrial_wrapped_pallet","industrial_crates","industrial_generator","temple_incense","temple_candles","temple_donation_box","temple_hanging_bell","temple_wall","temple_lantern","temple_naga","temple_shrine","street_bus_stop","street_bench","street_soi_sign","street_median_planter","street_bollard_strip","street_vine_arch","street_folding_barrier","street_lightbox","nature_bush_pine","nature_bush_banyan","nature_thai_flower","nature_lotus_bowl","nature_square_fountain","nature_zen_rocks","nature_park_cluster","nature_short_hedge"]);
export class TrafficRenderer{
 constructor(canvas){
 this.canvas=canvas;this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.shadowMap.autoUpdate=false;this.renderer.shadowMap.needsUpdate=true;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.96;
 this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#77bec3');this.camera=new URLSearchParams(typeof window==='undefined'?'':(window.location?.search??'')).get('camera')==='ortho'?new THREE.OrthographicCamera(-30,30,20,-20,.1,3800):new THREE.PerspectiveCamera(35,innerWidth/Math.max(1,innerHeight),.1,3800);this.camera.position.set(190,85,220);this.camera.lookAt(150,0,150);this.skyLight=new THREE.HemisphereLight('#dcecff','#74745f',2.35);this.scene.add(this.skyLight);this.light=new THREE.DirectionalLight('#fff0ce',3.1);this.light.position.set(110,100,105);this.light.castShadow=true;this.light.shadow.mapSize.set(2048,2048);Object.assign(this.light.shadow.camera,{left:-65,right:65,top:65,bottom:-65,near:1,far:220});this.light.shadow.bias=-.0007;this.light.shadow.normalBias=.035;this.light.shadow.radius=3;this.scene.add(this.light,this.light.target);
 this.ray=new THREE.Raycaster();this.ground=new THREE.Plane(UP,0);this.ndc=new THREE.Vector2();this.point=new THREE.Vector3();this.lastKey='';this.roadKey='';this.buildKey='';this.treeKey='';this.previewKey='';this.buildingMeshes=null;this.cameraKey='';this.cam=null;this.w=innerWidth;this.h=innerHeight;this.materials=[];
 this.graphicQuality=null;this.lastBuildingDetailLevel=null;
 this.aiSignalGroup=new THREE.Group();this.aiSignalKey='';this.aiSignalGlows=[];
 this.roadGroup=new THREE.Group();this.buildingGroup=new THREE.Group();this.treeGroup=new THREE.Group();this.previewGroup=new THREE.Group();this.signalGroup=new THREE.Group();this.lampGroup=new THREE.Group();this.scene.add(this.roadGroup,this.buildingGroup,this.treeGroup,this.previewGroup,this.signalGroup,this.lampGroup,this.aiSignalGroup);this.createCars();this.createRoute();this.createAtmosphere();this.resize();
 }
 disposeGroup(group){for(const o of [...group.children]){group.remove(o);o.traverse(x=>{if(x.material){const ms=Array.isArray(x.material)?x.material:[x.material];for(const m of ms)m.dispose();}if(x.isInstancedMesh)x.dispose();if(x.geometry&&!SHARED_RENDER_GEOMETRIES.includes(x.geometry))x.geometry.dispose();});}}
 setGraphicQuality(value){
  if(!['veryHigh','medium','low'].includes(value))return false;
  if(this.graphicQuality===value)return true;
  this.graphicQuality=value;
  this.treeKey='';this.treeBaseKey=''; // refresh visual caches when changing presets
  this.buildKey=''; // LOW has a separate reduced building mesh; rebuild when toggling presets
  // Low deliberately renders into a smaller framebuffer: softer image at every zoom.
  const ratio=value==='low'?.72:Math.min(typeof devicePixelRatio==='number'?devicePixelRatio:1,value==='medium'?1.25:1.6);
  this.renderer.setPixelRatio(ratio);
  this.renderer.shadowMap.enabled=value!=='low';
  const shadowSize=value==='veryHigh'?2048:1024;
  if(this.light.shadow.mapSize.x!==shadowSize){this.light.shadow.mapSize.set(shadowSize,shadowSize);this.light.shadow.map?.dispose();this.light.shadow.map=null;this.renderer.shadowMap.needsUpdate=true;}
  this.lastBuildingDetailLevel=null;
  this.shadowRefreshAt=-Infinity;this.renderer.shadowMap.needsUpdate=true;
  this.lastGlow=-1; // Force refresh on the first frame after a quality switch.
  this.treeGroup.visible=value!=='low';
  this.resize();
  return true;
 }
 updateBuildingDetailLOD(cam){
  const level=this.graphicQuality==='veryHigh'?'full':
   this.graphicQuality==='low'?'light':
   cam.z<1.35?'light':'full';
  if(this.lastBuildingDetailLevel===level)return;
  this.lastBuildingDetailLevel=level;
  this.buildingGroup.traverse(mesh=>{
   if(mesh.userData?.fineBuildingDetail)mesh.visible=level==='full';
   if(mesh.userData?.isBuildingTree)mesh.visible=this.graphicQuality!=='low';
   if(mesh.userData?.factoryNightTier||mesh.userData?.mallNightTier||mesh.userData?.shopNightTier)mesh.visible=(this.lastGlow??0)>.015&&
    (this.graphicQuality!=='low'||(mesh.userData.factoryNightTier||mesh.userData.mallNightTier||mesh.userData.shopNightTier)==='essential');
  });
 }
 resize(){this.w=innerWidth;this.h=innerHeight;this.renderer.setSize(this.w,this.h,false);if(this.cam)this.updateCamera(this.cam);}
 createAtmosphere(){
  // Keep the city unobstructed at every hour: no atmospheric fog/haze.
  this.scene.fog=null;
  this.rainPoints=new Float32Array(430*6);const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(this.rainPoints,3));
  this.rain=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#cfe6f1',transparent:true,opacity:0,depthWrite:false}));
  this.rain.frustumCulled=false;this.rain.visible=false;this.scene.add(this.rain);this.lastGlow=-1;
 }
 updateNightVisibility(night,visibility={building:0,road:night*.18,marking:night*.20}){
  // A controlled emissive floor keeps the driving surfaces readable without
  // lighting the entire city like daytime. Cache updates for mobile GPUs.
  // Instance counts can change without any change in daylight (culling/heatmap).
  // Keep light visibility live while retaining cached material/surface updates.
  for(const set of this.carSets.values()){
   for(const mesh of [set.headlights,set.taillights])mesh.visible=night>.04&&mesh.count>0;
   set.lightSpill.visible=night>.20&&set.lightSpill.count>0;
  }
  const previous=this.lastSurfaceVisibility;
  if(Math.abs(night-(this.lastNightVisibility??-1))<.018&&previous&&
   Math.abs(visibility.building-previous.building)<.003&&Math.abs(visibility.road-previous.road)<.003&&Math.abs(visibility.marking-previous.marking)<.003)return;
  this.lastNightVisibility=night;this.lastSurfaceVisibility={...visibility};
  const surfaces=[
   [this.roadGroup,true],
   [this.buildingGroup,false]
  ];
  for(const [group,isRoad] of surfaces)group.traverse(mesh=>{
   if(!mesh.material?.emissive)return;
   const base=mesh.userData.baseColor||'';
   let role=mesh.userData.nightRole;
   if(isRoad){
    if(['#47565c','#424f55','#555957','#4e5250'].includes(base))role='asphalt';
    else if(['#dce3d8','#ead78c','#edf0df','#f1eddb','#f0ede4','#d6b36a','#cfd0ca'].includes(base))role='marking';
   }
   let tint=base,intensity=0,managed=false;
   if(role==='asphalt'){managed=true;intensity=visibility.road;tint=base||'#56666a';}
   else if(role==='night-asphalt'){managed=true;intensity=visibility.road;tint=base||'#56666a';}
   else if(role==='marking'||role==='road-marking'||role==='night-marking'){
    // Road paint reflects ambient light; it should not read as neon at night.
    managed=true;intensity=night*.025;tint=base||'#f4edd8';
    mesh.material.color.set(tint).multiplyScalar(1-visibility.marking);
   }
   else if(role==='lot-base'||role==='night-lot-base'){managed=true;intensity=visibility.road*.45;tint=base||'#bdc6ae';}
   else if(mesh.userData.mallAppleLogo){managed=true;intensity=1.15;}
   else if(mesh.userData.buildingSurface&&!mesh.userData.nightGlow){managed=true;intensity=visibility.building;}
   if(managed){mesh.material.emissive.set(tint);mesh.material.emissiveIntensity=intensity;}
  });
  for(const set of this.carSets.values()){
   set.body.material.emissive.set('#a5afb4');
   set.body.material.emissiveIntensity=night*.40;
   set.trim.material.emissive.set('#6d8790');
   set.trim.material.emissiveIntensity=night*.23;
   for(const mesh of [set.headlights,set.taillights]){
    mesh.visible=night>.04&&mesh.count>0;
    mesh.material.opacity=night*.94;
   }
   set.lightSpill.visible=night>.20&&set.lightSpill.count>0;
   setSoftLightOpacity(set.lightSpill.material,night*.25);
  }
 }
 // Use the existing moving directional sun and shadows on every road width.
 // Change only physically based material uniforms: no new lights, geometry,
 // postprocessing, reflective overlays or changes to traffic physics.
 updateRoadSurfaceLighting(solar,wet){
  const sunlight=THREE.MathUtils.clamp(solar,0,1);
  const moisture=THREE.MathUtils.clamp(wet,0,1);
  if(Math.abs(sunlight-(this.lastRoadSun??-1))<.025&&
     Math.abs(moisture-(this.lastWet??-1))<.02)return;
  this.lastRoadSun=sunlight;this.lastWet=moisture;
  this.roadGroup.traverse(mesh=>{
   const base=mesh.userData?.baseColor;
   // Original small/medium asphalt, isolated road nodes and eight-lane
   // charcoal concrete, including junction and corner surfaces.
   if(!mesh.material||!['#47565c','#424f55','#555957'].includes(base))return;
   const concrete=base==='#555957';
   const dry=concrete?.79:.82,sunSheen=concrete?.08:.09,wetSheen=concrete?.25:.27;
   mesh.material.roughness=THREE.MathUtils.clamp(
    dry-sunlight*sunSheen-moisture*wetSheen,.38,.85);
   mesh.material.metalness=moisture*.075;
  });
 }
 // Keep the sun, shadows, and camera centred on one stable map until
 // the city, sun or camera needs a new sample. This avoids per-frame shadow passes.
 updateShadowBudget(state,sun,solar,az){
  const active=this.graphicQuality!=='low'&&sun.strength>.58;
  const wasActive=this.light.castShadow;
  this.light.castShadow=active;
  if(!active)return;
  const now=performance.now(),cam=this.cam;
  const span=Math.ceil(Math.max(65,Math.min(220,74/Math.max(.22,cam.z)))/8)*8;
  const elapsed=now-(this.shadowRefreshAt??-Infinity);
  const viewChanged=this.cameraViewVersion!==this.shadowLastViewVersion||span!==this.lastShadowSpan;
  const sceneChanged=this.shadowLastState!==state||
   this.shadowLastSceneVersion!==state.version||
   this.shadowLastBuildingsVersion!==state.buildingVisualVersion||
   this.shadowLastLandscapeVersion!==state.landscapeVersion;
  const sunMoved=Math.abs(sun.minute-(this.shadowLastSunMinute??-Infinity))>=.25;
  // Refresh at most once every 3 seconds during camera motion or sun movement.
  // Scene changes and shadow activation still refresh immediately.
  if(wasActive&&!sceneChanged&&!(elapsed>=3000&&(viewChanged||sunMoved)))return;
  // Snap shadow coverage to world-space texels to reduce swimming at far zoom.
  const texel=2*span/Math.max(1,this.light.shadow.mapSize.x);
  const cx=Math.round(cam.x/texel)*texel,cz=Math.round(cam.y/texel)*texel;
  if(span!==this.lastShadowSpan){
   this.lastShadowSpan=span;
   Object.assign(this.light.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:1,far:Math.max(220,span*3.6)});
   this.light.shadow.camera.updateProjectionMatrix();
  }
  this.light.target.position.set(cx,0,cz);this.light.target.updateMatrixWorld();
  this.light.position.set(cx+Math.cos(az)*65,27+solar*68,cz+Math.sin(az)*65);
  this.light.updateMatrixWorld();
  this.shadowLastState=state;
  this.shadowLastSceneVersion=state.version;
  this.shadowLastBuildingsVersion=state.buildingVisualVersion;
  this.shadowLastLandscapeVersion=state.landscapeVersion;
  this.shadowLastViewVersion=this.cameraViewVersion;
  this.shadowLastSunMinute=sun.minute;
  this.shadowRefreshAt=now;
  this.renderer.shadowMap.needsUpdate=true;
 }
 updateWeatherLight(state){
  const sun=lightAt(state.time),air=climateAt(state.time,state.city),visibility=cityVisibilityAt(state.time);
  this.scene.background.copy(sun.sky).lerp((this.weatherCloudTint??=new THREE.Color('#738999')),air.cloud*.22+air.rain*.38);
  this.skyLight.intensity=Math.max(.68,visibility.ambient*(1-air.cloud*.14-air.rain*.24));
  this.light.color.copy(sun.sun).lerp((this.weatherSunTint??=new THREE.Color('#dfe9f0')),air.cloud*.25);
  this.light.intensity=Math.max(.22,sun.strength*(1-air.cloud*.18-air.rain*.36));
  this.renderer.toneMappingExposure=Math.max(.82,visibility.exposure*(1-air.rain*.09));
  const solar=Math.max(0,Math.sin((sun.minute-360)/720*Math.PI)),az=sun.minute/1440*Math.PI*2;
  this.updateShadowBudget(state,sun,solar,az);
  const glow=smooth(sun.lamps)*(1-air.rain*.12);
  if(this.phuketLighthouseBeacon){
   this.phuketLighthouseBeacon.visible=glow>.06;
   this.phuketLighthouseBeacon.material.opacity=Math.min(.92,glow*.92);
  }
  this.updateNightVisibility(glow,visibility);
  if(Math.abs(glow-this.lastGlow)>.008){
   for(const group of [this.lampGroup,this.buildingGroup])group.traverse(mesh=>{
    if(!mesh.userData.nightGlow)return;
    mesh.visible=glow>.015&&(this.graphicQuality!=='low'||
     !(mesh.userData.factoryNightTier||mesh.userData.mallNightTier||mesh.userData.shopNightTier)||
     (mesh.userData.factoryNightTier||mesh.userData.mallNightTier||mesh.userData.shopNightTier)==='essential');
    const architecturalLED=!!(mesh.userData.factoryNightTier||mesh.userData.mallNightTier||mesh.userData.shopNightTier);
    mesh.material.opacity=(architecturalLED?.96:.86)*glow;
    mesh.material.emissiveIntensity=architecturalLED?1.8+glow*.6:.85+glow*.7;
   });
   if(this.streetGlow){setSoftLightOpacity(this.streetGlow.material,.50*glow);this.streetGlow.visible=glow>.015;}
   if(this.streetCoronas){
    setSoftLightOpacity(this.streetCoronas.material,.30*glow);
    this.streetCoronas.visible=glow>.015&&this.graphicQuality!=='low';
   }
   this.lastGlow=glow;
  }
  // Breathing cyan reactor light: only existing instanced materials are
  // updated; no point lights, geometry rebuilds or per-vehicle calculations.
  if(glow>.015&&this.graphicQuality!=='low'&&this.factoryNightPulseMeshes){
   const wave=.81+.19*Math.sin(performance.now()*.001*2.6);
   for(const mesh of this.factoryNightPulseMeshes)mesh.material.opacity=glow*.93*wave;
  }
  this.rain.visible=air.rain>.025;
  if(this.rain.visible){
   this.rain.material.opacity=Math.min(.49,.12+air.rain*.4);this.rain.position.set(this.cam.x,0,this.cam.y);
   const elapsed=Date.now()*.001,p=this.rainPoints,span=Math.max(24,Math.min(52,34/Math.max(.7,this.cam.z)));
   if(!this.rainSeeds||this.rainSeeds.length!==p.length/6)this.rainSeeds=Array.from({length:p.length/6},(_,i)=>({x:hash(i+2,19)-.5,z:hash(i+7,23)-.5,y:hash(i+11,41)*13,speed:9+hash(i,9)*5}));
   for(let i=0;i<p.length/6;i++){const k=i*6,seed=this.rainSeeds[i],x=seed.x*span*2,z=seed.z*span*2;
    const y=1+((seed.y-elapsed*seed.speed)%13+13)%13;
    p[k]=x;p[k+1]=y;p[k+2]=z;p[k+3]=x+.13;p[k+4]=y-.65;p[k+5]=z+.05;
   }this.rain.geometry.attributes.position.needsUpdate=true;
  }
  this.updateRoadSurfaceLighting(solar,air.wet);
 }
 updateCamera(cam){
  this.cam=cam;
  const aspect=this.w/Math.max(1,this.h),zoom=Math.max(.15,cam.z);
  const angle=cam.angle??Math.PI/4;
  const elevation=Math.max(Math.PI*35/180,Math.min(Math.PI*78/180,cam.elevation??Math.PI*50/180));
  cam.elevation=elevation;
  // Terrain can create its shared uniform after the first camera update.
  if(this.landscapeDetailUniform)this.landscapeDetailUniform.value=Math.max(0,Math.min(1,(zoom-.38)/.5));
  // Update projection, transforms and culling only when view inputs change.
  const previous=this.cameraPose;
  const changed=!previous||previous.camera!==this.camera||previous.x!==cam.x||previous.y!==cam.y||previous.zoom!==zoom||previous.angle!==angle||previous.elevation!==elevation||previous.w!==this.w||previous.h!==this.h||previous.fov!==this.camera.fov||previous.far!==this.camera.far||previous.cameraZoom!==this.camera.zoom;
  if(changed){
   this.cameraPose={camera:this.camera,x:cam.x,y:cam.y,zoom,angle,elevation,w:this.w,h:this.h,fov:this.camera.fov,far:this.camera.far,cameraZoom:this.camera.zoom};
   this.cameraViewVersion=(this.cameraViewVersion||0)+1;
   let radius;
   if(this.camera.isPerspectiveCamera){
    this.camera.aspect=aspect;
    const viewHeight=this.h/(26*zoom);
    radius=Math.max(12,viewHeight/(2*Math.tan(this.camera.fov*Math.PI/360)));
   }else{
    const half=this.h/(2*26*zoom);
    this.camera.left=-half*aspect;this.camera.right=half*aspect;
    this.camera.top=half;this.camera.bottom=-half;
    radius=Math.hypot(90,86);
   }
   // Camera-scale near clipping restores depth precision for nearly coplanar terrain,
   // beach, and map-sheet surfaces at far zoom while preserving street-level detail.
   const near=Math.max(.1,Math.min(12,radius*.012));
   if(Math.abs(this.camera.near-near)>.0001)this.camera.near=near;
   const horizontal=radius*Math.cos(elevation);
   this.camera.position.set(cam.x+Math.sin(angle)*horizontal,radius*Math.sin(elevation),cam.y+Math.cos(angle)*horizontal);
   this.camera.lookAt(cam.x,0,cam.y);
   this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();
   // Light and target are moved together only when shadow map is redrawn,
   // preventing stale shadow maps from swimming during camera motion.
  }
 }
 screen(x,z,height=0){this.point.set(x,height/18,z).project(this.camera);return[(this.point.x+1)*this.w/2,(1-this.point.y)*this.h/2];}
 projectCapacityAnchor(x,z,height){
  this.point.set(x,height/18,z).applyMatrix4(this.camera.matrixWorldInverse);
  if(this.point.z>=-this.camera.near||this.point.z< -this.camera.far)return null;
  this.point.applyMatrix4(this.camera.projectionMatrix);
  if(!Number.isFinite(this.point.z)||this.point.z< -1||this.point.z>1||Math.abs(this.point.x)>1||Math.abs(this.point.y)>1)return null;
  return[(this.point.x+1)*this.w/2,(1-this.point.y)*this.h/2];
 }
 world(x,y){this.ndc.set(x/this.w*2-1,1-y/this.h*2);this.ray.setFromCamera(this.ndc,this.camera);const p=new THREE.Vector3();this.ray.ray.intersectPlane(this.ground,p);return[p.x,p.z];}
 pickBuilding(x,y){this.ndc.set(x/this.w*2-1,1-y/this.h*2);this.ray.setFromCamera(this.ndc,this.camera);const hits=this.ray.intersectObjects(this.buildingGroup.children,true);for(const h of hits){const id=h.object.userData.ids?.[h.instanceId];if(id!=null)return id;}return null;}
 coast(z){
  const zn=(z-150)/175,taper=4.5*zn*zn;
  const patong=5.5*Math.exp(-(((z-182)/16)**2));
  const karon=4.2*Math.exp(-(((z-222)/15)**2));
  const bangtao=4.8*Math.exp(-(((z-96)/18)**2));
  const bays=4.2*Math.sin(z*.046+.4)+2.8*Math.cos(z*.092-.7)+1.6*Math.sin(z*.15+1.1);
  const bridgeCape=this.northEntry?0:-14.5*Math.exp(-(((z-150)/22)**2));
  const nMargin=-6*Math.exp(-((z/24)**2)),sMargin=-6*Math.exp(-(((z-300)/24)**2));
  return 84+taper+bays+patong+karon+bangtao+bridgeCape+nMargin+sMargin;
 }
 coastEast(z){
  const zn=(z-150)/170,zn2=zn*zn,taper=-22*zn2-12*zn2*zn2;
  const chalong=-16*Math.exp(-(((z-258)/22)**2));
  const panwa=14*Math.exp(-(((z-216)/20)**2));
  const yamu=12*Math.exp(-(((z-95)/22)**2));
  const eastGate=8*Math.exp(-(((z-150)/22)**2));
  const waves=3.2*Math.sin(z*.039+1.1)+1.8*Math.cos(z*.082);
  return 296+taper+chalong+panwa+yamu+eastGate+waves;
 }
 coastNorth(x){
  const xn=(x-190)/135,xn2=xn*xn,arch=14*xn2+8*xn2*xn2;
  const northGate=this.northEntry?12*Math.exp(-(((x-195)/30)**2)):-8*Math.exp(-(((x-150)/28)**2));
  const waves=2.4*Math.sin(x*.042+.7)+1.4*Math.cos(x*.088);
  return 3+arch+northGate+waves;
 }
 coastSouth(x){
  const xn=(x-190)/135,xn2=xn*xn,arch=-14*xn2-8*xn2*xn2;
  const phromthep=12*Math.exp(-(((x-150)/26)**2));
  const chalong=-11*Math.exp(-(((x-192)/20)**2));
  const panwa=13*Math.exp(-(((x-232)/20)**2));
  const waves=2.4*Math.sin(x*.038+2.1)+1.4*Math.cos(x*.081);
  return 297+arch+phromthep+chalong+panwa+waves;
 }
 phangNgaShoreX(z){
  const t=Math.max(0,1-((z-150)/30)**2);
  return 22*Math.pow(t,1.25);
 }
 phangNgaWestX(z){
  const t=Math.max(0,1-((z-150)/30)**2);
  return -12*Math.pow(t,.72);
 }
 islandOutward(x,z){
  const r=22;
  const dx=Math.max(this.coast(z)-x,x-this.coastEast(z));
  const dz=Math.max(this.coastNorth(x)-z,z-this.coastSouth(x));
  const qx=dx+r,qz=dz+r;
  return Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(Math.max(qx,qz),0)-r;
 }
 contourPolygon(cx,cz,targetOutward,fn,steps=420,maxR=260){
  const pts=[];
  for(let i=0;i<steps;i++){
   const a=i/steps*Math.PI*2,ca=Math.cos(a),sa=Math.sin(a);
   let lo=0,hi=maxR;
   for(let it=0;it<15;it++){
    const mid=(lo+hi)*.5;
    if(fn(cx+ca*mid,cz+sa*mid)<targetOutward)lo=mid;else hi=mid;
   }
   const r=(lo+hi)*.5;
   pts.push([cx+ca*r,cz+sa*r]);
  }
  return pts;
 }
 addPhangNgaWelcomeSign(details){
  // The sign is north of the road, off the x=0 spawn and away from bridge traffic.
  const x=-4.2,z=163.5;
  details.box('#b4b5a8',x,.10,z,2.25,.24,11.1);
  details.box('#e6ddc2',x,.22,z,1.98,.12,10.7);
  for(const dz of [-3.50,3.50]){
   const sideZ=z+dz;
   details.box('#ddd3b8',x,2.52,sideZ,.64,5.04,.64);
   details.box('#1b535b',x,2.54,sideZ,.43,4.85,.43);
   details.box('#d9b15f',x,5.20,sideZ,.86,.22,.86);
   details.add(PITCHED_ROOF,'#b76c43',x,5.42,sideZ,1.04,.33,1.04);
   details.box('#e6d0a1',x,.32,sideZ,1.06,.45,1.0);
  }
  details.box('#173f48',x,3.55,z,.55,3.26,9.0);
  details.box('#d8b565',x,3.55,z,.60,3.10,8.82);
  details.box('#174750',x,3.55,z,.68,2.95,8.62);
  details.box('#b47746',x,5.28,z,.84,.20,9.18);
  details.add(PITCHED_ROOF,'#c77e4b',x,5.45,z,1.10,.43,9.42);
  for(const dz of [-4.23,4.23]){
   details.add(BALL,'#e8c47b',x,5.75,z+dz,.21,.24,.21);
  }
  for(const dz of [-4.70,4.70]){
   details.box('#a66c52',x,.30,z+dz,1.9,.32,1.1);
   for(const side of [-.42,.42])details.add(LEAF,'#6c996e',x+side,.60,z+dz,.40,.46,.40);
   details.add(BALL,'#edaa8b',x,.91,z+dz,.18,.15,.18);
  }
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=480;
  const ctx=canvas.getContext('2d',{alpha:false});
  ctx.fillStyle='#174750';ctx.fillRect(0,0,1024,480);
  ctx.strokeStyle='#f0d59d';ctx.lineWidth=13;ctx.strokeRect(18,18,988,444);
  ctx.strokeStyle='#c58e49';ctx.lineWidth=3;ctx.strokeRect(38,38,948,404);
  // Simple Andaman sea and sunrise emblems instead of heavy polygon lettering.
  ctx.fillStyle='#f1c77d';ctx.beginPath();ctx.arc(512,91,35,Math.PI,0);ctx.fill();
  for(const d of [0,22]){
   ctx.strokeStyle=d?'#dfc294':'#9ac5ba';ctx.lineWidth=7;ctx.beginPath();
   for(let px=360;px<=665;px+=8){const yy=103+d+Math.sin((px-360)*.041)*6;if(px===360)ctx.moveTo(px,yy);else ctx.lineTo(px,yy);}ctx.stroke();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#f4e5c4';ctx.font='600 55px "Noto Sans Thai",Tahoma,sans-serif';ctx.fillText('ยินดีต้อนรับสู่',512,172,880);
  ctx.fillStyle='#ffdda1';ctx.font='800 113px "Noto Sans Thai",Tahoma,sans-serif';ctx.fillText('จังหวัดพังงา',512,290,900);
  ctx.fillStyle='#d7eae3';ctx.font='600 38px Arial,Tahoma,sans-serif';ctx.fillText('WELCOME TO PHANG NGA',512,382,890);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.minFilter=THREE.LinearMipmapLinearFilter;
  texture.magFilter=THREE.LinearFilter;
  texture.anisotropy=4;
  const plane=new THREE.PlaneGeometry(8.20,2.72);
  const mat=new THREE.MeshBasicMaterial({map:texture,side:THREE.FrontSide});
  for(const facing of [-1,1]){
   const face=new THREE.Mesh(plane,mat);
   face.rotation.y=facing*Math.PI/2;
   face.position.set(x+facing*.36,3.55,z);
   face.renderOrder=2;
   this.scene.add(face);this.terrainGroup.push(face);
  }
 }
 buildNorthPhuketBridge(details){
  const x=195,start=0,end=this.coastNorth(x)+1.5,len=end-start,mid=(start+end)/2;
  details.box('#cad2ce',x,-.042,mid,4.68,.11,len+.4);
  details.box('#94a4a0',x,-.115,mid,3.65,.075,len);
  // An off-map mainland approach makes the single entry read as a continuous highway.
  details.box('#c9c8b5',x,.015,-9,4.0,.08,18);
  details.box('#555957',x,.075,-9,3.72,.055,18);
  for(const side of [-1,1]){
   details.box('#eeeae0',x+side*2.18,.118,mid,.38,.14,len+.2);
   details.box('#1f5d6e',x+side*2.38,.058,mid,.075,.16,len+.2);
   details.box('#d8a84e',x+side*2.38,.145,mid,.085,.035,len+.2);
   details.box('#f7f3e8',x+side*2.28,.365,mid,.062,.048,len+.2);
   for(let z=.4;z<end;z+=.75)details.box('#e9e5d8',x+side*2.28,.24,z,.095,.26,.10);
   for(let z=3;z<end-1;z+=4)details.box('#a7b1ae',x+side*1.15,-.30,z,.55,.40,.65);
   details.box('#d6b36a',x+side*.035,.118,-9,.018,.012,18);
   for(let lane=1;lane<4;lane++)for(let z=-17.7;z<0;z++)details.box('#f0ede4',x+side*lane*3.72/8,.118,z,.025,.012,.45);
   details.box('#cfd0ca',x+side*1.86,.118,-9,.025,.012,18);
  }
  this.addNorthBridgeTowers(details,start,end);
 }
 addNorthBridgeTowers(details,start,end){
  // Three signature Chino-Portuguese towers with cable fans, fitted to the
  // shorter north-facing strait. No collision geometry or road edits.
  const x=195,span=end-start;
  for(const [idx,fraction] of [[0,.22],[1,.50],[2,.78]]){
   const center=idx===1,z=start+span*fraction,h=center?4.25:3.55,w=center?1.8:1.45;
   const reach=Math.min(span*.13,2.5);
   details.box('#e6f4f1',x,-.246,z,7.2,.028,w+.45);
   details.box('#8e9f9d',x,-.188,z,6.9,.17,w);
   for(const side of [-1,1]){
    const tx=x+side*2.78;
    details.box('#e8e2d4',tx,.13,z,1.45,.26,w);
    details.box('#d8a84e',tx+side*.62,.28,z,.08,.06,w);
    details.box('#f4efe2',tx,h*.5+.12,z,.92,h,.92);
    details.box('#215260',tx,h*.5+.12,z,.34,h-.22,.98);
    details.box('#d9a448',tx,h+.22,z,1.14,.18,1.14);
    details.add(PITCHED_ROOF,'#c97338',tx,h+.56,z,1.52,.62,1.52);
    if(center){details.add(PITCHED_ROOF,'#e0a94c',tx,h+.98,z,1.02,.45,1.02);details.add(CONE,'#f5d278',tx,h+1.36,z,.14,.48,.14);}
    for(const [fraction,top] of [[-1,h-.25],[-.58,h-.85],[.58,h-.85],[1,h-.25]]){
     const dz=reach*fraction,bottom=.32,dy=top-bottom;
     // Cylinder local Y axis follows the line from deck attachment to tower.
     details.add(CYL,'#e6ecee',tx,(top+bottom)*.5,z+dz*.5,.04,Math.hypot(dz,dy),.04,-Math.atan2(dz,dy),0,0);
    }
    details.add(CYL,'#2a5563',x+side*2.32,1.02,z+reach,.042,1.25,.042);
    details.add(BALL,'#fff4d2',x+side*2.32,1.68,z+reach,.13,.13,.13,0,0,0,null,true);
   }
   details.box('#204c59',x,h-.02,z,6.35,.30,.82);
   details.box('#f4efe2',x,h+.22,z,6.15,.22,.72);
   details.box('#d9a448',x,h+.38,z,6.45,.11,.88);
   details.add(PITCHED_ROOF,'#c97338',x,h+.68,z,1.35,.54,3.15,0,0,0);
   if(center){details.add(PITCHED_ROOF,'#e0a94c',x,h+1.08,z,.92,.42,2.10);details.add(CONE,'#f5d278',x,h+1.45,z,.15,.52,.15);}
  }
 }
 buildPhuketSeaBridge(details){
  // Bridge meets the small Phang Nga landfall; the main road continues to the west gate at x=0.
  const z=150,xStart=this.phangNgaShoreX(z)-1.4,xEnd=this.coast(z)+1.5,spanLen=xEnd-xStart,xMid=(xStart+xEnd)*.5;
  // 1. Main reinforced concrete box-girder deck, lower spine & side cornices
  details.box('#cad2ce',xMid,-.042,z,spanLen+.8,.11,4.68);
  details.box('#94a4a0',xMid,-.115,z,spanLen+.4,.075,3.65);
  // 2. Side cantilevered promenades, Chino-Portuguese cream balustrades & Andaman turquoise trim
  for(const side of [-1,1]){
   const wz=z+side*2.18,fz=z+side*2.38,rz=z+side*2.28;
   details.box('#eeeae0',xMid,.118,wz,spanLen+.6,.14,.38);
   details.box('#1f5d6e',xMid,.058,fz,spanLen+.6,.16,.075);
   details.box('#d8a84e',xMid,.145,fz,spanLen+.6,.035,.085);
   details.box('#f7f3e8',xMid,.365,rz,spanLen+.5,.048,.062);
   details.box('#d8a84e',xMid,.265,rz,spanLen+.5,.030,.045);
   for(let x=xStart+.8;x<=xEnd-.6;x+=2.4){
    details.box('#ebe5d5',x,.245,rz,.10,.25,.10);
   }
   // Ornamental Phuket Golden Swan / Andaman Pearl Bridge Lamps
   for(let x=xStart+4.2;x<=xEnd-4.2;x+=7.2){
    const lz=z+side*2.32;
    details.box('#d8cfc0',x,.26,lz,.22,.24,.22);
    details.add(CYL,'#2a5563',x,.98,lz,.042,1.25,.042);
    details.add(CYL,'#d9a74a',x,.52,lz,.058,.18,.058);
    details.box('#d9a74a',x,1.58,lz-side*.16,.06,.05,.36);
    details.add(BALL,'#fff4d2',x,1.56,lz-side*.30,.125,.105,.125,0,0,0,null,true);
   }
  }
  // 3. Grand Bridge Approach Plazas & Welcome Arch Pillars at both landfalls
  for(const [ax,dir] of [[xStart-.4,1],[xEnd+.4,-1]]){
   details.box('#9da8a3',ax,-.06,z,2.45,.28,6.20);
   details.box('#e8e2d4',ax-dir*.25,.12,z,2.05,.22,5.85);
   for(const side of [-1,1]){
    const pz=z+side*2.65;
    details.box('#f2ece0',ax,0.68,pz,.88,1.12,.88);
    details.box('#235361',ax,0.68,pz,.94,.92,.32);
    details.box('#d9a448',ax,1.28,pz,1.06,.16,1.06);
    details.add(PITCHED_ROOF,'#c9783b',ax,1.54,pz,1.36,.48,1.36,0,0,0);
    details.box('#e5ded0',ax+dir*1.15,.22,pz,.95,.18,.55);
    details.add(BALL,'#df5286',ax+dir*1.15,.40,pz,.34,.22,.28);
   }
  }
  // 4. Marine concrete pier bents, wave-splitter fenders, pile caps & foam rings across the strait
  for(let x=xStart+6.0;x<=xEnd-5.5;x+=7.2){
   details.box('#e6f4f1',x,-.248,z,2.15,.026,5.55);
   details.box('#8d9e9c',x,-.202,z,1.72,.14,5.05);
   details.box('#b2bebb',x,-.082,z,1.12,.12,4.45);
   for(const side of [-1,1]){
    details.add(CYL,'#c8d2ce',x,-.14,z+side*1.52,.34,.26,.34);
    details.add(CONE,'#98a8a6',x,-.17,z+side*2.55,.28,.22,.28);
   }
  }
  // 5. Three Signature Sarasin Bridge Chino-Portuguese Viewing Towers & Pedestrian Skybridge Pavilions
  for(const [idx,tx] of [[0,xStart+spanLen*.24],[1,xStart+spanLen*.50],[2,xStart+spanLen*.76]]){
   const isCenter=idx===1;
   const tw=isCenter?4.65:3.85,td=isCenter?7.60:6.95,th=isCenter?4.15:3.55;
   details.box('#e6f4f1',tx,-.246,z,tw+.45,.028,td+.45);
   details.box('#8e9f9d',tx,-.188,z,tw,.17,td);
   for(const side of [-1,1]){
    const tz=z+side*2.78;
    details.box('#e8e2d4',tx,.13,tz,tw-.55,.26,1.45);
    details.box('#d8a84e',tx,.28,tz+side*.62,tw-.65,.06,.08);
    details.box('#f4efe2',tx,th*.5+.12,tz,.92,th,.92);
    details.box('#215260',tx,th*.5+.12,tz,.98,th-.22,.34);
    details.box('#d9a448',tx,th+.22,tz,1.14,.18,1.14);
    details.add(PITCHED_ROOF,'#c97338',tx,th+.56,tz,1.52,.62,1.52,0,0,0);
    if(isCenter){
     details.add(PITCHED_ROOF,'#e0a94c',tx,th+.98,tz,1.02,.45,1.02,0,0,0);
     details.add(CONE,'#f5d278',tx,th+1.36,tz,.14,.48,.14);
    }
    for(const [dx,hOff] of [[-6.4,th-.25],[-3.2,th-.85],[3.2,th-.85],[6.4,th-.25]]){
     const len=Math.hypot(dx,hOff-.32),tilt=Math.atan2(dx,hOff-.32);
     details.add(CYL,'#e6ecee',tx+dx*.5,.32+(hOff-.32)*.5,z+side*2.28,.026,len,.026,0,0,-tilt);
    }
    if(isCenter){
     details.add(CYL,'#374a50',tx,-.02,z+side*3.45,.08,.36,.08);
     details.add(BALL,side<0?'#ff5a52':'#4be38a',tx,.20,z+side*3.45,.12,.12,.12,0,0,0,null,true);
    }
   }
   details.box('#204c59',tx,th-.02,z,.82,.30,6.35);
   details.box('#f4efe2',tx,th+.22,z,.72,.22,6.15);
   details.box('#d9a448',tx,th+.38,z,.88,.11,6.45);
   details.add(PITCHED_ROOF,'#c97338',tx,th+.68,z,1.35,.54,3.15,0,Math.PI/2,0);
   if(isCenter){
    details.add(PITCHED_ROOF,'#e0a94c',tx,th+1.08,z,.92,.42,2.10,0,Math.PI/2,0);
    details.add(CONE,'#f5d278',tx,th+1.45,z,.15,.52,.15);
   }
  }
 }
 decoratePhuketBeaches(details,beachContour){
  const umbrellaColors=['#e45c4e','#f2c14e','#38b2b2','#3d7cc9','#f4f0e4','#e67f3d'];
  const towelColors=['#f7f4ea','#7ad1e0','#f4b860','#ef8a82'];
  // 1. Beach Umbrella & Sun Lounger clusters following Phuket's sculpted sandy bays all around the island
  let uIdx=0;
  for(let i=0;i<beachContour.length;i+=3){
   const [bx,bz]=beachContour[i];
   if(this.northEntry?Math.abs(bx-195)<8&&bz<30:Math.abs(bz-150)<10||Math.abs(bx-150)<10)continue;
   // Favor West Andaman bays (Mai Khao, Bang Tao, Kamala, Patong, Karon, Kata) and Southeast Chalong/Panwa bays
   const isWest=bx<155;
   if(hash(i,71)<(isWest?.26:.58))continue;
   const cx=198,cz=150,dx=cx-bx,dz=cz-bz,len=Math.hypot(dx,dz)||1,ux=dx/len,uz=dz/len,px=-uz,pz=ux;
   const uCol=umbrellaColors[uIdx%umbrellaColors.length],tCol=towelColors[uIdx%towelColors.length];
   uIdx++;
   const ox=bx+ux*.45,oz=bz+uz*.45;
   details.add(CYL,'#8c6849',ox,.18,oz,.028,.56,.028);
   details.add(CONE,uCol,ox,.48,oz,.52,.22,.52,0,uIdx*.7,0);
   details.add(CONE,'#f8f5ec',ox,.52,oz,.24,.12,.24,0,uIdx*.7,0);
   const yaw=-Math.atan2(uz,ux);
   for(const side of [-.34,.34]){
    const lx=ox+ux*.12+px*side,lz=oz+uz*.12+pz*side;
    details.box('#b5895a',lx,-.05,lz,.58,.045,.24,yaw);
    details.box(tCol,lx,-.02,lz,.48,.032,.20,yaw);
   }
  }
  // 2. Iconic Phuket Beach Lifeguard Towers & Seaside Bamboo Salas along the West & South Bays
  for(const [idx,lz] of [[0,48],[1,88],[2,122],[3,178],[4,218],[5,254]]){
   const lx=this.coast(lz)+1.25;
   if(idx%2===0){
    for(const dx of [-.32,.32])for(const dz of [-.32,.32])details.add(CYL,'#d8cfc2',lx+dx,.28,lz+dz,.04,.75,.04);
    details.box('#f4f1e8',lx,.68,lz,.88,.10,.88);
    details.box('#df463b',lx,.98,lz,.72,.52,.72);
    details.box('#f4f1e8',lx,1.02,lz,.76,.22,.76);
    details.add(PITCHED_ROOF,'#df463b',lx,1.38,lz,1.02,.36,1.02,0,0,0);
    details.box('#f5c542',lx-.48,.35,lz,.08,.62,.22);
   }else{
    details.box('#c9b898',lx+.35,.04,lz,1.65,.12,1.65);
    for(const dx of [-.65,.65])for(const dz of [-.65,.65])details.add(CYL,'#7e583a',lx+.35+dx,.52,lz+dz,.055,.88,.055);
    details.add(PITCHED_ROOF,'#b6844c',lx+.35,1.12,lz,2.05,.52,2.05,0,0,0);
    details.add(PITCHED_ROOF,'#cfa063',lx+.35,1.42,lz,1.25,.36,1.25,0,0,0);
    details.box('#8d6443',lx+.35,.26,lz,.85,.28,.45);
   }
  }
  // 3. Traditional Thai Longtail Boats & White Andaman Yachts/Catamarans anchored in the bays
  const boatSpots=[
   [this.coast(42)-9.5,42,'longtail',.2],[this.coast(64)-13.5,64,'yacht',-.15],
   [this.coast(86)-8.8,86,'longtail',.35],[this.coast(112)-15.0,112,'yacht',.1],
   [this.coast(132)-8.2,132,'longtail',-.25],[this.coast(170)-9.0,170,'longtail',.18],
   [this.coast(192)-14.5,192,'yacht',-.2],[this.coast(214)-8.5,214,'longtail',.3],
   [this.coast(238)-16.0,238,'yacht',.08],[this.coast(262)-9.2,262,'longtail',-.18],
   [195,302,'yacht',.4],[208,306,'longtail',-.3],[258,288,'yacht',-.2],[308,185,'longtail',.5]
  ];
  for(const [bx,bz,kind,yaw] of boatSpots){
   if(kind==='longtail'){
    details.box('#dceee9',bx,-.248,bz,2.05,.02,0.68,yaw);
    details.box('#6e482b',bx,-.18,bz,1.65,.14,.42,yaw);
    details.box('#8c5d38',bx-.15,-.06,bz,.95,.22,.38,yaw);
    details.box('#2c6b78',bx-.15,.08,bz,.98,.05,.44,yaw);
    details.box('#e65345',bx+.78,-.06,bz,.22,.16,.14,yaw);
    details.box('#f4c84b',bx+.88,-.02,bz,.14,.12,.12,yaw);
    details.box('#b5c0c2',bx-.95,-.16,bz,.65,.03,.03,yaw);
   }else{
    details.box('#dceee9',bx,-.248,bz,2.85,.024,1.35,yaw);
    details.box('#f6f7f2',bx,-.16,bz,2.35,.18,.96,yaw);
    details.box('#25697c',bx,-.11,bz,2.38,.05,.98,yaw);
    details.box('#ffffff',bx-.12,.02,bz,1.35,.22,.74,yaw);
    details.box('#568e9e',bx+.22,.04,bz,.45,.16,.68,yaw);
    details.box('#f6f7f2',bx-.18,.18,bz,.95,.08,.62,yaw);
    details.add(CYL,'#d8dfe0',bx+.15,.72,bz,.028,1.15,.028);
   }
  }
  // 4. Kanchanaphisek Lighthouse at Promthep Cape (Southern tip of Phuket) & Chalong Pier Marina
  const px=136,pz=this.coastSouth(136)-2.2;
  details.box('#d8cfc0',px,.22,pz,3.2,.44,3.2);
  details.box('#eee8dc',px,.58,pz,2.4,.32,2.4);
  details.add(CYL,'#f7f5ee',px,2.15,pz,.62,2.85,.82);
  details.add(CYL,'#d8a448',px,3.68,pz,.78,.28,.78);
  details.add(CYL,'#6ab7c9',px,4.05,pz,.56,.52,.56);
  details.add(CONE,'#c97b3d',px,4.58,pz,.74,.62,.74);
  details.add(BALL,'#fff3bd',px,4.05,pz,.42,.38,.42);
 }
 groundShape(points,color,height){
  const shape=new THREE.Shape();points.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();
  const geo=new THREE.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);
  const material=color?.isMaterial?color:new THREE.MeshStandardMaterial({color,roughness:1});
  const mesh=new THREE.Mesh(geo,material);mesh.position.y=height;mesh.receiveShadow=true;
  // Stable top-down layer order even where mobile depth values coincide.
  const kind=material.userData?.landscapeKind;
  mesh.renderOrder=kind==='wetSand'?-3:kind==='sand'?-2:kind==='grass'?-1:0;
  this.scene.add(mesh);this.terrainGroup.push(mesh);return mesh;
 }
 terrain(city,northEntry=false){
  this.northEntry=!!northEntry;
  if(this.terrainGroup)for(const mesh of this.terrainGroup){
   this.scene.remove(mesh);mesh.traverse(o=>{
    if(o.geometry&&!SHARED_RENDER_GEOMETRIES.includes(o.geometry))o.geometry.dispose();
    if(o.material)for(const material of Array.isArray(o.material)?o.material:[o.material])material.dispose();
   });
  }
  this.landscapeNoiseMap??=landscapeNoise();this.landscapeClock??={value:0};this.landscapeDetailUniform??={value:1};
  if(!this.mapSheetMaskTexture){
   const pixels=new Uint8Array(12*12*4);
   const texture=new THREE.DataTexture(pixels,12,12,THREE.RGBAFormat);
   texture.wrapS=texture.wrapT=THREE.ClampToEdgeWrapping;
   texture.magFilter=texture.minFilter=THREE.NearestFilter;
   texture.generateMipmaps=false;texture.flipY=false;texture.needsUpdate=true;
   this.mapSheetMaskTexture=texture;this.mapSheetMaskUniform={value:texture};
  }
  this.terrainGroup=[];this.city=city;this.phuketLighthouseBeacon=null;
  const noise=this.landscapeNoiseMap,clock=this.landscapeClock;
  const grass=landscapeMaterial(city,'grass',noise,this.landscapeDetailUniform,this.mapSheetMaskUniform,this.northEntry);
  const water=new THREE.Mesh(new THREE.PlaneGeometry(3200,3200),landscapeWater(city,false,noise,clock,this.northEntry));
  water.rotation.x=-Math.PI/2;water.position.set(150,-.26,150);water.receiveShadow=true;water.renderOrder=1;
  this.scene.add(water);this.terrainGroup.push(water);
  const strip=(points,a,b,material,y)=>this.groundShape([...points.map(([x,z])=>[x+a,z]),...points.slice().reverse().map(([x,z])=>[x+b,z])],material,y);
  if(city==='phuket'){
   const sandMat=landscapeMaterial(city,'sand',noise,this.landscapeDetailUniform,this.mapSheetMaskUniform,this.northEntry),wetSandMat=landscapeMaterial(city,'wetSand',noise,this.landscapeDetailUniform,this.mapSheetMaskUniform,this.northEntry);
   const islandFn=(x,z)=>this.islandOutward(x,z);
   this.groundShape(this.contourPolygon(198,150,2.2,islandFn,420,260),wetSandMat,-.12);
   this.groundShape(this.contourPolygon(198,150,1.05,islandFn,420,260),sandMat,-.105);
   this.groundShape(this.contourPolygon(198,150,-1.6,islandFn,420,260),grass,0);
   // The west gate stays x=0. Only the scenery extends 12 units past it;
   // two coastlines close the landform naturally without a straight cut edge.
   if(this.northEntry){
    const xs=Array.from({length:65},(_,i)=>163+i),factor=x=>Math.max(0,1-((x-195)/32)**2);
    const land=offset=>[...xs.map(x=>[x,-16+18*factor(x)**1.25+offset*factor(x)]),...xs.slice().reverse().map(x=>[x,-16-24*factor(x)**.72-offset*factor(x)])];
    this.groundShape(land(2.2),wetSandMat,-.12);
    this.groundShape(land(1.05),sandMat,-.105);
    this.groundShape(land(-1.6),grass,0);
   }else{
   const phangNgaCoast=[];
   for(let z=120;z<=180;z+=1)phangNgaCoast.push([this.phangNgaShoreX(z),z]);
   const phangNgaLand=(offset)=>[
    ...phangNgaCoast.map(([x,z])=>[x+offset*Math.max(0,1-((z-150)/30)**2),z]),
    ...phangNgaCoast.slice().reverse().map(([,z])=>[this.phangNgaWestX(z)-offset*Math.max(0,1-((z-150)/30)**2),z])
   ];
   this.groundShape(phangNgaLand(2.2),wetSandMat,-.12);
   this.groundShape(phangNgaLand(1.05),sandMat,-.105);
   this.groundShape(phangNgaLand(-1.6),grass,0);
   }
   // Scenic Satellite Islands off Phuket (Koh He off Chalong Bay, Koh Maprao off East Coast & Koh Pu off Kata Beach)
   const kohHeFn=(x,z)=>Math.hypot((x-214)*.9,(z-326)*1.15)-16.5+1.8*Math.sin(x*.25+z*.2);
   this.groundShape(this.contourPolygon(214,326,2.2,kohHeFn,90,34),wetSandMat,-.12);
   this.groundShape(this.contourPolygon(214,326,1.05,kohHeFn,90,34),sandMat,-.105);
   this.groundShape(this.contourPolygon(214,326,-1.6,kohHeFn,90,34),grass,0);
   const kohMapraoFn=(x,z)=>Math.hypot((x-322)*1.05,(z-202)*.95)-15+1.5*Math.cos(z*.25-x*.2);
   this.groundShape(this.contourPolygon(322,202,2.2,kohMapraoFn,90,34),wetSandMat,-.12);
   this.groundShape(this.contourPolygon(322,202,1.05,kohMapraoFn,90,34),sandMat,-.105);
   this.groundShape(this.contourPolygon(322,202,-1.6,kohMapraoFn,90,34),grass,0);
   const kohPuFn=(x,z)=>Math.hypot((x-58)*1.1,(z-225)*.9)-9.5+1.2*Math.sin(x*.3-z*.25);
   this.groundShape(this.contourPolygon(58,225,2.2,kohPuFn,80,24),wetSandMat,-.12);
   this.groundShape(this.contourPolygon(58,225,1.05,kohPuFn,80,24),sandMat,-.105);
   this.groundShape(this.contourPolygon(58,225,-1.6,kohPuFn,80,24),grass,0);
  }else{
   this.groundShape([[-1100,-1100],[-1100,1400],[1400,1400],[1400,-1100]],grass,0);
   if(city==='bangkok'){
    const river=[];for(let z=-600;z<=900;z+=1.2)river.push([125+Math.sin(z*.047)*5,z]);
    strip(river,-4,4,landscapeWater(city,true,noise,clock),.015);
    strip(river,-4,-3.65,landscapeMaterial(city,'wetSand',noise),.017);
    strip(river,3.65,4,landscapeMaterial(city,'wetSand',noise),.017);
   }
  }
  const details=new Batch();
  if(city==='chiangmai'){
   const geometry=new THREE.PlaneGeometry(49,53,72,78);geometry.rotateX(-Math.PI/2);geometry.translate(111,0,120);
   const positions=geometry.attributes.position,colors=[],shade=new THREE.Color();
   for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),z=positions.getZ(i),height=mountainHeight(x,z);
    positions.setY(i,height+.003);
    const slope=Math.hypot(mountainHeight(x+.25,z)-mountainHeight(x-.25,z),mountainHeight(x,z+.25)-mountainHeight(x,z-.25))/.5;
    const rock=smooth((slope-.64)/1.25)*smooth((height-2.3)/3.3);
    shade.set('#63754c').lerp(new THREE.Color('#415b3d'),smooth(height/8)*.8);
    shade.lerp(new THREE.Color('#8c8c75'),rock*.82);
    shade.multiplyScalar(.89+hash(x,z)*.19);colors.push(shade.r,shade.g,shade.b);
   }
   const triangles=[],indices=geometry.index.array;
   for(let i=0;i<indices.length;i+=3){const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(Math.max(positions.getY(a),positions.getY(b),positions.getY(c))>.035)triangles.push(a,b,c);
   }
   geometry.setIndex(triangles);geometry.computeVertexNormals();geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
   const material=landscapeMaterial(city,'rock',noise);material.vertexColors=true;
   const mountains=new THREE.Mesh(geometry,material);mountains.castShadow=true;mountains.receiveShadow=true;mountains.userData.landscapeKind='mountains';
   this.scene.add(mountains);this.terrainGroup.push(mountains);
   // Small forest stands follow the hillside elevation; use instancing and
   // existing tree geometry, not hundreds of separate draw calls.
   for(let n=0;n<155;n++){
    const x=92+hash(n,13)*40,z=98+hash(n,53)*44,h=mountainHeight(x,z);
    if(h<.8||h>8.2||hash(n,71)<.23)continue;
    const start=new Map([...details.data].map(([key,v])=>[key,v.items.length]));
    this.tree(details,x,z,.45+hash(n,91)*.5,n%4?'pine':'shade');
    for(const [key,record] of details.data)for(let i=start.get(key)||0;i<record.items.length;i++)record.items[i].y+=h;
   }
  }
  // Distant northern/western ridges frame Chiang Mai's horizon, not the
  // city blocks. This scenery is render-only and built once per city load.
  if(city==='chiangmai'){
   for(const edge of ['north','west']){
    const north=edge==='north';
    const ridge=new THREE.PlaneGeometry(north?410:69,north?70:390,north?68:12,north?12:66);
    ridge.rotateX(-Math.PI/2);ridge.translate(north?150:-47,0,north?350:150);
    const positions=ridge.attributes.position,colors=[],shade=new THREE.Color();
    for(let k=0;k<positions.count;k++){
     const x=positions.getX(k),z=positions.getZ(k),across=north?z:x,along=north?x:z;
     const fade=north?smooth((across-312)/19)*(1-smooth((across-383)/12)):
      smooth((-across-8)/20)*(1-smooth((-across-77)/8));
     const ends=smooth((along+55)/35)*(1-smooth((along-352)/38));
     const profile=10.5+4.5*Math.sin(along*.042+2.4)+2.8*Math.sin(along*.105-.7)+2*Math.sin(along*.19);
     const height=Math.max(0,profile)*fade*ends;
     positions.setY(k,height+.002);
     shade.set('#314737').lerp(new THREE.Color('#879184'),smooth((height-5)/12)*.62);
     shade.multiplyScalar(.91+hash(along,across)*.17);
     colors.push(shade.r,shade.g,shade.b);
    }
    ridge.computeVertexNormals();ridge.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const material=landscapeMaterial(city,'rock',noise);material.vertexColors=true;
    const mesh=new THREE.Mesh(ridge,material);mesh.receiveShadow=true;
    mesh.userData.landscapeKind='distant-ridge';
    this.scene.add(mesh);this.terrainGroup.push(mesh);
   }
  }
  if(city==='phuket'){
   if(this.northEntry){
    // The short north strait separates mainland Phang Nga from Phuket.
    this.buildNorthPhuketBridge(details);
    const signBatch=new Batch(),first=this.terrainGroup.length;
    this.addPhangNgaWelcomeSign(signBatch);
    for(const face of this.terrainGroup.slice(first)){const x=face.position.x,z=face.position.z;face.position.x=345-z;face.position.z=x;face.rotation.y-=Math.PI/2;}
    const sign=signBatch.build();sign.rotation.y=-Math.PI/2;sign.position.x=345;this.scene.add(sign);this.terrainGroup.push(sign);
   }else{
    this.buildPhuketSeaBridge(details);
    this.addPhangNgaWelcomeSign(details);
   }
   const beachContour=this.contourPolygon(198,150,.3,((x,z)=>this.islandOutward(x,z)),300,260);
   this.decoratePhuketBeaches(details,beachContour);
   // Lighthouse beam appears only after dark; it does not affect pathfinding or collisions.
   const lighthouseZ=this.coastSouth(136)-2.2;
   const beacon=new THREE.Mesh(BALL,new THREE.MeshBasicMaterial({
    color:'#fff4bc',transparent:true,opacity:0,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false
   }));
   beacon.scale.set(.53,.46,.53);beacon.position.set(136,4.05,lighthouseZ);
   beacon.visible=false;this.phuketLighthouseBeacon=beacon;
   this.scene.add(beacon);this.terrainGroup.push(beacon);
   for(let n=0;n<180;n++){
    const idx=Math.floor(hash(n,9)*beachContour.length),pt=beachContour[idx];
    const jitter=(hash(n,21)-.5)*1.6,ang=idx/beachContour.length*TAU;
    const x=pt[0]+Math.cos(ang)*jitter,z=pt[1]+Math.sin(ang)*jitter;
    if(Math.abs(z-150)<5||Math.abs(x-150)<5)continue;
    const size=.08+hash(n,37)*.27;
    details.add(LEAF,['#9b9984','#c2b79a','#aaa98c'][n%3],x,-.07,z,size,size*.36,size*.71,0,n,0);
   }
   // Small offshore rock groups & limestone islets around Phuket's bays and headlands
   for(let n=0;n<32;n++){
    const idx=Math.floor(hash(n,28)*beachContour.length),pt=beachContour[idx];
    const ang=idx/beachContour.length*TAU,off=8+hash(n,72)*19;
    const x=pt[0]+Math.cos(ang)*off,z=pt[1]+Math.sin(ang)*off;
    if(this.northEntry?Math.abs(x-195)<36&&z<28:Math.abs(z-150)<16&&x<135||x>=0&&x<this.phangNgaShoreX(z)+6&&Math.abs(z-150)<31)continue;
    const radius=.75+hash(n,33)*1.45;
    for(let l=0;l<3;l++){
     const a=l*2.39996+hash(n,9)*TAU,dist=l===0?0:radius*(.35+.2*hash(l,n));
     const px=x+Math.cos(a)*dist,pz=z+Math.sin(a)*dist,s=.48+hash(n+l,41)*.75;
     details.add(LEAF,['#798e83','#9a9b87','#647e73'][l],px,-.11+s*.31,pz,
      radius*s,.42*s,radius*s,0,a,0,null,false,'stone');
    }
   }
   // Coconut palms & tropical trees on satellite islands and the Phang Nga checkpoint.
   for(let n=0;n<28;n++){
    const a=hash(n,11)*TAU,r=hash(n,29)*10.5;
    this.tree(details,214+Math.cos(a)*r,326+Math.sin(a)*r*.8,.72+hash(n,51)*.4,n%3?'palm':'rain','far',n%4);
    this.tree(details,322+Math.cos(a)*r*.85,202+Math.sin(a)*r,.72+hash(n,67)*.4,n%3?'palm':'shade','far',n%4);
    if(n<14)this.tree(details,58+Math.cos(a)*r*.52,225+Math.sin(a)*r*.58,.68+hash(n,73)*.35,n%2?'palm':'rain','far',n%4);
   }
   // Keep a few trees on the returned land; none blocks the west access road (z=150).
   for(let n=0;n<12;n++){
    if(this.northEntry){const x=195+(n<6?-1:1)*(7+hash(n,43)*12),z=-13-hash(n,17)*10;this.tree(details,x,z,.72+hash(n,61)*.32,n%3?'palm':'rain','far',n%4);continue;}
    const z=n<6?130+hash(n,43)*11:159+hash(n,43)*11;
    const coast=this.phangNgaShoreX(z),x=2+hash(n,17)*Math.max(0,coast-5);
    if(x>=coast-1.7)continue;
    this.tree(details,x,z,.72+hash(n,61)*.32,n%3?'palm':'rain','far',n%4);
   }
  }
  const group=details.build();this.scene.add(group);this.terrainGroup.push(group);this.treeKey='';
 }


 // Thai streetscape is scenery only: shared primitive geometries, instanced by Batch.
 // No collision, traffic node, citizen schedule, upkeep or building footprint is created.
 // Forty standalone low-poly props share the game's existing instanced geometry.
 // Never create colliders, citizens, pathfinding nodes or individual draw calls.
 extraDecoration(batch,x,z,kind,rotation=0,detail='near'){
  if(!EXTRA_DECORATION_KEYS.has(kind))return false;
  const scale=kind.startsWith('street_')?.5:kind.startsWith('nature_')?.72:.35;
  const a=(rotation||0)*Math.PI/2,c=Math.cos(a),s=Math.sin(a),p=(u,v)=>[x+(u*c+v*s)*scale,z+(-u*s+v*c)*scale];
  const box=(color,u,y,v,w,h,d,ry=0)=>{const q=p(u,v);batch.add(BOX,color,q[0],y*scale,q[1],w*scale,h*scale,d*scale,0,a+ry,0);};
  const cyl=(color,u,y,v,rad,h)=>{const q=p(u,v);batch.add(CYL,color,q[0],y*scale,q[1],rad*scale,h*scale,rad*scale);};
  const ball=(color,u,y,v,rad)=>{const q=p(u,v);batch.add(BALL,color,q[0],y*scale,q[1],rad*scale,rad*scale,rad*scale);};
  const cone=(color,u,y,v,rad,h)=>{const q=p(u,v);batch.add(CONE,color,q[0],y*scale,q[1],rad*scale,h*scale,rad*scale,0,a,0);};
  const leaf=(color,u,y,v,w,h,d,ang=0)=>{const q=p(u,v);batch.add(LEAF,color,q[0],y*scale,q[1],w*scale,h*scale,d*scale,0,a+ang,0);};
  const roof=(color,u,v,w,d,base,rise)=>{const q=p(u,v);batch.add(PITCHED_ROOF,color,q[0],base*scale,q[1],w*scale,rise*scale,d*scale,0,a,0);};
  const gold='#d2a456',cream='#e9dcc0',iron='#56636a',wood='#966b48',green='#598d60';
  const near=detail!=='far';
  switch(kind){
   case 'thai_canvas_awning':
    for(const u of[-1.2,1.2])for(const v of[-.60,.60])cyl(iron,u,1.12,v,.05,2.23);
    roof('#df5446',0,0,2.7,1.65,2.24,.48);
    for(let i=0;i<7;i++)box(i%2?'#f2dbb4':'#ca5146',(i-3)*.37,2.20,.82,.31,.15,.07);
    if(near)for(const u of[-1.2,1.2])ball('#e6cf99',u,2.48,.4,.07);
    break;
   case 'thai_cold_display':
    box('#dedfcf',0,.96,0,1.24,1.93,.81);box('#42657c',0,1.08,.44,1.07,1.38,.07);
    for(const h of[.64,1.02,1.40])box('#d6e9d5',0,h,.49,.90,.045,.04);
    if(near)for(let i=0;i<9;i++)box(['#dcb76a','#7da7a7','#da7c66'][i%3],(i%3-1)*.27,.75+Math.floor(i/3)*.32,.53,.15,.21,.07);
    box('#eeeeef',0,.20,.43,1.10,.28,.10);break;
   case 'thai_icebox':
    box('#6d9eb6',0,.55,0,1.5,1.06,1.05);box('#e1e7e6',0,1.13,0,1.60,.18,1.11);
    for(const u of[-.79,.79])box('#3a6371',u,.68,0,.07,.43,.19);
    if(near){box('#f4f5eb',0,.62,.56,.88,.33,.05);box('#77afc5',0,.67,.60,.55,.13,.03);}
    break;
   case 'thai_vegetable_baskets':
    for(const u of[-.65,0,.65]){
     cyl(wood,u,.28,0,.31,.48);cyl('#c8ad7f',u,.50,0,.33,.06);
     for(const v of[-.13,.15])ball(['#77a965','#d3ab53','#dc7865'][Math.round((u+.65)/.65)],u,.69,v,.19);
    }break;
   case 'thai_drink_crates':
    for(const [u,v,y] of[[-.46,-.22,.31],[.47,-.22,.31],[0,.36,.31],[.06,-.21,.80]]){
     box('#bd594b',u,y,v,.80,.52,.61);
     if(near)for(const j of[-.22,0,.22])cyl('#88a6a0',u+j,y+.31,v,.065,.17);
     box('#e9c686',u,y+.12,v+.32,.50,.13,.03);
    }break;
   case 'thai_motorbike':
    for(const u of[-.77,.81]){ball('#2a333a',u,.30,0,.30);ball('#d9d6c7',u,.30,.02,.16);}
    box('#bf5546',0,.59,0,1.30,.25,.42);box('#343c40',-.14,.78,0,.75,.18,.43);
    box(iron,.54,1.05,0,.12,.59,.08);box(iron,.72,1.35,0,.58,.07,.06);
    box('#f7e7b4',1.03,.93,0,.11,.20,.30);break;
   case 'thai_metal_table':
    box('#c6c8bb',0,.87,0,1.56,.15,.85);
    for(const u of[-.66,.66])for(const v of[-.31,.31])cyl(iron,u,.42,v,.037,.78);
    if(near){for(const u of[-.25,.25])cyl('#f2e0c0',u,1.02,.09,.17,.07);cyl('#e0bb63',0,1.04,-.16,.12,.12);}
    break;
   case 'thai_plastic_chair':
    box('#609c86',0,.55,0,.83,.15,.75);box('#5c9988',0,1.01,-.33,.85,.80,.12);
    for(const u of[-.33,.33])for(const v of[-.29,.29])box('#4d836f',u,.26,v,.09,.46,.09);
    if(near)for(const u of[-.39,.39])box('#76ad91',u,.77,-.02,.08,.15,.54);
    break;
   case 'industrial_forklift':
    box('#dfaf4a',0,.53,0,1.83,.81,1.18);
    for(const u of[-.76,.76])for(const v of[-.49,.49])ball('#313b40',u,.29,v,.25);
    box('#434c4c',-.35,1.05,0,1.06,.11,1.25);
    for(const u of[-.78,.10])for(const v of[-.48,.48])box(iron,u,1.31,v,.07,.67,.07);
    for(const u of[1.05,1.29])box('#5d6669',u,.39,0,.10,.75,.12);
    for(const v of[-.36,.36])box('#5f6569',1.42,.16,v,.95,.13,.12);
    break;
   case 'industrial_cone':
    cone('#dc7047',0,.51,0,.35,.93);box('#4d5455',0,.08,0,.71,.16,.71);
    for(const h of[.40,.73])cyl('#f4e4c3',0,h,0,.21-(h-.4)*.13,.08);
    break;
   case 'industrial_barrier':
    box('#e2ddc9',0,.62,0,2.16,.95,.37);
    for(const u of[-.73,0,.73])box('#dd7f4b',u,.65,.20,.36,.30,.04);
    box('#969b9b',0,.18,0,2.36,.20,.62);
    break;
   case 'industrial_zone_sign':
    for(const u of[-.91,.91])box(iron,u,1.1,0,.10,2.20,.10);
    box('#4f7888',0,1.86,.03,2.35,.72,.14);
    box('#e6d7b4',0,1.70,.12,1.83,.09,.05);
    if(near)for(const u of[-.60,0,.60])box('#f1eee1',u,1.98,.12,.39,.11,.04);
    break;
   case 'industrial_floodlight':
    cyl(iron,0,1.32,0,.08,2.55);box(iron,0,2.58,0,1.2,.11,.10);
    for(const u of[-.45,0,.45]){box('#f4e4bd',u,2.44,.12,.31,.30,.06);box('#626e73',u,2.44,.20,.35,.07,.08);}
    cyl('#b9b2a3',0,.08,0,.29,.16);break;
   case 'industrial_wrapped_pallet':
    box(wood,0,.10,0,1.6,.17,1.17);box('#a9a8a2',0,.67,0,1.34,.96,.91);
    for(const u of[-.40,.40])box('#dbd4c5',u,.69,.46,.09,.87,.04);
    if(near)for(const y of[.41,.78,1.10])box('#e4e5dd',0,y,.49,1.20,.06,.025);
    break;
   case 'industrial_crates':
    for(const [u,y,v] of[[-.60,.39,-.22],[.57,.39,-.22],[0,1.06,.24]]){
     box('#b9935e',u,y,v,1.02,.72,.86);
     if(near){for(const q of[-.29,.29])box('#e0bb83',u+q,y,v+.45,.08,.63,.03);}
     box('#6f614d',u,y+.20,v+.46,.78,.07,.035);
    }break;
   case 'industrial_generator':
    box('#566e74',0,.74,0,1.90,1.23,1.19);
    box('#b7b8a6',0,1.42,0,2.03,.12,1.30);
    for(const u of[-.78,.78])for(const v of[-.47,.47])box(iron,u,.15,v,.16,.27,.16);
    for(let i=0;i<5;i++)box('#283f48',(i-2)*.29,.80,.62,.15,.49,.045);
    cyl('#787f79',.63,1.57,-.21,.15,.26);break;
   case 'temple_incense':
    cyl('#a77b51',0,.30,0,.63,.50);cyl(gold,0,.57,0,.67,.08);
    for(const u of[-.24,0,.24]){cyl('#b95e4c',u,.94,.04,.027,.73);ball('#ecc582',u,1.34,.04,.04);}
    if(near)for(const v of[-.28,.28])box(gold,0,.24,v,.81,.07,.10);
    break;
   case 'temple_candles':
    box(gold,0,.12,0,1.53,.24,.62);
    for(const u of[-.55,0,.55]){cyl('#faf1dc',u,.62,0,.12,.78);cone('#efbc58',u,1.16,0,.11,.21);}
    for(const u of[-.55,0,.55])cyl('#d9b374',u,.21,0,.19,.11);break;
   case 'temple_donation_box':
    box('#9d7351',0,.80,0,1.0,1.43,.74);
    box('#e4c478',0,1.53,0,1.08,.15,.85);
    box('#544338',0,1.62,0,.45,.04,.14);
    box('#efdeaf',0,.97,.39,.81,.43,.04);
    if(near)for(const u of[-.21,.21])ball('#dbb975',u,1.09,.43,.08);
    break;
   case 'temple_hanging_bell':
    for(const u of[-.76,.76])box('#d5ae69',u,1.32,0,.14,2.63,.19);
    roof('#aa5341',0,0,1.96,1.10,2.69,.51);
    cyl('#97784e',0,1.80,0,.075,.60);cone('#bd9254',0,1.37,0,.47,.70);
    ball(gold,0,.96,0,.17);break;
   case 'temple_wall':
    box('#ede1c6',0,.86,0,3.22,1.50,.39);
    box('#b4604e',0,1.70,0,3.42,.24,.56);
    for(const u of[-1.30,-.65,0,.65,1.30]){box(gold,u,1.87,0,.18,.24,.29);}
    if(near)for(const u of[-1.24,-.41,.41,1.24])box('#d7bc8c',u,.75,.22,.11,.92,.05);
    break;
   case 'temple_lantern':
    for(const u of[-.56,.56]){cyl(gold,u,1.14,0,.065,2.18);
     box('#e3c183',u,2.12,0,.64,.14,.64);
     box('#e5b66f',u,1.72,0,.42,.62,.43);
     box('#f9e6bb',u,1.70,.23,.35,.47,.04);
     cone('#b35349',u,2.26,0,.39,.33);
    }break;
   case 'temple_naga':{
    for(let i=0;i<8;i++){
     const u=(i-3.5)*.35,y=.33+Math.sin(i*.53)*.15,v=Math.sin(i*.37)*.20;
     ball(i%2?'#5f9b70':'#dbb96d',u,y,v,.25);
     if(near&&i%2===0)cone(gold,u,y+.32,v,.09,.31);
    }
    ball('#72a17b',1.45,.81,.10,.40);
    for(const v of[-.19,.19])ball('#e7d495',1.64,.95,v,.09);
    cone(gold,1.31,1.36,.06,.20,.66);break;
   }
   case 'temple_shrine':
    box('#cfc2a6',0,.15,0,2.0,.30,1.58);
    for(const u of[-.79,.79])for(const v of[-.59,.59])cyl('#e5cc9d',u,1.18,v,.09,2.13);
    box('#b58452',0,.61,0,1.28,.20,.85);
    roof('#ad4a3b',0,0,2.48,1.91,2.26,.67);
    if(near)for(const u of[-.56,0,.56])cone(gold,u,2.81,.04,.10,.27);
    break;
   case 'street_bus_stop':
    for(const u of[-1.18,1.18])for(const v of[-.41,.41])cyl('#647a82',u,1.11,v,.06,2.20);
    roof('#3d7080',0,0,2.72,1.20,2.24,.32);
    box('#b8d3d0',0,1.27,-.47,2.44,1.23,.055);
    box('#9c7252',0,.44,.36,1.50,.12,.46);
    for(const u of[-.63,.63])box(iron,u,.22,.36,.07,.45,.08);
    break;
   case 'street_bench':
    box('#9a714f',0,.55,0,1.80,.14,.64);
    box('#987452',0,.99,-.30,1.80,.71,.10);
    for(const u of[-.77,.77])for(const v of[-.23,.23])box(iron,u,.29,v,.09,.50,.10);
    if(near)for(const y of[.72,.93,1.11])box('#be8b57',0,y,-.24,1.68,.07,.06);
    break;
   case 'street_soi_sign':
    cyl(iron,0,.98,0,.065,1.95);
    box('#4c7e65',.54,1.77,0,1.45,.33,.10);
    box('#e8e6d8',.54,1.76,.075,1.17,.08,.022);
    for(const u of[.25,.52,.79])box('#f3e6bc',u,1.82,.083,.10,.09,.016);
    break;
   case 'street_median_planter':
    box('#c1b6a1',0,.18,0,2.36,.36,.82);box('#756a54',0,.37,0,2.20,.08,.66);
    for(const u of[-.77,0,.77]){ball('#5d9760',u,.68,0,.37);if(near)ball('#e1a5a7',u,.90,.10,.13);}
    break;
   case 'street_bollard_strip':
    for(let i=0;i<6;i++){
     const u=(i-2.5)*.39;cyl('#58626a',u,.43,0,.085,.81);
     cyl('#e4c672',u,.68,0,.096,.12);
     if(near)ball('#6e7575',u,.86,0,.087);
    }break;
   case 'street_vine_arch':
    for(const u of[-.75,.75])box('#a59677',u,1.0,0,.13,1.95,.17);
    roof('#77956b',0,0,1.92,.62,2.00,.40);
    for(let i=0;i<8;i++){
     const u=(i%4-1.5)*.45,v=i<4?-.26:.26;
     ball('#558a5e',u,2.14,v,.22);
     if(near&&i%2===0)ball('#d99eaf',u,2.33,v,.07);
    }break;
   case 'street_folding_barrier':
    for(const u of[-.98,.98])box('#5e6d75',u,.73,0,.09,1.46,.11);
    for(const h of[.43,1.10])box('#f6e4b4',0,h,0,2.08,.22,.12);
    for(let i=0;i<5;i++)box('#dc7556',(i-2)*.40,.79,.08,.22,.60,.025);
    break;
   case 'street_lightbox':
    for(const u of[-.65,.65])box(iron,u,.78,0,.12,1.56,.13);
    box('#45555e',0,1.57,0,1.70,1.13,.24);
    box('#f2dcae',0,1.59,.14,1.49,.92,.045);
    for(let i=0;i<4;i++)box(['#d65f5a','#6d9e96','#e7b875','#879db7'][i],(i-1.5)*.31,1.61,.17,.24,.56,.017);
    break;
   case 'nature_bush_pine':
    cyl('#806447',0,.33,0,.14,.66);
    for(const h of[.69,1.03,1.37])cone(h>1?'#52885d':'#5a9564',0,h,0,.66-(h-.69)*.22,.78);
    ball('#7fae75',0,.38,0,.23);break;
   case 'nature_bush_banyan':
    cyl('#927157',0,.42,0,.20,.83);
    for(const [u,v,h,sz] of[[-.45,-.1,1.04,.49],[.42,.05,1.09,.51],[0,.34,1.23,.55]]){
     ball('#5d9665',u,h,v,sz);if(near)ball('#86b283',u+.12,h+.10,v+.14,sz*.45);
    }break;
   case 'nature_thai_flower':
    for(let i=0;i<7;i++){
     const a=i*Math.PI*2/7,u=Math.cos(a)*.43,v=Math.sin(a)*.43;
     cyl('#5c9055',u,.29,v,.04,.53);
     ball(i%3===0?'#e1a4b4':i%3===1?'#e7c979':'#ba9ad0',u,.62,v,.20);
    }
    ball('#568a5b',0,.32,0,.40);break;
   case 'nature_lotus_bowl':
    cyl('#c9ad88',0,.21,0,.71,.41);cyl('#75adbd',0,.43,0,.64,.035);
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5,u=Math.cos(a)*.43,v=Math.sin(a)*.43;
     leaf('#69a07c',u,.46,v,.24,.05,.18,a);
     if(i%2===0)ball('#e8acc1',u,.59,v,.13);
    }break;
   case 'nature_square_fountain':
    box('#c4c1b3',0,.19,0,1.75,.37,1.75);box('#7bb2c3',0,.40,0,1.49,.05,1.49);
    cyl('#b5a995',0,.75,0,.16,.77);cyl('#b8c7d1',0,1.23,0,.42,.065);
    if(near)for(const u of[-.44,.44])ball('#a4e0df',u,1.00,0,.14);
    break;
   case 'nature_zen_rocks':
    box('#d4c6a5',0,.07,0,1.79,.14,1.39);
    for(const [u,v,y,sz] of[[-.50,-.2,.35,.34],[.34,.30,.40,.39],[.11,-.35,.23,.21]]){
     leaf('#969d98',u,y,v,sz,sz*.86,sz*.91);
    }
    if(near)for(const v of[-.55,.55])box('#aa9c82',0,.16,v,1.53,.025,.045);
    break;
   case 'nature_park_cluster':
    box('#78a676',0,.06,0,2.33,.12,1.89);
    for(const [u,v,r] of[[-.62,-.40,.40],[.58,-.41,.48],[.05,.38,.38]]){
     ball('#5b9960',u,.40,v,r);if(near)ball('#e4b0bb',u+.08,.65,v,.12);
    }
    for(const u of[-.80,.80])box('#b8a482',u,.12,.55,.31,.07,.33);
    break;
   case 'nature_short_hedge':
    box('#9b8368',0,.13,0,2.08,.25,.53);
    for(let i=0;i<6;i++)ball(i%2?'#649e67':'#7cac71',(i-2.5)*.34,.42,0,.32);
    if(near)for(let i=0;i<4;i++)ball('#e6b8c2',(i-1.5)*.49,.69,.17,.08);
    break;
  }
  return true;
 }

 thaiDecoration(batch,x,z,kind,rotation=0,detail='near'){
  if(!/^(thai_|industrial_|temple_|landmark_)/.test(kind))return false;
  // All 24 Thai decorations are 35% of authored size (30% smaller than the prior 50%),
  // grounded at the same point; saved positions, collisions and simulation are untouched.
  const scale=kind==='landmark_parliament'?0.78:0.35,angle=(rotation||0)*Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
  const point=(u,v)=>[x+scale*(u*c+v*s),z+scale*(-u*s+v*c)];
  const box=(col,u,y,v,w,h,d,ry=0,rx=0,rz=0)=>{
   const p=point(u,v);batch.add(BOX,col,p[0],y*scale,p[1],w*scale,h*scale,d*scale,rx,angle+ry,rz);
  };
  const cyl=(col,u,y,v,rad,h)=>{const p=point(u,v);batch.add(CYL,col,p[0],y*scale,p[1],rad*scale,h*scale,rad*scale);};
  const ball=(col,u,y,v,rad)=>{const p=point(u,v);batch.add(BALL,col,p[0],y*scale,p[1],rad*scale,rad*scale,rad*scale);};
  const cone=(col,u,y,v,rad,h)=>{const p=point(u,v);batch.add(CONE,col,p[0],y*scale,p[1],rad*scale,h*scale,rad*scale,0,angle,0);};
  const roof=(col,u,v,w,d,base,rise)=>{
   const p=point(u,v);batch.add(PITCHED_ROOF,col,p[0],base*scale,p[1],w*scale,rise*scale,d*scale,0,angle,0);
  };
  const thaiRoof=(u,v,w,d,base,rise,col='#aa363b')=>{
   // Thai gable roof: uncluttered pitched tiles, thin EAVE trim and raised finials.
   // Former broad wooden-looking roof slabs / cross-beams are intentionally removed.
   roof(col,u,v,w,d,base,rise);
   // Follow the long eaves, not across the roof surface.
   for(const side of[-1,1]){
    box('#d5af63',u,base+.045,v+side*(d/2-.045),w+.12,.055,.10);
    for(const end of[-1,1]){
     const ux=u+end*(w/2-.09),vz=v+side*(d/2-.08);
     cone('#eed38b',ux,base+.17,vz,.055,.31);
    }
   }
   // Narrow crest and curved gable finials: no exposed transverse timbers.
   box('#e9bb65',u,base+rise+.035,v,w+.10,.045,.07);
   for(const end of[-1,1]){
    const ux=u+end*(w/2+.015);
    cone('#dbb86c',ux,base+rise+.22,v,.075,.38);
    ball('#f5dea2',ux,base+rise+.42,v,.052);
    // Small gold "bai raka" accents near each gable end.
    for(const side of[-1,1])cone('#dbb86c',ux,base+.21,v+side*d*.30,.046,.22);
   }
  };
  const window=(u,y,v,w=.45,h=.55)=>{box('#365c70',u,y,v,w,h,.035);box('#d0ddd8',u,y,v+.026,w,.045,.018);};
  const column=(u,v,h,col='#f4e6ca')=>{cyl(col,u,h/2,v,.095,h);box('#d4b46a',u,h-.05,v,.3,.11,.3);};
  const palmFruit=(u,y,v,col)=>{ball(col,u,y,v,.18);ball('#ffe39b',u+.11,y+.05,v+.04,.06);};
  const signs=(u,y,v,w,col='#be453d')=>{
   box('#f5e6c3',u,y,v,w,.48,.12);
   box(col,u,y+.19,v+.065,w-.10,.08,.012);
   for(let i=0;i<5;i++)box(i%2?'#c65c45':'#5d8c68',u+(i-2)*w*.15,y-.05,v+.067,w*.10,.065,.012);
  };
  switch(kind){
   case 'thai_grocery':{
    box('#e6d2ae',0,.68,0,2.85,1.32,2.05);roof('#7c4941',0,0,3.18,2.28,1.34,.62);
    box('#d86155',0,1.45,1.12,2.5,.50,.14);signs(0,1.54,1.23,2.34,'#4b8d6e');
    box('#5b4f40',0,.56,1.035,1.05,1.08,.06);window(-.91,.78,1.045,.62,.66);
    for(const v of[-.4,.1])box('#917552',.90,.32,v,.46,.64,.40);
    for(let i=0;i<4;i++)box(['#caa256','#95a973','#d47b63','#8aa3ab'][i],.92,.40+i*.21,1.11,.44,.18,.34);
    break;
   }
   case 'thai_food_cart':{
    box('#d6c6a0',0,.91,0,1.65,.13,.92);box('#7b6d53',0,.35,0,1.43,.1,.78);
    for(const u of[-.60,.60])for(const v of[-.33,.33])cyl('#333d43',u,.22,v,.19,.12);
    for(const u of[-.73,.73])cyl('#9b9c89',u,1.52,0,.045,1.25);
    roof('#d54c36',0,0,2.05,1.35,2.10,.40);box('#f3d66d',0,2.08,.54,1.85,.12,.05);
    cyl('#b4bdc2',-.35,1.05,0,.23,.19);cyl('#e7d6a6',.30,1.01,0,.22,.10);
    break;
   }
   case 'thai_noodle_shop':{
    box('#ddceb6',0,.72,0,2.9,1.42,1.88);thaiRoof(0,0,3.25,2.22,1.43,.52,'#a64032');
    box('#e2bd57',0,1.58,1.03,2.46,.34,.10);signs(0,1.65,1.11,2.3,'#b23e3d');
    box('#835f42',-.69,.49,1.01,1.12,.79,.12);box('#e6e4dd',-.64,.94,1.15,.37,.10,.30);
    for(const u of[.32,.79]){cyl('#c6c2b5',u,.52,1.17,.19,.08);cyl('#d1af65',u,.58,1.17,.16,.045);}
    break;
   }
   case 'thai_coffee_shop':{
    box('#d6a875',0,.77,0,2.75,1.50,2.10);roof('#5b493d',0,0,3.02,2.32,1.52,.68);
    box('#355e59',0,1.61,1.10,2.25,.34,.07);box('#eeddb8',.78,.70,1.09,.62,1.02,.05);
    window(-.61,.87,1.085,.86,.85);box('#6c4636',.76,.56,1.15,.46,.66,.1);
    cyl('#f6f0de',0,1.95,1.17,.17,.05);box('#f6f0de',0,1.98,1.17,.28,.06,.12);
    break;
   }
   case 'thai_fruit_stall':{
    for(const u of[-.9,.9])cyl('#6a5b48',u,1.05,0,.06,2.06);
    roof('#d99835',0,0,2.52,1.50,2.00,.44);box('#b57b43',0,.71,.30,2.35,.12,.76);
    for(let i=0;i<7;i++){const u=(i%4-1.5)*.54,v=i>3?.48:.18;palmFruit(u,.91,v,['#d49c41','#d45448','#75a65a'][i%3]);}
    box('#6d5239',0,.29,.23,2.02,.57,.65);break;
   }
   case 'thai_market_tables':{
    cyl('#cfb78a',0,.52,0,.08,.98);cyl('#e0c46f',0,1.73,0,.06,1.50);cone('#d44943',0,2.15,0,1.16,.55);
    cyl('#c8a67d',0,.98,0,.72,.12);
    for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5]){
     const u=Math.cos(a)*1.08,v=Math.sin(a)*1.08;box('#548c83',u,.36,v,.62,.09,.42);for(const side of[-1,1])box('#d7cec1',u+side*.19,.16,v,.055,.34,.05);
    }break;
   }
   case 'industrial_container':{
    box('#bb6450',0,1.12,0,3.62,2.18,1.52);
    for(let i=0;i<12;i++)box(i%2?'#a64c45':'#ce7a62',(i-5.5)*.29,1.12,.773,.075,1.95,.04);
    for(const v of[-.81,.81])for(const u of[-1.76,1.76])box('#7c4b40',u,1.08,v,.085,2.12,.09);
    for(const u of[-1.27,1.27])box('#f4d9a8',u,.31,.78,.25,.13,.012);break;
   }
   case 'industrial_pallets':{
    for(const [u,v,h] of[[-.72,-.38,.63],[.70,-.34,.87],[.02,.51,1.07]]){
     box('#9b6e49',u,.13,v,1.05,.12,.72);
     for(const q of[-.32,0,.32])box('#634d37',u+q,.055,v,.12,.11,.65);
     for(let j=0;j<Math.round(h/.25);j++)box(j%2?'#c6a780':'#d5b88c',u,.32+j*.24,v,.87,.22,.59);
    }break;
   }
   case 'industrial_drums':{
    for(let i=0;i<6;i++){const u=(i%3-1)*.54,v=Math.floor(i/3)*.64-.31,col=i%3===0?'#bf7548':i%3===1?'#3d7690':'#828a73';
     cyl(col,u,.45,v,.22,.85);cyl('#495557',u,.88,v,.23,.08);cyl('#5f625d',u,.07,v,.225,.10);
     box('#d3cd9d',u,.48,v+.23,.19,.14,.015);
    }break;
   }
   case 'industrial_guardhouse':{
    box('#d2d5cf',0,.84,0,1.68,1.57,1.45);roof('#465865',0,0,1.95,1.74,1.57,.36);
    window(-.45,1.02,.75,.58,.56);window(.43,1.02,.75,.55,.56);
    box('#63706c',0,.42,-.74,.63,.82,.06);box('#e6b865',0,1.76,.80,1.05,.22,.06);
    break;
   }
   case 'industrial_loading_dock':{
    box('#9fa6a8',0,.37,0,4.06,.72,2.30);box('#5c6871',0,.78,-.85,3.85,.22,.30);
    for(const u of[-1.35,0,1.35]){box('#445560',u,1.26,-1.10,1.06,.87,.08);box('#e0ad52',u,.87,-1.17,.84,.085,.02);}
    for(let i=0;i<4;i++)box(i%2?'#d7a65e':'#5d6770',0,.11,1.17+i*.15,3.2,.06,.095);
    break;
   }
   case 'industrial_fence':{
    for(let i=0;i<7;i++){const u=(i-3)*.50;cyl('#526069',u,.82,0,.045,1.60);if(i<6)for(let j=0;j<3;j++)box('#839397',u+.25,.38+j*.42,0,.035,.35,.03);}
    for(const h of[.20,1.42])box('#54646a',0,h,0,3.2,.075,.08);break;
   }
   case 'temple_gate':{
    for(const u of[-1.62,1.62]){box('#f0e1be',u,1.25,0,.40,2.50,.52);box('#ceaa62',u,2.38,0,.53,.20,.68);}
    box('#dfc285',0,2.45,0,3.63,.50,.84);thaiRoof(0,0,4.22,1.45,2.73,.80);
    for(const u of[-1.08,1.08])cone('#d6aa56',u,3.28,0,.14,.53);
    break;
   }
   case 'temple_ubosot':{
    box('#c1b7a4',0,.15,0,5.15,.30,3.40);box('#f4e5c8',0,1.40,0,4.42,2.20,2.92);
    for(const u of[-1.90,1.90])for(const v of[-1.17,0,1.17])column(u,v,2.47);
    box('#b58844',0,1.04,1.50,.78,1.45,.08);for(const u of[-.45,0,.45])box('#edca70',u,.18,1.75,.38,.12,.70);
    thaiRoof(0,0,5.20,3.52,2.58,1.05,'#b44539');thaiRoof(0,0,4.05,2.62,3.63,.60,'#af4939');
    // Ornamental roof tips replace the previous exposed crosswise gable bars.
    for(const v of[-1.63,1.63]){cone('#e6bc59',0,4.17,v,.13,.55);ball('#f1d58b',0,3.78,v,.09);}
    break;
   }
   case 'temple_chedi':{
    for(const [y,rad,h] of[[.17,1.38,.34],[.48,1.1,.32],[.81,.88,.35]])cyl('#e6d7b2',0,y,0,rad,h);
    cyl('#d8ab58',0,1.34,0,.70,.72);cone('#dfb85e',0,2.22,0,.82,1.75);
    for(let i=0;i<4;i++){const y=2.75+i*.28;cyl(i%2?'#d7a44e':'#f5d78a',0,y,0,.34-i*.06,.10);}
    cone('#edcc77',0,3.48,0,.16,.70);ball('#fff0b2',0,3.89,0,.08);break;
   }
   case 'temple_sala':{
    box('#c7bea8',0,.18,0,3.92,.36,2.95);
    for(const u of[-1.57,1.57])for(const v of[-1.12,1.12])column(u,v,2.55);
    thaiRoof(0,0,4.47,3.35,2.65,.92,'#a74639');
    box('#9a7654',0,.55,0,2.35,.27,1.55);box('#e3c38b',0,2.30,0,3.58,.12,2.62);
    break;
   }
   case 'temple_bell_tower':{
    box('#c5b28c',0,.13,0,1.75,.26,1.74);
    for(const u of[-.66,.66])for(const v of[-.65,.65])column(u,v,2.55,'#e6cfa2');
    thaiRoof(0,0,2.22,2.14,2.64,.76,'#ae463b');cyl('#a47e46',0,1.53,0,.07,.51);
    cone('#b99b55',0,1.18,0,.39,.59);ball('#ddbb6a',0,.79,0,.14);break;
   }
   case 'temple_guardians':{
    for(const u of[-.78,.78]){
     box('#d3b88a',u,.15,0,.84,.30,.82);cyl('#ceaf63',u,.66,0,.32,.75);
     ball('#dbba6a',u,1.14,0,.31);cone('#e7c66c',u,1.53,0,.26,.55);
     ball('#ae7b46',u-.11,1.18,.25,.065);ball('#ae7b46',u+.11,1.18,.25,.065);
     for(const side of[-1,1])ball('#e6be67',u+side*.32,.69,.17,.16);
    }break;
   }
   case 'temple_bodhi':{
    cyl('#9f7752',0,1.05,0,.28,2.1);
    for(const [u,v,y,sz] of[[-.66,-.25,2.12,.96],[.61,-.15,2.16,.95],[0,.44,2.26,1.05],[.08,-.12,2.68,.83]]){
     ball('#5e9a66',u,y,v,sz);ball('#7db37a',u+.18,y+.13,v+.14,sz*.45);
    }
    for(const a of[-.58,.58])box('#9c7755',a,.20,.05,.13,.35,.12,0,0,a*.45);
    box('#d9bc7d',0,.09,0,1.55,.18,1.60);break;
   }

   case 'landmark_parliament':{
    // Monumental Thai Parliament: a white modern U-wing campus, gold tiered
    // ceremonial roof and needle spire, twin flags, water and gardens.
    // All parts use shared instanced primitives; entirely decorative.
    const ivory='#eee8dc',white='#faf5ea',edge='#c9d1cd',blue='#354c59';
    box('#48b6d3',0,.025,0,12.4,.055,10.2); // surrounding water
    box('#cbd6d1',0,.11,-.18,11.6,.20,8.9);
    box('#9ec65f',0,.235,-.30,11.08,.085,8.32);
    box('#ece9df',0,.28,2.91,9.2,.09,2.10);
    box('#e5e3db',0,.26,4.22,2.10,.16,2.00); // approach bridge
    box('#fff8e7',0,.35,4.22,1.85,.08,1.96);
    // Broad symmetrical white offices leave two real open-air courtyards.
    box('#c5c9c6',0,.37,-2.68,9.35,.29,1.99);
    box(ivory,0,1.63,-2.68,9.04,2.35,1.73);
    box(white,0,2.96,-2.68,9.28,.24,2.02);
    box(edge,0,2.81,-2.68,9.36,.09,2.07);
    for(const s of[-1,1]){
     box('#c5c9c6',s*3.47,.37,-.63,2.21,.29,5.34);
     box(ivory,s*3.47,1.49,-.63,2.07,2.08,5.26);
     box(white,s*3.47,2.66,-.63,2.33,.25,5.51);
     box(edge,s*3.47,2.51,-.63,2.37,.09,5.56);
     box('#e5e4dd',s*2.78,1.31,1.13,2.96,1.70,1.54);
     box(white,s*2.78,2.29,1.13,3.02,.22,1.68);
     box(edge,s*2.78,2.17,1.13,3.11,.08,1.74);
     box(blue,s*3.5,1.10,2.28,1.33,1.05,.055);
     box('#f6efe0',s*3.5,1.70,2.31,1.40,.095,.065);
    }
    // Interior gardens visible between the modern wings.
    box('#78b365',0,.45,-.51,3.72,.045,2.48);
    box('#e1e0cf',0,.47,-.50,.58,.060,2.20);
    // The central Thai ceremonial gable is the principal focal point.
    box('#e4d8bf',0,1.49,.82,2.78,2.08,2.03);
    for(const u of[-1.04,-.52,.52,1.04])column(u,1.89,2.45,white);
    box(blue,0,1.18,1.88,.97,1.55,.065);
    box('#d4a448',0,2.36,1.95,1.70,.15,.085);
    thaiRoof(0,.54,4.05,3.13,2.77,1.05,'#d99f2d');
    thaiRoof(0,.28,3.10,2.52,3.54,.74,'#f0c54a');
    box('#d89926',0,4.20,.23,1.62,.21,1.59);
    cyl('#d79e2d',0,4.49,.23,.73,.35);
    cone('#ffce50',0,5.09,.23,.82,1.01);
    cyl('#e1a32d',0,5.67,.23,.54,.21);
    cone('#e0a52c',0,6.26,.23,.57,1.18);
    cyl('#ffd05b',0,6.92,.23,.29,.17);
    cone('#efbd3a',0,7.48,.23,.32,.99);
    cone('#fff2a1',0,8.09,.23,.10,.38);
    // Stairs and two Thai tricolour flags in the public forecourt.
    for(let i=0;i<4;i++)box(i%2?'#dfddd3':'#f8f3e8',0,.39-i*.05,2.06+i*.23,1.88+i*.22,.10,.35);
    for(const u of[-2.25,2.25]){
     cyl('#bec8c9',u,1.66,3.32,.039,2.72);
     ball('#e9bc48',u,3.09,3.32,.09);
     for(const [dy,h,col]of[[0,.075,'#bc3844'],[-.083,.075,'#f8f6eb'],[-.20,.15,'#244885'],[-.316,.075,'#f8f6eb'],[-.40,.075,'#bc3844']])
      box(col,u+.39,2.71+dy,3.35,.78,h,.028);
    }
    // Boats and polygonal greenery preserve the reference's island silhouette.
    for(const u of[-4.35,4.35]){
     box('#91623e',u,.16,4.22,.91,.15,.37);
     box('#d8a351',u,.22,4.21,.70,.06,.24);
     cone('#c58c41',u+.50,.17,4.21,.17,.32);
    }
    for(const u of[-5.00,-3.94,3.94,5.00])for(const v of[-3.20,1.37]){
     cyl('#967d55',u,.66,v,.09,.77);
     ball('#64a347',u,1.18,v,.43);
     ball('#94c84e',u+.13,1.36,v-.10,.28);
    }
    for(const u of[-4.0,-3.38,3.38,4.0])ball('#6baa49',u,.44,2.94,.24);
    break;
   }
   case 'landmark_city_gate':{
    for(const u of[-2.05,2.05]){box('#d7c4a0',u,1.40,0,.76,2.8,1.08);box('#9a5945',u,2.8,0,.88,.17,1.15);}
    box('#e6cba0',0,2.89,0,4.86,.42,1.14);thaiRoof(0,0,5.36,1.58,3.06,.85,'#87443b');
    box('#d4a65d',0,2.38,.61,2.63,.58,.13);box('#f7e4a7',0,3.94,0,.20,.39,.25);break;
   }
   case 'landmark_clocktower':{
    box('#c0b39e',0,.22,0,2.25,.44,2.25);box('#efe0c3',0,2.06,0,1.42,3.30,1.42);
    for(const y of[.90,2.00,3.14])box('#b5875f',0,y,0,1.56,.18,1.56);
    box('#d8a957',0,3.96,0,2.0,.38,1.94);thaiRoof(0,0,2.19,2.05,4.13,.63,'#a64339');
    for(const v of[-.77,.77]){
     cyl('#f6ecd0',0,3.37,v,.42,.12);
     box('#514d45',0,3.37,v+(v>0?.09:-.09),.045,.48,.02);
     box('#514d45',.11,3.39,v+(v>0?.10:-.10),.30,.045,.02);
    }break;
   }
   case 'landmark_monument':{
    for(const [y,w,d] of[[.18,2.8,2.8],[.43,2.12,2.10],[.69,1.66,1.62]])box('#d5c9b2',0,y,0,w,.23,d);
    box('#9d8d79',0,1.50,0,.95,1.35,.95);cone('#c2b69e',0,2.63,0,.64,1.12);
    ball('#e4c981',0,3.26,0,.25);for(const u of[-.47,.47])box('#dacaa6',u,1.47,.49,.10,1.30,.09);break;
   }
   case 'landmark_spirit_house':{
    box('#a9a08b',0,.14,0,.92,.28,.91);cyl('#c5b4a0',0,.84,0,.18,1.18);
    box('#eed89d',0,1.61,0,1.18,.45,1.00);for(const u of[-.45,.45])column(u,.39,.42,'#ddaf65');
    thaiRoof(0,0,1.46,1.32,1.85,.45,'#aa483c');
    for(const u of[-.55,.55])cone('#ddad5b',u,2.20,.08,.11,.37);
    box('#cd8d5a',0,1.58,.56,.27,.20,.24);break;
   }
   case 'landmark_welcome_sign':{
    for(const u of[-2.20,2.20]){
     box('#d5b67d',u,1.35,0,.35,2.70,.45);cone('#d29e52',u,2.90,0,.20,.48);
    }
    box('#8f4c42',0,2.56,0,4.46,.74,.42);box('#e0bd74',0,2.56,.24,4.18,.57,.06);
    box('#9a383c',0,2.76,.29,3.86,.11,.04);
    // Raised decorative glyph strokes keep the sign light: no per-item font textures.
    for(let i=0;i<9;i++){const u=(i-4)*.41;
     box('#654d3e',u,2.53,.29,.22,.11,.014);
     if(i%3!==1)box('#654d3e',u-.06,2.58,.29,.05,.09,.013);
    }
    box('#79a565',0,.08,.10,4.88,.16,.90);break;
   }
   default:return false;
  }
  if(detail==='far')return true; // Preserve distant silhouettes without tiny ornament geometry.
  // Extra small-scale architectural details use the SAME cached instanced
  // primitives as the original models, not separate meshes or scene updates.
  // Keep the rich silhouettes on Medium/High without per-frame work.
  const brass='#dbb76f',cream='#f1dfb8',umber='#8b6544',dark='#504a43',
        glaze='#426a72',red='#af4b3f',foliage='#5d9867';
  const motif=(u,y,v)=>{
   box(brass,u,y,v,.24,.26,.045);ball('#fff0b9',u,y,v+.025,.064);
  };
  const porchLight=(u,y,v)=>{
   box(dark,u,y+.095,v,.055,.11,.06);
   ball('#f5d8a3',u,y,v,.10);
  };
  const planter=(u,v)=>{
   box('#b9906c',u,.18,v,.33,.36,.32);
   ball(foliage,u,.52,v,.23);
  };
  const roofPattern=(u,v,w,d,base,rise)=>{
   // Ceramic tile studs follow both SLOPES. Unlike the old roof bars, these
   // do not bridge the roof across its length or cover the pitched silhouette.
   for(const side of[-1,1])for(const t of[.24,.46,.69,.87]){
    const height=base+rise*(1-t)+.035,zz=v+side*d*t*.50;
    for(let j=-3;j<=3;j++){
     const xx=u+j*w*.115;
     ball(j%2?'#c36b55':'#df9270',xx,height,zz,.028);
    }
   }
  };
  switch(kind){
   case 'thai_grocery':
    for(let i=0;i<6;i++)box(i%2?'#f7dbc0':'#5a9d7d',(i-2.5)*.36,1.23,1.26,.30,.07,.18);
    for(const u of[-1.10,1.07]){planter(u,1.05);porchLight(u,1.65,1.25);}
    for(let j=0;j<3;j++){box('#e7cfaa',-.90,.34+j*.25,1.10,.47,.10,.07);}
    box(glaze,.43,.42,1.10,.42,.66,.03);break;
   case 'thai_food_cart':
    for(const u of[-.60,.60])for(const v of[-.33,.33]){
     cyl('#b1b6b0',u,.22,v,.09,.14);ball(dark,u,.22,v,.045);
    }
    for(const u of[-.25,0,.25]){cyl('#e8bd6e',u,1.01,.37,.075,.17);}
    box('#e8e1cb',.52,1.18,.35,.30,.23,.04);
    for(const u of[-.65,.65])box('#f5d3a2',u,1.9,.53,.20,.13,.05);
    break;
   case 'thai_noodle_shop':
    for(const u of[-1.12,-.35,.42,1.10]){box('#f4d184',u,1.38,1.12,.12,.21,.07);}
    for(const u of[-1.11,1.10]){porchLight(u,1.10,1.12);}
    box('#385765',.58,.82,1.16,.65,.48,.045);
    for(let i=0;i<3;i++)cyl(i%2?'#f4e1c5':'#c6c4b8',.30+i*.30,.70,1.24,.13,.075);
    break;
   case 'thai_coffee_shop':
    for(const u of[-.84,-.30,.30,.84])box('#e5be7b',u,1.68,1.23,.37,.11,.13);
    for(const u of[-1.17,1.12])planter(u,1.15);
    box('#3b655a',-.62,.88,1.15,.08,.97,.08);
    box('#f5e8c8',-.61,1.35,1.16,.90,.09,.05);
    for(const u of[-.17,.18])cyl('#e5e0cc',u,.93,1.17,.13,.18);
    break;
   case 'thai_fruit_stall':
    for(let i=0;i<6;i++){
     const u=(i%3-1)*.66,v=.25+Math.floor(i/3)*.32;
     box('#a0764c',u,.54,v,.55,.17,.29);
     for(const j of[-.16,0,.16])ball(['#d77a4b','#9db668','#dbbd4d'][(i+j*100+20|0)%3],u+j,.70,v,.10);
    }
    for(const u of[-.96,.96])porchLight(u,1.62,.61);
    box('#eedbb5',0,1.23,.74,.58,.27,.06);break;
   case 'thai_market_tables':
    for(let i=0;i<8;i++){
     const a=i*Math.PI/4;
     ball(i%2?'#f5cf79':'#ed7e68',Math.cos(a)*.78,2.03,Math.sin(a)*.78,.07);
    }
    for(const u of[-.25,.28]){cyl('#fff3df',u,1.08,.28,.11,.16);ball('#dfb276',u,1.18,.28,.07);}
    for(const v of[-.32,.32])box('#b56b4a',.42,.65,v,.24,.10,.30);break;
   case 'industrial_container':
    for(const u of[-1.66,1.66])for(const v of[-.69,.69]){
     box('#d7af67',u,2.13,v,.23,.085,.15);
     box('#6b615a',u,.14,v,.20,.17,.19);
    }
    for(let i=0;i<6;i++)box('#f0d79b',(i-2.5)*.23,1.66,.785,.09,.08,.016);
    box('#f1ddad',-.85,.40,.790,.68,.30,.022);break;
   case 'industrial_pallets':
    for(const [u,v,h] of[[-.72,-.38,.63],[.70,-.34,.87],[.02,.51,1.07]]){
     for(const du of[-.35,.35])box('#8b7664',u+du,.57+h*.40,v,.05,h,.63);
     box('#496d73',u,.57+h*.58,v,.60,.07,.045);
    }
    for(const u of[-.66,.67])box('#6a5848',u,.22,.15,.05,.36,.18);break;
   case 'industrial_drums':
    for(let i=0;i<6;i++){
     const u=(i%3-1)*.54,v=Math.floor(i/3)*.64-.31;
     cyl('#c9bfac',u,.93,v,.07,.045);
     box(i%2?'#d1ab65':'#e1d4ba',u,.49,v+.24,.25,.04,.018);
    }
    box('#5c6865',0,.035,0,1.85,.07,1.22);break;
   case 'industrial_guardhouse':
    for(const u of[-.54,.54]){box('#526369',u,.88,.79,.07,.79,.05);}
    box('#dbb357',1.36,.46,.84,2.8,.09,.16);
    box('#d64c48',1.12,.46,.938,.35,.10,.023);
    cyl('#657171',.15,1.95,.04,.045,.25);
    box('#303f45',.21,2.10,.09,.27,.12,.15);
    box('#48715d',0,1.48,.81,.66,.12,.03);
    break;
   case 'industrial_loading_dock':
    for(const u of[-1.85,1.85])for(const v of[-.85,.85])cyl('#e1b569',u,.92,v,.035,.49);
    for(let i=0;i<7;i++)box(i%2?'#d9ae64':'#516774',(i-3)*.52,.06,1.43,.38,.045,.10);
    for(const u of[-1.25,0,1.25]){box('#f5d9a8',u,1.65,-1.13,.31,.09,.05);porchLight(u,1.75,-1.15);}
    break;
   case 'industrial_fence':
    for(const u of[-1.1,0,1.1]){box('#ddb45f',u,1.38,.10,.26,.17,.03);}
    box('#e6e0cb',0,.86,.12,.73,.30,.04);
    for(let i=0;i<6;i++)box('#5d7780',(i-2.5)*.38,.87,.16,.027,.18,.022);
    break;
   case 'temple_gate':
    roofPattern(0,0,4.22,1.45,2.73,.80);
    for(const u of[-1.62,1.62]){
     motif(u,1.73,.29);motif(u,1.18,.29);
     box('#ba764f',u,1.03,.29,.13,1.82,.08);
     cone(brass,u,2.65,0,.13,.44);
    }
    for(const u of[-1.04,-.52,0,.52,1.04])ball(brass,u,2.47,.48,.095);
    for(const u of[-1.1,1.1]){cyl('#e8cf8d',u,.38,.25,.23,.62);}
    break;
   case 'temple_ubosot':
    roofPattern(0,0,5.20,3.52,2.58,1.05);
    roofPattern(0,0,4.05,2.62,3.63,.60);
    for(const v of[-1.48,1.48]){
     for(const u of[-1.46,-.75,.75,1.46]){
      box('#a66c4d',u,1.55,v,.39,.95,.08);
      box(brass,u,1.55,v+(v>0?.05:-.05),.32,.85,.07);
      ball('#e8c97e',u,1.78,v+(v>0?.10:-.10),.09);
     }
    }
    for(const u of[-1.90,1.90])for(const v of[-1.17,0,1.17]){
     box(brass,u,.39,v,.27,.16,.28);box(brass,u,2.31,v,.27,.15,.28);
    }
    for(let i=0;i<4;i++)box(i%2?'#e5d5b6':'#c9b591',0,.06+i*.07,1.96+i*.24,1.28-i*.10,.10,.39);
    for(const u of[-1.52,1.52]){cone(brass,u,2.51,1.55,.12,.38);ball('#edd790',u,2.79,1.55,.08);}
    box(brass,0,1.22,1.58,.62,.055,.06);
    break;
   case 'temple_chedi':
    for(let i=0;i<8;i++){
     const a=i*Math.PI/4,u=Math.cos(a)*.84,v=Math.sin(a)*.84;
     box(brass,u,.88,v,.17,.28,.10,Math.PI/2-a);
     ball('#f7e8af',u,1.08,v,.075);
    }
    for(const y of[1.03,1.75,2.35,3.09])cyl('#f3dca3',0,y,0,.48-Math.max(0,y-2.35)*.12,.045);
    for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5])ball(brass,Math.cos(a)*1.2,.31,Math.sin(a)*1.2,.15);
    break;
   case 'temple_sala':
    roofPattern(0,0,4.47,3.35,2.65,.92);
    for(const u of[-1.57,1.57])for(const v of[-1.12,1.12]){
     box(brass,u,.43,v,.23,.12,.23);
     box(brass,u,2.34,v,.24,.12,.24);
    }
    for(const v of[-.88,.88]){box('#9b7250',0,.67,v,2.7,.21,.35);}
    for(const u of[-1.35,1.35]){box(cream,u,1.02,0,.13,.81,2.01);}
    for(const u of[-.90,-.30,.30,.90])ball(brass,u,2.47,1.32,.08);
    break;
   case 'temple_bell_tower':
    roofPattern(0,0,2.22,2.14,2.64,.76);
    for(const u of[-.66,.66])for(const v of[-.65,.65]){
     box(brass,u,.27,v,.25,.13,.26);box(brass,u,2.40,v,.26,.16,.26);
    }
    for(const u of[-.17,.17])cyl('#bc9562',u,1.29,.35,.02,1.0);
    box('#e4c37f',0,1.70,0,1.05,.07,.13);
    ball(brass,0,.74,0,.13);
    break;
   case 'temple_guardians':
    for(const u of[-.78,.78]){
     motif(u,.52,.36);ball('#f1d37e',u-.14,1.22,.25,.067);
     ball('#f1d37e',u+.14,1.22,.25,.067);
     for(const a of[-.22,.22])cone(brass,u+a,1.65,.02,.10,.24);
     for(const side of[-1,1])box('#c79c57',u+side*.25,.47,.09,.13,.19,.12);
     box('#a36b45',u,.19,.43,.60,.06,.05);
    }break;
   case 'temple_bodhi':
    for(const u of[-.45,0,.45]){
     box('#b58a5c',u,.25,.22,.08,.49,.09,0,0,u*.35);
     ball('#e6c574',u,2.32,.42,.09);
    }
    for(const v of[-.55,.55])ball('#b5d188',.22,2.48,v,.24);
    for(const u of[-.61,.63])cyl('#d9bb79',u,.17,.45,.045,.34);
    break;

   case 'landmark_parliament':{
    // Near-only facade ornaments. Distant cities retain a light silhouette.
    const glazing='#304c5d',trim='#d2d9d4',gold='#e7b33f';
    for(const v of[-3.57,-1.79])for(let i=0;i<13;i++){
     const u=(i-6)*.63;
     box(glazing,u,1.51,v,.34,.96,.04);
     box(trim,u,2.04,v,.40,.065,.07);
    }
    for(const s of[-1,1]){
     for(let i=0;i<8;i++){
      const v=-2.85+i*.58;
      box(glazing,s*4.53,1.44,v,.045,.94,.32);
      box(trim,s*4.57,1.97,v,.055,.065,.39);
     }
     for(let i=0;i<4;i++){
      const u=s*(2.15+i*.48);
      box(glazing,u,1.27,2.04,.31,.86,.05);
     }
     for(const v of[-3.42,-2.40,-1.36,-.32,.70])box(trim,s*3.47,2.82,v,2.25,.06,.06);
     for(const v of[-3.38,-2.30,-1.20,-.10,.90,1.93])ball('#78b255',s*4.87,.43,v,.22);
     for(let i=0;i<4;i++)ball('#ffe184',s*(.58+i*.27),4.02,.24,.055);
    }
    for(const u of[-1.02,-.52,.52,1.02])box(gold,u,2.47,2.04,.13,.24,.065);
    for(const u of[-.65,0,.65])box('#e9e5d9',u,.43,3.87,.08,.055,1.24);
    break;
   }
   case 'landmark_city_gate':
    for(const u of[-2.05,2.05]){
     for(const y of[.55,1.30,2.13])motif(u,y,.57);
     box(brass,u,2.67,.57,.60,.08,.07);
    }
    for(const u of[-1.15,-.55,0,.55,1.15])ball(brass,u,2.42,.70,.08);
    porchLight(-1.69,2.34,.61);porchLight(1.69,2.34,.61);
    roofPattern(0,0,5.36,1.58,3.06,.85);
    break;
   case 'landmark_clocktower':
    roofPattern(0,0,2.19,2.05,4.13,.63);
    for(const v of[-.77,.77]){
     for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      ball(dark,Math.cos(a)*.31,3.37+Math.sin(a)*.31,v+(v>0?.14:-.14),.032);
     }
    }
    for(const u of[-.60,.60])for(const y of[1.3,2.50]){
     box('#4a7476',u,y,.73,.24,.38,.045);box(brass,u,y+.25,.74,.31,.055,.046);
    }
    for(const u of[-.65,.65])cone(brass,u,4.18,.02,.12,.37);
    break;
   case 'landmark_monument':
    for(const u of[-.72,.72])motif(u,1.38,.55);
    for(const a of[0,Math.PI/2,Math.PI,Math.PI*1.5]){
     const u=Math.cos(a)*1.25,v=Math.sin(a)*1.25;
     cyl(brass,u,.50,v,.045,.67);
     ball('#f1d89e',u,.89,v,.07);
    }
    box('#b38b5a',0,1.28,.54,.73,.38,.09);
    break;
   case 'landmark_spirit_house':
    for(const u of[-.38,.38]){
     ball('#f7d38c',u,1.79,.49,.09);
     cyl('#dcb178',u,1.19,.40,.055,.46);
    }
    for(const v of[-.30,0,.30])ball(v===0?'#ecae9a':'#e9d071',.51,1.48,v,.08);
    for(const u of[-.34,0,.34])cone(brass,u,2.16,.11,.075,.22);
    box('#bd874d',0,.38,.46,.55,.09,.38);
    break;
   case 'landmark_welcome_sign':
    for(const u of[-2.20,2.20]){motif(u,1.30,.28);motif(u,2.09,.28);}
    for(let i=0;i<8;i++){
     const u=(i-3.5)*.58;
     ball(i%2?'#e7ad8b':'#f5d68a',u,.27,.58,.17);
     ball(foliage,u,.23,.43,.15);
    }
    for(const u of[-1.65,1.65]){porchLight(u,2.47,.38);}
    break;
  }
  return true;
 }
 decoration(batch,x,z,kind,rotation=0,detail='near'){
  if(EXTRA_DECORATION_KEYS.has(kind))return this.extraDecoration(batch,x,z,kind,rotation,detail);
  if(this.thaiDecoration(batch,x,z,kind,rotation,detail))return true;
  const r=(rotation||0)*Math.PI/2,c=Math.cos(r),s=Math.sin(r),scale=COMPACT_DECORATION_KEYS.has(kind)?.5:1,point=(u,v)=>[x+scale*(u*c+v*s),z+scale*(-u*s+v*c)];
  const box=(color,u,y,v,w,h,d,ry=0,rx=0,rz=0)=>{const p=point(u,v);batch.add(BOX,color,p[0],y*scale,p[1],w*scale,h*scale,d*scale,rx,r+ry,rz);};
  const cyl=(color,u,y,v,rad,h)=>{const p=point(u,v);batch.add(CYL,color,p[0],y*scale,p[1],rad*scale,h*scale,rad*scale);};
  const ball=(color,u,y,v,rad)=>{const p=point(u,v);batch.add(BALL,color,p[0],y*scale,p[1],rad*scale,rad*scale,rad*scale);};
  const cone=(color,u,y,v,rad,h)=>{const p=point(u,v);batch.add(CONE,color,p[0],y*scale,p[1],rad*scale,h*scale,rad*scale,0,r,0);};
  const leaf=(color,u,y,v,w,h,d,angle=0)=>{const p=point(u,v);batch.add(LEAF,color,p[0],y*scale,p[1],w*scale,h*scale,d*scale,0,r+angle,0);};
  const flower=(u,v,color,h=.35)=>{cyl('#557c44',u,h/2,v,.018,h);ball('#f3ce69',u,h,v,.055);for(let j=0;j<6;j++){const a=j*Math.PI/3;ball(color,u+Math.cos(a)*.09,h,v+Math.sin(a)*.09,.07);}};
  const wood='#aa7748',iron='#46545a',stone='#c7c7b7',green='#559351',pink='#e8a4bb',blue='#70bfd4';
  switch(kind){
   case 'trash':cyl('#3a7967',0,.38,0,.27,.75);cyl(iron,0,.78,0,.3,.1);box('#152f31',0,.65,.265,.22,.13,.025);break;
   case 'mailbox':box('#bd4142',0,.67,0,.57,1.25,.48);box('#f4d787',0,1.06,.25,.37,.06,.02);box(iron,0,.1,0,.75,.2,.65);break;
   case 'bollard':cyl(iron,0,.43,0,.12,.82);cyl('#ecd08b',0,.65,0,.13,.09);ball(iron,0,.87,0,.13);break;
   case 'street_lamp':cyl(iron,0,1.2,0,.055,2.4);box(iron,.23,2.4,0,.52,.08,.08);box('#ffebad',.45,2.34,0,.43,.13,.22);cyl(stone,0,.08,0,.17,.16);break;
   case 'garden_lamp':cyl(iron,0,.55,0,.05,1.1);box('#ffefbe',0,1.13,0,.28,.38,.28);box(iron,0,1.36,0,.4,.07,.4);box(iron,0,.9,0,.35,.08,.35);break;
   case 'planter_square':box('#ba8d6e',0,.25,0,.75,.5,.75);box('#5e4937',0,.52,0,.65,.04,.65);ball(green,0,.77,0,.40);for(const a of[-.18,.18])ball(pink,a,.98,0,.1);break;
   case 'planter_round':cyl('#c79570',0,.25,0,.42,.5);cyl('#624b3b',0,.52,0,.35,.03);ball(green,0,.78,0,.44);ball('#edca69',0,1.03,0,.12);break;
   case 'flower_bed':box(stone,0,.1,0,1.8,.2,.8);box('#6b503c',0,.22,0,1.65,.04,.66);for(let i=0;i<7;i++){cyl(green,(i-3)*.22,.37,0,.025,.3);ball(i%2?pink:'#f0ce6c',(i-3)*.22,.55,0,.12);}break;
   case 'hedge':case 'hedge_flower':box('#85674c',0,.1,0,1.8,.2,.52);for(const a of[-.6,0,.6]){ball(green,a,.55,0,.42);if(kind==='hedge_flower')ball(pink,a,.88,.12,.11);}break;
   case 'flower_arch':for(const a of[-.7,.7]){box('#eee8cc',a,.9,0,.13,1.8,.15);for(let j=0;j<4;j++)ball(j%2?pink:green,a,.4+j*.4,0,.17);}box('#eee8cc',0,1.86,0,1.55,.15,.2);for(const a of[-.5,0,.5])ball(pink,a,2.02,0,.2);break;
   case 'fence_white':case 'fence_wood':case 'fence_iron':{const col=kind==='fence_white'?'#f3eedb':kind==='fence_wood'?wood:iron;for(let i=0;i<6;i++)box(col,(i-2.5)*.28,.52,0,.10,1,.10);for(const y of[.3,.8])box(col,0,y,0,1.65,.09,.11);break;}
   case 'gate':for(const a of[-.75,.75])box('#9d4542',a,.95,0,.2,1.9,.26);box('#453b39',0,1.93,0,1.95,.23,.48);box('#b86153',0,1.58,0,1.6,.12,.24);break;
   case 'statue':box(stone,0,.18,0,.9,.36,.9);cyl('#889f9b',0,.9,0,.23,1.1);ball('#a1b6ad',0,1.64,0,.28);box('#889f9b',0,1.15,0,.85,.17,.2);break;
   case 'fountain':cyl(stone,0,.12,0,1,.24);cyl(blue,0,.26,0,.86,.04);cyl(stone,0,.62,0,.16,.72);cyl(stone,0,1.02,0,.5,.13);cyl(blue,0,1.11,0,.43,.04);ball('#b0e5e9',0,1.38,0,.13);break;
   case 'pond':cyl(stone,0,.07,0,1.1,.14);cyl(blue,0,.15,0,.97,.03);for(const a of[-.55,.5]){cyl(green,a,.18,.2,.2,.035);ball(pink,a,.24,.2,.06);}break;
   case 'rock_cluster':for(let i=0;i<5;i++){const a=i*2.4,sz=.24+i*.045;ball(i%2?'#9c9d8d':'#c0bda9',Math.cos(a)*.5,sz*.6,Math.sin(a)*.5,sz);}break;
   case 'flag':cyl(iron,0,1.2,0,.04,2.4);box('#cd4d58',.4,2.05,0,.8,.5,.035);box('#eee7d8',.4,2.05,.024,.8,.12,.015);cyl(stone,0,.08,0,.24,.16);break;
   case 'signpost':box(wood,0,.9,0,.1,1.8,.1);box('#5b8f74',.15,1.53,0,1.2,.3,.12);box('#c8aa69',-.13,1.12,0,1.05,.27,.13);break;
   case 'wood_deck':for(let i=0;i<8;i++)box(i%2?wood:'#bb8955',0,.06,(i-3.5)*.24,1.9,.12,.22);break;
   case 'stone_path':for(let i=0;i<4;i++)box(i%2?'#a6aa9d':stone,(i%2?-.16:.12),.04,(i-1.5)*.47,.7,.08,.38);break;
   case 'tiles':for(let i=0;i<4;i++)for(let j=0;j<4;j++)box((i+j)%2?'#778c89':'#ded8c4',(i-1.5)*.47,.035,(j-1.5)*.47,.45,.07,.45);break;
   case 'flowers_round':case 'flowers_ring':case 'flowers_red':case 'flowers_blue':case 'flowers_white':{
    const colors={flowers_round:'#eab0c9',flowers_ring:'#f4d88a',flowers_red:'#ce5461',flowers_blue:'#899bdb',flowers_white:'#f5f0dd'};
    cyl('#a99880',0,.045,0,.70,.09);for(let i=0;i<8;i++){const a=i*Math.PI/4;flower(Math.cos(a)*.45,Math.sin(a)*.45,colors[kind],.32+(i%2)*.08);}
    if(kind!=='flowers_ring'){ball(green,0,.22,0,.28);flower(0,0,colors[kind],.55);}break;
   }
   case 'lavender':box('#87755b',0,.05,0,1.4,.1,.95);for(let i=0;i<4;i++)for(let j=0;j<3;j++){const u=(i-1.5)*.3,v=(j-1)*.3;cyl(green,u,.2,v,.018,.4);leaf('#a495d4',u,.43,v,.055,.22,.055);}break;
   case 'sunflower':box('#8c7d60',0,.045,0,1.3,.09,.7);for(let i=0;i<3;i++){const u=(i-1)*.42;flower(u,0,'#edbc43',.67+(i%2)*.13);leaf(green,u+.1,.32,0,.17,.06,.11,.5);}break;
   case 'tulips':box('#b6aa87',0,.05,0,1.25,.1,.85);for(let i=0;i<3;i++)for(let j=0;j<2;j++){const u=(i-1)*.38,v=(j-.5)*.4;cyl(green,u,.2,v,.015,.4);leaf(i%2?'#f3c66f':'#df8ea3',u,.46,v,.11,.15,.11);}break;
   case 'lotus':cyl('#608f72',0,.06,0,.55,.045);for(let i=0;i<7;i++){const a=i*.9;leaf('#e7a9bd',Math.cos(a)*.17,.16,Math.sin(a)*.17,.15,.065,.1,a);}ball('#efcf76',0,.18,0,.08);break;
   case 'clover':for(let i=0;i<9;i++){const u=(i%3-1)*.38,v=(Math.floor(i/3)-1)*.38;for(let j=0;j<3;j++){const a=j*2.1;leaf(i%2?'#78a974':'#629764',u+Math.cos(a)*.1,.07,v+Math.sin(a)*.1,.14,.04,.12,a);}}break;
   case 'succulent':cyl('#c1a786',0,.07,0,.65,.14);for(let i=0;i<8;i++){const a=i*.785;leaf(i%2?'#9ab09e':'#739b86',Math.cos(a)*.2,.19,Math.sin(a)*.2,.22,.1,.14,a);}cone('#7d9b83',0,.26,0,.18,.3);break;
   case 'cactus_round':cyl('#c49b75',0,.11,0,.4,.22);ball('#6c9c78',0,.42,0,.31);for(let i=0;i<8;i++){const a=i*.785;box('#d4d5a9',Math.cos(a)*.29,.43,Math.sin(a)*.29,.025,.13,.025);}flower(0,0,'#e6a3bb',.75);break;
   case 'cactus_tall':cyl('#b89d79',0,.05,0,.5,.1);cyl('#69936b',0,.58,0,.14,1.05);ball('#69936b',0,1.1,0,.14);for(const a of[-1,1]){box('#69936b',a*.2,.51,0,.35,.14,.17);cyl('#69936b',a*.33,.68,0,.09,.36);ball('#69936b',a*.33,.88,0,.09);}break;
   case 'agave':cyl('#b7a789',0,.04,0,.48,.08);for(let i=0;i<9;i++){const a=i*.7;leaf(i%2?'#71958b':'#9eb5a1',Math.cos(a)*.22,.2,Math.sin(a)*.22,.13,.09,.45,a);}cone('#73968b',0,.38,0,.1,.6);break;
   case 'fern':for(let i=0;i<8;i++){const a=i*.785;for(let j=0;j<3;j++){const rad=.13+j*.15;leaf(j%2?'#609760':'#7cad70',Math.sin(a)*rad,.34-j*.07,Math.cos(a)*rad,.12,.045,.25,a);}}cyl('#5a7748',0,.14,0,.035,.28);break;
   case 'bamboo':for(let i=0;i<5;i++){const u=(i%3-1)*.2,v=(i%2-.5)*.3,h=1.2+i*.12;cyl('#819d57',u,h/2,v,.035,h);for(let j=0;j<4;j++){cyl('#b3bd7a',u,.2+j*.3,v,.043,.025);leaf(green,u+.12,.55+j*.25,v,.24,.045,.08,j*.8);}}break;
   case 'reed':for(let i=0;i<7;i++){const a=i*2.4,u=Math.cos(a)*.3,v=Math.sin(a)*.3,h=.55+(i%3)*.12;cyl('#8b9d5e',u,h/2,v,.015,h);leaf('#8a6a45',u,h+.06,v,.035,.12,.035);}break;
   case 'topiary_ball':cyl('#bb9e78',0,.12,0,.35,.24);cyl('#8a7455',0,.48,0,.04,.65);ball('#5c965c',0,.87,0,.34);break;
   case 'topiary_spiral':cyl('#c0a283',0,.1,0,.36,.2);cyl('#8b7955',0,.58,0,.035,1);for(let i=0;i<10;i++){const a=i*.85,rad=.23-i*.014;ball('#6a9a63',Math.cos(a)*rad,.25+i*.1,Math.sin(a)*rad,.16-i*.006);}break;
   case 'topiary_cubes':box('#bba88c',0,.09,0,.6,.18,.6);cyl('#8e7b5a',0,.31,0,.035,.4);box('#6b9b6b',0,.56,0,.54,.42,.54);box('#78a978',0,.93,0,.36,.3,.36);break;
   case 'pebble_bed':box('#b6ab91',0,.02,0,1.4,.04,1);for(let i=0;i<16;i++){const u=(i%4-1.5)*.31,v=(Math.floor(i/4)-1.5)*.21;leaf(i%2?'#d5d3c4':'#f0e9d9',u,.07,v,.13,.07,.09,i*.7);}break;
   case 'rock_moss':leaf('#a5a698',0,.24,0,.56,.28,.43);leaf('#7c9b62',-.08,.43,.02,.38,.1,.3);ball('#97ac77',.3,.25,.18,.16);break;
   case 'rock_tall':leaf('#9fa89e',0,.52,0,.27,.58,.25,.4);box('#b8b5a5',0,.035,0,.8,.07,.7);break;
   case 'rock_stack':for(let i=0;i<5;i++)leaf(i%2?'#a4aca2':'#c1c0b0',Math.sin(i)*.04,.09+i*.16,0,.39-i*.06,.1,.27-i*.035,i*.65);break;
   case 'sand_garden':box('#9d9b88',0,.04,0,1.5,.08,1.3);box('#dbcfaa',0,.09,0,1.38,.03,1.18);for(let i=0;i<7;i++)box('#c5b991',0,.11,(i-3)*.15,1.23,.012,.018);leaf('#969e93',-.28,.23,.12,.25,.2,.22);leaf('#b8bcac',.35,.18,-.13,.2,.15,.18);break;
   case 'pond_lotus':cyl('#aaa995',0,.06,0,.8,.12);cyl(blue,0,.13,0,.7,.025);for(const a of[-.34,.31]){cyl('#6e9c76',a,.16,.1,.21,.025);flower(a,.1,pink,.26);}break;
   case 'pond_reeds':cyl(stone,0,.07,0,.76,.14);cyl(blue,0,.15,0,.64,.025);for(let i=0;i<5;i++){const u=(i-2)*.18;cyl('#83985d',u,.35,-.43,.015,.55);leaf('#92724b',u,.64,-.43,.03,.09,.03);}break;
   case 'waterfall':box('#a5a594',0,.1,0,1.35,.2,1.1);box(blue,0,.22,.15,1,.03,.7);for(let i=0;i<3;i++){box(i%2?'#929e91':'#b2b3a0',0,.3+i*.24,-.35,1.1-i*.22,.24,.45);box('#9cdae1',0,.43+i*.24,-.09,.25,.27,.035);}ball('#83a176',.43,.38,-.25,.16);break;
   case 'stream':for(let i=0;i<5;i++){const u=(i-2)*.3,v=Math.sin(i*1.1)*.16;box(blue,u,.06,v,.34,.06,.38);for(const side of[-1,1])leaf(stone,u,.08,v+side*.24,.14,.09,.09,i);}break;
   case 'crystal':box('#c3bbb1',0,.035,0,.8,.07,.7);for(let i=0;i<4;i++){const u=(i%2-.5)*.28,v=(Math.floor(i/2)-.5)*.25,h=.35+i*.1;cone(i%2?'#8eafd6':'#baa8d6',u,h/2+.08,v,.12,h);cone('#d4cce7',u,.13,v,.14,.2);}break;
   case 'abstract_orbit':cyl(stone,0,.08,0,.38,.16);cyl(iron,0,.32,0,.045,.48);for(let i=0;i<16;i++){const a=i*Math.PI/8;ball('#c5aa6d',Math.cos(a)*.4,.86+Math.sin(a)*.4,Math.sin(a)*.15,.055);}ball('#91b7b4',0,.86,0,.14);break;
   case 'abstract_obelisk':box(stone,0,.08,0,.7,.16,.7);box('#779eaa',0,.5,0,.23,.75,.23,Math.PI/4);cone('#b0c4c4',0,1.03,0,.18,.4);break;
   default:return false;
  }
  return true;
 }
 tree(batch,x,z,scale=1,kind='shade',detail='standard',rotation=0){
  if(this.decoration(batch,x,z,kind,rotation,detail))return;
  if(rotation%4){
   const angle=-(rotation%4)*Math.PI/2,cos=Math.cos(angle),sin=Math.sin(angle);
   const turn=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle),pose=new THREE.Quaternion(),euler=new THREE.Euler();
   const rotated=Object.create(batch);
   rotated.add=(geo,color,px,py,pz,sx,sy,sz,rx=0,ry=0,rz=0,...rest)=>{
    pose.setFromEuler(euler.set(rx,ry,rz));pose.premultiply(turn);euler.setFromQuaternion(pose);
    batch.add(geo,color,x+cos*(px-x)+sin*(pz-z),py,z-sin*(px-x)+cos*(pz-z),sx,sy,sz,euler.x,euler.y,euler.z,...rest);
   };
   this.tree(rotated,x,z,scale,kind,detail,0);return;
  }
  // Render-only upgrade: preserves tree kinds, footprint coordinates and save schema.
  if(kind===true)kind='palm';else if(kind===false)kind='shade';
  // Landmark trees remain recognizable on LOW, using two shared primitives
  // rather than generating rich foliage and then hiding it. Parks stay green.
  if(batch.lowDetail&&batch.detailGroups){
   const pine=['pine','cedar','cypress'].includes(kind);
   const color=kind==='cherry'?'#e9a8c1':kind==='jacaranda'?'#9d88cb':
    kind==='maple'?'#d38b55':kind==='palm'?'#5a9861':'#649b62';
   const trunk=.70*scale,treeWidth=(pine?.49:.60)*scale;
   batch.add(CYL,'#8a6d4e',x,trunk*.50,z,.085*scale,trunk,.085*scale,0,0,0,null,false,'lod-landmark');
   batch.add(pine?CONE:LEAF,color,x,trunk+.38*scale,z,
    treeWidth,.80*scale,treeWidth,0,0,0,null,false,'lod-landmark');
   return;
  }
  const near=detail==='near',tone=hash(x+7,z+3);
  const bark=tone>.52?'#79634b':'#927559',dark=tone>.55?'#3c784e':'#457f50';
  const mid=tone>.55?'#57935d':'#629b60',light=tone>.55?'#78ad6a':'#82b773';
  const twig=(ax,ay,az,bx,by,bz,radius,color=bark)=>{
   const direction=new THREE.Vector3(bx-ax,by-ay,bz-az),length=direction.length();
   if(length<.0001)return;
   const rotation=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP,direction.multiplyScalar(1/length)));
   batch.add(TWIG,color,x+(ax+bx)*.5*scale,(ay+by)*.5*scale,z+(az+bz)*.5*scale,
    radius*scale,length*scale,radius*scale,rotation.x,rotation.y,rotation.z,null,false,'bark');
  };
  const foliage=(color,dx,dy,dz,sx,sy,sz,rotation=0,high=near)=>{
   batch.add(high?LEAF_FINE:LEAF,color,x+dx*scale,dy*scale,z+dz*scale,sx*scale,sy*scale,sz*scale,
    0,rotation,0,null,false,'foliage');
  };
  // Eight additional large ornamental tree species, instanced and low-poly.
  const exotic={oak:1,rain:1,willow:1,cherry:1,maple:1,jacaranda:1,cedar:1,cypress:1};
  if(exotic[kind]){
   const simple=detail==='standard'||this.graphicQuality==='low';
   if(kind==='cedar'||kind==='cypress'){
    const tall=kind==='cypress'?2.20:2.04,rad=kind==='cypress'?.27:.65;
    twig(0,.04,0,0,tall,0,kind==='cypress'?.09:.14);
    for(let i=0;i<(simple?3:5);i++){
     const t=i/(simple?3:5),yy=.65+t*(tall-.66),rr=rad*(1-t*.75);
     batch.add(CONE,i%2?'#356d4c':'#4e875d',x,yy*scale,z,
      rr*scale,.86*scale,rr*scale,0,0,0,null,false,'foliage');
    }
    return;
   }
   const isRain=kind==='rain',isWillow=kind==='willow';
   const canopyY=isRain?1.65:isWillow?1.76:1.53;
   const crownR=isRain?.76:isWillow?.61:kind==='oak'?.67:.57;
   const colors=kind==='cherry'?['#eea7c4','#f4c2d6','#d98eaf']:
    kind==='maple'?['#cf743f','#e69b43','#b95d39']:
    kind==='jacaranda'?['#8e78c4','#aa97dc','#766bb7']:
    kind==='willow'?['#5a9b6c','#78b486','#4e8b61']:
    kind==='oak'?['#447e50','#699b57','#39714b']:
    ['#468056','#77a666','#4c905d'];
   twig(0,.04,0,0,canopyY-.16,0,isRain?.17:.14);
   for(const side of[-1,1]){
    twig(0,canopyY-.65,0,side*.35,canopyY-.19,.08,.067);
    if(!simple)twig(side*.3,canopyY-.22,.07,side*.64,canopyY-.02,.13,.034);
   }
   foliage(colors[0],0,canopyY,0,crownR*.95,.38,crownR*.90);
   const clumps=simple?5:9;
   for(let i=0;i<clumps;i++){
    const a=i*2.39996,ring=crownR*(i===0?.16:.58+.15*hash(i,x));
    foliage(colors[i%3],Math.cos(a)*ring,canopyY+.12+hash(i,z)*.13,
     Math.sin(a)*ring,crownR*.53,.24,crownR*.52,a);
   }
   if(isWillow)for(let i=0;i<(simple?4:7);i++){
    const a=i*TAU/(simple?4:7);
    foliage(colors[i%3],Math.cos(a)*crownR*.89,canopyY-.38,
     Math.sin(a)*crownR*.89,.14,.50,.16,a);
   }
   return;
  }
  // Building-plot landscaping remains cardinally symmetric: rotating an
  // existing lot must not change its collision-free decorative silhouette.
  if(detail==='standard'){
   if(kind==='palm'){
    twig(0,.04,0,0,1.40,0,.084,'#96734c');
    for(let n=0;n<8;n++)batch.add(PALM_FROND,n%2?mid:light,x,1.43*scale,z,.85*scale,scale,scale,
     0,n*TAU/8,0,null,false,'foliage');
    foliage('#98b368',0,1.43,0,.13,.10,.13);
   }else if(kind==='pine'){
    twig(0,.03,0,0,1.6,0,.08);
    for(let i=0;i<4;i++)batch.add(PINE_FINE,i%2?dark:mid,x,(.62+i*.27)*scale,z,
     (.49-i*.095)*scale,.66*scale,(.49-i*.095)*scale,0,0,0,null,false,'foliage');
   }else{
    if(kind!=='shrub')twig(0,.03,0,0,.88,0,kind==='banyan'?.14:.09);
    const height=kind==='shrub'?.23:kind==='banyan'?1.11:1.13;
    const radius=kind==='shrub'?.19:kind==='banyan'?.43:.31;
    const top=kind==='flower'?'#e99fb8':mid;
    foliage(kind==='flower'?'#cf859f':dark,0,height,0,radius*1.6,.34,radius*1.6,0,true);
    for(let n=0;n<4;n++){
     const a=n*Math.PI/2;
     foliage(n%2?top:light,Math.cos(a)*radius,height+.06,Math.sin(a)*radius,
      radius*.93,.25,radius*.93,0,true);
    }
   }
   return;
  }
  if(kind==='palm'){
   twig(0,.04,0,.055,1.40,-.035,.084,'#96734c');
   if(near)for(let n=0;n<5;n++)batch.add(CYL,'#b79a68',x+.02*scale,(.27+n*.20)*scale,z-.014*scale,
    .089*scale,.016*scale,.089*scale,0,0,.04,null,false,'bark');
   const fronds=near?10:7;
   for(let n=0;n<fronds;n++){
    const a=n/fronds*TAU+hash(x,z)*.27;
    batch.add(PALM_FROND,n%3===0?dark:n%2?mid:light,x+.055*scale,1.43*scale,z-.035*scale,
     (n%3===0?.92:.77)*scale,scale,scale,0,a,0,null,false,'foliage');
   }
   foliage('#98b368',.055,1.43,-.035,.13,.10,.13);
   if(near)for(let n=0;n<3;n++)foliage('#a0af57',.06+Math.cos(n*TAU/3)*.12,1.30,-.035+Math.sin(n*TAU/3)*.12,.065,.10,.065);
   return;
  }
  if(kind==='pine'){
   twig(0,.025,0,0,1.70,0,.087,'#806347');
   const crowns=near?5:3;
   for(let i=0;i<crowns;i++){
    const level=i/(crowns-1),radius=.53-level*.34,y=.59+level*.69;
    batch.add(near?PINE_FINE:CONE,i%3===0?dark:i%2?mid:'#356a4b',x,y*scale,z,
     radius*scale,(near?.62:.79)*scale,radius*scale,0,hash(x+i,z)*.4,0,null,false,'foliage');
   }
   if(near)for(let n=0;n<5;n++){const a=n*TAU/5;foliage(n%2?dark:light,Math.cos(a)*.32,.76+hash(n,x)*.32,Math.sin(a)*.32,.17,.12,.19);}
   return;
  }
  if(kind==='shrub'){
   const clumps=near?9:4;
   for(let n=0;n<clumps;n++){
    const angle=n*2.39996+hash(x,z),ring=n===0?0:.18+.13*hash(n,x),height=.19+.12*hash(z,n);
    foliage(n%3===0?dark:n%3===1?mid:light,Math.cos(angle)*ring,height,
     Math.sin(angle)*ring,.30-.055*hash(n,z),.20+.045*hash(n,x),.25,angle);
   }
   if(near)for(let n=0;n<4;n++){const a=n*TAU/4;foliage('#91bc74',Math.cos(a)*.23,.31,Math.sin(a)*.22,.09,.085,.08,a);}
   return;
  }
  if(kind==='banyan'){
   twig(0,.035,0,0,.96,0,.145);
   for(const side of [-1,1]){
    twig(side*.025,.65,0,side*.57,1.07,-.10,.066);
    if(near)twig(side*.52,1.06,-.1,side*.76,.78,-.09,.020,'#7f654a');
   }
   foliage(dark,0,1.02,0,.72,.38,.66);
   foliage(mid,-.42,1.17,-.10,.50,.39,.52);
   foliage(light,.41,1.20,.12,.49,.40,.48);
   const crowns=near?9:4;
   for(let n=0;n<crowns;n++){
    const a=n*2.399963+hash(x,z),ring=.36+.27*hash(n,z);
    foliage(n%3===0?dark:n%3===1?light:mid,Math.cos(a)*ring,1.22+.16*hash(n,x),
     Math.sin(a)*ring,.32,.26,.30,a);
   }
   return;
  }
  // Shade and flowering trees share tapered trunks and an irregular layered crown.
  twig(0,.035,0,.025,.88,.015,.10);
  for(const side of [-1,1]){
   twig(.015,.68,.01,side*.38,1.05,.045+side*.09,.052);
   if(near)twig(side*.28,.92,.02+side*.07,side*.52,1.12,.04+side*.15,.028);
  }
  const flowering=kind==='flower';
  foliage(flowering?'#b96d8b':dark,0,1.16,0,.50,.42,.44);
  const crowns=near?10:5;
  for(let n=0;n<crowns;n++){
   const a=n*2.399963+hash(x,z),ring=.24+.30*hash(n,x);
   const color=flowering?['#d987a4','#eda1bb','#efbed0','#c97f9d'][n%4]:
    [dark,mid,light,'#579367'][n%4];
   foliage(color,Math.cos(a)*ring,1.12+.24*hash(z,n),Math.sin(a)*ring,
    .28+.09*hash(x,n),.27+.055*hash(n,z),.29,a);
  }
  if(flowering&&near)for(let n=0;n<9;n++){
   const a=n*2.399963,ring=.24+.26*hash(n,x);
   foliage(n%2?'#f5d4db':'#ffe1df',Math.cos(a)*ring,1.25+.2*hash(n,z),
    Math.sin(a)*ring,.070,.065,.075,a);
  }
 }
 // Split only the static far forest into spatial batches. Every instance keeps
 // its original geometry, material, transform and picking ID. Bounds include
 // the full transformed geometry, so trees remain visible at chunk edges.
 chunkTreeFarGroup(group,cellSize=54){
  const matrix=new THREE.Matrix4();
  for(const mesh of [...group.children]){
   if(mesh.userData.farTreePartition||!mesh.isInstancedMesh||mesh.count<2||(Array.isArray(mesh.material)?mesh.material:[mesh.material]).some(material=>material.transparent))continue;
   const cells=new Map(),array=mesh.instanceMatrix.array;
   for(let i=0;i<mesh.count;i++){
    const key=Math.floor(array[i*16+12]/cellSize)+':'+Math.floor(array[i*16+14]/cellSize);
    let indices=cells.get(key);if(!indices)cells.set(key,indices=[]);indices.push(i);
   }
   if(cells.size<2)continue;
   mesh.userData.farTreePartition='bulk';mesh.userData.farTreeOriginalVisible=mesh.visible;
   for(const indices of cells.values()){
    const chunk=new THREE.InstancedMesh(mesh.geometry,mesh.material,indices.length);
    chunk.name=mesh.name;chunk.position.copy(mesh.position);chunk.quaternion.copy(mesh.quaternion);chunk.scale.copy(mesh.scale);
    chunk.matrix.copy(mesh.matrix);chunk.matrixWorld.copy(mesh.matrixWorld);chunk.matrixAutoUpdate=mesh.matrixAutoUpdate;chunk.matrixWorldAutoUpdate=mesh.matrixWorldAutoUpdate;
    chunk.layers.mask=mesh.layers.mask;chunk.visible=mesh.visible;chunk.castShadow=mesh.castShadow;chunk.receiveShadow=mesh.receiveShadow;chunk.frustumCulled=mesh.frustumCulled;chunk.renderOrder=mesh.renderOrder;
    chunk.userData={...mesh.userData,farTreePartition:'chunks',ids:indices.map(i=>mesh.userData.ids?.[i]??null)};
    chunk.instanceMatrix.setUsage(mesh.instanceMatrix.usage);
    for(let n=0;n<indices.length;n++){mesh.getMatrixAt(indices[n],matrix);chunk.setMatrixAt(n,matrix);}
    if(mesh.instanceColor){
     const colors=new Float32Array(indices.length*mesh.instanceColor.itemSize);
     for(let n=0;n<indices.length;n++)colors.set(mesh.instanceColor.array.subarray(indices[n]*mesh.instanceColor.itemSize,(indices[n]+1)*mesh.instanceColor.itemSize),n*mesh.instanceColor.itemSize);
     chunk.instanceColor=new THREE.InstancedBufferAttribute(colors,mesh.instanceColor.itemSize,mesh.instanceColor.normalized);chunk.instanceColor.setUsage(mesh.instanceColor.usage);
    }
    chunk.computeBoundingSphere();group.add(chunk);
   }
  }
  return group;
 }
 // Distant views retain the original draw-call count. Switch the existing
 // static buffers only when the detail mode changes, without rebuilding trees.
 updateTreeFarMode(group,zoomedIn){
  if(!group||group.userData.farTreeZoomedIn===zoomedIn)return;
  group.userData.farTreeZoomedIn=zoomedIn;
  const partition=zoomedIn?'chunks':'bulk';
  for(const mesh of group.children)if(mesh.userData.farTreePartition)mesh.visible=!!mesh.userData.farTreeOriginalVisible&&mesh.userData.farTreePartition===partition;
 }
 // Keep the distant forest on the GPU. Camera movement rebuilds only nearby detail.
 trees(state,cam){
 const baseKey=[state.version,this.buildKey,state.city,state.landscapeVersion||0,this.graphicQuality].join(':');
 if(this.treeState!==state||this.treeBaseKey!==baseKey){
  this.treeState=state;this.treeBaseKey=baseKey;this.treeKey='';this.disposeGroup(this.treeGroup);
  this.landscapePicks=new Map();this.treeRecords=[];this.treeRecordCells=new Map();this.treePlantedRecords=[];
  this.treeHiddenIds=new Set();this.farTreeInstances=new Map();
  const b=new Batch(),hidden=new Set(state.hiddenAutoTrees||[]);let pickId=0;
  const clear=(x,z)=>{
   const ix=Math.floor(x),iz=Math.floor(z);
   if(ix<1||iz<1||ix>=299||iz>=299)return false;
   if(state.city==='phuket'&&this.islandOutward(x,z)>-2.8||state.city==='bangkok'&&Math.abs(x-(125+Math.sin(z*.047)*5))<6)return false;
   for(let yy=iz-1;yy<=iz+1;yy++)for(let xx=ix-1;xx<=ix+1;xx++){const index=yy*300+xx;if(state.footprint[index]>=0||state.buildGrid[index]>=0)return false;}
   return true;
  };
  this.treeClear=clear;
  const biomeTrees={phuket:['palm','palm','rain','shade','banyan','flower','shrub'],bangkok:['rain','banyan','willow','shade','flower','jacaranda','oak'],chiangmai:['pine','cedar','oak','shade','flower','cherry','cypress'],korat:['shade','oak','rain','shrub','maple','flower','banyan'],london:['oak','willow','maple','shade','cherry','cypress','rain']};
  const species=biomeTrees[state.city]||biomeTrees.korat;
  this.treeShrubColors=state.city==='chiangmai'?['#487e58','#64976a','#7da67c']:state.city==='korat'?['#77965d','#91a66c','#acb478']:state.city==='phuket'?['#4e9470','#69a77b','#8bb895']:['#548b65','#78a57c','#91b695'];
  this.treeFlowerColors=state.city==='chiangmai'?['#e9b1d4','#b5a4d9','#f6c4cf']:state.city==='korat'?['#f0cd82','#e8a4b0','#eac18d']:['#e8a4c0','#d6b6ec','#f1c77e'];
  const add=record=>{
   record.id=++pickId;this.treeRecords.push(record);
   this.landscapePicks.set(record.id,record.item?{item:record.item}:{auto:true,x:record.x,y:record.z,kind:record.kind,rotation:record.rotation});
   const key=Math.floor(record.x/18)+':'+Math.floor(record.z/18);let cell=this.treeRecordCells.get(key);if(!cell)this.treeRecordCells.set(key,cell=[]);cell.push(record);
   if(record.item)this.treePlantedRecords.push(record);
   this.renderTreeRecord(b,record,false);
  };
  const xMin=state.city==='phuket'?112:2;
  for(let z=2;z<298;z+=2.7)for(let x=xMin;x<298;x+=2.7){
   const grove=hash(Math.floor(x/14)+23,Math.floor(z/14)+57);
   if(hash(x,z)<(grove>.53?.56:.82))continue;
   const tx=x+hash(z,x)*1.8,tz=z+hash(x+7,z)*1.8,ix=Math.floor(tx),iz=Math.floor(tz);
   if(!clear(tx,tz)||hidden.has(iz*300+ix))continue;
   const variety=hash(tx+12,tz+3);let kind=species[Math.min(species.length-1,Math.floor(variety*species.length))];
   if(state.city==='phuket'&&this.islandOutward(tx,tz)>-14&&variety>.25)kind='palm';
   if(state.city==='bangkok'&&Math.abs(tx-(125+Math.sin(tz*.047)*5))<14&&variety>.38)kind='willow';
   add({x:tx,z:tz,kind,scale:(kind==='shrub'?.46:.67)+hash(tx,tz)*(kind==='banyan'?.75:.48),rotation:state.autoTreeRotations?.[iz*300+ix]||0});
  }
  for(const t of state.plantedTrees||[]){
   if(!Number.isFinite(t.x)||!Number.isFinite(t.y)||t.x<0||t.y<0||t.x>=300||t.y>=300)continue;
   const scale=t.kind==='shrub'?.72:t.kind==='banyan'?1.30:['oak','rain','willow','cherry','maple','jacaranda'].includes(t.kind)?1.24:['cedar','cypress'].includes(t.kind)?1.20:t.kind==='palm'?1.12:1.04;
   add({x:t.x,z:t.y,kind:t.kind,scale,rotation:t.rotation||0,item:t});
  }
  this.treeFarGroup=this.chunkTreeFarGroup(b.build());this.treeDetailGroup=new THREE.Group();this.treeGroup.add(this.treeFarGroup,this.treeDetailGroup);
  for(const mesh of this.treeFarGroup.children){
   mesh.userData.farTreeMatrices=mesh.instanceMatrix.array.slice();
   mesh.userData.ids.forEach((id,index)=>{if(id==null)return;let entries=this.farTreeInstances.get(id);if(!entries)this.farTreeInstances.set(id,entries=[]);entries.push({mesh,index});});
  }
 }
 const zoomedIn=(cam.z??1)>=.75;this.updateTreeFarMode(this.treeFarGroup,zoomedIn);
 const cellX=zoomedIn?Math.floor(cam.x/18):'all',cellZ=zoomedIn?Math.floor(cam.y/18):'all';
 const key=[baseKey,cellX,cellZ].join(':');if(key===this.treeKey)return;this.treeKey=key;
 const near=[],radius=this.graphicQuality==='veryHigh'?42:27;
 if(zoomedIn){
  for(let x=Math.floor((cam.x-radius)/18);x<=Math.floor((cam.x+radius)/18);x++)for(let z=Math.floor((cam.y-radius)/18);z<=Math.floor((cam.y+radius)/18);z++)
   for(const record of this.treeRecordCells.get(x+':'+z)||[])if(!(record.item&&this.graphicQuality==='veryHigh')&&Math.hypot(record.x-cam.x,record.z-cam.y)<radius)near.push(record);
  if(this.graphicQuality==='veryHigh')near.push(...this.treePlantedRecords);
 }
 near.sort((a,b)=>a.id-b.id);
 const hidden=new Set(near.map(record=>record.id)),changed=new Map();
 const mask=(id,hide)=>{
  for(const {mesh,index}of this.farTreeInstances.get(id)||[]){
   const offset=index*16,array=mesh.instanceMatrix.array;
   if(hide){array.fill(0,offset,offset+16);array[offset+15]=1;}
   else array.set(mesh.userData.farTreeMatrices.subarray(offset,offset+16),offset);
   const range=changed.get(mesh);if(range){range[0]=Math.min(range[0],offset);range[1]=Math.max(range[1],offset+16);}else changed.set(mesh,[offset,offset+16]);
  }
 };
 for(const id of this.treeHiddenIds)if(!hidden.has(id))mask(id,false);
 for(const id of hidden)if(!this.treeHiddenIds.has(id))mask(id,true);
 for(const [mesh,[start,end]]of changed){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(start,end-start);mesh.instanceMatrix.needsUpdate=true;}
 this.treeHiddenIds=hidden;this.disposeGroup(this.treeDetailGroup);
 if(near.length){const detail=new Batch();for(const record of near)this.renderTreeRecord(detail,record,true);this.treeDetailGroup.add(detail.build());}
 }
 renderTreeRecord(batch,record,near){
 const {x,z,kind,scale,rotation,id,item}=record;batch.pickId=id;
 if(item){if(!this.decoration(batch,x,z,kind,rotation,near?'near':'far'))this.tree(batch,x,z,scale,kind,near?'near':'far',rotation);}
 else this.tree(batch,x,z,scale,kind,near?'near':'far',rotation);
 batch.pickId=null;
 if(item||!near||hash(x+31,z+7)<.44)return;
 for(let k=0;k<3;k++){
  const angle=k*2.39996+hash(x+1,z)*6.2832,rad=.34+.40*hash(x+k,z+4),px=x+Math.cos(angle)*rad,pz=z+Math.sin(angle)*rad;
  if(!this.treeClear(px,pz))continue;
  const color=this.treeShrubColors[(k+Math.floor(hash(x,z+2)*3))%this.treeShrubColors.length],size=.15+.08*hash(px,pz);
  batch.add(HEDGE_LEAF,color,px,.15,pz,size,.13,size,0,angle,0,null,false,'foliage');
  if(k===1||hash(px+8,pz)>.76){
   const color=this.treeFlowerColors[(k+Math.floor(hash(px,pz+9)*3))%this.treeFlowerColors.length];
   for(let petal=0;petal<4;petal++){const a=petal*TAU/4;batch.add(FLOWER_PETAL,color,px+Math.cos(a)*.085,.286,pz+Math.sin(a)*.085,.052,.022,.041,0,a,0,null,false,'flower');}
  }
 }
 }

 pickLandscapes(x,y){
  if(!this.treeGroup.visible||!this.landscapePicks)return [];
  this.ndc.set(x/this.w*2-1,1-y/this.h*2);this.ray.setFromCamera(this.ndc,this.camera);
  const blocker=this.ray.intersectObjects(this.buildingGroup.children,true)[0];
  const candidates=[],seen=new Set();
  // A single prop can create dozens of primitive intersections: de-duplicate
  // by the original saved item, not by InstancedMesh or surface triangle.
  for(const hit of this.ray.intersectObjects(this.treeGroup.children,true)){
   if(hit.object.userData.farTreePartition&&hit.object.visible===false)continue;
   const choice=this.landscapePicks.get(hit.object.userData.ids?.[hit.instanceId]);
   if(!choice)continue;
   if(blocker&&blocker.distance<hit.distance-.01&&!choice.item)continue;
   const id=choice.item||('auto:'+choice.x+':'+choice.y);
   if(seen.has(id))continue;
   seen.add(id);candidates.push(choice);
   if(candidates.length>=32)break;
  }
  return candidates;
 }
 pickLandscape(x,y){return this.pickLandscapes(x,y)[0]||null;}
 // Clearing all three road layers is essential after destruction:
 // permanent meshes, ghost preview meshes, and the traffic heat overlay.
 // Otherwise a paused game can display a stale asphalt-coloured heat tile.
 invalidateRoads(){
  this.roadKey='';this.previewKey='';this.heatAt=-Infinity;
  this.disposeGroup(this.previewGroup);
  if(this.heatGroup)this.disposeGroup(this.heatGroup);
 }
 makeRoads(state,ROADS,junction,previewOnly=false){this.disposeGroup(this.roadGroup);this.disposeGroup(this.signalGroup);this.signals=[];const batch=new Batch(),line=new Batch();const roadWidths={small:ROADS.small.visualWidth||1.175,medium:ROADS.medium.visualWidth||2.35,large:ROADS.large.visualWidth||3.72};
 this.carRoadWidths=roadWidths;
 // Premium eight-lane road: the same 3.72-unit carriageway, with no median.
 // Visual finish only; no change to lane offsets, road links or traffic logic.
 const PREMIUM_CONCRETE='#555957',CONCRETE_JOINT='#4e5250',PREMIUM_LANE='#f0ede4',PREMIUM_CENTER='#d6b36a',PREMIUM_EDGE='#cfd0ca';
 const layouts=new Map(),hidden=new Set(),nearby=new Map(),edgeKey=(a,b)=>a<b?a+':'+b:b+':'+a;
 const rawTerminalEnds=junction.turnarounds?.(state,junction.details)||new Map(),terminalEnds=junction.roadArtTerminals?.(state,rawTerminalEnds)||rawTerminalEnds,terminalCuts=junction.turnaroundPaintCuts?.(terminalEnds)||new Map(),surfaceCuts=junction.roadArtSurfaceCuts?.(terminalEnds)||new Map();
 if(junction.details)for(const [node]of state.roads){const d=junction.details(node);for(const [a,b]of d.hiddenEdges)hidden.add(edgeKey(a,b));if(d.arms.length>=3||d.bend)layouts.set(node,junction.roadArtLayout?.(d)||d);}
 for(const layout of layouts.values())for(let xx=Math.floor(layout.x-layout.halfX-2);xx<=Math.ceil(layout.x+layout.halfX+2);xx++)for(let zz=Math.floor(layout.y-layout.halfY-2);zz<=Math.ceil(layout.y+layout.halfY+2);zz++){const key=zz*300+xx;if(!nearby.has(key))nearby.set(key,[]);nearby.get(key).push(layout);}
 const paint=new Map();
 const ribbon=(points,color,thickness=.025,height=.118)=>{points=points.filter((p,i)=>!i||Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])>1e-7);if(points.length<2)return;points=points.map(p=>[...p]);for(const [end,next]of [[0,1],[points.length-1,points.length-2]]){const dx=points[end][0]-points[next][0],dz=points[end][1]-points[next][1],length=Math.hypot(dx,dz)||1;points[end][0]+=dx/length*.003;points[end][1]+=dz/length*.003;}if(!paint.has(color))paint.set(color,[]);const vertices=paint.get(color),pairs=[];
 for(let k=0;k<points.length;k++){const prev=points[Math.max(0,k-1)],p=points[k],next=points[Math.min(points.length-1,k+1)],ax=p[0]-prev[0],az=p[1]-prev[1],bx=next[0]-p[0],bz=next[1]-p[1],al=Math.hypot(ax,az)||1,bl=Math.hypot(bx,bz)||1,n1=k?[-az/al,ax/al]:[-bz/bl,bx/bl],n2=k<points.length-1?[-bz/bl,bx/bl]:n1;let nx=n1[0]+n2[0],nz=n1[1]+n2[1],length=Math.hypot(nx,nz)||1;nx/=length;nz/=length;const scale=thickness*.5/Math.max(.5,nx*n2[0]+nz*n2[1]);pairs.push([[p[0]+nx*scale,height,p[1]+nz*scale],[p[0]-nx*scale,height,p[1]-nz*scale]]);}
 for(let k=1;k<pairs.length;k++){const [a,b]=pairs[k-1],[c,d]=pairs[k];vertices.push(...a,...c,...b,...b,...c,...d);}
 };
 const stroke=(ax,az,bx,bz,color,thickness=.025,height=.118)=>ribbon([[ax,az],[bx,bz]],color,thickness,height);
 const dashedRibbon=(points,color,width)=>{let distance=0,run=[];for(let k=1;k<points.length;k++){const a=points[k-1],b=points[k],length=Math.hypot(b[0]-a[0],b[1]-a[1]);let used=0;while(used<length-1e-9){const phase=distance%1,on=phase<.45,step=Math.min(length-used,(on?.45:1)-phase);if(step<1e-9){distance+=1e-8;continue;}const p=[a[0]+(b[0]-a[0])*used/length,a[1]+(b[1]-a[1])*used/length];used+=step;const q=[a[0]+(b[0]-a[0])*used/length,a[1]+(b[1]-a[1])*used/length];if(on){if(!run.length)run.push(p);run.push(q);}else if(run.length){ribbon(run,color,width);run=[];}distance+=step;}}if(run.length)ribbon(run,color,width);};
 const cutInterval=(x,z,dx,dz,l)=>{let a=0,b=1;for(const [start,delta,lo,hi]of [[x,dx,l.x-l.halfX,l.x+l.halfX],[z,dz,l.y-l.halfY,l.y+l.halfY]]){if(Math.abs(delta)<1e-9){if(start<lo||start>hi)return null;}else{const t0=(lo-start)/delta,t1=(hi-start)/delta;a=Math.max(a,Math.min(t0,t1));b=Math.min(b,Math.max(t0,t1));}}return b>a?[a,b]:null;};

 for(const [i,r]of state.roads){const x=i%300,z=Math.floor(i/300),w=roadWidths[r.type];if(!r.links.size)batch.box(r.type==='large'?PREMIUM_CONCRETE:'#424f55',x,.062,z,w,.12,w);for(const j of r.links){if(j<i||!state.roads.has(j)||hidden.has(edgeKey(i,j)))continue;const nx=j%300,nz=Math.floor(j/300),dx=nx-x,dz=nz-z,len=Math.hypot(dx,dz),angle=-Math.atan2(dz,dx),mx=(x+nx)/2,mz=(z+nz)/2,neighbor=state.roads.get(j),segmentWidth=Math.max(w,neighbor?roadWidths[neighbor.type]||w:w);let widthA=w,widthB=neighbor?roadWidths[neighbor.type]||w:w,intervals=[[0,1]];const around=[...new Set([...(nearby.get(i)||[]),...(nearby.get(j)||[])])];
 for(const layout of around){const axis=Math.abs(dx)>Math.abs(dz)?0:1,center=axis===0?mx-layout.x:mz-layout.y,dir=axis===0?(center>=0?0:2):(center>=0?1:3),arm=layout.arms.find(a=>a.dir===dir),aligned=axis===0?Math.abs(z-layout.y)<.01:Math.abs(x-layout.x)<.01;if(aligned&&arm){widthA=widthB=arm.width;const cut=cutInterval(x,z,dx,dz,layout);if(cut){const pieces=[];for(const [lo,hi]of intervals){if(cut[1]<=lo||cut[0]>=hi)pieces.push([lo,hi]);else{if(cut[0]>lo)pieces.push([lo,cut[0]]);if(cut[1]<hi)pieces.push([cut[1],hi]);}}intervals=pieces;}}}
 const surfaceCut=surfaceCuts.get(edgeKey(i,j));if(surfaceCut)intervals=intervals.flatMap(([lo,hi])=>junction.trimTurnaroundPaint(lo,hi,surfaceCut));
 const parts=widthA===widthB?1:12;for(const [lo,hi]of intervals)for(let part=0;part<parts;part++){const a=lo+(hi-lo)*part/parts,b=lo+(hi-lo)*(part+1)/parts,t=(a+b)/2,sw=widthA+(widthB-widthA)*t,cx=x+dx*t,cz=z+dz*t,overlap=(around.length||surfaceCut?.length)?.002:.04;batch.box('#c9c8b5',cx,.015,cz,len*(b-a)+overlap,.08,sw+.28,angle);batch.box(r.type==='large'&&neighbor?.type==='large'?PREMIUM_CONCRETE:'#47565c',cx,.075,cz,len*(b-a)+overlap,.055,sw,angle);}
 const axisX=dx/len,axisZ=dz/len,perpX=-axisZ,perpZ=axisX,capA=Math.max(1,(Object.values(ROADS).find(t=>Math.abs((t.visualWidth||t.width)-widthA)<.01)?.lanes||ROADS[r.type].lanes)/2),capB=Math.max(1,(Object.values(ROADS).find(t=>Math.abs((t.visualWidth||t.width)-widthB)<.01)?.lanes||ROADS[neighbor.type].lanes)/2),lanes=Math.max(capA,capB);
 // Mark the surviving road intervals right up to the shared junction boundary.
 // Never suppress a whole grid link merely because it is near a junction.
 for(const [lo,hi]of intervals){const guide=(oa,ob,color,dashed=false)=>{const point=t=>{const off=oa+(ob-oa)*t;return[x+dx*t+perpX*off,z+dz*t+perpZ*off];};const edge=Math.abs(Math.abs(oa)-widthA/2)<1e-7,ranges=edge?[[lo,hi]]:junction.trimTurnaroundPaint?.(lo,hi,terminalCuts.get(edgeKey(i,j)))||[[lo,hi]];for(const [l,h]of ranges){if(!dashed){ribbon([point(l),point(h)],color,color==='#ead78c'||color===PREMIUM_CENTER?.018:.025);continue;}
 const origin=x*axisX+z*axisZ,start=origin+l*len,end=origin+h*len;for(let dash=Math.floor(start);dash<end;dash++){const a=Math.max(start,dash),b=Math.min(end,dash+.45);if(b>a)ribbon([point((a-origin)/len),point((b-origin)/len)],color,.025);}}};
 const premium=r.type==='large'&&neighbor?.type==='large'&&
  Math.abs(widthA-roadWidths.large)<.02&&Math.abs(widthB-roadWidths.large)<.02;
  for(const sign of [-1,1]){
   guide(.035*sign,.035*sign,premium?PREMIUM_CENTER:'#ead78c');
   guide(widthA/2*sign,widthB/2*sign,premium?PREMIUM_EDGE:'#dce3d8');
   for(let k=1;k<lanes;k++)guide(Math.min(widthA/2-.1,k*widthA/(capA*2))*sign,Math.min(widthB/2-.1,k*widthB/(capB*2))*sign,premium?PREMIUM_LANE:'#dce3d8',true);
  }}
 // Subtle joint every third intact link, underneath lane paint; no extra road width.
 // Skip corners and intersections so joints cannot cut through junction surfaces.
 if(r.type==='large'&&neighbor?.type==='large'&&around.length===0&&intervals.length===1&&
    Math.abs(intervals[0][0])<1e-8&&Math.abs(intervals[0][1]-1)<1e-8&&
    (Math.abs(dx)>.5?Math.min(x,nx):Math.min(z,nz))%3===0){
  const across=Math.min(widthA,widthB)*.5-.045,ex=mx+perpX*across,ez=mz+perpZ*across;
  stroke(ex,ez,mx-perpX*across,mz-perpZ*across,CONCRETE_JOINT,.010,.114);
 }

 }
 if(junction(i)>=3||layouts.has(i)){const layout=layouts.get(i);if(layout){
 const premiumLayout=layout.arms.length>=2&&layout.arms.every(a=>Math.abs(a.width-roadWidths.large)<.02);
 const shape=new THREE.Shape();layout.polygon.forEach(([px,pz],index)=>index?shape.lineTo(px,-pz):shape.moveTo(px,-pz));shape.closePath();const geometry=new THREE.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2);batch.add(geometry,premiumLayout?PREMIUM_CONCRETE:'#47565c',x,.105,z,1,1,1);
 for(const edge of layout.borders){const points=edge.map(([px,pz])=>[x+px,z+pz]);ribbon(points,'#c9c8b5',.28,.08);ribbon(points,premiumLayout?PREMIUM_EDGE:'#dce3d8',.025);}
 if(layout.bend){const a=layout.ports[0],b=layout.ports[1],capA=Math.max(1,(Object.values(ROADS).find(t=>Math.abs(t.visualWidth-a.width)<.01)?.lanes||2)/2),capB=Math.max(1,(Object.values(ROADS).find(t=>Math.abs(t.visualWidth-b.width)<.01)?.lanes||2)/2);
 const guide=(oa,ob,color,dashed=false)=>{const points=junction.roadArtBendGuide?.(layout,oa,ob)||[];if(dashed)dashedRibbon(points,color,.025);else ribbon(points,color,.018);};
 for(const sign of [-1,1]){guide(.035*sign,.035*sign,premiumLayout?PREMIUM_CENTER:'#ead78c');for(let k=1;k<Math.max(capA,capB);k++)guide(Math.min(a.width/2-.1,k*a.width/(capA*2))*sign,Math.min(b.width/2-.1,k*b.width/(capB*2))*sign,premiumLayout?PREMIUM_LANE:'#dce3d8',true);}}

 for(const port of layout.ports){if(layout.bend)continue;
 const [vx,vz]=[[1,0],[0,1],[-1,0],[0,-1]][port.dir],px=-vz,pz=vx,ww=port.width,offset=port.extent+.13;
 line.box(premiumLayout?PREMIUM_LANE:'#edf0df',x+vx*offset+px*ww/4,.115,z+vz*offset+pz*ww/4,.075,.012,Math.max(.2,ww/2-.12),-Math.atan2(vz,vx));
 // Compact zebra crossing inside the stop bar; markings never affect routing.
 const across=ww/2-.12,crossAt=port.extent-.28;
 for(let stripe=-across+.09;stripe<across;stripe+=.23){
  line.box(premiumLayout?PREMIUM_LANE:'#f1eddb',x+vx*crossAt+px*stripe,.12,z+vz*crossAt+pz*stripe,.38,.01,.12,-Math.atan2(vz,vx));
 }
 const sx=x+vx*offset+px*(ww/2+.3),sz=z+vz*offset+pz*(ww/2+.3);
 const incoming=(port.dir+2)%4;
 if(state.signals.get(i)?.mode==='smart'){
  const beacon=addCyberSignal(batch,this.signalGroup,sx,sz,-px,-pz);
  this.signals.push({node:i,incoming,beacon});
 }else{
  const bulbs=addClassicSignal(batch,this.signalGroup,sx,sz,vx,vz);
  this.signals.push({node:i,incoming,bulbs});
 }
 }
 }else{const junctionWidth=Math.max(w,...[...r.links].map(n=>roadWidths[state.roads.get(n)?.type]||w));batch.box(r.type==='large'?PREMIUM_CONCRETE:'#47565c',x,.081,z,junctionWidth,.055,junctionWidth);}}

 }
 const capGeometries=new Map();
 if(terminalEnds.size)for(const [node,e]of terminalEnds){
  if(!state.roads.has(node))continue;
  const large=state.roads.get(node).type==='large',arc=junction.roadArtTerminalArc?.(e)||[];
  if(arc.length<3)continue;
  for(const margin of [.14,0]){
   const key=[e.direction,e.width,e.depth,e.parallelCap?e.reach:0,margin].join(':');let geo=capGeometries.get(key);
   if(!geo){const points=junction.roadArtTerminalArc(e,margin),shape=new THREE.Shape();points.forEach(([x,z],i)=>i?shape.lineTo(x-e.x,-(z-e.y)):shape.moveTo(x-e.x,-(z-e.y)));shape.closePath();geo=new THREE.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);capGeometries.set(key,geo);}
   batch.add(geo,margin?'#c9c8b5':large?PREMIUM_CONCRETE:'#47565c',e.x,margin?.055:.104,e.y,1,1,1);
  }
  ribbon(arc,large?PREMIUM_EDGE:'#dce3d8',.025);for(const guide of e.paint||[])dashedRibbon(guide,large?PREMIUM_LANE:'#dce3d8',.025);
 }
 this.roadGroup.add(batch.build(false),line.build(false));
 // A few merged meshes keep paving/curbs cheap even along long city roads.
 const streetSurfaces=new Map(),roadside=this.parking?.roadsideVisuals?.(state,junction.details)||[];
 for(const face of roadside){
  const key=face.color+':'+face.role;if(!streetSurfaces.has(key))streetSurfaces.set(key,{...face,vertices:[]});
  const out=streetSurfaces.get(key).vertices,points=face.points.map(p=>[...p]);let area=0;
  for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length];area+=a[0]*b[1]-a[1]*b[0];}if(area>0)points.reverse();
  const grade=face.grade;
  const top=points.map(([x,z])=>{
   if(!grade)return [x,face.height,z];
   // Match the parking asphalt at the lot and meet the street at its lip.
   const distance=(x-grade.x)*grade.nx+(z-grade.y)*grade.ny;
   const progress=Math.max(0,Math.min(1,(distance-grade.start)/(grade.end-grade.start)));
   const lotHeight=.0715;
   return [x,lotHeight+(face.height-lotHeight)*progress,z];
  });
  const bottom=top.map(([x,y,z])=>[x,y-face.thickness,z]);
  for(let i=2;i<top.length;i++)out.push(...top[0],...top[i-1],...top[i]);
  for(let i=0;i<top.length;i++){const j=(i+1)%top.length;out.push(...top[i],...bottom[i],...top[j],...top[j],...bottom[i],...bottom[j]);}
 }
 for(const surface of streetSurfaces.values()){
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(surface.vertices,3));geometry.computeVertexNormals();
  const material=new THREE.MeshStandardMaterial({color:surface.color,roughness:.94,metalness:0,side:THREE.DoubleSide});
  const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;mesh.userData.baseColor=surface.color;
  mesh.userData.nightRole=surface.role==='driveway'?'night-asphalt':'night-lot-base';this.roadGroup.add(mesh);
 }


 // Rounded shadow-casting hedges and raised flowers are instanced by colour; no
 // per-frame animation or dynamic lights. Their full bounds clear driveways.
 const hedges=new Batch(),petals=['#d97da2','#b28dd1','#e6bb56','#e89d78'],greens=['#477b50','#568c57','#65975d','#73a563'];
 for(const p of roadside.plants||[]){
  const acrossX=-p.uy,acrossZ=p.ux,lobes=[];
  for(let n=0;n<4;n++){
   const jitter=(((p.seed>>>(n*3))&7)-3)*.004,along=[-.28,-.09,.11,.29][n]+jitter;
   const cross=(((p.seed>>>(n*3+2))&3)-1.5)*.010;
   const x=p.x+p.ux*along+acrossX*cross,z=p.y+p.uy*along+acrossZ*cross;
   const radius=n===0||n===3?.145:.165,height=.105+((p.seed>>>(n*2))&3)*.009,y=.245+((p.seed>>>(n+8))&3)*.009;
   hedges.add(HEDGE_LEAF,greens[(n+(p.seed>>>6))%4],x,y,z,radius,height,.12,0,p.angle,0,null,false,'foliage');
   lobes.push({x,z,top:y+height});
  }
  if(p.flower)for(const n of [1,3]){
   const l=lobes[n],color=petals[(p.seed>>>8)%4],y=l.top+.014;
   for(let k=0;k<5;k++){const a=k*Math.PI*2/5+(p.seed%7)*.3;hedges.add(FLOWER_PETAL,color,l.x+Math.cos(a)*.038,y,l.z+Math.sin(a)*.038,.034,.014,.027,0,-a,0,null,false,'flower');}
   hedges.add(FLOWER_PETAL,'#d5b55e',l.x,y+.010,l.z,.022,.010,.022,0,0,0,null,false,'flower');
  }
 }
 if(roadside.plants?.length){const group=hedges.build(true);group.userData.roadsidePlants=true;this.roadGroup.add(group);}
 for(const [color,positions]of paint){if(!positions.length)continue;const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();const material=new THREE.MeshStandardMaterial({color,roughness:.83,metalness:0,side:THREE.DoubleSide});const mesh=new THREE.Mesh(geometry,material);mesh.receiveShadow=true;mesh.userData.baseColor=color;mesh.userData.nightRole=color===CONCRETE_JOINT?'night-asphalt':'road-marking';this.roadGroup.add(mesh);}
 if(previewOnly)return;
 // Customs-style checkpoints are decorative; all four original road gates and traffic rules remain unchanged.
 // The actual offices, lifted arms, canopies and nighttime LEDs are added after rebuilding the lamp group.
 // Decorative street lighting; no changes to roads, routing or collision.
 this.disposeGroup(this.lampGroup);this.streetGlow=null;this.streetCoronas=null;
 const poles=new Batch(),spots=[];
 const blockedAccess=[];
 for(const building of state.buildings.values())for(const access of building.access||[])blockedAccess.push([access.x-.5,access.y-.5]);
 const lampConflicts=(lx,lz)=>blockedAccess.some(([ax,az])=>Math.hypot(lx-ax,lz-az)<1.45);
 for(const [node,road] of state.roads){
  if(spots.length>=2500||road.links.size!==2||junction(node)!==2)continue;
  const x=node%300,z=Math.floor(node/300),links=[...road.links],a=links[0],b=links[1];
  const horiz=Math.floor(a/300)===z&&Math.floor(b/300)===z&&(a-node)*(b-node)<0;
  const vert=a%300===x&&b%300===x&&(Math.floor(a/300)-z)*(Math.floor(b/300)-z)<0;
  // Six-tile spacing adds coverage while retaining the previous 2,500 cap.
  if(!horiz&&!vert||horiz&&x%6!==0||vert&&z%6!==0)continue;
  const baseSign=(Math.floor(x/6)+Math.floor(z/6))%2?1:-1;
  // Keep street lamps visually in the carriageway / verge band, not deep on
  // the sidewalk, and never let them block building access points.
  const offset=Math.max(.28,(ROADS[road.type]?.visualWidth||1.175)/2-.06);
  let chosen=null;
  for(const sign of [baseSign,-baseSign]){
   const px=x+(vert?sign*offset:0),pz=z+(horiz?sign*offset:0);
   const hx=px-(vert?sign*.31:0),hz=pz-(horiz?sign*.31:0);
   if(lampConflicts(px,pz)||lampConflicts(hx,hz))continue;
   chosen={px,pz,hx,hz};break;
  }
  if(!chosen)continue;
  const {px,pz,hx,hz}=chosen;
  poles.add(CYL,'#536b73',px,.76,pz,.035,1.52,.035);
  poles.box('#667980',(px+hx)/2,1.49,(pz+hz)/2,vert?.37:.08,.055,horiz?.37:.08);
  poles.add(STREET_LAMP_LENS,'#d4d5bf',hx,1.46,hz,.12,.09,.12);
  poles.add(STREET_LAMP_LENS,'#ffdfa0',hx,1.46,hz,.123,.093,.123,0,0,0,null,true);
  const span=road.type==='large'?5.0:road.type==='medium'?3.8:2.4;
  spots.push({hx,hz,vertical:vert,span,
   poolX:hx-(vert?Math.sign(px-x)*offset*.5:0),poolZ:hz-(horiz?Math.sign(pz-z)*offset*.5:0)});
 }
 if(spots.length){
  this.lampGroup.add(poles.build(false));
  const mat=softLightMaterial('#ffe8bd');
  const halos=new THREE.InstancedMesh(SOFT_LIGHT_GROUND,mat,spots.length),d=new THREE.Object3D();
  const coronas=new THREE.InstancedMesh(SOFT_LIGHT_BILLBOARD,softLightMaterial('#fff0d1',true),spots.length);
  for(let i=0;i<spots.length;i++){
   const p=spots[i];d.position.set(p.poolX,.151,p.poolZ);d.rotation.set(0,p.vertical?Math.PI/2:0,0);d.scale.set(6.3,1,p.span);d.updateMatrix();halos.setMatrixAt(i,d.matrix);
   d.position.set(p.hx,1.46,p.hz);d.rotation.set(0,0,0);d.scale.set(.48,.48,1);d.updateMatrix();coronas.setMatrixAt(i,d.matrix);
  }
  halos.instanceMatrix.needsUpdate=true;halos.computeBoundingSphere();halos.renderOrder=1;
  coronas.instanceMatrix.needsUpdate=true;coronas.computeBoundingSphere();coronas.renderOrder=2;
  halos.visible=false;coronas.visible=false;
  this.streetGlow=halos;this.streetCoronas=coronas;this.lampGroup.add(halos,coronas);
 }
 this.buildBorderCheckpoints(state);
 this.lastGlow=-1;this.lastWet=-1;this.lastRoadSun=-1;this.lastNightVisibility=-1;
}

 buildBorderCheckpoints(state){
  // Four fixed customs stations, outside the usable city plots. No physics or
  // traffic signal is involved: raised barrier arms never block a vehicle.
  const model=new Batch(),lights=new Batch();
  for(let n=0;n<state.gates.length;n++){
   const node=state.gates[n],baseX=node%300,baseZ=Math.floor(node/300);
   const inward=baseZ===0?[0,1]:baseX===299?[-1,0]:baseZ===299?[0,-1]:[1,0];
   const normal=[-inward[1],inward[0]],angle=inward[0]?Math.PI/2:0;
   const place=(side,forward)=>({x:baseX+normal[0]*side+inward[0]*forward,
    z:baseZ+normal[1]*side+inward[1]*forward});
   const box=(batch,color,side,forward,y,width,height,depth,lit=false)=>{
    const p=place(side,forward);batch.box(color,p.x,y,p.z,width,height,depth,angle,null,lit,lit?'night-checkpoint':'matte');
   };
   // High, open canopy and modest roadside passport-control offices.
   for(const side of [-1,1]){
    box(model,'#53636a',side*2.72,-.12,1.30,.17,2.60,.20);
    box(model,'#c7d5d8',side*3.55,-2.25,.90,2.16,1.78,2.25);
    box(model,'#284956',side*3.55,-2.25,1.92,2.39,.24,2.50);
    box(model,'#305c70',side*3.55,-1.04,1.06,1.58,.79,.052);
    box(model,'#a7d7d9',side*3.55,-1.006,1.10,1.27,.51,.021);
    box(model,'#50666f',side*3.55,-3.39,.74,1.55,.68,.045);
    box(model,'#f5ce89',side*3.55,-1.019,1.15,1.18,.30,.026);
    box(lights,'#ffe8ad',side*3.55,-.97,1.18,1.28,.11,.055,true);
    box(lights,'#62d5ea',side*3.55,-2.25,2.055,1.63,.043,.16,true);
    // Barrier pivot and a raised red/white arm on each approaching lane.
    box(model,'#e5d6b5',side*1.81,.84,.59,.28,1.08,.32);
    box(model,'#293e47',side*1.81,.84,1.17,.31,.18,.35);
    const tilt=.98,dx=-side*Math.cos(tilt),dy=Math.sin(tilt);
    for(let k=0;k<7;k++){
     const t=(k+.5)*.21,p=place(side*1.81+dx*t,.84);
     const color=k%2?'#d85244':'#f3f2e6';
     if(n%2)model.add(BOX,color,p.x,1.23+dy*t,p.z,.115,.11,.24,side>0?-.62:.62,0,0);
     else model.add(BOX,color,p.x,1.23+dy*t,p.z,.24,.11,.115,0,0,side>0?2.16:.98);
    }
    box(lights,'#79e99d',side*1.81,.84,1.48,.20,.22,.11,true);
   }
   box(model,'#f3f0e5',0,-.10,2.60,6.07,.16,1.86);
   box(model,'#244650',0,-.10,2.76,6.24,.21,2.03);
   box(model,'#174d59',0,.93,2.32,3.85,.55,.17);
   box(model,'#e9dac0',0,.935,2.29,2.85,.21,.19);
   box(lights,'#77e4ee',0,1.011,2.53,4.35,.055,.12,true);
   box(lights,'#ffdca0',0,-1.15,2.57,4.48,.054,.10,true);
   // Small daylight-visible inspection/stop markings in the two open lanes.
   for(const side of [-.82,.82])for(let stripe=0;stripe<3;stripe++)
    box(model,stripe%2?'#f1e5c5':'#d5e8e0',side,1.75+stripe*.32,.144,1.04,.012,.11);
  }
  this.roadGroup.add(model.build(false));
  this.lampGroup.add(lights.build(false));
 }

 updateAISignalGlow(state){
  if(!this.aiSignalGroup)return;
  const nodeKey=this.smartSignalSignature.key;
  const key=state.city+':'+nodeKey;
  if(key!==this.aiSignalKey){
   const nodes=nodeKey?nodeKey.split(',').map(Number):[];
   this.aiSignalKey=key;
   this.disposeGroup(this.aiSignalGroup);
   this.aiSignalGlows=[];
   for(const node of nodes){
    const x=node%300,z=Math.floor(node/300);
    // Restored original circular AI marker on the intersection ground.
    const halo=new THREE.Mesh(new THREE.CircleGeometry(1.05,32),
     new THREE.MeshBasicMaterial({color:'#38bdff',transparent:true,opacity:.24,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    halo.rotation.x=-Math.PI/2;halo.position.set(x,.164,z);halo.renderOrder=3;
    const ring=new THREE.Mesh(new THREE.RingGeometry(.48,.77,32),
     new THREE.MeshBasicMaterial({color:'#56eaff',transparent:true,opacity:.83,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2;ring.position.set(x,.168,z);ring.renderOrder=4;
    this.aiSignalGroup.add(halo,ring);
    for(const [dx,dz]of [[-.91,-.91],[.91,-.91],[-.91,.91],[.91,.91]]){
     const sparkle=new THREE.Mesh(new THREE.CircleGeometry(.085,12),
      new THREE.MeshBasicMaterial({color:'#9ffaff',transparent:true,opacity:.87,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));
     sparkle.rotation.x=-Math.PI/2;sparkle.position.set(x+dx,.17,z+dz);sparkle.renderOrder=4;
     this.aiSignalGroup.add(sparkle);
    }
    this.aiSignalGlows.push(halo);
   }
  }
  const pulse=.78+.18*Math.sin(performance.now()*.0024);
  for(const halo of this.aiSignalGlows)halo.material.opacity=.24*pulse;
 }

 updateSignals(signalColor){
  for(const signal of this.signals||[]){
   const active=signalColor(signal.node,signal.incoming);
   if(signal.renderedColor===active)continue;
   signal.renderedColor=active;
   if(signal.beacon){
    signal.beacon.material.emissive.set(AI_SIGNAL_COLORS[active]);
   }else{
    for(const [phase,bulb] of Object.entries(signal.bulbs)){
     bulb.material.color.set(phase===active?CLASSIC_SIGNAL_COLORS[phase]:CLASSIC_SIGNAL_DIM[phase]);
    }
   }
  }
 }
 roof(batch,x,z,w,d,base,color,id){const angle=Math.atan2(.55,d/2),length=Math.hypot(d/2,.55);for(const sign of[-1,1])batch.add(BOX,color,x,base+.275,z+sign*d/4,w+.18,.10,length+.11,sign*angle,0,0,id);for(let k=-w/2+.12;k<w/2;k+=.22){for(const sign of[-1,1])batch.add(BOX,'#b86d48',x+k,base+.3,z+sign*d/4,.023,.035,length+.12,sign*angle,0,0,id);}batch.box('#ce8054',x,base+.57,z,w+.19,.07,.08,0,id);}
 window(batch,x,y,z,w,h,side,id){if(side==='front'){batch.box('#385d69',x,y,z,w,h,.025,0,id);if(hash(x+id,y+z)>.36)batch.box('#ffdf9d',x,y,z+.034,w*.76,h*.78,.012,0,id,true);batch.box('#dddac4',x,y,z+.02,.026,h+.04,.022,0,id);batch.box('#e9e6d4',x,y-h/2-.035,z+.04,w+.1,.06,.075,0,id);}else{batch.box('#456d75',x,y,z,.025,h,w,0,id);if(hash(z+id,x+y)>.40)batch.box('#ffe2ad',x+.035,y,z,.012,h*.77,w*.73,0,id,true);batch.box('#ede7d3',x+.02,y-h/2-.035,z,.075,.06,w+.08,0,id);}}
 parkingLot(batch,b){
  // Separate coplanar parking surfaces in the depth buffer. Drive lanes
  // remain at the original height so they still meet graded access roads;
  // underlying paving and parking paint sit in distinct, shallow layers.
  // This changes visuals only: plot geometry, car poses and parking logic stay put.
  for(const rect of this.parking.parkingVisuals(b)){
   const p=this.parking.lotPoint(b,rect.u,rect.v);
   const asphalt=['#515f62','#58666a','#465e65'].includes(rect.color);
   const marking=['#e9e6cc','#c5d2c2','#bbc9b9','#94d9aa','#f3ca88','#e5e6d0','#f1ca85','#86d1dc'].includes(rect.color);
   const ground=['#bdc6ae','#9baaa0','#96af8f'].includes(rect.color);
   const asphaltY=rect.color==='#515f62'?.057:rect.color==='#465e65'?.061:.065;
   const markingY=['#94d9aa','#f3ca88','#f1ca85','#86d1dc'].includes(rect.color)?.106:rect.color==='#c5d2c2'?.102:.098;
   const y=ground?.025:asphalt?asphaltY:marking?markingY:.085;
   batch.box(rect.color,p.x-.5,y,p.y-.5,rect.w,.012,rect.h,-(b.rotation||0)*Math.PI/2,b.id,false,asphalt?'night-asphalt':marking?'night-marking':'night-lot-base');
  }
 }
 building(batch,b,CATALOG,KINDS){
  // Empty registry is a zero-model fast path. Low graphics keeps original optimized meshes.
  const sandbox=this.studioSandboxAsset?.key===b.key?this.studioSandboxAsset.release:null;
  if(!this.parking||(!sandbox&&(this.graphicQuality==='low'||!Object.hasOwn(STUDIO_FINAL_MODELS,b.key)||!STUDIO_FINAL_MODELS[b.key]?.active)))return this.buildingOriginal(batch,b,CATALOG,KINDS);
  this.studioFinalCache??=new Map();
  if(!this.studioFinalCache.has(b.key)){
   let release=null;try{const capture=captureStudioBuilding(b.key,CATALOG,KINDS,this.parking);release=resolveFinal(b.key,STUDIO_FINAL_MODELS,capture);}catch{}
   this.studioFinalCache.set(b.key,release);
  }
  const release=sandbox||this.studioFinalCache.get(b.key);if(!release)return this.buildingOriginal(batch,b,CATALOG,KINDS);
  let entries;
  try{
   const turn=-(b.rotation||0)*Math.PI/2,rotation=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),turn),q=new THREE.Quaternion(),e=new THREE.Euler();
   entries=release.parts.map(p=>{const point=this.parking.lotPoint(b,p.x,p.z);q.setFromEuler(e.set(p.rx,p.ry,p.rz));q.premultiply(rotation);e.setFromQuaternion(q);return [release.geometries.get(p.geometry),p.color,point.x-.5,p.y,point.y-.5,p.sx,p.sy,p.sz,e.x,e.y,e.z,b.id,p.glow,p.finish];});
   if(entries.some(v=>!v[0]||v.slice(2,11).some(n=>!Number.isFinite(n))))throw Error('Invalid final transform');
  }catch{return this.buildingOriginal(batch,b,CATALOG,KINDS);}
  this.parkingLot(batch,b);
  for(const args of entries)batch.add(...args);
 }
 buildingOriginal(batch,b,CATALOG,KINDS){
  // Visual-only architecture v5: every component remains within its plot.
  if(this.parking)this.parkingLot(batch,b);
  const t=CATALOG[b.key],id=b.id,s=t.size,W=t.plotWidth||s+2,isHotel=t.kind==='hotel',kind=isHotel?'home':t.kind;
  const tier=b.key==='home_dual'?2:b.key.endsWith('_large')?3:b.key.endsWith('_medium')?2:1;
  const turn=-(b.rotation||0)*Math.PI/2;
  const point=(u,v)=>this.parking?.lotPoint(b,u,v)||{x:b.x+u+.5,y:b.y+v+.5};
  const block=(color,u,y,v,w,h,d,finish='matte',glow=false)=>{
   const p=point(u,v);batch.box(color,p.x-.5,y,p.y-.5,w,h,d,turn,id,glow,finish);
  };

  if(b.key==='home_mahanakhon'||b.key==='home_mahanakhon_compact'){
   // Mahanakhon slim edition: tower-only silhouette, no side wings.
   // This renderer supports both the current 14x8 plot and legacy 8x6 saves;
   // the 80-stall single-level layout and all existing parking geometry and routes are unchanged.
   const legacy=b.key==='home_mahanakhon_compact',cx=t.plotWidth/2,cz=t.plotHeight/2,topY=1.50;
   // No lateral wings, wide canopy, or raised platform: only a trim the
   // exact width/depth of the glass tower. Asphalt below belongs to the
   // unchanged 80-car parking court, not the architectural pedestal.
   const supportV=legacy?2.61:3.43;
   // The two piers and glazed lift core occupy the clear space BETWEEN
   // stall banks (rear cars end below this line; front cars start above).
   // That keeps all drive aisles, the 80 bays and centre-front gates clear.
   for(const u of [cx-.90,cx+.90]){
    block('#5c7988',u,.075,supportV,.29,.15,.26,'stone');
    block('#304e62',u,.69,supportV,.21,1.16,.22,'metal');
    block('#8eafbd',u,1.26,supportV,.32,.105,.30,'metal');
    block('#9fc8d4',u,.78,supportV+.119,.045,.82,.022,'glass');
   }
   // A narrow vertical lobby/lift core makes the tower read as attached
   // to the ground, rather than resting on four oversized table legs.
   block('#233f54',cx,.74,supportV,.56,1.37,.20,'metal');
   block('#558ba4',cx,.78,supportV+.113,.44,1.09,.030,'glass');
   for(const u of [cx-.19,cx+.19])
    block('#93b8c9',u,.78,supportV+.138,.022,1.08,.025,'metal');
   block('#304f63',cx,1.43,cz,2.60,.12,3.05,'metal');
   block('#698fa5',cx,1.494,cz,2.60,.027,3.05,'metal');
   // A continuous rear enclosure drops from the structural soffit in the
   // same clear strip as the existing lift core, away from the parked cars.
   block('#2e4b5d',cx,.84,supportV-.035,2.60,1.46,.12,'metal');
   block('#638e9f',cx,.85,supportV-.103,2.43,1.27,.023,'glass');
   block('#b8ab92',cx,.15,supportV-.114,2.60,.10,.035,'stone');
   block('#b8ab92',cx,1.52,supportV-.114,2.60,.08,.035,'metal');
   for(let k=-2;k<=2;k++)
    block('#88a9b6',cx+k*.48,.85,supportV-.121,.024,1.28,.024,'metal');
   // Rear wall meets the underside of the tower, without a detached cap.
   block('#38576a',cx,1.55,(supportV+cz)/2,2.60,.12,cz-supportV+.20,'metal');

   // A real rear canopy reaches the back of the court, continuously joined
   // to the tower soffit. Its posts sit behind the rear-most parked cars.
   const rearEdge=legacy?.10:.28,rearJoin=cz-1.38,rearDepth=rearJoin-rearEdge;
   block('#38576a',cx,1.63,(rearEdge+rearJoin)/2,2.60,.16,rearDepth,'metal');
   block('#c3ccca',cx,1.718,(rearEdge+rearJoin)/2,2.54,.025,rearDepth-.05,'stone');
   block('#c9ae85',cx,1.57,rearEdge,2.60,.08,.055,'metal');
   block('#ffdcb0',cx,1.535,rearEdge+.08,2.32,.025,.025,'glass',true);
   block('#38576a',cx,.82,rearEdge,2.60,1.48,.10,'metal');
   block('#548294',cx,.86,rearEdge-.056,2.43,1.24,.018,'glass');
   for(const side of [-1,1])
    block('#bda583',cx+side*1.24,.86,rearEdge+.02,.10,1.50,.12,'metal');

   // Enclose the existing parking volume, with real open drive-through
   // portals aligned to BOTH unchanged aisles. Side walls sit precisely
   // between bay columns rather than through parked vehicle bodies.
   const pitch=t.parkingPitch,startU=t.parkingStartU;
   const shellSides=[cx-1.30,cx+1.30].map(u=>startU+Math.round((u-startU)/pitch)*pitch);
   const shellFront=cz+(legacy?1.94:2.72)-.075,shellBack=rearEdge;
   const shellThickness=legacy?.020:.055,portalHalf=legacy?.38:.47;
   const driveAisles=[t.parkingRearAisle,t.parkingAisle].sort((a,b)=>a-b);
   for(let side=0;side<2;side++){
    const u=shellSides[side],out=side===0?-1:1;
    let from=shellBack;
    const wall=(a,z)=>{
     if(z-a<.03)return;
     const mid=(a+z)/2,len=z-a;
     block('#354f5c',u,.78,mid,shellThickness,1.38,len,'tower-garage-shell');
     block('#9a8770',u+out*(shellThickness/2+.008),.24,mid,.012,.22,len,'metal');
     // Slim vertical bronze ribs visually close the base without fake
     // geometry extending across a driving lane or a parking bay.
     for(let v=a+.10;v<z-.04;v+=.23)
      block('#7d8f91',u+out*(legacy?.012:shellThickness/2+.015),.86,v,legacy?.010:.018,1.13,.022,'metal');
    };
    for(const aisle of driveAisles){
     wall(from,aisle-portalHalf);
     block('#263f50',u,1.33,aisle,shellThickness+.035,.28,portalHalf*2,'tower-garage-shell');
     const face=u+out*(shellThickness/2+.026);
     block('#c1a57c',face,1.18,aisle,.026,.045,portalHalf*2,'metal');
     block('#ffe4ba',face+out*.015,1.15,aisle,.015,.025,portalHalf*1.75,'night-tower-entry',true);
     for(const edge of [-1,1])
      block('#c1a57c',legacy?u:face,.67,aisle+edge*(portalHalf+.025),legacy?.020:.026,1.03,.035,'metal');
     // A restrained blue parking plaque and a geometric P identify the
     // opening; its entire lower centre is empty for cars to pass through.
     block('#1b465c',face,1.34,aisle,.024,.19,.21,'metal');
     const glyph=face+out*.016;
     block('#dce6df',glyph,1.34,aisle-.045,.012,.13,.018,'metal');
     block('#dce6df',glyph,1.397,aisle,.012,.016,.105,'metal');
     block('#dce6df',glyph,1.35,aisle+.046,.012,.086,.016,'metal');
     block('#dce6df',glyph,1.32,aisle,.012,.016,.105,'metal');
     from=aisle+portalHalf;
    }
    wall(from,shellFront);
    block('#bda583',u,1.47,(shellBack+shellFront)/2,.07,.055,shellFront-shellBack,'metal');
   }

   // Small roof cafe on the ALREADY existing rear canopy. All furniture
   // stays above the parking ceiling; nothing consumes a ground-level bay.
   const cafeY=1.752,cafeBack=rearEdge+.075,cafeFront=rearJoin-.08;
   for(let v=cafeBack;v<cafeFront-.02;v+=.13){
    const len=Math.min(.112,cafeFront-v);
    block(Math.round((v-cafeBack)/.13)%2?'#a47b53':'#b58c62',cx,cafeY,v+len/2,2.46,.038,len,'wood');
   }
   for(const side of [-1,1]){
    block('#55717a',cx+side*1.24,1.94,(cafeBack+cafeFront)/2,.028,.34,cafeFront-cafeBack,'glass');
    block('#cab18a',cx+side*1.24,2.12,(cafeBack+cafeFront)/2,.035,.025,cafeFront-cafeBack,'metal');
   }
   block('#55717a',cx,1.94,cafeBack,2.48,.34,.025,'glass');
   block('#cab18a',cx,2.12,cafeBack,2.48,.025,.035,'metal');
   const shopU=cx+.42,shopV=cafeFront-.34;
   block('#304f57',shopU,2.06,shopV,1.28,.59,.48,'stone');
   block('#729aa0',shopU,2.16,shopV-.248,1.15,.32,.022,'glass');
   block('#b38d65',shopU,1.92,shopV-.27,1.22,.25,.035,'wood');
   for(let j=0;j<8;j++)
    block('#745a42',shopU-.54+j*.155,1.92,shopV-.293,.018,.23,.012,'wood');
   block('#ded2b6',shopU,2.065,shopV-.31,1.34,.045,.20,'stone');
   block('#e5d8bb',shopU,2.385,shopV-.065,1.43,.075,.68,'stone');
   block('#a28662',shopU,2.34,shopV-.405,1.43,.055,.035,'wood');
   block('#ffe7ba',shopU,2.29,shopV-.39,1.15,.035,.018,'night-tower-cafe',true);
   // Espresso machine, cups and a small menu board behind the counter.
   block('#a3aaa5',shopU+.35,2.16,shopV-.265,.23,.16,.16,'metal');
   block('#283b40',shopU-.38,2.22,shopV-.27,.24,.23,.018,'metal');
   for(let line=0;line<3;line++)
    block('#c6c3ae',shopU-.38,2.28-line*.055,shopV-.284,.16,.012,.010,'stone');
   for(const cupU of [shopU-.06,shopU+.07]){
    const p=point(cupU,shopV-.35);
    batch.add(CYL,'#f3ebdc',p.x-.5,2.105,p.y-.5,.025,.046,.025,0,0,0,id,false,'stone');
   }
   const cafeTable=(u,v)=>{
    const p=point(u,v);
    batch.add(CYL,'#a8794d',p.x-.5,2.055,p.y-.5,.19,.045,.19,0,0,0,id,false,'wood');
    batch.add(CYL,'#425754',p.x-.5,1.92,p.y-.5,.025,.24,.025,0,0,0,id,false,'metal');
    for(const side of [-1,1]){
     const chairV=v+side*.33;
     block('#c5ad89',u,1.92,chairV,.21,.045,.20,'wood');
     block('#c5ad89',u,2.035,chairV+side*.09,.21,.20,.025,'wood');
     for(const dx of [-.075,.075])for(const dz of [-.07,.07])
      block('#415954',u+dx,1.83,chairV+dz,.018,.15,.018,'metal');
    }
   };
   cafeTable(cx-.67,rearEdge+(legacy?.58:.72));
   if(!legacy)cafeTable(cx+.61,rearEdge+.72);

   const foot=topY,levels=14,storey=.66,height=levels*storey;
   const w=2.60,d=3.05,n=6,dx=w/n,dz=d/n;
   // Remove actual perimeter volumes. No full-height box or unbroken
   // facade strips remain behind the stepped ribbon to fill its cavities.
   const floorCells=[];
   for(let floor=0;floor<levels;floor++){
    const cells=Array.from({length:n},()=>Array(n).fill(true));
    // The notch climbs around all four corners, overlapping at each turn.
    const phase=(floor+1)/3,face=Math.floor(phase)%4;
    const column=Math.min(n-1,Math.floor((phase%1)*n));
    const carve=(side,col,depth)=>{
     for(let k=Math.max(0,col-1);k<=Math.min(n-1,col+1);k++)
      for(let q=0;q<depth;q++){
       const ix=side===0?k:side===1?n-1-q:side===2?n-1-k:q;
       const iz=side===0?n-1-q:side===1?n-1-k:side===2?q:k;
       cells[iz][ix]=false;
      }
    };
    carve(face,column,floor%3===1?2:1);
    if(column>=4)carve((face+1)%4,0,1);
    // A second continuous stepped cut stays visible from the street/front.
    // Its two-cell depth removes solid volume rather than painting shadows.
    if(floor>=3&&floor<=10){
     const frontColumn=[0,0,1,2,3,4,5,5][floor-3];
     carve(0,frontColumn,2);
    }
    // The central structural spine remains continuous on every storey.
    for(let z=2;z<=3;z++)for(let x=2;x<=3;x++)cells[z][x]=true;
    floorCells.push(cells);
   }
   for(let floor=0;floor<levels;floor++){
    const cells=floorCells[floor],y=foot+(floor+.5)*storey;
    const occupied=(x,z)=>!!cells[z]?.[x];
    for(let z=0;z<n;z++){
     // Merge consecutive solid cells; the empty ribbon stays genuinely empty.
     for(let x=0;x<n;){
      if(!occupied(x,z)){x++;continue;}
      const start=x;while(x<n&&occupied(x,z))x++;
      const u=cx-w/2+(start+x)*dx/2,v=cz-d/2+(z+.5)*dz;
      block('#254f68',u,y,v,(x-start)*dx,storey,dz,'glass');
      block('#7494a3',u,y-storey/2+.023,v,(x-start)*dx,.046,dz,'metal');
     }
     for(let x=0;x<n;x++)if(occupied(x,z)){
      const u=cx-w/2+(x+.5)*dx,v=cz-d/2+(z+.5)*dz;
      for(const [sx,sz] of [[0,1],[1,0],[0,-1],[-1,0]]){
       if(occupied(x+sx,z+sz))continue;
       const exterior=sx?x+sx<0||x+sx>=n:z+sz<0||z+sz>=n;
       const lit=exterior&&(floor*17+x*11+z*7+(sx+1)*3+(sz+1)*5)%11<4;
       const color=exterior?
        ['#34718f','#407f9c','#2d6385','#4b87a0'][(floor+x+z)%4]:
        ['#183e57','#28566f','#346b83'][(floor+x+z)%3];
       const pu=u+sx*(dx/2+.009),pv=v+sz*(dz/2+.009);
       block(color,pu,y+.015,pv,sx?.018:dx-.026,storey-.09,sz?.018:dz-.026,'glass');
       if(lit){
        const warm=['#ffdda6','#ffe9c6','#edc58e'][(floor+x+z)%3];
        block(warm,pu+sx*.015,y+.012,pv+sz*.015,
         sx?.010:(dx-.026)*.83,(storey-.09)*.76,sz?.010:(dz-.026)*.83,
         'night-tower-window',true);
       }
       // Thin mullions follow only surviving faces, including the returns.
       block('#7195a7',pu+(sz?dx/2-.015:0),y,pv+(sx?dz/2-.015:0),
        .018,storey-.035,.018,'metal');
       if(!exterior){
        block('#a6bac0',pu,y-storey/2+.057,pv,sx?.055:dx,.035,sz?.055:dz,'metal');
       }
      }
     }
    }
   }
   const top=foot+height;
   block('#23465a',cx,top+.085,cz,2.97,.17,3.32,'metal');
   // A continuous roof promenade links the glazed lift, stair apron and
   // glass tray. Timber, pale stone and bronze unify the completed crown.
   for(let strip=0;strip<22;strip++)
    block(strip%2?'#a78965':'#b69a76',cx,top+.185,cz-1.43+strip*.135,2.80,.025,.118,'wood');
   block('#d8d4c5',cx-.47,top+.209,cz+.48,.51,.025,1.26,'stone');
   block('#d8d4c5',cx+.12,top+.209,cz+.73,1.48,.025,.30,'stone');

   // Guard the roof perimeter, leaving a real gap at the glass-tray
   // entrance instead of running a railing straight through the walkway.
   const roofRail=(u,v,w,d,y=top+.35)=>{
    block('#8eafbc',u,y,v,w,.30,d,'glass');
    block('#c9b99c',u,y+.16,v,w+.008,.020,d+.008,'metal');
   };
   roofRail(cx,cz-1.64,2.88,.025);
   for(const side of [-1,1])roofRail(cx+side*1.46,cz,.025,3.23);
   roofRail(cx-1.29,cz+1.64,.30,.025);
   roofRail(cx+.75,cz+1.64,1.38,.025);

   // The stairs now finish at a broad, supported observation landing.
   // Its front rail is split around the actual stair opening.
   const peakU=cx+.40,peakV=cz-1.025,peakTop=top+.60;
   block('#66818a',peakU,top+.35,peakV,1.50,.30,.77,'stone');
   block('#dbd6c5',peakU,top+.55,peakV,1.50,.10,.77,'stone');
   block('#c3af8c',peakU,top+.61,cz-1.40,1.50,.025,.025,'metal');
   roofRail(peakU,cz-1.40,1.50,.022,top+.75);
   for(const side of [-1,1])roofRail(peakU+side*.75,peakV,.022,.77,top+.75);
   roofRail(cx-.15,cz-.64,.40,.022,top+.75);
   roofRail(cx+.98,cz-.64,.34,.022,top+.75);
   block('#ffe2b4',peakU,top+.535,cz-.646,1.43,.025,.014,'night-tower-crown',true);
   for(let step=0;step<6;step++){
    const depth=1.20-step*.20,h=.07*(step+1),y=top+.18+h;
    block('#aeb1a7',cx+.42,top+.18+h/2,cz-.64+depth/2,.74,h,depth,'stone');
    block('#dfd7c2',cx+.42,y+.008,cz-.64+depth-.025,.74,.016,.035,'metal');
    for(const side of [-1,1]){
     block('#93b4bf',cx+.42+side*.405,y+.12,cz-.64+depth-.10,.016,.24,.19,'glass');
     block('#c3af8c',cx+.42+side*.405,y+.245,cz-.64+depth-.10,.022,.018,.20,'metal');
    }
    if(step%2===0)
     block('#ffe2b4',cx+.42,y-.025,cz-.64+depth+.004,.58,.016,.014,'night-tower-crown',true);
   }
   // A viewing scope makes the landing read as a destination rather
   // than an unfinished mechanical plinth. Use existing shared primitives.
   const scope=point(cx+.67,cz-1.08);
   batch.add(CYL,'#617a80',scope.x-.5,peakTop+.105,scope.y-.5,.023,.21,.023,0,0,0,id,false,'metal');
   block('#344d5c',cx+.67,peakTop+.22,cz-1.10,.23,.10,.14,'metal');
   for(const side of [-1,1])
    block('#a8c7d0',cx+.67+side*.065,peakTop+.22,cz-1.18,.065,.065,.020,'glass');

   // Glazed arrival pavilion with an obvious front door and connected
   // lower promenade. The roof remains slim within the original footprint.
   block('#34586c',cx-.82,top+.40,cz-.72,.53,.46,.68,'glass');
   block('#93c4cf',cx-.82,top+.42,cz-.36,.46,.39,.025,'glass');
   block('#d4c3a3',cx-.82,top+.65,cz-.72,.62,.055,.75,'metal');
   block('#d4c3a3',cx-.82,top+.40,cz-.337,.018,.34,.014,'metal');
   block('#ffe3b7',cx-.82,top+.60,cz-.335,.38,.020,.012,'night-tower-crown',true);
   block('#d8d4c5',cx-.67,top+.209,cz-.10,.82,.025,.30,'stone');

   // A small lounge and contained rooftop planting occupy the side of
   // the deck, leaving the lift-to-stairs and glass-tray paths unobstructed.
   block('#9a7b56',cx+.90,top+.31,cz+1.26,.65,.18,.22,'wood');
   block('#b69a76',cx+.90,top+.46,cz+1.35,.65,.25,.045,'wood');
   const lounge=point(cx+1.00,cz+.92);
   batch.add(CYL,'#d9d0b8',lounge.x-.5,top+.39,lounge.y-.5,.15,.035,.15,0,0,0,id,false,'stone');
   batch.add(CYL,'#536d69',lounge.x-.5,top+.29,lounge.y-.5,.020,.18,.020,0,0,0,id,false,'metal');
   for(const v of [cz+.18,cz+.86]){
    block('#b9b7a4',cx-1.20,top+.30,v,.28,.19,.38,'stone');
    block('#64866a',cx-1.20,top+.43,v,.24,.12,.34,'roof-garden-essential');
    const shrub=point(cx-1.20,v);
    batch.add(LEAF,'#86a27a',shrub.x-.5,top+.51,shrub.y-.5,.14,.16,.19,0,0,0,id,false,'roof-garden-essential');
   }
   const trayU=cx-.55,trayV=cz+1.59;
   block('#294e60',trayU,top+.15,trayV,1.14,.07,.94,'metal');
   block('#76c6d3',trayU,top+.198,trayV,1.07,.025,.88,'glass');
   for(let pane=-1;pane<=1;pane++)
    block('#c8e7e4',trayU+pane*.35,top+.215,trayV,.016,.012,.88,'metal');
   block('#a1c9d0',trayU,top+.34,trayV+.46,1.14,.26,.025,'glass');
   for(const side of [-1,1])
    block('#a1c9d0',trayU+side*.56,top+.34,trayV,.025,.26,.94,'glass');
   block('#ffe2b4',trayU,top+.18,trayV+.47,1.10,.018,.012,'night-tower-crown',true);

   // Full-width entrance pavilion connected directly to the tower by a
   // suspended roof terrace. The new 14x8 plot has a safe front gap between
   // the final parked row (ends at v=6.31) and the street course (v>=7.08).
   const terraceBack=cz+1.41,terraceFront=cz+(legacy?1.94:2.72);
   const terraceDepth=terraceFront-terraceBack,terraceMid=(terraceFront+terraceBack)/2;
   const portalV=terraceFront-.075;
   block('#465f71',cx,1.65,terraceMid,2.64,.16,terraceDepth,'metal');
   block('#ddd7c9',cx,1.748,terraceMid,2.56,.045,terraceDepth-.065,'stone');
   block('#bea47c',cx,1.585,portalV,2.60,.095,.095,'metal');
   block('#ffe1b6',cx,1.537,portalV+.046,2.36,.024,.023,'glass',true);
   for(const side of [-1,1])
    block('#bea47c',cx+side*1.29,1.69,terraceMid,.035,.065,terraceDepth,'metal');

   // Realistic full-width facade with double glazed doors, side lights,
   // bronze framing and discrete warm lobby glow. Visual-only, not physics.
   // Legacy compact plots retain a flush door to avoid blocking old bays.
   if(!legacy){
    for(const side of [-1,1]){
     block('#395469',cx+side*1.18,.778,portalV,.16,1.53,.14,'metal');
     block('#ceb48d',cx+side*1.18,.785,portalV+.079,.040,1.42,.023,'metal');
     block('#ceb48d',cx+side*1.18,1.515,portalV,.26,.075,.20,'metal');
    }
    block('#243d4f',cx,.77,portalV+.018,2.12,1.38,.064,'metal');
    block('#77b2c2',cx,.77,portalV+.063,2.02,1.26,.027,'glass');
    for(const side of [-1,1]){
     block('#c6ab82',cx+side*.57,.77,portalV+.088,.045,1.27,.027,'metal');
     block('#b3dae3',cx+side*.82,.95,portalV+.101,.29,.46,.018,'glass');
    }
    for(const u of [cx-.255,cx+.255]){
     block('#26485b',u,.72,portalV+.106,.476,1.06,.030,'glass');
     block('#91cad6',u,.95,portalV+.125,.41,.40,.014,'glass');
     block('#e6cc9e',u,.73,portalV+.133,.018,1.02,.018,'metal');
    }
    block('#d2b68b',cx,.77,portalV+.144,.023,1.03,.020,'metal');
    for(const u of [cx-.117,cx+.117])
     block('#f5deb0',u,.67,portalV+.161,.028,.095,.021,'metal');
    block('#c9ae85',cx,1.45,portalV+.092,2.40,.074,.070,'metal');
    block('#ffebcb',cx,1.36,portalV+.122,1.26,.040,.024,'glass',true);
   }else{
    block('#b79e79',cx,1.39,supportV+.22,1.03,.070,.065,'metal');
    block('#6c9eaf',cx,1.03,supportV+.24,.75,.56,.030,'glass');
   }

   // Roof pool is carved visually into the canopy's top surface, not put
   // on the ground. Two shallow water shades give a realistic low-poly depth.
   const poolX=cx-.47,poolV=terraceMid-.025,poolW=legacy?1.10:1.30;
   const poolD=legacy?.26:.61;
   block('#f1eee6',poolX,1.796,poolV,poolW+.16,.088,poolD+.11,'stone');
   block('#236983',poolX,1.839,poolV,poolW,.026,poolD,'glass');
   block('#50c3d8',poolX,1.857,poolV,poolW-.092,.012,poolD-.09,'glass');
   block('#b6eee9',poolX-.18,1.868,poolV-.11,poolW*.39,.008,.022,'glass');
   for(const side of [-1,1])
    block('#fcf9f1',poolX+side*(poolW/2+.07),1.866,poolV,.035,.060,poolD+.09,'stone');

   // Rooftop garden with raised pots and genuine 3D low-polygon foliage.
   // Shared primitives are instanced, avoiding new runtime geometries.
   const roofPlant=(u,v,scale=1)=>{
    block('#cbbda4',u,1.85,v,.26*scale,.17,.26*scale,'stone');
    block('#527750',u,1.952,v,.215*scale,.035,.215*scale,'matte');
    const pos=point(u,v);
    batch.add(CYL,'#866e53',pos.x-.5,2.065,pos.y-.5,.032*scale,.22,.032*scale,0,0,0,id,false,'roof-garden-essential');
    batch.add(LEAF,'#709b78',pos.x-.5,2.235,pos.y-.5,.19*scale,.205,.18*scale,0,0,0,id,false,'roof-garden-essential');
    batch.add(LEAF,'#538e71',pos.x-.5-.077*scale,2.18,pos.y-.5+.045*scale,.125*scale,.145,.13*scale,0,0,0,id,false,'roof-garden-essential');
    batch.add(LEAF,'#9bb88b',pos.x-.5+.07*scale,2.20,pos.y-.5-.04*scale,.12*scale,.145,.12*scale,0,0,0,id,false,'roof-garden-essential');
   };
   roofPlant(cx+.94,terraceMid-terraceDepth*.21,legacy?.73:1);
   if(!legacy){
    roofPlant(cx+.94,terraceMid+terraceDepth*.25,.88);
    block('#e9dfc9',cx+.41,1.81,terraceMid-.18,.21,.045,.47,'wood');
    block('#faf5e9',cx+.41,1.865,terraceMid-.30,.21,.07,.18,'stone');
   }

   // Perimeter landscaping stays in the unused outer strip. The full
   // central frontage remains open for both authentic road gates.
   const courtW=t.plotWidth,courtD=t.plotHeight;
   const fence=(u,v,w,d)=>{
    block('#bdc7bb',u,.16,v,w,.16,d,'stone');
    block('#527065',u,.40,v,w,.055,d,'metal');
    block('#527065',u,.65,v,w,.04,d,'metal');
    const count=Math.ceil(Math.max(w,d)/.40);
    for(let j=0;j<=count;j++){
     const q=j/count-.5;
     block('#4a635c',u+(w>d?q*w:0),.43,v+(d>w?q*d:0),.035,.46,.035,'metal');
    }
   };
   fence(courtW/2,.16,courtW-.32,.06);
   for(const side of [-1,1])
    fence(side<0?.16:courtW-.16,courtD/2,.06,courtD-.32);
   const gateHalf=legacy?1.58:2.30,wing=(courtW/2-gateHalf-.28);
   for(const side of [-1,1]){
    fence(cx+side*(gateHalf+wing/2),courtD-.25,wing,.06);
    if(legacy)continue;
    const u=cx+side*(gateHalf+.12),v=courtD-1.15;
    block('#3e5d59',u,.47,v,.20,.84,.20,'stone');
    block('#dfc8a1',u,.91,v,.23,.055,.23,'metal');
    block('#ffe1ae',u,.74,v+.105,.10,.19,.015,'glass',true);
   }
   const groundPlant=(u,v,scale)=>{
    block('#bac5b4',u,.19,v,.35*scale,.21,.35*scale,'stone');
    block('#516b4b',u,.30,v,.30*scale,.025,.30*scale);
    const p=point(u,v);
    batch.add(CYL,'#7b644f',p.x-.5,.58,p.y-.5,.043*scale,.54,.043*scale,0,0,0,id,false,'roof-garden-essential');
    batch.add(LEAF,'#638d67',p.x-.5,.99,p.y-.5,.26*scale,.36*scale,.26*scale,0,0,0,id,false,'roof-garden-essential');
    batch.add(LEAF,'#87a57a',p.x-.5,.85,p.y-.5,.31*scale,.24*scale,.30*scale,0,0,0,id,false,'roof-garden-essential');
   };
   // Trees occupy the rear margin and front corners, outside the stall banks.
   for(const u of legacy?[]:[1.05,courtW-1.05]){
    groundPlant(u,.43,.85);
    groundPlant(u,courtD-1.30,1.05);
   }
   for(const side of legacy?[]:[-1,1]){
    block('#abbca1',cx+side*(gateHalf+1.00),.25,courtD-1.35,1.20,.22,.28,'stone');
    block('#6f936e',cx+side*(gateHalf+1.00),.40,courtD-1.35,1.12,.18,.24);
   }
   return;
  }

  // Static rear service details share BOX geometry and existing batch materials.
  // The essential door, vent and canopy remain visible at every graphics preset.
  const rearService=(x,face,width,bottom=.30,height=1.05)=>{
   const low=this.graphicQuality==='low',dw=Math.min(.48,width*.38);
   const doorX=x-width*.19,ventX=x+width*.27,vw=Math.min(.34,width*.24);
   const part=(color,u,y,v,w,h,d,essential=true)=>
    block(color,u,y,v,w,h,d,essential?'rear-service-essential':'metal');
   part('#c6d3ce',doorX,bottom+height*.46,face,dw+.07,height*.92,.038);
   part('#41565f',doorX,bottom+height*.44,face-.025,dw,height*.86,.024);
   part('#c6d3ce',ventX,bottom+height*.73,face,vw,.25,.048);
   part('#41565f',ventX,bottom+height*.73,face-.030,vw*.80,.17,.018);
   part('#c6d3ce',doorX,bottom+height*.98,face-.026,dw+.16,.065,.09);
   part('#006940',doorX,bottom+height*.87,face-.043,dw*.48,.075,.018);
   if(!low){
    part('#c6d3ce',doorX+dw*.32,bottom+height*.43,face-.046,.035,.10,.025,false);
    for(const dy of[-.045,0,.045])
     part('#c6d3ce',ventX,bottom+height*.73+dy,face-.043,vw*.78,.018,.018,false);
    part('#c6d3ce',x-width*.44,bottom+height*.48,face,.045,height,.045,false);
   }
  };
  const pole=(color,u,y,v,r,h,finish='matte',glow=false)=>{
   const p=point(u,v);batch.add(CYL,color,p.x-.5,y,p.y-.5,r,h,r,0,0,0,id,glow,finish);
  };
  const planted=(u,v,scale=.44)=>{
   const p=point(u,v);this.tree(batch,p.x-.5,p.y-.5,scale);
  };
  const shopSignFace=(u,y,v,width,height,frontDepth=.084,backDepth=.052)=>{
   // Both faces follow parcel rotation and stay readable from either side.
   for(const [offset,angle] of [[frontDepth,turn],[-backDepth,turn+Math.PI]]){
    const p=point(u,v+offset);
    batch.add(SHOP_SIGN_FACE.geometry,'#ffffff',p.x-.5,y,p.y-.5,
     width,height,.018,0,angle,0,id,false,'shop-sign-face');
   }
  };
  const retailWindow=(u,y,v,w,h)=>{
   const p=point(u,v);
   batch.add(SHOP_SIGN_FACE.geometry,'#ffffff',p.x-.5,y,p.y-.5,w,h,.004,0,turn,0,id,false,'retail-window-'+kind);
  };
  const shopFascia=(u,y,v,width,depth)=>{
   const bands=[
    ['#ff7514',.116,.102],['#fffefa',.057,.016],
    ['#008451',-.011,.120],['#fffefa',-.079,.016],
    ['#e52236',-.110,.046]
   ];
   for(const [color,offset,height] of bands){
    for(const sign of [-1,1]){
     block(color,u,y+offset,v+sign*depth/2,width+.062,height,.060,'matte');
     block(color,u+sign*width/2,y+offset,v,.060,height,depth-.060,'matte');
    }
   }
  };
  const gable=(color,u,v,w,d,base,rise)=>{
   const p=point(u,v);
   batch.add(PITCHED_ROOF,color,p.x-.5,base,p.y-.5,w,rise,d,0,turn,0,id,false,'stone');
   block('#d1bba0',u,base-.025,v,w+.10,.075,d+.10,'wood');
  };
  const lantern=(u,v,lit='#ffe0ad',height=1.18)=>{
   pole('#6b777a',u,height*.5,v,.021,height,'metal');
   block('#d3d7cd',u,height+.02,v,.17,.065,.14,'metal');
   block(lit,u,height-.01,v,.12,.065,.11,'glass',true);
  };
  const pane=(u,y,v,w,h,lit=true,tint='#356578')=>{
   block('#e6e6dc',u,y,v,w+.105,h+.11,.065,'stone');
   block(tint,u,y,v+.044,w,h,.05,'glass');
   block('#a4d1da',u,y+h*.20,v+.073,w*.72,.035,.014,'glass');
   if(lit)block('#ffe2b3',u,y-h*.10,v+.079,w*.75,h*.55,.012,'glass',true);
   block('#bfcfcb',u,y,v+.08,.023,h*.96,.022,'metal');
   block('#e9ded0',u,y-h*.55,v+.048,w+.09,.052,.09,'stone');
  };
  const ribbon=(u,y,v,w,h,n,tint='#356475')=>{
   block(tint,u,y,v,w,h,.035,'glass');
   const count=Math.max(2,Math.min(26,n));
   for(let i=0;i<count;i++){
    const x=u-w*.5+(i+.5)*w/count;
    block('#bed5d9',x,y,v+.04,.022,h*.92,.022,'metal');
    block('#d1e1df',x,y+h*.28,v+.042,w/count*.82,.028,.018,'glass');
    if(hash(x+id,y)>.42)block('#ffe0ac',x,y-h*.12,v+.047,w/count*.64,h*.36,.013,'glass',true);
   }
  };

  // Old civic save plots remain as parking-only placeholders without buildings.
  if(t.kind==='civic')return;

  // MODERN FACTORY CAMPUS — a new lightweight architectural model for ALL
  // four factory tiers. Uses only the pre-existing building half of each lot.
  // Completely independent of parking, frontage nodes, roads and production
  // game logic; no new physics bodies or visitor/parking reservations.
  if(t.kind==='factory'){
   const starter=!!t.starterTier,level=starter?0:t.modelTier||tier;
   const width=t.plotWidth,height=t.plotHeight,center=width*.5;
   const back=starter?.17:t.parkingZoneDepth+.30;
   const front=starter?1.26:height-.57;
   // Large factory only: the THREE manufacturing halls have a combined
   // 80%-sized footprint, centred on the original three-hall group.
   // Leave the parking plot, forecourt, two front access gates, site slab,
   // separate glass admin office, silos and vehicle/simulation logic intact.
   const hallScale=level===3?.80:1;
   const originalHallLeft=starter?.30:.94;
   const originalHallRight=starter?2.17:width-2.27;
   const originalHallBack=back+.095,originalHallFront=front-.13;
   const hallCenterX=(originalHallLeft+originalHallRight)*.5;
   const hallCenterZ=(originalHallBack+originalHallFront)*.5;
   const left=hallCenterX+(originalHallLeft-hallCenterX)*hallScale;
   const hallRight=hallCenterX+(originalHallRight-hallCenterX)*hallScale;
   const hallW=hallRight-left,halfDepth=front-back;
   const hallBack=hallCenterZ+(originalHallBack-hallCenterZ)*hallScale;
   const hallFront=hallCenterZ+(originalHallFront-hallCenterZ)*hallScale;
   const hallD=hallFront-hallBack,hallZ=(hallBack+hallFront)*.5;
   const spans=starter?1:level===3?3:2,spanW=hallW/spans;
   const eave=[1.17,2.06,2.69,3.40][level];
   const rise=[.29,.38,.44,.53][level];
   const steel='#7e9298',white='#e7eeeb',bone='#d1dedb',slate='#475e69',
    roofBlue='#607b89',solar='#25435d',solarTrim='#9dbbc4',glass='#7baebd',
    amber='#f6dca8',pale='#c7d4d0',wood='#b99062',asphalt='#aab8b2';
   // Night-only, instanced emissive detail: essential survives Low;
   // decorative strips + reactor pulse are Medium/High only.
   const nightLED=(color,u,y,v,w,h,d,grade='detail')=>
    block(color,u,y,v,w,h,d,'factory-night-'+grade,true);
   // A low rectangular plot slab is an outline, not a giant solid building.
   block('#87958f',center,.095,(back+front)*.5,width-(starter?.48:1.43),.075,halfDepth,'stone');
   block('#9aada9',center,.145,front-.11,width-(starter?.59:1.55),.035,.17,'stone');
   // Cargo hall: distinct pitched roof bays, exposed portals and translucent
   // clerestories. There is deliberately NO tall opaque cuboid underneath.
   for(let bay=0;bay<spans;bay++){
    const x=left+spanW*(bay+.5),half=spanW*.5;
    const low=hallBack+.04,high=hallFront-.04,zmid=(low+high)*.5;
    const depth=high-low;
    // Real epoxy production floor is sized to each hall, never to the lot.
    block('#62777c',x,.163,zmid,spanW*.93,.060,depth*.94,'stone');
    for(const zz of[low+.10,high-.10])
     block('#d9ae58',x,.200,zz,spanW*.74,.012,.029,'metal');
    block('#91a4a3',x+spanW*.31,.200,zmid,.115,.012,depth*.67,'stone');
    // Large factory only: office-side bay is half enclosed workplace.
    const isOfficeHall=level===3&&bay===spans-1;
    for(const edge of[x-half+.055,x+half-.055]){
     block(white,edge,(eave+.23)*.5,zmid,.092,eave-.23,depth,'metal');
     block('#a6bcc1',edge,eave-.42,zmid,.11,.25,depth-.10,'glass');
     for(let k=0;k<(starter?2:4);k++){
      const zz=low+.20+k*(depth-.40)/(starter?1:3);
      block('#98acb2',edge,.58,zz,.108,.90,.042,'metal');
     }
    }
    // The far and near gables are made of slim struts, with visible space
    // between support members and an open loading door underneath.
    for(const zz of[low,high]){
     block(white,x,eave-.26,zz,spanW-.06,.40,.075,'metal');
     block('#607882',x,eave-.60,zz,spanW-.20,.13,.055,'glass');
     for(const xx of[x-half+.08,x+half-.08]){
      block(white,xx,(eave-.38)*.5,zz,.090,eave-.38,.085,'metal');
      block('#556e79',xx,1.04,zz,.12,.24,.10,'metal');
     }
    }
    // Thin, actual two-slope roof panels. Arrays on EVERY sloping face are
    // recognisable from the overhead camera and remain in the factory parcel.
    const slope=Math.atan2(rise,half),slopeLen=Math.hypot(half,rise);
    for(const side of[-1,1]){
     const xx=x+side*half*.50,yy=eave+rise*.50;
     const p=point(xx,zmid),tilt=-side*slope;
     batch.add(BOX,bay%2?'#dbe4e2':'#edf0eb',p.x-.5,yy,p.y-.5,
      slopeLen+.025,.075,depth+.05,0,turn,tilt,id,false,'metal');
     // Cyan roof-gutter lighting, invisible in Low quality.
     const eaveX=x+side*(half-.11);
     nightLED('#69c9e6',eaveX,eave+.038,zmid,.024,.027,depth-.14);
     // One large blue array per roof face, inset from gutters & ridge.
     // Clear the middle large-factory roof for its two-storey circular
     // control room; retain compact solar panels behind that room.
     const controlBay=level===3&&bay===1;
     const sx=x+side*half*.53;
     const sz=controlBay?low+depth*.16:zmid;
     const solarDepth=depth*(controlBay?.21:.68);
     const ps=point(sx,sz);
     batch.add(BOX,solar,ps.x-.5,yy+.067,ps.y-.5,
      slopeLen*.68,.025,solarDepth,0,turn,tilt,id,false,'glass');
     const n=starter?2:level===3?5:4;
     for(let k=1;k<n;k++){
      const zz=sz-solarDepth*.5+k*solarDepth/n,q=point(sx,zz);
      batch.add(BOX,solarTrim,q.x-.5,yy+.085,q.y-.5,
       slopeLen*.70,.008,.014,0,turn,tilt,id,false,'metal');
     }
     // Edge gasket frames distinguish solar panels from plain glass roofs.
     for(const zz of[sz-solarDepth*.52,sz+solarDepth*.52]){
      const q=point(sx,zz);
      batch.add(BOX,'#c2d5d9',q.x-.5,yy+.082,q.y-.5,
       slopeLen*.71,.011,.022,0,turn,tilt,id,false,'metal');
     }
    }
    block('#ccd8d5',x,eave+rise+.030,zmid,.092,.068,depth+.12,'metal');
    // Close the front half of the office-side hall with thin walls and
    // panoramic glass. The rear half stays an active production space.
    // No opaque solid cuboid: the existing roof and footprints stay intact.
    if(isOfficeHall){
     const officeBack=zmid+.025,officeFront=high-.07;
     const officeDepth=officeFront-officeBack,officeMid=(officeBack+officeFront)*.5;
     block('#526a70',x,.207,officeMid,spanW*.87,.035,officeDepth*.93,'stone');
     for(const side of[-1,1]){
      const xx=x+side*(half-.083);
      block('#d2dedb',xx,.62,officeMid,.067,.77,officeDepth,'metal');
      block('#80aeb9',xx,1.49,officeMid,.052,.87,officeDepth,'glass');
      block('#a9bac0',xx,2.58,officeMid,.075,1.20,officeDepth,'metal');
      block('#526d78',xx,1.49,officeMid,.069,.045,officeDepth,'metal');
     }
     block('#d2dedb',x,.57,officeBack,spanW*.89,.66,.072,'metal');
     block('#80aeb9',x,1.43,officeBack,spanW*.88,.91,.055,'glass');
     block('#a9bac0',x,2.55,officeBack,spanW*.90,1.14,.070,'metal');
     for(const side of[-1,1]){
      const xx=x+side*spanW*.228,deskZ=officeMid+side*officeDepth*.23;
      block('#80aeb9',xx,1.46,officeFront+.042,spanW*.43,1.82,.055,'glass');
      block('#d1dfdd',xx,2.69,officeFront+.047,spanW*.43,.50,.075,'metal');
      block('#9bbdc7',xx,.47,officeFront+.044,spanW*.43,.075,.082,'metal');
      block('#b99a6e',xx,.42,deskZ,spanW*.30,.10,.34,'wood');
      block('#657e84',xx,.59,deskZ-.08,.21,.23,.032,'metal');
      block('#c3e5e7',xx,.61,deskZ-.060,.18,.14,.010,'glass');
      block('#84989d',xx,.34,deskZ+.16,.20,.28,.22,'metal');
     }
     block('#dbe7e3',x,2.94,officeFront+.055,spanW*.88,.075,.15,'metal');
     nightLED('#ffe5b7',x,2.67,officeFront+.10,spanW*.57,.042,.023,'essential');
     nightLED('#72cadc',x,1.96,officeFront+.105,spanW*.81,.025,.025);
    }else{
     block('#556f79',x,eave-.45,high+.035,spanW*.67,.25,.070,'metal');
     for(let k=0;k<3;k++)
      block('#c3d0ce',x,eave-.52+k*.069,high+.079,spanW*.62,.017,.018,'metal');
     for(const side of[-1,1])
      block('#b4a078',x+side*spanW*.38,.71,high+.06,.070,.54,.06,'metal');
    }
    // Small interior conveyor belts, stacked goods and fabrication tools.
    const machineZ=starter?hallZ:hallBack+depth*.39;
    block('#4f626b',x,.35,machineZ,spanW*.47,.29,Math.min(.68,depth*.31),'metal');
    block('#9bb1b4',x,.53,machineZ,spanW*.42,.057,Math.min(.59,depth*.28),'metal');
    block('#efb774',x-.15,.69,machineZ-.06,spanW*.16,.23,.22,'metal');
    block('#4a6873',x+.16,.74,machineZ+.10,spanW*.14,.37,.24,'metal');
    block('#acbdbe',x+.16,.96,machineZ+.15,spanW*.12,.07,.15,'glass');
    // Forklift and wood crate palette, both STATIC model props.
    if(!starter){
     const fx=x-spanW*.20,fz=isOfficeHall?low+depth*.25:high-.52;
     block('#e6a952',fx,.32,fz,.30,.23,.41,'metal');
     block('#5b6c70',fx,.57,fz-.14,.15,.28,.16,'metal');
     block('#303f48',fx+.20,.52,fz+.11,.026,.62,.041,'metal');
     block('#b58c5e',fx+.25,.27,fz+.12,.30,.22,.27,'wood');
     for(const dx of[-.12,.12])for(const dz of[-.16,.16])
      block('#2b3b44',fx+dx,.19,fz+dz,.072,.11,.07,'metal');
     for(const dz of(isOfficeHall?[low+.20,low+.43]:[high-.22,high-.43]))
      block(wood,x+spanW*.23,.37,dz,.38,.31,.24,'wood');
    }
    // Limited animation records; these are visual effects, never traffic.
    const record=(kind,u,y,v,extra={})=>{
     const p=point(u,v);
     (batch.factoryEffects??=[]).push({kind,id,x:p.x-.5,y,z:p.y-.5,turn,tier:Math.max(1,level),...extra});
    };
    if(!starter){
     record('weld',x,.86,machineZ+.08);
     record('fan',x,eave+rise+.12,hallBack+depth*.24,{radius:.14});
    }
    // Warm loading-bay floodlight survives Low; fine strips and machine
    // indicators are reserved for Medium and Very High.
    nightLED('#ffe5b2',x,eave-.76,high+.085,spanW*.36,.048,.028,'essential');
    nightLED('#66c9df',x,eave-.20,high+.083,spanW*.72,.024,.027);
    for(const sign of[-1,1])nightLED('#f4c78c',x+sign*spanW*.36,.65,high+.085,.045,.20,.038);
    if(!starter)nightLED('#92d9e7',x,.68,machineZ,.19,.027,.17);
   }
   // LARGE FACTORY ONLY: the central one of three production bays grows
   // ONE additional level above the center production hall. The large glowing
   // rooftop arc reactor covers nearly the entire round roof, not a small badge.
   // This is purely visual; it is not another functional building or vehicle.
   if(level===3){
    const coreX=left+spanW*1.5,coreZ=hallZ,rad=Math.min(spanW*.32,.82);
    const bottom=eave+rise+.11,storey=.91;
    const disc=(col,y,r,h=.095,glow=false)=>{
     const p=point(coreX,coreZ);
     batch.add(CYL,col,p.x-.5,y,p.y-.5,r*2,h,r*2,
      0,turn,0,id,glow,glow?'glass':'metal');
    };
    // Slender structural stilts actually touch the middle production hall;
    // the one-level round office does not float over the gabled roof.
    for(let k=0;k<8;k++){
     const a=k*Math.PI/4,x=coreX+Math.cos(a)*rad*.84,z=coreZ+Math.sin(a)*rad*.84;
     block('#77939d',x,bottom-.32,z,.068,.75,.068,'metal');
    }
    disc('#465d68',bottom,rad+.115,.16);
    // One transparent upper storey with 12-sided panoramic glass, retaining
    // its own floor, support mullions and a luminous perimeter band.
    for(let floor=0;floor<1;floor++){
     const floorY=bottom+floor*storey;
     disc('#d8e1dc',floorY+.08,rad+.06,.095);
     for(let k=0;k<12;k++){
      const a=k*Math.PI/6,x=coreX+Math.cos(a)*rad*.89;
      const z=coreZ+Math.sin(a)*rad*.89,p=point(x,z);
      batch.add(BOX,floor?'#629bad':'#76bbcb',
       p.x-.5,floorY+.49,p.y-.5,rad*.44,.69,.037,
       0,turn+a+Math.PI/2,0,id,false,'glass');
      block('#c9d8d6',x,floorY+.48,z,.043,.81,.048,'metal');
      block('#b9d0d4',x,floorY+.81,z,.14,.024,.054,'metal');
     }
     // A single continuous cyan band outlines the one upper storey.
     for(let k=0;k<12;k++){
      const a=k*Math.PI/6,x=coreX+Math.cos(a)*rad*.94;
      const z=coreZ+Math.sin(a)*rad*.94,p=point(x,z);
      batch.add(BOX,'#66dfed',p.x-.5,floorY+.86,p.y-.5,
       rad*.49,.053,.066,0,turn+a+Math.PI/2,0,id,true,'factory-night-essential');
     }
    }
    const rooftop=bottom+storey;
    disc('#4b6570',rooftop+.06,rad+.12,.15);
    disc('#c3d4d3',rooftop+.16,rad*.86,.055);
    disc('#436f81',rooftop+.205,rad*.51,.08);
    // ARC REACTOR LOGO — now on the VERY TOP of the circular control tower,
    // lying flat on the roof and facing the overhead gameplay camera.
    // Move the WHOLE emblem (outer/inner rings, spokes, core) from the front
    // facade to the rooftop; preserve its night lighting and Low LOD.
    const logoY=rooftop+.350;
    disc('#203c50',logoY-.074,rad+ .075,.10); // nearly full-width reactor mounting
    const arcSegment=(radius,k,color,grade,length,width=.066)=>{
     const a=k*Math.PI/6,u=coreX+Math.cos(a)*radius,v=coreZ+Math.sin(a)*radius;
     const p=point(u,v);
     // Daylight-visible solid logo frame directly underneath each LED arc:
     // the big round emblem stays recognizable even when night lamps are off.
     // This is normal batched metal, not a point light or separate scene mesh.
     batch.add(BOX,grade==='essential'?'#38859a':'#527d89',
      p.x-.5,logoY-.001,p.y-.5,length+.013,.040,.082,
      0,turn-a-Math.PI/2,0,id,false,'night-reactor-base');
     // A tangent rectangle in the horizontal X/Z plane traces the rooftop
     // illuminated logo at every building rotation.
     batch.add(BOX,color,p.x-.5,logoY+(grade==='essential'?.040:.074),p.y-.5,
      length,width,.070,0,turn-a-Math.PI/2,0,id,true,'factory-night-'+grade);
    };
    // The Low graphics preset keeps a bright complete outer circle on top.
    for(let k=0;k<12;k++)
     arcSegment(.820,k,k%3===0?'#d4fbff':'#69e4f2','essential',.427,.082);
    // The one-storey control room retains thin all-angle façade markers:
    // these are separate from the rooftop emblem and still visible in Low.
    for(let floor=0;floor<1;floor++){
     const yy=bottom+floor*storey+.55;
     for(let k=0;k<8;k++){
      const a=k*Math.PI/4;
      nightLED('#72f0ff',coreX+Math.cos(a)*rad*.98,yy,
       coreZ+Math.sin(a)*rad*.98,.21,.096,.085,'essential');
     }
    }
    // Medium/High: smaller pulsing inner ring and eight reactor energy spokes.
    for(let k=0;k<12;k++)
     arcSegment(.515,k,k%3===0?'#e2fcff':'#4acdea','reactor',.270,.064);
    for(let k=0;k<8;k++){
     const a=k*Math.PI/4,u=coreX+Math.cos(a)*.320,v=coreZ+Math.sin(a)*.320;
     const p=point(u,v);
     batch.add(BOX,'#a3efff',p.x-.5,logoY+.091,p.y-.5,
      .205,.037,.055,0,turn-a,0,id,true,'factory-night-reactor');
    }
    // White-hot reactor center on top is deliberately visible even in Low.
    block('#b6d5d8',coreX,logoY+.003,coreZ,.28,.072,.28,'night-reactor-base');
    nightLED('#68daee',coreX,logoY+.064,coreZ,.350,.052,.350,'reactor');
    nightLED('#f4ffff',coreX,logoY+.112,coreZ,.235,.063,.235,'essential');
    // Static illuminated crown ribs; omitted for Low quality.
    for(let k=0;k<8;k++){
     const a=k*Math.PI/4;
     nightLED('#6fcde4',coreX+Math.cos(a)*rad*.85,rooftop+.17,
      coreZ+Math.sin(a)*rad*.85,.062,.027,.068);
    }
    // Two slim horizontal walkways signal a human-occupied control tower.
    for(const h of[bottom+.13])
     block('#9ebcc6',coreX,h,coreZ+rad*.75,rad*.80,.045,.11,'metal');
   }
   // Administrative office is a distinct LOW-volume front wing: clear glass
   // bands, small square entrance, parapet, not one bulky factory box.
   const adminX=starter?2.48:width-1.39,adminW=starter?.43:1.24;
   const adminZ=starter?.88:front-1.18,adminD=starter?.67:1.78;
   const floors=level>=2?2:1,adminH=starter?.89:level===1?1.42:2.28;
   block('#d8e1dd',adminX,.20,adminZ,adminW,.19,adminD,'stone');
   for(const side of[-1,1]){
    const xx=adminX+side*adminW*.47;
    block(white,xx,adminH*.53+.21,adminZ,.065,adminH,adminD,'stone');
   }
   for(const zz of[adminZ-adminD*.47,adminZ+adminD*.47])
    block(white,adminX,adminH*.53+.21,zz,adminW,.10,.070,'metal');
   for(let floor=0;floor<floors;floor++){
    const yy=.65+floor*(adminH/floors);
    block(glass,adminX,yy,adminZ+adminD*.47,.84*adminW,.53, .036,'glass');
    block('#376074',adminX,yy+.01,adminZ+adminD*.50,.035,.53,.034,'metal');
    block('#b5cbd1',adminX,yy+.27,adminZ+adminD*.50,adminW*.84,.042,.026,'metal');
    if(floor<floors-1)block(white,adminX,yy+.42,adminZ,adminW,.10,adminD,'metal');
   }
   block('#e5ebe7',adminX,adminH+.32,adminZ,adminW+.12,.12,adminD+.08,'stone');
   if(!starter){
    for(const side of[-1,1]){
     const dx=adminX+side*adminW*.35;
     block('#b3c9cd',dx,adminH+.39,adminZ-.32,.11,.055,.31,'glass');
    }
    block('#456a79',adminX,.56,adminZ+adminD*.52,.38,.70,.043,'glass');
    nightLED('#ffdaa0',adminX,.84,adminZ+adminD*.56,.31,.055,.025,'essential');
    nightLED('#7bd8e3',adminX,adminH+.43,adminZ+adminD*.47,adminW*.70,.025,.031);
    for(const side of[-1,1])
     nightLED('#d7eced',adminX+side*adminW*.38,.57,adminZ+adminD*.50,.035,.43,.035);
   }
   // Silver silos and external service pipes occupy the side utility strip.
   // Starter uses one miniature tank; medium/large use three separated tanks.
   const tankCount=starter?1:level===1?1:level===2?2:3;
   const tankX=starter?2.48:width-1.30;
   const tankBack=starter?.35:back+.54;
   const tankStep=starter?.33:level===3?1.05:1.23;
   const tankHeight=starter?.48:level===1?1.29:level===2?1.89:2.27;
   const tankRadius=starter?.11:level===1?.24:.265;
   for(let n=0;n<tankCount;n++){
    const z=tankBack+n*tankStep,y=.22+tankHeight*.5;
    const p=point(tankX,z);
    batch.add(CYL,'#bdcbca',p.x-.5,y,p.y-.5,
     tankRadius*2,tankHeight,tankRadius*2,0,0,0,id,false,'metal');
    batch.add(CYL,'#6f8a93',p.x-.5,.23+tankHeight,p.y-.5,
     tankRadius*2+.045,.07,tankRadius*2+.045,0,0,0,id,false,'metal');
    block('#587680',tankX,.70,z+tankRadius+.02,.11,.17,.047,'metal');
    if(!starter)nightLED('#78b9cb',tankX,.70,z+tankRadius+.075,.075,.42,.034);
    if(!starter){
     block('#8da7b1',tankX+.31,1.15,z,.047,.053,.32,'metal');
     block('#7d979c',tankX+.28,1.05,z,.028,.72,.035,'metal');
    }
   }
   if(!starter){
    // A few pallets and pipe manifold mark the service area behind the
    // office; leave the north parking parcel and driveways entirely intact.
    block('#9babb1',tankX,.44,tankBack+.27,.080,.045,.59,'metal');
    block('#637d89',tankX,.35,tankBack+.53,.045,.30,.05,'metal');
    block('#b18a63',adminX,.22,front-.19,.34,.20,.22,'wood');
    block(amber,adminX,.41,front-.18,.16,.06,.04,'glass',true);
    // Keep lightweight pipe steam. Remove the previously animated sliding
    // cargo box next to the administrative office on ALL factory sizes.
    const p=point(tankX,tankBack);
    (batch.factoryEffects??=[]).push({kind:'steam',id,x:p.x-.5,y:.27+tankHeight,z:p.y-.5,turn,tier:level});
   }
   return;
  }
  // STARTER REAR/SIDE ELEVATIONS. Place the visible glass, handles and trims
  // along each wall's OUTWARD normal; front-facing panes disappear in rear walls.
  if(t.starterTier){
   const wall=(face,c,x,y,z,w,h,d,offset=0,finish='stone',glow=false)=>{
    if(face==='rear')block(c,x,y,z-offset,w,h,d,finish,glow);
    else block(c,x+(face==='left'?-offset:offset),y,z,d,h,w,finish,glow);
   };
   const window=(face,x,y,z,w,h,tint='#6d969e',frame='#dfd9ca',lit=true)=>{
    wall(face,frame,x,y,z,w+.09,h+.08,.030,.025);
    wall(face,tint,x,y,z,w,h,.018,.055,'glass');
    wall(face,'#a7c3c2',x,y+h*.23,z,w*.85,.022,.010,.067,'glass');
    wall(face,frame,x,y,z,.022,h,.012,.070,'metal');
    wall(face,frame,x,y-h/2-.035,z,w+.11,.055,.055,.045);
    if(lit)wall(face,'#f6deb2',x,y-h*.17,z,w*.70,h*.35,.008,.067,'glass',true);
   };
   const door=(face,x,z,w=.35,h=.75,c='#7e806f',base=.17)=>{
    wall(face,'#d0c5b1',x,base+h/2,z,w+.08,h+.06,.035,.020);
    wall(face,c,x,base+h/2,z,w,h,.025,.045,'metal');
    wall(face,'#b6c6bb',x,base+h*.76,z,w*.65,h*.18,.014,.061,'glass');
    wall(face,'#d9c7a0',x+w*.28,base+h*.47,z,.028,.045,.015,.073,'metal');
    wall(face,'#c4b59a',x,base-.035,z,w+.12,.065,.055,.042);
   };
   const vent=(face,x,y,z,w=.30,h=.20,c='#8c9b91')=>{
    wall(face,'#566e6e',x,y,z,w+.045,h+.045,.028,.028,'metal');
    for(let k=0;k<5;k++)wall(face,c,x,y-h*.40+k*h*.20,z,w,.018,.020,.054,'metal');
   };
   const light=(face,x,y,z)=>{
    wall(face,'#667368',x,y,z,.11,.16,.035,.027,'metal');
    wall(face,'#f6db9f',x,y,z,.067,.08,.022,.060,'glass',true);
   };
   const drain=(x,z,h=1.10,c='#8d9b90',base=.16)=>{
    pole(c,x,base+h/2,z,.014,h,'metal');
    for(const y of [base+.14,base+h-.12])block('#b9b8a4',x,y,z,.048,.025,.025,'metal');
   };
   const rearRail=(x,z,w,y,c)=>{
    block(c,x,y+.13,z,w,.026,.022,'metal');
    for(let n=0;n<6;n++)block(c,x-w*.45+n*w*.18,y+.06,z,.018,.15,.018,'metal');
   };
   if(t.kind==='home'){
    // Domestic rear entrance, shutters, side glazing and gutters.
    for(const x of [.79,2.20]){
     window('rear',x,.73,.11,.49,.40,'#6e969c');
     for(const dx of [-.32,.32]){
      wall('rear','#8ea593',x+dx,.73,.11,.09,.48,.025,.040,'wood');
      for(let y=.54;y<.95;y+=.085)wall('rear','#6b8879',x+dx,y,.11,.072,.017,.012,.060,'wood');
     }
    }
    door('rear',1.50,.11,.36,.79,'#977052',.15);
    light('rear',1.50,1.05,.11);
    for(const [face,x] of [['left',.28],['right',2.72]]){
     window(face,x,.73,.58,.48,.42,'#80a5a8');
     wall(face,'#c6baa4',x,.25,.58,.89,.065,.025,.035);
    }
    drain(.30,.063,1.00);drain(2.70,.063,1.00);
   }else if(t.kind==='shop'){
    // One stockroom elevation, aligned to the solid rear wall.
    door('rear',1.50,.085,.44,.80,'#526761');
    light('rear',1.50,1.15,.085);
    for(const x of [.78,2.22])
     window('rear',x,.83,.085,.43,.22,'#78928c','#dce4df',false);
    vent('rear',2.22,.48,.085,.30,.14,'#aebdb5');
    drain(.35,.065,1.15);drain(2.65,.065,1.15);
   }else if(t.kind==='restaurant'){
    // High kitchen windows, rear serving hatch, extractor and herb boxes.
    window('rear',.65,.79,.12,.43,.29,'#9cb4b4');
    door('rear',1.39,.12,.33,.73,'#44768d');
    vent('rear',.66,.42,.12,.45,.19,'#c2d1c9');
    light('rear',1.02,1.05,.12);
    window('left',.28,.75,.57,.44,.40,'#8aaeb8');
    wall('left','#b4c1b7',.28,1.03,.57,.51,.10,.09,.055,'metal');
    window('right',1.80,.77,.57,.43,.35,'#8aaeb8');
    drain(.32,.067,.95,'#6d8a92');
    for(const x of [2.06,2.35,2.64]){
     block('#b6a58b',x,.19,.14,.21,.18,.16,'stone');
     block('#5d8c63',x,.35,.14,.18,.19,.13,'stone');
    }
    for(const x of [1.91,2.73])block('#84a38e',x,.87,.21,.055,.43,.055,'wood');
   }else if(t.kind==='mall'){
    // Luxury elevation continues around the boutique wing and glass rotunda.
    for(const x of [.64,1.40]){
     window('rear',x,.76,.105,.47,.83,'#658c95','#e9dfcb');
     window('rear',x,1.42,.105,.44,.25,'#789ca0','#d7bf90',false);
    }
    for(const x of [.30,1.02,1.77])wall('rear','#bd9a5e',x,.98,.105,.025,1.43,.018,.058,'metal');
    for(const y of [.35,1.13,1.63])wall('rear','#d3bea0',1.04,y,.105,1.53,.047,.035,.025);
    window('left',.265,.86,.61,.56,1.03,'#648f98','#e5d8be');
    wall('left','#bd9a5e',.265,1.48,.61,.75,.038,.025,.050,'metal');
    window('right',2.80,1.02,.65,.58,1.22,'#729aa1','#d9c293');
    for(const a of [1.12,1.30,1.50,1.70,1.88].map(n=>n*Math.PI)){
     const x=2.21+Math.cos(a)*.468,z=.64+Math.sin(a)*.468;
     block('#bd9a5e',x,.94,z,.025,1.41,.025,'metal');
    }
    light('rear',1.04,1.57,.105);
   }else if(t.kind==='office'){
    // Continuous curtain-wall floors on the rear and left; service wing right.
    for(const y of [.51,1.10,1.70]){
     for(const x of [.57,1.05,1.50])window('rear',x,y,.115,.31,.36,'#83a7ad','#b9cfcc',y<1.5);
     window('left',.30,y,.61,.59,.36,'#83a7ad','#b9cfcc',y<1.5);
    }
    for(const y of [.24,.84,1.44,2.04]){
     wall('rear','#c7d5ce',1.01,y,.115,1.44,.047,.035,.028,'metal');
     wall('left','#c7d5ce',.30,y,.61,.98,.047,.035,.030,'metal');
    }
    door('rear',2.22,.15,.35,.78,'#547c85');
    window('right',2.725,.74,.63,.60,.62,'#6c9aa6','#c7d5ce');
    vent('rear',2.61,.88,.15,.20,.18,'#a9c0bd');
    light('rear',2.22,1.07,.15);
   }else if(t.kind==='factory'){
    // Rear loading shutter, transom glazing, corrugation and external pipework.
    for(let x=.34;x<2.72;x+=.13)wall('rear','#81918d',x,.68,.12,.023,.93,.024,.020,'metal');
    for(const [face,x] of [['left',.285],['right',2.715]]){
     for(const z of [.26,.40,.54,.68,.82,.96])wall(face,'#81918d',x,.67,z,.024,.92,.024,.020,'metal');
     wall(face,'#d89544',x,.27,.60,.90,.12,.040,.032,'metal');
     window(face,x,.91,.60,.61,.22,'#a5bfc0','#afbeb1',false);
     vent(face,x,.55,.60,.42,.20,'#b5c2b8');
    }
    wall('rear','#343e40',1.50,.63,.12,.82,.78,.035,.034,'metal');
    for(let y=.33;y<1.0;y+=.085)wall('rear','#7d8b86',1.50,y,.12,.76,.026,.018,.058,'metal');
    window('rear',.69,.93,.12,.43,.23,'#a9c2c1','#b9c4b7',false);
    window('rear',2.30,.93,.12,.43,.23,'#a9c2c1','#b9c4b7',false);
    for(const x of [.35,2.65])drain(x,.057,1.04,'#bd874a');
    light('rear',1.50,1.07,.12);
   }else if(t.kind==='park'){
    // Garden paths return behind the fountain; planted boundary and kiosk glazing.
    block('#d4c4a7',1.36,.15,.145,2.30,.045,.15,'stone');
    for(const x of [.28,.68,2.02,2.38]){
     block('#a49473',x,.17,.065,.27,.15,.09,'stone');
     block('#77966d',x,.30,.065,.24,.18,.10,'stone');
    }
    for(const x of [.15,2.88])for(const z of [.24,.49,.74,1.0]){
     block('#95815f',x,.28,z,.035,.40,.035,'wood');
     block('#c4b496',x,.40,z,.033,.045,.20,'wood');
    }
    window('rear',2.63,.50,.17,.23,.24,'#aec3b2','#d1cfb5',false);
    window('right',2.83,.50,.39,.25,.25,'#aec3b2','#d1cfb5',false);
    window('left',2.43,.50,.39,.24,.25,'#aec3b2','#d1cfb5',false);
    // Small timber supports and foliage are visible from both sides of the sign.
    for(const x of [1.10,1.30,1.50,1.70,1.90])block('#91aa78',x,.84,.102,.11,.10,.022,'wood');
   }else if(t.kind==='pub'){
    // Rear fire exit, acoustic louvres and neon returning around both roof edges.
    door('rear',1.50,.135,.45,.79,'#615871');
    for(const x of [.65,2.35]){
     vent('rear',x,.72,.135,.43,.36,'#9b86ad');
     wall('rear','#c49bd8',x,1.08,.135,.48,.025,.018,.062,'glass',true);
    }
    for(const [face,x] of [['left',.285],['right',2.715]]){
     window(face,x,.73,.62,.52,.44,'#716487','#b59bc6');
     wall(face,'#c48cdb',x,1.12,.62,.92,.027,.020,.041,'glass',true);
     for(const z of [.25,.99])wall(face,'#8a719a',x,.65,z,.040,.78,.028,.022,'metal');
    }
    light('rear',1.50,1.07,.135);
   }else if(t.kind==='casino'){
    // A second neon facade, side glass fins and ornamental card backs.
    for(const x of [.67,2.33])window('rear',x,.71,.135,.48,.65,'#547b94','#a4afbe');
    door('rear',1.50,.135,.44,.84,'#4b496b');
    wall('rear','#65d6df',1.50,1.25,.135,2.49,.030,.020,.050,'glass',true);
    for(const [face,x] of [['left',.285],['right',2.715]]){
     window(face,x,.74,.61,.58,.73,'#537c94','#abb6c4');
     for(const z of [.23,.98])wall(face,'#68cbd7',x,.78,z,.022,1.02,.018,.052,'glass',true);
    }
    for(const x of [1.02,1.50,1.98]){
     block('#eee5da',x,1.72,.544,.24,.36,.012,'stone');
     const p=point(x,.532);
     // Diamond orientation is composed with the building rotation.
     const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,Math.PI/4));q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),turn));const e=new THREE.Euler().setFromQuaternion(q);
     batch.add(BOX,'#966d9d',p.x-.5,1.72,p.y-.5,.12,.12,.012,e.x,e.y,e.z,id,false,'metal');
    }
    light('rear',1.50,1.11,.135);
   }else if(t.kind==='hotel'){
    // Guest rooms have real rear balconies as well as the front balconies.
    for(const x of [.88,2.12]){
     window('rear',x,1.29,.12,.60,.43,'#7a9ca1','#e0ccb0');
     block('#cdb89a',x,1.00,.07,.73,.05,.10,'stone');
     rearRail(x,.022,.71,1.06,'#9b7b5c');
     window('rear',x,.59,.12,.58,.42,'#7a9ca1','#e0ccb0');
    }
    for(const [face,x] of [['left',.285],['right',2.715]])for(const y of [.60,1.30]){
     window(face,x,y,.59,.56,.41,'#7a9ca1','#e0ccb0');
     wall(face,'#b9a181',x,y-.25,.59,.76,.045,.030,.033,'wood');
    }
    for(const x of [.34,2.66])drain(x,.060,1.43,'#ad9476');
    light('rear',1.50,.94,.12);
   }
  }
  // STARTER COLLECTION: nine purpose-built 3x3 designs. All architecture
  // stops before v=1.27; the shared six-bay forecourt begins at v=1.28.
  if(t.starterTier&&b.key!=='home_starter'){
   const ivory='#eee5d6',stone='#c7bba7',gold='#bd9a5e',glass='#5b8d9d';
   const glyphs={A:['010','101','111','101','101'],B:['110','101','110','101','110'],C:['011','100','100','100','011'],D:['110','101','101','101','110'],E:['111','100','110','100','111'],F:['111','100','110','100','100'],H:['101','101','111','101','101'],I:['111','010','010','010','111'],K:['101','101','110','101','101'],L:['100','100','100','100','111'],M:['101','111','111','101','101'],N:['101','111','111','111','101'],O:['010','101','101','101','010'],P:['110','101','110','100','100'],R:['110','101','110','101','101'],S:['011','100','010','001','110'],T:['111','010','010','010','010'],U:['101','101','101','101','111'],W:['101','101','111','111','101']};
   const badge=(text,x,y,z,w,bg,ink)=>{
    const unit=w/(text.length*4+1);
    block(bg,x,y,z,w+.06,unit*6,.045,'metal');
    for(let n=0;n<text.length;n++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)
     if(glyphs[text[n]]?.[row][col]==='1')block(ink,x-w/2+(n*4+col+1)*unit,y+(2-row)*unit,z+.029,unit*.78,unit*.78,.013,'building-sign-essential');
   };
   const planter=(x,z,r=.13,y=.08)=>{
    block('#b6a58b',x,y+.09,z,r*1.6,.18,r*1.5,'stone');
    block('#638969',x,y+.24,z,r*1.7,.19,r*1.6,'stone');
    block('#98ae7e',x,y+.34,z,r*1.1,.11,r,'stone');
   };
   const table=(x,z,y=.10)=>{
    pole('#6c7066',x,y+.20,z,.022,.34,'metal');
    pole('#e8decc',x,y+.39,z,.16,.045,'stone');
    pole('#f5eee1',x,y+.42,z,.065,.014,'stone');
    pole('#d5b46c',x+.055,y+.44,z-.025,.025,.055,'glass');
    for(const side of [-1,1]){
     block('#987650',x+side*.21,y+.22,z,.13,.045,.14,'wood');
     block('#987650',x+side*.27,y+.33,z,.025,.22,.14,'wood');
    }
   };
   const local=(geo,c,x,y,z,w,h,d,rx=0,ry=0,rz=0,glow=false)=>{
    const p=point(x,z),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz));
    q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),turn));
    const angles=new THREE.Euler().setFromQuaternion(q);
    batch.add(geo,c,p.x-.5,y,p.y-.5,w,h,d,angles.x,angles.y,angles.z,id,glow,glow?'glass':'metal');
   };
   if(t.kind==='shop'){
    // Starter Thai 7-Eleven: true glass corner-shop, not a solid yellow cube.
    // The classic 7 icon is made from low-poly coloured shapes and ELEVEN
    // is readable as a tiny geometric green wordmark.
    const low=this.graphicQuality==='low',green='#006940',orange='#ff7f00',red='#ed1b34';
    const led=(c,x,y,z,w,h,d,grade='detail')=>
     block(c,x,y,z,w,h,d,'shop-night-'+grade,true);
    block('#c6c9c1',1.50,.12,.63,2.67,.15,1.10,'stone');
    block('#f0eee8',1.50,.25,.60,2.42,.055,.96,'stone');
    block('#e4e7e1',1.50,.85,.14,2.39,1.06,.11,'stone');
    for(const xx of[.30,1.08,1.93,2.69]){
     block('#c9d2ce',xx,.93,.61,.056,1.28,.94,'metal');
    }
    for(const zz of[1.07]){
     block('#83b8c2',1.50,.86,zz,2.28,1.04,.055,'glass');
     retailWindow(1.50,.86,zz+.029,2.24,1.00);
     for(const xx of[.75,1.48,2.22])
      block('#e0e8e5',xx,.84,zz+.035,.039,1.13,.047,'metal');
    }
    for(const xx of[.31,2.69])
     block('#83b8c2',xx,.86,.61,.041,1.04,.82,'glass');
    block('#f0f2eb',1.50,1.54,.63,2.54,.100,1.08,'metal');
    block('#bfcfc7',1.50,1.61,.63,2.56,.044,1.09,'metal');
    // CLEAN MODERN SOLAR ROOF: four fixed blue-black photovoltaic plates,
    // all physically on top and inside this tiny original 3x3 plot.
    block('#e0e6e3',1.50,1.68,.60,2.36,.065,1.01,'metal');
    for(const xx of[.94,2.06])for(const zz of[.38,.79]){
     block('#c1d5da',xx,1.732,zz,.88,.046,.31,'shop-roof-essential');
     block('#153a52',xx,1.775,zz,.82,.043,.25,'shop-roof-essential');
     block('#39728c',xx,1.800,zz,.73,.020,.19,'shop-roof-essential');
     if(!low)block('#99bbce',xx,1.816,zz,.024,.014,.21,'metal');
    }
    shopFascia(1.50,1.49,.63,2.61,1.15);
    led('#fff1cd',1.50,1.215,1.15,2.20,.024,.022,'essential');
    for(const xx of[1.20,1.80])
     block('#cbd5ce',xx,1.80,.965,.060,.22,.080,'shop-roof-essential');
    block(green,1.50,2.10,1.026,1.02,.78,.082,'shop-brand-essential');
    block('#fffefa',1.50,2.10,1.070,.94,.71,.022,'shop-brand-essential');
    shopSignFace(1.50,2.10,1.041,.94,.71,.045,.071);
    led('#fff0c5',1.50,1.71,1.081,1.15,.020,.021,'essential');
    for(const xx of[.39,2.61])
     led('#d7fff0',xx,.91,1.129,.019,.61,.016,'essential');
    // Actual checkout, chilled cabinets and four product rows.
    block('#ece9df',.88,.59,.61,.60,.59,.30,'stone');
    block(orange,.88,.93,.61,.64,.065,.37,'metal');
    block('#4b6470',1.03,1.07,.53,.19,.21,.10,'metal');
    for(const xx of[1.65,2.15,2.55]){
     block('#d8e1df',xx,.67,.48,.32,.78,.23,'stone');
     block('#8eb9c2',xx,.75,.626,.27,.55,.035,'glass');
     for(let j=0;j<(low?2:4);j++){
      const yy=.49+j*.16;
      block(j%2?orange:green,xx,yy,.660,.19,.077,.021,'stone');
     }
    }
    for(const xx of[.40,2.60]){
     block('#d5dacd',xx,.28,1.08,.19,.17,.19,'stone');
     block('#629566',xx,.43,1.08,.14,.16,.14,'foliage');
     led('#ffe0ab',xx,.56,1.09,.075,.075,.060,'essential');
    }
    if(!low){
     led('#c6f5e3',1.50,1.630,1.11,2.35,.017,.023);
     for(const xx of[.38,2.62])
      led('#bfece9',xx,1.04,1.117,.017,.82,.017);
    }
    return;
   }
   if(t.kind==='restaurant'){
    // Blue bistro: pitched kitchen pavilion + a separate open dining pergola.
    block('#d7cab4',1.50,.10,.63,2.72,.14,1.12,'stone');
    block('#eee6d9',1.04,.62,.57,1.52,.92,.90,'stone');
    gable('#427a98',1.04,.61,1.70,1.04,1.14,.36);
    block('#356988',1.04,.30,.57,1.57,.22,.93,'stone');
    pane(.72,.71,1.04,.59,.49,true,'#759da7');
    block('#3b718c',1.40,.61,1.055,.35,.81,.055,'wood');
    block('#9ac0c3',1.40,.78,1.09,.22,.29,.022,'glass');
    badge('DINE',1.04,1.21,1.10,.83,'#36677e','#fff0cd');
    for(const x of [1.91,2.73])for(const z of [.20,1.12])block('#c3b59e',x,.64,z,.045,1.13,.045,'wood');
    for(let n=0;n<6;n++)block('#447e99',2.32,1.23,.20+n*.178,.91,.045,.07,'wood');
    table(2.32,.47);table(2.32,.96);
    for(const x of [.30,1.75])planter(x,1.12,.09);
    block('#ffe3b1',1.60,.98,1.10,.065,.11,.06,'glass',true);return;
   }
   if(t.kind==='mall'){
    // Starter one-floor glass micro-pavilion: two independent boutique wings,
    // a rounded central lobby and a single floating silver canopy, Apple-like
    // not a solid full-width retail cuboid. Existing 3x3 plot unaffected.
    const pale='#e4ebe8',metal='#bfcfd0',tint='#79b5c3',wood='#b6a17e';
    const low=this.graphicQuality==='low';
    const led=(c,x,y,z,w,h,d,grade='detail')=>
     block(c,x,y,z,w,h,d,'mall-night-'+grade,true);
    block('#d2d6cd',1.50,.11,.63,2.67,.16,1.09,'stone');
    block('#e5e9e3',1.50,.20,.63,2.54,.04,.98,'stone');
    for(const [x,w,z] of [[.77,.79,.65],[2.23,.78,.52]]){
     block(tint,x,.86,z,w,1.08,.82,'glass');
     rearService(x,z-.425,w*.86,.32,.94);
     for(const xx of[x-w*.44,x+w*.44]){
      block(metal,xx,.89,z,.050,1.18,.84,'metal');
      block('#ffe1b1',xx,.37,z,.041,.022,.60,'glass',true);
     }
     for(const zz of[z-.37,z+.37]){
      block(pale,x,1.38,zz,w+.12,.060,.080,'metal');
      block('#9bc1c8',x,.90,zz,w-.10,1.01,.035,'glass');
     if(zz>z)retailWindow(x,.90,z+.412,w-.12,.96);
     }
     block('#dee8e4',x,1.50,z,w+.15,.075,.95,'metal');
     block(metal,x,1.565,z,w+.17,.045,.97,'metal');
     block(wood,x,.33,z+.31,w*.67,.055,.22,'wood');
     // The glass stays transparent-looking while warm light frames its
     // edges and the inner display; no extra physical light source.
     led('#ffe6b8',x,1.403,z+.36,w*.84,.021,.029,'essential');
     led('#ffe0aa',x,.47,z+.395,w*.63,.028,.029,'essential');
     if(!low){
      led('#ccebf0',x,1.594,z+.32,w*.86,.017,.027);
      for(const side of[-1,1])
       led('#cdeef2',x+side*w*.44,.98,z+.403,.018,.65,.022);
     }
     block('#dfe4dc',x,.36,z-.04,w*.53,.060,.16,'stone');
     for(const dx of[-w*.21,w*.21]){
      block('#8aadae',x+dx,.60,z+.09,.13,.32,.11,'glass');
      if(!low)led('#ffe7be',x+dx,.83,z+.105,.09,.017,.012);
     }
    }
    const p=point(1.50,.59);
    batch.add(CYL_SMOOTH,'#76afbe',p.x-.5,.87,p.y-.5,.35,1.05,.35,0,turn,0,id,false,'glass');
    batch.add(CYL_SMOOTH,'#d9e3df',p.x-.5,1.47,p.y-.5,.55,.11,.55,0,turn,0,id,false,'metal');
    for(let n=0;n<8;n++){
     const a=n*Math.PI/4;
     const xx=1.5+.34*Math.cos(a),zz=.59+.34*Math.sin(a);
     block(pale,xx,.91,zz,.027,1.10,.025,'metal');
     if(n%2===0)block('#ffe2b9',xx,.45,zz,.035,.11,.033,'glass',true);
     led(n%2?'#c9ecf0':'#ffe1ad',xx,1.40,zz,.023,.078,.024,
      n%2?'detail':'essential');
    }
    for(const xx of[.39,2.61]){
     planter(xx,1.13,.105);
     block('#ffe1b5',xx,1.19,1.09,.11,.13,.10,'glass',true);
    }
    block('#ccd7d3',1.50,.16,1.16,.58,.07,.18,'stone');
    badge('MALL',1.50,1.21,1.142,.72,'#536c76','#e9eee8');
    // A bright but restrained entrance/landscape finish for Low graphics.
    led('#ffe5b8',1.50,1.40,1.12,.63,.024,.033,'essential');
    led('#ffe6b6',1.50,.30,1.18,.47,.022,.028,'essential');
    for(const xx of[.37,2.63]){
     led('#ffe4ab',xx,1.24,1.10,.105,.022,.034,'essential');
     if(!low)led('#c4eaf1',xx,.46,1.115,.065,.020,.029);
    }
    return;
   }
   if(t.kind==='office'){
    // Teal glass office: tall slim slab, a low side wing and roof solar array.
    block('#c4c5b7',1.5,.10,.63,2.72,.15,1.12,'stone');
    block('#4e8290',1.01,1.12,.61,1.42,1.99,.99,'glass');
    block('#427180',2.22,.67,.63,1.01,1.10,.96,'glass');
    for(const y of [.24,.84,1.44,2.04])block('#c7d5ce',1.01,y,1.13,1.48,.055,.07,'metal');
    for(const x of [.34,.77,1.20,1.69])block('#bbcfcc',x,1.13,1.14,.032,1.88,.04,'metal');
    for(const y of [.51,1.10,1.70])for(const x of [.55,.98,1.43])block('#a2bebe',x,y,1.15,.29,.30,.015,'glass');
    block('#d2dbd2',2.23,1.24,.62,1.09,.075,1.04,'metal');
    pane(2.18,.72,1.13,.65,.71,true,'#416571');
    badge('WORK',2.22,1.33,1.14,.82,'#315c69','#e8f4e5');
    block('#d8e0d5',1.02,2.17,.60,1.54,.11,1.07,'metal');
    local(BOX,'#365b73',1.02,2.28,.59,1.12,.05,.65,-.16);
    for(const x of [.72,1.04,1.36])block('#adc5ce',x,2.31,.60,.015,.02,.58,'metal');
    planter(2.67,1.12,.10);return;
   }
   if(t.kind==='factory'){
    // Orange industrial workshop: corrugated hall, machinery, ducts and stacks.
    block('#a9a79a',1.50,.10,.63,2.73,.14,1.12,'stone');
    block('#617578',1.50,.67,.60,2.43,.99,.96,'metal');
    for(let x=.32;x<2.74;x+=.13)block('#81918d',x,.68,1.10,.024,.93,.035,'metal');
    block('#bd7b39',1.50,.26,1.12,2.50,.13,.08,'metal');
    block('#d89544',1.50,1.20,.60,2.60,.12,1.04,'metal');
    for(const x of [.62,1.49,2.36]){
     gable('#748888',x,.59,.79,.94,1.23,.20);
     block('#a8c6c8',x,1.35,.79,.57,.035,.22,'glass');
    }
    block('#343e40',2.05,.63,1.14,.79,.72,.045,'metal');
    for(let y=.31;y<.96;y+=.08)block('#7d8b86',2.05,y,1.17,.74,.028,.022,'metal');
    pane(1.05,.78,1.11,.45,.44,true,'#b2c4ba');
    for(const x of [.45,.67]){
     pole('#797b6a',x,.49,1.12,.07,.60,'metal');
     pole('#db974b',x,.79,1.12,.085,.04,'metal');
    }
    for(const x of [.52,2.48]){
     pole('#6c7770',x,1.65,.37,.065,.69,'metal');
     pole('#d09a54',x,1.99,.37,.09,.06,'metal');
    }
    badge('WORKS',1.50,1.08,1.15,1.16,'#9d622e','#fff0ca');
    block('#f3bd64',2.64,1.30,1.12,.065,.09,.06,'glass',true);return;
   }
   if(t.kind==='park'){
    // Pocket garden: open planting beds, a fountain, benches and staff kiosk.
    block('#9ba77c',1.50,.08,.63,2.75,.10,1.13,'stone');
    block('#d4c4a7',1.50,.15,.94,2.58,.05,.25,'stone');
    block('#d4c4a7',1.50,.15,.60,.24,.05,.94,'stone');
    for(const x of [.52,2.18]){
     block('#b5aa8a',x,.18,.41,.63,.15,.49,'stone');
     pole('#987950',x,.44,.41,.035,.56,'wood');
     local(BALL,'#5c8b60',x,.81,.41,.24,.27,.23);
     local(BALL,'#88a56e',x-.12,.85,.41,.15,.17,.16);
    }
    pole('#c4bca3',1.50,.20,.49,.29,.17,'stone');
    pole('#7ab8b5',1.50,.29,.49,.24,.03,'glass');
    pole('#acced1',1.50,.49,.49,.018,.39,'glass');
    local(BALL,'#91c9c7',1.50,.68,.49,.06,.05,.06);
    for(const x of [.63,2.14]){
     block('#9f8058',x,.30,1.06,.56,.055,.18,'wood');
     block('#9f8058',x,.43,1.15,.56,.23,.035,'wood');
     for(const side of [-1,1])block('#676f5b',x+side*.20,.21,1.06,.04,.20,.13,'metal');
    }
    block('#a8b58f',2.63,.43,.39,.40,.59,.44,'wood');
    block('#6d8c6f',2.63,.77,.39,.48,.09,.49,'metal');
    block('#c4d6c2',2.63,.51,.625,.23,.24,.02,'glass');
    badge('PARK',1.50,1.02,.14,.81,'#527853','#e5e6b9');
    for(const x of [1.03,1.97])pole('#796c51',x,.53,.14,.023,.90,'wood');
    // Tiny starter park: two deliberately prominent canopy trees behind
    // the pathway, plus bright flowerbeds and a low sculpted hedge.
    for(const [x,k] of [[.82,'cherry'],[2.18,'pine']]){
      const p=point(x,.55);
      this.tree(batch,p.x-.5,p.y-.5,1.06,k,'standard');
    }
    for(const xx of[.49,1.12,1.85,2.52]){
      block('#7ca66e',xx,.21,1.04,.23,.16,.19,'foliage');
      block(xx<1.5?'#e7a9c2':'#e6c08e',xx,.33,1.04,.12,.10,.12,'stone');
    }
    for(const x of [.30,.94,1.99,2.75])planter(x,.76,.075);return;
   }
   if(t.kind==='pub'){
    // Purple club: sculpted roof fins, round side lights and a music-note sign.
    block('#817987',1.50,.11,.63,2.73,.16,1.12,'stone');
    block('#625372',1.50,.66,.61,2.43,1.00,.95,'stone');
    block('#383749',1.50,.32,1.12,2.49,.17,.06,'metal');
    local(BOX,'#4c455f',.88,1.22,.61,1.44,.10,1.06,0,0,.12);
    local(BOX,'#73617f',2.13,1.25,.61,1.27,.10,1.06,0,0,-.12);
    block('#c48cdb',1.50,1.16,1.15,2.55,.045,.04,'glass',true);
    block('#44495e',1.50,.64,1.13,.66,.82,.045,'glass');
    block('#d3afdb',1.50,.66,1.17,.025,.78,.02,'metal');
    for(const x of [.64,2.36]){
     local(CYL,'#ad85c4',x,.77,1.13,.22,.04,.22,Math.PI/2);
     local(CYL,'#4c4b69',x,.77,1.16,.16,.045,.16,Math.PI/2);
    }
    badge('CLUB',1.50,1.42,1.12,.92,'#5c456e','#efccf3');
    for(const x of [1.18,1.69]){
     block('#d7a9e2',x,1.76,.60,.045,.45,.045,'glass',true);
     local(BALL,'#d7a9e2',x-.075,1.54,.60,.10,.055,.055,0,0,0,true);
    }
    block('#d7a9e2',1.44,1.97,.60,.55,.055,.045,'glass',true);
    for(const x of [.28,2.72])planter(x,1.12,.085);return;
   }
   if(t.kind==='casino'){
    // Starter NOVA CASINO: three tiny architectural volumes, rather than a
    // single solid box. Shared instanced geometry + cheap emissive accents.
    block('#747e96',1.50,.13,.63,2.63,.14,1.10,'stone');
    for(const xx of[.64,1.50,2.35])
     block('#303a59',xx,.25,.62,.68,.12,.94,'metal');
    // Left small roulette rotunda and mint-lit faceted cone roof.
    local(CYL,'#434b75',.64,.81,.60,.56,.86,.56);
    local(CONE,'#6d7ead',.64,1.43,.60,.65,.45,.65);
    for(let i=0;i<4;i++){
     const a=i*Math.PI/2;
     local(BALL,i%2?'#eaa3ce':'#75d8dc',
      .64+Math.cos(a)*.245,.93,.60+Math.sin(a)*.24,.09,.09,.09,0,0,0,true);
    }
    // Middle glass-front lobby with independent pale-blue canopy.
    block('#6593a8',1.50,.77,.58,.64,.89,.77,'glass');
    for(const xx of[1.18,1.82])
     block('#d1dedc',xx,.77,.58,.07,1.02,.82,'metal');
    block('#4d5f89',1.50,1.36,.58,.79,.12,.91,'metal');
    block('#65dce4',1.50,1.45,1.00,.69,.048,.08,'glass',true);
    // Right miniature slot-machine gallery with individual screens.
    block('#41415f',2.35,.72,.58,.68,.88,.76,'metal');
    for(const xx of[2.16,2.35,2.54]){
     block('#63c7ce',xx,.84,1.005,.15,.30,.035,'glass',true);
     block('#e3bc82',xx,.53,1.025,.12,.07,.075,'metal');
    }
    block('#a6b5c2',2.35,1.25,.58,.75,.12,.84,'metal');
    for(const xx of[.31,2.70]){
     block('#7b7a9d',xx,.78,1.03,.07,1.07,.08,'metal');
     block('#e481c5',xx,1.37,1.04,.11,.14,.11,'glass',true);
    }
    badge('CASINO',1.50,1.13,1.075,.92,'#344761','#f6d8ed');
    // Three physical playing cards over the lobby distinguish the icon.
    for(let n=0;n<3;n++){
     const x=1.19+n*.31;
     block('#eee9db',x,1.91,.61,.27,.41,.052,'stone');
     block(n===1?'#ca6f91':'#4c5f90',x,1.91,.647,.13,.19,.020,'metal');
    }
    for(const xx of[.36,2.66])for(let n=0;n<4;n++){
     pole(n%2?'#e282c2':'#67d3db',xx,.28+n*.095,.89,.09,.055,'metal');
     pole('#f1e5d1',xx,.312+n*.095,.89,.055,.014,'stone');
    }
    return;
   }
   if(t.kind==='hotel'){
    // Warm inn: twin terracotta gables, guest balconies and a central reception.
    block('#d2c1a2',1.50,.11,.63,2.73,.16,1.12,'stone');
    block('#e6d7bd',1.50,.88,.59,2.43,1.46,.94,'stone');
    for(const x of [.88,2.12]){
     gable('#b68159',x,.61,1.23,1.05,1.67,.32);
     pane(x,1.29,1.08,.68,.43,true,'#71959a');
     block('#cdb89a',x,1.01,1.12,.80,.06,.18,'stone');
     block('#9b7b5c',x,1.13,1.22,.79,.025,.025,'wood');
     for(let n=0;n<5;n++)block('#9b7b5c',x-.34+n*.17,1.08,1.22,.018,.14,.018,'wood');
    }
    pane(.66,.57,1.08,.49,.42,true,'#71959a');
    pane(2.34,.57,1.08,.49,.42,true,'#71959a');
    block('#957350',1.50,.56,1.10,.43,.78,.045,'wood');
    block('#86a9ab',1.50,.73,1.14,.28,.28,.02,'glass');
    block('#ad8c5e',1.50,.97,1.13,.72,.055,.25,'wood');
    badge('INN',1.50,1.49,1.14,.49,'#8c6c49','#f9e3b7');
    for(const x of [.29,2.71])planter(x,1.12,.09);
    block('#f5d79b',1.50,.90,1.17,.065,.08,.035,'glass',true);return;
   }
  }
  // New ground-level 3x3 cottage: house at the rear, parking strictly
  // outside its footprint. No raised floor, supporting stilts or cars below it.
  if(b.key==='home_starter'){
   const cream='#eee4d2',wood='#977052',sage='#8ea593',roof='#697a77';
   block('#c6baa4',1.50,.12,.59,2.52,.18,1.04,'stone');
   block(cream,1.50,.67,.59,2.44,.96,.96,'stone');
   block('#d1c1a8',1.50,.22,.59,2.48,.07,1.00,'stone');
   gable(roof,1.50,.61,2.70,1.10,1.17,.40);
   block('#82958a',1.50,1.59,.61,2.72,.045,.060,'stone');
   // A shallow front stoop with an independent door canopy.
   block('#d4c5af',1.50,.12,1.14,.65,.16,.17,'stone');
   block('#c2af92',1.50,.045,1.24,.48,.06,.06,'stone');
   block(roof,1.50,1.13,1.13,.79,.055,.25,'metal');
   block(wood,1.50,.61,1.089,.43,.84,.045,'wood');
   block('#729ba1',1.50,.78,1.12,.26,.27,.020,'glass');
   block('#d6bb88',1.64,.58,1.13,.027,.045,.018,'metal');
   pane(.77,.73,1.085,.53,.46,true,'#6e969c');
   pane(2.24,.73,1.085,.53,.46,true,'#6e969c');
   for(const x of [.43,1.11,1.90,2.58]){
    block(sage,x,.73,1.12,.09,.54,.035,'wood');
    for(let y=.5;y<.99;y+=.09)block('#6b8879',x,y,1.145,.073,.018,.014,'wood');
   }
   pane(.79,.73,.10,.49,.40,false,'#6e969c');
   pane(2.20,.73,.10,.49,.40,false,'#6e969c');
   for(const x of [.269,2.731]){
    block('#80a5a8',x,.73,.58,.024,.42,.48,'glass');
    block('#e0d5c4',x,.49,.58,.065,.045,.56,'stone');
    block('#e4d9c9',x,.73,.58,.045,.46,.024,'wood');
   }
   for(const x of [.32,2.68]){
    block('#b8a68b',x,.20,1.13,.15,.18,.15,'stone');
    block('#628766',x,.34,1.13,.16,.16,.16,'stone');
    block('#dda995',x,.43,1.13,.07,.045,.07,'stone');
   }
   block('#f3dda7',1.50,1.06,1.13,.09,.07,.045,'glass',true);
   return;
  }
  // ORBIT CASINO: faceted midnight-blue pavilions, cyan light rails, cards,
  // chip sculptures and visible gaming tables. Every part stays off the lanes.
  if(t.kind==='casino'){
   const level=t.modelTier||tier,H=t.plotHeight,P=t.parkingZoneDepth;
   const L=.94,R=W-.94,cx=W/2,rear=P+.34,front=H-.89,D=front-rear,cz=(rear+front)/2;
   const ink='#20263f',violet='#51457b',chrome='#a9bbc8',cyan='#59e0e8',pink='#dc6cae',glass='#36748c',gold='#dbbb77';
   const floor=.28,roof=2.15+level*.62;
   const local=(geo,color,x,y,z,sx,sy,sz,rx=0,ry=0,rz=0,glow=false)=>{
    const p=point(x,z);batch.add(geo,color,p.x-.5,y,p.y-.5,sx,sy,sz,rx,turn+ry,rz,id,glow,glow?'glass':'metal');
   };
   const strip=(x,y,z,w,d,color=cyan)=>{block(chrome,x,y-.025,z,w+.03,.055,d+.025,'metal');block(color,x,y+.01,z,w,.028,d,'glass',true);};
   const chip=(x,y,z,r,color=cyan)=>{
    pole(ink,x,y,z,r,.10,'metal');pole(color,x,y+.055,z,r*.90,.035,'stone');pole('#e7ebdf',x,y+.078,z,r*.55,.012,'stone');
    for(let n=0;n<8;n++){const a=n*Math.PI/4;local(BOX,'#f2e9d4',x+Math.cos(a)*r*.78,y+.08,z+Math.sin(a)*r*.78,r*.26,.015,r*.13,0,-a);}
   };
   const sign=(word,x,y,z,width)=>{
    const glyph={C:['111','100','100','100','111'],A:['010','101','111','101','101'],S:['111','100','111','001','111'],I:['111','010','010','010','111'],N:['101','111','111','111','101'],O:['111','101','101','101','111']};
    block(ink,x,y,z,width+.18,.58,.10,'metal');const pixel=width/(word.length*4),ox=x-width/2;
    for(let k=0;k<word.length;k++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyph[word[k]][row][col]==='1'){
     block('#eee9db',ox+(k*4+col+.5)*pixel,y+(.5*4-row)*.072,z+.065,pixel*.78,.056,.025,'building-sign-essential');
    }
    strip(x,y-.29,z+.075,width,.035);
   };
   // NOVA CASINO DISTRICT — three independent low-poly entertainment
   // pavilions, never a full-plot rectangular tower. Shared static instanced
   // geometry and emissive polygons give showtime lighting without point-light
   // calculations, audio, particles, reflections or frame-by-frame animation.
   const low=this.graphicQuality==='low';
   const bay=(R-L)/3,gap=.23,unitW=bay-gap;
   const leftX=L+bay*.5,mainX=cx,rightX=R-bay*.5;
   const depth=Math.min(D-.19,2.56+level*.22);
   const groundZ=cz,zoneRear=groundZ-depth*.5,zoneFront=groundZ+depth*.5;
   // Three separated plinths with a genuinely open entrance plaza.
   block('#9da6b2',cx,.13,cz,R-L,.17,D,'stone');
   for(const [x,z,w] of [[leftX,cz,unitW],[mainX,cz,unitW],[rightX,cz,unitW]]){
    block('#414966',x,.24,z,w,.12,depth,'metal');
    block('#c5bdc0',x,.317,z,w-.16,.022,depth-.13,'stone');
    for(const side of[-1,1])strip(x+side*(w*.5-.10),.36,z,.052,depth-.18,side<0?cyan:pink);
   }
   block('#53617a',cx,.185,front+.04,R-L-.22,.09,.39,'metal');
   for(let k=0;k<7;k++)
    block(k%2?'#e4d3be':'#768596',L+.32+k*(R-L-.64)/6,.238,front+.04,.12,.018,.34,'stone');

   // LEFT: a faceted roulette rotunda instead of a square casino facade.
   const rotR=Math.min(unitW*.29,depth*.26,.72);
   local(CYL,ink,leftX,1.12,groundZ,rotR*1.74,1.72,rotR*1.74);
   local(CYL,'#4c547e',leftX,1.97,groundZ,rotR*1.85,.12,rotR*1.85);
   local(CONE,'#6875ad',leftX,2.35,groundZ,rotR*1.96,.75,rotR*1.96);
   for(let k=0;k<8;k++){
    const a=k*Math.PI/4;
    const xx=leftX+Math.cos(a)*rotR*.82,zz=groundZ+Math.sin(a)*rotR*.82;
    local(CYL,k%2?cyan:pink,xx,.96,zz,.10,1.04,.10,0,0,0,true);
    local(BALL,k%2?'#d2edeb':'#ffe0ec',xx,1.52,zz,.17,.13,.17,0,0,0,true);
   }
   const wheelZ=groundZ+depth*.28;
   local(CYL,'#c9aa74',leftX,.53,wheelZ,.78,.11,.78);
   local(CYL,'#1d7268',leftX,.61,wheelZ,.62,.045,.62);
   local(CYL,gold,leftX,.69,wheelZ,.13,.08,.13);
   for(let k=0;k<8;k++){
    const a=k*Math.PI/4;
    local(BOX,k%2?pink:cyan,leftX+Math.cos(a)*.22,.655,
     wheelZ+Math.sin(a)*.22,.12,.023,.10,0,-a);
   }

   // CENTRE: luminous glass entrance hall with raised front marquee. It is
   // visibly separate from both the rounded hall and the slot-machine wing.
   const h=2.00+level*.13,frontGlass=groundZ+depth*.5-.10;
   for(const side of[-1,1]){
    const xx=mainX+side*(unitW*.5-.12);
    for(const zz of[zoneRear+.10,zoneFront-.10])
     block(chrome,xx,h*.5+.31,zz,.10,h-.28,.11,'metal');
    block('#54899e',xx,1.22,groundZ,.045,1.35,depth-.25,'glass');
    for(const zz of[zoneRear+.31,groundZ,zoneFront-.31])
     block(chrome,xx+side*.036,1.13,zz,.041,1.22,.045,'metal');
   }
   block('#4a8096',mainX,1.25,zoneRear+.05,unitW-.24,1.27,.046,'glass');
   block('#3c6d8a',mainX,1.24,frontGlass,unitW-.24,1.40,.046,'glass');
   for(const xx of[mainX-unitW*.24,mainX+unitW*.24]){
    block(chrome,xx,1.24,frontGlass+.047,.045,1.46,.055,'metal');
    strip(xx,h*.84,frontGlass+.065,.035,.032,pink);
   }
   const p=point(mainX,groundZ);
   batch.add(PITCHED_ROOF,ink,p.x-.5,h+.10,p.y-.5,unitW+.08,.40,depth+.05,0,turn,0,id,false,'metal');
   block(chrome,mainX,h+.10,frontGlass+.025,unitW+.10,.10,.13,'metal');
   strip(mainX,h+.17,frontGlass+.10,unitW-.15,.032,cyan);
   sign('CASINO',mainX,h-.36,frontGlass+.14,Math.min(2.58,unitW-.08));
   // Front entrance and the gold-glass crown identify the venue at distance.
   block('#79bec6',mainX,.90,frontGlass+.10,.69,1.09,.025,'glass');
   block(chrome,mainX,.94,frontGlass+.131,.028,1.14,.030,'metal');
   for(const dx of[-unitW*.33,unitW*.33]){
    local(CYL,gold,mainX+dx,1.06,frontGlass+.13,.12,1.54,.12);
    local(BALL,'#fff0ba',mainX+dx,1.93,frontGlass+.13,.17,.15,.17,0,0,0,true);
   }

   // RIGHT: stepped lounge with three slim separate slot-machine kiosks,
   // real displays, buttons and stools visible from the overhead camera.
   const podN=level===1?2:3,podDepth=depth/podN-.16;
   for(let n=0;n<podN;n++){
    const z=zoneRear+depth*(n+.5)/podN;
    block('#303c5e',rightX,.73,z,unitW*.80,1.10,podDepth,'metal');
    block('#6a7ca6',rightX,1.31,z,unitW*.88,.10,podDepth+.10,'metal');
    block('#43758e',rightX,1.00,z+podDepth*.5+.035,unitW*.63,.62,.035,'glass');
    for(let k=0;k<3;k++){
     const xx=rightX+(k-1)*unitW*.19;
     block(k%2?cyan:pink,xx,1.04,z+podDepth*.5+.065,unitW*.13,.25,.017,'glass',true);
     block(gold,xx,.70,z+podDepth*.5+.07,.11,.08,.13,'metal');
    }
    strip(rightX,1.38,z,unitW*.81,.043,n%2?pink:cyan);
    for(const side of[-1,1]){
     const xx=rightX+side*unitW*.43;
     local(BALL,n%2?cyan:pink,xx,1.42,z,.15,.12,.15,0,0,0,true);
    }
    local(CYL,'#b9a4a8',rightX,.47,z+podDepth*.62,.25,.10,.25);
   }

   // Independent rooftop card crown — keeps three physical readable cards.
   const cardY=h+1.06,cardZ=groundZ;
   for(let n=0;n<3;n++){
    const x=mainX+(n-1)*.43,tilt=(n-1)*-.17;
    local(BOX,chrome,x,cardY,cardZ+n*.065,.53,.91,.065,0,0,tilt);
    local(BOX,'#eee9db',x,cardY,cardZ+.042+n*.065,.47,.85,.025,0,0,tilt);
    if(n===1)local(BOX,'#bb3869',x,cardY,cardZ+.065+n*.065,.22,.22,.025,0,0,Math.PI/4);
    else{
     for(const dx of[-.064,.064])local(BALL,ink,x+dx,cardY+.055,cardZ+.07+n*.065,.09,.09,.025);
     local(BOX,ink,x,cardY-.015,cardZ+.076+n*.065,.17,.17,.025,0,0,Math.PI/4);
     block(ink,x,cardY-.16,cardZ+.08+n*.065,.10,.08,.025,'metal');
    }
   }
   // Chip sculptures outside each separated pavilion; they replace heavy
   // facade masses with small colourful landmarks and scalable detailing.
   for(const side of[-1,1])for(let n=0;n<4+level;n++){
    const x=side<0?leftX-rotR*.83:rightX+unitW*.35;
    chip(x,.45+n*.108,zoneRear+.31,.20,n%2?pink:cyan);
   }
   for(const x of[L+.18,R-.18]){
    block('#536879',x,.41,front-.28,.29,.31,.34,'metal');
    local(BALL,'#75a58e',x,.77,front-.28,.37,.29,.37);
    strip(x,.43,front+.12,.16,.14,pink);
   }
   // Static show lighting survives Low in reduced form. Decorative strips
   // are instanced emissive surfaces: not expensive physical light sources.
   for(const x of[leftX,mainX,rightX]){
    for(let i=0;i<(low?4:9);i++){
     const z=zoneRear+.14+i*(depth-.28)/(low?3:8);
     strip(x,.39,z,Math.min(unitW*.62,.75),.024,i%2?pink:cyan);
    }
   }
   return;
  }

  // BLUE RESTAURANTS v2: slender pavilions rather than a continuous blue box.
  // Ground-floor kitchen and open dining have separate rooflines. Only the
  // largest tier has a smaller rooftop dining terrace. Purely visual changes:
  // plot, parking, jobs, services, access gates and traffic remain untouched.
  if(t.kind==='restaurant'){
   const level=t.modelTier||1,W=t.plotWidth,H=t.plotHeight,P=t.parkingZoneDepth;
   const L=1.06,R=W-1.06,cx=W/2,rear=P+.34,front=H-.88,D=front-rear,mid=(rear+front)/2;
   const blue='#123b72',royal='#205998',navy='#142f53',sky='#709eb5';
   const ivory='#eee9dd',linen='#f3eee2',gold='#bba77f',oak='#ae8862',metal='#71858b';
   const floor=(x,y,z,w,d,color=ivory)=>block(color,x,y,z,w,.10,d,'stone');
   const trim=(x,y,z,w,d,color=blue)=>block(color,x,y,z,w,.065,d,'wood');
   const post=(x,z,height,y=.25)=>block(ivory,x,y+height/2,z,.105,height,.11,'stone');
   const decorBox=(color,x,y,z,w,h,d,a=0,finish='wood',glow=false)=>{
    const p=point(x,z);batch.add(BOX,color,p.x-.5,y,p.y-.5,w,h,d,0,turn+a,0,id,glow,finish);
   };
   const flower=(x,z,y=.25,w=.32)=>{
    block('#d2c4ac',x,y+.13,z,w,.26,w*.84,'stone');
    block('#527b53',x,y+.34,z,w*.92,.25,w*.75,'stone');
    for(const dx of[-.08,.07]){
     block('#84a36c',x+dx,y+.48,z+.02,w*.39,.15,w*.49,'stone');
     block('#d7adad',x+dx,y+.57,z+.02,.075,.065,.075,'stone');
    }
   };
   const table=(x,z,y=.25,scale=1)=>{
    const s=scale,top=y+.49;
    pole('#617880',x,y+.24,z,.034*s,.48,'metal');
    pole(oak,x,top-.025,z,.285*s,.065,'wood');
    pole(linen,x,top+.018,z,.295*s,.028,'stone');
    // Four dining chairs have upholstered backs and paired structural legs.
    for(let seat=0;seat<4;seat++){
     const a=seat*Math.PI/2,dx=Math.sin(a),dz=Math.cos(a),xx=x+dx*.43*s,zz=z+dz*.43*s;
     decorBox(royal,xx,y+.20,zz,.23*s,.065,.24*s,a);
     decorBox(blue,xx+dx*.12*s,y+.39,zz+dz*.12*s,.25*s,.33,.045,a);
     for(const side of[-1,1])decorBox(oak,xx+Math.cos(a)*side*.085*s,y+.10,zz-Math.sin(a)*side*.085*s,.030,.20,.035,a);
     const px=x+dx*.155*s,pz=z+dz*.155*s;
     pole('#e4e6d9',px,top+.042,pz,.060*s,.012,'stone');
     pole(seat%2?'#bb8b55':'#78985a',px,top+.057,pz,.034*s,.015,'stone');
     decorBox('#b9c7c7',px+Math.cos(a)*.085*s,top+.047,pz-Math.sin(a)*.085*s,.013,.012,.10*s,a,'metal');
     decorBox('#c6d2d0',px-Math.cos(a)*.085*s,top+.047,pz+Math.sin(a)*.085*s,.013,.012,.10*s,a,'metal');
     pole('#a7c2cb',x+dx*.20*s+Math.cos(a)*.085*s,top+.092,z+dz*.20*s-Math.sin(a)*.085*s,.023,.09,'glass');
    }
    pole('#c8d1c7',x,top+.11,z,.030,.14,'stone');
    block('#cba6a2',x,top+.20,z,.075,.065,.065,'stone');
   };
   const pendant=(x,z,y)=>{
    pole(gold,x,y+.15,z,.012,.36,'metal');
    pole(navy,x,y-.075,z,.13,.10,'metal');
    pole('#e6d6b5',x,y-.14,z,.10,.060,'stone');
    pole('#ffe1a7',x,y-.175,z,.075,.035,'glass',true);
   };
   const rail=(x,y,z,w)=>{
    block('#8ac8d0',x,y+.25,z,w,.45,.035,'glass');
    block(ivory,x,y+.49,z,w+.04,.040,.065,'wood');
    for(let i=0;i<Math.ceil(w/.65)+1;i++)block(gold,x-w/2+i*w/Math.ceil(w/.65),y+.24,z,.025,.48,.04,'metal');
   };
   const arch=(x,z,y,w,h)=>{
    const stem=h-.23;
    for(const side of[-1,1])block(ivory,x+side*w/2,y+stem/2,z,.06,stem,.08,'wood');
    for(let i=0;i<8;i++){
     const a=Math.PI-i*Math.PI/8,b=a-Math.PI/8;
     const x1=x+Math.cos(a)*w/2,y1=y+stem+Math.sin(a)*.23;
     const x2=x+Math.cos(b)*w/2,y2=y+stem+Math.sin(b)*.23;
     const p=point((x1+x2)/2,z);
     batch.add(BOX,ivory,p.x-.5,(y1+y2)/2,p.y-.5,Math.hypot(x2-x1,y2-y1)+.01,.055,.07,0,turn,Math.atan2(y2-y1,x2-x1),id,false,'wood');
    }
   };
   const glyph={A:['010','101','111','101','101'],B:['110','101','110','101','110'],C:['111','100','100','100','111'],
    D:['110','101','101','101','110'],E:['111','100','110','100','111'],F:['111','100','110','100','100'],
    G:['111','100','101','101','111'],H:['101','101','111','101','101'],I:['111','010','010','010','111'],
    K:['101','101','110','101','101'],L:['100','100','100','100','111'],M:['101','111','111','101','101'],
    N:['101','111','111','111','101'],O:['111','101','101','101','111'],P:['110','101','110','100','100'],
    R:['110','101','110','101','101'],S:['111','100','111','001','111'],T:['111','010','010','010','010'],
    U:['101','101','101','101','111']};
   const sign=(text,x,y,z,w,h=.33)=>{
    text=text.replace(/[^A-Z]/g,'');const unit=Math.min(h/6,w/(text.length*4+1));
    block(navy,x,y,z,w,h,.055,'wood');
    block(gold,x,y-h/2,z+.034,w,.018,.016,'metal');
    for(let i=0;i<text.length;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(glyph[text[i]]?.[row]?.[col]==='1')
     block('#f1ddaf',x-(text.length*4-1)*unit/2+(i*4+col)*unit,y+(2-row)*unit,z+.037,unit*.75,unit*.80,.012,'building-sign-essential');
    block('#ffe1a7',x,y+h/2-.015,z+.034,w*.92,.016,.012,'glass',true);
   };
   const roof=(x,z,w,d,eave,rise)=>{
    const half=w/2,angle=Math.atan2(rise,half),length=Math.hypot(half,rise);
    for(const side of[-1,1]){
     const p=point(x+side*half/2,z);
     batch.add(BOX,blue,p.x-.5,eave+rise/2,p.y-.5,length+.05,.09,d,0,turn,-side*angle,id,false,'metal');
     for(let k=0;k<Math.ceil(d/.20);k++){
      const zz=z-d*.47+k*d*.94/(Math.ceil(d/.20)-1),q=point(x+side*half/2,zz);
      batch.add(BOX,royal,q.x-.5,eave+rise/2+.052,q.y-.5,length+.05,.023,.035,0,turn,-side*angle,id,false,'metal');
     }
     block(ivory,x+side*half,eave-.025,z,.10,.14,d+.06,'wood');
    }
    block('#335e89',x,eave+rise+.06,z,.12,.10,d+.09,'metal');
   };
   // A light lattice over open-air seats. The slats create real gaps in the
   // roof and allow the dining area to stay visibly open on all four sides.
   const pergola=(x,z,w,d,y)=>{
    if(w<=.42||d<=.35)return;
    const edge='#d7e3df',slat='#567f99';
    for(const side of[-1,1]){
     const xx=x+side*(w*.5-.055);
     for(const zz of[z-d*.5+.10,z+d*.5-.10])
      block(edge,xx,y*.52+.09,zz,.075,y-.18,.085,'metal');
     block('#c8d6d8',xx,y,z,.115,.085,d+.04,'metal');
    }
    for(let k=0;k<7;k++){
     const zz=z-d*.45+k*d*.90/6;
     block(k%2?slat:edge,x,y+.045,zz,w-.15,.050,.105,'metal');
    }
    for(const xx of[x-w*.27,x+w*.27])
     block('#ffe2af',xx,y-.055,z,.035,.033,d*.73,'glass',true);
   };

   // BLUE DINING VILLAGE — restaurant_large only. Four distinct low-profile
   // modules inside the original front building parcel. No old second storey,
   // no wide opaque facade or whole-lot ceiling. Small/medium stay unchanged.
   if(level===3){
    const kitchenX=2.83,pavilionX=7.23,privateX=2.83,courtyardX=7.23;
    const topZ=rear+1.25,bottomZ=rear+3.74;
    const ivoryFrame='#e0e8e5',clearGlass='#88bac3',warmLamp='#ffe2ad';
    const slab=(x,z,w,d,col)=>floor(x,.16,z,w,d,col);
    // Four separate foundations, one pedestrian axis, visible green gaps.
    slab(kitchenX,topZ,3.02,2.22,'#9eafb0');
    slab(pavilionX,topZ,3.23,2.22,'#b8cac5');
    slab(privateX,bottomZ,3.02,2.26,'#cbd2c9');
    slab(courtyardX,bottomZ,3.23,2.26,'#d0c8ad');
    floor(5.05,.105,9.34,.52,4.82,'#d8cfb9');
    for(const zz of[7.35,8.17,9.03,9.91,10.80,11.68])
     block('#8daea8',5.05,.175,zz,.42,.015,.08,'stone');

    // 1 / Fairy-tale castle kitchen, upper dining gallery and three turrets.
    // Disney-like storybook proportions, without brand characters or logos.
    // All three spires remain inside the original back-left restaurant parcel.
    const kitchenBack=topZ-.91,kitchenFront=topZ+.95;
    const castleCream='#f3e8db',castlePink='#dfc8dd',castleShadow='#b6b2cb';
    const castleBlue='#556da6',spireBlue='#677bc3',spireLilac='#8c7dbd';
    const castleGold='#edcd83',windowBlue='#78b5c7';
    // A narrow two-storey castle core: alternating bands make two levels
    // legible instead of an undetailed tall cuboid.
    block(castleCream,kitchenX,1.79,topZ,2.00,2.96,1.72,'stone');
    block(castlePink,kitchenX,2.17,topZ,2.10,.095,1.86,'stone');
    block(castleShadow,kitchenX,3.29,topZ,2.12,.13,1.86,'stone');
    for(const side of[-1,1]){
     const xx=kitchenX+side*1.035;
     for(const zz of[topZ-.68,topZ+.68]){
      block('#e5d4df',xx,1.55,zz,.13,2.48,.16,'stone');
      block(castleGold,xx,2.96,zz,.16,.075,.18,'metal');
     }
     // Arcaded side glazing, one row per storey.
     for(const yy of[1.30,2.60])for(const zz of[topZ-.48,topZ+.48]){
      block(windowBlue,xx+side*.073,yy,zz,.033,.50,.32,'glass');
      block(castleGold,xx+side*.093,yy+.30,zz,.025,.045,.34,'metal');
     }
    }
    // Front show windows frame a central pointed castle entrance.
    for(const xx of[kitchenX-.65,kitchenX+.65]){
     for(const yy of[1.22,2.64]){
      block(windowBlue,xx,yy,kitchenFront-.055,.29,.51,.045,'glass');
      block(castleGold,xx,yy+.30,kitchenFront-.024,.34,.045,.067,'metal');
      block(castleShadow,xx,yy,kitchenFront-.018,.032,.57,.061,'stone');
     }
    }
    block('#69778f',kitchenX,1.25,kitchenFront-.022,.47,1.08,.055,'wood');
    arch(kitchenX,kitchenFront+.018,.77,.64,1.24);
    block(castleGold,kitchenX,1.94,kitchenFront+.049,.47,.055,.065,'metal');
    for(let n=0;n<5;n++){
     const xx=kitchenX-.80+n*.40;
     block(castleCream,xx,3.44,kitchenFront-.026,.20,.26,.17,'stone');
     block(castleGold,xx,3.585,kitchenFront-.014,.20,.027,.18,'metal');
    }
    // Sculptural pitched central roof, with blue ridgeline and gold crest.
    roof(kitchenX,topZ,2.12,1.84,3.56,.47);
    block(castleGold,kitchenX,4.08,topZ,.07,.05,1.66,'metal');

    // Three independent round turrets and tapered pointed spires give the
    // building its distinctive castle silhouette from all camera angles.
    const turret=(xx,zz,r,baseHeight,roofColor)=>{
     const p=point(xx,zz),shaftH=baseHeight-.29;
     batch.add(CYL,castleCream,p.x-.5,.29+shaftH/2,p.y-.5,r*2,shaftH,r*2,0,0,0,id,false,'stone');
     batch.add(CYL,castlePink,p.x-.5,baseHeight-.11,p.y-.5,r*2+.07,.13,r*2+.07,0,0,0,id,false,'stone');
     for(let n=0;n<5;n++){
      const a=n*2*Math.PI/5,ux=xx+Math.sin(a)*r*.80,uz=zz+Math.cos(a)*r*.80;
      block(castleCream,ux,baseHeight+.065,uz,.10,.27,.10,'stone');
     }
     batch.add(CONE,roofColor,p.x-.5,baseHeight+.47,p.y-.5,r*2.65,.83,r*2.65,0,turn,0,id,false,'metal');
     pole(castleGold,xx,baseHeight+.96,zz,.030,.25,'metal');
     block('#ffe2a1',xx,baseHeight+1.105,zz,.16,.055,.095,'metal');
     for(const yy of[1.28,2.55]){
      block(windowBlue,xx,yy,zz+r+.035,.17,.39,.050,'glass');
      block(castleGold,xx,yy+.22,zz+r+.065,.20,.045,.056,'metal');
     }
    };
    turret(kitchenX-1.22,topZ+.70,.27,3.56,spireBlue);
    turret(kitchenX+1.22,topZ+.70,.27,3.85,spireLilac);
    turret(kitchenX+.82,topZ-.73,.22,3.28,spireBlue);
    // Working restaurant kitchen remains on the ground floor, below the
    // upper ornamental gallery — real hobs, prep, hood and serving pass.
    block('#8ca0a7',kitchenX-.18,.67,topZ-.35,1.53,.63,.40,'metal');
    block('#d8e0db',kitchenX-.18,1.03,topZ-.35,1.65,.055,.44,'metal');
    for(let i=0;i<6;i++){
     const xx=kitchenX-.78+(i%3)*.52,zz=topZ-.46+Math.floor(i/3)*.22;
     pole('#242d35',xx,1.08,zz,.063,.023,'metal');
     if(i%2===0) pole('#adbcc0',xx,1.15,zz,.050,.09,'metal');
    }
    block('#6b8591',kitchenX,1.62,topZ-.50,1.20,.16,.42,'metal');
    block('#d5e0dd',kitchenX,1.77,topZ-.50,1.30,.048,.46,'metal');
    block('#738995',kitchenX,2.08,topZ-.53,.12,.46,.14,'metal');
    // Side-facing outdoor service hatch for waiting guests.
    block(oak,kitchenX,.64,kitchenFront+.095,1.04,.12,.24,'wood');
    block(clearGlass,kitchenX,1.01,kitchenFront+.125,1.06,.29,.041,'glass');
    for(const xx of[kitchenX-.71,kitchenX+.71])
     block(warmLamp,xx,1.91,kitchenFront+.114,.10,.15,.090,'glass',true);
    // Lit small stained glass and gold floor separator identify level two.
    for(const xx of[kitchenX-.55,kitchenX,kitchenX+.55])
     block(xx===kitchenX?'#dba2bc':windowBlue,xx,2.81,kitchenBack-.045,.27,.38,.040,'glass',true);
    block(castleGold,kitchenX,2.18,kitchenBack-.07,2.11,.045,.072,'metal');

    // 2 / Main open dining hall: an independent pitched pavilion rather
    // than kitchen's continuation; four visible furnished dining tables.
    for(const xx of[pavilionX-1.44,pavilionX+1.44])
     for(const zz of[topZ-.95,topZ+.96])
      block(ivoryFrame,xx,1.28,zz,.086,2.08,.086,'metal');
    roof(pavilionX,topZ,3.02,2.05,2.36,.32);
    for(const xx of[pavilionX-1.42,pavilionX+1.42]){
     for(const zz of[topZ-.43,topZ+.45]){
      block(clearGlass,xx,.68,zz,.045,.64,.75,'glass');
      block(ivoryFrame,xx,1.04,zz,.063,.048,.79,'metal');
     }
    }
    for(const xx of[6.48,7.98])for(const zz of[topZ-.53,topZ+.52])
     table(xx,zz,.24,.69);
    for(const xx of[6.48,7.98])
     pendant(xx,topZ,2.13);

    // 3 / FRONT-LEFT OUTDOOR BAR: the former private enclosed dining
    // room is fully removed. Open wooden decking, island counter, stools,
    // slatted canopy, wine racks, warm hanging bulbs and two dining tables.
    const barWood='#bd9772',barDeck='#d9c3a4',barInk='#35516c';
    floor(privateX,.205,bottomZ,2.80,2.08,barDeck);
    for(let n=0;n<9;n++){
     const xx=privateX-1.23+n*.305;
     block(n%2?'#dbcbaf':'#cfb796',xx,.266,bottomZ,.26,.026,1.97,'wood');
    }
    pergola(privateX,bottomZ,2.78,2.03,2.16);
    // U-shaped open bar; narrow counter at rear frees the front for guests.
    const barZ=bottomZ-.67;
    block(barInk,privateX,.57,barZ,2.11,.59,.33,'wood');
    block(barWood,privateX,.90,barZ+.035,2.26,.095,.43,'wood');
    for(const xx of[privateX-1.05,privateX+1.05]){
     block(barInk,xx,.64,barZ+.28,.15,.67,.64,'wood');
     block(barWood,xx,.99,barZ+.29,.20,.06,.70,'wood');
    }
    // Bottles and glass display physically modelled, no live animations.
    for(let i=0;i<6;i++){
     const xx=privateX-.75+i*.30;
     block(i%3===0?'#7c9b79':i%3===1?'#d0a072':'#85a8b7',
      xx,1.25,barZ-.08,.12,.39,.12,'glass');
     block(castleGold,xx,1.47,barZ-.08,.060,.055,.060,'metal');
    }
    for(const xx of[privateX-.67,privateX-.22,privateX+.23,privateX+.68]){
     const p=point(xx,barZ+.49);
     batch.add(CYL,barWood,p.x-.5,.68,p.y-.5,.28,.085,.28,0,0,0,id,false,'wood');
     pole(barInk,xx,.39,barZ+.49,.027,.58,'metal');
     pole('#e0c39b',xx,.18,barZ+.49,.10,.08,'wood');
     block(barWood,xx,.91,barZ+.65,.27,.39,.075,'wood');
    }
    // Preserve both dining tables in this quadrant; patio capacity unchanged.
    for(const xx of[2.18,3.49])table(xx,bottomZ+.63,.24,.65);
    for(const xx of[privateX-.62,privateX+.62])
     pendant(xx,bottomZ-.15,2.05);
    sign('BAR',privateX,1.94,bottomZ-.97,1.54,.35);
    for(const xx of[privateX-1.30,privateX+1.30]){
     for(const zz of[bottomZ-.86,bottomZ+.90]){
      flower(xx,zz,.19,.24);
      block(warmLamp,xx,1.79,zz,.10,.12,.10,'glass',true);
     }
    }

    // 4 / The open courtyard: a real pergola with light passing between
    // beams, four tables, plant islands, independent low lanterns.
    pergola(courtyardX,bottomZ,3.03,2.09,2.17);
    for(const xx of[6.46,7.98])for(const zz of[bottomZ-.53,bottomZ+.53])
     table(xx,zz,.24,.66);
    for(const xx of[courtyardX-1.44,courtyardX+1.44]){
     for(const zz of[bottomZ-.94,bottomZ+.95]){
      flower(xx,zz,.19,.29);
      block('#476f87',xx,.64,zz,.032,.71,.032,'metal');
      block(warmLamp,xx,.99,zz,.14,.15,.13,'glass',true);
     }
    }

    // Shared entrance and wayfinding join the four sub-buildings without
    // turning them into one connected blue block.
    for(const xx of[4.48,5.61])
     block('#d5e1dd',xx,1.02,front+.025,.075,1.50,.075,'metal');
    sign('BLUE DINING',5.045,1.85,front+.048,2.91,.36);
    block('#b2c1bc',5.05,.16,front+.20,.72,.065,.34,'stone');
    for(const xx of[1.35,4.28,5.63,8.86]){
     flower(xx,front-.12,.19,.28);
     block('#d8e9e7',xx,.76,front-.10,.052,.98,.057,'metal');
     block(warmLamp,xx,1.26,front-.10,.16,.13,.16,'glass',true);
    }
    return;
   }
   const roomFront=level===3?front-.58:front-.72,roomRear=rear+.12;
   // Keep the skyline close to street level; no full-height dining cube.
   const eave=level===3?3.90:level===2?2.32:2.18;
   const kitchenW=level===1?1.36:level===2?1.80:2.05,kx=L+kitchenW/2,kz=rear+.75;
   // Split-stone courtyard and slim raised decking. No tall central block.
   floor(cx,.14,mid,R-L+.16,D+.20,'#a8b6b5');
   floor(cx,.205,mid,R-L-.16,D+.04,'#dedbd0');
   floor(cx,.115,front+.13,R-L-.12,.24,'#adbfc1');
   for(let i=0;i<5;i++)block(i%2?sky:ivory,cx-.40+i*.20,.265,front+.13,.15,.014,.15,'stone');

   // Only the REAR-LEFT cooking bay is enclosed: a low warm-stone service
   // volume with skylight glazing. The rest of the restaurant stays open.
   const cookRear=rear+.14,cookFront=Math.min(front-.48,rear+1.77);
   block('#e0e4de',kx,.76,cookRear,kitchenW+.14,1.09,.10,'stone');
   for(const xx of[L+.08,L+kitchenW-.08]){
    block('#e6e7dd',xx,.76,(cookRear+cookFront)/2,.085,1.09,cookFront-cookRear,'stone');
    block('#83b6c2',xx,1.60,(cookRear+cookFront)/2,.048,.54,cookFront-cookRear,'glass');
   }
   block('#5a899f',kx,1.62,cookRear,kitchenW+.15,.045,.11,'metal');
   // A framed, see-through food collection counter replaces the old rear
   // solid wall and connects kitchen service directly to the patio.
   block(oak,kx,.71,cookFront+.03,kitchenW+.11,.20,.24,'wood');
   block('#8caeb5',kx,1.18,cookFront+.08,kitchenW+.08,.56,.035,'glass');
   block(ivory,kx,1.55,cookFront+.10,kitchenW+.12,.075,.09,'metal');

   // Side elevations are narrow structural posts and short glass balustrades,
   // with long clear openings between them rather than opaque blue walls.
   for(const xx of[L+.10,R-.10]){
    for(const zz of[rear+.22,mid,front-.16])
     post(xx,zz,1.78,.22);
    for(const zz of[(rear+mid)*.5,(mid+front)*.5]){
     block('#88bac3',xx,.69,zz,.055,.72,Math.max(.32,(front-rear)*.38),'glass');
     block(ivory,xx,1.07,zz,.065,.045,Math.max(.32,(front-rear)*.38),'wood');
    }
   }
   // Warm trim, flowerbeds and visible table tops keep the building readable
   // from both low and overhead camera angles.
   for(const xx of[L+.20,R-.20]){
    flower(xx,rear+.32,.20,.25);
    flower(xx,front-.19,.20,.25);
   }
   // Stainless show kitchen: range, pots, hood, prep bench, sink and plated
   // meals at a serving pass. It is a kitchen with no surrounding stool row.
   block('#d5dfdf',kx,.96,kz-.52,kitchenW,1.30,.10,'stone');
   block('#8ca0a7',kx,.65,kz-.24,kitchenW*.85,.62,.38,'metal');
   block('#cad6d3',kx,.99,kz-.24,kitchenW*.90,.06,.43,'metal');
   const hobs=level===1?4:6;
   for(let i=0;i<hobs;i++){
    const x=kx-kitchenW*.33+(i%3)*kitchenW*.33,z=kz-.30+Math.floor(i/3)*.18;
    pole('#242d35',x,1.04,z,.060,.020,'metal');
    if(i%2===0){pole('#97a9aa',x,1.10,z,.052,.11,'metal');pole('#ccd4cb',x,1.165,z,.060,.020,'metal');}
   }
   block('#6f858d',kx,1.65,kz-.34,kitchenW*.72,.16,.43,'metal');
   block('#a0b2b6',kx,1.79,kz-.38,kitchenW*.76,.065,.45,'metal');
   block(metal,kx,2.05,kz-.43,.16,.49,.17,'metal');
   block(royal,kx,.57,kz+.30,kitchenW*.86,.58,.34,'wood');
   block('#dec7a6',kx,.91,kz+.30,kitchenW*.95,.10,.45,'stone');
   for(const side of[-1,0,1]){
    pole(linen,kx+side*kitchenW*.25,.985,kz+.30,.07,.016,'stone');
    pole(side?'#9e7449':'#7e9859',kx+side*kitchenW*.25,1.01,kz+.30,.045,.035,'stone');
   }
   block('#d4ded6',kx+kitchenW*.28,1.02,kz-.20,.22,.04,.20,'metal');
   pole(metal,kx+kitchenW*.28,1.16,kz-.30,.014,.27,'metal');
   block(metal,kx+kitchenW*.28,1.30,kz-.24,.025,.025,.13,'metal');
   for(const dx of[-kitchenW*.30,0,kitchenW*.30])pendant(kx+dx,kz+.20,2.05);

   // Distinct dining plans: small three-table bistro; medium six-table
   // family restaurant; large six ground tables plus four upstairs tables.
   if(level===1){
    for(const [x,z]of[[3.53,rear+.87],[5.12,rear+.87],[4.35,front-.38]])table(x,z,.25,.84);
   }else if(level===2){
    for(const x of[4.00,5.89,7.78])for(const z of[rear+.80,front-.48])table(x,z,.25,.87);
   }else{
    for(const x of[4.12,6.07,8.02])for(const z of[rear+1.18,front-.80])table(x,z,.25,.88);
   }
   // Framed arched restaurant windows and doors, not full-height opaque
   // glazing. Customers' dining tables are visible through the open arches.
   const windows=level===1?[L+.52,R-.68]:[L+.58,cx-1.65,cx+1.65,R-.58];
   for(const x of windows){
    post(x,roomFront,level===3?2.10:2.02);
    if(x>kx+kitchenW*.5+.10){
     arch(x-.45,roomFront,.87,.74,1.12);
     block('#8db5bd',x-.45,1.03,roomFront-.01,.66,.31,.025,'glass');
     flower(x-.45,roomFront+.075,.28,.27);
    }
   }
   const entryX=level===1?L+.82:level===2?cx:cx-.10;
   post(entryX-.52,roomFront,2.08);post(entryX+.52,roomFront,2.08);
   arch(entryX,roomFront,.28,.93,1.85);
   // A blue/ivory striped awning shades the dining porch; low valance and
   // concealed warm light are attached to the facade and entrance posts.
   const awningY=level===1?2.05:2.18,awningZ=roomFront+.28,awningW=(R-L)*.64;
   block(blue,cx,awningY,awningZ,awningW,.08,.65,'wood');
   const stripes=Math.ceil(awningW/.25);
   for(let i=0;i<stripes;i++){
    const x=cx-awningW/2+(i+.5)*awningW/stripes;
    block(i%2?ivory:royal,x,awningY+.055,awningZ,awningW/stripes*.91,.025,.64,'wood');
    block(i%2?ivory:blue,x,awningY-.08,awningZ+.31,awningW/stripes*.91,.18,.035,'wood');
   }
   block('#ffe1a7',cx,awningY-.06,awningZ,awningW*.92,.018,.025,'glass',true);
   for(const x of[L+.10,R-.10]){post(x,front+.08,awningY-.25);flower(x,front+.13,.25,.30);}

   // Three visibly different silhouettes, keeping all genuine dining tables.
   // Each tier's blue pitched roof shelters the KITCHEN ONLY; the dining room
   // is a low, open pergola rather than one deep rectangular roof.
   roof(kx,rear+.88,kitchenW+.43,1.67,level===3?3.56:eave,level===1?.45:.48);
   const pergolaLeft=L+kitchenW+.25,pergolaRight=R-.10;
   const pWidth=pergolaRight-pergolaLeft,pCenter=(pergolaLeft+pergolaRight)/2;
   if(level===3){
    const upper=2.47,upperRear=rear+.16,upperFront=front-.48;
    const upperD=upperFront-upperRear,upperMid=(upperRear+upperFront)/2;
    // Rooftop dining is a SLIM FLOATING DECK on visible columns, not a
    // second solid restaurant floor with a huge enclosing upper box.
    floor(cx,upper,upperMid,R-L-.18,upperD,'#b9cbd0');
    for(const xx of[L+.13,cx,R-.13])
     for(const zz of[upperRear+.12,upperFront-.12])
      block('#cfdad9',xx,(upper+.20)*.5,zz,.09,upper-.20,.095,'metal');
    rail(cx,upper+.07,upperFront+.02,R-L-.30);
    for(const xx of[L+.15,R-.15]){
     block('#91bac5',xx,upper+.48,upperMid,.048,.73,upperD-.08,'glass');
     block(ivory,xx,upper+.87,upperMid,.060,.047,upperD-.08,'metal');
    }
    for(const xx of[4.33,7.20])for(const zz of[rear+1.35,front-1.00])
     table(xx,zz,upper+.07,.90);
    // Compact glazed sky lounge at one end, open terrace and pergola beside.
    block('#e0e7e3',kx,upper+.66,upperRear+.08,kitchenW+.08,.84,.08,'stone');
    block('#8dbac5',kx,upper+1.24,upperRear+.07,kitchenW+.04,.32,.055,'glass');
    pergola(pCenter,upperMid,pWidth-.20,Math.min(upperD-.30,3.60),3.61);
    // Clear stair access keeps the elevated dining area visually plausible.
    for(let i=0;i<12;i++){
     const q=i/11,zz=front-.75-q*2.78,y=.31+q*(upper-.31);
     block(i%2?ivory:'#cfc7b8',L+.66,y,zz,.72,.13,.26,'stone');
     block(blue,L+.22,y+.22,zz,.033,.43,.20,'wood');
    }
    for(const xx of[L+.38,R-.38])flower(xx,upperFront-.15,upper+.07,.32);
    pendant(4.33,upperMid,3.28);
    pendant(7.20,upperMid,3.28);
   }else{
    // Small bistro uses one airy canopy, medium gets a wider garden terrace.
    pergola(pCenter,mid,pWidth-.12,D-.38,level===1?2.15:2.27);
    for(const xx of[level===1?3.50:4.1,level===1?5.10:7.5])
     pendant(xx,mid,level===1?2.03:2.16);
   }
   for(const x of[L+.10,R-.10]){
    block(navy,x,1.57,front+.08,.17,.30,.18,'metal');
    block('#e6d4b1',x,1.57,front+.16,.12,.23,.035,'stone');
    block('#ffe1a7',x,1.57,front+.183,.105,.20,.018,'glass',true);
    block(gold,x,1.73,front+.08,.20,.05,.19,'metal');
   }
   // A clear restaurant identity at both the street entrance and the kitchen
   // edge: raised cream letters are visible in daytime, warm light at night.
   sign(level===1?'BLUE BISTRO':level===2?'BLUE RESTAURANT':'BLUE DINING',cx,level===3?3.66:awningY+.08,level===3?front-1.00:roomFront+.66,level===1?2.83:3.40,.35);
   // Menu easel, host desk and a three-dimensional fork-and-spoon emblem.
   const mx=entryX+(level===1?.59:.72),mz=front+.06;
   block(oak,mx,.54,mz,.29,.64,.075,'wood');
   block('#334a55',mx,.72,mz+.048,.26,.34,.022,'wood');
   for(let i=0;i<3;i++)block(ivory,mx,.80-i*.07,mz+.063,.18-i*.025,.014,.012,'stone');
   block(gold,mx,.34,mz+.09,.36,.055,.24,'metal');
   block(blue,entryX-.74,.56,roomFront-.12,.37,.57,.35,'wood');
   block(oak,entryX-.74,.87,roomFront-.12,.43,.055,.39,'wood');
   for(const side of[-1,1]){
    const x=entryX+side*.15;
    pole(gold,x,1.73,roomFront+.09,.018,.33,'metal');
    if(side<0)for(let k=0;k<3;k++)block(gold,x-.045+k*.045,1.94,roomFront+.09,.017,.15,.028,'metal');
    else pole(gold,x,1.94,roomFront+.09,.065,.13,'metal');
   }
   for(const x of[L+.18,R-.18]){flower(x,rear+.27,.25,.28);flower(x,front-.13,.25,.28);}
   // Exhaust belongs above the low cooking pavilion, not the dining pergola.
   const hoodHeight=level===3?3.56:eave;
   block('#889b9e',kx,hoodHeight+.04,rear+.54,.21,.22,.24,'metal');
   block('#cad3ce',kx,hoodHeight+.17,rear+.54,.31,.055,.30,'metal');
   return;
  }

  // THAI 7-ELEVEN CONVENIENCE STORES — small, medium and large.
  // Every size has the recognisable orange-green-red band and a geometric
  // seven/ELEVEN logo. The large store is a genuinely separate 3-pavilion
  // campus; one/two floors only. Zero physics, extra lights or simulations.
  if(t.kind==='shop'){
   const level=t.modelTier||1,W=t.plotWidth,H=t.plotHeight,P=t.parkingZoneDepth;
   // Track only new shop architecture. Parking/asphalt is already in Batch
   // and must NOT be scaled or moved by this visual-only operation.
   const shopStart=level===3?new Map([...batch.data].map(([key,val])=>
    [key,val.items.length])):null;
   const low=this.graphicQuality==='low',cx=W*.5;
   // Keep the large shop's established shapes; translate the whole compound
    // after compression to crop the former two-cell approach.
    const rear=(level===3?6.5:P)+.39,front=(level===3?13:H)-.79;
    const usableW=W-1.82,usableD=front-rear;
   const white='#f3f5f0',silver='#c6d3ce',green='#006940';
   const greenBright='#00844f',orange='#ff7f00',red='#ed1b34';
   const glass='#72aeba',tint='#92bdc5',cream='#ffe6c0';
   const base=(x,y,z,w,h,d,color,finish='stone',glow=false)=>
    block(color,x,y,z,w,h,d,finish,glow);
   const led=(color,x,y,z,w,h,d,tier='detail')=>
    base(x,y,z,w,h,d,color,'shop-night-'+tier,true);
   const plaque=(x,y,z,width=1.05,height=.88)=>{
    // Crisp single-texture 7 and ELEVEN, no subpixel geometry or overlap.
    base(x,y,z,width,height,.072,green,'shop-brand-essential');
    base(x,y,z+.041,width*.935,height*.92,.034,'#fffefa','shop-brand-essential');
    shopSignFace(x,y,z,width*.935,height*.92,.064,.048);
   };
   const solarRoof=(x,z,w,d,y)=>{
    // Mounted photovoltaic glass in two orderly blue-black fields, raised
    // on silver rails; broad surfaces stay visible in LOW and remain within
    // each existing roof's footprint. Nothing animates or casts new lights.
    const rows=level===1?1:2,cols=level===3?2:1;
    const panelW=Math.min(w*.72,(w-.24)/cols-.10);
    const panelD=Math.min(d*.60,(d-.25)/rows-.08);
    for(let col=0;col<cols;col++)for(let row=0;row<rows;row++){
     const xx=x+(col-(cols-1)/2)*(panelW+.09);
     const zz=z+(row-(rows-1)/2)*(panelD+.08);
     base(xx,y+.045,zz,panelW+.055,.055,panelD+.055,silver,'shop-roof-essential');
     base(xx,y+.087,zz,panelW,.036,panelD,'#183a4c','shop-roof-essential');
     base(xx,y+.109,zz,panelW*.94,.014,panelD*.92,'#255c75','shop-roof-essential');
     if(!low){
      for(let i=1;i<4;i++)
       base(xx-panelW*.46+panelW*.92*i/4,y+.120,zz,.018,.018,panelD*.90,
        '#8aaec3','metal');
      base(xx,y+.121,zz,panelW*.92,.016,.018,'#a8c7d2','metal');
     }
    }
    // Elegant chamfer-style raised white perimeter and eave trim.
    base(x,y-.025,z,w+.07,.065,d+.06,white,'metal');
    base(x,y+.007,z,w+.08,.022,d+.07,'#aabcc0','metal');
   };
   const roofCrest=(x,signZ,roofY,maxWidth)=>{
    const width=maxWidth*.73,height=width*.84;
    const plaqueY=roofY+.10+height*.50;
    for(const dx of[-width*.30,width*.30])
     base(x+dx,roofY+.114,signZ-.087,.065,.23,.09,silver,'shop-roof-essential');
    base(x,roofY+.10,signZ-.070,width*.88,.058,.18,green,'shop-roof-essential');
    plaque(x,plaqueY,signZ,width,height);
    led('#fff0cb',x,roofY+.050,signZ+.095,width*.82,.022,.024,'essential');
   };
   const counter=(x,z,y=.28)=>{
    base(x,y+.38,z,.69,.59,.39,'#ece5db');
    base(x,y+.72,z,.77,.080,.47,'#d9d5c7');
    base(x+.14,y+.87,z-.10,.22,.18,.090,'#41565f','metal');
    base(x+.14,y+.87,z-.051,.14,.10,.018,'#b2dde2','glass');
    base(x-.18,y+.76,z+.12,.18,.052,.18,orange,'metal');
   };
   const aisle=(x,z,len=.86,upper=0)=>{
    base(x,upper+.75,z,.37,.94,len,'#e7e8de');
    for(let row=0;row<3;row++){
     const yy=upper+.49+row*.29;
     base(x,yy,z,.47,.052,len+.065,silver,'metal');
     for(let j=0;j<(low?3:5);j++){
      const zz=z-len*.39+(j+.5)*len*.78/(low?3:5);
      base(x,yy+.112,zz,.31,.18,len*.12,
       (j+row)%3===0?orange:(j+row)%3===1?greenBright:'#c99f76','stone');
     }
    }
   };
   const boxes=level===1?[
    {x:cx,z:(rear+front)*.5,w:usableW-.13,d:usableD-.17,upper:false}
   ]:level===2?[
    {x:.91+(usableW-.20)*.31,z:(rear+front)*.5+.03,w:(usableW-.20)*.62,d:usableD-.18,upper:false},
    {x:.91+(usableW-.20)*.62+.20+(usableW-.20)*.19,z:(rear+front)*.5-.18,
     w:(usableW-.20)*.38,d:usableD-.52,upper:false}
   ]:[
    {x:1.73,z:rear+2.79,w:1.62,d:3.59,upper:false},
    {x:3.93,z:rear+3.00,w:2.35,d:4.62,upper:true},
    {x:6.22,z:rear+3.04,w:1.79,d:3.70,upper:false}
   ];
   base(cx,.16,(rear+front)*.5,usableW+.09,.20,usableD+.12,'#c5ccc4');
   for(let n=0;n<boxes.length;n++){
    const shop=boxes[n],{x,z,w,d,upper}=shop,face=z+d*.5,back=z-d*.5;
    const entry=face+.026,bodyHeight=1.64,top=2.14;
    // Three glass-walled pavilions at different depths/widths, no giant
    // concrete retail box. All customer aisles are visible inside.
    base(x,.28,z,w-.08,.12,d-.08,'#e9e7df');
    base(x,.97,back+.078,w-.11,1.35,.12,'#d7dfd6');
    rearService(x,back+.004,w*.75,.32,1.18);
    for(const xx of[x-w*.47,x+w*.47]){
     base(xx,1.09,z,.064,1.52,d-.14,silver,'metal');
     base(xx,1.02,z,.042,1.27,d-.28,tint,'glass');
     for(const zz of[back+.19,face-.18])
      base(xx,1.01,zz,.071,1.33,.061,'#e5eeeb','metal');
    }
    for(const zz of[face-.047]){
     base(x,1.04,zz,w-.18,1.27,.055,glass,'glass');
     retailWindow(x,1.04,zz+.029,w-.21,1.23);
     for(let j=0;j<3;j++){
      const xx=x+(j-1)*w*.28;
      base(xx,1.05,zz+.026,.043,1.40,.065,silver,'metal');
      if(zz>z){
       // Display shelves and refrigerators with real shallow panels.
       base(xx,.52,zz+.072,w*.16,.48,.064,'#dceae8','glass');
       if(!low)base(xx,.45,zz+.11,w*.10,.24,.019,'#86c1d6','glass');
      }
     }
    }
    // Smooth floating canopy, real photovoltaic panels and ONE highly
    // visible rooftop sign per separate pavilion. The sign is independent
    // of fascia text and always included even in the LOW graphics preset.
    base(x,1.83,z,w+.06,.11,d+.10,white,'metal');
    base(x,1.915,z,w+.09,.047,d+.12,silver,'metal');
    solarRoof(x,z,w*.80,d*.72,1.985);
    shopFascia(x,1.847,z,w+.16,d+.19);
    if(!upper)roofCrest(x,face-.19,1.978,Math.min(1.22,w*.70));
    led(cream,x,1.73,face+.065,w*.85,.027,.024,'essential');
    for(const xx of[x-w*.40,x+w*.40])
     led('#d3ffea',xx,1.02,face+.067,.026,1.03,.020,'essential');
    if(!low){
     led('#ffe9be',x,1.97,back+.05,w*.73,.018,.026);
     for(const xx of[x-w*.45,x+w*.45])
      led('#c8f3e6',xx,1.69,z,.020,.025,d*.70);
    }
    if(upper){
     // Only the centre of the LARGE compound reaches an actual second
     // storey; side convenience blocks remain modest one-storey volumes.
     base(x,2.16,z,w-.14,.13,d-.25,'#e8e8df');
     base(x,2.83,back+.10,w-.16,1.15,.12,white);
     for(const zz of[face-.06]){
      base(x,2.88,zz,w-.19,1.01,.045,glass,'glass');
     retailWindow(x,2.88,zz+.024,w-.22,.97);
      for(const xx of[x-w*.31,x,x+w*.31])
       base(xx,2.89,zz+.042,.029,1.11,.047,silver,'metal');
      if(zz>z)led('#fff0d0',x,3.25,zz+.07,w*.77,.026,.019,'essential');
     }
     for(const xx of[x-w*.45,x+w*.45])
      base(xx,2.90,z,.049,1.09,d-.28,tint,'glass');
     base(x,3.50,z,w+.14,.11,d+.13,white,'metal');
     base(x,3.58,z,w+.17,.048,d+.16,silver,'metal');
     solarRoof(x,z,w*.81,d*.70,3.665);
     shopFascia(x,3.515,z,w+.24,d+.23);
     roofCrest(x,face-.17,3.600,Math.min(1.24,w*.62));
     led(cream,x,3.45,face-.075,w*.87,.028,.028,'essential');
     if(!low)led('#bfeee2',x,3.62,face-.072,w*.87,.017,.020);
    }
    // Squared, aligned interior category labels fixed to actual vertical
    // rear shelving: no rotated floating text or tilted signs.
    if(!low){
     for(const dx of[-w*.22,w*.14]){
      base(x+dx,1.49,back+.20,w*.22,.13,.040,green,'metal');
      base(x+dx,1.49,back+.226,w*.15,.060,.019,'#f1ecd9','shop-brand-essential');
     }
    }
    // Counters and three-dimensional stocked aisles visible through glass.
    counter(x-w*.24,face-.55,.24);
    for(let j=0;j<(low?2:3);j++){
     const xx=x+(j-1)*w*.17;
     aisle(xx,z-.10,d*.37);
    }
    // Timeless exterior: a narrow cafe bench, safe porch and two pots.
    for(const sx of[-1,1]){
     const px=x+sx*w*.34;
     base(px,.38,face+.04,.29,.055,.14,'#bba58b','wood');
     base(px,.28,face+.03,.029,.15,.15,'#a4b0a7','metal');
    }
    if(level===3)for(const dx of[-w*.28,w*.28])
     led('#ffe7bc',x+dx,.40,face+.087,.080,.024,.035,'essential');
   }
   // Site landscaping and the pedestrian approach, completely separate
   // from the original parking-zone geometry and roadway reservations.
   for(const x of[1.10,W-1.10]){
    base(x,.26,front-.15,.34,.18,.29,'#d6d5c7');
    base(x,.45,front-.15,.26,.23,.25,greenBright,'foliage');
    base(x,.60,front-.15,.19,.12,.19,'#87ab7c','foliage');
    led(cream,x,.70,front-.15,.055,.050,.048,'essential');
   }
   // The rear HALF of every large-store pavilion is now only 50% deep.
   // Keep the front entrance, 7-ELEVEN crests, solar roofs and storefront
   // face pinned in place. Re-map both ENDPOINTS of long roof/wall pieces
   // so they shrink exactly without creating gaps or overlapping parking.
   if(shopStart){
    const hinge=10.20,fold=v=>v>=hinge?v:hinge-(hinge-v)*.50;
    for(const [key,group] of batch.data){
     const first=shopStart.get(key)||0;
     for(let i=first;i<group.items.length;i++){
      const mesh=group.items[i],dx=mesh.x-b.x,dz=mesh.z-b.y;
      const rot=b.rotation||0;
      const u=rot===0?dx:rot===1?dz:rot===2?W-dx:W-dz;
      const v=rot===0?dz:rot===1?H-dx:rot===2?H-dz:dx;
      const rear=fold(v-mesh.sz*.5),front=fold(v+mesh.sz*.5);
      const p=point(u,(rear+front)*.5-2);
      mesh.x=p.x-.5;mesh.z=p.y-.5;mesh.sz=front-rear;
     }
    }
    // Parking now meets the compact store parcel directly, with no filler
    // apron or contrasting white pedestrian strip between the two.
   }
   return;
  }

  // CENTRAL GRAND MALL - custom, TWO-storey mall_large only.
  // Entire architectural and garden footprint stays inside the existing
  // 11x13 plot's FRONT half. Rear 60-bay parking, road gates, routes, saves
  // and visitor/service capacity remain exactly as provided by parkingLot.
  // This deliberately replaces the glass cylinders of mall_large, NOT the
  // smaller/medium Apple-style mall designs. Static instancing only.
  if(b.key==='mall_large'){
   const W=t.plotWidth,H=t.plotHeight,P=t.parkingZoneDepth,low=this.graphicQuality==='low';
   const mid=W*.5,front=11.62;
   const white='#edece5',ivory='#e6dfd5',steel='#b9ced0',wood='#ad7951';
   const glass='#75b4ca',glassLit='#a0d1da',red='#c72e37',brandWhite='#fff8ec';
   const warm='#ffdfb0',plant='#619b67';
   const led=(color,u,y,v,w,h,d,grade='essential')=>
    block(color,u,y,v,w,h,d,'mall-night-'+grade,true);
   const cyl=(color,u,y,v,r,h,finish='stone')=>{
    const p=point(u,v);
    batch.add(CYL_SMOOTH,color,p.x-.5,y,p.y-.5,r,h,r,0,turn,0,id,false,finish);
   };
   const roofStrip=(u,v,w,d,y=4.12)=>{
    block(white,u,y,v,w,.135,d,'metal');
    block('#bbc5c4',u,y+.090,v,w+.045,.055,d+.050,'metal');
   };
   const edge=(u,y,v,w,d,color=steel)=>block(color,u,y,v,w,.060,d,'metal');
   const glassWall=(u,y,v,w,h,side='front')=>{
    block(glass,u,y,v,w,h,.045,'glass');
     if(side==='front')retailWindow(u,y,v+.024,w-.03,h-.04);
    const count=Math.max(3,Math.round(w/.48));
    for(let i=1;i<count;i++){
     const x=u-w/2+i*w/count;
     block('#d5e4e2',x,y,v+.028,.035,h+.040,.028,'metal');
    }
    edge(u,y+h*.5+.025,v,w+.08,.057);
    if(side==='front')led(warm,u,y-h*.32,v+.048,w*.75,.025,.025);
   };
   const glyph={
    A:['010','101','111','101','101'],C:['111','100','100','100','111'],
    E:['111','100','110','100','111'],L:['100','100','100','100','111'],
    N:['101','111','111','111','101'],R:['110','101','110','101','101'],
    T:['111','010','010','010','010']
   };
   // Pixel geometry is pinned to the public-facing plane, with stable
   // widths and no rotated tiny letters. Marked mall-sign to survive Low LOD.
   const sign=(text,u,y,v,width,height=.40)=>{
    block(red,u,y,v,width,height,.080,'metal');
    block('#e49b91',u,y+height*.48,v+.044,width*.98,.018,.023,'metal');
    const unit=Math.min(height/6.1,width/(text.length*4+.8));
    for(let n=0;n<text.length;n++)for(let row=0;row<5;row++)for(let col=0;col<3;col++){
     if(glyph[text[n]]?.[row]?.[col]!=='1')continue;
     block(brandWhite,u-(text.length*4-1)*unit/2+(n*4+col)*unit,
      y+(2-row)*unit,v+.058,unit*.92,unit*.92,.055,'mall-sign');
    }
    led('#ffe6d7',u,y-height*.47,v+.062,width*.86,.024,.023);
   };
   const shrub=(u,v,r=.21)=>{
    cyl('#d2c7b6',u,.24,v,r,.16);
    cyl('#4e8552',u,.39,v,r*.80,.18,'foliage');
    cyl('#79ac74',u,.51,v,r*.60,.13,'foliage');
   };
   const tree=(u,v)=>{
    cyl('#9e8164',u,.56,v,.057,.86,'wood');
    cyl('#69a56a',u,1.16,v,.22,.64,'foliage');
    cyl('#86b278',u,1.48,v,.15,.31,'foliage');
   };
   const diagonal=(col,u1,y1,u2,y2,v,thick=.12)=>{
    // Three short joined pieces stay within the roadside clearance even
    // under conservative bounding-box checks at all plot rotations.
    for(let n=0;n<3;n++){
     const a=(n+.0)/3,c=(n+1)/3;
     const x1=u1+(u2-u1)*a,yA=y1+(y2-y1)*a;
     const x2=u1+(u2-u1)*c,yB=y1+(y2-y1)*c;
     const p=point((x1+x2)*.5,v);
     batch.add(BOX,col,p.x-.5,(yA+yB)*.5,p.y-.5,
      Math.hypot(x2-x1,yB-yA),thick,.125,0,turn,
      Math.atan2(yB-yA,x2-x1),id,false,'metal');
    }
   };
   // Original front-lot grounding, pedestrian entrance and back-edge setback.
   block('#bdaba4',mid,.13,9.46,9.10,.21,5.72,'stone');
   block(ivory,mid,.29,9.46,9.00,.14,5.62,'stone');
   // Keep parking, original ground plaza, fountain, pylon and public
   // forecourt fixed. Only scale the BUILDING meshes created between
   // these two batch snapshots, including roof, glazing, signs, terraces.
   const mallBuildingStart=new Map([...batch.data].map(([key,g])=>[key,g.items.length]));
   // Main entrance: double-height glass atrium, deep champagne/wood frame.
   // Unlike the old circular pavilion, this reads like CENTRAL's front hall.
   block('#c1d0d0',mid,.36,9.35,2.86,.12,4.86,'stone');
   block(glass,mid,2.27,9.45,2.64,3.56,4.28,'glass');
   glassWall(mid,2.19,11.58,2.60,3.40);
   for(const x of[4.18,6.82]){
    block(white,x,2.17,11.55,.25,3.85,.24,'metal');
    led(warm,x,2.22,11.683,.045,3.11,.025);
   }
   // Visible main doorway and transparent entrance awning remain at FRONT.
   block('#476e76',mid,.73,11.660,1.26,.97,.060,'glass');
   for(const x of[5.10,5.90])
    block('#c7e2df',x,.77,11.710,.036,1.05,.063,'metal');
   block('#a6d6df',mid,1.52,11.78,2.26,.10,.66,'glass');
   edge(mid,1.58,11.79,2.32,.69,white);
   led(warm,mid,1.47,11.95,2.02,.026,.024);
   // Red CENTRAL banner is large enough to read from the normal city camera.
   sign('CENTRAL',mid,3.75,11.736,2.54,.48);
   // Two white angled structural fins frame the full-height glass portal.
   diagonal(white,4.02,1.12,4.37,3.71,11.61,.14);
   diagonal(white,6.98,1.12,6.63,3.71,11.61,.14);
   roofStrip(mid,9.12,2.95,4.48,4.15);
   led('#fff0cc',mid,4.065,11.53,2.63,.031,.035);
   // Split right and left wings: open storefronts below, real upper retail
   // glazing behind terrace decks, two occupied floors MAX.
   for(const [wing,x,shift] of[[0,2.58,0],[1,8.42,-.12]]){
    const w=2.78,back=7.16+shift,face=11.36+shift,bodyZ=(back+face)*.5;
    block('#dedbd2',x,.39,bodyZ,w,.12,face-back,'stone');
    // Slender solid rear service wall, never one giant opaque building cube.
    block('#e0dfd8',x,1.18,back+.065,w-.12,1.50,.125,'stone');
    rearService(x,back-.012,w*.72,.45,1.35);
    glassWall(x,1.22,face,w-.12,1.56);
    // Side glass return and bronze verticals add meaningful structure.
    for(const side of[-1,1]){
     const xx=x+side*w*.47;
     block(glassLit,xx,1.20,bodyZ,.055,1.60,face-back-.16,'glass');
     for(const zz of[7.72,8.64,9.55,10.47])
      block(steel,xx,1.20,zz,.07,1.52,.055,'metal');
    }
    block('#d6cbba',x,2.19,bodyZ,w+.06,.16,face-back,'stone');
    // Real second-floor plate, separated from rooftop by the upper facade.
    block(ivory,x,2.305,bodyZ,w-.10,.105,face-back-.15,'stone');
    edge(x,2.31,face,w+.15,.12,white);
    led(warm,x,2.25,face+.065,w*.83,.029,.025);
    // 2F retail recedes behind a café terrace with visible glass balustrade.
    const upperBack=back+.07,upperFace=10.13+shift;
    const upZ=(upperBack+upperFace)*.5,upD=upperFace-upperBack;
    block(white,x,3.17,upperBack+.07,w-.12,1.62,.13,'stone');
    glassWall(x,3.19,upperFace,w-.14,1.45);
    for(const side of[-1,1]){
     const xx=x+side*w*.48;
     block('#8dc4d3',xx,3.20,upZ,.053,1.45,upD-.12,'glass');
    }
    roofStrip(x,upZ,w+.22,upD+.17,4.15);
    led(warm,x,4.02,upperFace+.075,w*.83,.035,.031);
    if(!low){
     led('#c8edf4',x,4.235,upperFace+.070,w*.86,.023,.030,'detail');
     for(const xx of[x-w*.40,x+w*.40])
      led('#d7edf0',xx,3.12,upperFace+.073,.024,.84,.020,'detail');
     led('#fff4d6',x,2.64,face-.13,w*.76,.024,.026,'detail');
     led('#b9e5ed',x,1.86,face+.059,w*.79,.018,.025,'detail');
    }
    // Roof terraces on BOTH wings with glass guard rails and café furniture.
    const terraceZ=(upperFace+face)*.5;
    block('#b8946d',x,2.32,terraceZ,w-.16,.07,face-upperFace-.06,'wood');
    block('#9ccad2',x,2.55,face-.10,w-.17,.42,.040,'glass');
    edge(x,2.79,face-.10,w-.16,.042,steel);
    for(const xx of[x-w*.36,x+w*.36]){
     block('#bba486',xx,2.42,terraceZ,.23,.045,.23,'wood');
     block('#a6d2d3',xx,2.66,terraceZ,.38,.045,.38,'glass');
     shrub(xx,terraceZ+.16,.12);
    }
    // Angular white architecture with bronze inlay resembling reference.
    diagonal(white,x-w*.52,.73,x-w*.32,2.77,face+.035,.16);
    diagonal(white,x+w*.53,.73,x+w*.32,2.77,face+.035,.16);
    if(!low){
     diagonal(wood,x-w*.46,.91,x-w*.29,2.67,face+.112,.055);
     diagonal(wood,x+w*.47,.91,x+w*.29,2.67,face+.112,.055);
    }
    // Prominent wing signage, low-grade meshes stay visible.
    if(wing===1)sign('CENTRAL',x,2.02,face+.130,2.18,.33);
   }
   // The reference mall reads as ONE architecture, not three detached shops:
   // stepped linking roof, clean white parapet and large flat charcoal deck.
   // The roofing is a shallow H-shaped connection behind the glass atrium;
   // every skylight remains visible from overhead, all below two-storey cap.
   block('#cac7c0',5.50,4.155,8.49,8.38,.065,2.39,'stone');
   block('#aaa6a4',5.50,4.202,8.49,8.17,.027,2.24,'metal');
   // Thin architectural fascia runs only along the back and side boundaries.
   block(white,5.50,4.28,7.22,8.48,.16,.15,'metal');
   for(const x of[1.29,9.71])
    block(white,x,4.28,8.44,.145,.16,2.46,'metal');
   led(warm,5.50,4.18,7.32,7.90,.023,.026);
   if(!low)for(const x of[1.39,9.61])
    led('#c4e7ee',x,4.17,8.44,.021,.023,2.12,'detail');
   // Carved white front-bay frames with narrow bronze inner rebates:
   // the signature deep V / folded frames of the reference photo.
   for(const [x,face] of[[2.58,11.36],[8.42,11.24]]){
    for(const side of[-1,1]){
     const off=side*1.13;
     diagonal(white,x+off,.70,x+off*.77,2.05,face+.13,.21);
     if(!low)diagonal(wood,x+off*.93,.86,x+off*.72,1.98,face+.21,.052);
    }
    edge(x,2.13,face+.14,2.45,.15,white);
    led(warm,x,2.055,face+.20,2.24,.028,.027);
    // Retail-level warm interior boutique display behind tinted glazing.
    if(!low)for(const dx of[-.65,0,.65]){
     block('#decbb6',x+dx,.57,face-.15,.34,.12,.24,'wood');
     block(dx===0?'#88a9b4':'#b0bb99',x+dx,.86,face-.14,.18,.48,.16,'glass');
     led('#ffeac8',x+dx,1.13,face-.145,.25,.028,.019,'detail');
    }
   }
   // Side elevation: tall warm wood strip and readable red CENTRAL banner.
   // The text is extruded geometry on a plane facing the east side street.
   block('#a87855',9.83,2.81,9.25,.07,2.04,1.70,'wood');
   const sideBlock=(c,u,y,v,w,h,d,finish='metal',lit=false)=>{
    // Width runs along parcel Z, not X, so both the real vertices and
    // conservative collision/LOD bounding checks respect roadside margins.
    block(c,u,y,v,d,h,w,finish,lit);
   };
   sideBlock(red,9.885,2.97,9.27,1.47,.48,.070);
   const sideText='CENTRAL',sideCell=.040;
   for(let n=0;n<sideText.length;n++)for(let row=0;row<5;row++)for(let col=0;col<3;col++){
    if(glyph[sideText[n]]?.[row]?.[col]!=='1')continue;
    sideBlock(brandWhite,9.931,2.97+(2-row)*sideCell,
      9.27-(sideText.length*4-1)*sideCell/2+(n*4+col)*sideCell,
      sideCell*.87,sideCell*.87,.035,'mall-sign');
   }
   led(warm,9.88,2.67,9.27,.02,.021,1.23);
   // Terrace café: tables, warm parasols and planted balustrade.
   // This is decorative only, with zero additional customers/trips.
   if(!low)for(const [x,z] of[[1.94,10.50],[3.18,10.50],[7.80,10.39],[8.93,10.39]]){
    cyl('#9f7958',x,2.53,z,.025,.35,'wood');
    cyl('#ebdfc9',x,2.72,z,.22,.04,'wood');
    cyl('#d7c6a2',x,2.79,z,.31,.055,'wood');
    for(const dx of[-.24,.24])
     block('#b38d6a',x+dx,2.45,z+.25,.17,.070,.16,'wood');
   }
   for(const [x,z] of[[1.41,10.62],[3.78,10.53],[7.27,10.48],[9.55,10.38]]){
    block('#b99b77',x,2.42,z,.34,.12,.30,'wood');
    cyl('#598d60',x,2.56,z,.135,.17,'foliage');
    if(!low)cyl('#7cad7a',x,2.69,z,.10,.11,'foliage');
   }
   // Three simple skylights on a LOW-POLY flat roof, service units behind.
   // Non-occupied rooftop geometry stays below 4.60 world units.
   for(const [u,v] of[[2.52,8.64],[5.50,8.65],[8.47,8.61]]){
    block('#d2e5e3',u,4.264,v,.94,.074,.64,'metal');
    block('#6eabbc',u,4.310,v,.77,.026,.48,'glass');
    for(const dx of[-.25,.25])
     block('#e8f2ec',u+dx,4.331,v,.028,.025,.46,'metal');
   }
   for(const u of[3.34,7.85]){
    block('#acb7b7',u,4.275,7.70,.27,.22,.39,'metal');
    block('#697e87',u,4.393,7.70,.20,.025,.31,'metal');
   }
   // Roof lobby gets extra blue-white glass lantern slots on either side
   // of the central skylight, keeping the reference low-poly silhouette.
   if(!low)for(const [u,v] of[[4.45,8.08],[6.54,8.10]]){
    block('#b7d4d5',u,4.265,v,.57,.065,.49,'metal');
    block('#80bdcb',u,4.302,v,.46,.025,.36,'glass');
    edge(u,4.326,v,.48,.029,white);
   }
   const mallBuildingEnd=new Map([...batch.data].map(([key,g])=>[key,g.items.length]));
   // Brand pylon at the front-left, located on the pedestrian court only.
   block('#a67d58',1.15,1.04,11.91,.43,1.54,.34,'wood');
   block(white,1.15,2.25,11.91,.64,2.14,.37,'metal');
   block(red,1.15,2.71,12.123,.56,1.09,.055,'metal');
   // White geometric flower cross, readable at Low render distance.
   for(const angle of[0,Math.PI/4,Math.PI/2,-Math.PI/4]){
    const p=point(1.15,12.165);
    batch.add(BOX,brandWhite,p.x-.5,2.95,p.y-.5,
     .35,.048,.075,0,turn,angle,id,false,'mall-sign');
   }
   block(brandWhite,1.15,2.35,12.165,.31,.066,.060,'mall-sign');
   if(!low)sign('CENTRAL',1.15,2.02,12.146,.59,.125);
   // Front public plaza fountain, raised planters, benches and warm path LEDs.
   cyl('#dfdbd0',mid,.245,12.15,.36,.15);
   cyl('#73bad4',mid,.337,12.15,.30,.045,'water');
   cyl('#e8ebe2',mid,.43,12.15,.115,.16);
   cyl('#81c7de',mid,.515,12.15,.073,.028,'water');
   for(const u of[1.72,3.78,7.23,9.30]){
    shrub(u,12.08,.17);
    block('#ab8a68',u,.39,12.30,.45,.045,.13,'wood');
    if(!low)tree(u,11.75);
    led(warm,u,.37,11.96,.060,.025,.042);
   }
   for(const u of[4.40,6.60])
    led('#c4ebef',u,.28,12.34,.25,.018,.036);
   // Lightweight planted rear screening stays in front of parking lanes.
   if(!low)for(const u of[1.35,9.65])shrub(u,6.92,.17);
   // Uniformly scale the Central mall architecture to 80% around its
   // footprint centre (not the whole building parcel). 3D scale includes
   // height. No changes to gates, 60 real stalls, lot paint or saved plots.
   // The same model works under all four parcel rotations.
   const scale=.80,pivotU=mid,pivotV=9.46;
   for(const [key,g] of batch.data){
    const begin=mallBuildingStart.get(key)||0;
    const end=mallBuildingEnd.get(key)||0;
    for(let i=begin;i<end;i++){
     const item=g.items[i],dx=item.x-b.x,dz=item.z-b.y,rot=b.rotation||0;
     const u=rot===0?dx:rot===1?dz:rot===2?W-dx:W-dz;
     const v=rot===0?dz:rot===1?H-dx:rot===2?H-dz:dx;
     const p=point(pivotU+(u-pivotU)*scale,pivotV+(v-pivotV)*scale);
     item.x=p.x-.5;item.z=p.y-.5;item.y*=scale;
     item.sx*=scale;item.sy*=scale;item.sz*=scale;
    }
   }
   return;
  }

  // APPLE-STYLE GLASS GALLERIA: the retail park is deliberately ONE storey
  // for small/medium, TWO at large. Thin floating silver roofs, faceted
  // curved transparent atrium, separate airy shop pavilions and roof gardens.
  // No massive opaque cuboid, third storey, brand mark, moving light or
  // dynamic shadow: static instanced low-poly meshes inside the original lot.
  if(t.kind==='mall'){
   const tier=t.modelTier||1,floors=tier===3?2:1,W=t.plotWidth,H=t.plotHeight;
   const P=t.parkingZoneDepth,cx=W/2;
   const rear=P+.36,front=H-.88,mid=(rear+front)/2,depth=front-rear;
   const ivory='#e5e9e6',silver='#c4d4d6',stone='#e6dfd5';
   const dark='#314e5a',glass='#77b7c6',glass2='#87bfcc',bronze='#b69a67';
   const slab=.14,unit=2.07,base=.22,ceiling=base+floors*unit;
   const width=W-2.19,atriumW=tier===1?1.27:tier===2?2.00:2.24;
   const gap=tier===1?.17:.32,wingW=(width-atriumW-2*gap)/2;
   const wingX=atriumW*.5+gap+wingW*.5;
   const solid=(c,x,y,z,w,h,d,finish='stone',lit=false)=>
    block(c,x,y,z,w,h,d,finish,lit);
   const low=this.graphicQuality==='low';
   const glow=(c,x,y,z,w,h,d)=>solid(c,x,y,z,w,h,d,'glass',true);
   const circle=(color,x,y,z,r,h,finish='stone',lit=false)=>{
    const p=point(x,z);
    batch.add(CYL_SMOOTH,color,p.x-.5,y,p.y-.5,r,h,r,0,turn,0,id,lit,finish);
   };
   const planter=(x,z,y=.20,scale=.27)=>{
    circle('#d8d7ce',x,y+.08,z,scale*1.05,.16);
    circle('#8baf81',x,y+.23,z,scale*.94,.18,'foliage');
    circle('#76a474',x,y+.34,z,scale*.84,.16,'foliage');
   };
   const trim=(x,y,z,w,d,col=silver)=>solid(col,x,y,z,w,.065,d,'metal');
   const trimLamp=(x,y,z,w,d,col='#ffe7bf')=>glow(col,x,y,z,w,.020,d);
   // Premium nighttime styling: actual luminous instanced strips and niches,
   // not real point lights, shadows, reflections or animated particles.
   // Runtime LOD keeps essentials visible in Low, hides detail meshes.
   const mallLED=(c,x,y,z,w,h,d,grade='detail')=>
    solid(c,x,y,z,w,h,d,'mall-night-'+grade,true);
   const warm='#ffe5b6',ice='#c9edf3',champagne='#ffd69c';
   const letters={A:['010','101','111','101','101'],C:['111','100','100','100','111'],
    D:['110','101','101','101','110'],E:['111','100','110','100','111'],
    F:['111','100','110','100','100'],G:['111','100','101','101','111'],
    H:['101','101','111','101','101'],I:['111','010','010','010','111'],
    L:['100','100','100','100','111'],M:['101','111','111','101','101'],
    N:['101','111','111','111','101'],O:['111','101','101','101','111'],
    P:['110','101','110','100','100'],R:['110','101','110','101','101'],
    S:['111','100','111','001','111'],T:['111','010','010','010','010'],
    U:['101','101','101','101','111'],V:['101','101','101','101','010'],
    W:['101','101','111','111','101'],Y:['101','101','010','010','010']};
   const label=(word,x,y,z,w,h=.29)=>{
    const text=word.replace(/[^A-Z]/g,''),cell=Math.min(h/6,w/(text.length*4+1));
    solid(dark,x,y,z,w,h,.045,'metal');
    solid(bronze,x,y-h/2,z+.027,w,.018,.012,'metal');
    // Raised brass letters stay visible in daylight. Concealed warm strips
    // light the sign at night instead of replacing the letters with glow.
    for(let i=0;i<text.length;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)if(letters[text[i]]?.[row]?.[col]==='1')
     solid('#e3cf9c',x-(text.length*4-1)*cell/2+(i*4+col)*cell,y+(2-row)*cell,z+.032,cell*.76,cell*.80,.012,'building-sign-essential');
    solid('#ffdfa2',x,y+h/2-.013,z+.028,w*.92,.014,.012,'glass',true);
   };

   // Four footprint-safe landing slabs: no added roads, parking, gates or
   // simulation changes. Pedestrian court shows clearly from bird's eye.
   solid('#bdaba4',cx,.13,mid,width+.12,.21,depth+.13);
   solid(stone,cx,base+slab*.5,mid,width,slab,depth);
   solid('#c1c8c1',cx,.15,front+.17,width-.10,.095,.26);
   for(let n=0;n<7;n++){
    const x=cx-width*.44+n*width*.88/6;
    solid(n%2?'#d9dfd7':'#e3e5dd',x,.207,front+.17,.15,.016,.25,'stone');
   }
   // Two retail wings are separate from the glazed atrium; different
   // fore-aft positions and roof heights eliminate the old wide box.
   for(const side of[-1,1]){
    const x=cx+side*wingX;
    const z=mid+(side>0?(tier===1?-.07:-.16):.13);
    const d=depth-(tier===1?.19:.29),back=z-d*.5,face=z+d*.5;
    const h=side>0&&tier===2?2.00:unit;
    // Retail sales floors visible through lightly tinted glazing on all four
    // faces; masonry only in a narrow rear service core.
    solid('#d6e3e0',x,.31,z,wingW-.09,.07,d-.10);
    solid('#d1d8d1',x,.91,back+.085,wingW-.17,1.25,.12,'stone');
    rearService(x,back+.010,wingW*.80,.32,1.13);
    for(const xx of[x-wingW*.46,x+wingW*.46]){
     for(const zz of[back+.20,face-.17])
      solid('#d8e3e1',xx,1.12,zz,.068,1.59,.070,'metal');
     solid(glass2,xx,.98,z,.046,1.30,d-.26,'glass');
     trim(xx,1.78,z,.048,d-.25);
     trimLamp(xx,1.72,z,.017,d-.40);
    }
    for(const zz of[back+.08,face-.06]){
     solid('#8ebdc7',x,1.04,zz,wingW-.20,1.31,.043,'glass');
     if(zz>z)retailWindow(x,1.04,zz+.023,wingW-.23,1.27);
     for(let k=0;k<4;k++){
      const xx=x-wingW*.37+(k+.5)*wingW*.74/4;
      solid(silver,xx,1.10,zz+.029,.029,1.42,.033,'metal');
      // Lit showcase pedestal with coloured products, no moving displays.
      if(zz>z){
       solid('#e8e8dd',xx,.47,zz+.07,wingW*.15,.08,.13);
       solid(k%2?'#8dbaa8':'#88abbc',xx,.68,zz+.09,.12,.31,.065,'glass');
       if(!low||k%2===0)glow('#ffe2ae',xx,.79,zz+.105,.105,.025,.011);
      }
     }
     trim(x,1.74,zz,wingW-.07,.070);
     if(!low)trimLamp(x,1.79,zz,wingW*.85,.026);
     // Warm display illumination behind transparent storefronts; bronze
     // cornice and thin ice-blue frame are legible in the evening.
     mallLED(warm,x,1.55,zz+(zz>z?.064:-.064),wingW*.77,.026,.019,'essential');
     if(!low)mallLED(ice,x,1.83,zz+(zz>z?.045:-.045),
      wingW*.87,.019,.019);
    }
    // Flying roof: a thin silver plane and curved end pieces, unlike heavy
    // storey-wide wall boxes. Low profile for all types.
    solid('#dce6e4',x,2.12,z,wingW+.19,.115,d+.13,'metal');
    solid('#b9c8cc',x,2.20,z,wingW+.20,.047,d+.13,'metal');
    for(const xx of[x-wingW*.49,x+wingW*.49])
     circle('#b9c8cc',xx,2.19,z,.20,.055,'metal');
    // Edge-lit floating canopy. The warm inner soffit stays in Low,
    // while the longer cyan roof crown is optional in High/Medium.
    mallLED(warm,x,2.025,face-.09,wingW*.85,.024,.028,'essential');
    mallLED(champagne,x,2.025,back+.10,wingW*.72,.024,.028,'essential');
    if(!low){
     mallLED(ice,x,2.247,face-.055,wingW*.87,.021,.026);
     for(const sx of[-1,1])
      mallLED(ice,x+sx*wingW*.48,2.246,z,.027,.021,d*.70);
    }
    // Matte metal mullions catch refined warm edge illumination without
    // turning the whole transparent facade into an opaque light wall.
    for(const sx of[-1,1]){
     const xx=x+sx*wingW*.43;
     mallLED(champagne,xx,1.23,face+.021,.022,.79,.022,'essential');
     if(!low)mallLED(ice,xx,1.02,back-.040,.020,.85,.021);
    }
    if(tier===1){
     label(side<0?'STUDIO':'MARKET',x,1.65,face+.045,wingW*.91,.235);
    }else if(tier===2){
     label(side<0?'STUDIO':'GALLERY',x,1.65,face+.056,Math.min(wingW*.90,2.36),.245);
    }else{
     label(side<0?'GALLERY':'MARKET',x,1.65,face+.056,Math.min(wingW*.90,2.36),.25);
    }
    // Large: upper-floor gallery stays on separate thin independent wings.
    // This is the ONLY upper level; there is no third tier or rooftop block.
    if(floors===2){
     solid(stone,x,2.24,z,wingW-.17,.14,d-.25,'stone');
     solid('#d0d9d6',x,2.32,back+.14,wingW-.22,.08,.30);
     for(const zz of[back+.08,face-.09]){
      solid('#88bec9',x,3.11,zz,wingW-.18,1.38,.042,'glass');
     if(zz>z)retailWindow(x,3.11,zz+.023,wingW-.21,1.34);
      for(let k=0;k<3;k++){
       const xx=x-wingW*.34+k*wingW*.34;
       solid(silver,xx,3.11,zz+.035,.033,1.43,.035,'metal');
       glow('#ffe5bd',xx,2.65,zz+.050,.12,.18,.015);
      }
      trim(x,3.83,zz,wingW+.04,.095);
     }
     for(const xx of[x-wingW*.46,x+wingW*.46]){
      solid(glass2,xx,3.12,z,.046,1.40,d-.20,'glass');
      trim(xx,3.83,z,.06,d+.02);
      for(let k=0;k<4;k++){
       const zz=back+.28+k*(d-.56)/3;
       solid('#c9d7d5',xx,3.12,zz,.060,1.36,.046,'metal');
      }
     }
     solid('#e0e8e5',x,3.95,z,wingW+.14,.105,d+.12,'metal');
     solid('#b1c7cc',x,4.035,z,wingW+.17,.045,d+.14,'metal');
     trimLamp(x,3.91,face,wingW*.88,.025);
     // Elegant second-floor ribbons, preserving the two-storey roof limit.
     mallLED(warm,x,3.902,face-.080,wingW*.81,.023,.031,'essential');
     mallLED(champagne,x,2.348,face+.038,wingW*.76,.019,.023,'essential');
     if(!low){
      mallLED(ice,x,4.071,face-.072,wingW*.87,.020,.025);
      mallLED(ice,x,3.918,back+.12,wingW*.66,.020,.024);
     }
     for(const sx of[-1,1])
      mallLED(warm,x+sx*wingW*.41,3.29,face-.056,.022,.66,.019,
       sx<0?'essential':'detail');
    }
    // Staggered corner trees, benches, roof-edge shrub planters.
    const planterZ=Math.min(H-.51,front+.23);
    planter(x,planterZ,.16,.20);
    for(const end of[-1,1]){
     const xx=x+end*wingW*.34;
     solid('#b8a181',xx,.47,front+.13,.33,.045,.16,'wood');
     solid('#9daead',xx,.31,front+.13,.033,.30,.15,'metal');
    }
   }
   // Central lightweight curved cylindrical glazed atrium. A recognizable
   // Apple-visitor-center motif, translated into a tiny game-friendly model.
   const radius=Math.min(atriumW*.45,depth*.35),centerY=base+(floors===2?1.91:1.78)*.5;
   circle('#87bac5',cx,centerY,mid,radius*.98,centerY*2-.24,'glass');
   const segments=12;
   for(let k=0;k<segments;k++){
    const a=k*Math.PI*2/segments;
    const x=cx+radius*.97*Math.sin(a),z=mid+radius*.97*Math.cos(a);
    solid(silver,x,centerY,z,.038,centerY*2-.24,.042,'metal');
    trimLamp(x,.38,z,.065,.036,k%2?'#ffe8b8':'#cde9ec');
    // Vertical seams on curved glass become a restrained illuminated crown.
    // A one-in-three essential rhythm survives quality downgrades.
    if(k%3===0)mallLED(warm,x,centerY,z,.022,centerY*.91,.022,'essential');
    else if(!low)mallLED(ice,x,centerY*.83+.12,z,.017,centerY*.63,.018);
   }
   if(floors===2){
    circle('#dee3dc',cx,2.24,mid,radius*.93,.135,'stone');
    for(let k=0;k<segments;k++){
     const a=k*Math.PI*2/segments;
     solid(silver,cx+radius*.97*Math.sin(a),3.20,mid+radius*.97*Math.cos(a),
      .040,1.88,.044,'metal');
     if(k%2===0)glow('#f6e0b4',cx+radius*.95*Math.sin(a),3.61,
      mid+radius*.95*Math.cos(a),.055,.24,.056);
    }
    circle('#7fb7c6',cx,3.20,mid,radius*.97,1.82,'glass');
   }
   // Roof above actual glass atrium is one thin flattened circular canopy.
   const atriumTop=floors===2?4.14:2.22;
   circle('#dce5e0',cx,atriumTop,mid,radius*1.16,.125,'metal');
   circle('#bcced1',cx,atriumTop+.093,mid,radius*1.18,.058,'metal');
   circle('#9cb5b9',cx,atriumTop+.133,mid,radius*.94,.050,'glass');
   // Discrete gold halo under the circular glass canopy. Using sixteen
   // grouped emissive segments avoids dynamic lights or a custom shader.
   for(let k=0;k<(low?8:16);k++){
    const n=low?8:16,a=k*Math.PI*2/n;
    const x=cx+radius*.88*Math.sin(a),z=mid+radius*.88*Math.cos(a);
    mallLED(k%2?warm:champagne,x,atriumTop-.080,z,.085,.020,.034,
     k%2?'detail':'essential');
   }
   // Slim glass barrel ribs are real pitched geometry. Window transparency
   // remains on four sides and the skylight never adds an occupied storey.
   const archTop=atriumTop+.25;
   for(let k=0;k<8;k++){
    const a=Math.PI-k*Math.PI/8,beta=a-Math.PI/8;
    const x1=cx+Math.cos(a)*radius*.70,y1=archTop+Math.sin(a)*.18;
    const x2=cx+Math.cos(beta)*radius*.70,y2=archTop+Math.sin(beta)*.18;
    const p=point((x1+x2)*.5,mid);
    batch.add(BOX,'#9bbac0',p.x-.5,(y1+y2)*.5,p.y-.5,
     Math.hypot(x2-x1,y2-y1),.029,Math.min(1.00,depth*.27),
     0,turn,Math.atan2(y2-y1,x2-x1),id,false,'glass');
   }
   // Medium mall only: a prominent, upright Apple-style bitten-apple
   // rooftop identity above the CENTRAL glass atrium. The logo is actual 3D
   // silhouette geometry, legible on Low graphics and from four rotations.
   // This is SIGNAGE, never a second occupied floor; small and grand malls
   // retain their independently designed roofs.
   if(tier===2){
    const signZ=mid+radius*.43;
    // Keep the 2D Apple silhouette ahead of the dark screen face
    // (screen front is signZ+.106) to avoid z-fighting/occlusion.
    const p=point(cx,signZ+.135);
    for(const dx of[-.49,.49]){
     solid('#aabec1',cx+dx,2.39,signZ-.03,.085,.27,.095,'metal');
    }
    solid('#d8e5e1',cx,3.055,signZ,1.70,1.33,.13,'metal');
    solid('#273b46',cx,3.055,signZ+.071,1.59,1.23,.070,'metal');
    solid('#d9ece6',cx,3.71,signZ,1.70,.030,.13,'metal');
    // Fruit and leaf are two cached billboard geometries sharing the same
    // local vertical plane; the bite is carved into the fruit's outline.
    for(const [geo,col] of[[APPLE_MALL_MARK.fruit,'#f8f9f2'],
      [APPLE_MALL_MARK.leaf,'#f8f9f2']])
     batch.add(geo,col,p.x-.5,3.03,p.y-.5,.89,.89,.065,
      0,turn,0,id,false,'mall-sign');
    mallLED(warm,cx,2.46,signZ+.117,1.40,.030,.025,'essential');
   }
   // Open visitor plaza, low freestanding identity, four quiet spotlights.
   solid('#d5ddd5',cx,.22,front+.21,atriumW*.88,.09,.26);
   solid('#a8bec1',cx,.80,front+.30,atriumW*.74,.06,.08,'metal');
   for(const dx of[-atriumW*.28,atriumW*.28])
    solid(silver,cx+dx,.53,front+.30,.055,.59,.056,'metal');
   label(tier===1?'MALL':tier===2?'GALLERIA':'GRANDGALLERIA',
    cx,1.60,front+.25,Math.min(3.36,atriumW*.99),.29);
   // Main pedestrian entrance gets a champagne-lit awning and path
   // markers; entirely within the original frontage reserve.
   mallLED(warm,cx,1.69,front+.29,atriumW*.67,.026,.025,'essential');
   mallLED(ice,cx,.31,front+.24,atriumW*.61,.018,.023,'essential');
   if(!low)for(const dx of[-atriumW*.28,atriumW*.28]){
    mallLED(champagne,cx+dx,.69,front+.333,.027,.49,.027);
   }
   for(const x of[1.28,W-1.28]){
    planter(x,rear+.31,.16,.21);
    planter(x,front+.21,.16,.23);
    solid('#c7d4ce',x,.77,front+.29,.04,1.18,.055,'metal');
    glow('#ffe0b0',x,1.42,front+.29,.13,.13,.14);
    // Landscape lighting: compact bollard and warm shrub uplight, no spill.
    mallLED(warm,x,.46,front+.16,.115,.030,.090,'essential');
    if(!low)mallLED(ice,x,.37,rear+.31,.060,.025,.060);
   }
   return;
  }

  // PURPLE NIGHTLIFE COLLECTION — this branch REPLACES the old generic
  // cuboid pubs, but deliberately does not touch handcrafted pub_small.
  // One-storey LIVE HOUSE: stage, instruments, L-shaped bar, seating.
  // Two-storey NIGHTCLUB: DJ/LED, glowing dancefloor, upper VIP horseshoe
  // gallery and an open-air terrace ON the second floor, not a third floor.
  // Respect original 8x8/8x13 plots, 20/40 parking, and 50:50 court split.
  if(t.kind==='pub'&&b.key!=='pub_small'){
   const large=b.key==='pub_large',W=t.plotWidth,back=t.parkingZoneDepth+.39;
   const front=t.plotHeight-.92,depth=front-back,center=W/2;
   const violet='#8848d8',royal='#682eb5',plum='#392154',ink='#282538';
   const amethyst='#b277f0',lilac='#d7a4f6',laser='#b748ff';
   const ember='#ffdaa2',ivory='#e9e2d7',iron='#5f6570',glass='#998bd1';
   const slab=(x,y,z,w,d,c='#55515f')=>block(c,x,y,z,w,.10,d,'stone');
   const post=(x,z,h,y=0,c=ink)=>block(c,x,y+.2+h/2,z,.065,h,.067,'metal');
   const railU=(x,z,y,w)=>{
    block(glass,x,y+.22,z,w,.42,.047,'glass');
    block('#d2b5e7',x,y+.45,z,w+.04,.045,.055,'metal');
    for(const xx of[x-w*.44,x,x+w*.44])
     block('#b49fae',xx,y+.23,z,.029,.45,.057,'metal');
   };
   const railV=(x,z,y,d)=>{
    block(glass,x,y+.22,z,.047,.42,d,'glass');
    block('#d2b5e7',x,y+.45,z,.055,.045,d+.04,'metal');
    for(const zz of[z-d*.43,z,z+d*.43])
     block('#b49fae',x,y+.23,zz,.057,.45,.029,'metal');
   };
   const light=(x,z,h=1.55,y=0,tint=laser)=>{
    pole('#565064',x,y+.20+h/2,z,.019,h,'metal');
    block('#a896af',x,y+h+.19,z,.13,.050,.13,'metal');
    block(tint,x,y+h+.13,z,.115,.11,.12,'glass',true);
   };
   const flower=(x,z,size=.17,y=0)=>{
    block('#797080',x,y+.32,z,size*1.19,.23,size*1.06,'stone');
    block('#486b5d',x,y+.54,z,size*.93,.22,size*.90,'stone');
    block('#965db1',x,y+.68,z,size*.53,.13,size*.52,'stone');
   };
   const letters={
    A:['010','101','111','101','101'],B:['110','101','110','101','110'],
    C:['111','100','100','100','111'],D:['110','101','101','101','110'],
    E:['111','100','110','100','111'],G:['111','100','101','101','111'],
    H:['101','101','111','101','101'],I:['111','010','010','010','111'],
    L:['100','100','100','100','111'],M:['101','111','111','101','101'],
    N:['101','111','111','111','101'],O:['111','101','101','101','111'],
    P:['110','101','110','100','100'],R:['110','101','110','101','101'],
    S:['111','100','111','001','111'],T:['111','010','010','010','010'],
    U:['101','101','101','101','111'],V:['101','101','101','101','010'],
    Y:['101','101','010','010','010']};
   const neonSign=(words,x,y,z,width)=>{
    const txt=words.replace(/[^A-Z]/g,''),cell=Math.min(.080,width/(txt.length*4+2));
    block(plum,x,y,z,width,.47,.10,'metal');
    block(amethyst,x,y+.255,z+.053,width+.08,.035,.065,'metal');
    for(let i=0;i<txt.length;i++)for(let row=0;row<5;row++)
     for(let col=0;col<3;col++)if(letters[txt[i]]?.[row]?.[col]==='1'){
      const xx=x-(txt.length*4-1)*cell/2+(i*4+col)*cell;
      block(lilac,xx,y+(2-row)*cell,z+.064,cell*.75,cell*.80,.019,'glass',true);
     }
   };
   const circle=(c,x,y,z,r,h=.065)=>{
    const p=point(x,z);batch.add(CYL,c,p.x-.5,y,p.y-.5,r,h,r,0,0,0,id,false,'metal');
   };
   const speaker=(x,z,y=0,side=1)=>{
    block('#232332',x,y+.84,z,.46,1.20,.40,'metal');
    block('#4b365f',x,y+.86,z+side*.211,.36,1.10,.024,'metal');
    for(const yy of[y+.55,y+1.08]){
     // Cylinder circles face front, avoiding a single featureless cabinet.
     const p=point(x,z+side*.238);
     batch.add(CYL_SMOOTH,ink,p.x-.5,yy,p.y-.5,.145,.045,.145,Math.PI/2,turn,0,id,false,'metal');
     block(violet,x,yy,z+side*.273,.14,.050,.020,'glass',true);
    }
    block(laser,x,y+1.51,z,.34,.07,.37,'glass',true);
   };
   const lightBar=(x,z,w,y=2.28,n=8)=>{
    block('#454051',x,y+.045,z,w,.085,.16,'metal');
    for(let i=0;i<n;i++){
     const xx=x-w*.45+i*w*.90/(n-1);
     block(i%2?laser:lilac,xx,y-.046,z+.105,.090,.12,.075,'glass',true);
     block('#302d38',xx,y+.14,z,.035,.18,.06,'metal');
    }
   };
   const stool=(x,z,y=0)=>{
    circle('#bd9e8b',x,y+.49,z,.13,.065);
    pole('#66636a',x,y+.27,z,.031,.43,'metal');
    for(const dx of[-.092,.092]){
     block('#5e5662',x+dx,y+.17,z,.026,.26,.029,'metal');
    }
   };
   const clubTable=(x,z,y=0,sofa=false,scale=1)=>{
    const p=point(x,z);
    batch.add(CYL,sofa?'#c2a0ca':'#9c8494',p.x-.5,y+.65*scale,p.y-.5,.25*scale,.064*scale,.25*scale,0,0,0,id,false,'wood');
    pole('#615b65',x,y+.44*scale,z,.035*scale,.50*scale,'metal');
    for(const sg of[-1,1]){
     const xx=x+sg*.39*scale;
     block(sofa?'#8354a0':'#54465f',xx,y+.32*scale,z,.34*scale,.18*scale,.32*scale,'wood');
     block(sofa?'#a879b0':'#775878',xx+sg*.125*scale,y+.52*scale,z,.12*scale,.30*scale,.33*scale,'wood');
     block('#aea7b5',xx,y+.16*scale,z,.040*scale,.19*scale,.036*scale,'metal');
    }
    pole(ember,x,y+.76*scale,z,.028*scale,.09*scale,'glass',true);
    for(const dx of[-.095,.095])
     pole('#b9aac8',x+dx*scale,y+.79*scale,z-.12*scale,.026*scale,.17*scale,'glass');
   };
   const bottles=(x,z,y=1.10,count=5)=>{
    for(let i=0;i<count;i++){
     const xx=x-(count-1)*.11/2+i*.11;
     pole(i%3===0?'#b790bc':i%3===1?'#a3b9bc':'#d5b082',
      xx,y+.12,z,.034,.22,'glass');
     block('#cabfc9',xx,y+.25,z,.048,.045,.04,'metal');
    }
   };
   const dance=(x,z,w,d,y=0)=>{
    slab(x,y+.22,z,w,d,ink);
    const cols=7,rows=large?7:5;
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
     const xx=x-w*.44+(i+.5)*w*.88/cols,zz=z-d*.43+(j+.5)*d*.86/rows;
     block((i+j)%4===0?laser:(i+j)%4===1?royal:
      (i+j)%4===2?'#a879df':'#584878',
      xx,y+.286,zz,w*.80/cols,.020,d*.76/rows,'glass',(i+j)%3===0);
    }
    for(const zz of[z-d*.49,z+d*.49])
     block('#c879e9',x,y+.31,zz,w+.05,.035,.045,'glass',true);
   };
   // Accessible plot has non-car pavement. Unlike the earlier pub code,
   // nothing below is a giant closed building block.
   slab(center,.15,(back+front)/2,W-1.79,depth+.23,'#4c4557');
   slab(center,.20,front-.19,W-2.10,.27,'#7c6b79');
   const street=(x,z,w,d)=>slab(x,.23,z,w,d,'#62576b');
   for(const side of[-1,1]){
    const x=center+side*(W*.5-.91);
    block('#735e86',x,.24,(back+front)/2,.12,.19,depth*.87,'stone');
    for(let i=0;i<3;i++)
     flower(x,back+.28+i*depth*.34,.16);
   }
   // Real backstage is visible on the parking-facing elevation, with a
   // pair of storage shelves; not a mysterious blank closed rear wall.
   const rearWall=back+.07;
   block('#665575',center,.58,rearWall,large?4.01:4.04,.70,.095,'stone');
   block(plum,center,1.03,rearWall,large?4.09:4.13,.13,.14,'metal');
   for(const x of[center-1.39,center+1.39]){
    block('#342d43',x,.61,rearWall+.09,.53,.75,.060,'metal');
    block('#a784ba',x,.61,rearWall+.13,.37,.40,.018,'glass');
    block('#d7b5eb',x,.89,rearWall+.14,.33,.070,.023,'glass',true);
   }
   for(let k=0;k<3;k++){
    block('#6c6170',center-1.72+k*.28,.29,rearWall+.31,.25,.14,.21,'wood');
    block('#6e4c87',center-1.72+k*.28,.42,rearWall+.31,.22,.12,.18,'stone');
   }
   if(!large){
    // MEDIUM: real stage with four musician positions, drum kit, PA,
    // stage wash lights and a side L-shaped drinks counter.
    const stageZ=back+.75,stageX=center-.43,stageW=3.37;
    slab(stageX,.44,stageZ,stageW,1.05,'#3d334c');
    block('#a065c0',stageX,.55,stageZ+.51,stageW,.075,.085,'glass',true);
    for(let i=0;i<8;i++)block(i%2?plum:violet,stageX-stageW*.44+i*stageW*.88/7,.50,
     stageZ+.09,.085,.024,.73,'wood');
    // Stage truss frames the performance rather than covering it with a roof.
    const top=2.31;
    for(const x of[stageX-stageW*.47,stageX+stageW*.47]){
     post(x,stageZ-.48,top-.20,.20,'#333344');
     light(x,stageZ-.29,top-.52,0,lilac);
    }
    lightBar(stageX,stageZ-.35,stageW+.20,top,9);
    block('#3e274e',stageX,1.20,stageZ-.52,stageW*.92,1.15,.073,'metal');
    for(let k=0;k<9;k++){
     const xx=stageX-stageW*.41+k*stageW*.82/8;
     block(k%2?'#8a43cb':'#ba75ef',xx,1.21,stageZ-.47,.22,.78,.023,'glass',k%3===0);
    }
    // Drum kit: kick, snare, two toms, cymbals, stool and chrome stands.
    const drumX=stageX-.42,drumZ=stageZ+.04;
    circle('#693981',drumX,.83,drumZ,.25,.25);
    circle('#d2a3e6',drumX,1.00,drumZ,.16,.035);
    for(const dx of[-.35,.33]){
     circle('#4f4460',drumX+dx,.90,drumZ+.09,.125,.19);
     circle('#e8d2f0',drumX+dx,1.01,drumZ+.09,.125,.025);
    }
    for(const dx of[-.48,.46]){
     pole('#b4afb3',drumX+dx,1.00,drumZ-.20,.021,.68,'metal');
     circle('#dfc27e',drumX+dx,1.38,drumZ-.20,.22,.034);
    }
    stool(drumX,drumZ-.29,.58);
    // Guitar and mic stand silhouettes create distinguishable band members.
    for(const xx of[stageX+.42,stageX+1.03]){
     pole('#b2a5b4',xx,1.21,stageZ+.17,.018,1.12,'metal');
     block('#e7d6eb',xx,1.79,stageZ+.14,.090,.050,.12,'metal');
     block('#ad7b5b',xx-.20,1.20,stageZ-.03,.23,.35,.10,'wood');
     block('#d2b488',xx-.20,1.51,stageZ-.03,.060,.28,.056,'wood');
    }
    speaker(stageX-stageW*.42,stageZ+.42,.26);
    speaker(stageX+stageW*.42,stageZ+.42,.26);
    // Bar forms a real L, with worktop, rear bottle shelves, and bar stools.
    const bx=6.20,bz=back+1.18;
    slab(bx,.27,bz,.90,1.39,'#5e3d79');
    block('#5a376c',bx,.57,bz,.70,.55,1.34,'wood');
    block(amethyst,bx,.92,bz,.89,.085,1.46,'stone');
    block('#e7b1ff',bx-.46,.58,bz,.047,.43,1.24,'glass',true);
    block(plum,bx-.31,.55,bz+.64,.82,.57,.48,'wood');
    block(lilac,bx-.31,.92,bz+.64,1.08,.08,.52,'stone');
    block('#cc7fed',bx-.31,.85,bz+.92,.91,.035,.039,'glass',true);
    for(const z of[bz-.44,bz+.02,bz+.47])stool(bx-.69,z);
    bottles(bx,bz-.37,1.21,5);
    bottles(bx,bz+.31,1.21,5);
    for(const z of[bz-.44,bz+.31])light(bx,z,1.63,0,ember);
    // Three comfortable viewing tables leave the center live performance
    // zone free. Small footprint means we DO NOT overfill the crowd.
    for(const [x,z] of[[1.64,front-.68],[3.36,front-.47],[5.16,front-.60]])
     clubTable(x,z,0,false,.78);
    // Slender pergola over BAR only, plus side-wall art and neon front sign.
    for(const x of[5.56,6.75])post(x,bz-.49,2.20,.18,plum);
    block('#3e3155',6.16,2.36,bz-.49,1.32,.10,.26,'metal');
    for(let i=0;i<7;i++){
     const zz=bz-.43+i*.14;
     block(i%2?amethyst:laser,6.15,2.42,zz,.90,.025,.060,'glass',i%2===0);
    }
    neonSign('LIVE',center,2.50,front-.20,2.50);
    for(const side of[-1,1]){
     const x=center+side*1.41;
     post(x,front-.36,2.43,.16,'#64427f');
     block('#d69afe',x,2.37,front-.31,.14,.085,.11,'glass',true);
    }
    for(const [x,z] of[[1.18,back+.62],[6.80,front-.44],[1.14,front-.48]])
     flower(x,z,.18);
   }else{
    // DREAMSTAGE v2: a complete festival complex, not an iron truss stage.
    // Left: an ENCLOSED two-storey Mini Pub. Middle: a sculpted mainstage.
    // Right: THREE separate permanent drink-sale booths. Centre plaza open.
    // Strictly contained in original 8x13 plot's front half (40 rear bays).
    const gold='#d7b583',cream='#f0d9b0',rose='#d29ad1',aqua='#9edbdc';
    const rock='#9b83a6',night='#4c365f',green='#648876';
    const shape=(geometry,color,x,y,z,w,h,d,lit=false,finish='stone')=>{
     const p=point(x,z);
     batch.add(geometry,color,p.x-.5,y,p.y-.5,w,h,d,0,turn,0,id,lit,finish);
    };
    const roof=(color,x,y,z,w,h,d)=>shape(PITCHED_ROOF,color,x,y,z,w,h,d);
    const glow=(color,x,y,z,w,h,d)=>block(color,x,y,z,w,h,d,'glass',true);
    const lantern=(x,z,y=1.45)=>{
     block('#654e6d',x,y-.29,z,.07,.58,.07,'stone');
     glow(ember,x,y+.07,z,.14,.16,.13);
     block(gold,x,y+.18,z,.19,.06,.17,'metal');
    };

    // MAIN STAGE: grounded stone architecture and faceted lotus crown.
    const stageZ=back+.77,wallZ=back+.23;
    slab(center,.39,stageZ,2.60,1.11,'#4b3a60');
    block(gold,center,.49,stageZ+.53,2.66,.08,.10,'metal');
    for(let k=0;k<9;k++){
     const xx=center-.99+k*.245;
     glow(k%2?laser:aqua,xx,.54,stageZ+.586,.13,.048,.055);
    }
    block('#4c385f',center,1.63,wallZ,2.46,2.38,.14,'stone');
    block('#775b86',center,1.59,wallZ+.08,2.14,2.00,.055,'stone');
    block('#8439d2',center,1.50,wallZ+.12,1.83,1.42,.025,'glass',true);
    for(let k=0;k<9;k++){
     const x=center-.78+k*.195;
     glow(k%2?laser:amethyst,x,1.12+(k%4)*.17,wallZ+.147,.085,.10,.025);
    }
    // Stone buttresses and tall castellated turrets replace metal trusses.
    for(const side of[-1,1]){
     const sx=center+side*1.16;
     block('#6d4d77',sx,1.58,stageZ-.25,.46,2.65,.57,'stone');
     block('#b098b2',sx,1.58,stageZ+.047,.45,2.37,.072,'stone');
     block('#574063',sx,.38,stageZ,.60,.44,.65,'stone');
     block(gold,sx,2.96,stageZ-.25,.56,.14,.65,'metal');
     block(rock,sx,3.41,stageZ-.24,.43,.77,.44,'stone');
     block(gold,sx,3.83,stageZ-.24,.53,.13,.53,'metal');
     shape(CONE,'#a787af',sx,4.32,stageZ-.24,.38,.88,.40);
     shape(CONE,gold,sx,4.77,stageZ-.24,.18,.28,.17);
     for(let i=0;i<4;i++){
      const xx=center+side*(1.0-i*.258);
      shape(LEAF,i%2?rose:'#cfacd5',xx,3.35+.17*Math.sin(i*.9),stageZ+.035,
       .31,.51+(3-i)*.052,.155);
      block(gold,xx,3.07,stageZ+.15,.08,.07,.045,'metal');
     }
    }
    block('#6e517c',center,3.09,stageZ-.16,2.72,.28,.69,'stone');
    block(gold,center,3.27,stageZ+.20,2.68,.10,.11,'metal');
    for(const side of[-1,1]){
     shape(LEAF,rose,center+side*.64,4.13,stageZ-.20,.47,.83,.28);
     shape(LEAF,'#9ccbc6',center+side*.32,4.40,stageZ-.18,.36,.98,.24);
    }
    shape(LEAF,aqua,center,4.81,stageZ-.19,.45,1.25,.33,false,'glass');
    shape(LEAF,'#b7f0e5',center,4.81,stageZ+.01,.20,.65,.12,true,'glass');
    shape(CONE,gold,center,5.57,stageZ-.17,.25,.42,.25,false,'metal');
    for(let k=-3;k<=3;k++)
     block(k%2?cream:gold,center+k*.30,3.32-Math.abs(k)*.075,
      stageZ+.20,.19,.18,.11,'stone');
    // DJ console built into the stage itself, never dangling from a rig.
    block('#382d44',center,.91,stageZ+.18,1.41,.62,.44,'wood');
    block('#c59ac2',center,1.26,stageZ+.19,1.46,.08,.46,'stone');
    glow(laser,center,1.03,stageZ+.433,1.20,.09,.045);
    for(const dx of[-.40,.40]){
     circle('#272735',center+dx,1.35,stageZ+.13,.15,.037);
     circle('#9480bf',center+dx,1.37,stageZ+.13,.08,.02);
    }
    for(let k=0;k<5;k++)
     block(gold,center-.24+k*.12,1.39,stageZ+.13,.045,.038,.08,'metal');
    // Flush bass-speaker niches are part of the stage wall.
    for(const x of[center-1.04,center+1.04]){
     block('#382d48',x,1.11,stageZ+.27,.27,.98,.22,'stone');
     for(const y of[.91,1.32]){
      shape(CYL_SMOOTH,'#292332',x,y,stageZ+.40,.10,.034,.10);
      glow(amethyst,x,y,stageZ+.43,.052,.06,.027);
     }
    }
    neonSign('DREAMSTAGE',center,2.51,stageZ+.40,2.38);

    // LEFT: actual enclosed two-storey mini pub with opaque walls.
    const px=1.85,pz=9.52,pw=1.74,pd=2.92;
    slab(px,.25,pz,pw,pd,'#53435a');
    for(const x of[px-pw*.50,px+pw*.50])
     block('#a088a3',x,1.73,pz,.12,2.78,pd,'stone');
    block('#b29bb1',px,1.64,pz-pd*.50,pw,2.55,.13,'stone');
    block('#74577d',px,2.05,pz,pw,.16,pd,'stone');
    // Front is a real glazed elevation, with a door and paired windows.
    for(const yy of[1.21,2.62]){
     for(const xx of[px-.55,px+.55]){
      block('#e3d0c8',xx,yy,pz+pd*.50,.45,.87,.13,'stone');
      block('#729caa',xx,yy,pz+pd*.50+.073,.37,.73,.032,'glass');
      block('#d3e2dc',xx,yy+.18,pz+pd*.50+.095,.29,.11,.028,'glass');
      block(gold,xx,yy,pz+pd*.50+.11,.026,.75,.025,'metal');
     }
    }
    block('#654669',px,.85,pz+pd*.50+.11,.43,1.16,.10,'wood');
    block('#91bbc0',px,.89,pz+pd*.50+.17,.34,1.01,.032,'glass');
    block(gold,px+.11,.85,pz+pd*.50+.194,.033,.09,.025,'metal');
    for(const zz of[pz-.65,pz+.56]){
     block('#648da0',px+pw*.5+.072,1.27,zz,.032,.73,.45,'glass');
     block(gold,px+pw*.5+.098,1.27,zz,.03,.76,.033,'metal');
     glow(ember,px+pw*.5+.115,1.48,zz,.041,.11,.11);
    }
    // Complete pitched roof; no open gallery or steel pergola remains.
    block(gold,px,3.19,pz,1.89,.16,3.08,'metal');
    roof('#715b89',px,3.29,pz,1.94,.60,3.12);
    block('#d4b9ba',px,3.70,pz,.07,.16,2.45,'stone');
    neonSign('PUB',px,3.05,pz+pd*.50+.19,1.26);
    // Interior room contents are visible through glass from each direction.
    block('#68496c',px-.40,.78,pz-.62,.62,.61,.26,'wood');
    block(gold,px-.40,1.13,pz-.62,.66,.08,.29,'metal');
    for(const zz of[pz-.63,pz-.29,pz+.11])bottles(px-.36,zz,1.09,3);
    clubTable(px+.40,pz+.51,0,true,.55);
    clubTable(px-.30,pz+.20,2.13,true,.45);
    for(const zz of[pz-.93,pz+.78])lantern(px+.66,zz,1.73);
    for(const zz of[pz-.89,pz+.82]){
     shape(LEAF,green,px-.61,3.55,zz,.18,.20,.18);
     shape(LEAF,rose,px-.61,3.69,zz,.14,.17,.14);
    }

    // RIGHT: three real drink booths, with walls, counters and roofs.
    const bx=6.22;
    for(let i=0;i<3;i++){
     const bz=back+1.42+i*1.22;
     const wood=['#896361','#76546e','#686281'][i];
     slab(bx,.25,bz,1.54,1.02,'#655568');
     block(wood,bx,.92,bz-.40,1.44,1.31,.13,'wood');
     for(const x of[bx-.68,bx+.68])
      block('#bba19f',x,.93,bz,.10,1.32,.87,'stone');
     block(wood,bx,.39,bz+.32,1.42,.36,.19,'wood');
     block('#d9c1a5',bx,.60,bz+.33,1.47,.16,.28,'wood');
     block(gold,bx,.73,bz+.35,1.50,.055,.31,'metal');
     for(let row=0;row<2;row++){
      block('#a7837f',bx,1.09+row*.39,bz-.29,1.18,.06,.14,'wood');
      for(let k=0;k<6;k++){
       const x=bx-.51+k*.205;
       shape(CYL,['#86bbc2','#c391b4','#d6bf80'][(i+k)%3],
        x,1.23+row*.39,bz-.28,.063,.21,.064,false,'glass');
       block(cream,x,1.36+row*.39,bz-.28,.041,.04,.04,'metal');
      }
     }
     // Three distinct permanent pitched kiosks, not a big tent/truss.
     block('#a08ba0',bx,1.90,bz,1.61,.12,1.10,'stone');
     roof(['#856fb3','#b07b9a','#799d9d'][i],bx,1.96,bz,1.65,.41,1.13);
     block(gold,bx,2.02,bz+.55,1.62,.08,.07,'metal');
     glow(i===0?amethyst:i===1?ember:aqua,bx,1.70,bz+.49,1.01,.11,.05);
     neonSign(i===1?'DRINK':'BAR',bx,1.73,bz+.54,1.13);
     for(const x of[bx-.56,bx+.56])
      glow(ember,x,1.48,bz+.54,.11,.15,.11);
    }

    // Open-air dance plaza, connected to the existing street entrance.
    dance(center,back+2.82,2.23,1.90,0);
    for(const side of[-1,1]){
     for(const zz of[back+2.20,back+3.51]){
      const x=center+side*1.30;
      block('#75637b',x,.33,zz,.21,.28,.19,'stone');
      shape(LEAF,rose,x,.65,zz,.24,.33,.22);
      glow(ember,x,.88,zz,.11,.12,.11);
     }
    }
    slab(center,.23,front-.47,2.29,.46,'#89768d');
    for(let k=0;k<9;k++)
     block(k%2?cream:'#ab92a8',center-1.04+k*.26,.29,
      front-.48,.21,.025,.29,'stone');
    for(const x of[1.12,6.90]){
     flower(x,front-.49,.14);
     lantern(x,front-.54,1.13);
    }

   }
   // No solid building box, visible 3D details from all directions.
   return;
  }

  // POOL CONDO REBUILD — a complete visual replacement for home_dual.
  // Two real occupied storeys, an ASYMMETRICAL L-shaped white/glass condo,
  // a dominant turquoise open swimming pool, real sunbeds, umbrellas, palms,
  // landscaping and a roof lounge. This is NOT the old courtyard wing model.
  // All physical meshes remain in the pre-existing 8x13 parcel's front 50%.
  // No changes to 40 parking bays, 40 residents, routing, roads or home_grand.
  if(b.key==='home_dual'){
   // VILLA COURTYARD — new ONE-STOREY medium home.
   // Retains 8x13 lot, 40 residents, 40 rear parking slots, all traffic rules.
   // Continuous opaque room walls and a complete hipped/gabled roof mean
   // beds are physically indoors, never poking through the facade.
   const W=t.plotWidth,H=t.plotHeight,P=t.parkingZoneDepth;
   const ivory='#f0e9dd',sand='#d8c5ac',tile='#975c48',ridge='#66483e';
   const timber='#ad865f',oak='#826247',stone='#d5cec0',sage='#659578';
   const glass='#6e9eaa',silver='#abb8b3',light='#ffe6bd';
   const low=this.graphicQuality==='low';
   const panel=(col,x,y,z,w,h,d,type='stone',lit=false)=>
    block(col,x,y,z,w,h,d,type,lit);
   const lamp=(x,z,h=.78)=>{
    panel('#7f8478',x,h/2,z,.075,h,.075,'metal');
    panel(light,x,h+.06,z,.17,.13,.15,'glass',true);
    panel('#e7d9ba',x,h+.14,z,.18,.055,.17,'metal');
   };
   const pot=(x,z)=>{
    panel('#b0a294',x,.35,z,.32,.29,.33);
    panel('#4e8061',x,.59,z,.35,.30,.34,'foliage');
    panel('#87ae86',x,.76,z,.24,.19,.25,'foliage');
   };
   const window=(x,z,w=.64,y=1.17)=>{
    panel('#e2e3d9',x,y,z,w+.12,.86,.089);
    panel(glass,x,y,z+.057,w,.72,.047,'glass');
    panel('#d1eeeb',x,y+.19,z+.089,w*.83,.095,.015,'glass');
    panel(silver,x,y,z+.10,.038,.77,.019,'metal');
    panel('#f8e4b5',x,y-.24,z+.11,w*.69,.070,.018,'glass',true);
   };
   const homeX=4.0,homeZ=8.61,homeW=5.58,homeD=2.95;
   const rear=homeZ-homeD/2,facade=homeZ+homeD/2;
   // Stone podium plus WALLS on all four sides; glazed windows are outside
   // the walls, not a missing front wall. No furniture can escape.
   panel('#c7bfb0',homeX,.15,homeZ,homeW+.20,.23,homeD+.23);
   panel('#eee8de',homeX,.287,homeZ,homeW,.11,homeD);
   panel(ivory,homeX,1.14,rear+.085,homeW-.14,1.71,.19);
   for(const x of[homeX-homeW/2+.092,homeX+homeW/2-.092])
    panel('#e9ded0',x,1.14,homeZ,.19,1.71,homeD-.17);
   // Front facade has full wall segments, glazed insets and central entry.
   for(const [x,w] of[[1.66,.82],[2.78,.47],[5.20,.48],[6.37,.82]])
    panel(ivory,x,1.14,facade-.07,w,1.70,.15);
   for(const x of[2.24,5.77])window(x,facade+.027,.55);
   panel('#b4b9b2',4.0,1.14,facade-.05,1.04,1.68,.105,'metal');
   panel(glass,4.0,1.12,facade+.035,.92,1.58,.048,'glass');
   panel('#d5d8cc',4.0,1.13,facade+.067,.035,1.56,.024,'metal');
   panel('#b58d68',4.36,1.07,facade+.090,.036,.14,.043,'metal');
   panel('#e1d5c2',homeX,.46,facade+.067,homeW-.23,.085,.095);
   // The BEDROOMS stay entirely inside the four-wall envelope. The roof
   // covers their entire footprint with generous safe eaves.
   for(const [x,z] of[[2.58,8.34],[5.39,8.31]]){
    panel('#a98b6c',x,.37,z,.86,.21,1.11,'wood');
    panel('#fbf5ec',x,.51,z,.77,.18,1.00);
    panel('#e5c5ba',x,.63,z-.31,.66,.14,.24);
    panel(oak,x,.76,z-.55,.91,.47,.095,'wood');
    panel('#d7c3a7',x+.62,.50,z-.22,.30,.39,.36,'wood');
    if(!low)panel('#c5a17e',x+.62,.72,z-.22,.32,.08,.36,'wood');
   }
   panel('#e2d5c4',3.95,1.06,8.49,.12,1.38,2.35);
   for(const x of[1.50,6.50])panel('#e6dfd2',x,1.20,8.60,.07,1.60,2.10);
   // Complete double-pitched hip-inspired roof, clean 3D silhouette,
   // prominent warm terracotta edges and a small front cross-gable.
   gable(tile,homeX,homeZ,homeW+.31,homeD+.31,2.08,.56);
   panel(ridge,homeX,2.57,homeZ,homeW*.73,.075,.09,'wood');
   for(const x of[1.53,6.47])panel('#d9cbb7',x,2.09,homeZ,.095,.11,homeD+.26,'wood');
   for(const z of[rear-.13,facade+.13]){
    panel('#f0cfad',homeX,2.035,z,homeW+.30,.054,.085,'metal');
    if(!low)panel('#ffe7b7',homeX,1.992,z,homeW*.83,.019,.029,'glass',true);
   }
   gable('#b1765e',homeX,facade+.18,1.50,.96,2.07,.36);
   panel('#f6ead9',homeX,2.07,facade+.63,1.56,.095,.08,'wood');
   panel(timber,homeX,1.85,facade+.61,1.40,.078,.11,'wood');
   panel(light,homeX,1.78,facade+.66,1.18,.040,.028,'glass',true);
   // Front courtyard and discrete covered patio, with the roofline staying
   // below three world units: never a two-storey box.
   panel('#d2c6b2',4.0,.18,11.14,5.87,.18,2.28);
   panel('#e7d8c1',4.0,.292,10.42,5.63,.055,.34);
   for(let n=0;n<13;n++)
    panel(n%3===0?'#cda97b':'#b59b7c',1.78+n*.37,.305,11.88,.066,.026,.57,'wood');
   panel('#b6d4d7',3.04,.344,11.24,2.53,.042,1.09,'water');
   panel('#428eaa',3.04,.377,11.24,2.34,.042,.93,'water');
   for(const x of[1.98,4.11]){
    panel('#f3ebe2',x,.38,11.24,.18,.12,1.10);
    lamp(x,10.61,.63);
   }
   for(const x of[5.10,6.12]){
    panel('#b28f72',x,.45,11.19,.46,.085,.38,'wood');
    panel('#e7d6bc',x,.57,11.07,.44,.18,.085,'wood');
    panel('#78685b',x,.31,11.20,.055,.33,.043,'metal');
   }
   // Physically distinct low perimeter wall: continuous sides and rear,
   // separated front gate, with opaque plinth and decorative railings.
   const fenceL=1.00,fenceR=7.00,fenceBack=6.86,fenceFront=12.26;
   const wallSide=x=>{
    panel('#d6c9b5',x,.43,(fenceBack+fenceFront)/2,.16,.55,fenceFront-fenceBack);
    for(let j=0;j<8;j++){
     const z=fenceBack+.22+j*(fenceFront-fenceBack-.44)/7;
     panel('#b5a38e',x,.84,z,.13,.38,.13,'stone');
     panel('#725d4c',x,.99,z,.16,.063,.17,'wood');
    }
    panel('#8a735c',x,1.02,(fenceBack+fenceFront)/2,.068,.055,fenceFront-fenceBack,'wood');
   };
   wallSide(fenceL);wallSide(fenceR);
   panel('#d6c9b5',4.0,.43,fenceBack,6.02,.55,.16);
   for(const [x,w] of[[1.95,1.93],[6.05,1.93]])
    panel('#d6c9b5',x,.44,fenceFront,w,.58,.15);
   for(const x of[1.13,2.92,5.08,6.87]){
    panel('#b0a089',x,.67,fenceFront,.20,1.02,.19);
    panel('#d9cbb5',x,1.22,fenceFront,.26,.10,.25);
    lamp(x,12.08,.66);
   }
   panel('#816a59',4.0,.80,fenceFront,1.75,.061,.12,'metal');
   for(let j=0;j<9;j++)panel('#ab9576',3.24+j*.19,.57,fenceFront,.066,.47,.065,'metal');
   // Distinct warm garden lights, flowering hedges and clean approach path.
   for(const x of[1.39,6.61])for(const z of[7.12,9.56,11.84]){
    pot(x,z);
    lamp(x,z+.14,.59);
   }
   for(let n=0;n<11;n++){
    const x=2.32+n*.334;
    panel(n%2?'#cdb9a5':'#dfc8ad',x,.264,12.02,.16,.020,.25);
   }
   return;
  }

  // WARM RESIDENTIAL COLLECTION — replaces the old generic housing boxes
  // ONLY for the visible 'บ้านเล็ก' home_large and 'บ้านกลาง' home_dual.
  // Preserve untouched: legacy home_small/medium, home_grand, parking,
  // resident counts, driveway routings, road/traffic and save semantics.
  // home_large = intimate 1-storey Thai-modern garden cottage.
  // home_dual = TWO-storey U-shaped residential compound / atrium.
  if(b.key==='home_large'||b.key==='home_dual'){
   const compact=b.key==='home_large',W=t.plotWidth,back=t.parkingZoneDepth+.35;
   const front=t.plotHeight-.73,center=W*.5,mid=(back+front)/2,depth=front-back;
   const ivory='#f2e7d7',cream='#e4d8c6',limestone='#d0c8b8';
   const cedar='#af835d',teak='#876c51',tileRed='#aa6c52';
   const graphite='#505f61',mist='#86b4b8',sage='#719c79',leaf='#52866e';
   const sand='#dcc1a0',dusk='#4c7080',warm='#ffe3ac',earth='#aa8d73';
   const paved=(x,y,z,w,d,c=limestone)=>block(c,x,y,z,w,.080,d,'stone');
   const baluster=(x,z,y=0,h=1.20,c='#c9bba6')=>
    block(c,x,y+.20+h/2,z,.062,h,.070,'wood');
   const lamp=(x,z,y=1.46,c=warm)=>{
    pole('#727e7c',x,y-.33,z,.022,.38,'metal');
    block('#e2d1bb',x,y-.10,z,.16,.048,.16,'metal');
    block(c,x,y-.20,z,.12,.11,.11,'glass',true);
   };
   const shrub=(x,z,k=.25,y=0)=>{
    block('#c1b5a2',x,y+.30,z,k*1.24,.23,k*1.10,'stone');
    block('#517e60',x,y+.50,z,k*.96,.22,k*.95,'stone');
    block('#83ab76',x,y+.63,z,k*.68,.17,k*.70,'stone');
    for(const sign of[-1,1])block('#dfb39d',x+sign*k*.19,y+.71,z,k*.14,.08,k*.17,'stone');
   };
   const bench=(x,z,y=0)=>{
    block(cedar,x,y+.46,z,.62,.085,.27,'wood');
    block(teak,x,y+.64,z-.10,.64,.30,.065,'wood');
    for(const dx of[-.23,.23])
     block('#596763',x+dx,y+.25,z,.04,.40,.033,'metal');
   };
   const coffeeTable=(x,z,y=0)=>{
    const p=point(x,z);
    batch.add(CYL,'#c6a281',p.x-.5,y+.61,p.y-.5,.26,.075,.26,0,0,0,id,false,'wood');
    pole(graphite,x,y+.39,z,.037,.45,'metal');
    block('#fff1d7',x,y+.72,z,.14,.07,.12,'stone');
    block('#739b82',x+.09,y+.76,z-.08,.07,.08,.07,'stone');
   };
   const lounge=(x,z,y=0,side=1)=>{
    block('#a19c8a',x,y+.32,z,.62,.31,.39,'wood');
    block('#d9c6ae',x,y+.50,z-side*.18,.62,.28,.075,'wood');
    for(const dx of[-.28,.28])
     block(teak,x+dx,y+.39,z,.075,.35,.39,'wood');
    block('#ead6c1',x,y+.50,z+side*.02,.53,.08,.32,'stone');
   };
   const bed=(x,z,y=0)=>{
    paved(x,y+.33,z,.65,.92,cedar);
    paved(x,y+.45,z,.56,.80,'#f5e7d4');
    paved(x,y+.50,z-.29,.52,.20,'#fcf9ed');
    for(const dx of[-.18,.18])
     block('#e2b4a6',x+dx,y+.56,z-.29,.22,.085,.18,'stone');
    block(teak,x,y+.64,z-.47,.69,.39,.070,'wood');
   };
   const window=(x,z,y=1.05,w=.60,frontward=true)=>{
    const sign=frontward?1:-1;
    block('#e8ebdf',x,y,z,w+.14,.75,.082,'stone');
    block(dusk,x,y,z+sign*.052,w,.63,.040,'glass');
    block('#d2e7e4',x,y+.17,z+sign*.08,w*.85,.11,.020,'glass');
    block(warm,x,y-.15,z+sign*.085,w*.72,.19,.022,'glass',true);
    block('#e6dad0',x,y,z+sign*.10,.028,.67,.04,'metal');
    block('#f7eee1',x,y-.39,z+sign*.10,w+.17,.065,.14,'stone');
   };
   const wall=(x,z,w,h,y=0,c=cream)=>block(c,x,y+.23+h*.50,z,w,h,.10,'stone');
   const separator=(x,z,w,h,y=0)=>block('#e5d7c4',x,y+.23+h*.50,z,.080,h,w,'stone');
   const rail=(x,z,y,w,direction='u')=>{
    if(direction==='u'){
     block(mist,x,y+.26,z,w,.44,.047,'glass');
     block('#efe5d6',x,y+.50,z,w+.055,.045,.064,'metal');
     for(const x0 of[x-w*.42,x,x+w*.42])
      block('#c8b8a5',x0,y+.26,z,.028,.46,.054,'metal');
    }else{
     block(mist,x,y+.26,z,.047,.44,w,'glass');
     block('#efe5d6',x,y+.50,z,.061,.045,w+.04,'metal');
     for(const z0 of[z-w*.42,z,z+w*.42])
      block('#c8b8a5',x,y+.26,z0,.054,.46,.027,'metal');
    }
   };
   const roof=(x,z,w,d,y=2.15,roofColor=tileRed)=>{
    // 3D narrow pitched roof, limited to occupied rooms, NOT full
    // plot roofing over courtyards, so top-down players see amenities.
    gable(roofColor,x,z,w,d,y,.43);
    for(const dx of[-w*.39,0,w*.39])
     block('#e4bea2',x+dx,y+.38,z,.025,.04,d*.83,'wood');
   };
   const steps=(x,z,y=0)=>{
    for(let k=0;k<3;k++)
     paved(x,y+.18+k*.055,z-k*.14,.75-k*.06,.20,k%2?'#e4d4bb':'#d4c3ac');
   };
   // Car-lane-safe foundations and residential paths occupy front half ONLY.
   paved(center,.12,mid,W-1.78,depth+.23,'#c7c9b5');
   paved(center,.18,front-.18,W-2.14,.28,'#e7dcc9');
   for(const sign of[-1,1]){
    const x=center+sign*(W*.5-.90);
    block('#698f6c',x,.23,mid,.12,.21,depth-.27,'stone');
    for(let i=0;i<3;i++)shrub(x,back+.35+i*(depth-.65)/2,.19);
   }
   if(compact){
    // ONE-STOREY HOME: two offset habitable rooms around a visible patio.
    // Warm sloping roofs are separate volumes, never a blank warehouse slab.
    const mainX=2.59,mainZ=back+.77,mainW=2.86,mainD=1.48;
    const sideX=5.61,sideZ=back+.71,sideW=1.71,sideD=1.27;
    paved(mainX,.23,mainZ,mainW+.19,mainD+.20,'#eee7d9');
    paved(sideX,.23,sideZ,sideW+.16,sideD+.17,'#f0e6d5');
    // Rear and side back walls: the entire front of each room is glazed.
    wall(mainX,mainZ-mainD*.47,mainW,1.31,0,ivory);
    separator(mainX-mainW*.48,mainZ,mainD,1.26);
    separator(mainX+mainW*.47,mainZ-.23,.99,1.28);
    roof(mainX,mainZ-.10,mainW+.17,mainD*.73,1.85,tileRed);
    for(const xx of[mainX-.78,mainX+.08,mainX+.79])
     window(xx,mainZ+mainD*.40,.99,.60,true);
    // Glazed bedroom with a bed visible through the unroofed front third.
    wall(sideX,sideZ-sideD*.44,sideW,1.34,0,cream);
    separator(sideX+sideW*.47,sideZ,sideD,1.24);
    window(sideX-.27,sideZ+sideD*.42,1.06,.72);
    roof(sideX,sideZ-.11,sideW+.14,sideD*.70,1.85,'#836960');
    bed(sideX,sideZ+.13);
    // Tiled terrace, patio furniture, roof pergola and little fish pond.
    const patioZ=front-.71;
    paved(3.07,.23,patioZ,3.34,1.23,'#e8d8bf');
    paved(5.69,.23,patioZ,1.75,1.18,'#eadcc6');
    for(const xx of[1.47,4.46])for(const zz of[patioZ-.51,patioZ+.44])
     baluster(xx,zz,.14,1.71,'#9b7b61');
    block(cedar,2.97,2.09,patioZ-.45,3.04,.10,.15,'wood');
    block(teak,2.97,2.10,patioZ+.43,3.04,.090,.11,'wood');
    for(let i=0;i<9;i++){
     const xx=1.57+i*.345;
     block(i%2?'#e6cba9':'#af875f',xx,2.17,patioZ,.057,.055,.99,'wood');
    }
    // Warm string lights tucked under the wooden pergola rafters
    // illuminate the patio without creating a roof over the courtyard.
    for(let i=0;i<11;i++){
     const x=1.67+i*.260;
     block('#9b8570',x,1.96,patioZ+.28,.018,.23,.022,'metal');
     block('#ffe8b9',x,1.83,patioZ+.28,.082,.085,.077,'glass',true);
    }
    for(const x of[1.34,4.52,5.62,6.61]){
     block('#d6c6b4',x,.37,front-.42,.17,.13,.17,'stone');
     block('#ffddaa',x,.50,front-.42,.12,.10,.12,'glass',true);
    }
    lounge(2.16,patioZ-.16);
    lounge(3.71,patioZ-.17,0,-1);
    coffeeTable(2.92,patioZ+.09);
    bench(5.91,patioZ-.24);
    // Pond is a physically inset water slab and lily pads.
    paved(5.68,.245,front-.29,1.41,.41,'#e9e2d2');
    paved(5.68,.283,front-.29,1.20,.28,'#73b5bc');
    for(const xx of[5.34,5.83,6.11])
     block('#70a780',xx,.31,front-.27,.14,.035,.13,'stone');
    // Front stepping stones and hand-lit postbox / nameplate.
    steps(4.00,front-.28);
    for(const xx of[2.01,5.95]){
     shrub(xx,front-.24,.18);
     lamp(xx,front-.43,1.03);
    }
    block('#9c7b57',3.99,.75,front-.30,1.15,.39,.090,'wood');
    block('#f9e3bd',3.99,.77,front-.23,.78,.20,.026,'glass',true);
    // Large glass entrance shows room layout rather than a solid wall.
    block(mist,4.29,1.03,mainZ+.72,.53,1.15,.065,'glass');
    block('#e2d2bb',4.29,1.03,mainZ+.77,.035,1.16,.042,'wood');
    block(cedar,4.53,1.02,mainZ+.80,.035,.10,.035,'metal');
   }else{
    // TWO-STOREY MULTIFAMILY RESIDENCE: two occupied wings surround a
    // true open landscaped communal court, joined by an upper skybridge.
    // 40 residents / 40 parking slots unchanged. This is not home_grand.
    const xs=[2.21,5.78],wingW=2.13,rear=back+.12,frontWing=front-.79;
    const zMid=(rear+frontWing)/2,zLen=frontWing-rear,upperY=2.20;
    for(let wing=0;wing<2;wing++){
     const xx=xs[wing],inward=wing===0?xx+wingW*.47:xx-wingW*.47;
     // Divided ground-floor apartment bays, back walls and glass fronts.
     paved(xx,.25,zMid,wingW,zLen,'#ede3d7');
     for(const z of[rear+.73,rear+2.07,rear+3.24]){
      wall(xx,z-.43,wingW*.89,1.32,0,'#ebdfd0');
      block('#8eb6b6',inward,1.02,z,.067,1.34,.87,'glass');
      block('#e7dfd0',inward,1.68,z,.12,.08,.91,'stone');
      for(const shift of[-.25,.25])
       block('#f9e0af',inward+(wing===0?.065:-.065),1.07,z+shift,.020,.42,.19,'glass',true);
      bed(xx,z-.09);
      shrub(xx+(wing===0?-.76:.76),z+.30,.13);
     }
     // Actual second floor, with visible occupied terrace living bays.
     paved(xx,upperY+.06,zMid,wingW,zLen,'#e3dad0');
     for(const z of[rear+.69,rear+2.09,rear+3.28]){
      wall(xx,z-.37,wingW*.91,1.18,upperY,'#eee5d8');
      block(mist,inward,upperY+1.10,z,.054,1.05,.80,'glass');
      block('#e9d8c2',inward,upperY+1.55,z,.085,.10,.85,'stone');
      bed(xx,z-.07,upperY);
      lounge(xx,z+.44,upperY,.70);
     }
     // Inner balconies truly stand on the second occupied level.
     rail(inward,zMid,upperY+.15,zLen-.21,'v');
     // Upper roof is a series of separated narrow gables at the OUTSIDE
     // of each apartment wing, leaving courtyard-side furniture visible.
     for(const z of[rear+.57,rear+2.12,rear+3.60])
      roof(xx+(wing===0?-.40:.40),z,wingW*.55,.84,4.05,'#86776a');
     for(const z of[rear+.35,frontWing-.23]){
      baluster(xx+(wing===0?-.87:.87),z,.15,4.06,'#cbbeb2');
      lamp(xx+(wing===0?-.87:.87),z,4.35);
     }
     // 2nd-floor side garden and guarded front verandah.
     rail(xx,frontWing-.10,upperY+.12,wingW*.96);
     for(const z of[frontWing-.49,frontWing-.98])
      shrub(xx,z,.16,upperY);
     for(const z of[back+.63,frontWing-.46])
      lamp(inward+(wing===0?.23:-.23),z,1.69);
    }
    // Rear upper bridge is open, not a giant opaque roof.
    const bridgeZ=rear+.38,bridgeW=1.75;
    paved(center,upperY+.075,bridgeZ,bridgeW,.72,'#efe5d7');
    rail(center,bridgeZ-.40,upperY+.20,bridgeW-.11);
    rail(center,bridgeZ+.40,upperY+.20,bridgeW-.11);
    for(let k=0;k<7;k++)
     block(k%2?'#ad8768':'#e5ceb6',center-.75+k*.25,
      upperY+.16,bridgeZ,.09,.045,.60,'wood');
    // TWO actual stairways from the central courtyard to second floor.
    for(const sign of[-1,1]){
     const x=center+sign*.80;
     for(let k=0;k<13;k++){
      const p=(k+.5)/13;
      const y=.27+p*(upperY-.21),z=frontWing+.17-p*1.92;
      paved(x,y,z,.50,.17,k%2?'#e5d4c0':'#c6b8a6');
      for(const dx of[-.29,.29]){
       block('#b3bec0',x+dx,y+.18,z,.029,.36,.13,'metal');
       block('#8eb9b7',x+dx,y+.36,z,.025,.12,.13,'glass');
      }
     }
    }
    // Landscaped shared social atrium, miniature pool and sitting decks.
    paved(center,.245,frontWing-.65,1.56,1.70,'#e7d4c3');
    paved(center,.28,frontWing-.80,1.05,.64,'#e5e7d8');
    paved(center,.32,frontWing-.80,.86,.49,'#68adb9');
    for(const x of[center-.56,center+.56]){
     bench(x,frontWing-.09);
     shrub(x,frontWing-1.40,.15);
    }
    coffeeTable(center,frontWing-.03);
    const fountain=point(center,frontWing-.82);
    batch.add(CYL,'#e9d6c4',fountain.x-.5,.40,fountain.y-.5,.18,.09,.18,0,0,0,id,false,'stone');
    pole('#ffe7b4',center,.65,frontWing-.82,.037,.32,'glass',true);
    // Front community gate with illuminated sign and low landscaped wall.
    for(const sign of[-1,1]){
     const gx=center+sign*1.43;
     baluster(gx,front-.30,.17,2.19,'#b99b7c');
     lamp(gx,front-.31,2.46);
     shrub(gx+sign*.42,front-.41,.18);
    }
    block('#b39076',center,2.56,front-.28,3.13,.12,.18,'wood');
    block('#eee1cf',center,2.51,front-.20,2.74,.055,.10,'stone');
    block('#475f64',center,2.88,front-.24,1.54,.45,.10,'metal');
    block('#ffe2ae',center,2.88,front-.17,1.22,.20,.035,'glass',true);
    for(const dx of[-.34,.34]){
     lamp(center+dx,front-.35,1.60);
    }
   }
   return;
  }

  // ART-DIRECTED CITY COLLECTION — distinct sculpted assets for every playable
  // home (except preserved home_grand), office, factory, shop, restaurant, mall,
  // park, pub and hotel tier. All parts live in a parking-first plot; no traffic
  // or capacity calculation is touched by visual model building.
  if((t.plannedParking&&b.key!=='pub_small')||t.kind==='hotel'){
   const hotel=t.kind==='hotel',level=hotel?(b.key.endsWith('large')?3:b.key.endsWith('medium')?2:1):(t.modelTier||1);
   const W=t.plotWidth,baseV=hotel?0:t.parkingZoneDepth;
   const availableDepth=hotel?t.size:t.buildingZoneDepth;
   const u=W/2,buildingW=Math.max(1.55,Math.min(W-2.18,1.8+level*1.6));
   const d=Math.max(.88,Math.min(availableDepth-(hotel?.48:1.48),availableDepth>=6?4.48:2.12));
   const v=baseV+(hotel?availableDepth/2:.43+d/2),face=v+d/2;
   const family=hotel?'hotel':t.kind,nightColor=family==='pub'?'#e7a0f2':'#ffe0a9';
   const palette={
    home:['#ebdfd1','#dcd9d0','#e5e2d9'],office:['#cbdade','#c6d9df','#d7e4e7'],
    factory:['#c5c6bd','#bfc9c7','#b4c7c9'],shop:['#edd8b9','#d9dbd1','#d3e0d8'],
    restaurant:['#dab59a','#d9bfa5','#e5cebc'],mall:['#dae5dd','#c8dfde','#e0e7e4'],
    park:['#83b584','#8ab98d','#7dae85'],pub:['#716071','#545568','#42435e'],
    hotel:['#e1d0ba','#e8dac7','#e4ded7']
   };
   const trim={home:'#ad835e',office:'#5d919e',factory:'#708b8e',shop:'#b99567',
    restaurant:'#ab795d',mall:'#4a9099',park:'#ecd7ac',pub:'#b781dc',hotel:'#b49567'}[family];
   const stone=palette[family][level-1],ink=family==='pub'?'#363247':'#3e5057';
   const cover=(x,z,w,h)=>block('#bfbeb1',x,.10,z,w,.10,h,'stone');
   const roofFlat=(x,z,w,depth,y,c='#575b5d')=>{
    block('#e5ded1',x,y,z,w+.23,.14,depth+.20,'stone');
    block(c,x,y+.10,z,w+.14,.075,depth+.12,'metal');
    for(const xx of [x-w*.44,x+w*.44])block('#e5ded1',xx,y+.20,z,.085,.25,depth+.17,'stone');
   };
   const windowFront=(x,y,z,ww=.48,hh=.55,color='#527f91')=>{
    block('#e6d8c6',x,y,z,ww+.13,hh+.13,.09,'stone');
    block(color,x,y,z+.06,ww,hh,.052,'glass');
    block('#fbe0ae',x,y-.08,z+.09,ww*.77,hh*.44,.014,'glass',true);
    block('#cbdadd',x,y,z+.10,.025,hh*.97,.019,'metal');
    block('#e5d2ae',x,y-hh/2-.09,z+.09,ww+.19,.077,.15,'stone');
   };
   const glassBand=(x,y,z,ww,hh,pieces=4,c='#57899a')=>{
    block(c,x,y,z,ww,hh,.055,'glass');
    const n=Math.max(2,pieces);
    for(let i=0;i<=n;i++){
     const xx=x-ww/2+ww*i/n;
     block('#d9e7e6',xx,y,z+.044,.031,hh+.05,.026,'metal');
    }
    for(let i=0;i<n;i++){
     const xx=x-ww/2+(i+.5)*ww/n;
     if((i+level)%3!==1)block('#ffe3b4',xx,y-.10,z+.045,ww/n*.56,hh*.32,.016,'glass',true);
    }
   };
   const planter=(x,z,r=.33)=>{
    block('#bea78b',x,.28,z,r*1.10,.31,r*.83,'stone');
    block('#557d4e',x,.52,z,r*.95,.23,r*.95,'stone');
    block('#8fa95f',x,.71,z,r*.64,.16,r*.68,'stone');
   };
   const table=(x,z,umb=false)=>{
    pole('#7a5b48',x,.48,z,.042,.55,'wood');
    pole('#bf9c72',x,.76,z,.31,.06,'wood');
    for(const side of[-1,1]){
     const xx=x+side*.36;
     block('#987257',xx,.48,z,.25,.065,.27,'wood');
     block('#655348',xx,.30,z,.034,.29,.038,'metal');
    }
    if(umb){
     pole('#6b665b',x,1.23,z,.021,.92,'metal');
     const p=point(x,z);batch.add(CONE,'#b28e78',p.x-.5,1.64,p.y-.5,.54,.32,.54,0,turn,0,id,false,'wood');
    }else pole('#ffdb9c',x,.86,z,.045,.10,'glass',true);
   };
   const bulbString=(x1,z1,x2,z2,y=1.55,n=5)=>{
    for(let k=0;k<n;k++){
     const a=(k+.5)/n,x=x1+(x2-x1)*a,z=z1+(z2-z1)*a;
     block('#795c49',x,y+.08,z,.05,.03,.052,'wood');
     block('#ffe4aa',x,y,z,.105,.13,.11,'glass',true);
    }
   };
   const glyph={A:['010','101','111','101','101'],B:['110','101','110','101','110'],
    C:['111','100','100','100','111'],D:['110','101','101','101','110'],
    E:['111','100','110','100','111'],F:['111','100','110','100','100'],
    G:['111','100','101','101','111'],H:['101','101','111','101','101'],
    I:['111','010','010','010','111'],K:['101','101','110','101','101'],
    L:['100','100','100','100','111'],M:['101','111','111','101','101'],
    N:['101','111','111','111','101'],O:['111','101','101','101','111'],
    P:['110','101','110','100','100'],R:['110','101','110','101','101'],
    S:['111','100','111','001','111'],T:['111','010','010','010','010'],
    U:['101','101','101','101','111'],W:['101','101','111','111','101'],
    Y:['101','101','010','010','010']};
   const sign=(word,x,y,z,width,bg='#35474c',fg='#ffe0ac')=>{
    const clean=word.toUpperCase().replace(/[^A-Z]/g,''),unit=Math.min(.125,width/(4*clean.length+1));
    const sw=(4*clean.length+1)*unit;
    block(bg,x,y,z,sw+.15,unit*7.3,.13,'metal');
    block('#c1a37c',x,y+unit*3.8,z+.075,sw+.18,.04,.042,'metal');
    for(let i=0;i<clean.length;i++){
     for(let a=0;a<5;a++)for(let col=0;col<3;col++)
      if(glyph[clean[i]]?.[a][col]==='1'){
       const xx=x-sw/2+(i*4+col+1.5)*unit,yy=y+(2-a)*unit;
       block(fg,xx,yy,z+.078,unit*.75,unit*.78,.027,'building-sign-essential');
      }
    }
   };
   const entry=(x,z,wide=1)=>{
    block('#ddd1c4',x,.94,z,wide+.20,1.42,.13,'stone');
    block('#3f5057',x,.90,z+.10,wide,1.26,.065,'wood');
    for(const q of[-1,1]){
     block('#a8d0cd',x+q*wide*.23,1.08,z+.145,wide*.34,.53,.027,'glass');
     block('#ffe1ad',x+q*wide*.23,1.03,z+.164,wide*.23,.23,.011,'glass',true);
    }
    block(trim,x,1.61,z+.23,wide+.59,.13,.51,'stone');
    block('#e8dbbd',x,.17,z+.33,wide+.44,.075,.43,'stone');
   };
   // Lightly planted, fully covered architecture half with clear entry streets.
   if(!hotel){
    const landEnd=Math.min(t.frontageV-.39,baseV+availableDepth-.22);
    const length=Math.max(.38,landEnd-baseV);
    cover(u,baseV+length/2,W-1.80,length);
    block('#8ba985',u,.17,baseV+length/2,W-1.95,.034,length-.10,'stone');
    for(const side of[-1,1])for(let n=0;n<2;n++){
     const x=u+side*(W*.5-.94),z=baseV+.67+n*Math.max(.60,(length-1.18));
     planter(x,z,.21);
    }
   }
   if(family==='park'){
    // GRAND BOTANICAL PARK: showy flower trees, tall pines, palms and rounded
    // topiary dominate every tier. Trees share cheap instanced geometry,
    // not dynamically shaded leaves or animated spotlights.
    const pw=W-2.0,parkStart=baseV+.34,parkDepth=Math.min(availableDepth-.77,availableDepth>=6?5.10:2.75);
    const low=this.graphicQuality==='low';
    const flowers=['cherry','jacaranda','flower'],evergreens=['pine','cedar','palm'],rounds=['shade','banyan','oak'];
    const courtLeft=u-pw*.30,courtRight=u+pw*.30;
    const trees=level===1?[
      [courtLeft,parkStart+parkDepth*.78,'cherry',1.32],
      [courtRight,parkStart+parkDepth*.78,'pine',1.36],
      [courtLeft,parkStart+parkDepth*.34,'palm',1.28],
      [courtRight,parkStart+parkDepth*.34,'shade',1.30]
    ]:level===2?[
      [courtLeft,parkStart+parkDepth*.82,'cherry',1.50],
      [courtRight,parkStart+parkDepth*.82,'pine',1.53],
      [courtLeft,parkStart+parkDepth*.49,'palm',1.43],
      [courtRight,parkStart+parkDepth*.49,'jacaranda',1.48],
      [courtLeft,parkStart+parkDepth*.34,'shade',1.41],
      [courtRight,parkStart+parkDepth*.34,'flower',1.39]
    ]:[
      [courtLeft,parkStart+parkDepth*.86,'cherry',1.58],
      [courtRight,parkStart+parkDepth*.86,'cedar',1.60],
      [courtLeft,parkStart+parkDepth*.65,'palm',1.52],
      [courtRight,parkStart+parkDepth*.65,'jacaranda',1.55],
      [courtLeft,parkStart+parkDepth*.42,'flower',1.53],
      [courtRight,parkStart+parkDepth*.42,'pine',1.57],
      [courtLeft,parkStart+parkDepth*.35,'shade',1.53],
      [courtRight,parkStart+parkDepth*.35,'cherry',1.55]
    ];
    for(const [x,z,kind,scale] of trees){
      // Local-space symmetric crowns keep all four plot rotations identical.
      // Unlike natural world trees, architectural trees must rotate with lots.
      const pine=kind==='pine'||kind==='cedar',palm=kind==='palm';
      const crown=kind==='cherry'?'#eda5bf':kind==='jacaranda'?'#a38ad3':
       kind==='flower'?'#df91ad':kind==='shade'?'#6fa56b':'#4c8e61';
      const h=(pine?1.65:palm?1.39:1.17)*scale;
      pole('#937855',x,.17+h*.5,z,.085*scale,h,'bark');
      const p=point(x,z);
      if(pine){
        for(let k=0;k<3;k++)batch.add(CONE,k===1?'#3c7c52':'#568b5c',
          p.x-.5,h*(.47+k*.25),p.y-.5,
          (.60-k*.12)*scale,.73*scale,(.60-k*.12)*scale,
          0,0,0,id,false,'foliage');
      }else if(palm){
        for(let k=0;k<8;k++)batch.add(PALM_FROND,k%2?'#62a66d':'#83ba7c',
          p.x-.5,h+.15*scale,p.y-.5,.84*scale,scale,scale,
          0,k*TAU/8,0,id,false,'foliage');
      }else{
        batch.add(BALL,crown,p.x-.5,h+.18*scale,p.y-.5,
          .92*scale,.59*scale,.92*scale,0,0,0,id,false,'foliage');
        for(const [dx,dz] of [[-.39,0],[.39,0],[0,-.39],[0,.39]]){
          const q=point(x+dx*scale,z+dz*scale);
          batch.add(BALL,crown,q.x-.5,h+.13*scale,q.y-.5,
            .59*scale,.48*scale,.59*scale,0,0,0,id,false,'foliage');
        }
      }
    }
    // Alternating rose borders and spherical sculpted hedges along walking
    // paths give it the density of a curated ornamental botanic garden.
    const borderN=level===1?5:level===2?8:12;
    for(let k=0;k<borderN;k++){
      const z=parkStart+.22+(k+.5)*(parkDepth-.40)/borderN;
      const x=u+(k%2?-.50:.50);
      block(k%3===0?'#e8b4c8':k%3===1?'#e7c17c':'#b2a2d8',
       x,.37,z,.18,.13,.25,'stone');
      block('#698d5e',x,.25,z,.23,.16,.28,'foliage');
    }
    // Ornate gateway, clipped circular topiary, sculptural pergola posts,
    // and gold-tinted low-poly glow (no realtime point lights).
    for(const side of[-1,1]){
      const x=u+side*pw*.42,frontZ=parkStart+parkDepth-.22;
      block('#e3dbca',x,.88,frontZ,.16,1.47,.16,'stone');
      block('#dabd84',x,1.67,frontZ,.22,.12,.22,'metal');
      block('#ffe6a8',x,1.76,frontZ,.11,.11,.11,'glass',true);
      const p=point(x,parkStart+.29);
      batch.add(CYL,'#6d945d',p.x-.5,.69,p.y-.5,.37,.64,.37,0,0,0,id,false,'foliage');
      batch.add(BALL,'#91b878',p.x-.5,1.09,p.y-.5,.57,.49,.57,0,0,0,id,false,'foliage');
    }
    block('#e1d8c0',u,1.71,parkStart+parkDepth-.22,pw*.74,.14,.18,'stone');
    for(const x of[u-pw*.21,u+pw*.21])for(const z of[parkStart+.15,parkStart+parkDepth*.94]){
      block('#879e9d',x,.28,z,.10,.24,.10,'stone');
      block('#e0c48d',x,.46,z,.15,.07,.15,'metal');
      block('#ffe4b2',x,.52,z,.10,.06,.10,'glass',true);
    }
    // Pavilion gardens still use the legacy fountain, paths and terraces.
    // All extra decorations are deterministic, static and instanced.
    // Four-way promenade, illuminated fountain and ascending pavilion; the
    // largest tier has a stepped pond and more shaded gazebos.
    block('#79aa7b',u,.24,parkStart+parkDepth/2,pw,.11,parkDepth,'stone');
    block('#e6d8bc',u,.29,parkStart+parkDepth/2,pw-.10,.042,.26,'stone');
    block('#e6d8bc',u,.29,parkStart+parkDepth/2,.28,.042,parkDepth-.10,'stone');
    const fountainV=parkStart+parkDepth*.48;
    pole('#ddd9ce',u,.38,fountainV,level===3?.75:.58,.25,'stone');
    pole('#4d97b0',u,.53,fountainV,level===3?.63:.46,.055,'water');
    pole('#e8e4d3',u,.78,fountainV,.11,.47,'stone');
    pole('#fff5c5',u,.99,fountainV,.052,.12,'glass',true);
    for(const side of[-1,1]){
     const x=u+side*(pw*.33),z=parkStart+parkDepth*.31;
     block('#c9ae86',x,.65,z,Math.min(1.10,pw*.26),.15,.90,'wood');
     block('#e4d5b5',x,1.35,z,Math.min(1.20,pw*.27),.13,1.01,'stone');
     for(const dx of[-.42,.42])pole('#c8b593',x+dx,.90,z,.036,.85,'wood');
     planted(x,parkStart+parkDepth*.80,.31+level*.05);
     planter(x,parkStart+parkDepth*.56,.32);
     lantern(x,parkStart+parkDepth*.12,'#ffe1b4',.86);
     if(level>=2){
      pole('#c3b597',x,1.45,z,.020,.17,'metal');
      block('#ffe7b2',x,1.57,z,.16,.15,.15,'glass',true);
     }
    }
    if(level===3){
     for(let j=0;j<6;j++){
      const x=u+Math.cos(j*Math.PI/3)*pw*.22,z=parkStart+parkDepth*.79+Math.sin(j*Math.PI/3)*.42;
      planter(x,z,.20);
     }
    }
    // PARK: each cardinal edge has its own purpose. The rear faces parking,
    // the front opens to the street, left is a planted walking trail and the
    // right is a quiet leisure terrace. No generic building walls are used.
    const gateZ=baseV+availableDepth-.56;
    const rearZ=parkStart+.17;
    for(const xx of [u-pw*.42,u+pw*.42]){
     pole('#c8ab83',xx,.79,gateZ,.065,1.11,'wood');
     block('#e4d8b7',xx,1.39,gateZ,.16,.11,.19,'stone');
     block('#ffe6ae',xx,1.47,gateZ,.12,.11,.12,'glass',true);
     block('#b69b73',xx,.23,rearZ,.38,.12,.34,'wood');
     block('#c7b48e',xx,.34,rearZ,.24,.12,.24,'stone');
    }
    block('#b6986b',u,1.51,gateZ,pw*.67,.15,.14,'wood');
    block('#e6d8bd',u,1.60,gateZ,pw*.44,.065,.17,'stone');
    for(let q=0;q<Math.min(10,level*3+2);q++){
     const x=u-pw*.33+(q+.5)*pw*.66/Math.min(10,level*3+2);
     block('#819e74',x,.20,gateZ-.21,.12,.25,.21,'stone');
    }
    // Two differently surfaced side paths and their landscaped boundaries.
    const walkN=level===1?4:level===2?7:11;
    for(let k=0;k<walkN;k++){
     const zz=parkStart+.29+(k+.5)*(parkDepth-.53)/walkN;
     const ll=u-pw*.44,rr=u+pw*.44;
     block('#cbb99b',ll,.28,zz,.35,.035,(parkDepth-.53)/walkN-.04,'stone');
     block('#e5dbc5',rr,.28,zz,.33,.035,(parkDepth-.53)/walkN-.04,'stone');
     if(k%2===0){
      block('#658457',ll-.35,.33,zz,.22,.27,.23,'stone');
      block('#86ad7b',rr+.32,.34,zz,.23,.33,.22,'stone');
     }
     if(k%3===0)block('#e7b6ba',rr+.34,.58,zz,.13,.11,.17,'stone');
    }
    // The back edge presents a real park side too: lattice arbor and bench.
    for(const xx of[u-pw*.27,u+pw*.27]){
     block('#a18262',xx,.53,rearZ+.12,.78,.09,.24,'wood');
     for(const offset of[-.26,.26])
      pole('#7e684f',xx+offset,.58,rearZ+.10,.024,.75,'wood');
     block('#e2d0ad',xx,1.00,rearZ+.14,.84,.065,.35,'wood');
    }
    // Small city garden gets a shallow herb maze; medium gets gazebo, large
    // a sheltered pavilion with terraces and spectator-style seating.
    if(level===1){
     for(let i=0;i<3;i++)for(const side of[-1,1]){
      const xx=u+side*(pw*.25),zz=parkStart+.55+i*.48;
      block('#c6ad8a',xx,.24,zz,.69,.10,.25,'wood');
      block(i%2?'#698657':'#72966c',xx,.36,zz,.61,.13,.18,'stone');
      for(let n=0;n<4;n++)block('#e7c0a2',xx-.22+n*.14,.45,zz,.073,.062,.06,'stone');
     }
    }else{
     const pavilionX=u+pw*.22,pavilionZ=parkStart+parkDepth*.73;
     const pavW=Math.min(1.54,pw*.27),pavD=level===3?1.44:1.08;
     block('#b8a280',pavilionX,.24,pavilionZ,pavW,.16,pavD,'wood');
     for(const sign of[-1,1])for(const dz of[-1,1])
      pole('#bba882',pavilionX+sign*pavW*.40,.84,pavilionZ+dz*pavD*.39,.043,1.13,'wood');
     block('#786c5b',pavilionX,1.53,pavilionZ,pavW+.17,.13,pavD+.16,'wood');
     const pp=point(pavilionX,pavilionZ);
     batch.add(PITCHED_ROOF,'#9d6356',pp.x-.5,1.61,pp.y-.5,pavW+.19,.44,pavD+.17,0,turn,0,id,false,'stone');
     for(let j=0;j<4;j++){
      const xx=pavilionX-pavW*.31+j*pavW*.21;
      block('#e5dcc1',xx,.34,pavilionZ,.20,.08,.25,'stone');
     }
     if(level===3){
      const amphX=u-pw*.24,amphZ=parkStart+parkDepth*.75;
      for(let i=0;i<4;i++){
       const width=Math.max(.65,2.25-i*.33);
       block(i%2?'#bda887':'#d4c3a2',amphX,.25+i*.16,amphZ+i*.23,width,.12,.36,'stone');
      }
      // Wooden deck and reading shelter at the western walk.
      block('#987b60',amphX,.27,parkStart+.51,2.00,.13,.82,'wood');
      for(const dx of[-.81,.81]){
       pole('#baa58b',amphX+dx,.90,parkStart+.51,.036,1.20,'wood');
       block('#ffe7bb',amphX+dx,1.55,parkStart+.51,.12,.15,.12,'glass',true);
      }
     }
    }
    return;
   }
   const upper=family==='office'?2.32+level*1.34:family==='hotel'?1.50+level*1.04:
    family==='mall'?1.75+level*.80:family==='pub'?1.65+level*.77:
    family==='factory'?1.25+level*.45:family==='home'?1.35+level*.58:1.40+level*.54;
   const maxTierW=Math.max(1.5,Math.min(buildingW, W-2.08));
   const mainD=d,top=upper+.24;
   // Categories now differ in actual massing, not just a changed paint color.
   if(family==='home'){
    const wing=level===2?maxTierW*.48:maxTierW*.74;
    const center=level===2?u-maxTierW*.24:u;
    block(stone,center,.24+upper/2,v,wing,upper,mainD,'stone');
    if(level===2){
     const sideX=u+maxTierW*.26;
     block('#e8e0d0',sideX,.24+(upper-.37)/2,v+.17,maxTierW*.46,upper-.37,mainD*.82,'stone');
     block('#567e88',u,upper*.67,face+.09,maxTierW*.60,.53,.060,'glass');
     block('#e8d9c5',u,upper*.56,face+.37,maxTierW*.63,.13,.52,'wood');
    }
    gable(level===1?'#49566b':'#363e4d',center,v,wing+.26,mainD+.25,top,.62);
    if(level===2)gable('#44485a',u+maxTierW*.26,v+.17,maxTierW*.46+.24,mainD*.82+.18,top-.36,.51);
    for(const yy of level===2?[1.10,2.15]:[1.18]){
     for(const xx of [center-wing*.28,center+wing*.28])
      windowFront(xx,yy,face+.06,.35,.44,'#5b8995');
    }
    entry(center,face+.17,.77);
    block('#b8956d',center,1.83,face+.30,1.35,.10,.48,'wood');
    for(const side of[-1,1]){
     const x=center+side*wing*.42;
     planted(x,baseV+availableDepth-.93,.25);
     lantern(x,face+.34,'#ffe7bb',.89);
    }
   }else if(family==='office'){
    // A compact glass business pavilion grows into a setback office tower.
    const podiumH=1.13+level*.16;
    block('#c9d9d9',u,.24+podiumH/2,v,maxTierW,podiumH,mainD,'stone');
    const towerW=maxTierW*(level===1?.88:level===2?.78:.72);
    const towerD=mainD*(level===1?.91:.83);
    block('#5f899b',u,.24+upper/2,v-.10,towerW,upper,towerD,'glass');
    const floors=level+2;
    for(let floor=0;floor<floors;floor++){
     const yy=.55+(upper-.58)*(floor+.5)/floors;
     glassBand(u,yy,v+towerD/2+.04,towerW*.90,(upper-.34)/floors*.74,level*2+3,'#36677c');
     block('#dce8e7',u,yy+(upper-.34)/floors*.42,v+towerD/2+.07,towerW*.97,.067,.09,'stone');
    }
    roofFlat(u,v-.10,towerW,towerD,top,'#445666');
    if(level>=2){
     block('#5d7e83',u,top+.36,v-.19,towerW*.28,.58,towerD*.25,'metal');
     for(const side of[-1,1])pole('#e2f2ec',u+side*towerW*.30,top+.34,v,.048,.22,'glass',true);
    }
    entry(u,face+.10,.96);
    sign(level===1?'STUDIO':level===2?'OFFICE':'TOWER',u,1.97,face+.18,Math.min(2.20,maxTierW*.76),'#30464f','#e5f8ee');
    for(const side of[-1,1])planter(u+side*maxTierW*.47,face+.29,.21);
   }else if(family==='factory'){
    // Sawtooth industrial sheds and working loading doors, with rooftop tanks.
    const units=level===1?1:level===2?2:3;
    const partW=(maxTierW-.14*(units-1))/units;
    for(let i=0;i<units;i++){
     const x=u-maxTierW/2+partW/2+i*(partW+.14);
     block(stone,x,.23+upper/2,v,partW,upper,mainD,'stone');
     gable('#77848a',x,v,partW+.11,mainD+.08,top-.13,.32);
     const frontX=x;
     block('#526b73',frontX,.84,face+.07,partW*.72,.98,.080,'metal');
     for(let y=.51;y<1.27;y+=.21)
      block('#b1c2c3',frontX,y,face+.12,partW*.65,.029,.033,'metal');
     block('#f4b177',x,1.46,face+.15,.20,.12,.12,'glass',true);
     for(const z of[v-.32,v+.32]){
      block('#95c6cc',x,upper+.36,z,partW*.37,.044,.23,'glass');
     }
    }
    for(let i=0;i<level;i++){
     const x=u-maxTierW*.32+i*maxTierW*.32;
     pole('#7a8084',x,top+.31,v-.31,.15,.69,'metal');
     pole('#c6d0c9',x,top+.74,v-.31,.18,.09,'metal');
    }
    sign(level===1?'WORKS':level===2?'PLANT':'INDUSTRY',u,1.93,face+.16,Math.min(2.35,maxTierW*.86),'#485c62','#f4ddb8');
    if(level>=2)for(const side of[-1,1])
     block('#b4b9ad',u+side*maxTierW*.39,.36,face+.32,.55,.43,.40,'stone');
   }else if(family==='shop'){
    const bays=level===1?1:level===2?2:4;
    block(stone,u,.24+upper/2,v,maxTierW,upper,mainD,'stone');
    roofFlat(u,v,maxTierW,mainD,top,'#4d6b6e');
    const bayW=maxTierW/bays;
    for(let i=0;i<bays;i++){
     const x=u-maxTierW/2+(i+.5)*bayW;
     glassBand(x,.99,face+.06,bayW*.81,1.22,3,'#508f95');
     block(i%2?'#c99d6b':'#b27967',x,1.62,face+.38,bayW*.89,.12,.61,'wood');
     for(let j=0;j<5;j++)
      block(j%2?'#f1e5c8':'#a85f58',x-bayW*.39+j*bayW*.195,1.56,face+.69,bayW*.19,.045,.17,'wood');
     block('#dbc6a6',x,.24,face+.48,bayW*.81,.06,.21,'stone');
     if(level>=2)windowFront(x,2.20,face+.07,Math.min(.65,bayW*.67),.50,'#729da7');
    }
    sign(level===1?'SHOP':level===2?'MARKET':'GALLERIA',u,level===1?2.09:top-.29,face+.15,Math.min(2.8,maxTierW*.84),'#4d736e','#fff1bd');
    if(level===3){
     block('#75aeaf',u,top+.30,v,maxTierW*.36,.28,mainD*.48,'glass');
     for(const side of[-1,1])planter(u+side*maxTierW*.45,face+.30,.27);
    }
   }else if(family==='restaurant'){
    const left=level>=2?u-maxTierW*.22:u,ww=level>=2?maxTierW*.56:maxTierW;
    block(stone,left,.24+upper/2,v,ww,upper,mainD,'stone');
    gable('#694d43',left,v,ww+.23,mainD+.20,top,.50);
    if(level>=2){
     const right=u+maxTierW*.30;
     block('#765448',right,.24+(upper-.49)/2,v+.27,maxTierW*.40,upper-.49,mainD*.82,'stone');
     gable('#815d48',right,v+.27,maxTierW*.40+.16,mainD*.82+.14,top-.49,.36);
    }
    for(const x of[left-ww*.26,left+ww*.26])
     windowFront(x,1.08,face+.06,Math.min(.48,ww*.25),.60,'#5e8794');
    entry(left,face+.13,.85);
    sign(level===1?'CAFE':level===2?'BISTRO':'GRILL',left,level===1?2.26:top-.36,face+.17,Math.min(ww*.89,2.85),'#524037','#ffe4b8');
    const terraceX=level>=2?u+maxTierW*.25:u+maxTierW*.36;
    const terraceZ=baseV+availableDepth-(hotel?.68:.96);
    for(const dz of[-.34,.27]){
     table(terraceX,Math.min(t.frontageV-.85,terraceZ+dz),level===3);
    }
    bulbString(u-maxTierW*.43,face+.40,u+maxTierW*.43,face+.40,1.54,level===3?8:5);
    for(const side of[-1,1])planter(u+side*maxTierW*.45,face+.35,.22);
   }else if(family==='mall'){
    const sideW=maxTierW*.28,centerW=maxTierW*.43;
    const elevation=upper-.20;
    for(const side of[-1,1]){
     const x=u+side*maxTierW*.36;
     block('#d6e3df',x,.24+elevation/2,v,sideW,elevation,mainD,'stone');
     for(const yy of[1.02,1.95,2.87].filter(y=>y<elevation+.14))
      glassBand(x,yy,face+.10,sideW*.76,.63,2,'#4e909c');
     roofFlat(x,v,sideW,mainD,elevation+.32,'#719ca0');
    }
    block('#4a8792',u,.24+upper/2,v,centerW,upper,mainD,'glass');
    glassBand(u,upper*.48+.22,face+.12,centerW*.92,upper*.69,level+3,'#3f8795');
    roofFlat(u,v,centerW+.17,mainD,top+.16,'#9abdc4');
    block('#a8d6da',u,top+.38,v,centerW*.81,.36,mainD*.36,'glass');
    entry(u,face+.24,.96);
    sign(level===1?'ARCADE':level===2?'MALL':'GALLERIA',u,top-.48,face+.21,Math.min(centerW+.47,2.35),'#376c75','#f7eed1');
    for(const side of[-1,1])planter(u+side*maxTierW*.46,face+.32,.24);
   }else if(family==='pub'){
    // The small pub is independently handcrafted above. Medium and large
    // become premium music venues with real staggered rooms and rooftop decks.
    const mainW=maxTierW*(level===2?.72:.80);
    const wingW=(maxTierW-mainW)*.64,sideX=u+maxTierW*.40;
    block('#554c62',u,.24+upper/2,v,mainW,upper,mainD,'stone');
    block('#344254',sideX,.24+(upper-.55)/2,v+.27,wingW,upper-.55,mainD*.76,'stone');
    gable(level===2?'#333646':'#242d3c',u,v,mainW+.23,mainD+.20,top,.56);
    for(const yy of[1.05,2.12,3.17,4.26].filter(y=>y<upper-.17)){
     glassBand(u,yy,face+.07,mainW*.81,.54,6,'#5f597e');
     for(const side of[-1,1])block('#dca3fa',u+side*mainW*.47,yy,face+.13,.076,.58,.09,'glass',true);
    }
    block('#9251ae',u,1.78,face+.36,mainW*.63,.10,.53,'stone');
    entry(u,face+.25,.85);
    sign(level===2?'PUB':'CLUB',u,top-.40,face+.22,Math.min(2.7,mainW*.82),'#2c293e','#f3b9fd');
    for(const side of[-1,1]){
     const x=u+side*mainW*.49;
     lantern(x,face+.19,'#f6bff6',.85);
    }
    const deckZ=Math.min(t.frontageV-.87,baseV+availableDepth-.90);
    for(const xx of[u-maxTierW*.25,u+maxTierW*.25])
     table(xx,deckZ,false);
    if(level===3){
     block('#af8b72',u,top+.19,v,mainW*.70,.08,mainD*.43,'wood');
     for(const side of[-1,1])block('#d4b3dd',u+side*mainW*.35,top+.43,v,.07,.46,mainD*.43,'glass');
     bulbString(u-mainW*.30,v+.18,u+mainW*.30,v+.18,top+.64,7);
    }
   }else if(family==='hotel'){
    const floorN=level===1?2:level===2?3:6;
    const hotelW=Math.min(W-1.62,level===1?2.7:level===2?3.65:6.5);
    const hotelD=d;
    block(stone,u,.24+upper/2,v,hotelW,upper,hotelD,'stone');
    if(level===1)gable('#4b5360',u,v,hotelW+.21,hotelD+.23,top,.53);
    else roofFlat(u,v,hotelW,hotelD,top,'#70898b');
    for(let floor=0;floor<floorN;floor++){
     const yy=.58+(upper-.55)*(floor+.48)/floorN;
     const windows=level===1?2:level===2?3:6;
     for(let i=0;i<windows;i++){
      const x=u-hotelW*.44+(i+.5)*hotelW*.88/windows;
      windowFront(x,yy,face+.052,Math.min(.49,hotelW*.65/windows),Math.max(.24,(upper-.52)/floorN*.54),'#618e9d');
      if(level>=2)
       block('#e9dbbd',x,yy-.35,face+.24,Math.min(.52,hotelW*.75/windows),.073,.40,'stone');
     }
    }
    entry(u,face+.16,level===3?1.12:.79);
    sign(level===1?'INN':level===2?'HOTEL':'RESORT',u,top-(level===1?.21:.34),face+.18,Math.min(2.65,hotelW*.87),'#655543','#ffe8b7');
    for(const side of[-1,1])planter(u+side*hotelW*.47,Math.min(t.plotHeight-.40,face+.24),.24);
    if(level>=2){
     block('#699eaa',u,top+.33,v,hotelW*.42,.21,hotelD*.38,'glass');
     block('#e8e5d8',u,top+.50,v,hotelW*.48,.06,hotelD*.44,'stone');
    }
    if(level===3){
     block('#75b2c4',u,top+.60,v-.31,hotelW*.38,.055,hotelD*.36,'water');
     for(const side of[-1,1])block('#e6e7df',u+side*hotelW*.22,top+.62,v-.31,.20,.055,hotelD*.38,'stone');
    }
   }

   // FOUR-FACADE ATELIER. Local +v faces the road, -v is the service/back
   // elevation, +/-u are different, individually constructed side elevations.
   // The helper moves all pieces with the building's cardinal rotation.
   const back=v-mainD/2,sideLeft=u-maxTierW/2,sideRight=u+maxTierW/2;
   const xWall=(side,x,z,y,depth,height,color,frame='#e1d0b6')=>{
    const edge=x+side*.048;
    block(frame,edge,y,z,.092,height+.12,depth+.12,'stone');
    block(color,edge+side*.049,y,z,.037,height,depth,'glass');
    block('#d6c4aa',edge+side*.074,y-height*.48,z,.050,.065,depth+.15,'stone');
    block('#f9deb4',edge+side*.071,y-height*.11,z,.014,height*.37,depth*.67,'glass',true);
    block('#e9e1d3',edge+side*.081,y,z,.021,height*.94,.027,'metal');
   };
   const rearPane=(x,y,width=.40,height=.51,color='#577c84')=>{
    block('#cbbfae',x,y,back-.066,width+.12,height+.12,.09,'stone');
    block(color,x,y,back-.119,width,height,.033,'glass');
    block('#ffe2b5',x,y-.055,back-.148,width*.67,height*.35,.015,'glass',true);
    block('#a58a6e',x,y-height*.5-.055,back-.20,width+.18,.09,.18,'wood');
   };
   const rearDoor=(x,width=.65,height=1.18,color='#59646b')=>{
    block('#ddd3c2',x,.22+height/2,back-.095,width+.17,height+.17,.13,'stone');
    block(color,x,.20+height/2,back-.171,width,height,.065,'metal');
    block('#ddbd79',x+width*.27,.77,back-.213,.042,.08,.032,'metal');
    block('#bdac92',x,.17,back-.24,width+.20,.082,.24,'stone');
   };
   const parapet=(x,z,width,depth,y,c='#d1c5b4')=>{
    for(const side of[-1,1])block(c,x+side*(width/2-.047),y,z,.09,.30,depth-.05,'stone');
    for(const side of[-1,1])block(c,x,y,z+side*(depth/2-.047),width-.05,.30,.09,'stone');
   };
   const tinyVent=(x,y,z,ww=.43,hh=.30)=>{
    block('#839195',x,y,z,ww+.07,hh+.07,.09,'metal');
    for(let q=0;q<4;q++)block('#465e68',x,y-hh*.37+q*hh*.24,z+.061,ww*.82,.027,.02,'metal');
   };
   const downPipe=(x,z,y,h)=>{
    pole('#748181',x,y,z,.029,h,'metal');
    block('#d8bca3',x,y+h*.5,z,.085,.08,.085,'metal');
    block('#d8bca3',x,y-h*.5,z,.085,.08,.085,'metal');
   };
   const stripes=(x,z,y,ww,hh,cl='#dde6df')=>{
    for(let q=0;q<5;q++)
     block(cl,x-ww/2+(q+.5)*ww/5,y,z,ww/5-.012,hh,.030,'glass');
   };
   if(family==='home'){
    // HOME: warm rear kitchen and utility door, covered garden veranda on the
    // right and a deliberately plainer laundry wall on the left.
    const mainBack=back-.06;
    rearDoor(u-maxTierW*.23,.51,.98,'#7e6552');
    for(const x of[u+maxTierW*.06,u+maxTierW*.31])
     rearPane(x,1.09,.36,.46,'#527c89');
    for(const x of[u-maxTierW*.30,u+maxTierW*.30]){
     block('#d4d2bd',x,1.60,back-.21,.63,.10,.32,'wood');
     for(let i=0;i<3;i++)block(i%2?'#bdad8c':'#eee5cf',x-.23+i*.23,1.64,back-.26,.19,.025,.28,'wood');
    }
    const leftX=u-maxTierW*.49,rightX=u+maxTierW*.49;
    xWall(-1,leftX,v-.29,1.15,.49,.61,'#658594');
    xWall(-1,leftX,v+.42,2.03,.34,.45,'#7295a0');
    // Exposed masonry service pipe, meter and washing line.
    downPipe(leftX-.07,v+.71,1.12,1.45);
    block('#c8c9c0',leftX-.13,.78,v-.83,.23,.30,.15,'metal');
    block('#60716c',leftX-.27,.79,v-.83,.065,.20,.065,'metal');
    for(let j=0;j<5;j++)block('#d0c9b6',leftX-.09,.53,v-.73+j*.22,.042,.04,.13,'stone');
    xWall(1,rightX,v-.43,1.18,.47,.64,'#6f979c');
    xWall(1,rightX,v+.41,2.11,.44,.58,'#6a8f9b');
    block('#d5c4a8',rightX+.19,1.77,v+.32,.43,.11,1.02,'wood');
    for(const zz of[v-.15,v+.63])
     pole('#b09b80',rightX+.31,1.0,zz,.037,1.49,'wood');
    if(level===2){
     // Medium home reads as an occupied two-wing residence, not a large box.
     for(const zz of[v-.50,v+.10,v+.70])
      block('#e6dcbe',rightX+.27,2.40,zz,.47,.07,.35,'stone');
     block('#9b795d',rightX+.32,2.64,v+.19,.06,.39,1.17,'wood');
     for(let i=0;i<5;i++)
      block('#b8a58b',rightX+.39,2.40,v-.34+i*.22,.025,.33,.026,'wood');
     planter(u-maxTierW*.35,baseV+availableDepth-.68,.25);
     planter(u+maxTierW*.31,baseV+availableDepth-.68,.25);
    }
    // Roof tile rhythm and ridge cap, on both slopes.
    for(const zz of[v-mainD*.28,v,v+mainD*.28])
     for(const xx of [u-maxTierW*.25,u+maxTierW*.25])
      block('#667083',xx,upper+.59,zz,.08,.065,.08,'stone');
   }else if(family==='office'){
    // OFFICE: curtain-wall returns on both sides; rear loading/staff entrance,
    // fire escape and rooftop mechanical deck scale with workforce tier.
    const towerWidth=maxTierW*(level===1?.88:level===2?.78:.72);
    const towerDepth=mainD*(level===1?.91:.83);
    const sideR=u+towerWidth/2,sideL=u-towerWidth/2;
    const floorN=level+2;
    for(const side of[-1,1])for(let floor=0;floor<floorN;floor++){
     const yy=.57+(upper-.52)*(floor+.48)/floorN;
     const x=u+side*(towerWidth/2+.045);
     for(let j=0;j<(level===1?2:4);j++){
      const zz=v-.10-towerDepth*.41+(j+.5)*towerDepth*.82/(level===1?2:4);
      xWall(side,x,zz,yy,towerDepth*.64/(level===1?2:4),(upper-.46)/floorN*.65,'#467c91','#c9dcdb');
     }
     block('#d7e1dd',x+side*.09,yy+(upper-.46)/floorN*.40,v-.10,.06,.060,towerDepth*.90,'stone');
    }
    for(let f=0;f<floorN;f++){
     const yy=.57+(upper-.52)*(f+.48)/floorN;
     for(let j=0;j<(level+2);j++){
      const xx=u-towerWidth*.41+(j+.5)*towerWidth*.82/(level+2);
      rearPane(xx,yy,Math.max(.17,towerWidth*.65/(level+2)),
       Math.max(.19,(upper-.49)/floorN*.60),'#437283');
     }
    }
    const doorU=u+towerWidth*.20;
    rearDoor(doorU,Math.min(.70,towerWidth*.36),1.10,'#4a6670');
    block('#e6d2ad',doorU,.20,back-.39,.88,.08,.35,'stone');
    for(let floor=0;floor<Math.min(level+1,4);floor++){
     const yy=.52+floor*.60,zz=v-.60+(floor%2?.20:0);
     block('#c4cac5',sideL-.17,yy,zz,.32,.085,.55,'metal');
     block('#aabbbb',sideL-.29,yy+.21,zz,.032,.46,.56,'metal');
     for(let k=0;k<4;k++)block('#607881',sideL-.31,yy+.04,zz-.19+k*.13,.030,.17,.026,'metal');
    }
    for(let i=0;i<level+1;i++){
     const x=u-towerWidth*.32+i*towerWidth*.64/Math.max(1,level);
     block('#8eaaa8',x,top+.40,v-.10,.39,.34,.40,'metal');
     for(let j=0;j<3;j++)block('#455f65',x-.12+j*.12,top+.44,v+.14,.061,.23,.026,'metal');
    }
    if(level===3){
     // The large office has two recognizable stepped setbacks.
     block('#789ea2',u,top+.72,v-.18,towerWidth*.45,.23,towerDepth*.55,'glass');
     parapet(u,v-.18,towerWidth*.49,towerDepth*.60,top+.91,'#d5e5e6');
     pole('#d7e4e3',u,top+1.29,v-.18,.035,.69,'metal');
    }
   }else if(family==='factory'){
    // FACTORY: the PUBLIC front already has roller shutters, while the rear
    // has large actual loading docks, freight pallets and roof extraction ducts.
    const docks=level===1?1:level===2?2:3;
    const ww=Math.min(maxTierW*.80/docks,.98);
    const rearZ=back-.083;
    for(let i=0;i<docks;i++){
     const x=u-maxTierW*.38+(i+.5)*maxTierW*.76/docks;
     block('#405967',x,.83,rearZ,ww,1.09,.099,'metal');
     block('#a3adb2',x,.26,back-.22,ww+.12,.23,.29,'stone');
     for(let j=0;j<5;j++)
      block(j%2?'#6b818b':'#b7c3c2',x,.44+j*.18,back-.15,ww*.91,.055,.025,'metal');
     for(const dx of[-ww*.41,ww*.41])
      block('#f6c964',x+dx,.25,back-.26,.065,.09,.035,'glass',true);
     const px=x+ww*.22;
     for(let p=0;p<3;p++)block(p%2?'#927653':'#ab8866',px,.22+p*.14,back-.22,.41,.14,.22,'wood');
    }
    // East wall: machine exhaust, silos, service catwalk and grilles.
    for(const side of[-1,1]){
     const x=u+side*(maxTierW/2+.052);
     for(let i=0;i<Math.max(2,level*2);i++){
      const zz=v-mainD*.39+(i+.5)*mainD*.78/Math.max(2,level*2);
      block('#c2cccb',x,1.38,zz,.10,.44,.30,'metal');
      for(let j=0;j<4;j++)
       block('#49646b',x+side*.056,1.24+j*.087,zz,.025,.024,.23,'metal');
     }
     downPipe(x+side*.10,v+.43,1.12,1.47);
     block('#b8b8ac',x+side*.18,.29,v,.32,.10,mainD*.69,'stone');
     for(const zz of[v-mainD*.26,v+mainD*.26])
      block('#e7c982',x+side*.19,.40,zz,.052,.07,.10,'glass',true);
    }
    // Upper sawtooth lights read from the rear AND both sides.
    for(let i=0;i<docks;i++){
     const x=u-maxTierW*.39+(i+.5)*maxTierW*.78/docks;
     block('#b7d8df',x,top+.13,v-.38,ww*.75,.09,.28,'glass');
     block('#506870',x,top+.22,v-.38,ww*.77,.026,.30,'metal');
    }
    if(level>=2)for(let i=0;i<level;i++){
     const x=u-maxTierW*.31+i*maxTierW*.62/(level-1);
     pole('#65777d',x,top+.82,v+.15,.21,1.08,'metal');
     pole('#adb5b2',x,top+1.44,v+.15,.25,.15,'metal');
     for(let k=0;k<3;k++)block('#e5e6d5',x,top+.76+k*.27,v+.15,.31,.041,.31,'stone');
    }
   }else if(family==='shop'){
    // SHOP: varied shopfront rhythm, but the REAR is a real goods receiving
    // area, the right side is a glazed showcase, left side is a service alley.
    const roomN=level===1?1:level===2?2:4;
    const bay=maxTierW/roomN;
    for(let i=0;i<roomN;i++){
     const x=u-maxTierW*.5+(i+.5)*bay;
     rearDoor(x,Math.min(.50,bay*.66),.97,'#5d7a7b');
     if(level>=2)rearPane(x,2.09,Math.min(.47,bay*.58),.43,'#5a9194');
     for(let k=0;k<3;k++){
      const yy=.22+k*.17,z=back-.24;
      block(k%2?'#c6ae88':'#b19772',x-bay*.22,yy,z,.26,.16,.24,'wood');
     }
    }
    for(const side of[-1,1]){
     const x=u+side*(maxTierW*.50+.055);
     xWall(side,x,v-.40,1.08,.49,.69,'#57918e');
     for(let i=0;i<level;i++){
      const zz=v+.04+i*.29;
      xWall(side,x,zz,1.97+(level===3?.32:0),.19,.31,'#6a9fa3');
     }
     // Side storefront sign, planter boxes and vertical neon wayfinding.
     const neon=side===1?'#efac7c':'#d0dfd4';
     block('#384f55',x+side*.12,1.61,v+.37,.13,.72,.34,'metal');
     for(let i=0;i<4;i++)
      block(neon,x+side*.19,1.35+i*.17,v+.38,.026,.09,.22,'glass',true);
     block('#bea58b',x+side*.17,.29,v-.22,.29,.32,.54,'wood');
     block('#6a9465',x+side*.18,.52,v-.22,.31,.14,.45,'stone');
    }
    // Small kiosk has a characteristic canopy; larger sizes carry multiple
    // independent shop signs and a recognizable upper-office parapet.
    for(let i=0;i<roomN;i++){
     const xx=u-maxTierW*.5+(i+.5)*bay;
     sign(level===1?'SHOP':level===2?(i%2?'CAFE':'SHOP'):(i%2?'MARKET':'STUDIO'),xx,top-.36,face+.16,
      Math.min(bay*.82,1.50),'#46696a',i%2?'#f6d4a4':'#f4efbf');
    }
    if(level===3){
     parapet(u,v,maxTierW*.90,mainD*.85,top+.29,'#e4dbcd');
     for(let i=0;i<4;i++){
      const xx=u-maxTierW*.36+i*maxTierW*.24;
      block('#99a8a8',xx,top+.40,v-.24,.28,.20,.35,'metal');
     }
    }
   }else if(family==='restaurant'){
    // RESTAURANT: kitchen exhaust and deliveries BEHIND, seating and pergola
    // along the right side, quiet garden windows on the opposite elevation.
    const principalWidth=level>=2?maxTierW*.56:maxTierW;
    const leftCenter=level>=2?u-maxTierW*.22:u;
    const kitchenX=leftCenter-principalWidth*.28;
    rearDoor(kitchenX,.56,1.01,'#77604e');
    rearPane(leftCenter+principalWidth*.21,1.11,.42,.53,'#739da0');
    for(let i=0;i<level+1;i++){
     const x=leftCenter-principalWidth*.33+i*principalWidth*.66/level;
     tinyVent(x,2.01,back-.14,.29,.23);
    }
    const chimneyX=leftCenter+principalWidth*.24;
    block('#a8aaa3',chimneyX,top+.25,v-.42,.37,.54,.43,'metal');
    block('#646c69',chimneyX,top+.59,v-.42,.48,.095,.51,'metal');
    for(let i=0;i<4;i++)
     block('#4e625e',chimneyX-.13+i*.088,top+.22,v-.17,.038,.35,.023,'metal');
    // Gas cylinders and produce boxes sit by the staff door at the rear.
    for(let i=0;i<3;i++){
     const x=leftCenter-principalWidth*.42+i*.25;
     pole(i===0?'#789d8b':'#858d83',x,.42,back-.29,.085,.51,'metal');
     pole('#d5d3b9',x,.75,back-.29,.039,.075,'metal');
    }
    for(const zz of[v-mainD*.33,v+.13,v+mainD*.33])
     xWall(-1,leftCenter-principalWidth/2-.06,zz,1.12,.37,.58,'#58808a');
    const rightX=u+maxTierW*.5;
    for(let i=0;i<level+1;i++){
     const zz=v-mainD*.37+(i+.5)*mainD*.73/(level+1);
     xWall(1,rightX,zz,1.09,mainD*.56/(level+1),.72,'#7da7aa');
    }
    // Side pergola and warm alfresco booths, scaled to the available width.
    const patioU=u+maxTierW*.29,patioZ=Math.min(t.frontageV-.87,face+.57);
    block('#bb997b',patioU,.26,patioZ,maxTierW*.38,.08,.58,'wood');
    for(const side of[-1,1]){
     pole('#927358',patioU+side*maxTierW*.15,1.05,patioZ,.034,1.59,'wood');
     block('#c39d79',patioU+side*maxTierW*.15,1.86,patioZ,.12,.08,.74,'wood');
    }
    for(let i=0;i<6;i++){
     const x=patioU-maxTierW*.14+i*maxTierW*.28/5;
     block('#bf9971',x,1.91,patioZ,.050,.07,.80,'wood');
     if(i%2===0)block('#ffe5b3',x,1.75,patioZ+.26,.12,.15,.12,'glass',true);
    }
    if(level===3){
     // Top restaurant is a two-storey dining destination with roof terrace,
     // not an enlarged tiny roadside café.
     block('#b17e63',leftCenter,top+.25,v,principalWidth*.76,.075,mainD*.58,'wood');
     parapet(leftCenter,v,principalWidth*.78,mainD*.61,top+.39,'#d3b597');
     // Rooftop dining furniture is installed at the actual roof level.
     for(const side of[-1,1]){
      const xx=leftCenter+side*principalWidth*.22;
      pole('#8b624c',xx,top+.49,v,.036,.35,'wood');
      pole('#d1aa81',xx,top+.70,v,.19,.045,'wood');
      for(const dx of[-.25,.25])block('#ae8e6d',xx+dx,top+.50,v,.22,.055,.20,'wood');
      block('#ffe0a7',xx,top+.77,v,.055,.06,.052,'glass',true);
     }
     block('#a27853',leftCenter,top+.72,v-.27,principalWidth*.63,.08,.14,'wood');
    }
   }else if(family==='mall'){
    // MALL: separated front shops and a central atrium; 4-sided facade detail
    // includes an exposed rear service court, delivery roller shutters,
    // side anchor signs and rooftop skylight structure.
    const sideW=maxTierW*.28,centerW=maxTierW*.43;
    for(const side of[-1,1]){
     const edgeX=u+side*(maxTierW*.36+sideW*.5+.04);
     for(const floor of [0,1,2].filter(f=>f<level+1)){
      const yy=.91+floor*.94;
      for(let j=0;j<3;j++)
       xWall(side,edgeX,v-mainD*.32+j*mainD*.32,yy,.36,.53,'#4b8692','#d3e4e0');
     }
     // Corner signage is mounted on the SIDE, legible from perpendicular roads.
     block('#416e7d',edgeX+side*.15,1.77,v+.19,.12,.94,.76,'metal');
     for(let j=0;j<5;j++)
      block('#d9e3de',edgeX+side*.23,1.43+j*.16,v+.18,.025,.095,.57,'glass',true);
     block('#d1c2ad',edgeX+side*.15,.38,v+.42,.40,.37,.40,'stone');
     planter(u+side*maxTierW*.49,baseV+availableDepth-.78,.18);
    }
    for(let i=0;i<(level===1?2:level===2?3:4);i++){
     const x=u-maxTierW*.43+(i+.5)*maxTierW*.86/(level===1?2:level===2?3:4);
     if(i%2===0){
      rearDoor(x,Math.min(.47,maxTierW*.50/(level+1)),1.01,'#476068');
      block('#c3c6ba',x,.18,back-.35,.58,.10,.34,'stone');
     }else{
      rearPane(x,1.12,.42,.48,'#527e89');
      block('#8d9895',x,.21,back-.26,.37,.24,.18,'metal');
     }
     if(level>=2)rearPane(x,2.14,.32,.42,'#518b92');
    }
    // Atrium glass roof, roof cooling units, perimeter handrails.
    const roofN=level===3?5:level===2?3:2;
    for(let i=0;i<roofN;i++){
     const x=u-centerW*.43+(i+.5)*centerW*.86/roofN;
     block('#9cd1d9',x,top+.40,v,.12,.08,mainD*.47,'glass');
     block('#e6f2f0',x,top+.46,v,.052,.033,mainD*.45,'metal');
    }
    for(let i=0;i<level+1;i++){
     const x=u+maxTierW*.15+i*.23;
     block('#9baeb2',x,top+.40,v-.22,.31,.30,.36,'metal');
     block('#4e6870',x,top+.59,v-.22,.32,.04,.37,'metal');
    }
    if(level===3){
     // Elevated cinema block only belongs to the flagship mall.
     block('#374d61',u,top+.80,v-.27,centerW*.62,.77,mainD*.35,'stone');
     block('#a18bd3',u,top+1.03,v+.05,centerW*.52,.23,.044,'glass',true);
     block('#dee5db',u,top+1.28,v-.27,centerW*.68,.07,mainD*.38,'stone');
    }
   }else if(family==='pub'){
    // Medium pub: real two-storey music bar, rear escape door and service
    // stair. Large club: dedicated stage tower, roof venue and light trusses.
    rearDoor(u-maxTierW*.25,.69,1.12,'#433d4d');
    rearPane(u+maxTierW*.19,2.04,.39,.54,'#715f90');
    const speaker=(x,yy,z)=>{
     block('#292c3c',x,yy,z,.37,.67,.28,'metal');
     for(const dy of[-.16,.16]){
      const p=point(x,z);
      batch.add(CYL_SMOOTH,'#4f5a6c',p.x-.5,yy+dy,p.y-.5,.115,.05,.115,Math.PI/2,turn,0,id,false,'metal');
      block('#b6a3d5',x,yy+dy,z+.16,.035,.13,.02,'glass',true);
     }
    };
    for(const side of[-1,1]){
     const sx=u+side*(maxTierW*.41);
     for(const zz of[v-mainD*.31,v+mainD*.22])
      xWall(side,sx,zz,1.52,.37,.60,'#67517e','#a08cac');
     block('#ae87d5',sx+side*.11,upper*.64,v,.087,upper*.41,.10,'glass',true);
     downPipe(sx+side*.11,v-mainD*.40,1.11,1.42);
     const vx=u+side*maxTierW*.23;
     speaker(vx,1.05,face+.18);
     lantern(vx,face+.60,'#efb3f5',.79);
     planter(vx,baseV+availableDepth-.74,.19);
    }
    const rearDeck=Math.max(back-.21,baseV+.24);
    for(const z of[back+.26,face-.24]){
     block('#7c5c75',u,.27,z,maxTierW*.49,.13,.23,'wood');
     for(let i=0;i<4;i++)block('#d99fdc',u-maxTierW*.18+i*maxTierW*.12,.39,z,.08,.06,.12,'glass',true);
    }
    // External backstage door is connected by a side stair and metal landing.
    for(let step=0;step<4;step++){
     const x=u-maxTierW*.40+(step+.5)*.21;
     block('#979296',x,.21+step*.13,v-mainD*.16,.22,.075,.48,'metal');
    }
    if(level===3){
     const stageW=maxTierW*.52;
     block('#34334c',u,top+.52,v+.16,stageW,.85,mainD*.41,'metal');
     block('#a55ad3',u,top+.80,v+mainD*.21,stageW*.87,.16,.070,'glass',true);
     for(const side of[-1,1]){
      pole('#7d7087',u+side*stageW*.47,top+1.17,v,.039,.86,'metal');
      block('#d29de5',u+side*stageW*.47,top+1.63,v,.14,.08,.15,'glass',true);
     }
     for(let i=0;i<8;i++)
      block(i%2?'#e4b8ff':'#9e80d2',u-stageW*.41+i*stageW*.82/7,top+.23,face+.14,.07,.12,.075,'glass',true);
     block('#b5a4c9',u,top+.31,v-.36,stageW*.78,.05,.18,'wood');
    }else{
     for(let i=0;i<7;i++)
      block('#f0b5d9',u-maxTierW*.32+i*maxTierW*.64/6,top+.19,face+.16,.06,.10,.06,'glass',true);
    }
   }else if(family==='hotel'){
    // HOTEL: this is NOT another office tower. Four elevations show paired
    // guest-room windows, service and fire access, balconies, downpipes and
    // distinct entrance/lobby, while resort tiers add rooftop leisure.
    const width=Math.min(W-1.62,level===1?2.7:level===2?3.65:6.5);
    const floors=level===1?2:level===2?3:6;
    const sideRooms=level===1?2:level===2?3:4;
    for(const side of[-1,1]){
     const xx=u+side*(width*.5+.05);
     for(let floor=0;floor<floors;floor++){
      const yy=.58+(upper-.54)*(floor+.48)/floors;
      for(let k=0;k<sideRooms;k++){
       const zz=v-mainD*.42+(k+.5)*mainD*.84/sideRooms;
       xWall(side,xx,zz,yy,mainD*.65/sideRooms,Math.max(.20,(upper-.4)/floors*.61),
        '#628c9c','#d6c2a2');
       if(level>=2&&floor>0){
        block('#dfc19f',xx+side*.20,yy-.30,zz,.43,.06,mainD*.63/sideRooms,'stone');
        block('#927b64',xx+side*.39,yy-.19,zz,.036,.23,mainD*.63/sideRooms,'wood');
       }
      }
     }
     // Downpipes are visible on both edges; rear stairwell only on left.
     downPipe(xx+side*.07,v-mainD*.43,upper*.5,upper*.95);
     for(let k=0;k<3;k++)
      block('#b7a28e',xx+side*.12,.26+k*.19,v+mainD*.40,.24,.05,.12,'stone');
    }
    for(let floor=0;floor<floors;floor++){
     const yy=.58+(upper-.54)*(floor+.48)/floors;
     for(let i=0;i<(level===3?6:level+1);i++){
      const count=level===3?6:level+1;
      const x=u-width*.43+(i+.5)*width*.86/count;
      rearPane(x,yy,Math.min(.41,width*.66/count),Math.max(.21,(upper-.4)/floors*.60),'#5a8790');
      if(level>=2){
       block('#d3b28c',x,yy-.29,back-.34,Math.min(.50,width*.76/count),.08,.42,'stone');
       block('#c1a282',x,yy-.16,back-.56,Math.min(.50,width*.76/count),.24,.038,'wood');
      }
     }
    }
    // A small guesthouse keeps terracotta roof and garden porch; large hotel
    // gets a separate raised pool terrace and glass top-floor pavilion.
    if(level===1){
     block('#bf9e79',u,.20,face+.37,width*.69,.07,.54,'stone');
     for(const side of[-1,1]){
      pole('#a78c6d',u+side*width*.32,1.18,face+.50,.034,1.62,'wood');
      lantern(u+side*width*.27,face+.39,'#ffe4bb',.85);
     }
    }else{
     block('#688d9a',u,upper*.49,face+.09,width*.72,.64,.074,'glass');
     for(const side of[-1,1]){
      planter(u+side*width*.48,face+.43,.25);
      block('#d3b38a',u+side*width*.32,top+.33,v-.32,.48,.09,.44,'stone');
     }
     if(level===3){
      for(let k=0;k<5;k++){
       const x=u-width*.36+k*width*.18;
       block('#f0ebdd',x,top+.70,v-.20,.14,.05,mainD*.26,'stone');
       pole('#7fafa9',x,top+.83,v-.20,.022,.16,'metal');
      }
      // Roof loungers and safety balustrade on both long sides.
      for(const side of[-1,1])
       block('#e0dfd3',u+side*width*.44,top+.83,v-.10,.09,.36,mainD*.67,'stone');
     }
    }
   }
   // Detail budget scales with building footprint; decorative features are
   // batched and use existing night emissive materials, not point lights.
   return;
  }

  // SMALL PUB — bespoke "LOCAL PUB" brick tavern, not the shared cuboid.
  // Footprint: 6x8, with 10-car parking in the rear 0..4 and the pub/patio
  // entirely inside the forward 4..7 area. Vehicle spines at u=.45/5.55
  // and the city-road gates stay free; this is visual-only geometry.
  if(b.key==='pub_small'){
   const wall='#b99379',brick='#956b58',pale='#dfc2a3',dark='#2f303c';
   const cx=2.43,cz=5.39,bw=2.67,bd=2.18,front=cz+bd/2;
   const y0=.22,roofY=3.04;
   // Compact elevated paved footprint with a right-hand beer garden.
   block('#cabfae',2.95,.115,5.42,4.02,.16,2.76,'stone');
   block('#e0d3ba',cx,.20,5.40,bw+.15,.07,bd+.13,'stone');
   block('#8b6557',cx,1.69,cz,bw,2.96,bd,'stone');
   block(wall,cx,1.67,front+.017,bw-.09,2.81,.035,'stone');
   // Brick quoins, sandstone pilasters and coursed old-town masonry.
   for(const edge of [cx-bw/2+.12,cx+bw/2-.12]){
    block(pale,edge,1.63,front+.05,.17,2.93,.11,'stone');
    for(let y=.38;y<2.90;y+=.31)
     block('#be9a79',edge,y,front+.118,.195,.045,.045,'stone');
   }
   for(let y=.40;y<2.93;y+=.23){
    block(y%2>.12?'#b18b74':'#c3a083',cx,y,front+.056,bw-.24,.026,.028,'stone');
    for(let i=0;i<5;i++){
     const x=cx-bw*.44+(i+.5)*bw*.88/5+(Math.floor(y*10)%2?.07:0);
     block('#bd9984',x,y+.103,front+.075,.023,.17,.021,'stone');
    }
   }
   // Rich pitched charcoal slate roof with a projecting front gable.
   gable('#2e3643',cx,cz,bw+.25,bd+.34,roofY,.69);
   for(let i=0;i<12;i++){
    const x=cx-bw*.50+(i+.5)*bw/12;
    block(i%2?'#526072':'#3d4757',x,roofY+.12,front+.20,.045,.08,.24,'stone');
    block('#aa8b72',x,roofY-.08,front+.16,.029,.10,.037,'stone');
   }
   block('#ddc4a7',cx,roofY-.015,front+.17,bw+.38,.11,.16,'stone');
   // Chimney and rooftop air conditioning provide a believable silhouette.
   block('#aa8875',cx+bw*.33,3.58,cz-.53,.34,.93,.36,'stone');
   block('#393b43',cx+bw*.33,4.10,cz-.53,.45,.11,.47,'stone');
   block('#53616a',cx-bw*.27,3.48,cz-.44,.49,.39,.45,'metal');
   block('#a5adb0',cx-bw*.27,3.71,cz-.44,.45,.06,.41,'metal');
   for(const x of[cx-.39,cx+.40])
    block('#e9bb87',x,3.06,front+.205,.36,.07,.09,'glass',true);
   // Separate arched-looking upper windows with warm interiors.
   for(const x of [cx-.99,cx+.99]){
    for(const y of [1.07,2.21]){
     block('#d8c3a9',x,y,front+.095,.55,.75,.085,'stone');
     block('#395563',x,y,front+.148,.43,.61,.059,'glass');
     block('#f9ce8b',x,y-.08,front+.181,.32,.39,.018,'glass',true);
     block('#ecd2b0',x,y+.37,front+.15,.60,.10,.13,'stone');
     block('#a47b56',x,y-.41,front+.18,.65,.09,.20,'wood');
     block('#668857',x,y-.35,front+.27,.52,.11,.12,'stone');
     for(const off of [-.18,.18])
      block('#d6aa83',x+off,y-.31,front+.33,.065,.06,.09,'stone');
     block('#e3dbbf',x,y,front+.20,.023,.58,.026,'metal');
    }
   }
   // Small high-set stained-glass windows on the visible side elevation.
   for(const z of [cz-.53,cz+.31])for(const x of [cx-bw/2-.045,cx+bw/2+.045]){
    block('#d6c1a1',x,1.73,z,.09,.67,.40,'stone');
    block('#476476',x+(x>cx?.057:-.057),1.73,z,.025,.54,.29,'glass');
    block('#eec994',x+(x>cx?.078:-.078),1.61,z,.014,.23,.19,'glass',true);
   }
   // Front door, framed double-leaf timber entrance and purple awning.
   block('#e1cbb0',cx,.93,front+.12,.92,1.43,.14,'stone');
   block('#302e34',cx,.89,front+.206,.75,1.26,.06,'wood');
   for(const x of [cx-.17,cx+.17]){
    block('#6d4b3f',x,.87,front+.253,.30,1.13,.037,'wood');
    block('#6b8f95',x,1.05,front+.280,.21,.50,.016,'glass');
    block('#ffe5a9',x,1.04,front+.290,.12,.30,.010,'glass',true);
   }
   for(const x of [cx-.075,cx+.075])block('#d5af67',x,.69,front+.293,.023,.18,.026,'metal');
   block('#522c66',cx,1.69,front+.39,1.07,.15,.68,'wood');
   block('#7b428f',cx,1.62,front+.70,1.09,.10,.16,'stone');
   for(let i=0;i<9;i++)
    block(i%2?'#a46b9e':'#713d80',cx-.48+i*.12,1.62,front+.72,.105,.028,.08,'wood');
   block('#a07859',cx,.26,front+.45,1.23,.12,.62,'stone');
   block('#e7d0a8',cx,.18,front+.79,1.13,.075,.20,'stone');
   for(const x of [cx-.56,cx+.56]){
    block('#463b3c',x,1.53,front+.18,.11,.45,.11,'metal');
    block('#ffd09a',x,1.53,front+.26,.085,.23,.12,'glass',true);
    block('#c19b78',x,1.78,front+.22,.14,.08,.12,'metal');
   }
   // True legible local 3D sign, built from in-world batched pixel glyphs.
   const glyph={
    L:['100','100','100','100','111'],
    O:['111','101','101','101','111'],
    C:['111','100','100','100','111'],
    A:['010','101','111','101','101'],
    P:['110','101','110','100','100'],
    U:['101','101','101','101','111'],
    B:['110','101','110','101','110']
   };
   const signText=(word,cy,cell)=>{
    const span=word.length*4-1,start=cx-span*cell/2;
    for(let k=0;k<word.length;k++)for(let row=0;row<5;row++)
     for(let col=0;col<3;col++)if(glyph[word[k]][row][col]==='1'){
      const x=start+(k*4+col)*cell,yy=cy+(2-row)*cell;
      block('#d9ae75',x,yy,front+.237,cell*.83,cell*.83,.019,'building-sign-essential');
      block('#ffe0a0',x,yy,front+.251,cell*.60,cell*.60,.013,'glass',true);
     }
   };
   block('#29323c',cx,2.51,front+.177,1.89,.86,.13,'metal');
   block('#b48d5b',cx,2.51,front+.243,1.94,.027,.024,'metal');
   for(const y of[2.096,2.932])
    block('#c4a06a',cx,y,front+.242,1.90,.034,.027,'metal');
   for(const x of[cx-.96,cx+.96])
    block('#c4a06a',x,2.51,front+.242,.034,.86,.027,'metal');
   signText('LOCAL',2.71,.082);
   signText('PUB',2.28,.108);
   // A gold crown/crest centred above the sign.
   for(let i=-2;i<=2;i++)
    block('#f0c787',cx+i*.070,3.0+(.07*(i%2===0?1:0)),front+.256,.052,.093,.023,'metal');
   // Round projected beer-mug sign with a hanger above the side terrace.
   const signX=3.93,signZ=6.31;
   block('#a57e59',3.80,2.20,signZ,.27,.055,.13,'metal');
   block('#5b4851',signX,2.01,signZ,.085,.39,.08,'metal');
   const pp=point(signX,signZ);
   batch.add(CYL_SMOOTH,'#322e3b',pp.x-.5,1.80,pp.y-.5,.275,.095,.275,Math.PI/2,turn,0,id,false,'metal');
   block('#f3d8a2',signX,1.79,signZ+.070,.19,.22,.026,'metal');
   block('#e9be81',signX+.114,1.80,signZ+.079,.055,.12,.032,'glass',true);
   for(const x of[signX-.05,signX,signX+.05])
    block('#fff3cd',x,1.67,signZ+.083,.025,.035,.022,'glass',true);
   // Paved side beer garden: timber pergola, cafe tables and warm lamps.
   const pu=4.44,pv=5.43,pw=.90,pd=2.18;
   block('#bb9470',pu,.23,pv,pw,.09,pd,'wood');
   for(let i=0;i<10;i++)
    block(i%2?'#caa77e':'#ae835f',pu,.286,pv-pd/2+(i+.5)*pd/10,pw-.05,.014,pd/10-.025,'wood');
   const corners=[[pu-.39,pv-.95],[pu+.39,pv-.95],[pu-.39,pv+.95],[pu+.39,pv+.95]];
   for(const [x,z] of corners){
    pole('#705449',x,.88,z,.034,1.26,'wood');
    block('#edc691',x,1.51,z,.13,.065,.12,'glass',true);
   }
   for(const z of[pv-.98,pv+.98])
    block('#745746',pu,1.55,z,pw+.05,.09,.07,'wood');
   for(const x of[pu-.40,pu+.40])
    block('#745746',x,1.55,pv,.07,.09,pd+.04,'wood');
   for(let i=0;i<7;i++){
    const z=pv-.83+i*.27;
    block('#ffe4b1',pu,1.44,z,.071,.055,.071,'glass',true);
   }
   for(const z of[pv-.47,pv+.42]){
    pole('#735343',pu,.39,z,.038,.38,'wood');
    pole('#d7b688',pu,.60,z,.23,.045,'wood');
    for(const side of[-1,1]){
     const x=pu+side*.29;
     block('#76523d',x,.41,z,.26,.055,.19,'wood');
     for(const dx of[-.09,.09])block('#584c43',x+dx,.25,z,.026,.30,.025,'metal');
    }
    pole('#fff0bc',pu,.66,z,.041,.08,'glass',true);
   }
   // Flower tubs and hedge borders, low enough not to obstruct the side drive.
   for(const x of[1.02,4.96]){
    block('#a18d76',x,.25,6.53,.24,.25,.26,'stone');
    block('#548255',x,.49,6.53,.28,.28,.28,'stone');
    block('#e0aabb',x,.65,6.53,.12,.07,.11,'stone');
   }
   for(const z of[4.25,4.73,5.21,5.69,6.17]){
    block('#8aa46f',4.96,.23,z,.14,.29,.34,'stone');
    block('#537751',4.96,.44,z,.15,.15,.30,'stone');
   }
   // Edged lantern-lit path to the door, kept clear of the one-way connector.
   block('#d0bfa9',cx,.15,6.88,.79,.042,.42,'stone');
   for(const x of[cx-.49,cx+.49]){
    block('#9c8a7c',x,.24,6.81,.19,.26,.18,'stone');
    block('#f6d9a4',x,.41,6.81,.13,.085,.13,'glass',true);
   }
   // Four complete elevations for the hand-built small pub.
   // Rear service door is away from the front party terrace; both sides have
   // brick details, asymmetric windows and working-looking fixtures.
   const rearWall=cz-bd/2;
   for(let row=0;row<11;row++){
    const yy=.36+row*.232;
    block(row%2?'#8f685c':'#ab836b',cx,yy,rearWall-.039,bw-.22,.035,.034,'stone');
    for(let j=0;j<6;j++){
     const xx=cx-bw*.42+(j+.5)*bw*.84/6+(row%2?.06:0);
     block('#c6a38b',xx,yy+.113,rearWall-.045,.026,.16,.026,'stone');
    }
   }
   const kitchenX=cx-bw*.22;
   block('#d5c3a8',kitchenX,.86,rearWall-.08,.62,1.19,.10,'stone');
   block('#715247',kitchenX,.83,rearWall-.14,.50,1.05,.053,'wood');
   block('#e5c08a',kitchenX+.16,.81,rearWall-.184,.033,.095,.025,'metal');
   block('#b8b0a0',kitchenX,.17,rearWall-.28,.72,.072,.31,'stone');
   // An upstairs rear window with glowing amber light.
   for(const xx of[cx+.35,cx+.89]){
    block('#bda88b',xx,2.17,rearWall-.094,.39,.56,.083,'stone');
    block('#556879',xx,2.17,rearWall-.150,.30,.45,.048,'glass');
    block('#f9d9a4',xx,2.08,rearWall-.185,.20,.24,.014,'glass',true);
    block('#e4cab0',xx,1.85,rearWall-.21,.46,.08,.14,'stone');
   }
   const sideLeft=cx-bw/2,sideRight=cx+bw/2;
   for(const side of[-1,1]){
    const sx=side<0?sideLeft:sideRight;
    for(let k=0;k<2;k++){
     const zz=cz-.47+k*.75;
     block('#d6bea2',sx+side*.058,1.24,zz,.11,.72,.41,'stone');
     block('#456378',sx+side*.109,1.24,zz,.055,.61,.30,'glass');
     block('#eec48e',sx+side*.145,1.13,zz,.017,.27,.23,'glass',true);
     for(const y of[.92,1.54])
      block('#d2b89b',sx+side*.149,y,zz,.021,.044,.46,'stone');
    }
    block('#bda083',sx+side*.083,2.53,cz,.12,.11,bd*.83,'stone');
    for(let k=0;k<4;k++){
     const zz=cz-bd*.32+k*bd*.21;
     block('#896f5f',sx+side*.11,2.64,zz,.12,.17,.038,'wood');
    }
    block('#9f866a',sx+side*.12,.34,cz-.77,.23,.19,.28,'stone');
    block('#628060',sx+side*.13,.50,cz-.77,.26,.15,.23,'stone');
   }
   // Side A has a lit projecting room sign; side B has an outdoor lantern.
   block('#775249',sideLeft-.17,2.31,cz+.49,.27,.052,.11,'metal');
   block('#f2c995',sideLeft-.29,2.10,cz+.49,.044,.25,.23,'glass',true);
   block('#4a4e56',sideRight+.14,1.83,cz-.45,.16,.39,.13,'metal');
   block('#ffdfb3',sideRight+.21,1.82,cz-.45,.092,.25,.075,'glass',true);
   // Slated shingles on the visible side slopes. These are short rows rather
   // than a blank roof prism, without adding dynamic lights to the scene.
   for(const side of[-1,1])for(let i=0;i<7;i++){
    const sx=cx+side*(.18+i*.15);
    for(let j=0;j<7;j++){
     const zz=cz-bd*.37+j*bd*.125;
     block((i+j)%2?'#3f4959':'#525b69',sx,roofY+.31-i*.035,zz,.125,.025,.18,'stone');
    }
   }
   // Rear terrace planting sits outside parking paint and away from the gate.
   for(const x of[cx-.93,cx+.98]){
    block('#b09a83',x,.21,rearWall-.16,.27,.25,.19,'wood');
    block('#67845c',x,.42,rearWall-.16,.24,.19,.20,'stone');
   }
   return;
  }

  // Dedicated architecture pod; parking logic and markings are independent.
  // All walls remain ahead of the parking courts and between the side drives.
  if(t.plannedParking){
   const level=t.modelTier||1,u=t.plotWidth*.5;
   // Model follows the actual 50% front parcel, not the size label.
   const zoneStart=t.parkingZoneDepth,zoneDepth=t.buildingZoneDepth;
   const d=zoneDepth>=6?4.25:1.96,v=zoneStart+.22+d/2;
   const w=Math.min(t.plotWidth-2.95,level===1?4.45:level===2?6.15:7.45);
   const colors={
    home:['#e6d9c8','#e9e5dc','#ede9e2'],office:['#c8dbe0','#c4d8e0','#d5e5e6'],
    factory:['#d2d6cf','#c8d0c8','#bec9c9'],shop:['#e8cdaa','#d9ddd0','#d6e3de'],
    restaurant:['#f0d4b6','#e0c6ae','#e9cfbc'],mall:['#d9e7db','#d1e2df','#d9e8e8'],
    park:['#8fb88a','#8abb89','#81ab81'],pub:['#5c536c','#4c536b','#3f4158']
   };
   const trim={home:'#987b65',office:'#56899b',factory:'#718e8d',shop:'#c29a67',
    restaurant:'#b78d68',mall:'#4e979a',park:'#dfd6b5',pub:'#b987d4'}[kind];
   const h=kind==='office'?2.5+level*.85:kind==='factory'?1.5+level*.42:
    kind==='home'?1.5+level*.57:kind==='mall'?2.1+level*.53:1.6+level*.47;
   const front=v+d/2;
   // Fill the entire useful building parcel with landscaped ground up to the
   // real frontage road; never leave the former white apron behind the bays.
   const gardenEnd=t.frontageV-.46,gardenDepth=Math.max(.1,gardenEnd-zoneStart);
   block('#8fa88b',u,.048,zoneStart+gardenDepth/2,t.plotWidth-1.74,.045,gardenDepth,'stone');
   block('#c6cebf',u,.11,v,t.plotWidth-2.3,.14,d+.40,'stone');
   block('#e7e4d9',u,.21,v+.08,w+.40,.07,d+.16,'stone');
   if(kind==='park'){
    block('#7fb18b',u,.24,v,t.plotWidth-2.55,.08,3.2);
    block('#e4d6bd',u,.30,v,t.plotWidth-2.70,.04,.29,'stone');
    block('#e4d6bd',u,.30,v,.3,.04,3.12,'stone');
    pole('#dedcce',u,.47,v,.54,.37,'stone');
    pole('#75acc2',u,.70,v,.42,.06,'water');
    for(const side of[-1,1]){
     const x=u+side*w*.34;
     block('#bda47f',x,.75,v,1.12,.15,.97,'wood');
     block('#e2e8d4',x,1.22,v,1.28,.12,1.12,'stone');
     planted(x,v-1,.34+level*.05);planted(x,v+1,.30+level*.05);
     lantern(x,v+.66);
    }
    return;
   }
   block(colors[kind][level-1],u,.24+h/2,v,w,h,d,'stone');
   if(kind==='home'){
    block('#f1e8db',u-w*.30,.26+h*.46,v-.15,w*.31,h*.85,d*.82,'stone');
    block('#75a6b5',u+w*.18,.65+h*.35,front+.07,w*.39,h*.45,.06,'glass');
    block('#ffe5b2',u+w*.18,.69+h*.34,front+.11,w*.26,h*.23,.018,'glass',true);
    block(trim,u,h+.37,v,w+.25,.16,d+.26,'wood');
    if(level>1)block('#d6dace',u,h*.73,front+.27,w*.75,.11,.45,'stone');
   }else if(kind==='factory'){
    block('#70858a',u,h+.30,v,w+.27,.15,d+.19,'metal');
    for(let i=0;i<3;i++){
     const x=u+(i-1)*w*.3;
     block('#b4d7d9',x,h+.42,v,.35,.07,d*.78,'glass');
     block('#879a9e',x,.79,front+.09,w*.22,1.06,.09,'metal');
    }
    block('#a2b5b5',u+w*.32,h+.56,v-.42,.4,.5,.4,'metal');
   }else{
    const count=kind==='mall'?level*4+3:kind==='shop'?level*3+2:level*2+4;
    const floors=kind==='office'?level+2:kind==='mall'?level+1:level>1?2:1;
    for(let row=0;row<floors;row++)for(let i=0;i<count;i++){
     const x=u-w*.47+(i+.5)*w*.94/count;
     const y=.62+(h-.35)*(row+.5)/floors;
     block(kind==='pub'?'#7661a5':'#7baaba',x,y,front+.062,w*.76/count,
      Math.min(.52,(h-.34)/floors*.68),.058,'glass');
     if(i%3===0)block(kind==='pub'?'#e2a4fb':'#ffe2b8',x,y-.05,front+.096,w*.56/count,.15,.016,'glass',true);
    }
    block(kind==='pub'?'#313249':'#e8e7db',u,h+.34,v,w+.27,.18,d+.2,'stone');
    if(kind==='mall'){
     block('#6fa7ad',u,h+.49,v,w*.63,.22,d*.42,'glass');
     block('#e7e9e4',u,h+.64,v,w*.69,.06,d*.47,'stone');
    }
    if(kind==='shop'||kind==='restaurant'){
     const bays=level===3?5:level===2?3:2;
     for(let i=0;i<bays;i++){
      const x=u-w*.43+(i+.5)*w*.86/bays;
      block(kind==='restaurant'?'#b98762':'#d3aa6c',x,1.35,front+.24,w*.80/bays,.13,.54,'wood');
      block('#d0ecdf',x,.79,front+.084,w*.67/bays,.84,.08,'glass');
     }
    }
    if(kind==='pub'){
     for(const x of [u-w*.46,u+w*.46])block('#bf83d4',x,h*.57,front+.16,.075,h*.74,.09,'glass',true);
     block('#d59eee',u,h+.43,front+.24,w*.54,.09,.16,'glass',true);
    }
    if(kind==='office')for(const x of [u-w*.35,u+w*.35])
     block('#e8f0eb',x,h*.52,front+.077,.05,h*.73,.07,'metal');
   }
   // Visible main entrance, covered drop-off and landscape lighting.
   block('#c5dfdf',u,.86,front+.17,1.19,1.19,.10,'glass');
   block('#ffe0b3',u,.89,front+.23,.82,.67,.024,'glass',true);
   block(trim,u,1.58,front+.29,2.10,.15,.64,'stone');
   block('#d6cbbc',u,.19,front+.57,2.0,.09,.56,'stone');
   for(const side of [-1,1]){
    const x=u+side*(w*.5+.22);
    planted(x,v+.70,.29+level*.06);
    lantern(x,v+1.12,kind==='pub'?'#ecc4fa':'#ffe2b7',.79);
   }
   return;
  }

  const wall=isHotel?['#d1e8eb','#cee2e8','#d6e9ec'][tier-1]:{
   home:['#e9dbc9','#e7dfd3','#eae6df'],shop:['#e0bd90','#d7c9b4','#d9e2db'],
   restaurant:['#ddb194','#dcc0a5','#e8ceb7'],mall:['#e6e3d8','#dae4de','#d9e3e5'],
   office:['#cbd5d0','#c2d8da','#d3e0dd'],factory:['#c7c4b5','#bdcbc5','#cbd2ce'],
   park:['#8dab82','#78a982','#7eac80'],pub:['#65586e','#4b5268','#3a3f55']
  }[kind][tier-1];
  const accent=isHotel?'#477f9e':{
   home:['#a36f53','#836b58','#6b7d83'],shop:['#b77d50','#728f8b','#4c7e80'],
   restaurant:['#aa7150','#936c53','#9b7758'],mall:['#6a9a99','#548f92','#3c7f8d'],
   office:['#6a959d','#527e8c','#437788'],factory:['#7e918d','#788e8f','#607985'],
   park:['#699b79','#678d7a','#587f6c'],pub:['#a579b6','#9d70b3','#c07bd2']
  }[kind][tier-1];
  const roof=kind==='pub'?'#293044':kind==='home'?'#786f64':kind==='factory'?'#758991':'#7a9196';
  const span=Math.min(W-1.95,kind==='home'?s*(.94+tier*.45):W-2.36);
  const cx=W*.5,cz=s*.39,depth=s*.62,front=cz+depth*.5,H=
   kind==='office'?1.55+tier*1.17:kind==='home'?1.03+tier*.56:
   kind==='mall'?1.15+tier*.54:kind==='pub'?1.13+tier*.56:
   kind==='factory'?1.23+tier*.33:1.10+tier*.39;
  const mainW=kind==='home'?span*.86:kind==='office'?span*.74:span*.85;
  // Shared foundations/gardens belong only to classic building models.
  // The grand villa has a dedicated plot plan; drawing these underneath it
  // used to put lawn, masonry and trees THROUGH the four parking rows.
  if(b.key!=='home_grand'){
   block('#bdc8bb',cx,.042,s*.50,Math.min(W-.1,span+.36),.09,s-.16,'stone');
   block('#e6dccb',cx,.105,s*.91,Math.max(1.03,mainW*.66),.028,.27,'stone');
   block('#8ca580',cx,.14,s*.11,Math.min(W-.45,mainW+.5),.13,.27);
   const gardens=Math.max(2,Math.min(9,Math.floor(W/7)));
   for(let i=0;i<gardens;i++){
    const u=cx-span*.48+span*.96*(i+.5)/gardens;
    if(Math.abs(u-cx)<.9)continue;
    block('#73965f',u,.18,s*.88,.47,.17,.23);
    if(i%2===0)planted(u,s*.81,.28+tier*.10);
   }
  }
  if(kind==='park'){
   // Landscape architecture: three hardscape axes, fountain and pavilions.
   block('#7bb688',cx,.17,s*.44,span,.10,s*.66);
   block('#edddc4',cx,.23,s*.48,span*.95,.032,.28,'stone');
   block('#e4d9c3',cx,.23,s*.48,.32,.032,s*.72,'stone');
   const plants=Math.max(3,Math.min(30,Math.ceil(span/1.30)));
   for(let i=0;i<plants;i++){
    const u=cx-span*.46+span*.92*(i+.5)/plants;
    for(const side of [-1,1]){
     if(i%4===0)planted(u,s*.45+side*s*.22,.34+tier*.12);
     else block(i%3?'#d6ab87':'#b49ebc',u,.24,s*.45+side*s*.22,.46,.12,.29);
    }
   }
   pole('#e6dcc2',cx,.31,s*.49,.57,.26,'stone');
   pole('#5cacc2',cx,.46,s*.49,.47,.045,'water');
   pole('#e6ded3',cx,.62,s*.49,.09,.37,'stone');
   pole('#d1ece9',cx,.81,s*.49,.04,.09,'water');
   for(const side of [-1,1]){
    const x=cx+side*span*.28;
    block('#ac8a63',x,1.05,s*.45,1.05,.11,.86,'wood');
    for(const z of [-1,1])pole('#e3d2ba',x,.61,s*.45+z*.36,.047,1.01,'stone');
    block('#86a67f',x,1.17,s*.45,1.12,.095,.94);
    if(tier>1)lantern(x,s*.65,'#ffe2ba',.94);
   }
   return;
  }

  if(b.key==='home_grand'){
   // Street-front villa with a fully landscaped forecourt. Keep all visual
   // elements inside the plot and clear of the left entry / right exit lanes.
   const u=W*.5,v=9.42,scale=.87;
   const disc=(color,yy,r,hh,finish='stone',glow=false)=>{
    const p=point(u,v);
    batch.add(CYL_SMOOTH,color,p.x-.5,yy,p.y-.5,r*scale,hh,r*scale,0,0,0,id,glow,finish);
   };
   // Replace the blank white apron with a podium terrace and side courts.
   block('#d7d2c7',u,.06,v+.18,8.85,.10,4.95,'stone');
   block('#e8e1d5',u,.11,v+.38,7.95,.04,4.05,'stone');
   block('#d0cabd',u,.03,v-1.20,6.10,.07,1.10,'stone');
   // Left reflecting pool court.
   block('#dde3dd',u-3.24,.10,v+.06,1.88,.10,2.16,'stone');
   block('#65a8b9',u-3.24,.17,v+.06,1.52,.04,1.80,'water');
   block('#cce6ea',u-3.24,.19,v+.06,1.18,.010,1.46,'water');
   // Right family court with small playground.
   block('#ddd7c9',u+3.18,.10,v+.12,1.98,.10,2.26,'stone');
   block('#7c9f72',u+3.18,.15,v+.12,1.62,.03,1.90,'stone');
   // Rear pocket gardens and low hedges.
   for(const [x,z,w,d] of [[u-1.88,v-1.28,1.34,.52],[u+1.88,v-1.28,1.34,.52],[u,v-1.62,2.22,.44]]){
    block('#6f9770',x,.18,z,w,.09,d,'stone');
    block('#89ae7f',x,.24,z,w-.12,.06,d-.10,'stone');
   }
   for(const [x,z,s] of [[u-4.18,v-1.34,.62],[u-3.76,v+1.48,.54],[u+4.02,v-1.22,.62],[u+3.68,v+1.52,.54],[u-2.46,v-2.08,.46],[u+2.52,v-2.08,.46]])planted(x,z,s);
   // Main circular building.
   disc('#c9c4b8',.12,2.79,.17,'stone');
   disc('#ede5d7',.35,2.65,.30,'stone');
   disc('#eee7de',1.75,2.51,2.67,'stone');
   for(const [y,h] of [[.96,.72],[1.90,.75],[2.82,.57]]){
    disc('#6e9eaa',y,2.555,h,'glass');
    disc('#ffd7a1',y+.03,2.34,h*.19,'glass',true);
    disc('#bfd7db',y+h*.30,2.563,.068,'glass');
   }
   // Continuous curved balconies and cream horizontal floor rings.
   for(const y of [.57,1.46,2.39,3.23]){
    disc('#e8e2d7',y,2.69,.09,'stone');
    disc('#af9d86',y+.07,2.625,.032,'metal');
   }
   for(let i=0;i<24;i++){
    const a=2*Math.PI*i/24,x=u+2.54*scale*Math.sin(a),z=v+2.54*scale*Math.cos(a);
    const p=point(x,z);
    batch.add(CYL,'#e2dfd5',p.x-.5,1.82,p.y-.5,.044,2.57,.044,0,0,0,id,false,'stone');
   }
   // Tiered domed skylight with warm daytime stone and discreet trim.
   disc('#e9e4dc',3.38,2.82,.20,'stone');
   disc('#6f8288',3.49,2.52,.075,'metal');
   disc('#f2eae0',3.60,2.31,.18,'stone');
   disc('#95c0c9',3.79,1.05,.32,'glass');
   disc('#fff0c3',3.80,.78,.12,'glass',true);
   disc('#eae6dc',4.00,1.13,.09,'stone');
   // Public arrival entrance faces the road (positive local v).
   block('#537e8e',u,.80,v+2.53*scale,1.26,1.18,.055,'glass');
   block('#ffe2b0',u,.81,v+2.58*scale,.94,.72,.018,'glass',true);
   block('#f3e9d9',u,1.52,v+2.60*scale,1.65,.11,.29,'stone');
   block('#bea386',u,1.60,v+2.60*scale,1.62,.048,.30,'metal');
   block('#e7dfd3',u,.11,v+2.76*scale,1.33,.055,.19,'stone');
   block('#d8d0c3',u,.12,v+2.14,2.02,.07,.74,'stone');
   block('#e8dfd2',u,.18,v+2.33,1.62,.05,.52,'stone');
   // Shorter lamps are pulled inward so they never block the entry lane.
   for(const x of [u-.92,u+.92]){
    lantern(x,v+1.96,'#ffe2b4',.68);
    block('#dacdb9',x,.17,v+2.10,.34,.12,.24,'stone');
    block('#6f9a75',x,.27,v+2.10,.28,.09,.18,'stone');
   }
   // Wall lights beside the front door.
   for(const x of [u-.56,u+.56])block('#ffd9a6',x,1.04,v+2.53*scale,.09,.18,.05,'glass',true);
   // Gate island sign: low, illuminated, and clear of both drive lanes.
   const gateIslandZ=12.34;
   block('#d8cfbf',u,.12,gateIslandZ,2.48,.12,.60,'stone');
   block('#efe6d8',u,.18,gateIslandZ,2.24,.05,.42,'stone');
   block('#6f8c77',u,.24,gateIslandZ,1.88,.10,.24,'stone');
   block('#c69b72',u,.28,gateIslandZ,1.18,.06,.07,'wood');
   block('#314754',u,.60,gateIslandZ-.02,1.18,.40,.14,'metal');
   block('#e8f2f0',u,.62,gateIslandZ+.055,.94,.18,.026,'glass',true);
   block('#fff1c8',u,.62,gateIslandZ+.073,.72,.09,.01,'glass',true);
   for(const x of [u-.42,u+.42]){
    block('#c8bea9',x,.12,gateIslandZ+.15,.20,.08,.20,'stone');
    block('#ffdba8',x,.21,gateIslandZ+.15,.11,.05,.11,'glass',true);
   }
   // Small play set and loungers add life to both side courts.
   pole('#c7b08a',u+3.56,.48,v+.06,.045,.72,'wood');
   pole('#c7b08a',u+2.92,.48,v+.06,.045,.72,'wood');
   block('#b49267',u+3.24,.84,v+.06,.74,.05,.06,'wood');
   block('#86a6c4',u+3.03,.42,v+.36,.24,.06,.58,'metal');
   block('#d9b764',u+3.22,.27,v-.18,.52,.05,.18,'wood');
   block('#d7d7d0',u-3.36,.26,v-.58,.56,.06,.24,'stone');
   block('#d7d7d0',u-2.96,.26,v-.34,.56,.06,.24,'stone');
   return;
  }

  if(b.key==='home_dual'){
   // Purpose-built compact 60-unit residence. Three flat-roof wings live
   // entirely above the parking band, without extending over the driveway.
   block('#d4d5cc',W*.5,.115,2.85,W-1.55,.14,4.2,'stone');
   for(let wing=0;wing<3;wing++){
    const u=3.55+wing*6.18,z=2.47,w=4.85,d=3.54;
    block('#d9d8d0',u,1.47,z,w,2.47,d,'stone');
    block('#e6e6dc',u,2.78,z,w+.18,.14,d+.2,'stone');
    block('#576f77',u,2.88,z,w+.02,.07,d+.04,'metal');
    block('#7fabae',u,1.55,4.28,w*.83,1.25,.065,'glass');
    for(let col=0;col<4;col++){
     const x=u-w*.38+col*w*.25;
     for(const level of [.88,1.98]){
      block('#b2d2d5',x,level,4.33,.60,.43,.036,'glass');
      block('#e6e7dc',x,level-.29,4.40,.70,.053,.065,'stone');
     }
    }
    block('#c1af92',u,2.26,4.46,w*.88,.10,.15,'wood');
    block('#d6d8cb',u,2.40,4.51,w*.85,.06,.06,'stone');
    for(const side of [-1,1])block('#69797a',u+side*w*.45,2.44,4.48,.055,.19,.06,'metal');
   }
   // Mark the sole internal street and two separate exits with lighting.
   for(const x of [1,6,11,16]){
    // Keep the light fixtures on the building edge, away from the upper bay.
    pole('#778482',x,.52,4.72,.028,.98,'metal');
    block('#f1e2b4',x,1.05,4.72,.20,.07,.20,'glass',true);
   }
   return;
  }
  if(tier>=2){
   // Designed compounds: a recognisable anchor building and outdoor rooms.
   // Architecture stays in the original building strip above the parking lot.
   const L=1.22,R=W-1.22,A=R-L,mid=W/2,ground=.21;
   const brick='#965e48',cream='#e9e1d2',oak='#a77d54',charcoal='#303c40',glass='#507d89';
   const slab=(u,v,w,d,y=.22,c='#d4c6af')=>block(c,u,y,v,w,.07,d,'stone');
   const solid=(u,v,w,d,h,c=cream,y=ground)=>block(c,u,y+h/2,v,w,h,d,'stone');
   const roofCap=(u,v,w,d,y,c='#d8d4c6')=>{
    block(c,u,y,v,w+.12,.12,d+.12,'stone');
    block('#717c75',u,y+.075,v,w-.12,.035,d-.12,'metal');
    for(const q of [-1,1])block(c,u+q*(w/2-.045),y+.18,v,.09,.20,d,'stone');
    block(c,u,y+.18,v-d/2+.045,w,.20,.09,'stone');
   };
   const plant=(u,v,w=.55)=>{
    block('#d5ccba',u,.32,v,w,.24,.38,'stone');
    block('#5d815c',u,.49,v,w*.88,.18,.31);
   };
   const steps=(u,v,w)=>{
    for(let j=0;j<3;j++)block('#d6cdbb',u,.10+j*.045,v-j*.10,w-j*.06,.08,.18,'stone');
   };
   const chair=(u,v,back=1)=>{
    block(oak,u,.39,v,.23,.065,.23,'wood');
    for(const dx of [-.085,.085])block(charcoal,u+dx,.25,v,.025,.25,.19,'metal');
    block(oak,u,.55,v+back*.105,.23,.28,.035,'wood');
   };
   const dining=(u,v,umbrella=false)=>{
    pole('#4e5e59',u,.44,v,.035,.42,'metal');
    pole('#d8ba8b',u,.68,v,.27,.065,'wood');
    chair(u,v-.39,-1);chair(u,v+.39,1);
    if(umbrella){
     pole('#8b765c',u,1.05,v,.019,1.35,'metal');
     const p=point(u,v);batch.add(CONE,kind==='pub'?'#b4866b':'#e3d3ad',p.x-.5,1.75,p.y-.5,.62,.22,.62,0,turn,0,id,false,'stone');
     pole('#b29e78',u,1.90,v,.034,.09,'metal');
    }
   };
   const sofa=(u,v,w=1.05)=>{
    block('#bca48b',u,.40,v,w,.25,.38,'stone');
    block('#d7c9ac',u,.64,v-.16,w,.30,.09,'stone');
    for(const q of [-1,1])block('#a68970',u+q*w*.47,.53,v,.10,.35,.43,'wood');
    slab(u,v+.52,w*.60,.27,.43,oak);
   };
   const pergola=(u,v,w,d,y=1.8)=>{
    for(const q of [-1,1])for(const p of [-1,1])solid(u+q*w*.47,v+p*d*.43,.055,.055,y-ground,oak);
    for(const q of [-1,1])block(oak,u+q*w*.47,y,v,.085,.12,d+.10,'wood');
    const n=Math.max(4,Math.ceil(w/.25));
    for(let i=0;i<=n;i++)block('#b18b61',u-w/2+w*i/n,y+.08,v,.065,.085,d+.14,'wood');
   };
   const facade=(u,v,w,d,h,floors=1,c=glass)=>{
    for(let floor=0;floor<floors;floor++){
     const yy=ground+.42+floor*.81,wh=Math.min(.59,h-.24-floor*.81);
     if(wh<.2)continue;
     for(const side of [-1,1]){
      const zz=v+side*(d/2+.025);
      block(c,u,yy+.12,zz,w*.86,wh,.045,'glass');
      const n=Math.max(2,Math.ceil(w/.62));
      for(let j=0;j<=n;j++)block('#c4c6b8',u-w*.43+w*.86*j/n,yy+.12,zz+side*.028,.035,wh+.07,.035,'metal');
      block('#e4ddcb',u,yy-wh*.5+.09,zz,w*.91,.07,.13,'stone');
     }
     for(const side of [-1,1]){
      block(c,u+side*(w/2+.025),yy+.12,v,.04,wh,d*.73,'glass');
      for(const z of [-.30,0,.30])block('#c4c6b8',u+side*(w/2+.05),yy+.12,v+z*d,.035,wh+.08,.035,'metal');
     }
    }
   };
   const glyphs={M:['101','111','111','101','101'],P:['110','101','110','100','100'],U:['101','101','101','101','111'],B:['110','101','110','101','110'],
    D:['110','101','101','101','110'],I:['111','010','010','010','111'],N:['101','111','111','111','101'],E:['111','100','110','100','111'],
    S:['111','100','111','001','111'],H:['101','101','111','101','101'],O:['111','101','101','101','111'],T:['111','010','010','010','010'],
    L:['100','100','100','100','111'],C:['111','100','100','100','111'],A:['010','101','111','101','101'],F:['111','100','110','100','100']};
   const sign=(word,u,y,v,w,bg=charcoal,fg='#eed7a0')=>{
    const cell=w/(word.length*4+1),hh=cell*7;
    block(bg,u,y,v,w,hh,.10,'wood');
    for(let i=0;i<word.length;i++)for(let row=0;row<5;row++)for(let col=0;col<3;col++)
     if(glyphs[word[i]]?.[row][col]==='1'){
      const x=u-w/2+cell*(1.5+i*4+col),yy=y+cell*(2-row);
      block(fg,x,yy,v+.06,cell*.83,cell*.83,.018,'building-sign-essential');
      block(fg,x,yy,v+.072,cell*.73,cell*.73,.012,'glass',true);
     }
   };
   const entry=(u,v,w=1,y=1.45)=>{
    block('#2a454b',u,.76,v,w*.65,1.04,.065,'glass');
    for(const dx of [-.08,.08])block('#d4bb83',u+dx,.73,v+.055,.025,.24,.03,'metal');
    block('#b3956d',u,y,v+.19,w,.12,.48,'wood');steps(u,v+.43,w);
   };
   const courtyard=(u,w,covered=false)=>{
    slab(u,s*.60,w,s*.60,.20,kind==='pub'?'#b49c7b':'#d9c8a9');
    for(let z=s*.36;z<s*.85;z+=.23)block('#bfaa8b',u,.245,z,w,.012,.012,'wood');
    if(w>2.2){dining(u-w*.23,s*.55,!covered);dining(u+w*.23,s*.55,false);}
    else dining(u,s*.53,false);
    plant(u-w*.38,s*.87,.42);plant(u+w*.38,s*.87,.42);
    lantern(u+w*.40,s*.29,'#ffd99c',1.55);
   };
   // The front walk is a slim shared path; individual foundations stay separate.
   slab(mid,s*.91,A,.22,.15,'#ddd4c2');
   if(kind==='home'&&!isHotel){
    // Two/three storey urban residence, floating balconies and a sunken garden.
    const w=A*.55,u=L+w/2+.12,d=s*.47,z=s*.34,h=tier===3?2.75:1.95;
    solid(u,z,w,d,h,cream);facade(u,z,w,d,h,tier===3?3:2);
    roofCap(u,z,w,d,h+ground);
    const aw=A*.31,ax=R-aw/2-.12,az=s*.48,ad=s*.43;
    solid(ax,az,aw,ad,1.13,'#b09a80');facade(ax,az,aw,ad,1.13,1);
    roofCap(ax,az,aw,ad,1.35,cream);
    // Upper floor steps back, with a continuous glazed balcony in front.
    const f=z+d/2;
    slab(u,f+.17,w+.12,.38,1.18,cream);
    block('#9bb9bb',u,1.43,f+.34,w*.92,.36,.035,'glass');
    for(const q of [-1,1])block('#dedacd',u+q*w*.46,1.44,f+.34,.035,.42,.035,'metal');
    for(let i=0;i<5;i++)block('#957654',u-w*.39+i*w*.065,1.25,f+.03,.045,1.85,.11,'wood');
    entry(u+w*.20,f+.06,Math.min(.85,w*.63),1.10);
    if(tier===3){
     slab(u+w*.10,f+.16,w*.77,.36,2.02,cream);
     block('#9bb9bb',u+w*.10,2.27,f+.32,w*.73,.34,.035,'glass');
     block('#b69e7c',u-w*.24,2.19,f+.14,.35,.24,.20,'wood');
     block('#6b8b5b',u-w*.24,2.36,f+.14,.31,.13,.16);
    }
    for(const q of [-1,1]){
     block('#d8cdb6',u+q*w*.30,h+.44,z-d*.28,w*.20,.24,.26,'stone');
     block('#668a5b',u+q*w*.30,h+.61,z-d*.28,w*.18,.14,.22);
    }
    pergola(ax,az,aw*.83,ad*.72,1.63);sofa(ax,az,Math.min(.72,aw*.72));
    if(tier===3){
     slab(ax,s*.82,aw*.93,.60,.18,cream);
     block('#5ca7b7',ax,.23,s*.82,aw*.82,.035,.45,'water');
     block('#aed8d5',ax,.255,s*.82,aw*.68,.012,.035,'water');
    }else plant(ax,s*.83,aw*.75);
    plant(u-w*.29,s*.81,Math.min(.65,w*.6));
   }else if(kind==='pub'){
    // Brick music hall with a prominent lit marquee; beer gardens flank it.
    const w=Math.min(7.2,A*.40),u=mid,d=s*.52,z=s*.34,h=2.08+(tier-2)*.38,f=z+d/2;
    solid(u,z,w,d,h,'#744a3e');facade(u,z,w,d,h,1,'#283c48');
    roofCap(u,z,w,d,h+.23,'#384347');
    for(let y=.38;y<h;y+=.22)block('#aa7a5b',u,y,f+.028,w*.96,.025,.025,'stone');
    block(charcoal,u,1.12,f+.07,w*.90,1.02,.11,'metal');
    for(const q of [-1,1]){
     block('#46666d',u+q*w*.32,1.10,f+.145,w*.20,.67,.035,'glass');
     for(let j=0;j<4;j++)block(oak,u+q*w*.32-w*.10+j*w*.067,1.1,f+.18,.035,.71,.035,'wood');
     block('#d5a76b',u+q*w*.43,1.42,f+.16,.10,.23,.10,'metal');
     block('#ffcf80',u+q*w*.43,1.42,f+.22,.075,.15,.035,'glass',true);
    }
    entry(u,f+.17,1.28,1.62);
    sign('PUB',u,2.03,f+.20,Math.min(2.10,w*.55),'#293839','#f1c276');
    block('#b58a57',u,h+.37,z,w*.74,.10,d*.74,'metal');
    const sideSpace=(A-w)/2-.40;
    for(const side of [-1,1]){
     const x=mid+side*(w/2+.25+sideSpace/2);
     courtyard(x,sideSpace);
     if(sideSpace>6){
      const lx=x+side*sideSpace*.33,lw=2.35,lz=s*.27,ld=s*.31;
      solid(lx,lz,lw,ld,1.40,'#635247');facade(lx,lz,lw,ld,1.40,1,'#475c62');
      roofCap(lx,lz,lw,ld,1.62,'#434f4b');
      entry(lx,lz+ld/2+.02,.83,1.12);
      dining(x-side*sideSpace*.35,s*.78,false);
      sofa(x+side*sideSpace*.32,s*.81,1.05);
     }
     // Open-front bar has a real counter, back bar shelves, taps and stools.
     const bw=Math.min(3.0,sideSpace*.82),bz=s*.22;
     solid(x,bz-.18,bw,.14,1.4,'#655047');
     for(const y of [.72,1.05])block(oak,x,y,bz-.06,bw*.92,.055,.24,'wood');
     for(let j=0;j<7;j++)pole(j%2?'#597e57':'#b39155',x-bw*.40+j*bw*.13,1.17,bz-.04,.025,.17,'glass');
     solid(x,bz+.24,bw*.86,.34,.62,'#6e5340');
     block('#d7ba88',x,.88,bz+.24,bw*.91,.075,.40,'wood');
     for(const q of [-1,0,1]){
      pole('#3e4b48',x+q*bw*.27,.43,bz+.60,.024,.41,'metal');
      pole('#b89462',x+q*bw*.27,.67,bz+.60,.10,.065,'wood');
     }
     for(const q of [-1,1])solid(x+q*bw*.47,bz,.06,.06,1.45,oak);
     block('#4f5b51',x,1.70,bz,bw+.10,.10,.85,'metal');
     // Warm festoon string kept away from building roofs.
     const span=sideSpace*.83,zz=s*.71;
     for(const q of [-1,1])pole('#665a47',x+q*span/2,1.02,zz,.023,1.68,'metal');
     for(let j=0;j<9;j++){
      const xx=x-span/2+span*j/8,yy=1.87-.15*Math.sin(j/8*Math.PI);
      block('#5f594c',xx,yy,zz,span/8+.01,.016,.016,'metal');
      pole('#ffdba0',xx,yy-.065,zz,.035,.07,'glass',true);
     }
    }
   }else if(kind==='restaurant'){
    // Low terracotta kitchen, glazed dining wings and shaded garden dining.
    const count=tier===3?3:2,pitch=A/count,w=Math.min(6.5,pitch*.66),d=s*.43;
    for(let i=0;i<count;i++){
     const x=L+pitch*(i+.5),z=s*(i===0?.30:.36),f=z+d/2,h=i===0?1.55:1.24;
     solid(x,z,w,d,h,i===0?'#b57b5a':cream);
     facade(x,z,w,d,h,1,'#577a72');
     gable('#a86447',x,z,w+.04,d+.10,h+.22,.47);
     // Recessed timber arcade and deep striped awning.
     block('#8c6447',x,1.25,f+.25,w*.94,.10,.53,'wood');
     for(let j=0;j<Math.max(3,Math.ceil(w/.36));j++){
      const n=Math.max(3,Math.ceil(w/.36));
      block(j%2?'#c3a079':'#e5d6ba',x-w*.47+(j+.5)*w*.94/n,1.33,f+.25,w*.94/n,.055,.50,'stone');
     }
     for(const q of [-1,1])solid(x+q*w*.43,f+.40,.055,.055,1.04,oak);
     sign(i===0?'DINE':'CAFE',x,1.02,f+.08,Math.min(1.5,w*.51),'#526c58','#f3e6bc');
     if(i===0){
      block('#b8b5a5',x-w*.28,h+.70,z-.15,.29,.55,.32,'metal');
      block('#66736b',x-w*.28,h+1,z-.15,.38,.09,.40,'metal');
     }
     for(const q of [-1,1]){dining(x+q*w*.27,s*.78,false);plant(x+q*w*.43,s*.85,.32);}
     if(i<count-1){
      const gx=L+pitch*(i+1),gw=pitch-w-.14;
      if(gw>1.35){courtyard(gx,gw,true);pergola(gx,s*.47,gw*.84,s*.38,1.88);}
     }
    }

   }else if(isHotel){
    // Resort hotel: terracotta guest wings, individual room balconies and
    // a low reception/porte-cochere instead of a curtain-wall office block.
    const wingW=A*.27,wingD=s*.40,back=s*.29,levels=tier===3?3:2,h=levels*.72+.22;
    for(const side of [-1,1]){
     const x=mid+side*A*.34,f=back+wingD/2;
     solid(x,back,wingW,wingD,h,'#e8cba5');
     gable('#9b6049',x,back,wingW+.08,wingD+.10,h+.23,.36);
     const rooms=Math.max(1,Math.floor(wingW/.65));
     for(let floor=0;floor<levels;floor++){
      const yy=.64+floor*.72;
      for(let j=0;j<rooms;j++){
       const xx=x-wingW*.43+wingW*.86*(j+.5)/rooms,bay=wingW*.84/rooms;
       block('#705a48',xx,yy+.07,f+.04,bay*.74,.55,.07,'wood');
       block('#658a8b',xx,yy+.07,f+.085,bay*.58,.45,.035,'glass');
       slab(xx,f+.22,bay*.94,.39,yy-.25,'#f1ddbb');
       block('#b99a74',xx,yy-.01,f+.39,bay*.92,.27,.035,'wood');
       for(const q of [-1,1])block('#d3b48a',xx+q*bay*.44,yy-.01,f+.22,.035,.29,.35,'wood');
       block('#eed8ad',xx,yy+.39,f+.15,bay,.075,.31,'stone');
      }
      for(const sideFace of [-1,1])block('#67878a',x+sideFace*(wingW/2+.025),yy+.07,back,.04,.43,wingD*.53,'glass');
     }
     // Planted bed beneath each wing; pool belongs to the large resort.
     if(tier===3&&side===1){
      slab(x,s*.81,wingW*.94,.58,.18,'#eee0c4');
      block('#53aaba',x,.23,s*.81,wingW*.81,.03,.43,'water');
     }else{plant(x,s*.82,wingW*.72);}
    }
    const rw=A*.32,rz=s*.44,rd=s*.32;
    solid(mid,rz,rw,rd,1.10,'#f0dfc3');
    facade(mid,rz,rw,rd,1.10,1,'#638c8b');
    gable('#a36d50',mid,rz,rw+.08,rd+.12,1.32,.36);
    sign('HOTEL',mid,1.37,rz+rd/2+.10,Math.min(1.7,rw*.92),'#77583e','#f5deb1');
    // Covered arrival court on slender paired pillars.
    const canopyW=Math.min(A*.42,2.8),arrival=s*.74;
    slab(mid,arrival,canopyW,.66,.24,'#d7c6aa');
    for(const q of [-1,1])solid(mid+q*canopyW*.44,arrival+.14,.075,.075,.96,'#d8bd92');
    block('#e8d7b5',mid,1.29,arrival,canopyW+.06,.12,.72,'stone');
    block('#9d7451',mid,1.38,arrival,canopyW*.95,.055,.64,'wood');
    entry(mid,rz+rd/2+.06,Math.min(.72,rw*.70),1.03);
   }else if(kind==='office'){
    // Slender staggered glass towers; strong vertical fins and roof crowns.
    const count=tier===3?3:2,pitch=A/count;
    for(let i=0;i<count;i++){
     const x=L+pitch*(i+.5),w=Math.min(3.55,pitch*.53),d=s*(i%2?.42:.48),z=s*.35;
     const h=(tier===3?5.75:4.25)-i*.78,f=z+d/2;
     solid(x,z,w,d,h,'#325b70');
     for(let level=0;level<Math.floor(h/.48);level++){
      const yy=.48+level*.48;
      for(const side of [-1,1]){
       block(level%3?'#6f9eac':'#8fb5bd',x,yy,z+side*(d/2+.025),w*.94,.36,.04,'glass');
       block('#a6bbc0',x,yy-.22,z+side*(d/2+.05),w*.98,.035,.045,'metal');
       block('#729da8',x+side*(w/2+.025),yy,z,.035,.36,d*.91,'glass');
      }
     }
     for(const q of [-1,0,1])block('#b6c5c2',x+q*w*.44,h/2+.22,f+.075,.06,h+.10,.10,'metal');
     // Recessed mechanical crown, not a residential balcony or pitched roof.
     block('#d9dfd7',x,h+.27,z,w+.10,.12,d+.10,'metal');
     solid(x-w*.08,z-d*.10,w*.60,d*.61,.50,'#456977',h+.33);
     block('#a7bfc1',x-w*.08,h+.88,z-d*.10,w*.66,.07,d*.66,'metal');
     if(i===0)pole('#a4b1ae',x-w*.12,h+1.22,z-d*.1,.025,.65,'metal');
     const lobbyW=Math.min(pitch*.83,w+1.0);
     solid(x,s*.64,lobbyW,.66,.79,'#526f75');facade(x,s*.64,lobbyW,.66,.79,1);
     block('#d5d5c8',x,1.06,s*.64,lobbyW+.12,.10,.78,'stone');
     entry(x,s*.64+.35,.87,.97);
     plant(x-lobbyW*.35,s*.86,.44);
     if(i<count-1){
      const gx=L+pitch*(i+1);slab(gx,s*.55,pitch-w-.25,s*.44,.17,'#ced2c6');
      planted(gx,s*.35,.48);sofa(gx,s*.73,Math.min(1.15,pitch-w-.40));
     }
    }
   }else if(kind==='mall'){
    // Low shopping complex: round skylit atrium and broad retail anchors.
    const radius=Math.min(1.40,s*.25),z=s*.40;
    pole('#e4ded0',mid,1.00,z,radius,1.55,'stone');
    pole('#5c99a5',mid,1.48,z,radius*1.025,.50,'glass');
    pole('#eee5d3',mid,1.79,z,radius*1.08,.13,'stone');
    const pp=point(mid,z);
    batch.add(CONE,'#9bcbd1',pp.x-.5,2.07,pp.y-.5,radius,.46,radius,0,turn,0,id,false,'glass');
    entry(mid,z+radius+.04,1.30,1.30);
    sign('MALL',mid,1.67,z+radius+.09,1.55,'#4c7c7a','#f4e5b8');
    const wingW=Math.min(9,A*.28),wingD=s*.46;
    for(const side of [-1,1]){
     const x=mid+side*(radius+.40+wingW/2),zz=s*.35,f=zz+wingD/2;
     solid(x,zz,wingW,wingD,1.24,'#e5dfce');
     // Oversized solid upper fascia and colourful individual shopfronts.
     block('#bd9d72',x,1.37,f+.04,wingW*.97,.35,.13,'stone');
     const shops=Math.max(3,Math.floor(wingW/1.25));
     for(let j=0;j<shops;j++){
      const xx=x-wingW*.46+wingW*.92*(j+.5)/shops,bay=wingW*.88/shops;
      block(['#557e79','#bb805a','#718ca0'][j%3],xx,.87,f+.09,bay,.62,.08,'glass');
      block('#e7d4ac',xx,1.22,f+.22,bay,.09,.40,'stone');
      block('#d6e0cd',xx,.84,f+.14,.035,.62,.04,'metal');
     }
     // Broad stepped roof, skylights and roof-top planters.
     block('#f0e8d8',x,1.55,zz,wingW+.14,.14,wingD+.15,'stone');
     for(const q of [-1,1]){
      block('#8fbac0',x+q*wingW*.26,1.70,zz,wingW*.24,.19,wingD*.48,'glass');
      block('#c7bfa3',x+q*wingW*.29,1.70,zz-wingD*.37,wingW*.27,.19,.22,'stone');
      block('#688a5d',x+q*wingW*.29,1.85,zz-wingD*.37,wingW*.25,.15,.18);
     }
     for(const q of [-1,1]){plant(x+q*wingW*.38,s*.86,.55);dining(x+q*wingW*.22,s*.80,false);}
     const outer=side<0?x-wingW/2-L:R-(x+wingW/2);
     if(outer>2){
      const px=side<0?L+outer/2:R-outer/2;
      courtyard(px,Math.min(4.6,outer*.80),true);pergola(px,s*.43,Math.min(3.8,outer*.65),s*.29,1.55);
      if(outer>10)for(const q of [-1,1]){
       const ax=px+q*outer*.29,aw=Math.min(5.4,outer*.26),ad=s*.39,az=s*.35;
       solid(ax,az,aw,ad,1.52,q<0?'#d3bfa0':'#d5ded0');
       block('#f0e9db',ax,1.80,az,aw+.14,.13,ad+.13,'stone');
       block('#85aeb7',ax,.87,az+ad/2+.045,aw*.86,.87,.065,'glass');
       for(let j=0;j<5;j++)block('#e8e0cd',ax-aw*.42+j*aw*.21,.87,az+ad/2+.09,.045,.94,.045,'metal');
       sign('SHOP',ax,1.46,az+ad/2+.13,1.36,q<0?'#a17652':'#5f7e75');
       entry(ax,az+ad/2+.12,1.04,1.20);
       for(const k of [-1,1])plant(ax+k*aw*.35,s*.84,.50);
      }
     }
    }
   }else{
    const count=Math.max(2,Math.min(kind==='office'?5:6,Math.ceil(A/10))),pitch=A/count;
    const w=Math.min(kind==='mall'?8:6.2,pitch*.65),d=s*.51;
    for(let i=0;i<count;i++){
     const x=L+pitch*(i+.5),z=s*(i%2?.38:.32),f=z+d/2;
     if(kind==='office'){
      const h=2.4+(i%3)*.72+(tier-2)*.65;
      solid(x,z,w,d,h,'#bdd0cb');facade(x,z,w,d,h,Math.floor(h/.81));
      roofCap(x,z,w,d,h+.22,'#e3e6da');
      for(const q of [-1,1])block('#c7bda7',x+q*w*.44,h/2+.24,f+.08,.13,h,.12,'stone');
      entry(x,f+.04,1.12);plant(x-w*.27,s*.85,.65);
     }else if(kind==='mall'){
      solid(x,z,w,d,1.9,cream);facade(x,z,w,d,1.9,2);
      roofCap(x,z,w,d,2.11);solid(x,z,w*.51,d*.64,.50,'#82b0b5',2.18);
      block('#e3e7da',x,2.74,z,w*.57,.10,d*.70,'stone');
      entry(x,f+.06,1.55);sign('SHOP',x,1.84,f+.09,1.55,'#456c6c');
     }else if(kind==='factory'){
      solid(x,z,w,d,1.55,'#bbc4b9');gable('#6b8387',x,z,w,d,1.77,.30);
      for(const q of [-1,1]){
       block('#566f75',x+q*w*.25,.80,f+.06,w*.30,1.08,.08,'metal');
       for(let k=0;k<5;k++)block('#9caaa5',x+q*w*.25,.40+k*.19,f+.11,w*.29,.026,.025,'metal');
      }
      pole('#7d8b87',x+w*.31,2.14,z-d*.25,.14,.70,'metal');
     }else{
      solid(x,z,w,d,1.23,i%2?'#d7c4a5':'#b7c8bc');facade(x,z,w,d,1.23,1);
      roofCap(x,z,w,d,1.45);
      block(i%2?'#b58a5f':'#6c8b72',x,1.12,f+.23,w*.94,.10,.53,'wood');
      sign(i%2?'CAFE':'SHOP',x,1.73,f+.05,Math.min(1.6,w*.7),'#4b6758');
      entry(x,f+.03,1,1.08);
     }
     if(i<count-1){
      const gx=L+pitch*(i+1),gw=pitch-w-.16;
      if(gw>1.3){
       if(kind==='factory'){slab(gx,s*.55,gw,s*.43);solid(gx,s*.45,.8,.6,.35,oak);}
       else{courtyard(gx,gw,kind==='mall');if(kind==='mall')pergola(gx,s*.45,gw*.8,s*.32,1.9);}
      }
     }
    }
   }
   for(const u of [L+.15,R-.15]){plant(u,s*.79,.30);lantern(u,s*.87,'#ffdfac',1.10);}
   if(W>=16)for(let u=3;u<W-3;u+=8)lantern(u,t.plotHeight-.16,'#ffe8b8',1.5);
   return;
  }

  // Small buildings retain their original architecture.
  block('#b3b9b0',cx,.17,cz,span+.10,.16,depth+.16,'stone');
  block(wall,cx,H*.5+.23,cz,mainW,H,depth,'stone');
  if(tier>=2){
   const wing=Math.min(span*.22,Math.max(.76,s*.47));
   for(const side of [-1,1]){
    const wx=cx+side*(span*.43-wing*.40);
    block(accent,wx,H*.36+.21,cz-depth*.065,wing,H*.72,depth*.82,'stone');
    block('#dedfd7',wx,H*.73+.30,cz-depth*.065,wing+.12,.11,depth*.85,'stone');
   }
  }
  if(kind==='home'&&tier<3||kind==='restaurant'&&tier===1){
   gable(kind==='home'?'#aa7658':'#9c7156',cx,cz,mainW,depth,H+.22,tier===1?.33:.39);
  }else{
   block('#edf0e9',cx,H+.28,cz,mainW+.18,.15,depth+.18,'stone');
   block(roof,cx,H+.37,cz,mainW+.06,.06,depth+.09,'metal');
   block(accent,cx,H+.41,cz,mainW*.77,.04,depth*.46,'metal');
  }
  block('#eae1d2',cx,.37,front+.13,Math.max(1.1,span*.36),.12,.45,'stone');
  block('#315b6c',cx,.72,front+.04,Math.min(1.8,span*.30),.86,.06,'glass');
  block('#b2d0d7',cx,.74,front+.075,Math.min(1.54,span*.26),.68,.035,'glass');
  block('#eee8df',cx,1.20,front+.17,Math.min(2.4,span*.40),.12,.39,'metal');
  block('#ffdea3',cx,1.16,front+.19,Math.min(2.0,span*.35),.048,.15,'glass',true);
  if(isHotel){
   const signY=H*.68;block('#3d789c',cx,signY,front+.14,.65,.56,.07,'metal');
   for(const dx of [-.15,.15])block('#edfaff',cx+dx,signY,front+.19,.065,.36,.025,'glass',true);
   block('#edfaff',cx,signY,front+.19,.30,.06,.025,'glass',true);
  }
  if(kind==='home'){
   // Cottage -> family house -> villa with layered glazed pavilion and pool.
   const n=tier===1?3:tier===2?4:6;
   for(let i=0;i<n;i++){
    const x=cx-mainW*.44+mainW*.88*(i+.5)/n;
    if(Math.abs(x-cx)<.37)continue;
    pane(x,H*.54+.11,front+.035,tier===1?.35:.49,.43+tier*.05,hash(x,id)>.32);
   }
   if(tier===1){
    block('#c0a48b',cx-mainW*.33,H+.40,cz-.19,.24,.48,.43,'stone');
    block('#9c7961',cx,H*.30,front+.36,span*.62,.06,.23,'wood');
   }else if(tier===2){
    block('#c8b8a5',cx-mainW*.14,H+.72,cz-depth*.18,mainW*.51,.18,depth*.54,'stone');
    block('#a3babe',cx-mainW*.14,H+.86,cz-depth*.18,mainW*.48,.08,depth*.51,'glass');
    block('#b7ac97',cx+mainW*.31,H*.68+.3,cz,.22,H*.46,depth*.65,'wood');
    block('#e4daca',cx+mainW*.17,1.43,front+.035,mainW*.30,.10,.06,'glass');
   }else{
    // Modern mansion: floating glass upper volume and asymmetric terraces.
    block('#739eae',cx-mainW*.13,H+.73,cz-depth*.18,mainW*.59,.80,depth*.72,'glass');
    block('#e6e1d5',cx-mainW*.13,H+1.18,cz-depth*.18,mainW*.65,.10,depth*.80,'stone');
    block('#b59b7b',cx+mainW*.32,H+.76,cz-depth*.21,mainW*.28,.16,depth*.58,'wood');
    for(let x=cx-mainW*.43;x<cx+mainW*.44;x+=.55)
     block('#dadfd9',x,H+.55,front+.045,.025,.35,.025,'metal');
    const poolX=cx+span*.29,poolZ=s*.86;
    block('#e8e9df',poolX,.17,poolZ,Math.min(1.95,span*.25),.06,.33,'stone');
    block('#62b2c4',poolX,.215,poolZ,Math.min(1.8,span*.235),.023,.24,'water');
    block('#c7e2e7',poolX,.228,poolZ,Math.min(1.5,span*.20),.008,.025,'water');
    for(const sign of [-1,1])block('#f9d3a5',cx+sign*mainW*.42,1.06,front+.07,.10,.22,.04,'glass',true);
   }
  }else if(kind==='mall'){
   // Modular storefront and raised skylight atrium.
   ribbon(cx,.87,front+.08,mainW*.92,.88,Math.round(mainW/.65));
   block(accent,cx,H*.72,front+.09,mainW*.94,.17,.085,'metal');
   const atrium=Math.min(8,mainW*.34);
   block('#86b5c0',cx,H*.77+.41,cz-depth*.13,atrium,H*.72,depth*.68,'glass');
   block('#dfeae6',cx,H*1.14+.44,cz-depth*.13,atrium+.17,.11,depth*.72,'stone');
   if(tier===3){
    block('#b2d0d8',cx,H+.65,cz-depth*.19,Math.min(18,mainW*.6),.28,depth*.43,'glass');
    block('#e5ede8',cx,H+.83,cz-depth*.19,Math.min(18.3,mainW*.61),.07,depth*.45,'stone');
   }
   for(let x=cx-mainW*.46;x<cx+mainW*.46;x+=1.95){
    block('#e8eae1',x,H+.48,cz,1.05,.07,depth*.14,'stone');
    block('#6f9ba1',x,1.02,front+.22,.055,1.30,.13,'metal');
   }
  }else if(kind==='office'){
   // Glass curtain wall grid, raised central tower and rooftop cap.
   const floors=Math.max(3,Math.ceil(H/.62));
   for(let level=0;level<floors;level++){
    const yy=.52+level*.62;
    ribbon(cx,yy,front+.07,mainW*.9,.41,Math.floor(mainW/.52),'#3d7182');
    block('#dce7e4',cx,yy+.24,front+.09,mainW*.96,.065,.07,'metal');
   }
   block('#84aeb7',cx,H*.88+.19,cz-depth*.12,mainW*.52,H*.87,depth*.64,'glass');
   block('#ebf0e8',cx,H*1.32+.25,cz-depth*.12,mainW*.57,.13,depth*.71,'stone');
   block('#537e8e',cx,H*1.35+.38,cz-depth*.18,mainW*.34,.12,depth*.36,'metal');
   for(const sign of [-1,1])block('#d1d9d7',cx+sign*mainW*.40,H+.57,cz,.14,.36,depth*.50,'stone');
  }else if(kind==='factory'){
   // Sawtooth / clerestory roof, bay loading doors, ventilation stacks.
   const bays=Math.max(2,Math.min(20,Math.ceil(mainW/2.6)));
   for(let i=0;i<bays;i++){
    const x=cx-mainW*.46+(i+.5)*mainW*.92/bays;
    block(i%2?'#a2b9b7':'#c5d0cb',x,H+.49,cz,.85,.20,depth*.85,'metal');
    block('#607a82',x,.81,front+.07,.82,.99,.07,'metal');
    for(let y=.51;y<1.2;y+=.19)block('#d7dcd5',x,y,front+.11,.81,.018,.05,'metal');
    block('#9cc5cd',x,H+.64,cz-depth*.16,.61,.045,depth*.43,'glass');
   }
   for(const side of [-1,1]){
    pole('#919fa0',cx+side*mainW*.27,H+.75,cz-depth*.24,.18,.90,'metal');
    pole('#d5dad2',cx+side*mainW*.27,H+1.21,cz-depth*.24,.23,.10,'metal');
   }
  }else if(kind==='pub'){
   // Dark podium, colored vertical fins, illuminated club crown.
   block('#293245',cx,H*.60,front+.08,mainW*.93,.36,.10,'metal');
   ribbon(cx,.81,front+.20,mainW*.84,.75,Math.floor(mainW/.85),'#2c4e66');
   for(let x=cx-mainW*.45;x<cx+mainW*.45;x+=1.17)
    block(x<cx?'#e29ad0':'#83cfe4',x,1.42,front+.24,.11,.67,.075,'glass',true);
   block('#b989cb',cx,H+.52,front+.15,mainW*.76,.19,.19,'metal',true);
   if(tier>=2)block('#695879',cx,H+.81,cz-depth*.15,mainW*.57,.53,depth*.43,'stone');
   if(tier===3){
    block('#a899c1',cx,H+1.13,cz-depth*.15,mainW*.53,.10,depth*.50,'metal');
    for(const side of [-1,1])block('#b2a4d7',cx+side*mainW*.37,H+.64,front+.10,.16,1.04,.13,'glass',true);
   }
  }else if(kind==='restaurant'){
   const panes=Math.max(2,Math.min(16,Math.round(mainW/.88)));
   for(let i=0;i<panes;i++){
    const x=cx-mainW*.44+(i+.5)*mainW*.88/panes;
    pane(x,.80,front+.06,.49,.64,hash(x,id)>.2,'#416e72');
   }
   block('#ad805d',cx,H+.51,front+.22,mainW*.84,.13,.31,'wood');
   block('#fbe3b5',cx,H+.46,front+.28,mainW*.78,.05,.09,'glass',true);
   for(let x=cx-mainW*.40;x<cx+mainW*.40;x+=1.55){
    block('#d3c3a5',x,.29,s*.88,.57,.07,.30,'wood');
    pole('#8f816b',x,.18,s*.88,.038,.26,'wood');
   }
  }else{
   ribbon(cx,.83,front+.07,mainW*.92,.91,Math.floor(mainW/.65),'#3b6873');
   const bays=Math.min(18,Math.max(2,Math.ceil(mainW/1.32)));
   for(let i=0;i<bays;i++){
    const x=cx-mainW*.47+(i+.5)*mainW*.94/bays;
    block('#b58056',x,1.38,front+.18,mainW*.86/bays,.075,.37,'wood');
    block('#ffe0a4',x,1.32,front+.23,mainW*.74/bays,.035,.12,'glass',true);
   }
   if(tier>=2)block('#83a2a1',cx,H+.55,cz-depth*.18,mainW*.47,.31,depth*.37,'glass');
  }
  // Four-sided architecture pass: decorated rear elevations and side facades.
  // All details are in plot-local coordinates, so every rotation gets the
  // same treatment. The earlier build only decorated the front (+v) face.
  const rear=cz-depth*.5-.055;
  const windowBands=kind==='office'?Math.max(3,Math.floor(H/.64)):
   kind==='home'?tier:kind==='mall'?tier:kind==='factory'?1:
   tier===3?2:1;
  const rearBayCount=Math.min(kind==='office'?16:kind==='factory'?12:20,
    Math.max(2,Math.ceil(mainW/(kind==='factory'?1.72:kind==='mall'?1.13:.85))));
  const baySpacing=mainW*.89/rearBayCount;
  const rearGlass=kind==='pub'?'#4c5b7d':kind==='home'?'#567989':
   kind==='office'||kind==='mall'?'#427689':'#426b73';
  // Full-width horizontal belting ensures the silhouette is recognisable
  // from behind; concrete remains a secondary material, not the full wall.
  block(accent,cx,H*.82+.18,rear-.045,mainW*.96,.12,.105,'metal');
  block('#d3dfda',cx,.40,rear-.052,mainW*.94,.10,.115,'stone');
  for(let floor=0;floor<windowBands;floor++){
   const yy=kind==='office'?.58+floor*.63:
    kind==='home'?.75+floor*.72:
    kind==='mall'?.76+floor*.54:.79+floor*.70;
   if(yy>H+.12)continue;
   if(floor>0)block(kind==='pub'?'#9282a6':'#bdccc6',cx,yy-.32,rear-.06,
     mainW*.90,.045,.10,'metal');
   for(let i=0;i<rearBayCount;i++){
    const x=cx-mainW*.445+(i+.5)*baySpacing;
    const width=Math.min(kind==='factory'?.90:.67,baySpacing*.77);
    const lit=hash(id*1.29+x*2.1,floor+31)>.48;
    // Industrial and retail rear doors alternate with skylit sections;
    // housing, offices and malls get real translucent window bays.
    if(kind==='factory'&&floor===0&&i%3===0){
     block('#59747a',x,.85,rear-.057,width,1.05,.09,'metal');
     for(let k=0;k<4;k++)block('#a6b8b5',x,.47+k*.23,rear-.11,width*.94,.026,.029,'metal');
    }else{
     block('#e3e8e0',x,yy,rear-.04,width+.07,.49,.072,'stone');
     block(rearGlass,x,yy,rear-.086,width,.42,.045,'glass');
     block('#a6cbd0',x,yy+.15,rear-.113,width*.80,.035,.022,'glass');
     block('#d8e2df',x,yy,rear-.117,.022,.44,.018,'metal');
     if(lit)block(kind==='pub'?'#de9ee8':'#ffddaf',x,yy-.09,rear-.120,
      width*.68,.20,.012,'glass',true);
    }
   }
  }
  // Local side-facing glazing: use d along the depth rather than w.
  // This gives true perpendicular panes when any plot is rotated.
  const sideRows=kind==='office'?Math.max(3,Math.floor(H/.63)):
   kind==='home'?tier:kind==='mall'?tier:1;
  const sideBays=Math.max(2,Math.min(5,Math.floor(depth/.62)+1));
  for(const sign of [-1,1]){
   const sideX=cx+sign*(mainW*.5+.044);
   const wallColor=kind==='pub'?'#7b78a2':kind==='factory'?'#95a9a7':
    kind==='home'?'#b69f86':accent;
   block(wallColor,sideX,H*.54+.17,cz,.095,H*.72,depth*.81,
    kind==='home'?'wood':'metal');
   block('#e5e9df',sideX,H+.21,cz,.16,.095,depth+.08,'stone');
   for(let i=0;i<sideBays;i++){
    const v=cz-depth*.39+(i+.5)*depth*.78/sideBays;
    for(let level=0;level<sideRows;level++){
     const yy=kind==='office'?.55+level*.63:.76+level*.70;
     if(yy>H+.05)continue;
     if(kind==='factory'&&i%2===0){
      block('#536e7a',sideX+sign*.054,.78,v,.065,.73,
       Math.min(.39,depth*.62/sideBays),'metal');
      continue;
     }
     const width=Math.min(.48,depth*.70/sideBays);
     block('#dae4df',sideX+sign*.06,yy,v,.075,.44,width+.075,'stone');
     block(kind==='pub'?'#4f5783':'#356779',sideX+sign*.110,yy,v,
       .05,.36,width,'glass');
     if(hash(v+id*.67,level+sign*17)>.46)
      block(kind==='pub'?'#d49ee8':'#ffe0ab',
       sideX+sign*.147,yy-.09,v,.014,.18,width*.68,'glass',true);
    }
   }
   // Side entrance recess, shadow-casting canopy, and facade fins.
   block(accent,sideX+sign*.065,.43,cz,.16,.12,depth*.83,'stone');
   if(kind==='home'&&tier>=2||kind==='restaurant'||kind==='pub'){
    block(kind==='pub'?'#8b79ac':'#bba88c',
      sideX+sign*.12,1.23,cz,.23,.09,Math.min(1.14,depth*.66),
      kind==='pub'?'metal':'wood');
   }
  }
  // The outer wing walls, not the inner central core, are the visible sides
  // of larger buildings. Wrap these extensions in matching material language.
  if(tier>=2){
   const wingWidth=Math.min(span*.22,Math.max(.76,s*.47));
   for(const sign of [-1,1]){
    const wingX=cx+sign*(span*.43-wingWidth*.40);
    const wingSide=wingX+sign*(wingWidth*.5+.055);
    const wingBack=cz-depth*.065-depth*.41-.055;
    const trim=kind==='home'?'#c4aa88':kind==='pub'?'#9780b4':
     kind==='factory'?'#95aaa9':'#9bbac0';
    block(trim,wingSide,H*.42+.18,cz-depth*.065,.10,H*.58,depth*.64,
      kind==='home'?'wood':'metal');
    block('#e0e5de',wingSide,H*.73+.35,cz-depth*.065,.15,.09,depth*.77,'stone');
    for(let i=0;i<2;i++){
     const v=cz-depth*.34+i*depth*.39;
     const y=H*.46+.17;
     block('#355f70',wingSide+sign*.062,y,v,.05,.40,depth*.21,'glass');
     block(kind==='pub'?'#ce97e5':'#ffd8a8',
      wingSide+sign*.097,y-.075,v,.014,.20,depth*.15,'glass',true);
    }
    block(accent,wingX,H*.44+.18,wingBack,wingWidth*.85,H*.58,.08,'stone');
    block('#376a79',wingX,.77,wingBack-.052,wingWidth*.49,.45,.045,'glass');
    if(kind==='home')block('#bb9976',wingX,1.24,wingBack-.075,
      wingWidth*.65,.07,.17,'wood');
    if(kind==='pub')block('#c99de8',wingX,H*.65,wingBack-.084,
      wingWidth*.61,.13,.045,'glass',true);
   }
  }
  // Tier-specific back detailing makes the back as recognisable as the front.
  if(kind==='home'){
   if(tier>=2){
    block('#c7b89f',cx+mainW*.16,1.31,rear-.20,mainW*.36,.13,.38,'wood');
    block('#97b5b8',cx+mainW*.16,1.66,rear-.31,mainW*.34,.055,.04,'glass');
    for(const sign of [-1,1])block('#e4e1d8',
     cx+mainW*.16+sign*mainW*.16,1.46,rear-.29,.04,.30,.04,'metal');
   }
   if(tier===3){
    block('#ac987f',cx-mainW*.27,H*.54,rear-.16,mainW*.18,H*.62,.12,'wood');
    block('#6c9eaf',cx-mainW*.17,H*.78,rear-.075,mainW*.20,.56,.075,'glass');
    block('#ffdbac',cx-mainW*.17,H*.77,rear-.122,mainW*.13,.22,.013,'glass',true);
   }
  }else if(kind==='mall'){
   block('#759d9e',cx,H*.73,rear-.14,mainW*.50,.12,.15,'metal');
   block('#ffdcaa',cx,H*.71,rear-.22,mainW*.39,.045,.013,'glass',true);
   block('#dce6e0',cx,H+.47,cz-depth*.20,mainW*.45,.075,depth*.30,'stone');
   if(tier>=2)for(const sign of [-1,1])
    block('#b5d2d6',cx+sign*mainW*.32,1.10,rear-.11,mainW*.13,.70,.045,'glass');
  }else if(kind==='office'){
   // Wrap the glass curtain wall around the whole tower perimeter.
   for(let level=0;level<windowBands;level++){
    const yy=.55+level*.63;
    if(yy>H+.10)continue;
    block('#b2d3d7',cx,yy+.25,rear-.16,mainW*.95,.065,.09,'metal');
   }
  }else if(kind==='factory'){
   const doors=Math.min(10,Math.max(2,Math.ceil(mainW/4)));
   for(let i=0;i<doors;i++){
    const x=cx-mainW*.42+(i+.5)*mainW*.84/doors;
    block('#566a71',x,.67,rear-.19,Math.min(1.25,mainW*.66/doors),
      .77,.06,'metal');
    block('#c8d3ce',x,1.12,rear-.13,Math.min(1.31,mainW*.72/doors),.08,.14,'stone');
   }
  }else if(kind==='pub'){
   for(let x=cx-mainW*.41;x<cx+mainW*.41;x+=1.47){
    block(x<cx?'#bc88d6':'#75bfd1',x,1.31,rear-.16,
     .12,.83,.11,'glass',true);
   }
   block('#9b86bd',cx,H+.49,rear-.12,mainW*.71,.15,.16,'metal',true);
  }else if(kind==='restaurant'){
   block('#bb906d',cx,1.20,rear-.21,mainW*.72,.12,.40,'wood');
   block('#ffdfa9',cx,1.15,rear-.26,mainW*.64,.045,.05,'glass',true);
   block('#bfac8a',cx,.28,rear-.23,mainW*.66,.08,.36,'wood');
  }else{
   block('#ab865e',cx,1.29,rear-.21,mainW*.78,.13,.24,'wood');
   block('#dbe4dc',cx,1.20,rear-.23,mainW*.63,.05,.09,'metal');
  }
  // Parking perimeter lights: a few lamps along the frontage edge, away
  // from both end gates and outside the two rows of parked cars.
  // Each lamp is batched; no new dynamic light sources or path collision.
  if(W>=16){
   const spacing=Math.max(5,Math.min(9,W/8));
   for(let u=3;u<W-3;u+=spacing)lantern(u,t.plotHeight-.16,'#ffe8b8',1.5);
  }
  const lamps=Math.min(15,Math.max(2,Math.floor(W/7)));
  for(let i=0;i<lamps;i++){
   const x=.75+(W-1.5)*(i+.5)/lamps;
   if(Math.abs(x-cx)<1)continue;
   lantern(x,s*.94,kind==='pub'?'#e6a4e6':'#ffe5b0',.80+tier*.11);
  }
 }
 createFactoryEffects(records){
  this.factoryFxSources=records;this.factoryFxSelectionKey='';this.factoryFxSelected=[];
  // Low graphics omits continuous steam/sparks/fan meshes entirely.
  if(!records.length||this.graphicQuality==='low'){this.factoryFx=null;return;}
  if(!this.factorySteamTexture){
   const n=32,bytes=new Uint8Array(n*n*4);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=(y*n+x)*4,r=Math.hypot((x+.5)/n*2-1,(y+.5)/n*2-1);
    bytes[k]=bytes[k+1]=bytes[k+2]=255;bytes[k+3]=Math.round(Math.max(0,1-r)**2*220);
   }
   this.factorySteamTexture=new THREE.DataTexture(bytes,n,n,THREE.RGBAFormat);
   this.factorySteamTexture.needsUpdate=true;
  }
  const group=new THREE.Group();group.name='factory-production-effects';this.buildingGroup.add(group);
  const steam=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:this.factorySteamTexture,color:'#d8e3dd',transparent:true,opacity:.30,depthWrite:false,side:THREE.DoubleSide}),96);
  const sparks=new THREE.InstancedMesh(BOX,new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false,transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending}),160);
  const parts=new THREE.InstancedMesh(BOX,new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.49,metalness:.28}),112);
  for(const mesh of[steam,sparks,parts]){mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);}
  this.factoryFx={steam,sparks,parts,dummy:new THREE.Object3D(),color:new THREE.Color()};
 }
 updateFactoryEffects(state,cam,now){
  const fx=this.factoryFx;if(!fx)return;
  const elapsed=this.factoryFxLast==null?0:Math.max(0,Math.min(.08,now-this.factoryFxLast));this.factoryFxLast=now;
  this.factoryFxTime=(this.factoryFxTime||0)+(state.speed===0?0:elapsed*Math.min(state.speed||1,2));
  const time=this.factoryFxTime,span=Math.max(25,Math.min(85,48/(cam.z||1)));
  const key=[Math.floor(cam.x/10),Math.floor(cam.y/10),Math.round(span/8)].join(':');
  if(key!==this.factoryFxSelectionKey){
   this.factoryFxSelectionKey=key;
   this.factoryFxSelected=this.factoryFxSources.filter(p=>Math.abs(p.x-cam.x)<span&&Math.abs(p.z-cam.y)<span)
    .sort((a,b)=>Math.hypot(a.x-cam.x,a.z-cam.y)-Math.hypot(b.x-cam.x,b.z-cam.y)).slice(0,120);
  }
  let smoke=0,light=0,part=0;const d=fx.dummy;
  const box=(mesh,i,x,y,z,sx,sy,sz,yaw,color)=>{
   d.position.set(x,y,z);d.rotation.set(0,yaw,0);d.scale.set(sx,sy,sz);d.updateMatrix();mesh.setMatrixAt(i,d.matrix);
   mesh.setColorAt(i,fx.color.set(color));
  };
  for(const p of this.factoryFxSelected){
   if(!state.buildings.has(p.id))continue;
   const seed=hash(p.id,p.x),cycle=time+seed*7;
   if(p.kind==='steam')for(let k=0;k<6&&smoke<96;k++){
    const phase=(cycle*.20+k/6)%1,fade=Math.sin(phase*Math.PI),size=(.17+phase*.61)*fade;
    d.position.set(p.x+Math.sin(phase*3.1+seed)*.12,p.y+phase*1.30,p.z+phase*.17);
    d.quaternion.copy(this.camera.quaternion);d.scale.set(size,size*1.19,1);d.updateMatrix();fx.steam.setMatrixAt(smoke++,d.matrix);
   }
   if(p.kind==='fan')for(let k=0;k<3&&part<112;k++){
    const a=cycle*4.3+k*TAU/3;box(fx.parts,part++,p.x+Math.cos(a)*.08,p.y,p.z+Math.sin(a)*.08,.18,.023,.05,-a,'#b2c5c4');
   }
   if(p.kind==='beacon'&&light<160){
    const pulse=.035+.045*(.5+.5*Math.sin(cycle*4));box(fx.sparks,light++,p.x,p.y,p.z,pulse,.07,pulse,p.turn,'#ffc777');
   }
   if(p.kind==='weld'){
    const gate=(cycle%3.7)<.90;
    if(gate&&light<160)box(fx.sparks,light++,p.x,p.y,p.z,.07,.05,.065,p.turn,'#d6faff');
    if(gate)for(let k=0;k<7&&light<160;k++){
     const phase=(cycle*2.6+k/7)%1,a=k*2.399+seed;
     box(fx.sparks,light++,p.x+Math.cos(a)*phase*.19,p.y+.19*phase-.25*phase*phase,p.z+Math.sin(a)*phase*.17,.012,.025*(1-phase)+.005,.012,0,k%3?'#ffcc71':'#e7faff');
    }
   }
  }
  fx.steam.count=smoke;fx.sparks.count=light;fx.parts.count=part;
  for(const mesh of[fx.steam,fx.sparks,fx.parts]){mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 }

 // Read the real, final architecture batch, after model offsets and rotations.
 // Run once per building rebuild (not once per rendered frame).
 rebuildCapacityAnchors(batch,state,CATALOG){
  const anchors=new Map(),dummy=new THREE.Object3D(),bounds=new THREE.Box3();
  const eligible=new Set([...state.buildings.values()].filter(b=>['office','factory','shop','restaurant','mall','park','pub','casino','hotel'].includes(CATALOG[b.key]?.kind)).map(b=>b.id));
  for(const {geo,glow,items} of batch.data.values()){
   if(glow)continue;
   for(const p of items){
    if(!eligible.has(p.buildingId))continue;
    if(!geo.boundingBox)geo.computeBoundingBox();
    if(!geo.boundingBox||geo.boundingBox.isEmpty())continue;
    const old=anchors.get(p.buildingId);
    // A cheap upper bound avoids transforming most low components.
    const g=geo.boundingBox,rx=Math.max(Math.abs(g.min.x),Math.abs(g.max.x))*Math.abs(p.sx),ry=Math.max(Math.abs(g.min.y),Math.abs(g.max.y))*Math.abs(p.sy),rz=Math.max(Math.abs(g.min.z),Math.abs(g.max.z))*Math.abs(p.sz);
    if(old&&p.y+Math.hypot(rx,ry,rz)<old.y)continue;
    dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.rx,p.ry,p.rz);dummy.scale.set(p.sx,p.sy,p.sz);dummy.updateMatrix();
    bounds.copy(g).applyMatrix4(dummy.matrix);
    if(!Number.isFinite(bounds.max.y))continue;
    if(!old||bounds.max.y>old.y)anchors.set(p.buildingId,{x:(bounds.min.x+bounds.max.x)*.5,y:bounds.max.y,z:(bounds.min.z+bounds.max.z)*.5});
   }
  }
  this.buildingCapacityAnchors=anchors;this.capacityAnchorVersion=(this.capacityAnchorVersion||0)+1;
 }
 makeBuildings(state,CATALOG,KINDS){
  this.disposeGroup(this.buildingGroup);
  const batch=new Batch({detailGroups:true,lowDetail:this.graphicQuality==='low'});this.grandSignalLights=[];
  for(const building of state.buildings.values())this.building(batch,building,CATALOG,KINDS);
  this.rebuildCapacityAnchors(batch,state,CATALOG);
  this.buildingGroup.add(batch.build());
  this.factoryNightPulseMeshes=[];
  this.buildingGroup.traverse(mesh=>{
   if(mesh.userData?.factoryNightTier==='reactor')this.factoryNightPulseMeshes.push(mesh);
  });
  this.createFactoryEffects(batch.factoryEffects||[]);
  this.lastBuildingDetailLevel=null;
  this.lastNightVisibility=-1;
  // All newly constructed LED instanced meshes start invisible. A factory
  // added/rotated in steady darkness needs a forced glow visibility refresh.
  this.lastGlow=-1;
 }
 updateGrandSignals(){}

 createCars(){
  this.carModels=VEHICLE_TYPES.map((_,i)=>carGeometries(i));
  this.carSets=new Map();this.carDummy=new THREE.Object3D();this.carLightDummy=new THREE.Object3D();this.carTint=new THREE.Color();
  this.carContactShadowMesh=null;this.carContactShadowPoses=[];
  // Medium: silhouette + glass cabin. Far/Low: one tinted box; detailed models stay instanced.
  this.carLODSets=new Map();
  this.carViewMatrix=new THREE.Matrix4();this.carViewFrustum=new THREE.Frustum();this.carViewPoint=new THREE.Vector3();
  this.carLODStats={near:0,medium:0,far:0,culled:0};
 }
 ensureCarSet(kind,needed){
  const old=this.carSets.get(kind);if(old&&old.capacity>=needed)return old;
  if(old)for(const mesh of [old.body,old.trim,old.headlights,old.taillights,old.lightSpill]){
   this.scene.remove(mesh);mesh.material.dispose();mesh.dispose();
  }
  const capacity=Math.max(32,2**Math.ceil(Math.log2(Math.max(1,needed)))),geometry=this.carModels[kind];
  const body=new THREE.InstancedMesh(geometry.body,new THREE.MeshStandardMaterial({
   color:'#ffffff',roughness:kind===5?.23:kind===6?.27:.35,metalness:kind===4||kind===6?.23:.15
  }),capacity);
  const trim=new THREE.InstancedMesh(geometry.trim,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.20}),capacity);
  // Only instanced emissive lenses: NEVER a point light for every vehicle.
  const lightMesh=color=>new THREE.InstancedMesh(BOX,new THREE.MeshBasicMaterial({
   color,transparent:true,opacity:0,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending
  }),capacity*2);
  const headlights=lightMesh('#fff3d6'),taillights=lightMesh('#ff3d35');
  const lightSpill=new THREE.InstancedMesh(SOFT_LIGHT_GROUND,softLightMaterial('#fff0d1'),capacity);
  for(const mesh of [headlights,taillights,lightSpill]){
   mesh.frustumCulled=false;mesh.renderOrder=3;mesh.count=0;mesh.visible=false;
   mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(mesh);
  }
  for(const mesh of [body,trim]){
   // Dynamic vehicles no longer enter the expensive world shadow-map pass.
   mesh.castShadow=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.count=0;this.scene.add(mesh);
  }
  const created={capacity,body,trim,headlights,taillights,lightSpill};
  this.carSets.set(kind,created);this.lastNightVisibility=-1;return created;
 }
 ensureCarLODSet(level,needed){
  const old=this.carLODSets.get(level);
  if(old&&old.capacity>=needed)return old;
  if(old)for(const mesh of [old.body,old.roof].filter(Boolean)){
   this.scene.remove(mesh);mesh.material.dispose();mesh.dispose();
  }
  const capacity=Math.max(32,2**Math.ceil(Math.log2(Math.max(1,needed))));
  if(level==='roadTrainLow'||level==='taxiLow'){
   // Both special Low-poly fleets share the efficient two-mesh instancing
   // path; each type keeps its own cached premerged geometry.
   const lowModel=level==='taxiLow'
    ?(this.lowTaxiModel??=carGeometries(14))
    :(this.lowRoadTrainModel??=carGeometries(13));
   const body=new THREE.InstancedMesh(lowModel.body,
    new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.79,metalness:0}),capacity);
   const roof=new THREE.InstancedMesh(lowModel.trim,
    new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86,metalness:0}),capacity);
   for(const mesh of [body,roof]){
    mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(mesh);
   }
   const made={capacity,body,roof,tyreBottom:lowModel.tyreBottom};
   this.carLODSets.set(level,made);return made;
  }
  const body=new THREE.InstancedMesh(BOX,new THREE.MeshStandardMaterial({
   color:'#ffffff',roughness:.66,metalness:.05
  }),capacity);
  body.frustumCulled=false;body.castShadow=false;body.receiveShadow=false;
  body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(body);
  let roof=null;
  if(level==='medium'){
   roof=new THREE.InstancedMesh(BOX,new THREE.MeshStandardMaterial({
    color:'#36505e',roughness:.58
   }),capacity);
   roof.frustumCulled=false;roof.castShadow=false;roof.receiveShadow=false;
   roof.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(roof);
  }
  const made={capacity,body,roof};this.carLODSets.set(level,made);return made;
 }
 // One lightweight instanced ellipse per near ground vehicle. A single material,
 // no shadow casting, no new light, no effect on traffic or physical car poses.
 ensureCarContactShadows(needed){
  let mesh=this.carContactShadowMesh;
  if(mesh&&mesh.instanceMatrix.count>=needed)return mesh;
  if(mesh){this.scene.remove(mesh);mesh.material.dispose();mesh.dispose();}
  const capacity=Math.max(32,2**Math.ceil(Math.log2(Math.max(1,needed))));
  mesh=new THREE.InstancedMesh(CAR_CONTACT_SHADOW_GEO,
   new THREE.MeshBasicMaterial({color:'#17222b',transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide}),capacity);
  mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.count=0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  this.scene.add(mesh);this.carContactShadowMesh=mesh;this.carContactShadowPoses=[];
  return mesh;
 }
 updateCarContactShadows(items){
  if(this.graphicQuality==='low'||!this.light.castShadow||!items.length){
   if(this.carContactShadowMesh)this.carContactShadowMesh.count=0;
   return;
  }
  const mesh=this.ensureCarContactShadows(items.length),poses=this.carContactShadowPoses,d=this.carLightDummy;
  for(let i=0;i<items.length;i++){
   const car=items[i],old=poses[i];
   if(old&&this.sameCarPose(old,car)&&old.kind===car.kind)continue;
   const [length,width]=VEHICLE_STYLES[car.kind];
   d.position.set(car.x,(car.surfaceY??.105)+.004,car.z);
   d.rotation.set(0,-car.angle,0);
   d.scale.set(length*.53*VEHICLE_VISUAL_SCALE,1,width*.67*VEHICLE_VISUAL_SCALE);
   d.updateMatrix();mesh.setMatrixAt(i,d.matrix);
   this.dirtyCarInstances(mesh.instanceMatrix,i);
   poses[i]=car;
  }
  poses.length=items.length;mesh.count=items.length;
 }
 // Keep one pending upload range, including changes while a light mesh is hidden.
 // Moving cars precede parked cars, so unchanged parking suffixes stay on the GPU.
 dirtyCarInstances(attribute,index,count=1){
  const start=index*attribute.itemSize,end=start+count*attribute.itemSize;
  if(attribute.updateRanges.length){const range=attribute.updateRanges[0],last=Math.max(range.start+range.count,end);range.start=Math.min(range.start,start);range.count=last-range.start;}
  else attribute.addUpdateRange(start,end-start);
  attribute.needsUpdate=true;
 }
 sameCarPose(a,b){return !!a&&a.x===b.x&&a.z===b.z&&a.angle===b.angle&&a.altitude===b.altitude&&a.surfaceY===b.surfaceY;}
 // Model coordinates predate the raised road/parking surfaces. Anchor the
 // measured tyre bottom after scaling, rather than sinking the axle into them.
 carBaseY(car,tyreBottom=this.carModels[car.kind].tyreBottom){return (car.surfaceY??.105)+(car.altitude||0)-tyreBottom*VEHICLE_VISUAL_SCALE;}
 carSurfaceY(state,CATALOG,v,buildingId,x,z){
  const road=state.roads.get(v?.path?.[v.pos||0]),roadY=road?.links?.size===0?.122:.105,lotY=.071;
  let lot=buildingId;
  if(lot==null)switch(v?.phase){
   case 'parking_in':case 'air_land':lot=v.lotBuilding??v.toId;break;
   case 'departing':case 'parking_out':case 'air_lift':case 'warp_charge':lot=v.lotBuilding??v.fromId;break;
   case 'delivery_unload':lot=v.toId;break;
  }
  const b=state.buildings.get(lot),t=CATALOG[b?.key];if(!t)return roadY;
  if(buildingId!=null)return lotY;
  const incoming=v?.phase==='parking_in'||v?.phase==='air_land',access=b.access?.find(a=>incoming?a.entry:a.exit);
  const street=state.roads.get(access?.node),width=this.carRoadWidths?.[street?.type]??(street?.type==='large'?3.72:street?.type==='medium'?2.35:1.175);
  const rx=(access?.node??0)%300,rz=Math.floor((access?.node??0)/300);let outward,gap;
  switch(b.rotation||0){
   case 1:outward=b.x-x;gap=b.x-rx;break;
   case 2:outward=b.y-z;gap=b.y-rz;break;
   case 3:outward=x-b.x-t.plotHeight;gap=rx-b.x-t.plotHeight;break;
   default:outward=z-b.y-t.plotHeight;gap=rz-b.y-t.plotHeight;
  }
  // Match the existing sloped driveway: flat lot, then its short street lip.
  const end=access?Math.max(.06,gap-width/2+.035):.06;
  const blend=Math.max(0,Math.min(1,(outward+.08)/(end+.08)));
  return lotY+(roadY-lotY)*blend;
 }
 updateSimpleCars(level,items){
  const old=this.carLODSets.get(level);
  if(!items.length){
   if(old){old.body.count=0;if(old.roof)old.roof.count=0;}
   return;
  }
  const set=this.ensureCarLODSet(level,items.length),dummy=this.carDummy;
  set.lastCars??=[];
  for(let i=0;i<items.length;i++){
   const car=items[i],old=set.lastCars[i],moved=!this.sameCarPose(old,car),painted=!old||old.color!==car.color||old.kind!==car.kind;
   if(moved||!old||old.kind!==car.kind){
    dummy.rotation.set(0,-car.angle,0);
    if(level==='roadTrainLow'||level==='taxiLow'){
     // Dedicated low vehicle body + detail live in baked, instanced geometry.
     dummy.position.set(car.x,this.carBaseY(car,set.tyreBottom),car.z);
     dummy.scale.set(VEHICLE_VISUAL_SCALE,VEHICLE_VISUAL_SCALE,VEHICLE_VISUAL_SCALE);dummy.updateMatrix();
     set.body.setMatrixAt(i,dummy.matrix);this.dirtyCarInstances(set.body.instanceMatrix,i);
     set.roof.setMatrixAt(i,dummy.matrix);this.dirtyCarInstances(set.roof.instanceMatrix,i);
    }else{
     const [length,width,height,cabinX,cabinL,cabinH]=VEHICLE_STYLES[car.kind];
     const bottom=this.carModels[car.kind].tyreBottom,top=.163+height*.41,base=this.carBaseY(car);
     // The cheap solid includes the wheel silhouette down to the same contact
     // plane, so distant cars do not float or jump when their detail changes.
     dummy.position.set(car.x,(top+bottom)*.5*VEHICLE_VISUAL_SCALE+base,car.z);dummy.scale.set(length*VEHICLE_VISUAL_SCALE,(top-bottom)*VEHICLE_VISUAL_SCALE,width*.96*VEHICLE_VISUAL_SCALE);dummy.updateMatrix();
     set.body.setMatrixAt(i,dummy.matrix);this.dirtyCarInstances(set.body.instanceMatrix,i);
     if(set.roof){
      const cos=Math.cos(car.angle),sin=Math.sin(car.angle),silhouette=this.carModels[car.kind].lodCabin;
      const cx=silhouette?.x??cabinX,cy=silhouette?.y??(.165+height*.5+cabinH*.39);
      dummy.position.set(car.x+cx*VEHICLE_VISUAL_SCALE*cos,cy*VEHICLE_VISUAL_SCALE+base,car.z+cx*VEHICLE_VISUAL_SCALE*sin);
      dummy.scale.set((silhouette?.length??cabinL)*VEHICLE_VISUAL_SCALE,(silhouette?.height??cabinH*.78)*VEHICLE_VISUAL_SCALE,(silhouette?.width??width*.80)*VEHICLE_VISUAL_SCALE);dummy.updateMatrix();set.roof.setMatrixAt(i,dummy.matrix);this.dirtyCarInstances(set.roof.instanceMatrix,i);
     }
    }
   }
   if(painted){set.body.setColorAt(i,this.carTint.set(car.color));this.dirtyCarInstances(set.body.instanceColor,i);}
   set.lastCars[i]=car;
  }
  set.lastCars.length=items.length;set.body.count=items.length;if(set.roof)set.roof.count=items.length;
 }
 // Cache stationary parking geometry; appearance and visibility remain live.
 parkedCarPose(b,id){
  this.parkedPoseCache??=new WeakMap();
  let cache=this.parkedPoseCache.get(b);
  if(!cache||cache.x!==b.x||cache.y!==b.y||cache.rotation!==b.rotation||cache.key!==b.key||cache.slots!==b.parkingSlots){
   cache={x:b.x,y:b.y,rotation:b.rotation,key:b.key,slots:b.parkingSlots,indexes:new Map(),poses:new Map()};
   this.parkedPoseCache.set(b,cache);
  }
  let index=cache.indexes.get(id);
  if(index==null||b.parkingSlots[index]!==id){
   cache.indexes=new Map(b.parkingSlots.map((cid,i)=>[cid,i]));index=cache.indexes.get(id);
  }
  if(index==null)return null;
  if(!cache.poses.has(index))cache.poses.set(index,this.parking.parkingSlotPose(b,index));
  return cache.poses.get(index);
 }
 hideCars(){
  for(const set of this.carSets.values())for(const mesh of [set.body,set.trim,set.headlights,set.taillights,set.lightSpill])mesh.count=0;
  for(const set of this.carLODSets.values())for(const mesh of [set.body,set.roof])if(mesh)mesh.count=0;
  for(const mesh of this.carTechMeshes?.values()||[])mesh.count=0;
  if(this.carMarkerMesh)this.carMarkerMesh.count=0;
  if(this.carContactShadowMesh)this.carContactShadowMesh.count=0;
  if(this.carSelectionFrame)this.carSelectionFrame.visible=false;
  this.carIndicatorHits=[];this.carLODStats={near:0,medium:0,far:0,culled:0};
 }
 cars(state,vehiclePosition,CATALOG,vehicleTimeliness=null,selected=null,showDiamonds=true){
  // These arrays are consumed synchronously. Previous GPU poses keep immutable
  // car records, so only containers are reused, never those previous records.
  const buffers=this.carFrameBuffers??={groups:VEHICLE_TYPES.map(()=>[]),medium:[],far:[],roadTrainLow:[],taxiLow:[],indicators:[],techEffects:[],warpPoints:[],contactShadows:[]};
  const {groups,medium,far,roadTrainLow,taxiLow,indicators,techEffects,warpPoints,contactShadows}=buffers;
  for(const items of groups)items.length=0;
  for(const items of [medium,far,roadTrainLow,taxiLow,indicators,techEffects,warpPoints,contactShadows])items.length=0;
  this.parkedRenderCache??=new WeakMap();
  const frustum=this.carViewFrustum,point=this.carViewPoint,cam=this.cam;
  // Full detail for small fleets, including parked cars. Stop counting as soon
  // as the normal LOD policy applies; explicit Low quality keeps its own policy.
  let detailCount=state.vehicles.size;
  if(detailCount<100&&this.graphicQuality!=='low')for(const b of state.buildings.values()){detailCount+=b.parked.size;if(detailCount>=100)break;}
  const smallFleet=detailCount<100&&this.graphicQuality!=='low';
  if(this.carFrustumVersion!==this.cameraViewVersion||!this.carFrustumReady){
  frustum.setFromProjectionMatrix(this.carViewMatrix.multiplyMatrices(
   this.camera.projectionMatrix,this.camera.matrixWorldInverse));
   this.carFrustumVersion=this.cameraViewVersion;this.carFrustumReady=true;
  }
  const tanHalfFov=this.camera.isPerspectiveCamera?Math.tan(this.camera.fov*Math.PI/360):0;
  const centrePixelsPerUnit=this.camera.isPerspectiveCamera?this.h/(2*this.camera.position.distanceTo(point.set(cam.x,0,cam.y))*tanHalfFov):this.h/(this.camera.top-this.camera.bottom);
  this.carLODStats={near:0,medium:0,far:0,culled:0};
  const add=(x,z,angle,c,id,fallback,v=null,buildingId=null,altitude=0,parkedPose=null)=>{
   const tech=v?.vehicleTech??c?.vehicleTech??'normal';
   const cached=parkedPose&&this.parkedRenderCache.get(parkedPose);
   let car,kind,distance,upgraded,level;
   if(cached&&cached.view===this.cameraViewVersion&&cached.quality===this.graphicQuality&&cached.smallFleet===smallFleet&&cached.id===id&&cached.citizenId===c?.id&&cached.trait===c?.profile?.trait&&cached.tourist===c?.tourist&&cached.tech===tech&&cached.vehicleKind===v?.kind&&cached.axles===v?.delivery?.axles&&cached.fallback===fallback&&cached.car.x===x&&cached.car.z===z&&cached.car.angle===angle&&cached.car.altitude===altitude){
    ({car,kind,distance,upgraded,level}=cached);
   }else{
   point.set(x,.22+altitude,z);
   if(frustum.planes.some(plane=>plane.distanceToPoint(point)<-1.5)){
    this.carLODStats.culled++;return;
   }
   upgraded=Object.hasOwn(VEHICLE_TECH_COLORS,tech);
   kind=carClassFor(c,id,tech,v);car={x,z,angle,color:upgraded?VEHICLE_TECH_COLORS[tech]:carPaintFor(c,id,kind,fallback),kind,altitude,surfaceY:this.carSurfaceY(state,CATALOG,v,buildingId,x,z)};
   const pixelScale=this.camera.isPerspectiveCamera?this.h/(2*Math.max(.1,this.camera.position.distanceTo(point))*tanHalfFov):centrePixelsPerUnit;
   const apparentLength=VEHICLE_STYLES[kind][0]*VEHICLE_VISUAL_SCALE*pixelScale;
   distance=Math.hypot(x-(cam?.x??0),z-(cam?.y??0));
   // Very high never downgrades a visible car; medium downgrades sooner than v3.0.
   // Low uses the cheapest proxy at every distance, while preserving car picking.
   level=smallFleet?'near':
    v?.kind==='intercity'&&this.graphicQuality==='low'?'roadTrainLow':
    kind===8&&this.graphicQuality==='low'?'taxiLow':
    kind===8&&this.graphicQuality==='medium'&&distance>65*CAR_LOD_DISTANCE_SCALE?'taxiLow':
    kind===8?'near':
    v?.kind==='intercity'&&distance<135*CAR_LOD_DISTANCE_SCALE?'near':v?.kind==='delivery'&&distance<70*CAR_LOD_DISTANCE_SCALE?'near':upgraded?'near':this.graphicQuality==='veryHigh'?'near':
    this.graphicQuality==='low'?'far':
    apparentLength>=22/CAR_LOD_DISTANCE_SCALE&&distance<=Math.max(24,12/Math.max(.1,cam?.z??1))*CAR_LOD_DISTANCE_SCALE
     ?'near':apparentLength>=10/CAR_LOD_DISTANCE_SCALE?'medium':'far';
   if(parkedPose)this.parkedRenderCache.set(parkedPose,{view:this.cameraViewVersion,quality:this.graphicQuality,smallFleet,id,citizenId:c?.id,trait:c?.profile?.trait,tourist:c?.tourist,tech,vehicleKind:v?.kind,axles:v?.delivery?.axles,fallback,car,kind,distance,upgraded,level});
   }
   if(upgraded)techEffects.push({x,z,angle,altitude,tech,distance,kind,surfaceY:car.surfaceY});
   if(level==='near'){groups[kind].push(car);if(this.graphicQuality!=='low'&&altitude<.3)contactShadows.push(car);}
   else if(level==='medium')medium.push(car);
   else if(level==='roadTrainLow')roadTrainLow.push(car);
   else if(level==='taxiLow')taxiLow.push(car);
   else far.push(car);
   this.carLODStats[level==='roadTrainLow'||level==='taxiLow'?'far':level]++;
   const focused=selected?.kind==='vehicle'&&selected.id===v?.id||
    selected?.kind==='parked'&&selected.id===id;
   const status=showDiamonds&&!state.citizens.get(v?.citizenId??id)?.tourist?(vehicleTimeliness?.(v)||'green'):'green';
   if(focused||showDiamonds&&status!=='green')indicators.push({
    x,z,angle,kind,focused,altitude,surfaceY:car.surfaceY,
    status,
    selection:v?{kind:'vehicle',id:v.id,citizenId:v.citizenId}:{kind:'parked',id,buildingId}
   });
  };
  for(const v of state.vehicles.values()){
   if(v.phase==='warp_charge'&&v.airFrom&&v.airTo)warpPoints.push(v.airFrom,v.airTo);
   if(!['driving','stuck','parking_in','parking_out','delivery_unload','air_lift','air_cruise','air_land','warp_charge'].includes(v.phase)&&!(v.phase==='departing'&&v.lotPath))continue;
   const p=vehiclePosition(v);if(p)add(p.x-.5,p.y-.5,Math.atan2(Math.sin(p.angle)/.78,Math.cos(p.angle)),state.citizens.get(v.citizenId),v.citizenId??v.id,v.color,v,null,p.altitude||0);
  }
  for(const b of state.buildings.values()){
   const bounds=this.parking.buildingBounds?.(b);
   if(bounds){
    point.set(b.x+bounds.w/2,.22,b.y+bounds.h/2);
    const radius=Math.hypot(bounds.w,bounds.h)/2+1.5;
    if(frustum.planes.some(plane=>plane.distanceToPoint(point)<-radius))continue;
   }
   for(const id of b.parked){
   if(this.parking.parkingIsMoving(id))continue;
   const p=this.parkedCarPose(b,id);
   if(p)add(p.x-.5,p.y-.5,Math.atan2(Math.sin(p.angle)/.78,Math.cos(p.angle)),state.citizens.get(id),id,this.parking.citizenCarColor(id),state.vehicles.get(state.citizens.get(id)?.vehicleId),b.id,0,p);
   }
  }
  this.updateCarTechEffects(techEffects,warpPoints);
  this.updateCarIndicators(indicators,showDiamonds);
  this.updateSimpleCars('medium',medium);
  this.updateSimpleCars('far',far);
  this.updateSimpleCars('roadTrainLow',roadTrainLow);
  this.updateSimpleCars('taxiLow',taxiLow);
  this.updateCarContactShadows(contactShadows);
  for(let kind=0;kind<groups.length;kind++){
   const items=groups[kind],old=this.carSets.get(kind);
   if(!items.length){if(old){old.body.count=0;old.trim.count=0;old.headlights.count=0;old.taillights.count=0;old.lightSpill.count=0;}continue;}
   const set=this.ensureCarSet(kind,items.length);set.lastCars??=[];
   for(let i=0;i<items.length;i++){
    const car=items[i],old=set.lastCars[i],moved=!this.sameCarPose(old,car);
    if(!old||old.color!==car.color){set.body.setColorAt(i,this.carTint.set(car.color));this.dirtyCarInstances(set.body.instanceColor,i);}
    set.lastCars[i]=car;if(!moved)continue;
    const base=this.carBaseY(car);
    this.carDummy.position.set(car.x,base,car.z);this.carDummy.rotation.set(0,-car.angle,0);
    this.carDummy.scale.set(VEHICLE_VISUAL_SCALE,VEHICLE_VISUAL_SCALE,VEHICLE_VISUAL_SCALE);this.carDummy.updateMatrix();
    set.body.setMatrixAt(i,this.carDummy.matrix);set.trim.setMatrixAt(i,this.carDummy.matrix);
    const [length,width]=VEHICLE_STYLES[kind],cos=Math.cos(car.angle),sin=Math.sin(car.angle);
    for(const sign of [-1,1]){
     // Car model faces +X in local space; side offsets rotate with the body.
     const anchors=this.carModels[kind].lamps;
     for(const [mesh,localX,height,lateral] of [
      [set.headlights,anchors?.front.x??length*.5+.024,anchors?.front.y??.185,anchors?.side??width*.33],
      [set.taillights,anchors?.rear.x??-length*.5-.024,anchors?.rear.y??.170,width*.33]
     ]){
      const side=sign*lateral*VEHICLE_VISUAL_SCALE;
      this.carLightDummy.position.set(car.x+cos*localX*VEHICLE_VISUAL_SCALE-sin*side,height*VEHICLE_VISUAL_SCALE+base,car.z+sin*localX*VEHICLE_VISUAL_SCALE+cos*side);
      this.carLightDummy.rotation.set(0,-car.angle,0);
      this.carLightDummy.scale.set((mesh===set.headlights?.024:.018)*VEHICLE_VISUAL_SCALE,.037*VEHICLE_VISUAL_SCALE,.050*VEHICLE_VISUAL_SCALE);
      this.carLightDummy.updateMatrix();
      mesh.setMatrixAt(i*2+(sign+1)/2,this.carLightDummy.matrix);
     }
    }
    // One soft shared-texture pool, above the actual road surface, per car.
    // One transparent instanced box per car; no shadows or dynamic lights.
    const spillX=(length*.5+.40)*VEHICLE_VISUAL_SCALE;
    this.carLightDummy.position.set(car.x+cos*spillX,.158,car.z+sin*spillX);
    this.carLightDummy.rotation.set(0,-car.angle,0);
    this.carLightDummy.scale.set(((car.altitude||0)>1?.001:1.0)*VEHICLE_VISUAL_SCALE,1,.54*VEHICLE_VISUAL_SCALE);
    this.carLightDummy.updateMatrix();
    set.lightSpill.setMatrixAt(i,this.carLightDummy.matrix);
    for(const mesh of [set.body,set.trim,set.lightSpill])this.dirtyCarInstances(mesh.instanceMatrix,i);
    for(const mesh of [set.headlights,set.taillights])this.dirtyCarInstances(mesh.instanceMatrix,i*2,2);
   }
   set.lastCars.length=items.length;
   for(const mesh of [set.body,set.trim,set.lightSpill])mesh.count=items.length;
   for(const mesh of [set.headlights,set.taillights])mesh.count=items.length*2;
  }
 }
 // Per-theme GPU-instanced body sheen and three tapered light streaks.
 // No animated sprites, spherical particles, point lights or vehicle-state writes.
 ensureCarTechMesh(key,needed){
  let m=this.carTechMeshes?.get(key);
  if(needed===0)return m||null;
  if(m&&m.instanceMatrix.count>=needed)return m;
  if(m){this.scene.remove(m);m.material.dispose();m.dispose();}
  const cap=Math.max(16,2**Math.ceil(Math.log2(needed)));
  const [tech,layer='beam']=key.split(':'),beam=layer==='beam',glow=layer==='glow';
  const geometry=beam?CAR_WARP_BEAM:glow?this.carModels[9].body:CAR_TECH_STREAK;
  m=new THREE.InstancedMesh(geometry,new THREE.MeshBasicMaterial({
   color:VEHICLE_TECH_COLORS[tech]||VEHICLE_TECH_COLORS.warp,
   transparent:true,opacity:beam?.22:glow?.22:.44,
   blending:THREE.AdditiveBlending,depthWrite:false,depthTest:true,toneMapped:false,
   side:THREE.DoubleSide
  }),cap);
  m.count=0;m.visible=false;m.frustumCulled=false;m.renderOrder=4;
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  this.scene.add(m);
  if(!this.carTechMeshes)this.carTechMeshes=new Map();
  this.carTechMeshes.set(key,m);return m;
 }
 updateCarTechEffects(records,warpPoints){
  const d=this.carDummy;
  const groups={speed:[],smart:[],fly:[],warp:[]};
  for(const r of records)if(groups[r.tech])groups[r.tech].push(r);
  // Bound the expensive animated streaks; retain the F1 body and color for every upgraded vehicle.
  const streakLimit=this.graphicQuality==='low'?48:this.graphicQuality==='medium'?160:260;
  const time=Date.now()*.0018;
  for(const tech of Object.keys(groups)){
   const items=groups[tech],glow=this.ensureCarTechMesh(tech+':glow',items.length);
   if(glow){
    glow.count=items.length;glow.visible=items.length>0;
    for(let i=0;i<items.length;i++){
     const car=items[i],pulse=1.026+.013*Math.sin(time+i*.38);
     d.position.set(car.x,this.carBaseY(car)+.002,car.z);
     d.rotation.set(0,-car.angle,0);d.scale.set(pulse*VEHICLE_VISUAL_SCALE,pulse*VEHICLE_VISUAL_SCALE,pulse*VEHICLE_VISUAL_SCALE);d.updateMatrix();
     glow.setMatrixAt(i,d.matrix);
    }
    if(items.length)glow.instanceMatrix.needsUpdate=true;
   }
   // Closest cars receive brighter side and tail streaks without a particle swarm.
   const count=Math.min(items.length,streakLimit);
   const streak=this.ensureCarTechMesh(tech+':trail',count*3);
   if(!streak)continue;
   streak.count=count*3;streak.visible=count>0;
   // Sorting runs only for the small bounded effect set; simulation state stays untouched.
   const shown=items.length>count?items.slice().sort((a,b)=>a.distance-b.distance).slice(0,count):items;
   for(let i=0;i<shown.length;i++){
    const car=shown[i],cos=Math.cos(car.angle),sin=Math.sin(car.angle);
    const pulse=.94+.10*Math.sin(time*1.7+i*.73);
    for(let j=0;j<3;j++){
     const localX=j===2?-.46:-.29,localZ=j===2?0:(j===0?-.15:.15);
     d.position.set(car.x+(cos*localX-sin*localZ)*VEHICLE_VISUAL_SCALE,this.carBaseY(car)+.16*VEHICLE_VISUAL_SCALE,
      car.z+(sin*localX+cos*localZ)*VEHICLE_VISUAL_SCALE);
     d.rotation.set(0,-car.angle,0);d.scale.set(pulse*VEHICLE_VISUAL_SCALE,(j===2?.70:.86)*VEHICLE_VISUAL_SCALE,(j===2?.70:.85)*VEHICLE_VISUAL_SCALE);
     d.updateMatrix();streak.setMatrixAt(i*3+j,d.matrix);
    }
   }
   if(count)streak.instanceMatrix.needsUpdate=true;
  }
  // Original warp destination guide remains functional, now matching warp green.
  const beam=this.ensureCarTechMesh('warp:beam',warpPoints.length);
  if(beam){
   beam.count=warpPoints.length;beam.visible=warpPoints.length>0;
   for(let i=0;i<warpPoints.length;i++){
    const p=warpPoints[i];
    d.position.set(p.x-.5,3.5,p.y-.5);d.rotation.set(0,0,0);d.scale.set(.30,7,.30);
    d.updateMatrix();beam.setMatrixAt(i,d.matrix);
   }
   if(warpPoints.length)beam.instanceMatrix.needsUpdate=true;
  }
 }
 updateCarIndicators(records,showDiamonds=true){
  if(!this.camera||!this.cam||!this.h||!this.w)return;
  if(showDiamonds&&(!this.carMarkerMesh||this.carMarkerMesh.instanceMatrix.count<records.length)){
   if(this.carMarkerMesh){this.scene.remove(this.carMarkerMesh);this.carMarkerMesh.material.dispose();this.carMarkerMesh.geometry.dispose();this.carMarkerMesh.dispose();}
   const capacity=Math.max(32,2**Math.ceil(Math.log2(Math.max(1,records.length))));
   // One shared emoji atlas and one instanced draw; no per-car canvas or DOM nodes.
   if(!this.carEmotionTexture){
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
    const context=canvas.getContext('2d');context.clearRect(0,0,256,128);
    context.font='96px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';context.textAlign='center';context.textBaseline='middle';
    context.fillText('😥',64,64);context.fillText('😡',192,64);
    this.carEmotionTexture=new THREE.CanvasTexture(canvas);this.carEmotionTexture.colorSpace=THREE.SRGBColorSpace;
   }
   const geometry=new THREE.PlaneGeometry(1,1);
   geometry.setAttribute('emotionOffset',new THREE.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(THREE.DynamicDrawUsage));
   const material=new THREE.MeshBasicMaterial({map:this.carEmotionTexture,transparent:true,alphaTest:.05,depthTest:false,depthWrite:false,toneMapped:false});
   material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <uv_pars_vertex>','#include <uv_pars_vertex>\nattribute float emotionOffset;')
     .replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv.x=vMapUv.x*.5+emotionOffset*.5;');
   };
   material.customProgramCacheKey=()=>'car-emotion-atlas-v1';
   this.carMarkerMesh=new THREE.InstancedMesh(geometry,material,capacity);this.carMarkerMesh.frustumCulled=false;this.carMarkerMesh.renderOrder=6;this.carMarkerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(this.carMarkerMesh);
  }
  if(!this.carSelectionFrame){
   const box=new THREE.BoxGeometry(1,1,1),geometry=new THREE.EdgesGeometry(box);box.dispose();
   this.carSelectionFrame=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color:'#ffffff',transparent:true,opacity:.96,depthTest:false,depthWrite:false,toneMapped:false}));
   this.carSelectionFrame.renderOrder=5;this.carSelectionFrame.frustumCulled=false;this.scene.add(this.carSelectionFrame);
   this.carMarkerDummy=new THREE.Object3D();this.carMarkerTint=new THREE.Color();this.carMarkerPoint=new THREE.Vector3();
  }
  const mesh=this.carMarkerMesh,d=this.carMarkerDummy,up=new THREE.Vector3(0,1,0).applyQuaternion(this.camera.quaternion),pixels=Math.min(18,Math.max(12,this.cam.z*12))*2;
  const forward=new THREE.Vector3();this.camera.getWorldDirection(forward);const tanHalf=this.camera.isPerspectiveCamera?Math.tan(this.camera.fov*Math.PI/360):0;
  this.carIndicatorHits=[];this.carSelectionFrame.visible=false;let count=0;
  for(const record of records){
   const style=VEHICLE_STYLES[record.kind],roof=.18+style[2]/2+style[5]*1.08;
   if(record.focused){const frame=this.carSelectionFrame;frame.visible=true;frame.position.set(record.x,this.carBaseY(record)+roof/2+.035,record.z);frame.rotation.set(0,-record.angle,0);frame.scale.set(style[0]+.09,roof+.04,style[1]+.08);}
   if(!showDiamonds||!Object.hasOwn({orange:0,red:1},record.status))continue;
   const worldY=this.carBaseY(record)+roof+.025;
   const depth=(record.x-this.camera.position.x)*forward.x+(worldY-this.camera.position.y)*forward.y+(record.z-this.camera.position.z)*forward.z;
   const unit=this.camera.isPerspectiveCamera?2*Math.max(.1,depth)*tanHalf/this.h:(this.camera.top-this.camera.bottom)/this.h;
   d.position.set(record.x,worldY,record.z).addScaledVector(up,(pixels*.5+2)*unit);this.carMarkerPoint.copy(d.position).project(this.camera);
   const p=this.carMarkerPoint;if(p.x< -1.03||p.x>1.03||p.y< -1.03||p.y>1.03||p.z< -1||p.z>1)continue;
   d.quaternion.copy(this.camera.quaternion);d.scale.set(pixels*unit,pixels*unit,1);d.updateMatrix();mesh.setMatrixAt(count,d.matrix);
   mesh.geometry.getAttribute('emotionOffset').setX(count,record.status==='red'?1:0);count++;
   this.carIndicatorHits.push({x:(p.x+1)*this.w/2,y:(1-p.y)*this.h/2,radius:pixels*.6,selection:record.selection});
  }
  if(mesh){
   mesh.count=count;mesh.visible=showDiamonds&&count>0;
   if(showDiamonds){mesh.instanceMatrix.needsUpdate=true;mesh.geometry.getAttribute('emotionOffset').needsUpdate=true;}
  }
 }
 pickVehicleMarker(x,y){
  let selected=null,best=Infinity;for(const hit of this.carIndicatorHits||[]){const d=Math.hypot(x-hit.x,y-hit.y);if(d<=hit.radius&&d<best){best=d;selected=hit.selection;}}return selected;
 }
 createRoute(){this.routeLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#fff1a0',transparent:true,opacity:.95}));this.routeLine.renderOrder=4;this.scene.add(this.routeLine);}
 preview(state,hover,drag,tool,selected,CATALOG,ROADS,junction,checkBuilding,roadPreview=null,demolitionPreview=null){const key=[roadPreview?.key,demolitionPreview?.key,tool,hover?.x,hover?.y,hover?.rawX?.toFixed?.(2),hover?.rawY?.toFixed?.(2),hover?.snap,hover?.placement?.rotation,hover?.decorationRotation,hover?.landscape?.rotation,hover?.placement?.error,drag?.cells?.join(','),selected?.kind,selected?.id,selected?.record?.item?.x??selected?.record?.x,selected?.record?.item?.y??selected?.record?.y,state.landscapeVersion,state.version,state.buildings.size].join(':');if(key===this.previewKey)return;this.previewKey=key;this.disposeGroup(this.previewGroup);const boxes=[];const moving=drag?.landscape?.item||drag?.landscape||hover?.landscape?.item||hover?.landscape;if(moving&&hover){const b=new Batch(),px=hover.snap?hover.x+.5:Math.round((hover.rawX??hover.x+.5)*100)/100,pz=hover.snap?hover.y+.5:Math.round((hover.rawY??hover.y+.5)*100)/100;if(!this.decoration(b,px,pz,moving.kind,moving.rotation||0))this.tree(b,px,pz,1,moving.kind,'standard',moving.rotation||0);const ghost=b.build(false);ghost.traverse(o=>{if(o.material){o.material.transparent=true;o.material.opacity=.5;}});this.previewGroup.add(ghost);}if(hover&&CATALOG[tool]){const t=CATALOG[tool],check=hover.placement||checkBuilding(tool,hover.x,hover.y),ok=!check.error,ghost={key:tool,id:-1,x:hover.x,y:hover.y,rotation:check.rotation||0},bounds=this.parking.buildingBounds(ghost);boxes.push([hover.x+bounds.w/2,hover.y+bounds.h/2,bounds.w,bounds.h,ok?'#d9f788':'#ff947f']);const b=new Batch();this.building(b,ghost,CATALOG);const model=b.build(false);model.traverse(o=>{if(o.material){o.material.transparent=true;o.material.opacity=.52;}});this.previewGroup.add(model);}else if(roadPreview){
  const receiver={roadGroup:new THREE.Group(),signalGroup:new THREE.Group(),disposeGroup:this.disposeGroup,parking:this.parking};
  TrafficRenderer.prototype.makeRoads.call(receiver,roadPreview.state,ROADS,roadPreview.junction,true);
  // Opaque widened asphalt and its new lane markings sit above the old surface.
  const previewLift=roadPreview.upgrading?.12:.035;
  receiver.roadGroup.position.y=previewLift;receiver.signalGroup.position.y=previewLift;
  if(roadPreview.error)receiver.roadGroup.traverse(o=>{if(o.material){o.material.color.lerp(new THREE.Color('#f17065'),.55);}});
  this.previewGroup.add(receiver.roadGroup,receiver.signalGroup);
 }
 if(demolitionPreview){
  for(const pick of demolitionPreview.roads){const w=ROADS[pick.type].visualWidth||ROADS[pick.type].width;boxes.push([pick.node%300,Math.floor(pick.node/300),w,w,pick.main?'#3d3b38':'#281919',pick.main?.38:.68,true]);}
  const b=demolitionPreview.building;if(b)boxes.push([b.x+b.w/2,b.y+b.h/2,b.w,b.h,'#281919',.60,true]);
 }
 if(selected?.kind==='building'){const b=state.buildings.get(selected.id);if(b){const {w,h}=this.parking.buildingBounds(b);boxes.push([b.x+w/2,b.y+h/2,w,h,'#fff1a1']);}}
 if(selected?.kind==='landscape'){const item=selected.record?.item||selected.record;if(item){const small=COMPACT_DECORATION_KEYS.has(item.kind)||EXTRA_DECORATION_KEYS.has(item.kind)||/^(thai_|industrial_|temple_|landmark_)/.test(item.kind);const footprint=item.kind==='landmark_parliament'?9.8:(small?.75:1.8);boxes.push([item.x,item.y,footprint,item.kind==='landmark_parliament'?7.9:footprint,'#fff1a1']);}}
 if(hover&&(tool.startsWith('tree:')||tool==='treeRow'||tool==='treeBrush')){
  const x=hover.snap?hover.x+.5:Math.round((hover.rawX??hover.x+.5)*100)/100,z=hover.snap?hover.y+.5:Math.round((hover.rawY??hover.y+.5)*100)/100,i=hover.y*300+hover.x;
  if(hover.x>=0&&hover.y>=0&&hover.x<300&&hover.y<300){
   const batch=new Batch(),kind=tool.startsWith('tree:')?tool.slice(5):'shade';
   if(!this.decoration(batch,x,z,kind,hover.decorationRotation||0))this.tree(batch,x,z,kind==='shrub'?.65:1,kind,'standard',hover.decorationRotation||0);
   const ghost=batch.build(false);ghost.traverse(o=>{if(o.material){o.material.transparent=true;o.material.opacity=.50;}});this.previewGroup.add(ghost);
  }
 }
 if(selected?.kind==='road'&&junction(selected.id)>=3)boxes.push([selected.id%300,Math.floor(selected.id/300),2.4,2.4,'#fff1a1']);
 for(const [x,z,w,d,color,opacity=.22,overlay=false]of boxes){const plane=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,depthTest:!overlay}));plane.renderOrder=overlay?20:0;plane.rotation.x=-Math.PI/2;plane.position.set(x,.14,z);this.previewGroup.add(plane);const points=[new THREE.Vector3(x-w/2,.17,z-d/2),new THREE.Vector3(x+w/2,.17,z-d/2),new THREE.Vector3(x+w/2,.17,z+d/2),new THREE.Vector3(x-w/2,.17,z+d/2),new THREE.Vector3(x-w/2,.17,z-d/2)];this.previewGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color})));}
 }
 // A translucent, world-anchored Map Sheet preview. Uses one draw call for
 // the ground tint and at most two line calls; the terrain mesh is unchanged.
 // Existing roads/buildings remain above this thin layer. Visual-only patch:
 // no purchasing, no build restriction, no save schema changes.
 // Reference discs sit above terrain (0) and below the lowest plot paving (.019).
 // Depth testing keeps buildings, roads and parked cars visible over the circles.
 // Locator frames remain a separate visual layer.
 updatePlanningCoverage(coverage){
  if(!coverage?.data){if(this.planningCoverageGroup)this.planningCoverageGroup.visible=false;return;}
  const data=coverage.data,groundY=.012;
  if(this.planningCoverageSource!==data){
   if(!this.planningCoverageGroup){this.planningCoverageGroup=new THREE.Group();this.scene.add(this.planningCoverageGroup);}
   else this.disposeGroup(this.planningCoverageGroup);
   const group=this.planningCoverageGroup,dummy=new THREE.Object3D();
   const material=(color,opacity,underlay=false)=>new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthTest:underlay,depthWrite:false,toneMapped:false,side:THREE.DoubleSide,forceSinglePass:true});
   const disc=()=>new THREE.CircleGeometry(1,64).rotateX(-Math.PI/2);
   const circle=()=>new THREE.RingGeometry(.994,1,64).rotateX(-Math.PI/2);
   const square=()=>new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
   const frame=()=>new THREE.RingGeometry(.465,.5,4,1,Math.PI/4).rotateX(-Math.PI/2).scale(Math.SQRT2,1,Math.SQRT2);
   const batch=(points,geometry,color,opacity,order,round=false)=>{
    if(!points.length){geometry.dispose();return;}
    const underlay=round||order===42;
    const mesh=new THREE.InstancedMesh(geometry,material(color,opacity,underlay),points.length);
    mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.renderOrder=order;
    for(let i=0;i<points.length;i++){
     const p=points[i],radius=p.radius??data.radius;dummy.position.set(p.x,underlay?groundY:.18,p.z);
     dummy.scale.set(round?radius:p.w+.3,1,round?radius:p.h+.3);
     dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;group.add(mesh);
   };
   batch(data.targets,disc(),'#174fbb',.10,40,true);
   batch(data.targets,circle(),'#398bff',.88,41,true);
   batch(data.targets,square(),'#3182ff',.10,42);
   batch(data.targets,frame(),'#5da6ff',.92,43);
   batch(data.homes,square(),'#2ae18b',.15,44);
   batch(data.homes,frame(),'#36e58c',.90,45);
   const previewFill=new THREE.Mesh(disc(),material('#174fbb',.10,true)),previewRing=new THREE.Mesh(circle(),material('#91c4ff',.95,true));
   for(const [i,mesh]of [previewFill,previewRing].entries()){
    mesh.castShadow=false;mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.renderOrder=46+i;
    mesh.scale.set(data.radius,1,data.radius);mesh.visible=false;group.add(mesh);
   }
   this.planningCoverageFillMaterials=group.children.filter(mesh=>mesh.renderOrder===40).map(mesh=>mesh.material);
   this.planningCoverageFillMaterials.push(previewFill.material);this.planningCoverageOpacity=NaN;
   this.planningCoveragePreview=[previewFill,previewRing];this.planningCoveragePreviewKey='';
   this.planningCoverageSource=data;
  }
  this.planningCoverageGroup.visible=true;
  const opacity=Math.max(.02,Math.min(.8,Number.isFinite(coverage.opacity)?coverage.opacity:.10));
  if(opacity!==this.planningCoverageOpacity){
   for(const material of this.planningCoverageFillMaterials)material.opacity=opacity;
   this.planningCoverageOpacity=opacity;
  }
  const p=coverage.preview,key=p?p.x+':'+p.z+':'+(p.radius??data.radius):'none';
  if(this.planningCoveragePreviewKey!==key){
   for(const mesh of this.planningCoveragePreview){mesh.visible=!!p;if(p){mesh.position.set(p.x,groundY,p.z);const radius=p.radius??data.radius;mesh.scale.set(radius,1,radius);}}
   this.planningCoveragePreviewKey=key;
  }
 }
 
 updateMapCover(mapCover,state){
  if(!mapCover)return;
  const key=state.city+':'+mapCover.key;
  if(this.mapCoverKey===key&&this.mapCoverSource===state)return;
  this.mapCoverSource=state;this.mapCoverKey=key;
  if(!this.mapCoverGroup){this.mapCoverGroup=new THREE.Group();this.scene.add(this.mapCoverGroup);}
  else this.disposeGroup(this.mapCoverGroup);
  const size=mapCover.size,opened=mapCover.opened,n=300/size;
  const edgePoints=[],freeEdges=[];
  // Uniform-sized mask texels represent 25x25 sheet unlocks; no extra depth layers.
  const pixels=this.mapSheetMaskTexture.image.data;
  for(let ty=0;ty<n;ty++)for(let tx=0;tx<n;tx++){
   const k=(ty*n+tx)*4;
   pixels[k]=opened.has(tx+':'+ty)?0:255;
   pixels[k+1]=0;pixels[k+2]=0;pixels[k+3]=255;
  }
  this.mapSheetMaskTexture.needsUpdate=true;
  // Mirrors game.js isPhuketWaterTile: Phang Nga scenery and sea cannot be sold.
  const land=(x,z)=>state.city!=='phuket'||this.islandOutward(x,z)<=-1.2;
  const segment=(out,x0,z0,x1,z1,y)=>out.push(x0,y,z0,x1,y,z1);
  const edge=(out,x0,z0,x1,z1,y)=>{
   if(state.city!=='phuket')return segment(out,x0,z0,x1,z1,y);
   const length=Math.hypot(x1-x0,z1-z0),steps=Math.ceil(length);
   for(let i=0;i<steps;i++){
    const a=i/steps,b=(i+1)/steps,m=(a+b)/2;
    if(land(x0+(x1-x0)*m,z0+(z1-z0)*m))
     segment(out,x0+(x1-x0)*a,z0+(z1-z0)*a,x0+(x1-x0)*b,z0+(z1-z0)*b,y);
   }
  };
  for(let ty=0;ty<n;ty++)for(let tx=0;tx<n;tx++){
   const id=tx+':'+ty,x=tx*size,z=ty*size;
   if(opened.has(id))continue;
   // Only thin sheet boundaries, not a dense grid inside each sheet.
   if(ty===0||!opened.has(tx+':'+(ty-1)))edge(edgePoints,x,z,x+size,z,.060);
   else edge(freeEdges,x,z,x+size,z,.063);
   if(tx===0||!opened.has((tx-1)+':'+ty))edge(edgePoints,x,z,x,z+size,.060);
   else edge(freeEdges,x,z,x,z+size,.063);
   if(ty===n-1)edge(edgePoints,x,z+size,x+size,z+size,.060);
   else if(opened.has(tx+':'+(ty+1)))edge(freeEdges,x,z+size,x+size,z+size,.063);
   if(tx===n-1)edge(edgePoints,x+size,z,x+size,z+size,.060);
   else if(opened.has((tx+1)+':'+ty))edge(freeEdges,x+size,z,x+size,z+size,.063);
  }
  const lines=(points,color,opacity)=>{
   if(!points.length)return;
   const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
   const line=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false}));
   line.userData.mapCoverBaseOpacity=opacity;this.mapCoverGroup.add(line);
  };
  lines(edgePoints,'#ecf4e9',.21);
  lines(freeEdges,'#c2f4d1',.42);
 }
 render({state,cam,mapCover,hover,drag,roadPreview,demolitionPreview=null,tool,selected,heat,debug,follow,CATALOG,ROADS,KINDS,junction,vehiclePosition,vehicleTimeliness,signalColor,checkBuilding,parking,showCarDiamonds=true,planningCoverage=null}){this.parking=parking;this.updateCamera(cam);if(this.city!==state.city||this.lastState!==state){this.terrain(state.city,state.entryLayout==='north-single-v1');this.lastState=state;this.roadKey='';this.buildKey='';}this.updateMapCover(mapCover,state);
 // Fade distant one-pixel sheet boundaries to prevent subpixel crawling.
 if(this.mapCoverGroup){const fade=.25+.75*Math.max(0,Math.min(1,(cam.z-.23)/.45));for(const line of this.mapCoverGroup.children)if(line.userData.mapCoverBaseOpacity!=null)line.material.opacity=line.userData.mapCoverBaseOpacity*fade;}
 const buildKey=state.buildings.size+':'+(state.buildingVisualVersion||0);
 // A purchased AI upgrade does not increment the road layout version: refresh its poles immediately.
 const signature=this.smartSignalSignature;
 if(!signature||signature.state!==state||signature.signals!==state.signals||signature.size!==state.signals.size||signature.version!==state.version||signature.revision!==(state.signalVisualRevision||0)){
  this.smartSignalSignature={state,signals:state.signals,size:state.signals.size,version:state.version,revision:state.signalVisualRevision||0,key:[...state.signals].filter(([node,setting])=>setting.mode==='smart'&&state.roads.has(node)).map(([node])=>node).sort((a,b)=>a-b).join(',')};
 }
 const smartSignalKey=this.smartSignalSignature.key;
 const roadKey=[state.version,state.roads.size,heat,buildKey,smartSignalKey].join(':');if(roadKey!==this.roadKey){this.roadKey=roadKey;this.makeRoads(state,ROADS,junction);}if(buildKey!==this.buildKey){this.buildKey=buildKey;this.makeBuildings(state,CATALOG,KINDS);}if(this.graphicQuality==='low'){this.treeGroup.visible=false;}
 else{this.treeGroup.visible=true;this.trees(state,cam);}
 // Skip all vehicle pose, instance and effect preparation in map-only mode.
 if(heat)this.hideCars();
 else this.cars(state,vehiclePosition,CATALOG,vehicleTimeliness,selected,showCarDiamonds);
  this.preview(state,hover,drag,tool,selected,CATALOG,ROADS,junction,checkBuilding,roadPreview,demolitionPreview);
  this.updatePlanningCoverage(planningCoverage);
 this.updateSignals(signalColor);this.updateAISignalGlow(state);this.updateGrandSignals();this.updateWeatherLight(state);
 this.updateBuildingDetailLOD(cam);
 const visualNow=performance.now()*.001;
 if(this.landscapeClock)this.landscapeClock.value=visualNow;
 this.updateFactoryEffects(state,cam,visualNow);
 if(heat){if(!this.heatGroup){this.heatGroup=new THREE.Group();this.scene.add(this.heatGroup);}if(!this.heatAt||state.time-this.heatAt>1){this.heatAt=state.time;this.disposeGroup(this.heatGroup);const b=new Batch();for(const[i,r]of state.roads){if(r.load<.1&&r.wait<.1)continue;const color=r.wait>3?'#ce6156':r.wait>.5?'#eda858':'#92c77b';b.box(color,i%300,.13,Math.floor(i/300),ROADS[r.type].width*.92,.018,.9);}this.heatGroup.add(b.build(false));}this.heatGroup.visible=true;}else if(this.heatGroup)this.heatGroup.visible=false;
 // The shared screen overlay draws the exact remaining lane/parking route.
 this.routeLine.visible=false;
 if(debug||ROADS[tool]||CATALOG[tool]||tool.startsWith('tree:')||tool==='treeRow'||tool==='treeBrush'||tool==='eraseTree'){if(!this.grid){this.grid=new THREE.GridHelper(80,80,'#dfefba','#d0e0a0');this.grid.material.transparent=true;this.grid.material.opacity=.2;this.grid.position.y=.125;this.scene.add(this.grid);}this.grid.visible=true;this.grid.position.x=Math.round(cam.x);this.grid.position.z=Math.round(cam.y);}else if(this.grid)this.grid.visible=false;
 this.renderer.render(this.scene,this.camera);
 }
}




/** Studio-only adapter: captures the original renderer batch without starting the game. */
export function captureStudioBuilding(key,CATALOG,KINDS,parking){
 const t=CATALOG[key];if(!t)throw Error('Unknown building');
 const b={key,id:1,x:0,y:0,rotation:0};
 const context=Object.create(TrafficRenderer.prototype);
 context.graphicQuality='medium';context.parking=parking;
 const visual=new Batch(), ground=new Batch();
 context.parkingLot(ground,b);
 // Keep all parking visuals locked in their own batch.
 context.parkingLot=()=>{};
 context.buildingOriginal(visual,b,CATALOG,KINDS);
 const geometries=new Map(), ids=new Map();
 function parts(batch,layer){
  const out=[];
  for(const group of batch.data.values()){
   if(!ids.has(group.geo)){const id='g'+ids.size;ids.set(group.geo,id);geometries.set(id,group.geo);}
   for(const item of group.items)out.push({id:layer+'-'+out.length,geometry:ids.get(group.geo),layer,role:layer==='functional'?'parking_surface':'architecture',color:group.color,finish:group.finish,glow:!!group.glow,x:item.x,y:item.y,z:item.z,sx:item.sx,sy:item.sy,sz:item.sz,rx:item.rx,ry:item.ry,rz:item.rz});
  }
  return out;
 }
 const locked=parts(ground,'functional'),editable=parts(visual,'visual');
 // A shared box shape for adding components and drawing overlays.
 if(!ids.has(BOX)){ids.set(BOX,'g'+ids.size);geometries.set(ids.get(BOX),BOX);}
 return {locked,editable,geometries,box:ids.get(BOX),effects:visual.factoryEffects||[]};
}
