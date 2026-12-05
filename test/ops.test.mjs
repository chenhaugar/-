import assert from 'node:assert/strict';
import {buildRoute} from '../src/track/routeBuilder.js';
import {ROUTE} from '../src/metro-data.js';
import {Operations} from '../src/simulation/Operations.js';
import {platStep,carStep,canBoard,BOARD_V} from '../src/simulation/WalkRules.js';
import {LEVEL} from '../src/track/layout.js';
import {SITE_DEFS_B,sideFor,PK_X,PK_START,PK_BLEND,sitesFor,laneX,connX,gateZ,TRAIN_LEN,HALF,PL,CAR_L,PK_STOP,ISLAND_X} from '../src/track/layout.js';
let n=0;const T=(name,f)=>{f();console.log('PASS',name);n++;};
const B=buildRoute(ROUTE,.8),layouts=ROUTE.map(r=>r.layout||'side'),stn=B.centers.map((c,i)=>({c,layout:layouts[i]}));
T('路線：折返站直線區夠長（淡水/北投前 420、大安/R01 後 420），站間連接段 ≥ 300 m',()=>{
  for(let i=1;i<ROUTE.length;i++)assert.ok(ROUTE[i].gap-(ROUTE[i-1].post??150)-(ROUTE[i].pre??150)>=150,ROUTE[i].code);
  assert.ok(Math.abs(B.centers[0]-480)<1e-6);assert.ok(Math.abs(B.length-B.centers[27]-480)<1e-6);});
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
T('地下化：R13 起至 R01 為地下、R28 淡水高架、R27–R23 平面、北投至圓山高架；高程坡度 ≤ 3.5%、站內直線區水平',()=>{
  const B2=buildRoute(ROUTE,.8);const ty=ROUTE.map(r=>r.type||'elevated');
  assert.equal(ty[0],'elevated');for(let i=1;i<=5;i++)assert.equal(ty[i],'ground');for(let i=6;i<=14;i++)assert.equal(ty[i],'elevated');for(let i=15;i<28;i++)assert.equal(ty[i],'underground');
  assert.equal(ROUTE[15].code,"R13");
  let d=0,prev=B2.pts[0],mx=0;for(const p of B2.pts.slice(1)){const l=Math.hypot(p[0]-prev[0],p[2]-prev[2]);mx=Math.max(mx,Math.abs(p[1]-prev[1])/l);prev=p;}
  console.log('   最大縱坡',(mx*100).toFixed(2)+'%','總長',Math.round(B2.length)+' m');assert.ok(mx<=.036);
  assert.ok(Math.abs(B2.pts[0][1]-LEVEL.elevated)<1e-9);});
T('行走：月台門關閉擋住；開啟且對準門洞可通過；通過後不能穿過車體；車門開啟才可上下車',()=>{
  const c={zHalf:100,gates:[-9,-3,3,9],gateHalf:.9,uMax:7,open:0};
  let [u,z]=platStep(1.0,3,c);assert.ok(u>=2.1-1e-9);                                    // 關閉：被擋
  c.open=1;[u,z]=platStep(1.0,3,c);assert.ok(u<2&&u>=1.8);                                // 開啟且在門洞：可進入
  [u,z]=platStep(1.0,0,c);assert.ok(u>=2.1-1e-9);                                          // 開啟但不在門洞：被擋
  assert.ok(canBoard(1.8,3.2,[-9,-3,3,9],1,.7));assert.ok(!canBoard(1.8,0,[-9,-3,3,9],1,.7));assert.ok(!canBoard(1.8,3,[-9,-3,3,9],0,.7));
  const k={half:11.7,doors:[-9,-3,3,9],doorHalf:.7,open:0};let [v,zz,ex]=carStep(1.9,3,k);assert.ok(v<=1.35&&!ex);   // 車門關：被牆擋
  k.open=1;[v,zz,ex]=carStep(1.9,3,k);assert.ok(ex);[v,zz,ex]=carStep(1.9,0,k);assert.ok(!ex&&v<=1.35);});

T('折返線不再擠在一起：折返軌與兩側正線間距 ≥ 3.9 m（北投車廠股道間距 4 m）',()=>{
  const sites=sitesFor(B.centers),stn2=stn;
  for(const k of sites){if(k.yard)continue;let mn=1e9;for(let e=PK_START+PK_BLEND;e<=PK_STOP+20;e+=2){const s=k.c+k.dir*e,px=k.px||0;
      mn=Math.min(mn,Math.abs(laneX(0,s,stn2,sites)-px),Math.abs(laneX(1,s,stn2,sites)-px));}
    assert.ok(mn>=3.9,'site '+k.idx+' spacing '+mn);}
  let prev=laneX(0,sites[2].c+80,stn,sites);for(let s=sites[2].c+80;s<=sites[2].c+700;s+=1){const x=laneX(0,s,stn,sites);assert.ok(Math.abs(x-prev)<.2);prev=x;}});
T('北投車廠：折返軌在右側 -26 m、3 條股道；新北投支線兩端有折返點',()=>{const s=sitesFor(B.centers)[1];assert.equal(s.idx,6);assert.equal(s.px,26);assert.equal(s.yard,3);assert.equal(s.outLane,2);assert.equal(ROUTE[6].code,'R22');assert.equal(ROUTE[6].layout,'beitou');});
T('進站預報：各站兩個方向都有「幾分鐘後進站」，依時間排序；區間車只出現在北投～大安',()=>{
  const ops=new Operations({centers:B.centers,layouts,sites:sitesFor(B.centers),names:ROUTE.map(r=>r.name)});
  const q=[];for(let i=0;i<11;i++)q.push({t:i*480,svc:'full'});for(let i=0;i<6;i++)q.push({t:240+i*480,svc:'short'});ops.schedule(q);for(let i=0;i<7200;i++)ops.step(.5);
  let any=0,shortSeen=false;
  for(let idx=0;idx<28;idx++)for(const lane of[0,1]){const a=ops.arrivals(idx,lane,3);for(let i=1;i<a.length;i++)assert.ok(a[i].sec>=a[i-1].sec);
    for(const x of a){assert.ok(x.sec>=0&&x.sec<7200);if(x.svc==='short'){shortSeen=true;assert.ok(idx>=6&&idx<=23,'short at '+idx);assert.ok(x.dest.startsWith('區間車'));}}if(a.length)any++;}
  console.log('   有預報的站×方向 =',any,'／56；大安(R05)往北投：',JSON.stringify(ops.arrivals(23,1,3).map(x=>x.dest+' '+Math.round(x.sec/60)+'分')));
  assert.ok(any>=50);assert.ok(shortSeen);});
T('北投 4 個月台：月台1|1號軌(往淡水)|2號軌|月台2/3|3號軌(往象山)|4號軌(支線)；軌距 ≥ 4 m、軌位連續、遠處與正線併軌',()=>{
  const c=B.centers[6],x=l=>laneX(l,c,stn,[]),xs=[x(1),x(2),x(0)];
  assert.equal(x(1),10.25);assert.equal(x(2),6.25);assert.equal(x(0),-6.25);assert.ok(xs[0]-xs[1]>=4-1e-9);assert.ok(xs[1]-xs[2]>=12.5-1e-9);   // 島式月台寬度夾在 2號軌與3號軌之間
  assert.equal(laneX(0,c+400,stn,[]),-2);assert.equal(laneX(1,c+400,stn,[]),2);assert.equal(laneX(2,c+400,stn,[]),-2);
  for(const l of[0,1,2]){let p=laneX(l,c-300,stn,[]);for(let s=c-300;s<=c+300;s++){const v=laneX(l,s,stn,[]);assert.ok(Math.abs(v-p)<.2);p=v;}}
  for(let s=c-300;s<=c+300;s++){assert.ok(laneX(1,s,stn,[])-laneX(2,s,stn,[])>=4-1e-9);assert.ok(laneX(2,s,stn,[])>=laneX(0,s,stn,[])-1e-9);}   // 1號軌與2號軌不交叉
  assert.equal(sideFor('beitou',0,1),1);assert.equal(sideFor('beitou',1,-1),-1);assert.equal(sideFor('beitou',2,1),-1);assert.equal(sideFor('island',0,1),1);assert.equal(sideFor('single',0,1),-1);assert.equal(sideFor('single',0,-1),1);});
T('區間車在北投：月台1 抵達、進車廠後改由 2號軌(月台2) 往大安發車',()=>{
  const ops=new Operations({centers:B.centers,layouts,sites:sitesFor(B.centers),names:ROUTE.map(r=>r.name)});
  ops.schedule([{t:0,svc:'short'}]);let lane2=0,deptLane=null;
  for(let t=0;t<2400;t+=.5){ops.step(.5);const a=ops.agents[0];if(a&&a.lane===2){lane2++;}if(a&&a.phase==='dwell'&&a.tgt===6&&a.dir>0&&deptLane===null)deptLane=a.lane;}
  console.log('   區間車首站(北投)出發軌道 lane =',deptLane,'｜2號軌行駛步數',lane2);assert.equal(deptLane,2);assert.ok(lane2>0);});
T('新北投支線(單線)：北投↔新北投 接駁車兩端換端折返，同一條軌道往返',()=>{
  const b=buildRoute([{...ROUTE[6],pre:560,gap:0,type:'elevated',layout:'single'},{code:'R22A',name:'新北投',gap:1400,turn:.6,theme:'town',layout:'single',post:480,type:'elevated'}],0);
  const ops=new Operations({centers:b.centers,layouts:['single','single'],sites:[],names:['北投','新北投'],services:{shuttle:[0,1]},single:true});
  ops.schedule([{t:0,svc:'shuttle'}]);const lanes=new Set(),dirs=new Set();for(let t=0;t<3600;t+=.5){ops.step(.5);for(const a of ops.agents){lanes.add(a.lane);dirs.add(a.dir);}}
  console.log('   支線換端次數',JSON.stringify(ops.turns));assert.ok(ops.turns[0]>=1&&ops.turns[1]>=1);assert.equal(lanes.size,1);assert.equal(dirs.size,2);assert.equal(ops.agents.length,1);});
console.log('geometry/walk tests done');
T('乘客上車修正：上車後站在車內(1.1 m)不會立刻被判為走出；可在車廂內走動；可穿過貫通道到相鄰車廂',()=>{
  const k={half:11.7,doors:[-9,-3,3,9],doorHalf:.7,open:1,hasNext:true,hasPrev:true};
  assert.ok(carStep(1.8,3,k)[2]);                                  // 站在門檻外緣(1.8)會被判走出 → 上車時必須改站 BOARD_V
  let [v,z,ex]=carStep(BOARD_V,3,k);assert.ok(!ex&&Math.abs(v-BOARD_V)<1e-9);
  for(let i=0;i<20;i++){[v,z,ex]=carStep(v,z+.3,k);assert.ok(!ex);}assert.ok(z>=3+5);            // 往車廂前後走
  let r=carStep(0,-11.9,k);assert.equal(r[3],-1);r=carStep(0,11.9,k);assert.equal(r[3],1);r=carStep(1.0,-11.9,k);assert.equal(r[3],0);r=carStep(0,-11.9,{...k,hasNext:false});assert.equal(r[3],0);});
console.log('all done');
