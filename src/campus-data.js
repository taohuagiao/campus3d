import * as Cesium from 'cesium';
import { CATEGORY_COLORS, GROUND_STYLES } from './config.js';

const buildingColor = (category, alpha = 0.92) =>
  Cesium.Color.fromCssColorString(CATEGORY_COLORS[category] ?? CATEGORY_COLORS.other).withAlpha(alpha);

const labelFont = '600 14px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';

/**
 * Load hand-traced campus footprints + scene markers from a single GeoJSON.
 * Buildings become extruded polygons; corridors render at their parent building's
 * height but resolve to the same UI item; scenes become labelled point markers.
 */
export async function loadCampus(viewer, url) {
  const dataSource = await Cesium.GeoJsonDataSource.load(url, { clampToGround: false });
  const buildings = [];
  const scenes = [];
  const corridors = [];
  const seenBuildings = new Set();

  for (const entity of dataSource.entities.values) {
    const props = entity.properties;
    if (!props) continue;
    const kind = props.kind?.getValue() ?? 'building';
    const name = props.name?.getValue() ?? '';
    const category = props.category?.getValue() ?? 'other';

    if (kind === 'ground' && entity.polygon) {
      const style = GROUND_STYLES[props.groundType?.getValue()] ?? GROUND_STYLES.base;
      entity.polygon.height = style.height;
      entity.polygon.material = Cesium.Color.fromCssColorString(style.color).withAlpha(style.alpha ?? 1);
      entity.polygon.outline = false;
      continue;
    }

    if (kind === 'scene' && entity.position) {
      // GeoJsonDataSource maps bare points to billboards; swap to a crisp dot.
      entity.billboard = undefined;
      entity.point = {
        pixelSize: 11,
        color: buildingColor('scene', 0.95),
        outlineColor: Cesium.Color.WHITE.withAlpha(0.9),
        outlineWidth: 2,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      };
      entity.label = makeLabel(name, '#e9fffb');
      scenes.push(entity);
      continue;
    }

    if (!entity.polygon) continue;
    const height = Number(props.height?.getValue()) || 12;
    entity.polygon.height = 0;
    entity.polygon.extrudedHeight = height;
    entity.polygon.material = buildingColor(category);

    if (kind === 'corridor' || kind === 'stairs') {
      // Same material as the parent, without an outline so it reads as one
      // continuous wing/staircase. UI highlighting re-enables outline on select.
      entity.polygon.outline = false;
      corridors.push(entity);
      continue;
    }

    const seamless = props.seamless?.getValue() === true;
    entity.polygon.outline = !seamless;
    if (!seamless) {
      entity.polygon.outlineColor = Cesium.Color.WHITE.withAlpha(0.35);
      entity.polygon.outlineWidth = 1;
    }
    // GeoJsonDataSource splits a MultiPolygon into one entity per polygon;
    // keep the first part as the labelled feature and let collectItems merge parts.
    const id = props.id?.getValue() ?? '';
    if (!seenBuildings.has(id)) {
      seenBuildings.add(id);
      // Polygon entities need an explicit position for Cesium to place the label.
      entity.position = labelPosition(entity, props, height);
      const isLandmark = ['venue', 'canteen', 'admin', 'other'].includes(category);
      entity.label = makeLabel(name, '#ffffff', isLandmark ? 4000 : 780);
    } else {
      entity.label = undefined;
    }
    buildings.push(entity);
  }

  viewer.dataSources.add(dataSource);
  return { dataSource, buildings, scenes, corridors };
}

function labelPosition(entity, props, height) {
  const lon = Number(props.labelLon?.getValue());
  const lat = Number(props.labelLat?.getValue());
  if (Number.isFinite(lon) && Number.isFinite(lat)) {
    return Cesium.Cartesian3.fromDegrees(lon, lat, height + 2);
  }
  return polygonCentroid(entity, height);
}

function polygonCentroid(entity, height) {
  const hierarchy = entity.polygon.hierarchy.getValue(Cesium.JulianDate.now());
  const positions = hierarchy.positions;
  const sum = new Cesium.Cartesian3();
  for (const p of positions) Cesium.Cartesian3.add(sum, p, sum);
  const centroid = Cesium.Cartesian3.divideByScalar(sum, positions.length, new Cesium.Cartesian3());
  const carto = Cesium.Cartographic.fromCartesian(centroid);
  carto.height = height + 2;
  return Cesium.Cartographic.toCartesian(carto);
}

function makeLabel(text, fill, maxDistance = 4000) {
  return {
    text,
    font: labelFont,
    fillColor: Cesium.Color.fromCssColorString(fill),
    outlineColor: Cesium.Color.BLACK.withAlpha(0.75),
    outlineWidth: 3,
    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
    pixelOffset: new Cesium.Cartesian2(0, -10),
    scaleByDistance: new Cesium.NearFarScalar(600, 1.15, 3200, 0.8),
    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, maxDistance),
  };
}
