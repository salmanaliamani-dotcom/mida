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
// Filled and detailed icons (24 x 24). ".f" = solid shape, ".w" = white detail on a solid shape.
const F = (d) => `<path class="f" d="${d}"/>`, W = (d) => `<path class="w" d="${d}"/>`, L = (d) => `<path d="${d}"/>`;
Object.assign(I, {
  cards: F("M6 4h15a1 1 0 0 1 1 1v9h-2V7H6z") + F("M3 8h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z") + W("M2 12h17M5 16.500h5"),
  estate: F("M2 16l3-2 5 1h4c2 0 2 2.500 0 2.500h-3 5l4-2.500c2-.5 3 1 1.500 2.500L16 21H8l-3-1-3 1z") + F("M14 3a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM8 8a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z"),
  refill: F("M7 4h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM10 1.500h4V4h-4z") + W("M8.500 7h7v11h-7z") + F("M10 12h4v5h-4z"),
  bills: F("M7 2h13v20l-2.200-1.500L15.600 22l-2.100-1.500L11.300 22 9.200 20.500 7 22zM3 4h3v7H3z") + W("M10 7h7M10 11h7M10 15h4"),
  transfer: F("M3 7h13V3.500L22 8.500l-6 5V10H3zM21 14H8v-3.500L2 15.500l6 5V17h13z"),
  car: F("M5 4h14l2.500 7a2 2 0 0 1 1 1.800V19h-3v2.500h-3V19h-9v2.500h-3V19h-3v-6.200A2 2 0 0 1 2.500 11z") + W("M6.500 6.500h11L19 10H5zM5 15h2.500M16.500 15H19"),
  atm: L("M3 3h18v6h-3M6 9H3V3M7 7h10M8 7v7h2v-3M10 11v7a1.500 1.500 0 0 0 3 0v-4M13 14a1.500 1.500 0 0 1 3 0v1M16 7v11l-2 4H9l-2-4"),
  pos: L("M7 3h10v6H7zM4 9h16l1 12H3zM7 13h2M11 13h2M15 13h2M7 17h2M11 17h2M15 17h2"),
  cart: L("M3 3h18v13H3zM8 21h8M12 16v5M7 7h2l2 6h6l1-4H9.500M11 15h.01M16 15h.01"),
  contactless: L("M4 3h9v18H4zM8 18h1M16 8q2 4 0 8M19 6q3 6 0 12"),
  pin: L("M8 9V6a4 4 0 0 1 8 0v3M4 10h16v11H4zM8 15.500h.01M12 15.500h.01M16 15.500h.01"),
  oppose: L("M3 4h13v16H3zM3 8h13M14 12l7 7M21 12l-7 7"),
  building: F("M4 21V9h4V3h8v6h4v12h-6v-3h-4v3z") + W("M7 12h1M7 15h1M11.500 7h1M11.500 11h1M11.500 14h1M16 12h1M16 15h1"),
  safe: F("M12 2l9 3v6c0 6-4 9-9 11-5-2-9-5-9-11V5z") + W("M7.500 12l3 3 6-6"),
  place: F("M12 2a6 6 0 0 0-6 6c0 4 6 14 6 14s6-10 6-14a6 6 0 0 0-6-6z") + W("M12 7.500v.01"),
  group: F("M7 5a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM17 5a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM3 11h8v6H9v4H5v-4H3zM13 11h8v6h-2v4h-4v-4h-2z"),
  faceid: L("M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M8 8.500v2M16 8.500v2M12 8.500v4.500h-1M8.500 16q3.500 2.800 7 0"),
  person: F("M12 3a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM3 21c0-4 4-7 9-7s9 3 9 7z"),
  cheque: L("M2 6h20v12H2zM5 10h9M5 14h5M15 14h4"),
  people: F("M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM5 8a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM19 8a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM7 20c0-9 10-9 10 0zM1 20c0-4 2-6 6-5l-2 5zM23 20c0-4-2-6-6-5l2 5z"),
  money: L("M8 8c-6 5-5 13 4 13s10-8 4-13zM8 8L6 3h12l-2 5M12 11v7M14 12.500h-3a1.500 1.500 0 0 0 0 3h2a1.500 1.500 0 0 1 0 3h-3"),
  network: L("M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v6M12 15v6M3 12h6M15 12h6M6 6l4 4M14 14l4 4M18 6l-4 4M10 14l-4 4"),
  chart: L("M3 3v18h18M7 18v-5M11 18V9M15 18v-7M19 18V6M6 9l5-4 4 2 5-4"),
  briefcase: F("M9 3h6v4h7v14H2V7h7zM11 5v2h2V5z") + W("M12 12.500v.01"),
  globe: L("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c-5 5-5 13 0 18 5-5 5-13 0-18"),
  gear: L("M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM10 2h4l.5 3 2.500 1.500 3-1 2 3.500-2.500 2v2l2.500 2-2 3.500-3-1-2.500 1.500-.5 3h-4l-.5-3L7 17.500l-3 1-2-3.500 2.500-2v-2L2 9l2-3.500 3 1L9.500 5z"),
  help: L("M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-1 .5-1 1.200-1 2.200M12 17h.01"),
  doc: L("M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"),
  mail: L("M3 5h18v14H3zM3 6l9 7 9-7"),
  grid: F("M3 3h5v5H3zM10 3h4v5h-4zM16 3h5v5h-5zM3 10h5v4H3zM10 10h4v4h-4zM16 10h5v4h-5zM3 16h5v5H3zM10 16h4v5h-4zM16 16h5v5h-5z"),
  play: F("M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z") + '<path class="hole" d="M10 8l6 4-6 4z"/>',
  call: F("M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2C10 21 3 14 3 5a2 2 0 0 1 2-2z"),
});
const svg = (n) => `<svg class="ic" viewBox="0 0 24 24">${!I[n] ? L(I.dot) : I[n].startsWith("<") ? I[n] : L(I[n])}</svg>`;
// menu icon chosen from the words in each line
const MENU_ICONS = [[/language/i, "globe"], [/exchange rate/i, "transfer"], [/apps/i, "grid"], [/demonstration/i, "play"], [/find us/i, "place"], [/contact us/i, "call"],
  [/account|comptes/i, "cheque"], [/circle/i, "people"], [/cards/i, "cards"], [/loan/i, "money"], [/debit/i, "network"], [/securities/i, "chart"], [/assurance/i, "briefcase"],
  [/check|exchange/i, "cheque"], [/touristic/i, "globe"], [/commerce/i, "cart"], [/settings/i, "gear"], [/sos/i, "help"], [/pin/i, "pin"], [/branch/i, "transfer"],
  [/currency/i, "money"], [/documents|guides/i, "doc"], [/advisor/i, "person"], [/feedback/i, "mail"]];
const menuIcon = (name) => (MENU_ICONS.find(([re]) => re.test(name)) || [0, "dot"])[1];
const $ = (s) => document.querySelector(s);
const view = $("#view"), layer = $("#layer");
const t = (k) => T[state.lang][k];
const sw = (on, act, key = "") => `<button class="switch ${on ? "on" : ""}" data-act="${act}" data-key="${key}" aria-label="switch"></button>`;
const bar = (right) => `<div class="top"><button data-act="drawer">${svg("menu")}</button><b>DEMO BANK</b><span class="push"></span>${right}</div>`;

const screens = {
  login: () => `<div class="login">${bar(svg("shield"))}<h1>${t("welcome")}</h1>
    <div class="glass"><h2>${t("auth")}</h2><div class="field">${svg("person")}<div>${USER}<br>******0</div></div>
      <div class="field">${svg("lock")}<span>No password needed</span></div></div>
    <div class="row-login"><button class="primary" data-act="login">${t("login")}</button><button class="face" data-act="faceid">${svg("faceid")}</button></div>
    <h2>${t("services")}</h2><div class="services">${[["building", "Portail Immobilier"], ["safe", "Assurances"], ["place", "Agences"], ["group", "Partenaires"]].map(([i, n]) => `<button data-act="soon">${svg(i)}${n}</button>`).join("")}</div></div>`,

  home: () => `${bar(`<button data-act="logout">${svg("power")}</button>`)}<div class="scroll"><div class="hello">${t("hello")} ${USER} !</div>
    <div class="panel">Demo account<br>Balance<strong>${state.show ? BALANCE : "****"}</strong><button data-act="eye">${svg("eye")}</button></div>
    <div class="grid">${[["cards", "My Cards", "cards"], ["estate", "Mon espace immobilier"], ["refill", "Perform a Refill"], ["bills", "Pay your bills"], ["transfer", "Currency converter", "rates"], ["car", 'Pay the "Vignette"']].map(([i, n, to]) =>
      `<button data-act="${to ? "go" : "soon"}" data-to="${to}">${svg(i)}${n}</button>`).join("")}</div>
    <button class="outline" data-act="soon">DISCOVER OUR BANKING PRODUCTS</button></div>`,

  cards: () => {
    const row = (key, icon, label, a, b) => `<button class="box item" data-act="expand" data-key="${key}">${svg(icon)}<span class="grow">${label}</span>${state.open === key ? "⌄" : "›"}</button>${state.open === key
      ? `<div class="sub"><div class="box"><span class="grow">In Morocco</span>${sw(state.sw[a], "sw", a)}</div><div class="box"><span class="grow">International</span>${sw(state.sw[b], "sw", b)}</div></div>` : ""}`;
    const services = `<button class="outline" data-act="soon">Card benefits ›</button>${row("w", "atm", "Withdrawal", "w1", "w2")}${row("p", "pos", "Payment by card", "p1", "p2")}${row("o", "cart", "Online payment", "o1", "o2")}
      <div class="box item">${svg("contactless")}<span class="grow">Contactless payment</span>${sw(state.sw.contactless, "sw", "contactless")}</div>
      <button class="box item" data-act="soon">${svg("pin")}<span class="grow">Resend my bank card code</span></button>
      <button class="box item danger" data-act="soon">${svg("oppose")}<span class="grow">OPPOSE MY CARD</span></button>`;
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
    layer.innerHTML = `<div class="shade"><div class="faceid">${svg("faceid")}Face ID</div></div>`;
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
      `<button data-act="${to ? "go" : "soon"}" data-to="${to}">${svg(menuIcon(n))}${n}</button>`).join("")}`).join("")}</div>`;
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
