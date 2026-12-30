import { WebSocketServer } from 'ws';

const PORT = 5174;
const wss = new WebSocketServer({ port: PORT });

// rooms: Map<roomId, Map<clientId, { ws, name, x, y, z, yaw, driving }>>
const rooms = new Map();
let nextId = 1;

function broadcast(roomId, payload, excludeId = null) {
  const room = rooms.get(roomId);
  if (!room) return;
  const msg = JSON.stringify(payload);
  for (const [id, peer] of room.entries()) {
    if (id !== excludeId && peer.ws.readyState === 1) {
      peer.ws.send(msg);
    }
  }
}

wss.on('connection', (ws) => {
  const clientId = `p${nextId++}`;
  let currentRoom = null;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (data.type === 'join') {
      const roomId = String(data.room || 'BISH-01').toUpperCase().slice(0, 16);
      const name = String(data.name || 'Смогочиститель').slice(0, 18);
      currentRoom = roomId;

      if (!rooms.has(roomId)) rooms.set(roomId, new Map());
      const room = rooms.get(roomId);

      // Отправляем новичку список уже присутствующих игроков
      const existing = [];
      for (const [id, p] of room.entries()) {
        existing.push({ id, name: p.name, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
      }
      ws.send(JSON.stringify({ type: 'welcome', id: clientId, room: roomId, peers: existing }));

      room.set(clientId, { ws, name, x: 0, y: 1.75, z: 4, yaw: Math.PI, driving: false });
      broadcast(roomId, { type: 'peer_join', id: clientId, name }, clientId);
      return;
    }

    if (!currentRoom) return;
    const room = rooms.get(currentRoom);
    const self = room?.get(clientId);
    if (!self) return;

    if (data.type === 'move') {
      self.x = data.x;
      self.y = data.y;
      self.z = data.z;
      self.yaw = data.yaw;
      self.driving = !!data.driving;
      broadcast(
        currentRoom,
        { type: 'peer_move', id: clientId, x: data.x, y: data.y, z: data.z, yaw: data.yaw, driving: self.driving },
        clientId
      );
    } else if (data.type === 'scrub' || data.type === 'place_belt' || data.type === 'smog_clear') {
      broadcast(currentRoom, { ...data, id: clientId }, clientId);
    }
  });

  ws.on('close', () => {
    if (!currentRoom) return;
    const room = rooms.get(currentRoom);
    if (room) {
      room.delete(clientId);
      broadcast(currentRoom, { type: 'peer_leave', id: clientId });
      if (room.size === 0) rooms.delete(currentRoom);
    }
  });
});

console.log(`Bishkek Smog Sweepers Co-Op WebSocket server listening on ws://localhost:${PORT}`);
