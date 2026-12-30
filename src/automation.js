import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const autoLoader = new GLTFLoader();
const autoModelCache = new Map();

function loadAutoGlb(url, targetSize, onLoaded) {
  const apply = (srcScene) => {
    const m = srcScene.clone(true);
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const s = targetSize / (Math.max(size.x, size.y, size.z) || 1);
    const wrap = new THREE.Group();
    m.position.set(-center.x, -box.min.y, -center.z);
    wrap.add(m);
    wrap.scale.setScalar(s);
    onLoaded(wrap);
  };

  if (autoModelCache.has(url)) {
    apply(autoModelCache.get(url));
    return;
  }
  autoLoader.load(
    url,
    (gltf) => {
      autoModelCache.set(url, gltf.scene);
      apply(gltf.scene);
    },
    undefined,
    () => {}
  );
}

export class AutomationSystem {
  constructor(scene, bunkerCannonPos) {
    this.scene = scene;
    this.bunkerCannonPos = bunkerCannonPos;
    this.purifiers = [];
    this.drones = [];
    this.towers = [];
    this.cannon = null;
    this.lasers = []; // Временные лучи от пушки и дронов

    // Голограмма для предпросмотра установки
    this.ghost = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.1, 2.4, 14),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        wireframe: true,
      })
    );
    this.ghost.visible = false;
    this.scene.add(this.ghost);
  }

  updateGhost(visible, pos, type) {
    this.ghost.visible = visible;
    if (!visible) return;
    this.ghost.position.copy(pos);
    if (type === 'tower') {
      this.ghost.scale.set(2.2, 6.5, 2.2);
      this.ghost.position.y = 7.8;
    } else if (type === 'drone') {
      this.ghost.scale.set(0.8, 0.5, 0.8);
      this.ghost.position.y = 2.4;
    } else {
      this.ghost.scale.set(1, 1, 1);
      this.ghost.position.y = 1.2;
    }
  }

  placePurifier(pos) {
    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);

    // Светящийся верхний винт HEPA
    const fan = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.1, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.0 })
    );
    fan.rotation.x = Math.PI / 2;
    fan.position.y = 2.65;
    g.add(fan);

    // Реальная 3D-модель промышленного генератора-очистителя!
    loadAutoGlb('/models/auto/purifier.glb', 2.8, (model) => g.add(model));

    this.scene.add(g);
    this.purifiers.push({
      mesh: g,
      fan,
      pos: new THREE.Vector3(pos.x, 2.0, pos.z),
      range: 17,
      power: 28,
    });
  }

  placeDrone(pos) {
    const g = new THREE.Group();
    g.position.set(pos.x, 3.6, pos.z);

    const glowRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.85, 0.08, 8, 18),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    glowRing.rotation.x = Math.PI / 2;
    glowRing.position.y = -0.15;
    g.add(glowRing);

    // Реальная 3D-модель дрона-спидера «Таза-Бот»!
    loadAutoGlb('/models/auto/drone.glb', 2.1, (model) => {
      model.position.y = -0.45;
      g.add(model);
    });

    this.scene.add(g);
    this.drones.push({
      mesh: g,
      target: null,
      speed: 13,
      power: 46,
      phase: Math.random() * 6,
    });
  }

  placeTower(pos) {
    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);

    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.24, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.1 })
    );
    ring1.rotation.x = Math.PI / 2;
    ring1.position.y = 10.5;
    g.add(ring1);

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.4, 0.2, 8, 22),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x15803d, emissiveIntensity: 1.1 })
    );
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 13.8;
    g.add(ring2);

    // Реальная 3D-модель гигантской радарной Эко-Башни!
    loadAutoGlb('/models/auto/tower.glb', 15.0, (model) => g.add(model));

    this.scene.add(g);
    this.towers.push({
      mesh: g,
      ring1,
      ring2,
      pos: new THREE.Vector3(pos.x, 12, pos.z),
      range: 42,
      power: 85,
    });
  }

  installBunkerCannon() {
    if (this.cannon) return;
    const g = new THREE.Group();
    g.position.copy(this.bunkerCannonPos);
    g.position.y += 1.4;

    const turret = new THREE.Group();
    loadAutoGlb('/models/auto/cannon.glb', 3.4, (model) => turret.add(model));
    g.add(turret);
    this.scene.add(g);
    this.cannon = { group: g, turret, cooldown: 0 };
  }

  spawnLaser(from, to, colorHex = 0x38bdf8) {
    const pts = [from.clone(), to.clone()];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.lasers.push({ line, age: 0, life: 0.16 });
  }

  update(dt, time, smogSystem, onAutoCollect, onCannonShot) {
    // 1. Стационарные «Ветерки»
    for (const p of this.purifiers) {
      p.fan.rotation.y += dt * 11;
      let target = null;
      let bestDistSq = p.range * p.range;
      for (const puff of smogSystem.puffs) {
        const d2 = puff.mesh.position.distanceToSquared(p.pos);
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          target = puff;
        }
      }
      if (target) {
        const killed = smogSystem.damageAndPull(target, p.power, p.pos, 7, dt);
        if (killed) onAutoCollect(target.cfg.value, 'purifier');
      }
    }

    // 2. Дроны «Таза-Бот»
    for (const d of this.drones) {
      if (!d.target || !d.target.alive) {
        let best = null;
        let bestD2 = Infinity;
        for (const puff of smogSystem.puffs) {
          const d2 = puff.mesh.position.distanceToSquared(d.mesh.position);
          if (d2 < bestD2) {
            bestD2 = d2;
            best = puff;
          }
        }
        d.target = best;
      }

      if (d.target && d.target.alive) {
        const desired = d.target.mesh.position.clone();
        desired.y = Math.max(2.6, desired.y + 1.4);
        const dir = new THREE.Vector3().subVectors(desired, d.mesh.position);
        const dist = dir.length();
        if (dist > 3.2) {
          dir.normalize();
          d.mesh.position.addScaledVector(dir, d.speed * dt);
          d.mesh.lookAt(d.target.mesh.position);
        } else {
          const killed = smogSystem.damageAndPull(d.target, d.power, d.mesh.position, 11, dt);
          if (Math.random() < 0.25) {
            this.spawnLaser(d.mesh.position, d.target.mesh.position, 0x38bdf8);
          }
          if (killed) {
            onAutoCollect(d.target.cfg.value, 'drone');
            d.target = null;
          }
        }
      } else {
        // Патрулируем вокруг площади
        d.mesh.position.y = 4.5 + Math.sin(time * 2 + d.phase) * 0.5;
      }
    }

    // 3. Эко-Башни «Ала-Тоо» (чистят до 3 облаков одновременно!)
    for (const t of this.towers) {
      t.ring1.rotation.z += dt * 1.8;
      t.ring2.rotation.z -= dt * 2.5;
      let count = 0;
      const r2 = t.range * t.range;
      for (let i = smogSystem.puffs.length - 1; i >= 0 && count < 3; i--) {
        const puff = smogSystem.puffs[i];
        if (puff.mesh.position.distanceToSquared(t.pos) <= r2) {
          count++;
          const killed = smogSystem.damageAndPull(puff, t.power, t.pos, 12, dt);
          if (killed) onAutoCollect(puff.cfg.value, 'tower');
        }
      }
    }

    // 4. Озоновая пушка на крыше «Таза-Бункера»
    if (this.cannon) {
      this.cannon.cooldown -= dt;
      if (this.cannon.cooldown <= 0 && smogSystem.puffs.length > 0) {
        let target = null;
        let bestD2 = 78 * 78;
        const origin = this.bunkerCannonPos.clone().add(new THREE.Vector3(0, 0.8, 0));
        for (const puff of smogSystem.puffs) {
          const d2 = puff.mesh.position.distanceToSquared(origin);
          if (d2 < bestD2) {
            bestD2 = d2;
            target = puff;
          }
        }
        if (target) {
          this.cannon.turret.lookAt(target.mesh.position);
          this.spawnLaser(origin, target.mesh.position, 0x38bdf8);
          const killed = smogSystem.damageAndPull(target, 999, target.mesh.position, 0, 1);
          if (killed) onAutoCollect(target.cfg.value, 'cannon');
          if (onCannonShot) onCannonShot();
          this.cannon.cooldown = 1.35;
        }
      }
    }

    // 5. Обновляем лучи
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.age += dt;
      if (l.age >= l.life) {
        this.scene.remove(l.line);
        l.line.geometry.dispose();
        l.line.material.dispose();
        this.lasers.splice(i, 1);
      } else {
        l.line.material.opacity = 1 - l.age / l.life;
      }
    }
  }
}
