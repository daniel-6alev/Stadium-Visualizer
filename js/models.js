// Models made with Blender (tools/models): cars, the team bus, trees, bushes, grass and flowers.
// Drawn instanced, with fewer triangles further away. If a file cannot be loaded, the page keeps its simple shapes.
window.MOD=(()=>{const T=THREE,M={ready:false,wet:{value:0},snow:{value:0}},A='assets/models/',lots=[];
// one dropped connection must not cost all the trees: every file is asked for up to three times
const again=f=>async(...a)=>{for(let i=0;;i++)try{return await f(...a)}catch(e){if(i===2)throw e;await new Promise(r=>setTimeout(r,700*(i+1)))}};
const tex=again((f,srgb,rep)=>new Promise((ok,no)=>new T.TextureLoader().load(A+f,t=>{if(srgb)t.encoding=T.sRGBEncoding;if(rep)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;ok(t)},undefined,()=>no(new Error(f)))));
// the file stores small whole numbers; here they become floats in metres
const glb=again(f=>new Promise((ok,no)=>new T.GLTFLoader().load(A+f,g=>{const o={};g.scene.traverse(m=>{if(!m.isMesh)return;const s=m.geometry.attributes,q=new T.BufferGeometry(),n=s.position.count,P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),C=new Uint8Array(n*4),k=m.scale.x;
    for(let i=0;i<n;i++){P[i*3]=s.position.getX(i)/32767*k;P[i*3+1]=s.position.getY(i)/32767*k;P[i*3+2]=s.position.getZ(i)/32767*k;N[i*3]=s.normal.getX(i)/127;N[i*3+1]=s.normal.getY(i)/127;N[i*3+2]=s.normal.getZ(i)/127;U[i*2]=s.uv.getX(i)/65535;U[i*2+1]=1-s.uv.getY(i)/65535;
      C[i*4]=s.color.getX(i);C[i*4+1]=s.color.getY(i);C[i*4+2]=s.color.getZ(i);C[i*4+3]=s.color.getW(i)}
    q.setAttribute('position',new T.BufferAttribute(P,3));q.setAttribute('normal',new T.BufferAttribute(N,3));q.setAttribute('uv',new T.BufferAttribute(U,2));q.setAttribute('aP',new T.BufferAttribute(C,4,true));q.setIndex(new T.BufferAttribute(Uint32Array.from(m.geometry.index.array),1));q.computeBoundingSphere();o[m.name]=q});ok(o)},undefined,()=>no(new Error(f)))));

// ---- many copies of one model ----
// lv: [[geometry, material], ...] for each level of detail; at: distances where the next level starts
const F=new T.Frustum(),FM=new T.Matrix4(),SP=new T.Sphere(),V=new T.Vector3();
class Lot{
  constructor(lv,at,items,o={}){Object.assign(this,{lv,at,items,far:o.far||1e9,k:'?'});this.R=Math.max(...lv[0].map(([g])=>g.boundingSphere.radius+g.boundingSphere.center.length()));
    this.m=lv.map(l=>l.map(([g,mat])=>{const m=new T.InstancedMesh(g,mat,Math.max(1,items.length));m.frustumCulled=false;m.receiveShadow=o.rs!==false;m.raycast=()=>{};m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.setColorAt(0,WH);m.instanceColor.setUsage(T.DynamicDrawUsage);m.count=0;m.userData.lot=1;M.scene.add(m);return m}));
    // the sun's shadow map is drawn once for the whole site, whatever the camera shows: it has its own full set, on a layer that no camera draws
    if(o.shadow!==undefined){const near=items.filter(i=>Math.abs(i.x)<LIT.boxes.all[3]+8&&i.z>LIT.boxes.all[2]-8&&i.z<LIT.boxes.all[5]+8);lv[o.shadow].forEach(([g,mat])=>{const m=new T.InstancedMesh(g,mat,Math.max(1,near.length));near.forEach((q,i)=>m.setMatrixAt(i,q.m));m.count=near.length;m.frustumCulled=false;m.castShadow=true;m.raycast=()=>{};m.layers.set(1);if(mat.userData.depth)m.customDepthMaterial=mat.userData.depth;m.userData.lot=1;M.scene.add(m);this.sh=(this.sh||[]).concat(m)})}
    lots.push(this)}
  bin(cx,cy,cz,q){const n=this.lv.map(()=>0),L=this.lv.length;for(const it of this.items){SP.center.set(it.x,this.R*.4*it.s,it.z);SP.radius=this.R*it.s;if(!F.intersectsSphere(SP))continue;const d=Math.hypot(it.x-cx,cy-3,it.z-cz)/q/Math.max(1,it.s);if(d>this.far)continue;let l=0;while(l<L-1&&d>this.at[l])l++;
      for(const m of this.m[l]){it.m.toArray(m.instanceMatrix.array,n[l]*16);const c=m.instanceColor.array,j=n[l]*3;c[j]=it.c.r;c[j+1]=it.c.g;c[j+2]=it.c.b}n[l]++}
    this.m.forEach((a,l)=>a.forEach(m=>{m.count=n[l];m.visible=n[l]>0;if(n[l]){m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true;m.instanceMatrix.updateRange.count=n[l]*16;m.instanceColor.updateRange.count=n[l]*3}}))}}
// Low: leaves without relief, mirrored sky and received shadows. They lie many layers deep, so every step saved counts many times.
// Very low: none of these models; the page shows its simple shapes instead
let lvl='';function level(q){lvl=q;const low=q==='low',off=q==='vlow';lots.forEach(l=>l.m.forEach(a=>a.forEach(m=>{if(off){m.count=0;m.visible=false}if(m.material===M.leafM)m.receiveShadow=!low})));
  const m=M.leafM;if(m&&!!m.defines.LEAN!==low){if(low)m.defines.LEAN=1;else delete m.defines.LEAN;m.userData.noEnv=low;m.envMap=low?null:GFX.envTex();m.needsUpdate=true}M.onLevel&&M.onLevel(off)}
const WH=new T.Color(1,1,1),Q={vlow:.22,low:.5,med:1,high:1.7};let key='';
// chooses what is drawn, whenever the camera has moved
M.update=(cam,q)=>{if(!lots.length)return;if(lvl!==q+lots.length){level(q);lvl=q+lots.length;key=''}if(q==='vlow')return;cam.updateMatrixWorld();const e=cam.matrixWorld.elements,k=q+cam.fov.toFixed(1)+cam.aspect.toFixed(2)+[0,1,2,4,5,6,8,9,10].map(i=>e[i].toFixed(3)).join()+[12,13,14].map(i=>e[i].toFixed(1)).join()+lots.length;if(k===key)return;key=k;
  F.setFromProjectionMatrix(FM.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse.copy(cam.matrixWorld).invert()));const z=Q[q]*Math.min(3,Math.max(1,Math.tan(.5)/Math.tan(cam.fov*Math.PI/360)*.8));lots.forEach(l=>l.bin(e[12],e[13],e[14],z))};
M.lots=lots;

// ---- cars and the bus: one material, the part number of each corner picks colour and finish ----
const PAL=[[1,1,1,.3,.45],[.012,.014,.017,.05,.6],[.022,.022,.024,.75,0],[.012,.012,.013,.92,0],[.55,.56,.58,.38,.55],[.8,.82,.84,.12,.2],[.42,.012,.016,.2,.1],[.75,.75,.72,.5,0]];
M.lampU={value:new T.Vector2(0,.12)};
// skin: the bus's livery, laid over the paint by the place on the body (rows of 12.8 x 3.2 m, see busLivery in index.html).
// The darkest parts of the picture are its windows: glossy by day, softly lit from inside at night
const SKIN=`{vec3 n=abs(normalize(vLN)),b=diffuseColor.rgb;float e=smoothstep(.55,.75,n.z),r=smoothstep(.6,.8,n.y);
  vec3 s=texture2D(uSkin,vec2(vLN.x>0.?6.4-vLP.z:6.4+vLP.z,9.2+vLP.y-(vLN.x>0.?0.:3.2))/12.8).rgb,f=texture2D(uSkin,vec2(vLN.z>0.?1.6+vLP.x:4.8-vLP.x,2.8+vLP.y)/12.8).rgb,t=texture2D(uSkin,vec2(6.4-vLP.z,1.6-vLP.x)/12.8).rgb;
  vec3 k=mix(mix(s,f,e),t,r);k=mix(k*.0773994,pow(k*.9478673+.0521327,vec3(2.4)),step(.04045,k));sg=(1.-r)*(1.-e)*(1.-smoothstep(.003,.009,max(k.r,max(k.g,k.b))));diffuseColor.rgb=k*(.55+.45*smoothstep(.2,.9,na.b+.35));}`;
function carMat(na,skin){const m=LIT.std(0xffffff,.3,.4,{normalMap:na});GFX.env(m,1);
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,{uPal:{value:PAL.map(p=>new T.Vector3(p[0],p[1],p[2]))},uFin:{value:PAL.map(p=>new T.Vector2(p[3],p[4]))},uLamp:M.lampU,uSnow:{value:0},uWet:M.wet});if(skin)s.uniforms.uSkin={value:skin};
    s.vertexShader='attribute vec4 aP;varying float vPt;varying vec3 vWN,vLP,vLN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPt=aP.r*255.;vLP=position;vLN=normal;')
      .replace('#include <project_vertex>','#include <project_vertex>\nvWN=inverseTransformDirection(transformedNormal,viewMatrix);');
    s.fragmentShader=(skin?'uniform sampler2D uSkin;':'')+'varying float vPt;varying vec3 vWN,vLP,vLN;uniform vec3 uPal[8];uniform vec2 uFin[8],uLamp;uniform float uSnow,uWet;\n'+s.fragmentShader
      .replace('#include <color_fragment>',`int pt=int(vPt+.5);float sg=0.;vec3 na=texture2D(normalMap,vUv).xyz;float sn=uSnow*smoothstep(.45,.75,normalize(vWN).y);
        if(pt>0)diffuseColor.rgb=uPal[pt];else{diffuseColor.rgb=vColor*(.35+.65*smoothstep(.2,.9,na.b+.35));${skin?SKIN:''}}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.86,.92),sn);`)
      .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(mix(uFin[pt].x,.05,sg)*(1.-.4*uWet),.9,sn);').replace('#include <metalnessmap_fragment>','float metalnessFactor=mix(uFin[pt].y,.6,sg)*(1.-sn);')
      .replace('#include <normal_fragment_maps>','{vec3 mapN=vec3(na.xy*2.-1.,0.);mapN.xy*=1.2*(1.-sn);mapN.z=sqrt(max(1.-dot(mapN.xy,mapN.xy),.1));normal=perturbNormal2Arb(-vViewPosition,normal,mapN,faceDirection);}')
      .replace('#include <emissivemap_fragment>','if(pt==5)totalEmissiveRadiance+=vec3(1.,.93,.78)*uLamp.x;else if(pt==6)totalEmissiveRadiance+=vec3(1.,.03,.04)*uLamp.y;if(sg>0.){float q=abs(fract(vLP.z/.92)-.5),k=smoothstep(.33,.29,q)*smoothstep(2.32,2.26,vLP.y+q*q*1.2);totalEmissiveRadiance+=vec3(1.,.66,.34)*uLamp.x*sg*mix(.35+.75*smoothstep(1.7,2.95,vLP.y),.05,k);}')
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=na.b;reflectedLight.indirectSpecular*=na.b;')};
  m.customProgramCacheKey=()=>skin?'bus':'car';return m}

// ---- plants ----
const WIND=`uniform float uT,uW;uniform vec2 uWD;
  vec3 sway(vec3 p,vec3 at,vec4 a,float h){float t=uT,g=.55+.45*sin(t*.7-dot(at.xz,uWD)*.09)+.25*sin(t*1.9-dot(at.xz,uWD)*.21+1.3);
    float b=a.g*uW*g;p.xz+=uWD*b*(.32+.1*sin(t*1.35+at.x))*h;                                  // the crown leans with the gusts
    float f=a.g*uW*(.35+.65*g);p+=vec3(sin(t*4.1+a.b*31.+at.x),sin(t*5.3+a.b*47.)*.7,cos(t*4.7+a.b*23.+at.z))*f*.045*h;return p;}`;
const windU=()=>{const f=window.FU||(window.FU={t:{value:0},wind:{value:.8}});return{uT:f.t,uW:f.wind,uWD:M.windDir}};M.windDir={value:new T.Vector2(.86,.5)};
const swayV=(s,h)=>{Object.assign(s.uniforms,windU());s.vertexShader='attribute vec4 aP;varying vec4 vAP;\n'+WIND+'\n'+s.vertexShader
  .replace('#include <begin_vertex>',`#include <begin_vertex>\nvAP=aP;
    #ifdef USE_INSTANCING
      {vec3 at=vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]);mat3 im=mat3(instanceMatrix);float s2=dot(im[0],im[0]);vec3 w=im*transformed;w=sway(w,at,aP,${h});transformed=w*im/s2;}
    #endif`)};
function leafMat(map,nm){const m=LIT.std(0xffffff,.72,0,{map,normalMap:nm,alphaTest:.42,side:T.DoubleSide});m.alphaToCoverage=true;m.defines.NOWX=1;GFX.env(m,.35);
  m.onBeforeCompile=s=>{swayV(s,'1.');s.uniforms.uSnow=M.snow;
    s.fragmentShader='varying vec4 vAP;uniform float uSnow;\n'+s.fragmentShader
      // small mip levels lose coverage: lift the alpha with distance so that far trees do not thin out
      .replace('#include <map_fragment>','#include <map_fragment>\n{vec2 q=vUv*1024.;float lod=max(0.,.5*log2(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q)))));diffuseColor.a*=1.+lod*.28;}')
      .replace('#include <color_fragment>','diffuseColor.rgb*=vColor*vec3(.62,.66,.7)*(.72+.45*vAP.a);')
      .replace('#include <alphatest_fragment>','diffuseColor.a=clamp((diffuseColor.a-.42)/max(fwidth(diffuseColor.a),.0001)+.5,0.,1.);if(diffuseColor.a<.05)discard;')
      // both faces of a card share the crown's own normal: a soft, full shape instead of flat planes
      .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal),geometryNormal=normal;float faceDirection=1.;')
      .replace('#include <normal_fragment_maps>','#ifndef LEAN\n{vec3 mapN=texture2D(normalMap,vUv).xyz*2.-1.;normal=normalize(normal+.55*(normalize(cross(vec3(0.,1.,0.),normal)+1e-4)*mapN.x+vec3(0.,1.,0.)*mapN.y));}\n#endif\nfloat sn=uSnow*smoothstep(.1,.7,inverseTransformDirection(normal,viewMatrix).y)*smoothstep(.35,.8,vAP.r);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92),sn*.9);')
      // light that shines through the leaves when the sun stands behind them
      .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS>0
          {vec3 Ld=directionalLights[0].direction;float th=pow(clamp(dot(normalize(vViewPosition),-Ld)*.6+.4,0.,1.),2.)*.5+.12*clamp(-dot(normal,Ld),0.,1.);reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(1.,1.05,.45)*th*.75*vAP.r*(1.-sn);}
        #endif`)
      .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vAP.r;reflectedLight.indirectSpecular*=vAP.r*vAP.r;reflectedLight.directDiffuse*=.35+.65*vAP.r;')};
  m.customProgramCacheKey=()=>'leaf';
  m.userData.depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:.5,side:T.DoubleSide});return m}
function barkMat(map,nm){const m=LIT.std(0xffffff,.92,0,{map,normalMap:nm});
  m.onBeforeCompile=s=>{swayV(s,'1.');s.vertexShader=s.vertexShader.replace('#include <uv_vertex>','vUv=vec2(uv.x,uv.y*8.);');s.uniforms.uSnow=M.snow;s.fragmentShader='varying vec4 vAP;uniform float uSnow;\n'+s.fragmentShader.replace('#include <color_fragment>','')};
  m.customProgramCacheKey=()=>'bark';return m}
function grassMat(){const m=LIT.std(0xffffff,.8,0,{side:T.DoubleSide});m.defines.NOWX=1;
  m.onBeforeCompile=s=>{swayV(s,'2.6');s.uniforms.uSnow=M.snow;s.fragmentShader='varying vec4 vAP;uniform float uSnow;\n'+s.fragmentShader
    .replace('#include <color_fragment>','vec3 gc=vec3(.115,.2,.055)*(.55+.75*vAP.a);diffuseColor.rgb=vAP.b>.6?mix(vec3(.75,.5,.04),vColor,vAP.a):gc;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.92),uSnow*.8*vAP.r);')
    .replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal),geometryNormal=normal;').replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=vAP.r;')};
  m.customProgramCacheKey=()=>'tuft';return m}

const D3=new T.Object3D(),item=(x,z,ry,s,c,sy=s,y=0)=>{D3.position.set(x,y,z);D3.rotation.set(0,ry,0);D3.scale.set(s,sy,s);D3.updateMatrix();return{x,z,s:Math.max(s,sy),m:D3.matrix.clone(),c:new T.Color(c)}};M.item=item;
const pick=(a,r)=>a[Math.min(a.length-1,r*a.length|0)];
const PAINT=[0xE9EAEA,0xE9EAEA,0xB9BDC1,0x8A8F95,0x4A4F55,0x17181B,0x17181B,0x1D3A66,0x2F5F9A,0x7E1420,0xB3202A,0x2C4A3C,0xA99C86];
// w: what the page has laid out. Returns what was replaced, so that the page can hide its simple shapes
M.load=async(scene,w)=>{M.scene=scene;const cars=(async()=>{const [g,na]=await Promise.all([glb('vehicles.glb'),tex('vehicles-na.webp')]);const mat=M.carM=carMat(na),kinds=['hatch','sedan','suv','van'],by=[[],[],[],[]];
    w.cars.forEach((c,i)=>{const r=hash3(i,31,7),k=r<.34?0:r<.62?1:r<.92?2:3;by[k].push(item(c[0],c[1],c[2],1,pick(PAINT,hash3(i,5,77))))});
    kinds.forEach((n,k)=>{if(by[k].length)new Lot([[[g[n+'0'],mat]],[[g[n+'1'],mat]]],[30],by[k],{shadow:1})});
    if(w.bus)new Lot([[[g.bus0,carMat(na,w.bus.skin)]]],[],[item(w.bus.x,w.bus.z,w.bus.ry,1,0xB3121F)],{shadow:0});   // one bus: the full model at every distance, so nothing can change on the way in
    w.onCars()})();
  const plants=(async()=>{const [g,a,n,b,bn]=await Promise.all([glb('plants.glb'),tex('leaves.webp',true),tex('leaves-n.webp'),tex('bark.webp',true,true),tex('bark-n.webp',false,true)]);const lm=M.leafM=leafMat(a,n),bm=barkMat(b,bn),gm=grassMat();
    const lvs=k=>[0,1,2].map(i=>[[g[k+i+'L'],lm],[g[k+i+'W'],bm]]),P={linden:[],oak:[],birch:[],spruce:[]},TN={linden:[0xffffff,0xE4F2C4,0xD2E6B4,0xF4F0B8],oak:[0xffffff,0xE0E8B8,0xC8DCAC,0xE8D49C],birch:[0xffffff,0xF6F2B0,0xE2F0B4],spruce:[0xffffff,0xD6ECE0,0xE6F2C8]};
    w.trees.forEach((t,i)=>{const k=t.pine?'spruce':t.kind||pick(['linden','linden','oak','oak','birch'],hash3(i,3,9)),r=hash3(i,8,1);P[k].push(item(t.x,t.z,r*40,t.s*(k==='spruce'?.92:.94),pick(TN[k],hash3(i,4,4)),t.s*(.86+.3*hash3(i,6,2))))});
    for(const k in P)new Lot(lvs(k),[34,92],P[k],{shadow:1});
    const B=[[],[]];w.bushes.forEach((t,i)=>B[hash3(i,1,1)<.6?0:1].push(item(t[0],t[1],hash3(i,2,2)*7,.8+.6*hash3(i,3,3),pick(TN.linden,hash3(i,4,5)),(.7+.6*hash3(i,5,5)))));
    ['bushA','bushB'].forEach((k,i)=>B[i].length&&new Lot([[[g[k+'0L'],lm]],[[g[k+'1L'],lm]]],[26],B[i],{shadow:1}));
    const FL=[0xF4F2EA,0xF4F2EA,0xE8C81E,0xB83A6E,0x6E63C4];
    new Lot([[[g.grass,gm]]],[],w.tufts.map((t,i)=>item(t[0],t[1],i*2.4,.8+.7*hash3(i,1,4),0xffffff,.7+.8*hash3(i,2,4))),{far:42});
    new Lot([[[g.flower,gm]]],[],w.flowers.map((t,i)=>item(t[0],t[1],i*1.7,.9+.5*hash3(i,1,6),pick(FL,hash3(Math.round(t[0]/5),Math.round(t[1]/5),6)))),{far:46});w.onPlants()})();
  const r=await Promise.allSettled([cars,plants]);r.forEach(x=>x.status==='rejected'&&console.warn('Model not loaded, keeping the simple shapes:',x.reason.message));M.ready=true;key='';LIT.shadowDirty();return r.map(x=>x.status==='fulfilled')};
return M})();
