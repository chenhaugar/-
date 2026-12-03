// 純數值（不依賴 Three.js）：車輛尺寸、月台、橫向軌位、折返線（袋狀軌／折返器）、限速區。
export const CAR_L=24,GAP=.6,N_CARS=6,BOGIE=8.3,TRAIN_LEN=N_CARS*CAR_L+(N_CARS-1)*GAP,HALF=TRAIN_LEN/2; // 列車全長 148 m
export const DOORS=[-9,-3,3,9],DOOR_W=1.4,GATE_W=1.8;
export const PL=215,BASE_X=2,ISLAND_X=6.25;                       // 月台長 190 m；雙線中心距 ±2 m；島式月台站軌道外擴至 ±6.25 m
export const PK_START=PL/2+10,PK_BLEND=90,PK_STOP=PK_START+PK_BLEND+TRAIN_LEN+15; // 折返線：月台端外 10 m 起岔、90 m 內併入中央折返軌、列車尾部需完全離開岔口
export const SITE_DEFS=[[0,-1],[6,-1],[23,1],[27,1]];             // 折返點：[車站序號, 折返線所在方向]：淡水、北投、大安、R01
const sm=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
export const sitesFor=centers=>SITE_DEFS.map(([idx,dir])=>({idx,dir,c:centers[idx]}));
export function gateZ(){const z=[];for(let k=0;k<N_CARS;k++){const zc=HALF-(k*(CAR_L+GAP)+CAR_L/2);for(const d of DOORS)z.push(zc+d);}return z.sort((a,b)=>a-b);}
// 軌道中心橫向位置 x（+X = 沿 +s 方向的左側）。lane 0 = A 線（往 +s、靠右行駛 x<0），lane 1 = B 線（往 -s，x>0）
export function laneX(lane,s,stn){let w=BASE_X;
  for(const st of stn)if(st.layout==='island'){const d=Math.abs(s-st.c);if(d<215)w=Math.max(w,BASE_X+(ISLAND_X-BASE_X)*(1-sm((d-95)/120)));}
  return lane===0?-w:w;}
export function connX(lane,s,site,stn){const e=(s-site.c)*site.dir;return laneX(lane,s,stn)*(1-sm((e-PK_START)/PK_BLEND));}
export function limitFor(s,dir,centers){for(const c of centers){const a=dir>0?c-450:c-150,b=dir>0?c+150:c+450;if(s>=a&&s<=b)return 45/3.6;}return 80/3.6;}
export function zonesU(cu){const z=[[0,80/3.6]];for(const c of cu){z.push([c-450,45/3.6],[c+150,80/3.6]);}return z;}
// 軌道高程（相對高架軌面 y=0；地面 GROUND_Y=-8）：高架 0、平面（地面層）-7.1、地下 -22
export const LEVEL={elevated:0,ground:-7.1,underground:-22};
