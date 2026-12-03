// 營運層（不依賴 Three.js）：全線車（淡水↔R01）與區間車（北投↔大安）依班表自動行駛、停靠、開關門、在折返線（袋狀軌）折返。
import {HALF,TRAIN_LEN,PL,PK_STOP,laneX,connX,limitFor} from '../track/layout.js';
const AB=.8,AA=.9;
export class Operations{
  constructor({centers,layouts,sites,names=[]}){Object.assign(this,{c:centers,n:centers.length,sites,names,t:0,id:1,agents:[],q:[],player:null,turns:{}});
    this.stn=centers.map((c,i)=>({c,layout:layouts[i]}));}
  range(svc){return svc==='short'?[6,23]:[0,this.n-1];}
  siteOf(i,d){return this.sites.find(k=>k.idx===i&&k.dir===d);}
  busy(site){return this.agents.some(a=>a.site===site);}
  schedule(l){this.q=l.slice().sort((a,b)=>a.t-b.t);}
  spawn(svc){const [i0]=this.range(svc),site=this.siteOf(i0,-1);if(this.busy(site))return false;   // 由起點折返線／機廠出車
    this.agents.push({id:this.id++,svc,dir:-1,lane:1,s:site.c+site.dir*PK_STOP,v:0,phase:'pocket',wait:30,tgt:i0,site,door:0,dwellT:20});return true;}
  latX(a,s=a.s){return a.site?connX(a.lane,s,a.site,this.stn):laneX(a.lane,s,this.stn);}
  dest(a){const i=a.svc==='short'?(a.dir>0?23:6):(a.dir>0?this.n-1:0);return (a.svc==='short'?'區間車 ':'')+'往 '+(this.names[i]||'');}
  leader(a){let best=null;
    for(const b of this.player?[...this.agents,this.player]:this.agents){
      if(b===a||b.dir!==a.dir||b.lane!==a.lane||b.phase==='pocket'||b.phase==='toPocket')continue;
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
        if(term){const site=this.siteOf(a.tgt,a.dir);if(!this.busy(site)){a.site=site;a.phase='toPocket';a.door=0;}}
        else{a.tgt+=a.dir;a.phase='run';a.door=0;}}
    }else{                                                                  // pocket：折返線內換向
      a.wait+=dt;a.v=0;a.door=0;
      if(a.wait>=30){this.turns[a.site.idx]=(this.turns[a.site.idx]||0)+1;a.dir=-a.dir;a.lane=1-a.lane;a.tgt=a.site.idx;a.phase='run';}}
  }
  step(dt){this.t+=dt;while(this.q.length&&this.q[0].t<=this.t){if(this.spawn(this.q[0].svc))this.q.shift();else break;}
    for(const a of this.agents)this.stepAgent(a,dt);}
}
