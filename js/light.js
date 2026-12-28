// Light and surfaces: sun shadows, bounced light from baked probes, street lamps, generated normal maps.
// Loaded after js/gfx.js and before the page's own script.
(function(){
'use strict';
const T=THREE,SC=T.ShaderChunk,GFX=window.GFX,LIT=window.LIT={bowl:['82.5','64.']};
const shared=t=>{t.isTexture=false;return t};   // a texture all materials share: three.js would otherwise copy it into each material

// ---- light probes ----
// A grid of points in and around the stadium. For each one, js/light-data.js holds the light arriving there from every side,
// baked from this same scene (tools/bake-light.js) in three parts: sky, sun reflected by the surroundings, and night lamps.
// They are mixed here for the time of day, so turf throws a green tint on the boards and red seats warm the roof above them.
const G=LIT.grid={x0:-116,y0:.8,z0:-84,s:8,sy:4,nx:30,ny:9,nz:32},NP=G.nx*G.ny*G.nz;
const f2h=v=>{if(v!==v)return 0;const s=v<0?0x8000:0;v=Math.abs(v);if(v<6.1e-5)return s;if(v>65000)v=65000;const e=Math.floor(Math.log2(v));return s|(e+15<<10)+Math.round((v/2**e-1)*1024)};
const gi=[0,1,2].map(()=>{const d=new Uint16Array(NP*4),t=new T.DataTexture3D(d,G.nx,G.ny,G.nz);t.format=T.RGBAFormat;t.type=T.HalfFloatType;t.minFilter=t.magFilter=T.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;return shared(t)});
const U=LIT.U={uGI0:gi[0],uGI1:gi[1],uGI2:gi[2],uGIo:new Float32Array([G.x0,G.y0,G.z0]),uGIs:new Float32Array([1/(G.s*G.nx),1/(G.sy*G.ny),1/(G.s*G.nz)]),uGIk:new Float32Array([0,.6]),
  uLM:null,uLMr:new Float32Array([-170,-150,340,390]),uLMc:new Float32Array(3)};
{const c=document.createElement('canvas');c.width=c.height=1024;const t=new T.Texture(c);t.minFilter=t.magFilter=T.LinearFilter;t.generateMipmaps=false;t.flipY=false;t.needsUpdate=true;U.uLM=shared(t);LIT.lampCv=c}
['lambert','phong','standard','physical'].forEach(k=>{const u=T.ShaderLib[k].uniforms;for(const n in U)u[n]={value:U[n]}});
SC.lights_pars_begin=SC.lights_pars_begin.replace('#if NUM_HEMI_LIGHTS > 0',`#if NUM_HEMI_LIGHTS > 0
#if __VERSION__ >= 300
  uniform highp sampler3D uGI0,uGI1,uGI2;uniform vec3 uGIo,uGIs;
#endif
  uniform vec2 uGIk;uniform sampler2D uLM;uniform vec4 uLMr;uniform vec3 uLMc;
  vec3 gfxAmbient(vec3 wp,vec3 n,vec3 base){
    #if __VERSION__ >= 300
    if(uGIk.x>0.){vec3 q=(wp+n*1.7-uGIo)*uGIs+.5*vec3(${(1/G.nx).toFixed(6)},${(1/G.ny).toFixed(6)},${(1/G.nz).toFixed(6)});
      vec3 e=min(q,1.-q)*vec3(${G.nx/2}.,1e3,${G.nz/2}.);float w=clamp(min(e.x,e.z),0.,1.)*uGIk.x;
      if(w>0.){vec4 b=vec4(1.,n);vec3 g=max(vec3(dot(texture(uGI0,q),b),dot(texture(uGI1,q),b),dot(texture(uGI2,q),b)),vec3(0.));base=mix(base,g,w);}}
    #endif
    if(uLMc.x>0.){vec2 u=(wp.xz-uLMr.xy)/uLMr.zw;if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)base+=uLMc*texture2D(uLM,u).r*clamp(1.2-wp.y/6.6,0.,1.)*(.55+.45*n.y);}
    return base;}`)
  .replace('vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );',`vec3 irradiance = gfxAmbient((geometry.position-viewMatrix[3].xyz)*mat3(viewMatrix),inverseTransformDirection(geometry.normal,viewMatrix),mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight ));`);
// the floodlights stand on the roof edge and light the inside only: the stands are solid, so nothing reaches the ground outside
SC.lights_pars_begin=SC.lights_pars_begin.replace('directLight.color *= spotEffect * punctual',`vec3 bw=(geometry.position-viewMatrix[3].xyz)*mat3(viewMatrix)/vec3(${LIT.bowl[0]},1.,${LIT.bowl[1]});bw*=bw;
			directLight.color *= (1.-smoothstep(.9,1.,bw.x*bw.x+bw.z*bw.z)) * spotEffect * punctual`);
// the reflection map gives only the mirrored part (the probes already bring the diffuse part), and less of it where little sky is seen
SC.envmap_physical_pars_fragment=SC.envmap_physical_pars_fragment.replace('vec3 worldNormal = inverseTransformDirection( geometry.normal, viewMatrix );','return vec3(0.);vec3 worldNormal=vec3(0.,1.,0.);');
SC.lights_fragment_maps=SC.lights_fragment_maps.replace('radiance += getLightProbeIndirectRadiance(',`float gfxOcc=1.;
	#if NUM_HEMI_LIGHTS > 0
	gfxOcc=smoothstep(.03,.75,dot(irradiance,vec3(.3333))/(3.14159265*uGIk.y));
	#endif
	radiance += gfxOcc*getLightProbeIndirectRadiance(`).replace('clearcoatRadiance += getLight','clearcoatRadiance += gfxOcc*getLight');
let data=null;const mix3=[0,0,0].map(()=>new Float32Array(3));
// k: [sky colour, sun share, night share], each an rgb triple
LIT.mix=(sky,sun,night)=>{mix3[0].set(sky);mix3[1].set(sun);mix3[2].set(night);if(data)blend()};
function blend(){for(let ch=0;ch<3;ch++){const o=gi[ch].image.data,a=mix3[0][ch],b=mix3[1][ch],c=mix3[2][ch];
    for(let i=0,n=NP*4;i<n;i++){const j=ch*n+i;o[i]=f2h(data[0][j]*a+data[1][j]*b+data[2][j]*c)}gi[ch].needsUpdate=true}}
LIT.setData=d=>{data=d;U.uGIk[0]=d?1:0;if(d)blend()};
// packed file: per part a scale, then signed square roots in one byte each
LIT.load=(b64,scale)=>{const s=atob(b64),n=NP*12,d=scale.map((k,p)=>{const f=new Float32Array(n);for(let i=0;i<n;i++){const v=(s.charCodeAt(p*n+i)-128)/127;f[i]=v*Math.abs(v)*k}return f});LIT.setData(d)};
LIT.pack=d=>{const n=NP*12,o=new Uint8Array(n*3),sc=d.map((f,p)=>{let m=1e-6;for(const v of f)m=Math.max(m,Math.abs(v));for(let i=0;i<n;i++)o[p*n+i]=Math.round(Math.sign(f[i])*Math.sqrt(Math.abs(f[i])/m)*127)+128;return m});
  let s='';for(let i=0;i<o.length;i+=8190)s+=String.fromCharCode(...o.subarray(i,i+8190));return[btoa(s),sc]};

// ---- street lamps ----
// one picture of all the pools of light, seen from above: every surface reads it, so cars, people and trees are lit too
const lamps=LIT.lamps=[];LIT.lampM=[];
LIT.lamp=(x,z,h,k=1)=>{lamps.push([x,z,h,k])};
LIT.lampsDone=()=>{const c=LIT.lampCv,x=c.getContext('2d'),[a,b,w,d]=U.uLMr,sx=1024/w,sy=1024/d;x.fillStyle='#000';x.fillRect(0,0,1024,1024);x.globalCompositeOperation='lighter';
  lamps.forEach(([X,Z,h,k])=>{const r=h*3.6;x.save();x.translate((X-a)*sx,(Z-b)*sy);x.scale(sx,sy);const g=x.createRadialGradient(0,0,0,0,0,r);
    for(let i=0;i<=10;i++){const t=i/10,q=t*3.6,v=k*.42*Math.pow(1+q*q,-1.25)*(1-t*t);g.addColorStop(t,`rgb(${v*255|0},0,0)`)}x.fillStyle=g;x.fillRect(-r,-r,2*r,2*r);x.restore()});U.uLM.needsUpdate=true};
LIT.lampLight=k=>{U.uLMc.set([4.2*k,3.15*k,1.95*k])};

// ---- sun shadows ----
// Two maps. The first holds everything that stands still (stadium, trees, cars, lamps), covers the whole site and is drawn
// again only when the sun moves or something is switched on or off. The second follows the people, the ball and the flags every
// frame, over the pitch or over the forecourt, whichever the camera looks at. Both keep a fixed frame, so edges do not crawl.
SC.shadowmap_pars_fragment=SC.shadowmap_pars_fragment.replace('vec2 cubeToUV(',`float gfxSun(){
    #if NUM_DIR_LIGHT_SHADOWS > 0
      if(!receiveShadow)return 1.;DirectionalLightShadow d=directionalLightShadows[0];
      float s=getShadow(directionalShadowMap[0],d.shadowMapSize,d.shadowBias,d.shadowRadius,vDirectionalShadowCoord[0]);
      #if NUM_DIR_LIGHT_SHADOWS > 1
        if(s>0.){d=directionalLightShadows[1];s=min(s,getShadow(directionalShadowMap[1],d.shadowMapSize,d.shadowBias,d.shadowRadius,vDirectionalShadowCoord[1]));}
      #endif
      return s;
    #else
      return 1.;
    #endif
  }
	vec2 cubeToUV(`);
SC.shadowmask_pars_fragment=`float getShadowMask(){
	#ifdef USE_SHADOWMAP
	return gfxSun();
	#else
	return 1.;
	#endif
}`;
SC.lights_fragment_begin=SC.lights_fragment_begin.replace(/directLight\.color \*= all\( bvec2\( directLight\.visible, receiveShadow \) \) \? getShadow\( directionalShadowMap[^;]*;/,'directLight.color *= gfxSun();').replace(
  'directionalLight = directionalLights[ i ];','#if UNROLLED_LOOP_INDEX < 1\n\t\tdirectionalLight = directionalLights[ i ];').replace(/(directLight\.color \*= gfxSun\(\);\s*#endif\s*RE_Direct\( directLight, geometry, material, reflectedLight \);)/,'$1\n\t\t#endif');
const SQ={low:[3072,1024],med:[4096,2048],high:[4096,4096]};
let sun=null,sun2=null,root=null,dirty=true;const always={test:()=>true};
LIT.shadowDirty=()=>{dirty=true};LIT.movers=()=>[];   // the page says what moves
LIT.sunInit=(s,scene)=>{sun=s;root=scene;sun2=LIT.sun2=new T.DirectionalLight(0,1);sun2.castShadow=true;scene.add(sun2);sun.shadow.radius=1;LIT.quality(GFX.q);return sun2};
LIT.quality=q=>{if(!sun)return;LIT.off=q==='vlow';sun.castShadow=sun2.castShadow=!LIT.off;if(LIT.off){[sun,sun2].forEach(l=>{if(l.shadow.map){l.shadow.map.dispose();l.shadow.map=null}});return}   // very low: no sun shadows, only the soft spots under people
  [sun,sun2].forEach((l,i)=>{const n=SQ[q][i];if(l.shadow.mapSize.x!==n){l.shadow.mapSize.set(n,n);if(l.shadow.map){l.shadow.map.dispose();l.shadow.map=null}}});dirty=true};
const vA=new T.Vector3(),mA=new T.Matrix4(),zero=new T.Vector3(),up=new T.Vector3(0,1,0);
// aim a light at a box and fit its frame to it
function fit(l,dir,b){const cx=(b[0]+b[3])/2,cy=(b[1]+b[4])/2,cz=(b[2]+b[5])/2;l.target.position.set(cx,cy,cz);l.target.updateMatrixWorld();mA.lookAt(dir,zero,up).transpose();
  let x=0,y=0,z=0;for(let i=0;i<8;i++){vA.set(i&1?b[0]-cx:b[3]-cx,i&2?b[1]-cy:b[4]-cy,i&4?b[2]-cz:b[5]-cz).applyMatrix4(mA);x=Math.max(x,Math.abs(vA.x));y=Math.max(y,Math.abs(vA.y));z=Math.max(z,Math.abs(vA.z))}
  const c=l.shadow.camera;l.position.set(cx,cy,cz).addScaledVector(dir,z+60);c.left=-x;c.right=x;c.top=y;c.bottom=-y;c.near=1;c.far=2*z+110;c.updateProjectionMatrix();l.updateMatrixWorld();return Math.max(x,y)*2/l.shadow.mapSize.x}
const dir=new T.Vector3();
LIT.boxes={all:[-118,0,-92,118,24,168],pitch:[-60,0,-41,60,3,46],front:[-42,0,54,50,3,118]};
let out=false,hooked=null;
LIT.shadows=(R,camera,outside)=>{out=outside;if(hooked)return;hooked=R.shadowMap.render;
  R.shadowMap.render=function(l,scene,cam){if(scene===root&&!LIT.frozen&&!LIT.off)passes(R.shadowMap,cam)}};
function passes(S,camera){const outside=out,on=sun.intensity>.06;
  dir.copy(LIT.sunDir||sun.position).normalize();if(dir.y<.09){dir.y=.09;dir.normalize()}
  const dyn=LIT.movers();
  if(dirty||!sun.shadow.map){dirty=false;const t=fit(sun,dir,LIT.boxes.all);sun.shadow.bias=-.0004;sun.shadow.normalBias=t*1.1;const set=new Set(dyn);const still=[];root.traverseVisible(o=>{if((o.isMesh)&&o.castShadow&&!set.has(o)){still.push(o);o.material.shadowSide=T.DoubleSide}});   // both sides: with back faces only, the low floor of a car falls inside the bias and the ground under it gets stripes
    draw(S,sun,on?still:[],camera);LIT.stillN=still.length}
  const w=outside?'front':'pitch';{const t=fit(sun2,dir,LIT.boxes[w]);sun2.shadow.bias=-.0005;sun2.shadow.normalBias=t*.8}
  draw(S,sun2,on?dyn:[],camera)}
// the shadow pass walks whatever it is given: here a flat list instead of the whole scene
function draw(S,l,list,camera){const fake=list.map(o=>({visible:o.visible&&vis(o),layers:always,isMesh:true,o}));
  const real=list.filter((o,i)=>fake[i].visible),keep=real.map(o=>o.children);real.forEach(o=>{o.children=none});camera.layers.enable(1);hooked.call(S,[l],{visible:true,layers:always,children:real},camera);camera.layers.disable(1);real.forEach((o,i)=>{o.children=keep[i]})}
const none=[];const vis=o=>{for(let p=o.parent;p;p=p.parent)if(!p.visible)return false;return true};

// ---- generated normal maps ----
// Heights are drawn from tileable noise, then turned into slopes. No downloaded pictures.
const h2=(x,y,s)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(s,1274126177)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296};
const vn=(x,y,p,q,s)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),m=(a,b)=>h2((a%p+p)%p,(b%q+q)%q,s);return(m(i,j)*(1-u)+m(i+1,j)*u)*(1-v)+(m(i,j+1)*(1-u)+m(i+1,j+1)*u)*v};
const fbm=(x,y,p,q,o,s)=>{let a=0,k=.5;for(let i=0;i<o;i++){a+=k*vn(x,y,p,q,s+i);x*=2;y*=2;p*=2;q*=2;k*=.5}return a};
function normalTex(N,h,k,rough){const H=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++)H[y*N+x]=h(x/N,y/N);
  const d=new Uint8Array(N*N*4),at=(x,y)=>H[(y+N)%N*N+(x+N)%N];for(let y=0;y<N;y++)for(let x=0;x<N;x++){let a=(at(x-1,y)-at(x+1,y))*k,b=(at(x,y-1)-at(x,y+1))*k;const l=1/Math.hypot(a,b,1),i=(y*N+x)*4;
    d[i]=(a*l*.5+.5)*255;d[i+1]=(b*l*.5+.5)*255;d[i+2]=(l*.5+.5)*255;d[i+3]=255*(rough?rough(x/N,y/N,at(x,y)):at(x,y))}
  const t=new T.DataTexture(d,N,N,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t}
const memo={},NT=LIT.normal=k=>memo[k]||(memo[k]=MAKE[k]());
const joint=(u,v,w)=>{const a=Math.min(u,1-u),b=Math.min(v,1-v);return Math.min(1,Math.min(a,b)/w)};
const MAKE={
  // stones of 1-2 cm pressed into tar, over soft unevenness
  asphalt:()=>{const pts=[];const M=40;for(let j=0;j<M;j++)for(let i=0;i<M;i++)pts.push([i+h2(i,j,1),j+h2(i,j,2),.55+.45*h2(i,j,3)]);
    return normalTex(256,(u,v)=>{const x=u*M,y=v*M,i=Math.floor(x),j=Math.floor(y);let m=9;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const p=pts[((j+b+M)%M)*M+(i+a+M)%M],dx=p[0]+(i+a<0?-M:i+a>=M?M:0)-x,dy=p[1]+(j+b<0?-M:j+b>=M?M:0)-y;m=Math.min(m,Math.hypot(dx,dy)/p[2])}
      return Math.sqrt(Math.max(0,1-m*m))*.75+fbm(u*4,v*4,4,4,3,9)*.5},1.5)},
  // four slabs per tile with bevelled joints, each tilted a little
  paving:()=>normalTex(256,(u,v)=>{const i=Math.floor(u*2),j=Math.floor(v*2),a=u*2-i,b=v*2-j;return joint(a,b,.035)*1.5+(h2(i,j,5)-.5)*a*1.2+(h2(i,j,6)-.5)*b*1.2+fbm(u*32,v*32,32,32,3,7)*.45},2.2),
  bark:()=>normalTex(256,(u,v)=>{const w=fbm(u*6,v*3,6,3,3,11)*.9,r=Math.abs(((u*9+w)%1)-.5)*2;return Math.pow(r,.6)*1.6+fbm(u*24,v*10,24,10,3,12)*.8},2.4),
  leaves:()=>{const M=22;return normalTex(256,(u,v)=>{const x=u*M,y=v*M,i=Math.floor(x),j=Math.floor(y);let h=0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++){const p=(i+a+M)%M,q=(j+b+M)%M,dx=i+a+h2(p,q,1)-x,dy=j+b+h2(p,q,2)-y,t=h2(p,q,3)*6.28,c=Math.cos(t),s=Math.sin(t),X=dx*c+dy*s,Y=(dy*c-dx*s)*1.9;h=Math.max(h,(1-Math.hypot(X,Y))*(.5+h2(p,q,4)))}return h*2.4},2.6)},
  // wood panels: long grain, a shallow joint every tile
  wood:()=>normalTex(256,(u,v)=>fbm(u*3,v*40,3,40,4,21)*1.5+Math.min(1,Math.min(u,1-u)/.006)*.9+Math.min(1,Math.min(v,1-v)/.03)*1.6,1.6),
  // moulded plastic seat: raised rim, shallow ribs, fine grain
  seat:()=>normalTex(128,(u,v)=>Math.min(1,Math.min(u,1-u,v,1-v)/.1)*1.8+Math.cos((u-.5)*Math.PI*14)*.16*Math.min(1,Math.min(u,1-u,v,1-v)/.16)+fbm(u*20,v*20,20,20,2,31)*.35,2),
  grass:()=>normalTex(256,(u,v)=>fbm(u*48,v*48,48,48,2,41)*1.3+fbm(u*8,v*8,8,8,3,42)*1.2,1.6),
  concrete:()=>normalTex(256,(u,v)=>fbm(u*12,v*12,12,12,5,51)*1.2,1.8)};
// ---- physically based surfaces ----
const std=LIT.std=(c,rough,metal=0,o={})=>GFX.env(new T.MeshStandardMaterial(Object.assign({color:c,roughness:rough,metalness:metal},o)),.8);
// with uv coordinates of its own
LIT.surf=(kind,c,rough,k=1,o={})=>std(c,rough,0,Object.assign({normalMap:NT(kind),normalScale:new T.Vector2(k,k)},o));
// flat ground without uv: the relief is laid over the world in metres; the fourth channel darkens hollows and varies the gloss.
// A second, larger copy breaks up the repeat. Far away the relief fades into roughness instead of glittering.
LIT.ground=(kind,c,rough,size,k=1,o={})=>{const m=std(c,rough,0,o),tx=NT(kind);m.userData.g=1;
  m.onBeforeCompile=s=>{s.uniforms.uN={value:tx};s.uniforms.uNk={value:new T.Vector3(1/size,k,.35)};LIT.onGround&&LIT.onGround(s,m);
    s.vertexShader='varying vec3 vGW;\n'+s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nvGW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader='varying vec3 vGW;uniform sampler2D uN;uniform vec3 uNk;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 gU=vGW.xz*uNk.x;vec4 gA=texture2D(uN,gU),gB=texture2D(uN,vec2(gU.y,-gU.x)*.231+.37);float gF=clamp(1.3-length(vViewPosition)/90.,0.,1.);
        diffuseColor.rgb*=1.+uNk.z*((gA.a-.5)*gF+(gB.a-.5)*.8);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(gB.a-.5)*.22,.04,1.);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        {vec2 q=((gA.xy*2.-1.)*gF+(gB.xy*2.-1.)*.35)*uNk.y;vec3 wn=inverseTransformDirection(normal,viewMatrix);if(abs(wn.y)>.6)normal=normalize((viewMatrix*vec4(normalize(wn+vec3(q.x,0.,q.y)),0.)).xyz);}`);
    LIT.onGround2&&LIT.onGround2(s,m)};
  m.customProgramCacheKey=()=>'ground'+(LIT.gKey||'')+(m.userData.k||'');return m};
})();
