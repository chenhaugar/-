import {Station} from './Station.js';
import {HALF} from '../track/layout.js';
const LOAD=1800;  // 場景分區載入：只建立列車前後 1.8 km 內的車站，其餘釋放記憶體
export class StationManager{
  constructor(world,track,route){
    this.world=world;this.track=track;this.views={};
    this.items=track.centers.map((c,i)=>({...route[i],idx:i,c,layout:route[i].layout||'side',type:route[i].type||'elevated',obj:null,pOpen:[0,0],o:[0,0],doorSide:route[i].layout==='island'?1:-1}));
  }
  // 玩家方向視角：u = 沿行進方向的距離；dir=-1 時車站順序反轉。每站附 sStop（車頭停車點）、setOpen（玩家車門→月台門同步）。
  view(dir){const L=this.track.length,lane=dir>0?0:1;
    return this.views[dir]??=(dir>0?this.items:[...this.items].reverse()).map(it=>({code:it.code,name:it.name,idx:it.idx,ref:it,doorSide:it.doorSide,
      sStop:(dir>0?it.c:L-it.c)+HALF,setOpen(o){it.pOpen[lane]=o;}}));}
  update(s,s2=s){   // 玩家列車與觀看者（鏡頭）任一方附近都要保留
    for(const it of this.items){const near=Math.abs(it.c-s)<LOAD||Math.abs(it.c-s2)<LOAD;
      if(near&&!it.obj){it.obj=new Station(this.track,it);this.world.scene.add(it.obj.group);it.obj.setOpen(0,it.o[0]);it.obj.setOpen(1,it.o[1]);}
      else if(!near&&it.obj){this.world.scene.remove(it.obj.group);dispose(it.obj.group);it.obj.dispose();it.obj=null;}}
  }
  apply(){for(const it of this.items)if(it.obj){it.obj.setOpen(0,it.o[0]);it.obj.setOpen(1,it.o[1]);}}
  tick(dt){for(const it of this.items)if(it.obj)it.obj.board.tick(dt);}
}
function dispose(g){g.traverse(o=>{if(o.geometry)o.geometry.dispose();const m=o.material;
  if(m&&!m.userData.shared){if(m.map)m.map.dispose();m.dispose();}if(o.isInstancedMesh)o.dispose();});}
