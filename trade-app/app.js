const account = { balance: 3000, equity: 3000, margin: 3000 };

// 3000 -> "3 000.00"
const format = (n) => n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

for (const [id, value] of Object.entries(account)) {
  document.getElementById(id).textContent = format(value);
}

const tabs = document.querySelectorAll(".tabs button");
const trade = document.getElementById("screen-trade");
const other = document.getElementById("screen-other");
const title = document.getElementById("title");

tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    tabs.forEach((t) => t.classList.toggle("active", t === tab));
    const isTrade = tab.dataset.tab === "Trade";
    trade.hidden = !isTrade;
    other.hidden = isTrade;
    other.textContent = tab.dataset.tab;
    title.textContent = isTrade ? "EUR" : tab.dataset.tab;
  });
});
