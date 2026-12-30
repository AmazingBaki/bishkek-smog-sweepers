import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 5 кардинально разных по силуэту и цвету 3D-инструментов смогочистителя!
export const GUN_CONFIGS = [
  {
    level: 0,
    url: null, // Ур. 1: уникальный ручной веер «Мэрия-1» (дерево + лепестки + жёлтая лента)
    scale: 1.0,
    zOff: 0,
    isFan: true,
    palette: { dark: '#3b2416', mid: '#f07a1e', light: '#e8c18e', accent: '#facc15' },
  },
  {
    level: 1,
    url: '/models/guns/blaster-h.glb', // Ур. 2: советский пылесос «Буран-1984» с хромированным раструбом и манометром
    scale: 0.92,
    zOff: -0.05,
    palette: { dark: '#182433', mid: '#0ea5e9', light: '#e2eef8', accent: '#f5b700' },
  },
  {
    level: 2,
    url: '/models/guns/blaster-d.glb', // Ур. 3: «Ала-Тоо Про» — изумрудный корпус + прозрачная HEPA-колба сверху + кольцо
    scale: 0.98,
    zOff: -0.08,
    palette: { dark: '#102420', mid: '#10b981', light: '#dffaf0', accent: '#38bdf8' },
  },
  {
    level: 3,
    url: '/models/guns/blaster-m.glb', // Ур. 4: «Тайфун-HEPA» — кобальт + жёлтый + двойные боковые турбины-вентиляторы!
    scale: 1.06,
    zOff: -0.1,
    palette: { dark: '#151c2e', mid: '#2563eb', light: '#facc15', accent: '#38bdf8' },
  },
  {
    level: 4,
    url: '/models/guns/blaster-q.glb', // Ур. 5: «Тянь-Шань X» — чёрный карбон + золото + гигантский гироскоп-аннигилятор!
    scale: 1.14,
    zOff: -0.12,
    palette: { dark: '#11141a', mid: '#f5b700', light: '#38bdf8', accent: '#fef08a' },
  },
];

const loader = new GLTFLoader();
const rawGltfPromises = new Map();
const styledTextures = new Map();
const previewUrls = new Map();
let baseColormapPromise = null;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function loadBaseColormap() {
  if (!baseColormapPromise) {
    baseColormapPromise = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = '/models/guns/Textures/colormap.png';
    });
  }
  return baseColormapPromise;
}

async function getStyledTexture(level) {
  if (styledTextures.has(level)) return styledTextures.get(level);
  const cfg = GUN_CONFIGS[level] || GUN_CONFIGS[1];
  const baseImg = await loadBaseColormap();

  const c = document.createElement('canvas');
  const w = baseImg ? baseImg.width : 256;
  const h = baseImg ? baseImg.height : 256;
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  if (baseImg) {
    ctx.drawImage(baseImg, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const cDark = hexToRgb(cfg.palette.dark);
    const cMid = hexToRgb(cfg.palette.mid);
    const cLight = hexToRgb(cfg.palette.light);
    const cAcc = hexToRgb(cfg.palette.accent);

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      let out;
      if (sat > 0.25) out = lum > 0.55 ? cAcc : cMid;
      else if (lum < 0.36) out = cDark;
      else if (lum < 0.68) out = cMid;
      else out = cLight;

      d[i] = out[0];
      d[i + 1] = out[1];
      d[i + 2] = out[2];
    }
    ctx.putImageData(imgData, 0, 0);
  } else {
    ctx.fillStyle = cfg.palette.mid;
    ctx.fillRect(0, 0, w, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.needsUpdate = true;
  styledTextures.set(level, tex);
  return tex;
}

function loadRawGltf(url) {
  if (!rawGltfPromises.has(url)) {
    rawGltfPromises.set(
      url,
      new Promise((resolve, reject) => {
        loader.load(url, (gltf) => resolve(gltf.scene), undefined, reject);
      })
    );
  }
  return rawGltfPromises.get(url);
}

function buildStarterFan() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7c4d2b, roughness: 0.72 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xf07a1e, roughness: 0.4, metalness: 0.2 });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe6ba82, roughness: 0.78 });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.32, 12), wood);
  handle.position.set(0, -0.06, 0);
  g.add(handle);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 8, 16), amber);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.09, 0);
  g.add(collar);

  for (let i = -3; i <= 3; i++) {
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.013, 0.26, 6), bladeMat);
    blade.scale.set(1, 1, 0.22);
    const angle = i * 0.23;
    blade.rotation.z = angle;
    blade.position.set(-Math.sin(angle) * 0.14, 0.1 + Math.cos(angle) * 0.14, 0);
    g.add(blade);
  }

  const arc = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.013, 8, 18, Math.PI * 0.58), amber);
  arc.position.set(0, 0.1, 0.012);
  arc.rotation.z = Math.PI * 0.21;
  g.add(arc);
  return g;
}

// Собирает уникальную 3D-модель для каждого уровня (0..4) с фирменными модулями!
export async function buildStyledGun(level) {
  const safe = Math.max(0, Math.min(level, GUN_CONFIGS.length - 1));
  const cfg = GUN_CONFIGS[safe];

  if (cfg.isFan) {
    return { group: buildStarterFan(), spinPart: null, cfg };
  }

  const [rawScene, tex] = await Promise.all([loadRawGltf(cfg.url), getStyledTexture(safe)]);
  const group = new THREE.Group();
  const gun = rawScene.clone(true);

  const bodyMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.34,
    metalness: 0.38,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd8e2ec, roughness: 0.18, metalness: 0.88 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1b222c, roughness: 0.45, metalness: 0.65 });
  const cyanGlow = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });
  const goldGlow = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xd97706,
    emissiveIntensity: 1.25,
    roughness: 0.22,
    metalness: 0.65,
  });

  gun.traverse((o) => {
    if (o.isMesh) {
      o.material = bodyMat;
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });
  group.add(gun);

  let spinPart = null;

  if (safe === 1) {
    // Ур. 2 «Буран-1984»: большой хромированный раструб пылесоса + манометр сверху!
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.045, 0.22, 18, 1, true), chromeMat);
    funnel.rotation.x = Math.PI / 2;
    funnel.position.set(0, 0.04, 0.38);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 8, 18), goldGlow);
    rim.position.set(0, 0.04, 0.49);
    const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 16), goldGlow);
    gauge.position.set(0, 0.16, 0.02);
    group.add(funnel, rim, gauge);
  } else if (safe === 2) {
    // Ур. 3 «Ала-Тоо Про»: прозрачная светящаяся HEPA-колба сверху + вращающееся изумрудно-голубое кольцо!
    const canister = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.28, 16),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.6, transparent: true, opacity: 0.78, roughness: 0.1 })
    );
    canister.rotation.x = Math.PI / 2;
    canister.position.set(0, 0.165, 0.05);
    const capF = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.03, 16), darkMetal);
    capF.rotation.x = Math.PI / 2;
    capF.position.set(0, 0.165, 0.19);
    const capB = capF.clone();
    capB.position.z = -0.09;
    group.add(canister, capF, capB);

    spinPart = new THREE.Group();
    spinPart.position.set(0, 0.04, 0.42);
    spinPart.add(new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.016, 10, 24), cyanGlow));
    for (let k = 0; k < 4; k++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.018, 0.018), chromeMat);
      blade.rotation.z = (k * Math.PI) / 4;
      spinPart.add(blade);
    }
    group.add(spinPart);
  } else if (safe === 3) {
    // Ур. 4 «Тайфун-HEPA»: двойные боковые турбинные движки + жёлто-синий кожух + мощный пропеллер!
    [-0.145, 0.145].forEach((sx) => {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.34, 14), darkMetal);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(sx, 0.03, 0.14);
      const podRing = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.012, 8, 16), goldGlow);
      podRing.position.set(sx, 0.03, 0.31);
      group.add(pod, podRing);
    });
    spinPart = new THREE.Group();
    spinPart.position.set(0, 0.04, 0.4);
    spinPart.add(new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 10, 24), cyanGlow));
    for (let k = 0; k < 6; k++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.022, 0.015), goldGlow);
      fin.rotation.z = (k * Math.PI) / 6;
      spinPart.add(fin);
    }
    group.add(spinPart);
  } else if (safe === 4) {
    // Ур. 5 «Тянь-Шань X»: эндгейм золотой гироскоп-аннигилятор с 2 перекрещенными светящимися кольцами и энергоядром!
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), cyanGlow);
    core.position.set(0, 0.17, 0.08);
    group.add(core);

    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, 0.56), goldGlow);
    railL.position.set(-0.11, 0.05, 0.2);
    const railR = railL.clone();
    railR.position.x = 0.11;
    group.add(railL, railR);

    spinPart = new THREE.Group();
    spinPart.position.set(0, 0.05, 0.44);
    const ringOuter = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.02, 10, 28), goldGlow);
    const ringInner = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.016, 10, 24), cyanGlow);
    ringInner.rotation.y = Math.PI / 3;
    spinPart.add(ringOuter, ringInner);
    group.add(spinPart);
  }

  return { group, spinPart, cfg };
}

// Офлайн-рендер 3D-превью всех 5 пушек для карточек магазина «ДЧВ MARKET»
let previewGenPromise = null;
export function ensureGunPreviews(onReady) {
  if (previewUrls.size === GUN_CONFIGS.length) {
    if (onReady) onReady(previewUrls);
    return Promise.resolve(previewUrls);
  }
  if (previewGenPromise) {
    if (onReady) previewGenPromise.then(onReady);
    return previewGenPromise;
  }

  previewGenPromise = (async () => {
    const offRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    offRenderer.setSize(160, 160);
    offRenderer.setPixelRatio(1);
    offRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    offRenderer.toneMappingExposure = 1.2;

    const sc = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(35, 1, 0.05, 20);
    cam.position.set(0.76, 0.34, 0.76);
    cam.lookAt(0, 0.02, 0);

    sc.add(new THREE.HemisphereLight(0xdff4ff, 0x203040, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.5);
    key.position.set(2, 3, 2);
    sc.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 1.5);
    rim.position.set(-2, 1, -2);
    sc.add(rim);

    for (const cfg of GUN_CONFIGS) {
      try {
        const { group } = await buildStyledGun(cfg.level);
        const box = new THREE.Box3().setFromObject(group);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const s = 0.64 / maxDim;

        const wrap = new THREE.Group();
        group.position.sub(center);
        wrap.add(group);
        wrap.scale.setScalar(s);
        wrap.rotation.y = cfg.isFan ? 0.35 : Math.PI * 0.28;
        sc.add(wrap);

        offRenderer.render(sc, cam);
        previewUrls.set(cfg.level, offRenderer.domElement.toDataURL('image/png'));
        sc.remove(wrap);
      } catch (e) {
        console.warn('Ошибка 3D-превью пушки', cfg.level, e);
      }
    }

    offRenderer.dispose();
    if (onReady) onReady(previewUrls);
    return previewUrls;
  })();

  return previewGenPromise;
}

export function getGunPreviewUrl(level) {
  return previewUrls.get(level) || null;
}
