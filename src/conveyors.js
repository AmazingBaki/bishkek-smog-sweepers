import * as THREE from 'three';

function createBeltTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f242c';
  ctx.fillRect(0, 0, 128, 256);

  // Анимированные жёлтые шевроны направления ленты
  ctx.strokeStyle = '#f5b700';
  ctx.lineWidth = 10;
  for (let y = 32; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(22, y + 20);
    ctx.lineTo(64, y - 14);
    ctx.lineTo(106, y + 20);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class ConveyorSystem {
  constructor(scene, bunkerDropPos) {
    this.scene = scene;
    this.bunkerDropPos = bunkerDropPos;
    this.belts = [];     // { mesh, pos, dir, length, width }
    this.canisters = []; // { mesh, pos, vel, value, age }

    this.beltTex = createBeltTexture();
    this.beltMat = new THREE.MeshStandardMaterial({
      map: this.beltTex,
      roughness: 0.7,
    });
    this.railMat = new THREE.MeshStandardMaterial({ color: 0x374151, metalness: 0.4, roughness: 0.5 });

    // Геометрия и материалы для физических 3D-канистр сажи
    this.canGeo = new THREE.CylinderGeometry(0.42, 0.45, 0.95, 10);
    this.canMat = new THREE.MeshStandardMaterial({
      color: 0xf5b700,
      emissive: 0x5c4100,
      roughness: 0.45,
      metalness: 0.25,
    });
    this.canCapMat = new THREE.MeshStandardMaterial({ color: 0x181c22, roughness: 0.6 });
  }

  // Ставим сегмент конвейера длиной 5.5м в направлении взгляда игрока
  placeBelt(pos, yaw) {
    const length = 5.5;
    const width = 2.1;
    const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();

    const g = new THREE.Group();
    g.position.set(pos.x, 0, pos.z);
    g.rotation.y = yaw;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, length), this.beltMat);
    deck.position.y = 0.22;
    g.add(deck);

    // Бортики конвейера
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, length), this.railMat);
    railL.position.set(-width / 2 - 0.06, 0.3, 0);
    const railR = railL.clone();
    railR.position.x = width / 2 + 0.06;
    g.add(railL, railR);

    this.scene.add(g);
    this.belts.push({
      mesh: g,
      pos: new THREE.Vector3(pos.x, 0, pos.z),
      dir,
      length,
      width,
    });
  }

  // Выбрасываем физическую канистру сжатой сажи
  spawnCanister(pos, value = 35) {
    if (this.canisters.length >= 45) return; // лимит для плавного FPS
    const g = new THREE.Group();
    g.position.set(pos.x, Math.max(0.55, pos.y), pos.z);

    const body = new THREE.Mesh(this.canGeo, this.canMat);
    g.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.18, 10), this.canCapMat);
    cap.position.y = 0.55;
    g.add(cap);

    this.scene.add(g);
    this.canisters.push({
      mesh: g,
      pos: g.position,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.5, 3.2, (Math.random() - 0.5) * 1.5),
      value,
      age: 0,
    });
  }

  update(dt, playerPos, onDeliverCanister) {
    // Анимируем движение всех конвейерных лент!
    this.beltTex.offset.y -= dt * 1.65;

    for (let i = this.canisters.length - 1; i >= 0; i--) {
      const c = this.canisters[i];
      c.age += dt;

      // Гравитация
      if (c.pos.y > 0.52) {
        c.vel.y -= 16 * dt;
      } else {
        c.pos.y = 0.52;
        c.vel.y = 0;
        c.vel.x *= Math.max(0, 1 - dt * 6);
        c.vel.z *= Math.max(0, 1 - dt * 6);
      }

      // Проверяем, лежит ли канистра на конвейерной ленте!
      for (const b of this.belts) {
        const dx = c.pos.x - b.pos.x;
        const dz = c.pos.z - b.pos.z;
        const along = dx * b.dir.x + dz * b.dir.z;
        const perp = Math.abs(dx * -b.dir.z + dz * b.dir.x);
        if (Math.abs(along) <= b.length * 0.55 && perp <= b.width * 0.65) {
          c.pos.y = 0.78;
          c.vel.x = b.dir.x * 6.8;
          c.vel.z = b.dir.z * 6.8;
          break;
        }
      }

      c.pos.addScaledVector(c.vel, dt);
      c.mesh.rotation.y += dt * 1.5;

      // 1. Доставлена конвейером в «Таза-Бункер»!
      const dBunker = Math.hypot(c.pos.x - this.bunkerDropPos.x, c.pos.z - this.bunkerDropPos.z);
      if (dBunker <= 4.6) {
        this.scene.remove(c.mesh);
        this.canisters.splice(i, 1);
        if (onDeliverCanister) onDeliverCanister(c.value, 'conveyor');
        continue;
      }

      // 2. Игрок подобрал канистру (после 1.2 сек, чтобы не подбирал сразу при выбросе Q)
      if (c.age > 1.2 && playerPos) {
        const dPlayer = Math.hypot(c.pos.x - playerPos.x, c.pos.z - playerPos.z);
        if (dPlayer <= 2.2) {
          this.scene.remove(c.mesh);
          this.canisters.splice(i, 1);
          if (onDeliverCanister) onDeliverCanister(c.value, 'pickup');
        }
      }
    }
  }
}
