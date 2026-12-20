# 实拍天空全景素材（HDR）

CC0 授权，来自 [Poly Haven](https://polyhaven.com/)：

- `day.hdr` — **Kloofendal 43d Clear (Pure Sky)**，4K `.hdr`  
  https://polyhaven.com/a/kloofendal_43d_clear_puresky
- `night.hdr` — **Qwantani Moon Noon (Pure Sky)**，2K `.hdr`  
  https://polyhaven.com/a/qwantani_moon_noon_puresky

运行时由 `index.html` 使用本地 `vendor/jsm/loaders/RGBELoader.js`（three r160）加载：

- 原图不重新压缩；日间缩放系数 `0.75`，夜间天空 `0.12`、环境 `0.04`（Poly Haven 的 HDR 按统一曝光输出，夜空原图亮度接近白天）。
- 天空由自定义天空球 shader 采样 equirect HDR，近地平线（日间 `sin` 仰角 0.10、夜间 0.18 以内）渐变混入对应雾色（日 `#9aadbe` / 夜 `#1a2238`），再走 ACES tone mapping 与 sRGB 输出。
- 环境光照与反射用 `PMREMGenerator.fromScene` 从同一 HDR 生成 `scene.environment`。
- 加载失败或未加载完成时回退到程序化天空穹顶。
