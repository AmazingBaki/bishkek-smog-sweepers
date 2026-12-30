import * as THREE from 'three';
import { gameToLatLon, latLonToTileFloat, tileToLatLon, latLonToGame, getOsmTileUrl } from './geo.js';

// Полноэкранная интерактивная карта Бишкека на реальных тайлах OpenStreetMap (клавиша M)
// Панорамирование, зум колёсиком/+/-, 14 ориентиров, клик по любой улице -> метка маршрута или переезд УАЗа!
export class FullBishkekMap {
  constructor(scene, canvas, callbacks = {}) {
    this.scene = scene;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cb = callbacks;

    this.open = false;
    this.zoom = 14;
    this.centerX = 0; // игровые координаты центра карты
    this.centerZ = 0;
    this.tileCache = new Map();
    this.dragging = false;
    this.dragMoved = false;
    this.dragStart = { x: 0, y: 0, cx: 0, cz: 0 };

    this.waypoint = null; // { x, z, label }
    this.selectedPoint = null; // { x, z, label }
    this.lastDrawState = null;

    // 3D-маяк цели маршрута в мире (голубой луч в небо + пульсирующее кольцо!)
    this.beaconGroup = new THREE.Group();
    this.beaconGroup.visible = false;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 1.4, 160, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
      })
    );
    beam.position.y = 80;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.8, 4.0, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    this.beaconGroup.add(beam, ring);
    this.beaconRing = ring;
    scene.add(this.beaconGroup);

    this.bindEvents();
  }

  getTile(z, x, y) {
    const key = `${z}_${x}_${y}`;
    let entry = this.tileCache.get(key);
    if (!entry) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      entry = { img, ready: false };
      img.onload = () => {
        entry.ready = true;
        if (this.open && this.lastDrawState) this.draw(this.lastDrawState);
      };
      img.src = getOsmTileUrl(z, x, y);
      this.tileCache.set(key, entry);
    }
    return entry;
  }

  pxPerGameUnit(lat) {
    const tilePx = 256;
    const metersPerTile = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, this.zoom);
    return tilePx / (metersPerTile * 0.55);
  }

  screenToWorld(sx, sy) {
    const { lat } = gameToLatLon(this.centerX, this.centerZ);
    const scale = this.pxPerGameUnit(lat);
    const wx = this.centerX + (sx - this.canvas.width / 2) / scale;
    const wz = this.centerZ + (sy - this.canvas.height / 2) / scale;
    return { x: wx, z: wz };
  }

  worldToScreen(wx, wz) {
    const { lat } = gameToLatLon(this.centerX, this.centerZ);
    const scale = this.pxPerGameUnit(lat);
    return [
      this.canvas.width / 2 + (wx - this.centerX) * scale,
      this.canvas.height / 2 + (wz - this.centerZ) * scale,
    ];
  }

  setWaypoint(x, z, label = 'Метка на карте') {
    this.waypoint = { x, z, label };
    this.beaconGroup.position.set(x, 0, z);
    this.beaconGroup.visible = true;
    if (this.cb.onWaypoint) this.cb.onWaypoint(this.waypoint);
  }

  clearWaypoint() {
    this.waypoint = null;
    this.beaconGroup.visible = false;
  }

  centerOn(x, z) {
    this.centerX = x;
    this.centerZ = z;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width > 10 && rect.height > 10) {
      this.canvas.width = Math.round(rect.width);
      this.canvas.height = Math.round(rect.height);
    }
  }

  bindEvents() {
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.open) return;
      this.dragging = true;
      this.dragMoved = false;
      this.dragStart = { x: e.clientX, y: e.clientY, cx: this.centerX, cz: this.centerZ };
    });

    window.addEventListener('mousemove', (e) => {
      if (!this.dragging || !this.open) return;
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      if (Math.hypot(dx, dy) > 5) this.dragMoved = true;
      const { lat } = gameToLatLon(this.centerX, this.centerZ);
      const scale = this.pxPerGameUnit(lat);
      this.centerX = THREE.MathUtils.clamp(this.dragStart.cx - dx / scale, -2100, 2100);
      this.centerZ = THREE.MathUtils.clamp(this.dragStart.cz - dy / scale, -1400, 3200);
      if (this.lastDrawState) this.draw(this.lastDrawState);
    });

    window.addEventListener('mouseup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.dragMoved && this.open) {
        const rect = this.canvas.getBoundingClientRect();
        const sx = ((e.clientX - rect.left) / rect.width) * this.canvas.width;
        const sy = ((e.clientY - rect.top) / rect.height) * this.canvas.height;
        const worldPt = this.screenToWorld(sx, sy);

        // Проверяем, кликнул ли игрок рядом с одним из 14 ориентиров
        let label = 'Выбранная улица Бишкека';
        if (this.lastDrawState && this.lastDrawState.landmarks) {
          for (const lm of this.lastDrawState.landmarks) {
            const [lx, ly] = this.worldToScreen(lm.x, lm.z);
            if (Math.hypot(sx - lx, sy - ly) < 18) {
              worldPt.x = lm.x;
              worldPt.z = lm.z;
              label = lm.name;
              break;
            }
          }
        }
        this.selectedPoint = { x: worldPt.x, z: worldPt.z, label };
        this.setWaypoint(worldPt.x, worldPt.z, label);
        if (this.cb.onSelectPoint) this.cb.onSelectPoint(this.selectedPoint);
        if (this.lastDrawState) this.draw(this.lastDrawState);
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.open) return;
        e.preventDefault();
        this.setZoom(this.zoom + (e.deltaY < 0 ? 1 : -1));
      },
      { passive: false }
    );
  }

  setZoom(nextZ) {
    this.zoom = THREE.MathUtils.clamp(nextZ, 12, 17);
    if (this.open && this.lastDrawState) this.draw(this.lastDrawState);
  }

  update3D(time, playerPos) {
    if (!this.waypoint) return;
    const pulse = 1 + Math.sin(time * 4.5) * 0.14;
    this.beaconRing.scale.set(pulse, pulse, 1);
    if (playerPos && Math.hypot(playerPos.x - this.waypoint.x, playerPos.z - this.waypoint.z) < 22) {
      this.clearWaypoint();
      if (this.cb.onArrive) this.cb.onArrive();
    }
  }

  draw(info) {
    this.lastDrawState = info;
    if (!this.open) return;
    this.resize();
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const halfW = W / 2;
    const halfH = H / 2;

    ctx.fillStyle = '#dce6ef';
    ctx.fillRect(0, 0, W, H);

    // 1. Реальные тайлы OpenStreetMap Бишкека
    const { lat, lon } = gameToLatLon(this.centerX, this.centerZ);
    const centerTile = latLonToTileFloat(lat, lon, this.zoom);
    const tilePx = 256;

    const spanX = Math.ceil(halfW / tilePx) + 1;
    const spanY = Math.ceil(halfH / tilePx) + 1;
    const minTx = Math.floor(centerTile.x) - spanX;
    const maxTx = Math.floor(centerTile.x) + spanX;
    const minTy = Math.floor(centerTile.y) - spanY;
    const maxTy = Math.floor(centerTile.y) + spanY;

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const t = this.getTile(this.zoom, tx, ty);
        const dx = halfW + (tx - centerTile.x) * tilePx;
        const dy = halfH + (ty - centerTile.y) * tilePx;
        if (t.ready) {
          ctx.drawImage(t.img, dx, dy, tilePx + 0.5, tilePx + 0.5);
        }
      }
    }

    // 2. Полупрозрачный слой смога и очищенных зелёных зон
    const scale = this.pxPerGameUnit(lat);
    if (info.sootLayer) {
      const step = 2;
      const gRes = info.sootLayer.gridRes;
      const cellWorld = info.sootLayer.size / gRes;
      const cellPx = Math.ceil(cellWorld * step * scale) + 1;
      for (let gz = 0; gz < gRes; gz += step) {
        for (let gx = 0; gx < gRes; gx += step) {
          const val = info.sootLayer.grid[gz * gRes + gx];
          const wx = (gx / gRes - 0.5) * info.sootLayer.size;
          const wz = (gz / gRes - 0.5) * info.sootLayer.size;
          const [mx, my] = this.worldToScreen(wx, wz);
          if (mx + cellPx < 0 || mx > W || my + cellPx < 0 || my > H) continue;
          ctx.fillStyle = val < 0.35 ? 'rgba(34, 154, 84, 0.25)' : `rgba(110, 92, 70, ${0.14 + val * 0.18})`;
          ctx.fillRect(mx, my, cellPx, cellPx);
        }
      }
    }

    // 3. Ориентиры Бишкека (14 точек)
    for (const lm of info.landmarks || []) {
      const [lx, ly] = this.worldToScreen(lm.x, lm.z);
      if (lx < -40 || lx > W + 40 || ly < -40 || ly > H + 40) continue;
      ctx.fillStyle = lm.accent || '#f5b700';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lx, ly, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.font = '700 11.5px "IBM Plex Sans", sans-serif';
      const tw = ctx.measureText(lm.name).width;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(lx + 9, ly - 10, tw + 10, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(lm.name, lx + 14, ly + 4);
    }

    // 4. Линия маршрута к выбранной метке
    const [px, py] = this.worldToScreen(info.playerPos.x, info.playerPos.z);
    if (this.waypoint) {
      const [wx, wy] = this.worldToScreen(this.waypoint.x, this.waypoint.z);
      ctx.save();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(wx, wy);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(wx, wy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 5. Друзья в коопе
    if (info.coopPeers) {
      for (const peer of info.coopPeers.values()) {
        const [cx, cy] = this.worldToScreen(peer.group.position.x, peer.group.position.z);
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 6. Позиция игрока / УАЗа
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-info.playerYaw);
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
