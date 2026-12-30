import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createVolumetricBeamMaterial } from './pbrTextures.js';
import { createSky, createEnvironment } from './atmosphere.js';
import { createPuffTexture } from './smog.js';
import { createSpruceGeometry } from './cityKit.js';
import { BishkekChunkManager } from './cityChunkManager.js';
import { buildBishkekExtras } from './bishkekLandmarks.js';

export const MAP_SCALE = 0.55; // Реальный 3D-Бишкек (4.6 x 3.8 км в чанках, как в Astana Drive)

// ===== ПРОЦЕДУРНЫЕ ТЕКСТУРЫ =====
function createSnowGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dfe8f1';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 10 + Math.random() * 34;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    const bright = Math.random() > 0.35;
    g.addColorStop(0, bright ? 'rgba(255,255,255,0.55)' : 'rgba(196,212,228,0.22)');
    g.addColorStop(1, 'rgba(229,238,246,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function createPlazaTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#bab4a8';
  ctx.fillRect(0, 0, 512, 512);
  const step = 32;
  for (let y = 0; y < 512; y += step) {
    for (let x = 0; x < 512; x += step) {
      const tone = 172 + Math.floor(Math.random() * 14) - ((x / step + y / step) % 2) * 9;
      ctx.fillStyle = `rgb(${tone}, ${tone - 5}, ${tone - 14})`;
      ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  ctx.strokeStyle = 'rgba(145, 55, 42, 0.28)';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 496);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 3.6);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5b700';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#1b1f26';
  for (let i = -128; i < 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 16, 0);
    ctx.lineTo(i + 144, 128);
    ctx.lineTo(i + 128, 128);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBunkerSignTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#13171d';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#f5b700';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = '#f5b700';
  ctx.font = '900 42px Rubik, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ТАЗА-БУНКЕР • ДЧВ', 256, 60);
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 21px JetBrains Mono, monospace';
  ctx.fillText('СДАТЬ САЖУ [E]  •  СНАБЖЕНИЕ [B]', 256, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLandmarkSprite(label, accent = '#f5b700') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(18, 22, 28, 0.84)';
  ctx.beginPath();
  ctx.roundRect(12, 12, 488, 72, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#f3f0e6';
  ctx.font = '800 28px Rubik, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 49);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(16, 3.0, 1);
  return sp;
}

function createKyrgyzFlagTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(0, 0, 256, 160);
  ctx.save();
  ctx.translate(128, 80);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
    ctx.lineTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.stroke();
  }
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(0, 0, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-14, -10);
  ctx.lineTo(14, 10);
  ctx.moveTo(14, -10);
  ctx.lineTo(-14, 10);
  ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStripedStackTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#d93829' : '#eae6de';
    ctx.fillRect(0, i * 32, 128, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const hash01 = (n) => {
  const s = Math.sin(n * 12.9898 + 4.1414) * 43758.5453;
  return s - Math.floor(s);
};

export function buildBishkekWorld(scene, renderer) {
  const colliders = [];
  const chimneys = [];
  const animated = {
    bunkerFan: null,
    bunkerRing: null,
    flagMesh: null,
    beacon: null,
    stackLights: [],
    snowPoints: null,
    traffic: [],
    tecPlumes: [],
    treeLights: [],
    treeStar: null,
    skyUniforms: null,
    skyDome: null,
    facadeMats: [],
    lampHalos: [],
    volumetricMats: [],
    treeGlowLight: null,
    starField: null,
    cannonMountPos: new THREE.Vector3(0, 4.9, -12),
    bunkerPos: new THREE.Vector3(0, 0, -12),
    sunLight: null,
    hemiLight: null,
    mountainsGroup: null,
  };

  // ===== НЕБО =====
  const sky = createSky();
  scene.add(sky.mesh);
  animated.skyUniforms = sky.uniforms;
  animated.skyDome = sky.mesh;

  // Звёздное небо над Ала-Тоо (проявляется вечером при чистом воздухе!)
  const starCount = 450;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.15 + Math.random() * 0.85);
    const r = 700;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 2.2,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);
  animated.starField = starField;

  function addBoxCollider(minX, maxX, minZ, maxZ, maxY) {
    colliders.push({ minX, maxX, minZ, maxZ, maxY });
  }

  // ===== ОСВЕЩЕНИЕ =====
  const hemiLight = new THREE.HemisphereLight(0xbfdcff, 0xa39a90, 1.2);
  scene.add(hemiLight);
  animated.hemiLight = hemiLight;

  // Карта теней едет за игроком: чёткие тени рядом, а не размытые на весь город
  const SHADOW_HALF = 80;
  const sunLight = new THREE.DirectionalLight(0xffffff, 3);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 380;
  sunLight.shadow.camera.left = -SHADOW_HALF;
  sunLight.shadow.camera.right = SHADOW_HALF;
  sunLight.shadow.camera.top = SHADOW_HALF;
  sunLight.shadow.camera.bottom = -SHADOW_HALF;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.06;
  scene.add(sunLight, sunLight.target);
  animated.sunLight = sunLight;

  scene.environment = createEnvironment(renderer);

  // ===== ЗАСНЕЖЕННАЯ ПОДЛОЖКА ОГРОМНОГО РЕАЛЬНОГО БИШКЕКА (7.2 x 8.1 КМ) =====
  const snowTex = createSnowGroundTexture();
  snowTex.repeat.set(300, 300);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(9200, 9200),
    new THREE.MeshStandardMaterial({
      map: snowTex,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Плитка Площади Ала-Тоо в реальном центре (0, 0)
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(82, 60),
    new THREE.MeshStandardMaterial({ map: createPlazaTexture(), roughness: 0.82 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.03, -8);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Лёгкое отражение ёлки и огней во влажной плитке площади (зеркало только под плиткой)
  const wetReflector = new Reflector(new THREE.PlaneGeometry(81, 59), {
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
    color: 0x9aa4b0,
  });
  wetReflector.rotation.x = -Math.PI / 2;
  wetReflector.position.set(0, 0.076, -8);
  scene.add(wetReflector);
  animated.wetReflector = wetReflector;
  plaza.material.transparent = true;
  plaza.material.opacity = 0.86;
  plaza.position.y = 0.088;
  plaza.renderOrder = 1;

  // ===== СУГРОБЫ У ПЛОЩАДИ АЛА-ТОО =====
  const treeSnowMat = new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.85 });

  const driftGeo = new THREE.SphereGeometry(1, 20, 12);
  const driftCoords = [
    [-25, 6, 3.2], [-24, -18, 2.8], [24, 6, 3.0], [25, -16, 2.6],
    [-10, 24, 2.5], [14, 24, 2.9], [36, 12, 3.4], [-38, 10, 3.1],
  ];
  driftCoords.forEach(([dx, dz, s], i) => {
    for (let k = 0; k < 3; k++) {
      const a = i * 1.9 + k * 2.1;
      const m = s * (1 - k * 0.24);
      const drift = new THREE.Mesh(driftGeo, treeSnowMat);
      drift.position.set(dx + Math.cos(a) * k * s * 0.6, 0.02, dz + Math.sin(a) * k * s * 0.45);
      drift.scale.set(m * 1.4, m * 0.36, m);
      drift.rotation.y = a;
      drift.castShadow = drift.receiveShadow = true;
      scene.add(drift);
    }
  });

  // ===== СТРИМИНГ РЕАЛЬНОГО 3D-БИШКЕКА (342 ЧАНКА, 37 180 ЗДАНИЙ, 2 159 ДОРОГ, 291 СВЕТОФОР) =====
  const chunkManager = new BishkekChunkManager(scene, colliders);
  animated.facadeMats.push(...chunkManager.facadeMats);

  // ===== ХРЕБЕТ КЫРГЫЗСКИЙ АЛА-ТОО =====
  const mountainsGroup = new THREE.Group();
  const hash2 = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vnoise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const a = hash2(xi, yi) + (hash2(xi + 1, yi) - hash2(xi, yi)) * fx;
    const b = hash2(xi, yi + 1) + (hash2(xi + 1, yi + 1) - hash2(xi, yi + 1)) * fx;
    return a + (b - a) * fy;
  };
  // Гребневой мультифрактал: острые хребты, а отроги спускаются от них к предгорьям
  const ridged = (x, y) => {
    let sum = 0, amp = 0.55, prev = 1;
    for (let o = 0; o < 6; o++) {
      let n = 1 - Math.abs(vnoise(x, y) * 2 - 1);
      n *= n;
      sum += n * amp * prev;
      prev = n * 0.7 + 0.3;
      x = x * 2.07 + 11.3;
      y = y * 2.07 + 4.7;
      amp *= 0.5;
    }
    return sum;
  };

  const mGeo = new THREE.PlaneGeometry(1900, 400, 300, 72);
  mGeo.rotateX(-Math.PI / 2);
  const mPos = mGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const vx = mPos.getX(i);
    const zN = (mPos.getZ(i) + 200) / 400; // 0 — предгорья, 1 — за хребтом
    const env = Math.pow(Math.sin(Math.min(1, zN * 1.25) * Math.PI * 0.5), 1.7) * (zN > 0.85 ? 1 - (zN - 0.85) * 3 : 1);
    const edge = Math.min(1, (950 - Math.abs(vx)) / 260);
    const valley = 1 - 0.34 * Math.exp(-Math.pow((vx - 60) / 70, 2)); // ущелье Ала-Арча
    const massif = 0.72 + 0.5 * vnoise(vx * 0.006 + 3.1, 7.7);
    mPos.setY(i, env * edge * valley * massif * (34 + ridged(vx * 0.0075, zN * 2.6 + 1.3) * 255) - 3);
  }
  mGeo.computeVertexNormals();
  const mNor = mGeo.attributes.normal;
  const mCol = new Float32Array(mPos.count * 3);
  const rock = new THREE.Color(0x3f4b5c);
  const foothill = new THREE.Color(0x7d8580);
  const snowC = new THREE.Color(0xf6faff);
  const mTmp = new THREE.Color();
  for (let i = 0; i < mPos.count; i++) {
    const y = mPos.getY(i);
    const flat = mNor.getY(i);
    const jitter = vnoise(mPos.getX(i) * 0.05, mPos.getZ(i) * 0.05) * 26;
    // Снег держится на пологих склонах, крутые остаются голой скалой
    const cover = THREE.MathUtils.smoothstep(y + jitter, 22, 75) * THREE.MathUtils.smoothstep(flat, 0.26, 0.56);
    mTmp.lerpColors(foothill, rock, THREE.MathUtils.smoothstep(y, 5, 60)).lerp(snowC, Math.max(cover, 0.08));
    mTmp.toArray(mCol, i * 3);
  }
  mGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
  const mountainMesh = new THREE.Mesh(
    mGeo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.7 })
  );
  mountainMesh.scale.set(3.2, 1.8, 2.2);
  mountainMesh.position.set(20, -4, 3650);
  mountainsGroup.add(mountainMesh);
  scene.add(mountainsGroup);
  animated.mountainsGroup = mountainsGroup;

  // ===== ТРУБЫ ТЭЦ БИШКЕК (НА РЕАЛЬНОМ ВОСТОКЕ БИШКЕКА) =====
  const stackMat = new THREE.MeshStandardMaterial({ map: createStripedStackTexture(), roughness: 0.8 });
  [
    { x: 1180, z: 75, h: 88, rBot: 5.0, rTop: 2.8 },
    { x: 1215, z: 95, h: 105, rBot: 5.8, rTop: 3.2 },
    { x: 1245, z: 68, h: 78, rBot: 4.6, rTop: 2.6 },
  ].forEach((s) => {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(s.rTop, s.rBot, s.h, 16), stackMat);
    stack.position.set(s.x, s.h / 2, s.z);
    scene.add(stack);
    const redBeacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff2222 })
    );
    redBeacon.position.set(s.x, s.h + 0.9, s.z);
    scene.add(redBeacon);
    animated.stackLights.push(redBeacon);
    chimneys.push({ pos: new THREE.Vector3(s.x, s.h + 1, s.z), type: 'tec' });
  });
  const tecSign = createLandmarkSprite('ТЭЦ Бишкек (Дым 4x)', '#ea580c');
  tecSign.position.set(1215, 114, 95);
  tecSign.scale.set(32, 6.0, 1);
  scene.add(tecSign);

  // ===== 3D-СТАНЦИЯ СНАБЖЕНИЯ «ТАЗА-БУНКЕР • ДЧВ» (GLB-МОДЕЛЬ) НА ПЛОЩАДИ АЛА-ТОО =====
  const bunkerGroup = new THREE.Group();
  bunkerGroup.position.copy(animated.bunkerPos);

  const bunkerLoader = new GLTFLoader();
  bunkerLoader.load(
    '/models/bunker/bunker.glb',
    (gltf) => {
      const m = gltf.scene;
      m.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      const box = new THREE.Box3().setFromObject(m);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const s = 12.6 / (Math.max(size.x, size.z) || 1);
      const pivot = new THREE.Group();
      m.position.set(-center.x, -box.min.y, -center.z);
      pivot.add(m);
      pivot.scale.setScalar(s);
      bunkerGroup.add(pivot);
    },
    undefined,
    (err) => console.error('Ошибка загрузки /models/bunker/bunker.glb:', err)
  );

  // Светящаяся вывеска «ТАЗА-БУНКЕР • ДЧВ» над входом
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 1.55),
    new THREE.MeshBasicMaterial({ map: createBunkerSignTexture() })
  );
  signMesh.position.set(0, 5.4, 4.6);
  bunkerGroup.add(signMesh);

  // Светящийся круг зоны выгрузки перед станцией снабжения
  const dropZoneRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.15, 36),
    new THREE.MeshBasicMaterial({
      color: 0xe5a00d,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    })
  );
  dropZoneRing.rotation.x = -Math.PI / 2;
  dropZoneRing.position.set(0, 0.14, 6.2);
  bunkerGroup.add(dropZoneRing);
  animated.bunkerRing = dropZoneRing;

  // Маяк в небо (чтобы всегда видеть базу снабжения в густом смоге)
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 1.0, 125, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xe5a00d,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    })
  );
  beacon.position.set(0, 64, 0);
  bunkerGroup.add(beacon);
  animated.beacon = beacon;

  const bunkerLight = new THREE.PointLight(0xffd580, 26, 34);
  bunkerLight.position.set(0, 4.8, 5.2);
  bunkerGroup.add(bunkerLight);

  scene.add(bunkerGroup);
  addBoxCollider(-6.2, 6.2, -16.8, -7.6, 6.4);

  // Знаковые 3D-детали Бишкека: юрты, остановки, колесо обозрения Панфилова, 3D-подарки и снеговики!
  const extras = buildBishkekExtras(scene, addBoxCollider);
  animated.ferrisWheel = extras.ferrisWheel;

  // ===== ФЛАГШТОК КЫРГЫЗСТАНА, МОНУМЕНТ И ФОНТАН НА ПЛОЩАДИ АЛА-ТОО =====
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.26, 26, 10),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 })
  );
  pole.position.set(16, 13, -10);
  scene.add(pole);

  const flagMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 3.9, 10, 2),
    new THREE.MeshStandardMaterial({
      map: createKyrgyzFlagTexture(),
      emissive: 0x3b0808,
      side: THREE.DoubleSide,
      roughness: 0.6,
    })
  );
  flagMesh.position.set(19.2, 23.8, -10);
  scene.add(flagMesh);
  animated.flagMesh = flagMesh;

  // Стилизованный монумент на Площади Ала-Тоо (гранитный пьедестал + бронзовая стела)
  const graniteMat = new THREE.MeshStandardMaterial({ color: 0x9c5a4c, roughness: 0.55 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 0.6, roughness: 0.38 });
  const monBase1 = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.2, 8.5), graniteMat);
  monBase1.position.set(-16, 0.6, -10);
  const monBase2 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.6, 5.2), graniteMat);
  monBase2.position.set(-16, 3.0, -10);
  const monStatue = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 1.5, 10.5, 4), bronzeMat);
  monStatue.rotation.y = Math.PI / 4;
  monStatue.position.set(-16, 10, -10);
  const monHalo = new THREE.Mesh(
    new THREE.TorusGeometry(1.5, 0.15, 12, 48),
    new THREE.MeshStandardMaterial({ color: 0xf5b700, metalness: 0.7, roughness: 0.3 })
  );
  monHalo.position.set(-16, 16.4, -10);
  // Тундук: перекрещенные дуги внутри кольца
  for (const tilt of [Math.PI / 4, -Math.PI / 4]) {
    for (const off of [-0.32, 0, 0.32]) {
      const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 2 * Math.sqrt(2.25 - off * off), 4, 8), monHalo.material);
      bar.rotation.z = tilt;
      bar.position.set(Math.cos(tilt) * off, Math.sin(tilt) * off, 0);
      monHalo.add(bar);
    }
  }
  for (const m of [monBase1, monBase2, monStatue, monHalo, pole, flagMesh]) m.castShadow = true;
  scene.add(monBase1, monBase2, monStatue, monHalo);
  addBoxCollider(-20.4, -11.6, -14.4, -5.6, 5.5);

  // ===== ГЛАВНАЯ НОВОГОДНЯЯ ЁЛКА БИШКЕКА НА ПЛОЩАДИ АЛА-ТОО! =====
  const treeGroup = new THREE.Group();
  treeGroup.position.set(0, 0, 18);

  // Праздничный красно-золотой подиум с ограждением
  const podium = new THREE.Mesh(
    new THREE.CylinderGeometry(5.8, 6.4, 1.3, 40),
    new THREE.MeshStandardMaterial({ color: 0xc23a2b, roughness: 0.6 })
  );
  podium.position.y = 0.65;
  podium.castShadow = podium.receiveShadow = true;
  treeGroup.add(podium);

  const podiumTrim = new THREE.Mesh(
    new THREE.TorusGeometry(5.95, 0.16, 10, 48),
    new THREE.MeshStandardMaterial({ color: 0xf5b700, metalness: 0.6, roughness: 0.3 })
  );
  podiumTrim.rotation.x = Math.PI / 2;
  podiumTrim.position.y = 1.3;
  treeGroup.add(podiumTrim);

  // 7 ярусов с зубчатым краем и снегом на концах веток
  const spruceDeepMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const tiers = [
    { y: 1.2, r: 5.6, h: 5.2 },
    { y: 4.2, r: 4.8, h: 4.8 },
    { y: 7.2, r: 4.05, h: 4.4 },
    { y: 10.0, r: 3.3, h: 4.0 },
    { y: 12.5, r: 2.6, h: 3.6 },
    { y: 14.9, r: 1.9, h: 3.2 },
    { y: 17.0, r: 1.25, h: 2.9 },
  ];
  const mainTree = new THREE.Mesh(
    createSpruceGeometry({ tiers, spikes: 15, trunkH: 3, trunkR: 0.7, green: 0x1f7a44, snow: 0.3 }),
    spruceDeepMat
  );
  mainTree.castShadow = true;
  mainTree.receiveShadow = true;
  treeGroup.add(mainTree);

  // Золотая гирлянда одной спиралью сверху донизу
  const garlandPts = [];
  for (let i = 0; i <= 160; i++) {
    const f = i / 160;
    const a = f * Math.PI * 13;
    const gr = (1 - f) * 4.9 + 0.5;
    garlandPts.push(new THREE.Vector3(Math.cos(a) * gr, 1.95 + f * 16.8, Math.sin(a) * gr));
  }
  treeGroup.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(garlandPts), 420, 0.05, 5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc659).multiplyScalar(1.5) })
    )
  );

  // Спираль из 65 светящихся новогодних гирлянд и шаров!
  const ornamentColors = [0xf5b700, 0x38bdf8, 0xf43f5e, 0x4ade80, 0xfef08a];
  const orbGeo = new THREE.SphereGeometry(0.24, 14, 10);
  for (let i = 0; i < 65; i++) {
    const frac = i / 65;
    const y = 2.0 + frac * 16.8;
    const r = (1 - frac) * 5.0 + 0.55;
    const angle = frac * Math.PI * 13;
    const col = ornamentColors[i % ornamentColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.3) });
    const orb = new THREE.Mesh(orbGeo, mat);
    orb.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    treeGroup.add(orb);
    animated.treeLights.push({ mesh: orb, phase: i * 0.55 });
  }

  // Сияющая золотая звезда / кыргызский тундук на макушке!
  const starGroup = new THREE.Group();
  starGroup.position.y = 20.1;
  const starCore = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  const starRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.12, 8, 18),
    new THREE.MeshBasicMaterial({ color: 0xf5b700 })
  );
  starGroup.add(starCore, starRing);
  treeGroup.add(starGroup);
  animated.treeStar = starGroup;

  // Тёплое праздничное сияние от Главной Ёлки
  const treeGlow = new THREE.PointLight(0xffd580, 26, 38);
  treeGlow.position.set(0, 8, 0);
  treeGroup.add(treeGlow);
  animated.treeGlowLight = treeGlow;

  scene.add(treeGroup);
  addBoxCollider(-6.2, 6.2, 11.8, 24.2, 20.5);

  // Домики новогодней ярмарки: двускатная снежная крыша, полосатый навес и прилавок
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa9683c, roughness: 0.85 });
  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x6d4127, roughness: 0.9 });
  const kioskWinMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc877).multiplyScalar(1.25) });
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.25, 0);
  roofShape.lineTo(0, 1.45);
  roofShape.lineTo(2.25, 0);
  roofShape.lineTo(2.25, 0.32);
  roofShape.lineTo(0, 1.85);
  roofShape.lineTo(-2.25, 0.32);
  roofShape.closePath();
  const kioskRoofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 3.3, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2,
  });
  kioskRoofGeo.translate(0, 2.72, -1.65);
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-1.8, 0);
  gableShape.lineTo(1.8, 0);
  gableShape.lineTo(0, 1.2);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 2.6, bevelEnabled: false });
  gableGeo.translate(0, 2.75, -1.3);
  const awningMats = [0xd9482f, 0xfaf6ee].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }));
  const awningGeo = new THREE.BoxGeometry(0.45, 0.06, 1.0);
  [
    { x: -12, z: 16, rot: 0.4 },
    { x: 12, z: 16, rot: -0.4 },
    { x: -11, z: 25, rot: 0.9 },
    { x: 11, z: 25, rot: -0.9 },
  ].forEach((k) => {
    const kg = new THREE.Group();
    kg.position.set(k.x, 0, k.z);
    // Прилавком к штабу, откуда приходит игрок
    kg.rotation.y = k.rot + Math.PI;
    const box = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.8, 2.6), woodMat);
    box.position.y = 1.4;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.75, 0.35, 2.75), woodDarkMat);
    plinth.position.y = 0.17;
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.05), kioskWinMat);
    win.position.set(0, 1.65, 1.32);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 0.6), woodDarkMat);
    counter.position.set(0, 1.08, 1.5);
    kg.add(box, plinth, win, counter, new THREE.Mesh(gableGeo, woodDarkMat), new THREE.Mesh(kioskRoofGeo, treeSnowMat));
    for (const px of [-1.72, 1.72]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.8, 0.16), woodDarkMat);
      post.position.set(px, 1.4, 1.32);
      kg.add(post);
    }
    for (let s = 0; s < 8; s++) {
      const strip = new THREE.Mesh(awningGeo, awningMats[s % 2]);
      strip.position.set(-1.575 + s * 0.45, 2.4, 1.72);
      strip.rotation.x = 0.42;
      kg.add(strip);
    }
    kg.traverse((o) => {
      if (o.isMesh && o.material !== kioskWinMat) o.castShadow = o.receiveShadow = true;
    });
    scene.add(kg);
    addBoxCollider(k.x - 2.1, k.x + 2.1, k.z - 2.1, k.z + 2.1, 4.2);
  });

  // Изогнутые классические бишкекские фонари с дугой и стеклянным плафоном!
  const lampPostMat = new THREE.MeshStandardMaterial({ color: 0x1b2129, metalness: 0.65, roughness: 0.35 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdf9a).multiplyScalar(1.8) });
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gctx = glowCanvas.getContext('2d');
  const ggrad = gctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  ggrad.addColorStop(0, 'rgba(255, 224, 140, 0.9)');
  ggrad.addColorStop(0.45, 'rgba(255, 196, 92, 0.32)');
  ggrad.addColorStop(1, 'rgba(255, 180, 70, 0)');
  gctx.fillStyle = ggrad;
  gctx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false });

  const lampPositions = [
    [-22, 2], [-22, -20], [22, 2], [22, -20],
    [-12, 26], [12, 26], [42, 18], [68, 18],
    [88, 4], [88, 28], [88, -22], [-46, 18],
  ];
  const lampVolMat = createVolumetricBeamMaterial(0xffd27d, 0.18);
  animated.volumetricMats.push(lampVolMat);
  const lampConeGeo = new THREE.ConeGeometry(3.4, 6.2, 14, 1, true);
  lampConeGeo.translate(0, -3.1, 0);

  lampPositions.forEach(([lx, lz]) => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 1.1, 8), lampPostMat);
    base.position.set(lx, 0.55, lz);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 5.4, 8), lampPostMat);
    post.position.set(lx, 3.6, lz);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.06, 8, 14, Math.PI), lampPostMat);
    arch.position.set(lx + (lx < 0 ? 0.65 : -0.65), 6.2, lz);
    const lanternX = lx + (lx < 0 ? 1.3 : -1.3);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), bulbMat);
    bulb.position.set(lanternX, 6.05, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.22, 10), lampPostMat);
    cap.position.set(lanternX, 6.32, lz);
    const halo = new THREE.Sprite(glowMat);
    halo.position.set(lanternX, 6.05, lz);
    halo.scale.set(4.2, 4.2, 1);

    // Volumetric Light: объёмный луч фонаря в дожде и снеге!
    const volCone = new THREE.Mesh(lampConeGeo, lampVolMat);
    volCone.position.set(lanternX, 6.0, lz);

    base.castShadow = post.castShadow = arch.castShadow = true;
    scene.add(base, post, arch, bulb, cap, halo, volCone);
    animated.lampHalos.push(halo);
  });

  // Дым из труб ТЭЦ: мягкие клубы, которые растут и тают
  const plumeTex = createPuffTexture();
  for (let i = 0; i < 27; i++) {
    const ch = chimneys[i % Math.max(1, chimneys.length)];
    if (!ch) continue;
    const plume = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: plumeTex, color: 0x8d8074, transparent: true, depthWrite: false })
    );
    plume.material.rotation = i * 1.7;
    plume.position.copy(ch.pos);
    scene.add(plume);
    animated.tecPlumes.push({ mesh: plume, origin: ch.pos.clone(), phase: (i / 27) * 10 });
  }

  // ===== ЗИМНИЙ СНЕГОПАД (НАСТОЯЩИЕ СНЕЖИНКИ) =====
  const flakeCanvas = document.createElement('canvas');
  flakeCanvas.width = 32;
  flakeCanvas.height = 32;
  const fctx = flakeCanvas.getContext('2d');
  const fgrad = fctx.createRadialGradient(16, 16, 2, 16, 16, 15);
  fgrad.addColorStop(0, 'rgba(255,255,255,1)');
  fgrad.addColorStop(0.6, 'rgba(235,245,255,0.75)');
  fgrad.addColorStop(1, 'rgba(255,255,255,0)');
  fctx.fillStyle = fgrad;
  fctx.fillRect(0, 0, 32, 32);
  const flakeTex = new THREE.CanvasTexture(flakeCanvas);

  const snowCount = 1500;
  const snowPositions = new Float32Array(snowCount * 3);
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (Math.random() - 0.5) * 360;
    snowPositions[i * 3 + 1] = Math.random() * 55;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 320;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: flakeTex,
    color: 0xd8d2ca,
    size: 0.72,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);
  animated.snowPoints = snowPoints;

  // ===== ДИНАМИЧЕСКАЯ АТМОСФЕРА (СМОГ 480 -> 15 AQI + ЦИКЛ ДНЯ И НОЧИ) =====
  const C = (hex) => new THREE.Color(hex);
  // top — зенит, haze — горизонт и туман (один цвет, чтобы дальние планы растворялись без шва)
  const DAY = { top: C(0x2f7fd6), haze: C(0xb9d9ee), sun: C(0xfff0d2), sky: C(0xbfdcff) };
  const SUNSET = { top: C(0x4a5794), haze: C(0xf0a272), sun: C(0xffa25c), sky: C(0xc9a4b8) };
  const NIGHT = { top: C(0x0a1430), haze: C(0x25385f), sun: C(0x9dbdf0), sky: C(0x6484c4) };
  const SMOG = { top: C(0x9c8c76), haze: C(0xb39c7c), sun: C(0xffa24f), sky: C(0xd8c4a4) };
  const cur = { top: C(0), haze: C(0), sun: C(0), sky: C(0) };
  const mixPal = (a, b, k) => {
    for (const key of Object.keys(cur)) cur[key].lerpColors(a[key], b[key], k);
  };
  const ashColor = C(0x9a8d7c);
  const crispSnowColor = C(0xffffff);
  const tmpColor = C(0);

  scene.fog = new THREE.FogExp2(0xb39c7c, 0.02);
  const sunDir = new THREE.Vector3();
  const shRight = new THREE.Vector3();
  const shUp = new THREE.Vector3();
  const shFocus = new THREE.Vector3();
  const WORLD_UP = new THREE.Vector3(0, 1, 0);

  // dayPhase: 0.0 = Утро, 0.25 = День, 0.55 = Закат над Ала-Тоо, 0.80 = Вечер/Ночь
  // focus — точка, вокруг которой держим чёткую карту теней (камера)
  function updateAtmosphere(cleanRatio, hasLidarMask, dayPhase = 0.25, focus = null) {
    const p = ((dayPhase % 1) + 1) % 1;
    const { lerp, smoothstep } = THREE.MathUtils;

    let night = 0;
    let elev;
    if (p < 0.15) {
      const k = p / 0.15;
      mixPal(SUNSET, DAY, k);
      elev = lerp(0.16, 0.62, k);
    } else if (p < 0.48) {
      mixPal(DAY, DAY, 0);
      elev = 0.62 + Math.sin(((p - 0.15) / 0.33) * Math.PI) * 0.16;
    } else if (p < 0.58) {
      const k = (p - 0.48) / 0.1;
      mixPal(DAY, SUNSET, k);
      elev = lerp(0.62, 0.22, k);
      night = k * 0.25;
    } else if (p < 0.68) {
      const k = (p - 0.58) / 0.1;
      mixPal(SUNSET, NIGHT, k);
      elev = lerp(0.22, 0.6, smoothstep(k, 0.5, 1));
      night = 0.25 + k * 0.75;
    } else if (p < 0.9) {
      mixPal(NIGHT, NIGHT, 0);
      elev = 0.6;
      night = 1;
    } else {
      const k = (p - 0.9) / 0.1;
      mixPal(NIGHT, SUNSET, k);
      elev = lerp(0.6, 0.16, k);
      night = 1 - k;
    }

    // Солнце идёт с востока на запад и почти всегда светит сбоку: длинные тени и рельеф фасадов
    const east = p < 0.7 ? Math.tanh((0.36 - p) * 7) : lerp(-1, 1, smoothstep(p, 0.72, 0.96));
    sunDir.set(east, elev, 0.42).normalize();

    const clean = cleanRatio;
    const dim = 1 - night * 0.72;
    const u = animated.skyUniforms;
    tmpColor.copy(SMOG.haze).multiplyScalar(dim);
    const haze = scene.fog.color.lerpColors(tmpColor, cur.haze, clean);
    u.bottomColor.value.copy(haze);
    tmpColor.copy(SMOG.top).multiplyScalar(dim);
    u.topColor.value.lerpColors(tmpColor, cur.top, clean);
    u.sunColor.value.lerpColors(SMOG.sun, cur.sun, clean);
    u.sunDir.value.copy(sunDir);
    u.uClean.value = clean;
    u.uNight.value = night;

    scene.fog.density = lerp(0.0185, 0.00085, Math.pow(clean, 0.6)) * (hasLidarMask ? 0.72 : 1);

    sunLight.color.copy(u.sunColor.value);
    sunLight.intensity = lerp(lerp(1.9, 3.7, clean), 0.85, night);
    hemiLight.color.lerpColors(SMOG.sky, cur.sky, clean);
    hemiLight.intensity = lerp(lerp(1.5, 0.62, clean), 0.7, night);
    scene.environmentIntensity = lerp(lerp(0.35, 0.36, clean), 0.14, night);
    snowMat.color.lerpColors(ashColor, crispSnowColor, clean).multiplyScalar(1 - night * 0.45);

    if (focus) {
      // Привязка к сетке текселей в плоскости света: края теней не дрожат при ходьбе
      const texel = (SHADOW_HALF * 2) / sunLight.shadow.mapSize.x;
      shRight.crossVectors(WORLD_UP, sunDir).normalize();
      shUp.crossVectors(sunDir, shRight);
      const a = Math.round(focus.dot(shRight) / texel) * texel;
      const b = Math.round(focus.dot(shUp) / texel) * texel;
      shFocus.copy(sunDir).multiplyScalar(focus.dot(sunDir)).addScaledVector(shRight, a).addScaledVector(shUp, b);
      sunLight.target.position.copy(shFocus);
    }
    sunLight.position.copy(sunLight.target.position).addScaledVector(sunDir, 190);

    // Окна и вывески загораются с сумерками; в плотном смоге часть света горит и днём
    const gloom = Math.max(night, (1 - clean) * 0.4);
    for (const m of animated.facadeMats) m.emissiveIntensity = lerp(0, 1.5, gloom);
    const haloScale = lerp(1.2, 4.4, gloom);
    for (const h of animated.lampHalos) h.scale.set(haloScale, haloScale, 1);
    for (const vm of animated.volumetricMats) vm.uniforms.uOpacity.value = lerp(0, 0.3, gloom);
    if (animated.treeGlowLight) animated.treeGlowLight.intensity = lerp(4, 120, gloom);
    if (animated.starField) animated.starField.material.opacity = night * clean * 0.9;
  }

  function animateWorld(dt, time) {
    animated.skyUniforms.uTime.value = time;
    if (animated.bunkerFan) animated.bunkerFan.rotation.z -= dt * 5.2;
    if (animated.bunkerRing) {
      const pulse = 1 + Math.sin(time * 3.2) * 0.05;
      animated.bunkerRing.scale.set(pulse, pulse, 1);
    }
    if (animated.flagMesh) {
      const pos = animated.flagMesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const wave = Math.sin(time * 4.5 + x * 0.85) * 0.26 * ((x + 3.2) / 6.4);
        pos.setZ(i, wave);
      }
      pos.needsUpdate = true;
    }
    const blinkOn = Math.sin(time * 4.5) > 0;
    for (const light of animated.stackLights) light.visible = blinkOn;

    // Мерцание гирлянд, вращение звезды на Главной Ёлке и Колеса обозрения в парке Панфилова!
    if (animated.treeStar) animated.treeStar.rotation.y += dt * 1.4;
    if (animated.ferrisWheel) animated.ferrisWheel.rotation.z += dt * 0.14;
    for (const tl of animated.treeLights) {
      const s = 0.8 + Math.sin(time * 4.2 + tl.phase) * 0.35;
      tl.mesh.scale.setScalar(s);
    }

    // Движение трафика по Бишкеку
    for (const car of animated.traffic) {
      car.mesh.position.x += car.dir * car.speed * dt;
      if (car.dir > 0 && car.mesh.position.x > car.maxX) car.mesh.position.x = car.minX;
      if (car.dir < 0 && car.mesh.position.x < car.minX) car.mesh.position.x = car.maxX;
    }

    // Дым из труб ТЭЦ Бишкек
    for (const pl of animated.tecPlumes) {
      const t = ((time * 0.85 + pl.phase) % 10) / 10;
      pl.mesh.position.set(
        pl.origin.x - t * 28,
        pl.origin.y + t * 42,
        pl.origin.z + t * 18
      );
      pl.mesh.scale.setScalar(9 + t * 34);
      pl.mesh.material.opacity = 0.75 * Math.min(1, t * 8) * (1 - t);
    }

    for (const vm of animated.volumetricMats) {
      vm.uniforms.uTime.value = time;
    }

    if (animated.snowPoints) {
      const arr = animated.snowPoints.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= dt * 2.2;
        arr[i] += Math.sin(time + i) * dt * 0.35;
        if (arr[i + 1] < 0) arr[i + 1] = 48;
      }
      animated.snowPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  function updateCityStreaming(px, pz, elapsed) {
    chunkManager.update(px, pz, elapsed);
    // Снегопад следует за игроком по всему 4x4 км Бишкеку!
    if (animated.snowPoints) {
      animated.snowPoints.position.set(px, 0, pz);
    }
  }

  function getCollidersNear(x, z) {
    return chunkManager.getCollidersNear(x, z);
  }

  function getGroundHeight(x, z) {
    return chunkManager.getGroundHeight ? chunkManager.getGroundHeight(x, z) : 0;
  }

  updateAtmosphere(0, false);

  return {
    colliders,
    chimneys,
    animated,
    chunkManager,
    getCollidersNear,
    getGroundHeight,
    updateCityStreaming,
    updateAtmosphere,
    animateWorld,
  };
}
