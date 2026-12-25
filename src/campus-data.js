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
  const groups = [];
  const hitAreas = [];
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
    const group = props.group?.getValue() ?? '';

    if (kind === 'group') {
      // Merged union footprint for a corridor-connected building group: one
      // watertight extruded surface, so there are no internal seams.
      entity.polygon.outline = false;
      groups.push(entity);
      continue;
    }

    if (kind === 'corridor' || kind === 'stairs') {
      // Same material as the parent, without an outline so it reads as one
      // continuous wing/staircase. UI highlighting re-enables outline on select.
      entity.polygon.outline = false;
      if (group) {
        hitAreas.push({ group, targetId: props.targetId?.getValue() ?? '', area: captureArea(entity) });
        entity.polygon = undefined;
      }
      corridors.push(entity);
      continue;
    }

    const seamless = Boolean(group) || props.seamless?.getValue() === true;
    if (group) {
      hitAreas.push({ group, targetId: props.id?.getValue() ?? '', area: captureArea(entity) });
    } else {
      entity.polygon.outline = !seamless;
      if (!seamless) {
        entity.polygon.outlineColor = Cesium.Color.WHITE.withAlpha(0.35);
        entity.polygon.outlineWidth = 1;
      }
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
    // Group members are drawn by the merged group footprint; keep only the
    // metadata/label entity for search, info panel and label rendering.
    if (group) entity.polygon = undefined;
    buildings.push(entity);
  }

  viewer.dataSources.add(dataSource);
  return { dataSource, buildings, scenes, corridors, groups, hitAreas };
}

function captureArea(entity) {
  const hierarchy = entity.polygon.hierarchy.getValue(Cesium.JulianDate.now());
  const rings = [hierarchy, ...(hierarchy.holes ?? [])];
  return rings.map((ring) => ring.positions.map((position) => {
    const carto = Cesium.Cartographic.fromCartesian(position);
    return [Cesium.Math.toDegrees(carto.longitude), Cesium.Math.toDegrees(carto.latitude)];
  }));
}

const pointInRing = (ring, lon, lat) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
};

/** Resolve a click on a merged group polygon to the original building/corridor id. */
export function resolveGroupTarget(hitAreas, group, lon, lat) {
  for (const entry of hitAreas) {
    if (entry.group !== group) continue;
    if (!pointInRing(entry.area[0], lon, lat)) continue;
    let inHole = false;
    for (let i = 1; i < entry.area.length; i += 1) {
      if (pointInRing(entry.area[i], lon, lat)) {
        inHole = true;
        break;
      }
    }
    if (!inHole) return entry.targetId;
  }
  return '';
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
