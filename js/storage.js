/* js/storage.js - Shared order storage.
   Uses the local API when the app is served by server.js, with localStorage fallback. */

const OrderStore = (() => {
  const KEY = 'cct_orders';
  const TOKEN_KEY = 'cct_token_counter';
  const API_BASE = (window.CCT_API_BASE || '/api/orders').replace(/\/$/, '');
  let cache = readLocal();
  let apiAvailable = location.protocol !== 'file:';

  function readLocal() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; }
    catch (e) { return []; }
  }

  function saveLocal(orders) {
    cache = Array.isArray(orders) ? orders : [];
    localStorage.setItem(KEY, JSON.stringify(cache));
  }

  function nextLocalToken() {
    const n = parseInt(localStorage.getItem(TOKEN_KEY) || '0', 10) + 1;
    localStorage.setItem(TOKEN_KEY, String(n));
    return String(n).padStart(2, '0');
  }

  async function request(path = '', options = {}) {
    if (!apiAvailable) throw new Error('Order API is not available.');

    try {
      const res = await fetch(API_BASE + path, {
        headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
        ...options
      });
      if (!res.ok) throw new Error(`Order API returned ${res.status}`);
      return await res.json();
    } catch (err) {
      apiAvailable = false;
      throw err;
    }
  }

  async function sync() {
    try {
      const orders = await request();
      saveLocal(orders);
      return orders;
    } catch (err) {
      cache = readLocal();
      return cache;
    }
  }

  function getAll() {
    return cache;
  }

  async function addOrder(customerName, customerPhone, items) {
    if (apiAvailable) {
      try {
        const order = await request('', {
          method: 'POST',
          body: JSON.stringify({ customer: customerName, phone: customerPhone, items })
        });
        await sync();
        return order;
      } catch (err) {
        /* Fall through to local mode. */
      }
    }

    const orders = readLocal();
    const total = items.reduce((s, i) => s + i.qty * i.price, 0);
    const order = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      token: nextLocalToken(),
      customer: customerName,
      phone: customerPhone,
      items,
      total,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      note: ''
    };
    orders.unshift(order);
    saveLocal(orders);
    return order;
  }

  async function updateStatus(id, status) {
    if (apiAvailable) {
      try {
        await request('/' + encodeURIComponent(id), {
          method: 'PATCH',
          body: JSON.stringify({ status })
        });
        await sync();
        return true;
      } catch (err) {
        /* Fall through to local mode. */
      }
    }

    const orders = readLocal();
    const idx = orders.findIndex(o => o.id === id);
    if (idx === -1) return false;
    orders[idx].status = status;
    orders[idx].updatedAt = new Date().toISOString();
    saveLocal(orders);
    return true;
  }

  function getByToken(token) {
    return getAll().find(o => o.token === token) || null;
  }

  async function clearAll() {
    if (apiAvailable) {
      try {
        await request('', { method: 'DELETE' });
      } catch (err) {
        /* Fall through and clear local cache too. */
      }
    }
    localStorage.removeItem(KEY);
    localStorage.removeItem(TOKEN_KEY);
    cache = [];
  }

  function todayOrders() {
    const today = new Date().toDateString();
    return getAll().filter(o => new Date(o.createdAt).toDateString() === today);
  }

  return { getAll, sync, addOrder, updateStatus, getByToken, clearAll, todayOrders };
})();
