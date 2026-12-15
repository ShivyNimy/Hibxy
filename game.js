"use strict";
/* HIBXY: Blue Strike Rivals 3D — original 5v5 anime soccer (Three.js + 120Hz physics) */
import * as THREE from 'three';
const cvs=document.getElementById('game');
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), rand=(a,b)=>a+Math.random()*(b-a);

// ---------- Audio ----------
let AC=null; function beep(f=440,d=.08,type='square',v=.05,slide=0){try{AC??=new (window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;if(slide)o.frequency.linearRampToValueAtTime(Math.max(30,f+slide),AC.currentTime+d);g.gain.setValueAtTime(v,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+d);if(AC.state==='suspended')AC.resume();o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+d)}catch{}}
const SFX={kick:()=>beep(140,.09,'square',.08,-70),pass:()=>beep(260,.06,'sine',.06,80),dash:()=>beep(500,.16,'sawtooth',.035,500),goal:()=>[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22,'square',.07),i*110)),whistle:()=>beep(2100,.28,'square',.045),hit:()=>beep(90,.12,'square',.09,-30)};

// ---------- Styles ----------
const STYLES=[
 {id:'direct',icon:'🎯',name:'HIRO — Direct Shot',role:'EGOIST STRIKER',desc:'Reads the field like a puzzle. Devastating first-time volleys and elite positioning.',spd:.96,shot:1.18,ctrl:.95,drib:.9,special:'PUZZLE DIRECT VOLLEY'},
 {id:'curve',icon:'🐍',name:'REN — Puppet Curve',role:'COLD PLAYMAKER',desc:'Bends impossible shots around defenders. Every pass cuts a line through chaos.',spd:.92,shot:1.06,ctrl:1.08,drib:.95,special:'SERPENT CURVE SHOT'},
 {id:'dribble',icon:'🌀',name:'BAKU — Monster Dribble',role:'CHAOS DRIBBLER',desc:'A monster on the ball. Longer dashes, tighter turns, defenders left spinning.',spd:1.05,shot:.92,ctrl:1,drib:1.25,special:'MONSTER RUSH'},
 {id:'trap',icon:'💎',name:'NAGI — Genius Trap',role:'EFFORTLESS GENIUS',desc:'Kills any ball dead with one touch. Huge control radius and calm finishing.',spd:.9,shot:1.02,ctrl:1.3,drib:1.02,special:'BLACK HOLE TRAP SHOT'},
];
let selStyle=STYLES[0];
STYLES.forEach((s,i)=>{const b=document.createElement('button');b.className='card'+(i?'':' sel');b.innerHTML=`<div class="avatar">${s.icon}</div><h3>${s.name}</h3><div class="role">${s.role}</div><p>${s.desc}<br><b style="color:#facc15">⚡ ${s.special}</b></p>${[['SPD',s.spd],['SHOT',s.shot],['CTRL',s.ctrl],['DRIB',s.drib]].map(([k,v])=>`<span class="stat">${k}<i><b style="width:${clamp(v*72,20,100)}%"></b></i></span>`).join('')}`;b.onclick=()=>{selStyle=s;document.querySelectorAll('.card').forEach(x=>x.classList.remove('sel'));b.classList.add('sel');beep(600,.06,'sine',.05);if(user&&user.mesh)applyLook(user,4)};$('cards').appendChild(b)});

// ---------- World constants / state ----------
const W=1100,H=700,GOAL_W=150,S=.09;
const GX=x=>(x-W/2)*S, GZ=y=>(y-H/2)*S;
let VW=innerWidth,VH=innerHeight;
const state={mode:'menu',time:0,matchLen:180,left:180,score:[0,0],shake:0,slow:0,lastScorer:null,diff:1,keys:{},joy:{x:0,y:0},camMode:0,mouseKick:false,mousePass:false,camYaw:0,camPitch:.34,lastMouse:-9,history:[],histT:0,replayFrom:0,replayTo:0};
const CAMS=['THIRD PERSON','BROADCAST','CHASE','TOP-DOWN'];
const ball={x:W/2,y:H/2,vx:0,vy:0,r:11,h:0,vh:0,owner:null,spin:0,trail:[]};
let players=[],user=null,goalTimer=0,countdown=0,charge=0,charging=false;

// ---------- Three.js scene ----------
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas:cvs,antialias:true,powerPreference:'high-performance'})}
catch(err){const le=$('loadError');le.textContent='⚠️ WebGL could not start on this device/browser: '+err.message;le.classList.remove('hidden');throw err}
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene(); scene.background=new THREE.Color(0x07142c); scene.fog=new THREE.Fog(0x07142c,90,240);
const camera=new THREE.PerspectiveCamera(50,VW/VH,.1,500); camera.position.set(0,30,55);
scene.add(new THREE.HemisphereLight(0xbfdcff,0x0a3018,1.6));
const sun=new THREE.DirectionalLight(0xffffff,2.2); sun.position.set(35,55,20); sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048); Object.assign(sun.shadow.camera,{left:-70,right:70,top:50,bottom:-50,far:140}); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias=-0.0004; scene.add(sun);
function resize(){VW=innerWidth;VH=innerHeight;renderer.setSize(VW,VH,false);camera.aspect=VW/VH;camera.updateProjectionMatrix()} addEventListener('resize',resize);

function canvasTex(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.anisotropy=4;t.colorSpace=THREE.SRGBColorSpace;return t}

// Pitch (texture painted with lines)
const pitchTex=canvasTex(1100,700,(g)=>{
 for(let i=0;i<14;i++){g.fillStyle=i%2?'#12853c':'#15a047';g.fillRect(i*1100/14,0,1100/14,700)}
 g.strokeStyle='#fffffff0';g.lineWidth=4;g.strokeRect(24,24,1052,652);g.beginPath();g.moveTo(550,24);g.lineTo(550,676);g.stroke();
 g.beginPath();g.arc(550,350,82,0,7);g.stroke();g.strokeRect(24,200,120,300);g.strokeRect(956,200,120,300);g.strokeRect(24,278,48,144);g.strokeRect(1028,278,48,144);
 g.fillStyle='#fff';g.beginPath();g.arc(550,350,5,0,7);g.fill();
});
const pitch=new THREE.Mesh(new THREE.PlaneGeometry(W*S,H*S),new THREE.MeshStandardMaterial({map:pitchTex,roughness:.95}));
pitch.rotation.x=-Math.PI/2; pitch.receiveShadow=true; scene.add(pitch);
const apron=new THREE.Mesh(new THREE.PlaneGeometry(180,120),new THREE.MeshStandardMaterial({color:0x0a5c28,roughness:1}));
apron.rotation.x=-Math.PI/2; apron.position.y=-.03; apron.receiveShadow=true; scene.add(apron);

// Goals
function makeGoal(side){ // side -1 left, +1 right
 const grp=new THREE.Group(), mat=new THREE.MeshStandardMaterial({color:0xf8fafc,roughness:.35,metalness:.35});
 const GH=3.3, postGeo=new THREE.CylinderGeometry(.14,.14,GH,10);
 [-GOAL_W*S/2,GOAL_W*S/2].forEach(z=>{const p=new THREE.Mesh(postGeo,mat);p.position.set(0,GH/2,z);p.castShadow=true;grp.add(p)});
 const bar=new THREE.Mesh(new THREE.CylinderGeometry(.14,.14,GOAL_W*S,10),mat); bar.rotation.x=Math.PI/2; bar.position.y=GH; grp.add(bar);
 const net=new THREE.Mesh(new THREE.BoxGeometry(3,GH,GOAL_W*S),new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.13,wireframe:true}));
 net.position.set(side*1.5,GH/2,0); grp.add(net);
 grp.position.set(side*(W*S/2),0,0); scene.add(grp);
}
makeGoal(-1);makeGoal(1);
// NOTE: goal posts stand vertical — fix orientation (cylinder default is vertical Y, correct)

// Stadium: crowd stands + ad boards + floodlights
const crowdTex=canvasTex(1024,128,(g)=>{g.fillStyle='#0b1e42';g.fillRect(0,0,1024,128);for(let i=0;i<4500;i++){g.fillStyle=`hsl(${rand(0,360)},70%,${rand(35,75)}%)`;g.fillRect(rand(0,1024),rand(0,128),3,3)}});
crowdTex.wrapS=crowdTex.wrapT=THREE.RepeatWrapping;crowdTex.repeat.set(4,1);
function stand(x,z,ry,len){const m=new THREE.Mesh(new THREE.BoxGeometry(len,13,5),new THREE.MeshStandardMaterial({map:crowdTex,roughness:1}));m.position.set(x,6.5,z);m.rotation.y=ry;scene.add(m)}
stand(0,-48,0,150);stand(0,48,0,150);stand(-72,0,Math.PI/2,105);stand(72,0,Math.PI/2,105);
const adTex=canvasTex(1024,64,(g)=>{g.fillStyle='#0284c7';g.fillRect(0,0,1024,64);g.fillStyle='#fff';g.font='900 34px system-ui';g.textAlign='center';g.fillText('HIBXY  ⚽  BLUE STRIKE RIVALS  ⚡  FLOW',512,43)});
function adBoard(x,z,ry){const m=new THREE.Mesh(new THREE.BoxGeometry(46,2.2,.5),new THREE.MeshStandardMaterial({map:adTex,emissive:0x224466}));m.position.set(x,1.1,z);m.rotation.y=ry;scene.add(m)}
adBoard(0,-40.5,0);adBoard(0,40.5,0);adBoard(-58,0,Math.PI/2);adBoard(58,0,Math.PI/2);
[[-62,-42],[62,-42],[-62,42],[62,42]].forEach(([x,z])=>{
 const pole=new THREE.Mesh(new THREE.CylinderGeometry(.22,.3,19,8),new THREE.MeshStandardMaterial({color:0x94a3b8}));pole.position.set(x,9.5,z);scene.add(pole);
 const head=new THREE.Mesh(new THREE.SphereGeometry(1.05,12,10),new THREE.MeshStandardMaterial({color:0xfff7cc,emissive:0xffedb0,emissiveIntensity:2.4}));head.position.set(x,19.4,z);scene.add(head);
 const pl=new THREE.PointLight(0xcfe8ff,.55,80);pl.position.set(x,18,z);scene.add(pl);
});

// Ball mesh
const ballTex=canvasTex(256,128,(g)=>{g.fillStyle='#fff';g.fillRect(0,0,256,128);g.fillStyle='#111827';[[30,30],[90,80],[160,25],[220,85],[125,110],[200,10]].forEach(([x,y])=>{g.beginPath();g.arc(x,y,13,0,7);g.fill()})});
const ballMesh=new THREE.Mesh(new THREE.SphereGeometry(.58,24,18),new THREE.MeshStandardMaterial({map:ballTex,roughness:.45}));
ballMesh.castShadow=true; scene.add(ballMesh);
const ballShadow=new THREE.Mesh(new THREE.CircleGeometry(.55,20),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.32}));
ballShadow.rotation.x=-Math.PI/2; ballShadow.position.y=.02; scene.add(ballShadow);
const trailGeo=new THREE.BufferGeometry(); trailGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(16*3),3));
const trail=new THREE.Line(trailGeo,new THREE.LineBasicMaterial({color:0xfacc15,transparent:true,opacity:.75})); scene.add(trail);

// Player meshes (chibi 3D characters)
function numSprite(n,color){const t=canvasTex(128,128,(g)=>{g.fillStyle='#fff';g.font='1000 72px system-ui';g.textAlign='center';g.strokeStyle='#0009';g.lineWidth=8;g.strokeText(n,64,88);g.fillText(n,64,88)});const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,transparent:true}));s.scale.set(1.15,1.15,1);return s}
function makePlayerMesh(team,n){
 const col=team?0xe11d48:0x0284c7, light=team?0xfb7185:0x38bdf8;
 const grp=new THREE.Group(), inner=new THREE.Group(); grp.add(inner);
 const mat=new THREE.MeshStandardMaterial({color:col,roughness:.55}), dark=new THREE.MeshStandardMaterial({color:0x111827,roughness:.7});
 const legGeo=new THREE.BoxGeometry(.34,1.15,.4), legs=[];
 const footMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.35});
 const feet=[];
 [-.38,.38].forEach(x=>{const pivot=new THREE.Group();pivot.position.set(x,1.25,0);const leg=new THREE.Mesh(legGeo,dark);leg.position.y=-.55;leg.castShadow=true;pivot.add(leg);
  const foot=new THREE.Mesh(new THREE.BoxGeometry(.36,.22,.68),footMat);foot.position.set(0,-1.12,.12);pivot.add(foot);feet.push(foot);
  inner.add(pivot);legs.push(pivot)});
 const body=new THREE.Mesh(new THREE.CapsuleGeometry(.78,1.05,6,14),mat); body.position.y=2.05; body.castShadow=true; inner.add(body);
 const stripe=new THREE.Mesh(new THREE.TorusGeometry(.79,.09,8,20),new THREE.MeshStandardMaterial({color:0xffffff})); stripe.rotation.x=Math.PI/2; stripe.position.y=2.35; inner.add(stripe);
 const stripe2=new THREE.Mesh(new THREE.TorusGeometry(.8,.05,8,20),new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.7})); stripe2.rotation.x=Math.PI/2; stripe2.position.y=1.78; inner.add(stripe2);
 const shortsMat=new THREE.MeshStandardMaterial({color:team?0x7f1d2d:0x1e3a5f,roughness:.7});
 const shorts=new THREE.Mesh(new THREE.CylinderGeometry(.8,.72,.62,14),shortsMat); shorts.position.y=1.32; shorts.castShadow=true; inner.add(shorts);
 const armGeo=new THREE.CapsuleGeometry(.2,.75,4,8), arms=[];
 [-1,1].forEach(s=>{const pivot=new THREE.Group();pivot.position.set(s*1.0,2.65,0);const arm=new THREE.Mesh(armGeo,mat);arm.position.y=-.45;arm.castShadow=true;pivot.add(arm);inner.add(pivot);arms.push(pivot)});
 const headGrp=new THREE.Group(); headGrp.position.y=3.32; inner.add(headGrp);
 const headMat=new THREE.MeshStandardMaterial({color:0xf2c29b,roughness:.6});
 const head=new THREE.Mesh(new THREE.SphereGeometry(.56,20,16),headMat); head.position.y=.23; head.castShadow=true; headGrp.add(head);
 const eyeMat=new THREE.MeshStandardMaterial({color:0x111827,roughness:.3});
 [-.19,.19].forEach(x=>{const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,8,8),eyeMat);eye.position.set(x,.3,.52);headGrp.add(eye)});
 const brow=new THREE.Mesh(new THREE.BoxGeometry(.46,.06,.03),eyeMat); brow.position.set(0,.44,.53); headGrp.add(brow);
 const headband=new THREE.Mesh(new THREE.TorusGeometry(.57,.075,8,20),new THREE.MeshStandardMaterial({color:0xfacc15,roughness:.4,emissive:0x554400}));
 headband.rotation.x=Math.PI/2-.25; headband.position.y=.42; headband.visible=false; headGrp.add(headband);
 const hairMat=new THREE.MeshStandardMaterial({color:team?0x2b0a12:0x0b2447,roughness:.85});
 const hairVariants=[];
 { // v0 sleek cap
   const v=new THREE.Group(); const cap=new THREE.Mesh(new THREE.SphereGeometry(.58,20,12,0,Math.PI*2,0,1.25),hairMat); v.add(cap); hairVariants.push(v); headGrp.add(v);
   // v1 spiky (anime protagonist)
   const v1=new THREE.Group(); const base=new THREE.Mesh(new THREE.SphereGeometry(.58,20,12,0,Math.PI*2,0,1.1),hairMat); v1.add(base);
   [[0,.62,0,.5],[-.3,.5,.1,.38],[.3,.5,.1,.38],[-.15,.55,-.25,.4],[.18,.55,-.22,.36],[0,.52,.3,.34]].forEach(([x,y,z,h])=>{const c=new THREE.Mesh(new THREE.ConeGeometry(.17,h,6),hairMat);c.position.set(x,y,z);c.rotation.z=-x*1.2;c.rotation.x=z*1.1;v1.add(c)}); hairVariants.push(v1); headGrp.add(v1);
   // v2 mohawk
   const v2=new THREE.Group(); const cap2=new THREE.Mesh(new THREE.SphereGeometry(.58,20,12,0,Math.PI*2,0,.9),hairMat); v2.add(cap2);
   for(let i=-2;i<=2;i++){const c=new THREE.Mesh(new THREE.ConeGeometry(.13,.5-Math.abs(i)*.06,5),hairMat);c.position.set(0,.58,i*.18);c.rotation.x=i*.28;v2.add(c)} hairVariants.push(v2); headGrp.add(v2);
   // v3 long hair
   const v3=new THREE.Group(); const cap3=new THREE.Mesh(new THREE.SphereGeometry(.59,20,12,0,Math.PI*2,0,1.5),hairMat); v3.add(cap3);
   const back=new THREE.Mesh(new THREE.BoxGeometry(.85,1.15,.3),hairMat); back.position.set(0,-.45,-.38); v3.add(back); hairVariants.push(v3); headGrp.add(v3);
   hairVariants.forEach((v,i)=>{v.position.y=.31; v.visible=i===0});
 }
 const nose=new THREE.Mesh(new THREE.ConeGeometry(.16,.42,8),new THREE.MeshStandardMaterial({color:light})); nose.rotation.x=Math.PI/2; nose.position.set(0,.18,.62); headGrp.add(nose);
 const num=numSprite(n); num.position.y=2.05; inner.add(num);
 const shadow=new THREE.Mesh(new THREE.CircleGeometry(1.05,20),new THREE.MeshBasicMaterial({color:0,transparent:true,opacity:.3})); shadow.rotation.x=-Math.PI/2; shadow.position.y=.02; grp.add(shadow);
 const ring=new THREE.Mesh(new THREE.RingGeometry(1.25,1.5,28),new THREE.MeshBasicMaterial({color:0xfacc15,transparent:true,opacity:.95,side:THREE.DoubleSide})); ring.rotation.x=-Math.PI/2; ring.position.y=.04; ring.visible=false; grp.add(ring);
 const aura=new THREE.Mesh(new THREE.TorusGeometry(1.45,.06,8,32),new THREE.MeshBasicMaterial({color:light,transparent:true,opacity:.8})); aura.rotation.x=Math.PI/2; aura.position.y=1.8; aura.visible=false; grp.add(aura);
 scene.add(grp);
 return {grp,inner,legs,arms,ring,aura,body,headGrp,feet,team,hairVariants,hairMat,bodyMat:mat,stripeMat:stripe.material,headMat,footMat,headband,stripe};
}
const playerMeshes=[];

// Particles (3D) & floating text sprites
const particles=[],texts=[];
// Animation FX pools: dash afterimages + expanding shockwave rings
const ghosts=[],waves=[];
const ghostGeo=new THREE.CapsuleGeometry(.78,1.05,4,10);
const ghostMats={};
function spawnGhost(p){
 ghostMats[p.team]??=new THREE.MeshBasicMaterial({color:p.team?0xe11d48:0x0284c7,transparent:true,opacity:.34,depthWrite:false});
 const m=new THREE.Mesh(ghostGeo,ghostMats[p.team].clone()); m.position.set(GX(p.x),2.05,GZ(p.y)); m.rotation.y=p.mesh.grp.rotation.y; scene.add(m); ghosts.push({m,t:0,life:.32});
}
const waveGeo=new THREE.RingGeometry(.85,1,40);
function spawnWave(x,y,col='#facc15',max=9){
 const m=new THREE.Mesh(waveGeo,new THREE.MeshBasicMaterial({color:new THREE.Color(col),transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
 m.rotation.x=-Math.PI/2; m.position.set(GX(x),.08,GZ(y)); scene.add(m); waves.push({m,t:0,life:.5,max});
}
const sphereGeo=new THREE.SphereGeometry(.16,8,6), matCache={};
function burst(x,y,col,n=22,pow=240){
 const key=col; matCache[key]??=new THREE.MeshBasicMaterial({color:new THREE.Color(col)});
 for(let i=0;i<n;i++){const m=new THREE.Mesh(sphereGeo,matCache[key]);m.position.set(GX(x),1.1+ball.h*.4,GZ(y));scene.add(m);
  const a=rand(0,7),s=rand(1,pow)*S*.12; particles.push({m,vx:Math.cos(a)*s,vy:rand(2,7),vz:Math.sin(a)*s,life:rand(.35,.9),t:0})}
}
function floatText(x,y,t,col='#ffffff'){
 const tex=canvasTex(256,64,(g)=>{g.font='900 30px system-ui';g.textAlign='center';g.strokeStyle='#000a';g.lineWidth=6;g.strokeText(t,128,42);g.fillStyle=col;g.fillText(t,128,42)});
 const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false})); s.scale.set(7,1.75,1); s.position.set(GX(x),4.6,GZ(y)); scene.add(s);
 texts.push({s,life:1});
}

// ---------- Teams / match flow ----------
function makePlayer(team,role,n,x,y){const base={GK:.82,DF:.92,MF:1,FW:1.05}[role];return{team,role,n,x,y,hx:x,hy:y,vx:0,vy:0,angle:team?Math.PI:0,speed:205*base,dash:0,dashCd:0,stun:0,kickCd:0,invuln:0,anim:rand(0,9),isUser:false,mesh:null,slide:0,slideCd:0,slideHit:false,jumpH:0,jumpV:0,kickAnim:0,recoil:0,lunge:0,dive:0,diveDir:1,celebrate:0,celebrateSpin:0,handsHead:0,knock:0,phase:rand(0,6)}}
function formations(){
 const list=[],roles=[['GK',11],['DF',4],['DF',5],['MF',8],['FW',9]];
 roles.forEach(([r,n],i)=>{let x,y;if(r==='GK')[x,y]=[60,H/2];else if(r==='DF')[x,y]=[270,i===1?H*.26:H*.74];else if(r==='MF')[x,y]=[430,H*.52];else[x,y]=[500,H*.42];list.push(makePlayer(0,r,n,x,y))});
 roles.forEach(([r,n],i)=>{let x,y;if(r==='GK')[x,y]=[W-60,H/2];else if(r==='DF')[x,y]=[W-270,i===1?H*.26:H*.74];else if(r==='MF')[x,y]=[W-430,H*.48];else[x,y]=[W-500,H*.58];list.push(makePlayer(1,r,n,x,y))});
 user=list[4];user.isUser=true;user.speed*=selStyle.spd;Object.assign(user,{stamina:100,flow:35});
 list.forEach((p,i)=>{ if(!playerMeshes[i]) playerMeshes[i]=makePlayerMesh(p.team,p.n); p.mesh=playerMeshes[i]; p.mesh.ring.visible=p.isUser; p.mesh.grp.visible=true; applyLook(p,i); });
 return list;
}
const HAIR_COLORS=[0x111827,0x78350f,0xdc2626,0xf59e0b,0x8b5cf6,0xec4899,0x0ea5e9,0x334155];
const EGO_LOOKS={direct:{hair:1,hairCol:0x1d4ed8,kit:0x0284c7},curve:{hair:3,hairCol:0x111827,kit:0x7c3aed},dribble:{hair:2,hairCol:0xfacc15,kit:0xf59e0b},trap:{hair:0,hairCol:0xf8fafc,kit:0x0d9488}};
const SKIN_TONES=[0xffdbac,0xf2c29b,0xc68642,0x8d5524,0x6b4423];
function applyLook(p,i){
 const M=p.mesh; if(!M||!M.hairVariants)return;
 M.headMat.color.setHex(SKIN_TONES[(i*2+p.n)%SKIN_TONES.length]);
 M.headband.visible=!!p.isUser;
 M.footMat.color.setHex(p.isUser?0xfacc15:(p.team?0x111827:0xffffff));
 if(p.isUser){const L=EGO_LOOKS[selStyle.id]||EGO_LOOKS.direct; M.hairVariants.forEach((v,j)=>v.visible=j===L.hair); M.hairMat.color.setHex(L.hairCol); M.bodyMat.color.setHex(L.kit);}
 else if(p.role==='GK'){const v=(i*3+p.n)%4; M.hairVariants.forEach((g,j)=>g.visible=j===v); M.hairMat.color.setHex(HAIR_COLORS[(i*2+p.n)%HAIR_COLORS.length]); M.bodyMat.color.setHex(p.team?0xfb923c:0xfacc15);}
 else {const v=(i*3+p.n)%4; M.hairVariants.forEach((g,j)=>g.visible=j===v); M.hairMat.color.setHex(HAIR_COLORS[(i*2+p.n)%HAIR_COLORS.length]); M.bodyMat.color.setHex(p.team?0xe11d48:0x0284c7);}
}
function resetKickoff(scorer=null){
 const meters=state._meters; players=formations();
 if(meters){user.stamina=meters.s;user.flow=meters.f}
 ball.x=W/2;ball.y=H/2;ball.vx=ball.vy=ball.vh=ball.h=0;ball.owner=null;ball.trail=[];ball.lastKick=null;
 const kickTeam=scorer===null?0:(scorer^1), fw=players.find(p=>p.team===kickTeam&&p.role==='FW');
 if(fw){fw.x=W/2+(kickTeam?18:-18);fw.y=H/2;fw.angle=kickTeam?Math.PI:0;ball.owner=fw}
 countdown=1.2;state.mode='countdown';charging=false;charge=0;state.camYaw=0;state.camPitch=.34;
}
function startMatch(){
 state.matchLen=+$('duration').value;state.diff=+$('difficulty').value;state.left=state.matchLen;state.score=[0,0];state._meters=null;state.history=[];state.histT=0;ball.lastKick=null;charging=false;charge=0;
 resetKickoff(null);$('menu').classList.add('hidden');$('overlay').classList.add('hidden');$('hud').classList.remove('hidden');
 if(matchMedia('(pointer:coarse)').matches)$('touch').classList.remove('hidden');
 $('styleTag').textContent=`${selStyle.icon} ${selStyle.name} — ${selStyle.special}`;updateHUD();banner('KICK OFF!');SFX.whistle();
}
function banner(t,ms=1300){const b=$('banner');b.textContent=t;b.classList.add('show');clearTimeout(b._t);b._t=setTimeout(()=>b.classList.remove('show'),ms)}
function gainFlow(p,amt){if(p.isUser)user.flow=clamp(user.flow+amt,0,100)}
function endMatch(){state.mode='ended';charging=false;charge=0;const[a,b]=state.score;$('overlayTitle').textContent=a>b?'🏆 YOU ARE THE EGOIST':a<b?'💀 DEVOURED':'🤝 DEADLOCK';$('overlayText').textContent=`Final score — EGO ${a} · ${b} CHAOS. ${a>b?'Your ego ruled the pitch.':a<b?'Run it back and devour them.':'One more match decides it.'}`;$('overlay').classList.remove('hidden');SFX.whistle()}
function onGoal(scorer){
 if(state.mode!=='playing')return;
 state.score[scorer]++;state.lastScorer=scorer;state.mode='goal';goalTimer=4.4;
 if(state.history.length>5){state.replayTo=state.history[state.history.length-1].t;state.replayFrom=Math.max(state.history[0].t,state.replayTo-3.6)}else{state.replayFrom=state.replayTo=state.history.length?state.history[0].t:state.time}
 state._meters={s:user.stamina,f:Math.max(user.flow,45)};charging=false;charge=0;
 burst(ball.x,ball.y,scorer?'#ff6473':'#38bdf8',70,420);burst(ball.x,ball.y,'#facc15',40,320);
 spawnWave(ball.x,ball.y,scorer?'#ff6473':'#38bdf8',16);spawnWave(ball.x,ball.y,'#facc15',10);
 {const sc=players.find(p=>p===ball.lastKick)||players.find(p=>p.team===scorer&&p.role==='FW'); if(sc){burst(sc.x,sc.y,'#f472b6',16,260);burst(sc.x,sc.y,'#34d399',16,260);burst(sc.x,sc.y,'#60a5fa',16,260)}}
 for(const p of players){ if(p.team===scorer){p.celebrate=2.6;p.celebrateSpin=p===ball.lastKick?1:0} else p.handsHead=2 }
 banner(scorer===0?'⚽ GOAL — EGO!':'⚽ GOAL — CHAOS',2200);state.shake=14;SFX.goal();setTimeout(()=>SFX.whistle(),900);
 if(scorer===0)gainFlow(user,25);updateHUD();
}
function togglePause(){if(state.mode==='playing'){state.mode='paused';charging=false;charge=0;banner('PAUSED — P to resume',999999)}else if(state.mode==='paused'){state.mode='playing';banner('PLAY!',600)}}
function updateHUD(){
 const hc=state._hud??={};
 if(hc.b!==state.score[0]){hc.b=state.score[0];$('scoreBlue').textContent=hc.b}
 if(hc.r!==state.score[1]){hc.r=state.score[1];$('scoreRed').textContent=hc.r}
 const sec=Math.max(0,Math.ceil(state.left)), cs=`${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;
 if(hc.c!==cs){hc.c=cs;$('clock').textContent=cs}
 if(user){$('staminaBar').style.width=user.stamina+'%';$('flowBar').style.width=user.flow+'%';
  const fh=user.flow>=100?'READY — PRESS L!':''; if(hc.f!==fh){hc.f=fh;$('flowHint').textContent=fh}}
}

// ---------- Customizable keybinds ----------
const ACTIONS=[['up','Move Forward'],['down','Move Back'],['left','Strafe Left'],['right','Strafe Right'],['sprint','Sprint'],['jump','Jump'],['pass','Pass / Stand Tackle'],['slide','Slide Tackle'],['shoot','Kick / Shoot (hold + release)'],['special','Power — FLOW Special'],['camera','Change Camera'],['pause','Pause']];
const DEFAULT_BINDS={up:'w',down:'s',left:'a',right:'d',sprint:'shift',jump:' ',pass:'j',slide:'e',shoot:'mouse',special:'l',camera:'c',pause:'p'};
let binds={...DEFAULT_BINDS};
try{binds={...DEFAULT_BINDS,...JSON.parse(localStorage.getItem('hibxy_binds_v2')||'{}')}}catch{}
const keyLabel=k=>({' ':'SPACE','mouse':'L-CLICK','mouse2':'R-CLICK','shift':'SHIFT','arrowup':'↑','arrowdown':'↓','arrowleft':'←','arrowright':'→','escape':'ESC','control':'CTRL','alt':'ALT'}[k]||(k||'—').toUpperCase());
function saveBinds(){try{localStorage.setItem('hibxy_binds_v2',JSON.stringify(binds))}catch{}}
let capturing=null;
function renderBindUI(){
 const grid=$('bindGrid'); if(grid){grid.innerHTML=''; for(const [act,label] of ACTIONS){const row=document.createElement('div');row.className='bindRow';
  row.innerHTML=`<span>${label}</span>`; const b=document.createElement('button'); b.className='bindBtn'+(capturing===act?' cap':''); b.textContent=capturing===act?'press a key…':keyLabel(binds[act]);
  b.onclick=()=>{capturing=act;renderBindUI()}; row.appendChild(b); grid.appendChild(row);}}
 const list=$('bindList'); if(list) list.innerHTML=ACTIONS.map(([a,l])=>`<div><span>${l}</span><b>${keyLabel(binds[a])}</b></div>`).join('');
}
addEventListener('keydown',e=>{
 if(!capturing)return; e.preventDefault(); e.stopPropagation();
 if(e.key!=='Escape'){const nk=e.key===' '?' ':e.key.toLowerCase();
  for(const a in binds)if(a!==capturing&&binds[a]===nk)binds[a]=binds[capturing]; // swap on conflict
  binds[capturing]=nk;}
 capturing=null; saveBinds(); renderBindUI();
},true);
addEventListener('mousedown',e=>{
 if(!capturing)return; e.preventDefault(); e.stopPropagation();
 const nk=e.button===2?'mouse2':'mouse';
 for(const a in binds)if(a!==capturing&&binds[a]===nk)binds[a]=binds[capturing];
 binds[capturing]=nk; capturing=null; saveBinds(); renderBindUI();
},true);
addEventListener('contextmenu',e=>{if(state.mode==='playing')e.preventDefault()});
function down(act){return !!(state.keys[binds[act]]||(binds[act]==='mouse'&&state.mouseKick)||(binds[act]==='mouse2'&&state.mousePass)||(typeof touchState!=='undefined'&&touchState[act]))}

// ---------- Graphics quality (anti-lag) ----------
let quality='high'; try{quality=localStorage.getItem('hibxy_quality')||'high'}catch{}
function applyQuality(){
 const low=quality==='low';
 renderer.setPixelRatio(low?1:Math.min(devicePixelRatio||1,1.75));
 renderer.shadowMap.enabled=!low; sun.castShadow=!low;
 scene.traverse(o=>{if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>m.needsUpdate=true)});
 const sel=$('quality'); if(sel)sel.value=quality;
}

// ---------- Input ----------
addEventListener('keydown',e=>{const key=e.key.toLowerCase();state.keys[key]=true;if([' ','arrowup','arrowdown'].includes(key))e.preventDefault();
 if(key===binds.pause&&['playing','paused'].includes(state.mode))togglePause();
 if(key===binds.camera&&!state._camHeld){state.camMode=(state.camMode+1)%CAMS.length;banner('📷 '+CAMS[state.camMode],700)} state._camHeld=key===binds.camera?true:state._camHeld;});
addEventListener('keyup',e=>{const key=e.key.toLowerCase();state.keys[key]=false;if(key===binds.camera)state._camHeld=false});
const touchState={pass:false,shoot:false,jump:false,slide:false,special:false};
addEventListener('mousedown',e=>{if(state.mode==='playing'){if(e.button===0)state.mouseKick=true;if(e.button===2)state.mousePass=true}});
addEventListener('mouseup',e=>{if(e.button===0)state.mouseKick=false;if(e.button===2)state.mousePass=false});
addEventListener('blur',()=>{state.mouseKick=state.mousePass=false});
cvs.addEventListener('click',()=>{if(state.mode==='playing'&&document.pointerLockElement!==cvs){try{const pr=cvs.requestPointerLock?.();if(pr&&pr.catch)pr.catch(()=>{})}catch{}}});
addEventListener('mousemove',e=>{
 if(document.pointerLockElement===cvs){state.camYaw+=e.movementX*.0031;state.camPitch=clamp(state.camPitch+e.movementY*.0022,.06,.62);state.lastMouse=state.time}
 else if(state._dragCam){state.camYaw+=(e.clientX-state._dragCam)*.006;state._dragCam=e.clientX;state.lastMouse=state.time}
});
cvs.addEventListener('mousedown',e=>{state._dragCam=e.clientX});
addEventListener('mouseup',()=>state._dragCam=null);
let camTouch=null;
cvs.addEventListener('touchstart',e=>{const t=e.changedTouches[0]; if(t.clientX>innerWidth*.45)camTouch={id:t.identifier,x:t.clientX}},{passive:true});
cvs.addEventListener('touchmove',e=>{if(!camTouch)return;const t=[...e.changedTouches].find(x=>x.identifier===camTouch.id);if(t){state.camYaw+=(t.clientX-camTouch.x)*.008;camTouch.x=t.clientX;state.lastMouse=state.time}},{passive:true});
cvs.addEventListener('touchend',e=>{if(camTouch&&[...e.changedTouches].some(t=>t.identifier===camTouch.id))camTouch=null});
addEventListener('blur',()=>{state.keys={};state._camHeld=false;state.joy.x=state.joy.y=0;Object.keys(touchState).forEach(ky=>touchState[ky]=false);charging=false;charge=0});
document.querySelectorAll('#touchBtns button').forEach(b=>{const k=b.dataset.k;const on=e=>{e.preventDefault();touchState[k]=true},off=e=>{e.preventDefault();touchState[k]=false};b.addEventListener('touchstart',on,{passive:false});b.addEventListener('touchend',off);b.addEventListener('touchcancel',off);b.addEventListener('mousedown',on);b.addEventListener('mouseup',off);b.addEventListener('mouseleave',off)});
(()=>{const j=$('joystick'),s=$('stick');let id=null;const move=e=>{const r=j.getBoundingClientRect(),t=e.touches?[...e.touches].find(x=>x.identifier===id):e;if(!t)return;let dx=t.clientX-(r.left+60),dy=t.clientY-(r.top+60);const m=Math.hypot(dx,dy);if(m>38){dx*=38/m;dy*=38/m}state.joy.x=dx/38;state.joy.y=dy/38;s.style.left=34+dx+'px';s.style.top=34+dy+'px'};j.addEventListener('touchstart',e=>{id=e.changedTouches[0].identifier;move(e)},{passive:true});addEventListener('touchmove',move,{passive:true});const endJoy=e=>{if(id===null||!e.changedTouches||[...e.changedTouches].some(t=>t.identifier===id)){id=null;state.joy.x=state.joy.y=0;s.style.left='34px';s.style.top='34px'}};
 addEventListener('touchend',endJoy);addEventListener('touchcancel',endJoy)})();

// ---------- Actions ----------
function kick(p,tx,ty,power,curve=0,lift=null){
 if(ball.owner!==p)return;ball.owner=null;const a=Math.atan2(ty-p.y,tx-p.x);
 ball.x=p.x+Math.cos(a)*18;ball.y=p.y+Math.sin(a)*18;ball.vx=Math.cos(a)*power;ball.vy=Math.sin(a)*power;if(p.powerBuff){power*=p.powerBuff;p.powerBuff=0}ball.spin=curve;ball.h=.2;ball.vh=lift??clamp(power*.012,1.4,7);ball.lastKick=p;p.kickCd=.35;p.kickAnim=1;p.recoil=1;SFX.kick();burst(ball.x,ball.y,p.team?'#ff8a94':'#8fd3ff',8,150);
}
function passBall(p){
 const dirx=p.team?-1:1;let best=null,bs=-1e9,fallback=null,fs=-1e9;
 for(const q of players)if(q!==p&&q.team===p.team){const fwd=(q.x-p.x)*dirx,d=dist(p,q),score=fwd*1.4-d*.45+(q.role==='FW'?45:0);if(score>fs){fs=score;fallback=q}if(q.stun<=0&&score>bs){bs=score;best=q}}
 best??=fallback;
 if(!best)return;kick(p,best.x+best.vx*.28,best.y+best.vy*.28,clamp(dist(p,best)*2.4,260,560),0,1.1);floatText(p.x,p.y,'PASS','#dbeafe');SFX.pass();gainFlow(p,4);
}
function shoot(p,power=1){
 if(p.jumpH>.35){power*=1.3;floatText(p.x,p.y,'VOLLEY!','#fde68a')}
 const gx=p.team?55:W-55,gy=H/2+rand(-GOAL_W*.32,GOAL_W*.32);
 kick(p,gx,gy,(560+260*power)*(p.isUser?selStyle.shot:1),p.isUser&&selStyle.id==='curve'?rand(-1,1)*2.2:rand(-.4,.4));
 if(p.isUser){state.shake=Math.max(state.shake,5*power);gainFlow(p,7)}floatText(p.x,p.y,p.isUser?'SHOOT!':'SHOT!','#fde68a');
}
function doJump(p){if(p.jumpH>0||p.stun>0)return;p.jumpV=7.6;p.jumpH=.01;SFX.pass();burst(p.x,p.y,'#e0f2fe',5,70)}
function doDash(p){if(p.dashCd>0||p.stun>0||p.slide>0)return;p.vx+=Math.cos(p.angle)*230;p.vy+=Math.sin(p.angle)*230;p.dash=.22*(p.isUser?selStyle.drib:1);p.dashCd=p.isUser?1.15:rand(1.6,2.6);SFX.dash();burst(p.x,p.y,p.team?'#fda4af':'#93c5fd',10,130)}
function special(p){
 if(!p.isUser||user.flow<100)return;
 const hasBall=ball.owner===p;
 if((selStyle.id==='direct'||selStyle.id==='curve')&&!hasBall)return; // needs the ball
 if(selStyle.id==='trap'&&!hasBall&&dist(p,ball)>300){floatText(p.x,p.y,'TOO FAR!','#fca5a5');return}
 user.flow=0;state.slow=.9;state.shake=10;banner(selStyle.special+'!',900);SFX.dash();
 if(selStyle.id==='direct'&&ball.owner===p){shoot(p,1.35);ball.noSave=1.2}
 else if(selStyle.id==='curve'&&ball.owner===p){kick(p,W-55,H/2,760,5.5,3.4);ball.noSave=1}
 else if(selStyle.id==='trap'){
   if(ball.owner!==p){ball.owner=p;ball.vx=ball.vy=ball.vh=ball.h=0;p.powerBuff=1.45;
     for(const q of players)if(q.team!==p.team&&dist(q,p)<140){q.stun=Math.max(q.stun,.75);q.knock=1}
     floatText(p.x,p.y,'BLACK HOLE TRAP!','#e9d5ff');spawnWave(p.x,p.y,'#c084fc',12);state.shake=Math.max(state.shake,7)}
   else {p.powerBuff=1.45;shoot(p,1.25);ball.noSave=.8}}
 else if(selStyle.id==='dribble'){p.dash=.55;p.dashCd=.4;p.invuln=1.1;p.powerBuff=1.2;burst(p.x,p.y,'#facc15',30,320);spawnWave(p.x,p.y,'#facc15',11)}
 else if(ball.owner===p)shoot(p,1.2);
}
function tryTackle(p,mode='any'){
 if(p.stun>0||p.kickCd>0||p.slide>0||ball.owner===p||!ball.owner||ball.owner.team===p.team)return;
 const dCarrier=dist(p,ball.owner);
 if(ball.owner.jumpH>.45&&dCarrier<140){floatText(ball.owner.x,ball.owner.y,'EVADED!','#a5f3fc');return}
 const wantSlide=mode==='slide'?(dCarrier>=16&&dCarrier<150):(mode==='any'&&dCarrier>=38&&dCarrier<125);
 if(wantSlide&&(p.slideCd||0)<=0&&!(ball.owner.invuln>0)){
   p.slide=.45;p.slideCd=1.5;p.slideHit=false;
   const a=Math.atan2(ball.owner.y-p.y,ball.owner.x-p.x); p.angle=a;
   const burstSpd=p.speed*2.7; p.vx=Math.cos(a)*burstSpd; p.vy=Math.sin(a)*burstSpd;
   SFX.dash(); burst(p.x,p.y,'#d1fae5',10,120); return;
 }
 if(mode!=='slide'&&dCarrier<38&&!(ball.owner.invuln>0)){
  p.lunge=.3;if(Math.random()<.55){const old=ball.owner;ball.owner=p;old.stun=.55;old.knock=1;old.slide=0;p.kickCd=.3;floatText(p.x,p.y,'STEAL!','#fca5a5');SFX.hit();gainFlow(p,9);state.shake=4}
  else{p.stun=.35;p.lunge=.3;floatText(p.x,p.y,'MISS','#94a3b8')}
 }
}

// ---------- AI ----------
function moveToward(p,tx,ty,dt,mul=1){
 const dx=tx-p.x,dy=ty-p.y,d=Math.hypot(dx,dy);if(d<4)return;
 const sp=p.speed*mul*(p.dash>0?2.35:1)*(p.stun>0?0:1),e=1-Math.pow(.0001,dt);
 p.vx=lerp(p.vx,dx/d*sp,e);p.vy=lerp(p.vy,dy/d*sp,e);p.angle=Math.atan2(p.vy,p.vx);
}
function ai(p,dt){
 const atkX=p.team?55:W-55,carrier=ball.owner;if(p.stun>0)return;
 if(carrier===p){
  if(p.role==='GK'){ if(Math.random()<dt*4)passBall(p); return; }
  moveToward(p,atkX,H/2+Math.sin(state.time*1.3+p.n)*70,dt,p.team?state.diff:1);
  const pressured=players.some(q=>q.team!==p.team&&dist(q,p)<80);
  if(Math.abs(p.x-atkX)<260&&Math.random()<dt*1.6)shoot(p,rand(.6,1));
  else if(pressured&&Math.random()<dt*1.2)passBall(p);
  else if(players.some(q=>q.team!==p.team&&q.slide>0&&dist(q,p)<75)&&Math.random()<dt*2.5)doJump(p);
  else if(Math.random()<dt*.35)doDash(p);
  return;
 }
 if(carrier&&carrier.team===p.team){moveToward(p,clamp(carrier.x+(p.team?-1:1)*-90+(p.hx-carrier.x)*.15,40,W-40),clamp(p.hy+Math.sin(state.time+p.n)*26,40,H-40),dt,.82);return}
 if(carrier){
  const pressers=players.filter(q=>q.team===p.team).sort((a,b)=>dist(a,carrier)-dist(b,carrier));
  if(pressers.indexOf(p)<2){moveToward(p,carrier.x,carrier.y,dt,p.team?state.diff:.97);const dc=dist(p,carrier);if(dc<36&&Math.random()<dt*2)tryTackle(p);else if(dc>55&&dc<118&&Math.random()<dt*.9)tryTackle(p)}
  else moveToward(p,lerp(p.hx,carrier.x,.25),lerp(p.hy,carrier.y,.25),dt,.75);
  return;
 }
 const chasers=players.filter(q=>q.team===p.team).sort((a,b)=>dist(a,ball)-dist(b,ball));
 if(p.role==='GK'){
  if(dist(p,ball)<70)moveToward(p,ball.x,ball.y,dt,1);
  else moveToward(p,(p.team?W-55:55)+(p.team?-18:18),clamp(ball.y,H/2-GOAL_W/2,H/2+GOAL_W/2),dt,.9);
 }else if(chasers.indexOf(p)<2)moveToward(p,ball.x,ball.y,dt,1);
 else moveToward(p,lerp(p.hx,ball.x,.2),p.hy,dt,.7);
}
function gkSave(p,dt){
 if(ball.owner||p.role!=='GK'||ball.h>2.6||ball.noSave>0||Math.hypot(ball.vx,ball.vy)<340)return;
 const heading=(p.team===1&&ball.vx>0)||(p.team===0&&ball.vx<0);
 if(heading&&dist(p,ball)<95&&Math.abs(ball.y-H/2)<110&&Math.random()<dt*3.2){
  p.dive=.55;p.diveDir=ball.vy>0?1:-1;ball.vx*=-.35;ball.vy=rand(-260,260);ball.vh=2.4;ball.x+=(p.team?-22:22);burst(ball.x,ball.y,'#facc15',18,240);floatText(p.x,p.y,'SAVE!','#fde68a');SFX.hit();state.shake=5;
 }
}

// ---------- Update (physics, 120Hz) ----------
function update(dt){
 state.time+=dt;
 if(state.mode==='countdown'){countdown-=dt;if(countdown<=0){state.mode='playing';SFX.whistle()}}
 if(state.mode==='goal'){goalTimer-=dt;if(goalTimer<=0)resetKickoff(state.lastScorer)}
 if(!['playing','goal','countdown'].includes(state.mode)){state._jumpHeld=down('jump');state._slideHeld=down('slide');state._passHeld=down('pass');state._specHeld=down('special');return}
 if(state.mode==='playing'){state.left-=dt;if(state.left<=0){state.left=0;endMatch()}}
 const k=state.keys;
 if(user&&state.mode==='playing'&&!(user.slide>0)){
  // Arrow Left/Right turn the camera; A/D strafe
  if(state.camMode===0){if(k['arrowleft'])state.camYaw-=dt*2.4; if(k['arrowright'])state.camYaw+=dt*2.4}
  const inF=(k[binds.up]||k['arrowup']?1:0)-(k[binds.down]||k['arrowdown']?1:0)-state.joy.y;
  const inR=(k[binds.right]?1:0)-(k[binds.left]?1:0)+state.joy.x;
  const moveYaw=state.camMode===0?state.camYaw:state.camMode===2?user.angle:-Math.PI/2;
  const fx=Math.cos(moveYaw),fy=Math.sin(moveYaw),rx=-Math.sin(moveYaw),ry=Math.cos(moveYaw);
  let mx=fx*inF+rx*inR, my=fy*inF+ry*inR;
  const m=Math.hypot(mx,my);if(m>1){mx/=m;my/=m}
  if(user.stun>0){mx=0;my=0;charging=false;charge=0}
  if(m<=.1&&ball.owner===user)user.angle=moveYaw; // idle with ball: face camera/aim direction
  const sprint=k[binds.sprint]&&user.stamina>2&&m>.1;
  user.stamina=clamp(user.stamina+(sprint?-26:11)*dt,0,100);
  const sp=user.speed*(sprint?1.38:1)*(user.dash>0?2.4:1),e=1-Math.pow(.000001,dt);
  user.vx=lerp(user.vx,mx*sp,e);user.vy=lerp(user.vy,my*sp,e);if(m>.1)user.angle=Math.atan2(my,mx);
  if(user.stun<=0&&down('jump')&&!state._jumpHeld)doJump(user);state._jumpHeld=down('jump');
  if(user.stun<=0&&down('slide')&&!state._slideHeld)tryTackle(user,'slide');state._slideHeld=down('slide');
  if(user.stun<=0&&down('pass')&&!state._passHeld){ball.owner===user?passBall(user):tryTackle(user,'stand')}state._passHeld=down('pass');
  if(user.stun<=0&&down('shoot')){charging=true;charge=clamp(charge+dt*1.4,0,1)}
  else if(charging){charging=false;if(ball.owner===user)shoot(user,.35+charge*.85);else if(dist(user,ball)<60&&!ball.owner){ball.vx=Math.cos(user.angle)*460*(user.jumpH>.35?1.3:1);ball.vy=Math.sin(user.angle)*460*(user.jumpH>.35?1.3:1);ball.vh=user.jumpH>.35?3.4:1.5;SFX.kick()}charge=0}
  if(user.stun<=0&&down('special')&&!state._specHeld)special(user);state._specHeld=down('special');
 }
 for(const p of players){
  p.dash=Math.max(0,p.dash-dt);p.dashCd=Math.max(0,p.dashCd-dt);p.stun=Math.max(0,p.stun-dt);p.kickCd=Math.max(0,p.kickCd-dt);p.invuln=Math.max(0,p.invuln-dt);
  p.kickAnim=Math.max(0,(p.kickAnim||0)-dt*3.2);p.recoil=Math.max(0,(p.recoil||0)-dt*4);p.lunge=Math.max(0,(p.lunge||0)-dt*3.5);
  p.dive=Math.max(0,(p.dive||0)-dt*1.8);p.slide=Math.max(0,(p.slide||0)-dt);
  if(p.jumpH>0||p.jumpV>0){p.jumpH+=p.jumpV*dt;p.jumpV-=24*dt;if(p.jumpH<=0){p.jumpH=0;p.jumpV=0;burst(p.x,p.y,'#d1fae5',4,60)}}p.slideCd=Math.max(0,(p.slideCd||0)-dt);p.celebrate=Math.max(0,(p.celebrate||0)-dt);p.handsHead=Math.max(0,(p.handsHead||0)-dt);p.knock=Math.max(0,(p.knock||0)-dt*2.5);
  if(p.slide>0){
    p.vx*=Math.pow(.12,dt);p.vy*=Math.pow(.12,dt);
    if(p.stun>0)p.slide=0;
    if(!p.slideHit&&ball.owner&&ball.owner.team!==p.team&&ball.owner.jumpH<=.45&&dist(p,ball.owner)<38){
      p.slideHit=true;
      if(!(ball.owner.invuln>0)&&Math.random()<.62){const old=ball.owner;ball.owner=p;old.stun=.6;old.knock=1;old.slide=0;p.kickCd=.3;floatText(p.x,p.y,'SLIDE STEAL!','#fca5a5');SFX.hit();gainFlow(p,11);state.shake=5}
      else{p.stun=.5;floatText(p.x,p.y,'FOULED!','#fbbf24')}
    }
  }
  else if(!p.isUser&&state.mode==='playing')ai(p,dt);
  if(p.isUser&&p.slide>0){charging=false;charge=0}
  if(p.isUser&&state.mode!=='playing'){p.vx*=.9;p.vy*=.9}
  p.x=clamp(p.x+p.vx*dt,18,W-18);p.y=clamp(p.y+p.vy*dt,18,H-18);
  p.anim+=dt*Math.hypot(p.vx,p.vy)*.06;
  if(!p.isUser){p.vx*=Math.pow(.02,dt);p.vy*=Math.pow(.02,dt)}
  gkSave(p,dt);
 }
 for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){const a=players[i],b=players[j],d=dist(a,b);if(d>0&&d<30){const push=(30-d)*.5,ux=(b.x-a.x)/d,uy=(b.y-a.y)/d;a.x-=ux*push;b.x+=ux*push;a.y-=uy*push;b.y+=uy*push}}
 if(state.mode==='goal'){ ball.vx=ball.vy=0; }
 else if(ball.owner){
  const o=ball.owner;ball.x=o.x+Math.cos(o.angle)*(o.role==='GK'?16:20);ball.y=o.y+Math.sin(o.angle)*(o.role==='GK'?16:20);ball.vx=o.vx;ball.vy=o.vy;ball.h=0;ball.vh=0;
 }else{
  ball.noSave=Math.max(0,(ball.noSave||0)-dt);
  ball.vy+=ball.spin*140*dt;ball.vx-=ball.spin*40*dt;ball.spin*=Math.pow(.35,dt);
  ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
  ball.vh-=20*dt;ball.h+=ball.vh*dt;if(ball.h<=0){if(ball.vh<-2.2){ball.squash=1;burst(ball.x,ball.y,'#bbf7d0',6,80)}ball.h=0;ball.vh=Math.abs(ball.vh)>1.4?-ball.vh*.48:0}
  const fr=Math.pow(.32,dt);ball.vx*=fr;ball.vy*=fr;if(Math.hypot(ball.vx,ball.vy)<6&&ball.h===0){ball.vx=ball.vy=0}
  if(ball.y<ball.r){ball.y=ball.r;ball.vy*=-.72}if(ball.y>H-ball.r){ball.y=H-ball.r;ball.vy*=-.72}
  if(ball.x<ball.r||ball.x>W-ball.r){
   if(Math.abs(ball.y-H/2)<GOAL_W/2&&(ball.x<30||ball.x>W-30))onGoal(ball.x<W/2?1:0);
   else{ball.x=clamp(ball.x,ball.r,W-ball.r);ball.vx*=-.72}
  }
  let best=null,bd=1e9;
  for(const p of players){if(p.kickCd>0||p.stun>0||p.slide>0||ball.h>2.2)continue;const d=dist(p,ball);if(d<(p.isUser?24*selStyle.ctrl:23)&&d<bd){bd=d;best=p}}
  if(best&&Math.hypot(ball.vx,ball.vy)<620){ball.owner=best;if(Math.hypot(ball.vx,ball.vy)>20)best.angle=Math.atan2(ball.vy,ball.vx);if(best.isUser)gainFlow(best,2)}
 }
 ball.trail.push({x:ball.x,y:ball.y,h:ball.h});if(ball.trail.length>16)ball.trail.shift();
 if(state.mode==='playing'){state.histT+=dt; if(state.histT>.033){state.histT=0; state.history.push({t:state.time,b:[ball.x,ball.y,ball.h],ps:players.map(p=>[p.x,p.y,p.angle])}); if(state.history.length>240)state.history.shift()}}
 for(const pt of particles){pt.t+=dt;pt.m.position.x+=pt.vx*dt;pt.m.position.z+=pt.vz*dt;pt.m.position.y+=pt.vy*dt;pt.vy-=9*dt;if(pt.m.position.y<.07){pt.m.position.y=.07;pt.vy*=-.35}}
 particles.splice(0,particles.length,...particles.filter(pt=>{if(pt.t>=pt.life){scene.remove(pt.m);return false}return true}));
 for(const t of texts){t.s.position.y+=2.2*dt;t.life-=dt*1.1;t.s.material.opacity=clamp(t.life,0,1)}
 texts.splice(0,texts.length,...texts.filter(t=>{if(t.life<=0){scene.remove(t.s);t.s.material.map.dispose();t.s.material.dispose();return false}return true}));
 state.shake*=Math.pow(.001,dt);if(state.shake<.05)state.shake=0;
 updateHUD();
}

// ---------- Render sync ----------
// Interpolated pose from recorded history (slow-mo replay after goals)
function replayPose(){
 if(state.mode!=='goal'||state.history.length<6)return null;
 const elapsed=4.4-goalTimer; if(elapsed<1.05)return null; // celebrate live first
 const prog=clamp((elapsed-1.05)/2.9,0,1), rt=lerp(state.replayFrom,state.replayTo,prog);
 const H=state.history; let i=0; while(i<H.length-2&&H[i+1].t<rt)i++;
 const a=H[i],b=H[i+1],k=clamp((rt-a.t)/Math.max(b.t-a.t,.001),0,1);
 return {ball:[lerp(a.b[0],b.b[0],k),lerp(a.b[1],b.b[1],k),lerp(a.b[2],b.b[2],k)],
         ps:a.ps.map((pa,j)=>{let da=b.ps[j][2]-pa[2];while(da>Math.PI)da-=Math.PI*2;while(da<-Math.PI)da+=Math.PI*2;return[lerp(pa[0],b.ps[j][0],k),lerp(pa[1],b.ps[j][1],k),pa[2]+da*k]})};
}
const camTarget=new THREE.Vector3(),camPos=new THREE.Vector3(0,32,48),lookTmp=new THREE.Vector3(),_rollAxis=new THREE.Vector3();
function syncAndRender(dt,t){ globalThis.__rp=replayPose(); $('replayTag').classList.toggle('hidden',!globalThis.__rp);
 const frozen=state.mode==='paused', live=['playing','countdown','goal'].includes(state.mode), fdt=frozen?0:dt;
 for(const p of players){
  if(!p.mesh)continue;const M=p.mesh,spd=Math.hypot(p.vx,p.vy);
  const rp=globalThis.__rp, pi=players.indexOf(p), pose=rp?rp.ps[pi]:null;
  const pdX=pose?pose[0]:p.x, pdY=pose?pose[1]:p.y, pdA=pose?pose[2]:p.angle;
  M.grp.position.set(GX(pdX),0,GZ(pdY));
  M.grp.rotation.y=Math.atan2(Math.cos(pdA),Math.sin(pdA));
  // Procedural locomotion: stride phase tied to actual speed (replay: derived from pose deltas)
  let animSpd=live?spd:0;
  if(rp&&pose){ if(p._lastPose)animSpd=clamp(Math.hypot(pose[0]-p._lastPose[0],pose[1]-p._lastPose[1])/Math.max(dt,.001),0,340); p._lastPose=pose; } else p._lastPose=null;
  p.phase=(p.phase||0)+fdt*(3+animSpd*.075);
  const run=clamp(animSpd/230,0,1.35), sw=Math.sin(p.phase), swing=sw*.8*run;
  M.legs[0].rotation.x=swing; M.legs[1].rotation.x=-swing;
  M.feet[0].rotation.x=clamp(-Math.cos(p.phase)*.55*run,-.2,.7); M.feet[1].rotation.x=clamp(Math.cos(p.phase)*.55*run,-.2,.7);
  M.arms[0].rotation.x=-swing*.85; M.arms[1].rotation.x=swing*.85;
  M.arms[0].rotation.z=.22+run*.15; M.arms[1].rotation.z=-.22-run*.15; // arms pump slightly outward
  // Breathing (idle) + run bounce + squash & stretch
  const breathe=Math.sin(t*2.2+p.n*1.7)*.018;
  M.body.scale.set(1+breathe,1-breathe*1.4,1+breathe);
  let bobY=Math.abs(Math.cos(p.phase))*.17*run+(p.dash>0?.16:0);
  // Torso twist with stride + idle weight-shift sway
  M.body.rotation.y=Math.sin(p.phase)*.14*run; M.stripe.rotation.z=Math.sin(p.phase)*.1*run;
  if(animSpd<12){const sway=Math.sin(t*1.4+p.n*2.1); M.inner.rotation.z+=sway*.035; M.arms[0].rotation.x+=sway*.08; M.arms[1].rotation.x-=sway*.08; M.headGrp.rotation.y+=Math.sin(t*.6+p.n*3)*.18}
  // Banking: lean into turns
  const prevA=p._prevA??p.angle; let dA=p.angle-prevA; while(dA>Math.PI)dA-=Math.PI*2; while(dA<-Math.PI)dA+=Math.PI*2; p._prevA=p.angle;
  p._bank=lerp(p._bank||0,clamp(dA/Math.max(dt,.001)*.14,-.5,.5),.18);
  let leanX=run*.2, leanZ=-p._bank;
  // Head tracks the ball
  const hbX=rp?rp.ball[0]:ball.x, hbY=rp?rp.ball[1]:ball.y;
  const toBall=Math.atan2(hbY-pdY,hbX-pdX); let yaw=toBall-pdA; while(yaw>Math.PI)yaw-=Math.PI*2; while(yaw<-Math.PI)yaw+=Math.PI*2;
  M.headGrp.rotation.y=clamp(yaw,-1.1,1.1); M.headGrp.rotation.x=clamp(((rp?rp.ball[2]:ball.h)*.06)+(Math.hypot(hbX-pdX,hbY-pdY)<90?.12:-.04),-.25,.4);
  // Kick: right leg whips forward, body recoils, slight squash on plant
  if(p.kickAnim>0){const kp=Math.sin((1-p.kickAnim)*Math.PI); M.legs[1].rotation.x=-1.9*kp; M.feet[1].rotation.x=-.5*kp; leanX+=.35*kp; M.inner.scale.set(1+.06*kp,1-.07*kp,1+.06*kp)} else M.inner.scale.set(1,1,1);
  if(p.recoil>0) leanX+=p.recoil*.12;
  // Tackle lunge
  if(p.lunge>0){leanX+=Math.sin(p.lunge/.3*Math.PI)*.55; bobY-=Math.sin(p.lunge/.3*Math.PI)*.12}
  // Being tackled: knocked wobble
  if(p.knock>0){leanZ+=Math.sin(t*26)*.35*p.knock; bobY+=Math.abs(Math.sin(t*18))*.1*p.knock}
  // GK dive: whole body tips sideways toward the ball
  if(p.dive>0){const dv=Math.sin(clamp(p.dive/.55,0,1)*Math.PI); leanZ+=(p.diveDir||1)*1.15*dv; bobY+=.55*dv; M.arms.forEach(a=>a.rotation.x=-2.4*dv)}
  // GK ready stance: crouch + arms wide when a shot is coming
  if(p.role==='GK'&&!rp&&!(p.dive>0)){const threat=dist(p,ball)<280&&Math.hypot(ball.vx,ball.vy)>300;
    M.arms[0].rotation.z=.85;M.arms[1].rotation.z=-.85; if(threat){bobY-=.28;M.arms[0].rotation.x=-.7;M.arms[1].rotation.x=-.7;leanX+=.18}}
  // Charge pose: plant, pull the striking leg back, crouch deeper as power builds
  if(p.isUser&&charging&&ball.owner===p){const c=charge; M.legs[1].rotation.x=.95*c; M.legs[0].rotation.x=-.25*c; leanX+=.3*c; bobY-=.3*c;
    M.body.rotation.y=-.45*c; if(live){p._chT=(p._chT||0)+dt; if(p._chT>.05){p._chT=0; burst(p.x+rand(-14,14),p.y+rand(-14,14),c>=1?'#facc15':'#7dd3fc',1,60)}}}
  // Slide tackle pose: low, one leg stretched, trailing dust
  if(p.slide>0){M.legs[0].rotation.x=-1.75;M.legs[1].rotation.x=.65;M.feet[0].rotation.x=-.4;bobY=.22;leanX=.95;M.arms[0].rotation.x=.9;M.arms[1].rotation.x=.9;
    p._dustT=(p._dustT||0)+dt; if(p._dustT>.05){p._dustT=0; if(live&&!rp)burst(p.x,p.y,'#e7f9ee',2,60)}}
  // Goal celebration: jump + arms up (+ spin for the scorer)
  if(p.celebrate>0&&!globalThis.__rp){const cj=Math.abs(Math.sin(t*7+p.n)); bobY+=cj*.75; M.arms[0].rotation.set(-2.9,0,.5); M.arms[1].rotation.set(-2.9,0,-.5); if(p.celebrateSpin)M.grp.rotation.y+=dt*9}
  else if(p.handsHead>0&&!globalThis.__rp){M.arms[0].rotation.set(-2.5,0,.9); M.arms[1].rotation.set(-2.5,0,-.9); M.headGrp.rotation.x=.35}
  // Dash afterimages + footstep dust
  if(p.dash>0&&live&&!rp){p._ghostT=(p._ghostT||0)+dt; if(p._ghostT>.028){p._ghostT=0; spawnGhost(p)}}
  if(animSpd>195&&live&&!rp&&ball.owner!==p){p._stepT=(p._stepT||0)+dt; if(p._stepT>.13){p._stepT=0; burst(p.x-Math.cos(p.angle)*8,p.y-Math.sin(p.angle)*8,'#d1fae5',1,26)}}
  bobY+=(p.jumpH||0);
  M.inner.position.y=bobY;
  M.inner.rotation.x=leanX; M.inner.rotation.z=leanZ;
  M.aura.visible=p.dash>0||p.invuln>0||(p.isUser&&user&&user.flow>=100); if(M.aura.visible)M.aura.rotation.z+=fdt*7;
  M.ring.visible=p.isUser; if(p.isUser)M.ring.rotation.z+=fdt*1.5;
  if(p.stun>0){M.inner.rotation.z+=Math.sin(t*20)*.14; M.headGrp.rotation.y=Math.sin(t*9)*.5}
 }
 // FX pools
 for(const g of ghosts){g.t+=fdt; g.m.material.opacity=.34*(1-g.t/g.life); g.m.scale.setScalar(1-g.t/g.life*.25)}
 for(let i=ghosts.length-1;i>=0;i--)if(ghosts[i].t>=ghosts[i].life){scene.remove(ghosts[i].m);ghosts[i].m.material.dispose();ghosts.splice(i,1)}
 for(const w of waves){w.t+=fdt; const k=w.t/w.life; w.m.scale.setScalar(1+k*w.max); w.m.material.opacity=.85*(1-k)}
 for(let i=waves.length-1;i>=0;i--)if(waves[i].t>=waves[i].life){scene.remove(waves[i].m);waves[i].m.material.dispose();waves.splice(i,1)}
 // Ball: true rolling rotation around velocity axis + air spin + bounce squash
 const rpb=globalThis.__rp?globalThis.__rp.ball:null;
 const bX=rpb?rpb[0]:ball.x, bY=rpb?rpb[1]:ball.y, bH=rpb?rpb[2]:ball.h;
 const dribbleBounce=(ball.owner&&!rpb)?Math.abs(Math.sin(ball.owner.phase*1.15))*.13+(ball.owner.jumpH||0):0;
 ballMesh.position.set(GX(bX),.58+bH+dribbleBounce,GZ(bY));
 let rollSpd=live?Math.hypot(ball.vx,ball.vy)*S:0, rollVx=ball.vx, rollVy=ball.vy;
 if(rpb){ // replay: derive roll from pose movement
   if(globalThis._lastRp) {const dx=rpb[0]-globalThis._lastRp[0],dy=rpb[1]-globalThis._lastRp[1]; rollSpd=clamp(Math.hypot(dx,dy)/Math.max(dt,.001)*S,0,90); rollVx=dx; rollVy=dy;}
   globalThis._lastRp=rpb;
 } else globalThis._lastRp=null;
 if(rollSpd>.01&&(Math.abs(rollVx)>.001||Math.abs(rollVy)>.001)){_rollAxis.set(rollVy,0,-rollVx).normalize(); ballMesh.rotateOnWorldAxis(_rollAxis,(bH>0.05?rollSpd*.55:rollSpd)*dt/.58)}
 if(bH>.05&&(live||rpb))ballMesh.rotation.y+=ball.spin*dt*2.2;
 ball.squash=Math.max(0,(ball.squash||0)-dt*5);
 const sq=ball.squash*Math.sin(Math.min(ball.squash,1)*Math.PI);
 ballMesh.scale.set(1+.22*sq,1-.3*sq,1+.22*sq);
 ballShadow.position.set(GX(bX),.02,GZ(bY));ballShadow.scale.setScalar(clamp(1.15-bH*.09,.45,1.15));ballShadow.material.opacity=clamp(.34-bH*.025,.08,.34);
 const posAttr=trail.geometry.getAttribute('position');
 ball.trail.forEach((pt,i)=>posAttr.setXYZ(i,GX(pt.x),.6+pt.h,GZ(pt.y)));
 for(let i=ball.trail.length;i<16;i++)posAttr.setXYZ(i,GX(ball.x),.6+ball.h,GZ(ball.y));
 posAttr.needsUpdate=true; trail.visible=!globalThis.__rp&&ball.trail.length>1&&Math.hypot(ball.vx,ball.vy)>260;
 // Charge UI
 $('charge').classList.toggle('hidden',!charging); if(charging)$('chargeBar').style.width=(charge*100)+'%';
 // Camera
 const fx=user?lerp(ball.x,user.x,.45):ball.x, fz=user?lerp(ball.y,user.y,.45):ball.y;
 camTarget.set(GX(fx),0,GZ(fz));
 if(state.mode==='menu'){
  camPos.set(Math.sin(t*.12)*52,24,Math.cos(t*.12)*52);camera.position.lerp(camPos,1-Math.pow(.001,dt));camera.lookAt(0,1,0);
 }else{
  if(globalThis.__rp){ // cinematic replay cam: low, close, tracking the ball
   const rb=globalThis.__rp.ball; camPos.set(GX(rb[0])+10,4.5,GZ(rb[1])+13); lookTmp.set(GX(rb[0]),1.2,GZ(rb[1])); camera.position.lerp(camPos,1-Math.pow(.0005,dt)); camera.lookAt(lookTmp);
  }
  else if(state.camMode===0&&user){ // THIRD PERSON: over-the-shoulder, Blue Lock Rivals style
   // camera lazily settles behind your run direction when you haven't moved the mouse recently
   if(Math.hypot(user.vx,user.vy)>60&&state.time-state.lastMouse>1.6){let dy=state.camYaw-user.angle;while(dy>Math.PI)dy-=Math.PI*2;while(dy<-Math.PI)dy+=Math.PI*2;state.camYaw-=dy*Math.min(1,dt*1.1)}
   const f={x:Math.cos(state.camYaw),z:Math.sin(state.camYaw)}, r={x:-Math.sin(state.camYaw),z:Math.cos(state.camYaw)};
   const distC=13.5, ux=GX(user.x), uz=GZ(user.y);
   camPos.set(ux-f.x*distC*Math.cos(state.camPitch)+r.x*2.1, 2.2+distC*Math.sin(state.camPitch), uz-f.z*distC*Math.cos(state.camPitch)+r.z*2.1);
   lookTmp.set(ux+f.x*9, 2.0, uz+f.z*9);
   camera.position.lerp(camPos,1-Math.pow(.000001,dt)); // tight, responsive follow
  }
  else if(state.camMode===1){camPos.set(camTarget.x*.82,36,camTarget.z+40);lookTmp.set(camTarget.x,0,camTarget.z)}
  else if(state.camMode===2&&user){const bx=GX(user.x)-Math.cos(user.angle)*17,bz=GZ(user.y)-Math.sin(user.angle)*17;camPos.set(bx,8.5,bz);lookTmp.set(GX(user.x)+Math.cos(user.angle)*14,1.4,GZ(user.y)+Math.sin(user.angle)*14)}
  else if(state.camMode===3){camPos.set(camTarget.x,58,camTarget.z+.01);lookTmp.copy(camTarget)}
  else{camPos.set(camTarget.x*.82,36,camTarget.z+40);lookTmp.set(camTarget.x,0,camTarget.z)}
  camera.position.lerp(camPos,1-Math.pow(.002,dt));
  camera.position.x=clamp(camera.position.x,-62,62);camera.position.y=clamp(camera.position.y,2.6,66);camera.position.z=clamp(camera.position.z,-46,46);
  if(state.shake)camera.position.x+=rand(-1,1)*state.shake*.07,camera.position.y+=rand(-1,1)*state.shake*.05;
  camera.lookAt(lookTmp);
 }
 // Dynamic FOV: speed kick when dashing/sprinting, tighter in replay & slow-mo
 const targetFov=globalThis.__rp?44:(state.slow>0?46:(user&&user.dash>0?58:(user&&Math.hypot(user.vx,user.vy)>240?53:50)));
 if(Math.abs(camera.fov-targetFov)>.05){camera.fov=lerp(camera.fov,targetFov,1-Math.pow(.001,dt));camera.updateProjectionMatrix()}
 $('slowmo').classList.toggle('on',state.slow>0);
 renderer.render(scene,camera);
}

// ---------- Main loop ----------
players=formations(); // exhibition teams behind the menu
let last=performance.now(),acc=0;const STEP=1/120;
function frame(now){
 requestAnimationFrame(frame);
 state._fpsEMA=lerp(state._fpsEMA||60,1/Math.max((now-last)/1000,.0001),.04);
 if(now-(state._fpsUp||0)>500){state._fpsUp=now;const fe=$('fps');if(fe)fe.textContent=Math.round(state._fpsEMA)+' FPS'}
 let dt=Math.min((now-last)/1000,.06);last=now;
 const scale=state.slow>0?(state.slow-=dt,.25):1;
 acc+=dt*scale;
 while(acc>=STEP){update(STEP);acc-=STEP}
 syncAndRender(Math.max(dt*scale,.001),now/1000);
}
resize();requestAnimationFrame(frame);globalThis.__hibxy3D=true;

document.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>b.blur()));
document.querySelectorAll('select').forEach(sel=>sel.addEventListener('change',()=>sel.blur()));
$('resetBinds').onclick=()=>{binds={...DEFAULT_BINDS};capturing=null;saveBinds();renderBindUI();beep(600,.06,'sine',.05)};
$('quality').addEventListener('change',e=>{quality=e.target.value;try{localStorage.setItem('hibxy_quality',quality)}catch{}applyQuality()});
renderBindUI();applyQuality();
$('playBtn').onclick=()=>{beep(700,.08,'sine',.06);startMatch()};
$('overlayBtn').onclick=startMatch;
$('menuBtn').onclick=e=>{e.currentTarget.blur();$('overlay').classList.add('hidden');$('hud').classList.add('hidden');$('touch').classList.add('hidden');$('menu').classList.remove('hidden');players=formations();ball.x=W/2;ball.y=H/2;ball.vx=ball.vy=ball.vh=ball.h=0;ball.owner=null;ball.trail=[];state.mode='menu'};
$('pauseBtn').onclick=togglePause;
