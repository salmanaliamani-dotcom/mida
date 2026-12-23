// Offline trading SIMULATOR: random prices, virtual money, nothing is sent anywhere.
const CONTRACT = 100;      // ounces per lot
const RATE = 0.9373;       // USD -> EUR
const LEVERAGE = 100;
const SPREAD = 0.15;
const TYPES = ["Market Execution", "Buy Limit", "Sell Limit", "Buy Stop", "Sell Stop", "Buy Stop Limit", "Sell Stop Limit"];

const state = {
  bid: 3582.29, dir: -1, balance: 3000, positions: [], history: [], nextId: 1,
  tab: "Trade", view: "main", hist: "Positions", open: null,
  order: { volume: 0.11, sl: null, tp: null, closing: null, types: false, error: false, msg: "", done: null },
  start: new Date(),
};

const $ = (s) => document.querySelector(s);
const app = $("#app"), pages = $("#pages"), tabs = $("#tabs");
const ask = () => state.bid + SPREAD;
const money = (n) => n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const color = (n) => (n < 0 ? "red" : "blue");
const stamp = (d) => {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
const current = (p) => (p.side === "buy" ? state.bid : ask());
const profit = (p, price = current(p)) => (p.side === "buy" ? price - p.open : p.open - price) * p.volume * CONTRACT * RATE;

function account() {
  const floating = state.positions.reduce((s, p) => s + profit(p), 0);
  const side = (name) => state.positions.filter((p) => p.side === name)
    .reduce((s, p) => s + p.open * p.volume * CONTRACT * RATE / LEVERAGE, 0);
  const margin = Math.max(side("buy"), side("sell")); // hedged positions share margin
  const equity = state.balance + floating;
  return { floating, margin, equity };
}

const icon = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 3v18M3 12h18"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 13l5 5 9-11"/></svg>',
  sort: '<svg viewBox="0 0 24 24"><path d="M6 4v16M2 8l4-4 4 4M2 16l4 4 4-4M14 6h8M14 12h6M14 18h4"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/></svg>',
  check: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M7 12l4 4 6-7"/></svg>',
  quotes: '<path d="M7 5v14M3 15l4 4 4-4M17 19V5M13 9l4-4 4 4"/>',
  chart: '<path d="M8 2v20M16.5 2v20"/><rect class="solid" x="5" y="7" width="6" height="11"/><rect x="14" y="7" width="5" height="10"/>',
  trade: '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M6 16l4-5 4 3 4-6"/>',
  history: '<path d="M4 12a9 9 0 1 0 2.8-6.500L3.500 9M12 7v5.500l3.500 3"/><path class="solid" d="M1 8h6l-4 5z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M10 2h4l.5 3 1.700 1 2.900-1.100 2 3.500-2.400 2v2.200l2.400 2-2 3.500-2.900-1.100-1.700 1-.5 3h-4l-.5-3-1.700-1-2.900 1.100-2-3.500 2.400-2v-2.200l-2.400-2 2-3.500 2.900 1.100 1.700-1z"/>',
};

/* ---------- screens ---------- */
const views = {
  main() {
    if (state.tab === "Trade") return tradeView();
    if (state.tab === "History") return historyView();
    return `<div class="title">${state.tab}</div><div class="empty">${state.tab}</div>`;
  },
  order: orderView,
  done() {
    const d = state.order.done;
    return `${head()}<button class="round right ok" data-act="home">${icon.ok}</button>
      <div style="position:absolute;top:258px;left:0;right:0" class="done">#SIM-${d.id} market <span class="${d.side === "buy" ? "blue" : "red"}">${d.side} ${d.volume.toFixed(2)}</span> XAUUSD<br>at <b>${d.price.toFixed(2)}</b><br>done</div>
      <div class="done-rest"></div>`;
  },
};

function tradeView() {
  const a = account(), n = state.positions.length;
  const rows = [["Balance", state.balance], ["Equity", a.equity]];
  if (n) rows.push(["Margin", a.margin]);
  rows.push(["Free Margin", a.equity - a.margin]);
  if (n) rows.push(["Margin Level (%)", a.equity / a.margin * 100]);
  return `<div class="title ${n ? color(a.floating) : ""}">${n ? money(a.floating) + " EUR" : "EUR"}</div>
    <button class="round right" data-act="new">${icon.plus}</button>
    <div class="scroll" style="top:274px">
      <div class="account">${rows.map(([k, v]) => `<div><span>${k}:</span><span>${money(v)}</span></div>`).join("")}</div>
      ${n ? `<div class="section cond"><span>Positions</span><i>•••</i></div>` + state.positions.map(positionRow).join("") : ""}
    </div>
    ${n ? "" : '<svg class="logo" viewBox="310 857 306 285"><path d="M324 1052 429 959 473 999 599 873M541 872H601V931M350 1123 426 1047M438 1128 509 1053"/></svg>'}`;
}

function positionRow(p) {
  const v = profit(p), shift = state.open === p.id ? -475 : 0;
  return `<div class="pos">
    <div class="actions">
      <button style="background:#8e97a8" data-act="new">•••</button>
      <button style="background:#3f4ba3" data-act="close" data-id="${p.id}">${icon.pencil}</button>
      <button style="background:#d67600" data-act="close" data-id="${p.id}">${icon.check}</button>
    </div>
    <div class="row" data-swipe="${p.id}" style="transform:translateX(${shift}px)">
      <div class="sym">XAUUSD <span class="${p.side === "buy" ? "blue" : "red"}">${p.side} ${p.volume.toFixed(2)}</span></div>
      <div class="sub">${p.open.toFixed(2)} → ${current(p).toFixed(2)}</div>
      <div class="pl sym ${color(v)}">${money(v)}</div>
    </div>
  </div>`;
}

function head(error) {
  return `<div class="head"></div><button class="round left" data-act="home">${icon.back}</button>
    <div class="head-text">${error
      ? '<div class="title error red">Invalid S/L or T/P</div>'
      : '<div class="head"  style="background:none;pointer-events:none"><div class="title">XAUUSD ⌄</div><small>Gold vs US Dollar</small></div>'}</div>`;
}

function steps(v) { return v >= 10 ? [10, 1] : v >= 1 ? [5, 1] : [0.5, 0.1]; }

function orderView() {
  const o = state.order, [big, small] = steps(o.volume);
  const price = (v) => { const [i, f] = v.toFixed(2).split("."); return `<div class="price ${state.dir < 0 ? "red" : "blue"}">${i}.<big>${f}</big></div>`; };
  const level = (name, key) => `<div class="grid level"><label>${name}</label>
    <button data-act="level" data-key="${key}" data-d="-0.01">−</button>
    <b class="${o[key] ? key : ""}">${o[key] ? o[key].toFixed(2) : "not set"}</b>
    <button data-act="level" data-key="${key}" data-d="0.01">+</button></div>`;
  const list = (o.types ? TYPES : TYPES.slice(0, 1)).map((t, i) =>
    `<button class="${i ? (t.startsWith("Buy") ? "blue" : "red") : "first"}" data-act="types">${t}<span class="check">${i ? "" : o.types ? "✓" : '<span style="color:#fff;font-size:36px;position:relative;top:-10px">⌄</span>'}</span></button>`).join("");
  const vol = (d) => `<button data-act="vol" data-d="${d}">${d > 0 ? "+" : ""}${d}</button>`;
  let closing = "";
  if (o.closing) {
    const p = o.closing, v = profit(p);
    closing = `<button class="close" data-act="confirmClose">Close #SIM-${p.id} ${p.side} ${p.volume.toFixed(2)} by Market with ${v < 0 ? "Loss" : "Profit"} ${money(v)}</button>`;
  }
  return `${head(o.error)}
    <div class="scroll" style="top:258px">
      <div class="types">${list}</div>
      <div class="grid vol">${vol(-big)}${vol(-small)}<b>${o.volume.toFixed(2)}</b>${vol(small)}${vol(big)}</div>
      ${level("Stop Loss", "sl")}${level("Take Profit", "tp")}
      <div class="grid fill"><span>Fill Policy</span><span>Fill or Kill</span></div>
      <div class="prices">${price(state.bid)}${price(ask())}</div>
      <div class="market"><button data-act="send" data-side="sell">Sell by Market</button><button data-act="send" data-side="buy">Buy by Market</button></div>
      ${closing}
      <div class="note">${o.msg
        ? `<div class="wait">Please wait...<br>${o.msg}</div>`
        : "Attention! The trade will be executed at market conditions, difference with requested price may be significant!"}</div>
    </div>`;
}

function historyView() {
  const deals = state.history;
  const balanceItem = `<div class="item"><div class="line"><span class="sym">Balance</span><span class="sym value blue">3 000.00</span></div><div class="line" style="justify-content:flex-end"><span class="small">${stamp(state.start)}</span></div></div>`;
  const item = (title, value, left, time) => `<div class="item"><div class="line"><span class="sym">XAUUSD ${title}</span>${value}</div><div class="line"><span class="small">${left}</span><span class="small">${stamp(time)}</span></div></div>`;
  const tint = (side, text) => `<span class="${side === "buy" ? "blue" : "red"}">${text}</span>`;
  const amount = (v) => `<span class="sym value ${color(v)}">${money(v)}</span>`;
  const opened = [...deals, ...state.positions];
  let list, totals;
  if (state.hist === "Orders") {
    const orders = opened.map((p) => ({ side: p.side, volume: p.volume, time: p.openTime }))
      .concat(deals.map((p) => ({ side: p.side === "buy" ? "sell" : "buy", volume: p.volume, time: p.closeTime })))
      .sort((a, b) => a.time - b.time);
    list = orders.map((o) => item(tint(o.side, o.side), '<span class="filled">filled</span>', `${o.volume.toFixed(2)} / ${o.volume.toFixed(2)} at market`, o.time)).join("");
    totals = [["Total", orders.length], ["Filled", orders.length], ["Canceled", 0]];
  } else {
    if (state.hist === "Positions") {
      list = balanceItem + deals.map((p) => item(tint(p.side, `${p.side} ${p.volume.toFixed(2)}`), amount(p.profit), `${p.open.toFixed(2)} → ${p.close.toFixed(2)}`, p.closeTime)).join("");
    } else {
      const all = opened.map((p) => ({ side: p.side, way: "in", price: p.open, volume: p.volume, time: p.openTime }))
        .concat(deals.map((p) => ({ side: p.side === "buy" ? "sell" : "buy", way: "out", price: p.close, volume: p.volume, time: p.closeTime, profit: p.profit })))
        .sort((a, b) => a.time - b.time);
      list = balanceItem + all.map((d) => item(tint(d.side, `${d.side}, ${d.way}`), d.way === "out" ? amount(d.profit) : "", `${d.volume.toFixed(2)} at ${d.price.toFixed(2)}`, d.time)).join("");
    }
    totals = [["Deposit", money(3000)], ["Profit", money(state.balance - 3000)], ["Swap", "0.00"], ["Commission", "0.00"], ["Balance", money(state.balance)]];
  }
  return `<button class="round left hist">${icon.sort}</button>
    <div class="seg">${["Positions", "Orders", "Deals"].map((n) => `<button class="${n === state.hist ? "active" : ""}" data-act="hist" data-name="${n}">${n}</button>`).join("")}</div>
    <button class="round right hist">${icon.clock}</button>
    <div class="scroll" style="top:258px">${list}<div class="totals">${totals.map(([k, v]) => `<div><span>${k}</span><span>${v}</span></div>`).join("")}</div></div>`;
}

/* ---------- rendering ---------- */
let pressed = false, pending = false;

function render(animation = "") {
  if (pressed && !animation) { pending = true; return; } // don't replace a button under the finger
  const scroll = $(".scroll")?.scrollTop || 0;
  pages.innerHTML = `<div class="page ${animation}">${views[state.view]()}</div>`;
  if (!animation && $(".scroll")) $(".scroll").scrollTop = scroll;

  tabs.style.display = state.view === "main" ? "" : "none";
  const floating = account().floating;
  app.style.setProperty("--accent", state.tab === "Trade" && state.positions.length && floating < 0 ? "#f03b30" : "#2a95ff");
  tabs.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b.dataset.name === state.tab));
}

tabs.innerHTML = ["Quotes", "Chart", "Trade", "History", "Settings"].map((n) =>
  `<button data-act="tab" data-name="${n}"><svg viewBox="0 0 24 24">${icon[n.toLowerCase()]}</svg><span>${n}</span></button>`).join("");

/* ---------- actions ---------- */
let timers = [];
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

function openOrder(closing = null) {
  state.order = { volume: closing ? closing.volume : state.order.volume, sl: null, tp: null, closing, types: false, error: false, msg: "", done: null };
  state.view = "order"; state.open = null;
  render("in");
}

function execute(side, closing) {
  const o = state.order;
  if (o.msg) return;
  o.msg = "Order has been placed in queue";
  render();
  later(500, () => { o.msg = "Order has been sent to server"; render(); });
  later(1200, () => {
    const price = side === "buy" ? ask() : state.bid;
    let id;
    if (closing) {
      const gain = Math.round(profit(closing, price) * 100) / 100;
      state.balance += gain;
      state.positions = state.positions.filter((p) => p !== closing);
      state.history.push({ ...closing, close: price, closeTime: new Date(), profit: gain });
      id = state.nextId++;
    } else {
      id = state.nextId++;
      state.positions.push({ id, side, volume: o.volume, open: price, openTime: new Date(), sl: o.sl, tp: o.tp });
    }
    o.done = { id, side, volume: o.volume, price };
    state.view = "done";
    render("in");
  });
}

const actions = {
  tab(d) { state.tab = d.name; state.open = null; render(); },
  hist(d) { state.hist = d.name; render(); $(".scroll").scrollTop = 0; },
  new() { openOrder(); },
  close(d) { openOrder(state.positions.find((p) => p.id === +d.id)); },
  home() { timers.forEach(clearTimeout); timers = []; state.view = "main"; render("back"); },
  types() { state.order.types = !state.order.types; render(); },
  vol(d) {
    const o = state.order;
    if (o.closing) return;
    o.volume = Math.max(0.01, Math.min(100, Math.round((o.volume + +d.d) * 100) / 100));
    render();
  },
  level(d) {
    const o = state.order;
    o[d.key] = Math.round((o[d.key] ? o[d.key] + +d.d : state.bid) * 100) / 100;
    render();
  },
  send(d) {
    const o = state.order, buy = d.side === "buy", ref = buy ? state.bid : ask();
    const bad = (o.sl && (buy ? o.sl >= ref : o.sl <= ref)) || (o.tp && (buy ? o.tp <= ref : o.tp >= ref));
    if (bad) {
      o.error = true; render();
      later(2000, () => { o.error = false; render(); });
    } else execute(d.side, null);
  },
  confirmClose() {
    const p = state.order.closing;
    execute(p.side === "buy" ? "sell" : "buy", p);
  },
};

// swipe a position to the left: partly = buttons, fully = close
let drag = null, swiped = false;
app.addEventListener("pointerdown", (e) => {
  pressed = true; swiped = false;
  const row = e.target.closest("[data-swipe]");
  if (row) drag = { row, id: +row.dataset.swipe, x: e.clientX, dx: 0, from: state.open === +row.dataset.swipe ? -475 : 0 };
});
window.addEventListener("pointermove", (e) => {
  if (!drag) return;
  drag.dx = (e.clientX - drag.x) / scale;
  if (Math.abs(drag.dx) > 15) swiped = true;
  drag.row.style.transition = "none";
  drag.row.style.transform = `translateX(${Math.min(0, drag.from + drag.dx)}px)`;
});
function release() {
  if (!pressed) return;
  const d = drag;
  pressed = false; drag = null;
  if (d && swiped) {
    const x = d.from + d.dx;
    if (x < -700) return actions.close({ id: d.id });
    state.open = x < -180 ? d.id : null;
    pending = true;
  }
  // let the click fire first
  setTimeout(() => { if (pending) { pending = false; render(); } });
}
window.addEventListener("pointerup", release);
window.addEventListener("pointercancel", release);
app.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (el) actions[el.dataset.act](el.dataset);
});

/* ---------- market feed (random) ---------- */
setInterval(() => {
  const move = (Math.random() - 0.5) * 0.24;
  state.bid = Math.round((state.bid + move) * 100) / 100;
  state.dir = move < 0 ? -1 : 1;
  // stop loss / take profit
  for (const p of [...state.positions]) {
    const price = current(p), up = p.side === "buy";
    if ((p.sl && (up ? price <= p.sl : price >= p.sl)) || (p.tp && (up ? price >= p.tp : price <= p.tp))) {
      const gain = Math.round(profit(p, price) * 100) / 100;
      state.balance += gain;
      state.positions = state.positions.filter((q) => q !== p);
      state.history.push({ ...p, close: price, closeTime: new Date(), profit: gain });
      if (state.order.closing === p) state.order.closing = null;
    }
  }
  const animating = $(".page")?.getAnimations().length;
  const live = state.view === "order" || (state.view === "main" && state.tab === "Trade" && state.positions.length);
  if (live && !animating && !drag) render();
}, 600);

/* ---------- fit to screen ---------- */
let scale = 1;
function fit() {
  scale = Math.min(innerWidth, 462) / 924;
  app.style.height = `${innerHeight / scale}px`;
  app.style.transform = `scale(${scale})`;
  app.style.transformOrigin = "top center";
}
addEventListener("resize", fit);
fit();
render();
