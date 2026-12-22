# PayTrack — Daily Payment & Personal Ledger

A full-stack personal finance and daily payment tracking web application built with **Node.js**, **Vanilla JavaScript (ES6+)**, **HTML5**, and **CSS3**. Designed to track money lent to others, money borrowed from others, loan/credit app dues, and daily expenses in one unified dashboard.

## Key Features

- **Four Payment Type Modules**:
  - **Given to People**: Track money lent to individuals, repayments received, remaining balance, and repayment progress.
  - **Taken from People**: Track money borrowed from lenders, repayments made, and remaining payable balance.
  - **Loan & Credit Apps**: Manage EMIs, loan apps, and credit card dues with due dates and payment history.
  - **Daily Spending**: Log daily expenses by category (`Food`, `Travel`, `Bills`, `Shopping`, `Health`, `Other`) with date filtering, monthly/all-time totals, and top-category insights.
- **Real-Time Summary & Net Position**: Live calculation of total receivables, total payables, daily spend, and overall net balance (`Receivable − Borrowed − Loans`).
- **Atomic File Persistence + Offline Fallback**: Custom Node.js REST API (`GET /api/data`, `PUT /api/data`) with atomic temp-file writes to `data.json`, plus automatic `localStorage` fallback when served statically.
- **Data Portability**: One-click JSON export and import for backups.
- **Mobile & LAN Ready**: Binds to `0.0.0.0` and displays the local Wi-Fi URL on startup for instant mobile browser access and home-screen installation.

## Tech Stack

- **Backend**: Node.js (`http`, `fs`, `path`, `os`) — zero external runtime dependencies
- **Frontend**: HTML5, CSS3 (CSS Grid, Flexbox, responsive dark UI), Vanilla JavaScript
- **Storage**: Atomic JSON file persistence (`data.json`) + browser `localStorage`
- **Testing**: Node.js built-in test runner (`node:test`, `node:assert`)

## Project Structure

```text
payment-tracker/
├── public/
│   ├── index.html      # Dashboard layout, summary strip, and modal markup
│   ├── styles.css      # Responsive 2x2 grid, dark theme, and mobile styles
│   └── app.js          # State management, ledger calculations, and REST sync
├── server.js           # Zero-dependency HTTP server & atomic JSON persistence
├── test.js             # Automated integration tests for API & static serving
├── package.json        # Project metadata and npm scripts
└── .gitignore          # Excludes local data files and logs
```

## Getting Started

```bash
# Start the server
npm start
# or
node server.js
```

Open `http://127.0.0.1:3456` on your computer, or use the LAN URL printed in the terminal to open it on your mobile device over the same Wi-Fi.

## Running Tests

```bash
npm test
# or
node --test test.js
```
