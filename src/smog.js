import * as THREE from 'three';
import { SMOG_TYPES } from './config.js';

// Клуб дыма: фрактальный шум с мягким краем и подсветкой сверху
export function createPuffTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const G = 64;
  const lattice = Float32Array.from({ length: G * G }, () => Math.random());
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => lattice[(j % G) * G + (i % G)];
    const a = at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx;
    const b = at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx;
    return a * (1 - fy) + b * fy;
  };
  const fbm = (x, y) =>
    noise(x, y) * 0.5 + noise(x * 2.1 + 9, y * 2.1 + 3) * 0.27 + noise(x * 4.3 + 5, y * 4.3 + 7) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = (x / S) * 2 - 1;
      const v = (y / S) * 2 - 1;
      const n = fbm(u * 2.4 + 6, v * 2.4 + 6);
      const d = Math.hypot(u, v) + (0.5 - n) * 0.75;
      const a = 1 - THREE.MathUtils.smoothstep(d, 0.18, 0.86);
      const edge = 1 - THREE.MathUtils.smoothstep(Math.hypot(u, v), 0.72, 0.98);
      const lum = THREE.MathUtils.clamp(0.72 + (n - 0.5) * 1.3 - v * 0.2, 0, 1) * 255;
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = lum;
      img.data[i + 3] = a * edge * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}

// Весь смог рисуется одним вызовом: три повёрнутых к камере клуба на каждую тучу
const LAYERS = [
  [0, 0, 0, 3.2, 1.0],
  [0.55, 0.25, 0.35, 2.6, 0.85],
  [-0.5, -0.1, -0.3, 2.45, 0.85],
];

class SmogRenderer {
  constructor(scene, capacity) {
    const quad = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    const attr = (name, size) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.iPos = attr('iPos', 4); // xyz + размер
    this.iCol = attr('iCol', 4); // rgb + плотность
    this.iRot = attr('iRot', 1);
    this.capacity = capacity;
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        { map: { value: null }, uLight: { value: 1 } },
      ]),
      fog: true,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec4 iPos;
        attribute vec4 iCol;
        attribute float iRot;
        varying vec2 vUv;
        varying vec4 vCol;
        varying float vLift;
        varying float vNear;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vCol = iCol;
          float c = cos(iRot), s = sin(iRot);
          vec2 p = mat2(c, s, -s, c) * position.xy * iPos.w * vec2(1.0, 0.84);
          vec4 mvPosition = viewMatrix * vec4(iPos.xyz, 1.0);
          mvPosition.xy += p;
          vNear = -mvPosition.z;
          vLift = dot(vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]), mvPosition.xyz) + cameraPosition.y;
          #include <fog_vertex>
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D map;
        uniform float uLight;
        varying vec2 vUv;
        varying vec4 vCol;
        varying float vLift;
        varying float vNear;
        #include <fog_pars_fragment>
        void main() {
          vec4 t = texture2D(map, vUv);
          // Мягко гаснет у земли и вплотную к камере — без резких срезов
          float a = t.a * vCol.a * smoothstep(-0.1, 1.5, vLift) * smoothstep(0.6, 3.2, vNear);
          if (a < 0.004) discard;
          gl_FragColor = vec4(vCol.rgb * (0.45 + 0.85 * t.r) * uLight, a);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.mat.uniforms.map.value = createPuffTexture();
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);
    this.order = [];
  }

  sync(puffs, camera, time, fogColor) {
    const { x: cx, y: cy, z: cz } = camera.position;
    const order = this.order;
    order.length = 0;
    for (const p of puffs) {
      const q = p.mesh.position;
      p.sortD = (q.x - cx) ** 2 + (q.y - cy) ** 2 + (q.z - cz) ** 2;
      order.push(p);
    }
    order.sort((a, b) => b.sortD - a.sortD);
    let n = 0;
    for (const p of order) {
      const q = p.mesh.position;
      const s = p.baseScale * p.mesh.scale.x;
      for (let k = 0; k < LAYERS.length && n < this.capacity; k++, n++) {
        const [ox, oy, oz, size, dens] = LAYERS[k];
        this.iPos.setXYZW(n, q.x + ox * s, q.y + oy * s, q.z + oz * s, size * s);
        this.iCol.setXYZW(n, p.tint.r, p.tint.g, p.tint.b, dens * p.density);
        this.iRot.setX(n, p.phase + k * 2.1 + time * (k % 2 ? 0.07 : -0.05));
      }
    }
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    for (const a of [this.iPos, this.iCol, this.iRot]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
    const lum = fogColor.r * 0.2126 + fogColor.g * 0.7152 + fogColor.b * 0.0722;
    this.mat.uniforms.uLight.value = THREE.MathUtils.clamp(lum / 0.34, 0.16, 1.25);
  }
}

export class SmogSystem {
  constructor(scene, chimneys) {
    this.scene = scene;
    this.chimneys = chimneys;
    this.puffs = [];
    this.bursts = [];
    this.grenades = [];
    this.initialTotal = 0;

    this.puffGeo = new THREE.DodecahedronGeometry(1, 0);
    this.tints = {};
    for (const [key, cfg] of Object.entries(SMOG_TYPES)) this.tints[key] = new THREE.Color(cfg.color);
    // Светящееся ядро только у редкого сгустка — его видно издалека
    this.rareCoreMat = new THREE.MeshStandardMaterial({
      color: SMOG_TYPES.rare.color,
      emissive: SMOG_TYPES.rare.color,
      emissiveIntensity: 1.6,
      flatShading: true,
      roughness: 0.4,
    });

    this.populateBishkek();
    this.renderer = new SmogRenderer(scene, this.puffs.length * 3 + 120);
  }

  spawnPuff(typeKey, x, y, z) {
    const cfg = SMOG_TYPES[typeKey];
    const baseScale = cfg.scale[0] + Math.random() * (cfg.scale[1] - cfg.scale[0]);

    const group = new THREE.Group();
    group.position.set(x, y, z);

    // Сами клубы рисует SmogRenderer; в группе остаётся только ядро редкого сгустка
    const core = new THREE.Mesh(this.puffGeo, this.rareCoreMat);
    core.scale.setScalar(baseScale * 0.3);
    core.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    if (typeKey === 'rare') group.add(core);

    this.scene.add(group);

    const puff = {
      typeKey,
      cfg,
      mesh: group,
      core,
      baseScale,
      hp: cfg.hp,
      maxHp: cfg.hp,
      originY: y,
      tint: this.tints[typeKey].clone().multiplyScalar(0.88 + Math.random() * 0.24),
      density: typeKey === 'regular' ? 0.72 : 0.86,
      phase: Math.random() * Math.PI * 2,
      alive: true,
    };
    this.puffs.push(puff);
    return puff;
  }

  populateBishkek() {
    // Оптимизировано для стабильных 60 FPS при Planar Reflections + Bloom + Volumetric Light!
    // 1. Площадь Ала-Тоо (стартовая зона — 110 плотных облаков)
    for (let i = 0; i < 110; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 8 + Math.random() * 65;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist - 4;
      this.spawnPuff('regular', x, 1.4 + Math.random() * 5.0, z);
    }

    // 2. Бульвар Эркиндик, Дубовый парк, ЦУМ и ГУМ (восток — 140 облаков)
    for (let i = 0; i < 140; i++) {
      const x = 45 + Math.random() * 340;
      const z = -220 + Math.random() * 360;
      const type = Math.random() < 0.14 ? 'rare' : 'coal';
      this.spawnPuff(type, x, 1.5 + Math.random() * 6.8, z);
    }

    // 3. Киевская, Московская, Боконбаева и Агропром (юг — 140 облаков)
    for (let i = 0; i < 140; i++) {
      const x = -320 + Math.random() * 640;
      const z = 45 + Math.random() * 270;
      const type = Math.random() < 0.2 ? 'rare' : Math.random() < 0.65 ? 'coal' : 'regular';
      this.spawnPuff(type, x, 1.4 + Math.random() * 6.0, z);
    }

    // 4. Филармония, пр. Манаса, Парк Панфилова и Жибек Жолу (запад/север — 140 облаков)
    for (let i = 0; i < 140; i++) {
      const x = -380 + Math.random() * 440;
      const z = -310 + Math.random() * 360;
      const type = Math.random() < 0.15 ? 'rare' : 'coal';
      this.spawnPuff(type, x, 1.6 + Math.random() * 7.0, z);
    }

    // 5. Восточный сектор ТЭЦ Бишкек (эндгейм — 160 мега-туч ТЭЦ!)
    for (let i = 0; i < 160; i++) {
      const x = 160 + Math.random() * 320;
      const z = -300 + Math.random() * 480;
      const type = Math.random() < 0.16 ? 'rare' : 'tec';
      this.spawnPuff(type, x, 2.2 + Math.random() * 12.0, z);
    }

    this.initialTotal = this.puffs.length; // 690 плотных облаков — супер плавный FPS!
    this.emitTimer = 0;
  }

  getRemainingCount() {
    return this.puffs.length;
  }

  getCleanRatio() {
    if (this.initialTotal === 0) return 1;
    return THREE.MathUtils.clamp(1 - this.puffs.length / this.initialTotal, 0, 1);
  }

  getAQI() {
    return Math.round(THREE.MathUtils.lerp(480, 15, this.getCleanRatio()));
  }

  clearAll() {
    for (const p of this.puffs) {
      p.alive = false;
      this.scene.remove(p.mesh);
    }
    this.puffs.length = 0;
  }

  // Вызывается каждый кадр после расстановки камеры
  render(camera, time) {
    this.renderer.sync(this.puffs, camera, time, this.scene.fog.color);
  }

  damageAndPull(puff, damage, targetPos, pullSpeed, dt) {
    if (!puff.alive) return false;
    puff.hp -= damage * dt;

    const dir = new THREE.Vector3().subVectors(targetPos, puff.mesh.position);
    const dist = dir.length();
    if (dist > 0.4) {
      dir.normalize();
      puff.mesh.position.addScaledVector(dir, Math.min(dist, pullSpeed * dt));
    }

    const ratio = THREE.MathUtils.clamp(puff.hp / puff.maxHp, 0.2, 1);
    puff.mesh.scale.setScalar(ratio);
    puff.core.rotation.y += dt * 9;

    if (puff.hp <= 0) {
      this.removePuff(puff, targetPos);
      return true;
    }
    return false;
  }

  removePuff(puff, burstPos) {
    if (!puff.alive) return;
    puff.alive = false;
    this.scene.remove(puff.mesh);
    const idx = this.puffs.indexOf(puff);
    if (idx !== -1) this.puffs.splice(idx, 1);
    this.spawnBurst(burstPos || puff.mesh.position, puff.typeKey === 'rare' ? 0xc084fc : 0x38bdf8, 1.9);
  }

  spawnBurst(pos, colorHex, maxRadius = 2.5) {
    const geo = new THREE.SphereGeometry(0.4, 10, 10);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    this.bursts.push({ mesh, age: 0, life: 0.36, maxRadius });
  }

  throwOzoneGrenade(origin, direction) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    mesh.position.copy(origin);
    this.scene.add(mesh);
    const vel = direction.clone().multiplyScalar(24);
    vel.y += 5.5;
    this.grenades.push({ mesh, vel, age: 0 });
  }

  update(dt, time, onGrenadeCollect) {
    // Живые выбросы от незаглушённых труб ТЭЦ (пока игрок не наденет на них фильтры!)
    this.emitTimer = (this.emitTimer || 0) + dt;
    if (this.emitTimer >= 16 && this.puffs.length > 0 && this.puffs.length < this.initialTotal) {
      this.emitTimer = 0;
      for (const ch of this.chimneys) {
        if (ch.capped) continue;
        this.spawnPuff(
          'tec',
          ch.pos.x - 15 - Math.random() * 40,
          3.0 + Math.random() * 7.0,
          ch.pos.z + 15 + Math.random() * 40
        );
      }
    }

    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      p.mesh.position.y += Math.sin(time * 1.4 + p.phase) * dt * 0.25;
      p.core.rotation.x += dt * 0.45;
      p.core.rotation.y += dt * 0.65;
    }

    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.age += dt;
      g.vel.y -= 18 * dt;
      g.mesh.position.addScaledVector(g.vel, dt);

      if (g.mesh.position.y <= 0.5 || g.age > 1.8) {
        const boomPos = g.mesh.position.clone();
        boomPos.y = Math.max(0.8, boomPos.y);
        this.scene.remove(g.mesh);
        this.grenades.splice(i, 1);

        this.spawnBurst(boomPos, 0x38bdf8, 18);
        const radiusSq = 18 * 18;
        let totalValue = 0;
        let cleared = 0;
        for (let j = this.puffs.length - 1; j >= 0; j--) {
          const p = this.puffs[j];
          if (p.mesh.position.distanceToSquared(boomPos) <= radiusSq) {
            totalValue += p.cfg.value;
            cleared++;
            this.removePuff(p, p.mesh.position);
          }
        }
        if (onGrenadeCollect) onGrenadeCollect(cleared, totalValue);
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.age += dt;
      const t = b.age / b.life;
      if (t >= 1) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.bursts.splice(i, 1);
      } else {
        b.mesh.scale.setScalar(1 + t * b.maxRadius * 2.2);
        b.mesh.material.opacity = (1 - t) * 0.65;
      }
    }
  }
}
