// Demo banking INTERFACE: invented account, nothing is stored or sent anywhere.
const USER = "DEMO USER";
const BALANCE = "1 000.00 MAD";
const RATES = { EUR: 11.3, USD: 9.9, GBP: 13.1 }; // fixed example rates to MAD
const T = {
  en: { welcome: "Welcome", auth: "Demo account", login: "Login", services: "Our services", hello: "Hello" },
  fr: { welcome: "Bienvenue", auth: "Compte démo", login: "Connexion", services: "Nos services", hello: "Bonjour" },
  es: { welcome: "Bienvenido", auth: "Cuenta demo", login: "Entrar", services: "Nuestros servicios", hello: "Hola" },
  ar: { welcome: "مرحبا", auth: "حساب تجريبي", login: "دخول", services: "خدماتنا", hello: "السلام" },
};
const state = { screen: "login", lang: "en", show: false, locked: false, tab: "Services", open: "", amount: 1, cur: "EUR",
  sw: { w1: true, w2: true, p1: true, p2: false, o1: true, o2: false, contactless: true } };

const I = {
  menu: "M4 6h16M4 12h16M4 18h16", back: "M14 5l-7 7 7 7", home: "M4 11l8-7 8 7v9H4z", power: "M12 3v8M7 6a8 8 0 1 0 10 0",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 20c1-7 15-7 16 0", face: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9v2M15 9v2M9 15q3 2 6 0",
  check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12l3 3 5-6", eye: "M2 12q10-12 20 0-10 12-20 0zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  card: "M3 6h18v12H3zM3 10h18", house: "M5 20V6l7-3 7 3v14M9 9h1M14 9h1M9 13h1M14 13h1", phone: "M8 3h8v18H8zM11 18h2",
  bill: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6", swap: "M4 8h16l-4-4M20 16H4l4 4", car: "M5 16v3M19 16v3M4 16v-5l2-5h12l2 5v5zM4 11h16",
  shield: "M12 3l8 3c0 8-3 12-8 15-5-3-8-7-8-15zM9 12l2 2 4-4", pin: "M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12zM12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
  people: "M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-6 12-6 12 0M16 6a3 3 0 0 1 0 5M18 14q3 1 3 5", globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18",
  dot: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z", lock: "M6 11h12v10H6zM9 11V7a3 3 0 0 1 6 0v4",
};
const svg = (n) => `<svg viewBox="0 0 24 24"><path d="${I[n] || I.dot}"/></svg>`;
const $ = (s) => document.querySelector(s);
const view = $("#view"), layer = $("#layer");
const t = (k) => T[state.lang][k];
const sw = (on, act, key = "") => `<button class="switch ${on ? "on" : ""}" data-act="${act}" data-key="${key}" aria-label="switch"></button>`;
const bar = (right) => `<div class="top"><button data-act="drawer">${svg("menu")}</button><b>DEMO BANK</b><span class="push"></span>${right}</div>`;

const screens = {
  login: () => `<div class="login">${bar(svg("shield"))}<h1>${t("welcome")}</h1>
    <div class="glass"><h2>${t("auth")}</h2><div class="field">${svg("user")}<div>${USER}<br>******0</div></div>
      <div class="field">${svg("lock")}<span>No password needed</span></div></div>
    <div class="row-login"><button class="primary" data-act="login">${t("login")}</button><button class="face" data-act="faceid">${svg("face")}</button></div>
    <h2>${t("services")}</h2><div class="services">${[["house", "Portail Immobilier"], ["shield", "Assurances"], ["pin", "Agences"], ["people", "Partenaires"]].map(([i, n]) => `<button data-act="soon">${svg(i)}${n}</button>`).join("")}</div></div>`,

  home: () => `${bar(`<button data-act="logout">${svg("power")}</button>`)}<div class="scroll"><div class="hello">${t("hello")} ${USER} !</div>
    <div class="panel">Demo account<br>Balance<strong>${state.show ? BALANCE : "****"}</strong><button data-act="eye">${svg("eye")}</button></div>
    <div class="grid">${[["card", "My Cards", "cards"], ["house", "Mon espace immobilier"], ["phone", "Perform a Refill"], ["bill", "Pay your bills"], ["swap", "Currency converter", "rates"], ["car", 'Pay the "Vignette"']].map(([i, n, to]) =>
      `<button data-act="${to ? "go" : "soon"}" data-to="${to}">${svg(i)}${n}</button>`).join("")}</div>
    <button class="outline" data-act="soon">DISCOVER OUR BANKING PRODUCTS</button></div>`,

  cards: () => {
    const row = (key, icon, label, a, b) => `<button class="box item" data-act="expand" data-key="${key}">${svg(icon)}<span class="grow">${label}</span>${state.open === key ? "⌄" : "›"}</button>${state.open === key
      ? `<div class="sub"><div class="box"><span class="grow">In Morocco</span>${sw(state.sw[a], "sw", a)}</div><div class="box"><span class="grow">International</span>${sw(state.sw[b], "sw", b)}</div></div>` : ""}`;
    const services = `<button class="outline" data-act="soon">Card benefits ›</button>${row("w", "bill", "Withdrawal", "w1", "w2")}${row("p", "card", "Payment by card", "p1", "p2")}${row("o", "globe", "Online payment", "o1", "o2")}
      <div class="box item">${svg("phone")}<span class="grow">Contactless payment</span>${sw(state.sw.contactless, "sw", "contactless")}</div>
      <button class="box item" data-act="soon">${svg("lock")}<span class="grow">Resend my bank card code</span></button>`;
    return `${head()}<div class="scroll"><div class="hello">My Cards</div>
      <div class="card ${state.locked ? "off" : ""}"><b>DEMO BANK</b><i></i><div class="num">0000 00** **** 0000</div><small>Exp : 00 / 00</small></div>
      <div class="box lock">${svg("lock")}<span class="grow">Turn off<br><small>${state.locked ? "Card locked" : "Card unlocked"}</small></span>${sw(!state.locked, "asklock")}</div>
      <div class="seg">${["Services", "Limits", "Transaction"].map((n) => `<button class="${state.tab === n ? "on" : ""}" data-act="tab" data-key="${n}">${n}</button>`).join("")}</div>
      ${state.tab === "Services" ? services : '<div class="panel">Nothing to show in the demo</div>'}</div>`;
  },

  rates: () => `${head()}<div class="scroll"><div class="form"><h3>Currency converter</h3><p>Choose amount and currency to convert</p>
    <label>Amount<input id="amount" inputmode="decimal" value="${state.amount}"></label>
    <label>Currency<select id="cur">${Object.keys(RATES).map((c) => `<option ${c === state.cur ? "selected" : ""}>${c}</option>`).join("")}</select></label>
    <div class="result" id="result">${convert()}</div><small>Example rates, not live.</small></div></div>`,

  language: () => `${head()}<div class="scroll"><div class="form"><h3>Language Choice</h3><p>Please choose your application language</p>
    ${[["ar", "العربية"], ["en", "English"], ["es", "Español"], ["fr", "Français"]].map(([k, n]) => `<button class="box item" data-act="lang" data-key="${k}"><span class="grow">${n}</span>${state.lang === k ? svg("check") : ""}</button>`).join("")}</div></div>`,
};
let back = "login";
const inside = () => back === "home";
const head = () => `<div class="top"><button data-act="drawer">${svg("menu")}</button><b>DEMO BANK</b><span class="push"></span><button data-act="go" data-to="${back}">${svg("back")}</button>${inside() ? `<button data-act="logout">${svg("power")}</button>` : ""}</div>`;
const convert = () => `${((Number(String(state.amount).replace(",", ".")) || 0) * RATES[state.cur]).toFixed(2)} MAD`;

const PUBLIC_MENU = [["Demo Bank Mobile Services", [["Choose language", "language"], ["Exchange rate", "rates"], ["Demo Bank Apps and Websites"], ["Demonstration Mode", "home"], ["Find us"], ["Contact Us"]]]];
const MENU = [
  ["My Accounts", ["My Check Accounts", "My Savings Accounts", "Mes Comptes à l'étranger"]],
  ["My Bank Relationship", ["My Relationship Circle", "My Cards:cards", "My Loans", "My Direct Debits", "My Securities Portfolio", "My Bancassurance", "My Checks", "My Bills of Exchange (LCN)"]],
  ["My Allocations", ["Touristic Allocation", "E-commerce Allocation"]],
  ["My Services", ["Settings:language", "Loan Simulation"]],
  ["My Online Requests", ["SOS Assistance", "Request to resend the PIN code", "Branch Modification", "Foreign Currency Order"]],
  ["My E-Documents", ["E-Documents"]],
  ["Contacts & Info", ["Guides Bancaires", "Contact My Advisor", "Your feedback matters"]],
].map(([title, items]) => [title, items.map((s) => s.split(":"))]);

function render() {
  view.innerHTML = screens[state.screen]();
}
let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 1800);
}
function loading(then, ms = 800) {
  layer.innerHTML = '<div class="shade"><div class="spin"></div></div>';
  setTimeout(() => { layer.innerHTML = ""; then(); render(); }, ms);
}
const enter = () => loading(() => { back = "home"; state.screen = "home"; });
const actions = {
  soon: () => toast("Not available in the demo"),
  login: enter,
  faceid: () => {
    layer.innerHTML = `<div class="shade"><div class="faceid">${svg("face")}Face ID</div></div>`;
    setTimeout(() => (layer.innerHTML = `<div class="shade"><div class="faceid">${svg("check")}Face ID</div></div>`), 700);
    setTimeout(enter, 1300); // animation only: no camera or biometrics are used
  },
  logout: () => loading(() => { back = "login"; Object.assign(state, { screen: "login", show: false }); }),
  eye: () => { state.show = !state.show; render(); },
  go: (d) => {
    layer.innerHTML = "";
    if (d.to === "home" && !inside()) return enter();
    if (d.to === back) { state.screen = back; return render(); }
    loading(() => (state.screen = d.to), 500);
  },
  drawer: () => {
    const groups = inside() ? MENU : PUBLIC_MENU.map(([h, items]) => [h, items]);
    layer.innerHTML = `<div class="drawer menu">${groups.map(([h, items]) => `<h3>${h}</h3>${items.map(([n, to]) =>
      `<button data-act="${to ? "go" : "soon"}" data-to="${to}">${svg("dot")}${n}</button>`).join("")}`).join("")}</div>`;
  },
  lang: (d) => { state.lang = d.key; render(); },
  tab: (d) => { state.tab = d.key; render(); },
  expand: (d) => { state.open = state.open === d.key ? "" : d.key; render(); },
  sw: (d) => loading(() => (state.sw[d.key] = !state.sw[d.key]), 500),
  asklock: () => {
    layer.innerHTML = `<div class="dialog"><h2>Turn ${state.locked ? "on" : "off"}</h2><p>Demo card</p><p>Current status : ${state.locked ? "Turned off" : "Turned On"}</p>
      <p>New status : ${state.locked ? "Turned On" : "Turned off"}</p><div><button data-act="cancel">✕ CANCEL</button><button data-act="lock">✓ VALIDATE</button></div></div>`;
  },
  cancel: () => (layer.innerHTML = ""),
  lock: () => loading(() => (state.locked = !state.locked)),
};
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (el) return actions[el.dataset.act](el.dataset);
  if (e.target.classList.contains("drawer")) return;
  if (layer.querySelector(".drawer") && !e.target.closest(".drawer")) layer.innerHTML = "";
});
document.addEventListener("input", (e) => {
  if (e.target.id === "amount") state.amount = e.target.value;
  else if (e.target.id === "cur") state.cur = e.target.value;
  else return;
  $("#result").textContent = convert();
});
render();
