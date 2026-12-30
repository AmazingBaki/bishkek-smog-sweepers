import { gameToLatLon, latLonToTileFloat, getOsmTileUrl } from './geo.js';

// Живая карта Бишкека на реальных тайлах OpenStreetMap (следует за игроком, как в astana.sunggat.com!)
// Показывает реальные улицы Бишкека с подписями + зоны смога и очищенные зелёные зоны
export class BishkekMinimap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.size = canvas.width;
    this.zoom = 15; // Реальные названия улиц Бишкека (Чуй, Киевская, Эркиндик, ЦУМ и т.д.)
    this.tileCache = new Map(); // "z_x_y" -> { img, ready }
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
      };
      img.src = getOsmTileUrl(z, x, y);
      this.tileCache.set(key, entry);
    }
    return entry;
  }

  update({ playerPos, playerYaw, bunkerPos, sootLayer }) {
    const ctx = this.ctx;
    const S = this.size;
    const half = S / 2;

    ctx.fillStyle = '#e8ecef';
    ctx.fillRect(0, 0, S, S);

    // 1. Рисуем реальные тайлы OpenStreetMap, центрированные на текущих GPS-координатах игрока!
    const { lat, lon } = gameToLatLon(playerPos.x, playerPos.z);
    const centerTile = latLonToTileFloat(lat, lon, this.zoom);
    const tilePx = 180; // Масштаб отображения одного тайла на мини-карте

    const minTx = Math.floor(centerTile.x - 1.5);
    const maxTx = Math.floor(centerTile.x + 1.5);
    const minTy = Math.floor(centerTile.y - 1.5);
    const maxTy = Math.floor(centerTile.y + 1.5);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        const t = this.getTile(this.zoom, tx, ty);
        const dx = half + (tx - centerTile.x) * tilePx;
        const dy = half + (ty - centerTile.y) * tilePx;
        if (t.ready) {
          ctx.drawImage(t.img, dx, dy, tilePx + 0.5, tilePx + 0.5);
        }
      }
    }

    // Перевод игровых смещений (dx, dz) в пиксели мини-карты
    const metersPerTile = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, this.zoom);
    const gameUnitsPerTile = metersPerTile * 0.55;
    const pxPerGameUnit = tilePx / gameUnitsPerTile;

    const toMini = (wx, wz) => [
      half + (wx - playerPos.x) * pxPerGameUnit,
      half + (wz - playerPos.z) * pxPerGameUnit,
    ];

    // 2. Полупрозрачный слой смога / очищенных зон поверх реальной карты Бишкека
    if (sootLayer) {
      const step = 2;
      const gRes = sootLayer.gridRes;
      const cellWorld = sootLayer.size / gRes;
      const cellPx = Math.ceil(cellWorld * step * pxPerGameUnit) + 1;

      for (let gz = 0; gz < gRes; gz += step) {
        for (let gx = 0; gx < gRes; gx += step) {
          const val = sootLayer.grid[gz * gRes + gx];
          const wx = (gx / gRes - 0.5) * sootLayer.size;
          const wz = (gz / gRes - 0.5) * sootLayer.size;
          const [mx, my] = toMini(wx, wz);
          if (mx + cellPx < 0 || mx > S || my + cellPx < 0 || my > S) continue;

          if (val < 0.35) {
            ctx.fillStyle = 'rgba(34, 154, 84, 0.28)';
            ctx.fillRect(mx, my, cellPx, cellPx);
          } else {
            ctx.fillStyle = `rgba(110, 92, 70, ${0.18 + val * 0.22})`;
            ctx.fillRect(mx, my, cellPx, cellPx);
          }
        }
      }
    }

    // 3. Ориентир «Таза-Бункер» на Площади Ала-Тоо
    const [bx, by] = toMini(bunkerPos.x, bunkerPos.z);
    if (bx >= -10 && bx <= S + 10 && by >= -10 && by <= S + 10) {
      ctx.fillStyle = '#e5a00d';
      ctx.strokeStyle = '#161b22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Стрелка игрока/машины строго в центре карты
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
