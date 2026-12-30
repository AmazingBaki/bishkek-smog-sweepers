import * as THREE from 'three';

// Живые городские ивенты по рации ДЧВ (Журналисты, Туча-Босс от шин, Биржа сажи x2)
export class CityEventSystem {
  constructor(scene) {
    this.scene = scene;
    this.active = null; // { type, title, timeLeft, target, progress, reward, bossPuff, beacon }
    this.cooldown = 32; // Первый ивент через 32 сек после старта смены
    this.priceMultiplier = 1.0;
  }

  triggerRandomEvent(smogSystem, onNotify) {
    const roll = Math.floor(Math.random() * 3);

    if (roll === 0) {
      // 1. Журналисты у Ёлки!
      this.active = {
        type: 'press',
        title: 'Сюжет для ТВ: соберите 35 кг сажи',
        timeLeft: 45,
        target: 35,
        progress: 0,
        reward: 320,
      };
      onNotify?.('Приехали журналисты к Главной Ёлке! Соберите 35 кг сажи за 45 сек (+320 с).');
    } else if (roll === 1) {
      // 2. Биржа сажи x2!
      this.priceMultiplier = 2.0;
      this.active = {
        type: 'market',
        title: 'Биржа сажи: курс сдачи в Бункер ×2.0',
        timeLeft: 45,
        target: 0,
        progress: 0,
        reward: 0,
      };
      onNotify?.('Срочно с Биржи сажи: повышенный спрос на эко-брикеты! Сдача в Бункер ×2.0 на 45 сек.');
    } else {
      // 3. Гигантская фиолетовая Туча-Босс от жжёных шин!
      const angle = Math.random() * Math.PI * 2;
      const dist = 28 + Math.random() * 36;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;

      const bossPuff = smogSystem.spawnPuff('rare', bx, 3.8, bz);
      bossPuff.hp = 240;
      bossPuff.maxHp = 240;
      bossPuff.mesh.scale.setScalar(2.1);

      const beacon = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 1.4, 90, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xc084fc,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
          fog: false,
        })
      );
      beacon.position.set(bx, 45, bz);
      this.scene.add(beacon);

      this.active = {
        type: 'boss',
        title: 'Туча-Босс (жжёные шины): ликвидируйте по фиолетовому лучу',
        timeLeft: 60,
        target: 1,
        progress: 0,
        reward: 480,
        bossPuff,
        beacon,
      };
      onNotify?.('Тревога! В центре выжгли шины — появилась фиолетовая Туча-Босс (+480 с за ликвидацию).');
    }
  }

  onCollectedKg(kg, onComplete) {
    if (!this.active || this.active.type !== 'press') return;
    this.active.progress += kg;
    if (this.active.progress >= this.active.target) {
      const reward = this.active.reward;
      this.endEvent();
      onComplete?.(reward, 'Репортаж удался! Премия от Мэрии');
    }
  }

  endEvent() {
    if (!this.active) return;
    if (this.active.beacon) {
      this.scene.remove(this.active.beacon);
      this.active.beacon.geometry.dispose();
      this.active.beacon.material.dispose();
    }
    this.priceMultiplier = 1.0;
    this.active = null;
    this.cooldown = 65;
  }

  update(dt, smogSystem, onNotify, onComplete) {
    if (!this.active) {
      this.cooldown -= dt;
      if (this.cooldown <= 0 && smogSystem.puffs.length > 5) {
        this.triggerRandomEvent(smogSystem, onNotify);
      }
      return;
    }

    this.active.timeLeft -= dt;

    if (this.active.type === 'boss') {
      if (this.active.bossPuff && this.active.bossPuff.alive) {
        this.active.beacon.position.x = this.active.bossPuff.mesh.position.x;
        this.active.beacon.position.z = this.active.bossPuff.mesh.position.z;
      } else {
        const reward = this.active.reward;
        this.endEvent();
        onComplete?.(reward, 'Туча-Босс ликвидирована');
        return;
      }
    }

    if (this.active.timeLeft <= 0) {
      const wasMarket = this.active.type === 'market';
      this.endEvent();
      if (!wasMarket) onNotify?.('Событие завершилось. Ждём новый вызов по рации.');
    }
  }

  getHudText() {
    if (!this.active) return '';
    const sec = Math.max(0, Math.ceil(this.active.timeLeft));
    if (this.active.type === 'press') {
      return `${this.active.title} (${Math.min(this.active.target, Math.round(this.active.progress))}/${this.active.target} кг) — ${sec} с`;
    }
    return `${this.active.title} — ${sec} с`;
  }
}
