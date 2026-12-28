// The referee team, and what happens after the final whistle: the players shake hands, thank their fans and walk through the
// canopy into the tunnel, followed by the substitutes and the referees. Runs on the clock of the match, so it keeps to its speed.
// Loaded after the page's own script (it uses SIM, players, entr and the helpers of the match there).
(()=>{
'use strict';
const F=window.FT={on:false,st:'',t:0,look:[0,1,20],half:14};
const FILE_Z=28,GAP=1.5,SHIFT=2.6,SHAKE=4.8,FANS=4.4,FORM_T=1.2,V=3.2,LANE=.75,IN=TUN_Z1-.9;   // the two files, how they pass each other, the way in
const man=(shirt,shorts,i,sock)=>Object.assign(mkPlayer(shirt,shorts,i,0,sock),{vx:0,vz:0,ox:0,oz:0,ry:0,gone:false});
const REF=entr.ref=man(REFKIT,0x111214,2,0x111214);entr.refRoute=mkRoute(0,0,LROW);
const ARS=entr.ars=[1,3].map(i=>man(REFKIT,0x111214,i,0x111214)),REFS=[REF,...ARS];
// where they wait beside the way to the tunnel, and on which side of the files they get there
const SPOT=[[1.95,31.9],[-1.95,33.2],[1.95,33.2]],STEP_Z=HH+1.35;
const SUBS=[-12,12].flatMap((x0,tm)=>Array.from({length:7},(_,i)=>{const o=man(0xffffff,0xffffff,i*3+tm*5+1);o.g.visible=false;o.side=tm?1:-1;o.team=tm;o.bx=benchX(x0,i);o.n=tm?i:6-i;return o}));   // n: 0 sits nearest to the tunnel
const put=(o,x,z)=>{o.x=o.ox=x;o.z=o.oz=z;o.vx=o.vz=0};
// the coaches: STAFF[0..2] of the hosts, [3..5] of the guests. staff 0 is the head coach in the technical area in front of his bench,
// 1 and 2 are his assistants, on the floor of the dugout at its two ends, where they stay below the roof and hide nothing from the stand
const STAFF=[0,1].flatMap(tm=>[0,1,2].map(i=>{const o=man(0xffffff,0xffffff,[3,1,4][i]+tm*2);o.g.visible=false;o.staff=i;o.team=tm;o.side=tm?1:-1;o.col.warm=true;o.wt=i;o.gt=o.mood=0;return o}));
const ALL=()=>[...players,...REFS,...SUBS,...STAFF],AREA=[7.4,16.3],PITZ=HH+2.92,place=o=>o.staff?[o.side*(o.staff===1?7.35:16.65),PITZ]:[o.side*14.6,HH+1.8];
const staffHome=()=>{F.sc=null;STAFF.forEach(o=>{o.gone=false;plain(o);o.path=null;o.mood=o.gt=0;put(o,...place(o));o.tx=o.x;o.tz=o.z})};
const refHome=()=>REFS.forEach((o,i)=>{o.gone=false;put(o,...KO_REFS[i])});
const plain=o=>{o.ges=o.hs=o.sq=null;o.fy=undefined};refHome();staffHome();

F.vis=()=>{if(entr.on)return;const c=$('players').checked;players.forEach(o=>{o.g.visible=c&&!o.gone});REFS.forEach(o=>{o.g.visible=c&&!o.gone});
  const near=o=>Math.hypot(o.x-camera.position.x,o.g.position.y+1.2-camera.position.y,o.z-camera.position.z)<=.9,n=c&&$('bench').checked;
  SUBS.forEach(o=>{o.g.visible=n&&F.on&&!!o.out&&!o.gone&&!near(o)});STAFF.forEach(o=>{o.g.visible=n&&!o.gone&&!(o.path&&o.ps<=0)&&!near(o)})};
// back to the state of a match about to start: everybody in his place, the substitutes on the bench
F.clear=()=>{if(!entr.on)staffHome();if(!F.on)return;F.on=false;F.st='';ALL().forEach(o=>{o.gone=false;plain(o)});players.forEach(o=>{const p=(o.tm?KO_AWAY:KO_HOME)[o.i];put(o,p[0],p[1]);o.ry=o.tm?-Math.PI/2:Math.PI/2});
  SUBS.forEach(o=>{o.out=false});refHome();benchG.visible=$('bench').checked;LIT.shadowDirty();F.vis()};

// ---- moving ----
// towards a point, keeping clear of the others; thru: does not slow down for it
function go(o,x,z,v,dt,thru){let dx=x-o.x,dz=z-o.z;const L=Math.hypot(dx,dz)||1e-6;if(thru&&L<3){dx*=3/L;dz*=3/L}
  if(L>.6){let px=0,pz=0;for(const n of F.near){if(n===o||n.gone)continue;const ex=o.x-n.x,ez=o.z-n.z,d=Math.hypot(ex,ez);if(d<1.4&&d>1e-4){const f=(1.4-d)*2.2;px+=(ex-ez*.7)/d*f;pz+=(ez+ex*.7)/d*f}}dx+=px;dz+=pz}
  playerMove(o,o.x+dx,o.z+dz,v,dt);return L}
const slot=(o,s)=>[o.side*.55,FILE_Z-GAP*o.fk-o.side*s];
// to his place in the file from outside, never through the files; those from the wrong side go round the far end
function gather(o,dt){const s=o.side,[x,z]=slot(o,SHIFT),far=FILE_Z-GAP*10-SHIFT-2.6,q=o.x*s;
  if(q<.2){if(o.z>far+1.2)return 9+go(o,-s*Math.max(3.2,Math.abs(o.x)*.8),far,6.6,dt,true);return 9+go(o,s*3,far,6.6,dt,true)}
  if(q<2.1&&Math.abs(o.z-z)>1.1)return 5+go(o,s*2.9,o.z+clamp(z-o.z,-1.6,1.6),6.6,dt,true);   // out of the file first, then along it
  if(q>2.9&&Math.abs(o.z-z)>.4||q>1.2&&Math.abs(o.z-z)>1)return 3+go(o,s*2.6,z,6.6,dt,q>5);
  return go(o,x,z,q>1.6?4:2.4,dt)}
function refGo(o,i,dt){const s=Math.sign(SPOT[i][0]);if(o.z<30.5&&o.x*s<4.6)return 9+go(o,s*5.4,clamp(o.z+4,-HH-1,29.5),6.6,dt,true);return go(o,...SPOT[i],o.z<26?6.6:4.4,dt)}
// a hand each to a point between two people
const yawOf=o=>o.g.rotation.y,side=(o,x,z)=>(x-o.x)*Math.cos(yawOf(o))-(z-o.z)*Math.sin(yawOf(o))>0?0:1;
function hands(a,b){const x=(a.x+b.x)/2,z=(a.z+b.z)/2;[a,b].forEach(o=>{o.hs=[x,1.08,z];o.hk=side(o,x,z)})}

// ---- the substitutes: up from the seat, up the steps, later along the touchline and in ----
const BZ=HH+3.55,floorY=z=>z>HH+3.1?-SINK+PLAT:z>HH+2.8?-SINK+PLAT*(z-HH-2.8)/.3:z>HH+2.15?-SINK*(z-HH-2.15)/.65:0;
const subPath=o=>o.path=mkPath([[o.bx,STEP_Z],[o.side*2.9,STEP_Z-.1],[o.side*1.6,HH+1.7],[o.side*LANE,HH+2.8],[o.side*LANE,IN+.2]]);
const follow=(o,s,dt)=>{const q=routeAt(o.path,Math.max(0,s));o.vx=(q.x-o.x)/dt;o.vz=(q.z-o.z)/dt;if(q.end)o.gone=true};
const JOIN=(HH+2.8-(FILE_Z-GAP*10))/V+.55,ramp=t=>t<=0?0:V*(t-.3*(1-Math.exp(-t/.3)));   // when the first substitute may follow the last player

// ---- the coaches ----
const floorS=z=>z>HH+2.7?-SINK:z>HH+2.15?-SINK*(z-HH-2.15)/.55:0;
// the colours of the kit being worn, as a tracksuit
function staffKit(){[0,1].forEach(tm=>{const c=players[2+tm].col,d=STAFF[tm*3].col;if(d.shirt===c.shirt&&d.col2===c.col2&&d.pat===c.pat&&d.shorts===c.shorts)return;
  STAFF.forEach(o=>{if(o.team===tm)Object.assign(o.col,{shirt:c.shirt,col2:c.col2,pat:c.pat,slv:c.slv,shorts:c.shorts})});if(MM_)MM_.dirty=true})}
// out of the tunnel behind the players and to the bench
F.staffOut=()=>STAFF.forEach(o=>{const [x,z]=place(o),l=o.side*.9;plain(o);o.gone=false;o.path=mkPath([[l,TUN_Z1-.8],[l,HH+1.9],[o.side*2.4,HH+1.15],[x,HH+1.15],[x,z]]);o.ps=-(10.3+o.staff*.8)*2.4;put(o,l,TUN_Z1-.8);o.tx=x;o.tz=z});
// a head coach during play: paces his area, points and claps; with somebody in the stand or on the bench watching, he keeps out of the way
function coach(o,dt){const b=SIM.b,s=o.side,cam=curView===(o.team?'benchA':'benchH'),lo=cam?13.8:AREA[0],hi=AREA[1];
  if(cam&&F.cv!==curView)put(o,s*clamp(Math.abs(o.x),14.3,hi),o.z);
  if((o.wt-=dt)<=0){const r=Math.random();o.wt=2.5+Math.random()*5;o.tx=s*clamp(7.4+Math.max(0,b.x*s)*.3+(Math.random()-.3)*6,lo,hi);o.tz=HH+1.62+Math.random()*.3;o.ig=r<.3?'point':r<.5?'clap':null;o.gt=1.7}
  let x=clamp(o.tx*s,lo,hi)*s,z=o.tz;
  if(mode==='seat'&&!cam&&seatPos.z>HH+3&&b.z<HH-2){const u=(o.z-seatPos.z)/(b.z-seatPos.z),l=seatPos.x+(b.x-seatPos.x)*u;if(Math.abs(x-l)<1.3){const p=l+(x<l?-1.3:1.3);x=Math.abs(clamp(p*s,lo,hi)*s-p)<.01?p:clamp((2*l-p)*s,lo,hi)*s}}
  if(REFS.some(q=>Math.abs(q.x-o.x)<2.4&&q.z>HH))z=HH+1.95;
  playerMove(o,x,z,o.mood>0?2.4:1.5,dt)}
function staffPlay(dt){const n=[MATCH.h,MATCH.a];if(F.sc)[0,1].forEach(tm=>{if(n[tm]===F.sc[tm]+1&&n[1-tm]===F.sc[1-tm])STAFF.forEach(o=>{o.mood=4.5;o.mg=o.team===tm?(o.staff?'clap':'up'):o.staff?null:'head'})});F.sc=n;
  STAFF.forEach(o=>{if(o.path){walkOut(o,dt);return}o.mood-=dt;o.gt-=dt;o.fy=undefined;if(!o.staff)coach(o,dt);else{o.vx=o.vz=0;if((o.wt-=dt)<=0){o.wt=5+Math.random()*9;o.ig=Math.random()<.4?'clap':null;o.gt=1.5}}
    o.ges=o.mood>0?o.mg:o.gt>0&&Math.hypot(o.vx,o.vz)<.6?o.ig:null});F.cv=curView}
function walkOut(o,dt){o.ps+=2.4*dt;const q=routeAt(o.path,Math.max(0,o.ps));o.vx=(q.x-o.x)/dt;o.vz=(q.z-o.z)/dt;if(q.end)o.path=null}
// nobody walks through a head coach, and a ball that has gone out bounces off him
function staffMove(dt){STAFF.forEach(o=>{o.x+=o.vx*dt;o.z+=o.vz*dt});
  if(F.on){STAFF.forEach((o,i)=>{if(!o.gone)for(let j=i+1;j<6;j++){const p=STAFF[j],ex=o.x-p.x,ez=o.z-p.z,e=Math.hypot(ex,ez);if(e<.75&&e>1e-4){const k=(.75-e)/2/e;o.x+=ex*k;o.z+=ez*k;p.x-=ex*k;p.z-=ez*k}}});return}
  STAFF.forEach(o=>{if(o.path)return;
    if(!o.staff){for(const p of [...players,...REFS]){const ex=o.x-p.x,ez=o.z-p.z,e=Math.hypot(ex,ez);if(e<.75&&e>1e-4){o.x+=ex/e*(.75-e);o.z+=ez/e*(.75-e)}}o.x=clamp(o.x*o.side,AREA[0]-.6,AREA[1]+.6)*o.side;o.z=clamp(o.z,HH+1.3,HH+2)}
    const b=SIM.b,dx=b.x-o.x,dz=b.z-o.z,d=Math.hypot(dx,dz),m=.26+BR;if(!b.hold&&b.y<(o.staff?.8:1.8)&&d<m&&d>1e-6){b.x=o.x+dx/d*m;b.z=o.z+dz/d*m;if(b.vx*dx+b.vz*dz<0)ballHit(b,dx/d,0,dz/d,.3,.3)}})}
// after the whistle: they meet before the tunnel, shake hands, thank the fans and lead the teams in
function staffEnd(o,st,t,dt){if(o.gone){o.vx=o.vz=0;return}const s=o.side,z=HH-1.7+1.5*o.sk,x=st==='shake'&&t<3?.5:LANE;o.path=null;
  if(st==='leave'){o.ges=null;o.fy=0;playerMove(o,s*LANE,z+ramp(t)+V/2.2,4,dt);if(o.z>IN){o.gone=true;put(o,s*(30+o.staff*2),200)}return}
  if(o.z>HH+.9&&Math.abs(o.x)>2.7){o.ges=null;o.fy=undefined;go(o,o.x,HH+.2,3.4,dt,true);return}
  if(Math.abs(o.x)>2.7){o.ges=null;go(o,s*2.2,HH+.4,4.4,dt,true);return}
  if(Math.abs(o.x)>1.4&&o.z>HH-.6){o.ges=null;playerMove(o,s*LANE,HH+.3,4,dt);return}
  const L=Math.hypot(s*x-o.x,z-o.z);if(L<3)playerMove(o,s*x,z,3,dt);else go(o,s*x,z,3,dt);
  if(L>.4&&st!=='shake'){o.ges=null;return}
  const q=STAFF.find(p=>p.team!==o.team&&p.sk===o.sk);o.fy=st==='fans'||st==='form'?0:-s*Math.PI/2;o.ges=st==='fans'?((t*.32+o.ph*.4)%1<.6?'clap':'wave'):st==='gather'?'clap':null;
  if(st==='shake'&&t>.5&&t<2.6&&o.team&&Math.hypot(o.x-q.x,o.z-q.z)<1.25)hands(o,q)}

function start(){F.on=true;F.st='stop';F.t=F.T=0;ALL().forEach(plain);
  [0,1].forEach(tm=>{const s=tm?1:-1,key=o=>o.z-(o.x*s<0?40+Math.abs(o.x):0);mates(tm).sort((a,b)=>key(b)-key(a)).forEach((o,k)=>{o.fk=k;o.side=s;o.kk=null;o.tk=0;if(o.an&&!o.dive)o.an.off=true});
    const c=players[2+tm].col;SUBS.filter(o=>o.team===tm).forEach(o=>{Object.assign(o.col,{shirt:c.shirt,col2:c.col2,pat:c.pat,slv:c.slv,shorts:c.shorts,sock:c.sock,numc:c.numc});o.gone=false;o.out=true;o.sq=0;put(o,o.bx,BZ);o.ry=Math.PI;subPath(o)})});
  F.L0=Math.min(...[0,7].map(i=>{const p=SUBS.filter(o=>o.team===i/7&&o.n===0)[0].path;return p.len-(IN+.2-HH-2.8)}));
  if(MM_)MM_.dirty=true;benchG.visible=false;LIT.shadowDirty();F.near=[...players,...REFS,...STAFF];
  [0,3].forEach(k=>STAFF.slice(k,k+3).sort((a,b)=>Math.abs(a.x)-Math.abs(b.x)).forEach((o,i)=>{o.sk=i}))}   // whoever is nearest goes furthest, so nobody has to pass
const next=st=>{F.st=st;F.t=0};

// called in place of the play once the match is over
F.brain=dt=>{if(!F.on)start();F.t+=dt;F.T+=dt;const t=F.t,st=F.st;ALL().forEach(o=>{o.hs=null});
  if(st==='stop'){players.forEach(o=>playerMove(o,o.x+o.vx*.3,o.z+o.vz*.3,2,dt));if(t>1.6)next('gather')}
  else if(st==='gather'){let all=true;players.forEach(o=>{if(o.dive){all=false;return}const d=gather(o,dt);if(d<.45){o.ges='clap';o.fy=o.side<0?Math.PI/2:-Math.PI/2}else{o.ges=null;all=false}});if(all||t>13)next('shake')}
  else if(st==='shake'){const u=clamp(t/SHAKE,0,1);players.forEach(o=>{const [x,z]=slot(o,SHIFT*(1-2*u));o.ges=null;o.fy=o.side<0?2.45:-.7;playerMove(o,x,z+(u<1?o.side*2*SHIFT/SHAKE/2.2:0),2.6,dt)});
    // whoever stands opposite gets a hand
    for(let i=0;i<22;i+=2){let b=null,m=.52;for(let j=1;j<22;j+=2){const d=Math.abs(players[i].z-players[j].z);if(d<m&&Math.abs(players[i].x-players[j].x)<1.5){m=d;b=players[j]}}if(b)hands(players[i],b)}
    if(t>SHAKE+.2)next('fans')}
  else if(st==='fans'){players.forEach(o=>{playerMove(o,o.side*2.7,FILE_Z-GAP*o.fk,2.6,dt);o.fy=o.side*Math.PI/2;o.ges=t>.9&&t<FANS-.3?((t*.34+o.ph*.37)%1<.55?'clap':'wave'):null});if(t>FANS)next('form')}
  else if(st==='form'){players.forEach(o=>{o.ges=null;o.fy=0;playerMove(o,o.side*LANE,FILE_Z-GAP*o.fk,2.6,dt)});if(t>FORM_T)next('leave')}
  else if(st==='leave'){let left=0;players.forEach(o=>{if(o.gone){o.vx=o.vz=0;return}left++;o.fy=0;playerMove(o,o.side*LANE,FILE_Z-GAP*o.fk+ramp(t)+V/2.2,4,dt);if(o.z>TUN_F-.6)o.x=clamp(o.x,-1.1,1.1);
      if(o.z>IN){o.gone=true;put(o,o.side*(3+o.fk*2),200)}else REFS.forEach((r,i)=>{if(Math.sign(SPOT[i][0])===o.side&&Math.abs(o.z-SPOT[i][1])<.62&&hyp(r.x-SPOT[i][0],r.z-SPOT[i][1])<.6)hands(o,r)})});
    [...SUBS,...STAFF].forEach(o=>{if(!o.gone)left++});REFS.forEach(o=>{if(!o.gone)left++});if(!left)next('empty')}
  STAFF.forEach(o=>staffEnd(o,st,t,dt));
  // the substitutes and the referees
  const lv=st==='leave'?t:0;
  SUBS.forEach(o=>{if(o.gone){o.vx=o.vz=0;return}const w=F.T-.9-.23*o.n;if(lv>JOIN-F.L0/V){o.ges=null;o.sq=null;follow(o,ramp(lv-JOIN+F.L0/V),dt);return}
    if(w<=0)return;o.sq=o.z>HH+3.2?clamp(w/.7,0,.99):null;if(w>.35)playerMove(o,o.bx,STEP_Z,1.5,dt);else o.vx=o.vz=0;if(o.z<STEP_Z+.3){o.ges=st==='fans'&&(t*.3+o.ph*.4)%1<.4?'wave':'clap';o.fy=Math.PI}});
  REFS.forEach((o,i)=>{if(o.gone){o.vx=o.vz=0;return}const go2=JOIN+.4*6+.45+(i?.55:0);if(lv>go2){if(!o.path2)o.path2=o.path=mkPath([[o.x,o.z],[i?(i>1?LANE:-LANE):0,HH+1.6],[i?(i>1?LANE:-LANE):0,IN+.2]]);o.ges=null;follow(o,ramp(lv-go2),dt);return}
    o.path2=null;if(st==='stop'&&t<.8){playerMove(o,o.x,o.z,2,dt);return}const d=refGo(o,i,dt);if(d<.5){o.fy=-Math.sign(o.x)*Math.PI/2;o.ges=o.hs?null:'clap'}else o.ges=null});
  F.look=st==='leave'?[0,1,Math.min(31,21+t*1.6)]:st==='empty'?[0,1,29]:[0,1,20];F.half=st==='gather'||st==='empty'?16:st==='leave'?11:12.5};

// ---- the referee team during the match: the referee follows play from the side, the assistants keep level with the last defenders ----
function officials(dt){const b=SIM.b,dx=REF.x-b.x,dz=REF.z-b.z,d=Math.hypot(dx,dz)||1,w=d<8?9.5:d>13?11.5:d;
  let x=b.x+dx/d*w,z=b.z+dz/d*w;if(d>9){x+=(-b.x*.22-(x-b.x))*.25;z+=(-Math.sign(b.z||1)*7-(z-b.z))*.12}
  for(const o of players){const ex=REF.x-o.x,ez=REF.z-o.z,e=Math.hypot(ex,ez);if(e<2.2&&e>1e-4){x+=(ex-ez*.6)/e*(2.2-e)*2;z+=(ez+ex*.6)/e*(2.2-e)*2}}
  playerMove(REF,clamp(x,-HW+2,HW-2),clamp(z,-HH+3,HH-3),6.8,dt);
  ARS.forEach((o,i)=>{const s=i?1:-1,def=SIM.dir[0]===s?1:0,l=players.filter(p=>p.tm===def).map(p=>p.x*s).sort((p,q)=>q-p)[1],lx=clamp(Math.max(l,Math.min(b.x*s,HW)),0,HW-.5);
    const by=s>0&&o.x>5&&o.x<18.6;let z=s*(HH+.6);for(const p of players)if(Math.abs(p.x-o.x)<1.3&&p.z*s>HH-.7)z=s*(HH+(by?1.15:1.75));playerMove(o,lx*s,z,6.6,dt)})}

F.tick=dt=>{REFS.forEach(o=>{o.ox=o.x;o.oz=o.z});[...SUBS,...STAFF].forEach(o=>{o.ox=o.x;o.oz=o.z});if(F.on&&SIM.phase!=='ft')F.clear();if(!F.on){officials(dt);staffPlay(dt)}staffMove(dt);
  REFS.forEach(o=>{o.x+=o.vx*dt;o.z+=o.vz*dt;if(o.gone||o.path2)return;for(const p of players){const ex=o.x-p.x,ez=o.z-p.z,e=Math.hypot(ex,ez);if(e<.7&&e>1e-4){o.x+=ex/e*(.7-e);o.z+=ez/e*(.7-e)}}});if(F.on)SUBS.forEach(o=>{o.x+=o.vx*dt;o.z+=o.vz*dt})};
const posed=(dt,al)=>{const b=SIM.b;return o=>{const x=o.ox+(o.x-o.ox)*al,z=o.oz+(o.z-o.oz)*al,v=Math.hypot(o.vx,o.vz),want=v>1.1?Math.atan2(o.vx,o.vz):o.fy!==undefined&&o.fy!==null?o.fy:F.on&&o.side&&o.out?Math.PI:Math.atan2(b.x-x,b.z-z);let d=want-o.ry;d-=Math.round(d/TAU)*TAU;o.ry+=clamp(d*(1-Math.exp(-dt*9)),-9*dt,9*dt);
    o.g.position.set(x,.05+(Math.abs(x)<5?0:o.staff!==undefined?floorS(z):o.out?floorY(z):0),z);o.g.rotation.set(0,o.ry,0)}};
// while the teams walk out the clock of the match stands still, so the coaches move with the picture
F.staffStep=dt=>{staffKit();const one=posed(dt,1),c=$('players').checked&&$('bench').checked;STAFF.forEach(o=>{if(o.path&&dt>0)walkOut(o,dt);else o.vx=o.vz=0;o.x+=o.vx*dt;o.z+=o.vz*dt;o.ox=o.x;o.oz=o.z;o.ges=null;one(o);o.g.visible=c&&!(o.path&&o.ps<=0)})};
F.pose=dt=>{const one=posed(dt,SIM.al);staffKit();STAFF.forEach(one);
  REFS.forEach(one);if(F.on)SUBS.forEach(one);F.vis();
  // an ordinary match: after a while the teams come out again for the next one
  if(F.on&&F.st==='empty'&&F.t>4&&!SIM.rp){newMatch();if(window.SCREENS)SCREENS();entrStart(true,true);cerKickoff()}};

// ---- arms: clapping, waving, and a hand held out to somebody. Laid over whatever the body is doing ----
F.arm=(o,k,a,dt)=>{const A=o.A,w=A.fw||(A.fw=[0,0]),l=A.fl||(A.fl=[[0,0,0],[0,0,0]]),g=o.ges,s=k?-1:1,T=SIM.T;let on=0;if(!g&&w[k]<=0)return;
  if(g==='clap'){const q=.5+.5*Math.sin(T*15+o.ph*3);l[k]=[-s*(SHX-.035)+s*q*.15,Math.round(o.ph/1.7)%3?-.12:.32,.36];on=1}else if(g==='up'){l[k]=[s*(.14+.05*Math.sin(T*9+o.ph)),.5+.03*Math.sin(T*9),.06];on=1}else if(g==='head'){l[k]=[-s*.09,.31,.02];on=1}else if(g==='point'&&k){l[k]=[0,.07+.03*Math.sin(T*5),.52];on=1}else if(g==='wave'&&k){l[k]=[s*(.12+.15*Math.sin(T*6.5+o.ph)),.5,.08];on=1}
  w[k]+=clamp(on-w[k],-dt*4,dt*5);const e=w[k]*w[k]*(3-2*w[k]);for(let i=0;i<3;i++)a[i]+=(l[k][i]-a[i])*e};
F.reach=(o,k,t,dt)=>{const A=o.A,w=A.sw||(A.sw=[0,0]),on=o.hs&&o.hk===k?1:0;if(!on&&w[k]<=0)return;if(on)(A.sp3||(A.sp3=[0,0]))[k]=o.hs;w[k]+=clamp(on-w[k],-dt*5,dt*7);const e=w[k]*w[k]*(3-2*w[k]),p=A.sp3[k];
  t[0]+=(p[0]-t[0])*e;t[1]+=(p[1]+.03*Math.sin(SIM.T*18)-t[1])*e;t[2]+=(p[2]-t[2])*e};
F.people=()=>F.on?[...SUBS,...STAFF]:STAFF;F.staff=STAFF;F.subs=SUBS;F.refs=REFS;F.vis();
})();
