const API_BASE_URLS = ["http://localhost:4000", "http://127.0.0.1:4000"];
const AUTH_TOKEN_KEY = "abarrotes_web_auth_token_v1";
const LOW_STOCK_LIMIT = 5;
const AUTO_SYNC_INTERVAL_MS = 10000;

const state = {
  products: [],
  movements: [],
};

const loginScreen = document.getElementById("login-screen");
const dashboardApp = document.getElementById("dashboard-app");
const loginForm = document.getElementById("login-form");
const logoutButton = document.getElementById("logout-button");

const productForm = document.getElementById("product-form");
const saleForm = document.getElementById("sale-form");
const inventoryBody = document.getElementById("inventory-body");
const saleProductSelect = document.getElementById("sale-product");
const movementsList = document.getElementById("movements");
const searchInput = document.getElementById("search");
const productNameInput = document.getElementById("name");
const productsSuggestions = document.getElementById("products-suggestions");

const kpiProducts = document.getElementById("kpi-products");
const kpiLowStock = document.getElementById("kpi-low-stock");
const kpiValue = document.getElementById("kpi-value");
const kpiSales = document.getElementById("kpi-sales");
const syncStatus = document.getElementById("sync-status");
const refreshButton = document.getElementById("refresh-state");
const saveButton = productForm.querySelector("button[type='submit']");
const saleButton = saleForm.querySelector("button[type='submit']");
const loginButton = document.getElementById("login-submit");
const loginPasswordInput = document.getElementById("login-password");
const clearMovementsButton = document.getElementById("clear-movements");
const modulesNav = document.getElementById("modules-nav");
const welcomeSplash = document.getElementById("welcome-splash");
const navButtons = document.querySelectorAll("[data-view]");
const workspaceLayout = document.getElementById("workspace-layout");
const panelProduct = document.getElementById("panel-product");
const panelSale = document.getElementById("panel-sale");
const panelInventory = document.getElementById("panel-inventory");
const panelMovements = document.getElementById("panel-movements");
const loginError = document.createElement("p");
loginError.className = "auth-error";
loginError.hidden = true;
loginForm.insertAdjacentElement("afterend", loginError);

let currentSearch = "";
let isLoading = false;
let autoSyncTimer = null;
let authToken = getStoredToken();
let currentView = "";
let welcomeTimer = null;

loginForm.addEventListener("submit", onLogin);
loginButton.addEventListener("click", onLogin);
loginPasswordInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    onLogin(event);
  }
});
navButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setView(button.dataset.view || "");
  });
});
logoutButton.addEventListener("click", onLogout);
productForm.addEventListener("submit", onSaveProduct);
saleForm.addEventListener("submit", onSale);
refreshButton.addEventListener("click", () => loadRemoteState());
if (clearMovementsButton) {
  clearMovementsButton.addEventListener("click", removeAllMovements);
}
searchInput.addEventListener("input", (event) => {
  currentSearch = event.target.value.trim().toLowerCase();
  renderInventory();
});

boot();

async function boot() {
  if (!authToken) {
    showLogin();
    return;
  }

  showDashboard();
  await loadRemoteState();
  if (authToken) {
    startAutoSync();
  }
}

async function onLogin(event) {
  if (event && typeof event.preventDefault === "function") {
    event.preventDefault();
  }
  hideLoginError();

  const username = document.getElementById("login-username").value.trim();
  const password = document.getElementById("login-password").value;

  if (!username || !password || isLoading) {
    return;
  }

  setLoadingState(true);
  try {
    const payload = await requestApi(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ username, password }),
      },
      { includeAuth: false },
    );

    authToken = payload.token;
    persistToken(authToken);
    loginForm.reset();

    showDashboard();
    if (payload.state) {
      applyState(payload.state);
    } else {
      await loadRemoteState({ force: true });
    }
    if (authToken) {
      startAutoSync();
    }
  } catch (error) {
    showLoginError(error.message);
  } finally {
    setLoadingState(false);
  }
}

function onLogout() {
  authToken = "";
  clearStoredToken();
  state.products = [];
  state.movements = [];

  if (autoSyncTimer) {
    window.clearInterval(autoSyncTimer);
    autoSyncTimer = null;
  }

  if (welcomeTimer) {
    window.clearTimeout(welcomeTimer);
    welcomeTimer = null;
  }

  showLogin();
}

function showLogin() {
  loginScreen.hidden = false;
  dashboardApp.hidden = true;
  modulesNav.hidden = true;
  workspaceLayout.hidden = true;
  welcomeSplash.hidden = true;
  hideLoginError();
}

function showDashboard() {
  loginScreen.hidden = true;
  dashboardApp.hidden = false;
  startWelcomeTransition();
  setSyncStatus("Conectando con backend...", "pending");
}

function startWelcomeTransition() {
  if (welcomeTimer) {
    window.clearTimeout(welcomeTimer);
    welcomeTimer = null;
  }

  modulesNav.hidden = true;
  workspaceLayout.hidden = true;
  welcomeSplash.hidden = false;
  animateReveal(welcomeSplash);

  welcomeTimer = window.setTimeout(() => {
    welcomeSplash.hidden = true;
    modulesNav.hidden = false;
    workspaceLayout.hidden = false;
    animateReveal(modulesNav);
    animateReveal(workspaceLayout);
    setView("");
  }, 3000);
}

function setView(viewName) {
  currentView = viewName;

  panelProduct.hidden = viewName !== "product";
  panelSale.hidden = viewName !== "sale";
  panelInventory.hidden = viewName !== "inventory";
  panelMovements.hidden = viewName !== "movements";

  const visiblePanel =
    viewName === "product"
      ? panelProduct
      : viewName === "sale"
        ? panelSale
        : viewName === "inventory"
          ? panelInventory
          : viewName === "movements"
            ? panelMovements
            : null;

  if (visiblePanel) {
    animateReveal(visiblePanel);
  }

  navButtons.forEach((button) => {
    const isActive = button.dataset.view === viewName;
    button.classList.toggle("active", isActive);
  });

  const isSingleFormView = viewName === "product" || viewName === "sale";
  workspaceLayout.classList.toggle("layout-single", isSingleFormView);
}

async function onSaveProduct(event) {
  event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const category = document.getElementById("category").value;
  const price = Number(document.getElementById("price").value);
  const stock = Number(document.getElementById("stock").value);

  if (!name || !category || Number.isNaN(price) || Number.isNaN(stock)) {
    return;
  }

  if (isLoading) {
    return;
  }

  setLoadingState(true);
  try {
    const nextState = await requestApi("/api/products", {
      method: "POST",
      body: JSON.stringify({ name, category, price, stock }),
    });
    applyState(nextState);
    productForm.reset();
  } catch (error) {
    setSyncStatus(error.message, "error");
    alert(error.message);
  } finally {
    setLoadingState(false);
  }
}

async function onSale(event) {
  event.preventDefault();

  const productId = saleProductSelect.value;
  const qty = Number(document.getElementById("sale-qty").value);

  if (!productId || qty <= 0 || Number.isNaN(qty) || isLoading) {
    return;
  }

  setLoadingState(true);
  try {
    const nextState = await requestApi("/api/sales", {
      method: "POST",
      body: JSON.stringify({ productId, qty }),
    });
    applyState(nextState);
    saleForm.reset();
  } catch (error) {
    setSyncStatus(error.message, "error");
    alert(error.message);
  } finally {
    setLoadingState(false);
  }
}

async function removeProduct(productId) {
  if (isLoading) {
    return;
  }

  setLoadingState(true);
  try {
    const nextState = await requestApi(`/api/products/${productId}`, {
      method: "DELETE",
    });
    applyState(nextState);
  } catch (error) {
    setSyncStatus(error.message, "error");
    alert(error.message);
  } finally {
    setLoadingState(false);
  }
}

async function removeMovement(movementId) {
  const confirmed = window.confirm("¿Eliminar este movimiento?");
  if (!confirmed) {
    return;
  }

  if (isLoading) {
    return;
  }

  setLoadingState(true);
  try {
    const nextState = await requestApi(`/api/movements/${movementId}`, {
      method: "DELETE",
    });
    applyState(nextState);
  } catch (error) {
    setSyncStatus(error.message, "error");
    alert(error.message);
  } finally {
    setLoadingState(false);
  }
}

async function removeAllMovements() {
  const confirmed = window.confirm(
    "¿Seguro que quieres borrar todos los movimientos?",
  );
  if (!confirmed || isLoading) {
    return;
  }

  setLoadingState(true);
  try {
    const nextState = await requestApi("/api/movements", {
      method: "DELETE",
    });
    applyState(nextState);
  } catch (error) {
    setSyncStatus(error.message, "error");
    alert(error.message);
  } finally {
    setLoadingState(false);
  }
}

async function loadRemoteState(options = {}) {
  const force = options.force === true;

  if ((!force && isLoading) || !authToken) {
    return;
  }

  setLoadingState(true);
  try {
    const nextState = await requestApi("/api/state");
    applyState(nextState);
  } catch (error) {
    if (error.statusCode === 401) {
      alert("Tu sesión expiró. Inicia sesión nuevamente.");
      onLogout();
      return;
    }

    setSyncStatus("Sin conexión al backend", "error");
    inventoryBody.innerHTML =
      "<tr><td colspan='6'>No se pudo conectar con el backend. Inicia la API en el puerto 4000.</td></tr>";
  } finally {
    setLoadingState(false);
  }
}

async function autoSync() {
  if (isLoading || !authToken) {
    return;
  }

  try {
    const nextState = await requestApi("/api/state");
    applyState(nextState, { silent: true });
  } catch (error) {
    if (error.statusCode === 401) {
      onLogout();
      return;
    }

    setSyncStatus("Sin conexión al backend", "error");
  }
}

function startAutoSync() {
  if (autoSyncTimer) {
    return;
  }

  autoSyncTimer = window.setInterval(autoSync, AUTO_SYNC_INTERVAL_MS);
}

function render() {
  renderKpis();
  renderInventory();
  renderSaleProducts();
  renderMovements();
  renderAutocompleteSuggestions();
}

function renderKpis() {
  if (!kpiProducts || !kpiLowStock || !kpiValue || !kpiSales) {
    return;
  }

  const lowStock = state.products.filter(
    (item) => item.stock <= LOW_STOCK_LIMIT,
  ).length;
  const inventoryValue = state.products.reduce(
    (acc, item) => acc + item.price * item.stock,
    0,
  );

  const today = new Date().toISOString().slice(0, 10);
  const salesToday = state.movements
    .filter((item) => item.saleAmount > 0 && item.date.startsWith(today))
    .reduce((acc, item) => acc + item.saleAmount, 0);

  kpiProducts.textContent = String(state.products.length);
  kpiLowStock.textContent = String(lowStock);
  kpiValue.textContent = formatCurrency(inventoryValue);
  kpiSales.textContent = formatCurrency(salesToday);
}

function renderInventory() {
  const filtered = state.products.filter((item) => {
    if (!currentSearch) {
      return true;
    }
    return (
      item.name.toLowerCase().includes(currentSearch) ||
      item.category.toLowerCase().includes(currentSearch)
    );
  });

  inventoryBody.innerHTML = "";

  if (!filtered.length) {
    inventoryBody.innerHTML =
      "<tr><td colspan='6'>No hay productos para mostrar.</td></tr>";
    return;
  }

  for (const item of filtered) {
    const tr = document.createElement("tr");
    const isLow = item.stock <= LOW_STOCK_LIMIT;
    tr.innerHTML = `
			<td>${escapeHtml(item.name)}</td>
			<td>${escapeHtml(item.category)}</td>
			<td>${formatCurrency(item.price)}</td>
			<td>${item.stock}</td>
			<td><span class="status ${isLow ? "low" : "ok"}">${isLow ? "Bajo" : "OK"}</span></td>
			<td><button class="btn-danger" data-id="${item.id}">Eliminar</button></td>
		`;
    inventoryBody.appendChild(tr);
  }

  inventoryBody.querySelectorAll(".btn-danger").forEach((button) => {
    button.addEventListener("click", () => removeProduct(button.dataset.id));
  });
}

function renderSaleProducts() {
  saleProductSelect.innerHTML = "";
  for (const item of state.products) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.name} (Stock: ${item.stock})`;
    saleProductSelect.appendChild(option);
  }
}

function renderMovements() {
  movementsList.innerHTML = "";
  if (!state.movements.length) {
    movementsList.innerHTML = "<li>Sin movimientos todavía.</li>";
    return;
  }

  for (const move of state.movements.slice(0, 10)) {
    const li = document.createElement("li");
    li.className = "movement-item";
    const date = new Date(move.date).toLocaleString("es-MX");
    li.innerHTML = `
      <span class="movement-text">${escapeHtml(move.description)} · ${escapeHtml(date)}</span>
      <button type="button" class="btn-danger movement-delete" data-id="${move.id}">Eliminar</button>
    `;
    movementsList.appendChild(li);
  }

  movementsList.querySelectorAll(".movement-delete").forEach((button) => {
    button.addEventListener("click", () => removeMovement(button.dataset.id));
  });
}

function renderAutocompleteSuggestions() {
  if (!productsSuggestions) {
    return;
  }

  const terms = new Set();
  for (const item of state.products) {
    if (item?.name) {
      terms.add(String(item.name));
    }
    if (item?.category) {
      terms.add(String(item.category));
    }
  }

  productsSuggestions.innerHTML = "";
  Array.from(terms)
    .sort((left, right) => left.localeCompare(right, "es"))
    .forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      productsSuggestions.appendChild(option);
    });

  if (productNameInput && !productNameInput.value && state.products.length) {
    productNameInput.placeholder = `Ej. ${state.products[0].name}`;
  }
}

function applyState(nextState, options = {}) {
  state.products = Array.isArray(nextState.products) ? nextState.products : [];
  state.movements = Array.isArray(nextState.movements)
    ? nextState.movements
    : [];

  if (state.products.length && !saleProductSelect.value) {
    saleProductSelect.value = state.products[0].id;
  }

  render();

  if (!options.silent) {
    setSyncStatus(`Sincronizado ${formatTime(new Date())}`, "ok");
  }
}

async function requestApi(path, options = {}, config = {}) {
  const includeAuth = config.includeAuth ?? true;
  const preferredBaseUrl = config.baseUrl;
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (includeAuth && authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const candidates = preferredBaseUrl ? [preferredBaseUrl] : [...API_BASE_URLS];

  let lastError = null;

  for (const baseUrl of candidates) {
    try {
      const response = await fetch(`${baseUrl}${path}`, {
        ...options,
        headers,
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (response.ok) {
        return payload;
      }

      const message = payload?.error || "Error al comunicarse con el servidor.";
      const error = new Error(message);
      error.statusCode = response.status;
      lastError = error;
    } catch (error) {
      lastError = error;
    }
  }

  if (!lastError?.statusCode) {
    const error = new Error(
      "No se pudo conectar al backend en localhost:4000.",
    );
    error.cause = lastError;
    throw error;
  }

  throw lastError;
}

function showLoginError(message) {
  loginError.textContent = message;
  loginError.hidden = false;
}

function hideLoginError() {
  loginError.textContent = "";
  loginError.hidden = true;
}

function animateReveal(element) {
  if (!element) {
    return;
  }

  element.classList.remove("fade-in");
  window.requestAnimationFrame(() => {
    element.classList.add("fade-in");
  });
}

function getStoredToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function persistToken(token) {
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    showLoginError("No se pudo guardar la sesión en este navegador.");
  }
}

function clearStoredToken() {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    return;
  }
}

function formatCurrency(amount) {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
  }).format(amount);
}

function formatTime(date) {
  return date.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function setLoadingState(loading) {
  isLoading = loading;
  refreshButton.disabled = loading;
  saveButton.disabled = loading;
  saleButton.disabled = loading;
  logoutButton.disabled = loading;
  loginButton.disabled = loading;
  if (clearMovementsButton) {
    clearMovementsButton.disabled = loading;
  }
  if (loading && !dashboardApp.hidden) {
    setSyncStatus("Sincronizando...", "pending");
  }
}

function setSyncStatus(message, tone = "pending") {
  syncStatus.textContent = message;
  syncStatus.classList.remove(
    "sync-badge-ok",
    "sync-badge-pending",
    "sync-badge-error",
  );
  syncStatus.classList.add(`sync-badge-${tone}`);
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
