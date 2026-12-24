const request = (path, options = {}) => fetch(path, { ...options, credentials: "same-origin", headers: { ...(options.headers || {}) } });
let me;
let reportState={};
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[m]));
async function logout() {
  localStorage.removeItem("stockpilotToken");
  try { await fetch("/api/logout", { method: "POST", credentials: "same-origin" }); } catch {}
  location.href = "index.html";
}
function format(amount) {
  return `${Number(amount || 0).toLocaleString("az-AZ", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₼`;
}
function localClock(ms) {return new Date(ms+4*3600000);}
function sameDay(a,b){return a.toISOString().slice(0,10)===b.toISOString().slice(0,10);}
function startOfWeek(d){const t=new Date(d);t.setUTCHours(0,0,0,0);t.setUTCDate(t.getUTCDate()-(t.getUTCDay()+6)%7);return t;}
function paintUser() {
  const full = esc(`${me.firstName || ""} ${me.lastName || ""}`.trim());
  const avatar = me.photo
    ? `<img class="avatar" src="${me.photo}">`
    : `<b class="avatar">${esc((me.firstName || "U")[0])}</b>`;
  document
    .querySelectorAll("#user")
    .forEach(
      (item) =>
        (item.innerHTML = `${avatar}<span><b>${full}</b><br><small>@${esc(me.username)}</small></span>`),
    );
}
function soldValue(item) {
  if (item.customerSale || Number.isFinite(item.sales)) return Number(item.sales) || 0;
  return (+item.sale || 0) * (+item.qty || 0);
}
function profitValue(item) {
  if (item.customerSale || Number.isFinite(item.purchase))
    return (Number(item.sales) || 0) - (Number(item.purchase) || 0);
  return soldValue(item) - StockDomain.unitCost(item,reportState) * (+item.qty || 0);
}
function drawStats(state) {
  reportState=state;
  const now = localClock(Date.now()),
    weekStart = startOfWeek(now),
    items = (state.orders || [])
      .flatMap((order) => (order.items || []).flatMap((item) => {
        const acquired = Math.max(0, Number(item.acquiredQty ?? item.qty) || 0);
        const soldQty = Math.min(acquired, Math.max(0, Number.isFinite(Number(item.soldQty)) ? Number(item.soldQty) : item.sold ? acquired : 0));
        const events = Array.isArray(item.saleEvents) ? item.saleEvents : item.soldAt && soldQty ? [{ qty: soldQty, soldAt: item.soldAt }] : [];
        return events.map((event) => ({ ...item, acquiredQty:acquired, ...event, qty: Number(event.qty) || 0, soldAt: event.soldAt, sold: true }));
      }))
      .concat(
        (state.customerSales || []).map((sale) => ({
          ...sale,
          customerSale: true,
          sold: true,
          name: sale.name || "Müştəri sifarişi",
          qty: sale.quantity,
        })),
      );
  const inPeriod = (test) =>
    items.filter((item) => item.soldAt && Number.isFinite(Date.parse(item.soldAt)) && test(localClock(Date.parse(item.soldAt))));
  const today = inPeriod((date) => sameDay(date, now)),
    week = inPeriod((date) => date >= weekStart && date <= now),
    month = inPeriod(
      (date) =>
        date.getUTCMonth() === now.getUTCMonth() &&
        date.getUTCFullYear() === now.getUTCFullYear(),
    ),
    year = inPeriod((date) => date.getUTCFullYear() === now.getUTCFullYear());
  const sum = (list, getter = soldValue) =>
    list.reduce((total, item) => total + getter(item), 0);
  const stats = document.getElementById("stats");
  if (stats)
    stats.innerHTML = `<div class="card"><span>Bu gün satış</span><b>${format(sum(today))}</b></div><div class="card"><span>Bu həftə satış</span><b>${format(sum(week))}</b></div><div class="card"><span>Bu ay xalis qazanc</span><b>${format(sum(month, profitValue))}</b></div><div class="card"><span>Bu il satılan məhsul</span><b>${year.reduce((n, item) => n + (+item.qty || 0), 0)}</b></div>`;
  const names = ["B.e", "Ç.a", "Ç.", "C.a", "C.", "Ş.", "B."];
  const bars = names.map((day, index) => ({
    day,
    value: sum(week.filter(item=>(localClock(Date.parse(item.soldAt)).getUTCDay()+6)%7===index)),
  }));
  const largest = Math.max(1, ...bars.map((bar) => bar.value));
  const chart = document.getElementById("chart");
  if (chart)
    chart.innerHTML = bars
      .map(
        (bar) =>
          `<div class="bar" style="height:${Math.max(8, Math.round((bar.value / largest) * 100))}%"><small>${bar.day}</small></div>`,
      )
      .join("");
  const detail = document.getElementById("detail");
  if (detail)
    detail.innerHTML = `<p class="notice">Bu profilə aid ümumi nəticə: <b>${format(sum(items))}</b> satış, <b>${format(sum(items, profitValue))}</b> qazanc.</p>`;
  const grouped = items.reduce((result, item) => {
    const key = item.name || "Adsız məhsul";
    result[key] = (result[key] || 0) + profitValue(item);
    return result;
  }, {});
  const top = Object.entries(grouped)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const topProducts = document.getElementById("topProducts");
  if (topProducts)
    topProducts.innerHTML = `<h2>Ən çox qazandıran 3 məhsul</h2>${top.length ? `<ol>${top.map(([name, profit]) => `<li><span>${esc(name)}</span><b>${format(profit)}</b></li>`).join("")}</ol>` : '<p class="notice">Satılmış məhsul olduqda burada görünəcək.</p>'}`;
}
async function boot() {
  let state;
  try {
    const user = await request("/api/me");
    if(user.status===401){location.href="index.html";return;}
    if(!user.ok)throw new Error("Profil yüklənmədi.");
    me = (await user.json()).user;
    const saved = await request("/api/state");
    if(!saved.ok)throw new Error("Hesabat yüklənmədi. Səhifəni yeniləyin.");
    state=(await saved.json()).state;
  } catch(error) {
    document.getElementById("stats").textContent=error.message;return;
  }
  paintUser();
  document
    .querySelectorAll("#logout")
    .forEach((item) => (item.onclick = logout));
  drawStats(state);
}
boot();
