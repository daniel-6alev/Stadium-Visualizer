// The fountain on the square: a stone basin, water, jets and the club crest standing in the middle.
// Loaded after js/weather.js. Everything that moves is worked out on the graphics card from the time alone; two small draws.
(function(){
'use strict';
const T=THREE,GFX=window.GFX,LIT=window.LIT,WX=window.WX,F=window.FOUNTAIN={};
const R=3.04,WY=.4,TOP=1.24,CH=3.1,CY=TOP+.02+CH/2,NJ=16;         // water radius and level, top of the pedestal, height and middle of the crest
// how much there is of it: drops in each jet, drops thrown up where the jets land, moving water
const Q={vlow:[0,0,0],low:[22,0,1],med:[56,260,1],high:[110,640,1]};
const none=new T.DataTexture(new Uint8Array(4),1,1);none.needsUpdate=true;
const U={uT:{value:0},uK:{value:1},uN:{value:0},uL:{value:new T.Color(1,1,1)},uC:{value:none},uCw:{value:CH*.77},uRn:{value:0},uIce:{value:0},uAt:{value:new T.Vector3()},uPx:{value:.001}};

// a turned shape with crisp edges: every corner of the outline is there twice
const turned=(p,n)=>{const q=[];p.forEach(([x,y],i)=>{const v=()=>q.push(new T.Vector2(x,y));v();if(i&&i<p.length-1)v()});return new T.LatheGeometry(q,n)};

const waterV='varying vec3 vP,vW;\n#include <fog_pars_vertex>\nvoid main(){vP=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}';
const waterF=()=>`uniform float uT,uK,uN,uCw,uRn,uIce;uniform vec3 uL;uniform sampler2D uC;varying vec3 vP,vW;
${GFX.SKYF}${WX.SKYX}${WX.PUD}
#include <common>
#include <fog_pars_fragment>
vec3 sky(vec3 d){vec3 c=skyCol(d);vec4 k=cloudAt(d);c=c*(1.-k.a)+k.rgb;return mix(c,uMist.rgb,uMist.a*(1.-.45*smoothstep(.1,.9,d.y)));}
void main(){vec2 p=vP.xz;float r=length(p),far=length(cameraPosition-vW),near=clamp(1.3-far/70.,0.,1.),foam=0.;vec2 s=vec2(0.);
  #ifdef MOVING
    // rings that spread from where the twelve arcs land, and foam there
    float A=6.2831853/12.,a=atan(p.y,p.x),ce=floor(a/A);
    for(float i=-1.;i<2.;i++){float b=(ce+.5+i)*A;vec2 d=p-1.25*vec2(cos(b),sin(b));float l=length(d);s+=d/max(l,.03)*sin(l*24.-uT*10.+b*5.)*exp(-l*2.1)*uK;foam+=exp(-l*7.);}
    foam=clamp(foam,0.,1.)*uK*(.45+.8*wN(p*13.+vec2(uT*1.7,-uT*2.3)));
    s+=(vec2(wN(p*3.1+uT*.7),wN(p*3.1+31.-uT*.6))-.5)*(.25+.5*uK);
    if(uRn>.01)s+=rings(p*1.4,uT,uRn*1.6);
    s*=near*(1.-uIce);
  #endif
  vec3 n=normalize(vec3(s.x*.13,1.,s.y*.13)),v=normalize(vW-cameraPosition),q=reflect(v,n);q.y=abs(q.y);
  float f=.02+.98*pow(1.-max(dot(-v,n),0.),5.);
  // the bottom: small blue tiles, seen through the moving surface
  vec2 t=(p+n.xz*1.1)*3.2,g=abs(fract(t)-.5);float line=smoothstep(.5,.44,max(g.x,g.y));line=mix(.93,line,clamp(1.5-far/26.,0.,1.));
  vec3 tile=mix(vec3(.2,.34,.36),mix(vec3(.025,.15,.2),vec3(.05,.24,.29),wH(floor(t))*near+.5*(1.-near)),line),day=uL*1.25+uSunC*.32*max(uSun.y,0.);
  vec3 c0=tile*day;
  // lamps under the water, one at the foot of every arc
  float an=atan(p.y,p.x),lamp=exp(-pow(r-2.55,2.)*5.)*(.5+.5*pow(.5-.5*cos(an*12.),2.))+.22*exp(-pow(r-1.3,2.)*3.);
  c0+=uN*lamp*vec3(.32,.85,.95)*.75*(1.-.75*uIce);
  // what the surface mirrors: the sky, the crest and its pedestal
  vec3 m=sky(q);
  {float d2=dot(q.xz,q.xz),b=dot(p,q.xz),e=b*b-d2*(r*r-.64);if(e>0.&&b<0.){float h=(-b-sqrt(e))/d2*q.y+${WY};if(h<${TOP})m=vec3(.5,.47,.42)*day*.8;}
   float k=-p.y/(abs(q.z)<.01?.01*sign(q.z+1e-5):q.z);if(k>0.){vec3 h=vec3(p.x,${WY},p.y)+q*k;vec2 u=vec2(.5+sign(p.y)*h.x/uCw,(h.y-${(CY-CH/2).toFixed(3)})/${CH.toFixed(2)});
     if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec4 x=texture2D(uC,u);m=mix(m,pow(x.rgb,vec3(2.2))*(day+uN*.7),smoothstep(.4,.6,x.a));}}}
  vec3 c=mix(c0,m,f)+uSunC*pow(max(dot(q,uSun),0.),420.)*5.*step(0.,uSun.y);
  c=mix(c,vec3(.85,.9,.93)*(day+uN*vec3(.35,.5,.55)),clamp(foam,0.,.85));
  // in the snow the basin freezes over, with drifts along the rim
  if(uIce>.01){float w=wN(p*1.7)*.6+wN(p*4.3+9.)*.4,sn=smoothstep(.34,.62,w+.33*smoothstep(1.6,3.,r));vec3 ice=mix(mix(vec3(.3,.42,.48),vec3(.45,.55,.6),wN(p*9.))*day+m*f*.6,vec3(.8,.85,.92)*(day+uN*vec3(.4,.3,.19)),sn);c=mix(c,ice+uN*lamp*vec3(.1,.24,.27)*(1.-sn*.6),uIce);}
  c*=mix(.62,1.,smoothstep(${R},${(R-.14).toFixed(2)},r));                                      // the rim's shade on the water
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

// aS: x the jet it belongs to (below zero: a drop thrown up where that jet lands), y its moment, z and w chance
const jetV=`uniform float uT,uK,uPx;uniform vec3 uAt;attribute vec4 aS;varying vec2 q;varying float a,vH;
#include <fog_pars_vertex>
void main(){float drop=step(aS.x,-.5),j=drop>.5?-aS.x-1.:aS.x,tall=step(11.5,j),b=(j+.5)*.5235988,g=9.81,k=sqrt(max(uK,.0001));
  vec2 dir=vec2(cos(b),sin(b)),o=2.65*dir;float up=4.32,out_=1.59;
  if(tall>.5){float i=j-12.;o=vec2(mod(i,2.)<.5?-2.:2.,i<1.5?-.85:.85);up=5.9;out_=0.;}
  up*=k*(1.+.03*sin(uT*2.1+j*1.7));float life=2.*up/g;vec3 c=vec3(o.x,${WY},o.y),v=vec3(-dir.x*out_*k*step(j,11.5),up,-dir.y*out_*k*step(j,11.5));vec2 h=fract(vec2(aS.z*7.31,aS.w*5.17))-.5;float t,w,sw=1.;
  if(drop>.5){c+=v*life;c.y=${WY};life=.2+.22*aS.w;t=fract(uT/life*.9+aS.y)*life;float d=6.2831853*aS.z;v=vec3(cos(d)*.8*(.3+aS.w),g*life*.5,sin(d)*.8*(.3+aS.w));w=.011+.008*aS.w;}
  else{t=fract(uT/life+aS.y)*life;v.xz+=h*(tall>.5?.34:.16);v.y*=1.-.1*aS.w*tall;w=.016+.02*t/life;sw=1.7;}
  c+=v*t;c.y-=.5*g*t*t;v.y-=g*t;c+=uAt;vec3 e=c-cameraPosition;float l=length(e),wd=max(w,l*uPx);vec3 sd=normalize(cross(v,e));
  q=position.xy;float len=drop>.5?wd*1.5:max(.075,length(v)*.028)*sw;vec4 mvPosition=viewMatrix*vec4(c+normalize(v)*len*position.y+sd*wd*position.x,1.);gl_Position=projectionMatrix*mvPosition;
  vH=c.y;a=step(.03,uK)*min(1.,w/wd+.12)*(drop>.5?.75*(1.-t/life*.5):.62-.27*t/life)*smoothstep(${(WY-.03).toFixed(2)},${(WY+.05).toFixed(2)},c.y+wd);
  #include <fog_vertex>
}`,jetF=`uniform float uN;uniform vec3 uL,uSunC;varying vec2 q;varying float a,vH;
#include <common>
#include <fog_pars_fragment>
void main(){float s=max(1.-q.x*q.x,0.)*max(1.-q.y*q.y,0.),k=a*s;if(k<.01)discard;
  gl_FragColor=vec4(vec3(.86,.93,.97)*(uL*1.35+uSunC*.3)+uN*vec3(.42,.8,.88)*(.25+.75*exp(-(vH-.4)*1.3)),k);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

let water=null,jets=null,q='',face=null;
F.build=(scene,x,z)=>{const g=F.group=new T.Group(),stone=LIT.std(0xC9C3B6,.8,0,{side:T.DoubleSide}),add=(geo,m)=>{const o=new T.Mesh(geo,m);o.castShadow=o.receiveShadow=true;o.userData.noRain=1;g.add(o);return o};   // noRain: too small to keep the ground around it dry
  g.position.set(x,0,z);U.uAt.value.set(x,0,z);scene.add(g);
  add(turned([[3.42,0],[3.42,.4],[3.5,.43],[3.5,.52],[3.46,.55],[3.08,.55],[R,.52],[R,.12],[.9,.12]],56),stone);
  add(turned([[1.02,.12],[1.02,.5],[.84,.55],[.62,.74],[.62,1.0],[.86,1.1],[.86,TOP],[0,TOP]],32),stone);
  water=new T.Mesh(new T.CircleGeometry(R+.01,48).rotateX(-Math.PI/2),new T.ShaderMaterial({fog:true,uniforms:Object.assign({fogColor:{value:new T.Color()},fogDensity:{value:0},fogNear:{value:1},fogFar:{value:2}},GFX.skyU,U),vertexShader:waterV,fragmentShader:waterF()}));
  water.position.y=WY;water.userData.noRain=1;g.add(water);
  const jg=new T.InstancedBufferGeometry(),n=NJ*Q.high[0]+Q.high[1],s=new Float32Array(n*4);jg.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));jg.setIndex([0,1,2,0,2,3]);
  jg.setAttribute('aS',new T.InstancedBufferAttribute(s,4));jg.boundingSphere=new T.Sphere(new T.Vector3(0,1.4,0),3.8);
  jets=new T.Mesh(jg,new T.ShaderMaterial({fog:true,transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:Object.assign({fogColor:{value:new T.Color()},fogDensity:{value:0},fogNear:{value:1},fogFar:{value:2},uSunC:GFX.skyU.uSunC},U),vertexShader:jetV,fragmentShader:jetF}));
  jets.renderOrder=4;g.add(jets);[water,jets].forEach(o=>{o.raycast=()=>{}});
  LIT.lamp(x,z,2.4,.45)};

// the crest as a solid plate: its outline is read from the picture itself, so nothing is stretched or cut. Parts that stand
// apart in the picture (the stars above the crest) become plates of their own, each on a thin rod
F.crest=img=>{if(!F.group||face||!img.naturalWidth)return;const H=512,W=Math.round(H*img.naturalWidth/img.naturalHeight),c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.drawImage(img,0,0,W,H);
  const d=x.getImageData(0,0,W,H).data,k=CH/H,cx=W/2,cy=H/2,id=new Uint8Array(W*H),parts=[];
  for(let s=0;s<W*H;s++){if(id[s]||d[s*4+3]<=128)continue;const n=parts.length+1,l=[s];let e=0,sx=0,sy=0;id[s]=n;while(e<l.length){const p=l[e++],X=p%W,Y=p/W|0;sx+=X;sy+=Y;[[1,0],[-1,0],[0,1],[0,-1]].forEach(([i,j])=>{const u=X+i,v=Y+j,o=v*W+u;if(u>=0&&v>=0&&u<W&&v<H&&!id[o]&&d[o*4+3]>128){id[o]=n;l.push(o)}})}
    parts.push({n,s:e,x:sx/e,y:sy/e});if(n>250)break}
  const big=parts.filter(p=>p.s>W*H*.002).sort((a,b)=>b.s-a.s),out=big.map((p,j)=>{const pt=[],N=j?90:180;for(let i=0;i<N;i++){const a=i/N*2*Math.PI,u=Math.cos(a),v=Math.sin(a);let r=H;for(;r>2;r-=.5){const X=Math.round(p.x+u*r),Y=Math.round(p.y-v*r);if(X>=0&&Y>=0&&X<W&&Y<H&&id[Y*W+X]===p.n)break}pt.push(new T.Vector2((p.x+u*(r+1)-cx)*k,(cy-p.y+v*(r+1))*k))}return pt});
  // under the picture: gold, for the hair's breadth between the drawing and the edge of the plate
  x.globalCompositeOperation='destination-over';x.fillStyle='#C9A24B';out.forEach(pt=>{x.beginPath();pt.forEach((p,i)=>x[i?'lineTo':'moveTo'](cx+p.x/k,cy-p.y/k));x.closePath();x.fill()});
  const tex=new T.CanvasTexture(c);tex.encoding=T.sRGBEncoding;tex.anisotropy=8;const raw=new T.CanvasTexture(c);U.uC.value=raw;U.uCw.value=W*k;
  const geo=new T.ExtrudeGeometry(out.map(p=>new T.Shape(p)),{depth:.16,bevelEnabled:true,bevelThickness:.02,bevelSize:.015,bevelSegments:1,curveSegments:1});geo.translate(0,0,-.08);
  {const P=geo.attributes.position,N=geo.attributes.normal,V=geo.attributes.uv;for(let i=0;i<P.count;i++){const s=P.getZ(i)<0?-1:1;V.setXY(i,Math.min(.999,Math.max(.001,.5+s*P.getX(i)/(W*k))),Math.min(.999,Math.max(.001,.5+P.getY(i)/CH)))}}
  const gold=LIT.std(0xC9A24B,.35,.75);face=LIT.std(0xffffff,.42,0,{map:tex,emissive:0xffffff,emissiveMap:tex,emissiveIntensity:0});const o=F.plate=new T.Mesh(geo,[face,gold]);o.position.y=CY;o.castShadow=o.receiveShadow=true;o.userData.noRain=1;F.group.add(o);
  big.slice(1).forEach(p=>{const a=new T.Vector3((p.x-cx)*k,(cy-p.y)*k,0),b=new T.Vector3((big[0].x-cx)*k,(cy-big[0].y)*k,0).sub(a),n=b.length(),r=new T.Mesh(new T.CylinderGeometry(.022,.022,n*.5,6),gold);b.normalize();r.position.copy(a).addScaledVector(b,n*.25);r.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b);r.userData.noRain=1;o.add(r)});
  LIT.shadowDirty()};

// once a frame. night: 0 to 1, light: how bright the sky's light is
F.step=(dt,camera,light,night,px)=>{if(!water)return;const v=WX.v;
  if(q!==GFX.q){q=GFX.q;const n=Q[q]||Q.med,A=jets.geometry.attributes.aS;let i=0,h=17;const r=()=>(h=h*16807%2147483647)/2147483647;for(let k=0;k<60;k++)r();
    for(let j=0;j<NJ;j++)for(let k=0;k<n[0];k++)A.setXYZW(i++,j,(k+.6*r())/n[0],r(),r());for(let k=0;k<n[1];k++)A.setXYZW(i++,-1-k%NJ,r(),r(),r());A.needsUpdate=true;jets.geometry.instanceCount=i;
    water.material.defines=n[2]?{MOVING:1}:{};water.material.needsUpdate=true}
  U.uT.value=(U.uT.value+dt)%3600;U.uK.value=Math.max(0,1-1.6*Math.max(v.white,v.snow));U.uIce.value=v.white;U.uRn.value=v.rain;U.uN.value=night;U.uL.value.copy(light);U.uPx.value=px;
  jets.visible=jets.geometry.instanceCount>0&&U.uK.value>.03;if(face)face.emissiveIntensity=.42*night};
})();
