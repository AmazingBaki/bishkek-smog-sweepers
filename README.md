# Bishkek Smog Sweepers

A 3D browser game about cleaning Bishkek's winter smog on a real **OpenStreetMap 3D city map**, built with **Three.js**, **Vite**, and a **WebSocket co-op multiplayer server**.

## Features

- **Real OpenStreetMap 3D City:** Chunk-streamed 3D buildings, landmarks, and streets of Bishkek (`scripts/fetch-bishkek-chunks.mjs`, `src/cityChunkManager.js`).
- **Smog & Soot Simulation:** Dynamic winter atmosphere, volumetric smog, soot layers, and post-processing effects.
- **Vehicles, Gear & Automation:** Drivable vehicles, air-cleaning blasters, drones, purifiers, towers, conveyors, and an in-game upgrade shop.
- **Co-op Multiplayer:** Optional WebSocket co-op server (`server/coop-server.mjs`) for playing together in real time.

## Tech Stack

- **3D Engine:** Three.js (`^0.172.0`)
- **Bundler:** Vite (`^6.1.0`)
- **Multiplayer:** Node.js + `ws`

## Quick Start

```bash
git clone https://github.com/AmazingBaki/bishkek-smog-sweepers.git
cd bishkek-smog-sweepers
npm install
npm run dev
```

To run the co-op multiplayer server alongside the client:

```bash
npm run coop
```

To create a production build:

```bash
npm run build
```

## License

Licensed under the [MIT License](LICENSE).
