// Crypto SIMULATOR: virtual funds only, nothing is bought, sold or sent.
const FEED = (coin) => `https://api.gold-api.com/price/${coin}`; // free, no key
const MAD = 10.31; // dirham per USDT
const KEY = "atlas-sim-v1";
const COINS = {
  BTC: { name: "Bitcoin", color: "#f7931a", price: 47144, live: true },
  ETH: { name: "Ethereum", color: "#627eea", price: 1526, live: true },
  BNB: { name: "BNB", color: "#8a7b4f", price: 454.4 },
  SOL: { name: "Solana", color: "#7a4fd0", price: 59.24 },
  ZEC: { name: "Zcash", color: "#b8871d", price: 715.9 },
  USDT: { name: "TetherUS", color: "#009393", price: 1 },
};
const MARKET = ["BNB", "BTC", "ETH", "SOL", "ZEC"];

/* ---------- saved state ---------- */
const state = {
  hold: { USDT: 400000, BTC: 400000 / COINS.BTC.price, ETH: 200000 / COINS.ETH.price },
  prices: {}, open: {}, day: "", dayValue: 1000000, priced: false, hidden: false,
};
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* start fresh */ }
const price = {}; // current price of every coin
for (const k in COINS) price[k] = state.prices[k] || COINS[k].price;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...state, prices: price })); } catch { /* not saved */ } };

/* ---------- helpers ---------- */
const $ = (s) => document.querySelector(s);
const view = $("#screen"), nav = $("#nav");
const nf = (n, d = 2) => n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const total = () => Object.entries(state.hold).reduce((s, [k, q]) => s + q * price[k], 0);
const change = (k) => (price[k] / (state.open[k] || price[k]) - 1) * 100;
function newDay() {
  const today = new Date().toDateString();
  if (state.day !== today) { state.day = today; state.open = { ...price }; state.dayValue = total(); }
}

const I = {
  gift: '<path d="M4 10h16v4H4zM6 14v6h12v-6M12 10v10M12 10C8 10 7 5 10 5q2 0 2 5 0-5 2-5c3 0 2 5-2 5"/>',
  logo: '<path d="M3 19L12 4l9 15zM8 19l4-7 4 7"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  markets: '<path d="M3 15l6-6 4 4 7-7M15 6h5v5M3 20h18"/>',
  trade: '<path d="M16 5.500A7.500 7.500 0 0 0 4.500 12M2 9.500L4.500 12 7 9.500M8 18.500A7.500 7.500 0 0 0 19.500 12M17 14.500L19.500 12 22 14.500"/><path d="M12 9.500l2.500 2.500-2.500 2.500L9.500 12z"/>',
  futures: '<path d="M19 9.500V3H5v18h8M9 8h6M9 12h3"/><path d="M18 14l3.500 3.500L18 21l-3.500-3.500z"/>',
  assets: '<path d="M4 7V5.500A1.500 1.500 0 0 1 5.500 4H16v3M4 7h16v13H4z"/><path d="M15.500 11l2.500 2.500-2.500 2.500L13 13.500z"/>',
  headset: '<path d="M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v5H4zM17 14h3v5h-3z"/>',
  pay: '<path d="M5 19l6-12a4 4 0 1 1 4 6H9"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12h5"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  scan: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 12h8"/>',
  user: '<circle cx="10" cy="8" r="4"/><path d="M3 20c0-7 14-7 14 0M19 8v6M16 11h6"/>',
  rocket: '<path d="M12 3c6 4 6 10 3 15H9C6 13 6 7 12 3zM9 18l-3 3M15 18l3 3M12 9v3"/>',
  people: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="15" r="3"/><path d="M15 4h5v5M9 20H4v-5"/>',
  ticket: '<path d="M3 7h18v4a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM10 12h4"/>',
  more: '<path d="M4 4h6v6H4zM4 14h6v6H4zM14 14h6v6h-6zM17 3l4 4-4 4-4-4z"/>',
  down: '<path d="M12 4v16M6 14l6 6 6-6"/>', up: '<path d="M12 20V4M6 10l6-6 6 6"/>',
  swap: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
  earn: '<path d="M7 9h10l2 11H5zM9 9V5h6v4M10 15h4M12 13v4"/>',
};
const svg = (name, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24">${I[name]}</svg>`;
const coin = (k) => `<img class="coin" src="icons/${k.toLowerCase()}.svg" alt="">`;
const quick = (list, cls = "") => `<div class="quick ${cls}">${list.map(([i, label, act]) =>
  `<button data-act="${act || "soon"}"><i>${svg(i)}</i>${label}</button>`).join("")}</div>`;
const PTR = `<div id="ptr">${svg("logo")}</div>`;

/* ---------- screens ---------- */
let tab = "Home", assetsTab = "Overview", side = "buy", pick = "BTC", banner = 0, hint = 0, loading = false;
// flame with a drop cut out of it
const FIRE = '<svg class="fire" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M12.500 1C13.500 4.500 16 6 18 8.200c2 2.200 3 4.300 3 6.800 0 4.700-4 8-9 8s-9-3.300-9-8c0-3 1.500-5.800 4-7.500.200 1.500.800 2.700 2 3.300C9 7 10 3.500 12.500 1zM12 12c-1.500 2-3.200 3.500-3.200 5.500a3.200 3.200 0 0 0 6.400 0c0-2-1.700-3.500-3.200-5.500z"/></svg>';
const HINTS = ["Unlock the GTA VI Sealed Box", FIRE + "BTC is trending now", "Darden taps Uber Eats", "Boeing cuts workers", "ASML plans US lobbying push", FIRE + "DIA is a top gainer"];
const promoEnd = Date.now() + (16 * 60 + 49) * 60000; // countdown shown on the second banner
const countdown = () => {
  const m = Math.max(0, Math.round((promoEnd - Date.now()) / 60000));
  return `-- ${Math.floor(m / 60)}H : ${m % 60}M`;
};
const BANNERS = [
  { title: "Extra Bonus", icon: () => coin("USDT"), text: "Trade 10 USDT of Stocks to get<br>1 USDC Token Voucher", button: "Trade", close: true },
  { title: "Extra Bonus", icon: () => svg("gift", "gift"), text: '<span class="one-line">Claim your 200 USDC 20% Earn Reward</span><small class="left-time"></small>', button: "Claim", close: true },
  { title: "Referral Tournament", icon: () => svg("gift", "plain"), text: "Refer, Earn and Level Up. Win<br>Up to 1,000 USDC!", button: "Join Now" },
];
let bannerClosed = false;

const marketRows = (keys) => `<div class="head"><span>Name</span><span style="margin-left:auto;margin-right:40px">Last Price</span><span>24h chg%</span></div>` +
  keys.map((k) => `<div class="row" data-act="pick" data-coin="${k}">${coin(k)}<div class="name">${k}${COINS[k].live || k === "BNB" ? FIRE : ""}</div>
    <div class="num"><span data-v="price-${k}"></span><small data-v="mad-${k}"></small></div><div class="chg" data-v="chg-${k}"></div></div>`).join("");

const views = {
  Home: () => `<div class="top"><i class="avatar">${svg("logo")}</i>${svg("headset")}
      <div class="switch"><button class="on">Exchange</button><button data-act="soon">Wallet</button></div>${svg("pay")}<span class="badge">${svg("chat")}</span></div>
    ${PTR}<div class="scroll">
      <div class="search">${svg("search")}<span class="hint"><b id="hint">${HINTS[hint]}</b></span>${svg("scan")}</div>
      <div class="total"><div><div class="label" data-act="eye">Est. Total Value (USDT) <span class="muted">${state.hidden ? "⌄" : "⌃"}</span></div>
        ${state.hidden ? "" : '<div class="big" data-v="total"></div><div class="muted pnl" data-v="mad"></div><div class="pnl">Today\'s PNL <span data-v="pnl"></span></div>'}</div>
        <button class="cta" data-act="funds">Add Funds</button></div>
      ${quick([["user", "Referral"], ["rocket", "Launchpool"], ["people", "P2P"], ["ticket", "Rewards<br>Hub"], ["more", "More"]])}
      ${bannerClosed ? "" : `<div class="card carousel"><div id="track">${[...BANNERS, BANNERS[0]].map((b) => `<div class="slide">
        <div class="head">${b.title}${b.close ? '<button data-act="closeBanner">✕</button>' : ""}</div>
        <div class="bonus">${b.icon()}<p>${b.text}</p><button class="chipbtn" data-act="soon">${b.button}</button></div></div>`).join("")}</div>
        <div class="dots" id="dots"></div></div>`}
      <div class="card"><div class="tabs"><span>Favorites</span><span class="on">Hot</span><span>TradFi</span><span>Alpha</span><span>New</span><span>Gainers</span></div>
        <div class="tabs small"><span class="on">Crypto</span><span>Futures</span><span>Stocks</span></div>${marketRows(MARKET)}</div>
    </div>`,

  Markets: () => `<div class="title">Markets</div>${PTR}<div class="scroll">${marketRows(MARKET)}</div>`,

  Trade: () => `<div class="title">Spot · ${pick}/USDT</div><div class="scroll">
      <div class="seg">${["BTC", "ETH"].map((k) => `<button class="coinpick ${k === pick ? "on" : ""}" data-act="pick" data-coin="${k}">${k}</button>`).join("")}</div>
      <div class="big" data-v="price-${pick}"></div><div class="muted" data-v="mad-${pick}" style="margin-bottom:14px"></div>
      <div class="seg"><button class="buy ${side === "buy" ? "on" : ""}" data-act="side" data-side="buy">Buy</button><button class="sell ${side === "sell" ? "on" : ""}" data-act="side" data-side="sell">Sell</button></div>
      <label class="field"><span class="muted">Amount</span><input id="amount" inputmode="decimal" placeholder="0"><span>USDT</span></label>
      <div class="row"><span class="name muted">Available</span><span class="num" data-v="avail"></span></div>
      <button class="wide ${side}" data-act="order">${side === "buy" ? "Buy" : "Sell"} ${pick} (demo)</button></div>`,

  Futures: () => `<div class="tabs assets-tabs"><span>USDⓈ-M</span><span>COIN-M</span><span class="on">Options</span><span>Smart Money</span></div>
    <div class="scroll" style="padding-top:12px"><div class="sk" style="height:40px"></div><div class="sk" style="height:22px;margin:20px 0 10px;width:35%"></div>
    <div class="sk" style="height:20px"></div><div style="display:flex;gap:12px;margin-top:12px">${[36, 21, 36].map((w) => `<div class="sk" style="height:480px;width:${w}%"></div>`).join("")}</div></div>`,

  Assets: () => {
    const tabs = `<div class="tabs assets-tabs">${["Overview", "Spot", "Funding", "Futures"].map((n) => `<span class="${n === assetsTab ? "on" : ""}" data-act="atab" data-name="${n}">${n}</span>`).join("")}</div>`;
    if (loading) return `${tabs}<div class="scroll">${[78, 72, 62, 118].map((h) => `<div class="card" style="height:${h}px"><div class="sk" style="height:14px;width:60%"></div><div class="sk" style="height:14px;width:30%;margin-top:10px"></div></div>`).join("")}</div>`;
    const held = assetsTab === "Funding" || assetsTab === "Futures" ? [] : ["USDT", "BTC", "ETH"];
    return `${tabs}${PTR}<div class="scroll">
      <div class="total"><div><div class="label muted" data-act="eye">Est. Total Value 👁</div>
        <div class="big">${state.hidden ? "******" : `<span data-v="total"></span> <small style="font-size:13px">USDT ▾</small>`}</div>
        <div class="muted pnl" data-v="mad"></div><div class="pnl">Today's PNL <span data-v="pnl"></span></div></div>
        <svg class="spark" viewBox="0 0 84 34"><path d="M2 30C18 12 24 20 38 6s20 4 26 14 12 2 18-6"/></svg></div>
      ${quick([["down", "Add Funds", "funds"], ["up", "Send"], ["swap", "Transfer"], ["earn", "Earn"]], "four")}
      <div class="card">Allocation<div class="bar">${held.map((k) => `<b data-v="bar-${k}" style="background:${COINS[k].color}"></b>`).join("")}</div></div>
      <div class="card"><div class="muted">Crypto</div>${held.length ? held.map((k) =>
        `<div class="row">${coin(k)}<div class="name">${k}<small>${COINS[k].name}</small></div><div class="num"><span data-v="qty-${k}"></span><small data-v="val-${k}"></small></div></div>
         <div class="actions"><button class="chipbtn" data-act="soon">Earn</button><button class="chipbtn" data-act="pick" data-coin="${k === "USDT" ? "BTC" : k}">Trade</button></div>`).join("")
        : '<div class="row muted">No assets in this wallet</div>'}</div></div>`;
  },
};

/* ---------- rendering: build once, then only update the numbers ---------- */
function update() {
  const sum = total(), pnl = sum - state.dayValue, pct = (pnl / state.dayValue) * 100, sign = pnl < 0 ? "" : "+";
  const values = { total: nf(sum, 2), mad: `≈ ${nf(sum * MAD)} د.م.`, avail: side === "buy" ? `${nf(state.hold.USDT)} USDT` : `${nf(state.hold[pick] || 0, 6)} ${pick}` };
  for (const k in COINS) {
    const q = state.hold[k] || 0;
    Object.assign(values, { [`price-${k}`]: nf(price[k]), [`mad-${k}`]: `د.م. ${nf(price[k] * MAD)}`, [`qty-${k}`]: nf(q, k === "USDT" ? 2 : 8), [`val-${k}`]: `${nf(q * price[k])} USDT` });
  }
  view.querySelectorAll("[data-v]").forEach((el) => {
    const [type, k] = el.dataset.v.split("-");
    if (type === "pnl") { el.textContent = `${sign}${nf(pnl)} USDT(${sign}${nf(pct)}%)`; el.className = pnl < 0 ? "down" : "up"; }
    else if (type === "chg") { const c = change(k); el.textContent = `${c < 0 ? "" : "+"}${nf(c)}%`; el.className = `chg ${c < 0 ? "down" : "up"}`; }
    else if (type === "bar") el.style.flex = (state.hold[k] || 0) * price[k];
    else el.textContent = values[el.dataset.v];
  });
}
// the banner slides sideways; a copy of the first slide at the end makes the loop seamless
function showBanner(animate = false) {
  const track = $("#track");
  if (!track) return;
  track.style.transition = animate ? "transform .4s ease" : "none";
  track.style.transform = `translateX(${-banner * 100}%)`;
  $("#dots").innerHTML = BANNERS.map((_, i) => `<b class="${i === banner % BANNERS.length ? "on" : ""}"></b>`).join("");
  showTimes();
}
function showTimes() { document.querySelectorAll(".left-time").forEach((el) => (el.textContent = countdown())); }
function moveBanner(step) {
  if (!$("#track")) return;
  if (banner === BANNERS.length) { banner = 0; showBanner(); }
  if (step < 0 && banner === 0) { banner = BANNERS.length; showBanner(); }
  $("#track").getBoundingClientRect(); // apply the jump before animating
  banner += step;
  showBanner(true);
}
function nextHint() {
  const el = $("#hint");
  hint = (hint + 1) % HINTS.length;
  if (!el) return;
  el.innerHTML = HINTS[hint];
  el.animate([{ transform: "translateY(100%)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 350, easing: "ease-out" });
}
function render() {
  const top = $(".scroll")?.scrollTop || 0;
  view.innerHTML = views[tab]();
  if ($(".scroll")) $(".scroll").scrollTop = top;
  nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  if (banner === BANNERS.length) banner = 0;
  showBanner(); update();
}
nav.innerHTML = ["Home", "Markets", "Trade", "Futures", "Assets"].map((n) => `<button data-act="go" data-tab="${n}">${svg(n === "Home" ? "logo" : n.toLowerCase())}${n}</button>`).join("");

/* ---------- actions ---------- */
let sheetTimer, loadTimer;
function toast(text) {
  const el = $("#sheet");
  el.textContent = text; el.hidden = false;
  clearTimeout(sheetTimer); sheetTimer = setTimeout(() => (el.hidden = true), 1800);
}
function go(to) {
  tab = to; clearTimeout(loadTimer);
  loading = to === "Assets";
  if (loading) loadTimer = setTimeout(() => { loading = false; render(); }, 900);
  render();
  if ($(".scroll")) $(".scroll").scrollTop = 0;
}
const actions = {
  go: (d) => go(d.tab),
  soon: () => toast("Not available in the simulator"),
  funds: () => toast("Virtual wallet: no real deposits"),
  closeBanner: () => { bannerClosed = true; render(); },
  eye: () => { state.hidden = !state.hidden; save(); render(); },
  atab: (d) => { assetsTab = d.name; render(); },
  pick: (d) => { if (!COINS[d.coin].live) return toast("Demo trading: BTC and ETH only"); pick = d.coin; go("Trade"); },
  side: (d) => { side = d.side; render(); },
  order: () => {
    const usdt = Number($("#amount").value.replace(",", "."));
    const qty = usdt / price[pick];
    if (!(usdt > 0)) return toast("Enter an amount");
    if (side === "buy" ? usdt > state.hold.USDT : qty > state.hold[pick] + 1e-9) return toast("Not enough balance");
    const dir = side === "buy" ? 1 : -1;
    state.hold.USDT -= dir * usdt;
    state.hold[pick] = Math.max(0, state.hold[pick] + dir * qty);
    save(); $("#amount").value = ""; update();
    toast(`Demo ${side} filled: ${nf(qty, 6)} ${pick}`);
  },
};
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (el) actions[el.dataset.act](el.dataset);
});

/* ---------- pull to refresh ---------- */
let startY = null, pull = 0, refreshing = false;
view.addEventListener("touchstart", (e) => { startY = !refreshing && $("#ptr") && $(".scroll").scrollTop <= 0 ? e.touches[0].clientY : null; pull = 0; }, { passive: true });
view.addEventListener("touchmove", (e) => {
  if (startY === null) return;
  pull = Math.min(110, (e.touches[0].clientY - startY) / 2);
  if (pull > 0) { e.preventDefault(); $("#ptr").style.height = `${pull}px`; }
}, { passive: false });
view.addEventListener("touchend", () => { if (startY !== null && pull > 55) refresh(); else if ($("#ptr")) $("#ptr").style.height = 0; startY = null; });
async function refresh() {
  refreshing = true;
  $("#ptr").style.height = "70px"; $("#ptr").classList.add("spin");
  await Promise.all([feed(), new Promise((r) => setTimeout(r, 1300))]);
  refreshing = false; hint = (hint + 1) % HINTS.length; render();
}

/* ---------- prices ---------- */
let target = {};
async function feed() {
  await Promise.all(["BTC", "ETH"].map(async (k) => {
    try {
      const res = await fetch(FEED(k), { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const p = Number((await res.json()).price);
      if (res.ok && p > 0) target[k] = p; else delete target[k];
    } catch { delete target[k]; }
  }));
  // first real prices of a new wallet: size it to exactly 1,000,000 USDT
  if (!state.priced && target.BTC && target.ETH) {
    Object.assign(price, target);
    state.hold.BTC = (1000000 - state.hold.USDT) * (2 / 3) / price.BTC;
    state.hold.ETH = (1000000 - state.hold.USDT) * (1 / 3) / price.ETH;
    state.open = { ...price }; state.dayValue = total(); state.priced = true; save();
  }
}
setInterval(() => {
  for (const k in COINS) if (k !== "USDT") price[k] = (target[k] || price[k]) * (1 + (Math.random() - 0.5) * (target[k] ? 0.0002 : 0.0008));
  newDay(); update(); save();
}, 900);
setInterval(feed, 6000);
let bannerTimer = setInterval(() => moveBanner(1), 3000);
setInterval(nextHint, 4000);
setInterval(showTimes, 10000);

// swipe the banner with a finger
let swipeX = null;
view.addEventListener("touchstart", (e) => { swipeX = e.target.closest(".carousel") ? e.touches[0].clientX : null; }, { passive: true });
view.addEventListener("touchend", (e) => {
  if (swipeX === null) return;
  const dx = e.changedTouches[0].clientX - swipeX;
  swipeX = null;
  if (Math.abs(dx) < 40) return;
  moveBanner(dx < 0 ? 1 : -1);
  clearInterval(bannerTimer); bannerTimer = setInterval(() => moveBanner(1), 3000);
});

/* ---------- full height, also as an iPhone Home Screen app ---------- */
function fit() {
  const full = navigator.standalone && innerHeight > innerWidth;
  const h = full ? `${screen.height}px` : `${Math.min(innerHeight, window.visualViewport?.height || innerHeight)}px`;
  document.documentElement.style.height = document.body.style.height = full ? h : "";
  $("#app").style.height = h;
}
addEventListener("resize", fit);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { fit(); feed(); } });
setInterval(fit, 1000);

newDay(); fit(); render(); feed();
