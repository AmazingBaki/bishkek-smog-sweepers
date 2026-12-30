import * as THREE from 'three';

// Тактильные визуальные эффекты в духе Moon Sweepers & No Asteroids:
// 1. 3D-круг прицела уборки на земле (Ground Scrub Reticle)
// 2. Поток физических частиц сажи, засасываемых прямо в сопло инструмента
// 3. Пневмо-капсула с сажей, вылетающая в небо из «Таза-Бункера» при сдаче!
export class TactileFX {
  constructor(scene) {
    this.scene = scene;
    this.particles = []; // { mesh, vel, targetFn, age, life }
    this.capsules = [];  // { mesh, vel, age }

    // 1. Круг уборки на земле (светится прямо там, где вы чистите сажу!)
    this.reticleGroup = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    outerRing.rotation.x = -Math.PI / 2;
    this.reticleGroup.add(outerRing);

    const innerFill = new THREE.Mesh(
      new THREE.CircleGeometry(0.88, 24),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    innerFill.rotation.x = -Math.PI / 2;
    this.reticleGroup.add(innerFill);

    this.reticleOuter = outerRing;
    this.reticleGroup.position.y = 0.16;
    outerRing.renderOrder = innerFill.renderOrder = 3;
    this.reticleGroup.visible = false;
    scene.add(this.reticleGroup);

    // 2. Переиспользуемая геометрия частиц сажи
    this.partGeo = new THREE.IcosahedronGeometry(0.075, 0);
    this.partMats = {
      soot: new THREE.MeshBasicMaterial({ color: 0x3b3127 }),
      smog: new THREE.MeshBasicMaterial({ color: 0x9c8e7c }),
      tec: new THREE.MeshBasicMaterial({ color: 0xd97706 }),
      rare: new THREE.MeshBasicMaterial({ color: 0xc084fc }),
      clean: new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
    };
  }

  updateReticle(visible, x, z, radius, isActive, time) {
    this.reticleGroup.visible = visible;
    if (!visible) return;
    this.reticleGroup.position.set(x, 0.15, z);
    const pulse = isActive ? 1 + Math.sin(time * 18) * 0.06 : 1;
    this.reticleGroup.scale.set(radius * pulse, 1, radius * pulse);
    this.reticleOuter.material.color.setHex(isActive ? 0xf5b700 : 0x38bdf8);
  }

  // Спавним частицы, летящие спиралью с земли/облака прямо в сопло инструмента!
  spawnSuctionStream(originPos, nozzlePos, type = 'soot', count = 3) {
    if (this.particles.length > 140) return;
    const mat = this.partMats[type] || this.partMats.soot;
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.partGeo, mat);
      mesh.position.set(
        originPos.x + (Math.random() - 0.5) * 1.4,
        originPos.y + Math.random() * 0.6,
        originPos.z + (Math.random() - 0.5) * 1.4
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        target: nozzlePos.clone(),
        swirl: (Math.random() - 0.5) * 6,
        age: 0,
        life: 0.28 + Math.random() * 0.18,
      });
    }
  }

  // Запуск переработанной капсулы сажи в небо из «Таза-Бункера» (как в Moon Sweepers!)
  launchBunkerCapsule(bunkerPos) {
    const g = new THREE.Group();
    g.position.set(bunkerPos.x, 4.8, bunkerPos.z);

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.5, 1.8, 12),
      new THREE.MeshStandardMaterial({ color: 0xf5b700, metalness: 0.4, roughness: 0.35 })
    );
    g.add(body);

    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.7, 12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.7 })
    );
    nose.position.y = 1.25;
    g.add(nose);

    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1.4, 8),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
    );
    flame.rotation.x = Math.PI;
    flame.position.y = -1.45;
    g.add(flame);

    this.scene.add(g);
    this.capsules.push({ mesh: g, velY: 16, age: 0 });
  }

  update(dt, liveNozzlePos) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const t = p.age / p.life;
      if (t >= 1) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      } else {
        const dest = liveNozzlePos || p.target;
        p.mesh.position.lerp(dest, Math.min(1, dt * 15));
        p.mesh.position.y += Math.sin(t * Math.PI) * 0.18;
        p.mesh.rotation.x += dt * 10;
        p.mesh.rotation.y += dt * 12;
        p.mesh.scale.setScalar(1 - t * 0.75);
      }
    }

    for (let i = this.capsules.length - 1; i >= 0; i--) {
      const c = this.capsules[i];
      c.age += dt;
      c.velY += 42 * dt; // Разгон в стратосферу!
      c.mesh.position.y += c.velY * dt;
      c.mesh.rotation.y += dt * 4;
      if (c.age > 2.4) {
        this.scene.remove(c.mesh);
        this.capsules.splice(i, 1);
      }
    }
  }
}
