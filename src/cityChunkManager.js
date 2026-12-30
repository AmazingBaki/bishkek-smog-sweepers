import * as THREE from 'three';
import {
  GeoSink,
  PARAPET,
  addBuilding,
  addRibbon,
  createFacadeMaterial,
  createShopMaterial,
  createRoadMaterial,
  createSpruceGeometry,
  createFrostTreeGeometry,
  distToSegment,
  pointInPoly,
} from './cityKit.js';

const hash01 = (n) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};

// Тёплые пастельные тона реального Бишкека (сталинки, панельки, кирпич, штукатурка, стекло)
const TINTS = [
  [[0.98, 0.96, 0.91], [0.95, 0.94, 0.92]],
  [[0.82, 0.85, 0.89], [0.92, 0.84, 0.70], [0.70, 0.79, 0.84], [0.89, 0.76, 0.66]],
  [[0.82, 0.50, 0.38], [0.88, 0.64, 0.46], [0.74, 0.46, 0.36]],
  [[0.95, 0.76, 0.46], [0.90, 0.62, 0.48], [0.64, 0.77, 0.69], [0.94, 0.86, 0.68]],
  [[0.84, 0.93, 0.99], [0.76, 0.88, 0.94]],
];

function createLandmarkSprite(label, accent = '#f5b700') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(18, 22, 28, 0.86)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 72, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f3f0e6';
  ctx.font = '800 26px Rubik, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(19, 3.6, 1);
  return sp;
}

// Стриминговый менеджер реального 3D-Бишкека (119 чанков, 11 100+ зданий, 760+ дорог, 150 светофоров)
// Архитектура аналогична astana.sunggat.com: чанки грузятся вокруг машины/игрока на лету без фризов
export class BishkekChunkManager {
  constructor(scene, staticColliders = []) {
    this.scene = scene;
    this.staticColliders = staticColliders;
    this.manifest = null;
    this.availableChunks = new Map(); // key -> meta
    this.loaded = new Map(); // key -> { cx, cz, group, colliders, lastUsed }
    this.fetching = new Set();
    this.buildQueue = []; // { key, data }
    this.chunkSize = 280;
    this.loadRadius = 2; // 5x5 чанков вокруг игрока (~1.4x1.4 км одновременно)
    this.maxCachedChunks = 42;
    this.ready = false;
    this.initialLoadedCount = 0;

    // Общие материалы на весь город (0 дублирования шейдеров!)
    this.wallStyles = ['marble', 'panel', 'brick', 'stucco', 'glass'];
    this.wallMats = this.wallStyles.map(createFacadeMaterial);
    this.shopMat = createShopMaterial();
    this.facadeMats = [...this.wallMats, this.shopMat];
    this.roofMat = new THREE.MeshStandardMaterial({ color: 0xf3f8fd, roughness: 0.9, vertexColors: true });

    this.walkMat = new THREE.MeshStandardMaterial({
      color: 0xc8cdd2,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.roadMats = {
      primary: createRoadMaterial(4, -5),
      secondary: createRoadMaterial(4, -4),
      tertiary: createRoadMaterial(2, -3),
    };
    this.parkMat = new THREE.MeshStandardMaterial({
      color: 0xe6f0f6,
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // Общая геометрия деревьев и вентшахт
    this.treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
    this.spruceGeo = createSpruceGeometry({
      green: 0x24633f,
      snow: 0.62,
      trunkH: 1.1,
      trunkR: 0.22,
      tiers: [
        { y: 0.9, r: 1.9, h: 2.4 },
        { y: 2.3, r: 1.5, h: 2.2 },
        { y: 3.6, r: 1.1, h: 1.9 },
        { y: 4.8, r: 0.7, h: 1.7 },
      ],
    });
    this.frostTreeGeo = createFrostTreeGeometry();
    this.ventGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    this.ventMat = new THREE.MeshStandardMaterial({ color: 0xc4cbd2, roughness: 0.85 });

    // Светофоры (как в Astana Drive — Г-образная опора + живые сигналы!)
    this.poleMat = new THREE.MeshStandardMaterial({ color: 0x5c6470, roughness: 0.45, metalness: 0.6 });
    this.housingMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.5, metalness: 0.3 });
    this.sigRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.sigYelMat = new THREE.MeshBasicMaterial({ color: 0x3a2e10 });
    this.sigGrnMat = new THREE.MeshBasicMaterial({ color: 0x0f3a1f });
    this.poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 6.2, 8);
    this.armGeo = new THREE.CylinderGeometry(0.08, 0.09, 4.4, 8);
    this.armGeo.rotateZ(Math.PI / 2);
    this.housingGeo = new THREE.BoxGeometry(0.42, 1.15, 0.32);
    this.bulbGeo = new THREE.SphereGeometry(0.13, 8, 8);

    this.landmarksGroup = new THREE.Group();
    this.scene.add(this.landmarksGroup);

    this._lastPlayerCx = 9999;
    this._lastPlayerCz = 9999;
    this._nearbyCache = [];

    this.loadManifest();
  }

  async loadManifest() {
    try {
      const res = await fetch('/data/city_manifest.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      this.manifest = await res.json();
      this.chunkSize = this.manifest.chunkSize || 280;
      for (const ch of this.manifest.chunks || []) {
        this.availableChunks.set(ch.key, ch);
      }

      // Расставляем воздушные таблички главных ориентиров Бишкека
      for (const lm of this.manifest.landmarks || []) {
        if (lm.id === 'alatoo') continue; // у штаба уже есть бункер
        const sp = createLandmarkSprite(lm.name, lm.accent || '#f5b700');
        sp.position.set(lm.x, 34, lm.z);
        this.landmarksGroup.add(sp);
      }

      this.ready = true;
      // Сразу грузим центр Бишкека (Площадь Ала-Тоо)
      this.requestChunksAround(0, 0);
    } catch (e) {
      console.error('Ошибка загрузки city_manifest.json:', e);
    }
  }

  requestChunksAround(px, pz) {
    if (!this.ready) return;
    const pcx = Math.floor(px / this.chunkSize);
    const pcz = Math.floor(pz / this.chunkSize);

    // Сортируем по близости к игроку, чтобы центр грузился первым
    const wanted = [];
    for (let dz = -this.loadRadius; dz <= this.loadRadius; dz++) {
      for (let dx = -this.loadRadius; dx <= this.loadRadius; dx++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = `${cx}_${cz}`;
        if (!this.availableChunks.has(key)) continue;
        wanted.push({ key, cx, cz, dist: dx * dx + dz * dz });
      }
    }
    wanted.sort((a, b) => a.dist - b.dist);

    const now = performance.now();
    for (const w of wanted) {
      const existing = this.loaded.get(w.key);
      if (existing) {
        existing.group.visible = true;
        existing.lastUsed = now;
        continue;
      }
      if (this.fetching.has(w.key)) continue;
      this.fetching.add(w.key);
      fetch(`/data/chunks/c_${w.key}.json`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          this.fetching.delete(w.key);
          if (data) this.buildQueue.push({ key: w.key, data });
        })
        .catch(() => {
          this.fetching.delete(w.key);
        });
    }

    // Скрываем дальние чанки
    for (const [key, ch] of this.loaded.entries()) {
      const far = Math.abs(ch.cx - pcx) > this.loadRadius || Math.abs(ch.cz - pcz) > this.loadRadius;
      ch.group.visible = !far;
    }

    // Очищаем кэш, если проехали полгорода
    if (this.loaded.size > this.maxCachedChunks) {
      const entries = Array.from(this.loaded.entries())
        .filter(([, ch]) => !ch.group.visible)
        .sort((a, b) => a[1].lastUsed - b[1].lastUsed);
      while (this.loaded.size > this.maxCachedChunks && entries.length > 0) {
        const [oldKey, oldCh] = entries.shift();
        this.disposeChunk(oldCh);
        this.loaded.delete(oldKey);
      }
    }
  }

  disposeChunk(ch) {
    this.scene.remove(ch.group);
    ch.group.traverse((obj) => {
      if (obj.isMesh && obj.geometry && obj.geometry !== this.spruceGeo && obj.geometry !== this.frostTreeGeo && obj.geometry !== this.ventGeo && obj.geometry !== this.poleGeo && obj.geometry !== this.armGeo && obj.geometry !== this.housingGeo && obj.geometry !== this.bulbGeo) {
        obj.geometry.dispose();
      }
    });
  }

  buildChunk(key, data) {
    const group = new THREE.Group();
    const colliders = [];

    // 1. Парки и скверы
    for (const pk of data.parks || []) {
      if (!pk.p || pk.p.length < 3) continue;
      const shape = new THREE.Shape(pk.p.map(([x, z]) => new THREE.Vector2(x, -z)));
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), this.parkMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.022;
      mesh.receiveShadow = true;
      group.add(mesh);
    }

    // 2. Реальные улицы, тротуары и разметка
    const walkSink = new GeoSink();
    const roadSinks = { primary: new GeoSink(), secondary: new GeoSink(), tertiary: new GeoSink() };
    const roadSegs = [];
    const scaleW = 0.62;

    (data.roads || []).forEach((r, i) => {
      if (!r.p || r.p.length < 2) return;
      const w = Math.max(3.4, (r.w || 7.5) * scaleW);
      const lift = (i % 9) * 0.0011;
      if (r.t === 'pedestrian') {
        addRibbon(walkSink, r.p, w, 0.036 + lift, 6);
        return;
      }
      // Приподнятые тротуары по бокам дороги
      addRibbon(walkSink, r.p, w + 3.2, 0.028 + lift, 6);
      const y = r.t === 'primary' ? 0.068 : r.t === 'secondary' ? 0.056 : 0.044;
      addRibbon(roadSinks[r.t] || roadSinks.tertiary, r.p, w, y + lift, w * 1.15);

      for (let k = 0; k < r.p.length - 1; k++) {
        roadSegs.push({ a: r.p[k], b: r.p[k + 1], half: w * 0.5, name: r.n || '', type: r.t || 'tertiary' });
      }
    });

    for (const [sink, mat] of [
      [walkSink, this.walkMat],
      [roadSinks.tertiary, this.roadMats.tertiary],
      [roadSinks.secondary, this.roadMats.secondary],
      [roadSinks.primary, this.roadMats.primary],
    ]) {
      if (sink.empty) continue;
      const m = new THREE.Mesh(sink.build(), mat);
      m.receiveShadow = true;
      group.add(m);
    }

    // 3. Здания чанка (объединены в 7 мешей через GeoSink)
    const wallSinks = this.wallStyles.map(() => new GeoSink());
    const shopSink = new GeoSink();
    const roofSink = new GeoSink();
    const vents = [];
    const baseSeed = Math.abs(data.cx * 73856093 ^ data.cz * 19349663) % 10000;

    (data.buildings || []).forEach((b, idx) => {
      if (!b.p || b.p.length < 3) return;
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const [x, z] of b.p) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (z < minZ) minZ = z;
        if (z > maxZ) maxZ = z;
      }
      const cx = (minX + maxX) * 0.5;
      const cz = (minZ + maxZ) * 0.5;

      // Оставляем Площадь Ала-Тоо и Бункер свободными
      if (Math.hypot(cx, cz + 4) < 34) return;

      const h = Math.max(4.8, (b.h || 11) * 0.72);
      const name = b.n || '';
      const isTallGlass = (b.h || 11) >= 26 || name.includes('Tower') || name.includes('Plaza') || name.includes('Плаза') || name.includes('Mall') || name.includes('Молл') || name.includes('Park');
      const isMonumental = name.includes('Музей') || name.includes('Театр') || name.includes('Министерство') || name.includes('Филармония') || name.includes('Кенеш') || name.includes('ЦУМ');
      const style = isTallGlass ? 4 : isMonumental ? 0 : [1, 3, 1, 2][(baseSeed + idx) % 4];

      const tints = TINTS[style];
      addBuilding(
        b.p,
        h,
        tints[(baseSeed + idx * 7) % tints.length],
        baseSeed + idx,
        { wall: wallSinks[style], shop: shopSink, roof: roofSink },
        isMonumental || isTallGlass
      );

      colliders.push({ minX: minX - 0.35, maxX: maxX + 0.35, minZ: minZ - 0.35, maxZ: maxZ + 0.35, maxY: h + PARAPET });

      // Вентшахты на крышах крупных домов
      if (maxX - minX > 8 && maxZ - minZ > 6) {
        for (let v = 0; v < 2; v++) {
          const vx = cx + (hash01(idx * 3 + v) - 0.5) * (maxX - minX) * 0.65;
          const vz = cz + (hash01(idx * 5 + v + 9) - 0.5) * (maxZ - minZ) * 0.55;
          if (pointInPoly(vx, vz, b.p)) {
            vents.push([vx, h + PARAPET, vz, 0.8 + hash01(idx + v) * 1.1, idx]);
          }
        }
      }
    });

    const addMerged = (sink, mat) => {
      if (sink.empty) return;
      const m = new THREE.Mesh(sink.build(), mat);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    };
    wallSinks.forEach((sink, i) => addMerged(sink, this.wallMats[i]));
    addMerged(shopSink, this.shopMat);
    addMerged(roofSink, this.roofMat);

    if (vents.length > 0) {
      const ventMesh = new THREE.InstancedMesh(this.ventGeo, this.ventMat, vents.length);
      const dummy = new THREE.Object3D();
      vents.forEach(([x, y, z, s, seed], i) => {
        dummy.position.set(x, y, z);
        dummy.scale.set(s * 1.3, 0.6 + s * 0.6, s);
        dummy.rotation.y = seed;
        dummy.updateMatrix();
        ventMesh.setMatrixAt(i, dummy.matrix);
      });
      ventMesh.castShadow = true;
      group.add(ventMesh);
    }

    // 4. Светофоры на реальных перекрёстках (как в astana.sunggat.com!)
    for (const [sx, sz] of data.signals || []) {
      const sg = new THREE.Group();
      sg.position.set(sx + 3.2, 0, sz + 3.2);
      sg.rotation.y = hash01(sx + sz) > 0.5 ? 0 : Math.PI / 2;

      const pole = new THREE.Mesh(this.poleGeo, this.poleMat);
      pole.position.y = 3.1;
      sg.add(pole);

      const arm = new THREE.Mesh(this.armGeo, this.poleMat);
      arm.position.set(-2.1, 5.85, 0);
      sg.add(arm);

      const box = new THREE.Mesh(this.housingGeo, this.housingMat);
      box.position.set(-2.4, 5.3, 0);
      sg.add(box);

      const rBulb = new THREE.Mesh(this.bulbGeo, this.sigRedMat);
      rBulb.position.set(-2.4, 5.65, 0.16);
      const yBulb = new THREE.Mesh(this.bulbGeo, this.sigYelMat);
      yBulb.position.set(-2.4, 5.3, 0.16);
      const gBulb = new THREE.Mesh(this.bulbGeo, this.sigGrnMat);
      gBulb.position.set(-2.4, 4.95, 0.16);
      sg.add(rBulb, yBulb, gBulb);

      group.add(sg);
    }

    // 5. Деревья вдоль бульваров и в парках (инстансинг)
    const treeFits = (x, z, clear) => {
      if (Math.abs(x) < 46 && z > -42 && z < 38) return false;
      for (const s of roadSegs) if (distToSegment(x, z, s.a, s.b) < s.half + clear) return false;
      for (const c of colliders) {
        if (x > c.minX - 1.4 && x < c.maxX + 1.4 && z > c.minZ - 1.4 && z < c.maxZ + 1.4) return false;
      }
      return true;
    };

    const spruces = [];
    const frosted = [];
    (data.parks || []).forEach((pk, pi) => {
      if (!pk.p || pk.p.length < 3) return;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (const [x, z] of pk.p) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
      const w = x1 - x0, d = z1 - z0;
      const tries = Math.min(70, Math.round((w * d) / 85));
      for (let i = 0; i < tries; i++) {
        const x = x0 + hash01(i * 2.3 + pi * 91) * w;
        const z = z0 + hash01(i * 3.7 + pi * 57 + 5) * d;
        if (!pointInPoly(x, z, pk.p) || !treeFits(x, z, 1.3)) continue;
        const item = { x, z, s: 0.8 + hash01(i + pi) * 0.65, r: i };
        (hash01(i * 7.1 + pi) < 0.6 ? spruces : frosted).push(item);
      }
    });

    for (const s of roadSegs) {
      const dx = s.b[0] - s.a[0];
      const dz = s.b[1] - s.a[1];
      const len = Math.hypot(dx, dz);
      if (len < 12) continue;
      for (let t = 7; t < len; t += 18) {
        for (const side of [-1, 1]) {
          const off = (s.half + 2.4) * side;
          const x = s.a[0] + (dx / len) * t - (dz / len) * off;
          const z = s.a[1] + (dz / len) * t + (dx / len) * off;
          if (hash01(x * 1.3 + z) < 0.65 && treeFits(x, z, 1.5)) {
            frosted.push({ x, z, s: 0.85 + hash01(x + z) * 0.35, r: x + z });
          }
        }
      }
    }

    const addInstTrees = (geo, items) => {
      if (!items.length) return;
      const im = new THREE.InstancedMesh(geo, this.treeMat, items.length);
      const o = new THREE.Object3D();
      items.forEach(({ x, z, s, r }, i) => {
        o.position.set(x, 0, z);
        o.rotation.y = r;
        o.scale.set(s, s * (0.9 + ((i * 7) % 5) * 0.06), s);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.castShadow = true;
      im.receiveShadow = true;
      group.add(im);
    };
    addInstTrees(this.spruceGeo, spruces);
    addInstTrees(this.frostTreeGeo, frosted);

    this.scene.add(group);
    this.loaded.set(key, {
      cx: data.cx,
      cz: data.cz,
      group,
      colliders,
      roadSegs,
      lastUsed: performance.now(),
    });
    this.initialLoadedCount++;
  }

  update(playerX, playerZ, elapsed) {
    // Обновляем живой цикл светофоров (красный -> жёлтый -> зелёный)
    const phase = elapsed % 14;
    if (phase < 6) {
      this.sigRedMat.color.setHex(0x3a1010);
      this.sigYelMat.color.setHex(0x3a2e10);
      this.sigGrnMat.color.setHex(0x22c55e);
    } else if (phase < 8) {
      this.sigRedMat.color.setHex(0x3a1010);
      this.sigYelMat.color.setHex(0xfacc15);
      this.sigGrnMat.color.setHex(0x0f3a1f);
    } else {
      this.sigRedMat.color.setHex(0xef4444);
      this.sigYelMat.color.setHex(0x3a2e10);
      this.sigGrnMat.color.setHex(0x0f3a1f);
    }

    if (!this.ready) return;

    const pcx = Math.floor(playerX / this.chunkSize);
    const pcz = Math.floor(playerZ / this.chunkSize);
    if (pcx !== this._lastPlayerCx || pcz !== this._lastPlayerCz) {
      this._lastPlayerCx = pcx;
      this._lastPlayerCz = pcz;
      this.requestChunksAround(playerX, playerZ);
    }

    // Собираем по 1 чанку за кадр, чтобы даже на слабых ПК не было микрофризов
    const budget = 1;
    for (let i = 0; i < budget && this.buildQueue.length > 0; i++) {
      const next = this.buildQueue.shift();
      if (!this.loaded.has(next.key)) {
        this.buildChunk(next.key, next.data);
      }
    }
  }

  // Быстрый пространственный запрос коллайдеров только в ближайших 3x3 чанках!
  getCollidersNear(x, z) {
    const out = this._nearbyCache;
    out.length = 0;
    for (let i = 0; i < this.staticColliders.length; i++) {
      out.push(this.staticColliders[i]);
    }
    const pcx = Math.floor(x / this.chunkSize);
    const pcz = Math.floor(z / this.chunkSize);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.loaded.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch || !ch.group.visible) continue;
        const arr = ch.colliders;
        for (let j = 0; j < arr.length; j++) out.push(arr[j]);
      }
    }
    return out;
  }

  getLandmarks() {
    return this.manifest ? this.manifest.landmarks : [];
  }

  getNearestLandmark(x, z) {
    const lms = this.getLandmarks();
    let best = null;
    let bestD = Infinity;
    for (const lm of lms) {
      const d = Math.hypot(x - lm.x, z - lm.z);
      if (d < bestD) {
        bestD = d;
        best = lm;
      }
    }
    return best ? { ...best, dist: Math.round(bestD / 0.55) } : null;
  }

  // Реальное название улицы Бишкека из OpenStreetMap под машиной/игроком!
  getCurrentStreetName(x, z) {
    const pcx = Math.floor(x / this.chunkSize);
    const pcz = Math.floor(z / this.chunkSize);
    let bestName = '';
    let bestD = 38;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.loaded.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch || !ch.roadSegs) continue;
        for (const s of ch.roadSegs) {
          if (!s.name) continue;
          const d = distToSegment(x, z, s.a, s.b);
          if (d < bestD) {
            bestD = d;
            bestName = s.name;
          }
        }
      }
    }
    return bestName;
  }

  // Находит ближайшую реальную дорогу и её направление (для спавна машины строго на дороге!)
  findNearestRoadPose(x, z) {
    const pcx = Math.floor(x / this.chunkSize);
    const pcz = Math.floor(z / this.chunkSize);
    let best = null;
    let bestScore = Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const ch = this.loaded.get(`${pcx + dx}_${pcz + dz}`);
        if (!ch || !ch.roadSegs) continue;
        for (const s of ch.roadSegs) {
          const d = distToSegment(x, z, s.a, s.b);
          const priority = s.type === 'primary' ? 0.65 : s.type === 'secondary' ? 0.85 : 1.15;
          const score = d * priority;
          if (score < bestScore) {
            bestScore = score;
            const ddx = s.b[0] - s.a[0];
            const ddz = s.b[1] - s.a[1];
            const t = Math.max(0, Math.min(1, ((x - s.a[0]) * ddx + (z - s.a[1]) * ddz) / (ddx * ddx + ddz * ddz || 1)));
            best = {
              x: s.a[0] + ddx * t,
              z: s.a[1] + ddz * t,
              yaw: Math.atan2(ddx, ddz),
              name: s.name || '',
            };
          }
        }
      }
    }
    return best;
  }
}
