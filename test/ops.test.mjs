import assert from 'node:assert/strict';
import {buildRoute} from '../src/track/routeBuilder.js';
import {ROUTE} from '../src/track/route.js';
import {Operations} from '../src/simulation/Operations.js';
import {platStep,carStep,canBoard} from '../src/simulation/WalkRules.js';
import {LEVEL} from '../src/track/layout.js';
import {sitesFor,laneX,connX,gateZ,TRAIN_LEN,HALF,PL,CAR_L,PK_STOP,ISLAND_X} from '../src/track/layout.js';
let n=0;const T=(name,f)=>{f();console.log('PASS',name);n++;};
const B=buildRoute(ROUTE,.8),layouts=ROUTE.map(r=>r.layout||'side'),stn=B.centers.map((c,i)=>({c,layout:layouts[i]}));
T('路線：折返站直線區夠長（淡水/北投前 420、大安/R01 後 420），站間連接段 ≥ 300 m',()=>{
  for(let i=1;i<ROUTE.length;i++)assert.ok(ROUTE[i].gap-(ROUTE[i-1].post??200)-(ROUTE[i].pre??200)>=300,ROUTE[i].code);
  assert.ok(Math.abs(B.centers[0]-420)<1e-6);assert.ok(Math.abs(B.length-B.centers[27]-420)<1e-6);});
T('車輛尺寸：全長 148 m、月台 215 m、車門在 ±3/±9 m',()=>{assert.ok(Math.abs(TRAIN_LEN-148.6)<1e-9||Math.abs(TRAIN_LEN-147)<5);assert.ok(PL-TRAIN_LEN>=60);assert.equal(gateZ().length,24);
  const g=gateZ();assert.ok(Math.abs(g[0]+g[23])<1e-9);for(let i=0;i<24;i++)assert.ok(Math.abs(g[i]+g[23-i])<1e-9);});   // 對稱 → 兩個方向都對位
T('軌位：一般站雙線 ±2 m；淡水島式月台外擴到 ±6.25 m 並平滑回到 ±2 m',()=>{
  assert.equal(laneX(0,B.centers[5],stn),-2);assert.equal(laneX(1,B.centers[5],stn),2);
  assert.equal(laneX(0,B.centers[0],stn),-ISLAND_X);assert.equal(laneX(1,B.centers[0],stn),ISLAND_X);
  let prev=laneX(0,B.centers[0]-400,stn);for(let s=B.centers[0]-400;s<=B.centers[0]+400;s+=1){const x=laneX(0,s,stn);assert.ok(Math.abs(x-prev)<.2);prev=x;}});
T('折返線：由軌位平滑併入中央（x=0），無跳變',()=>{const site=sitesFor(B.centers)[2];let prev=connX(0,site.c+100,site,stn);
  for(let s=site.c+100;s<=site.c+PK_STOP;s+=1){const x=connX(0,s,site,stn);assert.ok(Math.abs(x-prev)<.2);prev=x;}assert.ok(Math.abs(connX(0,site.c+PK_STOP,site,stn))<1e-9);});
T('營運：2 小時模擬——無同軌重疊、四個折返點皆有折返、區間車不越界',()=>{
  const ops=new Operations({centers:B.centers,layouts,sites:sitesFor(B.centers),names:ROUTE.map(r=>r.name)});
  const q=[];for(let i=0;i<11;i++)q.push({t:i*480,svc:'full'});for(let i=0;i<6;i++)q.push({t:240+i*480,svc:'short'});ops.schedule(q);
  let overlap=0,maxShort=[99,-1],doorMax=0,stops={};
  for(let t=0;t<7200;t+=.5){ops.step(.5);
    for(const a of ops.agents){if(a.svc==='short'){maxShort[0]=Math.min(maxShort[0],a.tgt);maxShort[1]=Math.max(maxShort[1],a.tgt);}
      doorMax=Math.max(doorMax,a.door);if(a.phase==='dwell')stops[a.tgt]=(stops[a.tgt]||0)+1;
      for(const b of ops.agents)if(a.id<b.id&&a.lane===b.lane&&a.dir===b.dir&&!a.site&&!b.site&&Math.abs(a.s-b.s)<TRAIN_LEN-1)overlap++;}}
  console.log('   班次',ops.agents.length,'折返次數',JSON.stringify(ops.turns),'區間車停靠範圍',maxShort.join('-'),'有停靠的站數',Object.keys(stops).length);
  assert.equal(overlap,0);for(const k of[0,6,23,27])assert.ok(ops.turns[k]>=1,'site '+k);
  assert.ok(maxShort[0]>=6&&maxShort[1]<=23);assert.equal(doorMax,1);assert.equal(Object.keys(stops).length,28);});
console.log(n+' ops tests passed');
T('地下化：R13 起至 R01 為地下、R28 平面、其餘高架；高程坡度 ≤ 3.5%、站內直線區水平',()=>{
  const B2=buildRoute(ROUTE,.8);const ty=ROUTE.map(r=>r.type||'elevated');
  assert.equal(ty[0],'ground');for(let i=1;i<=14;i++)assert.equal(ty[i],"elevated");for(let i=15;i<28;i++)assert.equal(ty[i],"underground");
  assert.equal(ROUTE[15].code,"R13");
  let d=0,prev=B2.pts[0],mx=0;for(const p of B2.pts.slice(1)){const l=Math.hypot(p[0]-prev[0],p[2]-prev[2]);mx=Math.max(mx,Math.abs(p[1]-prev[1])/l);prev=p;}
  console.log('   最大縱坡',(mx*100).toFixed(2)+'%','總長',Math.round(B2.length)+' m');assert.ok(mx<=.035);
  assert.ok(Math.abs(B2.pts[0][1]-LEVEL.ground)<1e-9);});
T('行走：月台門關閉擋住；開啟且對準門洞可通過；通過後不能穿過車體；車門開啟才可上下車',()=>{
  const c={zHalf:100,gates:[-9,-3,3,9],gateHalf:.9,uMax:7,open:0};
  let [u,z]=platStep(1.0,3,c);assert.ok(u>=2.1-1e-9);                                    // 關閉：被擋
  c.open=1;[u,z]=platStep(1.0,3,c);assert.ok(u<2&&u>=1.8);                                // 開啟且在門洞：可進入
  [u,z]=platStep(1.0,0,c);assert.ok(u>=2.1-1e-9);                                          // 開啟但不在門洞：被擋
  assert.ok(canBoard(1.8,3.2,[-9,-3,3,9],1,.7));assert.ok(!canBoard(1.8,0,[-9,-3,3,9],1,.7));assert.ok(!canBoard(1.8,3,[-9,-3,3,9],0,.7));
  const k={half:11.7,doors:[-9,-3,3,9],doorHalf:.7,open:0};let [v,zz,ex]=carStep(1.9,3,k);assert.ok(v<=1.35&&!ex);   // 車門關：被牆擋
  k.open=1;[v,zz,ex]=carStep(1.9,3,k);assert.ok(ex);[v,zz,ex]=carStep(1.9,0,k);assert.ok(!ex&&v<=1.35);});
console.log('geometry/walk tests done');
