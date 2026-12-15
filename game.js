"use strict";
/* HIBXY: Blue Strike Rivals — original 5v5 anime soccer (Canvas, 60fps fixed-step) */
const cvs=document.getElementById('game'),ctx=cvs.getContext('2d');
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), angTo=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const rand=(a,b)=>a+Math.random()*(b-a);

// ---------- Audio (synth, no assets) ----------
let AC=null; function beep(f=440,d=.08,type='square',v=.05,slide=0){try{AC??=new (AudioContext||webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;if(slide)o.frequency.linearRampToValueAtTime(Math.max(30,f+slide),AC.currentTime+d);g.gain.setValueAtTime(v,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+d)}catch{}}
const SFX={kick:()=>beep(140,.09,'square',.08,-70),pass:()=>beep(260,.06,'sine',.06,80),dash:()=>beep(500,.16,'sawtooth',.035,500),goal:()=>[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22,'square',.07),i*110)),whistle:()=>beep(2100,.28,'square',.045),hit:()=>beep(90,.12,'square',.09,-30)};

// ---------- Styles / Ego ----------
const STYLES=[
 {id:'direct',icon:'🎯',name:'HIRO — Direct Shot',role:'EGOIST STRIKER',desc:'Reads the field like a puzzle. Devastating first-time volleys and elite positioning.',spd:.96,shot:1.18,ctrl:.95,drib:.9,special:'PUZZLE DIRECT VOLLEY'},
 {id:'curve',icon:'🐍',name:'REN — Puppet Curve',role:'COLD PLAYMAKER',desc:'Bends impossible shots around defenders. Every pass cuts a line through chaos.',spd:.92,shot:1.06,ctrl:1.08,drib:.95,special:'SERPE NT CURVE SHOT'},
 {id:'dribble',icon:'🌀',name:'BAKU — Monster Dribble',role:'CHAOS DRIBBLER',desc:'A monster on the ball. Longer dashes, tighter turns, defenders left spinning.',spd:1.05,shot:.92,ctrl:1,drib:1.25,special:'MONSTER RUSH'},
 {id:'trap',icon:'💎',name:'NAGI — Genius Trap',role:'EFFORTLESS GENIUS',desc:'Kills any ball dead with one touch. Huge control radius and calm finishing.',spd:.9,shot:1.02,ctrl:1.3,drib:1.02,special:'BLACK HOLE TRAP SHOT'},
];
let selStyle=STYLES[0];
const cards=$('cards');
STYLES.forEach((s,i)=>{const b=document.createElement('button');b.className='card'+(i?'':' sel');b.innerHTML=`<div class="avatar">${s.icon}</div><h3>${s.name}</h3><div class="role">${s.role}</div><p>${s.desc}<br><b style="color:#facc15">⚡ ${s.special}</b></p>${[['SPD',s.spd],['SHOT',s.shot],['CTRL',s.ctrl],['DRIB',s.drib]].map(([k,v])=>`<span class="stat">${k}<i><b style="width:${clamp(v*72,20,100)}%"></b></i></span>`).join('')}`;
 b.onclick=()=>{selStyle=s;document.querySelectorAll('.card').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');beep(600,.06,'sine',.05)};cards.appendChild(b)});

// ---------- World ----------
const W=1100,H=700, GOAL_W=150;
let DPR=1,VW=0,VH=0;
function resize(){DPR=Math.min(devicePixelRatio||1,2);VW=innerWidth;VH=innerHeight;cvs.width=VW*DPR;cvs.height=VH*DPR;ctx.setTransform(DPR,0,0,DPR,0,0)}addEventListener('resize',resize);resize();

const state={mode:'menu',time:0,matchLen:180,left:180,score:[0,0],shake:0,slow:0,freeze:0,lastScorer:null,diff:1,particles:[],texts:[],keys:{},joy:{x:0,y:0}};
const cam={x:W/2,y:H/2,zoom:1};
const ball={x:W/2,y:H/2,vx:0,vy:0,r:11,owner:null,spin:0,trail:[]};
let players=[],user=null,goalTimer=0,countdown=0;

function makePlayer(team,role,n,x,y){
 const base={GK:.82,DF:.92,MF:1,FW:1.05}[role];
 return {team,role,n,x,y,hx:x,hy:y,vx:0,vy:0,face:team?-1:1,angle:team?Math.PI:0,speed:205*base,ai:role, dash:0,dashCd:0,stun:0,kickCd:0,anim:rand(0,9),isUser:false, target:{x,y}};
}
function formations(kickTeam){
 // team0 attacks right (+x), team1 attacks left
 const F={GK:[60,H/2],DF1:[260,H*.28],DF2:[260,H*.72],MF:[430,H*.5],FW:[kickTeam===0?500:430,H*.42]};
 const list=[];
 const roles=[['GK',11],['DF',4],['DF',5],['MF',8],['FW',9]];
 roles.forEach(([r,n],i)=>{ // blue
   let x,y; if(r==='GK')[x,y]=[60,H/2]; else if(r==='DF')[x,y]=[270,i===1?H*.26:H*.74]; else if(r==='MF')[x,y]=[430,H*.52]; else [x,y]=[500,H*.42];
   const p=makePlayer(0,r,n,x,y); list.push(p);});
 roles.forEach(([r,n],i)=>{ // red mirrored
   let x,y; if(r==='GK')[x,y]=[W-60,H/2]; else if(r==='DF')[x,y]=[W-270,i===1?H*.26:H*.74]; else if(r==='MF')[x,y]=[W-430,H*.48]; else [x,y]=[W-500,H*.58];
   const p=makePlayer(1,r,n,x,y); list.push(p);});
 user=list[4]; user.isUser=true; user.style=selStyle; user.speed*=selStyle.spd;
 Object.assign(user,{stamina:100,flow:35,dashCd:0});
 return list;
}
function resetKickoff(scorer=null){
 players=formations(scorer===null?0:(scorer^1));
 // preserve user meters across kickoffs
 if(state._meters){user.stamina=state._meters.s;user.flow=state._meters.f}
 ball.x=W/2;ball.y=H/2;ball.vx=ball.vy=0;ball.owner=null;ball.trail=[];
 // give kickoff to conceding team FW
 const fw=players.find(p=>p.team===(scorer===null?0:(scorer^1))&&p.role==='FW'); if(fw){fw.x=W/2- fw.team*0; fw.y=H/2+24;}
 countdown=1.2; state.mode='countdown';
}
function startMatch(){
 state.matchLen=+ $('duration').value; state.diff=+ $('difficulty').value; state.left=state.matchLen; state.score=[0,0]; state._meters=null;
 resetKickoff(null); $('menu').classList.add('hidden'); $('overlay').classList.add('hidden'); $('hud').classList.remove('hidden'); if(matchMedia('(pointer:coarse)').matches)$('touch').classList.remove('hidden');
 $('styleTag').textContent=`${selStyle.icon} ${selStyle.name} — ${selStyle.special}`; updateHUD(); banner('KICK OFF!'); SFX.whistle();
}
function banner(t,ms=1300){const b=$('banner');b.textContent=t;b.classList.add('show');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove('show'),ms)}
function burst(x,y,col,n=22,pow=260){for(let i=0;i<n;i++){const a=rand(0,7),s=rand(40,pow);state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(.3,.9),t:0,col,r:rand(2,5)})}}
function floatText(x,y,t,col='#fff'){state.texts.push({x,y,t,col,life:1})}

// ---------- Input ----------
addEventListener('keydown',e=>{state.keys[e.key.toLowerCase()]=true;if([' ','arrowup','arrowdown'].includes(e.key.toLowerCase()))e.preventDefault();
 if(e.key.toLowerCase()==='p'&&['playing','paused'].includes(state.mode))togglePause();});
addEventListener('keyup',e=>state.keys[e.key.toLowerCase()]=false);
const touchState={pass:false,shoot:false,dash:false,special:false};
document.querySelectorAll('#touchBtns button').forEach(b=>{const k=b.dataset.k;const on=e=>{e.preventDefault();touchState[k]=true};const off=e=>{e.preventDefault();touchState[k]=false};b.addEventListener('touchstart',on,{passive:false});b.addEventListener('touchend',off);b.addEventListener('mousedown',on);b.addEventListener('mouseup',off)});
(()=>{const j=$('joystick'),s=$('stick');let id=null;const move=e=>{const r=j.getBoundingClientRect(),t=e.touches?[...e.touches].find(x=>x.identifier===id):e;if(!t)return;let dx=t.clientX-(r.left+60),dy=t.clientY-(r.top+60);const m=Math.hypot(dx,dy);if(m>38){dx*=38/m;dy*=38/m}state.joy.x=dx/38;state.joy.y=dy/38;s.style.left=34+dx+'px';s.style.top=34+dy+'px'};
 j.addEventListener('touchstart',e=>{id=e.changedTouches[0].identifier;move(e)},{passive:true});addEventListener('touchmove',move,{passive:true});addEventListener('touchend',()=>{id=null;state.joy.x=state.joy.y=0;s.style.left='34px';s.style.top='34px'})})();

// ---------- Actions ----------
function nearestMate(p){let best=null,bd=1e9;for(const q of players)if(q!==p&&q.team===p.team){const d=dist(p,q)+(q.x-p.x)*(p.team?-1:1)*-0.2;if(d<bd){bd=d;best=q}}return best}
function kick(p,tx,ty,power,curve=0){
 if(ball.owner!==p)return; ball.owner=null; const a=Math.atan2(ty-p.y,tx-p.x);
 ball.x=p.x+Math.cos(a)*18;ball.y=p.y+Math.sin(a)*18; ball.vx=Math.cos(a)*power;ball.vy=Math.sin(a)*power;ball.spin=curve; p.kickCd=.35; SFX.kick();
 burst(ball.x,ball.y,p.team?'#ff8a94':'#8fd3ff',8,140);
}
function passBall(p){
 const dirx=p.team?-1:1; let best=null,bs=-1e9;
 for(const q of players)if(q!==p&&q.team===p.team){const fwd=(q.x-p.x)*dirx, d=dist(p,q), score=fwd*1.4-d*.45+(q.role==='FW'?45:0); if(score>bs){bs=score;best=q}}
 if(!best)return; const lead=.28; kick(p,best.x+best.vx*lead,best.y+best.vy*lead,clamp(dist(p,best)*2.4,260,560)); floatText(p.x,p.y-28,'PASS','#dbeafe'); SFX.pass(); gainFlow(p,4);
}
function shoot(p,power=1){
 const gx=p.team?55:W-55, gy=H/2+rand(-GOAL_W*.32,GOAL_W*.32);
 const curve=p.isUser&&selStyle.id==='curve'?rand(-1,1)*2.2:rand(-.4,.4);
 kick(p,gx,gy,(560+260*power)*(p.isUser?selStyle.shot:1),curve);
 if(p.isUser){state.shake=Math.max(state.shake,5*power);gainFlow(p,7)} floatText(p.x,p.y-30,p.isUser?'SHOOT!':'SHOT!','#fde68a');
}
function doDash(p){
 if(p.dashCd>0||p.stun>0)return; const mult=p.isUser?selStyle.drib:1;
 p.dash=.22*mult; p.dashCd=p.isUser?1.15:rand(1.6,2.6); SFX.dash();
 burst(p.x,p.y,p.team?'#fda4af':'#93c5fd',10,120);
 // dashing through a carrier = steal chance (AI & user tackle-by-dash)
}
function special(p){
 if(!p.isUser||user.flow<100)return; user.flow=0; state.slow=.9; state.shake=10; banner(selStyle.special+'!',900); SFX.dash();
 if(selStyle.id==='direct'&&ball.owner===p) shoot(p,1.35);
 else if(selStyle.id==='curve'&&ball.owner===p){const gx=W-55; kick(p,gx,H/2,760,5.5)}
 else if(selStyle.id==='trap'){ if(ball.owner!==p){ball.owner=p;ball.vx=ball.vy=0;floatText(p.x,p.y-34,'TRAPPED!','#e9d5ff')} else shoot(p,1.25)}
 else if(selStyle.id==='dribble'){p.dash=.55;p.dashCd=.4;p.invuln=1.1;burst(p.x,p.y,'#facc15',30,300)}
 else if(ball.owner===p)shoot(p,1.2);
}
function gainFlow(p,amt){if(p.isUser)user.flow=clamp(user.flow+amt,0,100)}

// tackle
function tryTackle(p){
 if(p.kickCd>0||ball.owner===p||!ball.owner||ball.owner.team===p.team)return;
 if(dist(p,ball.owner)<34&&!(ball.owner.invuln>0)){
   if(Math.random()<.55){const old=ball.owner; ball.owner=p; old.stun=.55; p.kickCd=.3; floatText(p.x,p.y-28,'STEAL!','#fca5a5'); SFX.hit(); gainFlow(p,9); state.shake=4}
   else {p.stun=.35; floatText(p.x,p.y-28,'MISS','#94a3b8')}
 }
}

// ---------- AI ----------
function moveToward(p,tx,ty,dt,speedMul=1){
 const dx=tx-p.x,dy=ty-p.y,d=Math.hypot(dx,dy); if(d<4)return;
 const sp=p.speed*speedMul*(p.dash>0?2.35:1)*(p.stun>0?0:1);
 p.vx=lerp(p.vx,dx/d*sp,1-Math.pow(.0001,dt)); p.vy=lerp(p.vy,dy/d*sp,1-Math.pow(.0001,dt)); p.angle=Math.atan2(p.vy,p.vx);
}
function ai(p,dt){
 const myGoalX=p.team?W-55:55, atkX=p.team?55:W-55;
 const carrier=ball.owner;
 if(p.stun>0)return;
 if(carrier===p){ // dribble toward goal, shoot/pass under pressure
   moveToward(p,atkX,H/2+Math.sin(state.time*1.3+p.n)*70,dt,p.team?state.diff:1);
   const dGoal=Math.abs(p.x-atkX), pressured=players.some(q=>q.team!==p.team&&dist(q,p)<80);
   if(dGoal<260&&Math.random()<dt*1.6) shoot(p,rand(.6,1));
   else if(pressured&&Math.random()<dt*1.2) passBall(p);
   else if(Math.random()<dt*.35) doDash(p);
   return;
 }
 if(carrier&&carrier.team===p.team){ // support run
   const t={x:clamp(carrier.x+(p.team?-1:1)*-90+ (p.hx-carrier.x)*.15,40,W-40),y:clamp(p.hy+Math.sin(state.time+p.n)*26,40,H-40)};
   moveToward(p,t.x,t.y,dt,.82); return;
 }
 if(carrier&&carrier.team!==p.team){ // press nearest two, others hold shape
   const pressers=players.filter(q=>q.team===p.team).sort((a,b)=>dist(a,carrier)-dist(b,carrier));
   if(pressers.indexOf(p)<2) moveToward(p,carrier.x,carrier.y,dt,p.team?state.diff:0.97), (dist(p,carrier)<36&&Math.random()<dt*2&&tryTackle(p));
   else moveToward(p,lerp(p.hx,carrier.x,.25),lerp(p.hy,carrier.y,.25),dt,.75);
   return;
 }
 // loose ball
 const chasers=players.filter(q=>q.team===p.team).sort((a,b)=>dist(a,ball)-dist(b,ball));
 if(p.role==='GK'){
   const tx=myGoalX+(p.team?-18:18), ty=clamp(ball.y,H/2-GOAL_W/2,H/2+GOAL_W/2);
   if(dist(p,ball)<70) moveToward(p,ball.x,ball.y,dt,1); else moveToward(p,tx,ty,dt,.9);
 } else if(chasers.indexOf(p)<2) moveToward(p,ball.x,ball.y,dt,1);
 else moveToward(p,lerp(p.hx,ball.x,.2),p.hy,dt,.7);
}
function gkSave(p,dt){
 if(ball.owner||p.role!=='GK')return;
 if(Math.abs(ball.vx)<10)return;
 const towardGoal=p.team? ball.vx<0 : ball.vx>0; // ball heading away? team1 GK at right, goal attacked when vx>0
 const heading=(p.team===1&&ball.vx>0)||(p.team===0&&ball.vx<0);
 if(heading&&dist(p,ball)<95&&Math.abs(ball.y-H/2)<110&&Math.random()<dt*3.2){
   ball.vx*=-.35; ball.vy=rand(-260,260); ball.x+= (p.team?-22:22); burst(ball.x,ball.y,'#facc15',18,220); floatText(p.x,p.y-30,'SAVE!','#fde68a'); SFX.hit(); state.shake=5;
 }
}

// ---------- Update ----------
let charge=0, charging=false;
function update(dt){
 state.time+=dt;
 if(state.mode==='countdown'){countdown-=dt; if(countdown<=0){state.mode='playing';SFX.whistle()}}
 if(state.mode==='goal'){goalTimer-=dt; if(goalTimer<=0) resetKickoff(state.lastScorer); }
 if(state.mode!=='playing'&&state.mode!=='goal'&&state.mode!=='countdown') return;
 if(state.mode==='playing'){state.left-=dt; if(state.left<=0){state.left=0; endMatch();}}
 const k=state.keys;

 // USER movement
 if(user&&state.mode==='playing'){
   let mx=(k['d']||k['arrowright']?1:0)-(k['a']||k['arrowleft']?1:0)+state.joy.x;
   let my=(k['s']||k['arrowdown']?1:0)-(k['w']||k['arrowup']?1:0)+state.joy.y;
   const m=Math.hypot(mx,my); if(m>1){mx/=m;my/=m}
   const sprint=(k['shift'])&&user.stamina>2&&m>.1; if(sprint)user.stamina=clamp(user.stamina-dt*26,0,100); else user.stamina=clamp(user.stamina+dt*11,0,100);
   const sp=user.speed*selStyle.spd*(sprint?1.38:1)*(user.dash>0?2.4:1);
   const ease=1-Math.pow(.000001,dt);
   user.vx=lerp(user.vx,mx*sp,ease); user.vy=lerp(user.vy,my*sp,ease); if(m>.1)user.angle=Math.atan2(my,mx);
   if((k[' ']||touchState.dash)&&!state._dashHeld) doDash(user); state._dashHeld=!!(k[' ']||touchState.dash);
   if((k['j']||touchState.pass)&&!state._passHeld){ if(ball.owner===user)passBall(user); else tryTackle(user)} state._passHeld=!!(k['j']||touchState.pass);
   if(k['k']||touchState.shoot){charging=true; charge=clamp(charge+dt*1.4,0,1)} else if(charging){charging=false; if(ball.owner===user)shoot(user,.35+charge*.85); else if(dist(user,ball)<60&&!ball.owner){kickLoose(user)} charge=0}
   if((k['l']||k['q']||touchState.special)&&!state._specHeld) special(user); state._specHeld=!!(k['l']||k['q']||touchState.special);
 }
 function kickLoose(p){ball.vx=Math.cos(p.angle)*420;ball.vy=Math.sin(p.angle)*420;SFX.kick()}

 // AI + physics
 for(const p of players){
   p.dash=Math.max(0,(p.dash||0)-dt); p.dashCd=Math.max(0,(p.dashCd||0)-dt); p.stun=Math.max(0,(p.stun||0)-dt); p.kickCd=Math.max(0,(p.kickCd||0)-dt); p.invuln=Math.max(0,(p.invuln||0)-dt);
   if(!p.isUser&&state.mode==='playing') ai(p,dt);
   if(p.isUser&&state.mode!=='playing'){p.vx*=.9;p.vy*=.9}
   p.x=clamp(p.x+p.vx*dt,18,W-18); p.y=clamp(p.y+p.vy*dt,18,H-18);
   p.anim+=dt*Math.hypot(p.vx,p.vy)*.06;
   if(!p.isUser){p.vx*=Math.pow(.02,dt);p.vy*=Math.pow(.02,dt)} // AI velocity is target-based; damp residual
   gkSave(p,dt);
 }
 // separation (soft collisions)
 for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){const a=players[i],b=players[j],d=dist(a,b);if(d>0&&d<30){const push=(30-d)*.5,ux=(b.x-a.x)/d,uy=(b.y-a.y)/d;a.x-=ux*push;b.x+=ux*push;a.y-=uy*push;b.y+=uy*push}}

 // BALL
 if(ball.owner){
   const o=ball.owner, lead=o.role==='GK'?16:20;
   ball.x=o.x+Math.cos(o.angle)*lead; ball.y=o.y+Math.sin(o.angle)*lead; ball.vx=o.vx;ball.vy=o.vy;
 } else {
   ball.vy+=ball.spin*140*dt; ball.vx-=ball.spin*40*dt; // curve
   ball.x+=ball.vx*dt; ball.y+=ball.vy*dt;
   const fr=Math.pow(.32,dt); ball.vx*=fr; ball.vy*=fr; if(Math.hypot(ball.vx,ball.vy)<6){ball.vx=ball.vy=0}
   // walls (top/bottom), goal mouths on left/right
   if(ball.y<ball.r){ball.y=ball.r;ball.vy*=-.72} if(ball.y>H-ball.r){ball.y=H-ball.r;ball.vy*=-.72}
   if(ball.x<ball.r||ball.x>W-ball.r){
     const inGoal=Math.abs(ball.y-H/2)<GOAL_W/2;
     if(inGoal&&(ball.x<30||ball.x>W-30)) onGoal(ball.x<W/2?1:0); // scorer: crossed left goal => team1 scores
     else {ball.x=clamp(ball.x,ball.r,W-ball.r);ball.vx*=-.72}
   }
   // pickup
   let best=null,bd=1e9;
   for(const p of players){if(p.kickCd>0||p.stun>0)continue;const rad=p.isUser?24*selStyle.ctrl:23;const d=dist(p,ball);if(d<rad&&d<bd){bd=d;best=p}}
   if(best&&Math.hypot(ball.vx,best.vx*0)>-1&&Math.hypot(ball.vx,best.vy)<620){ball.owner=best;best.angle=ball.vx||best.angle?Math.atan2(ball.vy,best.vx||1):best.angle; if(best.isUser)gainFlow(best,2)}
 }
 ball.trail.push({x:ball.x,y:ball.y}); if(ball.trail.length>16)ball.trail.shift();

 // particles / texts
 for(const pt of state.particles){pt.t+=dt;pt.x+=pt.vx*dt;pt.y+=pt.vy*dt;pt.vx*=Math.pow(.1,dt)}
 state.particles=state.particles.filter(p=>p.t<p.life);
 for(const t of state.texts){t.y-=34*dt;t.life-=dt*1.1} state.texts=state.texts.filter(t=>t.life>0);

 // camera: blend player + ball
 const focusX=user?lerp(ball.x,user.x,.45):ball.x, focusY=user?lerp(ball.y,user.y,.45):ball.y;
 const targetZoom=clamp(Math.min(VW/1050,VH/720),.62,1.08);
 cam.zoom=lerp(cam.zoom,targetZoom,.05);
 cam.x=lerp(cam.x,clamp(focusX,VW/cam.zoom/2-80,W-VW/cam.zoom/2+80),1-Math.pow(.001,dt));
 cam.y=lerp(cam.y,clamp(focusY,VH/cam.zoom/2-60,H-VH/cam.zoom/2+60),1-Math.pow(.001,dt));
 if(VW/cam.zoom>=W+160)cam.x=W/2; if(VH/cam.zoom>=H+120)cam.y=H/2;
 state.shake*=Math.pow(.001,dt); if(state.shake<.05)state.shake=0;
 updateHUD();
}

function onGoal(scorer){
 if(state.mode!=='playing')return;
 state.score[scorer]++; state.lastScorer=scorer; state.mode='goal'; goalTimer=2.6;
 state._meters={s:user.stamina,f:Math.max(user.flow,45)};
 burst(ball.x,ball.y,scorer?'#ff6473':'#38bdf8',70,420); burst(ball.x,ball.y,'#facc15',40,300);
 banner(scorer===0?'⚽ GOAL — EGO!':'⚽ GOAL — CHAOS',2200); state.shake=14; SFX.goal(); setTimeout(()=>SFX.whistle(),900);
 if(scorer===0)gainFlow(user,25);
 updateHUD();
}
function endMatch(){
 state.mode='ended'; const [a,b]=state.score;
 $('overlayTitle').textContent=a>b?'🏆 YOU ARE THE EGOIST':a<b?'💀 DEVOURED':'🤝 DEADLOCK';
 $('overlayText').textContent=`Final score — EGO ${a} · ${b} CHAOS. ${a>b?'Your ego ruled the pitch. The field is yours.':a<b?'Lock off? Never. Run it back and devour them.':'Nobody blinked. One more match decides it.'}`;
 $('overlay').classList.remove('hidden'); SFX.whistle();
}
function togglePause(){if(state.mode==='playing'){state.mode='paused';banner('PAUSED — P to resume',999999)}else if(state.mode==='paused'){state.mode='playing';banner('PLAY!',600)}}
function updateHUD(){
 $('scoreBlue').textContent=state.score[0]; $('scoreRed').textContent=state.score[1];
 const s=Math.max(0,Math.ceil(state.left)); $('clock').textContent=`${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
 if(user){$('staminaBar').style.width=user.stamina+'%';$('flowBar').style.width=user.flow+'%';$('flowHint').textContent=user.flow>=100?'READY — PRESS L!':''}
}

// ---------- Render ----------
function draw(){
 ctx.clearRect(0,0,VW,VH);
 // bg
 const g=ctx.createRadialGradient(VW/2,VH/2,100,VW/2,VH/2,900); g.addColorStop(0,'#0a1f3f');g.addColorStop(1,'#030711'); ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
 ctx.save();
 const shx=rand(-state.shake,state.shake),shy=rand(-state.shake,state.shake);
 ctx.translate(VW/2,VH/2);ctx.scale(cam.zoom,cam.zoom);ctx.translate(-cam.x+shx,-cam.y+shy);
 drawPitch();
 // ball trail
 ball.trail.forEach((t,i)=>{ctx.globalAlpha=i/ball.trail.length*.35;ctx.fillStyle=ball.owner?(ball.owner.team?'#ff6473':'#38bdf8'):'#fff';ctx.beginPath();ctx.arc(t.x,t.y,ball.r*i/ball.trail.length,0,7);ctx.fill()});ctx.globalAlpha=1;
 // players sorted by y
 [...players].sort((a,b)=>a.y-b.y).forEach(drawPlayer);
 drawBall();
 for(const p of state.particles){ctx.globalAlpha=1-p.t/p.life;ctx.fillStyle=p.col;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill()}ctx.globalAlpha=1;
 ctx.font='900 15px system-ui';ctx.textAlign='center';
 for(const t of state.texts){ctx.globalAlpha=clamp(t.life,0,1);ctx.fillStyle=t.col;ctx.fillText(t.t,t.x,t.y)}ctx.globalAlpha=1;
 ctx.restore();
 // charge bar
 if(charging&&ball.owner===user){ctx.fillStyle='#000a';ctx.fillRect(VW/2-110,VH-92,220,14);ctx.fillStyle=charge>=1?'#facc15':'#38bdf8';ctx.fillRect(VW/2-108,VH-90,216*charge,10);ctx.fillStyle='#fff';ctx.font='900 11px system-ui';ctx.textAlign='center';ctx.fillText('SHOT POWER',VW/2,VH-100)}
 if(state.mode==='countdown'){ctx.fillStyle='#fff';ctx.font='1000 italic 72px system-ui';ctx.textAlign='center';ctx.fillText(Math.ceil(countdown*2)>2?'READY…':'GO!',VW/2,VH/2)}
}
function drawPitch(){
 // turf stripes
 for(let i=0;i<14;i++){ctx.fillStyle=i%2?'#137a3a':'#159447';ctx.fillRect(i*W/14,0,W/14,H)}
 ctx.strokeStyle='#ffffffcc';ctx.lineWidth=3;ctx.strokeRect(24,24,W-48,H-48);
 ctx.beginPath();ctx.moveTo(W/2,24);ctx.lineTo(W/2,H-24);ctx.stroke();
 ctx.beginPath();ctx.arc(W/2,H/2,82,0,7);ctx.stroke();
 // boxes
 ctx.strokeRect(24,H/2-150,120,300);ctx.strokeRect(W-144,H/2-150,120,300);
 ctx.strokeRect(24,H/2-72,48,144);ctx.strokeRect(W-72,H/2-72,48,144);
 // goals
 ctx.fillStyle='#e2e8f0';ctx.fillRect(2,H/2-GOAL_W/2,22,GOAL_W);ctx.fillRect(W-24,H/2-GOAL_W/2,22,GOAL_W);
 ctx.strokeStyle='#94a3b8';ctx.strokeRect(2,H/2-GOAL_W/2,22,GOAL_W);ctx.strokeRect(W-24,H/2-GOAL_W/2,22,GOAL_W);
 // glow spots
 ctx.fillStyle='#ffffff18';[[180,140],[W-180,140],[180,H-140],[W-180,H-140],[W/2,H/2]].forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,7,0,7);ctx.fill()});
}
function drawPlayer(p){
 const isU=p.isUser, col=p.team?'#e11d48':'#0284c7', light=p.team?'#fda4af':'#7dd3fc';
 // shadow
 ctx.fillStyle='#00000045';ctx.beginPath();ctx.ellipse(p.x,p.y+15,15,6,0,0,7);ctx.fill();
 // aura
 if(isU||p.dash>0||p.invuln>0){ctx.globalAlpha=.55+Math.sin(state.time*10)*.15;ctx.strokeStyle=isU?'#facc15':light;ctx.lineWidth=3;ctx.beginPath();ctx.arc(p.x,p.y,22+Math.sin(state.time*8)*2,0,7);ctx.stroke();ctx.globalAlpha=1}
 if(ball.owner===p){ctx.strokeStyle='#fff';ctx.setLineDash([5,5]);ctx.beginPath();ctx.arc(p.x,p.y,24,0,7);ctx.stroke();ctx.setLineDash([])}
 // body
 const bob=Math.sin(p.anim)*2;
 const grd=ctx.createRadialGradient(p.x-5,p.y-7+bob,3,p.x,p.y+bob,17);grd.addColorStop(0,light);grd.addColorStop(1,col);
 ctx.fillStyle=grd;ctx.beginPath();ctx.arc(p.x,p.y+bob,15,0,7);ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
 // direction boot/nose
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(p.x+Math.cos(p.angle)*13,p.y+bob+Math.sin(p.angle)*13,4,0,7);ctx.fill();
 // head
 ctx.fillStyle=p.team?'#3f1d1d':'#172554';ctx.beginPath();ctx.arc(p.x,p.y-3+bob,6.5,0,7);ctx.fill();
 ctx.fillStyle='#fff';ctx.font='900 11px system-ui';ctx.textAlign='center';ctx.fillText(p.n,p.x,p.y+3+bob);
 // label
 ctx.font=(isU?'900 ':'700 ')+'10px system-ui';ctx.fillStyle=isU?'#fde68a':'#ffffffcc';
 ctx.fillText(isU?'▼ YOU':p.role,p.x,p.y-26+bob);
 if(p.stun>0){ctx.fillText('💫',p.x,p.y-38+bob)}
 if(p.dash>0){ctx.strokeStyle=light;ctx.globalAlpha=.5;for(let i=1;i<4;i++){ctx.beginPath();ctx.arc(p.x-Math.cos(p.angle)*i*11,p.y-Math.sin(p.angle)*i*11,14-i*3,0,7);ctx.stroke()}ctx.globalAlpha=1}
}
function drawBall(){
 ctx.fillStyle='#0006';ctx.beginPath();ctx.ellipse(ball.x,ball.y+10,10,4,0,0,7);ctx.fill();
 const sp=Math.hypot(ball.vx,ball.vy); if(sp>420){ctx.strokeStyle='#facc15aa';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ball.x-ball.vx*.04,ball.y-ball.vy*.04);ctx.lineTo(ball.x,ball.y);ctx.stroke()}
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(ball.x,ball.y,ball.r,0,7);ctx.fill();ctx.strokeStyle='#111827';ctx.stroke();
 ctx.fillStyle='#111827';[[0,0],[-6,-4],[6,-4],[0,7]].forEach(([dx,dy])=>{ctx.beginPath();ctx.arc(ball.x+dx,ball.y+dy,2.4,0,7);ctx.fill()});
}

// ---------- Loop: fixed timestep = buttery ----------
let last=performance.now(),acc=0; const STEP=1/120;
function frame(now){
 requestAnimationFrame(frame);
 let dt=(now-last)/1000; last=now; dt=Math.min(dt,.06);
 const scale=state.slow>0?(state.slow-=dt,.25):1;
 acc+=dt*scale;
 while(acc>=STEP){update(STEP);acc-=STEP}
 if(state.mode!=='menu') draw(); else drawMenuBg(now/1000);
}
function drawMenuBg(t){ // animated pitch behind menu
 ctx.fillStyle='#07172e';ctx.fillRect(0,0,VW,VH);
 ctx.save();ctx.translate(VW/2,VH/2);ctx.scale(Math.min(VW/1100,VH/720),Math.min(VW/1100,VH/720));ctx.translate(-W/2,-H/2);drawPitch();
 for(let i=0;i<10;i++){const x=(t*60*(i%3+1)+i*180)%(W+80)-40,y=140+ (i*67)%420;ctx.fillStyle=i%2?'#e11d48':'#0284c7';ctx.beginPath();ctx.arc(x,y,15,0,7);ctx.fill()}
 ctx.beginPath();ctx.arc(W/2+Math.sin(t)*160,H/2+Math.cos(t*1.3)*90,11,0,7);ctx.fillStyle='#fff';ctx.fill();ctx.restore();
}
requestAnimationFrame(frame);

// ---------- Buttons ----------
$('playBtn').onclick=()=>{beep(700,.08,'sine',.06);startMatch()};
$('overlayBtn').onclick=startMatch;
$('menuBtn').onclick=()=>{$('overlay').classList.add('hidden');$('menu').classList.remove('hidden');state.mode='menu'};
$('pauseBtn').onclick=togglePause;
