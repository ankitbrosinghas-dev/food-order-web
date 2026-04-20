const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'orders.json');
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const STATUSES = new Set(['pending', 'accepted', 'ready', 'completed', 'cancelled']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function cleanItems(items) {
  if (!Array.isArray(items) || !items.length) return null;
  return items.map(item => ({
    name: String(item.name || '').trim().slice(0, 80),
    qty: Math.max(1, Math.min(99, Number(item.qty) || 1)),
    price: Math.max(0, Number(item.price) || 0)
  })).filter(item => item.name);
}

function normalizeDbOrder(row) {
  return {
    id: row.id,
    token: row.token,
    customer: row.customer,
    phone: row.phone || '',
    items: typeof row.items === 'string' ? JSON.parse(row.items) : row.items,
    total: Number(row.total),
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    note: row.note || ''
  };
}

function createJsonStore() {
  function ensureDataFile() {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, '[]\n');
  }

  function readOrders() {
    ensureDataFile();
    try {
      const data = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      return Array.isArray(data) ? data : [];
    } catch (err) {
      return [];
    }
  }

  function writeOrders(orders) {
    ensureDataFile();
    fs.writeFileSync(DATA_FILE, JSON.stringify(orders, null, 2) + '\n');
  }

  function nextToken(orders) {
    const max = orders.reduce((highest, order) => {
      const n = parseInt(order.token, 10);
      return Number.isFinite(n) ? Math.max(highest, n) : highest;
    }, 0);
    return String(max + 1).padStart(2, '0');
  }

  return {
    name: 'JSON file',

    async init() {
      ensureDataFile();
    },

    async getOrders() {
      return readOrders();
    },

    async createOrder(customer, phone, items) {
      const orders = readOrders();
      const now = new Date().toISOString();
      const order = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        token: nextToken(orders),
        customer,
        phone,
        items,
        total: items.reduce((sum, item) => sum + item.qty * item.price, 0),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
        note: ''
      };

      orders.unshift(order);
      writeOrders(orders);
      return order;
    },

    async updateOrderStatus(id, status) {
      const orders = readOrders();
      const order = orders.find(item => item.id === id);
      if (!order) return null;

      order.status = status;
      order.updatedAt = new Date().toISOString();
      writeOrders(orders);
      return order;
    },

    async clearOrders() {
      writeOrders([]);
      return [];
    }
  };
}

function createPostgresStore() {
  let Pool;
  try {
    ({ Pool } = require('pg'));
  } catch (err) {
    throw new Error('DATABASE_URL is set, but the pg package is missing. Run npm install first.');
  }

  const dbUrl = process.env.DATABASE_URL;
  const usesLocalDb = /@(localhost|127\.0\.0\.1)(:|\/)/.test(dbUrl);

  const pool = new Pool({
    connectionString: dbUrl,
    ssl: process.env.PGSSLMODE === 'disable' || usesLocalDb ? false : { rejectUnauthorized: false }
  });

  return {
    name: 'PostgreSQL',

    async init() {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          token TEXT NOT NULL UNIQUE,
          customer TEXT NOT NULL,
          phone TEXT NOT NULL DEFAULT '',
          items JSONB NOT NULL,
          total NUMERIC(10, 2) NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          note TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query("ALTER TABLE orders ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';");
      await pool.query('CREATE SEQUENCE IF NOT EXISTS order_token_seq START 1;');
    },

    async getOrders() {
      const result = await pool.query(`
        SELECT id, token, customer, phone, items, total, status, note, created_at, updated_at
        FROM orders
        ORDER BY created_at DESC;
      `);
      return result.rows.map(normalizeDbOrder);
    },

    async createOrder(customer, phone, items) {
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const total = items.reduce((sum, item) => sum + item.qty * item.price, 0);

      const result = await pool.query(`
        INSERT INTO orders (id, token, customer, phone, items, total)
        VALUES (
          $1,
          LPAD(nextval('order_token_seq')::TEXT, 2, '0'),
          $2,
          $3,
          $4::jsonb,
          $5
        )
        RETURNING id, token, customer, phone, items, total, status, note, created_at, updated_at;
      `, [id, customer, phone, JSON.stringify(items), total]);

      return normalizeDbOrder(result.rows[0]);
    },

    async updateOrderStatus(id, status) {
      const result = await pool.query(`
        UPDATE orders
        SET status = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING id, token, customer, phone, items, total, status, note, created_at, updated_at;
      `, [id, status]);

      return result.rows[0] ? normalizeDbOrder(result.rows[0]) : null;
    },

    async clearOrders() {
      await pool.query('DELETE FROM orders;');
      await pool.query('ALTER SEQUENCE order_token_seq RESTART WITH 1;');
      return [];
    }
  };
}

const store = process.env.DATABASE_URL ? createPostgresStore() : createJsonStore();

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...corsHeaders()
  });
  res.end(JSON.stringify(data));
}

function sendCorsPreflight(res) {
  res.writeHead(204, {
    ...corsHeaders(),
    'Access-Control-Max-Age': '86400'
  });
  res.end();
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > 1_000_000) {
        req.destroy();
        reject(new Error('Request body is too large.'));
      }
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (err) { reject(new Error('Invalid JSON.')); }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  if (url.pathname === '/api/orders' && req.method === 'GET') {
    sendJson(res, 200, await store.getOrders());
    return true;
  }

  if (url.pathname === '/api/orders' && req.method === 'POST') {
    try {
      const body = await readBody(req);
      const items = cleanItems(body.items);
      if (!items) {
        sendJson(res, 400, { error: 'Order must contain at least one item.' });
        return true;
      }

      const customer = String(body.customer || '').trim().slice(0, 40);
      const phone = String(body.phone || '').trim().replace(/[^\d+]/g, '').slice(0, 15);
      if (!customer) {
        sendJson(res, 400, { error: 'Customer name is required.' });
        return true;
      }
      if (!phone || phone.replace(/\D/g, '').length < 10) {
        sendJson(res, 400, { error: 'Valid phone number is required.' });
        return true;
      }

      const order = await store.createOrder(customer, phone, items);
      sendJson(res, 201, order);
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
    return true;
  }

  if (url.pathname.startsWith('/api/orders/') && req.method === 'PATCH') {
    try {
      const id = decodeURIComponent(url.pathname.replace('/api/orders/', ''));
      const body = await readBody(req);
      if (!STATUSES.has(body.status)) {
        sendJson(res, 400, { error: 'Invalid order status.' });
        return true;
      }

      const order = await store.updateOrderStatus(id, body.status);
      if (!order) {
        sendJson(res, 404, { error: 'Order not found.' });
        return true;
      }

      sendJson(res, 200, order);
    } catch (err) {
      sendJson(res, 400, { error: err.message });
    }
    return true;
  }

  if (url.pathname === '/api/orders' && req.method === 'DELETE') {
    sendJson(res, 200, await store.clearOrders());
    return true;
  }

  return false;
}

function serveStatic(req, res, url) {
  const requested = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  const filePath = path.normalize(path.join(ROOT, requested));

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'OPTIONS') {
      sendCorsPreflight(res);
      return;
    }
    if (await handleApi(req, res, url)) return;
    serveStatic(req, res, url);
  } catch (err) {
    sendJson(res, 500, { error: 'Server error.' });
  }
});

store.init().then(() => {
  server.listen(PORT, HOST, () => {
    console.log(`Cafe Chai Terminal running at http://localhost:${PORT}`);
    console.log(`Order storage: ${store.name}`);
  });
}).catch(err => {
  console.error('Failed to start Cafe Chai Terminal:', err.message);
  process.exit(1);
});
