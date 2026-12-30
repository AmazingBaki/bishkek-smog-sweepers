import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

function createNeonBoard(text, bg = '#0f172a', fg = '#38bdf8', border = '#f5b700') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = border;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fg;
  ctx.font = '900 48px "IBM Plex Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
}

// Кыргызская юрта (боз үй) с орнаментом, резной дверью и золотым тундуком
function createKyrgyzYurt() {
  const g = new THREE.Group();
  const feltMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.92 });
  const redBandMat = new THREE.MeshStandardMaterial({ color: 0xc22b2b, roughness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3e26, roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5b700, metalness: 0.5, roughness: 0.35 });

  const wall = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 2.0, 24), feltMat);
  wall.position.y = 1.0;
  g.add(wall);

  const belt = new THREE.Mesh(new THREE.TorusGeometry(3.26, 0.12, 8, 28), redBandMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.95;
  g.add(belt);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.24, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48), feltMat);
  dome.scale.set(1, 0.65, 1);
  dome.position.y = 1.95;
  g.add(dome);

  const tunduk = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.09, 8, 20), goldMat);
  tunduk.rotation.x = Math.PI / 2;
  tunduk.position.y = 4.05;
  g.add(tunduk);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.75, 0.25), woodMat);
  door.position.set(0, 0.88, 3.22);
  g.add(door);

  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

// Бишкекская автобусная остановка с крышей, стеклом и скамейкой
function createBusStop(label) {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0x263140, metalness: 0.6, roughness: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.38, roughness: 0.1 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x8c5630, roughness: 0.8 });

  [-2.2, 2.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.7, 0.14), metal);
    post.position.set(px, 1.35, -0.7);
    g.add(post);
  });
  const backGlass = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.1, 0.06), glass);
  backGlass.position.set(0, 1.35, -0.7);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.16, 1.9), metal);
  roof.position.set(0, 2.75, 0.05);
  const bench = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.55), wood);
  bench.position.set(0, 0.55, -0.32);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.55), createNeonBoard(label, '#0f172a', '#fde047', '#38bdf8'));
  sign.position.set(0, 3.15, 0.95);
  g.add(backGlass, roof, bench, sign);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

// Колесо обозрения в парке им. Панфилова (вращается!)
function createPanfilovFerrisWheel() {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.65, roughness: 0.3 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  const cabinColors = [0xef4444, 0x38bdf8, 0xf5b700, 0x22c55e, 0xa855f7];

  // Опорные А-стойки
  [-3.2, 3.2].forEach((sz) => {
    [-1, 1].forEach((side) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 24, 8), steel);
      leg.position.set(side * 5.2, 11.2, sz);
      leg.rotation.z = side * 0.42;
      g.add(leg);
    });
  });

  const wheel = new THREE.Group();
  wheel.position.y = 22;
  const rim1 = new THREE.Mesh(new THREE.TorusGeometry(18, 0.42, 10, 40), steel);
  rim1.position.z = -1.2;
  const rim2 = rim1.clone();
  rim2.position.z = 1.2;
  wheel.add(rim1, rim2);

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 36, 6), steel);
    spoke.rotation.z = a;
    wheel.add(spoke);

    const cx = Math.cos(a) * 18;
    const cy = Math.sin(a) * 18;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 2.0, 2.1),
      new THREE.MeshStandardMaterial({ color: cabinColors[i % cabinColors.length], roughness: 0.4 })
    );
    cabin.position.set(cx, cy, 0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 6, 6), lightMat);
    bulb.position.set(cx, cy, 1.4);
    wheel.add(cabin, bulb);
  }
  g.add(wheel);
  return { group: g, wheel };
}

// Устанавливает все знаковые 3D-детали Бишкека, юрты, остановки и CC0 3D-подарки/снеговиков!
export function buildBishkekExtras(scene, addBoxCollider) {
  const animatedExtras = { ferrisWheel: null };

  // 1. Две кыргызские юрты на ярмарке Площади Ала-Тоо
  [
    { x: -24, z: 18, rot: 0.45 },
    { x: 24, z: 18, rot: -0.45 },
  ].forEach((y) => {
    const yurt = createKyrgyzYurt();
    yurt.position.set(y.x, 0, y.z);
    yurt.rotation.y = y.rot;
    scene.add(yurt);
    if (addBoxCollider) addBoxCollider(y.x - 3.3, y.x + 3.3, y.z - 3.3, y.z + 3.3, 4.2);
  });

  // 2. Автобусные остановки вдоль проспекта Чуй
  [
    { x: -28, z: 26, rot: 0, name: 'ПЛ. АЛА-ТОО' },
    { x: 75, z: 28, rot: 0, name: 'ЭРКИНДИК' },
    { x: 465, z: 18, rot: 0, name: 'ЦУМ АЙЧУРЕК' },
  ].forEach((s) => {
    const stop = createBusStop(s.name);
    stop.position.set(s.x, 0, s.z);
    stop.rotation.y = s.rot;
    scene.add(stop);
  });

  // 3. Колесо обозрения в парке им. Панфилова (видно прямо с площади Ала-Тоо!)
  const fw = createPanfilovFerrisWheel();
  fw.group.position.set(-155, 0, -160);
  fw.group.rotation.y = 0.4;
  scene.add(fw.group);
  animatedExtras.ferrisWheel = fw.wheel;

  // 4. Неоновые вывески главных ориентиров Бишкека (ЦУМ Айчурек, Белый дом)
  const tsumSign = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 4.8),
    createNeonBoard('ЦУМ «АЙЧУРЕК»', '#0c2440', '#38bdf8', '#f5b700')
  );
  tsumSign.position.set(475.6, 26, 24.4);
  scene.add(tsumSign);

  const whSign = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 4.8),
    createNeonBoard('ЖОГОРКУ КЕНЕШ • БЕЛЫЙ ДОМ', '#f8fafc', '#1e293b', '#dc2626')
  );
  whSign.position.set(-179.5, 28, -12.2);
  scene.add(whSign);

  // 5. Бесплатные CC0 3D-подарки и снеговики вокруг Главной Ёлки Бишкека!
  const loader = new GLTFLoader();
  const placeGlbProp = (url, positions, targetScale) => {
    loader.load(
      url,
      (gltf) => {
        const base = gltf.scene;
        const box = new THREE.Box3().setFromObject(base);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const s = targetScale / (Math.max(size.x, size.y, size.z) || 1);
        for (const [x, z, rot] of positions) {
          const m = base.clone(true);
          m.traverse((o) => {
            if (o.isMesh) o.castShadow = o.receiveShadow = true;
          });
          const wrap = new THREE.Group();
          m.position.set(-center.x, -box.min.y, -center.z);
          wrap.add(m);
          wrap.scale.setScalar(s);
          wrap.position.set(x, 0, z);
          wrap.rotation.y = rot;
          scene.add(wrap);
        }
      },
      undefined,
      () => {}
    );
  };

  placeGlbProp(
    '/models/props/gift1.glb',
    [[-5.8, 15.2, 0.4], [5.4, 16.0, -0.6], [-2.5, 24.4, 0.9], [3.6, 23.8, -0.3]],
    1.5
  );
  placeGlbProp(
    '/models/props/gift2.glb',
    [[-4.2, 13.8, -0.2], [6.2, 19.5, 0.7], [-6.0, 20.5, 1.1]],
    1.3
  );
  placeGlbProp(
    '/models/props/snowman.glb',
    [[-9.2, 14.2, 0.5], [9.2, 14.2, -0.5], [0, 26.2, Math.PI]],
    2.4
  );

  return animatedExtras;
}
