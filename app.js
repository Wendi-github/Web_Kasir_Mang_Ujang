const initialProducts = [
  { id: "bakso", name: "Bakso Spesial", category: "Makanan", price: 18000, stock: 32, emoji: "🍲", glow: "rgba(227,164,77,.26)" },
  { id: "batagor", name: "Batagor Bandung", category: "Makanan", price: 16000, stock: 24, emoji: "🥟", glow: "rgba(234,177,76,.23)" },
  { id: "siomay", name: "Siomay Komplit", category: "Makanan", price: 16000, stock: 19, emoji: "🥘", glow: "rgba(237,174,79,.24)" },
  { id: "mie-gacoan", name: "Mie Gacoan", category: "Makanan", price: 15000, stock: 30, emoji: "🍜", glow: "rgba(232,92,58,.25)" },
  { id: "es-teh", name: "Es Teh Manis", category: "Minuman", price: 5000, stock: 41, emoji: "🧋", glow: "rgba(139,91,61,.25)" },
  { id: "air-galon", name: "Air Galon", category: "Minuman", price: 20000, stock: 12, emoji: "🚰", glow: "rgba(86,158,232,.26)" },
  { id: "es-kristal", name: "Es Kristal", category: "Minuman", price: 5000, stock: 36, emoji: "🧊", glow: "rgba(121,188,238,.28)" },
  { id: "kopi-susu", name: "Kopi Susu Gula Aren", category: "Minuman", price: 14000, stock: 8, emoji: "☕", glow: "rgba(185,119,76,.23)" },
  { id: "keripik", name: "Keripik Singkong", category: "Camilan", price: 10000, stock: 17, emoji: "🍟", glow: "rgba(213,173,83,.25)" }
];
const STORE_NAME = "Batagor & Siomay Bandung Mang Ujang Padaherang";
const STORE_MAPS_URL = "https://www.google.com/maps/@-7.5474042,108.6737695,14z";
const STORE_DIRECTIONS_URL = "https://www.google.com/maps/dir/?api=1&destination=-7.5474042%2C108.6737695";
const STORAGE_KEY = "nusa-kasir-v1";
const LOCAL_IMAGE_DB_NAME = "nusa-kasir-local-images-v1";
const LOCAL_IMAGE_STORE_NAME = "product-images";
const PRODUCT_CATALOG_MIGRATION_KEY = "nusa-kasir-mie-gacoan-migration-v1";
const rupiah = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
const byId = id => document.getElementById(id);
const safeParse = (value, fallback) => {
  try { return value ? JSON.parse(value) : fallback; } catch { return fallback; }
};
const saved = safeParse(localStorage.getItem(STORAGE_KEY), {});
let products = Array.isArray(saved.products) ? saved.products : structuredClone(initialProducts);
if (!localStorage.getItem(PRODUCT_CATALOG_MIGRATION_KEY)) {
  const mieGacoan = initialProducts.find(product => product.id === "mie-gacoan");
  const alreadyExists = products.some(product =>
    product?.id === "mie-gacoan" ||
    (typeof product?.name === "string" && product.name.trim().toLocaleLowerCase("id-ID") === "mie gacoan")
  );
  if (!alreadyExists) {
    products.push({ ...mieGacoan });
    if (Array.isArray(saved.products)) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, products }));
    }
  }
  localStorage.setItem(PRODUCT_CATALOG_MIGRATION_KEY, "done");
}
let cart = Array.isArray(saved.cart) ? saved.cart : [];
let transactions = Array.isArray(saved.transactions) ? saved.transactions : [];
let expenses = Array.isArray(saved.expenses) ? saved.expenses : [];
let customers = Array.isArray(saved.customers) ? saved.customers : [];
let completedToday = Number.isFinite(saved.completedToday) ? saved.completedToday : 0;
let salesToday = Number.isFinite(saved.salesToday) ? saved.salesToday : 0;
let soldToday = Number.isFinite(saved.soldToday) ? saved.soldToday : 0;
let selectedCategory = "Semua";
let selectedMethod = "Tunai";
let selectedCustomerId = "";
let editingCustomerId = null;
let editingProductId = null;
let stockProductId = null;
let discount = 0;
let lastReceipt = null;
let speechRecognition = null;
let activeUid = null;
let activeCashierName = "Kasir";
let customerProducts = structuredClone(initialProducts);
let customerCart = [];
let customerCategory = "Semua";
let customerModeReady = false;
let localCustomerCatalogEnabled = false;
let customerCatalogManagementEnabled = false;
let customerWhatsAppNumber = "";
let productImagePreviewUrl = "";
let localImageDatabasePromise = null;
const localProductImageUrls = new Map();
const categories = ["Semua", "Makanan", "Minuman", "Camilan"];
const expenseCategories = ["Operasional", "Belanja stok", "Transportasi", "Gaji", "Lainnya"];
const WEATHER_API_URL = "https://www.bmkg.go.id/publik/cuaca/32.18.07.2007";
const weatherIcons = {
  0: "☀️", 1: "☀️", 2: "⛅", 3: "☁️", 4: "☁️", 10: "🌫️", 17: "⛈️",
  45: "🌫️", 60: "🌦️", 61: "🌦️", 63: "🌧️", 65: "🌧️", 95: "⛈️", 96: "⛈️", 99: "⛈️"
};
let weatherLoading = false;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
}
function productImageMarkup(product, className) {
  const url = typeof product?.imageUrl === "string" && /^https:\/\/firebasestorage\.googleapis\.com\//.test(product.imageUrl)
    ? product.imageUrl
    : typeof product?.localImageId === "string"
      ? localProductImageUrls.get(product.localImageId)
      : "";
  if (!url) return "";
  return `<img class="${className}" src="${escapeHtml(url)}" alt="" loading="lazy" decoding="async">`;
}
function openLocalImageDatabase() {
  if (!window.indexedDB) throw new Error("Browser ini tidak mendukung penyimpanan foto lokal.");
  if (!localImageDatabasePromise) {
    localImageDatabasePromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(LOCAL_IMAGE_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(LOCAL_IMAGE_STORE_NAME)) {
          database.createObjectStore(LOCAL_IMAGE_STORE_NAME, { keyPath: "id" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Penyimpanan foto lokal gagal dibuka."));
      request.onblocked = () => reject(new Error("Penyimpanan foto lokal sedang dipakai tab lain. Tutup tab aplikasi lain lalu coba lagi."));
    }).catch(error => {
      localImageDatabasePromise = null;
      throw error;
    });
  }
  return localImageDatabasePromise;
}
async function storeLocalProductImage(file, productId) {
  const id = `local-${productId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const database = await openLocalImageDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(LOCAL_IMAGE_STORE_NAME, "readwrite");
    transaction.objectStore(LOCAL_IMAGE_STORE_NAME).put({ id, blob: file });
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Foto produk gagal disimpan di browser."));
    transaction.onabort = () => reject(transaction.error || new Error("Penyimpanan foto produk dibatalkan."));
  });
  localProductImageUrls.set(id, URL.createObjectURL(file));
  return { localImageId: id };
}
async function deleteLocalProductImage(id) {
  if (typeof id !== "string" || !/^local-[A-Za-z0-9_-]{1,180}$/.test(id)) {
    throw new Error("ID foto lokal tidak valid.");
  }
  const database = await openLocalImageDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(LOCAL_IMAGE_STORE_NAME, "readwrite");
    transaction.objectStore(LOCAL_IMAGE_STORE_NAME).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error || new Error("Foto produk lokal gagal dihapus."));
    transaction.onabort = () => reject(transaction.error || new Error("Penghapusan foto produk lokal dibatalkan."));
  });
  const objectUrl = localProductImageUrls.get(id);
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  localProductImageUrls.delete(id);
}
async function loadLocalProductImages() {
  const imageIds = [...new Set(products.map(product => product.localImageId).filter(Boolean))];
  if (!imageIds.length) return;
  const database = await openLocalImageDatabase();
  await Promise.all(imageIds.map(id => new Promise((resolve, reject) => {
    const request = database.transaction(LOCAL_IMAGE_STORE_NAME, "readonly")
      .objectStore(LOCAL_IMAGE_STORE_NAME)
      .get(id);
    request.onsuccess = () => {
      const record = request.result;
      if (record?.blob instanceof Blob) {
        const oldUrl = localProductImageUrls.get(id);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
        localProductImageUrls.set(id, URL.createObjectURL(record.blob));
      }
      resolve();
    };
    request.onerror = () => reject(request.error || new Error("Foto produk lokal gagal dimuat."));
  })));
  renderAll();
  openCustomerStore();
}
function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isSafeInteger(value, minimum = 0) {
  return Number.isSafeInteger(value) && value >= minimum;
}
function validProduct(product) {
  return isRecord(product) &&
    typeof product.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(product.id) &&
    typeof product.name === "string" && product.name.trim().length > 0 && product.name.length <= 80 &&
    categories.slice(1).includes(product.category) &&
    isSafeInteger(product.price, 1) &&
    isSafeInteger(product.stock) &&
    typeof product.emoji === "string" && product.emoji.length <= 12 &&
    typeof product.glow === "string" && /^rgba\(\d{1,3},\d{1,3},\d{1,3},(?:0|0?\.\d+|1(?:\.0+)?)\)$/.test(product.glow) &&
    (product.imageUrl === undefined || (typeof product.imageUrl === "string" && product.imageUrl.length <= 2048 && /^https:\/\/firebasestorage\.googleapis\.com\//.test(product.imageUrl))) &&
    (product.imagePath === undefined || (typeof product.imagePath === "string" && /^products\/[A-Za-z0-9_-]{1,100}\/cover-[0-9]{10,16}\.(?:jpg|png|webp)$/.test(product.imagePath))) &&
    (product.localImageId === undefined || (typeof product.localImageId === "string" && /^local-[A-Za-z0-9_-]{1,180}$/.test(product.localImageId)));
}
function validCartItem(item) {
  return isRecord(item) &&
    typeof item.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(item.id) &&
    typeof item.name === "string" && item.name.length > 0 && item.name.length <= 80 &&
    isSafeInteger(item.price, 1) &&
    typeof item.emoji === "string" && item.emoji.length <= 12 &&
    isSafeInteger(item.quantity, 1) && item.quantity <= 10000;
}
function validTransaction(transaction) {
  return isRecord(transaction) &&
    typeof transaction.id === "string" && transaction.id.length <= 80 &&
    typeof transaction.time === "string" && transaction.time.length <= 40 &&
    typeof transaction.date === "string" && transaction.date.length <= 50 &&
    ["Tunai", "QRIS", "Transfer Bank"].includes(transaction.method) &&
    ["subtotal", "discount", "tax", "total", "received", "change"].every(key => isSafeInteger(transaction[key])) &&
    Array.isArray(transaction.items) && transaction.items.length <= 100 &&
    transaction.items.every(validCartItem) &&
    (transaction.customerId === undefined || (typeof transaction.customerId === "string" && transaction.customerId.length <= 100)) &&
    (transaction.customerName === undefined || (typeof transaction.customerName === "string" && transaction.customerName.length <= 80));
}
function validExpense(expense) {
  return isRecord(expense) &&
    typeof expense.id === "string" && expense.id.length <= 80 &&
    typeof expense.name === "string" && expense.name.trim().length > 0 && expense.name.length <= 80 &&
    expenseCategories.includes(expense.category) &&
    isSafeInteger(expense.amount, 1) &&
    typeof expense.date === "string" && !Number.isNaN(Date.parse(expense.date));
}
function validCustomer(customer) {
  return isRecord(customer) &&
    typeof customer.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(customer.id) &&
    typeof customer.name === "string" && customer.name.trim().length > 0 && customer.name.length <= 80 &&
    typeof customer.phone === "string" && customer.phone.length <= 30;
}
function workspaceSnapshot() {
  return { products, cart, transactions, expenses, customers, completedToday, salesToday, soldToday };
}
function createFreshWorkspace() {
  return {
    products: structuredClone(initialProducts),
    cart: [],
    transactions: [],
    expenses: [],
    customers: [],
    completedToday: 0,
    salesToday: 0,
    soldToday: 0
  };
}
function loadWorkspace(data, uid) {
  if (!uid || !isRecord(data) ||
      !Array.isArray(data.products) || data.products.length > 200 || !data.products.every(validProduct) ||
      !Array.isArray(data.cart) || data.cart.length > 100 || !data.cart.every(validCartItem) ||
      !Array.isArray(data.transactions) || !data.transactions.every(validTransaction) ||
      (data.expenses !== undefined && (!Array.isArray(data.expenses) || !data.expenses.every(validExpense))) ||
      (data.customers !== undefined && (!Array.isArray(data.customers) || data.customers.length > 500 || !data.customers.every(validCustomer))) ||
      !isSafeInteger(data.completedToday) || !isSafeInteger(data.salesToday) || !isSafeInteger(data.soldToday)) {
    return false;
  }
  activeUid = uid;
  products = data.products.map(product => ({ ...product }));
  cart = data.cart.map(item => ({ ...item }));
  transactions = data.transactions.map(transaction => ({ ...transaction, items: transaction.items.map(item => ({ ...item })) }));
  expenses = Array.isArray(data.expenses) ? data.expenses.map(expense => ({ ...expense })) : [];
  customers = Array.isArray(data.customers) ? data.customers.map(customer => ({ ...customer })) : [];
  selectedCustomerId = "";
  renderAll();
  return true;
}
function loadLocalWorkspace() {
  const raw = localStorage.getItem(STORAGE_KEY);
  let state = createFreshWorkspace();
  if (raw) {
    try {
      state = JSON.parse(raw);
    } catch (error) {
      console.error("Local cashier workspace could not be parsed:", error);
      toast("Data kasir lokal tidak bisa dibaca. Data lama tetap tersimpan.", true);
      return false;
    }
  }
  if (!loadWorkspace(state, "local-browser-admin")) {
    toast("Data kasir lokal tidak valid. Data lama tetap tersimpan.", true);
    return false;
  }
  activeUid = null;
  return true;
}
function saveState() {
  const state = workspaceSnapshot();
  if (activeUid) {
    window.dispatchEvent(new CustomEvent("nusa-workspace-change", { detail: { uid: activeUid, state } }));
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    syncLocalCustomerCatalog();
  }
}
function formatToday(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}
function formatStoreDate(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta"
  }).format(date);
}
function formatStoreClock(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta"
  }).format(date);
}
function formatClock(date = new Date()) {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(value => String(value).padStart(2, "0"))
    .join(":");
}
function weatherTimestamp(localDateTime) {
  if (typeof localDateTime !== "string" || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(localDateTime)) return NaN;
  return Date.parse(`${localDateTime.replace(" ", "T")}+07:00`);
}
function weatherForecastTime(date) {
  return `${new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Jakarta"
  }).format(date)} WIB`;
}
function weatherValue(value, unit = "") {
  return Number.isFinite(value)
    ? `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(value)}${unit}`
    : "—";
}
function setWeatherText(adminId, customerId, value) {
  byId(adminId).textContent = value;
  byId(customerId).textContent = value;
}
async function loadWeather() {
  if (weatherLoading) return;
  weatherLoading = true;
  const buttons = [byId("weatherRefresh"), byId("customerWeatherRefresh")];
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  buttons.forEach(button => { button.disabled = true; });
  try {
    const response = await fetch(WEATHER_API_URL, { signal: controller.signal });
    if (!response.ok) throw new Error(`BMKG merespons dengan status ${response.status}.`);
    const payload = await response.json();
    if (!Array.isArray(payload.data)) throw new Error("Format data prakiraan BMKG tidak sesuai.");
    const forecasts = payload.data.flatMap(group =>
      Array.isArray(group?.cuaca) ? group.cuaca.flat() : []
    ).filter(forecast => forecast && typeof forecast === "object");
    const now = Date.now();
    const nextForecast = forecasts.find(forecast => weatherTimestamp(forecast.local_datetime) >= now);
    if (!nextForecast ||
        !Number.isFinite(nextForecast.t) ||
        !Number.isInteger(nextForecast.weather) ||
        typeof nextForecast.weather_desc !== "string") {
      throw new Error("Data prakiraan Padaherang belum tersedia.");
    }
    setWeatherText("weatherIcon", "customerWeatherIcon", weatherIcons[nextForecast.weather] || "☁️");
    setWeatherText("weatherTemperature", "customerWeatherTemperature", `${Math.round(nextForecast.t)}°C`);
    setWeatherText("weatherCondition", "customerWeatherCondition", nextForecast.weather_desc);
    setWeatherText("weatherForecastTime", "customerWeatherForecastTime", `Prakiraan ${weatherForecastTime(new Date(weatherTimestamp(nextForecast.local_datetime)))}`);
    setWeatherText("weatherHumidity", "customerWeatherHumidity", weatherValue(nextForecast.hu, "%"));
    setWeatherText("weatherWind", "customerWeatherWind", weatherValue(nextForecast.ws, " km/jam"));
    setWeatherText("weatherWindDirection", "customerWeatherWindDirection", typeof nextForecast.wd === "string" ? nextForecast.wd : "—");
    setWeatherText("weatherCloudCover", "customerWeatherCloudCover", weatherValue(nextForecast.tcc, "%"));
    const analysisTimestamp = typeof nextForecast.analysis_date === "string"
      ? Date.parse(`${nextForecast.analysis_date}Z`)
      : NaN;
    const updatedText = Number.isFinite(analysisTimestamp)
      ? `Analisis BMKG: ${new Intl.DateTimeFormat("id-ID", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Jakarta"
      }).format(new Date(analysisTimestamp))} WIB`
      : `Data BMKG diambil ${formatClock()} WIB`;
    setWeatherText("weatherUpdated", "customerWeatherUpdated", updatedText);
    byId("weatherUpdated").title = "";
    byId("customerWeatherUpdated").title = "";
  } catch (error) {
    console.warn("Prakiraan cuaca BMKG tidak dapat dimuat:", error);
    setWeatherText("weatherIcon", "customerWeatherIcon", "☁️");
    setWeatherText("weatherTemperature", "customerWeatherTemperature", "—°C");
    setWeatherText("weatherCondition", "customerWeatherCondition", "Prakiraan tidak tersedia");
    setWeatherText("weatherForecastTime", "customerWeatherForecastTime", "Coba perbarui lagi nanti.");
    for (const [adminId, customerId] of [
      ["weatherHumidity", "customerWeatherHumidity"],
      ["weatherWind", "customerWeatherWind"],
      ["weatherWindDirection", "customerWeatherWindDirection"],
      ["weatherCloudCover", "customerWeatherCloudCover"]
    ]) {
      setWeatherText(adminId, customerId, "—");
    }
    const errorMessage = error instanceof Error ? error.message : "Kesalahan cuaca tidak diketahui.";
    setWeatherText("weatherUpdated", "customerWeatherUpdated", "Periksa koneksi internet, lalu coba perbarui.");
    byId("weatherUpdated").title = errorMessage;
    byId("customerWeatherUpdated").title = errorMessage;
  } finally {
    window.clearTimeout(timeout);
    weatherLoading = false;
    buttons.forEach(button => { button.disabled = false; });
  }
}
function formatTime(date = new Date()) {
  return new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit" }).format(date);
}
function localDateKey(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function sumTransactions(entries) {
  return entries.reduce((sum, transaction) => sum + transaction.total, 0);
}
function sumExpenses(entries) {
  return entries.reduce((sum, expense) => sum + expense.amount, 0);
}
function customerNameForTransaction(transaction) {
  const customer = customers.find(entry => entry.id === transaction.customerId);
  return customer?.name || transaction.customerName || "Pelanggan umum";
}
function setCashierName(name) {
  activeCashierName = typeof name === "string" && name.trim() ? name.trim() : "Kasir";
  byId("welcomeName").textContent = activeCashierName;
  byId("assistantWelcomeName").textContent = activeCashierName;
}
function getTotals() {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const appliedDiscount = Math.min(discount, subtotal);
  const tax = 0;
  return { subtotal, discount: appliedDiscount, tax, total: subtotal - appliedDiscount + tax };
}
function toast(message, error = false) {
  const node = document.createElement("div");
  node.className = `toast${error ? " error" : ""}`;
  node.textContent = message;
  byId("toastRegion").append(node);
  window.setTimeout(() => node.remove(), 3500);
}
function renderCategories() {
  byId("categoryTabs").innerHTML = categories.map(category =>
    `<button class="category-tab${category === selectedCategory ? " active" : ""}" data-category="${category}">${category}</button>`
  ).join("");
  byId("categoryTabs").querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.category;
      renderCategories();
      renderProducts();
    });
  });
}
function renderProducts() {
  const query = byId("productSearch").value.trim().toLocaleLowerCase("id-ID");
  const matching = products.filter(product =>
    (selectedCategory === "Semua" || product.category === selectedCategory) &&
    `${product.name} ${product.category}`.toLocaleLowerCase("id-ID").includes(query)
  );
  byId("catalogCount").textContent = `${matching.length} produk tersedia`;
  byId("productGrid").innerHTML = matching.length ? matching.map(product => `
    <button class="product-card${product.stock < 1 ? " out-of-stock" : ""}" data-add-product="${escapeHtml(product.id)}" ${product.stock < 1 ? "disabled" : ""} aria-label="Tambah ${escapeHtml(product.name)}, ${rupiah(product.price)}">
      <span class="product-art" style="--art-glow:${escapeHtml(product.glow)}">${productImageMarkup(product, "product-photo") || `<span class="product-emoji">${escapeHtml(product.emoji)}</span>`}<span class="product-art-chip">${product.stock ? `Stok ${product.stock}` : "Habis"}</span></span>
      <span class="product-info"><span class="product-name">${escapeHtml(product.name)}</span><span class="product-category">${escapeHtml(product.category)}</span><span class="product-bottom"><span class="product-price">${rupiah(product.price)}</span><span class="product-add">+</span></span></span>
    </button>`).join("") : '<div class="no-products">Produk tidak ditemukan. Coba kata kunci lain.</div>';
  byId("productGrid").querySelectorAll("[data-add-product]").forEach(button => button.addEventListener("click", () => addToCart(button.dataset.addProduct)));
}
function renderShowcase() {
  const featured = products.find(product => product.id === "batagor") || products[0];
  byId("showcaseItemCount").textContent = String(products.length).padStart(2, "0");
  byId("showcaseFeaturedEmoji").innerHTML = productImageMarkup(featured, "showcase-featured-photo") || escapeHtml(featured?.emoji || "✧");
  byId("showcaseFeaturedCategory").textContent = featured?.category || "Menu unggulan";
  byId("showcaseFeaturedName").textContent = featured?.name || "Etalase belum memiliki menu";
  byId("showcaseFeaturedPrice").textContent = featured ? rupiah(featured.price) : "Tambahkan produk untuk memulai";
  byId("showcaseGrid").innerHTML = products.length ? products.map(product => `
    <article class="showcase-card" style="--showcase-glow:${escapeHtml(product.glow)}">
      <div class="showcase-card-art"><span class="showcase-card-light"></span><span class="showcase-card-category">${escapeHtml(product.category)}</span>${productImageMarkup(product, "showcase-card-photo") || `<span class="showcase-card-emoji">${escapeHtml(product.emoji)}</span>`}<span class="showcase-card-stock ${product.stock ? "" : "showcase-out-of-stock"}">${product.stock ? `${product.stock} tersedia` : "Stok habis"}</span></div>
      <div class="showcase-card-copy"><strong>${escapeHtml(product.name)}</strong><span>${rupiah(product.price)}</span></div>
      <button class="showcase-add" data-showcase-add="${escapeHtml(product.id)}" ${product.stock ? "" : "disabled"} aria-label="Pilih ${escapeHtml(product.name)} di kasir"><span>${product.stock ? "Pilih menu" : "Stok habis"}</span><span aria-hidden="true">↗</span></button>
    </article>`).join("") : '<div class="showcase-empty">Belum ada menu. Tambahkan produk melalui menu Produk &amp; stok untuk mengisi etalase.</div>';
}
function addToCart(id, quantity = 1) {
  const product = products.find(item => item.id === id);
  if (!product || product.stock < 1) {
    toast("Produk ini sedang habis.", true);
    return false;
  }
  const existing = cart.find(item => item.id === id);
  if ((existing?.quantity || 0) + quantity > product.stock) {
    toast(`Stok ${product.name} hanya tersisa ${product.stock} item.`, true);
    return false;
  }
  if (!existing && cart.length >= 100) {
    toast("Keranjang mencapai batas 100 jenis produk.", true);
    return false;
  }
  if (existing) existing.quantity += quantity;
  else cart.push({ id: product.id, name: product.name, price: product.price, emoji: product.emoji, quantity });
  renderCart();
  saveState();
  return true;
}
function updateQuantity(id, amount) {
  const item = cart.find(entry => entry.id === id);
  if (!item) return;
  const next = item.quantity + amount;
  if (next < 1) cart = cart.filter(entry => entry.id !== id);
  else {
    const product = products.find(entry => entry.id === id);
    if (product && next > product.stock) {
      toast(`Stok ${product.name} hanya tersisa ${product.stock} item.`, true);
      return;
    }
    item.quantity = next;
  }
  renderCart();
  saveState();
}
function renderCart() {
  const quantity = cart.reduce((sum, item) => sum + item.quantity, 0);
  byId("cartCount").textContent = quantity;
  byId("cartItems").innerHTML = cart.length ? cart.map(item => `
    <div class="cart-row">
      <span class="cart-emoji">${escapeHtml(item.emoji)}</span>
      <span class="cart-item-copy"><strong>${escapeHtml(item.name)}</strong><span class="quantity-control"><button data-quantity="-1" data-id="${escapeHtml(item.id)}" aria-label="Kurangi ${escapeHtml(item.name)}">−</button><span>${item.quantity}</span><button data-quantity="1" data-id="${escapeHtml(item.id)}" aria-label="Tambah ${escapeHtml(item.name)}">+</button><small>${rupiah(item.price)} / item</small></span></span>
      <strong class="cart-line-total">${rupiah(item.price * item.quantity)}</strong>
    </div>`).join("") : '<div class="empty-cart"><span class="empty-cart-icon">⌑</span><strong>Keranjang masih kosong</strong><small>Pilih produk untuk memulai transaksi</small></div>';
  byId("cartItems").querySelectorAll("[data-quantity]").forEach(button => button.addEventListener("click", () => updateQuantity(button.dataset.id, Number(button.dataset.quantity))));
  const totals = getTotals();
  byId("subtotal").textContent = rupiah(totals.subtotal);
  byId("discountAmount").textContent = `− ${rupiah(totals.discount)}`;
  byId("taxAmount").textContent = rupiah(totals.tax);
  byId("totalAmount").textContent = rupiah(totals.total);
  byId("payButtonAmount").textContent = rupiah(totals.total);
  byId("payButton").disabled = cart.length === 0;
  byId("cashInput").value = "";
  updateChange();
}
function renderStats() {
  const today = localDateKey();
  const todayTransactions = transactions.filter(transaction => localDateKey(transaction.date) === today);
  const todayExpenses = expenses.filter(expense => localDateKey(expense.date) === today);
  salesToday = sumTransactions(todayTransactions);
  completedToday = todayTransactions.length;
  soldToday = todayTransactions.reduce((sum, transaction) =>
    sum + transaction.items.reduce((items, item) => items + item.quantity, 0), 0);
  const formatted = rupiah(salesToday);
  const transactionsLabel = `${completedToday} transaksi`;
  const average = completedToday ? rupiah(Math.round(salesToday / completedToday)) : rupiah(0);
  const expensesTotal = sumExpenses(todayExpenses);
  const afterRecordedExpenses = salesToday - expensesTotal;
  for (const id of ["salesStat", "dashboardSales", "reportSales"]) byId(id).textContent = formatted;
  for (const id of ["transactionStat", "dashboardTransactions", "reportTransactions"]) byId(id).textContent = transactionsLabel;
  byId("soldStat").textContent = `${soldToday} item`;
  byId("averageStat").textContent = average;
  byId("dashboardLowStock").textContent = `${products.filter(product => product.stock < 10).length} produk`;
  byId("dashboardNet").textContent = rupiah(afterRecordedExpenses);
  byId("reportExpenses").textContent = rupiah(expensesTotal);
  byId("reportNet").textContent = rupiah(afterRecordedExpenses);
  byId("expenseTodayStat").textContent = rupiah(expensesTotal);
  byId("expenseMonthStat").textContent = rupiah(sumExpenses(expenses.filter(expense => localDateKey(expense.date).slice(0, 7) === today.slice(0, 7))));
  byId("expenseNetStat").textContent = rupiah(afterRecordedExpenses);
  byId("recentTransactions").innerHTML = transactionRows(4);
  byId("reportTransactionsRows").innerHTML = transactionRows();
  renderSalesChart();
  renderCustomers();
  renderExpenses();
}
function transactionRows(limit) {
  const all = transactions.slice().reverse();
  if (!all.length) return '<tr><td class="empty-row" colspan="7">Belum ada transaksi baru. Mulai transaksi dari menu Kasir.</td></tr>';
  return all.slice(0, limit || all.length).map(transaction => `<tr><td>${escapeHtml(transaction.id)}</td><td>${escapeHtml(transaction.time)}</td><td>${escapeHtml(customerNameForTransaction(transaction))}</td><td>${transaction.items.length} jenis produk</td><td>${escapeHtml(transaction.method)}</td><td>${rupiah(transaction.total)}</td><td><span class="status-pill">Berhasil</span></td></tr>`).join("");
}
function renderBestSellers() {
  const sold = new Map();
  for (const transaction of transactions) {
    for (const item of transaction.items) {
      const current = sold.get(item.id) || { name: item.name, quantity: 0, revenue: 0 };
      current.quantity += item.quantity;
      current.revenue += item.price * item.quantity;
      sold.set(item.id, current);
    }
  }
  const best = [...sold.entries()].sort((left, right) => right[1].quantity - left[1].quantity).slice(0, 4);
  byId("bestSellerList").innerHTML = best.length ? best.map(([id, item]) => {
    const product = products.find(entry => entry.id === id);
    return `<div class="seller-row"><span class="seller-emoji">${escapeHtml(product?.emoji || "◇")}</span><span class="seller-copy"><strong>${escapeHtml(item.name)}</strong><small>${item.quantity} item terjual</small></span><span class="seller-value">${rupiah(item.revenue)}</span></div>`;
  }).join("") : '<p class="empty-row">Belum ada penjualan tercatat.</p>';
}
function openCustomerEditor(customerId = null) {
  const customer = customerId ? customers.find(entry => entry.id === customerId) : null;
  if (customerId && !customer) {
    toast("Pelanggan tidak ditemukan.", true);
    return;
  }
  editingCustomerId = customer?.id || null;
  byId("customerForm").reset();
  byId("customerModalTitle").textContent = customer ? "Edit pelanggan" : "Tambah pelanggan";
  byId("customerModalSubtitle").textContent = customer
    ? "Perubahan nama akan ikut diperbarui pada riwayat transaksi terkait."
    : "Simpan nama dan nomor telepon untuk transaksi berikutnya.";
  byId("customerForm").querySelector('button[type="submit"]').innerHTML = customer ? "Simpan perubahan <span>→</span>" : "Simpan pelanggan <span>→</span>";
  if (customer) {
    byId("customerNameInput").value = customer.name;
    byId("customerPhoneInput").value = customer.phone;
  }
  byId("customerModal").hidden = false;
  byId("customerNameInput").focus();
}
function closeCustomerEditor() {
  byId("customerModal").hidden = true;
  editingCustomerId = null;
}
function renderSalesChart() {
  const days = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - offset);
    const key = localDateKey(date);
    const total = sumTransactions(transactions.filter(transaction => localDateKey(transaction.date) === key));
    days.push({ date, key, total });
  }
  const max = Math.max(1, ...days.map(day => day.total));
  const points = days.map((day, index) => ({
    x: 18 + index * (722 / 6),
    y: 202 - (day.total / max) * 160,
    ...day
  }));
  const line = points.map((point, index) => `${index ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
  const chart = document.querySelector(".sales-chart");
  chart.querySelector(".chart-area").setAttribute("d", `${line} L740 202 L18 202 Z`);
  chart.querySelector(".chart-line").setAttribute("d", line);
  chart.querySelector(".chart-points").innerHTML = points.map(point => `<circle cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}" r="4"><title>${escapeHtml(new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short" }).format(point.date))}: ${rupiah(point.total)}</title></circle>`).join("");
  document.querySelector(".chart-x-labels").innerHTML = points.map(point => `<span>${escapeHtml(new Intl.DateTimeFormat("id-ID", { weekday: "short" }).format(point.date))}</span>`).join("");
  const step = max / 3;
  document.querySelector(".chart-y-labels").innerHTML = [3, 2, 1, 0].map(level => `<span>${rupiah(Math.round(step * level))}</span>`).join("");
  chart.setAttribute("aria-label", `Grafik penjualan 7 hari terakhir, total ${rupiah(sumTransactions(transactions.filter(transaction => localDateKey(transaction.date) >= points[0].key)))}`);
}

function renderCustomers() {
  const query = byId("customerSearch").value.trim().toLocaleLowerCase("id-ID");
  const matching = customers.filter(customer =>
    `${customer.name} ${customer.phone}`.toLocaleLowerCase("id-ID").includes(query)
  );
  const rows = matching.map(customer => {
    const history = transactions.filter(transaction => transaction.customerId === customer.id);
    const spending = sumTransactions(history);
    return `<tr><td>${escapeHtml(customer.name)}</td><td>${escapeHtml(customer.phone || "—")}</td><td>${history.length}</td><td>${rupiah(spending)}</td><td><div class="inventory-actions"><button class="inventory-action" data-edit-customer="${escapeHtml(customer.id)}" aria-label="Edit pelanggan ${escapeHtml(customer.name)}">Edit</button><button class="inventory-action delete-action" data-delete-customer="${escapeHtml(customer.id)}" aria-label="Hapus pelanggan ${escapeHtml(customer.name)}">Hapus</button></div></td></tr>`;
  }).join("");
  byId("customerRows").innerHTML = rows || '<tr><td class="empty-row" colspan="5">Belum ada pelanggan tersimpan.</td></tr>';
  byId("customerCountStat").textContent = `${customers.length} pelanggan`;
  const linkedTransactions = transactions.filter(transaction => customers.some(customer => customer.id === transaction.customerId));
  byId("customerTransactionStat").textContent = `${linkedTransactions.length} transaksi`;
  byId("customerSalesStat").textContent = rupiah(sumTransactions(linkedTransactions));
  byId("activeCustomerStat").textContent = `${new Set(linkedTransactions.map(transaction => transaction.customerId)).size} orang`;
  byId("customerRows").querySelectorAll("[data-edit-customer]").forEach(button => button.addEventListener("click", () => openCustomerEditor(button.dataset.editCustomer)));
  byId("customerRows").querySelectorAll("[data-delete-customer]").forEach(button => button.addEventListener("click", () => {
    const customer = customers.find(entry => entry.id === button.dataset.deleteCustomer);
    if (!customer || !window.confirm(`Hapus data pelanggan ${customer.name}? Riwayat transaksi tetap tersimpan.`)) return;
    customers = customers.filter(entry => entry.id !== customer.id);
    if (selectedCustomerId === customer.id) selectedCustomerId = "";
    renderAll();
    saveState();
  }));
  const select = byId("checkoutCustomer");
  const validSelection = customers.some(customer => customer.id === selectedCustomerId);
  if (!validSelection) selectedCustomerId = "";
  select.innerHTML = `<option value="">Pelanggan umum</option>${customers.map(customer => `<option value="${escapeHtml(customer.id)}">${escapeHtml(customer.name)}</option>`).join("")}`;
  select.value = selectedCustomerId;
}

function renderExpenses() {
  const ordered = expenses.slice().sort((left, right) => right.date.localeCompare(left.date));
  byId("expenseRows").innerHTML = ordered.length ? ordered.map(expense => `<tr>
    <td>${escapeHtml(new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(new Date(expense.date)))}</td>
    <td>${escapeHtml(expense.name)}</td><td>${escapeHtml(expense.category)}</td><td>${rupiah(expense.amount)}</td>
    <td><button class="row-menu" data-delete-expense="${escapeHtml(expense.id)}" aria-label="Hapus pengeluaran ${escapeHtml(expense.name)}">×</button></td>
  </tr>`).join("") : '<tr><td class="empty-row" colspan="5">Belum ada pengeluaran tercatat.</td></tr>';
  byId("expenseRows").querySelectorAll("[data-delete-expense]").forEach(button => button.addEventListener("click", () => {
    const expense = expenses.find(entry => entry.id === button.dataset.deleteExpense);
    if (!expense || !window.confirm(`Hapus pengeluaran ${expense.name} sebesar ${rupiah(expense.amount)}?`)) return;
    expenses = expenses.filter(entry => entry.id !== expense.id);
    renderStats();
    saveState();
  }));
  byId("expenseCountStat").textContent = `${expenses.length} catatan`;
}
function openProductEditor(productId = null) {
  const product = productId ? products.find(entry => entry.id === productId) : null;
  if (productId && !product) {
    toast("Produk tidak ditemukan.", true);
    return;
  }
  editingProductId = product?.id || null;
  byId("productForm").reset();
  byId("productModalTitle").textContent = product ? "Edit produk" : "Tambah produk";
  byId("productModalSubtitle").textContent = product ? "Perbarui nama, kategori, harga, dan jumlah stok produk." : "Masukkan detail produk baru ke katalog.";
  byId("productStockLabel").textContent = product ? "Jumlah stok" : "Stok awal";
  byId("productForm").querySelector('button[type="submit"]').innerHTML = product ? "Simpan perubahan <span>→</span>" : "Simpan produk <span>→</span>";
  byId("productImageFile").value = "";
  byId("removeProductImage").checked = false;
  byId("removeProductImageLabel").hidden = !(product?.imageUrl || product?.localImageId);
  byId("productImageStatus").textContent = product?.imageUrl || product?.localImageId
    ? "Foto produk saat ini tersimpan di toko."
    : "Foto akan disimpan bersama data produk.";
  byId("productImagePreview").innerHTML = productImageMarkup(product, "product-image-preview-photo") || escapeHtml(product?.emoji || "📦");
  if (product) {
    byId("newProductName").value = product.name;
    byId("newProductCategory").value = product.category;
    byId("newProductPrice").value = String(product.price);
    byId("newProductStock").value = String(product.stock);
  }
  byId("productModal").hidden = false;
  byId("newProductName").focus();
}
function closeProductEditor() {
  byId("productModal").hidden = true;
  editingProductId = null;
  if (productImagePreviewUrl) URL.revokeObjectURL(productImagePreviewUrl);
  productImagePreviewUrl = "";
}
function closeStockEditor() {
  byId("stockModal").hidden = true;
  stockProductId = null;
}
function openStockEditor(productId) {
  const product = products.find(entry => entry.id === productId);
  if (!product) {
    toast("Produk tidak ditemukan.", true);
    return;
  }
  stockProductId = product.id;
  byId("stockProductName").textContent = product.name;
  byId("stockCurrentValue").textContent = `${product.stock} item`;
  byId("stockAction").value = "in";
  byId("stockQuantityInput").value = "";
  updateStockActionLabel();
  updateStockPreview();
  byId("stockModal").hidden = false;
  byId("stockQuantityInput").focus();
}
function updateStockActionLabel() {
  const action = byId("stockAction").value;
  const label = {
    in: "Jumlah stok masuk",
    out: "Jumlah stok keluar",
    set: "Jumlah stok aktual"
  }[action];
  byId("stockQuantityLabel").firstChild.textContent = label;
  byId("stockQuantityInput").min = action === "set" ? "0" : "1";
  byId("stockQuantityInput").placeholder = action === "set" ? "Contoh: 25" : "Contoh: 10";
  updateStockPreview();
}
function stockTarget(product, action, quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < (action === "set" ? 0 : 1)) return null;
  if (action === "in") {
    const target = product.stock + quantity;
    return Number.isSafeInteger(target) ? target : null;
  }
  if (action === "out") return quantity <= product.stock ? product.stock - quantity : null;
  return action === "set" ? quantity : null;
}
function updateStockPreview() {
  const product = products.find(entry => entry.id === stockProductId);
  if (!product) return;
  const input = byId("stockQuantityInput");
  const quantity = input.value === "" ? NaN : Number(input.value);
  const target = stockTarget(product, byId("stockAction").value, quantity);
  const reserved = cart.find(item => item.id === product.id)?.quantity || 0;
  let message;
  if (target === null) {
    message = byId("stockAction").value === "out" && Number.isSafeInteger(quantity) && quantity > product.stock
      ? "Stok keluar tidak boleh melebihi stok yang tersedia."
      : "Masukkan jumlah stok yang valid.";
  } else if (target < reserved) {
    message = `Stok tidak boleh kurang dari ${reserved} item yang sedang ada di keranjang.`;
  } else {
    message = `Stok setelah perubahan: ${target} item`;
  }
  byId("stockPreview").textContent = message;
  byId("stockPreview").classList.toggle("stock-preview-error", target === null || target < reserved);
  return target !== null && target >= reserved;
}
function deleteProduct(productId) {
  const product = products.find(entry => entry.id === productId);
  if (!product) {
    toast("Produk tidak ditemukan.", true);
    return;
  }
  if (cart.some(item => item.id === product.id)) {
    toast("Produk ini masih ada di keranjang kasir. Keluarkan produk sebelum menghapus.", true);
    return;
  }
  if (!window.confirm(`Hapus produk ${product.name}? Riwayat transaksi yang sudah selesai tetap tersimpan.`)) return;
  products = products.filter(entry => entry.id !== product.id);
  renderAll();
  saveState();
  const imageReference = product.localImageId || product.imagePath;
  if (imageReference) {
    void window.NusaKasir.persistAdminWorkspace().then(() => window.NusaKasir.deleteProductImage(imageReference)).catch(error => {
      console.error("Deleted product image cleanup failed:", error);
      toast(`Produk terhapus, tetapi foto lama belum dapat dihapus: ${error.message}`, true);
    });
  }
  toast(`Produk ${product.name} berhasil dihapus.`);
}
function renderInventory() {
  const query = byId("inventorySearch").value.trim().toLocaleLowerCase("id-ID");
  const matching = products.filter(product => `${product.name} ${product.category}`.toLocaleLowerCase("id-ID").includes(query));
  byId("inventoryRows").innerHTML = matching.map(product => `<tr>
    <td><span class="inventory-product"><span class="inventory-product-art">${productImageMarkup(product, "inventory-product-photo") || escapeHtml(product.emoji)}</span><span><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.id.toUpperCase())}</small></span></span></td>
    <td>${escapeHtml(product.category)}</td><td>${rupiah(product.price)}</td><td>${product.stock} item</td>
    <td><span class="${product.stock < 10 ? "stock-low" : "stock-good"}">${product.stock < 10 ? "● Stok menipis" : "● Tersedia"}</span></td>
    <td><div class="inventory-actions">
      <button class="inventory-action stock-action" data-adjust-stock="${escapeHtml(product.id)}" aria-label="Atur stok ${escapeHtml(product.name)}">Stok</button>
      <button class="inventory-action" data-edit-product="${escapeHtml(product.id)}" aria-label="Edit ${escapeHtml(product.name)}">Edit</button>
      <button class="inventory-action delete-action" data-delete-product="${escapeHtml(product.id)}" aria-label="Hapus ${escapeHtml(product.name)}">Hapus</button>
    </div></td>
  </tr>`).join("") || '<tr><td class="empty-row" colspan="6">Tidak ada produk yang cocok.</td></tr>';
  byId("inventoryRows").querySelectorAll("[data-adjust-stock]").forEach(button => button.addEventListener("click", () => openStockEditor(button.dataset.adjustStock)));
  byId("inventoryRows").querySelectorAll("[data-edit-product]").forEach(button => button.addEventListener("click", () => openProductEditor(button.dataset.editProduct)));
  byId("inventoryRows").querySelectorAll("[data-delete-product]").forEach(button => button.addEventListener("click", () => deleteProduct(button.dataset.deleteProduct)));
  byId("productTotal").textContent = `${products.length} produk`;
  byId("stockTotal").textContent = `${products.reduce((sum, product) => sum + product.stock, 0)} item`;
  byId("categoryTotal").textContent = `${new Set(products.map(product => product.category)).size} kategori`;
  byId("lowStockTotal").textContent = `${products.filter(product => product.stock < 10).length} produk`;
}
function renderCustomerCategories() {
  const usedCategories = categories.filter(category => category === "Semua" || customerProducts.some(product => product.category === category));
  if (!usedCategories.includes(customerCategory)) customerCategory = "Semua";
  byId("customerCategoryTabs").innerHTML = usedCategories.map(category =>
    `<button class="category-tab${category === customerCategory ? " active" : ""}" data-customer-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`
  ).join("");
  byId("customerCategoryTabs").querySelectorAll("[data-customer-category]").forEach(button => button.addEventListener("click", () => {
    customerCategory = button.dataset.customerCategory;
    renderCustomerCategories();
    renderCustomerMenu();
  }));
}
function renderCustomerMenu() {
  const query = byId("customerProductSearch").value.trim().toLocaleLowerCase("id-ID");
  const matching = customerProducts.filter(product =>
    (customerCategory === "Semua" || product.category === customerCategory) &&
    `${product.name} ${product.category}`.toLocaleLowerCase("id-ID").includes(query)
  );
  byId("customerCatalogCount").textContent = customerModeReady || localCustomerCatalogEnabled
    ? `${customerProducts.length} menu tersedia`
    : `${customerProducts.length} menu contoh`;
  byId("customerProductGrid").innerHTML = matching.length ? matching.map(product => `
    <article class="customer-product-card">
      <div class="customer-product-art">${productImageMarkup(product, "customer-product-photo") || `<span>${escapeHtml(product.emoji)}</span>`}<small>${product.stock ? `${product.stock} tersedia` : "Habis"}</small></div>
      <div class="customer-product-copy"><span>${escapeHtml(product.category)}</span><strong>${escapeHtml(product.name)}</strong><div><b>${rupiah(product.price)}</b><button type="button" data-customer-add="${escapeHtml(product.id)}" ${product.stock < 1 ? "disabled" : ""} aria-label="Tambah ${escapeHtml(product.name)}">${product.stock ? "+" : "−"}</button></div></div>
      ${customerCatalogManagementEnabled ? `<div class="customer-product-admin-actions"><button type="button" data-customer-edit="${escapeHtml(product.id)}">Edit</button><button type="button" class="delete-action" data-customer-delete="${escapeHtml(product.id)}">Hapus</button></div>` : ""}
    </article>`).join("") : `<div class="no-products">${customerProducts.length
      ? "Menu tidak ditemukan."
      : customerModeReady
        ? "Katalog online masih kosong. Admin perlu masuk dan menyinkronkan produk toko."
        : localCustomerCatalogEnabled
          ? "Belum ada produk. Tambahkan produk melalui menu Produk & stok."
        : "Menu belum tersedia. Silakan kembali lagi nanti."}</div>`;
  byId("customerProductGrid").querySelectorAll("[data-customer-add]").forEach(button => button.addEventListener("click", () => addCustomerProduct(button.dataset.customerAdd)));
  byId("customerProductGrid").querySelectorAll("[data-customer-edit]").forEach(button => button.addEventListener("click", () => openProductEditor(button.dataset.customerEdit)));
  byId("customerProductGrid").querySelectorAll("[data-customer-delete]").forEach(button => button.addEventListener("click", () => deleteProduct(button.dataset.customerDelete)));
}
function setCustomerCatalogManagementEnabled(enabled) {
  customerCatalogManagementEnabled = Boolean(enabled) && localCustomerCatalogEnabled;
  byId("customerAddProductButton").hidden = !customerCatalogManagementEnabled;
  byId("customerAdminHint").textContent = localCustomerCatalogEnabled
    ? "CRUD aktif · tersimpan di browser ini"
    : "Katalog online hanya dapat diubah admin";
  renderCustomerMenu();
}
function addCustomerProduct(id) {
  const product = customerProducts.find(item => item.id === id);
  if (!product || product.stock < 1) return;
  const item = customerCart.find(entry => entry.id === id);
  if ((item?.quantity || 0) >= product.stock) {
    toast(`Stok ${product.name} yang tercatat hanya ${product.stock} item.`, true);
    return;
  }
  if (!item && customerCart.length >= 30) {
    toast("Pesanan maksimal 30 jenis menu.", true);
    return;
  }
  if (item) item.quantity += 1;
  else customerCart.push({ id: product.id, name: product.name, price: product.price, emoji: product.emoji, quantity: 1 });
  renderCustomerCart();
}
function updateCustomerQuantity(id, amount) {
  const item = customerCart.find(entry => entry.id === id);
  if (!item) return;
  const product = customerProducts.find(entry => entry.id === id);
  const next = item.quantity + amount;
  if (next < 1) customerCart = customerCart.filter(entry => entry.id !== id);
  else if (product && next <= product.stock) item.quantity = next;
  else {
    toast(`Stok ${item.name} yang tercatat tidak mencukupi.`, true);
    return;
  }
  renderCustomerCart();
}
function renderCustomerCart() {
  const quantity = customerCart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = customerCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  byId("customerCartCount").textContent = String(quantity);
  byId("customerOrderTotal").textContent = rupiah(subtotal);
  byId("customerSubmitOrder").disabled = !customerWhatsAppNumber || customerCart.length === 0;
  byId("customerSubmitOrder").innerHTML = 'Pesan via WhatsApp <span>→</span>';
  byId("customerOrderDisclaimer").textContent = "WhatsApp akan terbuka dengan detail pesanan. Periksa lalu tekan Kirim untuk mengirimkannya ke toko.";
  byId("customerCartItems").innerHTML = customerCart.length ? customerCart.map(item => `
    <div class="customer-cart-row"><span>${escapeHtml(item.emoji)}</span><div><strong>${escapeHtml(item.name)}</strong><small>${rupiah(item.price)} / item</small><span class="quantity-control"><button type="button" data-customer-quantity="-1" data-id="${escapeHtml(item.id)}" aria-label="Kurangi ${escapeHtml(item.name)}">−</button><b>${item.quantity}</b><button type="button" data-customer-quantity="1" data-id="${escapeHtml(item.id)}" aria-label="Tambah ${escapeHtml(item.name)}">+</button></span></div><strong>${rupiah(item.price * item.quantity)}</strong></div>`).join("") : '<div class="empty-cart"><span class="empty-cart-icon">⌑</span><strong>Belum ada pilihan</strong><small>Pilih menu untuk mulai memesan</small></div>';
  byId("customerCartItems").querySelectorAll("[data-customer-quantity]").forEach(button => button.addEventListener("click", () =>
    updateCustomerQuantity(button.dataset.id, Number(button.dataset.customerQuantity))
  ));
}
function openCustomerStore() {
  syncLocalCustomerCatalog();
}
function setLocalCustomerCatalogEnabled(enabled) {
  localCustomerCatalogEnabled = Boolean(enabled);
  if (!localCustomerCatalogEnabled) return;
  syncLocalCustomerCatalog();
  void loadLocalProductImages().catch(error => {
    console.error("Local customer catalog images could not be loaded:", error);
    toast(`Foto menu lokal gagal dimuat: ${error.message}`, true);
  });
}
function syncLocalCustomerCatalog() {
  if (!localCustomerCatalogEnabled) {
    renderCustomerCategories();
    renderCustomerMenu();
    renderCustomerCart();
    return;
  }
  customerProducts = products.map(product => ({ ...product }));
  const productsById = new Map(customerProducts.map(product => [product.id, product]));
  customerCart = customerCart.flatMap(item => {
    const product = productsById.get(item.id);
    if (!product || product.stock < 1) return [];
    return [{
      ...item,
      name: product.name,
      price: product.price,
      emoji: product.emoji,
      quantity: Math.min(item.quantity, product.stock)
    }];
  });
  renderCustomerCategories();
  renderCustomerMenu();
  renderCustomerCart();
}
function setPublicProducts(source, configured) {
  const incoming = Array.isArray(source) ? source : isRecord(source) ? Object.values(source) : [];
  const valid = incoming.filter(validProduct);
  if (valid.length !== incoming.length) {
    console.error(`Skipped ${incoming.length - valid.length} invalid product record(s) in the public Firebase catalog.`);
  }
  customerProducts = valid.map(product => ({ ...product }));
  customerModeReady = Boolean(configured);
  openCustomerStore();
}
function setCustomerModeReady(ready) {
  customerModeReady = Boolean(ready);
  renderCustomerMenu();
  renderCustomerCart();
}
function setCustomerWhatsAppNumber(value) {
  const number = String(value || "").replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(number)) {
    customerWhatsAppNumber = "";
    console.error("Store WhatsApp number must include a valid international country code.");
  } else {
    customerWhatsAppNumber = number;
  }
  renderCustomerCart();
}
function setCustomerCatalogError(message) {
  customerProducts = [];
  customerModeReady = false;
  byId("customerCatalogCount").textContent = "Katalog tidak tersedia";
  byId("customerProductGrid").innerHTML = `<div class="no-products">${escapeHtml(message)}</div>`;
  renderCustomerCart();
}
function setView(name) {
  const view = document.getElementById(`view-${name}`);
  if (!view) return;
  document.querySelectorAll(".view").forEach(section => section.classList.toggle("active", section === view));
  document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.view === name));
  byId("crumbLabel").textContent = { dashboard: "Dashboard", kasir: "Kasir", etalase3d: "Etalase 3D", produk: "Produk & Stok", pelanggan: "Pelanggan", pengeluaran: "Pengeluaran", laporan: "Laporan" }[name];
  if (name === "dashboard") {
    renderStats();
    renderBestSellers();
  }
  if (name === "produk") renderInventory();
  if (name === "etalase3d") renderShowcase();
  if (name === "pelanggan") renderCustomers();
  if (name === "pengeluaran") renderExpenses();
  if (name === "laporan") renderStats();
  byId("sidebar").classList.remove("mobile-open");
}
function updateChange() {
  const input = byId("cashInput");
  if (!input) return;
  const received = Number(input.value.replace(/[^\d]/g, "")) || 0;
  const total = getTotals().total;
  const change = Math.max(0, received - total);
  byId("changeAmount").textContent = rupiah(change);
  byId("changeLine").classList.toggle("positive", received >= total && received > 0);
}
function showPayment() {
  if (!cart.length) return;
  byId("modalTotal").textContent = rupiah(getTotals().total);
  byId("paymentModal").hidden = false;
  setPaymentMethod(selectedMethod);
  if (selectedMethod === "Tunai") byId("cashInput").focus();
}
function setPaymentMethod(method) {
  selectedMethod = method;
  document.querySelectorAll(".payment-method").forEach(button => button.classList.toggle("selected", button.dataset.method === method));
  byId("cashLabel").hidden = method !== "Tunai";
  byId("changeLine").hidden = method !== "Tunai";
  byId("manualPaymentConfirm").hidden = method === "Tunai";
  byId("paymentReceivedConfirm").checked = false;
  byId("finishPayment").disabled = method !== "Tunai";
}
function completePayment() {
  if (selectedMethod !== "Tunai" && !byId("paymentReceivedConfirm").checked) {
    toast("Pastikan pembayaran diterima sebelum mencatat transaksi.", true);
    return;
  }
  const totals = getTotals();
  const received = Number(byId("cashInput").value.replace(/[^\d]/g, "")) || 0;
  if (selectedMethod === "Tunai" && received < totals.total) {
    toast("Jumlah uang yang diterima belum mencukupi total pembayaran.", true);
    byId("cashInput").focus();
    return;
  }
  const customer = customers.find(entry => entry.id === selectedCustomerId);
  const transaction = {
    id: `AK-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${String(completedToday + 1).padStart(3, "0")}`,
    time: formatTime(),
    date: new Date().toISOString(),
    method: selectedMethod,
    customerId: customer?.id || "",
    customerName: customer?.name || "Pelanggan umum",
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    received: selectedMethod === "Tunai" ? received : totals.total,
    change: selectedMethod === "Tunai" ? received - totals.total : 0,
    items: cart.map(item => ({ ...item }))
  };
  transaction.items.forEach(item => {
    const product = products.find(entry => entry.id === item.id);
    if (product) product.stock = Math.max(0, product.stock - item.quantity);
  });
  transactions.push(transaction);
  completedToday += 1;
  salesToday += transaction.total;
  soldToday += transaction.items.reduce((sum, item) => sum + item.quantity, 0);
  lastReceipt = transaction;
  discount = 0;
  cart = [];
  selectedCustomerId = "";
  byId("paymentModal").hidden = true;
  renderAll();
  saveState();
  renderReceipt(transaction);
  byId("receiptModal").hidden = false;
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(`Pembayaran berhasil. Terima kasih sudah berbelanja di ${STORE_NAME}.`);
    utterance.lang = "id-ID";
    window.speechSynthesis.speak(utterance);
  }
}
function renderReceipt(transaction) {
  byId("receiptPaper").innerHTML = `
    <div class="receipt-brand"><img src="assets/mang-ujang-logo.svg" alt=""><strong>MANG UJANG PADAHERANG</strong></div><p class="receipt-address">Batagor &amp; Siomay Bandung<br>Mie ayam • batagor • siomay<br>Pusat Padaherang, Kabupaten Pangandaran, Jawa Barat</p><hr class="receipt-rule">
    <p class="receipt-meta">No. ${escapeHtml(transaction.id)}<br>${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(transaction.date))}<br>Kasir: ${escapeHtml(activeCashierName)}<br>Pelanggan: ${escapeHtml(customerNameForTransaction(transaction))}</p><hr class="receipt-rule">
    ${transaction.items.map(item => `<div class="receipt-item-line"><span>${escapeHtml(item.name)}<br>${item.quantity} × ${rupiah(item.price)}</span><span>${rupiah(item.price * item.quantity)}</span></div>`).join("")}
    <hr class="receipt-rule"><div class="receipt-total-line"><span>Subtotal</span><span>${rupiah(transaction.subtotal)}</span></div>
    ${transaction.discount ? `<div class="receipt-total-line"><span>Diskon</span><span>− ${rupiah(transaction.discount)}</span></div>` : ""}
    <div class="receipt-total-line"><span>Pajak (belum diatur)</span><span>${rupiah(transaction.tax)}</span></div><div class="receipt-total-line"><span>TOTAL</span><span>${rupiah(transaction.total)}</span></div>
    <hr class="receipt-rule"><div class="receipt-total-line"><span>${escapeHtml(transaction.method)}</span><span>${rupiah(transaction.received)}</span></div>
    ${transaction.method === "Tunai" ? `<div class="receipt-total-line"><span>Kembalian</span><span>${rupiah(transaction.change)}</span></div>` : ""}
    <p class="receipt-thanks">Simpan struk ini sebagai bukti transaksi.<br>Semoga harimu menyenangkan! ✧</p>`;
}
function downloadReceipt() {
  if (!lastReceipt) return;
  const plain = [
    "       MANG UJANG PADAHERANG",
    "    Batagor & Siomay Bandung",
    "    Mie ayam, batagor, dan siomay",
    "    Pusat Padaherang, Kab. Pangandaran",
    "    Jawa Barat",
    "",
    `No. ${lastReceipt.id}`,
    `${new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(new Date(lastReceipt.date))}`,
    `Kasir: ${activeCashierName}`,
    `Pelanggan: ${customerNameForTransaction(lastReceipt)}`,
    "----------------------------------------",
    ...lastReceipt.items.flatMap(item => [item.name, `  ${item.quantity} x ${rupiah(item.price)}          ${rupiah(item.price * item.quantity)}`]),
    "----------------------------------------",
    `Subtotal                 ${rupiah(lastReceipt.subtotal)}`,
    ...(lastReceipt.discount ? [`Diskon                   - ${rupiah(lastReceipt.discount)}`] : []),
    `Pajak (belum diatur)     ${rupiah(lastReceipt.tax)}`,
    `TOTAL                    ${rupiah(lastReceipt.total)}`,
    `${lastReceipt.method}                 ${rupiah(lastReceipt.received)}`,
    ...(lastReceipt.method === "Tunai" ? [`Kembalian                ${rupiah(lastReceipt.change)}`] : []),
    "",
    "     Terima kasih telah berbelanja!",
    "        Semoga harimu menyenangkan"
  ].join("\n");
  const url = URL.createObjectURL(new Blob([plain], { type: "text/plain;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `struk-${lastReceipt.id}.txt`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Struk berhasil diunduh.");
}
function addMessage(text, kind, showMapLink = false) {
  const bubble = document.createElement("div");
  bubble.className = `chat-message ${kind === "user" ? "user-message" : "assistant-message"}`;
  bubble.textContent = text;
  if (showMapLink) {
    const mapActions = document.createElement("span");
    mapActions.className = "assistant-map-actions";
    for (const action of [
      { href: STORE_MAPS_URL, label: "Lihat peta ↗" },
      { href: STORE_DIRECTIONS_URL, label: "Petunjuk arah ↗" }
    ]) {
      const mapLink = document.createElement("a");
      mapLink.className = "assistant-map-link";
      mapLink.href = action.href;
      mapLink.target = "_blank";
      mapLink.rel = "noopener noreferrer";
      mapLink.textContent = action.label;
      mapActions.append(mapLink);
    }
    bubble.append(document.createElement("br"), mapActions);
  }
  byId("chatMessages").append(bubble);
  byId("chatMessages").scrollTop = byId("chatMessages").scrollHeight;
}
function customerAssistantReply(message) {
  const text = message.toLocaleLowerCase("id-ID");
  const mentionedProduct = customerProducts.find(product => text.includes(product.name.toLocaleLowerCase("id-ID")));
  let reply;
  let showMapLink = false;
  if (/(cuaca|hujan|suhu|temperatur|angin)/.test(text)) {
    const temperature = byId("customerWeatherTemperature").textContent;
    const condition = byId("customerWeatherCondition").textContent;
    const forecastTime = byId("customerWeatherForecastTime").textContent;
    const currentTime = `${formatStoreClock()} WIB`;
    reply = temperature.includes("--") || condition.includes("Memuat") || condition.includes("tidak tersedia")
      ? `Sekarang pukul ${currentTime} di Padaherang, tetapi prakiraan cuaca belum tersedia. Silakan coba tombol Perbarui pada kartu cuaca.`
      : `Sekarang pukul ${currentTime} di Padaherang. Prakiraan cuaca: ${condition}, ${temperature}. ${forecastTime}.`;
  } else if (/(tambah|pesan|ambil|beli|masukkan)/.test(text)) {
    const product = customerProducts.find(item => text.includes(item.name.toLocaleLowerCase("id-ID")));
    if (!product) {
      reply = "Aku belum menemukan nama menu itu. Coba sebutkan nama yang tampil di katalog, misalnya “tambah Mie Gacoan”.";
    } else {
      const requested = Math.max(1, Number(text.match(/\b(\d+)\b/)?.[1] || 1));
      const current = customerCart.find(item => item.id === product.id)?.quantity || 0;
      if (product.stock < 1 || requested + current > product.stock) {
        reply = `Maaf, stok ${product.name} yang tersedia saat ini ${Math.max(0, product.stock - current)} item.`;
      } else {
        for (let quantity = 0; quantity < requested; quantity += 1) addCustomerProduct(product.id);
        const total = customerCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
        reply = `${requested} ${product.name} sudah ditambahkan ke pesanan. Perkiraan total sekarang ${rupiah(total)}.`;
      }
    }
  } else if (mentionedProduct) {
    reply = mentionedProduct.stock > 0
      ? `Ada! ${mentionedProduct.name} masih tersedia. Stok tercatat ${mentionedProduct.stock} item, harga ${rupiah(mentionedProduct.price)}. Mau aku tambahkan ke pesananmu?`
      : `Maaf, ${mentionedProduct.name} sedang habis menurut stok yang tercatat. Coba pilih menu lain, ya.`;
  } else if (/(jam|tanggal|waktu|hari ini)/.test(text)) {
    const now = new Date();
    reply = `Sekarang ${formatStoreDate(now)}, pukul ${formatStoreClock(now)} WIB di Padaherang, Jawa Barat.`;
  } else if (/(total|berapa|belanja|keranjang|pesanan)/.test(text)) {
    const count = customerCart.reduce((sum, item) => sum + item.quantity, 0);
    const total = customerCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    reply = count
      ? `Perkiraan total pesananmu ${rupiah(total)} untuk ${count} item.`
      : "Keranjangmu masih kosong. Pilih menu di katalog atau minta aku menambahkan menu.";
  } else if (/(menu|produk|tersedia|favorit)/.test(text)) {
    const available = customerProducts.filter(product => product.stock > 0);
    reply = available.length
      ? `Menu yang tersedia: ${available.map(product => `${product.name} (${rupiah(product.price)})`).join(", ")}.`
      : "Menu belum tersedia saat ini.";
  } else if (/(lokasi|alamat|peta|google maps|rute|arah|mang ujang|pusat padaherang)/.test(text)) {
    reply = `${STORE_NAME} berada di Padaherang, Kabupaten Pangandaran. Pin peta mengikuti tautan yang dibagikan dan belum dipastikan sebagai alamat jalan persis.`;
    showMapLink = true;
  } else if (/(halo|hai|hi|selamat)/.test(text)) {
    reply = `Halo! Selamat datang di ${STORE_NAME}. Kamu bisa tanya menu, total pesanan, cuaca Padaherang, atau lokasi toko.`;
  } else {
    reply = "Aku bisa bantu cek menu dan total pesanan, prakiraan cuaca Padaherang, jam dan tanggal, atau peta toko. Coba ketik “menu tersedia” atau “tunjukkan lokasi Mang Ujang”.";
  }
  addMessage(reply, "assistant", showMapLink);
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(reply);
    utterance.lang = "id-ID";
    window.speechSynthesis.speak(utterance);
  }
}
function assistantReply(message) {
  if (document.body.classList.contains("customer-mode")) {
    customerAssistantReply(message);
    return;
  }
  const text = message.toLocaleLowerCase("id-ID");
  let reply;
  let showMapLink = false;
  if (/(cuaca|hujan|suhu|temperatur|angin)/.test(text)) {
    const temperature = byId("weatherTemperature").textContent;
    const condition = byId("weatherCondition").textContent;
    const forecastTime = byId("weatherForecastTime").textContent;
    const currentTime = `${formatStoreClock()} WIB`;
    reply = temperature.includes("--") || condition.includes("Memuat") || condition.includes("tidak tersedia")
      ? `Sekarang pukul ${currentTime} di Padaherang, tetapi prakiraan cuaca belum tersedia. Silakan tekan Perbarui pada panel cuaca.`
      : `Sekarang pukul ${currentTime} di Padaherang. Prakiraan cuaca: ${condition}, ${temperature}. ${forecastTime}.`;
  } else if (/(jam|tanggal|waktu|hari ini)/.test(text)) {
    const now = new Date();
    reply = `Sekarang ${formatStoreDate(now)}, pukul ${formatStoreClock(now)} WIB di Padaherang, Jawa Barat.`;
  } else if (/(total|berapa|belanja|keranjang)/.test(text)) {
    const totals = getTotals();
    reply = cart.length ? `Total belanja saat ini ${rupiah(totals.total)}. Ada ${cart.reduce((sum, item) => sum + item.quantity, 0)} item dalam keranjang.` : "Keranjang belanjamu masih kosong. Pilih menu di katalog dulu, ya.";
  } else if (/(terlaris|favorit|paling laku)/.test(text)) {
    const sold = new Map();
    for (const transaction of transactions) {
      for (const item of transaction.items) sold.set(item.id, (sold.get(item.id) || 0) + item.quantity);
    }
    const [bestId, quantity] = [...sold.entries()].sort((left, right) => right[1] - left[1])[0] || [];
    const best = products.find(product => product.id === bestId);
    reply = best
      ? `Produk terlaris berdasarkan transaksi tercatat adalah ${best.name}, sebanyak ${quantity} item.`
      : "Belum ada transaksi tercatat untuk menentukan produk terlaris.";
  } else if (/(tambah|pesan|ambil|beli|masukkan)/.test(text)) {
    const match = products.find(product => text.includes(product.name.toLocaleLowerCase("id-ID")) || product.name.toLocaleLowerCase("id-ID").split(" ").some(word => word.length > 3 && text.includes(word)));
    if (match) {
      const count = text.match(/\b(\d+)\b/);
      const added = addToCart(match.id, count ? Math.max(1, Number(count[1])) : 1);
      reply = added ? `${match.name} sudah aku masukkan ke keranjang. Total sementara ${rupiah(getTotals().total)}.` : `Maaf, ${match.name} belum bisa ditambahkan karena stoknya tidak cukup.`;
    } else if (/mie ayam/.test(text)) reply = "Mie ayam termasuk menu Mang Ujang, tetapi belum ada di katalog kasir. Tambahkan menu beserta harga dan stok yang benar di Produk & stok sebelum mencatat transaksinya.";
    else reply = "Aku belum menemukan nama produknya. Coba sebutkan nama menu, misalnya “tambah bakso spesial”.";
  } else if (/(lokasi|alamat|peta|google maps|rute|arah|pusat padaherang|mie ayam|batagor|siomay|mang ujang|rumah makan nasi padang|menu)/.test(text)) {
    reply = `${STORE_NAME} menjual mie ayam dan batagor di pusat Padaherang, Kabupaten Pangandaran, dekat rumah makan nasi Padang. Informasi yang diberikan mencantumkan rating 5,0 dari 4 ulasan; rating dapat berubah. Pin peta mengikuti tautan yang dibagikan dan alamat jalan belum dicantumkan.`;
    showMapLink = true;
  } else if (/(bantuan|bisa apa|perintah|help)/.test(text)) {
    reply = "Aku bisa bantu cari dan tambahkan produk ke keranjang, cek total belanja, tampilkan menu favorit, atau mulai transaksi baru. Coba bilang “tambah 2 bakso” atau “berapa total belanja?”";
  } else if (/(transaksi baru|reset|pesanan baru)/.test(text)) {
    if (cart.length && !window.confirm("Kosongkan keranjang untuk memulai transaksi baru?")) reply = "Tidak masalah, pesanan saat ini tetap tersimpan.";
    else { cart = []; discount = 0; renderCart(); saveState(); reply = "Siap! Keranjang sudah dikosongkan. Kita mulai transaksi baru."; }
  } else if (/(halo|hai|hi|selamat)/.test(text)) {
    reply = `Halo! Selamat datang di ${STORE_NAME}. Mau cek total belanja, cari menu, atau tanya lokasi toko?`;
  } else reply = "Aku belum memahami permintaan itu. Coba minta cek total, cari produk, atau katakan “bantuan” untuk melihat yang bisa aku lakukan.";
  addMessage(reply, "assistant", showMapLink);
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(reply);
    utterance.lang = "id-ID";
    window.speechSynthesis.speak(utterance);
  }
}
function submitChat(message) {
  const trimmed = message.trim();
  if (!trimmed) return;
  addMessage(trimmed, "user");
  byId("chatInput").value = "";
  window.setTimeout(() => assistantReply(trimmed), 250);
}
function startVoiceInput() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    toast("Browser ini belum mendukung pengenalan suara. Coba Chrome atau Edge terbaru.", true);
    return;
  }
  if (speechRecognition) {
    speechRecognition.stop();
    return;
  }
  const recognition = new Recognition();
  speechRecognition = recognition;
  recognition.lang = "id-ID";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  byId("micButton").classList.add("listening");
  byId("micButton").setAttribute("aria-label", "Berhenti mendengarkan");
  recognition.onresult = event => {
    const spoken = event.results[0][0].transcript;
    byId("chatInput").value = spoken;
    submitChat(spoken);
  };
  recognition.onerror = event => {
    if (event.error !== "no-speech" && event.error !== "aborted") toast("Mikrofon tidak dapat digunakan. Periksa izin mikrofon browser.", true);
  };
  recognition.onend = () => {
    speechRecognition = null;
    byId("micButton").classList.remove("listening");
    byId("micButton").setAttribute("aria-label", "Mulai bicara");
  };
  recognition.start();
}
function exportReport() {
  const csvValue = value => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const rows = [
    ...transactions.map(item => ["Penjualan", item.id, item.date, customerNameForTransaction(item), item.method, item.total]),
    ...expenses.map(item => ["Pengeluaran", item.id, item.date, item.name, item.category, -item.amount])
  ];
  const csv = [
    ["Jenis", "ID", "Tanggal", "Keterangan/Pelanggan", "Metode/Kategori", "Jumlah (Rp)"],
    ...rows
  ].map(row => row.map(csvValue).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `laporan-admin-kasir-${localDateKey()}.csv`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Laporan berhasil diekspor.");
}
function renderAll() {
  renderCategories();
  renderProducts();
  renderShowcase();
  renderCart();
  renderStats();
  renderBestSellers();
  renderInventory();
}

window.NusaKasir = {
  createFreshWorkspace,
  getWorkspace: workspaceSnapshot,
  loadWorkspace,
  loadLocalWorkspace,
  openCustomerStore,
  setCustomerCatalogManagementEnabled,
  setCustomerCatalogError,
  setCustomerModeReady,
  setLocalCustomerCatalogEnabled,
  setCustomerWhatsAppNumber,
  setPublicProducts,
  storeLocalProductImage,
  deleteLocalProductImage,
  notify: toast
};
window.addEventListener("storage", event => {
  if (event.key !== STORAGE_KEY || !event.newValue || !localCustomerCatalogEnabled ||
      activeUid || !document.body.classList.contains("customer-mode")) return;
  try {
    const state = JSON.parse(event.newValue);
    if (!isRecord(state) || !Array.isArray(state.products) || !state.products.every(validProduct)) {
      throw new Error("Data katalog lokal tidak valid.");
    }
    products = state.products.map(product => ({ ...product }));
    syncLocalCustomerCatalog();
    void loadLocalProductImages().catch(error => {
      console.error("Changed local customer catalog images could not be loaded:", error);
      toast(`Foto menu lokal gagal dimuat: ${error.message}`, true);
    });
  } catch (error) {
    console.error("Changed local customer catalog could not be read:", error);
    toast(error instanceof Error ? error.message : "Perubahan menu lokal gagal dimuat.", true);
  }
});
function initializeParallax() {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches) return;

  const root = document.documentElement;
  let pointerX = 0;
  let pointerY = 0;
  let frame = 0;
  const updateLayers = () => {
    root.style.setProperty("--parallax-x", `${pointerX}px`);
    root.style.setProperty("--parallax-y", `${pointerY - window.scrollY * 0.09}px`);
    frame = 0;
  };
  const scheduleUpdate = () => {
    if (!frame) frame = window.requestAnimationFrame(updateLayers);
  };

  window.addEventListener("pointermove", event => {
    if (event.pointerType === "touch") return;
    pointerX = (event.clientX / window.innerWidth - 0.5) * 240;
    pointerY = (event.clientY / window.innerHeight - 0.5) * 160;
    scheduleUpdate();
  }, { passive: true });
  window.addEventListener("pointerleave", () => {
    pointerX = 0;
    pointerY = 0;
    scheduleUpdate();
  }, { passive: true });
  window.addEventListener("scroll", scheduleUpdate, { passive: true });
}
initializeParallax();
window.addEventListener("nusa-account-changed", event => setCashierName(event.detail?.name));
window.addEventListener("nusa-account-loading", () => {
  activeUid = null;
  setCashierName("Kasir");
  byId("paymentModal").hidden = true;
  byId("receiptModal").hidden = true;
  byId("productModal").hidden = true;
  byId("stockModal").hidden = true;
  byId("customerModal").hidden = true;
  byId("expenseModal").hidden = true;
  editingCustomerId = null;
  editingProductId = null;
  stockProductId = null;
  products = structuredClone(initialProducts);
  cart = [];
  transactions = [];
  expenses = [];
  customers = [];
  selectedCustomerId = "";
  completedToday = 0;
  salesToday = 0;
  soldToday = 0;
  discount = 0;
  renderAll();
});

document.querySelectorAll(".nav-link").forEach(button => button.addEventListener("click", () => setView(button.dataset.view)));
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => setView(button.dataset.go)));
byId("customerAddProductButton").addEventListener("click", () => openProductEditor());
byId("customerProductSearch").addEventListener("input", renderCustomerMenu);
byId("clearCustomerCart").addEventListener("click", () => {
  customerCart = [];
  renderCustomerCart();
});
function customerWhatsAppUrl(subtotal) {
  const items = customerCart.map(item => `• ${item.name} x${item.quantity} — ${rupiah(item.price * item.quantity)}`).join("\n");
  const message = [
    "Halo Mang Ujang, saya ingin memesan:",
    "",
    items,
    "",
    `Subtotal: ${rupiah(subtotal)}`,
    `Nama: ${byId("customerOrderName").value.trim()}`,
    `WhatsApp pemesan: ${byId("customerOrderPhone").value.trim()}`,
    `Catatan: ${byId("customerOrderNotes").value.trim() || "-"}`,
    "",
    "Mohon konfirmasi ketersediaan dan total akhir."
  ].join("\n");
  return `https://wa.me/${customerWhatsAppNumber}?text=${encodeURIComponent(message)}`;
}
byId("customerOrderForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!customerCart.length) return;
  const subtotal = customerCart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  if (!customerWhatsAppNumber) {
    toast("Nomor WhatsApp toko belum diatur. Hubungi admin toko.", true);
    return;
  }
  const popup = window.open(customerWhatsAppUrl(subtotal), "_blank");
  if (popup) {
    popup.opener = null;
    toast("WhatsApp dibuka. Tekan Kirim untuk mengirim pesanan ke toko.");
  } else {
    window.location.assign(customerWhatsAppUrl(subtotal));
  }
});
byId("showcaseGrid").addEventListener("click", event => {
  const button = event.target.closest("[data-showcase-add]");
  if (!button) return;
  const product = products.find(item => item.id === button.dataset.showcaseAdd);
  if (addToCart(button.dataset.showcaseAdd)) {
    setView("kasir");
    toast(`${product?.name || "Menu"} ditambahkan ke keranjang.`);
  }
});
byId("productSearch").addEventListener("input", renderProducts);
byId("inventorySearch").addEventListener("input", renderInventory);
byId("customerSearch").addEventListener("input", renderCustomers);
byId("checkoutCustomer").addEventListener("change", event => { selectedCustomerId = event.target.value; });
byId("payButton").addEventListener("click", showPayment);
byId("clearCart").addEventListener("click", () => {
  if (!cart.length) return;
  cart = [];
  discount = 0;
  renderCart();
  saveState();
});
byId("newOrderButton").addEventListener("click", () => {
  if (cart.length && !window.confirm("Kosongkan keranjang untuk memulai transaksi baru?")) return;
  cart = [];
  discount = 0;
  renderCart();
  saveState();
  toast("Keranjang siap untuk transaksi baru.");
});
byId("discountButton").addEventListener("click", () => {
  if (!cart.length) { toast("Tambahkan produk sebelum menerapkan diskon.", true); return; }
  const answer = window.prompt("Masukkan diskon dalam rupiah (maksimal sebesar subtotal):", String(discount || 0));
  if (answer === null) return;
  const amount = Number(answer.replace(/[^\d]/g, ""));
  if (!Number.isFinite(amount) || amount < 0) { toast("Masukkan nilai diskon yang valid.", true); return; }
  discount = Math.min(amount, cart.reduce((sum, item) => sum + item.price * item.quantity, 0));
  renderCart();
});
byId("cashInput").addEventListener("input", event => {
  const digits = event.target.value.replace(/[^\d]/g, "");
  event.target.value = digits ? new Intl.NumberFormat("id-ID").format(Number(digits)) : "";
  updateChange();
});
document.querySelectorAll(".payment-method").forEach(button => button.addEventListener("click", () => setPaymentMethod(button.dataset.method)));
byId("paymentReceivedConfirm").addEventListener("change", event => {
  byId("finishPayment").disabled = !event.target.checked;
});
byId("finishPayment").addEventListener("click", completePayment);
document.querySelectorAll("[data-close-modal]").forEach(button => button.addEventListener("click", () => { byId("paymentModal").hidden = true; }));
document.querySelectorAll("[data-close-receipt]").forEach(button => button.addEventListener("click", () => { byId("receiptModal").hidden = true; }));
byId("downloadReceipt").addEventListener("click", downloadReceipt);
byId("printReceipt").addEventListener("click", () => window.print());
byId("startAnother").addEventListener("click", () => { byId("receiptModal").hidden = true; setView("kasir"); byId("productSearch").focus(); });
byId("exportReport").addEventListener("click", exportReport);
byId("weatherRefresh").addEventListener("click", () => { void loadWeather(); });
byId("customerWeatherRefresh").addEventListener("click", () => { void loadWeather(); });
byId("assistantLauncher").addEventListener("click", () => {
  byId("assistantPanel").hidden = !byId("assistantPanel").hidden;
  if (!byId("assistantPanel").hidden) {
    byId("assistantWelcomeName").textContent = document.body.classList.contains("customer-mode") ? "teman" : activeCashierName;
    byId("chatInput").focus();
  }
});
byId("assistantClose").addEventListener("click", () => { byId("assistantPanel").hidden = true; });
byId("micButton").addEventListener("click", startVoiceInput);
byId("chatForm").addEventListener("submit", event => { event.preventDefault(); submitChat(byId("chatInput").value); });
document.querySelectorAll("[data-prompt]").forEach(button => button.addEventListener("click", () => submitChat(button.dataset.prompt)));
byId("mobileMenu").addEventListener("click", () => byId("sidebar").classList.toggle("mobile-open"));
byId("addProductButton").addEventListener("click", () => openProductEditor());
byId("addCustomerButton").addEventListener("click", () => openCustomerEditor());
byId("customerForm").addEventListener("submit", event => {
  event.preventDefault();
  const name = byId("customerNameInput").value.trim();
  const phone = byId("customerPhoneInput").value.trim();
  const customer = customers.find(entry => entry.id === editingCustomerId);
  if (editingCustomerId && !customer) {
    closeCustomerEditor();
    toast("Pelanggan yang akan diedit tidak ditemukan.", true);
    return;
  }
  if (!name || (!customer && customers.length >= 500)) {
    toast(!name ? "Masukkan nama pelanggan." : "Batas 500 pelanggan per profil sudah tercapai.", true);
    return;
  }
  if (customer) {
    customer.name = name;
    customer.phone = phone;
    transactions.forEach(transaction => {
      if (transaction.customerId === customer.id) transaction.customerName = name;
    });
    if (lastReceipt?.customerId === customer.id) {
      lastReceipt.customerName = name;
      if (!byId("receiptModal").hidden) renderReceipt(lastReceipt);
    }
  } else {
    customers.push({ id: `customer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, name, phone });
  }
  closeCustomerEditor();
  renderAll();
  saveState();
  toast(customer ? `Data pelanggan ${name} dan transaksi terkait berhasil diperbarui.` : `Pelanggan ${name} berhasil disimpan.`);
});
document.querySelectorAll("[data-close-customer]").forEach(button => button.addEventListener("click", closeCustomerEditor));
byId("addExpenseButton").addEventListener("click", () => {
  byId("expenseForm").reset();
  byId("expenseDateInput").value = localDateKey();
  byId("expenseModal").hidden = false;
  byId("expenseNameInput").focus();
});
byId("expenseForm").addEventListener("submit", event => {
  event.preventDefault();
  const name = byId("expenseNameInput").value.trim();
  const category = byId("expenseCategoryInput").value;
  const amount = Number(byId("expenseAmountInput").value);
  const date = byId("expenseDateInput").value;
  if (!name || !expenseCategories.includes(category) || !Number.isSafeInteger(amount) || amount < 1 || !date || Number.isNaN(Date.parse(date))) {
    toast("Periksa keterangan, kategori, jumlah, dan tanggal pengeluaran.", true);
    return;
  }
  if (expenses.length >= 5000) {
    toast("Batas 5.000 catatan pengeluaran per profil sudah tercapai.", true);
    return;
  }
  expenses.push({
    id: `expense-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    category,
    amount,
    date: new Date(`${date}T12:00:00`).toISOString()
  });
  byId("expenseModal").hidden = true;
  renderAll();
  saveState();
  toast("Pengeluaran berhasil dicatat.");
});
document.querySelectorAll("[data-close-expense]").forEach(button => button.addEventListener("click", () => { byId("expenseModal").hidden = true; }));
byId("productImageFile").addEventListener("change", event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size <= 0 || file.size > 4 * 1024 * 1024) {
    event.target.value = "";
    byId("productImageStatus").textContent = "Pilih JPG, PNG, atau WebP berukuran maksimal 4 MB.";
    toast("Format atau ukuran foto produk tidak didukung.", true);
    return;
  }
  if (productImagePreviewUrl) URL.revokeObjectURL(productImagePreviewUrl);
  productImagePreviewUrl = URL.createObjectURL(file);
  const preview = document.createElement("img");
  preview.className = "product-image-preview-photo";
  preview.alt = "";
  preview.src = productImagePreviewUrl;
  byId("productImagePreview").replaceChildren(preview);
  byId("removeProductImage").checked = false;
  byId("productImageStatus").textContent = `${file.name} · siap diunggah`;
});
byId("removeProductImage").addEventListener("change", event => {
  if (event.target.checked) {
    byId("productImageStatus").textContent = "Foto saat ini akan dihapus setelah produk tersimpan.";
  } else {
    const product = products.find(entry => entry.id === editingProductId);
    byId("productImageStatus").textContent = product?.imageUrl || product?.localImageId
      ? "Foto produk saat ini tersimpan di toko."
      : "Foto akan disimpan bersama data produk.";
  }
});
byId("productForm").addEventListener("submit", async event => {
  event.preventDefault();
  const name = byId("newProductName").value.trim();
  const price = Number(byId("newProductPrice").value);
  const stock = Number(byId("newProductStock").value);
  const category = byId("newProductCategory").value;
  const product = products.find(entry => entry.id === editingProductId);
  if (editingProductId && !product) {
    closeProductEditor();
    toast("Produk yang akan diedit tidak ditemukan.", true);
    return;
  }
  if (!name || !categories.slice(1).includes(category) || !Number.isSafeInteger(price) || price < 1 || !Number.isSafeInteger(stock) || stock < 0) {
    toast("Periksa nama, kategori, harga, dan stok produk.", true);
    return;
  }
  if (products.some(entry => entry.id !== product?.id && entry.name.toLocaleLowerCase("id-ID") === name.toLocaleLowerCase("id-ID"))) {
    toast("Nama produk tersebut sudah ada.", true);
    return;
  }
  if (!product && products.length >= 200) {
    toast("Katalog sudah mencapai batas 200 produk.", true);
    return;
  }
  const imageFile = byId("productImageFile").files?.[0];
  const removeImage = byId("removeProductImage").checked && !imageFile;
  const cartItem = product && cart.find(item => item.id === product.id);
  if (cartItem && stock < cartItem.quantity) {
    toast(`Stok ${name} tidak bisa kurang dari jumlah di keranjang (${cartItem.quantity}).`, true);
    return;
  }
  const form = byId("productForm");
  const controls = [...form.querySelectorAll("input,select,button")];
  const productId = product?.id || `produk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const previousImageReference = product?.localImageId || product?.imagePath;
  controls.forEach(control => { control.disabled = true; });
  byId("productImageStatus").textContent = imageFile ? "Mengunggah foto produk..." : "Menyimpan produk...";
  try {
    const uploadedImage = imageFile
      ? await window.NusaKasir.uploadProductImage(imageFile, productId)
      : null;
    const nextProduct = product || {
      id: productId,
      emoji: "📦",
      glow: "rgba(215,178,92,.2)"
    };
    Object.assign(nextProduct, { name, category, price, stock });
    if (uploadedImage) {
      delete nextProduct.imageUrl;
      delete nextProduct.imagePath;
      delete nextProduct.localImageId;
      Object.assign(nextProduct, uploadedImage);
    }
    else if (removeImage) {
      delete nextProduct.imageUrl;
      delete nextProduct.imagePath;
      delete nextProduct.localImageId;
    }
    if (cartItem) {
      cartItem.name = name;
      cartItem.emoji = nextProduct.emoji;
    }
    if (!product) products.push(nextProduct);
    closeProductEditor();
    renderAll();
    saveState();
    const nextImageReference = nextProduct.localImageId || nextProduct.imagePath;
    if (previousImageReference && (uploadedImage || removeImage) && previousImageReference !== nextImageReference) {
      try {
        await window.NusaKasir.persistAdminWorkspace();
        await window.NusaKasir.deleteProductImage(previousImageReference);
      } catch (error) {
        console.error("Previous product image cleanup failed:", error);
        toast(`Produk tersimpan, tetapi foto lama belum dapat dihapus: ${error.message}`, true);
      }
    }
    toast(product
      ? `${name} berhasil diperbarui.${cartItem && cartItem.price !== price ? " Keranjang kasir tetap memakai harga sebelum perubahan untuk transaksi ini." : ""}`
      : `${name} berhasil ditambahkan ke katalog.`);
  } catch (error) {
    console.error("Product save failed:", error);
    byId("productImageStatus").textContent = error instanceof Error ? error.message : "Produk gagal disimpan.";
    toast(error instanceof Error ? error.message : "Produk gagal disimpan.", true);
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
});
document.querySelectorAll("[data-close-product]").forEach(button => button.addEventListener("click", closeProductEditor));
byId("stockAction").addEventListener("change", updateStockActionLabel);
byId("stockQuantityInput").addEventListener("input", updateStockPreview);
byId("stockForm").addEventListener("submit", event => {
  event.preventDefault();
  const product = products.find(entry => entry.id === stockProductId);
  if (!product) {
    closeStockEditor();
    toast("Produk untuk penyesuaian stok tidak ditemukan.", true);
    return;
  }
  const action = byId("stockAction").value;
  const quantity = byId("stockQuantityInput").value === "" ? NaN : Number(byId("stockQuantityInput").value);
  const target = stockTarget(product, action, quantity);
  const reserved = cart.find(item => item.id === product.id)?.quantity || 0;
  if (target === null) {
    updateStockPreview();
    toast("Jumlah stok tidak valid atau melebihi stok yang tersedia.", true);
    return;
  }
  if (target < reserved) {
    updateStockPreview();
    toast(`Stok tidak boleh kurang dari ${reserved} item yang sedang ada di keranjang.`, true);
    return;
  }
  const previous = product.stock;
  product.stock = target;
  closeStockEditor();
  renderAll();
  saveState();
  toast(`${product.name}: stok diperbarui dari ${previous} menjadi ${target} item.`);
});
document.querySelectorAll("[data-close-stock]").forEach(button => button.addEventListener("click", closeStockEditor));
byId("filterButton").addEventListener("click", () => {
  const next = categories[(categories.indexOf(selectedCategory) + 1) % categories.length];
  selectedCategory = next;
  renderCategories();
  renderProducts();
});
document.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); byId("productSearch").focus(); }
  if (event.key === "Escape") {
    byId("assistantPanel").hidden = true;
    byId("paymentModal").hidden = true;
    byId("receiptModal").hidden = true;
    closeProductEditor();
    closeStockEditor();
    byId("customerModal").hidden = true;
    byId("expenseModal").hidden = true;
    byId("sidebar").classList.remove("mobile-open");
  }
});

let displayedDateKey = "";
function updateDateTime() {
  const now = new Date();
  const dateLabel = formatToday(now);
  const dateKey = localDateKey(now);
  byId("todayLabel").textContent = dateLabel;
  byId("dashboardDate").textContent = dateLabel;
  byId("reportDate").textContent = dateLabel;
  byId("clockLabel").textContent = formatClock(now);
  byId("customerTodayLabel").textContent = formatStoreDate(now);
  byId("customerClockLabel").textContent = formatStoreClock(now);
  if (displayedDateKey && displayedDateKey !== dateKey) renderStats();
  displayedDateKey = dateKey;
}
updateDateTime();
window.setInterval(updateDateTime, 1000);
void loadWeather();
window.setInterval(() => { void loadWeather(); }, 60 * 60 * 1000);
renderAll();
