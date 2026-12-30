import * as THREE from 'three';
import { buildStyledGun, GUN_CONFIGS } from './gunModels.js';

// Стилизованные 3D-пушки смогочистителя от первого лица (GLB + фирменная раскраска ДЧВ + вихревой поток)
export class ViewModel {
  constructor(camera) {
    this.root = new THREE.Group();
    this.root.position.set(0.38, -0.36, -0.66);
    camera.add(this.root);

    this.currentLevel = -1;
    this.activeMesh = null;
    this.spinPart = null;
    this.suctionBeam = null;

    this.createBeam();
    this.setTool(0);
  }

  createBeam() {
    const geo = new THREE.ConeGeometry(0.42, 5.2, 18, 1, true);
    geo.translate(0, -2.6, 0);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float swirl = sin((vUv.x * 5.0 + vUv.y * 2.2) * 6.2832 + uTime * 9.0) * 0.5 + 0.5;
          float rings = sin(vUv.y * 42.0 - uTime * 26.0) * 0.5 + 0.5;
          float streak = pow(swirl, 5.0) * 0.8 + pow(rings, 8.0) * 0.35;
          float fade = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          gl_FragColor = vec4(vec3(0.62, 0.86, 1.0), (0.05 + streak * 0.3) * fade);
        }
      `,
    });
    this.suctionBeam = new THREE.Mesh(geo, mat);
    this.suctionBeam.position.set(0, 0.04, -0.52);
    this.suctionBeam.visible = false;
    this.root.add(this.suctionBeam);
  }

  createHand() {
    const hand = new THREE.Group();
    const glove = new THREE.MeshStandardMaterial({ color: 0xf07a1e, roughness: 0.75 });
    const gloveDark = new THREE.MeshStandardMaterial({ color: 0x343a42, roughness: 0.8 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0xf0f1ee, roughness: 0.85 });
    const add = (geo, mat, p, r = [0, 0, 0], sc = [1, 1, 1]) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...p);
      m.rotation.set(...r);
      m.scale.set(...sc);
      hand.add(m);
    };
    const finger = new THREE.CapsuleGeometry(0.0165, 0.05, 6, 12);
    add(new THREE.SphereGeometry(0.052, 20, 14), glove, [0.03, 0, 0.018], [0, 0, 0], [0.75, 1.1, 0.95]);
    for (let i = 0; i < 4; i++) add(finger, glove, [0.002, 0.043 - i * 0.029, -0.03], [0, 0, Math.PI / 2]);
    add(finger, glove, [-0.024, 0.036, 0.012], [0.9, 0, 0.35]);
    add(new THREE.CylinderGeometry(0.046, 0.05, 0.05, 20), gloveDark, [0.062, -0.052, 0.07], [0.95, 0, 0.6]);
    add(new THREE.CylinderGeometry(0.055, 0.082, 0.4, 24), sleeve, [0.165, -0.2, 0.235], [0.95, 0, 0.6]);
    add(new THREE.CylinderGeometry(0.0605, 0.066, 0.045, 24), glove, [0.106, -0.112, 0.145], [0.95, 0, 0.6]);
    hand.position.set(0.02, -0.14, 0.1);
    return hand;
  }

  setTool(level) {
    const safeLevel = Math.max(0, Math.min(level, GUN_CONFIGS.length - 1));
    if (this.currentLevel === safeLevel) return;
    this.currentLevel = safeLevel;

    buildStyledGun(safeLevel)
      .then(({ group, spinPart, cfg }) => {
        if (this.currentLevel !== safeLevel) return;
        if (this.activeMesh) this.root.remove(this.activeMesh);
        this.spinPart = spinPart;

        const holder = new THREE.Group();
        if (!cfg.isFan) {
          // Разворачиваем пушку дулом вперёд (-Z)
          group.rotation.y = Math.PI;
        }
        group.scale.setScalar(cfg.scale);
        group.position.set(0, 0.02, cfg.zOff);
        holder.add(group);
        const hand = this.createHand();
        if (cfg.isFan) hand.position.set(0, -0.02, 0);
        holder.add(hand);

        this.activeMesh = holder;
        this.root.add(holder);
      })
      .catch((err) => console.error('Ошибка сборки 3D-пушки:', err));
  }

  getNozzleWorldPosition(targetVec) {
    this.root.getWorldPosition(targetVec);
    return targetVec;
  }

  update(dt, time, isMoving, isUsing, visibleTool) {
    this.root.visible = visibleTool;
    if (!visibleTool) return;

    const bob = isMoving ? Math.sin(time * 9.5) * 0.015 : Math.sin(time * 2.2) * 0.004;
    this.root.position.y = -0.36 + bob;
    this.root.position.x = 0.38 + (isMoving ? Math.cos(time * 4.75) * 0.01 : 0);

    if (isUsing) {
      if (this.currentLevel === 0) {
        this.root.rotation.z = Math.sin(time * 22) * 0.35;
        this.root.rotation.x = Math.cos(time * 22) * 0.12;
        this.suctionBeam.visible = false;
      } else {
        this.root.rotation.z = (Math.random() - 0.5) * 0.022;
        this.root.rotation.x = 0.055;
        if (this.spinPart) {
          this.spinPart.rotation.z += dt * 16;
          if (this.currentLevel === 4) this.spinPart.rotation.x += dt * 8;
        }
        this.suctionBeam.visible = true;
        this.suctionBeam.material.uniforms.uTime.value = time;
      }
    } else {
      if (this.spinPart) this.spinPart.rotation.z += dt * 2.2;
      this.root.rotation.z = THREE.MathUtils.lerp(this.root.rotation.z, 0, dt * 10);
      this.root.rotation.x = THREE.MathUtils.lerp(this.root.rotation.x, 0, dt * 10);
      this.suctionBeam.visible = false;
    }
  }
}
