# campus3d

茂名职业技术学院南校区 3D 校园导览（Vite + CesiumJS）。

## 功能

- 纯离线 3D 校园地表基底：校园范围底面、道路、西湖/东湖、田径场与球场、广场、绿地，不加载在线底图
- 按校园导览图与卫星影像重建的 3D 建筑拉伸（教学楼、实训楼、宿舍、图书馆、饭堂、体育场馆等），按类别着色、估算层数与高度
- 主要校园场景标注（西湖、东湖、智慧泉、智慧广场、墨子像、好心亭、运动场、北门、东门、公交车站等）
- 点击建筑或场景查看信息面板（名称、类别、估算高度/楼层、坐标、备注）
- 搜索建筑与场景并飞入定位（支持方向键与回车）
- 不依赖 Cesium ion token 与外部瓦片，断网也能完整显示

## 运行

```bash
npm install
npm run dev       # http://127.0.0.1:5173
npm run build     # 产物在 dist/
npm run preview   # 预览构建产物 http://127.0.0.1:4173
```

`dev` / `build` 会先把 Cesium 静态资源（Workers/ThirdParty/Assets/Widgets）复制到
`public/cesium/`，通过 `window.CESIUM_BASE_URL` 加载。

## 数据

- `scripts/build-data.mjs`：建筑轮廓、场景点位与精细地面基底源数据（按卫星参考影像像素坐标手工描出，自动合并为带内院/多体块的 Polygon 或 MultiPolygon，含教学楼/宿舍组团连廊与道路、水面、运动场、球场、广场、绿地）
- `public/data/campus.geojson`：生成的 31 栋建筑（Polygon/MultiPolygon）+ 7 段连廊（Polygon，与主楼同高并归属对应建筑）+ 13 个场景点位（Point）+ 50 个地面基底图元（Polygon），共 101 个 features

重新生成数据：

```bash
npm run data
```

坐标来源：用用户提供的校园导览图截图与 Esri World Imagery（Z=18）做归一化互相关配准，
得到截图到卫星图的缩放与平移关系，再结合导览图图例逐一辨认建筑位置，在卫星图上读取经纬度。
校区实际范围约 `lon 110.9682–110.9778`、`lat 21.4651–21.4719`；导览图上规划的 V15–V17
宿舍在当前卫星影像中尚未建成，故未收录。高度与楼层为按用途的估算值，可在
`scripts/build-data.mjs` 中调整。

## 配置

- `src/config.js`：校区中心、镜头初始距离、建筑类别配色与地面基底配色（`GROUND_STYLES`）

## 注意

- 当前为精细描摹的离线地面基底（校园范围、道路、水系、田径场、球场、广场与绿地），不加载任何在线底图；建筑、场景与地面数据都在 `public/data/campus.geojson`，可完全离线运行。

## 数据说明

建筑、场景与地面基底为按校园导览图及卫星参考影像人工重建，非官方测绘数据。
