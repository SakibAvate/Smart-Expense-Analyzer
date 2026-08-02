# Smart Expense Analyzer

A fintech expense dashboard built from scratch with local storage, CSV import, budget tracking, forecasting, and AI-style insights generated from transaction patterns. It is dependency-light by design, so it can run locally or deploy as a static/Node app without a heavy build step.

## Features

- Dashboard with income, spend, net cash, savings rate, financial score, category mix, and cash-flow forecast.
- CSV import with automatic field mapping for common bank exports.
- Transaction add, edit, delete, search, export, and demo reset.
- Monthly budget controls with over-budget and near-budget signals.
- Local insight engine for recurring payments, anomalies, savings rate review, top categories, and projected spend.
- Browser local storage for private, client-side persistence.
- Deployment-ready config for Netlify, Render, Docker, and Vercel-style static hosting.

## Run Locally

```bash
node server.js
```

Then open:

```text
http://localhost:4173
```

No package install is required because the app uses only built-in browser APIs and Node's standard library.

If npm is available, `npm start` runs the same command.

## Test

```bash
npm test
```

The smoke test validates CSV parsing, smart categorization, monthly analytics, recurring detection, insights, and score bounds.

## CSV Format

The importer accepts common headers such as:

```csv
Date,Description,Amount,Account
2026-05-01,Payroll deposit,6200,Checking
2026-05-02,Apartment rent,-1800,Checking
```

It also understands debit/credit split columns such as `Debit`, `Credit`, `Withdrawal`, `Deposit`, `Money Out`, and `Money In`.

## Deployment

### Netlify

Use the included `netlify.toml`. Netlify can publish the `public` folder directly.

### Render

Use the included `render.yaml`, or create a Web Service with:

```text
Start command: node server.js
Port: 4173 or the PORT environment variable provided by Render
```

### Docker

```bash
docker build -t smart-expense-analyzer .
docker run -p 4173:4173 smart-expense-analyzer
```

### Vercel

Deploy as a static project and set the output directory to `public`. The app has no build command.

## Data Privacy

Transactions and budgets are stored in the browser's local storage unless you export them. This project is a product prototype and does not provide financial advice.
