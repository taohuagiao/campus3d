# 实拍天空全景素材

两张 2:1 等距圆柱（equirectangular）全景图，来自 Poly Haven（CC0 公有领域）：

- `day.jpg` — **Kloofendal 43d Clear (Pure Sky)**
  https://polyhaven.com/a/kloofendal_43d_clear_puresky
- `night.jpg` — **Qwantani Moon Noon (Pure Sky)**
  https://polyhaven.com/a/qwantani_moon_noon_puresky

处理方式：由 Poly Haven 官方 tonemapped JPG（8192×4096）缩到 4096×2048。
`night.jpg` 因官方 JPG 已做过提亮，额外压暗（sRGB 电平 60–235、gamma 1.75）并把地平线以下及地平线附近 14° 渐变混入夜雾色 `#1a2238`，与场景夜雾衔接。

运行时由 `index.html` 用 `TextureLoader` 加载为 `scene.background`（equirect），并用 `PMREMGenerator.fromEquirectangular` 生成 `scene.environment`；加载失败或未加载完成时回退到程序化天空穹顶。
