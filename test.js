const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const PORT = 3465;
const BASE_URL = `http://127.0.0.1:${PORT}`;
// Tests use a temporary file, never your real data.json
const DATA_FILE = path.join(os.tmpdir(), `paytrack-test-${process.pid}.json`);

let serverProc;

function startServer() {
  return new Promise((resolve, reject) => {
    serverProc = spawn('node', ['server.js'], {
      cwd: __dirname,
      env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_FILE }
    });
    let out = '';
    const timer = setTimeout(() => reject(new Error('Server startup timed out')), 5000);
    serverProc.stdout.on('data', (chunk) => {
      out += chunk.toString();
      if (out.includes(String(PORT))) {
        clearTimeout(timer);
        resolve();
      }
    });
    serverProc.stderr.on('data', (chunk) => process.stderr.write(chunk));
  });
}

test.before(startServer);

test.after(() => {
  if (serverProc) serverProc.kill();
  fs.rmSync(DATA_FILE, { force: true });
  fs.rmSync(`${DATA_FILE}.damaged`, { force: true });
});

test('GET / serves dashboard HTML with all four payment types', async () => {
  const res = await fetch(`${BASE_URL}/`);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /Given to People/);
  assert.match(html, /Taken from People/);
  assert.match(html, /Loan &amp; Credit Apps/);
  assert.match(html, /Daily Spending/);
});

test('GET /api/data returns initialized ledger schema', async () => {
  const res = await fetch(`${BASE_URL}/api/data`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(typeof data.currency, 'string');
  assert.ok(Array.isArray(data.people));
  assert.ok(Array.isArray(data.borrowed));
  assert.ok(Array.isArray(data.loans));
  assert.ok(Array.isArray(data.expenses));
});

test('PUT /api/data persists lending, borrowing, loans, and expenses', async () => {
  const payload = {
    currency: '₹',
    people: [{ id: 'p1', name: 'Rahul', transactions: [{ id: 't1', type: 'given', amount: 1000, date: '2026-12-21', note: 'UPI' }] }],
    borrowed: [{ id: 'b1', name: 'Amit', transactions: [{ id: 't2', type: 'taken', amount: 400, date: '2026-12-21', note: 'Cash' }] }],
    loans: [{ id: 'l1', name: 'Navi', kind: 'loan', dueDate: '2026-12-30', transactions: [{ id: 't3', type: 'due', amount: 2500, date: '2026-12-21', note: 'EMI' }] }],
    expenses: [{ id: 'e1', amount: 150, category: 'Food', date: '2026-12-21', note: 'Lunch' }]
  };

  const putRes = await fetch(`${BASE_URL}/api/data`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  assert.equal(putRes.status, 200);

  const getRes = await fetch(`${BASE_URL}/api/data`);
  const saved = await getRes.json();
  assert.equal(saved.people[0].name, 'Rahul');
  assert.equal(saved.borrowed[0].name, 'Amit');
  assert.equal(saved.loans[0].name, 'Navi');
  assert.equal(saved.expenses[0].amount, 150);
});

test('PUT /api/data rejects malformed JSON with 400', async () => {
  const res = await fetch(`${BASE_URL}/api/data`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: '{invalid-json'
  });
  assert.equal(res.status, 400);
});

test('Static server blocks path traversal attempts', async () => {
  const res = await fetch(`${BASE_URL}/../server.js`);
  assert.ok(res.status === 403 || res.status === 404);
});

test('A damaged data file is kept and never overwritten', async () => {
  fs.writeFileSync(DATA_FILE, '{broken', 'utf8');
  assert.equal((await fetch(`${BASE_URL}/api/data`)).status, 500);
  const res = await fetch(`${BASE_URL}/api/data`, { method: 'PUT', body: '{}' });
  assert.equal(res.status, 500);
  assert.equal(fs.readFileSync(DATA_FILE, 'utf8'), '{broken');
  assert.equal(fs.readFileSync(`${DATA_FILE}.damaged`, 'utf8'), '{broken');
});
