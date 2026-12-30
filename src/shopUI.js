import { TOOLS, TANKS, SUIT_UPGRADES, AUTOMATION_ITEMS, RADIO_MESSAGES } from './config.js';
import { ARTIFACT_DEFS } from './artifacts.js';
import { ensureGunPreviews, getGunPreviewUrl } from './gunModels.js';

// Кастомные SVG-иконки для каждого предмета в «ДЧВ MARKET»
const ICONS = {
  tool_0: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20v-7"/><path d="M4 13c0-4.4 3.6-8 8-8s8 3.6 8 8H4z"/><path d="M8.5 13 7 6.8M12 13V5M15.5 13 17 6.8"/></svg>`,
  tool_1: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="11" height="7" rx="3"/><path d="M14 14h3a3 3 0 0 0 3-3V7"/><path d="M18 5h4"/><circle cx="7" cy="18" r="2"/><circle cx="12" cy="18" r="2"/></svg>`,
  tool_2: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h9l3-5h4v8h-4l-3-3"/><circle cx="8" cy="14" r="3"/><path d="M18 6l2-2M18 19l2 2"/></svg>`,
  tool_3: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 4a4 4 0 0 1 3 6.6M20 12a4 4 0 0 1-6.6 3M12 20a4 4 0 0 1-3-6.6M4 12a4 4 0 0 1 6.6-3"/></svg>`,
  tool_4: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 4 14h7l-1 8 10-12h-7l0-8z"/><circle cx="18" cy="5" r="2"/></svg>`,

  tank_0: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>`,
  tank_1: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5h8l-1 3c3 2 4 5.5 3.5 10.5A2 2 0 0 1 16.5 20h-9a2 2 0 0 1-2-1.5C5 13.5 6 10 9 8L8 5z"/><path d="M9 8h6"/></svg>`,
  tank_2: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="6" width="10" height="14" rx="4"/><path d="M10 6V3h4v3M7 11h10M7 15h10"/></svg>`,
  tank_3: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="12" height="16" rx="3"/><path d="M12 8v8M9 10l6 4M15 10l-6 4"/></svg>`,
  tank_4: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5M12 15v5M4 12h5M15 12h5"/></svg>`,

  boots: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4v9l-2 2v4h14v-3l-5-2V4H7z"/><path d="M5 19h14M15 7l3-1M15 10l3-1"/></svg>`,
  mask: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 10a7 7 0 0 1 14 0v4a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5v-4z"/><circle cx="9.5" cy="11" r="1.8"/><circle cx="14.5" cy="11" r="1.8"/><path d="M10 15.5h4"/></svg>`,
  jetpack: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="5" height="11" rx="2.5"/><rect x="14" y="4" width="5" height="11" rx="2.5"/><path d="M10 9h4M7.5 15v5M16.5 15v5"/></svg>`,
  recycler: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10v4H7zM6 16h12v4H6z"/><path d="M12 8v8M9 13l3 3 3-3"/></svg>`,

  conveyor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="9" width="18" height="6" rx="3"/><path d="M8 12h8m-2.5-2.2L16 12l-2.5 2.2"/></svg>`,
  truck: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15V8a2 2 0 0 1 2-2h10l4 4v5H3z"/><circle cx="7.5" cy="16.5" r="2.2"/><circle cx="16.5" cy="16.5" r="2.2"/><path d="M14 6v4h4"/></svg>`,
  purifier: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="10" r="3.2"/><path d="M9 17h6M12 7v6"/></svg>`,
  drone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M3 7h5M16 7h5M6 7l3.5 3M18 7l-3.5 3M9.5 14.5 7 19M14.5 14.5 17 19"/></svg>`,
  cannon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19h14M8 19l2-6h4l2 6"/><path d="M10 13 18 5l2 2-8 8"/></svg>`,
  tower: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20h8M10 20l1.2-15h1.6L14 20"/><path d="M6 9h12M7.5 13.5h9M12 2v3"/></svg>`,
  grenade: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="14" r="6"/><path d="M12 8V4m-2.5 0h5m2.5 2.5 2-2"/></svg>`,

  artifact_found: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l2.6 5.4 6 .9-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.3-4.2 6-.9L12 3z"/></svg>`,
  artifact_hidden: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1"/></svg>`,
};

let displayedBalance = null;
let balanceRaf = null;
let lastPurchasedKey = null;
let controlsBound = false;
let searchQuery = '';
let statusFilter = 'all';
let cartOpen = false;
let latestCtx = null;

// Корзина заказов ПК-терминала: key -> { key, kind, id, name, unitPrice, qty, maxQty, iconKey, packSize }
const cart = new Map();
// Выбранное количество на карточках (key -> qty)
const cardQty = new Map();

function animateBalance(el, deltaEl, target) {
  if (!el) return;
  if (displayedBalance === null) {
    displayedBalance = target;
    el.textContent = target.toLocaleString('ru-RU');
    return;
  }
  const start = displayedBalance;
  const diff = target - start;
  if (diff === 0) {
    el.textContent = target.toLocaleString('ru-RU');
    return;
  }

  if (deltaEl) {
    deltaEl.textContent = `${diff > 0 ? '+' : ''}${diff} с`;
    deltaEl.className = `balance-delta ${diff < 0 ? 'spend' : 'gain'} show`;
    clearTimeout(deltaEl._t);
    deltaEl._t = setTimeout(() => deltaEl.classList.remove('show'), 950);
  }

  const dur = 360;
  const t0 = performance.now();
  if (balanceRaf) cancelAnimationFrame(balanceRaf);
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    displayedBalance = Math.round(start + diff * eased);
    el.textContent = displayedBalance.toLocaleString('ru-RU');
    if (p < 1) {
      balanceRaf = requestAnimationFrame(step);
    } else {
      displayedBalance = target;
      el.textContent = target.toLocaleString('ru-RU');
    }
  };
  balanceRaf = requestAnimationFrame(step);
}

function updateClock() {
  const el = document.getElementById('pc-clock');
  if (!el) return;
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const yr = d.getFullYear();
  el.innerHTML = `<span class="pc-clock-time">${hh}:${mm}</span><span class="pc-clock-date">${dd}.${mo}.${yr}</span>`;
}

function getCartTotals() {
  let total = 0;
  let count = 0;
  for (const item of cart.values()) {
    total += item.unitPrice * item.qty;
    count += item.qty;
  }
  return { total, count };
}

function updateCartHeader() {
  const sumEl = document.getElementById('shop-cart-total');
  const badgeEl = document.getElementById('shop-cart-count');
  const { total, count } = getCartTotals();
  if (sumEl) sumEl.textContent = `${total.toLocaleString('ru-RU')} с`;
  if (badgeEl) badgeEl.textContent = String(count);
}

function addToCart(entry) {
  const prev = cart.get(entry.key);
  if (prev) {
    prev.qty = Math.min(entry.maxQty, prev.qty + entry.qty);
  } else {
    cart.set(entry.key, { ...entry });
  }
  updateCartHeader();
  const btn = document.getElementById('btn-shop-cart');
  if (btn) {
    btn.classList.remove('bump');
    void btn.offsetWidth;
    btn.classList.add('bump');
  }
}

function checkoutCart(ctx) {
  const { state, viewModel, automation, truck, sound, saveProgress, updateHUD, showRadio } = ctx;
  const { total } = getCartTotals();
  if (total <= 0 || state.soms < total) return;

  for (const item of cart.values()) {
    const cost = item.unitPrice * item.qty;
    if (state.soms < cost) continue;
    state.soms -= cost;
    lastPurchasedKey = item.key;

    if (item.kind === 'tool') {
      state.toolLevel = Math.max(state.toolLevel, item.id);
      state.equippedTool = item.id;
      viewModel.setTool(state.equippedTool);
    } else if (item.kind === 'tank') {
      state.tankLevel = Math.max(state.tankLevel, item.id);
    } else if (item.kind === 'suit') {
      state.suit[item.id] = true;
    } else if (item.kind === 'auto') {
      if (item.id === 'cannon') {
        state.cannonOwned = true;
        automation.installBunkerCannon();
        showRadio(RADIO_MESSAGES.cannonBought);
      } else if (item.id === 'truck') {
        state.truckOwned = true;
        truck.unlock();
        showRadio(RADIO_MESSAGES.truckBought);
      } else {
        state.inv[item.id] += (item.packSize || 1) * item.qty;
      }
    }
  }

  cart.clear();
  cartOpen = false;
  sound.playBuy();
  saveProgress();
  renderModernShop(ctx);
  updateHUD();
}

function renderCartDrawer(ctx) {
  const drawer = document.getElementById('shop-cart-drawer');
  if (!drawer) return;
  drawer.classList.toggle('hidden', !cartOpen);
  if (!cartOpen) return;

  const { total, count } = getCartTotals();
  const canCheckout = count > 0 && ctx.state.soms >= total;
  const missing = Math.max(0, total - ctx.state.soms);

  const rowsHtml =
    count === 0
      ? `<div class="cart-empty">Корзина пуста — добавьте оборудование или расходники из каталога «ДЧВ MARKET».</div>`
      : Array.from(cart.values())
          .map(
            (it) => `
          <div class="cart-row">
            <div class="cart-row-icon">${ICONS[it.iconKey] || ICONS.purifier}</div>
            <div class="cart-row-info">
              <div class="cart-row-name">${it.name}</div>
              <div class="cart-row-meta">${it.qty} × ${it.unitPrice} с</div>
            </div>
            <div class="cart-row-sum">${(it.qty * it.unitPrice).toLocaleString('ru-RU')} с</div>
            <button class="cart-row-del" data-del="${it.key}" title="Убрать">✕</button>
          </div>`
          )
          .join('');

  drawer.innerHTML = `
    <div class="cart-head">
      <h3>Корзина заказа (${count})</h3>
      <button id="btn-close-cart-drawer" class="cart-close-btn" type="button">Назад в каталог</button>
    </div>
    <div class="cart-list">${rowsHtml}</div>
    <div class="cart-foot">
      <div class="cart-total-box">
        <span>Итого к оплате:</span>
        <strong>${total.toLocaleString('ru-RU')} с</strong>
        ${!canCheckout && count > 0 ? `<small class="cart-missing">Не хватает ${missing} с</small>` : ''}
      </div>
      <div class="cart-actions">
        ${count > 0 ? `<button id="btn-clear-cart" class="cart-btn-clear" type="button">Очистить</button>` : ''}
        <button id="btn-checkout-cart" class="cart-btn-pay" type="button" ${!canCheckout ? 'disabled' : ''}>
          Оформить заказ
        </button>
      </div>
    </div>
  `;

  drawer.querySelector('#btn-close-cart-drawer')?.addEventListener('click', () => {
    cartOpen = false;
    renderCartDrawer(ctx);
  });
  drawer.querySelector('#btn-clear-cart')?.addEventListener('click', () => {
    cart.clear();
    updateCartHeader();
    renderCartDrawer(ctx);
  });
  drawer.querySelector('#btn-checkout-cart')?.addEventListener('click', () => checkoutCart(ctx));
  drawer.querySelectorAll('.cart-row-del').forEach((btn) => {
    btn.addEventListener('click', () => {
      cart.delete(btn.dataset.del);
      updateCartHeader();
      renderCartDrawer(ctx);
    });
  });
}

function bindControlsOnce() {
  if (controlsBound) return;
  controlsBound = true;

  document.getElementById('btn-leave-pc')?.addEventListener('click', () => {
    document.getElementById('btn-close-shop')?.click();
  });

  document.getElementById('shop-search')?.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim().toLowerCase();
    if (latestCtx) renderModernShop(latestCtx);
  });

  document.getElementById('shop-filter-status')?.addEventListener('change', (e) => {
    statusFilter = e.target.value;
    if (latestCtx) renderModernShop(latestCtx);
  });

  document.getElementById('btn-shop-cart')?.addEventListener('click', () => {
    cartOpen = !cartOpen;
    if (latestCtx) renderCartDrawer(latestCtx);
  });

  // При клике на любую вкладку закрываем корзину и показываем каталог
  document.querySelectorAll('#shop-modal .shop-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      cartOpen = false;
    });
  });
}

function fmtDelta(val, unit = '') {
  if (Math.abs(val) < 0.05) return '';
  const sign = val > 0 ? '+' : '';
  const num = Number.isInteger(val) ? val : val.toFixed(1);
  return `<span class="pc-delta ${val > 0 ? 'up' : 'down'}">${sign}${num}${unit}</span>`;
}

function passesFilters(name, desc, cardState) {
  if (searchQuery && !(`${name} ${desc}`.toLowerCase().includes(searchQuery))) return false;
  if (statusFilter === 'all') return true;
  if (statusFilter === 'buyable') return cardState === 'buyable' || cardState === 'insufficient';
  return cardState === statusFilter;
}

export function renderModernShop(ctx) {
  latestCtx = ctx;
  bindControlsOnce();
  updateClock();

  const { state, shopSoms, shopDeltaEl, shopItemsEl } = ctx;
  // Подгружаем 3D-превью всех 5 пушек для магазина (один раз) и перерисовываем вкладку Инструменты
  ensureGunPreviews(() => {
    if (latestCtx && latestCtx.state.activeShopTab === 'tools') {
      const imgs = latestCtx.shopItemsEl.querySelectorAll('[data-gun-preview]');
      imgs.forEach((slot) => {
        const url = getGunPreviewUrl(Number(slot.dataset.gunPreview));
        if (url) slot.innerHTML = `<img class="pc-gun-thumb" src="${url}" alt="" />`;
      });
    }
  });

  animateBalance(shopSoms, shopDeltaEl, state.soms);
  updateCartHeader();
  renderCartDrawer(ctx);
  shopItemsEl.innerHTML = '';

  const appendCard = (cfg) => {
    if (!passesFilters(cfg.title, cfg.desc, cfg.cardState)) return;

    const qty = cfg.stackable ? cardQty.get(cfg.key) || 1 : 1;
    const totalPrice = cfg.price * qty;
    const affordable = cfg.cardState !== 'owned' && cfg.cardState !== 'locked' && state.soms >= totalPrice;
    const effectiveState =
      cfg.cardState === 'owned' || cfg.cardState === 'locked'
        ? cfg.cardState
        : affordable
        ? 'buyable'
        : 'insufficient';
    const missing = Math.max(0, totalPrice - state.soms);
    const inCart = cart.get(cfg.key);

    const card = document.createElement('article');
    card.className = `pc-card${lastPurchasedKey === cfg.key ? ' just-bought' : ''}`;
    card.dataset.state = effectiveState;

    card.innerHTML = `
      <div class="pc-card-left">
        <div class="pc-card-title">${cfg.title}</div>
        <div class="pc-card-sub">${cfg.subtitle}</div>
        <div class="pc-card-mid">
          <div class="pc-icon-tile${cfg.gunLevel !== undefined ? ' pc-icon-3d' : ''}" ${cfg.gunLevel !== undefined ? `data-gun-preview="${cfg.gunLevel}"` : ''}>
            ${
              cfg.gunLevel !== undefined && getGunPreviewUrl(cfg.gunLevel)
                ? `<img class="pc-gun-thumb" src="${getGunPreviewUrl(cfg.gunLevel)}" alt="${cfg.title}" />`
                : ICONS[cfg.iconKey] || ICONS.tool_0
            }
          </div>
          <div class="pc-specs">
            ${cfg.powerHtml || `<p class="pc-desc">${cfg.desc}</p>`}
          </div>
        </div>
        <div class="pc-card-meta-row">
          <span class="pc-unit-price">Цена: <strong>${cfg.price === 0 ? 'Выдан' : `${cfg.price} с`}</strong></span>
          <span class="pc-stock">${cfg.stockLabel}</span>
        </div>
      </div>

      <div class="pc-card-right">
        <div class="pc-amt-label">Кол-во</div>
        <div class="pc-stepper">
          <button type="button" class="pc-step-btn" data-step="-1" ${!cfg.stackable || qty <= 1 ? 'disabled' : ''}>−</button>
          <span class="pc-step-val">${qty}</span>
          <button type="button" class="pc-step-btn" data-step="1" ${!cfg.stackable || qty >= 20 ? 'disabled' : ''}>+</button>
        </div>
        <div class="pc-total-block">
          <span>Итого</span>
          <strong>${cfg.price === 0 ? '0 с' : `${totalPrice.toLocaleString('ru-RU')} с`}</strong>
          ${effectiveState === 'insufficient' ? `<small class="pc-miss">Ещё ${missing} с</small>` : ''}
        </div>
        <button type="button" class="pc-buy-btn${cfg.canEquip ? ' pc-equip-btn' : ''}" ${effectiveState !== 'buyable' && !cfg.canEquip ? 'disabled' : ''}>
          ${
            cfg.canEquip
              ? 'Взять в руки'
              : effectiveState === 'owned'
              ? cfg.ownedBtnText
              : effectiveState === 'locked'
              ? cfg.lockedBtnText
              : effectiveState === 'insufficient'
              ? 'Мало сомов'
              : inCart
              ? `В корзине (${inCart.qty})`
              : 'В корзину'
          }
        </button>
      </div>
    `;

    if (cfg.stackable) {
      card.querySelectorAll('.pc-step-btn').forEach((b) => {
        b.addEventListener('click', () => {
          const next = Math.max(1, Math.min(20, qty + Number(b.dataset.step)));
          cardQty.set(cfg.key, next);
          renderModernShop(ctx);
        });
      });
    }

    if (cfg.canEquip && cfg.onEquip) {
      card.querySelector('.pc-buy-btn').addEventListener('click', () => {
        cfg.onEquip();
        ctx.sound.playPlace();
        ctx.saveProgress();
        renderModernShop(ctx);
        ctx.updateHUD();
      });
    } else if (effectiveState === 'buyable') {
      card.querySelector('.pc-buy-btn').addEventListener('click', () => {
        addToCart({
          key: cfg.key,
          kind: cfg.kind,
          id: cfg.id,
          name: cfg.title,
          unitPrice: cfg.price,
          qty,
          maxQty: cfg.stackable ? 20 : 1,
          iconKey: cfg.iconKey,
          packSize: cfg.packSize || 1,
        });
        ctx.sound.playPlace();
        renderModernShop(ctx);
      });
    }

    shopItemsEl.appendChild(card);
  };

  if (state.activeShopTab === 'tools') {
    const equippedIdx = Math.min(state.toolLevel, state.equippedTool ?? state.toolLevel);
    const curTool = TOOLS[equippedIdx];
    const maxPower = TOOLS[TOOLS.length - 1].power;
    TOOLS.forEach((tool) => {
      const owned = state.toolLevel >= tool.id;
      const isCurrent = equippedIdx === tool.id;
      const isNext = state.toolLevel + 1 === tool.id;
      const cardState = owned ? 'owned' : !isNext ? 'locked' : state.soms >= tool.price ? 'buyable' : 'insufficient';
      const powerPct = Math.round((tool.power / maxPower) * 100);
      const curPct = Math.round((curTool.power / maxPower) * 100);

      appendCard({
        key: `tool_${tool.id}`,
        kind: 'tool',
        id: tool.id,
        gunLevel: tool.id,
        title: tool.name,
        subtitle: `Уровень ${tool.id + 1} • Дальность ${tool.range} м`,
        desc: tool.desc,
        iconKey: `tool_${tool.id}`,
        price: tool.price,
        stackable: false,
        cardState,
        canEquip: owned && !isCurrent,
        onEquip: () => {
          state.equippedTool = tool.id;
          ctx.viewModel.setTool(tool.id);
        },
        stockLabel: isCurrent ? 'В руках' : owned ? 'В арсенале' : isNext ? 'Доступно' : `Ур. ${tool.id + 1}`,
        ownedBtnText: isCurrent ? 'В руках' : 'Взять в руки',
        lockedBtnText: `Нужен ур. ${tool.id}`,
        powerHtml: `
          <div class="pc-power-row"><span>Мощн.</span><strong>${tool.power} ${!owned ? fmtDelta(tool.power - curTool.power) : ''}</strong></div>
          <div class="pc-power-track"><div class="pc-power-fill" style="width:${powerPct}%"></div><div class="pc-power-mark" style="left:${curPct}%"></div></div>
          <div class="pc-mini-stats">Рад. ${tool.radius} м ${!owned ? fmtDelta(tool.radius - curTool.radius, 'м') : ''}</div>
        `,
      });
    });
  } else if (state.activeShopTab === 'suit') {
    const curTank = TANKS[state.tankLevel];
    const maxCap = TANKS[TANKS.length - 1].capacity;
    TANKS.forEach((tank) => {
      const owned = state.tankLevel >= tank.id;
      const isCurrent = state.tankLevel === tank.id;
      const isNext = state.tankLevel + 1 === tank.id;
      const cardState = owned ? 'owned' : !isNext ? 'locked' : state.soms >= tank.price ? 'buyable' : 'insufficient';
      const capPct = Math.round((tank.capacity / maxCap) * 100);
      const curPct = Math.round((curTank.capacity / maxCap) * 100);

      appendCard({
        key: `tank_${tank.id}`,
        kind: 'tank',
        id: tank.id,
        title: tank.name,
        subtitle: `Бак для сажи • ${tank.capacity} кг`,
        desc: tank.desc,
        iconKey: `tank_${tank.id}`,
        price: tank.price,
        stackable: false,
        cardState,
        stockLabel: isCurrent ? 'Надето' : owned ? 'Куплено' : 'Улучшение',
        ownedBtnText: isCurrent ? 'Надето' : 'Куплено',
        lockedBtnText: `Нужен ур. ${tank.id}`,
        powerHtml: `
          <div class="pc-power-row"><span>Объём</span><strong>${tank.capacity} кг ${!owned ? fmtDelta(tank.capacity - curTank.capacity, 'кг') : ''}</strong></div>
          <div class="pc-power-track"><div class="pc-power-fill" style="width:${capPct}%"></div><div class="pc-power-mark" style="left:${curPct}%"></div></div>
        `,
      });
    });

    SUIT_UPGRADES.forEach((upg) => {
      const owned = !!state.suit[upg.id];
      const cardState = owned ? 'owned' : state.soms >= upg.price ? 'buyable' : 'insufficient';
      appendCard({
        key: `suit_${upg.id}`,
        kind: 'suit',
        id: upg.id,
        title: upg.name,
        subtitle: `Экипировка • ${upg.stat}`,
        desc: upg.desc,
        iconKey: upg.id,
        price: upg.price,
        stackable: false,
        cardState,
        stockLabel: owned ? 'Экипировано' : upg.stat,
        ownedBtnText: 'Куплено',
        lockedBtnText: 'Закрыто',
      });
    });
  } else if (state.activeShopTab === 'garage') {
    const vehicles = ctx.truck.garageVehicles || [];
    const descs = [
      'Бронированная постапокалиптическая «Буханка» с бочками на крыше и номером 01 KG 777 TAZ.',
      'Быстрый зимний внедорожник для объезда пробок и очистки районов Бишкека.',
      'Муниципальный спец-грузовик ДЧВ с усиленной платформой для уборки сажи.',
    ];
    vehicles.forEach((v, idx) => {
      const isCurrent = ctx.truck.vehicleIdx === idx;
      appendCard({
        key: `car_${v.id}`,
        kind: 'car',
        id: v.id,
        title: v.name,
        subtitle: isCurrent ? 'Активная машина' : 'В гараже ДЧВ (бесплатно)',
        desc: descs[idx] || 'Транспорт Департамента чистого воздуха.',
        iconKey: 'truck',
        price: 0,
        stackable: false,
        cardState: 'owned',
        canEquip: !isCurrent,
        onEquip: () => {
          ctx.truck.vehicleIdx = idx;
          ctx.truck.loadVehicleModel(idx);
        },
        stockLabel: isCurrent ? 'Выбрана' : 'Доступна',
        ownedBtnText: isCurrent ? 'Выбрана' : 'Выбрать',
        lockedBtnText: 'Закрыто',
      });
    });
  } else if (state.activeShopTab === 'artifacts') {
    ARTIFACT_DEFS.forEach((def) => {
      const found = state.collectedArtifacts.includes(def.id);
      appendCard({
        key: `art_${def.id}`,
        kind: 'artifact',
        id: def.id,
        title: found ? def.name : 'Скрытая находка',
        subtitle: found ? `Бонус +${def.reward} с` : 'Зарыто под сажей',
        desc: found ? def.desc : 'Стирайте сажу на улицах Бишкека и ищите золотые отблески.',
        iconKey: found ? 'artifact_found' : 'artifact_hidden',
        price: found ? def.reward : 0,
        stackable: false,
        cardState: found ? 'owned' : 'locked',
        stockLabel: found ? 'В коллекции' : 'Не найдено',
        ownedBtnText: 'Найдено',
        lockedBtnText: 'Под сажей',
      });
    });
  } else {
    AUTOMATION_ITEMS.forEach((item) => {
      const isCannon = item.id === 'cannon';
      const isTruck = item.id === 'truck';
      const ownedMax = (isCannon && state.cannonOwned) || (isTruck && state.truckOwned);
      const stackable = !isCannon && !isTruck;
      const cardState = ownedMax ? 'owned' : state.soms >= item.price ? 'buyable' : 'insufficient';
      const stockLabel = isCannon
        ? state.cannonOwned
          ? 'Установлена'
          : '0 / 1'
        : isTruck
        ? state.truckOwned
          ? 'Готова (R)'
          : '0 / 1'
        : `В запасе: ${state.inv[item.id]}`;

      appendCard({
        key: `auto_${item.id}`,
        kind: 'auto',
        id: item.id,
        title: item.name,
        subtitle: item.tag,
        desc: item.desc,
        iconKey: item.id,
        price: item.price,
        stackable,
        packSize: item.packSize || 1,
        cardState,
        stockLabel,
        ownedBtnText: 'Активно',
        lockedBtnText: 'Закрыто',
      });
    });
  }

  if (shopItemsEl.children.length === 0) {
    shopItemsEl.innerHTML = `<div class="pc-empty">По вашему фильтру ничего не найдено.</div>`;
  }

  lastPurchasedKey = null;
}
