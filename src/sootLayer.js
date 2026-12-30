import * as THREE from 'three';

// Стираемый слой угольной сажи поверх центра Бишкека (как лунная пыль в Moon Sweepers!)
export class SootLayer {
  constructor(scene) {
    this.size = 720; // Огромный слой сажи 720x720 игровых метров (от Филармонии до ЦУМа!)
    this.texRes = 1024;
    this.gridRes = 64;

    // Маска сажи: один байт на тексель. Лёгкая загрузка в GPU даже при уборке каждый кадр
    this.mask = new Uint8Array(this.texRes * this.texRes);

    // Сетка 64x64 для точного подсчёта очищенной площади и начисления кг PM2.5
    this.grid = new Float32Array(this.gridRes * this.gridRes);
    this.totalInitialSoot = 0;
    this.currentSoot = 0;
    this.dirty = false;

    this.paintInitialSoot();

    this.texture = new THREE.DataTexture(this.mask, this.texRes, this.texRes, THREE.RedFormat, THREE.UnsignedByteType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(this.size, this.size);
    const mat = new THREE.MeshStandardMaterial({
      map: this.texture,
      transparent: true,
      roughness: 0.98,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -7,
      polygonOffsetUnits: -7,
    });
    // Маска грубая (0.7 м на пиксель). Шейдер превращает её в чёткую рваную кромку
    // с валиком грязи и комковатой поверхностью: видно, где уже убрано
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vSootXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSootXZ = (modelMatrix * vec4(position, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vSootXZ;
          float sHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
          float sNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float sFbm(vec2 p) { return sNoise(p) * 0.55 + sNoise(p * 2.3 + 7.0) * 0.28 + sNoise(p * 5.1 + 3.0) * 0.17; }
          float gSoot;`
        )
        .replace(
          '#include <map_fragment>',
          `float sMask = texture2D(map, vMapUv).r;
          float sDist = length(vViewPosition);
          float sFine = 1.0 - smoothstep(14.0, 60.0, sDist);
          float sLump = sFbm(vSootXZ * 1.7);
          float sGrain = mix(0.5, sNoise(vSootXZ * 11.0), sFine);
          gSoot = sMask + (sLump - 0.5) * 0.42 * step(0.004, sMask);
          float sAA = max(fwidth(gSoot), 0.012);
          float sCover = smoothstep(0.34 - sAA, 0.38 + sAA, gSoot);
          float sBig = sFbm(vSootXZ * 0.09);
          vec3 sCol = mix(vec3(0.060, 0.050, 0.042), vec3(0.150, 0.126, 0.104), sBig * 0.6 + sLump * 0.55);
          sCol *= 0.72 + 0.56 * sGrain;
          float sRim = smoothstep(0.36, 0.44, gSoot) * (1.0 - smoothstep(0.44, 0.62, gSoot));
          sCol = mix(sCol, vec3(0.028, 0.022, 0.018), sRim * 0.8);
          diffuseColor.rgb = sCol;
          diffuseColor.a = sCover * mix(0.86, 0.97, sLump);`
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          {
            float e = 0.07;
            float h0 = sFbm(vSootXZ * 1.7) + sNoise(vSootXZ * 11.0) * 0.12;
            float hx = sFbm((vSootXZ + vec2(e, 0.0)) * 1.7) + sNoise((vSootXZ + vec2(e, 0.0)) * 11.0) * 0.12;
            float hz = sFbm((vSootXZ + vec2(0.0, e)) * 1.7) + sNoise((vSootXZ + vec2(0.0, e)) * 11.0) * 0.12;
            vec3 wn = normalize(vec3((h0 - hx) / e * 0.16 * sFine, 1.0, (h0 - hz) / e * 0.16 * sFine));
            normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          }`
        );
    };

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.rotation.x = -Math.PI / 2;
    this.mesh.position.set(0, 0.1, 0);
    this.mesh.renderOrder = 2;
    this.mesh.receiveShadow = true;
    scene.add(this.mesh);
  }

  paintInitialSoot() {
    // Рисунок и комки сажи рисует шейдер, здесь только плотность
    this.mask.fill(210);
    // Чистая зона у «Таза-Бункера» и на стартовом отрезке проспекта Чуй, чтобы сразу видеть реальную дорогу!
    this.eraseMask(0, -12, 32, 14 / 44, (t) => 1 - t);
    for (let cx = -30; cx <= 90; cx += 14) {
      this.eraseMask(cx, 33, 14, 0.35, (t) => 1 - t);
    }

    // Инициализируем сетку
    this.totalInitialSoot = 0;
    for (let i = 0; i < this.grid.length; i++) {
      this.grid[i] = 1.0;
      this.totalInitialSoot += 1.0;
    }
    this.currentSoot = this.totalInitialSoot;
  }

  worldToTex(v) {
    return ((v + this.size / 2) / this.size) * this.texRes;
  }

  // Стирает круг; core — доля радиуса с полной силой, falloff(0..1) — сила от края ядра к краю круга
  eraseMask(wx, wz, radius, core, falloff) {
    const N = this.texRes;
    const cx = this.worldToTex(wx) - 0.5;
    const cy = N - this.worldToTex(wz) - 0.5; // строки текстуры идут снизу вверх
    const r = (radius / this.size) * N;
    const y1 = Math.min(N - 1, Math.floor(cy + r));
    const x1 = Math.min(N - 1, Math.floor(cx + r));
    for (let y = Math.max(0, Math.ceil(cy - r)); y <= y1; y++) {
      for (let x = Math.max(0, Math.ceil(cx - r)); x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d >= 1) continue;
        const t = Math.max(0, (d - core) / (1 - core));
        const i = y * N + x;
        this.mask[i] = this.mask[i] * (1 - falloff(t));
      }
    }
  }

  worldToGrid(v) {
    return Math.floor(((v + this.size / 2) / this.size) * this.gridRes);
  }

  // Стирает сажу в точке (wx, wz) радиусом radius (в игровых метрах).
  // Возвращает количество реально очищенной сажи (0..N).
  scrubAt(wx, wz, radius, strength = 1.0) {
    if (Math.abs(wx) > this.size / 2 || Math.abs(wz) > this.size / 2) return 0;

    const k = Math.min(1, strength);
    this.eraseMask(wx, wz, radius, 0.25, (t) => (t < 0.6 ? k * (1 - t * 0.58) : k * 0.65 * (1 - (t - 0.6) / 0.4)));
    this.dirty = true;

    // Обновляем учётную сетку 64x64
    const gx = this.worldToGrid(wx);
    const gz = this.worldToGrid(wz);
    const gr = Math.max(1, Math.ceil((radius / this.size) * this.gridRes));
    let removed = 0;

    for (let z = gz - gr; z <= gz + gr; z++) {
      if (z < 0 || z >= this.gridRes) continue;
      for (let x = gx - gr; x <= gx + gr; x++) {
        if (x < 0 || x >= this.gridRes) continue;
        const dx = x - gx;
        const dz = z - gz;
        if (dx * dx + dz * dz > gr * gr) continue;
        const idx = z * this.gridRes + x;
        const prev = this.grid[idx];
        if (prev > 0.02) {
          const take = Math.min(prev, strength * 0.55);
          this.grid[idx] = prev - take;
          this.currentSoot -= take;
          removed += take;
        }
      }
    }
    return removed;
  }

  getCleanRatio() {
    if (this.totalInitialSoot <= 0) return 0;
    return THREE.MathUtils.clamp(1 - this.currentSoot / this.totalInitialSoot, 0, 1);
  }

  clearAll() {
    this.mask.fill(0);
    this.grid.fill(0);
    this.currentSoot = 0;
    this.dirty = true;
    this.update();
  }

  update() {
    if (this.dirty) {
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
  }
}
