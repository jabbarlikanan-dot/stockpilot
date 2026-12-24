/* Sifarişlər, karqo tarifləri, filter və Excel ixracı */
const defaults = {
  america: {
    name: "Amerika",
    currency: "$",
    rate: 1.7,
    tariffs: [3.49, 5.49, 7.49, 9.77],
  },
  turkey: {
    name: "Türkiyə",
    currency: "$",
    rate: 1.7,
    tariffs: [1.49, 2.49, 3.49, 4.29],
  },
  spain: {
    name: "İspaniya",
    currency: "€",
    rate: 1.96,
    tariffs: [1.75, 3.7, 5.6, 7.9],
  },
};
let state = window.__stockState || {
  active: null,
  orders: [],
  countries: defaults,
};
state.countries = { ...defaults, ...(state.countries || {}) };
const notify = (message, type = "info") => window.StockPilotUI?.toast(String(message || ""), type, type === "error" ? 4200 : 2800);
state.ui = {
  search: "",
  status: "all",
  orderSort: "newest",
  showArchived: false,
  lastSavedAt: null,
  orderDetailsOpen: false,
  filtersOpen: false,
  productFormOpen: false,
  panel: "personal",
  customerView: "all",
  customerLayout: "board",
  ...(state.ui || {}),
};
let pendingImage = "",
  editing = null,
  lastDeleted = null;
let xlsxLoader;
async function loadXlsx() {
  if (window.XLSX) return window.XLSX;
  if (!xlsxLoader) {
    xlsxLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.sheetjs.com/xlsx-0.20.2/package/dist/xlsx.full.min.js";
      script.async = true;
      script.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error("Excel modulu yüklənmədi."));
      script.onerror = () => {xlsxLoader=null;script.remove();reject(new Error("Excel modulu yüklənmədi."));};
      document.head.appendChild(script);
    });
  }
  return xlsxLoader;
}
const isCustomerPage =
  location.pathname.endsWith("customer-orders.html") ||
  location.pathname.endsWith("customer-orders");
state.customerOrders = window.__customerOrders || [];
const $ = (id) => document.getElementById(id);
const money = (n) =>
  (Number(n) || 0).toLocaleString("az-AZ", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const esc = (s) =>
  String(s || "").replace(
    /[&<>"']/g,
    (m) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;",
      })[m],
  );
const safeImg = (value) => { const src=String(value||'').trim(); return /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src) || /^\/api\/images\/[A-Za-z0-9_./%-]+$/.test(src) && !src.includes('..') ? src : ''; };
let saveTimer = null;
const save = (now=false) => {
  window.StockState.markDirty(state);
  clearTimeout(saveTimer);
  const persist=async()=>{saveTimer=null;const ok=await window.persistStockState(state);if(ok)state.ui.lastSavedAt=new Date().toISOString();return ok;};
  if(now)return persist();
  saveTimer=setTimeout(persist,280);
};
window.flushStock=async()=>{if(saveTimer){clearTimeout(saveTimer);saveTimer=null;await save(true);}await window.StockState.flush();};
const active = () => state.orders.find((o) => o.id === state.active);
const country = (k) => state.countries[k] || state.countries.america;
const dateTime = (v) =>
  v
    ? new Intl.DateTimeFormat("az-AZ", {
        timeZone:"Asia/Baku",dateStyle: "short",
        timeStyle: "short",
        hour12: false,
      }).format(new Date(/^\d{4}-\d\d-\d\d /.test(v)?v.replace(" ","T")+"Z":v))
    : "—";
const customerStatus = {
  new: "Yeni",
  confirmed: "Təsdiqləndi",
  preparing: "Hazırlanır",
  courier: "Kuryerdə",
  delivered: "Tamamlandı",
  cancelled: "Ləğv edildi",
};
const terminalCustomerStatus = new Set(["delivered", "cancelled"]);
const nextCustomerStatus = {
  new: "confirmed",
  confirmed: "preparing",
  preparing: "courier",
  courier: "delivered",
};
const phoneForWhatsApp = (value) => {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("994")) return digits;
  if (digits.startsWith("0")) return `994${digits.slice(1)}`;
  return digits.length <= 9 ? `994${digits}` : digits;
};
const whatsappLink = (order) => {
  const phone = phoneForWhatsApp(order.customer?.phone);
  const message = `Salam, ${order.customer?.name || ""}! Sifarişinizin statusu: ${customerStatus[order.status] || "Yeni"}. Sifariş: ${(order.cart || []).map((item) => `${item.name} × ${item.quantity}`).join(", ")}.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
};
function customerOrderCard(order, compact = false) {
  const statusOptions = Object.entries(customerStatus)
    .map(([key, label]) => `<option value="${key}" ${order.status === key ? "selected" : ""}>${label}</option>`)
    .join("");
  const selectedFromNotification = location.hash === `#order-${order.id}`;
  const nextStatus = nextCustomerStatus[order.status];
  const nextButton = nextStatus
    ? `<button class="customer-quick-next" data-customer-next="${order.id}" data-next-status="${nextStatus}">${customerStatus[nextStatus]} →</button>`
    : "";
  return `<article id="order-${esc(order.id)}" class="customer-card status-${esc(order.status)} ${terminalCustomerStatus.has(order.status) ? "done" : ""} ${selectedFromNotification ? "highlight" : ""}">
    <div class="customer-card-main"><span class="customer-card-status">${esc(customerStatus[order.status] || "Yeni")}</span><b>${esc(order.customer?.name)}</b><span>${esc(order.customer?.phone)} · ${money(order.total)} ₼</span>
    <small>${(order.cart || []).map((item) => `${esc(item.name)} × ${item.quantity}`).join(", ")}${order.customer?.note ? ` — ${esc(order.customer.note)}` : ""}</small>
    <small>${dateTime(order.createdAt)}${order.customer?.delivery ? ` · ${esc(order.customer.delivery === "metro" ? "Metro təhvil" : "Ünvana çatdırılma")}` : ""}${order.customer?.preferredAt ? ` · İstədiyi vaxt: ${dateTime(order.customer.preferredAt)}` : ""}</small></div>
    <div class="customer-actions">${nextButton}<select data-customer-status="${order.id}" ${order.status === "delivered" ? "disabled" : ""}>${statusOptions}</select>
    <button class="edit" data-customer-edit="${order.id}">Detallar</button><a class="whatsapp" data-customer-whatsapp="${order.id}" href="${whatsappLink(order)}" target="_blank" rel="noopener">WhatsApp</a><button class="remove" data-customer-delete="${order.id}">Sil</button></div>
  </article>`;
}
function calc(i) { return StockDomain.costing(i,state); }
function netLabel(n) {
  return `<strong class="net-amount ${n<0?'negative':''}">${money(n)} ₼</strong>`;
}
const listings={active:'Satışda',preorder:'Ön sifarişlə',unavailable:'Stokda yoxdur',hidden:'Satışdan çıxarılıb',draft:'Qaralama'};
function editorQuote(e) {
  const qty=+$('qty').value||0;
  const acquiredQtyNew=e?Math.max(soldQty(e)+qty,acquiredQty(e)+qty-remainingQty(e)):qty;
  const item={qty,acquiredQty:acquiredQtyNew,price:+$('price').value,sale:+$('sale').value,
    country:$('productCountry').value,unitWeightG:+$('weight').value,extraAzn:+$('extraAzn').value};
  const x=calc(item);
  $('netPreview').innerHTML=`<span>Partiya · ${x.q} ədəd · ${x.weight.toLocaleString('az-AZ')} q</span>
    <span>Karqo <b>${money(x.ship*x.c.rate)} ₼</b></span>
    <span>Maya / ədəd <b>${money(x.unit)} ₼</b></span>
    <span>Xalis qazanc / ədəd ${item.sale>0?netLabel(x.unitProfit):'—'}</span>
    <span>Partiya üzrə gözlənilən ${item.sale>0?netLabel(x.profit):'—'}</span>
    ${item.sale>0?'':'<small>Qiymət yazılana qədər mağazada görünməyəcək.</small>'}`;
  return item;
}
// acquiredQty is the original stock. qty is always the currently remaining stock.
// These helpers also preserve compatibility with older all-or-nothing sold records.
function acquiredQty(i) {
  return Math.max(0, Number(i.acquiredQty ?? i.qty) || 0);
}
function soldQty(i) {
  const acquired = acquiredQty(i);
  const stored = Number(i.soldQty);
  return Math.min(acquired, Math.max(0, Number.isFinite(stored) ? stored : i.sold ? acquired : 0));
}
function remainingQty(i) {
  const acquired = acquiredQty(i);
  const left = Number(i.qty);
  return Math.min(acquired - soldQty(i), Math.max(0, Number.isFinite(left) ? left : acquired - soldQty(i)));
}
function soldEvents(i) {
  if (Array.isArray(i.saleEvents)) return i.saleEvents;
  return i.soldAt && soldQty(i) ? [{ qty: soldQty(i), soldAt: i.soldAt }] : [];
}
function soldSummary(i, qty = soldQty(i)) {
  const count=Math.min(acquiredQty(i),Math.max(0,Number(qty)||0));
  let left=count,sales=0,purchase=0;
  for(const event of soldEvents(i)) {const n=Math.min(left,Number(event.qty)||0);if(n<=0)continue;const ratio=n/Number(event.qty);sales+=Number.isFinite(event.sales)?event.sales*ratio:(Number(i.sale)||0)*n;purchase+=Number.isFinite(event.purchase)?event.purchase*ratio:StockDomain.unitCost(i,state)*n;left-=n;}
  if(left>0){sales+=(Number(i.sale)||0)*left;purchase+=StockDomain.unitCost(i,state)*left;}
  return {sales,purchase,profit:sales-purchase,pct:sales?(sales-purchase)/sales:0};
}
function addSale(i, qty) {
  const count = Math.min(remainingQty(i), Math.max(0, Number(qty) || 0));
  if (!count) return false;
  const now = new Date().toISOString();
  const previousEvents=soldEvents(i);
  const unitCost=StockDomain.unitCost(i,state);
  i.acquiredQty = acquiredQty(i);
  i.qty = remainingQty(i) - count;
  i.soldQty = soldQty(i) + count;
  i.saleEvents = [...previousEvents, { qty: count, soldAt: now, sales:StockDomain.round(count*(Number(i.sale)||0)), purchase:StockDomain.round(count*unitCost) }];
  i.sold = i.qty === 0;
  i.soldAt = i.sold ? now : null;
  return true;
}
function undoLastSale(i) {
  const events = [...soldEvents(i)];
  const last = events.pop();
  if (!last) return false;
  const count = Math.min(soldQty(i), Math.max(0, Number(last.qty) || 0));
  i.qty = Math.min(acquiredQty(i), remainingQty(i) + count);
  i.soldQty = Math.max(0, soldQty(i) - count);
  i.saleEvents = events;
  i.sold = i.qty === 0;
  i.soldAt = i.sold ? events.at(-1)?.soldAt || null : null;
  return true;
}
function totals(o) {
  const total = (o.items || []).reduce(
    (a, i) => {
      const x = calc(i);
      a.purchase += x.purchase;
      a.items += acquiredQty(i);
      const sold = soldSummary(i);
      a.sales += sold.sales;
      a.profit += sold.profit;
      a.sold += soldQty(i);
      return a;
    },
    { purchase: 0, sales: 0, profit: 0, items: 0, sold: 0 },
  );
  (state.customerSales || [])
    .filter((sale) => sale.orderId === o.id)
    .forEach((sale) => {
      total.sales += Number(sale.sales) || 0;
      total.profit += (Number(sale.sales) || 0) - (Number(sale.purchase) || 0);
      total.sold += Number(sale.quantity) || 0;
    });
  return total;
}
function allTotals() {
  return state.orders.reduce(
    (a, o) => {
      const t = totals(o);
      Object.keys(a).forEach((k) => (a[k] += t[k]));
      return a;
    },
    { purchase: 0, sales: 0, profit: 0, items: 0, sold: 0 },
  );
}
async function refreshCustomerOrders() {
  await window.flushStock();
  if(window.StockState.isDirty())throw new Error("Saxlanmamış dəyişikliklər var.");
  const response = await fetch("/api/customer-orders", {
    credentials: "same-origin",
  });
  if (!response.ok) throw new Error("Sifarişlər yenilənmədi.");
  state.customerOrders = (await response.json()).orders || [];
  const stateResponse = await fetch("/api/state", {
    credentials: "same-origin",
  });
  if (stateResponse.ok) {
    const snapshot=await stateResponse.json();
    window.StockState.loaded(snapshot.version);
    const fresh = snapshot.state || {};
    state.orders = Array.isArray(fresh.orders) ? fresh.orders : state.orders;
    state.customerSales = Array.isArray(fresh.customerSales) ? fresh.customerSales : state.customerSales;
    state.countries = { ...state.countries, ...(fresh.countries || {}) };
  } else throw new Error("Stok yenilənmədi.");
}
function customerHistory() {
  const history = [...state.customerOrders].sort(
    (a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt),
  );
  showModal(
    "Bütün müştəri sifarişləri",
    `<p class="hint">Burada bütün statuslardakı sifarişlər göstərilir.</p><div class="customer-history">${history.length ? history.map((order) => customerOrderCard(order)).join("") : "<p class=\"hint\">Hələ müştəri sifarişi yoxdur.</p>"}</div>`,
  );
  bindCustomerOrderActions();
}
function editCustomerOrder(id) {
  const order = state.customerOrders.find((item) => item.id === id);
  if (!order) return;
  const customer = order.customer || {};
  showModal(
    "Müştəri sifarişini redaktə et",
    `<div class="grid"><div class="field"><label>Ad soyad</label><input id="customerName" value="${esc(customer.name)}"></div><div class="field"><label>Telefon</label><input id="customerPhone" value="${esc(customer.phone)}"></div><div class="field wide"><label>Qeyd</label><input id="customerNote" value="${esc(customer.note || "")}"></div><div class="field"><label>Çatdırılma</label><select id="customerDelivery"><option value="metro" ${customer.delivery === "metro" ? "selected" : ""}>Metro təhvil</option><option value="address" ${customer.delivery === "address" ? "selected" : ""}>Ünvana çatdırılma</option></select></div><div class="field"><label>İstədiyi tarix/saat</label><input id="customerPreferredAt" type="datetime-local" value="${esc(customer.preferredAt || "")}"></div><div class="field"><label>Metro / rayon</label><input id="customerMetro" value="${esc(customer.metro || "")}"></div><div class="field wide"><label>Ünvan</label><input id="customerAddress" readonly title="Ünvan dəyişərsə yeni sifariş yaradın" value="${esc(customer.address || "")}"></div><div class="field wide"><label>Ödəniş</label><select id="customerPayment"><option value="cash" ${customer.payment === "cash" ? "selected" : ""}>Nağd ödəniş</option><option value="card" ${customer.payment === "card" ? "selected" : ""}>Kartla ödəniş</option></select></div></div><button id="saveCustomerEdit" class="primary" style="margin-top:14px">Dəyişiklikləri yadda saxla</button>`,
  );
  $("saveCustomerEdit").onclick = async () => {
    await window.flushStock();if(window.StockState.isDirty())return notify("Əvvəl dəyişiklikləri saxlayın.","error");
    const response = await fetch(`/api/customer-orders/${id}`, {
      method: "PUT",
      credentials: "same-origin", headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: order.status, customer: { name: $("customerName").value, phone: $("customerPhone").value, note: $("customerNote").value, delivery: $("customerDelivery").value, preferredAt: $("customerPreferredAt").value, metro: $("customerMetro").value, address: $("customerAddress").value, payment: $("customerPayment").value } }),
    });
    if (!response.ok) return notify((await response.json()).error||"Dəyişiklik yadda saxlanmadı.");
    await refreshCustomerOrders();
    hideModal();
    render();
  };
  guardCustomerActions();
}
function guardCustomerActions(){
  document.querySelectorAll('[data-customer-status],[data-customer-next],[data-customer-delete],#saveCustomerEdit').forEach(el=>{
    const key=el.tagName==='SELECT'?'onchange':'onclick',fn=el[key];if(!fn||fn.guarded)return;
    const guarded=async event=>{el.disabled=true;try{await fn(event);}catch(error){notify(error.message||'Əməliyyat alınmadı. Yenidən cəhd edin.','error');}finally{el.disabled=false;}};guarded.guarded=true;el[key]=guarded;
  });
}
function bindCustomerOrderActions() {
  document.querySelectorAll("[data-customer-status]").forEach((select) => (select.onchange = async () => {
    await window.flushStock();if(window.StockState.isDirty())return notify("Əvvəl dəyişiklikləri saxlayın.","error");
    const response = await fetch(`/api/customer-orders/${select.dataset.customerStatus}`, { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: select.value }) });
    if (!response.ok) {render();return notify((await response.json()).error||"Status yadda saxlanmadı.","error");}
    const result = await response.json().catch(() => ({}));
    if (result.whatsappUrl && confirm("Müştəriyə WhatsApp status mesajı açılsın?")) window.open(result.whatsappUrl, "_blank", "noopener");
    await refreshCustomerOrders();
    hideModal();
    render();
  }));
  document.querySelectorAll("[data-customer-next]").forEach((button) => (button.onclick = async () => {
    const id = button.dataset.customerNext;
    const status = button.dataset.nextStatus;
    await window.flushStock();if(window.StockState.isDirty())return notify("Əvvəl dəyişiklikləri saxlayın.","error");
    const response = await fetch(`/api/customer-orders/${id}`, { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ status }) });
    if (!response.ok) return notify((await response.json()).error||"Status yadda saxlanmadı.", "error");
    await refreshCustomerOrders();
    render();
  }));
  document.querySelectorAll("[data-customer-edit]").forEach((button) => (button.onclick = () => editCustomerOrder(button.dataset.customerEdit)));
  document.querySelectorAll("[data-customer-delete]").forEach((button) => (button.onclick = async () => {
    if (!confirm("Müştəri sifarişi silinsin?")) return;
    await window.flushStock();if(window.StockState.isDirty())return notify("Əvvəl dəyişiklikləri saxlayın.","error");
    const response = await fetch(`/api/customer-orders/${button.dataset.customerDelete}`, { method: "DELETE", credentials: "same-origin" });
    if (!response.ok) return notify("Sifariş silinmədi.");
    await refreshCustomerOrders();
    hideModal();
    render();
  }));
  guardCustomerActions();
}
function newOrder() {
  editing=null;pendingImage="";
  const o = {
    id: crypto.randomUUID(),
    name: `Sifariş ${state.orders.length + 1}`,
    budget: 0,
    note: "",
    archived: false,
    createdAt: new Date().toISOString(),
    items: [],
  };
  state.orders.push(o);
  state.active = o.id;
  save();
  render();
}
function duplicateOrder() {
  editing=null;pendingImage="";
  const source = active();
  if (!source) return newOrder();
  const copy = {
    ...JSON.parse(JSON.stringify(source)),
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${source.name || "Sifariş"} — kopya`,
    createdAt: new Date().toISOString(),
    archived: false,
    // Yeni cədvəl satış tarixçəsini yox, yalnız məhsulları kopyalayır.
    items: (source.items || []).map((item) => {
      const result = { ...item, id:crypto.randomUUID() };
      const count = acquiredQty(item);
      result.qty = count;
      result.acquiredQty = count;
      result.sold = false;
      result.soldQty = 0;
      result.saleEvents = [];
      delete result.soldAt;
      return result;
    }),
  };
  state.orders.push(copy);
  state.active = copy.id;
  save();
  render();
}
function sortedOrders() {
  return state.orders
    .filter((o) => Boolean(o.archived) === Boolean(state.ui.showArchived))
    .sort((a, b) =>
    state.ui.orderSort === "oldest"
      ? new Date(a.createdAt) - new Date(b.createdAt)
      : new Date(b.createdAt) - new Date(a.createdAt),
  );
}
function compactImage(file) {
  return new Promise((ok, no) => {
    if (!file || file.size > 8 * 1024 * 1024) return no(new Error("Şəkil maksimum 8MB ola bilər."));
    if (!["image/jpeg","image/png","image/webp"].includes(String(file.type || "").toLowerCase())) return no(new Error("Yalnız JPG, PNG və WEBP şəkilləri qəbul olunur."));
    const r = new FileReader();
    r.onload = () => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement("canvas"),
          z = Math.min(1, 180 / Math.max(im.width, im.height));
        c.width = im.width * z;
        c.height = im.height * z;
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        ok(c.toDataURL("image/webp",0.84));
      };
      im.onerror=()=>no(new Error("Şəkil oxunmadı."));
      im.src = r.result;
    };
    r.onerror = no;
    r.readAsDataURL(file);
  });
}
function tabs() {
  const list=sortedOrders();
  $('tabs').innerHTML=`<label class="order-switch"><span>Alış siyahısı</span><select id="orderPicker" aria-label="Alış siyahısını seç">${list.map(o=>`<option value="${esc(o.id)}" ${o.id===state.active?'selected':''}>${esc(o.name)} · ${(o.items||[]).length} məhsul</option>`).join('')}</select></label><span class="order-switch-count">${list.length} ${state.ui.showArchived?'arxiv':'aktiv'} siyahı</span>`;
  $('orderPicker').onchange=event=>{editing=null;pendingImage='';state.ui.productFormOpen=false;state.active=event.target.value;render();};
}
function productDetail(item) {
  const x = calc(item), sold = StockDomain.realized(item,state), left = remainingQty(item);
  showModal(
    item.name,
    `<div class="detail-card">${safeImg(item.img) ? `<img class="thumb" src="${esc(safeImg(item.img))}">` : '<div class="noimg">Şəkil<br>yoxdur</div>'}<div><p class="category">${esc(item.category || "Digər")} · ${x.c.name}</p><div class="detail-grid"><div>Stokda qalan<b>${left} ədəd</b></div><div>Satılan<b>${sold.qty} ədəd</b></div><div>Çəki / ədəd<b>${StockDomain.unitWeight(item).toLocaleString("az-AZ")} q</b></div><div>Partiyanın çəkisi<b>${x.weight} q</b></div><div>Maya / ədəd<b>${money(x.unit)} ₼</b></div><div>Əlavə xərc / ədəd<b>${money(x.extra)} ₼</b></div><div>Xalis qazanc / ədəd<b>${item.sale?netLabel(x.unitProfit):"—"}</b></div><div>Gözlənilən qazanc<b>${item.sale?netLabel(x.profit):"—"}</b></div><div>Ümumi alış<b>${money(x.purchase)} ₼</b></div><div>Faktiki xalis qazanc${netLabel(sold.profit)}</div><div>Karqo<b>${money(x.ship * x.c.rate)} ₼</b></div></div></div></div>`,
  );
}
function countryOptions(selected) {
  return Object.entries(state.countries)
    .map(
      ([k, c]) =>
        `<option value="${k}" ${k === selected ? "selected" : ""}>${c.name}</option>`,
    )
    .join("");
}

function classicStats(o,t){
 const stock=o.items.reduce((n,i)=>n+remainingQty(i),0)
 const projected=o.items.reduce((n,i)=>n+(Number(i.sale)>0?(i.sale-calc(i).unit)*remainingQty(i):0),0)
 return `<section class="classic-stats" aria-label="Siyahının nəticələri">${[
  ['Faktiki xalis qazanc',money(t.profit)+' ₼'],['Satış dövriyyəsi',money(t.sales)+' ₼'],['Qalan stok',stock+' ədəd'],['Gözlənilən qazanc',money(projected)+' ₼']
 ].map(([k,v])=>`<article><span>${k}</span><strong>${v}</strong></article>`).join('')}</section>`
}
function productCard({item:i,index:n}){
 const left=remainingQty(i),x=calc(i),src=safeImg(i.img||i.image),low=left<=Number(i.minStock??3),priced=Number(i.sale)>0
 const image=src?`<img loading="lazy" alt="${esc(i.name)}" src="${esc(src)}">`:`<svg class="missing-photo" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 18 32 6l24 12v28L32 58 8 46zm0 0 24 12 24-12M32 30v28M20 12l24 12v10"/></svg>`
 return `<article class="classic-item"><div class="ci-photo">
 <button class="ci-open" data-detail="${n}" aria-label="${esc(i.name)} · detallar">${image}</button>
 <span class="ci-status ${low?'ci-low':''}">${left?(low?'Az qalıb':'Stokda'):'Bitib'} · ${left}</span>
 <button class="ci-star" data-fav="${n}" aria-pressed="${!!i.favorite}" aria-label="Favorit">${i.favorite?'★':'☆'}</button></div>
 <div class="ci-body"><div class="ci-meta">${StockDomain.unitWeight(i).toLocaleString('az-AZ')} q / ədəd · ${esc(i.category||'Digər')}</div>
 <h3>${esc(i.name)}</h3>
 <div class="ci-prices"><div><small>Satış qiyməti</small><b>${priced?money(i.sale)+' ₼':'—'}</b></div><div><small>Xalis / ədəd</small>${priced?netLabel(x.unitProfit):'—'}</div></div>
 <details class="ci-more"><summary>${listings[StockDomain.listing(i)]} · ${esc(x.c.name)}</summary>
 <p>Maya / ədəd <b>${money(x.unit)} ₼</b></p><p>Partiya üzrə <b>${priced?money(x.profit)+' ₼':'—'}</b></p>
 <p>Faktiki qazanc <b>${money(StockDomain.realized(i,state).profit)} ₼</b></p>
 <div class="ci-actions"><button data-edit="${n}">Düzəlt</button>${soldQty(i)?`<button data-undo-sale="${n}">Satışı geri al</button>`:''}<button data-remove="${n}">Sil</button></div></details></div>
 <footer><button data-detail="${n}">Detallar</button>${left&&priced?`<button class="primary" data-sold="${n}">＋ Satış</button>`:`<button class="primary" data-edit="${n}">Düzəlt</button>`}</footer></article>`
}
function quickFilters(){
 const names={all:'Hamısı',low:'Az qalan',margin:'Marja ≥ 30%',favorite:'Favoritlər'}
 return `<div class="classic-filters">${Object.entries(names).map(([id,title])=>`<button data-classic-filter="${id}" aria-pressed="${(state.ui.quick||'all')===id}">${title}</button>`).join('')}</div>`
}
function quickMatch(i){
 if(state.ui.quick==='low')return remainingQty(i)<=Number(i.minStock??3)
 if(state.ui.quick==='margin')return calc(i).pct>=.3
 if(state.ui.quick==='favorite')return !!i.favorite
 return true
}
function orderProducts(rows){
 const key=state.ui.productSort
 if(key==='profit')rows.sort((a,b)=>calc(b.item).unitProfit-calc(a.item).unitProfit)
 if(key==='stock')rows.sort((a,b)=>remainingQty(a.item)-remainingQty(b.item))
 if(key==='name')rows.sort((a,b)=>a.item.name.localeCompare(b.item.name,'az'))
 return rows
}
function getHistory(){
 const rows=[]
 for(const o of state.orders)for(const item of o.items)for(const e of soldEvents(item)){
  const qty=+e.qty||0
  rows.push({name:item.name,qty,date:e.soldAt,source:'Əl satışı',sales:e.sales??qty*item.sale,cost:e.purchase??qty*calc(item).unit})
 }
 for(const s of state.customerSales||[])rows.push({name:s.name,qty:s.quantity,date:s.soldAt,source:'Mağaza',sales:s.sales,cost:s.purchase})
 return rows.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0))
}
function renderLedger(){
 const records=getHistory()
 $('content').innerHTML=`<section class="classic-view"><h1>Satış tarixçəsi</h1><div class="ci-actions"><input type="search" id="logQuery" placeholder="Məhsul axtar…" aria-label="Məhsul axtar"><select id="logType" aria-label="Mənbə"><option value="">Bütün satışlar</option><option>Mağaza</option><option>Əl satışı</option></select></div><div id="logList"></div></section>`
 function draw(){
 const q=$('logQuery').value.trim().toLocaleLowerCase('az'),source=$('logType').value
 const list=records.filter(r=>(!source||r.source===source)&&String(r.name).toLocaleLowerCase('az').includes(q))
 $('logList').innerHTML=`<p class="ci-totals">${list.length} satış qeydi · Xalis qazanc ${money(list.reduce((t,r)=>t+r.sales-r.cost,0))} ₼</p>`+list.map(r=>`<article class="ci-line"><div><b>${esc(r.name)} × ${Number(r.qty)}</b><small>${r.source} · ${dateTime(r.date)}</small></div><div>${money(r.sales)} ₼<small>Xalis ${netLabel(r.sales-r.cost)}</small></div></article>`).join('')
 }
 $('logQuery').oninput=$('logType').onchange=draw;draw()
}
function availableForSale(item) {
 let reserved=0
 for(const o of state.customerOrders||[])if(!['delivered','cancelled'].includes(o.status))
 for(const line of o.cart||[])if(String(line.id)===String(item.id)&&line.listing!=='preorder')reserved+=Number(line.quantity)||0
 return Math.max(0,remainingQty(item)-reserved)
}
function planBasket(lines){
 if(!lines.length||lines.some(({item:i,count:n})=>!i||!Number.isInteger(n)||n<1||n>availableForSale(i)||!(+i.sale>0)))return false
 for(const {item,count} of lines)addSale(item,count)
 return true
}
function renderCheckout(){
 const products=state.orders.filter(o=>!o.archived).flatMap(o=>o.items.filter(i=>+i.sale>0&&availableForSale(i)>0).map(item=>({item,order:o.name})))
 const cart=new Map()
 $('content').innerHTML=`<section class="classic-view"><h1>Kassa</h1><div class="ci-checkout"><section><input id="cashQuery" type="search" placeholder="Məhsul axtar…" aria-label="Məhsul axtar"><div id="cashItems"></div></section><section id="cashCart"></section></div></section>`
 function change(k,d){
 const count=(cart.get(k)||0)+d
 if(count>availableForSale(products[k].item))return notify('Sərbəst stok kifayət etmir.')
 if(count>0)cart.set(k,count);else cart.delete(k)
 draw()
 }
 function draw(){
 const q=$('cashQuery').value.trim().toLocaleLowerCase('az')
 $('cashItems').innerHTML=products.map(({item:i,order},k)=>!`${i.name} ${order}`.toLocaleLowerCase('az').includes(q)?'':`<button class="ci-line" data-pick="${k}"><span>${esc(i.name)}<small>${esc(order)} · ${availableForSale(i)} ədəd</small></span><span>${money(i.sale)} ₼ ＋</span></button>`).join('')||'<p>Satış üçün uyğun məhsul yoxdur.</p>'
 $('cashItems').querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>change(+b.dataset.pick,1))
 let amount=0,profit=0
 const html=[...cart].map(([k,n])=>{
 const i=products[k].item;amount+=i.sale*n;profit+=StockDomain.round(i.sale*n)-StockDomain.round(n*calc(i).unit)
 return `<div class="ci-line"><div>${esc(i.name)}<small>${money(i.sale*n)} ₼</small></div><div><button data-dec="${k}" aria-label="Azalt">−</button> ${n} <button data-inc="${k}" aria-label="Artır">＋</button></div></div>`
 }).join('')
 $('cashCart').innerHTML=`<h2>Səbət</h2>${html||'<p>Məhsulu siyahıdan seç.</p>'}<p>Xalis qazanc ${netLabel(profit)}</p><button id="cashPay" class="primary" ${cart.size?'':'disabled'}>Satışı təsdiqlə · ${money(amount)} ₼</button>`
 $('cashCart').querySelectorAll('[data-dec]').forEach(b=>b.onclick=()=>change(+b.dataset.dec,-1))
 $('cashCart').querySelectorAll('[data-inc]').forEach(b=>b.onclick=()=>change(+b.dataset.inc,1))
 $('cashPay').onclick=async()=>{
 const host=$('content').querySelector('.ci-checkout');host.inert=true
 try{
 await window.flushStock()
 if(window.StockState.isDirty())return notify('Saxlanmamış dəyişikliklər var.','error')
 if(!planBasket([...cart].map(([k,count])=>({item:products[k].item,count}))))return notify('Stoku yoxlayın.','error')
 const ok=await save(true)
 if(!ok){host.dataset.failed='1';$('cashPay').disabled=true;return notify('Satış təsdiqlənmədi. Saxlama bildirişini yoxlayın.','error')}
 renderCheckout();notify('Satış yadda saxlanıldı.','success')
 }finally{host.inert=host.dataset.failed==='1'}
 }
 }
 $('cashQuery').oninput=draw;draw()
}


function visibleItems(o) {
  const q = state.ui.search.trim().toLocaleLowerCase("az"),
    status = state.ui.status;
  return (o.items || [])
    .map((item, index) => ({ item, index }))
    .filter(({item})=>quickMatch(item))
    .filter(
      ({ item }) =>
        (!q ||
          `${item.name} ${item.category || ""}`
            .toLocaleLowerCase("az")
            .includes(q)) &&
        (status === "all" || (status === "sold" ? StockDomain.realized(item,state).qty > 0 : remainingQty(item) > 0)),
    );
}
function undoBox() {
  const box = $("undoToast");
  if (!box) return;
  if (!lastDeleted) {
    box.classList.add("hidden");
    return;
  }
  box.innerHTML = `<span>Son silinən məhsul: <b>${esc(lastDeleted.item.name)}</b></span><button id="undoDelete" class="secondary">Geri qaytar</button>`;
  box.classList.remove("hidden");
  $("undoDelete").onclick = () => {
    const o = state.orders.find((x) => x.id === lastDeleted.orderId);
    if (o) {
      o.items.splice(lastDeleted.index, 0, lastDeleted.item);
      save();
    }
    lastDeleted = null;
    render();
  };
}
function collapsePanel(panel, id, title, info, opened) {
  const disclosure = document.createElement("details");
  disclosure.id = id;
  disclosure.className = "box disclosure";
  disclosure.open = Boolean(opened);
  disclosure.innerHTML = `<summary><span><small>${title}</small><b>${info}</b></span><i>⌄</i></summary>`;
  panel.parentNode.insertBefore(disclosure, panel);
  panel.classList.remove("box");
  disclosure.append(panel);
  disclosure.ontoggle = () => {
    if (id === "orderDetails") state.ui.orderDetailsOpen = disclosure.open;
    if (id === "filterDetails") state.ui.filtersOpen = disclosure.open;
    if (id === "productForm") state.ui.productFormOpen = disclosure.open;
  };
}
function compactPanels(order) {
  const root=$('content');
  const title=document.createElement('header');title.className='workspace-title';
  title.innerHTML=`<div><p class="eyebrow">İş sahəsi　 /　 Alışlar</p><h1>${esc(order.name)}</h1></div><div class="workspace-actions"><button id="editOrderDetails" class="secondary">Siyahı ayarları</button><button id="openProductEditor" class="primary">＋ Məhsul</button></div>`;
  root.prepend(title);
  const details=document.querySelector('.orderbar');
  collapsePanel(details,'orderDetails','Siyahı ayarları','Ad, büdcə və əlavə əməliyyatlar',state.ui.orderDetailsOpen);
  $('editOrderDetails').onclick=()=>{const d=$('orderDetails');d.open=!d.open;if(d.open)d.scrollIntoView({block:'nearest',behavior:'smooth'});};
  const metrics=root.querySelector('.metrics');
  if(metrics)$('orderDetails').append(metrics);
  $('orderDetails').querySelector('summary b').textContent='Büdcə, günlük satış və digər əməliyyatlar';
  $('orderDetails').append($('orderSort'));
  const toolbar=root.querySelector('.tools');toolbar.classList.add('workspace-toolbar');
  toolbar.querySelector('small')?.remove();
  toolbar.querySelectorAll('[data-classic-filter]').forEach(b=>b.onclick=()=>{state.ui.quick=b.dataset.classicFilter;state.ui.status='all';render()});
  $('productSort').value=state.ui.productSort||'default';
  $('productSort').onchange=e=>{state.ui.productSort=e.target.value;render()};
  $('orderSort').setAttribute('aria-label','Siyahıları sırala');
  $('search').type='search';$('search').setAttribute('aria-label','Məhsul axtar');
  $('statusFilter').setAttribute('aria-label','Məhsul statusu');$('orderSort').setAttribute('aria-label','Siyahıları sırala');
  const reset=document.createElement('button');reset.className='secondary';reset.textContent='Sıfırla';reset.hidden=!state.ui.search&&state.ui.status==='all'&&(!state.ui.quick||state.ui.quick==='all')&&(!state.ui.productSort||state.ui.productSort==='default');reset.onclick=()=>{state.ui.search='';state.ui.status='all';state.ui.quick='all';state.ui.productSort='default';render();};toolbar.append(reset);
  const panel=root.querySelector('.workspace .form');
  const drawer=document.createElement('dialog');drawer.id='productEditor';drawer.className='product-editor';drawer.setAttribute('aria-labelledby','productEditorTitle');
  const head=document.createElement('header');head.className='editor-heading';head.innerHTML=`<div><p class="eyebrow">${esc(order.name)}</p><h2 id="productEditorTitle">${editing!==null?'Məhsulu redaktə et':'Yeni məhsul'}</h2></div><button type="button" class="secondary" id="closeProductEditor" aria-label="Paneli bağla">×</button>`;
  panel.querySelector('h2')?.remove();drawer.append(head,panel);root.append(drawer);
  const close=()=>{drawer.close();state.ui.productFormOpen=false;editing=null;pendingImage='';render();requestAnimationFrame(()=>$('openProductEditor')?.focus());};
  $('closeProductEditor').onclick=close;drawer.addEventListener('cancel',event=>{event.preventDefault();close();});
  $('openProductEditor').onclick=()=>{state.ui.productFormOpen=true;drawer.showModal();$('name').focus();};
  if(editing!==null||state.ui.productFormOpen)requestAnimationFrame(()=>{if(drawer.isConnected&&!drawer.open){drawer.showModal();$('name').focus();}});
  panel.querySelectorAll('.field').forEach(field=>{const label=field.querySelector('label'),input=field.querySelector('input,select');if(label&&input?.id)label.htmlFor=input.id;});
}
function renderOperationsHub() {
  const root = document.getElementById("operationsHub");
  if (!root) return;
  const stockItems = state.orders
    .filter((order) => !order.archived)
    .flatMap((order) => (order.items || []).map((item) => ({ order, item })))
    .filter(({ item }) => remainingQty(item) > 0);
  const risky = stockItems.filter(({ item }) => remainingQty(item) <= Math.max(0, Number(item.minStock || 0)));
  const critical = risky.filter(({ item }) => remainingQty(item) <= Math.max(1, Math.floor(Number(item.minStock || 0) / 2)));
  const newCustomers = state.customerOrders.filter((order) => order.status === "new");
  const inProgress = state.customerOrders.filter((order) => ["confirmed", "preparing", "courier"].includes(order.status));
  const activeOrders = state.orders.filter((order) => !order.archived).length;
  const priority = [];
  if (critical.length) priority.push(`<a href="inventory.html">${critical.length} kritik stok →</a>`);
  if (newCustomers.length) priority.push(`<a href="customer-orders.html">${newCustomers.length} sifariş →</a>`);
  if (inProgress.length) priority.push(`<a href="customer-orders.html">${inProgress.length} çatdırılma →</a>`);
  root.innerHTML = `<section class="ops-compact"><div class="ops-compact-title"><b>Bu gün</b><small>iş vəziyyəti</small></div><div class="ops-statuses"><a class="ops-status is-new" href="customer-orders.html" title="Yeni müştəri sifarişləri"><i></i><span>Yeni</span><b>${newCustomers.length}</b></a><a class="ops-status ${risky.length ? "is-risk" : "is-ok"}" href="inventory.html" title="Riskli stok"><i></i><span>Stok riski</span><b>${risky.length}</b></a><a class="ops-status is-active" href="#tabs" title="Aktiv şəxsi sifarişlər"><i></i><span>Aktiv sifariş</span><b>${activeOrders}</b></a><a class="ops-status ${inProgress.length ? "is-active" : "is-ok"}" href="customer-orders.html" title="Aktiv çatdırılmalar"><i></i><span>Çatdırılma</span><b>${inProgress.length}</b></a>${priority.length ? `<span class="ops-priority">${priority.join("")}</span>` : ""}</div></section>`;
}

function renderCustomerPanel() {
  const customerQuery=String(state.ui.customerSearch||"").toLocaleLowerCase("az");
  const matches=order=>!customerQuery||`${order.customer?.name||""} ${order.customer?.phone||""} ${order.id||""}`.toLocaleLowerCase("az").includes(customerQuery);
  const counts = Object.fromEntries(
    Object.keys(customerStatus).map((status) => [status, state.customerOrders.filter((order) => order.status === status).length]),
  );
  const shown = state.customerOrders.filter(order=>(state.ui.customerView === "all" || order.status===state.ui.customerView)&&matches(order));
  const filterButton = (value, label, count) => `<button class="${state.ui.customerView === value ? "primary" : "secondary"}" data-customer-filter="${value}">${label} (${count})</button>`;
  const boardStatuses = ["new", "confirmed", "preparing", "courier"];
  const board = `<div class="customer-board">${boardStatuses.map((status) => {
    const list = state.customerOrders.filter((order) => order.status === status && matches(order));
    return `<section class="customer-column"><div class="customer-column-head"><b>${customerStatus[status]}</b><span>${list.length}</span></div>${list.length ? list.map((order) => customerOrderCard(order, true)).join("") : '<p class="column-empty">Bu mərhələdə sifariş yoxdur</p>'}</section>`;
  }).join("")}</div>`;
  const list = `<div class="customer-list-wrap">${shown.length ? shown.map((order) => customerOrderCard(order)).join("") : '<p class="hint">Bu filtr üçün sifariş yoxdur.</p>'}</div>`;
  $("content").innerHTML = `<section class="box customer-orders customer-panel"><div class="customer-heading"><div><h2>Müştəri sifarişləri</h2><p>${state.customerOrders.length} ümumi sifariş · statusları bir kliklə irəli apar.</p></div><div class="customer-actions"><div class="customer-view-switch"><button class="${state.ui.customerLayout === "board" ? "primary" : "secondary"}" data-customer-layout="board">Kanban</button><button class="${state.ui.customerLayout === "list" ? "primary" : "secondary"}" data-customer-layout="list">Siyahı</button></div><button id="refreshCustomerOrders" class="secondary">Yenilə</button><button id="customerHistory" class="secondary">Tarixçə</button></div></div><div class="customer-search"><label for="customerSearch">Müştərini və ya sifarişi tap</label><input id="customerSearch" type="search" value="${esc(state.ui.customerSearch||'')}" placeholder="Ad, telefon və ya sifariş nömrəsi…"></div><div class="customer-filters">${filterButton("all", "Hamısı", state.customerOrders.length)}${filterButton("new", "Yeni", counts.new)}${filterButton("confirmed", "Təsdiqləndi", counts.confirmed)}${filterButton("preparing", "Hazırlanır", counts.preparing)}${filterButton("courier", "Kuryerdə", counts.courier)}${filterButton("delivered", "Tamamlandı", counts.delivered)}${filterButton("cancelled", "Ləğv edildi", counts.cancelled)}</div>${state.ui.customerLayout === "board" && state.ui.customerView === "all" ? board : list}</section>`;
  $("customerSearch").oninput=event=>{state.ui.customerSearch=event.target.value;renderCustomerPanel();$("customerSearch").focus();};
  if (location.hash.startsWith("#order-")) requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth", block: "center" }));
  if ($("customerHistory")) $("customerHistory").onclick = customerHistory;
  if ($("refreshCustomerOrders")) $("refreshCustomerOrders").onclick = async () => { try { await refreshCustomerOrders(); render(); } catch { notify("Sifarişlər yenilənmədi. Giriş sessiyasını yeniləyin."); } };
  document.querySelectorAll("[data-customer-layout]").forEach((button) => button.onclick = () => { state.ui.customerLayout = button.dataset.customerLayout; render(); });
  document.querySelectorAll("[data-customer-filter]").forEach((button) => button.onclick = () => { state.ui.customerView = button.dataset.customerFilter; if (state.ui.customerView !== "all") state.ui.customerLayout = "list"; render(); });
  bindCustomerOrderActions();
}
function render() {
  if (isCustomerPage) return renderCustomerPanel();
  const mode=location.search?new URLSearchParams(location.search).get('view'):null;
  if(mode==='cash'||mode==='history'){
    document.querySelector('.ci-lists').hidden=true;
    $('operationsHub').hidden=true;
    $('ciPageName').textContent=mode==='cash'?'Kassa':'Satış tarixçəsi';
    return mode==='cash'?renderCheckout():renderLedger();
  }
  renderOperationsHub();
  if (!state.orders.length) return newOrder();
  $("archiveToggle").textContent = state.ui.showArchived
    ? "Aktiv sifarişlər"
    : "Arxiv";
  tabs();
  const o = active();
  if (!o || Boolean(o.archived) !== Boolean(state.ui.showArchived)) {
    state.active = sortedOrders()[0]?.id || null;
    if (!state.active && state.ui.showArchived) {
      state.ui.showArchived = false;
      return render();
    }
    if (!state.active) return newOrder();
    return render();
  }
  const e = Number.isInteger(editing) ? o.items[editing] : null;
  if (!e) editing = null;

  const t = totals(o),
    remain = (+o.budget || 0) - t.purchase + t.sales,
    spent = Math.max(0, t.purchase - t.sales),
    used = o.budget ? Math.min(100, (spent / +o.budget) * 100) : 0,
    today = StockDomain.bakuDate(),
    todaySold = (o.items || []).flatMap((i) =>
      soldEvents(i)
        .filter((event) => event.soldAt && StockDomain.bakuDate(Date.parse(event.soldAt)) === today)
        .map((event) => ({ item: i, sales:event.sales, qty: Number(event.qty) || 0 })),
    ),
    todayCustomerSales = (state.customerSales || []).filter(
      (sale) => sale.orderId === o.id && sale.soldAt && StockDomain.bakuDate(Date.parse(sale.soldAt)) === today,
    ),
    todayValue = todaySold.reduce((s, sale) => s + (sale.sales??(sale.item.sale*sale.qty)), 0) + todayCustomerSales.reduce((sum, sale) => sum + (Number(sale.sales) || 0), 0),
    rows = orderProducts(visibleItems(o));
  $("content").innerHTML =
    `<section class="box orderbar"><div class="field name"><label>Sifarişin adı</label><input id="orderName" value="${esc(o.name)}"></div><div class="field"><label>Yaradılma tarixi</label><input readonly value="${dateTime(o.createdAt)}"></div><div class="field"><label>Büdcə (₼)</label><input id="budget" type="number" min="0" value="${o.budget || 0}"></div><div class="field"><label>Qısa qeyd</label><input id="orderNote" maxlength="80" value="${esc(o.note || "")}" placeholder="Məsələn: Avqust malları"></div><button id="duplicateOrder" class="secondary" title="Bu cədvəlin kopyasını yarat">Dublikat et</button><button id="archiveOrder" class="secondary">${o.archived ? "Arxivdən çıxar" : "Arxivlə"}</button><button id="deleteOrder" class="danger">Sifarişi sil</button></section>${classicStats(o,t)}<section class="box tools">${quickFilters()}<input id="search" value="${esc(state.ui.search)}" placeholder="Məhsul axtar…"><select id="productSort" aria-label="Məhsulları sırala"><option value="default">Standart</option><option value="profit">Xalis qazanc ↓</option><option value="stock">Stok ↑</option><option value="name">Ad A–Z</option></select><select id="statusFilter"><option value="all">Bütün məhsullar</option><option value="sold" ${state.ui.status === "sold" ? "selected" : ""}>Satılanlar</option><option value="unsold" ${state.ui.status === "unsold" ? "selected" : ""}>Satılmayanlar</option></select><select id="orderSort"><option value="newest">Yeni sifarişlər əvvəl</option><option value="oldest" ${state.ui.orderSort === "oldest" ? "selected" : ""}>Köhnə sifarişlər əvvəl</option></select><small>Son yadda saxlanma: ${dateTime(state.ui.lastSavedAt)}</small></section><section class="workspace"><aside class="box form"><h2>${e ? "Məhsulu redaktə et" : "Məhsul əlavə et"}</h2><div class="grid"><div class="field wide"><label>Məhsulun adı</label><input id="name" value="${e ? esc(e.name) : ""}" placeholder="Məsələn: Kreatin"></div><div class="field"><label>Kateqoriya</label><select id="category">${["Əlavələr", "Geyim", "Elektronika", "Kosmetika", "Ev və digər"].map((v) => `<option ${e?.category === v ? "selected" : ""}>${v}</option>`).join("")}</select></div><div class="field"><label>Ölkə</label><select id="productCountry">${countryOptions(e ? e.country : "america")}</select></div><div class="field"><label>Say</label><div class="qty-control"><button type="button" id="qtyMinus">−</button><input id="qty" type="number" min="${e?0:1}" value="${e ? remainingQty(e) : 1}"><button type="button" id="qtyPlus">+</button></div></div><div class="field"><label>Minimum stok</label><input id="minStock" type="number" min="0" value="${e?.minStock ?? 3}"></div><div class="field"><label>Alış / ədəd (ölkə valyutası)</label><input id="price" type="number" min="0" step=".01" value="${e ? e.price : 0}"></div><div class="field"><label>Satış qiyməti (₼)</label><input id="sale" type="number" min="0" step=".01" value="${e ? e.sale : 0}"></div><div class="field wide"><label>1 ədədin çəkisi (qram)</label><input id="weight" type="number" min="0" step="any" value="${e ? StockDomain.unitWeight(e) : 0}"></div><div class="field wide"><label>Əlavə xərc / ədəd (₼)</label><input id="extraAzn" type="number" min="0" step=".01" value="${e?.extraAzn||0}"><small>Qablaşdırma, komissiya və digər xərclərin bir ədədə düşən payı.</small></div><div class="field wide"><label>Mağaza statusu</label><select id="listing">${Object.entries(listings).map(([k,v])=>`<option value="${k}" ${k===(e?.listing||"active")?"selected":""}>${v}</option>`).join("")}</select></div><div class="field wide"><div id="netPreview" aria-live="polite"></div></div><div class="field wide"><label>Məhsul şəkli</label><input id="image" class="file" type="file" accept="image/png,image/jpeg,image/webp">${e && pendingImage ? '<button id="deleteImage" class="remove" style="margin-top:8px">Şəkli sil</button>' : ""}</div></div><p class="hint">Seçilən ölkənin tarifi və məzənnəsi avtomatik tətbiq olunur.</p><button id="saveItem" class="primary save">${e ? "Dəyişiklikləri yadda saxla" : "Listə əlavə et"}</button>${e ? '<button id="cancelEdit" class="secondary save">Ləğv et</button>' : ""}</aside><div class="classic-grid" aria-label="Məhsullar">${rows.length?rows.map(productCard).join(''):'<div class="catalog-empty">Məhsul tapılmadı. Filtri dəyiş və ya yeni məhsul əlavə et.</div>'}</div></section><section class="metrics"><div class="box metric"><span>Ümumi alış</span><strong>${money(t.purchase)} ₼</strong></div><div class="box metric"><span>Bu gün satılanlar</span><strong>${todaySold.reduce((sum, sale) => sum + sale.qty, 0) + todayCustomerSales.reduce((sum, sale) => sum + (Number(sale.quantity) || 0), 0)} ədəd</strong><small>${money(todayValue)} ₼ satış</small></div><div class="box metric"><span>Faktiki xalis qazanc</span>${netLabel(t.profit)}<small>Qalan stok üzrə gözlənilən · ${money(o.items.reduce((sum,i)=>sum+(i.sale?(i.sale-calc(i).unit)*remainingQty(i):0),0))} ₼</small></div><div class="box metric budget-card"><span>Büdcə: xərcləndi / qaldı</span><strong>${money(spent)} ₼ / ${money(Math.max(0, remain))} ₼</strong><div class="progress"><i style="width:${used}%"></i></div><small>${used.toFixed(1)}% xərclənib</small></div></section>`;
  compactPanels(o);
  bind(o, e);
  undoBox();
}
function pendingProduct(i){
  return state.customerOrders.some(o=>!['delivered','cancelled'].includes(o.status)&&o.cart?.some(line=>String(line.id)===String(i.id)));
}
function bind(o, e) {
  $("orderName").onchange = (v) => {
    o.name = v.target.value || "Adsız sifariş";
    save();
    tabs();
  };
  $("orderNote").onchange = (v) => {
    o.note = v.target.value;
    save();
  };
  $("budget").onchange = (v) => {
    o.budget = +v.target.value || 0;
    save();
    render();
  };
  $("search").oninput = (v) => {
    state.ui.search = v.target.value;
    const caret=v.target.selectionStart;render();
    $("search").focus();try{$("search").setSelectionRange(caret,caret);}catch{}
  };
  $("statusFilter").onchange = (v) => {
    state.ui.status = v.target.value;
    render();
  };
  $("orderSort").onchange = (v) => {
    state.ui.orderSort = v.target.value;
    save();
    render();
  };
  $("deleteOrder").onclick = () => {
    if(o.items.some(i=>StockDomain.realized(i,state).qty))return notify("Satış tarixçəsi var. Siyahını arxivləyin.");
    if(o.items.some(i=>pendingProduct(i)))return notify("Aktiv sifarişdə olan məhsulu silmək olmaz.");
    if (confirm("Sifariş silinsin?")) {
      state.orders = state.orders.filter((x) => x.id !== o.id);
      state.active = state.orders[0]?.id || null;
      save();
      render();
    }
  };
  $("archiveOrder").onclick = () => {
    o.archived = !o.archived;
    state.ui.showArchived = o.archived;
    state.active = sortedOrders()[0]?.id || null;
    save();
    render();
  };
  $("duplicateOrder").onclick = duplicateOrder;
  $("qtyMinus").onclick = () =>
    ($("qty").value = Math.max(1, (+$("qty").value || 1) - 1));
  $("qtyPlus").onclick = () => ($("qty").value = (+$("qty").value || 0) + 1);
  const preview=()=>editorQuote(e);
  $('productEditor').addEventListener('input',preview);
  for(const id of ['qtyMinus','qtyPlus'])$(id).addEventListener('click',preview);
  preview();
  $("image").onchange = async (v) => {
    if(v.target.files[0]){
      const button=$("saveItem");button.disabled=true;
      try{const src=await compactImage(v.target.files[0]);if(button.isConnected)pendingImage=src;}
      catch{notify("Şəkil oxunmadı.","error");}
      finally{button.disabled=false;}
    }
  };
  if ($("deleteImage"))
    $("deleteImage").onclick = () => {
      pendingImage = "";
      $("image").value=""; $("deleteImage").hidden=true;
    };
  if ($("cancelEdit"))
    $("cancelEdit").onclick = () => {
      editing = null;
      pendingImage = "";
      state.ui.productFormOpen=false;
      render();
    };
  $("saveItem").onclick = async () => {
    for(const field of $('productEditor').querySelectorAll('input[type=number]')){
      if(!field.reportValidity())return;
    }
    const quote=editorQuote(e), requestedQty=quote.qty, adjustedAcquiredQty=quote.acquiredQty;
    const i = {
      id: e?.id || crypto.randomUUID(),
      name: $("name").value.trim(),
      category: $("category").value,
      country: $("productCountry").value,
      qty: requestedQty,
      acquiredQty: adjustedAcquiredQty,
      minStock: +$("minStock").value || 0,
      price: +$("price").value || 0,
      sale: +$("sale").value || 0,
      unitWeightG:quote.unitWeightG, extraAzn:quote.extraAzn, listing:$("listing").value,
      img: pendingImage,
      favorite: e?.favorite || false,
      soldQty: e ? soldQty(e) : 0,
      saleEvents: e ? soldEvents(e) : [],
      sold: requestedQty===0,
      soldAt: e?.soldAt || null,
    };
    if (!i.name || !Number.isInteger(i.qty) || i.qty<0 || (!e&&i.qty===0) || [i.price,i.sale,i.unitWeightG,i.extraAzn,i.minStock].some(v=>!Number.isFinite(v)||v<0)) return notify("Ad, tam məhsul sayı və mənfi olmayan qiymətlər yazın.");
    if(i.img?.startsWith('data:') && i.img!==e?.img){
      const button=$('saveItem');button.disabled=true;
      try{
        const [head,base64]=i.img.split(',');
        const blob=new Blob([Uint8Array.from(atob(base64),c=>c.charCodeAt(0))],{type:head.slice(5,-7)});
        const res=await fetch('/api/product-image',{method:'POST',body:blob});
        const data=await res.json();
        if(!res.ok||!data.url)throw new Error(data.error||'Şəkil saxlanmadı.');
        if(!button.isConnected)return;
        i.img=data.url;
      }catch(err){return notify(err.message,'error');}
      finally{button.disabled=false;}
    }
    i.sold=i.qty===0;
    if (e) o.items[editing] = i;
    else o.items.push(i);
    editing = null;
    pendingImage = "";
    state.ui.productFormOpen=false;
    state.ui.search="";state.ui.status="all";state.ui.quick="all";
    save();
    render();
  };
  document.querySelectorAll("[data-edit]").forEach(
    (b) =>
      (b.onclick = () => {
        editing = +b.dataset.edit;
        pendingImage=o.items[editing].img||"";
        render();
      }),
  );
  document.querySelectorAll("[data-detail]").forEach(
    (b) => (b.onclick = () => productDetail(o.items[+b.dataset.detail])),
  );
  document.querySelectorAll("[data-fav]").forEach(
    (b) =>
      (b.onclick = () => {
        const item = o.items[+b.dataset.fav];
        item.favorite = !item.favorite;
        save();
        render();
      }),
  );
  document.querySelectorAll("[data-remove]").forEach(
    (b) =>
      (b.onclick = () => {
        const index = +b.dataset.remove;
        if(pendingProduct(o.items[index]))return notify("Aktiv sifarişdə olan məhsulu silmək olmaz.");
        if(StockDomain.realized(o.items[index],state).qty)return notify("Satış tarixçəsini qorumaq üçün məhsulu satışdan çıxarın.");
        lastDeleted = { orderId: o.id, index, item: o.items[index] };
        o.items.splice(index, 1);
        save();
        render();
      }),
  );
  document.querySelectorAll("[data-sold]").forEach(
    (b) =>
      (b.onclick = async () => {
        const i = o.items[+b.dataset.sold];if(!+i.sale)return notify("Əvvəl satış qiyməti yazın.");
        const max = availableForSale(i);if(!max)return notify("Bütün stok müştəri sifarişlərində rezerv edilib.");
        const count = window.StockPilotUI?.promptNumber
          ? await window.StockPilotUI.promptNumber({ title: "Satış əlavə et", label: `Stokda ${max} ədəd var. Neçə ədəd satıldı?`, min: 1, max, value: 1, confirmText: "Satışı əlavə et" })
          : Number(prompt(`Neçə ədəd satıldı? Stokda ${max} ədəd var.`, "1"));
        if (count == null || !Number.isFinite(Number(count)) || Number(count) <= 0 || !Number.isInteger(Number(count))) return;
        if (Number(count) > max) return notify(`Stokda yalnız ${max} ədəd qalıb.`, "error");
        addSale(i, Number(count));
        save();
        render();
        notify("Satış əlavə edildi", "success");
      }),
  );
  document.querySelectorAll("[data-undo-sale]").forEach(
    (b) =>
      (b.onclick = () => {
        const i = o.items[+b.dataset.undoSale];
        if (undoLastSale(i)) {
          save();
          render();
        }
      }),
  );
  if ($("customerHistory")) $("customerHistory").onclick = customerHistory;
  bindCustomerOrderActions();
}
function showModal(title, html) {
  $("modalTitle").textContent = title;
  $("modalBody").innerHTML = html;
  $("modal").classList.remove("hidden");
}
function hideModal() {
  $("modal").classList.add("hidden");
}
function tariffSettings() {
  const bands = [
    ["0–100 qr", "Bu çəkiyə qədər sabit qiymət"],
    ["101–250 qr", "Bu çəkiyə qədər sabit qiymət"],
    ["251–500 qr", "Bu çəkiyə qədər sabit qiymət"],
    ["501 qr – 1 kq", "1 kq-dan yuxarı hər başlanmış kq üçün"],
  ];
  const rows = Object.entries(state.countries)
    .map(
      ([k, c]) =>
        `<section class="country-editor tariff-editor"><div class="tariff-title"><label>Ölkə adı<input data-country-name="${k}" value="${esc(c.name)}" aria-label="Ölkə adı"></label><label>Valyuta<input data-currency="${k}" value="${esc(c.currency)}" maxlength="3" aria-label="Valyuta"></label><label>1 vahid = AZN<input data-rate="${k}" type="number" min="0" step=".01" value="${c.rate}" aria-label="AZN məzənnəsi"></label></div><div class="tariff-bands">${c.tariffs.map((v, n) => `<label><b>${bands[n][0]}</b><small>${bands[n][1]}</small><span><input data-country="${k}" data-tariff="${n}" type="number" min="0" step=".01" value="${v}" aria-label="${bands[n][0]} karqo tarifi">${esc(c.currency)}</span></label>`).join("")}</div></section>`,
    )
    .join("");
  showModal(
    "Tarif və məzənnə ayarları",
    `<p class="hint">Hər ölkənin karqo planını ayrıca dəyişin. 1 kq-dan ağır məhsulda son qiymət hər başlanmış kq üçün tətbiq olunur və AZN məbləği avtomatik hesablanır.</p>${rows}<button id="saveTariffs" class="primary" style="margin-top:12px">Tarifləri yadda saxla</button>`,
  );
  $("saveTariffs").onclick = async () => {
    if([...document.querySelectorAll("[data-rate]")].some(x=>!Number.isFinite(+x.value)||+x.value<=0)||[...document.querySelectorAll("[data-tariff]")].some(x=>!Number.isFinite(+x.value)||+x.value<0))return notify("Məzənnə sıfırdan böyük, tariflər mənfi olmayan ədəd olmalıdır.","error");
    document
      .querySelectorAll("[data-tariff]")
      .forEach(
        (x) =>
          (state.countries[x.dataset.country].tariffs[+x.dataset.tariff] =
            +x.value || 0),
      );
    document
      .querySelectorAll("[data-rate]")
      .forEach((x) => (state.countries[x.dataset.rate].rate = +x.value || 0));
    document.querySelectorAll("[data-country-name]").forEach((x) => {
      state.countries[x.dataset.countryName].name = x.value.trim() || "Ölkə";
    });
    document.querySelectorAll("[data-currency]").forEach((x) => {
      state.countries[x.dataset.currency].currency = x.value.trim() || "₼";
    });
    if(!await save(true))return;
    hideModal();
    render();
  };
}
async function exportExcel() {
  try { await loadXlsx(); } catch { return notify("Excel modulu yüklənmədi. İnterneti yoxlayın."); }
  if(!state.orders.length)return notify("İxrac üçün sifariş yoxdur.");
  const wb = XLSX.utils.book_new();
  state.orders.forEach((o, n) => {
    const rows = [
      [
        "Məhsul",
        "Kateqoriya",
        "Ölkə",
        "Say",
        "Alış (₼)",
        "Karqo (₼)",
        "Ümumi alış",
        "Gözlənilən satış",
        "Gözlənilən xalis qazanc",
        "Faiz",
        "Status",
        "Son əl satışı","1 ədədin çəkisi (qram)","Ümumi çəki (q)","Əlavə xərc / ədəd","Maya / ədəd","Xalis qazanc / ədəd","Faktiki satış (₼)","Faktiki xalis qazanc (₼)",
      ],
    ];
    o.items.forEach((i) => {
      const x = calc(i);
      rows.push([
        i.name,
        i.category || "Digər",
        x.c.name,
        acquiredQty(i),
        (+i.price || 0) * acquiredQty(i) * x.c.rate,
        x.ship * x.c.rate,
        x.purchase,
        x.sales,
        i.sale?x.profit:"",
        x.pct,
        listings[StockDomain.listing(i)],
        soldEvents(i).length ? dateTime(soldEvents(i).at(-1).soldAt) : "",StockDomain.unitWeight(i),x.weight,x.extra,StockDomain.round(x.unit),i.sale?x.unitProfit:"",StockDomain.realized(i,state).sales,StockDomain.realized(i,state).profit,
      ]);
    });
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = [
      { wch: 28 },
      { wch: 16 },
      { wch: 13 },
      { wch: 8 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
      { wch: 14 },
      { wch: 14 },
      { wch: 11 },
      { wch: 14 },
      { wch: 18 },
    ];
    ws["!cols"]=rows[0].map((v,n)=>({wch:Math.max(ws["!cols"][n]?.wch||14,v.length+3)}));
    XLSX.utils.book_append_sheet(
      wb,
      ws,
      `${String(n+1)} ${o.name || "Sifariş"}`.replace(/[\\/?*\[\]:]/g,"-").slice(0,31),
    );
  });
  XLSX.writeFile(wb, "stockpilot-hesabat.xlsx");
}
function normalizeHeader(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("az")
    .replace(/ə/g, "e")
    .replace(/ç/g,"c")
    .replace(/[ğ]/g, "g")
    .replace(/[ı]/g, "i")
    .replace(/[ö]/g, "o")
    .replace(/[ş]/g, "s")
    .replace(/[ü]/g, "u")
    .replace(/[^a-z0-9]/g, "");
}
function readImportValue(row, aliases) {
  const entry = Object.entries(row).find(([key]) =>
    aliases.includes(normalizeHeader(key)),
  );
  return entry ? entry[1] : "";
}
function importCountry(value) {
  const key = normalizeHeader(value);
  if (["turkiye", "turkey", "tr"].includes(key)) return "turkey";
  if (["ispaniya", "spain", "es"].includes(key)) return "spain";
  return "america";
}
function importSold(value) {
  return ["satilib", "satildi", "beli", "yes", "true", "1"].includes(
    normalizeHeader(value),
  );
}
async function importItems(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) return notify("Excel faylı maksimum 5MB ola bilər.", "error");
  try { await loadXlsx(); } catch { return notify("Excel modulu yüklənmədi. İnterneti yoxlayın."); }
  const reader = new FileReader();
  reader.onload = (event) => {
    try {
      const book = XLSX.read(event.target.result, { type: "array" });
      const sheet = book.Sheets[book.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" }).slice(0, 5000);
      const o = active();
      const items = rows
        .map((row) => {
          const name = String(
            readImportValue(row, ["mehsul", "mehsulunadi", "product", "name"]),
          ).trim();
          const qty =
            Number(readImportValue(row, ["say", "qty", "quantity"])) || 0;
          const sold = importSold(
            readImportValue(row, ["status", "satilib", "sold"]),
          );
          return {
            id: crypto.randomUUID(),
            name,
            qty,
            acquiredQty: qty,
            category:
              String(readImportValue(row, ["kateqoriya", "category"])).trim() ||
              "Ev və digər",
            country: importCountry(readImportValue(row, ["olke", "country"])),
            price:
              Number(
                readImportValue(row, [
                  "alisqiymeti",
                  "alis",
                  "price",
                  "purchaseprice",
                ]),
              ) || 0,
            sale:
              Number(
                readImportValue(row, [
                  "satisqiymeti",
                  "satis",
                  "sale",
                  "salesprice",
                ]),
              ) || 0,
            extraAzn:Number(readImportValue(row,["elavexerc","elavexerceded","extraazn"]))||0,
            unitWeightG:
              Number(
                readImportValue(row, ["1ededincekisiqram","1ededincekisi","ceki", "weight", "gram", "grams"]),
              ) || 0,
            img: "",
            sold,
            soldAt: sold ? new Date().toISOString() : null,
          };
        })
        .filter((item) => item.name && Number.isInteger(item.qty) && item.qty > 0 && [item.price,item.sale,item.unitWeightG,item.extraAzn].every(v=>Number.isFinite(v)&&v>=0));
      if (!items.length) {
        return notify(
          "Oxunan məhsul tapılmadı. Başlıqlar: Məhsul, Say, Alış qiyməti, Satış qiyməti, 1 ədədin çəkisi (qram), Ölkə, Kateqoriya, Status.",
        );
      }
      if(!o)return notify("Əvvəl aktiv sifariş seçin.");
      if(o.items.length+items.length>5000)return notify("Bir sifarişdə maksimum 5000 məhsul ola bilər.");
      o.items.push(...items);
      save();
      render();
      notify(`${items.length} məhsul aktiv sifarişə əlavə edildi.`);
    } catch (error) {
      notify("Excel faylı oxunmadı. Faylın formatını yoxlayın.");
    }
  };
  reader.readAsArrayBuffer(file);
}
async function downloadImportTemplate() {
  try { await loadXlsx(); } catch { return notify("Excel modulu yüklənmədi. İnterneti yoxlayın."); }
  const rows = [
    [
      "Məhsul",
      "Say",
      "Alış qiyməti",
      "Satış qiyməti",
      "1 ədədin çəkisi (qram)",
      "Ölkə",
      "Kateqoriya",
      "Status","Əlavə xərc / ədəd",
    ],
    ["Kreatin", 2, 27, 120, 180, "Amerika", "Əlavələr", "Satılmayıb",0],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [
    { wch: 26 },
    { wch: 8 },
    { wch: 14 },
    { wch: 17 },
    { wch: 27 },
    { wch: 13 },
    { wch: 17 },
    { wch: 14 },
  ];
  const wb = XLSX.utils.book_new();
  ws["!cols"][8]={wch:22};
  XLSX.utils.book_append_sheet(wb, ws, "Məhsullar");
  XLSX.writeFile(wb, "stockpilot-mehsul-import-nuemune.xlsx");
}
window.startStockPilot = () => {
  $("profileBtn").onclick = () => (location.href = "profile.html");
  if(!isCustomerPage)$("personalOrdersPanel").onclick=()=>{location.href="dashboard.html"};
  if (isCustomerPage) {
    $("personalOrdersPanel").onclick = () => (location.href = "dashboard.html");
    const refreshWhenVisible = async () => {
      if (document.visibilityState === "visible") {
        try {
          await refreshCustomerOrders();
          render();
        } catch {
          // Sessiya bitibsə səhifə mövcud məlumatı göstərməyə davam edir.
        }
      }
    };
    window.addEventListener("focus", refreshWhenVisible);
    document.addEventListener("visibilitychange", refreshWhenVisible);
  } else {
    $("customerOrdersPanel").onclick = () => (location.href = "customer-orders.html");
  }
  $("openStats").onclick = () => (location.href = "account.html");
  $("openSettings").onclick = (event) => {
    event.preventDefault();
    tariffSettings();
  };
  if ($("newOrderTop")) $("newOrderTop").onclick = newOrder;
  if ($("archiveToggle")) $("archiveToggle").onclick = () => {
    state.ui.showArchived = !state.ui.showArchived;
    state.active = sortedOrders()[0]?.id || null;
    save();
    render();
  };
  if ($("exportBtn")) $("exportBtn").onclick = exportExcel;
  if ($("importBtn")) $("importBtn").onclick = () => $("excelImport").click();
  if ($("templateBtn")) $("templateBtn").onclick = downloadImportTemplate;
  $("storeBtn").onclick = () => window.open(`store.html?shop=${encodeURIComponent(window.currentUser?.username || '')}`, '_blank');
  if ($("quoteBtn")) $("quoteBtn").onclick = () => {
    const o = active();
    if(!o)return notify("Əvvəl sifariş yaradın.");
    const w = window.open("", "_blank");
    if (!w) return notify("Brauzer popup pəncərəsini blokladı. Popup icazəsini aktiv edin.", "error");
    const itemText = o.items
      .map((item) => `${esc(item.name)} — ${money(calc(item).sales)} ₼`)
      .join("<br>");
    w.document.write(`<title>Qiymət təklifi</title><h1>${esc(o.name)}</h1><p>${itemText}</p><h2>Cəmi: ${money(o.items.reduce((sum,i)=>sum+calc(i).sales,0))} ₼</h2><p>StockPilot qiymət təklifi</p>`);
    w.document.close();
    w.print();
  };
  if ($("excelImport")) $("excelImport").onchange = (event) => {
    importItems(event.target.files[0]);
    event.target.value = "";
  };
  if (location.hash === "#tariffs") setTimeout(tariffSettings, 0);
  $("closeModal").onclick = hideModal;
  $("modal").onclick = (e) => {
    if (e.target === $("modal")) hideModal();
  };
  if (!isCustomerPage && new URLSearchParams(location.search).get("add") === "1") {
    state.ui.productFormOpen = true;
    history.replaceState({}, "", "dashboard.html");
  }
  render();
};
