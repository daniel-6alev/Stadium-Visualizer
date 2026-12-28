// Weather: volumetric clouds, fog, rain, snow, wet ground, snow cover, reflections in puddles.
// One set of numbers (WX.v) describes the weather; it glides from one choice to the next and everything here reads it.
// Loaded after js/light.js and before the page's own script.
(function(){
'use strict';
const T=THREE,SC=T.ShaderChunk,GFX=window.GFX,LIT=window.LIT,shared=t=>{t.isTexture=false;return t};
// cover: how much sky the clouds fill; grey: how colourless the sky is; sun, sky: light that gets through; wet and white settle slowly
const KIND={
  clear: {cover:.30,grey:0,  sun:1,  sky:1,  rain:0,snow:0,fog:0,  haze:.0011,wet:0,white:0,wind:1},
  cloudy:{cover:.62,grey:.55,sun:.42,sky:1.0,rain:0,snow:0,fog:0,  haze:.0018,wet:0,white:0,wind:1.35},
  rain:  {cover:.92,grey:.9, sun:.07,sky:.86,rain:1,snow:0,fog:.0, haze:.0042,wet:1,white:0,wind:1.6},
  snow:  {cover:.88,grey:.85,sun:.14,sky:1.0,rain:0,snow:1,fog:.0, haze:.0052,wet:0,white:1,wind:.8},
  fog:   {cover:.80,grey:.9, sun:.10,sky:.95,rain:0,snow:0,fog:1,  haze:.0135,wet:.25,white:0,wind:.35}};
const WX=window.WX={KIND,kind:'clear',v:Object.assign({},KIND.clear),ssr:true,mist:new T.Color(1,1,1),busy:false};
const FALL={rain:[.13,.07],snow:[.32,.18]};          // sideways drift for each metre of fall

// ---- values shared by all materials ----
const U=WX.U={uWx:new Float32Array(4),uWo:null,uWr:new Float32Array(4),uWs:new Float32Array(4)};   // uWx: wet, white, time, exposure map ready
{const t=new T.DataTexture(new Float32Array([0,0,0,1]),1,1,T.RGBAFormat,T.FloatType);t.needsUpdate=true;U.uWo=shared(t)}
['lambert','phong','standard','physical'].forEach(k=>{const u=T.ShaderLib[k].uniforms;for(const n in U)u[n]={value:U[n]}});

// ---- fog: mixed in before the tone curve, in linear light, so it also works on the plain picture of the Low setting ----
SC.fog_pars_vertex='#ifdef USE_FOG\n varying vec3 vFogV;\n#endif';SC.fog_vertex='#ifdef USE_FOG\n vFogV=mvPosition.xyz;\n#endif';
SC.fog_pars_fragment='#ifdef USE_FOG\n uniform vec3 fogColor;varying vec3 vFogV;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear,fogFar;\n #endif\n#endif';
SC.tonemapping_fragment=`#if defined(USE_FOG)&&defined(FOG_EXP2)
 {float fz=dot(vFogV,vFogV)*fogDensity*fogDensity;
  // seen from above, the stands stay clear of haze: their colours show what is free, taken and chosen
  vec2 fe=((vFogV-viewMatrix[3].xyz)*mat3(viewMatrix)).xz/vec2(${LIT.bowl[0]},${LIT.bowl[1]});fe*=fe;fz*=1.-.9*(1.-smoothstep(1.1,1.7,dot(fe,fe)))*smoothstep(18.,45.,-dot(viewMatrix[3].xyz,viewMatrix[1].xyz));
  gl_FragColor.rgb=mix(fogColor,gl_FragColor.rgb,exp(-fz));}
#endif
`+SC.tonemapping_fragment;SC.fog_fragment='';

// ---- wet ground, puddles and snow on whatever lies under the open sky ----
const PUD=WX.PUD=`float wH(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float wN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(wH(i),wH(i+vec2(1,0)),f.x),mix(wH(i+vec2(0,1)),wH(i+1.),f.x),f.y);}
float puddle(vec2 p,float wet){float n=wN(p*.17)*.6+wN(p*.43+7.)*.28+wN(p*1.7)*.12;return smoothstep(.66-.17*wet,.73-.17*wet,n)*wet;}
// rings of rain drops: slope of the water surface
vec2 rings(vec2 p,float t,float k){vec2 s=vec2(0.);for(int o=0;o<2;o++){vec2 q=p*(o==0?1.6:2.7)+float(o)*3.7,c=floor(q);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=c+vec2(x,y);float h=wH(g),u=fract(t*1.25+h),e=floor(t*1.25+h);vec2 d=q-g-vec2(wH(g+e*1.7),wH(g+e*2.3+9.));float r=length(d),w=r-u*.95;s+=d/max(r,.02)*sin(w*34.)*exp(-w*w*160.)*(1.-u)*(1.-u);}}return s*k;}`;
const EXPO=`float wxOpen(vec3 w){if(uWx.w<.5)return 1.;vec2 q=(w.xz+uWs.xy*w.y-uWr.xy)/uWr.zw;if(q.x<.002||q.y<.002||q.x>.998||q.y>.998)return 1.;vec2 e=vec2(.0011);
  return .25*(step(texture2D(uWo,q+vec2(e.x,e.y)).r,w.y+.3)+step(texture2D(uWo,q+vec2(-e.x,e.y)).r,w.y+.3)+step(texture2D(uWo,q-e).r,w.y+.3)+step(texture2D(uWo,q+vec2(e.x,-e.y)).r,w.y+.3));}`;
const DECL=`uniform vec4 uWx,uWr,uWs;uniform sampler2D uWo;float wxW=0.,wxS=0.,wxP=0.;vec3 wxG;\n${PUD}\n${EXPO}\n`;
const COL=`
#if defined(USE_FOG)&&!defined(NOWX)
 if(uWx.x+uWx.y>.002){wxG=(vFogV-viewMatrix[3].xyz)*mat3(viewMatrix);vec3 fn=normalize(cross(dFdx(vFogV),dFdy(vFogV)))*mat3(viewMatrix);
  float up=fn.y;
  #ifdef DOUBLE_SIDED
   up=abs(up);
  #endif
  if(wxG.y>-.5){float op=wxOpen(wxG+vec3(0.,.05,0.));
  float inP=step(length(wxG.xz/vec2(57.,39.)),1.4)*step(abs(wxG.x),57.6)*step(abs(wxG.z),39.1);     // the pitch is kept playable: a thin dusting
  float gr=1.-smoothstep(.09,.2,wxG.y),lawn=max(inP,smoothstep(1.12,1.3,diffuseColor.g/max(diffuseColor.r,.001)));
  wxW=uWx.x*op*smoothstep(-.1,.5,up);wxP=gr*step(.97,up)*puddle(wxG.xz,uWx.x)*op*(1.-lawn);
  wxS=uWx.y*op*smoothstep(.45,.78,up+.16*(wN(wxG.xz*1.9)-.5))*mix(1.,.07+.2*wN(mat2(.8,.6,-.6,.8)*wxG.xz*.37)*wN(mat2(.6,-.8,.8,.6)*wxG.xz*1.1+9.)+.05*wN(wxG.xz*3.1),inP);
  {vec2 e=wxG.xz/vec2(${LIT.bowl[0]},${LIT.bowl[1]});if(dot(e,e)<1.&&inP<.5&&wxG.y>.3&&wxG.y<14.)wxS*=.22;}         // seats keep their colours: they show price and availability
  float pathS=gr*(1.-lawn)*(1.-inP);wxS*=1.-pathS*(.32+.4*wN(wxG.xz*.5));                              // paving and road are trodden and partly melted
  diffuseColor.rgb*=1.-(.42-.24*lawn)*wxW*(1.-.0*wxP)-.22*wxP;
  diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.91)*(1.-.5*uWs.w)*(.94+.1*wN(wxG.xz*7.)),wxS);}}
#endif
`;
['lambert','phong','physical'].forEach(k=>{const L=T.ShaderLib[k];let f=L.fragmentShader.replace('#include <fog_pars_fragment>','#include <fog_pars_fragment>\n'+DECL).replace('#include <color_fragment>','#include <color_fragment>'+COL);
  if(k==='physical')f=f.replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nroughnessFactor=mix(mix(mix(roughnessFactor,min(roughnessFactor,.36),wxW),.035,wxP),.9,wxS);metalnessFactor*=1.-wxS;')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      if(wxP+wxS>.001){vec3 u=vec3(0.,1.,0.);if(wxP>.001)u.xz+=rings(wxG.xz,uWx.z,uWs.z*.16*clamp(1.4-length(vFogV)/26.,0.,1.));normal=normalize(mix(normal,normalize((viewMatrix*vec4(u,0.)).xyz),max(wxP,wxS*.55*step(.97,abs(inverseTransformDirection(normal,viewMatrix).y)))));}`);
  L.fragmentShader=f});
T.ShaderLib.standard.fragmentShader=T.ShaderLib.physical.fragmentShader;

// ---- clouds ----
// A layer between 1.1 and 2.9 km. Rays are marched through 3D noise with the sun's (or moon's) light dimmed on its way in. The result is
// a map of the whole sky, drawn a tile at a time and cross-faded, so it costs little and shows in reflections as well.
const clU={uC0:{value:null},uC1:{value:null},uCm:{value:0},uCt:{value:.001},uMist:{value:new T.Vector4(1,1,1,0)}},black=()=>{const t=new T.DataTexture(new Uint8Array(4),1,1);t.needsUpdate=true;return t};clU.uC0.value=clU.uC1.value=black();
Object.assign(GFX.skyU,clU);
WX.SKYX=`uniform sampler2D uC0,uC1;uniform float uCm,uCt;uniform vec4 uMist;
vec4 cloudAt(vec3 d){vec2 q=d.xz/(1.+max(d.y,0.))*.4925+.5;vec2 e=vec2(1.3,.5)*uCt;
  #define CT(o) mix(texture2D(uC0,q+o),texture2D(uC1,q+o),uCm)
  return (CT(e)+CT(-e)+CT(vec2(-e.y,e.x))+CT(vec2(e.y,-e.x)))*.25*smoothstep(-.03,.03,d.y);}`;
const S3=64;let noise=null;
// tileable noise: r a billowy shape, g fine detail. Made in small steps, so that the page stays responsive
async function makeNoise(){const n=S3,d=new Uint8Array(n*n*n*4),pt=(c,s)=>{const r=(()=>{let q=s;return()=>(q=q*16807%2147483647)/2147483647})(),a=new Float32Array(c*c*c*3);for(let i=0;i<a.length;i++)a[i]=r();return a};
  const wor=(x,y,z,c,P)=>{x*=c;y*=c;z*=c;const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z);let m=9;for(let k=-1;k<2;k++)for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const a=X+i,b=Y+j,e=Z+k,o=((a+c)%c+c*((b+c)%c+c*((e+c)%c)))*3,dx=a+P[o]-x,dy=b+P[o+1]-y,dz=e+P[o+2]-z,q=dx*dx+dy*dy+dz*dz;if(q<m)m=q}return 1-Math.min(1,Math.sqrt(m))};
  const val=(x,y,z,c,P)=>{x*=c;y*=c;z*=c;const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),s=t=>t*t*(3-2*t),u=s(x-X),v=s(y-Y),w=s(z-Z),g=(i,j,k)=>P[((X+i)%c+c*((Y+j)%c+c*((Z+k)%c)))*3],l=(a,b,t)=>a+(b-a)*t;return l(l(l(g(0,0,0),g(1,0,0),u),l(g(0,1,0),g(1,1,0),u),v),l(l(g(0,0,1),g(1,0,1),u),l(g(0,1,1),g(1,1,1),u),v),w)};
  const A=pt(4,11),B=pt(8,12),C=pt(16,13),V1=pt(4,21),V2=pt(8,22),V3=pt(16,23);let t0=performance.now();
  for(let z=0;z<n;z++){for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=x/n,b=y/n,c=z/n,w1=wor(a,b,c,4,A),w2=wor(a,b,c,8,B),w3=wor(a,b,c,16,C),v=val(a,b,c,4,V1)*.55+val(a,b,c,8,V2)*.3+val(a,b,c,16,V3)*.15,o=(x+n*(y+n*z))*4,w=w1*.625+w2*.25+w3*.125;
      d[o]=255*Math.min(1,Math.max(0,(v+w-.62)/.86));d[o+1]=255*(w2*.6+w3*.4)}
    if(performance.now()-t0>7){await new Promise(r=>setTimeout(r,0));t0=performance.now()}}
  const t=new T.DataTexture3D(d,n,n,n);t.format=T.RGBAFormat;t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.unpackAlignment=1;t.needsUpdate=true;noise=t}
const cmU={uNz:{value:null},uCov:{value:.3},uGry:{value:0},uOff:{value:new T.Vector2()},uT:{value:0},uSt:{value:36}};let cloudM=null;
const cloudFrag=`uniform highp sampler3D uNz;uniform float uCov,uGry,uT,uSt;uniform vec2 uOff;${GFX.SKYF}
const float H0=1100.,H1=2900.;
float dens(vec3 p,bool fine){float h=(p.y-H0)/(H1-H0);if(h<0.||h>1.)return 0.;vec2 w=p.xz+uOff;
  float big=texture(uNz,vec3(w/21000.,.13)).r*.6+texture(uNz,vec3(w/8200.+.4,.61)).r*.4;
  float cov=clamp(uCov+(big-.5)*(1.15-.7*uCov),0.,1.);
  float n=texture(uNz,vec3(w.x,p.y*1.25,w.y)/5200.+vec3(0.,uT*.0006,0.)).r;
  float top=mix(.42,1.,cov),g=smoothstep(0.,.1,h)*(1.-smoothstep(top*.55,top,h));
  float d=clamp((n-(1.-cov))/max(cov,.05),0.,1.)*g;if(d<=0.)return 0.;
  if(fine){float f=texture(uNz,vec3(w.x,p.y,w.y)/1150.+vec3(0.,uT*.002,0.)).g;float f2=texture(uNz,vec3(w.x,p.y,w.y)/390.+vec3(0.,uT*.004,.3)).g;d=clamp(d-((1.-f)*.5+(1.-f2)*.22)*(1.-d),0.,1.);}
  return d*(.6+.9*h);}
float hg(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.25;}
void main(){vec2 q=(vUv*2.-1.)/.985;float r2=dot(q,q);if(r2>1.06){oC=vec4(0.);return;}
  vec3 d=normalize(vec3(2.*q.x,max(1.-r2,.0),2.*q.y));float y=max(d.y,.0);
  // the layer bends down with the earth, so that clouds reach the horizon
  const float RE=380000.;float b=RE*y,t0=sqrt(b*b+2.*RE*H0+H0*H0)-b,t1=sqrt(b*b+2.*RE*H1+H1*H1)-b;t1=min(t1,t0+14000.);
  float far=exp(-t0*t0*uDisc/(2.6e4*2.6e4));if(far<.01){oC=vec4(0.);return;}
  bool moon=uSun.y<-.04;vec3 L=moon?uMoon:normalize(vec3(uSun.x,max(uSun.y,.06),uSun.z)),Lc=moon?vec3(.05,.055,.075)*uNight:uSunC*2.6;
  float c=dot(d,L),ph=mix(hg(c,.62),hg(c,-.18),.45)+.12*pow(max(c,0.),40.);
  vec3 up=mix(uTop,vec3(dot(uTop,vec3(.33))),uGry*.6)*1.05+uHor*.28,lo=uHor*(.62-.2*uGry)+uGnd*.12;
  float n=uSt,dt=(t1-t0)/n,j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453),tr=1.;vec3 col=vec3(0.);
  for(float i=0.;i<n;i++){float t=t0+(i+j)*dt;vec3 p=d*t;p.y=length(vec3(p.x,p.y+RE,p.z))-RE;float s=dens(p,true);if(s<.004)continue;
    float od=0.,ls=70.;vec3 lp=p;for(int k=0;k<4;k++){lp+=L*ls;od+=dens(lp,k<2)*ls;ls*=1.9;}
    float h=(p.y-H0)/(H1-H0),e=.0052*s,be=exp(-od*.0052),sc=max(be,.32*exp(-od*.0012))*(1.-.55*exp(-s*9.));
    vec3 li=Lc*sc*ph*3.1+mix(lo,up,clamp(h*1.5,0.,1.))*(.62+.5*h)*(1.-.35*uGry*(1.-h));float a=exp(-e*dt);col+=tr*(1.-a)*li;tr*=a;if(tr<.015){tr=0.;break;}}
  oC=vec4(col*far,(1.-tr)*far);}`;
const NQ={vlow:[384,16,4],low:[640,22,8],med:[1536,36,8],high:[2048,52,10]};let still=0,rt=[null,null],size=0,cur=0,tile=0,tiles=0,fade=1,cq='';
function clouds(R,dt){if(!noise)return;const Q=NQ[GFX.q]||NQ.med;if(cq!==GFX.q||!rt[0]){cq=GFX.q;rt.forEach(r=>r&&r.dispose());size=Q[0];clU.uCt.value=1/size;rt=[0,1].map(()=>new T.WebGLRenderTarget(size,size,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:false,generateMipmaps:false}));clU.uC0.value=clU.uC1.value=rt[0].texture;clU.uCm.value=0;cur=1;tile=0;tiles=Q[2]*Q[2];fade=1;WX.full=2;still=0}
  if(!cloudM){cmU.uNz.value=noise;Object.assign(cmU,{uTop:GFX.skyU.uTop,uHor:GFX.skyU.uHor,uGnd:GFX.skyU.uGnd,uSun:GFX.skyU.uSun,uSunC:GFX.skyU.uSunC,uMoon:GFX.skyU.uMoon,uNight:GFX.skyU.uNight,uDisc:GFX.skyU.uDisc});cloudM=GFX.pass(cloudFrag,cmU)}
  const v=WX.v,w=.5+v.wind*7;cmU.uOff.value.x-=w*.86*dt*2.2;cmU.uOff.value.y-=w*.5*dt*2.2;cmU.uT.value+=dt;cmU.uCov.value=v.cover;cmU.uGry.value=v.grey;cmU.uSt.value=Q[1];
  const au=R.autoClear;R.autoClear=false;
  if(fade<1){fade=Math.min(1,fade+dt/(WX.busy?.3:1.6));clU.uCm.value=cur?1-fade:fade;if(fade>=1){cur=1-cur;tile=0;GFX.envSoon()}}
  else{if(GFX.q==='vlow'&&!WX.full){if(!WX.busy){if(still)return void(R.autoClear=au);still=1}else still=0}const k=GFX.q==='vlow'||WX.full?tiles:WX.busy?6:1,n=Q[2],s=Math.ceil(size/n);for(let i=0;i<k&&tile<tiles;i++,tile++){const r=rt[cur];r.scissorTest=true;r.scissor.set(tile%n*s,(tile/n|0)*s,s,s);GFX.draw(cloudM,r)}R.setRenderTarget(null);
    if(tile>=tiles){clU[cur?'uC1':'uC0'].value=rt[cur].texture;if(WX.full){WX.full--;clU.uCm.value=cur;cur=1-cur;tile=0;GFX.envSoon()}else fade=0}}
  R.autoClear=au}

// ---- what lies under the open sky: the highest thing above each spot, seen along the way the rain falls ----
let R=null,scene=null,occ=null,dirty=1;WX.dirty=()=>{dirty=1};
const occM=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{r:{value:null},s:{value:null}},vertexShader:'uniform vec4 r,s;varying float y;void main(){vec4 w=modelMatrix*vec4(position,1.);y=w.y;vec2 q=(w.xz+s.xy*w.y-r.xy)/r.zw*2.-1.;gl_Position=vec4(q,-w.y/60.,1.);}',fragmentShader:'varying float y;void main(){gl_FragColor=vec4(y,0.,0.,1.);}'});
function sheltered(){dirty=0;if(!R.capabilities.isWebGL2||!R.extensions.get('EXT_color_buffer_float'))return;
  const [x0,,z0,x1,,z1]=LIT.boxes.all,f=FALL[WX.v.snow>WX.v.rain?'snow':'rain'];U.uWr.set([x0,z0,x1-x0,z1-z0]);U.uWs[0]=f[0];U.uWs[1]=f[1];occM.uniforms.r.value=new T.Vector4(...U.uWr);occM.uniforms.s.value=new T.Vector4(f[0],f[1],0,0);
  if(!occ)occ=new T.WebGLRenderTarget(1024,1024,{type:T.FloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const hid=[];scene.traverse(o=>{if(o.visible&&(o.isInstancedMesh||o.isSprite||o.isLine||o.isPoints||o===GFX.dome||o.userData.noRain||(o.isMesh&&o.material.isShaderMaterial))){o.visible=false;hid.push(o)}});
  const cam=new T.OrthographicCamera(-300,300,300,-300,1,400);cam.position.set(0,200,40);cam.up.set(0,0,-1);cam.lookAt(0,0,40);cam.updateMatrixWorld();
  const fz=LIT.frozen,cc=R.getClearColor(new T.Color()).clone(),ca=R.getClearAlpha(),fo=scene.fog;LIT.frozen=true;scene.fog=null;scene.overrideMaterial=occM;R.setClearColor(0,0);R.setRenderTarget(occ);R.clear();R.render(scene,cam);R.setRenderTarget(null);R.setClearColor(cc,ca);scene.overrideMaterial=null;scene.fog=fo;LIT.frozen=fz;hid.forEach(o=>{o.visible=true});
  if(!R.properties.get(occ.texture).__webglTexture)return;Object.assign(U.uWo,{image:occ.texture.image});R.properties.get(U.uWo).__webglTexture=R.properties.get(occ.texture).__webglTexture;R.properties.get(U.uWo).__version=U.uWo.version;R.properties.get(U.uWo).__webglInit=true;U.uWx[3]=1}

// ---- particles: rain, splashes, snow, leaves in the wind. All of them live in a box that travels with the camera ----
const PN={vlow:[900,1,900,1],low:[2600,300,2600,60],med:[9000,1100,9000,130],high:[20000,2200,18000,200]};let parts=null,pq='';
const pU={uCam:{value:new T.Vector3()},uT:{value:0},uK:{value:0},uL:{value:new T.Color()},uO:{value:null},uWr:{value:new T.Vector4()},uV:{value:new T.Vector4()},uH:{value:1},uG:{value:new T.Vector2()}};
const PH=`uniform vec3 uCam,uL;uniform float uT,uK,uH;uniform sampler2D uO;uniform vec4 uWr,uV;uniform vec2 uG;attribute vec4 aS;
float topAt(vec3 p){vec2 q=(p.xz+uV.xy*p.y-uWr.xy)/uWr.zw;return q.x<0.||q.y<0.||q.x>1.||q.y>1.?0.:texture2D(uO,q).r;}\n`;
function pMat(vs,fs,o){return new T.ShaderMaterial(Object.assign({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:pU,vertexShader:PH+vs,fragmentShader:fs+'\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}'},o))}
const MAT={
  rain:pMat(`varying float a;varying vec2 q;void main(){vec3 B=vec3(34.,22.,34.);float s=8.5+2.5*aS.w;vec3 dir=normalize(vec3(uV.x,-1.,uV.y));vec3 p=aS.xyz*B+dir*s*uT*1.1;
    p=mod(p-uCam+B*.5,B)-B*.5+uCam;float L=.34+.3*aS.w;vec3 v=p-uCam;float dist=length(v);vec3 sd=normalize(cross(dir,v));float w=max(.0035,dist*uH*.62);
    q=position.xy;vec3 P=p+dir*L*position.y+sd*w*position.x;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
    a=uK*step(topAt(p),p.y)*step(aS.w,uK*1.2)*smoothstep(.35,1.4,dist)*smoothstep(17.,11.,dist)*min(1.,.0035/w+.28);}`,
    'uniform vec3 uL;varying float a;varying vec2 q;void main(){gl_FragColor=vec4(uL*1.15,a*.3*max(1.-q.x*q.x,0.)*max(1.-q.y*q.y,0.));',{blending:T.AdditiveBlending}),
  splash:pMat(`varying float a,u;varying vec2 q;void main(){float t=uT*2.6+aS.w*9.;u=fract(t);float e=floor(t);vec2 h=fract(sin(vec2(dot(aS.xy+e*.013,vec2(127.1,311.7)),dot(aS.zx+e*.017,vec2(269.5,183.3))))*43758.5);
    vec2 xz=uCam.xz+(h-.5)*30.;float y=topAt(vec3(xz.x,0.,xz.y));xz-=uV.xy*y;vec3 p=vec3(xz.x,max(y,.05)+.03,xz.y);float dist=length(p-uCam);
    float up=step(.5,aS.z);vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);vec3 P=up>.5?p+r*position.x*(.03+.05*u)+vec3(0.,(position.y+1.)*(.015+.075*u*(1.-u)*4.*.7),0.):p+vec3(position.x,0.,position.y)*(.02+.1*u);
    q=position.xy;u=up>.5?u+2.:u;gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);a=uK*(1.-fract(u))*smoothstep(15.,9.,dist)*step(abs(y-uCam.y),14.);}`,
    'uniform vec3 uL;varying float a,u;varying vec2 q;void main(){float r=length(q),k=u>1.5?(1.-smoothstep(.0,1.,abs(q.x)*1.2+abs(q.y)*.7))*.8:smoothstep(.62,.85,r)*(1.-smoothstep(.85,1.,r));gl_FragColor=vec4(uL*1.3,a*max(k,0.)*.4);',{blending:T.AdditiveBlending}),
  snow:pMat(`varying float a;varying vec2 q;void main(){vec3 B=vec3(36.,20.,36.);float s=.95+.5*aS.w;vec3 p=aS.xyz*B+vec3(uV.x,-1.,uV.y)*s*uT*1.15;p.xz+=vec2(sin(uT*.9+aS.w*40.),cos(uT*.7+aS.x*50.))*.28+uG*.5;
    p=mod(p-uCam+B*.5,B)-B*.5+uCam;vec3 v=p-uCam;float dist=length(v),w=max(.011+.013*aS.w,dist*uH*1.15);q=position.xy;
    vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);gl_Position=projectionMatrix*viewMatrix*vec4(p+(r*position.x+u*position.y)*w,1.);
    a=step(topAt(p),p.y)*step(aS.w,uK*1.2)*smoothstep(.4,1.5,dist)*smoothstep(18.,12.,dist)*min(1.,(.011+.013*aS.w)/w+.15);}`,
    'uniform vec3 uL;varying float a;varying vec2 q;void main(){float r=dot(q,q);gl_FragColor=vec4(uL*1.55,a*.92*smoothstep(1.,.25,r));'),
  leaf:pMat(`varying float a;varying vec3 c;varying vec2 q;void main(){vec3 B=vec3(60.,9.,60.);vec3 p=aS.xyz*B+vec3(.86*(1.6+aS.w),-.32,.5*(1.6+aS.w))*uT;p+=vec3(sin(uT*1.3+aS.w*30.),sin(uT*1.9+aS.x*40.)*.6,cos(uT*1.1+aS.z*30.))*.55;
    p.xz=mod(p.xz-uCam.xz+30.,60.)-30.+uCam.xz;p.y=mod(p.y,B.y);float dist=length(p-uCam),A=uT*(2.+3.*aS.w)+aS.x*30.,b=uT*1.7+aS.y*20.;vec3 X=vec3(cos(A),sin(b)*.6,sin(A)),Y=normalize(cross(X,vec3(sin(b),.4,cos(b))));
    float k=.045+.03*aS.w;q=position.xy;gl_Position=projectionMatrix*viewMatrix*vec4(p+(X*position.x*.6+Y*position.y)*k,1.);vec2 e=p.xz/vec2(${LIT.bowl[0]},${LIT.bowl[1]});
    c=mix(vec3(.16,.2,.03),vec3(.32,.17,.03),aS.z);a=uK*step(1.15,dot(e,e))*step(topAt(p),p.y+.3)*smoothstep(28.,18.,dist)*smoothstep(.6,1.6,dist);}`,
    'uniform vec3 uL;varying float a;varying vec3 c;varying vec2 q;void main(){float w=1.-abs(q.y);if(abs(q.x)>w*.9||a<.02)discard;gl_FragColor=vec4(c*uL*2.2,a);')};
function buildParts(){pq=GFX.q;if(parts)for(const k in parts){scene.remove(parts[k]);parts[k].geometry.dispose()}parts={};const n=PN[pq]||PN.med,sd=(()=>{let q=77;return()=>(q=q*16807%2147483647)/2147483647})();
  ['rain','splash','snow','leaf'].forEach((k,i)=>{const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);const a=new Float32Array(n[i]*4);for(let j=0;j<a.length;j++)a[j]=sd();g.setAttribute('aS',new T.InstancedBufferAttribute(a,4));g.instanceCount=n[i];
    const m=new T.Mesh(g,MAT[k]);m.frustumCulled=false;m.raycast=()=>{};m.visible=false;m.renderOrder=5;scene.add(m);parts[k]=m})}

// ---- reflections in wet ground: rays followed through the finished picture (screen space). What they miss keeps the sky's reflection ----
let rsRT=null,rsM=null;const rsU={tC:{value:null},uV:{value:new T.Matrix4()},uE:{value:new T.Vector3()},uWx:{value:new T.Vector4()},uWr:{value:new T.Vector4()},uWs:{value:new T.Vector4()},uWo:{value:null},uFg:{value:0},uSt:{value:26}};
const rsFrag=()=>`${GFX.DEPTH}uniform sampler2D tC,uWo;uniform mat4 uV;uniform vec3 uE;uniform vec4 uWx,uWr,uWs;uniform float uFg,uSt;
#define texture2D texture
${GFX.SKYF}${PUD}${EXPO}
void main(){vec3 c=texelFetch(tC,ivec2(gl_FragCoord.xy),0).rgb;oC=vec4(c,1.);float dz=texelFetch(tD,ivec2(gl_FragCoord.xy),0).r;if(dz>=.99999)return;
  vec3 p=vpos(vUv);mat3 V=mat3(uV);vec3 w=p*V+uE;if(w.y>.17||w.y<-.4)return;
  vec2 e=w.xz/vec2(57.5,39.);if(abs(e.x)<1.&&abs(e.y)<1.)return;
  vec2 px=1./vec2(textureSize(tD,0));vec3 n=normalize(cross(vpos(vUv+vec2(px.x,0.))-p,vpos(vUv+vec2(0.,px.y))-p))*V;if(n.y<.93)return;
  if(c.g>max(c.r,c.b)*1.16&&-p.z<140.)return;                                         // lawns do not mirror
  float op=wxOpen(w+vec3(0.,.05,0.));if(op<.01)return;float pd=puddle(w.xz,uWx.x),m=max(pd,.34*uWx.x)*op;
  vec3 v=normalize(w-uE);vec2 rp=rings(w.xz,uWx.z,uWs.z*.05*clamp(1.4+p.z/26.,0.,1.)*pd);rp+=(1.-pd)*(vec2(wN(w.xz*23.),wN(w.xz*23.+40.))-.5)*.06;vec3 N=normalize(vec3(rp.x,1.,rp.y)),r=reflect(v,N);r.y=abs(r.y);
  float F=.02+.98*pow(1.-max(dot(-v,N),0.),5.);if(F*m<.012)return;
  vec3 d=V*r;float L=0.,s=.22*max(1.,-p.z*.05),hit=0.;vec2 h=vec2(0.);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));L=s*j;
  for(float i=0.;i<uSt;i++){L+=s;s*=1.19;vec3 q=p+d*L;if(q.z>-.1)break;vec2 u=q.xy/(-q.z*uProj.xy)*.5+.5;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float z=linZ(texture(tD,u).r),k=-q.z-z;
    if(k>0.&&k<s*1.5+.35){float a=L-s/1.19,b=L;for(int t=0;t<5;t++){float o=(a+b)*.5;q=p+d*o;u=q.xy/(-q.z*uProj.xy)*.5+.5;if(-q.z>linZ(texture(tD,u).r))b=o;else a=o;}h=u;hit=1.;break;}}
  if(hit<.5)return;vec2 g=min(h,1.-h);hit*=smoothstep(0.,.07,min(g.x,g.y))*exp(-dot(p,p)*uFg*uFg);
  vec3 q=min(textureLod(tC,h,0.).rgb,vec3(6.));oC.rgb=max(c+F*m*hit*(q-skyCol(r)),c*(1.-F*m*hit));}`;
GFX.extra.push((src,camera)=>{const v=WX.v;if(!WX.ssr||v.wet<.03||!noise)return src;const{W,H,hdr}=GFX.targets();if(!rsRT||rsRT.width!==W||rsRT.height!==H){if(rsRT)rsRT.dispose();rsRT=new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false})}
  if(!rsM){Object.assign(rsU,GFX.camU);for(const k in GFX.skyU)rsU[k]=GFX.skyU[k];rsM=GFX.pass(rsFrag(),rsU)}
  rsU.tC.value=src;rsU.uV.value.copy(camera.matrixWorldInverse);rsU.uE.value.setFromMatrixPosition(camera.matrixWorld);rsU.uWx.value.fromArray(U.uWx);rsU.uWr.value.fromArray(U.uWr);rsU.uWs.value.fromArray(U.uWs);rsU.uWo.value=occ?occ.texture:pU.uO.value;rsU.uFg.value=scene.fog.density;rsU.uSt.value=GFX.q==='high'?40:26;GFX.draw(rsM,rsRT);return rsRT.texture});

// ---- changes over time ----
WX.init=(r,s)=>{R=r;scene=s;s.fog=new T.FogExp2(0xffffff,.001);pU.uO.value=black();if(R.capabilities.isWebGL2)makeNoise().then(()=>{WX.full=2})};
WX.set=(k,now)=>{if(!KIND[k])k='clear';const was=WX.kind;WX.kind=k;if(now)Object.assign(WX.v,KIND[k]);WX.busy=true;if((k==='snow')!==(was==='snow'))dirty=1;if(now)WX.full=2};
// returns true while the light has to be worked out again
WX.step=dt=>{const g=KIND[WX.kind],v=WX.v;let far=0;for(const n in g){const d=g[n]-v[n],slow=n==='wet'?(d>0?6:11):n==='white'?(d>0?9:6):n==='rain'||n==='snow'?(d>0?3.2:1.6):4.2,m=n==='haze'?.0125:1,s=dt*m/slow;if(Math.abs(d)<=s)v[n]=g[n];else{v[n]+=Math.sign(d)*s;if(n!=='wet'&&n!=='white')far=1}}
  const w=WX.busy;WX.busy=!!far;return w||far};
let time=0;const tmp=new T.Color();
// once a frame, before the scene is drawn. dist: how far away the subject is, so that fog never hides what the visitor came to see
WX.frame=(dt,camera,dist,light,indoor)=>{if(!R)return;dt=Math.min(dt,.1);time+=dt;const v=WX.v;if(dirty)sheltered();clouds(R,dt);
  U.uWx[0]=v.wet;U.uWx[1]=v.white;U.uWx[2]=time%1000;U.uWs[2]=v.rain;U.uWs[3]=GFX.skyU.uNight.value;
  const gust=window.FU?FU.wind.value:.6;scene.fog.density=Math.min(v.haze,.62/Math.max(dist,20));scene.fog.color.copy(WX.mist);clU.uMist.value.set(WX.mist.r,WX.mist.g,WX.mist.b,Math.min(1,v.fog*.97+v.rain*.34+v.snow*.42));
  if(pq!==GFX.q||!parts)buildParts();pU.uCam.value.setFromMatrixPosition(camera.matrixWorld);pU.uT.value=time;pU.uL.value.copy(light);if(occ)pU.uO.value=occ.texture;pU.uWr.value.fromArray(U.uWr);pU.uV.value.set(U.uWs[0],U.uWs[1],0,0);pU.uH.value=Math.tan(camera.fov*Math.PI/360)*2/(R.domElement.height||1);pU.uG.value.set(gust,gust*.6);
  const K={rain:v.rain,splash:v.rain,snow:v.snow,leaf:(1-v.white)*(1-v.rain)*Math.max(0,1-v.fog*1.4)*(WX.kind==='cloudy'||v.grey>.3?1:.45)},near=camera.position.y<45&&!indoor;
  for(const k in parts){const m=parts[k];m.visible=near&&K[k]>.01;if(m.visible)m.onBeforeRender=()=>{pU.uK.value=K[k];m.material.uniformsNeedUpdate=true}}};
})();
