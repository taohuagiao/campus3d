import * as Cesium from 'cesium';
import { CATEGORY_COLORS } from './config.js';

const $ = (id) => document.getElementById(id);

/** Flatten loaded buildings and scenes into plain records for UI use. */
export function collectItems(buildings, scenes, corridors = []) {
  const toItem = (entity, kind) => {
    const props = entity.properties;
    return {
      kind,
      entity,
      parts: [entity],
      id: props.id?.getValue() ?? '',
      name: props.name?.getValue() ?? '',
      category: props.category?.getValue() ?? 'other',
      categoryLabel: props.categoryLabel?.getValue() ?? (kind === 'scene' ? '校园场景' : '建筑'),
      levels: Number(props.levels?.getValue()) || 0,
      height: Number(props.height?.getValue()) || 0,
      note: props.note?.getValue() ?? '',
    };
  };
  const items = [];
  const byId = new Map();
  for (const entity of buildings) {
    const id = entity.properties.id?.getValue() ?? '';
    const existing = byId.get(id);
    if (existing) {
      existing.parts.push(entity);
      continue;
    }
    const item = toItem(entity, 'building');
    byId.set(id, item);
    items.push(item);
  }
  for (const entity of scenes) items.push(toItem(entity, 'scene'));
  for (const corridor of corridors) {
    const owner = byId.get(corridor.properties.targetId?.getValue());
    if (owner) owner.parts.push(corridor);
  }
  return items;
}

export function createInfoPanel(viewer) {
  const panel = $('infoPanel');
  let selected = null;

  const highlight = (item, on) => {
    const entity = item.entity;
    if (item.kind === 'scene' && entity.point) {
      entity.point.pixelSize = on ? 16 : 11;
      entity.point.color = on
        ? Cesium.Color.fromCssColorString('#ffd166')
        : Cesium.Color.fromCssColorString(CATEGORY_COLORS.scene).withAlpha(0.95);
      return;
    }
    const parts = new Set(item.parts ?? [entity]);
    const group = entity.properties?.group?.getValue();
    if (item.kind === 'building' && group) {
      for (let i = 0; i < viewer.dataSources.length; i += 1) {
        for (const part of viewer.dataSources.get(i).entities.values) {
          if (part.polygon && part.properties?.group?.getValue() === group) parts.add(part);
        }
      }
    }
    for (const part of parts) {
      if (!part.polygon) continue;
      const kind = part.properties?.kind?.getValue();
      const isAttached = kind === 'corridor' || kind === 'stairs';
      const seamless = part.properties?.seamless?.getValue() === true;
      const base = Cesium.Color.fromCssColorString(CATEGORY_COLORS[item.category] ?? CATEGORY_COLORS.other);
      const lit = on ? base.brighten(0.35, new Cesium.Color()) : base;
      part.polygon.material = lit.withAlpha(on ? 0.97 : 0.92);
      part.polygon.outline = isAttached ? on : !seamless;
      part.polygon.outlineColor = on
        ? Cesium.Color.fromCssColorString('#ffd166')
        : Cesium.Color.WHITE.withAlpha(0.35);
      part.polygon.outlineWidth = on ? 4 : 1;
    }
  };

  function itemPosition(item) {
    const entity = item.entity;
    if (item.kind === 'scene') {
      return entity.position?.getValue(Cesium.JulianDate.now());
    }
    const ring = entity.polygon?.hierarchy?.getValue(Cesium.JulianDate.now());
    const positions = ring?.positions ?? ring;
    return positions?.[0] ?? entity.position?.getValue(Cesium.JulianDate.now());
  }

  function show(item) {
    if (selected && selected !== item) highlight(selected, false);
    selected = item;
    if (!item) {
      panel.hidden = true;
      return;
    }
    highlight(item, true);

    $('infoTag').textContent = item.categoryLabel;
    $('infoName').textContent = item.name || '未命名地点';
    $('infoType').textContent = item.categoryLabel;
    $('infoHeight').textContent = item.kind === 'building' ? `约 ${Math.round(item.height)} 米` : '—';
    $('infoLevels').textContent = item.kind === 'building' ? `约 ${item.levels} 层` : '—';
    $('infoNote').textContent = item.note || '—';

    const position = itemPosition(item);
    if (position) {
      const carto = Cesium.Cartographic.fromCartesian(position);
      const lat = Cesium.Math.toDegrees(carto.latitude);
      const lon = Cesium.Math.toDegrees(carto.longitude);
      $('infoCoord').textContent = `${lat.toFixed(5)}°N, ${lon.toFixed(5)}°E`;
    } else {
      $('infoCoord').textContent = '—';
    }
    panel.hidden = false;
    viewer.scene.requestRender();
  }

  $('infoClose').addEventListener('click', () => show(null));

  function flyTo(item) {
    show(item);
    if (item.kind === 'scene') {
      const position = itemPosition(item);
      if (position) {
        const sphere = new Cesium.BoundingSphere(position, 80);
        viewer.camera.flyToBoundingSphere(sphere, {
          duration: 1.1,
          offset: new Cesium.HeadingPitchRange(viewer.camera.heading, Cesium.Math.toRadians(-55), 520),
        });
      }
      return;
    }
    let target = item.entity;
    const group = item.entity.properties?.group?.getValue() ?? '';
    if (group) {
      for (let i = 0; i < viewer.dataSources.length; i += 1) {
        for (const entity of viewer.dataSources.get(i).entities.values) {
          if (
            entity.polygon &&
            entity.properties?.kind?.getValue() === 'group' &&
            entity.properties?.group?.getValue() === group
          ) {
            target = entity;
            break;
          }
        }
        if (target !== item.entity) break;
      }
    }
    viewer.flyTo(target, {
      duration: 1.1,
      offset: new Cesium.HeadingPitchRange(viewer.camera.heading, Cesium.Math.toRadians(-52), 420),
    });
  }

  return { show, flyTo };
}

export function createSearch(items, infoPanel) {
  const input = $('searchInput');
  const results = $('searchResults');
  let matches = [];
  let active = -1;
  let blurTimer = 0;

  const filterItems = (q) => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return items
      .filter((it) => `${it.name} ${it.categoryLabel}`.toLowerCase().includes(needle))
      .sort((a, b) => {
        // Exact/prefix name hits first, buildings before scenes on ties.
        const an = a.name.toLowerCase().startsWith(needle) ? 0 : 1;
        const bn = b.name.toLowerCase().startsWith(needle) ? 0 : 1;
        return an - bn || (a.kind === 'building' ? 0 : 1) - (b.kind === 'building' ? 0 : 1);
      })
      .slice(0, 12);
  };

  const pick = (item) => {
    results.hidden = true;
    input.value = item.name || '';
    input.blur();
    infoPanel.flyTo(item);
  };

  const render = (list) => {
    matches = list;
    active = -1;
    results.replaceChildren();
    if (!list.length) {
      results.hidden = true;
      return;
    }
    for (const item of list) {
      const li = document.createElement('li');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = item.name || '未命名地点';
      const typeSpan = document.createElement('span');
      typeSpan.className = 'type';
      typeSpan.textContent = item.categoryLabel;
      li.append(nameSpan, typeSpan);
      li.addEventListener('mousedown', (e) => {
        e.preventDefault();
        pick(item);
      });
      results.appendChild(li);
    }
    results.hidden = false;
  };

  const update = () => {
    clearTimeout(blurTimer);
    render(filterItems(input.value));
  };

  input.addEventListener('input', update);
  input.addEventListener('focus', update);

  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Escape') {
      results.hidden = true;
      input.blur();
      return;
    }
    if (results.hidden || !matches.length) {
      if (e.key === 'Enter') {
        const first = filterItems(input.value)[0];
        if (first) pick(first);
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.key === 'ArrowDown') {
        active = (active + 1) % matches.length;
      } else {
        active = active < 0 ? matches.length - 1 : (active - 1 + matches.length) % matches.length;
      }
      const optionEls = [...results.children];
      for (let idx = 0; idx < optionEls.length; idx++) {
        optionEls[idx].classList.toggle('active', idx === active);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(matches[active >= 0 ? active : 0]);
    }
  });

  input.addEventListener('blur', () => {
    // Delay so option mousedown fires first.
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      results.hidden = true;
    }, 120);
  });
}
