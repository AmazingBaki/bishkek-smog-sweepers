import * as THREE from 'three';

function createNameplate(name) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(20, 24, 30, 0.85)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 240, 48, 10);
  ctx.fill();
  ctx.strokeStyle = '#f5b700';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#f3f0e6';
  ctx.font = '800 24px Rubik, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, 128, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(2.4, 0.6, 1);
  return sp;
}

export class CoopClient {
  constructor(scene, callbacks = {}) {
    this.scene = scene;
    this.cb = callbacks;
    this.ws = null;
    this.connected = false;
    this.roomId = '';
    this.myId = null;
    this.peers = new Map(); // id -> { group, targetPos, targetYaw }
    this.lastSend = 0;
  }

  createPeerAvatar(name) {
    const g = new THREE.Group();

    // Тело в светоотражающем жилете ДЧВ!
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.4, 1.15, 10),
      new THREE.MeshStandardMaterial({ color: 0xf5b700, roughness: 0.5 })
    );
    body.position.y = 0.85;
    g.add(body);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xf3d1b0, roughness: 0.7 })
    );
    head.position.y = 1.65;
    g.add(head);

    // Каска «Таза Аба»
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.31, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 })
    );
    helmet.position.y = 1.7;
    g.add(helmet);

    const tag = createNameplate(name);
    tag.position.y = 2.35;
    g.add(tag);

    this.scene.add(g);
    return g;
  }

  connect(roomId, playerName) {
    if (this.ws) this.disconnect();
    this.roomId = roomId.toUpperCase();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    try {
      this.ws = new WebSocket(url);
    } catch {
      if (this.cb.onStatus) this.cb.onStatus('Не удалось подключиться к серверу коопа');
      return;
    }

    this.ws.onopen = () => {
      this.connected = true;
      this.ws.send(JSON.stringify({ type: 'join', room: this.roomId, name: playerName }));
      if (this.cb.onStatus) this.cb.onStatus(`Комната ${this.roomId} • Онлайн`);
    };

    this.ws.onmessage = (ev) => {
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (msg.type === 'welcome') {
        this.myId = msg.id;
        for (const p of msg.peers || []) {
          this.addPeer(p.id, p.name, p.x, p.y, p.z, p.yaw);
        }
        if (this.cb.onPeerCount) this.cb.onPeerCount(this.peers.size + 1);
      } else if (msg.type === 'peer_join') {
        this.addPeer(msg.id, msg.name, 0, 1.75, 4, Math.PI);
        if (this.cb.onPeerCount) this.cb.onPeerCount(this.peers.size + 1);
        if (this.cb.onJoinNotify) this.cb.onJoinNotify(`${msg.name} зашёл в смену!`);
      } else if (msg.type === 'peer_leave') {
        this.removePeer(msg.id);
        if (this.cb.onPeerCount) this.cb.onPeerCount(this.peers.size + 1);
      } else if (msg.type === 'peer_move') {
        const peer = this.peers.get(msg.id);
        if (peer) {
          peer.targetPos.set(msg.x, Math.max(0, msg.y - 1.75), msg.z);
          peer.targetYaw = msg.yaw;
        }
      } else if (msg.type === 'scrub' && this.cb.onRemoteScrub) {
        this.cb.onRemoteScrub(msg.x, msg.z, msg.r);
      } else if (msg.type === 'place_belt' && this.cb.onRemoteBelt) {
        this.cb.onRemoteBelt(msg.x, msg.z, msg.yaw);
      }
    };

    this.ws.onerror = () => {
      this.connected = false;
      if (this.cb.onStatus) this.cb.onStatus('Офлайн (соло-режим)');
    };

    this.ws.onclose = () => {
      this.connected = false;
      this.clearPeers();
      if (this.cb.onStatus) this.cb.onStatus('Отключено (соло)');
    };
  }

  addPeer(id, name, x, y, z, yaw) {
    if (this.peers.has(id)) return;
    const group = this.createPeerAvatar(name);
    group.position.set(x || 0, Math.max(0, (y || 1.75) - 1.75), z || 4);
    this.peers.set(id, {
      group,
      targetPos: group.position.clone(),
      targetYaw: yaw || 0,
    });
  }

  removePeer(id) {
    const p = this.peers.get(id);
    if (!p) return;
    this.scene.remove(p.group);
    this.peers.delete(id);
  }

  clearPeers() {
    for (const id of Array.from(this.peers.keys())) this.removePeer(id);
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected = false;
    this.clearPeers();
  }

  sendMove(x, y, z, yaw, driving, nowMs) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return;
    if (nowMs - this.lastSend < 60) return; // ~16 Hz
    this.lastSend = nowMs;
    this.ws.send(JSON.stringify({ type: 'move', x, y, z, yaw, driving }));
  }

  sendScrub(x, z, r) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify({ type: 'scrub', x, z, r }));
  }

  sendPlaceBelt(x, z, yaw) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return;
    this.ws.send(JSON.stringify({ type: 'place_belt', x, z, yaw }));
  }

  update(dt) {
    for (const peer of this.peers.values()) {
      peer.group.position.lerp(peer.targetPos, Math.min(1, dt * 12));
      peer.group.rotation.y = peer.targetYaw;
    }
  }
}
