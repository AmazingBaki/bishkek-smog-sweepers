import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createCarbonScratchPBR, createVolumetricBeamMaterial } from './pbrTextures.js';

function createKgPlateTexture(text = '01 KG 777 TAZ') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  // Левая секция с флагом КР и регионом 01 (Бишкек)
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(6, 6, 46, 26);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(29, 19, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('KG', 29, 51);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(55, 6, 2, 52);
  // Номер
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.replace('KG ', ''), 156, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Детализированная муниципальная машина-уборщик «ТАЗАЛЫК-3000»
export class SweeperTruck {
  constructor(scene) {
    this.scene = scene;
    this.unlocked = true;
    this.driving = false;
    this.cameraMode = 0; // 0 = 3-е лицо, 1 = панорама, 2 = капот
    // Старт прямо на реальном проспекте Чуй у Площади Ала-Тоо, лицом на восток (к ЦУМу)!
    this.pos = new THREE.Vector3(0, 0, 32.5);
    this.yaw = Math.PI / 2;
    this.speed = 0;
    this.driftAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.headlightsOn = true;
    this._trackTimer = 0;
    this._exhaustTimer = 0;

    this.group = new THREE.Group();
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;

    const carbonPBR = createCarbonScratchPBR();
    const orangeMat = new THREE.MeshStandardMaterial({
      color: 0xea6814,
      roughnessMap: carbonPBR.roughnessMap,
      bumpMap: carbonPBR.bumpMap,
      bumpScale: 0.04,
      roughness: 0.36,
      metalness: 0.3,
    });
    const darkMetal = new THREE.MeshStandardMaterial({
      map: carbonPBR.map,
      roughnessMap: carbonPBR.roughnessMap,
      bumpMap: carbonPBR.bumpMap,
      bumpScale: 0.06,
      roughness: 0.45,
      metalness: 0.55,
    });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.8 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf0f1ee, roughness: 0.4, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.12, metalness: 0.75 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xe5a00d, roughness: 0.4, metalness: 0.2 });
    const cyanGlow = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    // Временный процедурный кузов (скрывается сразу после загрузки 3D-модели УАЗа!)
    this.proceduralGroup = new THREE.Group();
    this.group.add(this.proceduralGroup);

    // 1. Тяжёлое шасси и бамперы
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.42, 6.0), darkMetal);
    chassis.position.set(0, 0.65, 0.2);
    chassis.castShadow = true;
    this.proceduralGroup.add(chassis);

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.38, 0.45), chromeMat);
    frontBumper.position.set(0, 0.72, 3.1);
    this.proceduralGroup.add(frontBumper);

    // 2. Обтекаемая кабина со скошенным лобовым стеклом (ExtrudeGeometry с фасками!)
    const cabShape = new THREE.Shape();
    cabShape.moveTo(0.4, 0.8);
    cabShape.lineTo(2.95, 0.8);
    cabShape.lineTo(2.95, 1.75);
    cabShape.lineTo(2.35, 2.75);
    cabShape.lineTo(0.45, 2.75);
    cabShape.closePath();

    const cabGeo = new THREE.ExtrudeGeometry(cabShape, {
      depth: 2.26,
      bevelEnabled: true,
      bevelThickness: 0.12,
      bevelSize: 0.1,
      bevelSegments: 2,
    });
    cabGeo.rotateY(-Math.PI / 2);
    cabGeo.translate(1.13, 0, 0);
    const cabMesh = new THREE.Mesh(cabGeo, orangeMat);
    cabMesh.castShadow = true;
    this.proceduralGroup.add(cabMesh);

    // Лобовое и боковые стёкла
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.88, 0.08), glassMat);
    windshield.position.set(0, 2.18, 2.72);
    windshield.rotation.x = -0.48;
    this.proceduralGroup.add(windshield);

    const sideWinL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 1.45), glassMat);
    sideWinL.position.set(-1.24, 2.16, 1.65);
    const sideWinR = sideWinL.clone();
    sideWinR.position.x = 1.24;
    this.proceduralGroup.add(sideWinL, sideWinR);

    // Зеркала заднего вида
    [-1.42, 1.42].forEach((mx) => {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.35, 6), darkMetal);
      arm.rotation.z = Math.PI / 2;
      arm.position.set(mx * 0.92, 2.1, 2.45);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.22), darkMetal);
      mirror.position.set(mx, 2.05, 2.45);
      this.proceduralGroup.add(arm, mirror);
    });

    // Решётка радиатора и фары
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.48, 0.1), darkMetal);
    grille.position.set(0, 1.25, 3.04);
    this.proceduralGroup.add(grille);

    const hlMat = new THREE.MeshBasicMaterial({ color: 0xfffce6 });
    const beamMat = createVolumetricBeamMaterial(0xfff1c2, 0.22);
    this.headlightBeamMat = beamMat;
    const beamGeo = new THREE.ConeGeometry(1.65, 9.5, 14, 1, true);
    beamGeo.translate(0, -4.75, 0);
    beamGeo.rotateX(-Math.PI / 2);

    [-0.78, 0.78].forEach((hx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.12), hlMat);
      hl.position.set(hx, 1.15, 2.65);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(hx, 1.12, 2.75);
      this.proceduralGroup.add(hl);
      this.group.add(beam);
    });

    // Неоновая рабочая подсветка под кузовом
    const neonStrip = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.08, 4.6),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    neonStrip.position.set(0, 0.42, 0.2);
    this.proceduralGroup.add(neonStrip);

    // Двойная проблесковая балка на крыше кабины
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 0.36), darkMetal);
    barBase.position.set(0, 2.9, 1.55);
    this.proceduralGroup.add(barBase);

    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf5b700 });
    this.beaconL = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.24, 10), beaconMat);
    this.beaconL.position.set(-0.48, 3.06, 1.55);
    this.beaconR = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.24, 10), beaconMat);
    this.beaconR.position.set(0.48, 3.06, 1.55);
    this.proceduralGroup.add(this.beaconL, this.beaconR);

    // 3. Округлый промышленный вакуумный бункер-цистерна сзади!
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.26, 3.4, 40), whiteMat);
    hopper.rotation.x = Math.PI / 2;
    hopper.position.set(0, 1.98, -1.45);
    hopper.castShadow = true;
    this.proceduralGroup.add(hopper);

    [-2.5, -1.45, -0.4].forEach((rz) => {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.07, 10, 40), orangeMat);
      rib.position.set(0, 1.98, rz);
      this.proceduralGroup.add(rib);
    });

    const rearCap = new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), orangeMat);
    rearCap.rotation.x = -Math.PI / 2;
    rearCap.position.set(0, 1.98, -3.12);
    this.proceduralGroup.add(rearCap);

    const tlMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.brakeLightMat = tlMat;
    [-0.95, 0.95].forEach((tx) => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.14), tlMat);
      tl.position.set(tx, 0.82, -2.84);
      this.proceduralGroup.add(tl);
    });

    // Кыргызский госномер 01 KG 777 TAZ (сзади и спереди!)
    const plateMat = new THREE.MeshBasicMaterial({ map: createKgPlateTexture('01 777 TAZ') });
    const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.22), plateMat);
    rearPlate.position.set(0, 0.82, -2.62);
    rearPlate.rotation.y = Math.PI;
    const frontPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.22), plateMat);
    frontPlate.position.set(0, 0.72, 2.72);
    this.group.add(rearPlate, frontPlate);

    [-1.28, 1.28].forEach((px) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.8, 10), chromeMat);
      pipe.rotation.x = Math.PI / 2 + 0.22;
      pipe.position.set(px, 1.15, 0.85);
      this.proceduralGroup.add(pipe);
    });

    // 4. Детальные колёса (процедурные, скрываются при загрузке УАЗа)
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 });
    const tireGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.44, 32);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.48, 20);
    rimGeo.rotateZ(Math.PI / 2);

    this.wheels = [];
    [
      [-1.32, 0.56, 1.9],
      [1.32, 0.56, 1.9],
      [-1.32, 0.56, -1.1],
      [1.32, 0.56, -1.1],
      [-1.32, 0.56, -2.3],
      [1.32, 0.56, -2.3],
    ].forEach(([wx, wy, wz]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.add(new THREE.Mesh(tireGeo, wheelMat));
      wg.add(new THREE.Mesh(rimGeo, chromeMat));
      this.proceduralGroup.add(wg);
      this.wheels.push(wg);
    });

    // 5. Узел передних вращающихся щёток-турбин (оставляем на процедурном грузовике; для УАЗа прячем)
    this.brushL = new THREE.Group();
    this.brushL.position.set(-1.18, 0.34, 3.55);
    this.brushR = new THREE.Group();
    this.brushR.position.set(1.18, 0.34, 3.55);

    [this.brushL, this.brushR].forEach((b, sideIdx) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.9), darkMetal);
      arm.position.set(sideIdx === 0 ? -1.0 : 1.0, 0.62, 3.25);
      this.proceduralGroup.add(arm);

      const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.02, 0.16, 14), orangeMat);
      hood.position.set(b.position.x, 0.52, b.position.z);
      this.proceduralGroup.add(hood);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.28, 12), cyanGlow);
      b.add(hub);
      for (let k = 0; k < 8; k++) {
        const bristle = new THREE.Mesh(
          new THREE.BoxGeometry(0.92, 0.24, 0.12),
          k % 2 === 0 ? yellowMat : cyanGlow
        );
        const a = (k / 8) * Math.PI * 2;
        bristle.position.set(Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5);
        bristle.rotation.y = -a;
        b.add(bristle);
      }
      this.proceduralGroup.add(b);
    });

    // Гараж из 3 реальных 3D-машин (переключение клавишей [ — как в Astana Drive!)
    this.garageVehicles = [
      { id: 'uaz', name: 'УАЗ «Постапокалипсис»', url: '/models/uaz.glb', len: 5.4, rotY: 0 },
      { id: 'suv', name: 'Внедорожник «Ала-Тоо 4×4»', url: '/models/cars/suv.glb', len: 5.1, rotY: 0 },
      { id: 'truck', name: 'Спец-грузовик «Тазалык»', url: '/models/cars/truck.glb', len: 5.8, rotY: 0 },
    ];
    this.vehicleIdx = 0;
    this.vehicleCache = new Map();
    this.activeVehicleNode = null;
    this.uazWheels = [];
    this.bodyPivot = new THREE.Group();
    this.group.add(this.bodyPivot);
    this.loadVehicleModel(0);

    // Реальные 3D-фары (SpotLight), освещающие зимние улицы и дома ночью!
    this.headlightSpot = new THREE.SpotLight(0xfff1c9, 32, 62, Math.PI / 4.2, 0.52, 1.35);
    this.headlightSpot.position.set(0, 1.45, 2.55);
    this.headlightTarget = new THREE.Object3D();
    this.headlightTarget.position.set(0, 0.2, 24);
    this.group.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    // Следы шин на снегу и саже (ring-buffer из 220 полос протектора — 1 draw call InstancedMesh!)
    this.maxTracks = 220;
    this.trackIdx = 0;
    this.trackDummy = new THREE.Object3D();
    const trackGeo = new THREE.PlaneGeometry(0.46, 1.45);
    trackGeo.rotateX(-Math.PI / 2);
    const trackMat = new THREE.MeshBasicMaterial({
      color: 0x1e242c,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -6,
      polygonOffsetUnits: -6,
    });
    this.tracksMesh = new THREE.InstancedMesh(trackGeo, trackMat, this.maxTracks);
    this.tracksMesh.frustumCulled = false;
    this.trackDummy.position.set(0, -100, 0);
    this.trackDummy.updateMatrix();
    for (let i = 0; i < this.maxTracks; i++) this.tracksMesh.setMatrixAt(i, this.trackDummy.matrix);
    this.tracksMesh.instanceMatrix.needsUpdate = true;
    scene.add(this.tracksMesh);

    // Дым из выхлопной трубы УАЗа (пул из 28 мягких клубов)
    this.exhaustPuffs = [];
    const exGeo = new THREE.SphereGeometry(0.28, 7, 6);
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(
        exGeo,
        new THREE.MeshBasicMaterial({ color: 0xcbd5e1, transparent: true, opacity: 0, depthWrite: false })
      );
      m.visible = false;
      scene.add(m);
      this.exhaustPuffs.push({ mesh: m, life: 0, maxLife: 1, vel: new THREE.Vector3() });
    }
    this.exhaustIdx = 0;

    // Индикатор-кольцо на земле (зелёный — готово к поездке)
    this.lockRing = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.55, 32),
      new THREE.MeshBasicMaterial({ color: 0x229a54, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    this.lockRing.rotation.x = -Math.PI / 2;
    this.lockRing.position.y = 0.12;
    this.group.add(this.lockRing);

    this.group.traverse((o) => {
      if (o.isMesh && o.material.isMeshStandardMaterial) o.castShadow = o.receiveShadow = true;
    });
    scene.add(this.group);
  }

  cycleVehicle() {
    this.vehicleIdx = (this.vehicleIdx + 1) % this.garageVehicles.length;
    this.loadVehicleModel(this.vehicleIdx);
    return this.garageVehicles[this.vehicleIdx].name;
  }

  loadVehicleModel(idx) {
    const cfg = this.garageVehicles[idx];
    const mount = (node, wheels) => {
      if (this.vehicleIdx !== idx) return;
      if (this.activeVehicleNode) this.bodyPivot.remove(this.activeVehicleNode);
      this.activeVehicleNode = node;
      this.uazWheels = wheels;
      this.bodyPivot.add(node);
      this.proceduralGroup.visible = false;
      this.lockRing.visible = false;
    };

    if (this.vehicleCache.has(cfg.id)) {
      const cached = this.vehicleCache.get(cfg.id);
      mount(cached.node, cached.wheels);
      return;
    }

    const loader = new GLTFLoader();
    loader.load(
      cfg.url,
      (gltf) => {
        const model = gltf.scene;
        model.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxHorizontal = Math.max(size.x, size.z) || 1;
        const s = cfg.len / maxHorizontal;

        const pivot = new THREE.Group();
        model.position.set(-center.x, -box.min.y, -center.z);
        if (cfg.rotY) model.rotation.y = cfg.rotY;
        pivot.add(model);
        pivot.scale.setScalar(s);
        pivot.updateMatrixWorld(true);

        const rawWheels = [];
        model.traverse((obj) => {
          if (obj.name && /wheel/i.test(obj.name) && obj.name !== '_whels') rawWheels.push(obj);
        });
        const wheelPivots = [];
        for (const w of rawWheels) {
          const wBox = new THREE.Box3().setFromObject(w);
          const wCenterWorld = wBox.getCenter(new THREE.Vector3());
          const wPivot = new THREE.Group();
          pivot.worldToLocal(wCenterWorld);
          wPivot.position.copy(wCenterWorld);
          pivot.add(wPivot);
          wPivot.attach(w);
          wheelPivots.push(wPivot);
        }

        this.vehicleCache.set(cfg.id, { node: pivot, wheels: wheelPivots });
        mount(pivot, wheelPivots);
      },
      undefined,
      (err) => console.error(`Ошибка загрузки ${cfg.url}:`, err)
    );
  }

  unlock() {
    this.unlocked = true;
    this.lockRing.material.color.setHex(0x229a54);
  }

  getDistanceTo(point) {
    return Math.hypot(point.x - this.pos.x, point.z - this.pos.z);
  }

  cycleCamera() {
    this.cameraMode = (this.cameraMode + 1) % 3;
    return ['3-е лицо', 'Панорама', 'С капота'][this.cameraMode];
  }

  getSpeedKmh() {
    return Math.round(Math.abs(this.speed) * 3.2);
  }

  teleportTo(x, z, yaw = Math.PI) {
    this.pos.set(x, 0, z);
    this.yaw = yaw;
    this.speed = 0;
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
  }

  toggleHeadlights() {
    this.headlightsOn = !this.headlightsOn;
    this.headlightSpot.intensity = this.headlightsOn ? 34 : 0;
    return this.headlightsOn;
  }

  spawnTrackPair(driftIntensity) {
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    const rearX = this.pos.x - fwdX * 1.55;
    const rearZ = this.pos.z - fwdZ * 1.55;

    for (const side of [-0.92, 0.92]) {
      this.trackDummy.position.set(rearX + rightX * side, this.pos.y + 0.095, rearZ + rightZ * side);
      this.trackDummy.rotation.set(0, this.yaw + this.driftAngle * 0.45, 0);
      this.trackDummy.scale.set(1 + driftIntensity * 0.45, 1, 1);
      this.trackDummy.updateMatrix();
      this.tracksMesh.setMatrixAt(this.trackIdx, this.trackDummy.matrix);
      this.trackIdx = (this.trackIdx + 1) % this.maxTracks;
    }
    this.tracksMesh.instanceMatrix.needsUpdate = true;
  }

  spawnExhaust(accelerating) {
    const puff = this.exhaustPuffs[this.exhaustIdx];
    this.exhaustIdx = (this.exhaustIdx + 1) % this.exhaustPuffs.length;
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);
    puff.mesh.position.set(
      this.pos.x - fwdX * 2.55 - rightX * 0.72,
      this.pos.y + 0.58,
      this.pos.z - fwdZ * 2.55 - rightZ * 0.72
    );
    puff.mesh.scale.setScalar(accelerating ? 0.85 : 0.55);
    puff.mesh.material.opacity = accelerating ? 0.46 : 0.24;
    puff.mesh.visible = true;
    puff.life = 0;
    puff.maxLife = accelerating ? 1.15 : 0.8;
    puff.vel.set(-fwdX * 1.8 + (Math.random() - 0.5) * 0.8, 1.35 + Math.random() * 0.6, -fwdZ * 1.8 + (Math.random() - 0.5) * 0.8);
  }

  updateExhaust(dt) {
    for (const p of this.exhaustPuffs) {
      if (!p.mesh.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.mesh.visible = false;
        continue;
      }
      const t = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.scale.setScalar(0.6 + t * 2.4);
      p.mesh.material.opacity = (1 - t) * 0.42;
    }
  }

  update(dt, time, keys, colliders, sootLayer, smogSystem, onCollectSmog, onScrubSoot, getGroundHeight) {
    // Попеременное мигание оранжевых маячков на крыше + перелив объёмных фар
    if (this.headlightBeamMat) this.headlightBeamMat.uniforms.uTime.value = time;
    this.updateExhaust(dt);
    const phase = Math.sin(time * (this.driving ? 14 : 3.5));
    this.beaconL.visible = phase > 0;
    this.beaconR.visible = phase <= 0;

    if (getGroundHeight) {
      const gy = getGroundHeight(this.pos.x, this.pos.z);
      this.pos.y = THREE.MathUtils.lerp(this.pos.y, gy, 0.35);
      this.group.position.y = this.pos.y;
    }

    if (!this.driving) {
      this.speed *= Math.max(0, 1 - dt * 5);
      this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, 0, dt * 6);
      this.bodyRoll = THREE.MathUtils.lerp(this.bodyRoll, 0, dt * 6);
      this.bodyPitch = THREE.MathUtils.lerp(this.bodyPitch, 0, dt * 6);
      this.bodyPivot.rotation.set(this.bodyPitch, this.driftAngle, this.bodyRoll);
      if (this.brakeLightMat) this.brakeLightMat.color.setHex(0x991b1b);
      return;
    }

    const accel = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const steer = (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0) - (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0);
    const turbo = !!(keys['ShiftLeft'] || keys['ShiftRight']);
    const handbrake = !!keys['Space'];
    const drifting = (turbo || handbrake) && Math.abs(steer) > 0 && Math.abs(this.speed) > 9;
    const braking = !!(handbrake || (accel < 0 && this.speed > 1));
    const maxSpeed = turbo ? 54 : 38;

    if (this.brakeLightMat) {
      this.brakeLightMat.color.setHex(braking ? 0xff3b30 : 0xb91c1c);
    }

    if (accel !== 0) {
      this.speed = THREE.MathUtils.clamp(this.speed + accel * (turbo ? 38 : 30) * dt, -14, maxSpeed);
    } else {
      this.speed *= Math.max(0, 1 - dt * 2.5);
    }

    if (handbrake) {
      this.speed *= Math.max(0, 1 - dt * (Math.abs(steer) > 0 ? 2.4 : 7.5));
    }

    if (Math.abs(this.speed) > 0.3) {
      const dirSign = this.speed >= 0 ? 1 : -1;
      const turnRate = (drifting ? 2.75 : 2.05) * Math.min(1, Math.abs(this.speed) / 7);
      this.yaw += steer * turnRate * dt * dirSign;
    }

    // Плавный зимний дрифт (занос кузова) + живой крен подвески при поворотах и разгоне!
    const targetDrift = drifting ? steer * 0.36 * (handbrake ? 1.35 : 0.9) : 0;
    this.driftAngle = THREE.MathUtils.lerp(this.driftAngle, targetDrift, dt * 6.5);
    const targetRoll = -steer * Math.min(1, Math.abs(this.speed) / 28) * (drifting ? 0.11 : 0.06);
    const targetPitch = -accel * 0.032 + (braking ? 0.042 : 0);
    this.bodyRoll = THREE.MathUtils.lerp(this.bodyRoll, targetRoll, dt * 8);
    this.bodyPitch = THREE.MathUtils.lerp(this.bodyPitch, targetPitch, dt * 8);
    this.bodyPivot.rotation.set(this.bodyPitch, this.driftAngle, this.bodyRoll);

    // Вектор движения чуть запаздывает за углом заноса — ощущается настоящий зимний дрифт!
    const moveYaw = this.yaw - this.driftAngle * 0.55;
    const fwdX = Math.sin(moveYaw);
    const fwdZ = Math.cos(moveYaw);
    const tryX = THREE.MathUtils.clamp(this.pos.x + fwdX * this.speed * dt, -2050, 2050);
    const tryZ = THREE.MathUtils.clamp(this.pos.z + fwdZ * this.speed * dt, -1400, 3250);

    // Оставляем следы шин на снегу и дым из выхлопной трубы
    if (Math.abs(this.speed) > 2.2) {
      this._trackTimer += dt * Math.abs(this.speed);
      if (this._trackTimer >= 1.35) {
        this._trackTimer = 0;
        this.spawnTrackPair(drifting ? 1 : 0);
      }
    }
    this._exhaustTimer += dt;
    if (this._exhaustTimer >= (accel > 0 ? 0.075 : 0.22)) {
      this._exhaustTimer = 0;
      this.spawnExhaust(accel > 0);
    }

    const hits = (tx, tz) => {
      const r = 1.95;
      for (const box of colliders) {
        const cx = THREE.MathUtils.clamp(tx, box.minX, box.maxX);
        const cz = THREE.MathUtils.clamp(tz, box.minZ, box.maxZ);
        const dx = tx - cx;
        const dz = tz - cz;
        if (dx * dx + dz * dz < r * r) return true;
      }
      return false;
    };

    // Плавное скольжение вдоль стен (не застреваем на углах зданий!)
    if (!hits(tryX, tryZ)) {
      this.pos.x = tryX;
      this.pos.z = tryZ;
    } else if (!hits(tryX, this.pos.z)) {
      this.pos.x = tryX;
      this.speed *= 0.85;
    } else if (!hits(this.pos.x, tryZ)) {
      this.pos.z = tryZ;
      this.speed *= 0.85;
    } else {
      this.speed *= -0.22;
    }

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;

    // Вращаем колёса (строго вокруг ровной оси X пивота!) и щётки
    for (const w of this.wheels) w.rotation.x += this.speed * dt * 1.4;
    for (const uw of this.uazWheels) uw.rotation.x += this.speed * dt * 1.4;
    this.brushL.rotation.y += dt * 14;
    this.brushR.rotation.y -= dt * 14;

    // Стираем сажу широкой полосой и всасываем смог впереди
    const frontX = this.pos.x + fwdX * 3.2;
    const frontZ = this.pos.z + fwdZ * 3.2;
    const removedSoot = sootLayer.scrubAt(frontX, frontZ, 4.8, 0.95);
    if (removedSoot > 0.08 && onScrubSoot) {
      onScrubSoot(removedSoot, frontX, frontZ);
    }

    const intakePos = new THREE.Vector3(frontX, 1.8, frontZ);
    for (let i = smogSystem.puffs.length - 1; i >= 0; i--) {
      const p = smogSystem.puffs[i];
      if (p.mesh.position.distanceToSquared(intakePos) <= 11.5 * 11.5) {
        const killed = smogSystem.damageAndPull(p, 180, intakePos, 26, dt);
        if (killed && onCollectSmog) {
          onCollectSmog(p);
        }
      }
    }
  }

  updateCamera(camera) {
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const baseY = this.pos.y;
    if (this.cameraMode === 2) {
      // Вид с капота
      const hoodPos = new THREE.Vector3(this.pos.x + fwdX * 1.8, baseY + 3.1, this.pos.z + fwdZ * 1.8);
      camera.position.lerp(hoodPos, 0.45);
      camera.lookAt(this.pos.x + fwdX * 28, baseY + 2.2, this.pos.z + fwdZ * 28);
      return;
    }
    const dist = this.cameraMode === 1 ? 16.5 : 11.4;
    const height = this.cameraMode === 1 ? 9.2 : 5.6;
    const targetCamPos = new THREE.Vector3(
      this.pos.x - fwdX * dist,
      baseY + height,
      this.pos.z - fwdZ * dist
    );
    camera.position.lerp(targetCamPos, 0.16);
    camera.lookAt(this.pos.x + fwdX * 10, baseY + 2.2, this.pos.z + fwdZ * 10);
  }
}
