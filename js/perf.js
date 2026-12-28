// Keeps the page smooth on weak computers: picks the quality level by itself ("Auto"), changes the drawing resolution in small
// steps, joins things that stand still so that they are drawn together, and says so clearly when 3D is missing or lost.
(()=>{
const T=THREE,P=window.PERF={sel:'auto',q:'med',scale:1,log:[]};
const now=()=>performance.now();

// ---- the ladder that Auto climbs up and down: quality level, share of the full resolution ----
const L=P.LADDER=[['vlow',.5],['vlow',.62],['vlow',.75],['low',.7],['low',.85],['low',1],['med',.8],['med',1]],TOP=L.length-1;
const FIX={vlow:.75};   // resolution of a level chosen by hand (the others: full)
P.pixelRatio=()=>Math.min(devicePixelRatio||1,2)*P.scale;

// first guess, from what the browser tells about the computer. Measuring corrects it within seconds
P.guess=(name,o={})=>{const n=String(name||'').toLowerCase(),cores=o.cores||4,mem=o.mem||8,mob=!!o.mobile;
  if(/swiftshader|llvmpipe|softpipe|basic render|software/.test(n))return 0;
  if(mob)return 5;
  if(/nvidia|geforce|rtx|gtx|quadro|radeon (rx|pro)|apple m\d|\barc\b/.test(n)&&!/geforce (\d{3}m?|mx\d+)\b/.test(n))return cores>2?TOP:5;
  if(/iris|radeon|geforce|adreno x/.test(n))return 5;
  if(/intel/.test(n))return cores<=4||mem<=4?3:4;
  return cores>=8&&mem>=8?6:cores<=2||mem<=2?2:4};

let idx=TOP,R=null,apply=null,say=null,ext=null,gl=null,q=null,qn=0;
const S={dt:[],cpu:[],gpu:[],from:0,slow:0,fast:0,cap:TOP,capTill:0,fails:0,upAt:-1e9,last:0,t0:0};
const med=a=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y);return b[b.length>>1]};
const clear=ms=>{S.dt.length=S.cpu.length=S.gpu.length=0;S.from=now()+ms;S.last=0};
P.settle=(ms=700)=>{clear(ms);S.slow=S.fast=0};   // something changed (view, weather, match): what follows at once does not count
function go(i,why){i=Math.max(0,Math.min(TOP,i));if(i===idx)return;const old=L[idx],n=L[i],down=i<idx;idx=i;P.log.push([Math.round(now()),L[i].join(' '),why]);
  P.scale=n[1];const lev=n[0]!==old[0];P.q=n[0];apply(n[0],lev);if(lev&&down)say();P.settle(lev?2500:600)}
P.select=(sel,first)=>{P.sel=sel;if(sel==='auto'){if(!first){S.cap=TOP;S.fails=0}P.q=L[idx][0];P.scale=L[idx][1]}else{P.q=sel;P.scale=FIX[sel]||1}if(!first)apply(P.q,true);P.settle(2500)};

// one look at the last couple of seconds. ms: time between frames, cpu/gpu: work in one frame (gpu 0: this browser does not tell)
P.judge=(ms,cpu,gpu,t=now())=>{const work=Math.max(cpu,gpu);
  if(ms>25){S.fast=0;
    if(!gpu&&(P.state().ext||ms>900&&cpu<ms*.1))return 0;  // no measurement yet, or a page in the background that gets one frame a second
    if(gpu&&work<ms*.4)return 0;                          // long pauses with little work: the browser or the battery saver holds the frames back
    if(!gpu&&ms<45&&L[idx][0]!=='med'&&idx<=3)return 0;   // cannot tell which it is: do not go all the way down for a steady 30
    S.slow++;if(S.slow<2&&ms<50)return 0;
    if(t-S.upAt<25000){S.cap=idx-1;S.fails++;S.capTill=t+(idx&&L[idx-1][0]!==L[idx][0]?6e5:6e4*2**Math.min(S.fails,5))}   // the last step up was too much: stay below it for a good while
    S.slow=0;return ms>90?-3:ms>45?-2:-1}
  S.slow=0;if(idx>=TOP)return 0;if(t>S.capTill)S.cap=TOP;if(idx>=S.cap)return 0;
  const lev=L[idx+1][0]!==L[idx][0],room=gpu?work<(lev?6:9.5):ms<17.6&&cpu<(lev?5:8);
  S.fast=room?S.fast+1:0;if(S.fast<(lev?5:3))return 0;S.fast=0;S.upAt=t;return 1};
const WIN=1600;let next=null;   // a change waits for the start of the next frame: a new size empties the picture, so it has to be drawn right after
function look(){const t=now(),n=S.dt.length,sum=t-S.from;if(sum<WIN||(n<12&&sum<3500)||n<4)return;
  const ms=med(S.dt),cpu=med(S.cpu),gpu=S.gpu.length?med(S.gpu):0;P.now={ms,cpu,gpu};S.dt.length=S.cpu.length=S.gpu.length=0;S.from=t;
  if(P.sel!=='auto')return;const d=P.judge(ms,cpu,gpu);if(d)next=[idx+d,`${ms.toFixed(1)} ms, cpu ${cpu.toFixed(1)}, gpu ${gpu.toFixed(1)}`]}

// ---- called round every frame ----
P.begin=()=>{if(next){const n=next;next=null;if(P.sel==='auto')go(...n)}const t=S.t0=now();if(S.last&&t>S.from&&!document.hidden)S.dt.push(t-S.last);S.last=t;
  if(ext&&!q&&qn++%3===0){q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q);q.open=true;q.at=t}};
P.end=()=>{const t=now();if(q&&q.open){gl.endQuery(ext.TIME_ELAPSED_EXT);q.open=false}
  else if(q&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){if(!gl.getParameter(ext.GPU_DISJOINT_EXT)&&q.at>S.from)S.gpu.push(gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6);gl.deleteQuery(q);q=null}
  if(t>S.from){S.cpu.push(t-S.t0);look()}};
P.seen=true;P.idle=()=>!R||P.lost||!P.seen;   // nothing to draw: no 3D, or the picture is scrolled out of sight

P.init=(r,o)=>{R=r;apply=o.apply;say=o.say;gl=r.getContext();let name='';
  try{const e=gl.getExtension('WEBGL_debug_renderer_info');name=gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER);ext=r.capabilities.isWebGL2&&gl.getExtension('EXT_disjoint_timer_query_webgl2')}catch(e){}
  P.gpuName=name;idx=P.guess(name,{cores:navigator.hardwareConcurrency,mem:navigator.deviceMemory,mobile:matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<900});
  try{if(sessionStorage.getItem('svLost')){sessionStorage.removeItem('svLost');idx=Math.max(0,Math.min(idx-2,3))}}catch(e){}   // the last visit ran out of graphics memory: start lower
  document.addEventListener('visibilitychange',()=>P.settle(1500));
  if(window.IntersectionObserver)new IntersectionObserver(e=>{P.seen=e[e.length-1].isIntersecting;P.settle(800)}).observe(r.domElement);
  r.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();P.lost=true;q=null;ext=null;try{sessionStorage.setItem('svLost','1')}catch(x){}o.lost()})};
P.noTimer=()=>{ext=null;q=null};   // for tests: as in a browser that does not tell the graphics time
P.state=()=>({idx,step:L[idx],cap:S.cap,ext:!!ext});P.jump=i=>go(i,'test');

// stands in for the renderer where there is no WebGL, so that the rest of the page (sections, seat map, booking) still works
P.noGL=canvas=>{const no=()=>{};return{domElement:canvas,fake:true,capabilities:{isWebGL2:false,getMaxAnisotropy:()=>1},extensions:{get:()=>null},shadowMap:{},properties:{get:()=>({})},info:{render:{}},
  setPixelRatio:no,getPixelRatio:()=>1,setSize:no,getSize:v=>v.set(1,1),getDrawingBufferSize:v=>v.set(1,1),setRenderTarget:no,getRenderTarget:()=>null,clear:no,render:no,compile:no,readRenderTargetPixels:no,getClearColor:c=>c,getClearAlpha:()=>0,setClearColor:no,getContext:()=>null}};

// ---- joining: still parts that share a material become one mesh, drawn in one go ----
// skip: meshes that move. keep: groups that move or are switched on and off, so their parts stay inside them.
// into: a group standing in for several that are always switched together (the poles of all flags)
P.join=(scene,skip,keep,into=new Map())=>{const G=new Map(),no=new Set(skip),hold=new Set(keep),home=o=>{let p=o.parent;while(p!==scene&&!hold.has(p)&&!into.has(p)){if(!p||!p.visible)return null;p=p.parent}return p};scene.updateMatrixWorld();const base=T.Object3D.prototype.onBeforeRender;let was=0,is=0;
  scene.traverse(o=>{const m=o.material,g=o.geometry;if(!o.isMesh||o.isInstancedMesh||o.isSkinnedMesh||o.children.length||!o.visible||no.has(o)||Array.isArray(m)||m.transparent||m.isShaderMaterial||Object.keys(o.userData).length||o.onBeforeRender!==base||o.customDepthMaterial||g.groups.length>1&&g.drawRange.count!==Infinity||g.morphAttributes.position)return;
    const at=Object.keys(g.attributes).sort();if(at.some(k=>g.attributes[k].isInterleavedBufferAttribute||!(g.attributes[k].array instanceof Float32Array)))return;
    const h=home(o);if(!h)return;const k=[(into.get(h)||h).uuid,m.uuid,o.castShadow,o.receiveShadow,o.renderOrder,o.layers.mask,at.map(a=>a+g.attributes[a].itemSize)].join();G.has(k)?G.get(k).push(o):G.set(k,[o])});
  const v=new T.Vector3(),nm=new T.Matrix3();
  G.forEach(l=>{if(l.length<2)return;const a=l[0],h0=home(a),to=into.get(h0)||h0,inv=new T.Matrix4().copy(to.matrixWorld).invert(),M=new T.Matrix4(),names=Object.keys(a.geometry.attributes);let n=0,ni=0;l.forEach(o=>{const g=o.geometry,c=g.attributes.position.count;n+=c;ni+=g.index?g.index.count:c});
    const out={},ix=n>65535?new Uint32Array(ni):new Uint16Array(ni);names.forEach(k=>{const s=a.geometry.attributes[k].itemSize;out[k]=new T.BufferAttribute(new Float32Array(n*s),s)});let p=0,q=0;
    l.forEach(o=>{const g=o.geometry,c=g.attributes.position.count;M.multiplyMatrices(inv,o.matrixWorld);nm.getNormalMatrix(M);const flip=M.determinant()<0;
      names.forEach(k=>{const s=g.attributes[k],d=out[k];if(k==='position'||k==='normal')for(let i=0;i<c;i++){v.fromBufferAttribute(s,i);k==='position'?v.applyMatrix4(M):v.applyMatrix3(nm).normalize();d.setXYZ(p+i,v.x,v.y,v.z)}else d.array.set(s.array.subarray(0,c*s.itemSize),p*s.itemSize)});
      const m=g.index?g.index.count:c;for(let i=0;i<m;i++){const j=flip?i-i%3+[0,2,1][i%3]:i;ix[q+i]=p+(g.index?g.index.getX(j):j)}p+=c;q+=m});
    const g=new T.BufferGeometry();names.forEach(k=>g.setAttribute(k,out[k]));g.setIndex(new T.BufferAttribute(ix,1));
    const m=new T.Mesh(g,a.material);['castShadow','receiveShadow','renderOrder'].forEach(k=>{m[k]=a[k]});m.layers.mask=a.layers.mask;m.raycast=()=>{};to.add(m);l.forEach(o=>o.parent.remove(o));was+=l.length;is++});
  return P.joined=[was,is]};
})();
