const STORAGE_KEY = "barstock_forecast_v1";
const SYNC_URL_KEY = "barstock_sheet_sync_url_v1";

const DEFAULT_ITEMS = [
  { id: "CB-001", nameEn: "House Blend Beans", nameMm: "ကော်ဖီစေ့ (House Blend)", category: "Beans", unit: "kg", price: 85, usage: 1.5, stock: 4, buffer: 20 },
  { id: "CB-002", nameEn: "Brazil Single Origin", nameMm: "ဘရာဇီးကော်ဖီစေ့", category: "Beans", unit: "kg", price: 95, usage: 0.8, stock: 1.2, buffer: 20 },
  { id: "CB-003", nameEn: "Full Cream Milk", nameMm: "နွားနို့အပြည့်", category: "Dairy", unit: "L", price: 6, usage: 12, stock: 20, buffer: 20 },
  { id: "CB-004", nameEn: "Oat Milk", nameMm: "အုတ်နို့", category: "Dairy", unit: "L", price: 11, usage: 4, stock: 15, buffer: 20 },
  { id: "CB-005", nameEn: "Vanilla Syrup", nameMm: "ဗနီလာ ဆီရပ်", category: "Syrups", unit: "Bottle", price: 35, usage: 0.2, stock: 2, buffer: 20 },
  { id: "CB-006", nameEn: "Cups 12oz", nameMm: "ကော်ဖီခွက် 12oz", category: "Packaging", unit: "Sleeve", price: 14, usage: 1.2, stock: 6, buffer: 20 }
];

let state = loadState();
let lang = "en";

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        currency: parsed.currency || "AED",
        items: Array.isArray(parsed.items) && parsed.items.length ? parsed.items : DEFAULT_ITEMS,
        snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : []
      };
    }
  } catch (e) {
    console.warn("Failed to load localStorage state:", e);
  }
  return { currency: "AED", items: structuredClone(DEFAULT_ITEMS), snapshots: [] };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function calcForecast(item) {
  const usage = Number(item.usage) || 0;
  const stock = Number(item.stock) || 0;
  const buffer = (Number(item.buffer) || 0) / 100;
  const price = Number(item.price) || 0;
  const suggestedOrder = Math.max(0, Math.ceil(usage * 7 * (1 + buffer) - stock));
  const estCost = suggestedOrder * price;

  let status = "ok";
  let statusLabel = lang === "mm" ? "လုံလောက်သည်" : "Stock OK";
  if (stock <= usage * 2) {
    status = "danger";
    statusLabel = lang === "mm" ? "အရေးပေါ်မှာရန်" : "URGENT";
  } else if (suggestedOrder > 0) {
    status = "warn";
    statusLabel = lang === "mm" ? "မှာရန်လိုသည်" : "Order Needed";
  }
  return { suggestedOrder, estCost, status, statusLabel };
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add("hidden"), 2400);
}

function render() {
  const q = document.getElementById("searchInput").value.trim().toLowerCase();
  const cat = document.getElementById("categoryFilter").value;
  document.getElementById("currencySelect").value = state.currency;

  const filtered = state.items.filter((it) => {
    const matchCat = cat === "ALL" || it.category === cat;
    const matchQ = !q || `${it.nameEn} ${it.nameMm} ${it.id}`.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  let needOrder = 0;
  let urgent = 0;
  let totalCost = 0;

  const tbody = document.getElementById("inventoryTbody");
  const cards = document.getElementById("cardsWrap");
  tbody.innerHTML = "";
  cards.innerHTML = "";

  filtered.forEach((item) => {
    const f = calcForecast(item);
    if (f.suggestedOrder > 0) needOrder += 1;
    if (f.status === "danger") urgent += 1;
    totalCost += f.estCost;

    const displayName = lang === "mm" && item.nameMm ? `${item.nameMm} (${item.nameEn})` : item.nameEn;

    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td><strong>${displayName}</strong><br><small>${item.id}</small></td>
      <td>${item.category}</td>
      <td>${item.unit}</td>
      <td>${Number(item.price).toFixed(2)}</td>
      <td><input class="num-input" type="number" step="0.1" data-id="${item.id}" data-field="usage" value="${item.usage}" /></td>
      <td><input class="num-input" type="number" step="0.1" data-id="${item.id}" data-field="stock" value="${item.stock}" /></td>
      <td><input class="num-input" type="number" step="5" data-id="${item.id}" data-field="buffer" value="${item.buffer}" /></td>
      <td><strong>${f.suggestedOrder}</strong></td>
      <td>${state.currency} ${f.estCost.toFixed(2)}</td>
      <td><span class="badge ${f.status}">${f.statusLabel}</span></td>
      <td><button type="button" class="btn btn-ghost" data-delete="${item.id}">🗑</button></td>
    `;
    tbody.appendChild(tr);

    const card = document.createElement("div");
    card.className = "mobile-card";
    card.innerHTML = `
      <div class="mobile-card-row">
        <strong>${displayName}</strong>
        <span class="badge ${f.status}">${f.statusLabel}</span>
      </div>
      <div class="mobile-card-row">
        <span>Stock: <input class="num-input" type="number" step="0.1" data-id="${item.id}" data-field="stock" value="${item.stock}" /></span>
        <span>Order: <strong>${f.suggestedOrder} ${item.unit}</strong></span>
      </div>
    `;
    cards.appendChild(card);
  });

  document.getElementById("kpiTotalItems").textContent = String(state.items.length);
  document.getElementById("kpiNeedOrder").textContent = String(needOrder);
  document.getElementById("kpiUrgent").textContent = String(urgent);
  document.getElementById("kpiOrderCost").textContent = `${state.currency} ${totalCost.toFixed(2)}`;
}

function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

document.addEventListener("input", (e) => {
  const el = e.target;
  if (el.matches("[data-id][data-field]")) {
    const item = state.items.find((x) => x.id === el.dataset.id);
    if (!item) return;
    item[el.dataset.field] = Number(el.value) || 0;
    saveState();
    render();
  } else if (el.id === "searchInput") {
    render();
  }
});

document.addEventListener("click", (e) => {
  const closeId = e.target.dataset.close;
  if (closeId) return closeModal(closeId);

  const delId = e.target.dataset.delete;
  if (delId) {
    state.items = state.items.filter((x) => x.id !== delId);
    saveState();
    render();
    showToast("Item removed");
  }
});

document.getElementById("categoryFilter").addEventListener("change", render);
document.getElementById("currencySelect").addEventListener("change", (e) => {
  state.currency = e.target.value;
  saveState();
  render();
});

document.getElementById("langToggleBtn").addEventListener("click", () => {
  lang = lang === "en" ? "mm" : "en";
  document.getElementById("appSubtitle").textContent =
    lang === "mm" ? "ကော်ဖီဘား လက်ကျန်နှင့် အော်ဒါခန့်မှန်းစနစ်" : "Inventory & Next-Week Order Planner";
  render();
});

document.getElementById("orderListBtn").addEventListener("click", () => {
  const lines = [`Order List (${new Date().toLocaleDateString()}) - ${state.currency}`];
  state.items.forEach((item) => {
    const f = calcForecast(item);
    if (f.suggestedOrder > 0) {
      lines.push(`- ${item.nameEn} (${item.nameMm || ""}): ${f.suggestedOrder} ${item.unit}`);
    }
  });
  document.getElementById("orderText").value = lines.length > 1 ? lines.join("\n") : "No items need ordering.";
  openModal("orderModal");
});

document.getElementById("copyOrderBtn").addEventListener("click", async () => {
  await navigator.clipboard.writeText(document.getElementById("orderText").value);
  showToast("Copied to clipboard");
});

document.getElementById("saveSnapshotBtn").addEventListener("click", () => {
  const totalCost = state.items.reduce((sum, it) => sum + calcForecast(it).estCost, 0);
  state.snapshots.unshift({
    date: new Date().toISOString(),
    currency: state.currency,
    totalCost: Number(totalCost.toFixed(2)),
    itemCount: state.items.length
  });
  saveState();
  showToast("Snapshot saved");
});

document.getElementById("historyModalBtn").addEventListener("click", () => {
  const box = document.getElementById("historyList");
  box.innerHTML = state.snapshots.length
    ? state.snapshots.map((s) => `<div class="history-item"><strong>${new Date(s.date).toLocaleString()}</strong> — ${s.currency} ${s.totalCost} (${s.itemCount} items)</div>`).join("")
    : "<p class='hint'>No snapshots saved yet.</p>";
  openModal("historyModal");
});

document.getElementById("exportCsvBtn").addEventListener("click", () => {
  const header = ["ID", "Name_EN", "Name_MM", "Category", "Unit", "Price", "Usage", "Stock", "Buffer_Pct", "Suggested_Order", "Est_Cost"];
  const rows = state.items.map((it) => {
    const f = calcForecast(it);
    return [it.id, it.nameEn, it.nameMm, it.category, it.unit, it.price, it.usage, it.stock, it.buffer, f.suggestedOrder, f.estCost.toFixed(2)];
  });
  const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "barstock-forecast.csv";
  a.click();
});

document.getElementById("exportJsonBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "barstock-backup.json";
  a.click();
});

document.getElementById("importJsonInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (Array.isArray(parsed.items)) {
      state = {
        currency: parsed.currency || "AED",
        items: parsed.items,
        snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : []
      };
      saveState();
      render();
      showToast("Backup restored");
    }
  } catch {
    showToast("Invalid JSON file");
  }
});

document.getElementById("addItemBtn").addEventListener("click", () => openModal("addItemModal"));
document.getElementById("addItemForm").addEventListener("submit", (e) => {
  e.preventDefault();
  state.items.push({
    id: `CB-${String(state.items.length + 1).padStart(3, "0")}`,
    nameEn: document.getElementById("newNameEn").value.trim(),
    nameMm: document.getElementById("newNameMm").value.trim(),
    category: document.getElementById("newCategory").value,
    unit: document.getElementById("newUnit").value.trim() || "unit",
    price: Number(document.getElementById("newPrice").value) || 0,
    usage: Number(document.getElementById("newUsage").value) || 0,
    stock: Number(document.getElementById("newStock").value) || 0,
    buffer: Number(document.getElementById("newBuffer").value) || 20
  });
  saveState();
  closeModal("addItemModal");
  e.target.reset();
  render();
  showToast("Item added");
});

document.getElementById("syncModalBtn").addEventListener("click", () => {
  document.getElementById("syncUrlInput").value = localStorage.getItem(SYNC_URL_KEY) || "";
  openModal("syncModal");
});

document.getElementById("pullSheetBtn").addEventListener("click", async () => {
  const url = document.getElementById("syncUrlInput").value.trim();
  if (!url) return showToast("Enter Web App URL first");
  localStorage.setItem(SYNC_URL_KEY, url);
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (Array.isArray(data.items)) {
      state.items = data.items;
      saveState();
      render();
      showToast("Pulled from Google Sheet");
    }
  } catch {
    showToast("Sync pull failed");
  }
});

document.getElementById("pushSheetBtn").addEventListener("click", async () => {
  const url = document.getElementById("syncUrlInput").value.trim();
  if (!url) return showToast("Enter Web App URL first");
  localStorage.setItem(SYNC_URL_KEY, url);
  try {
    await fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "sync", items: state.items, snapshots: state.snapshots })
    });
    showToast("Pushed to Google Sheet");
  } catch {
    showToast("Sync push failed");
  }
});

render();
