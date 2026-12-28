// Bakes js/light-data.js: the light that reaches each probe of LIT.grid from every side, with bounces.
// How to run: open the site from a local server, paste this file into the browser's console, then `await BAKE()`.
// It returns the text of js/light-data.js (about a minute on a mid-range graphics card). Bake again after moving large
// things such as stands, roof, facade or paving. Nothing on the page is changed for good: reload it afterwards.
window.BAKE=async(bounces=3)=>{
  const T=THREE,G=LIT.grid,NP=G.nx*G.ny*G.nz,S=16,N=2048,PER=N/S,CAP=Math.floor(PER*PER/6),t0=performance.now();
  window.requestAnimationFrame=()=>0;await new Promise(r=>setTimeout(r,200));
  // only what is large enough to matter; people, single seats, trees, nets and lamp globes stay out
  const keep=new Set([pitch,ground,roof,beam,...secs.map(s=>s.mesh)]);scene.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||keep.has(o))return;const g=o.geometry;g.computeBoundingSphere();if(g.boundingSphere.radius>2.2&&!(o.material.transparent)&&o.material!==lampHM)keep.add(o)});
  scene.traverse(o=>{if((o.isMesh||o.isLine||o.isSprite||o.isPoints)&&!keep.has(o)&&o!==GFX.dome)o.visible=false});CONC.visible=false;
  GFX.dome.material=GFX.dome.material.clone();const DU=GFX.dome.material.uniforms;
  renderer.toneMapping=T.NoToneMapping;
  const rt=new T.WebGLRenderTarget(N,N,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter}),cam=new T.PerspectiveCamera(90,1,.12,700),buf=new Float32Array(N*N*4);
  // faces: camera basis (right, up, forward)
  const F=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(f=>{const v=new T.Vector3(...f),u=Math.abs(v.y)>.5?new T.Vector3(0,0,1):new T.Vector3(0,1,0),q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(),v,u));return q});
  const dirs=F.map(q=>{const o=[];for(let y=0;y<S;y++)for(let x=0;x<S;x++){const a=(x+.5)/S*2-1,b=(y+.5)/S*2-1,l=Math.hypot(a,b,1),d=new T.Vector3(a/l,b/l,-1/l).applyQuaternion(q);o.push([d.x,d.y,d.z,4/(S*S)/(l*l*l)])}return o});
  // probes inside the stands see only the undersides of things: they are filled in from their neighbours
  const yStand=d=>{let y=0;for(const t of D.tiers){if(d>=t.d0)y=Math.max(y,t.y0+t.h*Math.min(1,(d-t.d0)/(t.d1-t.d0)))}return y};
  const depth=(x,z)=>{let a=0,b=60;for(let i=0;i<24;i++){const m=(a+b)/2,n=seN(m);if(Math.pow(Math.abs(x)/(HW+m),n)+Math.pow(Math.abs(z)/(HH+m),n)>1)a=m;else b=m}return a};
  const P=[],bad=new Uint8Array(NP);for(let k=0;k<G.nz;k++)for(let j=0;j<G.ny;j++)for(let i=0;i<G.nx;i++){const x=G.x0+i*G.s,y=G.y0+j*G.sy,z=G.z0+k*G.s,d=depth(x,z);bad[P.length]=d>D.tiers[0].d0&&d<D.roof.d1+.3&&y<yStand(d)+.3?1:0;P.push([x,y,z])}
  const good=P.map((_,i)=>i).filter(i=>!bad[i]),out=()=>new Float32Array(NP*12);
  const fill=f=>{const b=bad.slice();for(let r=0;r<6;r++){const nb=[];for(let i=0;i<NP;i++){if(!b[i])continue;const x=i%G.nx,y=(i/G.nx|0)%G.ny,z=i/(G.nx*G.ny)|0;let w=0;const a=new Float64Array(12);
      [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].forEach(([p,q,s])=>{const X=x+p,Y=y+q,Z=z+s;if(X<0||Y<0||Z<0||X>=G.nx||Y>=G.ny||Z>=G.nz)return;const j=X+G.nx*(Y+G.ny*Z);if(b[j])return;const v=q>0?3:1;w+=v;for(let c=0;c<12;c++)a[c]+=v*f[(c/4|0)*NP*4+j*4+c%4]});
      if(w)nb.push([i,a.map(v=>v/w)])}nb.forEach(([i,a])=>{for(let c=0;c<12;c++)f[(c/4|0)*NP*4+i*4+c%4]=a[c];b[i]=0})}};
  const gather=async f=>{for(let s=0;s<good.length;s+=CAP){const set=good.slice(s,s+CAP);renderer.autoClear=true;rt.scissorTest=false;rt.viewport.set(0,0,N,N);renderer.setRenderTarget(rt);renderer.clear();
      set.forEach((p,n)=>{cam.position.set(...P[p]);F.forEach((q,k)=>{const t=n*6+k,x=t%PER*S,y=(t/PER|0)*S;cam.quaternion.copy(q);cam.updateMatrixWorld();rt.viewport.set(x,y,S,S);rt.scissor.set(x,y,S,S);rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.render(scene,cam)})});
      renderer.readRenderTargetPixels(rt,0,0,N,N,buf);
      set.forEach((p,n)=>{const a=new Float64Array(12);F.forEach((q,k)=>{const t=n*6+k,x0=t%PER*S,y0=(t/PER|0)*S;dirs[k].forEach((d,e)=>{const i=((y0+(e/S|0))*N+x0+e%S)*4,w=d[3]/(4*Math.PI);for(let c=0;c<3;c++){const v=Math.min(buf[i+c],30)*w;a[c*4]+=v;a[c*4+1]+=2*v*d[0];a[c*4+2]+=2*v*d[1];a[c*4+3]+=2*v*d[2]}})});
        for(let c=0;c<12;c++)f[(c/4|0)*NP*4+p*4+c%4]=a[c]});await new Promise(r=>setTimeout(r,0))}fill(f)};
  const zero=out(),res=[];nightK=nightT=0;applyNight(0);GFX.render(scene,camera);LIT.frozen=true;
  for(let part=0;part<3;part++){nightK=nightT=part===2?1:0;applyNight(nightK);
    if(part===2){lampHM.emissiveIntensity=0;LIT.lampLight(0);sun.intensity=0}if(part===0)sun.intensity=0;
    if(part!==2){[lampHM,...LIT.lampM,...busLights,floodMat,lamp.material].forEach(m=>{m.emissiveIntensity=0})}
    hemi.intensity=0;['uSunC','uGnd'].forEach(k=>DU[k].value.setScalar(0));DU.uNight.value=0;['uTop','uHor'].forEach(k=>DU[k].value.setScalar(part===0?1:0));
    let cur=null;for(let b=0;b<=bounces;b++){if(cur){LIT.setData([cur,zero,zero]);LIT.mix([1,1,1],[0,0,0],[0,0,0])}else LIT.setData(null);const f=out();await gather(f);cur=f;window.BAKEP=[part,b,((performance.now()-t0)/1000).toFixed(0)+'s']}
    res.push(cur)}
  const [b64,sc]=LIT.pack(res);window.BAKER=res;
  return`// baked by tools/bake-light.js: ${G.nx}x${G.ny}x${G.nz} light probes (sky, sun, night)\nwindow.LIT&&LIT.load("${b64}",${JSON.stringify(sc)});\n`};
