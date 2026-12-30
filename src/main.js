import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CinematicColorGradingShader } from './postfx.js';
import {
  TOOLS,
  TANKS,
  SUIT_UPGRADES,
  AUTOMATION_ITEMS,
  DISTRICTS,
  RADIO_MESSAGES,
} from './config.js';
import { sound } from './audio.js';
import { buildBishkekWorld } from './world.js';
import { SmogSystem } from './smog.js';
import { ViewModel } from './viewmodel.js';
import { AutomationSystem } from './automation.js';
import { SootLayer } from './sootLayer.js';
import { SweeperTruck } from './vehicle.js';
import { ConveyorSystem } from './conveyors.js';
import { CoopClient } from './coop.js';
import { TactileFX } from './particles.js';
import { BishkekMinimap } from './minimap.js';
import { FullBishkekMap } from './fullMap.js';
import { ArtifactSystem, ARTIFACT_DEFS } from './artifacts.js';
import { CityEventSystem } from './events.js';
import { renderModernShop } from './shopUI.js';

const SAVE_KEY = 'bishkek_smog_sweepers_v2';

// ===== DOM ЭЛЕМЕНТЫ =====
const container = document.getElementById('game-container');
const overlayStart = document.getElementById('overlay-start');
const overlayPause = document.getElementById('overlay-pause');
const overlayVictory = document.getElementById('overlay-victory');
const shopModal = document.getElementById('shop-modal');
const coopModal = document.getElementById('coop-modal');
const navModal = document.getElementById('nav-modal');
const navLandmarksGrid = document.getElementById('nav-landmarks-grid');
const mapModal = document.getElementById('map-modal');
const fullmapCanvas = document.getElementById('fullmap-canvas');
const fullmapSelectedInfo = document.getElementById('fullmap-selected-info');
const btnMapTeleport = document.getElementById('btn-map-teleport');
const btnMapClearWp = document.getElementById('btn-map-clear-wp');
const hudSpeedo = document.getElementById('hud-speedo');
const hudSpeedVal = document.getElementById('hud-speed-val');
const hud = document.getElementById('hud');

const hudAqi = document.getElementById('hud-aqi');
const aqiBox = document.getElementById('aqi-box');
const hudAqiStatus = document.getElementById('hud-aqi-status');
const hudSmogLeft = document.getElementById('hud-smog-left');
const hudCleanBar = document.getElementById('hud-clean-bar');
const hudVisibility = document.getElementById('hud-visibility');
const hudDay = document.getElementById('hud-day');

const hudSoms = document.getElementById('hud-soms');
const hudTankText = document.getElementById('hud-tank-text');
const hudTankFill = document.getElementById('hud-tank-fill');
const hudTankValue = document.getElementById('hud-tank-value');
const hudDistrict = document.getElementById('hud-district');
const hudCompassDir = document.getElementById('hud-compass-dir');
const hudBunkerDist = document.getElementById('hud-bunker-dist');
const hudCoopStatus = document.getElementById('hud-coop-status');
const hudFps = document.getElementById('hud-fps');
const hudEventBanner = document.getElementById('hud-event-banner');
const coopModalStatus = document.getElementById('coop-modal-status');
const smogVignette = document.getElementById('smog-vignette');

const crosshair = document.getElementById('crosshair');
const interactPrompt = document.getElementById('interact-prompt');
const interactText = document.getElementById('interact-text');
const floatingFeedback = document.getElementById('floating-feedback');
const radioMsg = document.getElementById('radio-msg');

const slotToolName = document.getElementById('slot-tool-name');
const slotToolLvl = document.getElementById('slot-tool-lvl');
const slotPurifierCount = document.getElementById('slot-purifier-count');
const slotDroneCount = document.getElementById('slot-drone-count');
const slotTowerCount = document.getElementById('slot-tower-count');
const slotConveyorCount = document.getElementById('slot-conveyor-count');
const slotGrenadeCount = document.getElementById('slot-grenade-count');
const hotbarSlots = document.querySelectorAll('.hotbar-slot');

const shopSoms = document.getElementById('shop-soms');
const shopDeltaEl = document.getElementById('shop-balance-delta');
const shopItemsEl = document.getElementById('shop-items');
const shopTabs = document.querySelectorAll('.shop-tab');
const shopArtCount = document.getElementById('shop-art-count');
const hudMinimapEl = document.getElementById('hud-minimap');
const minimapCanvas = document.getElementById('minimap-canvas');

// ===== СОСТОЯНИЕ ИГРЫ =====
const state = {
  started: false,
  paused: false,
  shopOpen: false,
  coopOpen: false,
  navOpen: false,
  mapOpen: false,
  victoryShown: false,
  sandboxMode: false,

  soms: 0,
  totalEarned: 0,
  totalCleared: 0,
  tankWeight: 0,
  tankValue: 0,

  toolLevel: 0,
  equippedTool: 0,
  tankLevel: 0,
  suit: {
    boots: false,
    mask: false,
    jetpack: false,
    recycler: false,
  },
  cannonOwned: false,
  truckOwned: true,
  collectedArtifacts: [],

  inv: {
    purifier: 0,
    drone: 0,
    tower: 0,
    conveyor: 2, // 2 стартовые секции конвейера для пробы!
    grenade: 1,
  },
  activeSlot: 0, // 0=инструмент, 1=ветерок, 2=дрон, 3=башня, 4=конвейер
  activeShopTab: 'tools',
  sensitivity: 1.0,
  flashlightOn: false,
  milestones: {
    firstSell: false,
    aqi350: false,
    aqi250: false,
    aqi150: false,
    aqi75: false,
    rareFound: false,
  },
  startTime: performance.now(),
};

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    state.soms = data.soms ?? 0;
    state.totalEarned = data.totalEarned ?? 0;
    state.toolLevel = data.toolLevel ?? 0;
    state.equippedTool = Math.min(state.toolLevel, data.equippedTool ?? state.toolLevel);
    state.tankLevel = data.tankLevel ?? 0;
    if (data.suit) Object.assign(state.suit, data.suit);
    if (data.inv) Object.assign(state.inv, data.inv);
    state.cannonOwned = !!data.cannonOwned;
    state.truckOwned = true;
    if (Array.isArray(data.collectedArtifacts)) state.collectedArtifacts = data.collectedArtifacts;
    document.getElementById('btn-reset-save').style.display = 'inline-block';
    return true;
  } catch {
    return false;
  }
}

function saveProgress() {
  try {
    localStorage.setItem(
      SAVE_KEY,
      JSON.stringify({
        soms: state.soms,
        totalEarned: state.totalEarned,
        toolLevel: state.toolLevel,
        equippedTool: state.equippedTool,
        tankLevel: state.tankLevel,
        suit: state.suit,
        inv: state.inv,
        cannonOwned: state.cannonOwned,
        truckOwned: state.truckOwned,
        collectedArtifacts: state.collectedArtifacts,
      })
    );
  } catch {
    // ignore
  }
}

loadSave();

// ===== THREE.JS СЦЕНА =====
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 1450);
camera.rotation.order = 'YXZ';
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
// Ограничиваем DPR до 1.5, чтобы страница никогда не тормозила с Reflector + Bloom!
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.appendChild(renderer.domElement);

// Post-Processing: сцена (HDR + MSAA) -> Bloom -> тонмаппинг -> цветокоррекция
const drawSize = renderer.getDrawingBufferSize(new THREE.Vector2());
const composer = new EffectComposer(
  renderer,
  new THREE.WebGLRenderTarget(drawSize.x, drawSize.y, { type: THREE.HalfFloatType, samples: 4 })
);
composer.setPixelRatio(renderer.getPixelRatio());
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.32,
  0.6,
  1.05 // порог выше белого снега: светятся только лампы, гирлянды и солнце
);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(CinematicColorGradingShader));

const flashlight = new THREE.SpotLight(0xfff4d6, 0, 55, Math.PI / 5, 0.4, 1.2);
flashlight.position.set(0, 0, 0);
flashlight.target.position.set(0, 0, -1);
camera.add(flashlight);
camera.add(flashlight.target);

// ===== СИСТЕМЫ ИГРЫ =====
const world = buildBishkekWorld(scene, renderer);
const sootLayer = new SootLayer(scene);
const smog = new SmogSystem(scene, world.chimneys);
const viewModel = new ViewModel(camera);
const automation = new AutomationSystem(scene, world.animated.cannonMountPos);
const truck = new SweeperTruck(scene);
const fx = new TactileFX(scene);
const minimap = new BishkekMinimap(minimapCanvas);
const fullMap = new FullBishkekMap(scene, fullmapCanvas, {
  onSelectPoint: (pt) => {
    const refPos = truck.driving ? truck.pos : player.pos;
    const distM = Math.round(Math.hypot(refPos.x - pt.x, refPos.z - pt.z) / 0.55);
    fullmapSelectedInfo.textContent = `Метка: ${pt.label} (${distM < 1000 ? `${distM} м` : `${(distM / 1000).toFixed(1)} км`})`;
    btnMapTeleport.disabled = false;
    btnMapClearWp.disabled = false;
  },
  onArrive: () => {
    addFloatingText('Вы прибыли к метке маршрута!', '#38bdf8');
    btnMapClearWp.disabled = true;
  },
});
const artifacts = new ArtifactSystem(scene, state.collectedArtifacts);
const cityEvents = new CityEventSystem(scene);

const bunkerDropPos = new THREE.Vector3(
  world.animated.bunkerPos.x,
  0,
  world.animated.bunkerPos.z + 5.6
);
const conveyors = new ConveyorSystem(scene, bunkerDropPos);

// Призрак для установки конвейера (ориентирован по взгляду)
const beltGhost = new THREE.Mesh(
  new THREE.BoxGeometry(2.1, 0.35, 5.5),
  new THREE.MeshBasicMaterial({ color: 0xf5b700, transparent: true, opacity: 0.4, wireframe: true })
);
beltGhost.visible = false;
scene.add(beltGhost);

const coop = new CoopClient(scene, {
  onStatus: (text) => {
    if (coopModalStatus) coopModalStatus.textContent = `Статус: ${text}`;
    if (hudCoopStatus) hudCoopStatus.textContent = coop.connected ? `${coop.roomId}` : 'Соло';
  },
  onPeerCount: (count) => {
    if (hudCoopStatus && coop.connected) hudCoopStatus.textContent = `${coop.roomId} (${count})`;
  },
  onJoinNotify: (text) => {
    addFloatingText(text, '#22c55e');
    showRadio(text);
  },
  onRemoteScrub: (x, z, r) => {
    sootLayer.scrubAt(x, z, r, 0.85);
  },
  onRemoteBelt: (x, z, yaw) => {
    conveyors.placeBelt(new THREE.Vector3(x, 0, z), yaw);
  },
});

viewModel.setTool(state.equippedTool);
if (state.cannonOwned) automation.installBunkerCannon();
if (state.truckOwned) truck.unlock();

// ===== КОНТРОЛЛЕР ИГРОКА =====
const player = {
  pos: new THREE.Vector3(0, 1.75, 4),
  vel: new THREE.Vector3(),
  yaw: Math.PI,
  pitch: 0.04,
  onGround: true,
  eyeHeight: 1.75,
  radius: 0.55,
};

const keys = {};
let mouseDown = false;
let rightMouseDown = false;
let pointerLocked = false;
let lastAutoSellTime = 0;
let lastCanisterSpawnTime = 0;
let scrubAccum = 0;
let dayPhase = 0.25;
let pulseCooldown = 0;
let highGraphics = true;
let fpsFrames = 0;
let fpsLastTime = performance.now();

function lockPointer() {
  if (!pointerLocked && renderer.domElement.requestPointerLock) {
    try {
      const res = renderer.domElement.requestPointerLock();
      if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch {
      // ignore
    }
  }
}

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === renderer.domElement;
  if (!pointerLocked && state.started && !state.shopOpen && !state.coopOpen && !state.victoryShown) {
    state.paused = true;
    overlayPause.classList.add('visible');
    sound.setSuction(false);
    mouseDown = false;
  }
});

document.addEventListener('mousemove', (e) => {
  if (state.paused || state.shopOpen || state.coopOpen) return;
  if (!pointerLocked && !rightMouseDown) return;
  const sens = 0.0022 * state.sensitivity;
  player.yaw -= e.movementX * sens;
  player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * sens, -1.42, 1.42);
});

document.addEventListener('contextmenu', (e) => {
  if (state.started) e.preventDefault();
});

document.addEventListener('mousedown', (e) => {
  if (e.button === 2) {
    rightMouseDown = true;
    // Озон-импульс на ПКМ, когда курсор захвачен в FPS!
    if (pointerLocked && state.started && !state.paused && !state.shopOpen && !state.coopOpen && !truck.driving) {
      triggerOzonePulse();
    }
    return;
  }
  if (e.button !== 0) return;
  if (!state.started || state.paused || state.shopOpen || state.coopOpen) return;
  if (!pointerLocked) lockPointer();
  mouseDown = true;

  if (!truck.driving && state.activeSlot >= 1 && state.activeSlot <= 4) {
    tryPlaceItem();
  }
});

document.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseDown = false;
  if (e.button === 2) rightMouseDown = false;
});

document.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!state.started) return;
  // Не перехватываем клавиши при вводе имени в модалке коопа
  if (document.activeElement && document.activeElement.tagName === 'INPUT') return;

  if (e.code === 'KeyB' || e.code === 'Tab') {
    e.preventDefault();
    if (state.shopOpen) closeShop();
    else openShop();
    return;
  }

  if (e.code === 'KeyJ') {
    if (state.coopOpen) closeCoop();
    else openCoop();
    return;
  }

  if (e.code === 'KeyN') {
    if (state.navOpen) closeNav();
    else openNav();
    return;
  }

  if (e.code === 'KeyM') {
    if (state.mapOpen) closeFullMap();
    else openFullMap();
    return;
  }

  if (state.shopOpen || state.coopOpen || state.navOpen || state.mapOpen) {
    if (e.code === 'Escape') {
      if (state.shopOpen) closeShop();
      if (state.coopOpen) closeCoop();
      if (state.navOpen) closeNav();
      if (state.mapOpen) closeFullMap();
    }
    return;
  }

  if (e.code === 'Digit1') {
    if (state.activeSlot === 0 && state.toolLevel > 0) {
      state.equippedTool = (state.equippedTool + 1) % (state.toolLevel + 1);
      viewModel.setTool(state.equippedTool);
      saveProgress();
      updateHUD();
      addFloatingText(`В руках: ${TOOLS[state.equippedTool].name}`, '#38bdf8');
    } else {
      selectSlot(0);
    }
  }
  if (e.code === 'Digit2') selectSlot(1);
  if (e.code === 'Digit3') selectSlot(2);
  if (e.code === 'Digit4') selectSlot(3);
  if (e.code === 'Digit5') selectSlot(4);

  if (e.code === 'KeyG') throwGrenade();
  if (e.code === 'KeyE') {
    if (!tryCapTecChimney()) trySellAtBunker(false);
  }
  if (e.code === 'KeyR' || e.code === 'Enter') toggleTruckDriving();
  if (e.code === 'BracketLeft') {
    const vName = truck.cycleVehicle();
    addFloatingText(`Гараж: ${vName}`, '#f5b700');
  }
  if (e.code === 'KeyC') {
    if (truck.driving) {
      const modeName = truck.cycleCamera();
      addFloatingText(`Камера: ${modeName}`, '#38bdf8');
    } else {
      openCoop();
    }
  }
  if (e.code === 'KeyQ') dropSootCanister();
  if (e.code === 'KeyF') {
    if (truck.driving) {
      const on = truck.toggleHeadlights();
      addFloatingText(on ? 'Фары УАЗа ВКЛ' : 'Фары УАЗа ВЫКЛ', '#fde047');
    } else {
      toggleFlashlight();
    }
  }
  if (e.code === 'KeyU') toggleMute();
  if (e.code === 'KeyV') hudMinimapEl.classList.toggle('expanded');
  if (e.code === 'KeyT') {
    // Быстрое переключение времени суток: Утро -> День -> Закат -> Вечер!
    const stops = [0.06, 0.28, 0.56, 0.8];
    const labels = ['Морозное утро', 'Зимний день', 'Закат над Ала-Тоо', 'Вечерний Бишкек'];
    let nextIdx = stops.findIndex((s) => s > dayPhase + 0.04);
    if (nextIdx === -1) nextIdx = 0;
    dayPhase = stops[nextIdx];
    addFloatingText(labels[nextIdx], '#f5b700');
    updateHUD();
  }
  if (e.code === 'KeyL') {
    highGraphics = !highGraphics;
    if (world.animated.wetReflector) world.animated.wetReflector.visible = highGraphics;
    bloomPass.enabled = highGraphics;
    world.animated.sunLight.castShadow = highGraphics;
    addFloatingText(highGraphics ? 'Графика: Кино (тени, отражения, свечение)' : 'Графика: Производительность', '#38bdf8');
  }
  if (e.code === 'KeyP') demoClearAllBishkek();
});

document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// ===== ДЕЙСТВИЯ ИГРОКА =====
function showRadio(text) {
  radioMsg.textContent = text;
}

function addFloatingText(text, color = '#f5b700') {
  const el = document.createElement('div');
  el.className = 'float-item';
  el.style.color = color;
  el.textContent = text;
  floatingFeedback.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}

function selectSlot(idx) {
  state.activeSlot = idx;
  hotbarSlots.forEach((el) => {
    el.classList.toggle('active', Number(el.dataset.slot) === idx);
  });
}

function toggleFlashlight() {
  state.flashlightOn = !state.flashlightOn;
  flashlight.intensity = state.flashlightOn ? (state.suit.mask ? 4.2 : 2.5) : 0;
  addFloatingText(state.flashlightOn ? 'Фонарь ВКЛ' : 'Фонарь ВЫКЛ', '#f3f0e6');
}

function toggleMute() {
  const muted = sound.toggleMute();
  document.getElementById('btn-mute-pause').textContent = muted ? 'Звук: ВЫКЛ' : 'Звук: ВКЛ';
  addFloatingText(muted ? 'Звук выключен' : 'Звук включён', '#a1aab8');
}

function getSellMultiplier() {
  return (state.suit.recycler ? 1.6 : 1.0) * (cityEvents ? cityEvents.priceMultiplier : 1.0);
}

// Озон-импульс (ПКМ): мгновенно сдувает ближайший смог и зачищает круг сажи 5 м!
function triggerOzonePulse() {
  if (pulseCooldown > 0) {
    addFloatingText(`Озон-импульс перезаряжается (${pulseCooldown.toFixed(1)} с)`, '#9aa3b2');
    return;
  }
  pulseCooldown = 5.5;
  sound.playGrenadeBoom();
  camera.getWorldDirection(camForward);
  const blastPos = camera.position.clone().addScaledVector(camForward, 6.5);
  blastPos.y = Math.max(1.2, blastPos.y);
  smog.spawnBurst(blastPos, 0x38bdf8, 8.5);

  const removedSoot = sootLayer.scrubAt(blastPos.x, blastPos.z, 5.2, 0.95);
  if (removedSoot > 0.05) {
    artifacts.checkRevealAt(blastPos.x, blastPos.z, 5.2, (art) => {
      sound.playPop(true);
      addFloatingText(`Найдено под сажей: ${art.name}`, '#facc15');
    });
  }

  let hitCount = 0;
  const maxCap = TANKS[state.tankLevel].capacity;
  for (let i = smog.puffs.length - 1; i >= 0; i--) {
    const p = smog.puffs[i];
    if (p.mesh.position.distanceToSquared(blastPos) <= 9.5 * 9.5) {
      hitCount++;
      const killed = smog.damageAndPull(p, 110, blastPos, 0, 1);
      if (killed) {
        state.tankWeight = Math.min(maxCap, state.tankWeight + p.cfg.weight);
        state.tankValue += p.cfg.value;
        cityEvents.onCollectedKg(p.cfg.weight, handleEventReward);
      }
    }
  }
  addFloatingText(hitCount > 0 ? `Озон-импульс: задето ${hitCount} облаков` : 'Озон-импульс!', '#38bdf8');
  updateHUD();
}

function handleEventReward(reward, label) {
  state.soms += reward;
  state.totalEarned += reward;
  sound.playSell();
  addFloatingText(`${label} (+${reward} с)`, '#22c55e');
  showRadio(`${label}! На ваш счёт зачислено ${reward} сомов.`);
  saveProgress();
  updateHUD();
}

function toggleTruckDriving() {
  if (truck.driving) {
    truck.driving = false;
    player.pos.set(truck.pos.x + 2.8, player.eyeHeight, truck.pos.z);
    player.yaw = truck.yaw + Math.PI;
    player.pitch = 0;
    addFloatingText('Вышли из «Тазалык-3000»', '#f3f0e6');
    return;
  }

  const dist = truck.getDistanceTo(player.pos);
  if (dist > 6.5) return;

  if (!state.truckOwned) {
    addFloatingText('Купи «Тазалык-3000» в Магазине (B) за 180 с!', '#f97316');
    return;
  }

  truck.driving = true;
  sound.setSuction(false);
  addFloatingText('ЗА РУЛЁМ «ТАЗАЛЫК-3000»! WASD — ехать, R — выйти', '#f5b700');
}

function dropSootCanister() {
  if (truck.driving) return;
  if (state.tankWeight < 10) {
    addFloatingText('Нужно минимум 10 кг сажи для канистры!', '#a1aab8');
    return;
  }
  const weightToDrop = Math.min(state.tankWeight, 15);
  const ratio = weightToDrop / state.tankWeight;
  const valToDrop = Math.max(15, Math.round(state.tankValue * ratio));

  state.tankWeight -= weightToDrop;
  state.tankValue -= valToDrop;

  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  const dropPos = player.pos.clone().addScaledVector(fwd, 2.2);
  dropPos.y = 1.2;
  conveyors.spawnCanister(dropPos, valToDrop);
  sound.playPlace();
  addFloatingText(`Канистра сброшена (${valToDrop} с)!`, '#f5b700');
  updateHUD();
}

function tryCapTecChimney() {
  for (const ch of world.chimneys) {
    if (ch.capped) continue;
    if (player.pos.distanceTo(ch.pos) <= 18) {
      ch.capped = true;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(3.6, 3.8, 2.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x229a54, emissive: 0x15803d, emissiveIntensity: 0.7 })
      );
      cap.position.copy(ch.pos);
      scene.add(cap);

      state.soms += 450;
      state.totalEarned += 450;
      sound.playSell();
      addFloatingText('Труба ТЭЦ закрыта фильтром (+450 с)', '#22c55e');
      const left = world.chimneys.filter((c) => !c.capped).length;
      showRadio(
        left > 0
          ? `HEPA-колпак установлен на трубу ТЭЦ. Осталось заглушить труб: ${left}.`
          : 'Все 3 трубы ТЭЦ Бишкек закрыты фильтрами — новые выбросы остановлены.'
      );
      saveProgress();
      updateHUD();
      return true;
    }
  }
  return false;
}

function trySellAtBunker(silentIfEmpty = false) {
  const refPos = truck.driving ? truck.pos : player.pos;
  const distToBunker = Math.hypot(
    refPos.x - world.animated.bunkerPos.x,
    refPos.z - world.animated.bunkerPos.z
  );
  if (distToBunker > 19.0) {
    if (!silentIfEmpty) {
      addFloatingText(`Подойди к «Таза-Бункеру» (${Math.round(distToBunker)} м)`, '#f5b700');
    }
    return;
  }
  if (state.tankWeight <= 0) {
    if (!silentIfEmpty) addFloatingText('Бак пуст — сначала собери сажу или смог!', '#a1aab8');
    return;
  }

  const earned = Math.round(state.tankValue * getSellMultiplier());
  state.soms += earned;
  state.totalEarned += earned;
  state.tankWeight = 0;
  state.tankValue = 0;
  sound.playSell();
  fx.launchBunkerCapsule(world.animated.bunkerPos);
  addFloatingText(`КАПСУЛА ЗАПУЩЕНА! +${earned} сомов!`, '#22c55e');

  if (!state.milestones.firstSell) {
    state.milestones.firstSell = true;
    showRadio(RADIO_MESSAGES.firstSell);
  }
  saveProgress();
  updateHUD();
}

function throwGrenade() {
  if (state.paused || state.shopOpen || state.coopOpen) return;
  if (state.inv.grenade <= 0) {
    addFloatingText('Нет озон-гранат! Купи в Магазине (B)', '#e11d48');
    return;
  }
  state.inv.grenade--;
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  const origin = camera.position.clone().addScaledVector(dir, 1.0);
  smog.throwOzoneGrenade(origin, dir);
  sound.playPlace();
  updateHUD();
  saveProgress();
}

function getPlacementPoint(dist = 6.0) {
  const flatDir = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
  const target = player.pos.clone().addScaledVector(flatDir, dist);
  target.y = 0;
  return target;
}

function tryPlaceItem() {
  const map = { 1: 'purifier', 2: 'drone', 3: 'tower', 4: 'conveyor' };
  const type = map[state.activeSlot];
  if (!type) return;
  if (state.inv[type] <= 0) {
    addFloatingText('Сначала купи устройство в Магазине (B)', '#e11d48');
    return;
  }

  const pos = getPlacementPoint(type === 'conveyor' ? 5.2 : 6.5);
  state.inv[type]--;

  if (type === 'purifier') {
    automation.placePurifier(pos);
    showRadio(RADIO_MESSAGES.purifierPlaced);
  } else if (type === 'drone') {
    automation.placeDrone(pos);
    showRadio(RADIO_MESSAGES.dronePlaced);
  } else if (type === 'tower') {
    automation.placeTower(pos);
    showRadio(RADIO_MESSAGES.towerPlaced);
  } else if (type === 'conveyor') {
    conveyors.placeBelt(pos, player.yaw);
    coop.sendPlaceBelt(pos.x, pos.z, player.yaw);
    showRadio(RADIO_MESSAGES.conveyorPlaced);
  }

  sound.playPlace();
  addFloatingText('Установлено!', '#38bdf8');
  if (state.inv[type] === 0) selectSlot(0);
  saveProgress();
  updateHUD();
}

// ===== МАГАЗИН И КООП-МОДАЛКИ =====
function openShop() {
  state.shopOpen = true;
  state.coopOpen = false;
  state.paused = false;
  mouseDown = false;
  sound.setSuction(false);
  overlayPause.classList.remove('visible');
  coopModal.classList.remove('visible');
  if (document.pointerLockElement) document.exitPointerLock();
  renderShop();
  shopModal.classList.add('visible');
}

function closeShop() {
  state.shopOpen = false;
  shopModal.classList.remove('visible');
  lockPointer();
}

function openNav() {
  state.navOpen = true;
  state.shopOpen = false;
  state.coopOpen = false;
  state.paused = false;
  mouseDown = false;
  sound.setSuction(false);
  overlayPause.classList.remove('visible');
  shopModal.classList.remove('visible');
  coopModal.classList.remove('visible');
  if (document.pointerLockElement) document.exitPointerLock();

  const refPos = truck.driving ? truck.pos : player.pos;
  const lms = world.chunkManager.getLandmarks();
  navLandmarksGrid.innerHTML = '';
  lms.forEach((lm) => {
    const distM = Math.round(Math.hypot(refPos.x - lm.x, refPos.z - lm.z) / 0.55);
    const btn = document.createElement('button');
    btn.className = 'nav-card';
    btn.innerHTML = `
      <span class="nav-card-name">${lm.name}</span>
      <span class="nav-card-dist">${distM < 1000 ? `${distM} м` : `${(distM / 1000).toFixed(1)} км`} • Переехать</span>
    `;
    btn.addEventListener('click', () => {
      // Перемещаем машину на ближайшую реальную улицу OpenStreetMap у ориентира!
      world.updateCityStreaming(lm.x, lm.z, clock.elapsedTime);
      const pose = world.chunkManager.findNearestRoadPose(lm.x, lm.z);
      const tx = pose ? pose.x : lm.x;
      const tz = pose ? pose.z : lm.z - 18;
      const tyaw = pose ? pose.yaw : Math.PI * 0.5;
      truck.teleportTo(tx, tz, tyaw);
      player.pos.set(tx + 3, player.eyeHeight, tz);
      if (!pose) {
        setTimeout(() => {
          const p2 = world.chunkManager.findNearestRoadPose(lm.x, lm.z);
          if (p2) truck.teleportTo(p2.x, p2.z, p2.yaw);
        }, 450);
      }
      closeNav();
      addFloatingText(`Район: ${lm.name}`, '#f5b700');
      updateHUD();
    });
    navLandmarksGrid.appendChild(btn);
  });
  navModal.classList.add('visible');
}

function closeNav() {
  state.navOpen = false;
  navModal.classList.remove('visible');
  if (state.started && !truck.driving) lockPointer();
}

function openFullMap() {
  state.mapOpen = true;
  state.shopOpen = false;
  state.coopOpen = false;
  state.navOpen = false;
  state.paused = false;
  mouseDown = false;
  sound.setSuction(false);
  sound.setEngine(false);
  overlayPause.classList.remove('visible');
  shopModal.classList.remove('visible');
  coopModal.classList.remove('visible');
  navModal.classList.remove('visible');
  if (document.pointerLockElement) document.exitPointerLock();

  const refPos = truck.driving ? truck.pos : player.pos;
  fullMap.open = true;
  fullMap.centerOn(refPos.x, refPos.z);
  mapModal.classList.add('visible');
  requestAnimationFrame(() => {
    fullMap.draw({
      playerPos: refPos,
      playerYaw: truck.driving ? truck.yaw + Math.PI : player.yaw,
      landmarks: world.chunkManager.getLandmarks(),
      sootLayer,
      coopPeers: coop.peers,
    });
  });
}

function closeFullMap() {
  state.mapOpen = false;
  fullMap.open = false;
  mapModal.classList.remove('visible');
  if (state.started && !truck.driving) lockPointer();
}

function openCoop() {
  state.coopOpen = true;
  state.shopOpen = false;
  state.paused = false;
  mouseDown = false;
  sound.setSuction(false);
  overlayPause.classList.remove('visible');
  shopModal.classList.remove('visible');
  if (document.pointerLockElement) document.exitPointerLock();
  coopModal.classList.add('visible');
}

function closeCoop() {
  state.coopOpen = false;
  coopModal.classList.remove('visible');
  if (state.started) lockPointer();
}

function renderShop() {
  renderModernShop({
    state,
    shopSoms,
    shopDeltaEl,
    shopItemsEl,
    viewModel,
    automation,
    truck,
    sound,
    saveProgress,
    updateHUD,
    showRadio,
  });
}

// ===== ОБНОВЛЕНИЕ HUD =====
function getCombinedCleanRatio() {
  // 70% воздушный смог + 30% сажа на земле!
  return THREE.MathUtils.clamp(smog.getCleanRatio() * 0.72 + sootLayer.getCleanRatio() * 0.28, 0, 1);
}

function updateHUD() {
  const cleanRatio = getCombinedCleanRatio();
  const aqi = Math.round(THREE.MathUtils.lerp(480, 15, cleanRatio));
  const remainingM3 = Math.max(0, Math.round((1 - cleanRatio) * 250000));
  const visPct = Math.round(cleanRatio * 100);

  hudAqi.textContent = aqi;
  hudSmogLeft.textContent = `${remainingM3.toLocaleString('ru-RU')} м³`;
  hudCleanBar.style.width = `${visPct}%`;
  hudVisibility.textContent = `${visPct}%`;
  if (hudDay) {
    const mins = (performance.now() - state.startTime) / 60000;
    const dayNum = Math.min(30, 1 + Math.floor(mins / 1.5));
    hudDay.textContent = `День ${dayNum} из 30`;
  }

  if (aqi >= 300) {
    aqiBox.style.background = '#862e9c';
    hudAqiStatus.textContent = 'Опасно, 1 место в мире';
  } else if (aqi >= 200) {
    aqiBox.style.background = '#c83232';
    hudAqiStatus.textContent = 'Очень вредно, 2 место в мире';
  } else if (aqi >= 100) {
    aqiBox.style.background = '#d96b1f';
    hudAqiStatus.textContent = 'Вредно, видны предгорья';
  } else if (aqi >= 35) {
    aqiBox.style.background = '#c98e12';
    hudAqiStatus.textContent = 'Умеренно, Ала-Тоо на горизонте';
  } else {
    aqiBox.style.background = '#229a54';
    hudAqiStatus.textContent = 'Таза Аба, чистый Бишкек';
  }

  if (aqi < 350 && !state.milestones.aqi350) {
    state.milestones.aqi350 = true;
    showRadio(RADIO_MESSAGES.aqi350);
  }
  if (aqi < 250 && !state.milestones.aqi250) {
    state.milestones.aqi250 = true;
    showRadio(RADIO_MESSAGES.aqi250);
  }
  if (aqi < 150 && !state.milestones.aqi150) {
    state.milestones.aqi150 = true;
    showRadio(RADIO_MESSAGES.aqi150);
  }
  if (aqi < 75 && !state.milestones.aqi75) {
    state.milestones.aqi75 = true;
    showRadio(RADIO_MESSAGES.aqi75);
  }
  if (aqi < 30 && !state.victoryShown && !state.sandboxMode) {
    triggerVictory(aqi);
  }

  hudSoms.textContent = state.soms;
  const maxCap = TANKS[state.tankLevel].capacity;
  hudTankText.textContent = `${Math.round(state.tankWeight)} / ${maxCap} кг`;
  const fillPct = Math.min(100, (state.tankWeight / maxCap) * 100);
  hudTankFill.style.width = `${fillPct}%`;
  hudTankFill.classList.toggle('full', fillPct >= 99);
  hudTankValue.textContent = `К сдаче: ${Math.round(state.tankValue * getSellMultiplier())} с`;

  const refPos = truck.driving ? truck.pos : player.pos;
  const streetName = world.chunkManager.getCurrentStreetName(refPos.x, refPos.z);
  const nearLm = world.chunkManager.getNearestLandmark(refPos.x, refPos.z);
  const districtName = streetName
    ? `${streetName}${nearLm ? ` • ${nearLm.name}` : ''}`
    : nearLm
      ? `${nearLm.name} (${nearLm.dist} м)`
      : 'Бишкек (OSM)';
  hudDistrict.textContent = districtName;

  const activeToolIdx = Math.min(state.toolLevel, state.equippedTool ?? state.toolLevel);
  slotToolName.textContent = TOOLS[activeToolIdx].shortName;
  slotToolLvl.textContent = `Ур. ${activeToolIdx + 1}`;
  slotPurifierCount.textContent = state.inv.purifier;
  slotDroneCount.textContent = state.inv.drone;
  slotTowerCount.textContent = state.inv.tower;
  slotConveyorCount.textContent = state.inv.conveyor;
  slotGrenadeCount.textContent = state.inv.grenade;
  if (shopArtCount) shopArtCount.textContent = String(state.collectedArtifacts.length);

  world.updateAtmosphere(cleanRatio, state.suit.mask, dayPhase, camera.position);
  if (smogVignette) {
    smogVignette.style.opacity = String(Math.max(0, 1 - cleanRatio * 1.15));
  }
}

function triggerVictory(aqi) {
  state.victoryShown = true;
  mouseDown = false;
  sound.setSuction(false);
  if (document.pointerLockElement) document.exitPointerLock();
  showRadio(RADIO_MESSAGES.victory);
  sound.playSell();

  const elapsedSec = Math.round((performance.now() - state.startTime) / 1000);
  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  document.getElementById('victory-stats').innerHTML = `
    <div class="victory-stat"><span>Время смены</span><strong>${mins} мин ${secs} сек</strong></div>
    <div class="victory-stat"><span>Заработано сомов</span><strong>${state.totalEarned} с</strong></div>
    <div class="victory-stat"><span>Финальный AQI</span><strong>${aqi} (Чисто!)</strong></div>
    <div class="victory-stat"><span>Конвейеров и техники</span><strong>${automation.purifiers.length + automation.drones.length + automation.towers.length + conveyors.belts.length} шт.</strong></div>
  `;
  overlayVictory.classList.add('visible');
}

// ===== КОЛЛИЗИИ (3 ИТЕРАЦИИ + ХОДЬБА ПО КРЫШАМ, НЕВОЗМОЖНО ПРОВАЛИТЬСЯ!) =====
function resolveCollisions(pos) {
  pos.x = THREE.MathUtils.clamp(pos.x, -2050, 2050);
  pos.z = THREE.MathUtils.clamp(pos.z, -1400, 3250);

  const nearbyColliders = world.getCollidersNear(pos.x, pos.z);
  let floorY = player.eyeHeight;
  const r = 0.78;

  // Сначала проверяем, стоит ли игрок на крыше здания (чтобы не проваливаться сверху!)
  for (const box of nearbyColliders) {
    if (pos.x >= box.minX - 0.2 && pos.x <= box.maxX + 0.2 && pos.z >= box.minZ - 0.2 && pos.z <= box.maxZ + 0.2) {
      const roofTop = box.maxY + player.eyeHeight;
      if (pos.y >= roofTop - 1.2) {
        if (roofTop > floorY) floorY = roofTop;
      }
    }
  }

  if (pos.y <= floorY) {
    pos.y = floorY;
    player.vel.y = 0;
    player.onGround = true;
  }

  // 3 прохода выталкивания из стен, чтобы даже на максимальном спринте не провалиться в угол
  for (let pass = 0; pass < 3; pass++) {
    for (const box of nearbyColliders) {
      if (pos.y - player.eyeHeight >= box.maxY - 0.25) continue;
      const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        if (distSq < 0.00001) {
          // Если центр внутри — выталкиваем по ближайшей грани
          const dLeft = Math.abs(pos.x - box.minX);
          const dRight = Math.abs(box.maxX - pos.x);
          const dTop = Math.abs(pos.z - box.minZ);
          const dBot = Math.abs(box.maxZ - pos.z);
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) pos.x = box.minX - r;
          else if (m === dRight) pos.x = box.maxX + r;
          else if (m === dTop) pos.z = box.minZ - r;
          else pos.z = box.maxZ + r;
        } else {
          const dist = Math.sqrt(distSq);
          const overlap = r - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        }
      }
    }
  }
}

// ===== ГЛАВНЫЙ ЦИКЛ =====
const clock = new THREE.Clock();
const nozzleWorldPos = new THREE.Vector3();
const camForward = new THREE.Vector3();
const toPuff = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  world.animateWorld(dt, elapsed);
  const streamPos = state.started ? (truck.driving ? truck.pos : player.pos) : { x: 0, z: 0 };
  world.updateCityStreaming(streamPos.x, streamPos.z, elapsed);
  // Плавный цикл дня и ночи (~4 минуты полный оборот)
  dayPhase = (dayPhase + dt / 240) % 1;
  world.updateAtmosphere(getCombinedCleanRatio(), state.suit.mask, dayPhase, camera.position);

  if (state.started && !state.paused && !state.shopOpen && !state.coopOpen && !state.navOpen && !state.mapOpen) {
    const maxCap = TANKS[state.tankLevel].capacity;

    if (truck.driving) {
      const speedRatio = Math.min(1, Math.abs(truck.speed) / 48);
      const accelNow = !!(keys['KeyW'] || keys['ArrowUp']);
      const driftNow = !!(keys['ShiftLeft'] || keys['ShiftRight'] || keys['Space']);
      sound.setEngine(true, speedRatio, accelNow, driftNow);
      // Режим вождения «Тазалык-3000» / УАЗ!
      const truckColliders = world.getCollidersNear(truck.pos.x, truck.pos.z);
      truck.update(
        dt,
        elapsed,
        keys,
        truckColliders,
        sootLayer,
        smog,
        (puff) => {
          state.tankWeight = Math.min(maxCap, state.tankWeight + puff.cfg.weight);
          state.tankValue += puff.cfg.value;
          state.totalCleared++;
          sound.playPop(puff.typeKey === 'rare');
          updateHUD();
        },
        (removedSoot, sx, sz) => {
          coop.sendScrub(sx, sz, 4.4);
          artifacts.checkRevealAt(sx, sz, 4.4, (art) => {
            sound.playPop(true);
            addFloatingText(`Найдено под сажей: ${art.name}`, '#facc15');
          });
          if (state.tankWeight < maxCap) {
            state.tankWeight = Math.min(maxCap, state.tankWeight + removedSoot * 0.65);
            state.tankValue += removedSoot * 2.2;
            updateHUD();
          }
        },
        world.getGroundHeight
      );
      truck.updateCamera(camera);
      player.pos.set(truck.pos.x, truck.pos.y + player.eyeHeight, truck.pos.z);
      viewModel.update(dt, elapsed, false, false, false);
      automation.updateGhost(false);
      beltGhost.visible = false;
      fx.updateReticle(false);
      crosshair.classList.remove('sucking');
      crosshair.style.display = 'none';
      if (hudSpeedo) {
        hudSpeedo.classList.remove('hidden');
        hudSpeedVal.textContent = String(truck.getSpeedKmh());
      }
    } else {
      sound.setEngine(false);
      crosshair.style.display = 'flex';
      if (hudSpeedo) hudSpeedo.classList.add('hidden');
      // Пеший FPS-режим
      const baseSpeed = state.suit.boots ? 14.5 : 10.0;
      const speed = keys['ShiftLeft'] || keys['ShiftRight'] ? baseSpeed * 1.48 : baseSpeed;

      const moveForward = (keys['KeyW'] ? 1 : 0) - (keys['KeyS'] ? 1 : 0);
      const moveRight = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0);
      const isMoving = moveForward !== 0 || moveRight !== 0;

      const forwardVec = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      const rightVec = new THREE.Vector3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      const moveDir = new THREE.Vector3()
        .addScaledVector(forwardVec, moveForward)
        .addScaledVector(rightVec, moveRight);
      if (moveDir.lengthSq() > 0) moveDir.normalize();

      player.pos.addScaledVector(moveDir, speed * dt);

      if (keys['Space']) {
        if (player.onGround) {
          player.vel.y = 8.4;
          player.onGround = false;
        } else if (state.suit.jetpack) {
          player.vel.y = Math.min(player.vel.y + 32 * dt, 10.5);
        }
      }

      player.vel.y -= 22 * dt;
      player.pos.y += player.vel.y * dt;
      const gY = world.getGroundHeight(player.pos.x, player.pos.z) + player.eyeHeight;
      if (player.pos.y <= gY) {
        player.pos.y = gY;
        player.vel.y = 0;
        player.onGround = true;
      }
      if (player.pos.y > 105) {
        player.pos.y = 105;
        player.vel.y = 0;
      }

      resolveCollisions(player.pos);

      camera.position.copy(player.pos);
      camera.rotation.order = 'YXZ';
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch;
      camera.rotation.z = 0;

      // Призраки установки
      if (state.activeSlot >= 1 && state.activeSlot <= 3) {
        const map = { 1: 'purifier', 2: 'drone', 3: 'tower' };
        const type = map[state.activeSlot];
        automation.updateGhost(state.inv[type] > 0, getPlacementPoint(6.5), type);
        beltGhost.visible = false;
      } else if (state.activeSlot === 4) {
        automation.updateGhost(false);
        beltGhost.visible = state.inv.conveyor > 0;
        if (beltGhost.visible) {
          const p = getPlacementPoint(5.2);
          beltGhost.position.set(p.x, 0.25, p.z);
          beltGhost.rotation.y = player.yaw;
        }
      } else {
        automation.updateGhost(false);
        beltGhost.visible = false;
      }

      // Работа инструмента: 1) Прицельный круг + стирание слоя сажи + 2) Всасывание смога!
      const usingTool = mouseDown && state.activeSlot === 0;
      const activeToolIdx = Math.min(state.toolLevel, state.equippedTool ?? state.toolLevel);
      const toolCfg = TOOLS[activeToolIdx];
      let suckingSomething = false;

      viewModel.getNozzleWorldPosition(nozzleWorldPos);
      camera.getWorldDirection(camForward);

      // Проецируем прицельный круг уборки на землю (как в Moon Sweepers!)
      let groundHitX = 0;
      let groundHitZ = 0;
      let hasGroundHit = false;
      if (state.activeSlot === 0 && camForward.y < -0.05) {
        const tGround = -camera.position.y / camForward.y;
        if (tGround > 0.5 && tGround <= toolCfg.range + 2) {
          groundHitX = camera.position.x + camForward.x * tGround;
          groundHitZ = camera.position.z + camForward.z * tGround;
          hasGroundHit = true;
        }
      }
      fx.updateReticle(hasGroundHit, groundHitX, groundHitZ, toolCfg.radius * 0.85, usingTool, elapsed);

      if (usingTool) {
        if (state.tankWeight >= maxCap) {
          sound.setSuction(false);
          if (Math.random() < 0.04) {
            addFloatingText('Бак полон! Сдай в Бункер (E) или сбрось канистру (Q)!', '#e11d48');
            showRadio(RADIO_MESSAGES.tankFull);
          }
        } else {
          sound.setSuction(true, state.toolLevel);

          // A) Стираем сажу прямо с земли + поток частиц в сопло!
          if (hasGroundHit) {
            const brushR = toolCfg.radius * 0.85;
            const removed = sootLayer.scrubAt(groundHitX, groundHitZ, brushR, 0.35 + state.toolLevel * 0.22);
            if (removed > 0.01) {
              artifacts.checkRevealAt(groundHitX, groundHitZ, brushR, (art) => {
                sound.playPop(true);
                addFloatingText(`Найдено под сажей: ${art.name}`, '#facc15');
              });
              suckingSomething = true;
              if (Math.random() < 0.55) {
                fx.spawnSuctionStream(
                  new THREE.Vector3(groundHitX, 0.2, groundHitZ),
                  nozzleWorldPos,
                  'soot',
                  2
                );
              }
              scrubAccum += removed;
              if (scrubAccum >= 0.45) {
                const kg = Math.max(1, Math.round(scrubAccum * 1.4));
                const val = Math.round(kg * 2.8);
                state.tankWeight = Math.min(maxCap, state.tankWeight + kg);
                state.tankValue += val;
                cityEvents.onCollectedKg(kg, handleEventReward);
                scrubAccum = 0;
                coop.sendScrub(groundHitX, groundHitZ, brushR);
                updateHUD();
              }
            }
          }

          // B) Всасываем объёмные облака смога в конусе + поток частиц!
          for (let i = smog.puffs.length - 1; i >= 0; i--) {
            const puff = smog.puffs[i];
            toPuff.subVectors(puff.mesh.position, camera.position);
            const dist = toPuff.length();
            if (dist > toolCfg.range) continue;

            const proj = toPuff.dot(camForward);
            if (proj < 0.3) continue;
            const perpDistSq = dist * dist - proj * proj;
            const allowedR = toolCfg.radius + puff.baseScale * 0.5;
            if (perpDistSq <= allowedR * allowedR) {
              suckingSomething = true;
              if (Math.random() < 0.35) {
                fx.spawnSuctionStream(
                  puff.mesh.position,
                  nozzleWorldPos,
                  puff.typeKey === 'rare' ? 'rare' : puff.typeKey === 'tec' ? 'tec' : 'smog',
                  1
                );
              }
              const killed = smog.damageAndPull(
                puff,
                toolCfg.power,
                nozzleWorldPos,
                toolCfg.pullSpeed,
                dt
              );
              if (killed) {
                const isRare = puff.typeKey === 'rare';
                state.tankWeight = Math.min(maxCap, state.tankWeight + puff.cfg.weight);
                state.tankValue += puff.cfg.value;
                state.totalCleared++;
                cityEvents.onCollectedKg(puff.cfg.weight, handleEventReward);
                sound.playPop(isRare);
                addFloatingText(
                  isRare ? `РЕДКИЙ СГУСТОК! +${puff.cfg.value} с` : `+${puff.cfg.weight} кг PM2.5`,
                  isRare ? '#c084fc' : '#38bdf8'
                );
                if (isRare && !state.milestones.rareFound) {
                  state.milestones.rareFound = true;
                  showRadio(RADIO_MESSAGES.rareFound);
                }
                updateHUD();
                if (state.tankWeight >= maxCap) break;
              }
            }
          }
        }
      } else {
        sound.setSuction(false);
      }

      crosshair.classList.toggle('sucking', suckingSomething);
      viewModel.update(dt, elapsed, isMoving && player.onGround, usingTool, state.activeSlot === 0);
      truck.update(dt, elapsed, {}, world.getCollidersNear(truck.pos.x, truck.pos.z), sootLayer, smog, null, null, world.getGroundHeight);
    }

    // Компас, авто-сдача в жёлтом круге и контекстные подсказки
    const refPos = truck.driving ? truck.pos : player.pos;
    const distBunker = Math.hypot(
      refPos.x - world.animated.bunkerPos.x,
      refPos.z - world.animated.bunkerPos.z
    );
    if (hudBunkerDist) hudBunkerDist.textContent = `Бункер ${Math.round(distBunker)} м`;

    if (hudCompassDir) {
      const yawForCompass = truck.driving ? truck.yaw + Math.PI : player.yaw;
      const deg = (((-yawForCompass * 180) / Math.PI) % 360 + 360) % 360;
      let dirLabel = 'Север, музей';
      if (deg >= 45 && deg < 135) dirLabel = 'Восток, Эркиндик и ТЭЦ';
      else if (deg >= 135 && deg < 225) dirLabel = 'Юг, горы Ала-Тоо';
      else if (deg >= 225 && deg < 315) dirLabel = 'Запад, парк Панфилова';
      hudCompassDir.textContent = dirLabel;
    }

    // Авто-сдача при заезде/заходе в жёлтый круг бункера!
    const distDrop = Math.hypot(refPos.x - bunkerDropPos.x, refPos.z - bunkerDropPos.z);
    if (distDrop <= (truck.driving ? 6.5 : 3.8) && state.tankWeight > 0 && elapsed - lastAutoSellTime > 0.5) {
      lastAutoSellTime = elapsed;
      trySellAtBunker(true);
    }

    const distTruck = truck.getDistanceTo(player.pos);
    if (!truck.driving && distTruck <= 6.0) {
      interactPrompt.classList.remove('hidden');
      interactText.textContent = state.truckOwned
        ? 'Нажми R — Сесть за руль «Тазалык-3000»!'
        : '«Тазалык-3000» — купи в Магазине (B) за 180 с';
    } else if (distBunker <= 18.0) {
      interactPrompt.classList.remove('hidden');
      if (state.tankWeight > 0) {
        const val = Math.round(state.tankValue * getSellMultiplier());
        interactText.textContent = `Сдать ${Math.round(state.tankWeight)} кг сажи (+${val} с) или зайди в жёлтый круг`;
      } else {
        interactText.textContent = '«Таза-Бункер» — нажми B для Магазина';
      }
    } else {
      interactPrompt.classList.add('hidden');
    }

    // Обновляем живые городские ивенты по рации и перезарядку Озон-импульса
    if (pulseCooldown > 0) pulseCooldown = Math.max(0, pulseCooldown - dt);
    cityEvents.update(
      dt,
      smog,
      (msg) => showRadio(msg),
      (reward, label) => handleEventReward(reward, label)
    );
    if (hudEventBanner) {
      const evText = cityEvents.getHudText();
      hudEventBanner.textContent = evText;
      hudEventBanner.classList.toggle('hidden', !evText);
    }

    // Обновляем текстуру стираемого слоя сажи, тактильные эффекты, находки, 3D-маяк маршрута и мини-карту!
    sootLayer.update();
    fx.update(dt, truck.driving ? null : nozzleWorldPos);
    fullMap.update3D(elapsed, refPos);

    artifacts.update(dt, elapsed, refPos, (art) => {
      if (!state.collectedArtifacts.includes(art.id)) {
        state.collectedArtifacts.push(art.id);
      }
      state.soms += art.reward;
      state.totalEarned += art.reward;
      sound.playSell();
      addFloatingText(`${art.name} (+${art.reward} с)`, '#facc15');
      showRadio(`Находка в коллекцию (${state.collectedArtifacts.length}/8): ${art.name} — ${art.desc}`);
      saveProgress();
      updateHUD();
    });

    minimap.update({
      playerPos: refPos,
      playerYaw: truck.driving ? truck.yaw + Math.PI : player.yaw,
      bunkerPos: world.animated.bunkerPos,
      truckPos: truck.pos,
      smogPuffs: smog.puffs,
      sootLayer,
      conveyors,
      automation,
      coopPeers: coop.peers,
      artifacts: artifacts.items,
    });

    // Обновляем конвейеры и физические канистры!
    conveyors.update(dt, truck.driving ? null : player.pos, (val, mode) => {
      const earned = Math.round(val * getSellMultiplier());
      state.soms += earned;
      state.totalEarned += earned;
      sound.playSell();
      addFloatingText(
        mode === 'conveyor' ? `КОНВЕЙЕР ДОСТАВИЛ! +${earned} с` : `Канистра +${earned} с`,
        '#22c55e'
      );
      saveProgress();
      updateHUD();
    });

    // Периодический выброс физических канистр из работающих «Ветерков» и Башен!
    if (elapsed - lastCanisterSpawnTime > 7.5) {
      lastCanisterSpawnTime = elapsed;
      for (const p of automation.purifiers) {
        if (Math.random() < 0.6) {
          conveyors.spawnCanister(new THREE.Vector3(p.pos.x + 1.2, 1.4, p.pos.z), 30);
        }
      }
      for (const t of automation.towers) {
        conveyors.spawnCanister(new THREE.Vector3(t.pos.x + 2.5, 1.8, t.pos.z), 75);
      }
    }

    // Смог, гранаты, автоматика и Кооп-синхронизация
    smog.update(dt, elapsed, (cleared, totalVal) => {
      sound.playGrenadeBoom();
      if (cleared > 0) {
        const earned = Math.round(totalVal * getSellMultiplier());
        state.soms += earned;
        state.totalEarned += earned;
        state.totalCleared += cleared;
        addFloatingText(`ОЗОН-ВЗРЫВ! -${cleared} смога (+${earned} с)`, '#38bdf8');
        saveProgress();
        updateHUD();
      } else {
        addFloatingText('Озон-граната: мимо смога!', '#a1aab8');
      }
    });

    automation.update(
      dt,
      elapsed,
      smog,
      (val) => {
        const earned = Math.round(val * getSellMultiplier());
        state.soms += earned;
        state.totalEarned += earned;
        state.totalCleared++;
        updateHUD();
      },
      () => sound.playCannonShot()
    );

    coop.sendMove(refPos.x, player.pos.y, refPos.z, truck.driving ? truck.yaw : player.yaw, truck.driving, performance.now());
    coop.update(dt);
  } else {
    if (!state.started) {
      camera.position.set(Math.sin(elapsed * 0.14) * 32, 14, Math.cos(elapsed * 0.14) * 32 - 8);
      camera.lookAt(0, 6, 40);
    }
    coop.update(dt);
  }

  if (world.animated.skyDome) world.animated.skyDome.position.copy(camera.position);
  if (world.animated.starField) world.animated.starField.position.copy(camera.position);
  smog.render(camera, elapsed);

  if (highGraphics) composer.render();
  else renderer.render(scene, camera);

  // Живой счётчик FPS
  fpsFrames++;
  const nowPerf = performance.now();
  if (nowPerf - fpsLastTime >= 600) {
    const fps = Math.round((fpsFrames * 1000) / (nowPerf - fpsLastTime));
    if (hudFps) hudFps.textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsLastTime = nowPerf;
  }
}

// ===== КНОПКИ ИНТЕРФЕЙСА =====
function startGame(startDriving = false) {
  sound.init();
  state.started = true;
  state.paused = false;
  state.startTime = performance.now();
  overlayStart.classList.remove('visible');
  hud.classList.remove('hidden');
  if (startDriving) {
    truck.driving = true;
    truck.updateCamera(camera);
    showRadio('«Тазалык-3000» на линии! WASD — ехать по Бишкеку, N — навигатор районов, Enter — выйти пешком.');
  } else {
    showRadio(RADIO_MESSAGES.start);
    lockPointer();
  }
  updateHUD();
}

document.getElementById('btn-play').addEventListener('click', () => startGame(false));
document.getElementById('btn-play-drive').addEventListener('click', () => startGame(true));
document.getElementById('btn-close-nav').addEventListener('click', () => closeNav());
document.getElementById('btn-close-map').addEventListener('click', () => closeFullMap());
document.getElementById('btn-map-zoom-in').addEventListener('click', () => fullMap.setZoom(fullMap.zoom + 1));
document.getElementById('btn-map-zoom-out').addEventListener('click', () => fullMap.setZoom(fullMap.zoom - 1));
document.getElementById('btn-map-center').addEventListener('click', () => {
  const refPos = truck.driving ? truck.pos : player.pos;
  fullMap.centerOn(refPos.x, refPos.z);
  fullMap.draw({
    playerPos: refPos,
    playerYaw: truck.driving ? truck.yaw + Math.PI : player.yaw,
    landmarks: world.chunkManager.getLandmarks(),
    sootLayer,
    coopPeers: coop.peers,
  });
});
btnMapClearWp.addEventListener('click', () => {
  fullMap.clearWaypoint();
  btnMapClearWp.disabled = true;
  fullmapSelectedInfo.textContent = 'Метка снята — кликните на карту для нового маршрута';
  const refPos = truck.driving ? truck.pos : player.pos;
  fullMap.draw({
    playerPos: refPos,
    playerYaw: truck.driving ? truck.yaw + Math.PI : player.yaw,
    landmarks: world.chunkManager.getLandmarks(),
    sootLayer,
    coopPeers: coop.peers,
  });
});
btnMapTeleport.addEventListener('click', () => {
  if (!fullMap.selectedPoint) return;
  const pt = fullMap.selectedPoint;
  world.updateCityStreaming(pt.x, pt.z, clock.elapsedTime);
  const pose = world.chunkManager.findNearestRoadPose(pt.x, pt.z);
  const tx = pose ? pose.x : pt.x;
  const tz = pose ? pose.z : pt.z;
  const tyaw = pose ? pose.yaw : Math.PI * 0.5;
  truck.teleportTo(tx, tz, tyaw);
  player.pos.set(tx + 3, player.eyeHeight, tz);
  if (!pose) {
    setTimeout(() => {
      const p2 = world.chunkManager.findNearestRoadPose(pt.x, pt.z);
      if (p2) truck.teleportTo(p2.x, p2.z, p2.yaw);
    }, 450);
  }
  closeFullMap();
  addFloatingText(`Переезд: ${pt.label}`, '#38bdf8');
  updateHUD();
});

document.getElementById('btn-open-coop-start').addEventListener('click', () => openCoop());
document.getElementById('btn-open-coop-pause').addEventListener('click', () => openCoop());
document.getElementById('btn-close-coop').addEventListener('click', () => closeCoop());

document.getElementById('btn-coop-join').addEventListener('click', () => {
  const name = document.getElementById('input-coop-name').value.trim() || 'Бакыт';
  const room = document.getElementById('input-coop-room').value.trim() || 'BISH-01';
  coop.connect(room, name);
});

document.getElementById('btn-coop-leave').addEventListener('click', () => {
  coop.disconnect();
});

document.getElementById('btn-coop-copy').addEventListener('click', () => {
  const room = (document.getElementById('input-coop-room').value.trim() || 'BISH-01').toUpperCase();
  const shareUrl = `${window.location.origin}${window.location.pathname}?r=${encodeURIComponent(room)}`;
  navigator.clipboard?.writeText(shareUrl).catch(() => {});
  coopModalStatus.textContent = `Ссылка скопирована: ${shareUrl}`;
});

// Авто-заполнение комнаты из URL (?r=bishkek-777 или ?room=BISH-42)
const urlParams = new URLSearchParams(window.location.search);
const urlRoom = urlParams.get('r') || urlParams.get('room');
if (urlRoom) {
  document.getElementById('input-coop-room').value = urlRoom.toUpperCase();
}

document.getElementById('btn-reset-save').addEventListener('click', () => {
  localStorage.removeItem(SAVE_KEY);
  window.location.reload();
});

document.getElementById('btn-resume').addEventListener('click', () => {
  state.paused = false;
  overlayPause.classList.remove('visible');
  lockPointer();
});

function demoClearAllBishkek() {
  smog.clearAll();
  sootLayer.clearAll();
  artifacts.revealAll();
  state.soms += 2500;
  state.totalEarned += 2500;
  state.paused = false;
  overlayPause.classList.remove('visible');
  sound.playGrenadeBoom();
  fx.launchBunkerCapsule(world.animated.bunkerPos);
  addFloatingText('ВЕСЬ БИШКЕК ОЧИЩЕН! AQI 15 • ТАЗА АБА!', '#38bdf8');
  updateHUD();
}

document.getElementById('btn-demo-clean').addEventListener('click', () => {
  demoClearAllBishkek();
});

document.getElementById('btn-open-shop-pause').addEventListener('click', () => openShop());
document.getElementById('btn-mute-pause').addEventListener('click', () => toggleMute());
document.getElementById('input-sens').addEventListener('input', (e) => {
  state.sensitivity = parseFloat(e.target.value);
});
document.getElementById('btn-close-shop').addEventListener('click', () => closeShop());

shopTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    shopTabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    state.activeShopTab = tab.dataset.tab;
    renderShop();
  });
});

document.getElementById('btn-continue-sandbox').addEventListener('click', () => {
  state.sandboxMode = true;
  state.victoryShown = false;
  overlayVictory.classList.remove('visible');
  lockPointer();
});

document.getElementById('btn-restart-victory').addEventListener('click', () => {
  localStorage.removeItem(SAVE_KEY);
  window.location.reload();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomPass.setSize(window.innerWidth, window.innerHeight);
});

updateHUD();
animate();
