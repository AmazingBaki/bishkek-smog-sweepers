// Загрузчик реального 3D-Бишкека (~4x3.5 км) из OpenStreetMap (Overpass API)
// Нарезает здания, дороги, парки, светофоры и ориентиры на пространственные чанки (как в astana.sunggat.com)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const CHUNK_DIR = path.join(OUT_DIR, 'chunks');

// Центр: Площадь Ала-Тоо, Бишкек
const CENTER_LAT = 42.8765;
const CENTER_LON = 74.6037;
const M_PER_LAT = 111132;
const M_PER_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);

// Масштаб: 100 реальных метров = 55 игровых метров (просторные улицы как в Astana Drive)
const MAP_SCALE = 0.55;
const CHUNK_SIZE = 280; // игровых метров на один чанк (~510 реальных метров)

// Охват: почти ВЕСЬ Бишкек (~7.2 x 8.1 км) — от Жибек Жолу до Южной магистрали / 12 мкр / Асанбай,
// от Джала и Ошского базара до ТЭЦ и Восток-5!
const BBOX = {
  south: 42.8250,
  west: 74.5600,
  north: 42.8980,
  east: 74.6480,
};

function latLonToGame(lat, lon) {
  const x = (lon - CENTER_LON) * M_PER_LON * MAP_SCALE;
  const z = -(lat - CENTER_LAT) * M_PER_LAT * MAP_SCALE;
  return [Math.round(x * 10) / 10, Math.round(z * 10) / 10];
}

function chunkKey(gx, gz) {
  const cx = Math.floor(gx / CHUNK_SIZE);
  const cz = Math.floor(gz / CHUNK_SIZE);
  return `${cx}_${cz}`;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function queryOverpass(ql) {
  for (const url of OVERPASS_ENDPOINTS) {
    console.log(`Запрос Overpass: ${url} ...`);
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 90000);
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: 'data=' + encodeURIComponent(ql),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        console.warn(`  HTTP ${res.status} от ${url}, пробуем следующий...`);
        continue;
      }
      const data = await res.json();
      if (data && Array.isArray(data.elements)) {
        console.log(`  Получено ${data.elements.length} элементов!`);
        return data.elements;
      }
    } catch (e) {
      console.warn(`  Ошибка ${url}: ${e.message}`);
    }
  }
  throw new Error('Все серверы Overpass недоступны');
}

function estimateHeight(tags) {
  if (tags.height) {
    const m = parseFloat(String(tags.height).replace(',', '.'));
    if (Number.isFinite(m) && m > 2 && m < 180) return Math.round(m * 10) / 10;
  }
  if (tags['building:levels']) {
    const lv = parseFloat(String(tags['building:levels']).replace(',', '.'));
    if (Number.isFinite(lv) && lv > 0 && lv < 60) return Math.round(lv * 3.3 * 10) / 10;
  }
  const b = tags.building || '';
  if (b === 'apartments' || b === 'office') return 18;
  if (b === 'commercial' || b === 'retail' || b === 'public' || b === 'university') return 12;
  if (b === 'house' || b === 'detached' || b === 'garage' || b === 'garages') return 5.5;
  return 11;
}

function classifyRoad(tags) {
  const hw = tags.highway || '';
  if (['trunk', 'primary', 'primary_link', 'trunk_link'].includes(hw)) {
    const lanes = Math.min(6, Math.max(4, parseInt(tags.lanes, 10) || 4));
    return { t: 'primary', w: Math.max(12, lanes * 3.3), lanes: 4 };
  }
  if (['secondary', 'secondary_link'].includes(hw)) {
    const lanes = Math.min(4, Math.max(2, parseInt(tags.lanes, 10) || 4));
    return { t: 'secondary', w: Math.max(9.5, lanes * 3.1), lanes: lanes >= 4 ? 4 : 2 };
  }
  if (['tertiary', 'tertiary_link', 'residential', 'unclassified', 'living_street'].includes(hw)) {
    return { t: 'tertiary', w: 7.2, lanes: 2 };
  }
  if (['pedestrian', 'footway', 'path'].includes(hw) && tags.name) {
    return { t: 'pedestrian', w: 4.5, lanes: 0 };
  }
  return null;
}

function simplifyPoly(pts, minDist = 0.6) {
  if (pts.length <= 4) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(pts[i][0] - prev[0], pts[i][1] - prev[1]) >= minDist) {
      out.push(pts[i]);
    }
  }
  return out;
}

async function main() {
  fs.mkdirSync(CHUNK_DIR, { recursive: true });
  const bb = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;

  const ql = `
[out:json][timeout:110];
(
  way["building"](${bb});
  relation["building"](${bb});
  way["highway"~"^(trunk|primary|secondary|tertiary|residential|unclassified|pedestrian)$"](${bb});
  way["leisure"~"^(park|garden|square)$"](${bb});
  way["landuse"~"^(grass|recreation_ground|forest|meadow)$"](${bb});
  node["highway"="traffic_signals"](${bb});
);
out body;
>;
out skel qt;
`;

  const elements = await queryOverpass(ql);
  const nodes = new Map();
  const waysById = new Map();
  for (const el of elements) {
    if (el.type === 'node') nodes.set(el.id, el);
    else if (el.type === 'way') waysById.set(el.id, el);
  }

  const chunks = new Map();
  const getChunk = (key) => {
    let c = chunks.get(key);
    if (!c) {
      const [cx, cz] = key.split('_').map(Number);
      c = { cx, cz, buildings: [], roads: [], parks: [], signals: [] };
      chunks.set(key, c);
    }
    return c;
  };

  let buildingCount = 0;
  let roadCount = 0;
  let parkCount = 0;
  let signalCount = 0;
  const namedPlaces = [];

  for (const el of elements) {
    // 0. Мультиполигоны зданий (relation["building"] — крупные ТРЦ вроде Азия Молл, дворы-колодцы, университеты!)
    if (el.type === 'relation' && el.tags && el.tags.building && Array.isArray(el.members)) {
      const outerWays = el.members
        .filter((m) => m.type === 'way' && (!m.role || m.role === 'outer'))
        .map((m) => waysById.get(m.ref))
        .filter((w) => w && Array.isArray(w.nodes) && w.nodes.length >= 2);
      if (outerWays.length > 0) {
        // Собираем замкнутые внешние контуры из сегментов way
        const remaining = outerWays.map((w) => w.nodes.slice());
        while (remaining.length > 0) {
          let chain = remaining.shift();
          let grew = true;
          while (grew && chain[0] !== chain[chain.length - 1]) {
            grew = false;
            const tail = chain[chain.length - 1];
            for (let j = 0; j < remaining.length; j++) {
              const seg = remaining[j];
              if (seg[0] === tail) {
                chain.push(...seg.slice(1));
                remaining.splice(j, 1);
                grew = true;
                break;
              } else if (seg[seg.length - 1] === tail) {
                chain.push(...seg.slice(0, -1).reverse());
                remaining.splice(j, 1);
                grew = true;
                break;
              }
            }
          }
          const coords = [];
          for (const nid of chain) {
            const nd = nodes.get(nid);
            if (nd) coords.push(latLonToGame(nd.lat, nd.lon));
          }
          const poly = simplifyPoly(coords, 0.8);
          if (poly.length >= 3) {
            let sx = 0, sz = 0;
            for (const [x, z] of poly) { sx += x; sz += z; }
            const cx = sx / poly.length;
            const cz = sz / poly.length;
            const h = estimateHeight(el.tags);
            const name = el.tags['name:ru'] || el.tags.name || '';
            const entry = { p: poly, h };
            if (name) entry.n = name;
            getChunk(chunkKey(cx, cz)).buildings.push(entry);
            buildingCount++;
          }
        }
      }
      continue;
    }

    if (el.type === 'node' && el.tags && el.tags.highway === 'traffic_signals') {
      const [gx, gz] = latLonToGame(el.lat, el.lon);
      getChunk(chunkKey(gx, gz)).signals.push([gx, gz]);
      signalCount++;
      continue;
    }

    if (el.type !== 'way' || !el.tags || !el.nodes || el.nodes.length < 2) continue;

    const coords = [];
    for (const nid of el.nodes) {
      const nd = nodes.get(nid);
      if (nd) coords.push(latLonToGame(nd.lat, nd.lon));
    }
    if (coords.length < 2) continue;

    // 1. Здания
    if (el.tags.building && coords.length >= 4) {
      const poly = simplifyPoly(coords, 0.7);
      if (poly.length < 3) continue;
      let sx = 0, sz = 0;
      for (const [x, z] of poly) { sx += x; sz += z; }
      const cx = sx / poly.length;
      const cz = sz / poly.length;
      const h = estimateHeight(el.tags);
      const name = el.tags['name:ru'] || el.tags.name || '';
      const bType = el.tags.building;
      const entry = { p: poly, h };
      if (name) {
        entry.n = name;
        namedPlaces.push({ n: name, x: Math.round(cx), z: Math.round(cz), h });
      }
      if (bType !== 'yes') entry.t = bType;
      getChunk(chunkKey(cx, cz)).buildings.push(entry);
      buildingCount++;
      continue;
    }

    // 2. Дороги
    if (el.tags.highway) {
      const cls = classifyRoad(el.tags);
      if (!cls) continue;
      const pts = simplifyPoly(coords, 1.2);
      if (pts.length < 2) continue;
      // Дорога может пересекать несколько чанков — добавляем в каждый задетый чанк
      const touched = new Set();
      for (let i = 0; i < pts.length; i++) {
        touched.add(chunkKey(pts[i][0], pts[i][1]));
        if (i + 1 < pts.length) {
          const mx = (pts[i][0] + pts[i + 1][0]) * 0.5;
          const mz = (pts[i][1] + pts[i + 1][1]) * 0.5;
          touched.add(chunkKey(mx, mz));
        }
      }
      const roadObj = { p: pts, t: cls.t, w: cls.w };
      const rName = el.tags['name:ru'] || el.tags.name;
      if (rName) roadObj.n = rName;
      for (const k of touched) {
        getChunk(k).roads.push(roadObj);
      }
      roadCount++;
      continue;
    }

    // 3. Парки и скверы
    if ((el.tags.leisure || el.tags.landuse) && coords.length >= 4) {
      const poly = simplifyPoly(coords, 1.5);
      if (poly.length < 3) continue;
      let sx = 0, sz = 0;
      for (const [x, z] of poly) { sx += x; sz += z; }
      const cx = sx / poly.length;
      const cz = sz / poly.length;
      const pName = el.tags['name:ru'] || el.tags.name || '';
      const parkObj = { p: poly };
      if (pName) parkObj.n = pName;
      getChunk(chunkKey(cx, cz)).parks.push(parkObj);
      parkCount++;
    }
  }

  // Сохраняем все чанки
  const chunkList = [];
  for (const [key, data] of chunks.entries()) {
    const filePath = path.join(CHUNK_DIR, `c_${key}.json`);
    fs.writeFileSync(filePath, JSON.stringify(data));
    chunkList.push({
      key,
      cx: data.cx,
      cz: data.cz,
      b: data.buildings.length,
      r: data.roads.length,
      p: data.parks.length,
      s: data.signals.length,
    });
  }

  // Главные ориентиры Бишкека с реальными координатами (для телепорта / навигации как в Astana Drive!)
  const LANDMARKS = [
    { id: 'alatoo', name: 'Площадь Ала-Тоо (Штаб)', lat: 42.8765, lon: 74.6037, accent: '#f5b700' },
    { id: 'museum', name: 'Исторический музей', lat: 42.8777, lon: 74.6037, accent: '#f5b700' },
    { id: 'whitehouse', name: 'Белый дом (Жогорку Кенеш)', lat: 42.8767, lon: 74.5997, accent: '#e2e8f0' },
    { id: 'tsum', name: 'ЦУМ «Айчурек»', lat: 42.8761, lon: 74.6143, accent: '#38bdf8' },
    { id: 'philharmonia', name: 'Филармония им. Сатылганова', lat: 42.8780, lon: 74.5872, accent: '#f5b700' },
    { id: 'oshbazaar', name: 'Ошский базар', lat: 42.8752, lon: 74.5798, accent: '#f97316' },
    { id: 'opera', name: 'Театр оперы и балета', lat: 42.8775, lon: 74.6122, accent: '#f5b700' },
    { id: 'panfilov', name: 'Парк им. Панфилова', lat: 42.8794, lon: 74.6003, accent: '#22c55e' },
    { id: 'oakpark', name: 'Дубовый парк', lat: 42.8778, lon: 74.6078, accent: '#22c55e' },
    { id: 'bischpark', name: 'Bishkek Park • Киевская', lat: 42.8748, lon: 74.5906, accent: '#38bdf8' },
    { id: 'dordoiplaza', name: 'Дордой Плаза • Ибраимова', lat: 42.8745, lon: 74.6186, accent: '#38bdf8' },
    { id: 'circus', name: 'Бишкекский цирк', lat: 42.8782, lon: 74.6188, accent: '#f97316' },
    { id: 'asiamall', name: 'Азия Молл • пр. Айтматова', lat: 42.8559, lon: 74.5852, accent: '#38bdf8' },
    { id: 'tec', name: 'ТЭЦ Бишкек (Эпицентр смога)', lat: 42.8745, lon: 74.6320, accent: '#ef4444' },
  ].map((lm) => {
    const [x, z] = latLonToGame(lm.lat, lm.lon);
    return { ...lm, x, z };
  });

  const manifest = {
    city: 'Бишкек',
    center: { lat: CENTER_LAT, lon: CENTER_LON },
    mapScale: MAP_SCALE,
    chunkSize: CHUNK_SIZE,
    bbox: BBOX,
    stats: {
      chunks: chunkList.length,
      buildings: buildingCount,
      roads: roadCount,
      parks: parkCount,
      signals: signalCount,
    },
    landmarks: LANDMARKS,
    chunks: chunkList,
  };

  fs.writeFileSync(path.join(OUT_DIR, 'city_manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`\nГотово! Реальный 3D-Бишкек нарезан на ${chunkList.length} чанков:`);
  console.log(`  Зданий: ${buildingCount}`);
  console.log(`  Дорог: ${roadCount}`);
  console.log(`  Парков: ${parkCount}`);
  console.log(`  Светофоров: ${signalCount}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
