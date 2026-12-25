import 'cesium/Build/Cesium/Widgets/widgets.css';
import './style.css';
import * as Cesium from 'cesium';
import { CAMPUS } from './config.js';
import { loadCampus, resolveGroupTarget } from './campus-data.js';
import { collectItems, createInfoPanel, createSearch } from './ui.js';

// 纯离线模型：不加载任何在线底图，也不依赖 Cesium ion token。
Cesium.Ion.defaultAccessToken = '';

function showFatal(message) {
  const el = document.createElement('div');
  el.className = 'attribution';
  el.style.bottom = '48px';
  el.style.color = '#ffb4b4';
  el.textContent = message;
  document.getElementById('app').appendChild(el);
}

function createViewer() {
  const viewer = new Cesium.Viewer('cesiumContainer', {
    baseLayer: false,
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    animation: false,
    timeline: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
    shadows: false,
    requestRenderMode: true,
    maximumRenderTimeChange: Infinity,
    contextOptions: { webgl: { alpha: false, antialias: true } },
  });

  // 减缓滚轮缩放速度（Cesium 默认 zoomFactor=5、inertiaZoom=0.8 偏快）。
  const controller = viewer.scene.screenSpaceCameraController;
  controller.zoomFactor = 2;
  controller.inertiaZoom = 0.5;

  viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#17261f');
  viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#0d1412');
  viewer.scene.skyBox.show = false;
  viewer.scene.skyAtmosphere.show = false;
  return viewer;
}

async function boot() {
  let viewer;
  try {
    viewer = createViewer();
  } catch (err) {
    console.error('[campus3d] failed to initialise WebGL viewer', err);
    showFatal('无法初始化 3D 视图：请使用支持 WebGL 的现代浏览器。');
    return;
  }

  viewer.camera.lookAt(
    Cesium.Cartesian3.fromDegrees(CAMPUS.focus.lon, CAMPUS.focus.lat, 0),
    new Cesium.HeadingPitchRange(0, Cesium.Math.toRadians(-52), CAMPUS.initialRange),
  );
  viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);

  // Expose for quick debugging in DevTools.
  window.campus3d = { viewer };

  try {
    const { buildings, scenes, corridors, groups, hitAreas } = await loadCampus(viewer, '/data/campus.geojson');
    const items = collectItems(buildings, scenes, corridors);
    const infoPanel = createInfoPanel(viewer);
    createSearch(items, infoPanel);

    const partSet = new Set(items.flatMap((it) => it.parts));

    const itemOf = (picked, windowPosition) => {
      const entity = picked?.id;
      if (!entity) return null;
      const group = entity.properties?.group?.getValue() ?? '';
      if (entity.properties?.kind?.getValue() === 'group' && group) {
        const cartesian = viewer.scene.pickPositionSupported
          ? viewer.scene.pickPosition(windowPosition)
          : undefined;
        const ground = cartesian ?? viewer.camera.pickEllipsoid(windowPosition, viewer.scene.globe.ellipsoid);
        if (!ground) return null;
        const carto = Cesium.Cartographic.fromCartesian(ground);
        const targetId = resolveGroupTarget(
          hitAreas,
          group,
          Cesium.Math.toDegrees(carto.longitude),
          Cesium.Math.toDegrees(carto.latitude),
        );
        return items.find((it) => it.id === targetId) ?? null;
      }
      return items.find((it) => it.parts.includes(entity)) ?? null;
    };

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction((click) => {
      const item = itemOf(viewer.scene.pick(click.position), click.position);
      infoPanel.show(item);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    handler.setInputAction((motion) => {
      const picked = viewer.scene.pick(motion.endPosition);
      const entity = picked?.id;
      const interactive = Boolean(entity) && (
        entity.properties?.kind?.getValue() === 'group' || partSet.has(entity)
      );
      viewer.scene.canvas.style.cursor = interactive ? 'pointer' : 'default';
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    viewer.scene.requestRender();
    console.info(`[campus3d] loaded ${items.length - scenes.length} buildings, ${corridors.length} attached parts, ${groups.length} merged groups, ${scenes.length} scenes`);
  } catch (err) {
    console.error('[campus3d] failed to load campus data', err);
    showFatal(`数据加载失败：${err.message}`);
  }
}

boot();
