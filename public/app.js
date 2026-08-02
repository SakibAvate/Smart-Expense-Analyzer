const logic = window.SmartExpenseLogic;
const storageKey = "smart-expense-analyzer-state-v1";
const themeKey = "smart-expense-analyzer-theme";

const state = {
  transactions: [],
  budgets: logic.defaultBudgets(),
  settings: {
    currency: "USD",
    targetSavingsRate: 20,
    month: logic.monthKey(logic.todayInput())
  }
};

const elements = {
  navItems: document.querySelectorAll(".nav-item"),
  views: document.querySelectorAll(".view"),
  sidebarScore: document.querySelector("#sidebarScore"),
  sidebarScoreBar: document.querySelector("#sidebarScoreBar"),
  monthFilter: document.querySelector("#monthFilter"),
  currencySelect: document.querySelector("#currencySelect"),
  savingsTarget: document.querySelector("#savingsTarget"),
  metricGrid: document.querySelector("#metricGrid"),
  monthSummary: document.querySelector("#monthSummary"),
  categoryDonut: document.querySelector("#categoryDonut"),
  cashflowChart: document.querySelector("#cashflowChart"),
  categoryLegend: document.querySelector("#categoryLegend"),
  donutTotal: document.querySelector("#donutTotal"),
  topCategoryBadge: document.querySelector("#topCategoryBadge"),
  forecastBadge: document.querySelector("#forecastBadge"),
  transactionRows: document.querySelector("#transactionRows"),
  transactionSearch: document.querySelector("#transactionSearch"),
  budgetGrid: document.querySelector("#budgetGrid"),
  insightGrid: document.querySelector("#insightGrid"),
  recurringList: document.querySelector("#recurringList"),
  recurringBadge: document.querySelector("#recurringBadge"),
  transactionDialog: document.querySelector("#transactionDialog"),
  transactionForm: document.querySelector("#transactionForm"),
  transactionDialogTitle: document.querySelector("#transactionDialogTitle"),
  transactionId: document.querySelector("#transactionId"),
  transactionDate: document.querySelector("#transactionDate"),
  transactionAmount: document.querySelector("#transactionAmount"),
  transactionDescription: document.querySelector("#transactionDescription"),
  transactionCategory: document.querySelector("#transactionCategory"),
  transactionAccount: document.querySelector("#transactionAccount"),
  importDialog: document.querySelector("#importDialog"),
  importForm: document.querySelector("#importForm"),
  csvFile: document.querySelector("#csvFile"),
  csvPaste: document.querySelector("#csvPaste"),
  importStatus: document.querySelector("#importStatus"),
  importButton: document.querySelector("#importButton"),
  addButton: document.querySelector("#addButton"),
  exportButton: document.querySelector("#exportButton"),
  demoButton: document.querySelector("#demoButton"),
  themeToggle: document.querySelector("#themeToggle"),
  toast: document.querySelector("#toast")
};

let analysis = null;
let toastTimer = null;

function formatMoney(value, options = {}) {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: state.settings.currency,
    maximumFractionDigits: options.cents ? 2 : 0
  }).format(value || 0);
}

function formatPercent(value) {
  return `${Math.round(value || 0)}%`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    elements.toast.classList.remove("show");
  }, 2600);
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify(state));
}

function loadSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!saved) return false;
    state.transactions = Array.isArray(saved.transactions) ? saved.transactions.map(logic.normalizeTransaction) : [];
    state.budgets = { ...logic.defaultBudgets(), ...(saved.budgets || {}) };
    state.settings = {
      ...state.settings,
      ...(saved.settings || {})
    };
    return state.transactions.length > 0;
  } catch (error) {
    console.warn("Unable to load saved state", error);
    return false;
  }
}

async function loadSampleTransactions() {
  try {
    const response = await fetch("data/sample-transactions.json", { cache: "no-cache" });
    if (!response.ok) throw new Error(`Sample fetch failed: ${response.status}`);
    const sample = await response.json();
    return sample.map(logic.normalizeTransaction);
  } catch (error) {
    console.warn("Falling back to embedded sample", error);
    return [
      logic.normalizeTransaction({ date: "2026-05-01", description: "Payroll deposit", amount: 6200, category: "Income", account: "Checking" }),
      logic.normalizeTransaction({ date: "2026-05-02", description: "Apartment rent", amount: -1800, category: "Housing", account: "Checking" }),
      logic.normalizeTransaction({ date: "2026-05-03", description: "Whole Foods Market", amount: -126.4, category: "Food", account: "Credit Card" }),
      logic.normalizeTransaction({ date: "2026-05-04", description: "Metro pass", amount: -86, category: "Transport", account: "Credit Card" }),
      logic.normalizeTransaction({ date: "2026-05-07", description: "Netflix", amount: -18.99, category: "Entertainment", account: "Credit Card" }),
      logic.normalizeTransaction({ date: "2026-05-11", description: "Vanguard savings transfer", amount: -850, category: "Savings", account: "Checking" })
    ];
  }
}

function latestMonth(transactions) {
  const keys = transactions.map((transaction) => logic.monthKey(transaction.date)).filter(Boolean).sort();
  return keys[keys.length - 1] || logic.monthKey(logic.todayInput());
}

function activateView(name) {
  elements.navItems.forEach((item) => item.classList.toggle("active", item.dataset.view === name));
  elements.views.forEach((view) => view.classList.toggle("active", view.id === `view-${name}`));
}

function syncToolbar() {
  elements.monthFilter.value = state.settings.month;
  elements.currencySelect.value = state.settings.currency;
  elements.savingsTarget.value = state.settings.targetSavingsRate;
}

function populateCategories() {
  elements.transactionCategory.innerHTML = logic.categories
    .map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`)
    .join("");
}

function metricCard(label, value, note, tone = "") {
  return `
    <article class="metric-card ${tone}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </article>
  `;
}

function renderMetrics() {
  const totals = analysis.totals;
  elements.metricGrid.innerHTML = [
    metricCard("Income", formatMoney(totals.income), "Money in this month"),
    metricCard("Expenses", formatMoney(totals.expense), `${formatMoney(totals.projectedSpend)} projected`),
    metricCard("Net cash", formatMoney(totals.net), totals.net >= 0 ? "Positive cash flow" : "Cash burn this month", totals.net < 0 ? "danger" : ""),
    metricCard("Savings rate", formatPercent(totals.savingsRate), `${state.settings.targetSavingsRate}% target`)
  ].join("");

  elements.monthSummary.textContent = `${analysis.currentTransactions.length} transactions analyzed for ${state.settings.month}.`;
  elements.sidebarScore.textContent = analysis.score;
  elements.sidebarScoreBar.style.width = `${analysis.score}%`;
}

function resizeCanvas(canvas, height, maxWidth) {
  const parentWidth = canvas.parentElement?.clientWidth || maxWidth || 320;
  const width = Math.max(220, Math.min(parentWidth, maxWidth || parentWidth));
  const ratio = window.devicePixelRatio || 1;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  canvas.width = Math.floor(width * ratio);
  canvas.height = Math.floor(height * ratio);
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
}

function drawEmptyRing(context, width, height) {
  const radius = Math.min(width, height) / 2 - 18;
  context.clearRect(0, 0, width, height);
  context.beginPath();
  context.arc(width / 2, height / 2, radius, 0, Math.PI * 2);
  context.lineWidth = 24;
  context.strokeStyle = getComputedStyle(document.body).getPropertyValue("--surface-2").trim();
  context.stroke();
}

function drawCategoryChart() {
  const data = analysis.categoryTotals.slice(0, 8);
  const { context, width, height } = resizeCanvas(elements.categoryDonut, Math.min(280, elements.categoryDonut.parentElement.clientWidth - 16), 280);
  const total = data.reduce((value, item) => value + item.amount, 0);
  elements.donutTotal.textContent = formatMoney(total);
  elements.topCategoryBadge.textContent = data[0] ? data[0].category : "No spend";

  if (!total) {
    drawEmptyRing(context, width, height);
    elements.categoryLegend.innerHTML = `<p class="section-note">No expenses found for this month.</p>`;
    return;
  }

  const radius = Math.min(width, height) / 2 - 18;
  const centerX = width / 2;
  const centerY = height / 2;
  let start = -Math.PI / 2;

  context.clearRect(0, 0, width, height);
  data.forEach((item, index) => {
    const slice = (item.amount / total) * Math.PI * 2;
    context.beginPath();
    context.arc(centerX, centerY, radius, start, start + slice);
    context.lineWidth = 28;
    context.strokeStyle = logic.palette[index % logic.palette.length];
    context.stroke();
    start += slice;
  });

  elements.categoryLegend.innerHTML = data
    .map((item, index) => `
      <div class="legend-row">
        <span class="legend-label"><span class="swatch" style="background:${logic.palette[index % logic.palette.length]}"></span>${escapeHtml(item.category)}</span>
        <strong>${formatMoney(item.amount)}</strong>
      </div>
    `)
    .join("");
}

function drawCashflowChart() {
  const { context, width, height } = resizeCanvas(elements.cashflowChart, 240);
  const rows = analysis.dailyCashflow;
  const values = rows.map((row) => row.cumulative);
  const projected = analysis.totals.income - analysis.totals.projectedSpend - analysis.totals.savings;
  const minValue = Math.min(0, ...values, projected);
  const maxValue = Math.max(1, ...values, projected);
  const padding = { top: 16, right: 16, bottom: 30, left: 58 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const styles = getComputedStyle(document.body);

  context.clearRect(0, 0, width, height);
  context.strokeStyle = styles.getPropertyValue("--line").trim();
  context.lineWidth = 1;
  context.fillStyle = styles.getPropertyValue("--muted").trim();
  context.font = "12px Inter, sans-serif";

  for (let index = 0; index <= 4; index += 1) {
    const y = padding.top + (plotHeight / 4) * index;
    const value = maxValue - ((maxValue - minValue) / 4) * index;
    context.beginPath();
    context.moveTo(padding.left, y);
    context.lineTo(width - padding.right, y);
    context.stroke();
    context.fillText(formatMoney(value), 4, y + 4);
  }

  const xForDay = (day) => padding.left + ((day - 1) / Math.max(rows.length - 1, 1)) * plotWidth;
  const yForValue = (value) => padding.top + ((maxValue - value) / Math.max(maxValue - minValue, 1)) * plotHeight;

  context.strokeStyle = styles.getPropertyValue("--primary").trim();
  context.lineWidth = 3;
  context.beginPath();
  rows.forEach((row, index) => {
    const x = xForDay(row.day);
    const y = yForValue(row.cumulative);
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });
  context.stroke();

  if (rows.length) {
    const last = rows[rows.length - 1];
    context.setLineDash([5, 5]);
    context.strokeStyle = styles.getPropertyValue("--amber").trim();
    context.beginPath();
    context.moveTo(xForDay(last.day), yForValue(last.cumulative));
    context.lineTo(xForDay(rows.length), yForValue(projected));
    context.stroke();
    context.setLineDash([]);
  }

  context.fillStyle = styles.getPropertyValue("--muted").trim();
  context.fillText("1", padding.left, height - 8);
  context.fillText(String(rows.length), width - padding.right - 18, height - 8);
  elements.forecastBadge.textContent = `${formatMoney(projected)} projected net`;
}

function renderTransactions() {
  const query = elements.transactionSearch.value.trim().toLowerCase();
  const transactions = analysis.currentTransactions
    .filter((transaction) => {
      if (!query) return true;
      return [transaction.description, transaction.category, transaction.account]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  if (!transactions.length) {
    elements.transactionRows.innerHTML = `
      <tr>
        <td colspan="6">No transactions match the current filters.</td>
      </tr>
    `;
    return;
  }

  elements.transactionRows.innerHTML = transactions
    .map((transaction) => `
      <tr>
        <td>${escapeHtml(transaction.date)}</td>
        <td>${escapeHtml(transaction.description)}</td>
        <td><span class="badge">${escapeHtml(transaction.category)}</span></td>
        <td>${escapeHtml(transaction.account)}</td>
        <td class="number ${transaction.amount >= 0 ? "amount-positive" : "amount-negative"}">${formatMoney(transaction.amount, { cents: true })}</td>
        <td>
          <div class="row-actions">
            <button class="mini-button" type="button" data-edit="${escapeHtml(transaction.id)}">Edit</button>
            <button class="mini-button" type="button" data-delete="${escapeHtml(transaction.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `)
    .join("");
}

function renderBudgets() {
  elements.budgetGrid.innerHTML = analysis.budgetStatus
    .map((item) => `
      <article class="budget-card ${item.state}">
        <h3>${escapeHtml(item.category)}</h3>
        <p>${formatMoney(item.spent)} spent of ${formatMoney(item.limit)}</p>
        <div class="budget-meter" aria-hidden="true"><span style="width:${Math.min(item.percent, 120)}%"></span></div>
        <div class="budget-input-row">
          <label class="field">
            <span>Monthly limit</span>
            <input type="number" min="0" step="10" value="${Number(item.limit.toFixed(2))}" data-budget="${escapeHtml(item.category)}">
          </label>
          <strong>${formatPercent(item.percent)}</strong>
        </div>
      </article>
    `)
    .join("");
}

function renderInsights() {
  elements.insightGrid.innerHTML = analysis.insights
    .slice(0, 6)
    .map((insight) => `
      <article class="insight-card ${escapeHtml(insight.severity)}">
        <h3>${escapeHtml(insight.title)}</h3>
        <p>${escapeHtml(insight.body)}</p>
        <strong>${escapeHtml(insight.action)}</strong>
      </article>
    `)
    .join("");

  elements.recurringBadge.textContent = `${analysis.recurring.length} detected`;

  if (!analysis.recurring.length) {
    elements.recurringList.innerHTML = `<p class="section-note">No recurring payments detected yet.</p>`;
    return;
  }

  elements.recurringList.innerHTML = analysis.recurring
    .slice(0, 8)
    .map((item) => `
      <div class="recurring-row">
        <span>
          <strong>${escapeHtml(item.merchant)}</strong><br>
          ${escapeHtml(item.category)} · last seen ${escapeHtml(item.lastDate)}
        </span>
        <strong>${formatMoney(item.average, { cents: true })}</strong>
      </div>
    `)
    .join("");
}

function render() {
  analysis = logic.analyzeFinances(state.transactions, state.budgets, state.settings);
  syncToolbar();
  renderMetrics();
  drawCategoryChart();
  drawCashflowChart();
  renderTransactions();
  renderBudgets();
  renderInsights();
  saveState();
}

function openTransactionDialog(transaction) {
  const editing = Boolean(transaction);
  elements.transactionDialogTitle.textContent = editing ? "Edit transaction" : "Add transaction";
  elements.transactionId.value = transaction?.id || "";
  elements.transactionDate.value = transaction?.date || logic.todayInput();
  elements.transactionAmount.value = transaction?.amount ?? "";
  elements.transactionDescription.value = transaction?.description || "";
  elements.transactionCategory.value = transaction?.category || "Other";
  elements.transactionAccount.value = transaction?.account || "Checking";
  elements.transactionDialog.showModal();
}

function handleTransactionSave(event) {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();

  const transaction = logic.normalizeTransaction({
    id: elements.transactionId.value || undefined,
    date: elements.transactionDate.value,
    amount: elements.transactionAmount.value,
    description: elements.transactionDescription.value,
    category: elements.transactionCategory.value,
    account: elements.transactionAccount.value
  });

  if (elements.transactionId.value) {
    state.transactions = state.transactions.map((item) => (item.id === transaction.id ? transaction : item));
    showToast("Transaction updated.");
  } else {
    state.transactions.unshift(transaction);
    showToast("Transaction added.");
  }

  state.settings.month = logic.monthKey(transaction.date);
  elements.transactionDialog.close();
  render();
}

function deleteTransaction(id) {
  const transaction = state.transactions.find((item) => item.id === id);
  if (!transaction) return;
  const ok = window.confirm(`Delete "${transaction.description}"?`);
  if (!ok) return;
  state.transactions = state.transactions.filter((item) => item.id !== id);
  showToast("Transaction deleted.");
  render();
}

function exportData() {
  const payload = JSON.stringify(state, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `smart-expense-analyzer-${state.settings.month}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast("Export prepared.");
}

async function resetDemoData() {
  const ok = window.confirm("Replace current local data with demo transactions?");
  if (!ok) return;
  state.transactions = await loadSampleTransactions();
  state.budgets = logic.defaultBudgets();
  state.settings.month = latestMonth(state.transactions);
  showToast("Demo data restored.");
  render();
}

function updateImportStatus() {
  const rows = logic.transactionsFromCsv(elements.csvPaste.value);
  elements.importStatus.textContent = rows.length
    ? `${rows.length} transactions ready to import.`
    : "Waiting for CSV with date, description, and amount fields.";
}

async function readCsvFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function handleImport(event) {
  if (event.submitter?.value === "cancel") return;
  event.preventDefault();
  const rows = logic.transactionsFromCsv(elements.csvPaste.value);

  if (!rows.length) {
    elements.importStatus.textContent = "No valid rows found. Check the CSV headers and values.";
    return;
  }

  const existingKeys = new Set(state.transactions.map((item) => `${item.date}|${item.description}|${item.amount}`));
  const uniqueRows = rows.filter((item) => !existingKeys.has(`${item.date}|${item.description}|${item.amount}`));
  state.transactions = [...uniqueRows, ...state.transactions];
  state.settings.month = latestMonth(uniqueRows.length ? uniqueRows : state.transactions);
  elements.csvPaste.value = "";
  elements.csvFile.value = "";
  elements.importDialog.close();
  showToast(`${uniqueRows.length} transactions imported.`);
  render();
}

function bindEvents() {
  elements.navItems.forEach((item) => {
    item.addEventListener("click", () => activateView(item.dataset.view));
  });

  elements.monthFilter.addEventListener("change", () => {
    state.settings.month = elements.monthFilter.value || latestMonth(state.transactions);
    render();
  });

  elements.currencySelect.addEventListener("change", () => {
    state.settings.currency = elements.currencySelect.value;
    render();
  });

  elements.savingsTarget.addEventListener("change", () => {
    state.settings.targetSavingsRate = Number(elements.savingsTarget.value || 0);
    render();
  });

  elements.transactionSearch.addEventListener("input", renderTransactions);
  elements.addButton.addEventListener("click", () => openTransactionDialog());
  elements.importButton.addEventListener("click", () => {
    updateImportStatus();
    elements.importDialog.showModal();
  });
  elements.exportButton.addEventListener("click", exportData);
  elements.demoButton.addEventListener("click", resetDemoData);
  elements.transactionForm.addEventListener("submit", handleTransactionSave);
  elements.importForm.addEventListener("submit", handleImport);
  elements.csvPaste.addEventListener("input", updateImportStatus);

  elements.csvFile.addEventListener("change", async () => {
    const [file] = elements.csvFile.files;
    if (!file) return;
    elements.csvPaste.value = await readCsvFile(file);
    updateImportStatus();
  });

  elements.transactionRows.addEventListener("click", (event) => {
    const editId = event.target.dataset.edit;
    const deleteId = event.target.dataset.delete;
    if (editId) {
      openTransactionDialog(state.transactions.find((transaction) => transaction.id === editId));
    }
    if (deleteId) {
      deleteTransaction(deleteId);
    }
  });

  elements.budgetGrid.addEventListener("change", (event) => {
    const category = event.target.dataset.budget;
    if (!category) return;
    state.budgets[category] = Number(event.target.value || 0);
    render();
  });

  elements.themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem(themeKey, next);
    drawCategoryChart();
    drawCashflowChart();
  });

  window.addEventListener("resize", () => {
    window.clearTimeout(window.__smartExpenseResize);
    window.__smartExpenseResize = window.setTimeout(() => {
      drawCategoryChart();
      drawCashflowChart();
    }, 120);
  });
}

async function boot() {
  document.documentElement.dataset.theme = localStorage.getItem(themeKey) || "light";
  populateCategories();
  const hasSaved = loadSavedState();

  if (!hasSaved) {
    state.transactions = await loadSampleTransactions();
    state.budgets = logic.defaultBudgets();
    state.settings.month = latestMonth(state.transactions);
  } else if (!state.settings.month) {
    state.settings.month = latestMonth(state.transactions);
  }

  bindEvents();
  render();
}

boot();
