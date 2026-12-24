'use strict';
const $=i=>document.getElementById(i),stage=$('stage'),still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const wait=ms=>new Promise(r=>setTimeout(r,ms));

/* ── 주소에서 번호 읽기: ?id=01, /01/, #01 모두 지원 ── */
function readId(){
  const v=new URLSearchParams(location.search).get('id')||(location.pathname.match(/\/(\d{1,2})\/?(?:index\.html)?$/)||[])[1]||(location.hash.match(/^#(\d{1,2})$/)||[])[1];
  return v?String(parseInt(v,10)).padStart(2,'0'):null;
}

/* ── 소리: 내레이션·배경음악·효과음을 한 시계(ctx.currentTime)로 재생 ── */
const AC=window.AudioContext||window.webkitAudioContext,ctx=new AC();
const master=ctx.createGain(),musicG=ctx.createGain();master.connect(ctx.destination);musicG.gain.value=0;
const dip=ctx.createBiquadFilter();dip.type='peaking';dip.frequency.value=2200;dip.Q.value=.6;dip.gain.value=0;musicG.connect(dip).connect(master); // 말할 때 음악의 말소리 대역을 비켜 준다
const clapG=ctx.createGain();clapG.connect(master);
let muted=false,paused=false,music=null,voice=null;
const fetchBuf=async u=>{const r=await fetch(u);if(!r.ok)throw Error(u);const a=await r.arrayBuffer();return new Promise((ok,no)=>{const p=ctx.decodeAudioData(a,ok,no);p&&p.catch&&p.catch(no)})};
const play=(buf,vol=1,out=master)=>{if(!buf)return null;const s=ctx.createBufferSource(),g=ctx.createGain();s.buffer=buf;g.gain.value=vol;s.connect(g).connect(out);s.start();return s};
const duck=(v,t=.8)=>{musicG.gain.cancelScheduledValues(ctx.currentTime);musicG.gain.setTargetAtTime(v,ctx.currentTime,t/3);dip.gain.cancelScheduledValues(ctx.currentTime);dip.gain.setTargetAtTime(v===SOFT?-7:0,ctx.currentTime,t/3)};
const LOUD=.58,SOFT=.19;
function stopVoice(){if(voice){try{voice.stop()}catch(e){}voice=null}if(window.speechSynthesis)speechSynthesis.cancel()}

/* ── 자막 타이밍: data.json의 cues([시각, 글]) 사용. 음성을 바꿔 끼우면 길이에 맞춰 늘이거나 줄인다 ── */
function timing(part,buf){
  const est=part.text.replace(/\s/g,'').length/5.4+.8,dur=buf?buf.duration:est,k=dur/(part.dur||dur);
  return{dur,cues:part.cues.map(([t,s])=>[t*k,s])};
}
const sub=$('sub');let shown='';
function caption(s){if(s===shown)return;shown=s;sub.style.opacity=0;setTimeout(()=>{sub.textContent=shown;sub.style.fontSize='';const w=sub.scrollWidth,c=sub.clientWidth;if(w>c)sub.style.fontSize=parseFloat(getComputedStyle(sub).fontSize)*c/w*.98+'px';sub.style.opacity=1},90)}

/* ── 입자 효과 ── */
const fx=$('fx'),fc=fx.getContext('2d'),party=$('party'),pc=party.getContext('2d');let W=0,H=0,D=1,parts=[],bits=[],kind='';
function size(){D=Math.min(2,devicePixelRatio||1);W=stage.clientWidth;H=stage.clientHeight;for(const c of[fx,party]){c.width=W*D;c.height=H*D}fc.setTransform(D,0,0,D,0,0);pc.setTransform(D,0,0,D,0,0)}
addEventListener('resize',size);
const rnd=(a,b)=>a+Math.random()*(b-a);
const dot=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'#fffbe0');r.addColorStop(.2,'#ffe99acc');r.addColorStop(1,'#ffd86000');g.fillStyle=r;g.fillRect(0,0,64,64);return c})();
const KIND={ // n:개수, vx/vy:속도(화면/초), r:크기
  star:{n:46,vx:[-2,2],vy:[-3,1],r:[3,10],glow:1,tw:3},firefly:{n:30,vx:[-14,14],vy:[-14,10],r:[9,20],glow:1,tw:2,wob:26},dust:{n:42,vx:[-6,8],vy:[-14,-3],r:[3,8],glow:1,tw:1.2,wob:10},ember:{n:32,vx:[-6,6],vy:[-46,-16],r:[4,10],glow:1,tw:3,wob:14},
  snow:{n:56,vx:[-10,10],vy:[22,58],r:[1.6,4.4],wob:14},bubble:{n:26,vx:[-6,6],vy:[-34,-12],r:[3,10],wob:12},
  petal:{n:24,vx:[-26,-4],vy:[22,50],r:[5,10],spin:1,cols:['#f7b6c6','#fbd3dc','#f493ab'],wob:22},leaf:{n:20,vx:[-24,6],vy:[24,54],r:[6,12],spin:1,cols:['#e0973c','#c9683a','#b8a045','#8fa050'],wob:28},
  note:{n:16,vx:[-8,14],vy:[-40,-18],r:[13,25],txt:'♪♫♩',cols:['#fff0b8','#ffd977','#ffffff'],wob:18},page:{n:13,vx:[-12,16],vy:[-32,-10],r:[9,17],spin:1,cols:['#fff8e2','#fdeec6'],wob:20}};
const mk=(k,any)=>{const K=KIND[k];return{k,x:rnd(0,W),y:any?rnd(0,H):K.vy[1]<=0||K.vy[0]<-10?H+20:-20,vx:rnd(...K.vx),vy:rnd(...K.vy),r:rnd(...K.r),a:any?0:1,p:rnd(0,6.3),s:rnd(-1.6,1.6),c:K.cols?K.cols[Math.random()*K.cols.length|0]:'#fff',t:K.txt?K.txt[Math.random()*3|0]:''}};
function setFx(k){kind=k;const n=still?8:KIND[k].n;parts=parts.filter(p=>p.k!==k).map(p=>(p.die=1,p)).concat(Array.from({length:n},()=>mk(k,1)))}
let last=0;
function drawFx(now){
  const dt=Math.min(.05,(now-last)/1000);last=now;fc.clearRect(0,0,W,H);
  if(!paused){parts.forEach((p,i)=>{const K=KIND[p.k];p.p+=dt;p.x+=(p.vx+Math.sin(p.p*1.3)*(K.wob||0))*dt;p.y+=p.vy*dt;p.a=p.die?p.a-dt*.9:Math.min(1,p.a+dt*.8);if(!p.die&&(p.y<-30||p.y>H+30||p.x<-40||p.x>W+40))parts[i]=mk(p.k)});parts=parts.filter(p=>p.a>0||!p.die)}
  for(const p of parts){const K=KIND[p.k];fc.globalAlpha=Math.max(0,p.a)*(K.tw?.45+.55*Math.abs(Math.sin(p.p*K.tw*.6)):.85);
    if(K.glow)fc.drawImage(dot,p.x-p.r,p.y-p.r,p.r*2,p.r*2);
    else if(K.txt){fc.fillStyle=p.c;fc.font=`${p.r}px serif`;fc.shadowColor='#7a4a1a';fc.shadowBlur=4;fc.fillText(p.t,p.x,p.y);fc.shadowBlur=0}
    else if(p.k==='bubble'){fc.strokeStyle='#fff';fc.lineWidth=1.4;fc.beginPath();fc.arc(p.x,p.y,p.r,0,7);fc.stroke()}
    else if(p.k==='snow'){fc.fillStyle='#fff';fc.beginPath();fc.arc(p.x,p.y,p.r,0,7);fc.fill()}
    else{fc.save();fc.translate(p.x,p.y);fc.rotate(p.p*p.s);fc.scale(1,.45+.55*Math.abs(Math.cos(p.p*1.4)));fc.fillStyle=p.c;fc.beginPath();if(p.k==='page')fc.rect(-p.r,-p.r*.7,p.r*2,p.r*1.4);else{fc.moveTo(-p.r,0);fc.quadraticCurveTo(0,-p.r,p.r,0);fc.quadraticCurveTo(0,p.r,-p.r,0)}fc.fill();fc.restore()}}
  fc.globalAlpha=1;
  if(bits.length||party.dirty){pc.clearRect(0,0,W,H);party.dirty=bits.length;
    if(!paused){for(const b of bits){b.l-=dt;b.vy+=(b.g||520)*dt;b.vx*=1-1.1*dt;b.vy*=1-(b.dr||1.5)*dt;b.x+=b.vx*dt+Math.sin(b.l*5+b.s)*.6;b.y+=b.vy*dt}bits=bits.filter(b=>b.l>0&&b.y<H+30)}
    for(const b of bits){pc.globalAlpha=Math.min(1,b.l);if(b.sp){pc.drawImage(dot,b.x-b.r,b.y-b.r,b.r*2,b.r*2);continue}pc.save();pc.translate(b.x,b.y);pc.rotate(b.l*b.s*2);pc.scale(1,Math.cos(b.l*b.s*3));pc.fillStyle=b.c;b.o?(pc.beginPath(),pc.arc(0,0,b.r*.6,0,7),pc.fill()):pc.fillRect(-b.r,-b.r*.5,b.r*2,b.r);pc.restore()}pc.globalAlpha=1}
  if(tick)tick();requestAnimationFrame(drawFx);
}
const CC=['#f2c14e','#e2665a','#5fa3c4','#7fb069','#f7a6b8','#fff4d2','#9a7fc4'];
function confetti(x,y,n,pow){if(still)n=n/5|0;for(let i=0;i<n;i++){const a=rnd(-Math.PI*.93,-Math.PI*.07),v=rnd(.25,1)*pow;bits.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v*1.35,r:rnd(3.5,7),l:rnd(3,5.5),s:rnd(-4,4),c:CC[Math.random()*CC.length|0],o:Math.random()<.25})}}
function sparkle(x,y,n=34){for(let i=0;i<n;i++){const a=rnd(0,6.3),v=rnd(60,340);bits.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:rnd(5,15),l:rnd(.5,1.1),s:1,sp:1,g:60,dr:2.5})}}

/* ── 화면 전환 ── */
const shots=[...document.querySelectorAll('.shot')];let top_=0;const ORI=['50% 38%','38% 55%','62% 50%','50% 30%'];
function show(img,i){top_^=1;const a=shots[top_],b=shots[top_^1];const e=img.cloneNode();e.alt='';a.style.setProperty('--o',ORI[i%4]);a.replaceChildren(e);a.style.zIndex=0;a.classList.add('on');b.classList.remove('on')}
const loadImg=u=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.onerror=()=>r(new Image());i.src=u});

/* ── 이야기 진행 ── */
let kid,bufs={},imgs=[],run=0,tick=null,auto=false,scene=0;
const bars=$('bars');
function bar(i,f){[...bars.querySelectorAll('b')].forEach((b,k)=>b.style.transform=`scaleX(${k<i?1:k>i?0:f})`)}
/* 내레이션 한 덩이 재생 → 끝나면 resolve. 중간에 다른 장면으로 가면(run 변경) 멈춘 채 버려진다 */
function narrate(part,onT){
  const me=run,buf=bufs[part.audio],tm=timing(part,buf),t0=ctx.currentTime+.05;stopVoice();
  if(buf)voice=play(buf,1.05);else if(window.speechSynthesis&&!muted){const u=new SpeechSynthesisUtterance(part.text);u.lang='ko-KR';u.rate=.95;speechSynthesis.speak(u)}
  duck(SOFT,.6);
  return new Promise(res=>{tick=()=>{if(me!==run){tick=null;return}const t=ctx.currentTime-t0;let s='';for(const c of tm.cues)if(t>=c[0]-.08)s=c[1];if(t>0)caption(s);onT&&onT(Math.min(1,Math.max(0,t/tm.dur)),t);if(t>=tm.dur){tick=null;res()}}});
}
const eul=w=>w+((w.charCodeAt(w.length-1)-0xAC00)%28?'을':'를');
async function go(i){
  const me=++run;scene=i;stopVoice();tick=null;resetUI();show(imgs[i],i);const s=kid.scenes[i];setFx(s.particle);bar(i,0);caption('');
  await wait(i?700:300);if(me!==run)return;
  if(i<3){
    await narrate(s.parts[0],f=>bar(i,f));if(me!==run)return;
    caption('');duck(LOUD,1.6);
    const n=$('next'),[label,svg]=ICONS[s.icon];n.querySelector('svg').innerHTML=svg;n.setAttribute('aria-label',eul(label)+' 터치해 다음 장면으로');n.classList.add('on');$('hint').textContent=eul(label)+' 터치해 보세요';
    if(!auto)$('hint').classList.add('on');
    if(auto){await wait(1500);while(paused)await wait(200);if(me===run)leave()}
  }else{
    await narrate(s.parts[0],f=>bar(3,f*.45));if(me!==run)return;
    caption('');duck(LOUD,1.6);$('env').classList.add('on');$('hint').textContent='편지를 열어 보세요';$('hint').classList.add('on');
  }
}
function resetUI(){$('next').classList.remove('on');$('hint').classList.remove('on');$('env').className='';$('card').classList.remove('on');$('who').classList.remove('on');$('more').classList.remove('on');$('again').hidden=true;if(stage.classList.contains('playing'))$('swipe').hidden=true;bits=[]}
function leave(){const n=$('next');if(!n.classList.contains('on'))return;const r=n.getBoundingClientRect(),o=stage.getBoundingClientRect();sparkle(r.left-o.left+r.width/2,r.top-o.top+r.height/2);play(bufs.chime,.5);go(scene+1)}
async function unbox(){
  const e=$('env');if(!e.classList.contains('on')||e.classList.contains('open'))return;const me=run,s=kid.scenes[3],r=e.getBoundingClientRect(),o=stage.getBoundingClientRect(),x=r.left-o.left+r.width/2,y=r.top-o.top+r.height*.4;
  $('hint').classList.remove('on');e.classList.add('open');play(bufs.pop,.8);play(bufs.fanfare,.55);sparkle(x,y,50);
  await wait(420);if(me!==run)return;const P=Math.max(H,600)*1.15;confetti(x,y,150,P);clapG.gain.cancelScheduledValues(ctx.currentTime);clapG.gain.setValueAtTime(1,ctx.currentTime);play(bufs.applause,.75,clapG);e.classList.add('gone');
  await wait(500);if(me!==run)return;$('paper').scrollTop=0;$('card').classList.add('on');
  await wait(300);if(me!==run)return;confetti(W*.08,H*.75,60,P);confetti(W*.92,H*.75,60,P);
  await wait(1100);if(me!==run)return;
  clapG.gain.setTargetAtTime(.22,ctx.currentTime,.3);const part=s.parts[1],at=part.cues.find(c=>c[1].includes(kid.name)),k=at?at[0]:2;let done=0;
  await narrate(part,(f,t)=>{bar(3,.45+.55*f);if(!done&&t>=k*(bufs[part.audio]?bufs[part.audio].duration/part.dur:1)-.1){done=1;$('who').classList.add('on');confetti(W/2,H*.5,90,P);play(bufs.chime,.4)}});if(me!==run)return;
  $('who').classList.add('on');caption('');duck(LOUD,2);await wait(500);if(me!==run)return;$('more').classList.add('on');$('again').hidden=false;$('swipe').hidden=false;
}

/* ── 버튼 ── */
const IC={pause:'<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',play:'<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',on:'<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9zM16 8q3 4 0 8l1.500 1.300q4-5.300 0-10.600z"/></svg>',off:'<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9zM15.500 9l6 6M21.500 9l-6 6" stroke="#fff8e4" stroke-width="2"/></svg>'};
function setPause(v){paused=v;$('pause').innerHTML=v?IC.play:IC.pause;$('pause').setAttribute('aria-label',v?'이어 보기':'일시정지');v?ctx.suspend():ctx.resume();document.querySelectorAll('.shot img').forEach(i=>i.style.animationPlayState=v?'paused':'');if(window.speechSynthesis)v?speechSynthesis.pause():speechSynthesis.resume()}
$('pause').onclick=()=>setPause(!paused);
$('mute').onclick=()=>{muted=!muted;master.gain.value=muted?0:1;$('mute').innerHTML=muted?IC.off:IC.on;$('mute').setAttribute('aria-label',muted?'소리 켜기':'소리 끄기')};
$('auto').onclick=()=>{auto=!auto;$('auto').setAttribute('aria-checked',auto)};
$('next').onclick=()=>{if(!paused)leave()};$('env').onclick=()=>{if(!paused)unbox()};
$('again').onclick=()=>go(0);
$('go').onclick=()=>{
  try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){} // 아이폰 무음 스위치에서도 들리게
  ctx.resume();started=true;if(!music&&bufs.bgm){music=ctx.createBufferSource();music.buffer=bufs.bgm;music.loop=true;music.connect(musicG);music.start()}
  duck(LOUD,1.5);play(bufs.chime,.4);$('cover').classList.add('off');stage.classList.add('playing');$('swipe').hidden=true;go(0)};
document.addEventListener('visibilitychange',()=>{if(!stage.classList.contains('playing'))return;document.hidden?ctx.suspend():paused||ctx.resume()});
stage.addEventListener('pointerup',()=>{if(!paused&&ctx.state!=='running'&&stage.classList.contains('playing'))ctx.resume()});

/* ── 시작 ── */
let DATA=null,opening=0,started=false;const SFX={};
/* 하던 이야기를 멈추고 정리한다(다음 사람으로 넘기거나 처음 화면으로 갈 때) */
function halt(){
  run++;tick=null;stopVoice();if(paused)setPause(false);
  if(music){try{music.stop()}catch(e){}music=null}musicG.gain.cancelScheduledValues(ctx.currentTime);musicG.gain.value=0;
  clapG.gain.cancelScheduledValues(ctx.currentTime);clapG.gain.setValueAtTime(0,ctx.currentTime);
  resetUI();caption('');stage.classList.remove('playing');$('cover').classList.remove('off');$('swipe').hidden=true;bufs={};imgs=[];
}
async function open_(id,data,play_){
  const my=++opening;kid=data.children.find(c=>c.id===id);if(!kid)return notice(data);
  halt();$('msg').hidden=true;$('cover').hidden=false;$('home').hidden=false;$('swipe').hidden=false;$('hero').textContent=kid.hero;$('award').textContent=kid.award;$('grade').textContent=kid.grade||'';$('grade').hidden=!kid.grade;$('name').textContent=kid.name;$('cert').textContent=kid.certificate;
  bars.replaceChildren(...[0,1,2,3].map(i=>{const b=document.createElement('button');b.setAttribute('aria-label',`${i+1}번째 장면으로`);b.innerHTML='<i><b></b></i>';b.onclick=()=>{if(paused)setPause(false);go(i)};return b}));
  $('mute').innerHTML=muted?IC.off:IC.on;$('pause').innerHTML=IC.pause;
  const b=$('go'),k=kid,mine={},t0=performance.now();b.disabled=true;b.textContent='불러오는 중';
  const first=await loadImg(k.scenes[0].image);if(my!==opening)return;const cut=!$('peek').hidden;if(cut)shots.forEach(x=>x.style.transition='none');show(first,0);if(cut){void stage.offsetWidth;shots.forEach(x=>x.style.transition='')}setFx(k.scenes[0].particle);$('peek').hidden=true;stage.style.setProperty('--dy','0px');
  const au=[['bgm',k.bgm],...['chime','fanfare','applause','pop'].map(n=>[n,`audio/sfx-${n}.mp3`]),...k.scenes.flatMap(s=>s.parts.map(p=>[p.audio,p.audio]))];let n=0;const all=au.length+3;
  const step=()=>{n++;if(my===opening)b.textContent=`불러오는 중 ${Math.round(n/all*100)}%`};
  const im=Promise.all([1,2,3].map(i=>loadImg(k.scenes[i].image).then(x=>(step(),x))));
  await Promise.all(au.map(([key,u])=>(SFX[key]?Promise.resolve(SFX[key]):fetchBuf(u)).then(x=>{mine[key]=x;if(u.includes('sfx-'))SFX[key]=x}).catch(()=>{}).then(step)));const rest=await im;
  if(my!==opening)return;bufs=mine;imgs=[first,...rest];
  b.disabled=false;b.textContent='이야기 열기';loadImg(near(1).scenes[0].image);loadImg(near(-1).scenes[0].image);
  if(play_){await new Promise(r=>setTimeout(r,Math.max(0,1500-(performance.now()-t0))));if(my===opening&&!document.hidden&&!drag&&!stage.classList.contains('playing'))$('go').click()}
}

/* ── 처음 화면, 위아래로 넘기기 ── */
const near=d=>{const c=DATA.children,i=c.indexOf(kid);return c[(i+d+c.length)%c.length]};
const byPath=/\/\d{1,2}\/(index\.html)?$/.test(location.pathname),ROOT=byPath?new URL('../',location.href.split(/[?#]/)[0]).href:location.href.split(/[?#]/)[0];
if(byPath&&document.querySelector('base'))document.querySelector('base').href=ROOT; // 주소가 바뀌어도 파일 위치는 그대로
function setUrl(id,push){try{history[push?'pushState':'replaceState'](null,'',window.PREVIEW?'#'+(id||''):id?(byPath?ROOT+id+'/':ROOT+'?id='+id):ROOT)}catch(e){if(window.PREVIEW)location.hash=id||''}}
function home(push=true){opening++;halt();kid=null;if(push)setUrl('',true);notice(DATA)}
$('home').onclick=()=>home();
addEventListener('popstate',()=>{if(!DATA)return;const id=readId();if(id===(kid&&kid.id))return;id?open_(id,DATA):home(false)});
let drag=null,moving=false,swiped=0;
const setDy=v=>stage.style.setProperty('--dy',v+'px');
function peek(d){const k=near(d),p=$('peek');p.style.setProperty('--at',d>0?'100%':'-100%');p.querySelector('img').src=k.scenes[0].image;p.querySelector('h1').textContent=k.hero;p.hidden=false}
function slide(d){ // d: 1 다음, -1 이전
  if(moving||!kid)return;moving=true;swiped=performance.now();peek(d);const k=near(d),auto_=started;stopVoice();tick=null;run++;
  void stage.offsetWidth;stage.classList.add('snap');setDy(-d*stage.clientHeight);
  setTimeout(()=>{stage.classList.remove('snap');setUrl(k.id);halt();$('peek').style.setProperty('--at','0%');setDy(0);moving=false;open_(k.id,DATA,auto_)},still?30:340);
}
const canPan=(el,dy)=>{const p=el.closest&&el.closest('#paper');if(!p||p.scrollHeight<=p.clientHeight+2)return false;return dy<0?p.scrollTop+p.clientHeight<p.scrollHeight-2:p.scrollTop>2};
stage.addEventListener('touchstart',e=>{drag=!moving&&kid&&e.touches.length===1?{x:e.touches[0].clientX,y:e.touches[0].clientY,t:performance.now(),el:e.target,on:0}:null},{passive:true});
stage.addEventListener('touchmove',e=>{
  if(!drag)return;const t=e.touches[0],dx=t.clientX-drag.x,dy=t.clientY-drag.y;
  if(!drag.on){if(Math.hypot(dx,dy)<12)return;if(Math.abs(dx)>Math.abs(dy)||canPan(drag.el,dy)||e.touches.length>1){drag=null;return}drag.on=dy<0?1:-1;drag.y0=t.clientY;peek(drag.on)}
  if(e.cancelable)e.preventDefault();const d=t.clientY-drag.y0;if(d&&(d<0?1:-1)!==drag.on){drag.on=d<0?1:-1;peek(drag.on)}drag.d=d;setDy(d);
},{passive:false});
const endDrag=e=>{const g=drag;drag=null;if(!g||!g.on)return;swiped=performance.now();const d=g.d||0,v=Math.abs(d)/(performance.now()-g.t);
  if(e.type==='touchend'&&(Math.abs(d)>stage.clientHeight*.18||(Math.abs(d)>40&&v>.45)))return slide(g.on);
  moving=true;stage.classList.add('snap');setDy(0);setTimeout(()=>{stage.classList.remove('snap');$('peek').hidden=true;moving=false},300)};
stage.addEventListener('touchend',endDrag);stage.addEventListener('touchcancel',endDrag);
stage.addEventListener('click',e=>{if(performance.now()-swiped<350&&e.isTrusted){e.stopPropagation();e.preventDefault()}},true); // 밀다가 손을 뗀 자리의 단추가 눌리지 않게
let wheelT=0,wheelS=0;
addEventListener('wheel',e=>{if(!kid||canPan(e.target,-e.deltaY))return;const now=performance.now();if(now-wheelT>250)wheelS=0;wheelT=now;if(wheelS===null||moving)return;wheelS+=e.deltaY;if(Math.abs(wheelS)>60){const d=wheelS>0?1:-1;wheelS=null;slide(d)}},{passive:true});
addEventListener('keydown',e=>{if(!kid||e.repeat)return;if(e.key==='ArrowDown'||e.key==='PageDown')slide(1);else if(e.key==='ArrowUp'||e.key==='PageUp')slide(-1)});

function notice(data){
  $('cover').hidden=true;$('home').hidden=true;$('swipe').hidden=true;$('peek').hidden=true;const m=$('msg');m.hidden=false;m.scrollTop=0;loadImg('images/ending.webp').then(i=>{if(!kid)show(i,0)});setFx('star');
  m.innerHTML=window.PREVIEW?'<h1>미리보기</h1><p>확인할 이야기를 골라 주세요.</p>':'<h1>하나님 나라의 망대</h1><p>만나고 싶은 믿음의 위인을 골라 주세요.</p>';const ol=document.createElement('ol');
  // 공개 사이트의 목록에는 아이 이름을 쓰지 않는다(이름은 마지막 장면에서만 공개)
  for(const c of data.children){const li=document.createElement('li'),b=document.createElement('button'),s=document.createElement('small');b.append(window.PREVIEW?`${c.id} ${c.name}`:c.hero);s.textContent=c.award;b.append(s);b.onclick=()=>{setUrl(c.id,true);open_(c.id,data)};li.append(b);ol.append(li)}m.append(ol);
}
size();requestAnimationFrame(drawFx);
fetch('data.json').then(r=>r.json()).then(d=>{DATA=d;const id=readId();id?open_(id,d):notice(d)}).catch(()=>{$('msg').hidden=false;$('msg').innerHTML='<h1>연결이 잠시 끊겼어요</h1><p>인터넷 연결을 확인하고<br>다시 열어 주세요.</p>'});
