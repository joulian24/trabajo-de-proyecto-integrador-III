const API_BASE = "/api";
const TAX_RATE = 0.16;

let token = localStorage.getItem("pos_token") || "";
let currentUser = null;
let products = [];
let salesCache = [];
let cart = [];
let lastSale = null;
let editingProductId = null;
let paymentChart = null;
let dailyChart = null;
let topProductsChart = null;
let cashSessionOpen = false;

try {
  const savedUser = localStorage.getItem("pos_user");
  currentUser = savedUser ? JSON.parse(savedUser) : null;
} catch (_error) {
  currentUser = null;
}

const ui = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindEvents();
  setDefaultDates();

  if (token) {
    restoreSession();
  } else {
    showLogin();
  }
});

function cacheElements() {
  ui.loginSection = document.getElementById("login-section");
  ui.appSection = document.getElementById("app-section");
  ui.loginForm = document.getElementById("login-form");
  ui.username = document.getElementById("username");
  ui.password = document.getElementById("password");
  ui.loginMessage = document.getElementById("login-message");
  ui.userLabel = document.getElementById("user-label");
  ui.logoutBtn = document.getElementById("logout-btn");
  ui.tabButtons = Array.from(document.querySelectorAll(".tab-btn"));
  ui.tabContents = Array.from(document.querySelectorAll(".tab-content"));
  ui.adminOnly = Array.from(document.querySelectorAll("[data-admin-only='true']"));

  ui.saleProductSearch = document.getElementById("sale-product-search");
  ui.saleProductsBody = document.getElementById("sale-products-body");
  ui.cartBody = document.getElementById("cart-body");
  ui.subtotalValue = document.getElementById("subtotal-value");
  ui.taxValue = document.getElementById("tax-value");
  ui.totalValue = document.getElementById("total-value");
  ui.paymentMethod = document.getElementById("payment-method");
  ui.saleNotes = document.getElementById("sale-notes");
  ui.completeSaleBtn = document.getElementById("complete-sale-btn");
  ui.saleMessage = document.getElementById("sale-message");
  ui.receiptCard = document.getElementById("receipt-card");
  ui.receiptContent = document.getElementById("receipt-content");
  ui.printReceiptBtn = document.getElementById("print-receipt-btn");

  ui.productForm = document.getElementById("product-form");
  ui.productName = document.getElementById("product-name");
  ui.productSku = document.getElementById("product-sku");
  ui.productCategory = document.getElementById("product-category");
  ui.productPrice = document.getElementById("product-price");
  ui.productStock = document.getElementById("product-stock");
  ui.productMinStock = document.getElementById("product-min-stock");
  ui.productSubmitBtn = document.getElementById("product-submit-btn");
  ui.productCancelBtn = document.getElementById("product-cancel-btn");
  ui.productMessage = document.getElementById("product-message");
  ui.productsBody = document.getElementById("products-body");

  ui.historyFrom = document.getElementById("history-from");
  ui.historyTo = document.getElementById("history-to");
  ui.historyReceipt = document.getElementById("history-receipt");
  ui.refreshHistoryBtn = document.getElementById("refresh-history-btn");
  ui.historyBody = document.getElementById("history-body");
  ui.historyMessage = document.getElementById("history-message");
  ui.historyDetail = document.getElementById("history-detail");

  ui.reportFrom = document.getElementById("report-from");
  ui.reportTo = document.getElementById("report-to");
  ui.loadReportsBtn = document.getElementById("load-reports-btn");
  ui.repTransactions = document.getElementById("rep-transactions");
  ui.repSubtotal = document.getElementById("rep-subtotal");
  ui.repTax = document.getElementById("rep-tax");
  ui.repRevenue = document.getElementById("rep-revenue");
  ui.paymentBreakdownBody = document.getElementById("payment-breakdown-body");
  ui.topProductsBody = document.getElementById("top-products-body");
  ui.lowStockBody = document.getElementById("low-stock-body");
  ui.reportsMessage = document.getElementById("reports-message");

  ui.paymentChartCanvas = document.getElementById("payment-method-chart");
  ui.dailyChartCanvas = document.getElementById("daily-sales-chart");
  ui.topProductsChartCanvas = document.getElementById("top-products-chart");
  ui.cashInfo = document.getElementById("cash-session-info");
  ui.openCashForm = document.getElementById("open-cash-form");
  ui.closeCashForm = document.getElementById("close-cash-form");
  ui.openAmount = document.getElementById("open-amount");
  ui.closeAmount = document.getElementById("close-amount");
  ui.cashMessage = document.getElementById("cash-message");

  ui.auditLogsBody = document.getElementById("audit-logs-body");
  ui.auditMessage = document.getElementById("audit-message");
  ui.refreshAuditBtn = document.getElementById("refresh-audit-btn");

  ui.dashboardSales = document.getElementById("dashboard-sales");
  ui.dashboardTransactions = document.getElementById("dashboard-transactions");
  ui.dashboardLowStock = document.getElementById("dashboard-low-stock");
  ui.dashboardUser = document.getElementById("dashboard-user");
}

function bindEvents() {
  ui.loginForm.addEventListener("submit", onLoginSubmit);
  ui.logoutBtn.addEventListener("click", logout);

  ui.tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      switchTab(button.dataset.tabTarget);
    });
  });

  ui.saleProductSearch.addEventListener("input", renderSaleProducts);
  ui.completeSaleBtn.addEventListener("click", completeSale);
  ui.printReceiptBtn.addEventListener("click", printReceipt);

  ui.productForm.addEventListener("submit", onProductSubmit);
  ui.productCancelBtn.addEventListener("click", resetProductForm);

  ui.refreshHistoryBtn.addEventListener("click", loadSalesHistory);
  ui.loadReportsBtn.addEventListener("click", loadReports);

  ui.openCashForm.addEventListener("submit", openCashSession);
  ui.closeCashForm.addEventListener("submit", closeCashSession);
  ui.refreshAuditBtn.addEventListener("click", loadAuditLogs);
}

function setDefaultDates() {
  const today = new Date();
  const weekAgo = new Date();
  weekAgo.setDate(today.getDate() - 7);

  const todayStr = toDateInput(today);
  const weekAgoStr = toDateInput(weekAgo);

  ui.historyFrom.value = weekAgoStr;
  ui.historyTo.value = todayStr;
  ui.reportFrom.value = weekAgoStr;
  ui.reportTo.value = todayStr;
}

function isAdmin() {
  return currentUser && currentUser.role === "admin";
}

function showLogin() {
  ui.loginSection.classList.remove("hidden");
  ui.appSection.classList.add("hidden");
}

function showApp() {
  ui.loginSection.classList.add("hidden");
  ui.appSection.classList.remove("hidden");
  ui.userLabel.textContent = `${currentUser.username} (${currentUser.role})`;

  ui.adminOnly.forEach((item) => {
    item.classList.toggle("hidden", !isAdmin());
  });
}

async function switchTab(tabName) {
  ui.tabButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.tabTarget === tabName);
  });
  ui.tabContents.forEach((content) => {
    content.classList.toggle("active", content.id === `tab-${tabName}`);
  });

  if (tabName === "historial") {
    await loadSalesHistory();
  } else if (tabName === "reportes") {
    await loadReports();
  } else if (tabName === "dashboard") {
  await loadReports();
  } else if (tabName === "auditoria" && isAdmin()) {
    await loadAuditLogs();
  }
}

async function apiFetch(endpoint, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  let data = {};
  try {
    data = await response.json();
  } catch (_error) {
    data = {};
  }

  if (!response.ok) {
    if (response.status === 401) {
      logout(false);
    }
    throw new Error(data.error || "Ocurrió un error en la petición");
  }

  return data;
}

function saveSession(authData) {
  token = authData.token;
  currentUser = authData.user;
  localStorage.setItem("pos_token", token);
  localStorage.setItem("pos_user", JSON.stringify(currentUser));
}

function clearSession() {
  token = "";
  currentUser = null;
  localStorage.removeItem("pos_token");
  localStorage.removeItem("pos_user");
}

async function restoreSession() {
  try {
    const response = await apiFetch("/auth/me");
    currentUser = response.user;
    localStorage.setItem("pos_user", JSON.stringify(currentUser));
    showApp();
    await loadInitialData();
  } catch (_error) {
    clearSession();
    showLogin();
  }
}

async function loadInitialData() {
  if (isAdmin()) {
  switchTab("dashboard");
} else {
  switchTab("ventas");
}

  resetProductForm();
  clearMessages();

  await Promise.all([
    refreshProducts(),
    loadSalesHistory(),
    loadReports(),
    loadCashInfo(),
  ]);

  if (isAdmin()) {
    await loadAuditLogs();
  }
}

async function onLoginSubmit(event) {
  event.preventDefault();
  setMessage(ui.loginMessage, "", "info");

  try {
    const response = await apiFetch("/auth/login", {
      method: "POST",
      body: {
        username: ui.username.value.trim(),
        password: ui.password.value,
      },
    });

    saveSession(response);
    ui.password.value = "";
    setMessage(ui.loginMessage, "Inicio de sesión exitoso", "success");
    showApp();
    await loadInitialData();
  } catch (error) {
    setMessage(ui.loginMessage, error.message, "error");
  }
}

function logout(showMessage = true) {
  clearSession();

  [paymentChart, dailyChart, topProductsChart].forEach((chart) => {
    if (chart) {
      chart.destroy();
    }
  });

  paymentChart = null;
  dailyChart = null;
  topProductsChart = null;

  products = [];
  salesCache = [];
  cart = [];
  lastSale = null;
  editingProductId = null;

  ui.loginForm.reset();
  ui.historyDetail.textContent = "Selecciona una venta para ver el detalle.";

  showLogin();

  if (showMessage) {
    setMessage(ui.loginMessage, "Sesión cerrada", "info");
  }
}

function clearMessages() {
  setMessage(ui.saleMessage, "", "info");
  setMessage(ui.productMessage, "", "info");
  setMessage(ui.historyMessage, "", "info");
  setMessage(ui.reportsMessage, "", "info");
  setMessage(ui.cashMessage, "", "info");
  setMessage(ui.auditMessage, "", "info");
}

async function refreshProducts() {
  products = await apiFetch("/products");
  renderSaleProducts();
  renderProductsTable();
}

function renderSaleProducts() {
  const term = ui.saleProductSearch.value.trim().toLowerCase();
  const filtered = products.filter((product) => {
    if (!product.active) {
      return false;
    }
    if (!term) {
      return true;
    }
    return (
    product.name.toLowerCase().includes(term) ||
    (product.sku || "").toLowerCase().includes(term)
    (product.category || "").toLowerCase().includes(term)
  );
  });

  if (filtered.length === 0) {
    ui.saleProductsBody.innerHTML =
      "<tr><td colspan='5'>No hay productos para mostrar.</td></tr>";
    return;
  }

  ui.saleProductsBody.innerHTML = filtered
    .map((product) => {
      const disabled = product.stock <= 0 ? "disabled" : "";
      return `
        <tr>
          <td>${escapeHtml(product.sku)}</td>
          <td>${escapeHtml(product.name)}</td>
          <td>${formatMoney(product.price)}</td>
          <td>${product.stock}</td>
          <td>
            <button class="small" ${disabled} onclick="addToCart(${product.id})">+</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function getProductById(productId) {
  return products.find((product) => product.id === productId);
}

function addToCart(productId) {
  const product = getProductById(productId);
  if (!product || !product.active) {
    setMessage(ui.saleMessage, "Producto no disponible", "error");
    return;
  }

  const cartItem = cart.find((item) => item.productId === productId);
  const currentQty = cartItem ? cartItem.quantity : 0;
  if (currentQty + 1 > product.stock) {
    setMessage(ui.saleMessage, `Stock insuficiente para ${product.name}`, "error");
    return;
  }

  if (cartItem) {
    cartItem.quantity += 1;
  } else {
    cart.push({ productId, quantity: 1 });
  }

  setMessage(ui.saleMessage, "", "info");
  renderCart();
}

function changeCartQuantity(productId, delta) {
  const cartItem = cart.find((item) => item.productId === productId);
  const product = getProductById(productId);
  if (!cartItem || !product) {
    return;
  }

  const nextQty = cartItem.quantity + delta;
  if (nextQty <= 0) {
    cart = cart.filter((item) => item.productId !== productId);
  } else if (nextQty > product.stock) {
    setMessage(ui.saleMessage, `Stock insuficiente para ${product.name}`, "error");
    return;
  } else {
    cartItem.quantity = nextQty;
  }

  renderCart();
}

function removeFromCart(productId) {
  cart = cart.filter((item) => item.productId !== productId);
  renderCart();
}

function calculateCartTotals() {
  const subtotal = cart.reduce((sum, item) => {
    const product = getProductById(item.productId);
    if (!product) {
      return sum;
    }
    return sum + product.price * item.quantity;
  }, 0);

  const roundedSubtotal = Number(subtotal.toFixed(2));
  const tax = Number((roundedSubtotal * TAX_RATE).toFixed(2));
  const total = Number((roundedSubtotal + tax).toFixed(2));

  return { subtotal: roundedSubtotal, tax, total };
}

function renderCart() {
  if (cart.length === 0) {
    ui.cartBody.innerHTML = "<tr><td colspan='5'>Carrito vacío.</td></tr>";
  } else {
    ui.cartBody.innerHTML = cart
      .map((item) => {
        const product = getProductById(item.productId);
        if (!product) {
          return "";
        }
        const lineTotal = product.price * item.quantity;
        return `
          <tr>
            <td>${escapeHtml(product.name)}</td>
            <td>
              <button class="small secondary" onclick="changeCartQuantity(${product.id}, -1)">-</button>
              <strong style="margin:0 6px;">${item.quantity}</strong>
              <button class="small secondary" onclick="changeCartQuantity(${product.id}, 1)">+</button>
            </td>
            <td>${formatMoney(product.price)}</td>
            <td>${formatMoney(lineTotal)}</td>
            <td>
              <button class="small danger" onclick="removeFromCart(${product.id})">x</button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  const totals = calculateCartTotals();
  ui.subtotalValue.textContent = formatMoney(totals.subtotal);
  ui.taxValue.textContent = formatMoney(totals.tax);
  ui.totalValue.textContent = formatMoney(totals.total);
}

async function completeSale() {
  if (cart.length === 0) {
    setMessage(ui.saleMessage, "Agrega productos al carrito antes de vender", "error");
    return;
  }

  try {
    const sale = await apiFetch("/sales", {
      method: "POST",
      body: {
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        paymentMethod: ui.paymentMethod.value,
        notes: ui.saleNotes.value.trim(),
      },
    });

    lastSale = sale;
    cart = [];
    ui.saleNotes.value = "";
    renderCart();
    renderReceipt(sale);
    setMessage(
      ui.saleMessage,
      `Venta guardada correctamente. Recibo: ${sale.receiptNumber}`,
      "success"
    );

    await Promise.all([refreshProducts(), loadSalesHistory(), loadReports(), loadCashInfo()]);
  } catch (error) {
    setMessage(ui.saleMessage, error.message, "error");
  }
}

function renderReceipt(sale) {
  if (!sale) {
    ui.receiptCard.classList.add("hidden");
    return;
  }

  const rows = sale.items
    .map(
      (item) =>
        `${item.quantity} x ${item.productName}  ${formatMoney(item.lineTotal)}`
    )
    .join("\n");

  const receiptText =
    `Recibo: ${sale.receiptNumber}\n` +
    `Fecha: ${formatDate(sale.createdAt)}\n` +
    `Cajero: ${sale.cashier}\n` +
    `Método: ${sale.paymentMethod}\n\n` +
    `${rows}\n\n` +
    `Subtotal: ${formatMoney(sale.subtotal)}\n` +
    `Impuesto: ${formatMoney(sale.tax)}\n` +
    `Total: ${formatMoney(sale.total)}`;

  ui.receiptContent.innerHTML = `<pre>${escapeHtml(receiptText)}</pre>`;
  ui.receiptCard.classList.remove("hidden");
}

function printReceipt() {
  if (!lastSale) {
    setMessage(ui.saleMessage, "No hay recibo para imprimir", "error");
    return;
  }

  const printable = `
    <html>
      <head>
        <title>Recibo ${escapeHtml(lastSale.receiptNumber)}</title>
        <style>
          body { font-family: Consolas, monospace; padding: 14px; }
          pre { white-space: pre-wrap; font-size: 14px; }
        </style>
      </head>
      <body>${ui.receiptContent.innerHTML}</body>
    </html>
  `;

  const popup = window.open("", "_blank", "width=420,height=640");
  if (!popup) {
    setMessage(ui.saleMessage, "No se pudo abrir la ventana de impresión", "error");
    return;
  }
  popup.document.open();
  popup.document.write(printable);
  popup.document.close();
  popup.focus();
  popup.print();
}

function renderProductsTable() {
  if (!isAdmin()) {
    return;
  }

  if (products.length === 0) {
    ui.productsBody.innerHTML =
      "<tr><td colspan='7'>No hay productos registrados.</td></tr>";
    return;
  }

  ui.productsBody.innerHTML = products
    .filter((product) => product.active)
    .map(
      (product) => `
        <tr>
          <td>${escapeHtml(product.sku)}</td>
          <td>${escapeHtml(product.name)}</td>
          <td>${escapeHtml(product.category)}</td>
          <td>${formatMoney(product.price)}</td>
          <td>${product.stock}</td>
          <td>${product.minStock}</td>
          <td>
            <button class="small secondary" onclick="editProduct(${product.id})">Editar</button>
            <button class="small danger" onclick="deleteProduct(${product.id})">Eliminar</button>
          </td>
        </tr>
      `
    )
    .join("");
}

function resetProductForm() {
  editingProductId = null;
  ui.productForm.reset();
  ui.productMinStock.value = "5";
  ui.productSubmitBtn.textContent = "Guardar producto";
  ui.productCancelBtn.classList.add("hidden");
}

async function onProductSubmit(event) {
  event.preventDefault();
  if (!isAdmin()) {
    return;
  }

  const payload = {
    name: ui.productName.value.trim(),
    sku: ui.productSku.value.trim().toUpperCase(),
    category: ui.productCategory.value.trim() || "General",
    price: Number(ui.productPrice.value),
    stock: Number(ui.productStock.value),
    minStock: Number(ui.productMinStock.value),
  };

  try {
    if (editingProductId) {
      await apiFetch(`/products/${editingProductId}`, {
        method: "PUT",
        body: payload,
      });
      setMessage(ui.productMessage, "Producto actualizado correctamente", "success");
    } else {
      await apiFetch("/products", {
        method: "POST",
        body: payload,
      });
      setMessage(ui.productMessage, "Producto creado correctamente", "success");
    }

    resetProductForm();
    await refreshProducts();
    await loadReports();
  } catch (error) {
    setMessage(ui.productMessage, error.message, "error");
  }
}

function editProduct(productId) {
  if (!isAdmin()) {
    return;
  }

  const product = getProductById(productId);
  if (!product) {
    return;
  }

  editingProductId = product.id;
  ui.productName.value = product.name;
  ui.productSku.value = product.sku;
  ui.productCategory.value = product.category;
  ui.productPrice.value = String(product.price);
  ui.productStock.value = String(product.stock);
  ui.productMinStock.value = String(product.minStock);
  ui.productSubmitBtn.textContent = "Actualizar producto";
  ui.productCancelBtn.classList.remove("hidden");
  switchTab("productos");
}

async function deleteProduct(productId) {
  if (!isAdmin()) {
    return;
  }

  const product = getProductById(productId);
  if (!product) {
    return;
  }

  const confirmed = window.confirm(
    `¿Seguro que deseas desactivar el producto "${product.name}"?`
  );
  if (!confirmed) {
    return;
  }

  try {
    await apiFetch(`/products/${productId}`, { method: "DELETE" });
    setMessage(ui.productMessage, "Producto desactivado", "success");
    await refreshProducts();
    await loadReports();
  } catch (error) {
    setMessage(ui.productMessage, error.message, "error");
  }
}

async function loadSalesHistory() {
  try {
    const query = new URLSearchParams();
    if (ui.historyFrom.value) {
      query.set("from", ui.historyFrom.value);
    }
    if (ui.historyTo.value) {
      query.set("to", ui.historyTo.value);
    }
    if (ui.historyReceipt.value.trim()) {
      query.set("receipt", ui.historyReceipt.value.trim());
    }

    const suffix = query.toString() ? `?${query.toString()}` : "";
    console.log("TOKEN:", token);
    console.log("URL:", `/sales${suffix}`);
    salesCache = await apiFetch(`/sales${suffix}`);
    console.log("VENTAS:", salesCache);
    renderSalesHistory();
  } catch (error) {
    console.error("ERROR CARGANDO HISTORIAL:", error);
    setMessage(ui.historyMessage, error.message, "error");
  }
}

function renderSalesHistory() {
  if (salesCache.length === 0) {
    ui.historyBody.innerHTML = "<tr><td colspan='7'>No hay ventas para mostrar.</td></tr>";
    return;
  }

  ui.historyBody.innerHTML = salesCache
    .map((sale) => {
      const actions = [
        `<button class="small secondary" onclick="showSaleDetail(${sale.id})">Ver</button>`,
      ];
      if (isAdmin() && sale.status === "COMPLETED") {
        actions.push(
          `<button class="small danger" onclick="cancelSale(${sale.id})">Anular</button>`
        );
      }

      return `
        <tr>
          <td>${escapeHtml(sale.receiptNumber)}</td>
          <td>${formatDate(sale.createdAt)}</td>
          <td>${escapeHtml(sale.cashier)}</td>
          <td>${escapeHtml(sale.paymentMethod)}</td>
          <td>${escapeHtml(sale.status)}</td>
          <td>${formatMoney(sale.total)}</td>
          <td>${actions.join(" ")}</td>
        </tr>
      `;
    })
    .join("");
}

async function showSaleDetail(saleId) {
  try {
    const sale = await apiFetch(`/sales/${saleId}`);
    const lines = sale.items
      .map(
        (item) =>
          `- ${item.quantity} x ${item.productName} (${formatMoney(item.unitPrice)}) = ${formatMoney(item.lineTotal)}`
      )
      .join("\n");

    ui.historyDetail.textContent =
      `Recibo: ${sale.receiptNumber}\n` +
      `Fecha: ${formatDate(sale.createdAt)}\n` +
      `Cajero: ${sale.cashier}\n` +
      `Estado: ${sale.status}\n` +
      `Método: ${sale.paymentMethod}\n\n` +
      `Productos:\n${lines}\n\n` +
      `Subtotal: ${formatMoney(sale.subtotal)}\n` +
      `Impuesto: ${formatMoney(sale.tax)}\n` +
      `Total: ${formatMoney(sale.total)}`;
  } catch (error) {
    setMessage(ui.historyMessage, error.message, "error");
  }
}

async function cancelSale(saleId) {
  if (!isAdmin()) {
    return;
  }

  const reason = window.prompt(
    "Motivo de anulación:",
    "Error de captura o devolución de cliente"
  );
  if (reason === null) {
    return;
  }

  try {
    await apiFetch(`/sales/${saleId}/cancel`, {
      method: "POST",
      body: { reason: reason.trim() },
    });
    setMessage(ui.historyMessage, "Venta anulada correctamente", "success");
    await Promise.all([refreshProducts(), loadSalesHistory(), loadReports()]);
  } catch (error) {
    setMessage(ui.historyMessage, error.message, "error");
  }
}

async function loadReports() {
  try {
    const query = new URLSearchParams();
    if (ui.reportFrom.value) {
      query.set("from", ui.reportFrom.value);
    }
    if (ui.reportTo.value) {
      query.set("to", ui.reportTo.value);
    }
    const suffix = query.toString() ? `?${query.toString()}` : "";
    const report = await apiFetch(`/reports/summary${suffix}`);
    const dailySeries = await loadDailyReport();

    ui.repTransactions.textContent = String(report.summary.totalTransactions);
    ui.repSubtotal.textContent = formatMoney(report.summary.subtotal);
    ui.repTax.textContent = formatMoney(report.summary.totalTax);
    ui.repRevenue.textContent = formatMoney(report.summary.totalRevenue);
    
ui.dashboardSales.textContent =
  formatMoney(report.summary.totalRevenue);

ui.dashboardTransactions.textContent =
  report.summary.totalTransactions;

ui.dashboardLowStock.textContent =
  report.lowStock.length;

ui.dashboardUser.textContent =
  currentUser.username;

    ui.paymentBreakdownBody.innerHTML =
      report.paymentBreakdown.length === 0
        ? "<tr><td colspan='3'>Sin datos</td></tr>"
        : report.paymentBreakdown
            .map(
              (item) => `
                <tr>
                  <td>${escapeHtml(item.paymentMethod)}</td>
                  <td>${item.totalTransactions}</td>
                  <td>${formatMoney(item.totalRevenue)}</td>
                </tr>
              `
            )
            .join("");

    ui.topProductsBody.innerHTML =
      report.topProducts.length === 0
        ? "<tr><td colspan='3'>Sin datos</td></tr>"
        : report.topProducts
            .map(
              (item) => `
                <tr>
                  <td>${escapeHtml(item.productName)}</td>
                  <td>${item.unitsSold}</td>
                  <td>${formatMoney(item.totalRevenue)}</td>
                </tr>
              `
            )
            .join("");

    ui.lowStockBody.innerHTML =
      report.lowStock.length === 0
        ? "<tr><td colspan='5'>No hay productos con stock bajo.</td></tr>"
        : report.lowStock
            .map(
              (item) => `
                <tr>
                  <td>${escapeHtml(item.sku)}</td>
                  <td>${escapeHtml(item.name)}</td>
                  <td>${escapeHtml(item.category)}</td>
                  <td>${item.stock}</td>
                  <td>${item.minStock}</td>
                </tr>
              `
            )
            .join("");

    renderReportCharts(report, dailySeries);
    setMessage(ui.reportsMessage, "", "info");
  } catch (error) {
    setMessage(ui.reportsMessage, error.message, "error");
  }
}

async function loadDailyReport() {
  try {
    const query = new URLSearchParams();
    if (ui.reportFrom.value) {
      query.set("from", ui.reportFrom.value);
    }
    if (ui.reportTo.value) {
      query.set("to", ui.reportTo.value);
    }
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return await apiFetch(`/reports/daily${suffix}`);
  } catch (_error) {
    return [];
  }
}

function renderReportCharts(report, dailySeries) {
  paymentChart = createOrUpdateChart(paymentChart, ui.paymentChartCanvas, {
    type: "doughnut",
    data: {
      labels: report.paymentBreakdown.map((item) => item.paymentMethod),
      datasets: [
        {
          data: report.paymentBreakdown.map((item) => item.totalRevenue),
          backgroundColor: ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"],
        },
      ],
    },
    options: {
      plugins: {
        legend: { position: "bottom" },
      },
    },
  });

  topProductsChart = createOrUpdateChart(topProductsChart, ui.topProductsChartCanvas, {
    type: "bar",
    data: {
      labels: report.topProducts.map((item) => item.productName),
      datasets: [
        {
          label: "Ingresos",
          data: report.topProducts.map((item) => item.totalRevenue),
          backgroundColor: "#2563eb",
        },
      ],
    },
    options: {
      plugins: {
        legend: { display: false },
      },
      scales: {
        y: { beginAtZero: true },
      },
    },
  });

  dailyChart = createOrUpdateChart(dailyChart, ui.dailyChartCanvas, {
    type: "line",
    data: {
      labels: dailySeries.map((item) => item.date),
      datasets: [
        {
          label: "Ingresos diarios",
          data: dailySeries.map((item) => item.totalRevenue),
          borderColor: "#2563eb",
          backgroundColor: "rgba(37, 99, 235, 0.2)",
          fill: true,
          tension: 0.35,
        },
      ],
    },
    options: {
      plugins: {
        legend: { display: false },
      },
      scales: {
        y: { beginAtZero: true },
      },
    },
  });
}

function createOrUpdateChart(existingChart, canvas, config) {
  if (!canvas) {
    return existingChart;
  }

  if (existingChart) {
    existingChart.config.type = config.type;
    existingChart.config.data = config.data;
    existingChart.config.options = config.options;
    existingChart.update();
    return existingChart;
  }

  return new Chart(canvas.getContext("2d"), config);
}

async function loadAuditLogs() {
  if (!isAdmin()) {
    return;
  }

  try {
    const logs = await apiFetch("/audit-logs?limit=100");
    renderAuditLogs(logs);
  } catch (error) {
    setMessage(ui.auditMessage, error.message, "error");
  }
}

function renderAuditLogs(logs) {
  if (!logs || logs.length === 0) {
    ui.auditLogsBody.innerHTML = "<tr><td colspan='6'>No hay registros de auditoría.</td></tr>";
    return;
  }

  ui.auditLogsBody.innerHTML = logs
    .map(
      (log) => `
        <tr>
          <td>${escapeHtml(formatDate(log.createdAt))}</td>
          <td>${escapeHtml(log.username)}</td>
          <td>${escapeHtml(log.action)}</td>
          <td>${escapeHtml(log.entity)}</td>
          <td>${log.entityId === null ? "-" : escapeHtml(String(log.entityId))}</td>
          <td>${escapeHtml(log.details || "")}</td>
        </tr>
      `
    )
    .join("");
}

async function loadCashInfo() {
  try {
    const cash = await apiFetch("/cash/current");
    renderCashInfo(cash);
  } catch (error) {
    setMessage(ui.cashMessage, error.message, "error");
  }
}

function toggleSalesAvailability(enabled) {
  ui.completeSaleBtn.disabled = !enabled;

  const buttons = document.querySelectorAll(
    "#sale-products-body button.small"
  );

  buttons.forEach((button) => {
    button.disabled = !enabled;
  });

  if (!enabled) {
    setMessage(
      ui.saleMessage,
      "Debes abrir caja antes de realizar ventas",
      "error"
    );
  } else {
    setMessage(ui.saleMessage, "", "info");
  }
}

function renderCashInfo(cash) {
  cashSessionOpen = !!cash.openSession;

  toggleSalesAvailability(cashSessionOpen);
  
  if (!cash.openSession) {
    const latest = cash.latestClosed;
    if (!latest) {
      ui.cashInfo.innerHTML = "<strong>No hay caja abierta.</strong>";
      return;
    }

    ui.cashInfo.innerHTML =
      `<strong>No hay caja abierta.</strong><br>` +
      `Último cierre: ${formatDate(latest.closedAt)}<br>` +
      `Monto esperado: ${formatMoney(latest.expectedAmount || 0)}<br>` +
      `Monto final: ${formatMoney(latest.closingAmount || 0)}<br>` +
      `Diferencia: ${formatMoney(latest.difference || 0)}`;
    return;
  }

  ui.cashInfo.innerHTML =
    `<strong>Caja abierta</strong><br>` +
    `Apertura: ${formatDate(cash.openSession.openedAt)}<br>` +
    `Monto inicial: ${formatMoney(cash.openSession.openingAmount)}`;
}

async function openCashSession(event) {
  event.preventDefault();
  try {
    const openingAmount = Number(ui.openAmount.value);
    await apiFetch("/cash/open", {
      method: "POST",
      body: { openingAmount },
    });
    ui.openCashForm.reset();
    setMessage(ui.cashMessage, "Caja abierta correctamente", "success");
    await loadCashInfo();
  } catch (error) {
    setMessage(ui.cashMessage, error.message, "error");
  }
}

async function closeCashSession(event) {
  event.preventDefault();
  try {
    const closingAmount = Number(ui.closeAmount.value);
    const response = await apiFetch("/cash/close", {
      method: "POST",
      body: { closingAmount },
    });
    ui.closeCashForm.reset();
    setMessage(
      ui.cashMessage,
      `Caja cerrada. Diferencia: ${formatMoney(response.session.difference || 0)}`,
      "success"
    );
    await loadCashInfo();
  } catch (error) {
    setMessage(ui.cashMessage, error.message, "error");
  }
}

function setMessage(element, text, type) {
  element.textContent = text || "";
  element.className = "msg";
  if (text) {
    element.classList.add(type || "info");
  }
}

function formatMoney(value) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
}

function formatDate(value) {
  if (!value) {
    return "-";
  }

  return new Date(value).toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function toDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

window.addToCart = addToCart;
window.changeCartQuantity = changeCartQuantity;
window.removeFromCart = removeFromCart;
window.editProduct = editProduct;
window.deleteProduct = deleteProduct;
window.showSaleDetail = showSaleDetail;
window.cancelSale = cancelSale;
