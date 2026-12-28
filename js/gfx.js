// Rendering core: colour management, sky, reflections, HDR image, ambient occlusion, bloom and tone curve.
// Loaded after three.js (r128) and before the page's own script, which calls GFX.init(), GFX.light() and GFX.render().
(function(){
'use strict';
const T=THREE,GFX=window.GFX={q:'med',ready:false};

// ---- linear workflow ----
// Colours in the page are written as sRGB (hex numbers, CSS strings, canvas pictures). Light only adds up correctly in linear
// space, so colours and pictures are converted on the way in, and the finished frame back to sRGB on the way out.
const toL=v=>v<.04045?v*.0773993808:Math.pow(v*.9478672986+.0521327014,2.4),toS=v=>v<.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055;
GFX.toL=toL;GFX.toS=toS;
{const P=T.Color.prototype,hex=P.setHex,sty=P.setStyle,lin=c=>{c.r=toL(c.r);c.g=toL(c.g);c.b=toL(c.b);return c},b=v=>Math.round(Math.min(1,Math.max(0,toS(v)))*255);
  P.setHex=function(h){return lin(hex.call(this,h))};
  P.setStyle=function(s){sty.call(this,s);return/^\s*(#|rgb|hsl)/i.test(s)?lin(this):this};   // named colours already went through setHex
  P.getHex=function(){return b(this.r)<<16^b(this.g)<<8^b(this.b)};
  const CT=T.CanvasTexture;
  T.CanvasTexture=class extends CT{constructor(...a){super(...a);this.encoding=T.sRGBEncoding}}}

// ---- tone curve ----
// Leaves everything up to 0.8 as it is, so club colours and text keep their values, and rolls brighter light off softly
// (the shape of the Khronos PBR Neutral curve, without its offset for the darkest tones).
const TONE=`vec3 gfxTone(vec3 c){float p=max(c.r,max(c.g,c.b));if(p<.8)return c;float n=1.-.04/(p-.6);c*=n/p;return mix(vec3(n),c,1./(.12*(p-n)+1.));}`;
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',TONE+'\nvec3 CustomToneMapping( vec3 color ) { return gfxTone( toneMappingExposure * color ); }');

// ---- sky ----
const SU=GFX.skyU={uTop:{value:new T.Color()},uHor:{value:new T.Color()},uGnd:{value:new T.Color()},uSun:{value:new T.Vector3(0,1,0)},uSunC:{value:new T.Color()},
  uMoon:{value:new T.Vector3(-.45,.5,-.74).normalize()},uNight:{value:0},uDisc:{value:1}};
GFX.SKYF=`uniform vec3 uTop,uHor,uGnd,uSun,uSunC,uMoon;uniform float uNight,uDisc;
float sH(vec3 p){p=fract(p*.3183099+vec3(.1,.2,.3));p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
vec3 skyCol(vec3 d){float h=d.y,k=pow(clamp(1.-max(h,0.),0.,1.),3.2);
  vec3 c=mix(uTop,uHor,k);float s=max(dot(d,uSun),0.);
  c+=uSunC*(.10*pow(s,6.)*(k*.7+.3)+.35*pow(s,64.));
  if(h<0.)c=mix(c,uGnd,smoothstep(0.,-.12,h));return c;}
vec3 skyLights(vec3 d){vec3 c=vec3(0.);if(d.y<-.02)return c;float s=dot(d,uSun);
  c+=uSunC*18.*smoothstep(.99985,.99994,s);
  if(uNight>.01){float m=dot(d,uMoon);c+=vec3(.95,.97,1.)*uNight*(1.4*smoothstep(.99978,.99986,m)*(.75+.25*sin(d.x*900.)*sin(d.y*700.))+.05*pow(max(m,0.),220.));
    vec3 q=d*170.,i=floor(q),f=fract(q)-.5;float r=sH(i);if(r>.9875){float a=smoothstep(.34,.0,length(f-(vec3(sH(i+7.),sH(i+13.),sH(i+19.))-.5)*.4));c+=vec3(1.,.95+.05*r,.9+.1*sH(i+3.))*a*a*uNight*(.25+1.3*sH(i+31.))*smoothstep(.0,.25,d.y);}}
  return c;}`;
const skyMat=(lights)=>{const X=window.WX&&WX.SKYX;return new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:SU,
  vertexShader:'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*100.,1.);gl_Position=p.xyww;}',
  fragmentShader:`varying vec3 vD;${GFX.SKYF}${X||''}void main(){vec3 d=normalize(vD);vec3 c=skyCol(d);${X?`vec4 cl=cloudAt(d);${lights?'c+=skyLights(d)*pow(1.-cl.a,3.);':''}c=c*(1.-cl.a)+cl.rgb;c=mix(c,uMist.rgb,uMist.a*(1.-.45*smoothstep(.1,.9,d.y)));`:lights?'c+=skyLights(d);':''}gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`})};
let R=null,pm=null,envRT=null,envScene=null,envDirty=true,envT=-1e9;
const envMats=[];GFX.envK=1;
// materials that mirror the surroundings register here; k: how much of the sky they see
GFX.env=(m,k=1)=>{m.userData.envK=k;m.envMapIntensity=k*GFX.envK;if(envRT)m.envMap=envRT.texture;if(!envMats.includes(m))envMats.push(m);return m};
function envUpdate(){envDirty=false;envT=performance.now();const o=pm.fromScene(envScene,.015,.1,300);
  envMats.forEach(m=>{if(m.userData.noEnv)return;const first=!m.envMap;m.envMap=o.texture;if(first)m.needsUpdate=true});if(envRT)envRT.dispose();envRT=o}
GFX.envNow=()=>envUpdate();GFX.envTex=()=>envRT&&envRT.texture;GFX.envSoon=()=>{envDirty=true};

// ---- HDR frame and effects ----
const HF=T.HalfFloatType,mkRT=(w,h,o)=>new T.WebGLRenderTarget(w,h,Object.assign({type:HF,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,stencilBuffer:false,generateMipmaps:false},o));
const FS=new T.Scene(),FC=new T.OrthographicCamera(-1,1,1,-1,0,1),FM=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3)));FM.frustumCulled=false;FS.add(FM);
const pass=(frag,u,o)=>new T.RawShaderMaterial(Object.assign({glslVersion:T.GLSL3,depthTest:false,depthWrite:false,toneMapped:false,uniforms:u,
  vertexShader:'in vec3 position;out vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'precision highp float;precision highp int;in vec2 vUv;out vec4 oC;\n'+frag},o));
GFX.pass=pass;GFX.draw=(m,rt)=>{FM.material=m;R.setRenderTarget(rt||null);R.render(FS,FC)};
const V2=()=>new T.Vector2();
const DEPTH=GFX.DEPTH=`uniform sampler2D tD;uniform vec4 uProj;uniform vec2 uNF;   // uProj: tan(fov/2)*aspect, tan(fov/2)
float linZ(float d){float n=uNF.x,f=uNF.y;return 2.*n*f/(f+n-(d*2.-1.)*(f-n));}
vec3 vpos(vec2 uv){float z=linZ(texture(tD,uv).r);return vec3((uv*2.-1.)*uProj.xy*z,-z);}`;
const camU=GFX.camU={tD:{value:null},uProj:{value:new T.Vector4()},uNF:{value:V2()}};
let hdr=null,ao=null,ao2=null,mips=[],W=0,H=0;
const aoU=Object.assign({tC:{value:null},uPx:{value:V2()},uR:{value:1.5}},camU);
// ambient occlusion from the depth picture: short steps round each point ask how much of the open side is covered.
// On High the same steps also pick up the colour of what covers it: one bounce of coloured light near contacts.
const aoFrag=(n,gi)=>`${DEPTH}uniform sampler2D tC;uniform vec2 uPx;uniform float uR;
void main(){float d=texture(tD,vUv).r;if(d>=.99999){oC=vec4(0.,0.,0.,1.);return;}
  vec3 p=vpos(vUv),r=vpos(vUv+vec2(uPx.x,0.)),l=vpos(vUv-vec2(uPx.x,0.)),u=vpos(vUv+vec2(0.,uPx.y)),b=vpos(vUv-vec2(0.,uPx.y));
  vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(u.z-p.z)<abs(b.z-p.z)?u-p:p-b,N=normalize(cross(dx,dy));
  float R=uR*clamp(-p.z/14.,.45,2.2),a=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853,s=0.;vec3 g=vec3(0.);
  vec2 k=min(R/(-p.z*uProj.xy)*.5,vec2(.12));
  if(max(k.x/uPx.x,k.y/uPx.y)<1.5){oC=vec4(0.,0.,0.,1.);return;}
  for(int i=0;i<${n};i++){float t=(float(i)+.5)/${n}.,q=a+float(i)*2.3999632;vec2 o=vec2(cos(q),sin(q))*t*k,uv=vUv+o;
    vec3 v=vpos(uv)-p;float L=length(v)+1e-4,c=max(dot(v,N)/L-.09,0.),f=max(1.-L*L/(R*R),0.);s+=c*f;
    ${gi?'g+=min(textureLod(tC,uv,0.).rgb,vec3(2.))*c*f;':''}}
  oC=vec4(g/${n}.*1.6,clamp(1.-s*2.1/${n}.,0.,1.));}`;
const aoM={med:pass(aoFrag(8,false),aoU),high:pass(aoFrag(14,true),aoU)};
const blM=pass(`${DEPTH}uniform sampler2D tC;uniform vec2 uPx;void main(){float z=linZ(texture(tD,vUv).r);vec4 s=vec4(0.);float w=0.;
  for(int y=-2;y<2;y++)for(int x=-2;x<2;x++){vec2 uv=vUv+(vec2(x,y)+.5)*uPx;float k=1./(.02+abs(linZ(texture(tD,uv).r)-z)/(z*.02+.05));s+=texture(tC,uv)*k;w+=k;}oC=s/w;}`,Object.assign({tC:{value:null},uPx:{value:V2()}},camU));
// bloom: only light clearly brighter than a white surface passes (lamps, floodlights, screens, flares, the sun's glint)
const brM=pass(`uniform sampler2D tC;uniform vec2 uPx;uniform float uT;vec3 b(vec2 o){vec3 c=min(texture(tC,vUv+o*uPx).rgb,vec3(40.));float l=max(c.r,max(c.g,c.b)),k=max(l-uT,0.)/max(l,1e-4);c*=k;return c/(1.+max(c.r,max(c.g,c.b))*.25);}
  void main(){oC=vec4((b(vec2(-.5))+b(vec2(.5,-.5))+b(vec2(-.5,.5))+b(vec2(.5)))*.25,1.);}`,{tC:{value:null},uPx:{value:V2()},uT:{value:1.6}});
const dnM=pass(`uniform sampler2D tC;uniform vec2 uPx;vec3 t(float x,float y){return texture(tC,vUv+vec2(x,y)*uPx).rgb;}
  void main(){oC=vec4((t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.))*.125+(t(0.,0.))*.125+(t(-2.,-2.)+t(2.,-2.)+t(-2.,2.)+t(2.,2.))*.03125+(t(-2.,0.)+t(2.,0.)+t(0.,-2.)+t(0.,2.))*.0625,1.);}`,{tC:{value:null},uPx:{value:V2()}});
const upM=pass(`uniform sampler2D tC;uniform vec2 uPx;uniform float uK;vec3 t(float x,float y){return texture(tC,vUv+vec2(x,y)*uPx).rgb;}
  void main(){oC=vec4((t(0.,0.)*4.+(t(-1.,0.)+t(1.,0.)+t(0.,-1.)+t(0.,1.))*2.+t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.))/16.*uK,1.);}`,{tC:{value:null},uPx:{value:V2()},uK:{value:.85}},{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,transparent:true});
const outU=GFX.outU={tC:{value:null},tA:{value:null},tB:{value:null},uB:{value:.05},uA:{value:1},uE:{value:1},uT:{value:0}};
const outM=pass(`uniform sampler2D tC,tA,tB;uniform float uB,uA,uE,uT;${TONE}
  void main(){vec3 c=texture(tC,vUv).rgb;vec4 a=texture(tA,vUv);float l=dot(c,vec3(.2126,.7152,.0722)),p=max(c.r,max(c.g,c.b));
    c*=mix(1.,a.a,uA*(1.-.65*smoothstep(.5,1.6,l)));c+=a.rgb*(c/max(p,.02))*.55*uA*(1.-smoothstep(.8,2.,p));   // bright, directly lit surfaces keep their light
    c+=texture(tB,vUv).rgb*uB;c=gfxTone(max(c,0.)*uE);
    c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
    c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;oC=vec4(c,1.);}`,outU);
function free(){[hdr,ao,ao2,...mips].forEach(t=>{if(t){if(t.depthTexture)t.depthTexture.dispose();t.dispose()}});hdr=ao=ao2=null;mips=[];W=H=0}
function size(){const s=R.getDrawingBufferSize(V2()),w=Math.max(2,s.x),h=Math.max(2,s.y);if(w===W&&h===H&&hdr)return;free();W=w;H=h;
  hdr=new T.WebGLMultisampleRenderTarget(w,h,{type:HF,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,stencilBuffer:false,generateMipmaps:false});hdr.samples=4;
  hdr.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);   // 24 bits: a plain depth buffer here would have 16 and flicker
  const w2=w+1>>1,h2=h+1>>1;ao=mkRT(w2,h2);ao2=mkRT(w2,h2);
  let a=w2,b=h2;for(let i=0;i<6&&Math.min(a,b)>8;i++){mips.push(mkRT(a,b));a=a+1>>1;b=b+1>>1}
  GFX.onSize&&GFX.onSize(w,h)}
GFX.post=false;GFX.extra=[];   // extra: passes other files add between the scene and the final picture
GFX.targets=()=>({hdr,ao:ao2,mips,W,H});
GFX.setQuality=q=>{const was=GFX.post;GFX.q=q;GFX.post=q!=='low'&&q!=='vlow'&&!!R&&R.capabilities.isWebGL2&&!!R.extensions.get('EXT_color_buffer_float')&&!GFX.noPost;if(!GFX.post)free();
  if(R){R.toneMapping=GFX.post?T.NoToneMapping:T.CustomToneMapping;R.outputEncoding=T.sRGBEncoding}
  if(was!==GFX.post&&GFX.scene)GFX.scene.traverse(o=>{if(o.material)[].concat(o.material).forEach(m=>{m.needsUpdate=true})})};
GFX.init=(renderer,scene)=>{R=renderer;GFX.scene=scene;R.outputEncoding=T.sRGBEncoding;pm=new T.PMREMGenerator(R);
  const g=new T.BoxGeometry(2,2,2);envScene=new T.Scene();envScene.add(new T.Mesh(g,skyMat(false)));envScene.children[0].frustumCulled=false;
  const dome=GFX.dome=new T.Mesh(g,skyMat(true));dome.frustumCulled=false;dome.renderOrder=1000;dome.raycast=()=>{};dome.matrixAutoUpdate=false;dome.userData.sky=true;scene.add(dome);GFX.setQuality(GFX.q);GFX.ready=true};
GFX.render=(scene,camera)=>{const now=performance.now();if(envDirty&&now-envT>300)envUpdate();
  if(!GFX.post){R.setRenderTarget(null);R.render(scene,camera);return}
  size();R.setRenderTarget(hdr);R.render(scene,camera);
  const t=Math.tan(camera.fov*Math.PI/360),au=R.autoClear;R.autoClear=false;camU.tD.value=hdr.depthTexture;camU.uProj.value.set(t*camera.aspect,t,0,0);camU.uNF.value.set(camera.near,camera.far);
  let src=hdr.texture;for(const f of GFX.extra)src=f(src,camera)||src;
  aoU.tC.value=src;aoU.uPx.value.set(1/W,1/H);GFX.draw(aoM[GFX.q]||aoM.med,ao);
  blM.uniforms.tC.value=ao.texture;blM.uniforms.uPx.value.set(1/ao.width,1/ao.height);GFX.draw(blM,ao2);
  brM.uniforms.tC.value=src;brM.uniforms.uPx.value.set(1/W,1/H);GFX.draw(brM,mips[0]);
  for(let i=1;i<mips.length;i++){dnM.uniforms.tC.value=mips[i-1].texture;dnM.uniforms.uPx.value.set(1/mips[i-1].width,1/mips[i-1].height);GFX.draw(dnM,mips[i])}
  for(let i=mips.length-1;i>0;i--){upM.uniforms.tC.value=mips[i].texture;upM.uniforms.uPx.value.set(1/mips[i].width,1/mips[i].height);GFX.draw(upM,mips[i-1])}
  outU.tC.value=src;outU.tA.value=ao2.texture;outU.tB.value=mips[0].texture;GFX.draw(outM,null);R.autoClear=au};
GFX.bloom=(k,t)=>{outU.uB.value=k;brM.uniforms.uT.value=t};
})();
