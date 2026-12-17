// Perspective ground homography. Optional static texture + dynamic overlay.
// Supports world-space ground sampling (rotate/tilt/pan on GPU without redrawing)
// while keeping existing LAB callers backward compatible.
export function createGroundWarp(onChange=()=>{}){
  const canvas=document.createElement('canvas');let gl=null,program,uniforms,groundTex,carTex,aniso=null,maxAniso=1,maxTex=4096;
  function initialize(){
    try{
      gl=canvas.getContext('webgl2',{alpha:true,antialias:false,preserveDrawingBuffer:true});
      if(!gl)return;
      maxTex=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE)||4096);
      aniso=gl.getExtension('EXT_texture_filter_anisotropic')||gl.getExtension('WEBKIT_EXT_TEXTURE_FILTER_ANISOTROPIC')||gl.getExtension('MOZ_EXT_TEXTURE_FILTER_ANISOTROPIC');
      maxAniso=aniso?Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)||1):1;
      program=gl.createProgram();
      const vert=`#version 300 es
        void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
      const frag=`#version 300 es
        precision highp float;
        uniform sampler2D image,overlay;
        uniform vec2 size,deviceSize,sourceSize,sourceOrigin,overlaySize,overlayOrigin,waterRange;
        uniform vec2 worldCenter,worldOrigin,worldSize,worldYaw,worldScale;
        uniform float slope;uniform int useOverlay,useWater,useWorld;
        out vec4 color;
        vec4 sampleRect(sampler2D tex,vec2 p,vec2 origin,vec2 extent){
          vec2 uv=(p-origin)/extent;
          vec4 c=texture(tex,uv);
          if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(0.);
          return c;
        }
        void main(){
          vec2 p=vec2(gl_FragCoord.x/deviceSize.x,1.-gl_FragCoord.y/deviceSize.y)*size-size*.5;
          vec2 planeOffset=p/(1.+p.y*slope);
          vec2 planePoint=size*.5+planeOffset;
          vec4 g;
          if(useWorld==1){
            vec2 uvPlane=planeOffset/worldScale;
            vec2 worldPos=worldCenter+vec2(worldYaw.x*uvPlane.x+worldYaw.y*uvPlane.y,-worldYaw.y*uvPlane.x+worldYaw.x*uvPlane.y);
            g=sampleRect(image,worldPos,worldOrigin,worldSize);
          }else{
            // The projected play cache already matches the viewing plane.
            // Sample its base level directly, like the original LAB raster,
            // instead of blurring lane markings with another mipmap pass.
            vec2 uv=(planePoint-sourceOrigin)/sourceSize;
            g=useWater==1?textureLod(image,uv,0.0):sampleRect(image,planePoint,sourceOrigin,sourceSize);
          }
          if(useWater==1){vec3 water=mix(vec3(82.,127.,146.),vec3(129.,180.,180.),clamp((planePoint.y-waterRange.x)/waterRange.y,0.,1.))/255.;g=vec4(g.rgb+water*(1.-g.a),1.);}
          if(useOverlay==1){vec4 o=sampleRect(overlay,planePoint,overlayOrigin,overlaySize);g=o+g*(1.-o.a);}
          color=g;
        }`;
      for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
        const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(program,sh);
      }
      gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
      uniforms=Object.fromEntries(['image','overlay','size','deviceSize','sourceSize','sourceOrigin','overlaySize','overlayOrigin','waterRange','worldCenter','worldOrigin','worldSize','worldYaw','worldScale','slope','useOverlay','useWater','useWorld'].map(n=>[n,gl.getUniformLocation(program,n)]));
      function makeTexture(unit,mipmap){
        const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,tex);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mipmap?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        if(mipmap&&aniso&&maxAniso>1)gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,maxAniso);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
        if(mipmap)gl.generateMipmap(gl.TEXTURE_2D);
        return {tex,unit,w:1,h:1,source:null,revision:undefined,mipmap};
      }
      groundTex=makeTexture(0,true);carTex=makeTexture(1,false);
      gl.uniform1i(uniforms.image,0);gl.uniform1i(uniforms.overlay,1);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    }catch(e){console.warn('Perspective ground fallback',e);gl=null;}
  }
  function upload(t,source,revision){
    gl.activeTexture(gl.TEXTURE0+t.unit);gl.bindTexture(gl.TEXTURE_2D,t.tex);
    let uploaded=false;
    if(t.w!==source.width||t.h!==source.height){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);t.w=source.width;t.h=source.height;uploaded=true;
    }else if(revision===undefined||t.source!==source||t.revision!==revision){
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);uploaded=true;
    }
    if(uploaded&&t.mipmap)gl.generateMipmap(gl.TEXTURE_2D);
    t.source=source;t.revision=revision;
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();gl=null;onChange();});
  canvas.addEventListener('webglcontextrestored',()=>{initialize();onChange();});
  initialize();
  const draw=(ctx,source,rect,w,h,dpr,tilt,options={})=>{
    const {revision,overlay,waterRect,world}=options;
    const W=Math.round(w*dpr),H=Math.round(h*dpr),slope=Math.sqrt(Math.max(0,1-tilt*tilt))*2*Math.tan(35*Math.PI/360)/(h*tilt);
    ctx.save();ctx.resetTransform();
    if(gl&&!gl.isContextLost()){
      if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
      gl.viewport(0,0,W,H);gl.useProgram(program);
      upload(groundTex,source,revision);
      if(overlay)upload(carTex,overlay.source);
      gl.uniform2f(uniforms.size,w,h);gl.uniform2f(uniforms.deviceSize,W,H);
      gl.uniform1i(uniforms.useWorld,world?1:0);
      if(world){
        gl.uniform2f(uniforms.worldCenter,world.center.x,world.center.y);
        gl.uniform2f(uniforms.worldOrigin,world.origin.x,world.origin.y);
        gl.uniform2f(uniforms.worldSize,world.size.x,world.size.y);
        gl.uniform2f(uniforms.worldYaw,Math.cos(world.yaw),Math.sin(world.yaw));
        gl.uniform2f(uniforms.worldScale,world.scale,world.scale*tilt);
      }else{
        gl.uniform2f(uniforms.sourceSize,rect.w,rect.h);gl.uniform2f(uniforms.sourceOrigin,rect.x,rect.y);
      }
      gl.uniform1i(uniforms.useOverlay,overlay?1:0);gl.uniform1i(uniforms.useWater,waterRect?1:0);
      if(overlay){gl.uniform2f(uniforms.overlaySize,overlay.rect.w,overlay.rect.h);gl.uniform2f(uniforms.overlayOrigin,overlay.rect.x,overlay.rect.y);}
      if(waterRect)gl.uniform2f(uniforms.waterRange,waterRect.y,waterRect.h);
      gl.uniform1f(uniforms.slope,slope);gl.drawArrays(gl.TRIANGLES,0,3);
      if(!gl.isContextLost()){ctx.drawImage(canvas,0,0);ctx.restore();return;}
    }
    // Canvas-only fallback: same composition, clipped strips for cropped cars.
    const factor=y=>1/(1+(y-h/2)*slope),fy=y=>h/2+(y-h/2)*factor(y);
    const strip=(src,r,x,y,ww,hh,py,end)=>{
      const sx=src.width/r.w,sy=src.height/r.h;
      ctx.drawImage(src,(x-r.x)*sx,(y-r.y)*sy,ww*sx,hh*sy,0,py,W,end-py);
    };
    for(let py=0;py<H;py+=4){
      const end=Math.min(H,py+4),a=py*h/H,b=end*h/H,d=factor((a+b)/2),x=w/2-w*d/2,y=fy(a),hh=fy(b)-y,ww=w*d;
      if(waterRect){const q=Math.max(0,Math.min(1,((y+hh/2)-waterRect.y)/waterRect.h));ctx.fillStyle='rgb('+[82+47*q,127+53*q,146+34*q].map(Math.round).join(',')+')';ctx.fillRect(0,py,W,end-py);}
      strip(source,rect,x,y,ww,hh,py,end);
      if(overlay&&x<overlay.rect.x+overlay.rect.w&&x+ww>overlay.rect.x&&y<overlay.rect.y+overlay.rect.h&&y+hh>overlay.rect.y)strip(overlay.source,overlay.rect,x,y,ww,hh,py,end);
    }
    ctx.restore();
  };
  draw.supportsWorld=()=>!!(gl&&!gl.isContextLost());
  draw.maxTextureSize=()=>maxTex;
  return draw;
}
