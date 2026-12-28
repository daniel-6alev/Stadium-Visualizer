// Teams in their own shirts, and matches already played shown again: a simulation that keeps to the real result.
// Loaded after the page's own script (it uses SIM, MATCH, players and the helpers of the match there) and js/teams.js.
(()=>{
'use strict';
const US='CSKA Sofia',hex=s=>parseInt(s,16),css=n=>'#'+n.toString(16).padStart(6,'0'),lum=n=>((n>>16)*.3+(n>>8&255)*.59+(n&255)*.11)/255;
const dist=(a,b)=>Math.hypot((a>>16)-(b>>16),(a>>8&255)-(b>>8&255),(a&255)-(b&255)),mix=(a,b)=>[16,8,0].reduce((r,s)=>r|((a>>s&255)+(b>>s&255)>>1)<<s,0);

// ---- shirts and crests ----
const K=window.KITS={now:['','']};
const PLAIN={kits:[['E9EAEC',0,0,0,0,'2A2E36','E9EAEC'],['3C4454',0,0,0,0,'3C4454','3C4454']]};
const team=n=>TEAMS[n]||PLAIN,kit=a=>({shirt:hex(a[0]),col2:a[1]?hex(a[1]):0,pat:a[2]?a[2]+a[3]/32:0,slv:a[4]?hex(a[4]):hex(a[0]),shorts:hex(a[5]),sock:hex(a[6])});
// how a shirt reads from the stands: its first colour, and all of it together
const look=k=>k.pat&&[1,2,3].includes(Math.floor(k.pat))?[k.shirt,mix(k.shirt,k.col2)]:[k.shirt,k.shirt],apart=(a,b)=>{const x=look(a),y=look(b);return Math.min(dist(x[0],y[0]),dist(x[1],y[1])+(x[0]===x[1]&&y[0]===y[1]?0:40))};
// the home side wears its first shirt; the visitors the first of theirs that stands out against it
K.pick=(h,a)=>{const A=kit(team(h).kits[0]),l=team(a).kits.map(kit),B=l.find(k=>apart(A,k)>165)||l.slice().sort((p,q)=>apart(A,q)-apart(A,p))[0];return[A,B]};
const GKS=[0x2DB84B,0xF5C518,0xF07818,0x8A3FC7,0x20B8D8,0x3A3F48];
const badges={},imgs={};
// a plain round badge in the club's colours, for clubs without a crest file
K.badge=n=>badges[n]||(badges[n]=(()=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),T=team(n),k=kit(T.kits[0]),a=k.shirt,b=k.pat?k.col2:T.kits[1]&&dist(a,hex(T.kits[1][0]))>120?hex(T.kits[1][0]):lum(a)>.5?0x1A1E28:0xFFFFFF,s=T.ini||n.split(/\s+/).map(w=>w[0]).join('').slice(0,3).toUpperCase();
  const disc=(r,f)=>{x.fillStyle=f;x.beginPath();x.arc(64,64,r,0,7);x.fill()};disc(63,lum(a)>.8&&lum(b)>.8?'#8A8F96':css(b));disc(54,css(a));disc(49,css(a));x.fillStyle=lum(a)>.55?'#14161C':'#fff';x.textAlign='center';x.textBaseline='middle';x.font=`bold ${s.length>3?34:s.length>2?42:54}px Arial, sans-serif`;x.fillText(s,64,68,88);return c})());
K.crest=n=>{if(n===US)return crestImg;const f=team(n).crest;if(!f||location.protocol==='file:')return K.badge(n);if(!imgs[n]){const i=imgs[n]=new Image();i.onload=()=>{MATCH.crv=(MATCH.crv||0)+1};i.onerror=()=>{imgs[n]=K.badge(n);if(K.now.includes(n)){MATCH.cr=K.now.map(q=>q?K.crest(q):null);show()}};i.src='assets/crests/'+f}return imgs[n]};
// the small crest beside a name in the timetable; nothing for a pair still to be decided
K.icon=n=>{if(n===US)return'<i class="gi us"></i>';if(!n||n.includes(' / '))return'';const f=team(n).crest,a=`<img class="gi" alt="" width="20" height="20" loading="lazy" decoding="async"`;return f?`${a} data-n="${esc(n)}" src="assets/crests/${f}" onerror="this.onerror=null;this.src=KITS.badge(this.dataset.n).toDataURL()">`:`${a} src="${K.badge(n).toDataURL()}">`};
const url=m=>m?m.src||(m.toDataURL?m.toDataURL():''):'';
K.bg=n=>lang==='bg'?n.split(" / ").map(q=>TEAMS[q]?TEAMS[q].bg:q).join(" / "):n;
// the name on the score bug; on a phone a long one gives way to the initials
K.name=i=>{const n=K.now[i],s=n?K.bg(n):'';return innerWidth<=520&&s.length>9&&TEAMS[n]?lang==='bg'?TEAMS[n].ini:s.split(' ').map(w=>w[0]).join(''):s};
function show(){MATCH.crv=(MATCH.crv||0)+1;const c=MATCH.cr;[['tvcr',c[0]],['tvca',c[1]]].forEach(([id,m])=>{const e=$(id),u=url(m);e.hidden=!u;if(u)e.src=u})}
// dresses both teams: players, bench, score bug, big screens. The first side is the one named first on the board
K.set=(h,a)=>{a=a||'';if(K.now[0]===h&&K.now[1]===a)return;K.now=[h,a];const[A,B]=K.pick(h,a),free=GKS.filter(c=>dist(c,A.shirt)>110&&dist(c,B.shirt)>110),g=[free[0],free.find(c=>dist(c,free[0])>110)||free[1]];
  players.forEach(o=>{const k=o.tm?B:A,c=o.col;if(o.i){c.shirt=k.shirt;c.col2=k.col2;c.pat=k.pat;c.slv=k.slv;c.shorts=k.shorts;c.sock=k.sock;const v=Math.floor(k.pat)===6?k.col2:k.shirt;c.numc=lum(v)>.45?0x14161C:0xFFFFFF}
    else{const q=g[o.tm];c.shirt=c.slv=c.sock=q;c.pat=0;c.shorts=mix(q,0x101010);c.numc=lum(q)>.45?0x14161C:0xFFFFFF}});
  if(MM_)MM_.dirty=true;benchKit(A.shirt,B.shirt);MATCH.cr=[K.crest(h),a?K.crest(a):null];
  const s=$('tvbug').style;s.setProperty('--tvh',css(A.shirt));s.setProperty('--tvhi',lum(A.shirt)>.6?'#141a26':'#fff');s.setProperty('--tva',css(B.shirt));show()};

// ---- the director: lets the match run freely and brings about the goals of the real one in their minutes ----
// A goal of minute m falls between m-1 and m minutes on the clock (x: minutes of stoppage time after that).
// The clock slows down rather than run past a goal that is still to come, and no other ball may cross the line.
const LEAD=80,SHOT=.27;   // match seconds an attack starts ahead of its minute; the swing of a shot
function director(game){const n=/(\d+)\D+(\d+)/.exec(game.score),extra=game.goals.some(g=>g.m>90&&!g.x),
    goals=game.goals.map(g=>{const b=(g.m+(g.x||0))*60;return{s:g.t==='home'?0:1,a:b-60,b,half:g.m<=45?1:2,pen:!!g.pen,og:!!g.og,txt:g.m+(g.x?'+'+g.x:'')+"'"}}).sort((p,q)=>p.half-q.half||p.b-q.b);
  const R={game,goals,k:0,ghost:null,act:false,due:0,said:'',log:[],n:{last:0,bend:0,far:0,parry:0,free:0,maxBend:0},final:[+n[1],+n[2]]};
  const S=SIM,b=S.b,next=()=>{const g=goals[R.k];return g&&g.half===S.half?g:null},base=h=>h*HALF+(h===2&&extra?1800:0),dirOf=s=>S.dir[s],G=tm=>players[tm];
  const end=()=>{const l=goals.filter(g=>g.half===S.half).pop();return Math.max(base(S.half),l?l.b+(l.b>base(S.half)-1?25:0):0)};
  const due=g=>g&&MATCH.t>=g.a;
  R.reset=()=>{R.k=0;R.ghost=null;R.act=false;R.said='';R.log=[];R.done=false;S.b.hold=false};
  R.over=()=>{const e=base(S.half);return MATCH.t>e+.5?e:0};
  R.halfOver=()=>!next()&&MATCH.t>=end()-.01;
  R.clock=dt=>{const g=next(),t=MATCH.t;if(!g)return Math.min(t+dt*MX,Math.max(t,end()));
    let v=MX;const lim=g.b-.8,o=S.own,near=(o&&o.tm===g.s&&dirOf(g.s)*o.x>HW-26)||(S.phase==='dead'&&S.rs.type==='pen');
    if(R.act&&t<g.a&&near)v=45;if(t>=g.a)v=Math.min(MX,Math.max(0,lim-t)/1.2);return Math.max(t,Math.min(t+dt*v,lim))};
  // a restart during the attack goes to the side that is about to score
  R.restart=(type,tm)=>{R.ghost=null;const g=next();return R.act&&g&&type==='throw'?g.s:tm};
  R.free=()=>!!R.ghost||MATCH.msg==='goal';   // nobody touches the ball on its way in, nor kicks it back out of the net
  R.barred=q=>{const g=next();return R.act&&!!g&&q.tm!==g.s};
  R.chase=()=>{const g=next();if(R.act&&g&&!S.own)S.ch[1-g.s]=null};   // a loose ball is left to the attackers
  R.duel=o=>{const g=next();return R.act&&g?(o.tm===g.s?1:0):-1};
  R.wait=r=>r.type==='pen'&&!due(next());
  // how free the way to a point is, keeper left out
  const way=(x0,z0,x1,z1,s)=>{let m=9;const dx=x1-x0,dz=z1-z0,L=dx*dx+dz*dz||1;for(const q of players){if(q.tm===s||q.i===0)continue;const u=clamp(((q.x-x0)*dx+(q.z-z0)*dz)/L,0,1);if(u<.05)continue;m=Math.min(m,hyp(x0+dx*u-q.x,z0+dz*u-q.z))}return m};
  const corner=s=>{const d=dirOf(s),k=G(1-s),c=[1,-1].map(q=>({z:q*2.75,w:Math.min(1.3,way(b.x,b.z,d*HW,q*2.75,s))+Math.min(3,Math.abs(q*2.75-k.z))*.25}));return c[0].w>c[1].w?c[0]:c[1]};
  const lands=(sx)=>{const r=flyTo(b,sx,HW,1);return r&&r.gz!==null&&r.gy!==null?r:null},inside=(r,m)=>r&&Math.abs(r.gz)<POST_Z+m&&r.gy<BAR_Y+m;
  // the shot that is to go in: aimed where the keeper is not, and checked by flying it ahead
  function finish(o,s,hard){const d=dirOf(s),c=corner(s),dg=hyp(d*HW-b.x,b.z);let ok=false;
    for(let i=0;i<12&&!ok;i++){const q=i<8,sp=(hard?hard:q?21+rr()*6:19)+dg*.1,tz=(i>9?0:c.z+(rr()-.5)*(q?1:.4)),ty=q?.35+rr()*1.35:.8,w=q?curl('shot',o,[d*HW,tz]).map(v=>v*.7):[0,0,0];kickBall(o,...aimBall(b,[d*HW,ty,tz],Math.max(.2,dg/sp),w),...w);ok=inside(lands(d),-.28)}
    R.ghost={s,T:S.T,kid:S.kid};S.own=S.passTo=null;S.shot={by:o,t:S.T,on:true,aim:[c.z,1],kid:S.kid};S.st.shots[s]++;
    const k=G(1-s);k.k={id:S.kid,t0:S.T,react:.46+rr()*.2,nz:gauss(),ny:gauss(),sr:.9,n:0,e:null}}
  // an own goal: a hard ball into the box that a defender turns into his own net
  function turn(o,g){const s=g.s,d=dirOf(s),D=mates(1-s).filter(q=>q.i>0&&q.x*d>b.x*d+2.5&&Math.abs(q.z)<14&&q.x*d<HW-1).sort((p,q)=>hyp(p.x-d*(HW-6),p.z)-hyp(q.x-d*(HW-6),q.z))[0];
    if(!D){finish(o,s);S.last=mates(1-s).sort((p,q)=>hyp(p.x-b.x,p.z-b.z)-hyp(q.x-b.x,q.z-b.z))[0];return}
    const L=hyp(D.x-b.x,D.z-b.z),T=L/17;kickBall(o,...aimBall(b,[D.x+D.vx*T*.5,.45,D.z+D.vz*T*.5],T,[0,0,0]));S.own=S.passTo=null;R.ghost={s,T:S.T,kid:S.kid,D,d};S.shot={by:o,t:S.T,on:true,aim:[0,0],kid:S.kid};S.st.shots[s]++}
  // every other shot: at the keeper, past the post or over the bar
  function harmless(o,free,head){const s=o.tm,d=dirOf(s),k=G(1-s),dg=hyp(d*HW-b.x,b.z),on=rr()<.45,q=rr()<.5?-1:1,over=!on&&rr()<.4,tz=on?clamp(k.z+gauss()*.6,-3,3):over?q*rr()*3.2:q*(4.5+rr()*2.6),ty=on?.4+rr()*1.2:over?3.1+rr()*1.8:.3+rr()*2,sp=head?12+rr()*4:clamp(20+rr()*8+(dg-12)*.15,18,30),w=head||on?[0,0,0]:curl(free?'free':'shot',o,[d*HW,tz]);
    kickBall(o,...aimBall(b,[d*HW,ty,tz],Math.max(.2,dg/sp),w),...w);S.st.shots[s]++;S.own=S.passTo=null;S.shot={by:o,t:S.T,on,aim:[tz,ty],safe:on,kid:S.kid}}
  R.shot=(o,free)=>{const g=next();if(R.act&&g&&o.tm===g.s&&due(g)){if(g.og)turn(o,g);else finish(o,g.s,free&&g.pen?22:0)}else harmless(o,free)};
  R.head=o=>{const g=next(),d=dirOf(o.tm),dg=hyp(d*HW-b.x,b.z);if(!(dg<13&&Math.abs(b.z)<9))return false;if(hyp(b.x-o.x,b.z-o.z)>.75||b.y<1.45||b.y>2.5||S.own)return false;
    o.kk=null;S.st.heads=(S.st.heads||0)+1;o.an.hit={x:b.x,y:b.y,z:b.z};if(R.act&&g&&o.tm===g.s&&due(g)&&!g.pen){if(g.og)turn(o,g);else finish(o,g.s,15)}else harmless(o,false,true);o.hit=null;o.an.hd=1;return true};
  function foul(o,g){const d=dirOf(g.s),q=mates(1-g.s).filter(p=>p.i>0).sort((p,r)=>hyp(p.x-o.x,p.z-o.z)-hyp(r.x-o.x,r.z-o.z))[0],k=footFor(q,Math.atan2(b.x-q.x,b.z-q.z));q.an={clip:k?'tackle':'tackleL',T:S.T,lead:.05,k};q.stun=1;o.stun=1;S.st.free++;refBlow();setRestart('pen',g.s,d*(HW-11),0,.9)}
  // what the man on the ball does while a goal is due; false: as always
  R.decide=o=>{const g=next();if(!R.act||!g||o.tm!==g.s)return false;const d=dirOf(g.s),gx=d*HW-o.x,dg=hyp(gx,o.z),on=due(g),late=on?S.T-R.due:0;
    if(g.pen){if(Math.abs(gx)<15.5&&Math.abs(o.z)<17&&openAt(o.x,o.z,o.tm)<(late>5?12:2.2)&&MATCH.t>g.a-70){foul(o,g);return true}}
    else if(on&&(dg<(late>6?29:22)||(late>11&&dg<36))){const c=corner(g.s);if(g.og||way(o.x,o.z,d*HW,c.z,g.s)>.4||late>5||dg<11){swing(o,'shot',SHOT,Math.atan2(gx,-o.z),()=>shootBall(o));return true}}
    const p=pickPass(o);if(p){if((p.m.x+p.run)*d>HW-20)p.run=0;const up=(p.m.x+p.run-o.x)*d,wait=!on&&dg<20;if((up>(on?dg<34?99:9:5)&&p.sc>1.2&&rr()<.6)||(wait&&hyp(p.m.x-d*HW,p.m.z)<34&&rr()<.7)){swing(o,p.loft?'shot':'pass',p.loft?.23:.17,Math.atan2(p.m.x+p.run-o.x,p.m.z-o.z),()=>{S.lead=p.run;passBall(o,p.m,p.loft);S.lead=0})}}return true};
  // the ball is over the line: true if this is the goal that was due
  R.goal=(tm,def)=>{const g=next();if(g&&R.ghost&&tm===g.s&&due(g)){R.k++;R.act=false;const sc=[MATCH.h,MATCH.a];sc[tm]++;R.said=g.txt;R.log.push({tm,t:MATCH.t,half:S.half,og:!!(S.last&&S.last.tm===def),pen:g.pen});R.ghost=null;ui();return true}
    R.n.last++;R.ghost=null;const o=G(def);b.inG=false;S.shot=null;S.passTo=null;S.last=o;setRestart('gk',def,Math.sign(b.x)*(HW-5.5),4*(Math.sign(b.z)||1),1.1);return false};
  const parry=(o,sx)=>{kickBall(o,-sx*(3+rr()*4),1.5+rr()*2,(Math.sign(b.z-o.z)||1)*(5+rr()*3));S.own=S.passTo=S.shot=null;S.st.saves[o.tm]++;o.kc=.4;R.n.parry++};
  // turns a ball that would go in just past the frame. Done at the touch that sent it there, so it looks like that touch
  const bend=(sx,r)=>{const dg=Math.max(r.gt,.05),out=(Math.sign(r.gz)||1)*(POST_Z+.55+rr()*.6);let dz=(out-r.gz)/dg,dy=(2.95-r.gy)/dg;if(r.gt<.9&&b.y>.4&&Math.abs(dy)<Math.abs(dz))b.vy+=dy;else{b.vz+=dz*1.05;dy=dz}R.n.bend++;R.n.maxBend=Math.max(R.n.maxBend,Math.abs(dy))};
  R.tick=dt=>{const g=next();
    if(S.phase==='ft'&&!R.done){R.done=true;ui()}
    if(g&&!R.act&&MATCH.t>=g.a-LEAD&&S.phase!=='ht'){R.act=true;R.due=0;players.forEach(o=>{o.tk=0})}
    if(R.act&&g&&due(g)&&!R.due)R.due=S.T;if(S.phase==='dead'&&R.due)R.due+=dt;   // time with the ball in play
    const H=R.ghost;if(H){if(H.D&&!H.hit&&(hyp(b.x-H.D.x,b.z-H.D.z)<.8||b.x*H.d>H.D.x*H.d)){H.hit=true;const T=S.T;finish(H.D,H.s,15);R.ghost.hit=true;R.ghost.T=T;S.st.shots[H.s]--}
      else if(S.T-H.T>3||(S.phase==='play'&&S.own)){R.ghost=null;R.n.far++}return}
    if(S.phase!=='play'||b.hold)return;
    // the attack does not come off (rare): a free kick within reach
    if(R.act&&g&&R.due&&S.T-R.due>(b.x*dirOf(g.s)>HW-34?20:32)){R.n.free++;R.due=S.T;const d=dirOf(g.s);refBlow();if(g.pen)setRestart('pen',g.s,d*(HW-11),0,.9);else setRestart('free',g.s,d*(HW-20),(b.z<0?-1:1)*(4+rr()*4),.9);return}
    const sx=Math.sign(b.x);if(Math.abs(b.x)<HW-36||b.vx*sx<1.5||Math.abs(b.x)>HW)return;if(R.kid===S.kid&&R.post===b.post&&(R.c=(R.c||0)+1)%3)return;R.kid=S.kid;R.post=b.post;
    for(let i=0;i<4;i++){const r=lands(sx);if(!inside(r,.14))return;const o=G(S.dir[0]===-sx?0:1),passed=Math.abs(b.x)>Math.abs(o.x)-.55,close=hyp(b.x-o.x,b.z-o.z);
      if(S.shot&&S.shot.safe&&S.shot.kid===S.kid&&!passed&&r.gt>.07)return;
      if((passed||r.gt<.12)&&close<2.7&&b.y<2.6){parry(o,sx);return}bend(sx,r)}};
  // straight to the next goal: both teams in their places, a throw-in for the side that scores
  R.skip=()=>{const g=goals[R.k];if(!g||R.act&&S.half===g.half&&MATCH.t>=g.a-30)return;if(S.half!==g.half||S.phase==='ht'){S.half=g.half;S.dir=g.half===2?[-1,1]:[1,-1]}
    MATCH.msg='';MATCH.stop=false;R.ghost=null;R.act=false;MATCH.t=Math.max(S.half===2?HALF:0,g.a-LEAD-15,MATCH.t<g.b&&S.half===g.half?MATCH.t:0);S.phase='play';S.own=S.passTo=S.shot=null;const d=S.dir[g.s],z=(rr()<.5?-1:1)*(HH+.25);
    S.poss=g.s;S.b.hold=false;placeBall(d*8,z);players.forEach(o=>{o.dive=o.kk=o.an=o.k=null;o.tk=o.stun=o.hy=o.roll=0;o.vx=o.vz=0;const p=shape(o);o.x=o.ox=p[0];o.z=o.oz=p[1]});setRestart('throw',g.s,d*8,z,.05);S.rs.t=.0;ui()};
  return R}

// ---- controls ----
const TX={en:{watch:'Watch',again:'Watch again',lab:'Simulation based on the real result',at:'played at {0}',atHome:'home game',next:'Next goal',stop:'Leave',speed:'Speed',nogoals:'Goal minutes not known',pens:'penalties',aet:'after extra time',og:'own goal',pen:'pen.'},
          bg:{watch:'Гледай',again:'Гледай пак',lab:'Симулация по реален резултат',at:'игран на {0}',atHome:'домакински мач',next:'Следващ гол',stop:'Край',speed:'Скорост',nogoals:'Минутите на головете не са известни',pens:'дузпи',aet:'след продължения',og:'автогол',pen:'дузпа'}};
const tx=(k,...a)=>{let s=(TX[lang]||TX.en)[k];a.forEach((v,i)=>{s=s.replace('{'+i+'}',v)});return s};
const bar=document.createElement('div');bar.id='rpbar';bar.hidden=true;$('tvbug').after(bar);
const st=document.createElement('style');st.textContent=`#rpbar{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:max-content;max-width:calc(100% - 20px);display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;justify-content:center;padding:8px 12px;border-radius:10px;background:rgba(15,20,32,.92);color:#fff;font-size:14px;z-index:3}
#rpbar[hidden]{display:none}#rpbar .rl{flex:1 1 100%;text-align:center;line-height:1.35}#rpbar .rl b{color:#F2C230}
#rpbar button{min-height:36px;min-width:44px;padding:0 12px;border-radius:7px;border:1px solid #55607a;background:#232c40;color:#fff;font:600 14px inherit;cursor:pointer}#rpbar button[aria-pressed=true]{background:#fff;color:#141a26}#rpbar button:disabled{opacity:.45;cursor:default}
.rpon #hint{display:none}.gg{grid-column:1/-1;font-size:12px;color:var(--muted);line-height:1.45}.gw{margin-top:4px;min-height:34px;padding:0 14px;border-radius:7px;border:0;background:var(--accent);color:var(--accent-ink);font-weight:700;font-size:13px;cursor:pointer}
#tvbug img{flex:none}#tvbug #tva{min-width:2.2em}
@media (max-width:820px){#rpbar{bottom:24px;padding:5px 8px;gap:4px 6px;font-size:12px;width:calc(100% - 16px);background:rgba(15,20,32,.8)}#rpbar button{min-width:40px;min-height:38px;padding:0 9px;font-size:13px}.rpon #tvbug{height:30px;line-height:30px;font-size:14px}.rpon #tvbug span{padding:0 7px}.rpon #tvbug #tvs{font-size:16px}.rpon #tvbug #tvc{min-width:52px}.rpon #tvbug img{height:30px;padding:3px 5px}}
@media (max-height:500px){#rpbar{bottom:16px;padding:3px 8px;flex-wrap:nowrap;width:calc(100% - 16px)}#rpbar button{min-height:34px;flex:none}#rpbar .rl{flex:1 1 0;min-width:0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left}#rpbar .rl br{display:none}#rpbar .rl b::after{content:' · '}}`;document.head.append(st);
const noteText=g=>{const m=/(\d+)\s*-\s*(\d+)\s*pens/i.exec(g.note||'');return m?`${tx('pens')} ${m[1]}–${m[2]}`:/aet/i.test(g.note||'')?tx('aet'):''};
function ui(){const R=SIM.rp;bar.hidden=!R;$('view').classList.toggle('rpon',!!R);if(!R)return;const g=R.game,sp=SIM.sp||1,left=R.k<R.goals.length&&!R.done,nt=noteText(g);
  bar.innerHTML=`<div class="rl"><b>${esc(tx('lab'))}</b><br>${esc(K.bg(g.home))} – ${esc(K.bg(g.away))} ${R.done?`<b>${R.final[0]}–${R.final[1]}</b>${nt?' ('+esc(nt)+')':''}`:''} · ${esc(g.date.split('-').reverse().join('.'))}${g.venue?' · '+esc(tx('at',g.venue)):''}</div>`+
    [1,2,4].map(v=>`<button type="button" data-s="${v}" aria-pressed="${v===sp}" aria-label="${tx('speed')} ${v}×">${v}×</button>`).join('')+(R.done?`<button type="button" data-a="again">${tx('again')}</button>`:`<button type="button" data-a="next" ${left?'':'disabled'}>${tx('next')}</button>`)+`<button type="button" data-a="stop">${tx('stop')}</button>`}
bar.addEventListener('click',e=>{const q=e.target.closest('button');if(!q)return;const a=q.dataset.a;if(q.dataset.s)SIM.sp=+q.dataset.s;else if(a==='next'&&SIM.rp)SIM.rp.skip();else if(a==='stop'){W.stop();return}else if(a==='again')newMatch();ui()});
const W=window.REPLAY={text:tx,note:noteText,can:g=>{const m=/^\s*(\d+)\s*-\s*(\d+)/.exec(g.score||'');return!!m&&Array.isArray(g.goals)&&[['home',1],['away',2]].every(([t,i])=>g.goals.filter(q=>q.t===t).length===+m[i])},
  goals:g=>(g.goals||[]).map(q=>`${q.m}${q.x?'+'+q.x:''}'`+(q.pen?` (${tx('pen')})`:q.og?` (${tx('og')})`:'')),
  play(g){audInit();if(AUD.playing)songStop();if(entr.on)entrEnd();SIM.rp=MATCH.rp=director(g);SIM.sp=1;K.set(g.home,g.away);if(!$('players').checked)$('players').click();newMatch();setView('tv');$('views').value='tv';ui();PERF.settle();const v=$('view').getBoundingClientRect();if(v.top<0||v.bottom>innerHeight*1.4)$('view').scrollIntoView({block:'start'})},
  stop(){SIM.rp=MATCH.rp=null;SIM.sp=1;K.set(US,MATCH.opp);newMatch();ui();setView('ov');$('views').value='ov'},ui,director};
const al=applyLang;applyLang=function(){al.apply(this,arguments);ui();TV.ui=''};
K.set(US,MATCH.opp||'');
})();
