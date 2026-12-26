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

// 地面与建筑基底统一按卫星参考影像像素坐标描绘（core.png 裁切框 785,303），
// 再由 px2ll 换算为经纬度。建筑轮廓支持多矩形并集 + 内院洞。
const CORE_W = 67108864;
const CORE_X0 = 54239488;
const CORE_Y0 = 29454336;
const CORE_OX = 785;
const CORE_OY = 303;

const round6 = (v) => Math.round(v * 1e6) / 1e6;

function px2ll(x, y) {
  const lon = ((x + CORE_OX + CORE_X0) / CORE_W) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * (y + CORE_OY + CORE_Y0)) / CORE_W;
  const lat = (Math.atan(Math.sinh(n)) * 180) / Math.PI;
  return [round6(lon), round6(lat)];
}

/** 像素矩形 [x1,y1,x2,y2]（y 向下）转经纬度盒 [lonW, latS, lonE, latN]。 */
function pxBox(x1, y1, x2, y2) {
  const [w, n] = px2ll(x1, y1);
  const [e, s] = px2ll(x2, y2);
  return [w, s, e, n];
}

/** 像素矩形并集扣除洞，网格化后输出经纬度矩形列表，供 unionRects 合并。 */
function pxRects(outerRects, holes = []) {
  const all = [...outerRects, ...holes];
  const xs = [...new Set(all.flatMap(([x1, , x2]) => [x1, x2]))].sort((a, b) => a - b);
  const ys = [...new Set(all.flatMap(([, y1, , y2]) => [y1, y2]))].sort((a, b) => a - b);
  const boxes = [];
  for (let j = 0; j < ys.length - 1; j += 1) {
    const cy = (ys[j] + ys[j + 1]) / 2;
    let start = null;
    for (let i = 0; i < xs.length - 1; i += 1) {
      const cx = (xs[i] + xs[i + 1]) / 2;
      const inside = (r) => cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3];
      const filled = outerRects.some(inside) && !holes.some(inside);
      if (filled && start === null) start = xs[i];
      if (!filled && start !== null) {
        boxes.push([start, ys[j], xs[i], ys[j + 1]]);
        start = null;
      }
    }
    if (start !== null) boxes.push([start, ys[j], xs[xs.length - 1], ys[j + 1]]);
  }
  return boxes.map(([x1, y1, x2, y2]) => pxBox(x1, y1, x2, y2));
}

// 由连廊/共用墙连成一体的建筑群：同组无描边、高亮时联动。
const buildingGroups = {
  '1号教学楼': 'teach-1-4',
  '2号教学楼': 'teach-1-4',
  '3号教学楼': 'teach-1-4',
  '4号教学楼': 'teach-1-4',
  '1号宿舍楼': 'dorm-1-4',
  '2号宿舍楼': 'dorm-1-4',
  '3号宿舍楼': 'dorm-1-4',
  '4号宿舍楼': 'dorm-1-4',
  '5号宿舍楼': 'dorm-5-6',
  '6号宿舍楼': 'dorm-5-6',
  '7号宿舍楼': 'dorm-7-10',
  '8号宿舍楼': 'dorm-7-10',
  '9号宿舍楼': 'dorm-7-10',
  '10号宿舍楼': 'dorm-7-10',
  '11号宿舍楼': 'dorm-11-12',
  '12号宿舍楼': 'dorm-11-12',
  '13号宿舍楼': 'dorm-13-14',
  '14号宿舍楼': 'dorm-13-14',
};

// [name, category, categoryLabel, levels, height, rects, note?]
// 每个建筑由像素矩形并集 + 可选内院洞描述，自动合并为带洞 Polygon / MultiPolygon。
const buildings = [
  // 教学楼（T1–T4）
  ['1号教学楼', 'school', '教学楼', 5, 21, pxRects([[630, 474, 686, 517]]), 'T1，位于智慧广场南侧'],
  ['2号教学楼', 'school', '教学楼', 5, 21, pxRects([[572, 545, 686, 579]]), 'T2'],
  ['3号教学楼', 'school', '教学楼', 5, 21, pxRects([[571, 620, 686, 645]]), 'T3'],
  ['4号教学楼', 'school', '教学楼', 5, 21, pxRects([[670, 658, 795, 699]]), 'T4，紧邻西湖'],
  // 实训楼（6–11号）
  ['6号实训楼', 'lab', '实训楼', 5, 22, pxRects([[1281, 202, 1371, 283]], [[1306, 228, 1349, 259]]), 'T5，北门东侧'],
  ['7号实训楼', 'lab', '实训楼', 5, 22, pxRects([[1154, 192, 1264, 285]], [[1190, 216, 1247, 256]]), 'T6，北门东侧'],
  ['8号实训楼', 'lab', '实训楼', 5, 22, pxRects([[931, 202, 1074, 284]], [[973, 225, 1044, 257]]), 'T7，北门西侧'],
  ['9号实训楼', 'lab', '实训楼', 5, 22, pxRects([[788, 192, 897, 284]], [[808, 213, 853, 226], [828, 226, 853, 261]]), 'T8'],
  ['10号实训楼', 'lab', '实训楼', 5, 22, pxRects([[637, 192, 751, 285]], [[662, 219, 713, 256], [729, 219, 751, 256]]), 'T9'],
  ['11号实训楼', 'lab', '实训楼', 5, 22, pxRects([[794, 1010, 919, 1121]], [[820, 1038, 898, 1089]]), 'T10，位于西湖以南'],
  // 宿舍（V1–V14）：成对宿舍按内院中线拆分，保证两栋并集等于整圈外框扣除内院。
  ['1号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1174, 332, 1316, 368]], [[1174, 355, 1188, 368], [1204, 355, 1285, 368], [1301, 355, 1316, 368]]), 'V1，位于 3 号运动场北侧'],
  ['2号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1174, 368, 1316, 407]], [[1174, 368, 1188, 381], [1204, 368, 1285, 381], [1301, 368, 1316, 381]]), 'V2'],
  ['3号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1286, 380, 1410, 419]], [[1286, 380, 1316, 407], [1302, 407, 1383, 419], [1399, 407, 1410, 419]]), 'V3'],
  ['4号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1286, 419, 1410, 458]], [[1302, 419, 1383, 431], [1399, 419, 1410, 431]]), 'V4'],
  ['5号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1282, 502, 1413, 538]], [[1282, 525, 1292, 538], [1308, 525, 1382, 538], [1398, 525, 1413, 538]]), 'V5'],
  ['6号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1282, 538, 1413, 582]], [[1282, 538, 1292, 550], [1308, 538, 1382, 550], [1398, 538, 1413, 550]]), 'V6'],
  ['7号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1274, 623, 1408, 659]], [[1274, 646, 1289, 659], [1305, 646, 1376, 659], [1392, 646, 1408, 659]]), 'V7'],
  ['8号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1274, 659, 1408, 697]], [[1274, 659, 1289, 672], [1305, 659, 1376, 672], [1392, 659, 1408, 672], [1274, 673, 1320, 697]]), 'V8'],
  ['9号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1176, 673, 1320, 709]], [[1176, 697, 1188, 709], [1204, 697, 1282, 709], [1298, 697, 1320, 709]]), 'V9'],
  ['10号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[1176, 709, 1320, 749]], [[1176, 709, 1188, 721], [1204, 709, 1282, 721], [1298, 709, 1320, 721]]), 'V10'],
  ['11号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[434, 891, 568, 968], [567, 945, 584, 968]], [[434, 916, 449, 944], [465, 916, 531, 944], [547, 916, 568, 944]]), 'V11，位于 1 号饭堂南侧'],
  ['12号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[568, 996, 760, 1021], [620, 1021, 760, 1079]], [[622, 1021, 634, 1047], [650, 1022, 727, 1045], [743, 1022, 759, 1048]]), 'V12'],
  ['13号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[617, 1117, 758, 1218]], [[617, 1140, 628, 1195], [644, 1144, 724, 1191], [740, 1143, 758, 1191]]), 'V13'],
  ['14号宿舍楼', 'dorm', '宿舍', 6, 22, pxRects([[617, 1218, 758, 1299]], [[617, 1218, 628, 1270], [644, 1218, 724, 1268], [740, 1218, 758, 1269]]), 'V14'],
  // 公共建筑
  ['图书馆', 'venue', '图书馆', 6, 28, pxRects([[889, 754, 1092, 818], [846, 741, 889, 805]], [[926, 777, 961, 792], [1017, 777, 1049, 793]]), '校园地标，位于西湖与东湖之间'],
  ['1号饭堂', 'canteen', '饭堂', 3, 13, pxRects([[400, 782, 496, 823], [361, 812, 445, 853]]), '位于西湖西侧、11号宿舍楼北侧'],
  ['2号饭堂', 'canteen', '饭堂', 3, 14, pxRects([[957, 349, 1071, 408]]), '位于北门南侧、智慧广场东侧'],
  ['体育活动中心', 'venue', '体育场馆', 2, 16, pxRects([[1721, 571, 1778, 644], [1682, 644, 1782, 740]]), '位于运动场南侧、东门北侧'],
  ['学术交流中心', 'admin', '行政/交流', 8, 32, pxRects([[1762, 760, 1779, 801], [1733, 801, 1779, 877]]), '位于东门南侧'],
  ['高层次人才过渡房', 'other', '人才过渡房', 6, 20, pxRects([[1540, 1091, 1635, 1130]]), '位于校园东南侧'],
  ['总配电房', 'other', '配电设施', 1, 5, pxRects([[1118, 534, 1161, 567]]), '位于好心亭东侧'],
];

// 连廊与台阶：与主楼同高的连廊并入所属建筑；绿色标注的二层台阶用逐级降低的
// 阶梯状附属体表达。[targetBuildingId（1-based）, category, height, rects, kind?]
const corridors = [
  [1, 'school', 21, [pxBox(670, 474, 686, 699)]],
  [21, 'dorm', 22, [pxBox(568, 967, 584, 999)]],
  // 图书馆南侧二层台阶（绿线 973-1013 × 817-852）
  [25, 'venue', 4.5, [pxBox(973, 818, 1013, 825)], 'stairs'],
  [25, 'venue', 3.6, [pxBox(973, 825, 1013, 832)], 'stairs'],
  [25, 'venue', 2.7, [pxBox(973, 832, 1013, 839)], 'stairs'],
  [25, 'venue', 1.8, [pxBox(973, 839, 1013, 846)], 'stairs'],
  [25, 'venue', 0.9, [pxBox(973, 846, 1013, 852)], 'stairs'],
  // 2号饭堂西侧二层台阶（绿线 934-958 × 382-406）
  [27, 'canteen', 4.2, [pxBox(951, 382, 957, 406)], 'stairs'],
  [27, 'canteen', 3.2, [pxBox(945, 382, 951, 406)], 'stairs'],
  [27, 'canteen', 2.2, [pxBox(939, 382, 945, 406)], 'stairs'],
  [27, 'canteen', 1.2, [pxBox(934, 382, 939, 406)], 'stairs'],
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
  '6号实训楼': px2ll(1330, 214),
  '7号实训楼': [110.974123, 21.471002],
  '8号实训楼': px2ll(1001, 214),
  '9号实训楼': [110.972101, 21.471002],
  '10号实训楼': [110.971221, 21.470992],
  '11号实训楼': px2ll(856, 1024),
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
const groupDefs = new Map();

buildings.forEach(([name, category, categoryLabel, levels, height, rects, note], i) => {
  const label = labelPositions[name] ?? centerOfLargestRect(rects);
  const group = buildingGroups[name] ?? '';
  if (group) {
    if (!groupDefs.has(group)) {
      groupDefs.set(group, { group, category, categoryLabel, height, rects: [] });
    }
    groupDefs.get(group).rects.push(...rects);
  }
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
      group,
      seamless: Boolean(group),
    },
    geometry: unionGeometry(rects),
  });
});

corridors.forEach(([target, category, height, rects, kind = 'corridor'], i) => {
  const targetIndex = target - 1;
  const targetName = buildings[targetIndex]?.[0] ?? '';
  const group = buildingGroups[targetName] ?? '';
  if (group && groupDefs.has(group)) groupDefs.get(group).rects.push(...rects);
  features.push({
    type: 'Feature',
    id: buildings.length + i + 1,
    properties: {
      kind,
      id: `corridor-${i + 1}`,
      targetId: `building-${target}`,
      name: `${targetName}${kind === 'stairs' ? '台阶' : '连廊'}`,
      category,
      height,
      note: '',
      group,
      seamless: Boolean(group),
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

  for (const def of groupDefs.values()) {
    features.push({
      type: 'Feature',
      id: features.length + 1,
      properties: {
        kind: 'group',
        id: `group-${def.group}`,
        name: '',
        category: def.category,
        categoryLabel: def.categoryLabel,
        height: def.height,
        group: def.group,
        seamless: true,
      },
      geometry: unionGeometry(def.rects),
    });
  }

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify({ type: 'FeatureCollection', features }), 'utf8');
const stairCount = corridors.filter((c) => c[4] === 'stairs').length;
console.log(`wrote ${features.length} features (${buildings.length} buildings, ${corridors.length - stairCount} corridors, ${stairCount} stair steps, ${groupDefs.size} merged groups, ${scenes.length} scenes, ${ground.length} ground layers) -> ${OUT}`);
