// 營運層（不依賴 Three.js）：列車依班表自動行駛、停靠、開關門、在折返線（轉折軌／袋狀軌／車廠）折返；並能推算各站「幾分鐘後進站」。
import {HALF,TRAIN_LEN,PL,PK_STOP,laneX,connX,limitFor} from '../track/layout.js';
const AB=.8,AA=.9,LBL={short:'區間車 ',shuttle:'新北投支線 '};
export class Operations{
  // services：{服務名:[起站序號,終站序號]}。預設：全線車（全部車站）與區間車（北投 R22 ↔ 大安 R05）。
  constructor({centers,layouts,sites,names=[],services,single=false}){Object.assign(this,{single,c:centers,n:centers.length,sites,names,t:0,id:1,agents:[],q:[],player:null,turns:{}});
    this.services=services||{full:[0,centers.length-1],short:[6,23]};this.stn=centers.map((c,i)=>({c,layout:layouts[i]}));}
  range(svc){return this.services[svc];}
  siteOf(i,d){return this.sites.find(k=>k.idx===i&&k.dir===d);}
  busy(site){return this.agents.some(a=>a.site===site);}
  schedule(l){this.q=l.slice().sort((a,b)=>a.t-b.t);}
  spawn(svc){const [i0]=this.range(svc);
    if(this.single){if(this.agents.length)return false;this.agents.push({id:this.id++,svc,dir:1,lane:0,s:this.c[i0]+HALF,v:0,phase:'dwell',wait:0,tgt:i0,site:null,door:0,dwellT:20});return true;}   // 單線支線：由起點月台直接發車
    const site=this.siteOf(i0,-1);if(this.busy(site))return false;   // 由起點折返線／車廠出車
    this.agents.push({id:this.id++,svc,dir:-1,lane:1,s:site.c+site.dir*PK_STOP,v:0,phase:'pocket',wait:30,tgt:i0,site,door:0,dwellT:20});return true;}
  latX(a,s=a.s){return a.site?connX(a.lane,s,a.site,this.stn,this.sites):laneX(a.lane,s,this.stn,this.sites);}
  dest(a){const [i0,i1]=this.range(a.svc);return (LBL[a.svc]||'')+'往 '+(this.names[a.dir>0?i1:i0]||'');}
  // 某站某軌道（lane 0=往 +s 方向、1=往 -s）接下來 n 班車的預估進站秒數（以平均 50 km/h + 每站停 20 s 粗估）
  arrivals(idx,lane,n=3){const out=[],D=14,DW=20,c=this.c;
    const fold=l=>l===2&&this.stn[idx].layout!=='beitou'?0:l;   // 2號軌只在北投才算獨立月台，其他站與 A 線同一月台
    for(const a of this.agents){const [i0,i1]=this.range(a.svc);if(idx<i0||idx>i1)continue;let t=null,label=null;
      if(a.phase==='reverse'){if(idx===a.tgt&&lane===fold(a.lane))out.push({svc:a.svc,dest:this.dest({...a,dir:-a.dir}),sec:Math.max(0,40-a.wait)});continue;}
      if(a.phase==='run'||a.phase==='dwell'){
        if(fold(a.lane)!==lane||(a.dir>0?idx<a.tgt:idx>a.tgt))continue;
        const dist=a.dir*(c[idx]+a.dir*HALF-a.s);if(dist<-1)continue;
        t=idx===a.tgt&&a.phase==='dwell'?0:(a.phase==='dwell'?Math.max(0,a.dwellT-a.wait):0)+Math.max(0,dist)/D+Math.abs(idx-a.tgt)*DW;label=this.dest(a);
      }else{                                          // toPocket / pocket：折返後會在另一條軌道的終點站月台出發
        const nl=fold(a.site.outLane??(1-a.lane));if(nl!==lane)continue;const nd=-a.dir,term=a.site.idx;
        const t0=(a.phase==='toPocket'?Math.abs(a.site.c+a.site.dir*PK_STOP-a.s)/6:0)+(a.phase==='pocket'?Math.max(0,30-a.wait):30)+(PK_STOP+HALF)/7;
        if(idx===term)t=t0;else if(nd>0?idx>term:idx<term)t=t0+25+Math.abs(c[idx]-c[term])/D+(Math.abs(idx-term)-1)*DW;
        label=this.dest({...a,dir:nd});}
      if(t!==null)out.push({svc:a.svc,dest:label,sec:t});}
    return out.sort((x,y)=>x.sec-y.sec).slice(0,n);}
  leader(a){let best=null;
    for(const b of this.player?[...this.agents,this.player]:this.agents){
      if(b===a||b.dir!==a.dir||(b.lane===2?0:b.lane)!==(a.lane===2?0:a.lane)||b.phase==='pocket'||b.phase==='toPocket')continue;
      const g=a.dir*(b.s-a.s)-TRAIN_LEN;if(g>-TRAIN_LEN&&(best===null||g<best))best=g;}
    return best;}
  move(a,target,dt,lim,lead){
    const dist=a.dir*(target-a.s);let vmax=Math.min(lim,Math.sqrt(2*AB*Math.max(dist-.3-a.v*.4,0)));
    if(lead!==null)vmax=Math.min(vmax,Math.sqrt(2*AB*Math.max(lead-60,0)));
    a.v=Math.max(0,a.v+Math.max(-AB*1.2*dt,Math.min(AA*dt,vmax-a.v)));a.s+=a.dir*a.v*dt;
    if(dist<=.3||dist-a.v*dt<=.05){a.s=target;a.v=0;return true;}return false;}
  stepAgent(a,dt){
    const [i0,i1]=this.range(a.svc);
    if(a.phase==='run'||a.phase==='toPocket'){
      const run=a.phase==='run',tgt=run?this.c[a.tgt]+a.dir*HALF:a.site.c+a.site.dir*PK_STOP;
      let lim=limitFor(a.s,a.dir,this.c);if(a.site)lim=Math.min(lim,7);
      if(this.move(a,tgt,dt,lim,run?this.leader(a):null)){a.phase=run?'dwell':'pocket';a.wait=0;a.dwellT=(a.tgt===i0||a.tgt===i1)?25:20;}
      if(a.site&&a.phase==='run'&&(a.s-a.site.c)*a.site.dir<PL/2)a.site=null;   // 離開岔口，釋放折返線
      if(a.phase!=='dwell')a.door=0;
    }else if(a.phase==='dwell'){
      a.wait+=dt;a.v=0;a.door=Math.max(0,Math.min(1,a.wait/3,(a.dwellT-a.wait)/3));
      if(a.wait>=a.dwellT){const term=(a.dir>0&&a.tgt===i1)||(a.dir<0&&a.tgt===i0);
        if(term&&this.single){a.phase='reverse';a.wait=0;a.door=0;}   // 單線：換端（約 40 秒）
        else if(term){const site=this.siteOf(a.tgt,a.dir);if(!this.busy(site)){a.site=site;a.phase='toPocket';a.door=0;}}
        else{a.tgt+=a.dir;a.phase='run';a.door=0;}}
    }else if(a.phase==='reverse'){
      a.wait+=dt;a.v=0;a.door=0;
      if(a.wait>=40){this.turns[a.tgt]=(this.turns[a.tgt]||0)+1;a.dir=-a.dir;a.s=this.c[a.tgt]+a.dir*HALF;a.phase='dwell';a.wait=0;a.dwellT=20;}
    }else{                                                                  // pocket：折返線內換向
      a.wait+=dt;a.v=0;a.door=0;
      if(a.wait>=30){this.turns[a.site.idx]=(this.turns[a.site.idx]||0)+1;a.dir=-a.dir;a.lane=a.site.outLane??(1-a.lane);a.tgt=a.site.idx;a.phase='run';}}
  }
  step(dt){this.t+=dt;while(this.q.length&&this.q[0].t<=this.t){if(this.spawn(this.q[0].svc))this.q.shift();else break;}
    for(const a of this.agents)this.stepAgent(a,dt);}
}
