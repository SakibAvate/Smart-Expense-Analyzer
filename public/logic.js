(function (global) {
  const categories = [
    "Housing",
    "Food",
    "Transport",
    "Utilities",
    "Health",
    "Shopping",
    "Entertainment",
    "Travel",
    "Debt",
    "Income",
    "Savings",
    "Other"
  ];

  const categoryRules = [
    ["Income", ["salary", "payroll", "deposit", "stripe", "bonus", "interest"]],
    ["Housing", ["rent", "mortgage", "apartment", "lease", "landlord"]],
    ["Food", ["grocery", "whole foods", "trader", "market", "restaurant", "cafe", "coffee", "doordash", "uber eats", "lunch"]],
    ["Transport", ["uber", "lyft", "metro", "parking", "fuel", "gas", "shell", "transit", "train"]],
    ["Utilities", ["electric", "water", "internet", "comcast", "verizon", "phone", "utility", "wifi"]],
    ["Health", ["pharmacy", "doctor", "clinic", "hospital", "therapy", "dental", "gym"]],
    ["Shopping", ["amazon", "target", "walmart", "store", "shop", "best buy", "ikea"]],
    ["Entertainment", ["netflix", "spotify", "hulu", "cinema", "movie", "games", "concert", "theater"]],
    ["Travel", ["hotel", "airbnb", "flight", "airline", "delta", "united", "booking"]],
    ["Debt", ["loan", "credit card", "student", "payment", "amex", "visa"]],
    ["Savings", ["vanguard", "robinhood", "brokerage", "investment", "savings transfer"]]
  ];

  const palette = ["#0f766e", "#c77a14", "#c2415d", "#2563aa", "#7c3aed", "#0f8b55", "#a85523", "#64748b", "#14a3a3", "#b45309", "#db2777", "#475569"];

  function uid() {
    return `txn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function monthKey(dateValue) {
    const date = new Date(`${dateValue}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function todayInput() {
    return new Date().toISOString().slice(0, 10);
  }

  function parseCurrency(value) {
    if (typeof value === "number") return value;
    if (value === null || value === undefined) return 0;
    const text = String(value).trim();
    if (!text) return 0;
    const isParenthetical = /^\(.*\)$/.test(text);
    const normalized = text.replace(/[,$\s]/g, "").replace(/[()]/g, "");
    const parsed = Number(normalized);
    if (Number.isNaN(parsed)) return 0;
    return isParenthetical ? -Math.abs(parsed) : parsed;
  }

  function normalizeLabel(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function categorizeTransaction(description, amount) {
    if (amount > 0) return "Income";
    const normalized = normalizeLabel(description);
    for (const [category, rules] of categoryRules) {
      if (rules.some((rule) => normalized.includes(rule))) {
        return category;
      }
    }
    return "Other";
  }

  function defaultBudgets() {
    return {
      Housing: 1800,
      Food: 720,
      Transport: 340,
      Utilities: 310,
      Health: 220,
      Shopping: 420,
      Entertainment: 220,
      Travel: 450,
      Debt: 500,
      Savings: 900,
      Other: 260
    };
  }

  function normalizeTransaction(input) {
    const amount = Number(parseCurrency(input.amount).toFixed(2));
    const description = String(input.description || input.merchant || "Transaction").trim();
    return {
      id: input.id || uid(),
      date: input.date || todayInput(),
      description,
      category: input.category || categorizeTransaction(description, amount),
      amount,
      account: input.account || "Checking"
    };
  }

  function splitCsvLine(line) {
    const cells = [];
    let cell = "";
    let quoted = false;

    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      const next = line[index + 1];

      if (char === '"' && quoted && next === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (char === "," && !quoted) {
        cells.push(cell.trim());
        cell = "";
      } else {
        cell += char;
      }
    }

    cells.push(cell.trim());
    return cells;
  }

  function parseCsv(text) {
    const lines = String(text || "")
      .replace(/\r/g, "")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) return [];

    const headers = splitCsvLine(lines[0]).map((header) => normalizeLabel(header));
    const rows = lines.slice(1).map(splitCsvLine);

    return rows.map((row) => {
      const record = {};
      headers.forEach((header, index) => {
        record[header] = row[index] || "";
      });
      return record;
    });
  }

  function firstValue(record, keys) {
    for (const key of keys) {
      const normalizedKey = normalizeLabel(key);
      if (record[normalizedKey]) return record[normalizedKey];
    }
    return "";
  }

  function transactionsFromCsv(text) {
    return parseCsv(text)
      .map((record) => {
        const debit = parseCurrency(firstValue(record, ["debit", "withdrawal", "money out", "spent"]));
        const credit = parseCurrency(firstValue(record, ["credit", "deposit", "money in", "received"]));
        let amount = parseCurrency(firstValue(record, ["amount", "transaction amount", "value"]));

        if (!amount && (debit || credit)) {
          amount = Math.abs(credit) - Math.abs(debit);
        }

        const description = firstValue(record, ["description", "merchant", "name", "memo", "details", "payee"]);
        const date = firstValue(record, ["date", "posted date", "transaction date"]);
        const category = firstValue(record, ["category", "type"]);
        const account = firstValue(record, ["account", "account name", "card"]);

        if (!date || !description) return null;

        return normalizeTransaction({ date, description, amount, category, account });
      })
      .filter(Boolean);
  }

  function sum(values) {
    return values.reduce((total, value) => total + value, 0);
  }

  function byMonth(transactions, selectedMonth) {
    return transactions.filter((transaction) => monthKey(transaction.date) === selectedMonth);
  }

  function previousMonths(transactions, selectedMonth, count) {
    const selected = new Date(`${selectedMonth}-01T00:00:00`);
    return transactions.filter((transaction) => {
      const date = new Date(`${transaction.date}T00:00:00`);
      const diff = (selected.getFullYear() - date.getFullYear()) * 12 + selected.getMonth() - date.getMonth();
      return diff > 0 && diff <= count;
    });
  }

  function spendingByCategory(transactions) {
    const totals = {};
    for (const transaction of transactions) {
      if (transaction.amount >= 0 || transaction.category === "Savings") continue;
      totals[transaction.category] = (totals[transaction.category] || 0) + Math.abs(transaction.amount);
    }
    return Object.entries(totals)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }

  function buildDailyCashflow(transactions, selectedMonth) {
    const [year, month] = selectedMonth.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const rows = Array.from({ length: daysInMonth }, (_, index) => ({
      day: index + 1,
      income: 0,
      expense: 0,
      net: 0,
      cumulative: 0
    }));

    for (const transaction of transactions) {
      if (monthKey(transaction.date) !== selectedMonth) continue;
      const day = Number(transaction.date.slice(8, 10));
      const row = rows[day - 1];
      if (!row) continue;
      if (transaction.amount >= 0) row.income += transaction.amount;
      if (transaction.amount < 0) row.expense += Math.abs(transaction.amount);
      row.net += transaction.amount;
    }

    let running = 0;
    rows.forEach((row) => {
      running += row.net;
      row.cumulative = running;
    });

    return rows;
  }

  function groupByMerchant(transactions) {
    const groups = new Map();
    for (const transaction of transactions) {
      if (transaction.amount >= 0) continue;
      const label = normalizeLabel(transaction.description).replace(/\b\d{2,}\b/g, "").trim();
      const key = label.split(" ").slice(0, 4).join(" ") || "transaction";
      const group = groups.get(key) || [];
      group.push(transaction);
      groups.set(key, group);
    }
    return groups;
  }

  function detectRecurring(transactions) {
    const groups = groupByMerchant(transactions);
    const recurring = [];

    groups.forEach((items, key) => {
      if (items.length < 2) return;

      const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
      const amounts = sorted.map((item) => Math.abs(item.amount));
      const average = sum(amounts) / amounts.length;
      const dates = sorted.map((item) => new Date(`${item.date}T00:00:00`));
      const gaps = [];

      for (let index = 1; index < dates.length; index += 1) {
        gaps.push(Math.round((dates[index] - dates[index - 1]) / 86400000));
      }

      const monthlyPattern = gaps.some((gap) => gap >= 25 && gap <= 35);
      const amountStable = amounts.every((amount) => Math.abs(amount - average) <= Math.max(8, average * 0.18));

      if (monthlyPattern || (items.length >= 3 && amountStable)) {
        recurring.push({
          merchant: key.replace(/\b\w/g, (char) => char.toUpperCase()),
          average,
          count: items.length,
          lastDate: sorted[sorted.length - 1].date,
          category: sorted[sorted.length - 1].category
        });
      }
    });

    return recurring.sort((a, b) => b.average - a.average);
  }

  function detectAnomalies(currentTransactions, historyTransactions) {
    const historyByCategory = {};
    for (const transaction of historyTransactions) {
      if (transaction.amount >= 0) continue;
      const category = transaction.category || "Other";
      historyByCategory[category] = historyByCategory[category] || [];
      historyByCategory[category].push(Math.abs(transaction.amount));
    }

    return currentTransactions
      .filter((transaction) => transaction.amount < 0)
      .map((transaction) => {
        const category = transaction.category || "Other";
        const history = historyByCategory[category] || [];
        const baseline = history.length ? sum(history) / history.length : 0;
        const amount = Math.abs(transaction.amount);
        const isAnomaly = baseline > 0 ? amount > baseline * 1.8 && amount - baseline > 60 : amount > 250;
        return isAnomaly
          ? {
              transaction,
              baseline,
              variance: baseline ? (amount - baseline) / baseline : 1
            }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => Math.abs(b.transaction.amount) - Math.abs(a.transaction.amount));
  }

  function analyzeFinances(transactionsInput, budgetsInput, settingsInput) {
    const transactions = transactionsInput.map(normalizeTransaction).sort((a, b) => b.date.localeCompare(a.date));
    const budgets = { ...defaultBudgets(), ...(budgetsInput || {}) };
    const settings = { currency: "USD", targetSavingsRate: 20, month: monthKey(todayInput()), ...(settingsInput || {}) };
    const selectedMonth = settings.month || monthKey(todayInput());
    const current = byMonth(transactions, selectedMonth);
    const history = previousMonths(transactions, selectedMonth, 6);

    const income = sum(current.filter((transaction) => transaction.amount > 0).map((transaction) => transaction.amount));
    const expense = Math.abs(sum(current.filter((transaction) => transaction.amount < 0 && transaction.category !== "Savings").map((transaction) => transaction.amount)));
    const savings = Math.abs(sum(current.filter((transaction) => transaction.category === "Savings").map((transaction) => transaction.amount)));
    const net = income - expense - savings;
    const savingsRate = income ? ((income - expense) / income) * 100 : 0;
    const categoryTotals = spendingByCategory(current);
    const recurring = detectRecurring(transactions);
    const anomalies = detectAnomalies(current, history);
    const dailyCashflow = buildDailyCashflow(current, selectedMonth);
    const [year, month] = selectedMonth.split("-").map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const today = new Date();
    const isCurrentMonth = selectedMonth === monthKey(todayInput());
    const elapsedDays = isCurrentMonth ? Math.max(1, Math.min(today.getDate(), daysInMonth)) : daysInMonth;
    const projectedSpend = expense ? (expense / elapsedDays) * daysInMonth : 0;

    const budgetStatus = Object.entries(budgets)
      .filter(([category]) => category !== "Income")
      .map(([category, limit]) => {
        const spent = categoryTotals.find((item) => item.category === category)?.amount || 0;
        const percent = limit ? (spent / limit) * 100 : 0;
        return {
          category,
          limit,
          spent,
          percent,
          state: percent >= 100 ? "over" : percent >= 80 ? "warn" : "ok"
        };
      })
      .sort((a, b) => b.percent - a.percent);

    const insights = [];
    const overBudget = budgetStatus.filter((item) => item.percent >= 100);
    const nearBudget = budgetStatus.filter((item) => item.percent >= 80 && item.percent < 100);
    const topCategory = categoryTotals[0];
    const recurringTotal = sum(recurring.map((item) => item.average));

    if (savingsRate < settings.targetSavingsRate) {
      insights.push({
        severity: "warning",
        title: "Savings rate is below target",
        body: `Your savings rate is ${Math.round(savingsRate)}%, below the ${settings.targetSavingsRate}% target.`,
        action: "Trim flexible categories or move savings right after income lands."
      });
    } else {
      insights.push({
        severity: "positive",
        title: "Savings rate is on track",
        body: `Your current savings rate is ${Math.round(savingsRate)}%, which clears the ${settings.targetSavingsRate}% target.`,
        action: "Keep the recurring transfer in place and review variable spend weekly."
      });
    }

    if (overBudget.length) {
      const item = overBudget[0];
      insights.push({
        severity: "critical",
        title: `${item.category} is over budget`,
        body: `${item.category} spending is at ${Math.round(item.percent)}% of the monthly limit.`,
        action: "Pause non-essential purchases in this category until next month."
      });
    } else if (nearBudget.length) {
      const item = nearBudget[0];
      insights.push({
        severity: "warning",
        title: `${item.category} is close to budget`,
        body: `${item.category} is already at ${Math.round(item.percent)}% of its limit.`,
        action: "Set a smaller weekly cap for the rest of the month."
      });
    }

    if (anomalies.length) {
      const anomaly = anomalies[0];
      insights.push({
        severity: "info",
        title: "Large transaction detected",
        body: `${anomaly.transaction.description} is unusually high for ${anomaly.transaction.category}.`,
        action: "Verify it was expected and tag it as one-time if needed."
      });
    }

    if (topCategory) {
      insights.push({
        severity: "info",
        title: `${topCategory.category} leads spend`,
        body: `${topCategory.category} accounts for ${Math.round((topCategory.amount / Math.max(expense, 1)) * 100)}% of this month's expenses.`,
        action: "Review the three largest transactions before changing the budget."
      });
    }

    if (recurring.length) {
      insights.push({
        severity: "info",
        title: "Recurring spend baseline",
        body: `Detected ${recurring.length} recurring payments averaging ${Math.round(recurringTotal)} per month.`,
        action: "Cancel unused subscriptions and negotiate bills that renew monthly."
      });
    }

    if (!insights.length) {
      insights.push({
        severity: "positive",
        title: "No major issues found",
        body: "Your current month looks balanced based on available transactions.",
        action: "Keep importing data weekly for better recommendations."
      });
    }

    const budgetPenalty = Math.min(30, overBudget.length * 8 + nearBudget.length * 3);
    const savingsPenalty = savingsRate >= settings.targetSavingsRate ? 0 : Math.min(25, settings.targetSavingsRate - savingsRate);
    const anomalyPenalty = Math.min(15, anomalies.length * 4);
    const recurringPenalty = income ? Math.min(15, (recurringTotal / income) * 25) : 0;
    const score = Math.round(Math.max(0, Math.min(100, 92 - budgetPenalty - savingsPenalty - anomalyPenalty - recurringPenalty)));

    return {
      settings,
      selectedMonth,
      transactions,
      currentTransactions: current,
      totals: {
        income,
        expense,
        savings,
        net,
        savingsRate,
        projectedSpend,
        recurringTotal
      },
      categoryTotals,
      budgetStatus,
      recurring,
      anomalies,
      dailyCashflow,
      insights,
      score
    };
  }

  const api = {
    categories,
    palette,
    defaultBudgets,
    normalizeTransaction,
    categorizeTransaction,
    transactionsFromCsv,
    analyzeFinances,
    monthKey,
    todayInput,
    parseCurrency
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  global.SmartExpenseLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
