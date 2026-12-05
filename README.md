# 台北捷運極致擬真模擬器（Taipei Metro Simulator）— Phase 6c

執行（需網路載入 Three.js r160）：在此資料夾開終端機 `python -m http.server 8000`（或 `npx serve .`），開啟 http://localhost:8000
測試：`node test/physics.test.mjs`、`node test/ops.test.mjs`（純邏輯；渲染需在瀏覽器實測）

## 檔案（沿用既有的模組化 src/ 架構；資料已集中）
- `src/metro-data.js`：**全部車站／路線／營運資料**（來源、可信度、已確認／待查證欄位）
- `src/track/`：layout.js（尺寸、軌位、折返線，純數值）、routeBuilder.js（路線＋高程，純數值）、Track.js（鋼軌、道床、橋面、橋墩、隧道、車廠）
- `src/station/`：Station.js（站體、月台、月台門）、StationManager.js（依距離載入／釋放）
- `src/train/`：Train.js（車廂、雙開門、錐形車頭車尾、跑馬燈）、TrainPhysics.js
- `src/simulation/`：Operations.js（AI 班表、折返、進站預報）、AutoPilot.js、DoorController.js、WalkRules.js（乘客行走）
- `src/camera/CameraManager.js`、`src/ui/`（HUD、Controls、Settings、Marquee）、`src/world/`（World、Scenery）、`src/main.js`
- `test/`：純邏輯測試

## 資料可信度
已用來源確認（見 metro-data.js SOURCES）：各站站體型式（地面／高架／地下）與月台型式、北投站（4 軌、一島二側、全長 168 m、寬 40 m：捷運工程叢書）、北投–新北投約 1.2 km、淡水站平日尖峰班距約 5 分 30 秒、站間距離（維基百科表格為主，缺漏處用推估並標 low）。
**仍為模擬值**：路線線形與轉角、月台長度、渡線／道岔實際位置、大安折返方式、淡水轉折軌、北投車廠位置（實際在忠義–復興崗之間）、各站周邊建築、區間車班距。
