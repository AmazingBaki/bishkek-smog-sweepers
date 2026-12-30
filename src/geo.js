// Точная проекция координат Бишкека <-> Игровой мир <-> Тайлы OpenStreetMap (Web Mercator)
export const CENTER_LAT = 42.8765;
export const CENTER_LON = 74.6037;
export const M_PER_LAT = 111132;
export const M_PER_LON = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180);
export const MAP_SCALE = 0.55;

export function latLonToGame(lat, lon) {
  return [
    (lon - CENTER_LON) * M_PER_LON * MAP_SCALE,
    -(lat - CENTER_LAT) * M_PER_LAT * MAP_SCALE,
  ];
}

export function gameToLatLon(x, z) {
  return {
    lat: CENTER_LAT - z / (M_PER_LAT * MAP_SCALE),
    lon: CENTER_LON + x / (M_PER_LON * MAP_SCALE),
  };
}

export function latLonToTileFloat(lat, lon, zoom) {
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

export function tileToLatLon(tx, ty, zoom) {
  const n = Math.pow(2, zoom);
  const lon = (tx / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * ty) / n)));
  const lat = (latRad * 180) / Math.PI;
  return { lat, lon };
}

export function tileToGameRect(tx, ty, zoom) {
  const nw = tileToLatLon(tx, ty, zoom);
  const se = tileToLatLon(tx + 1, ty + 1, zoom);
  const [x0, z0] = latLonToGame(nw.lat, nw.lon);
  const [x1, z1] = latLonToGame(se.lat, se.lon);
  return {
    minX: Math.min(x0, x1),
    maxX: Math.max(x0, x1),
    minZ: Math.min(z0, z1),
    maxZ: Math.max(z0, z1),
    cx: (x0 + x1) * 0.5,
    cz: (z0 + z1) * 0.5,
    w: Math.abs(x1 - x0),
    h: Math.abs(z1 - z0),
  };
}

// Официальные бесплатные тайлы OpenStreetMap (без API-ключа, с реальными названиями улиц Бишкека!)
export function getOsmTileUrl(z, x, y) {
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}
