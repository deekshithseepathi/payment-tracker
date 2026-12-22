const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT || 3456;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');

const DEFAULT_DATA = {
  currency: '₹',
  people: [],
  borrowed: [],
  loans: [],
  expenses: []
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function readData() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      fs.writeFileSync(DATA_FILE, JSON.stringify(DEFAULT_DATA, null, 2), 'utf8');
      return { ...DEFAULT_DATA };
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Data file is not a ledger object');
    }
    return {
      currency: typeof parsed.currency === 'string' ? parsed.currency : '₹',
      people: Array.isArray(parsed.people) ? parsed.people : [],
      borrowed: Array.isArray(parsed.borrowed) ? parsed.borrowed : [],
      loans: Array.isArray(parsed.loans) ? parsed.loans : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : []
    };
  } catch (err) {
    console.error('Failed to read the data file:', err.message);
    // Keep a copy of the damaged file and refuse to continue, so it is never overwritten
    const backup = `${DATA_FILE}.damaged`;
    if (fs.existsSync(DATA_FILE) && !fs.existsSync(backup)) {
      fs.copyFileSync(DATA_FILE, backup);
      console.error(`A copy was saved to ${backup}`);
    }
    throw err;
  }
}

function writeData(data) {
  const sanitized = {
    currency: typeof data.currency === 'string' ? data.currency : '₹',
    people: Array.isArray(data.people) ? data.people : [],
    borrowed: Array.isArray(data.borrowed) ? data.borrowed : [],
    loans: Array.isArray(data.loans) ? data.loans : [],
    expenses: Array.isArray(data.expenses) ? data.expenses : []
  };
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(sanitized, null, 2), 'utf8');
  fs.renameSync(tmpFile, DATA_FILE);
  return sanitized;
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function serveStatic(req, res) {
  const urlPath = (req.url || '/').split('?')[0];
  const relativePath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const safePath = path.normalize(relativePath).replace(/^(\.\.(\/|\\|$))+/, '');
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(err.code === 'ENOENT' ? 404 : 500);
      res.end(err.code === 'ENOENT' ? 'Not Found' : 'Internal Server Error');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/data' && req.method === 'GET') {
    try {
      return sendJson(res, 200, readData());
    } catch {
      return sendJson(res, 500, { error: 'Data file is damaged' });
    }
  }

  if (urlPath === '/api/data' && req.method === 'PUT') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 10 * 1024 * 1024) {
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}');
        try {
          readData();
        } catch {
          return sendJson(res, 500, { error: 'Data file is damaged' });
        }
        const saved = writeData(parsed);
        sendJson(res, 200, saved);
      } catch (err) {
        sendJson(res, 400, { error: 'Invalid JSON payload' });
      }
    });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    return serveStatic(req, res);
  }

  res.writeHead(405);
  res.end('Method Not Allowed');
});

server.listen(PORT, HOST, () => {
  console.log(`Payment Tracker running locally: http://127.0.0.1:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`Open on mobile (same Wi-Fi): http://${net.address}:${PORT}`);
      }
    }
  }
});
