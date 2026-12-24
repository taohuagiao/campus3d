#!/usr/bin/env node
import { GROUND_STYLES } from '../src/config.js';
// Rebuild public/data/campus.geojson from hand-traced footprints.
// Coordinates were traced on satellite reference imagery and aligned with the
// official campus guide map; see README for the georeferencing method.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'public/data/campus.geojson');

// [name, category, categoryLabel, levels, height, rects, note?]
// Each rect is [lonW, latS, lonE, latN]; rects are merged so wings and
// connecting corridors become one continuous footprint (with courtyards as holes).
const buildings = [
  // 教学楼（T1–T4）
  ['1号教学楼', 'school', '教学楼', 5, 21, [[110.970889, 21.469439, 110.971125, 21.469649], [110.970985, 21.469299, 110.971125, 21.469439]], 'T1，位于智慧广场南侧'],
  ['2号教学楼', 'school', '教学楼', 5, 21, [[110.970653, 21.469114, 110.971125, 21.469274], [110.970615, 21.469174, 110.970658, 21.469304], [110.971152, 21.469154, 110.971237, 21.469334]], 'T2'],
  ['3号教学楼', 'school', '教学楼', 5, 21, [[110.970604, 21.468750, 110.971125, 21.468895], [110.971152, 21.468780, 110.971232, 21.468960]], 'T3'],
  ['4号教学楼', 'school', '教学楼', 5, 21, [[110.971178, 21.468555, 110.971720, 21.468705]], 'T4，紧邻西湖'],
  // 实训楼（T5–T10，6–11号）
  ['6号实训楼', 'lab', '实训楼', 5, 22, [[110.974381, 21.470867, 110.974488, 21.470997], [110.974381, 21.470707, 110.974488, 21.470867], [110.974381, 21.470607, 110.974488, 21.470707], [110.974488, 21.470867, 110.974612, 21.470997], [110.974488, 21.470607, 110.974612, 21.470707], [110.974612, 21.470867, 110.974805, 21.470997], [110.974612, 21.470707, 110.974805, 21.470867], [110.974612, 21.470607, 110.974805, 21.470707], [110.975073, 21.470867, 110.975121, 21.471016], [110.974966, 21.470577, 110.975121, 21.470867]], 'T5，北门东侧'],
  ['7号实训楼', 'lab', '实训楼', 5, 22, [[110.973507, 21.470607, 110.974247, 21.471046]], 'T6，北门东侧'],
  ['8号实训楼', 'lab', '实训楼', 5, 22, [[110.972503, 21.470927, 110.972648, 21.471051], [110.972503, 21.470712, 110.972648, 21.470927], [110.972503, 21.470612, 110.972648, 21.470712], [110.972648, 21.470927, 110.973024, 21.471051], [110.972648, 21.470612, 110.973024, 21.470712], [110.973024, 21.470927, 110.973217, 21.471051], [110.973024, 21.470712, 110.973217, 21.470927], [110.973024, 21.470612, 110.973217, 21.470712]], 'T7，北门西侧'],
  ['9号实训楼', 'lab', '实训楼', 5, 22, [[110.971624, 21.470892, 110.971956, 21.471026], [110.971624, 21.470692, 110.971956, 21.470892], [110.971624, 21.470577, 110.971956, 21.470692], [110.971956, 21.470892, 110.972058, 21.471026], [110.971956, 21.470577, 110.972058, 21.470692], [110.972058, 21.470892, 110.972278, 21.471026], [110.972058, 21.470692, 110.972278, 21.470892], [110.972058, 21.470577, 110.972278, 21.470692]], 'T8'],
  ['10号实训楼', 'lab', '实训楼', 5, 22, [[110.970937, 21.470907, 110.971039, 21.471041], [110.970937, 21.470902, 110.971039, 21.470907], [110.970937, 21.470722, 110.971039, 21.470902], [110.970937, 21.470602, 110.971039, 21.470722], [110.971039, 21.470907, 110.971178, 21.471041], [110.971039, 21.470902, 110.971178, 21.470907], [110.971039, 21.470602, 110.971178, 21.470722], [110.971178, 21.470907, 110.971377, 21.471041], [110.971178, 21.470902, 110.971377, 21.470907], [110.971178, 21.470722, 110.971377, 21.470902], [110.971178, 21.470602, 110.971377, 21.470722], [110.971377, 21.470907, 110.971479, 21.471041], [110.971377, 21.470602, 110.971479, 21.470722], [110.971479, 21.470907, 110.971506, 21.471041], [110.971479, 21.470902, 110.971506, 21.470907], [110.971479, 21.470722, 110.971506, 21.470902], [110.971479, 21.470602, 110.971506, 21.470722]], 'T9'],
  ['11号实训楼', 'lab', '实训楼', 5, 22, [[110.971656, 21.466404, 110.972589, 21.466958]], 'T10，位于西湖以南'],
  // 宿舍（V1–V14）
  ['1号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.973812, 21.470223, 110.974531, 21.470368]], 'V1，位于 3 号运动场北侧'],
  ['2号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.973802, 21.469948, 110.974461, 21.470103]], 'V2'],
  ['3号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.974537, 21.469993, 110.975030, 21.470108]], 'V3'],
  ['4号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.974537, 21.469768, 110.975030, 21.469893]], 'V4'],
  ['5号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.974381, 21.469384, 110.975030, 21.469514]], 'V5'],
  ['6号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.974381, 21.469114, 110.975030, 21.469249]], 'V6'],
  ['7号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.974381, 21.468775, 110.975030, 21.468915]], 'V7'],
  ['8号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.974419, 21.468520, 110.975035, 21.468655], [110.975057, 21.468261, 110.975127, 21.468490]], 'V8'],
  ['9号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.973737, 21.468520, 110.974376, 21.468650]], 'V9'],
  ['10号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.973807, 21.468266, 110.974553, 21.468396]], 'V10'],
  ['11号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.969768, 21.467412, 110.970674, 21.467577], [110.970599, 21.467297, 110.970717, 21.467577], [110.969768, 21.467172, 110.970792, 21.467297]], 'V11，位于 1 号饭堂南侧'],
  ['12号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.970492, 21.466898, 110.971522, 21.467033], [110.971441, 21.466683, 110.971575, 21.467033], [110.970781, 21.466683, 110.971575, 21.466793], [110.970781, 21.466793, 110.970899, 21.466923]], 'V12'],
  ['13号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.970824, 21.466304, 110.970932, 21.466424], [110.970824, 21.466039, 110.970932, 21.466304], [110.970824, 21.465924, 110.970932, 21.466039], [110.970932, 21.466304, 110.971441, 21.466424], [110.970932, 21.465924, 110.971441, 21.466039], [110.971441, 21.466304, 110.971527, 21.466424], [110.971441, 21.466039, 110.971527, 21.466304], [110.971441, 21.465924, 110.971527, 21.466039]], 'V13'],
  ['14号宿舍楼', 'dorm', '宿舍', 6, 22, [[110.970824, 21.465525, 110.970953, 21.465924], [110.971441, 21.465525, 110.971575, 21.465924], [110.970824, 21.465525, 110.971575, 21.465635]], 'V14'],
  // 公共建筑
  ['图书馆', 'venue', '图书馆', 6, 28, [[110.972273, 21.468121, 110.972450, 21.468236], [110.972273, 21.468116, 110.972450, 21.468121], [110.972273, 21.468046, 110.972450, 21.468116], [110.972273, 21.467941, 110.972450, 21.468046], [110.972450, 21.468121, 110.972579, 21.468236], [110.972450, 21.468116, 110.972579, 21.468121], [110.972450, 21.467941, 110.972579, 21.468046], [110.972579, 21.468121, 110.972938, 21.468236], [110.972579, 21.468116, 110.972938, 21.468121], [110.972579, 21.468046, 110.972938, 21.468116], [110.972579, 21.467941, 110.972938, 21.468046], [110.972938, 21.468121, 110.973056, 21.468236], [110.972938, 21.467941, 110.973056, 21.468046], [110.973056, 21.468121, 110.973308, 21.468236], [110.973056, 21.468116, 110.973308, 21.468121], [110.973056, 21.468046, 110.973308, 21.468116], [110.973056, 21.467941, 110.973308, 21.468046], [110.972047, 21.467971, 110.972300, 21.468291], [110.973442, 21.467951, 110.973464, 21.468236]], '校园地标，位于西湖与东湖之间'],
  ['1号饭堂', 'canteen', '饭堂', 3, 13, [[110.969644, 21.467846, 110.970159, 21.468101], [110.969945, 21.467752, 110.970288, 21.467871], [110.970234, 21.467911, 110.970288, 21.468141]], '位于西湖西侧、11号宿舍楼北侧'],
  ['2号饭堂', 'canteen', '饭堂', 3, 14, [[110.972621, 21.470003, 110.973222, 21.470283]], '位于北门南侧、智慧广场东侧'],
  ['体育活动中心', 'venue', '体育场馆', 2, 16, [[110.976741, 21.468805, 110.977036, 21.469204], [110.976511, 21.468336, 110.977090, 21.468830]], '位于运动场南侧、东门北侧'],
  ['学术交流中心', 'admin', '行政/交流', 8, 32, [[110.976698, 21.467722, 110.977058, 21.468056]], '位于东门南侧'],
  ['高层次人才过渡房', 'other', '人才过渡房', 6, 20, [[110.975744, 21.466359, 110.976382, 21.466523]], '位于校园东南侧'],
  ['总配电房', 'other', '配电设施', 1, 5, [[110.973474, 21.469199, 110.973694, 21.469314]], '位于好心亭东侧'],
];

// 教学楼 / 宿舍组团之间的连廊：与主楼同高，并入所属建筑 HiGHLIGHT/点击目标。
// [targetBuildingId（1-based）, category, height, rects]
const corridors = [
  [1, 'school', 21, [[110.971125, 21.468700, 110.971152, 21.469649], [110.971152, 21.468700, 110.971178, 21.468725]]],
  [11, 'dorm', 22, [[110.974413, 21.470103, 110.974435, 21.470223]]],
  [12, 'dorm', 22, [[110.974461, 21.469993, 110.974537, 21.470093]]],
  [13, 'dorm', 22, [[110.974934, 21.469893, 110.974966, 21.469993]]],
  [15, 'dorm', 22, [[110.974939, 21.469249, 110.974971, 21.469384]]],
  [17, 'dorm', 22, [[110.974928, 21.468655, 110.974966, 21.468775]]],
  [19, 'dorm', 22, [[110.974290, 21.468396, 110.974419, 21.468520]]],
];

// [name, lon, lat, note?]
const scenes = [
  ['西湖', 110.971318, 21.467936, '图书馆西侧的人工湖'],
  ['东湖', 110.973614, 21.467612, '图书馆东侧的人工湖'],
  ['智慧泉', 110.971200, 21.470268, '教学楼西北侧的水景'],
  ['智慧广场', 110.971833, 21.469699, '智慧泉南侧的阶梯广场'],
  ['墨子像', 110.972772, 21.467487, '图书馆南侧中轴花园'],
  ['好心亭', 110.972761, 21.469174, '图书馆东北侧的凉亭'],
  ['校友林', 110.975550, 21.470422, '运动场西侧绿地'],
  ['运动场', 110.976398, 21.469858, '标准田径场'],
  ['运动场（东区球场）', 110.975491, 21.468635, '体育活动中心西侧篮球/排球场'],
  ['3号运动场', 110.974032, 21.469399, '1、2号宿舍楼南侧球场'],
  ['北门', 110.973378, 21.471381, '临海洋大道'],
  ['东门', 110.977380, 21.468301, '临智城大道'],
  ['公交车站', 110.977315, 21.467402, '东门南侧'],
];

const labelPositions = {
  '1号教学楼': [110.971012, 21.469544],
  '2号教学楼': [110.970889, 21.469194],
  '3号教学楼': [110.970889, 21.468825],
  '4号教学楼': [110.971447, 21.468635],
  '6号实训楼': [110.974687, 21.470807],
  '7号实训楼': [110.974123, 21.471002],
  '8号实训楼': [110.972868, 21.470992],
  '9号实训楼': [110.972101, 21.471002],
  '10号实训楼': [110.971221, 21.470992],
  '11号实训楼': [110.972133, 21.466693],
  '1号宿舍楼': [110.974134, 21.470283],
  '2号宿舍楼': [110.974129, 21.470028],
  '3号宿舍楼': [110.974783, 21.470043],
  '4号宿舍楼': [110.974783, 21.469843],
  '5号宿舍楼': [110.974703, 21.469439],
  '6号宿舍楼': [110.974703, 21.469189],
  '7号宿舍楼': [110.974703, 21.468845],
  '8号宿舍楼': [110.974783, 21.468595],
  '9号宿舍楼': [110.974070, 21.468590],
  '10号宿舍楼': [110.974177, 21.468331],
  '11号宿舍楼': [110.970266, 21.467512],
  '12号宿舍楼': [110.971034, 21.466978],
  '13号宿舍楼': [110.971189, 21.466364],
  '14号宿舍楼': [110.971189, 21.465580],
  '图书馆': [110.972675, 21.468181],
  '1号饭堂': [110.970004, 21.467986],
  '2号饭堂': [110.972943, 21.470123],
  '体育活动中心': [110.976800, 21.468585],
  '学术交流中心': [110.976875, 21.467891],
  '高层次人才过渡房': [110.976071, 21.466469],
  '总配电房': [110.973582, 21.469259],
};

const round6 = (v) => Math.round(v * 1e6) / 1e6;

/** Merge axis-aligned lon/lat rectangles into one Polygon (outer ring + holes). */
function unionRects(rects) {
  const xs = [...new Set(rects.flatMap(([w, , e]) => [w, e]))].sort((a, b) => a - b);
  const ys = [...new Set(rects.flatMap(([, s, , n]) => [s, n]))].sort((a, b) => a - b);
  const nx = xs.length - 1;
  const ny = ys.length - 1;
  const filled = Array.from({ length: nx }, () => new Array(ny).fill(false));
  for (const [w, s, e, n] of rects) {
    for (let i = 0; i < nx; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      if (cx <= w || cx >= e) continue;
      for (let j = 0; j < ny; j++) {
        const cy = (ys[j] + ys[j + 1]) / 2;
        if (cy > s && cy < n) filled[i][j] = true;
      }
    }
  }

  const edges = new Map();
  const addEdge = (x0, y0, x1, y1) => edges.set(`${x0},${y0}`, [x0, y0, x1, y1]);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      if (!filled[i][j]) continue;
      const x0 = xs[i];
      const x1 = xs[i + 1];
      const y0 = ys[j];
      const y1 = ys[j + 1];
      if (j === 0 || !filled[i][j - 1]) addEdge(x0, y0, x1, y0);
      if (i === nx - 1 || !filled[i + 1][j]) addEdge(x1, y0, x1, y1);
      if (j === ny - 1 || !filled[i][j + 1]) addEdge(x1, y1, x0, y1);
      if (i === 0 || !filled[i - 1][j]) addEdge(x0, y1, x0, y0);
    }
  }

  const loops = [];
  while (edges.size) {
    const firstKey = edges.keys().next().value;
    const first = edges.get(firstKey);
    edges.delete(firstKey);
    const loop = [[first[0], first[1]]];
    const sx = first[0];
    const sy = first[1];
    let x = first[2];
    let y = first[3];
    let guard = 0;
    while ((x !== sx || y !== sy) && guard++ < 10000) {
      loop.push([x, y]);
      const key = `${x},${y}`;
      const next = edges.get(key);
      if (!next) break;
      edges.delete(key);
      x = next[2];
      y = next[3];
    }
    if (x === sx && y === sy) loops.push(simplifyLoop(loop));
  }
  if (!loops.length) throw new Error('empty footprint');

  const area = (ring) => {
    let sum = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1] = ring[i];
      const [x2, y2] = ring[(i + 1) % ring.length];
      sum += x1 * y2 - x2 * y1;
    }
    return sum / 2;
  };
  const outers = [];
  const holes = [];
  for (const ring of loops) {
    if (ring.length < 3) continue;
    if (area(ring) > 0) outers.push(ring);
    else holes.push(ring);
  }
  if (!outers.length) throw new Error('no outer ring');
  const pointInRing = ([px, py], ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };
  const groups = outers.map((outer) => ({ outer, holes: [] }));
  for (const hole of holes) {
    const p = hole[0];
    const candidates = groups.filter((g) => pointInRing(p, g.outer));
    const owner = candidates.sort((a, b) => Math.abs(area(a.outer)) - Math.abs(area(b.outer)))[0]
      ?? groups.slice().sort((a, b) => Math.abs(area(b.outer)) - Math.abs(area(a.outer)))[0];
    owner.holes.push(hole);
  }
  const closeRing = (ring) => {
    const closed = ring.map(([x, y]) => [round6(x), round6(y)]);
    closed.push([closed[0][0], closed[0][1]]);
    return closed;
  };
  return groups.map(({ outer, holes: hs }) => [closeRing(outer), ...hs.map(closeRing)]);
}

function unionGeometry(rects) {
  const polygons = unionRects(rects);
  if (polygons.length === 1) return { type: 'Polygon', coordinates: polygons[0] };
  return { type: 'MultiPolygon', coordinates: polygons };
}

function simplifyLoop(loop) {
  const out = [];
  for (const p of loop) {
    const prev = out[out.length - 1];
    if (prev && prev[0] === p[0] && prev[1] === p[1]) continue;
    out.push(p);
  }
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

function centerOfLargestRect(rects) {
  const [w, s, e, n] = rects.reduce((best, r) =>
    (r[2] - r[0]) * (r[3] - r[1]) > (best[2] - best[0]) * (best[3] - best[1]) ? r : best,
  );
  return [round6((w + e) / 2), round6((s + n) / 2)];
}

// 地面基底按卫星参考影像的像素坐标描绘，再换算为经纬度。
// 换算基准与建筑重建一致（core.png 裁切框 785,303）。
const CORE_W = 67108864;
const CORE_X0 = 54239488;
const CORE_Y0 = 29454336;
const CORE_OX = 785;
const CORE_OY = 303;

function px2ll(x, y) {
  const lon = ((x + CORE_OX + CORE_X0) / CORE_W) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * (y + CORE_OY + CORE_Y0)) / CORE_W;
  const lat = (Math.atan(Math.sinh(n)) * 180) / Math.PI;
  return [round6(lon), round6(lat)];
}

function pxRing(points) {
  const ring = points.map(([x, y]) => px2ll(x, y));
  ring.push(ring[0]);
  return { type: 'Polygon', coordinates: [ring] };
}

function pxRect(x1, y1, x2, y2) {
  return pxRing([[x1, y1], [x2, y1], [x2, y2], [x1, y2]]);
}

function pxEllipse(cx, cy, rx, ry, n = 36) {
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    points.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pxRing(points);
}

function pxStadium(cx, cy, rx, ry) {
  const sy = ry - rx;
  const points = [];
  const arc = (ox, oy, from, to, n = 16) => {
    for (let i = 1; i <= n; i += 1) {
      const a = from + ((to - from) * i) / n;
      points.push([ox + Math.cos(a) * rx, oy + Math.sin(a) * rx]);
    }
  };
  points.push([cx + rx, cy - sy]);
  points.push([cx + rx, cy + sy]);
  arc(cx, cy + sy, 0, Math.PI);
  points.push([cx - rx, cy - sy]);
  arc(cx, cy - sy, Math.PI, Math.PI * 2);
  return pxRing(points);
}

/** 以像素中心线和宽度生成道路/步道面。 */
function pxStrip(points, width) {
  const half = width / 2;
  const left = [];
  const right = [];
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    let tx = next[0] - prev[0];
    let ty = next[1] - prev[1];
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    const nx = -ty;
    const ny = tx;
    const [x, y] = points[i];
    left.push([x + nx * half, y + ny * half]);
    right.push([x - nx * half, y - ny * half]);
  }
  return pxRing([...left, ...right.reverse()]);
}

// 精细地面基底：校园底面、道路、水面、运动场、广场与绿地。
// type 对应 src/config.js 中的 GROUND_STYLES。
const ground = [
  {
    name: '校园基底',
    type: 'base',
    geometry: pxRing([
      [600, 168], [700, 160], [900, 156], [1100, 152], [1300, 156], [1500, 160], [1585, 165],
      [1610, 182], [1800, 176], [1822, 195], [1824, 520], [1824, 748], [1838, 765],
      [1822, 880], [1800, 960], [1760, 1015], [1705, 1038], [1660, 1078], [1658, 1135],
      [1632, 1195], [1560, 1225], [1485, 1218], [1452, 1175], [1462, 1100], [1440, 1060],
      [1380, 1038], [1300, 1018], [1235, 1000], [1210, 972],
      [1150, 992], [1050, 1000], [985, 1000], [958, 1018], [965, 1115], [940, 1150],
      [780, 1150], [765, 1315], [600, 1315], [585, 1285], [582, 1120],
      [420, 1105], [302, 1080], [292, 905], [350, 878], [385, 850], [395, 815], [398, 768],
      [425, 752], [470, 742], [476, 700], [468, 640], [466, 580], [470, 520], [482, 460],
      [500, 405], [530, 360], [565, 320], [590, 270], [596, 215],
    ]),
  },

  // 道路
  {
    name: '北侧主路',
    type: 'road',
    geometry: pxStrip([
      [626, 312], [700, 312], [800, 312], [900, 312], [1000, 312], [1100, 312],
      [1200, 312], [1300, 312], [1400, 312], [1500, 312], [1565, 314],
    ], 16),
  },
  {
    name: '西环湖路',
    type: 'road',
    geometry: pxStrip([
      [626, 312], [600, 325], [575, 348], [550, 378], [528, 410], [512, 445],
      [500, 485], [494, 530], [492, 580], [492, 630], [495, 680], [503, 725],
      [515, 765], [532, 802], [555, 835], [585, 865], [620, 892], [660, 918],
      [705, 940], [755, 957], [805, 968], [855, 972], [900, 972], [940, 975],
    ], 15),
  },
  {
    name: '北门大道',
    type: 'road',
    geometry: pxStrip([[1094, 130], [1094, 200], [1094, 270], [1094, 312]], 18),
  },
  {
    name: '南侧主路',
    type: 'road',
    geometry: pxStrip([
      [385, 980], [500, 980], [600, 980], [700, 980], [800, 982], [900, 982],
      [1000, 985], [1080, 980], [1140, 968], [1180, 948],
    ], 14),
  },
  {
    name: '东门大道',
    type: 'road',
    geometry: pxStrip([
      [1840, 742], [1800, 750], [1750, 760], [1680, 766], [1600, 768], [1520, 766],
      [1440, 762], [1360, 760], [1280, 760], [1200, 760], [1140, 758],
    ], 15),
  },
  {
    name: '运动场西侧路',
    type: 'road',
    geometry: pxStrip([
      [1565, 314], [1572, 400], [1576, 480], [1578, 530], [1620, 542], [1680, 548],
    ], 12),
  },
  {
    name: '东门南路',
    type: 'road',
    geometry: pxStrip([
      [1810, 760], [1812, 820], [1812, 900], [1800, 960], [1760, 1000],
      [1700, 1025], [1600, 1028], [1540, 1030], [1510, 1060], [1508, 1120],
    ], 12),
  },
  {
    name: '南苑横路',
    type: 'road',
    geometry: pxStrip([[560, 1090], [640, 1090], [720, 1090], [790, 1090], [820, 1090]], 12),
  },
  {
    name: '11号实训楼东侧路',
    type: 'road',
    geometry: pxStrip([[965, 985], [965, 1050], [965, 1120], [965, 1160]], 12),
  },
  {
    name: '宿舍连接路',
    type: 'road',
    geometry: pxStrip([[780, 982], [780, 1090]], 10),
  },

  // 水面
  {
    name: '西湖',
    type: 'water',
    geometry: pxRing([
      [552, 690], [600, 683], [630, 688], [650, 702], [658, 730], [665, 768],
      [680, 790], [692, 806], [720, 817], [750, 835], [780, 842], [805, 833],
      [828, 828], [855, 838], [874, 860], [876, 900], [862, 935], [830, 955],
      [780, 963], [730, 956], [685, 936], [645, 906], [610, 870], [580, 835],
      [560, 800], [550, 760], [548, 720],
    ]),
  },
  {
    name: '东湖',
    type: 'water',
    geometry: pxRing([
      [1102, 845], [1128, 830], [1160, 831], [1186, 844], [1200, 868],
      [1198, 898], [1180, 925], [1150, 940], [1120, 936], [1104, 916],
      [1096, 885], [1096, 862],
    ]),
  },
  {
    name: '智慧泉',
    type: 'water',
    geometry: pxRing([
      [655, 335], [660, 318], [675, 308], [695, 306], [710, 315],
      [716, 332], [712, 348], [700, 360], [680, 362], [663, 352],
    ]),
  },

  // 运动场、球场
  { name: '田径场跑道', type: 'track', geometry: pxStadium(1704, 356, 94, 167) },
  { name: '田径场内场', type: 'field', geometry: pxStadium(1704, 356, 66, 134) },
  { name: '3号运动场', type: 'sports', geometry: pxRect(1158, 438, 1260, 650) },
  { name: '3号运动场北一球场', type: 'courtGreen', geometry: pxRect(1170, 452, 1205, 500) },
  { name: '3号运动场北二球场', type: 'courtGreen', geometry: pxRect(1215, 452, 1250, 500) },
  { name: '3号运动场中一球场', type: 'courtGreen', geometry: pxRect(1170, 514, 1205, 562) },
  { name: '3号运动场中二球场', type: 'courtGreen', geometry: pxRect(1215, 514, 1250, 562) },
  { name: '3号运动场南一球场', type: 'courtGreen', geometry: pxRect(1170, 576, 1205, 624) },
  { name: '3号运动场南二球场', type: 'courtGreen', geometry: pxRect(1215, 576, 1250, 624) },
  { name: '东区篮球场', type: 'courtBlue', geometry: pxRect(1436, 545, 1605, 600) },
  { name: '东区球场', type: 'sports', geometry: pxRect(1436, 608, 1605, 748) },
  { name: '东区球场一一', type: 'courtGreen', geometry: pxRect(1446, 620, 1478, 672) },
  { name: '东区球场一二', type: 'courtGreen', geometry: pxRect(1486, 620, 1518, 672) },
  { name: '东区球场一三', type: 'courtGreen', geometry: pxRect(1526, 620, 1558, 672) },
  { name: '东区球场一四', type: 'courtGreen', geometry: pxRect(1566, 620, 1598, 672) },
  { name: '东区球场二一', type: 'courtGreen', geometry: pxRect(1446, 682, 1478, 736) },
  { name: '东区球场二二', type: 'courtGreen', geometry: pxRect(1486, 682, 1518, 736) },
  { name: '东区球场二三', type: 'courtGreen', geometry: pxRect(1526, 682, 1558, 736) },
  { name: '东区球场二四', type: 'courtGreen', geometry: pxRect(1566, 682, 1598, 736) },
  {
    name: '西区运动场',
    type: 'sports',
    geometry: pxRing([
      [352, 902], [412, 902], [412, 950], [414, 950], [414, 1068],
      [263, 1068], [263, 1010], [313, 1010], [313, 950], [352, 950],
    ]),
  },
  { name: '西区篮球场一', type: 'courtBlue', geometry: pxRect(360, 910, 378, 942) },
  { name: '西区篮球场二', type: 'courtBlue', geometry: pxRect(386, 910, 404, 942) },
  { name: '西区篮球场三', type: 'courtBlue', geometry: pxRect(318, 968, 340, 1004) },
  { name: '西区球场一中', type: 'courtGreen', geometry: pxRect(350, 960, 378, 1010) },
  { name: '西区球场二中', type: 'courtGreen', geometry: pxRect(385, 960, 412, 1010) },
  { name: '西区球场一右', type: 'courtGreen', geometry: pxRect(269, 1018, 297, 1064) },
  { name: '西区球场二右', type: 'courtGreen', geometry: pxRect(305, 1018, 333, 1064) },
  { name: '西区球场三右', type: 'courtGreen', geometry: pxRect(340, 1018, 368, 1064) },
  { name: '西区球场四右', type: 'courtGreen', geometry: pxRect(375, 1018, 403, 1064) },

  // 广场、绿地
  {
    name: '智慧广场',
    type: 'plaza',
    geometry: pxRing([
      [610, 455], [612, 430], [620, 408], [640, 392], [668, 380], [700, 372],
      [735, 368], [770, 368], [795, 378], [810, 395], [816, 418], [812, 442],
      [800, 460], [780, 475], [755, 486], [725, 492], [695, 490], [665, 480], [635, 468],
    ]),
  },
  { name: '北门广场', type: 'plaza', geometry: pxRect(1058, 125, 1132, 180) },
  { name: '图书馆广场', type: 'plaza', geometry: pxRect(815, 815, 1090, 842) },
  { name: '中轴花园', type: 'green', geometry: pxRect(875, 848, 1085, 962) },
  { name: '中轴步道', type: 'path', geometry: pxStrip([[983, 842], [983, 985]], 14) },
  { name: '中轴横步道', type: 'path', geometry: pxStrip([[875, 905], [1085, 905]], 12) },
  { name: '校友林', type: 'green', geometry: pxEllipse(1500, 320, 65, 55) },
];

const features = [];

buildings.forEach(([name, category, categoryLabel, levels, height, rects, note], i) => {
  const label = labelPositions[name] ?? centerOfLargestRect(rects);
  features.push({
    type: 'Feature',
    id: i + 1,
    properties: {
      kind: 'building',
      id: `building-${i + 1}`,
      name,
      category,
      categoryLabel,
      levels,
      height,
      labelLon: label[0],
      labelLat: label[1],
      note: note ?? '',
    },
    geometry: unionGeometry(rects),
  });
});

corridors.forEach(([target, category, height, rects], i) => {
  const targetIndex = target - 1;
  const targetName = buildings[targetIndex]?.[0] ?? '';
  features.push({
    type: 'Feature',
    id: buildings.length + i + 1,
    properties: {
      kind: 'corridor',
      id: `corridor-${i + 1}`,
      targetId: `building-${target}`,
      name: `${targetName}连廊`,
      category,
      height,
      note: '',
    },
    geometry: unionGeometry(rects),
  });
});

scenes.forEach(([name, lon, lat, note], i) => {
  features.push({
    type: 'Feature',
    id: buildings.length + corridors.length + i + 1,
    properties: {
      kind: 'scene',
      id: `scene-${i + 1}`,
      name,
      category: 'scene',
      categoryLabel: '校园场景',
      note: note ?? '',
    },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  });
});

ground.forEach((g, i) => {
  if (!(g.type in GROUND_STYLES)) throw new Error(`unknown ground type: ${g.type}`);
  features.push({
    type: 'Feature',
    id: buildings.length + corridors.length + scenes.length + i + 1,
    properties: {
      kind: 'ground',
      id: `ground-${i + 1}`,
      name: g.name,
      groundType: g.type,
    },
    geometry: g.geometry,
  });
});

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify({ type: 'FeatureCollection', features }), 'utf8');
console.log(`wrote ${features.length} features (${buildings.length} buildings, ${corridors.length} corridors, ${scenes.length} scenes, ${ground.length} ground layers) -> ${OUT}`);
