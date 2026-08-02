const assert = require("assert");
const fs = require("fs");
const path = require("path");
const logic = require("../public/logic.js");

const samplePath = path.join(__dirname, "..", "public", "data", "sample-transactions.json");
const sample = JSON.parse(fs.readFileSync(samplePath, "utf8"));

const analysis = logic.analyzeFinances(sample, logic.defaultBudgets(), {
  month: "2026-05",
  currency: "USD",
  targetSavingsRate: 20
});

assert(analysis.currentTransactions.length > 0, "Expected May transactions");
assert(analysis.totals.income > 0, "Expected positive income");
assert(analysis.totals.expense > 0, "Expected expenses");
assert(analysis.categoryTotals.length > 0, "Expected category totals");
assert(analysis.insights.length > 0, "Expected generated insights");
assert(analysis.recurring.length >= 2, "Expected recurring payments");
assert(analysis.score >= 0 && analysis.score <= 100, "Expected score in range");

const csv = [
  "Date,Description,Amount,Account",
  "2026-05-21,Coffee Shop,-6.25,Credit Card",
  "2026-05-22,Client Refund,120,Checking"
].join("\n");

const imported = logic.transactionsFromCsv(csv);
assert.strictEqual(imported.length, 2, "Expected two imported rows");
assert.strictEqual(imported[0].category, "Food", "Expected smart categorization");
assert.strictEqual(imported[1].category, "Income", "Expected income categorization");

console.log("Smoke test passed: analytics, recurring detection, scoring, and CSV import are working.");
