import * as THREE from 'three';

// 8 скрытых бишкекских находок под слоем сажи (в духе A Game About Digging A Hole!)
export const ARTIFACT_DEFS = [
  {
    id: 'frunze_badge',
    name: 'Значок «Фрунзе-1985»',
    desc: 'Эмалевый раритет из советского Бишкека. Сверкает под слоем зимней сажи.',
    reward: 90,
    x: -14,
    z: 6,
  },
  {
    id: 'golden_piala',
    name: 'Золотая пиала «Ала-Тоо»',
    desc: 'Тонкий национальный орнамент. Стоит отмыть от копоти — и хоть в музей.',
    reward: 120,
    x: 18,
    z: 10,
  },
  {
    id: 'tender_act',
    name: 'Потерянный акт тендера №404',
    desc: 'На полях приписка синей ручкой: «Веер вернуть на склад по окончании зимы».',
    reward: 150,
    x: -6,
    z: 32,
  },
  {
    id: 'cassette_90s',
    name: 'Кассета «Бишкек Хит 90-х»',
    desc: 'Плёнка цела. Можно смело ставить в магнитолу «Тазалык-3000».',
    reward: 110,
    x: 42,
    z: 14,
  },
  {
    id: 'marshrutka_keys',
    name: 'Ключи от маршрутки №106',
    desc: 'С брелоком в виде юрты и лёгким ароматом зимнего дизеля.',
    reward: 135,
    x: -38,
    z: 24,
  },
  {
    id: 'soda_token',
    name: 'Жетон автомата «Газвода»',
    desc: 'Найден на проспекте Чуй. Когда-то за него наливали стакан с сиропом.',
    reward: 100,
    x: 28,
    z: -26,
  },
  {
    id: 'mountain_thermos',
    name: 'Термос с горным чаем',
    desc: 'Удивительно, но чай с чабрецом внутри до сих пор горячий.',
    reward: 145,
    x: 68,
    z: -18,
  },
  {
    id: 'tec_blueprint',
    name: 'Секретный чертёж фильтра ТЭЦ',
    desc: 'Ценнейшая находка для Департамента чистого воздуха.',
    reward: 240,
    x: -54,
    z: -32,
  },
];

export class ArtifactSystem {
  constructor(scene, collectedIds = []) {
    this.scene = scene;
    this.items = [];

    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xb45309,
      emissiveIntensity: 0.7,
      metalness: 0.75,
      roughness: 0.22,
    });
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const glintMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.65,
    });

    for (const def of ARTIFACT_DEFS) {
      const alreadyCollected = collectedIds.includes(def.id);

      // Загадочный огонёк на земле, пока артефакт ещё под сажей
      const glint = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glintMat);
      glint.position.set(def.x, 0.16, def.z);
      glint.visible = !alreadyCollected;
      scene.add(glint);

      // 3D-модель самого артефакта + золотой луч вверх (появляется после очистки сажи над ним!)
      const group = new THREE.Group();
      group.position.set(def.x, 0.85, def.z);
      group.visible = false;

      const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), goldMat);
      group.add(relic);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 8, 18), goldMat);
      group.add(ring);

      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.35, 16, 8, 1, true), beamMat);
      beam.position.y = 8;
      group.add(beam);

      scene.add(group);

      this.items.push({
        ...def,
        glint,
        group,
        relic,
        ring,
        revealed: false,
        collected: alreadyCollected,
      });
    }
  }

  getCollectedIds() {
    return this.items.filter((i) => i.collected).map((i) => i.id);
  }

  getCollectedCount() {
    return this.items.filter((i) => i.collected).length;
  }

  // Проверяем при стирании сажи: не откопал ли игрок артефакт?
  checkRevealAt(wx, wz, radius, onReveal) {
    const r = radius + 1.8;
    for (const item of this.items) {
      if (item.collected || item.revealed) continue;
      if (Math.hypot(item.x - wx, item.z - wz) <= r) {
        item.revealed = true;
        item.glint.visible = false;
        item.group.visible = true;
        if (onReveal) onReveal(item);
      }
    }
  }

  // Раскрыть все оставшиеся при полной очистке города
  revealAll() {
    for (const item of this.items) {
      if (!item.collected && !item.revealed) {
        item.revealed = true;
        item.glint.visible = false;
        item.group.visible = true;
      }
    }
  }

  update(dt, time, collectorPos, onCollect) {
    for (const item of this.items) {
      if (item.collected) continue;

      if (!item.revealed) {
        // Едва заметное мерцание под сажей, чтобы интриговать игрока!
        const pulse = 0.5 + Math.sin(time * 4 + item.x) * 0.5;
        item.glint.scale.setScalar(0.6 + pulse * 0.65);
        item.glint.rotation.y += dt * 2.5;
      } else {
        item.relic.rotation.y += dt * 2.2;
        item.ring.rotation.x += dt * 1.6;
        item.group.position.y = 0.9 + Math.sin(time * 3 + item.z) * 0.16;

        // Подбираем артефакт при приближении (пешком или на «Тазалык-3000»!)
        if (collectorPos && Math.hypot(collectorPos.x - item.x, collectorPos.z - item.z) <= 2.8) {
          item.collected = true;
          item.group.visible = false;
          if (onCollect) onCollect(item);
        }
      }
    }
  }
}
