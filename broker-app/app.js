// Broker SIMULATOR with a demo account: virtual money only, nothing is sent anywhere.
const PROFILE = { name: "zouhair hanini", login: "000000001" };
const KEY = "atlas-broker-v1";
const M = { // symbol: description, start price, decimals, 24h-style start change, lot size, live feed code
  BTC: ["Bitcoin vs US Dollar", 49360, 2, 0.37, 1, "BTC"],
  "XAU/USD": ["Gold vs US Dollar", 3636.758, 3, 0.54, 100, "XAU"],
  "XAG/USD": ["Silver vs US Dollar", 42.618, 3, 1.58, 5000, "XAG"],
  ETH: ["Ethereum vs US Dollar", 1568.29, 2, 0.56, 1, "ETH"],
  USOIL: ["Crude Oil", 80.651, 3, -0.33, 1000],
  "USD/JPY": ["US Dollar vs Japanese Yen", 161.918, 3, 0.07, 100000],
  "EUR/USD": ["Euro vs US Dollar", 1.0702, 5, 0.28, 100000],
  USTEC: ["US Tech 100 Index", 27997.4, 2, 0.25, 1],
};
const state = { balance: 10000, open: [], closed: [], prices: {}, nextId: 1 };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* start fresh */ }
const price = {}, ref = {}, hist = {}, target = {};
for (const k in M) {
  price[k] = state.prices[k] || M[k][1];
  ref[k] = price[k] / (1 + M[k][3] / 100);
  hist[k] = Array.from({ length: 30 }, (_, i) => price[k] * (1 - (M[k][3] / 100) * (1 - i / 29) + (Math.random() - 0.5) * 0.003));
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...state, prices: price })); } catch { /* not saved */ } };

/* ---------- helpers ---------- */
const $ = (s) => document.querySelector(s);
const view = $("#view"), nav = $("#nav"), sheet = $("#sheet");
const nf = (n, d = 2) => n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const pnl = (p) => (price[p.sym] - p.price) * p.side * p.lots * M[p.sym][4] / (p.sym === "USD/JPY" ? price[p.sym] : 1);
const equity = () => state.balance + state.open.reduce((s, p) => s + pnl(p), 0);
const change = (k) => (price[k] / ref[k] - 1) * 100;

const I = {
  accounts: '<path d="M4 4h6v8H4zM4 15h6v5H4zM14 4h6v5h-6zM14 12h6v8h-6z"/>',
  trade: '<path d="M7 3v4M7 16v5M17 3v5M17 17v4M5 7h4v9H5zM15 8h4v9h-4z"/>',
  insights: '<path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18"/>',
  performance: '<path d="M4 14h4v6H4zM10 9h4v11h-4zM16 4h4v16h-4z"/>',
  profile: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6 18c2-4 10-4 12 0"/>',
  alarm: '<circle cx="12" cy="13" r="7"/><path d="M12 10v3l2 2M4 6l3-3M20 6l-3-3"/>',
  bell: '<path d="M6 17v-6a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3l2 3 4-1 0 4 3 3-3 3 0 4-4-1-2 3-2-3-4 1 0-4-3-3 3-3 0-4 4 1z"/>',
  dots: '<path d="M12 6h.01M12 12h.01M12 18h.01"/>', search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  deposit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v10M8 13l4 4 4-4"/>',
  withdraw: '<circle cx="12" cy="12" r="9"/><path d="M8 16l8-8M9 8h7v7"/>',
  transfer: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>', sort: '<path d="M8 4v16l-4-4M16 20V4l4 4"/>',
  warn: '<path d="M12 4l9 16H3zM12 10v4M12 17h.01"/>', at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v6c0 3 5 2 5-2a9 9 0 1 0-4 7.500"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-8 16-8 16 0"/>', eye: '<path d="M4 10c4 6 12 6 16 0M7 14l-2 3M12 15v3M17 14l2 3"/>',
  moon: '<circle cx="12" cy="12" r="9"/><path d="M14 4c-6 3-6 13 0 16"/>', columns: '<path d="M4 4h16v16H4zM9 4v16M15 4v16"/>',
  dollar: '<path d="M16 7c-2-3-9-2-8 2s9 3 8 7-7 4-9 1M12 3v18"/>', wallet: '<path d="M4 6h14v3M4 6v13h16V9H4M15 14h2"/>',
  bag: '<path d="M4 8h16v12H4zM9 8V4h6v4M4 13h16"/>', heart: '<path d="M12 20S3 14 3 8.500C3 4 9 3 12 7c3-4 9-3 9 1.500C21 14 12 20 12 20z"/>',
  ticket: '<path d="M4 4h16v13H10l-6 4zM12 8v4M12 14h.01"/>', chat: '<path d="M4 4h16v13H10l-6 4zM8 9h8M8 13h5"/>',
  bulb: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0l-1 2H9z"/>', doc: '<path d="M6 4h12v17H6zM9 3h6v3H9zM9 13l2 2 4-4"/>',
  star: '<path d="M12 3l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L3 10l6-1z"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24">${I[n]}</svg>`;
function icon(k) {
  if (k === "BTC" || k === "ETH") return `<img class="ico" src="icons/${k.toLowerCase()}.svg" alt="">`;
  const [bg, t] = { "XAU/USD": ["#c99a2e", "Au"], "XAG/USD": ["#8e99a3", "Ag"], USOIL: ["#000", "💧"], "USD/JPY": ["#c8102e", "¥"], "EUR/USD": ["#1f4aa8", "€"], USTEC: ["#b22234", "100"] }[k];
  return `<i class="ico" style="background:${bg}">${t}</i>`;
}
function spark(k) {
  const h = hist[k], min = Math.min(...h), max = Math.max(...h);
  const pts = h.map((v, i) => `${(i / (h.length - 1)) * 100},${24 - ((v - min) / (max - min || 1)) * 22}`).join(" ");
  return `<svg class="spark ${change(k) < 0 ? "down" : "up"}" viewBox="0 0 100 26" preserveAspectRatio="none"><polyline points="${pts}"/></svg>`;
}
const chg = (k) => `<span class="change ${change(k) < 0 ? "down" : "up"}">${change(k) < 0 ? "↓" : "↑"} ${nf(Math.abs(change(k)))}%</span>`;
const tile = (k) => `<button class="tile" data-act="deal" data-sym="${k}"><b>${k}</b>${icon(k)}<span>${nf(price[k], M[k][2])}</span>${chg(k)}</button>`;
const line = (ic, title, sub = "", right = "", act = "soon", color = "") =>
  `<button class="line" data-act="${act}"><span class="circle" style="${color}">${svg(ic)}</span><span class="grow">${title}${sub ? `<small>${sub}</small>` : ""}</span>${right}<span>›</span></button>`;
const topBar = (buttons, pill = true) => `<div class="bar">${pill ? `<button class="pill" data-act="go" data-tab="Accounts">${nf(equity())} USD ⋮</button>` : ""}${buttons.map((b) => `<button class="round" data-act="soon">${svg(b)}</button>`).join("")}</div>`;

/* ---------- screens ---------- */
let tab = "Accounts", orders = "Open", list = "Favorites";

function positions() {
  const rows = orders === "Open" ? state.open : orders === "Closed" ? state.closed : [];
  if (!rows.length) return `<p style="margin-top:12px">No ${orders.toLowerCase()} orders. Find your next trade:</p><div class="tiles">${["BTC", "XAU/USD", "ETH"].map(tile).join("")}</div>`;
  return rows.slice().reverse().map((p) => {
    const v = orders === "Open" ? pnl(p) : p.result;
    return `<div class="quote" style="margin-top:6px">${icon(p.sym)}<div class="sym">${p.sym}<small>${p.side > 0 ? "Buy" : "Sell"} ${p.lots} lot at ${nf(p.price, M[p.sym][2])}</small></div><span style="flex:1"></span>
      <div class="num ${v < 0 ? "down" : "up"}">${v < 0 ? "" : "+"}${nf(v)} USD</div>${orders === "Open" ? `<button class="round" data-act="close" data-id="${p.id}">✕</button>` : ""}</div>`;
  }).join("");
}

const views = {
  Accounts: () => `${topBar(["alarm", "bell"], false)}<div class="scroll">
    <h1>Accounts <button class="round" data-act="soon">${svg("dots")}</button></h1>
    <div class="account"><div class="name">${PROFILE.name} <span class="muted"># ${PROFILE.login}</span><button data-act="soon" style="width:19px;height:19px">${svg("gear")}</button></div>
      <span class="tag">MT5</span><span class="tag">Demo</span><div class="money">${nf(equity())} USD</div>
      <div class="quick">${[["trade", "Trade", "go", "main"], ["deposit", "Deposit", "funds"], ["withdraw", "Withdraw", "funds"], ["transfer", "Transfer", "soon"]].map(([i, t, a, c]) =>
        `<button class="${c || ""}" data-act="${a}" data-tab="Trade"><i>${svg(i)}</i>${t}</button>`).join("")}</div></div>
    <div class="tabs">${["Open", "Pending", "Closed"].map((n) => `<button class="${n === orders ? "on" : ""}" data-act="orders" data-name="${n}">${n}</button>`).join("")}<span style="margin-left:auto;width:18px;height:18px">${svg("sort")}</span></div>
    ${positions()}</div>`,

  Trade: () => {
    const keys = list === "Favorites" ? Object.keys(M) : Object.keys(M).sort((a, b) => Math.abs(change(b)) - Math.abs(change(a)));
    return `${topBar(["alarm"])}<div class="scroll"><h1>Trade</h1>
      <div class="tabs">${["Favorites", "Most Traded", "Top Movers"].map((n) => `<button class="${n === list ? "on" : ""}" data-act="list" data-name="${n}">${n}${n === "Favorites" ? " ★" : ""}</button>`).join("")}<span style="margin-left:auto;width:20px;height:20px;color:#fff;flex:none">${svg("search")}</span></div>
      <div class="filters"><button data-act="soon">Sorted manually</button><button data-act="soon">Edit ✎</button></div>
      ${keys.map((k) => `<button class="quote" data-act="deal" data-sym="${k}">${icon(k)}<span class="sym">${k}<small>${M[k][0]}</small></span>${spark(k)}<span class="num">${nf(price[k], M[k][2])}<small>${chg(k)}</small></span></button>`).join("")}</div>`;
  },

  Insights: () => `${topBar(["alarm"])}<div class="scroll"><h1>Insights</h1>
    <h2>Top movers <span>›</span></h2><div class="tiles">${["ETH", "BTC", "XAU/USD", "XAG/USD"].map(tile).join("")}</div>
    <h2>Practice signals <span>›</span></h2><div class="tiles">${["ETH", "BTC", "EUR/USD", "USD/JPY"].map((k) => `<div class="signal">${spark(k)}<p>${k} intraday : demo chart</p><div><span class="dir" style="background:var(--${change(k) < 0 ? "down" : "up"})">${change(k) < 0 ? "↓" : "↑"} Intraday</span></div></div>`).join("")}</div>
    <h2>Upcoming events <span>›</span></h2>${[["AT", "Saint Stephen’s Day", "linear-gradient(#ed2939 33%,#fff 33% 66%,#ed2939 66%)", ""], ["CA", "Boxing Day", "#d52b1e", "🍁"], ["CH", "Saint Stephen’s Day", "#da291c", "+"]].map(([c, t, bg, s]) =>
      `<div class="line"><span class="flag" style="background:${bg}">${s}</span><span class="grow">${c} ${t}<small>Tomorrow at 00:00:00</small></span></div>`).join("")}
    <h2>Top news <span>›</span></h2>${["Breaking: Bitcoin reclaims $50,000 as selling pressure...", "Japanese Yen underperforms amid wide interest rate differ..."].map((t) => `<div class="line"><span class="circle">${svg("doc")}</span><span class="grow">${t}<small>Demo news</small></span></div>`).join("")}</div>`,

  Performance: () => {
    const total = state.closed.reduce((s, p) => s + p.result, 0);
    return `<div class="bar"></div><div class="scroll"><h1>Performance</h1>
      <p style="display:flex;gap:8px"><span style="width:16px;height:16px;flex:none" class="muted">${svg("info")}</span>All times on this page use UTC (GMT+0) and may differ from your local time</p>
      <div class="filters"><button data-act="soon">All demo accounts ⌄</button><button data-act="soon">Last 7 days ▦</button></div>
      ${state.closed.length ? `<div class="account center"><span class="muted">Demo net profit</span><div class="money ${total < 0 ? "down" : "up"}">${nf(total)} USD</div><p class="muted">${state.closed.length} closed trades</p></div>`
        : `<div class="center">${svg("warn")}<p style="font-weight:800">No trading activity found</p><p>Select different account or period.</p><button class="primary" data-act="go" data-tab="Trade">Start Trading</button></div>`}</div>`;
  },

  Profile: () => `${topBar(["gear"], false)}<div class="scroll"><h1>Profile</h1>
    <h2>Account</h2>${line("at", "Login", "••••••@•••••.•••", `<span style="width:20px;height:20px">${svg("eye")}</span>`)}${line("user", "Verification progress", "", '<span class="tag" style="margin:0">Demo</span>')}
    <h2>Benefits</h2>${line("moon", "Swap-Free")}${line("columns", "Flexible HMR", "", '<span class="tag" style="margin:0">Extended</span>')}<button class="full" data-act="soon">Show more</button>
    <h2>Funding wallet</h2>${line("dollar", "Balance", "", "<b>0,00 USD</b>")}
    <h2>Crypto wallet</h2>${line("wallet", "Balance", "", "<b>0,00 USD</b>")}
    <h2>Referral program</h2>${line("bag", "Earn a stable income by introducing clients to Atlas", "", "", "soon", "color:#a78bfa;background:#2a2140")}
    <h2>Copy Trading</h2><p class="muted" style="font-size:11.5px">For investors</p>${line("bag", "Investment wallet", "", "<b>0,00 USD</b>", "soon", "color:#3ddc84;background:#14332a")}
    <h2>Support</h2>${line("heart", "Support hub", "Find answers to your questions")}${line("ticket", "Open a ticket", "Fill the request form and we’ll get back to you")}${line("chat", "LiveChat", "Feel free to contact our customer support")}${line("bulb", "Suggest a feature", "Help us become better")}${line("doc", "Legal Documents", "Atlas Simulator")}${line("star", "Rate the app", "How would you rate the Atlas app?")}${line("info", "About the app")}
    <button class="logout" data-act="soon">⇥ Log Out</button></div>`,
};

function render() {
  const top = $(".scroll")?.scrollTop || 0;
  const x = [...view.querySelectorAll(".tiles")].map((e) => e.scrollLeft);
  view.innerHTML = views[tab]();
  $(".scroll").scrollTop = top;
  view.querySelectorAll(".tiles").forEach((e, i) => (e.scrollLeft = x[i] || 0));
  nav.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
}
nav.innerHTML = ["Accounts", "Trade", "Insights", "Performance", "Profile"].map((n) => `<button data-act="go" data-tab="${n}">${svg(n.toLowerCase())}${n}</button>`).join("");

/* ---------- actions ---------- */
let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 1800);
}
let dealing = null;
const actions = {
  go: (d) => { tab = d.tab; sheet.hidden = true; render(); $(".scroll").scrollTop = 0; },
  soon: () => toast("Not available in the simulator"),
  funds: () => toast("Demo account: no real money"),
  orders: (d) => { orders = d.name; render(); },
  list: (d) => { list = d.name; render(); },
  deal: (d) => {
    dealing = d.sym;
    sheet.innerHTML = `<div class="row">${d.sym} · demo order <button data-act="dismiss">✕</button></div>
      <div class="row"><span class="muted">Price</span><span id="live">${nf(price[d.sym], M[d.sym][2])}</span></div>
      <div class="row"><span class="muted">Lots</span><input id="lots" inputmode="decimal" value="0,01"></div>
      <div class="two"><button style="background:var(--down)" data-act="order" data-side="-1">Sell</button><button style="background:var(--up)" data-act="order" data-side="1">Buy</button></div>`;
    sheet.hidden = false;
  },
  dismiss: () => (sheet.hidden = true),
  order: (d) => {
    const lots = Number($("#lots").value.replace(",", "."));
    if (!(lots >= 0.01 && lots <= 100)) return toast("Lots: 0,01 to 100");
    state.open.push({ id: state.nextId++, sym: dealing, side: +d.side, lots, price: price[dealing] });
    save(); sheet.hidden = true; tab = "Accounts"; orders = "Open"; render();
    toast("Demo order opened");
  },
  close: (d) => {
    const p = state.open.find((x) => x.id === +d.id);
    if (!p) return;
    const result = Math.round(pnl(p) * 100) / 100;
    state.balance += result;
    state.open = state.open.filter((x) => x !== p);
    state.closed.push({ ...p, result });
    save(); render();
  },
};
let touching = false;
document.addEventListener("pointerdown", () => (touching = true));
for (const e of ["pointerup", "pointercancel"]) document.addEventListener(e, () => setTimeout(() => (touching = false), 50));
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (el) actions[el.dataset.act](el.dataset);
});

/* ---------- prices: live for gold, silver, BTC and ETH; random for the rest ---------- */
async function feed() {
  await Promise.all(Object.entries(M).filter(([, m]) => m[5]).map(async ([k, m]) => {
    try {
      const res = await fetch(`https://api.gold-api.com/price/${m[5]}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const p = Number((await res.json()).price);
      if (!(res.ok && p > 0)) throw new Error("no price");
      if (!target[k]) { // first real price: shift the reference and the chart with it
        const f = p / price[k];
        price[k] = p; ref[k] *= f; hist[k] = hist[k].map((v) => v * f);
      }
      target[k] = p;
    } catch { delete target[k]; }
  }));
}
let tick = 0;
setInterval(() => {
  for (const k in M) price[k] = (target[k] || price[k]) * (1 + (Math.random() - 0.5) * 0.0003);
  if (++tick % 3 === 0) for (const k in M) { hist[k].push(price[k]); hist[k].shift(); }
  save();
  if (!sheet.hidden) $("#live").textContent = nf(price[dealing], M[dealing][2]);
  if (!touching && tab !== "Profile") render();
}, 1000);
setInterval(feed, 6000);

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
fit(); render(); feed();
