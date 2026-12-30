import * as THREE from 'three';

// Набор для сборки города: фасады с нормальной сеткой окон, дороги с тротуарами, деревья.
// Вся геометрия копится в GeoSink и уходит в GPU несколькими большими мешами.

export class GeoSink {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.col = [];
  }

  vert(p, n, u, v, c) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]);
  }

  // a, b — низ; c, d — верх (против часовой стрелки снаружи)
  quad(a, b, c, d, n, u0, v0, u1, v1, colLow, colHigh = colLow) {
    this.vert(a, n, u0, v0, colLow);
    this.vert(b, n, u1, v0, colLow);
    this.vert(c, n, u1, v1, colHigh);
    this.vert(a, n, u0, v0, colLow);
    this.vert(c, n, u1, v1, colHigh);
    this.vert(d, n, u0, v1, colHigh);
  }

  get empty() {
    return this.pos.length === 0;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

// ===== ЗДАНИЯ =====
const BAY = 2.5; // ширина оконной секции
const FLOOR = 1.95; // высота этажа
const SHOP_H = 2.5; // высота первого этажа с витринами
export const PARAPET = 0.42;

// poly: [[x, z], ...] в игровых метрах
export function addBuilding(poly, h, tint, seed, sinks, noShop = false) {
  const pts = poly.slice();
  const last = pts.length - 1;
  if (Math.hypot(pts[0][0] - pts[last][0], pts[0][1] - pts[last][1]) < 0.01) pts.pop();
  if (pts.length < 3) return;

  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (area > 0) pts.reverse();

  const wallStartY = noShop ? 0 : SHOP_H;
  const floors = Math.max(1, Math.round((h - wallStartY) / FLOOR));
  const uOff = seed % 8;
  const vOff = (seed * 3) % 4;
  // Запечённое затенение: у земли стены темнее, под карнизом чуть светлее
  const low = tint.map((c) => c * 0.8);
  const shopLow = [0.62, 0.62, 0.66];
  const white = [1, 1, 1];

  for (let i = 0; i < pts.length; i++) {
    const [x1, z1] = pts[i];
    const [x2, z2] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (len < 0.05) continue;
    const n = [-(z2 - z1) / len, 0, (x2 - x1) / len];
    const bays = Math.max(1, Math.round(len / BAY));
    // Узкие выступы не растягивают окно на всю стену, а берут её глухой край
    const uSpan = len < BAY * 0.55 ? 0.018 : bays / 8;
    const u0 = uOff / 8;

    if (!noShop) {
      sinks.shop.quad(
        [x1, 0, z1], [x2, 0, z2], [x2, SHOP_H, z2], [x1, SHOP_H, z1],
        n, u0, 0, u0 + uSpan, 1, shopLow, white
      );
    }
    sinks.wall.quad(
      [x1, wallStartY, z1], [x2, wallStartY, z2], [x2, h, z2], [x1, h, z1],
      n, u0, vOff / 4, u0 + uSpan, vOff / 4 + floors / 4, low, tint
    );
    // Снежная шапка на парапете
    sinks.roof.quad(
      [x1, h, z1], [x2, h, z2], [x2, h + PARAPET, z2], [x1, h + PARAPET, z1],
      n, 0, 0, 1, 1, [0.74, 0.8, 0.88], white
    );
  }

  const contour = pts.map(([x, z]) => new THREE.Vector2(x, -z));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
    for (const k of [a, b, c]) {
      sinks.roof.vert([pts[k][0], h + PARAPET, pts[k][1]], [0, 1, 0], pts[k][0] / 20, pts[k][1] / 20, white);
    }
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function repeatTex(c, srgb) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Цвет стен близок к белому: оттенок каждому дому даёт цвет вершин
const FACADES = {
  marble: { wall: '#f4f0e8', seam: '#ddd6c8', frame: '#cfc7b8', glass: ['#4d6a86', '#26384c'], w: 0.42, h: 0.7 },
  panel: { wall: '#eceff1', seam: '#b9c0c6', frame: '#ffffff', glass: ['#57738e', '#2a3b4d'], w: 0.52, h: 0.54 },
  brick: { wall: '#efe4da', seam: '#d8c6b6', frame: '#ffffff', glass: ['#506b84', '#273748'], w: 0.44, h: 0.58 },
  stucco: { wall: '#f7ecda', seam: '#ffffff', frame: '#ffffff', glass: ['#546f88', '#2a3a4a'], w: 0.4, h: 0.62 },
  glass: { wall: '#b9cbd8', seam: '#8fa5b5', frame: '#dbe7ee', glass: ['#7fa8c9', '#3d688c'], w: 0.92, h: 0.86 },
};

export function createFacadeMaterial(style) {
  const f = FACADES[style];
  const C = 128;
  const [dc, d] = canvas(8 * C, 4 * C);
  const [ec, e] = canvas(8 * C, 4 * C);
  const [rc, r] = canvas(8 * C, 4 * C);

  d.fillStyle = f.wall;
  d.fillRect(0, 0, dc.width, dc.height);
  e.fillStyle = '#000';
  e.fillRect(0, 0, ec.width, ec.height);
  r.fillStyle = '#e6e6e6';
  r.fillRect(0, 0, rc.width, rc.height);

  if (style === 'brick') {
    for (let y = 0; y < dc.height; y += 8) {
      for (let x = (y / 8) % 2 ? -8 : 0; x < dc.width; x += 16) {
        d.fillStyle = `rgba(150, 90, 60, ${0.05 + Math.random() * 0.13})`;
        d.fillRect(x, y, 15, 7);
      }
    }
  } else {
    for (let i = 0; i < 2600; i++) {
      d.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(70,60,50,0.045)';
      d.fillRect(Math.random() * dc.width, Math.random() * dc.height, 2 + Math.random() * 5, 2 + Math.random() * 12);
    }
  }

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * C;
      const y = row * C;
      const ww = f.w * C;
      const wh = f.h * C;
      const wx = x + (C - ww) / 2;
      const wy = y + (C - wh) / 2 - (style === 'glass' ? 0 : 5);

      d.fillStyle = f.seam;
      if (style === 'panel') {
        d.fillRect(x, y, C, 3);
        d.fillRect(x, y, 3, C);
      } else if (style === 'stucco') {
        d.fillRect(x, y, C, 8);
        d.fillStyle = 'rgba(80,60,40,0.18)';
        d.fillRect(x, y + 8, C, 4);
      } else if (style === 'marble') {
        d.fillRect(x, y, 14, C); // пилястры
        d.fillStyle = 'rgba(70,60,50,0.16)';
        d.fillRect(x + 14, y, 4, C);
      }

      // Тень откоса, затем рама и стекло с отражением неба
      d.fillStyle = 'rgba(40, 45, 55, 0.35)';
      d.fillRect(wx - 5, wy - 6, ww + 10, wh + 10);
      d.fillStyle = f.frame;
      d.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const g = d.createLinearGradient(wx, wy, wx + ww * 0.4, wy + wh);
      g.addColorStop(0, f.glass[0]);
      g.addColorStop(1, f.glass[1]);
      d.fillStyle = g;
      d.fillRect(wx, wy, ww, wh);
      r.fillStyle = '#262626';
      r.fillRect(wx, wy, ww, wh);

      if (style !== 'glass') {
        if (Math.random() < 0.55) {
          // Шторы
          d.fillStyle = `rgba(255, 246, 228, ${0.18 + Math.random() * 0.3})`;
          const cw = ww * (0.16 + Math.random() * 0.16);
          d.fillRect(wx, wy, cw, wh);
          d.fillRect(wx + ww - cw, wy, cw, wh);
        }
        d.fillStyle = f.frame;
        d.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
        if (style !== 'panel') d.fillRect(wx, wy + wh * 0.3, ww, 3);
        // Снег на отливе
        d.fillStyle = '#ffffff';
        d.fillRect(wx - 6, wy + wh + 2, ww + 12, 6);
        d.fillStyle = 'rgba(40, 50, 70, 0.22)';
        d.fillRect(wx - 6, wy + wh + 8, ww + 12, 4);
      }

      if (style === 'panel' && col % 4 === 1) {
        // Балкон
        const by = wy + wh * 0.48;
        d.fillStyle = ['#d8dee3', '#e3d7c4', '#c9d9de', '#dfe3e6'][row];
        d.fillRect(wx - 12, by, ww + 24, wh * 0.62);
        d.fillStyle = 'rgba(60,70,80,0.16)';
        for (let k = 0; k < 9; k++) d.fillRect(wx - 10 + k * ((ww + 20) / 9), by + 6, 2, wh * 0.56);
        d.fillStyle = '#ffffff';
        d.fillRect(wx - 14, by - 4, ww + 28, 8);
        r.fillStyle = '#e6e6e6';
        r.fillRect(wx - 12, by, ww + 24, wh * 0.62);
      }

      const lit = Math.random();
      if (lit < (style === 'glass' ? 0.4 : 0.5)) {
        const warm = ['#ffd58a', '#ffc46b', '#ffe3ae', '#bfe0ff'][Math.floor(Math.random() * 3.35)];
        const bottom = style === 'panel' && col % 4 === 1 ? wh * 0.44 : wh;
        const eg = e.createLinearGradient(0, wy, 0, wy + bottom);
        eg.addColorStop(0, warm);
        eg.addColorStop(1, '#7a4d1e');
        e.fillStyle = eg;
        e.fillRect(wx + 2, wy + 2, ww - 4, bottom - 4);
        e.fillStyle = '#000';
        if (style !== 'glass') e.fillRect(wx + ww * 0.5 - 2, wy, 4, wh);
      }
    }
  }

  return new THREE.MeshStandardMaterial({
    map: repeatTex(dc, true),
    emissiveMap: repeatTex(ec, true),
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughnessMap: repeatTex(rc, false),
    roughness: 1,
    metalness: style === 'glass' ? 0.35 : 0,
    envMapIntensity: 1.25,
    vertexColors: true,
  });
}

// Первый этаж: витрины, маркизы и вывески бишкекских магазинов
export function createShopMaterial() {
  const C = 256;
  const [dc, d] = canvas(8 * C, C);
  const [ec, e] = canvas(8 * C, C);
  const shops = [
    ['ДҮКӨН', '#d9622b'], ['КОФЕ', '#5b4636'], ['НАН', '#c98a1b'], ['ДАРЫКАНА', '#2f8f5b'],
    ['САМСА', '#b83b2e'], ['КИТЕП', '#2d5f8b'], ['ГҮЛДӨР', '#b0487a'], ['АШКАНА', '#3f7f86'],
  ];
  e.fillStyle = '#000';
  e.fillRect(0, 0, ec.width, C);

  shops.forEach(([name, color], i) => {
    const x = i * C;
    d.fillStyle = '#c9c4bb';
    d.fillRect(x, 0, C, C);
    d.fillStyle = '#8f8a83';
    d.fillRect(x, C - 34, C, 34);
    d.fillStyle = 'rgba(0,0,0,0.12)';
    d.fillRect(x, 0, 5, C);

    // Витрина
    const g = d.createLinearGradient(x, 80, x + 90, C - 34);
    g.addColorStop(0, '#86a2b8');
    g.addColorStop(1, '#33475a');
    d.fillStyle = '#3a3f45';
    d.fillRect(x + 20, 84, C - 40, C - 112);
    d.fillStyle = g;
    d.fillRect(x + 26, 90, 122, C - 126);
    d.fillRect(x + 158, 90, C - 184, C - 122);
    d.fillStyle = 'rgba(255, 220, 160, 0.4)';
    d.fillRect(x + 30, 158, 112, 56);
    e.fillStyle = '#ffce85';
    e.fillRect(x + 26, 90, 122, C - 126);
    e.fillStyle = '#e8a552';
    e.fillRect(x + 158, 90, C - 184, C - 122);

    // Вывеска
    d.fillStyle = color;
    d.fillRect(x + 14, 14, C - 28, 40);
    d.fillStyle = '#ffffff';
    d.font = '700 27px "IBM Plex Sans", Arial, sans-serif';
    d.textAlign = 'center';
    d.textBaseline = 'middle';
    d.fillText(name, x + C / 2, 35, C - 50);
    e.fillStyle = '#fff1d6';
    e.font = d.font;
    e.textAlign = 'center';
    e.textBaseline = 'middle';
    e.fillText(name, x + C / 2, 35, C - 50);

    // Полосатая маркиза с тенью под ней
    const stripes = 10;
    const sw = (C - 28) / stripes;
    for (let k = 0; k < stripes; k++) {
      d.fillStyle = k % 2 ? '#f7f3ea' : color;
      d.fillRect(x + 14 + k * sw, 58, sw + 0.5, 24);
      e.fillStyle = '#000';
      e.fillRect(x + 14 + k * sw, 58, sw + 0.5, 26);
      d.beginPath();
      d.arc(x + 14 + (k + 0.5) * sw, 82, sw / 2, 0, Math.PI);
      d.fill();
    }
    d.fillStyle = 'rgba(15, 20, 30, 0.35)';
    d.fillRect(x + 20, 94, C - 40, 12);
    d.fillStyle = '#ffffff';
    d.fillRect(x + 12, 53, C - 24, 6);
  });

  return new THREE.MeshStandardMaterial({
    map: repeatTex(dc, true),
    emissiveMap: repeatTex(ec, true),
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.55,
    vertexColors: true,
  });
}

// ===== ДОРОГИ =====
// Непрерывная лента со стыками под углом: разметка идёт вдоль улицы, без разрывов
export function addRibbon(sink, points, width, y, uvLen, color = [1, 1, 1]) {
  const pts = points.filter(
    (p, i) => i === 0 || Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.15
  );
  if (pts.length < 2) return;
  const half = width / 2;
  const edge = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const inX = p[0] - a[0], inZ = p[1] - a[1];
    const outX = b[0] - p[0], outZ = b[1] - p[1];
    const l1 = Math.hypot(inX, inZ) || 1;
    const l2 = Math.hypot(outX, outZ) || 1;
    let tx = inX / l1 + outX / l2;
    let tz = inZ / l1 + outZ / l2;
    const tl = Math.hypot(tx, tz);
    if (tl < 0.05) {
      tx = outX / l2;
      tz = outZ / l2;
    } else {
      tx /= tl;
      tz /= tl;
    }
    const ref = i === 0 ? [outX / l2, outZ / l2] : [inX / l1, inZ / l1];
    const miter = Math.min(1.6, 1 / Math.max(0.4, tx * ref[0] + tz * ref[1]));
    const ox = -tz * half * miter;
    const oz = tx * half * miter;
    return { l: [p[0] - ox, y, p[1] - oz], r: [p[0] + ox, y, p[1] + oz] };
  });
  const up = [0, 1, 0];
  let dist = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const next = dist + Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const v0 = dist / uvLen;
    const v1 = next / uvLen;
    const A = edge[i];
    const B = edge[i + 1];
    sink.vert(A.l, up, 0, v0, color);
    sink.vert(A.r, up, 1, v0, color);
    sink.vert(B.r, up, 1, v1, color);
    sink.vert(A.l, up, 0, v0, color);
    sink.vert(B.r, up, 1, v1, color);
    sink.vert(B.l, up, 0, v1, color);
    dist = next;
  }
}

export function createRoadMaterial(lanes, offset) {
  const W = 512;
  const [dc, d] = canvas(W, W);
  const [rc, r] = canvas(W, W);
  d.fillStyle = '#4a4e55';
  d.fillRect(0, 0, W, W);
  r.fillStyle = '#d0d0d0';
  r.fillRect(0, 0, W, W);
  for (let i = 0; i < 9000; i++) {
    const v = Math.random() > 0.5 ? 255 : 0;
    d.fillStyle = `rgba(${v},${v},${v},0.05)`;
    d.fillRect(Math.random() * W, Math.random() * W, 2, 2);
  }
  // Накатанные мокрые колеи: темнее и глаже
  const laneW = W / lanes;
  for (let l = 0; l < lanes; l++) {
    for (const t of [0.3, 0.7]) {
      const cx = (l + t) * laneW;
      const half = laneW * 0.13;
      const g = d.createLinearGradient(cx - half, 0, cx + half, 0);
      g.addColorStop(0, 'rgba(24,28,34,0)');
      g.addColorStop(0.5, 'rgba(24,28,34,0.5)');
      g.addColorStop(1, 'rgba(24,28,34,0)');
      d.fillStyle = g;
      d.fillRect(cx - half, 0, half * 2, W);
      const rg = r.createLinearGradient(cx - half, 0, cx + half, 0);
      rg.addColorStop(0, 'rgba(70,70,70,0)');
      rg.addColorStop(0.5, 'rgba(70,70,70,0.85)');
      rg.addColorStop(1, 'rgba(70,70,70,0)');
      r.fillStyle = rg;
      r.fillRect(cx - half, 0, half * 2, W);
    }
  }
  // Снежная каша у бордюров
  for (const [x0, x1] of [[0, W * 0.09], [W, W * 0.91]]) {
    const g = d.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, 'rgba(226,234,242,0.95)');
    g.addColorStop(0.45, 'rgba(200,210,220,0.5)');
    g.addColorStop(1, 'rgba(200,210,220,0)');
    d.fillStyle = g;
    d.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), W);
  }
  d.fillStyle = '#f1efe6';
  for (let l = 1; l < lanes; l++) {
    const x = l * laneW;
    if (lanes === 4 && l === 2) {
      d.fillRect(x - 8, 0, 5, W);
      d.fillRect(x + 3, 0, 5, W);
    } else {
      d.fillRect(x - 3, W * 0.1, 6, W * 0.42);
    }
  }
  return new THREE.MeshStandardMaterial({
    map: repeatTex(dc, true),
    roughnessMap: repeatTex(rc, false),
    roughness: 1,
    metalness: 0,
    vertexColors: true,
    polygonOffset: true,
    polygonOffsetFactor: offset,
    polygonOffsetUnits: offset,
  });
}

// ===== ДЕРЕВЬЯ =====
function hexRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

const mixRgb = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function faceNormal(a, b, c) {
  const n = new THREE.Vector3()
    .subVectors(new THREE.Vector3(...b), new THREE.Vector3(...a))
    .cross(new THREE.Vector3().subVectors(new THREE.Vector3(...c), new THREE.Vector3(...a)))
    .normalize();
  return [n.x, n.y, n.z];
}

function tri(sink, a, b, c, ca, cb, cc) {
  const n = faceNormal(a, b, c);
  sink.vert(a, n, 0, 0, ca);
  sink.vert(b, n, 0, 0, cb);
  sink.vert(c, n, 0, 0, cc);
}

// Ель из «юбок» с зубчатым краем: снег лежит сверху и на концах веток
export function createSpruceGeometry({ tiers, spikes = 9, trunkH = 1, trunkR = 0.2, green = 0x2f6b4c, snow = 0.75 }) {
  const s = new GeoSink();
  const deep = mixRgb(hexRgb(green), [0, 0, 0], 0.35);
  const mid = hexRgb(green);
  const white = [0.95, 0.98, 1];
  const bark = hexRgb(0x5a4334);

  for (let i = 0; i < 7; i++) {
    const a0 = (i / 7) * Math.PI * 2;
    const a1 = ((i + 1) / 7) * Math.PI * 2;
    const p = (a, y) => [Math.cos(a) * trunkR, y, Math.sin(a) * trunkR];
    tri(s, p(a1, 0), p(a0, 0), p(a0, trunkH), bark, bark, bark);
    tri(s, p(a1, 0), p(a0, trunkH), p(a1, trunkH), bark, bark, bark);
  }

  tiers.forEach((t, ti) => {
    const n = spikes * 2;
    const apex = [0, t.y + t.h, 0];
    const rim = [];
    const mids = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + ti * 0.37;
      const out = i % 2 === 0;
      const rr = t.r * (out ? 1 : 0.76);
      rim.push([Math.cos(a) * rr, t.y - (out ? t.h * 0.1 : 0), Math.sin(a) * rr]);
      const mr = t.r * (out ? 0.55 : 0.46);
      mids.push([Math.cos(a) * mr, t.y + t.h * 0.42, Math.sin(a) * mr]);
    }
    const under = [0, t.y + t.h * 0.2, 0];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const snowy = (i + ti) % 4 < 2 ? snow : snow * 0.45;
      const cm = mixRgb(mid, white, snowy * 0.45);
      const cRi = i % 2 === 0 ? mixRgb(mid, white, snow * 0.8) : deep;
      const cRj = j % 2 === 0 ? mixRgb(mid, white, snow * 0.8) : deep;
      const top = mixRgb(mid, white, snow);
      tri(s, apex, mids[j], mids[i], top, cm, cm);
      tri(s, mids[i], mids[j], rim[j], cm, cm, cRj);
      tri(s, mids[i], rim[j], rim[i], cm, cRj, cRi);
      tri(s, under, rim[i], rim[j], deep, deep, deep);
    }
  });
  return s.build();
}

// Уличное дерево в инее: ствол, ветви и пара лёгких крон
export function createFrostTreeGeometry() {
  const s = new GeoSink();
  const bark = hexRgb(0x6a564a);
  const branch = (from, to, r0, r1) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    const side = new THREE.Vector3(1, 0, 0.3).cross(dir).normalize();
    const up = new THREE.Vector3().crossVectors(dir, side);
    const ring = (c, r) =>
      [0, 1, 2, 3, 4].map((i) => {
        const t = (i / 5) * Math.PI * 2;
        const v = c.clone().addScaledVector(side, Math.cos(t) * r).addScaledVector(up, Math.sin(t) * r);
        return [v.x, v.y, v.z];
      });
    const A = ring(a, r0);
    const B = ring(b, r1);
    for (let i = 0; i < 5; i++) {
      const j = (i + 1) % 5;
      tri(s, A[i], A[j], B[j], bark, bark, bark);
      tri(s, A[i], B[j], B[i], bark, bark, bark);
    }
  };
  branch([0, 0, 0], [0.05, 2.4, 0], 0.17, 0.11);
  const crowns = [
    [0.1, 3.9, 0, 1.25], [1.0, 3.2, 0.35, 0.85], [-0.95, 3.35, -0.3, 0.9], [0.1, 3.1, -0.9, 0.75], [-0.1, 3.2, 0.95, 0.72],
  ];
  for (const [x, y, z] of crowns) branch([0.05, 2.2, 0], [x * 0.85, y, z * 0.85], 0.08, 0.03);

  const shade = hexRgb(0x93a9bd);
  const frost = hexRgb(0xf3f8fd);
  crowns.forEach(([cx, cy, cz, r], k) => {
    const ico = new THREE.IcosahedronGeometry(r, 1);
    const p = ico.attributes.position;
    const vtx = (i) => {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // Смещение зависит только от координат, поэтому общие вершины не расходятся
      const w = 1 + 0.17 * Math.sin(x * 5.1 + k) * Math.cos(z * 4.3 + y * 3.7);
      return [cx + x * w, cy + y * w * 0.85, cz + z * w];
    };
    for (let i = 0; i < p.count; i += 3) {
      const tr = [vtx(i), vtx(i + 1), vtx(i + 2)];
      const cs = tr.map((v) => mixRgb(shade, frost, THREE.MathUtils.clamp((v[1] - cy) / r * 0.6 + 0.55, 0, 1)));
      tri(s, tr[0], tr[1], tr[2], cs[0], cs[1], cs[2]);
    }
    ico.dispose();
  });
  return s.build();
}

export function instanceTrees(scene, geometry, material, items) {
  if (!items.length) return null;
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const o = new THREE.Object3D();
  items.forEach(({ x, z, s, r }, i) => {
    o.position.set(x, 0, z);
    o.rotation.y = r;
    o.scale.set(s, s * (0.9 + ((i * 7) % 5) * 0.06), s);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  return mesh;
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export function distToSegment(x, z, a, b) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
