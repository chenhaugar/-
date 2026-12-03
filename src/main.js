import * as THREE from 'three';
import {World} from './world/World.js';
import {Track} from './track/Track.js';
import {Train} from './train/Train.js';
import {TrainPhysics} from './train/TrainPhysics.js';
import {ROUTE} from './track/route.js';
import {HALF,PL,GATE_W,DOORS,DOOR_W,CAR_L,gateZ,zonesU} from './track/layout.js';
import {StationManager} from './station/StationManager.js';
import {Scenery} from './world/Scenery.js';
import {DoorController} from './simulation/DoorController.js';
import {AutoPilot} from './simulation/AutoPilot.js';
import {Operations} from './simulation/Operations.js';
import {platStep,carStep,canBoard,WALL_U} from './simulation/WalkRules.js';
import {CameraManager} from './camera/CameraManager.js';
import {HUD} from './ui/HUD.js';
import {bindControls} from './ui/Controls.js';
import {bindSettings} from './ui/Settings.js';

const world=new World(document.getElementById('c'));
const track=new Track();world.scene.add(track.group);world.setCuts(track.cutSegs);const L=track.length,N=track.centers.length;
const sm=new StationManager(world,track,ROUTE),scenery=new Scenery(world,track,ROUTE);
const P={dir:1,lane:0},toS=u=>P.dir>0?u:L-u;                    // 玩家方向：u=沿行進方向距離 → 路線座標 s
let view=sm.view(1),MODE='driver';
const train=new Train({cab:true});world.scene.add(train.group);
const physics=new TrainPhysics({s0:view[0].sStop,maxS:L-5});
const S={timeScale:1,speedCap:80};
let ac;const beep=(f,d)=>{try{ac??=new AudioContext();const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.value=.08;o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d);}catch{}};
const doors=new DoorController({physics,train,stations:view,beep});
const auto=new AutoPilot({physics,doors,stations:view,limits:()=>zonesU(view.map(v=>v.sStop-HALF)).map(([f,l])=>[f,l*S.speedCap/80])});
// 營運：全線車每 8 分鐘一班（11 班）、區間車（北投↔大安）錯開 4 分鐘（6 班）；啟動前預跑 60 分鐘讓全線都有車
const ops=new Operations({centers:track.centers,layouts:ROUTE.map(r=>r.layout||'side'),sites:track.sites,names:ROUTE.map(r=>r.name)});
{const q=[];for(let i=0;i<11;i++)q.push({t:i*480,svc:'full'});for(let i=0;i<6;i++)q.push({t:240+i*480,svc:'short'});ops.schedule(q);for(let i=0;i<7200;i++)ops.step(.5);}
const pool=[];const aiTrain=k=>pool[k]??=(()=>{const t=new Train({cab:false});world.scene.add(t.group);return t;})();
const cm=new CameraManager(world.camera,world.renderer.domElement,train,track,()=>physics.s,sm.items);
const hud=new HUD();const ctl=bindControls({physics,cm,hud,doors,auto});
function setDir(d){P.dir=d;P.lane=d>0?0:1;view=sm.view(d);doors.stations=auto.stations=view;train.setDestination('往 '+view[N-1].name);}
function jump(idx,dir){if(dir!==P.dir)setDir(dir);const st=view[dir>0?idx:N-1-idx];
  physics.s=st.sStop;physics.v=0;physics.cmdA=-.5;physics.eb=false;physics.notch=-4;
  for(const it of sm.items){it.pOpen[0]=it.pOpen[1]=0;}doors.reset();auto.reset();sm.update(toS(physics.s));scenery.update(toS(physics.s));cm.snap();}
const ui=bindSettings({S,auto,stations:sm.items,jump});
// ---- 乘客模式：在月台走動、經月台門與車門上下車、在車廂內行走 ----
const W={ride:null,pos:new THREE.Vector3()};
const headingOf=c=>new THREE.Euler().setFromQuaternion(c.quaternion,'YXZ').y;
const platInfo=it=>{const lane=P.lane,isl=it.layout==='island',out=isl?(lane===0?1:-1):(lane===0?-1:1);
  return {out,xt:track.laneX(lane,it.c),ctx:{zHalf:PL/2-1,gates:gateZ(),gateHalf:GATE_W/2,uMax:isl?10.3:7.2,open:(doors.st&&doors.st.ref===it)?doors.open:0}};};
function nearestStation(p){let b=null,bd=1e9;for(const it of sm.items)if(it.obj){const d=it.obj.group.position.distanceTo(p);if(d<bd){bd=d;b=it;}}return b;}
function faceTrack(it){const {out}=platInfo(it),d=new THREE.Vector3(-out,0,0).applyQuaternion(it.obj.group.quaternion);cm.yaw=Math.atan2(-d.x,-d.z);cm.pitch=0;}
function spawnOnPlatform(idx,spectator){const it=sm.items[idx];if(!it.obj)return;const {out,xt}=platInfo(it),isl=it.layout==='island';
  W.ride=null;W.pos.copy(it.obj.point(it.c-(spectator?45:12),xt+out*(isl?5:5.5),spectator?4:1.0));faceTrack(it);}
function walk(dt){
  const k=cm.keys,fw=+k.has('KeyW')-+k.has('KeyS'),sd=+k.has('KeyD')-+k.has('KeyA'),sp=(k.has('ShiftLeft')?5.5:2.8)*dt;
  const car=W.ride!=null?train.cars[W.ride]:null,yw=car?cm.yaw+headingOf(car)+Math.PI:cm.yaw;
  const dx=-Math.sin(yw)*fw+Math.cos(yw)*sd,dz=-Math.cos(yw)*fw-Math.sin(yw)*sd,ln=Math.hypot(dx,dz),mv=ln>0?sp/ln:0,side=doors.side??1;
  if(car){                                                              // 車廂內（以車廂座標移動，隨列車前進）
    const inv=car.quaternion.clone().invert(),dl=new THREE.Vector3(dx*mv,0,dz*mv).applyQuaternion(inv),loc=car.worldToLocal(W.pos.clone());
    const [nv,nz,exit]=carStep(side*loc.x+side*dl.x,loc.z+dl.z,{half:CAR_L/2-.4,doors:DOORS,doorHalf:DOOR_W/2,open:doors.open});
    if(exit){W.pos.copy(car.localToWorld(new THREE.Vector3(side*(WALL_U+.05),1,nz)));cm.yaw=yw;W.ride=null;}
    else W.pos.copy(car.localToWorld(new THREE.Vector3(side*nv,1,nz)));
  }else{                                                                // 月台上
    const it=nearestStation(W.pos);if(!it)return;const g=it.obj.group,{out,xt,ctx}=platInfo(it);
    const l=g.worldToLocal(W.pos.clone().add(new THREE.Vector3(dx*mv,0,dz*mv)));
    const [nu,nz]=platStep(out*(l.x-xt),l.z,ctx);W.pos.copy(g.localToWorld(new THREE.Vector3(xt+out*nu,1,nz)));
    train.cars.forEach((c,i)=>{if(W.ride!==null)return;const lc=c.worldToLocal(W.pos.clone()),u=side*lc.x;
      if(Math.abs(lc.z)<CAR_L/2-.3&&Math.abs(lc.x)<1.9&&canBoard(u,lc.z,DOORS,doors.open,DOOR_W/2)){W.ride=i;cm.yaw=yw-headingOf(c)-Math.PI;}});}   // 對準開啟的車門才可上車
  const cam=world.camera,rc=W.ride!=null?train.cars[W.ride]:null;
  cam.position.copy(W.pos).y+=1.6;cam.quaternion.setFromEuler(new THREE.Euler(cm.pitch,rc?cm.yaw+headingOf(rc)+Math.PI:cm.yaw,0,'YXZ'));
}
// ---- 開始選單：選擇駕駛員／乘客／旁觀者 ----
function setMode(m,idx){MODE=m;document.body.dataset.mode=m;
  if(m==='driver'){auto.set(false);cm.allow(['cab','front','chase','platform','free']);cm.setMode('cab');}
  else if(m==='passenger'){auto.dwell=25;auto.set(true,true);cm.allow(['walk','chase','platform','free']);cm.setMode('walk');spawnOnPlatform(idx,false);}
  else{auto.dwell=15;auto.set(true,true);cm.allow(['free','chase','platform','cab','front']);cm.setMode('free');spawnOnPlatform(idx,true);world.camera.position.copy(W.pos);
    world.camera.quaternion.setFromEuler(new THREE.Euler(cm.pitch,cm.yaw,0,'YXZ'));}}
const menu=document.getElementById('menu'),mSt=document.getElementById('m_st'),mDir=document.getElementById('m_dir');
sm.items.forEach((s,i)=>mSt.add(new Option(`${s.code} ${s.name}`,i)));
document.getElementById('m_go').onclick=()=>{const idx=+mSt.value,dir=+mDir.value,mode=document.querySelector('input[name=mode]:checked').value;
  jump(idx,dir);setMode(mode,idx);menu.style.display='none';};
const help=document.getElementById('help'),hb=document.getElementById('helpbtn');hb.onclick=()=>help.classList.toggle('hide');hb.onmousedown=e=>e.preventDefault();
addEventListener('keydown',e=>{if(e.code==='Slash')help.classList.toggle('hide');});
addEventListener('keydown',e=>{if(e.code==='Escape'&&!document.pointerLockElement)menu.style.display='flex';});
setDir(1);jump(0,1);setMode('driver',0);menu.style.display='flex';
const DS={closed:'關閉',opening:'開啟中',open:'已開啟',warning:'即將關門',closing:'關閉中'};
function info(){
  const cur=doors.stationHere(),nxt=cur||view.find(s=>physics.s<s.sStop-2)||view[view.length-1];
  const d=nxt.sStop-physics.s,v=physics.v,err=-d;let m=doors.msg;
  if(cur&&v<.05&&!m)m=`停車誤差 ${err>=0?'+':''}${err.toFixed(2)} m（${err>=0?'過標':'未到標'}）${Math.abs(err)<=.5?' ✓ 精準停靠':''}`;
  else if(!cur&&d>0&&d<300&&!m)m=`即將進站：${nxt.name}`;
  return {nx:`${nxt.code} ${nxt.name}`,dst:cur?`${err.toFixed(2)} m`:`${Math.round(d)} m`,eta:cur?'停靠中':(v>1?Math.round(d/v)+' 秒':'—'),door:DS[doors.state],msg:m};
}
const clock=new THREE.Clock(),tmp=new THREE.Vector3();let acc=0,lastNx='',sView=0;
function frame(){
  requestAnimationFrame(frame);
  const dt=Math.min(clock.getDelta(),.05),sdt=dt*S.timeScale,n=Math.max(1,Math.ceil(sdt/.05)),h=sdt/n;
  for(let i=0;i<n;i++){const s=toS(physics.s);physics.limit=track.limitAt(s,P.dir)*S.speedCap/80;physics.slope=track.tan(s).y*P.dir;
    doors.update(h);auto.update(h);physics.update(h);
    ops.player={s:toS(physics.s),dir:P.dir,lane:P.lane,v:physics.v};ops.step(h);}   // 倍速：拆成多個小步長，物理與營運維持穩定
  const sHead=toS(physics.s);sView=track.nearestS(world.camera.position,sView);sm.update(sHead,sView);scenery.update(sHead,sView);   // 以「觀看者」位置載入：列車開走後，月台與場景仍留在你身邊
  train.update(sHead,P.dir,(s,o)=>track.pose(s,P.lane,o));
  const inf=info();if(inf.nx!==lastNx){lastNx=inf.nx;train.setDestination('往 '+view[N-1].name,`下一站 ${inf.nx}　往 ${view[N-1].name}　請勿倚靠車門　Please stand clear of the doors`);}
  for(const it of sm.items){it.o[0]=it.pOpen[0];it.o[1]=it.pOpen[1];}
  const pp=world.camera.position,near=[];   // AI 列車依鏡頭位置挑選，不是依玩家列車
  for(const a of ops.agents){if(a.door>0){const it=sm.items[a.tgt];it.o[a.lane]=Math.max(it.o[a.lane],a.door);}
    track.pos(a.s,tmp);const d=tmp.distanceTo(pp);if(d<2200)near.push([d,a]);}
  near.sort((x,y)=>x[0]-y[0]);pool.forEach(t=>t.group.visible=false);
  near.slice(0,6).forEach(([,a],k)=>{const t=aiTrain(k);t.group.visible=true;t.setDestination(ops.dest(a),`${ops.dest(a)}　下一站 ${ops.names[a.tgt]}　請勿倚靠車門`);
    t.setDoors(sm.items[a.tgt].doorSide,a.door);t.update(a.s,a.dir,(s,o)=>track.pose(s,a.lane,o,ops.latX(a,s)));});
  sm.apply();
  acc+=dt;if(acc>1/12){acc=0;train.tick(1/12);pool.forEach(t=>t.group.visible&&t.tick(1/12));sm.tick(1/12);}
  world.ground.position.x=Math.round(world.camera.position.x/20)*20;world.ground.position.z=Math.round(world.camera.position.z/20)*20;
  if(cm.mode==='walk')walk(dt);else cm.update(dt);
  world.setUnderground(THREE.MathUtils.clamp((-8.5-world.camera.position.y)/5.5,0,1));   // 鏡頭在地面以下 → 隧道照明（無天光）
  world.followSun(world.camera.position);hud.update(physics,track,cm.label,inf);
  train.updateCab(physics.v,physics.limit,physics.notch,physics.eb);ctl.refresh();ui.sync();world.render();
}
frame();
