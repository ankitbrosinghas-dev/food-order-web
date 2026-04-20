/* js/main.js — Customer ordering page logic */

let cart = {};

/* ---- CURSOR ---- */
const cursor = document.getElementById('cursor');
document.addEventListener('mousemove', e => {
  cursor.style.left = e.clientX + 'px';
  cursor.style.top = e.clientY + 'px';
});
document.addEventListener('mousedown', () => cursor.classList.add('big'));
document.addEventListener('mouseup', () => cursor.classList.remove('big'));
document.querySelectorAll('a, button, .menu-item, .cat-btn').forEach(el => {
  el.addEventListener('mouseenter', () => cursor.classList.add('big'));
  el.addEventListener('mouseleave', () => cursor.classList.remove('big'));
});

/* ---- PARTICLES ---- */
(function () {
  const canvas = document.getElementById('particles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, pts = [];
  function resize() { W = canvas.width = canvas.offsetWidth; H = canvas.height = canvas.offsetHeight; }
  resize(); window.addEventListener('resize', resize);
  for (let i = 0; i < 80; i++) {
    pts.push({ x: Math.random() * 1920, y: Math.random() * 1080, vx: (Math.random() - 0.5) * 0.3, vy: (Math.random() - 0.5) * 0.3, r: Math.random() * 1.5 + 0.5 });
  }
  function frame() {
    ctx.clearRect(0, 0, W, H);
    pts.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = W; if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200,154,58,0.6)'; ctx.fill();
    });
    pts.forEach((a, i) => {
      pts.slice(i + 1).forEach(b => {
        const dx = a.x - b.x, dy = a.y - b.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 120) {
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(200,154,58,${0.12 * (1 - d / 120)})`; ctx.lineWidth = 0.5; ctx.stroke();
        }
      });
    });
    requestAnimationFrame(frame);
  }
  frame();
})();

/* ---- SCROLL REVEAL ---- */
const observer = new IntersectionObserver(entries => {
  entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('shown'); });
}, { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => observer.observe(el));

/* ---- MENU RENDERING ---- */
function renderMenuSection() {
  const nav = document.getElementById('catNav');
  const grid = document.getElementById('menuGrid');
  nav.innerHTML = ''; grid.innerHTML = '';

  MENU.forEach((cat, ci) => {
    const btn = document.createElement('button');
    btn.className = 'cat-btn' + (ci === 0 ? ' active' : '');
    btn.textContent = cat.cat;
    btn.onclick = () => {
      document.getElementById('cat-' + ci).scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    };
    nav.appendChild(btn);

    const sec = document.createElement('div');
    sec.className = 'menu-cat-section reveal';
    sec.id = 'cat-' + ci;
    sec.innerHTML = `<div class="menu-cat-title">${cat.cat}</div>`;

    const itemGrid = document.createElement('div');
    itemGrid.className = 'menu-items-grid';

    cat.items.forEach(item => {
      const key = item.name;
      const qty = cart[key]?.qty || 0;
      const div = document.createElement('div');
      div.className = 'menu-item' + (qty > 0 ? ' in-cart' : '');
      div.id = 'mi-' + key.replace(/\s/g, '_');
      div.innerHTML = `
        <div class="item-info">
          <div class="item-name">${escHtml(item.name)}</div>
          <div class="item-price">₹${item.price}</div>
        </div>
        <div class="item-controls">
          ${qty === 0
            ? `<button class="ctrl-btn" onclick="addItem('${escAttr(key)}',${item.price})">+</button>`
            : `<button class="ctrl-btn" onclick="changeQty('${escAttr(key)}',-1)">−</button>
               <span class="ctrl-qty">${qty}</span>
               <button class="ctrl-btn" onclick="changeQty('${escAttr(key)}',1)">+</button>`
          }
        </div>`;
      itemGrid.appendChild(div);
    });

    sec.appendChild(itemGrid);
    grid.appendChild(sec);
    observer.observe(sec);
  });
}

function escHtml(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function escAttr(s) { return s.replace(/'/g, "\\'"); }

function addItem(name, price) {
  cart[name] = { qty: 1, price };
  renderMenuSection(); updateCartBar();
}

function changeQty(name, delta) {
  if (!cart[name]) return;
  cart[name].qty += delta;
  if (cart[name].qty <= 0) delete cart[name];
  renderMenuSection(); updateCartBar();
}

function updateCartBar() {
  const keys = Object.keys(cart);
  const total = keys.reduce((s, k) => s + cart[k].qty * cart[k].price, 0);
  const count = keys.reduce((s, k) => s + cart[k].qty, 0);
  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartSummary').textContent = count === 1 ? 'item' : 'items';
  document.getElementById('cartTotalBar').textContent = '₹' + total;
  document.getElementById('cart-bar').classList.toggle('visible', count > 0);
}

/* ---- ORDER PANEL ---- */
function openOrder() {
  const keys = Object.keys(cart);
  let html = '', total = 0;
  keys.forEach(k => {
    const { qty, price } = cart[k];
    const sub = qty * price; total += sub;
    html += `<div class="order-line">
      <span class="order-line-name">${escHtml(k)}</span>
      <span class="order-line-qty">×${qty}</span>
      <span class="order-line-price">₹${sub}</span>
    </div>`;
  });
  document.getElementById('orderLines').innerHTML = html || '<p style="color:rgba(253,246,236,0.4);font-size:13px;padding:1rem 0">Cart is empty</p>';
  document.getElementById('orderTotal').textContent = '₹' + total;
  document.getElementById('placeBtn').disabled = keys.length === 0;
  document.getElementById('order-panel').classList.add('open');
}

function closeOrder() { document.getElementById('order-panel').classList.remove('open'); }

/* ---- PLACE ORDER ---- */
async function placeOrder() {
  const name = document.getElementById('customerName').value.trim();
  const phone = document.getElementById('customerPhone').value.trim();
  const safeCustomer = name.slice(0, 40);
  const safePhone = phone.replace(/[^\d+]/g, '').slice(0, 15);
  const keys = Object.keys(cart);
  if (!keys.length) return;
  if (!safeCustomer) {
    alert('Please enter your name.');
    document.getElementById('customerName').focus();
    return;
  }
  if (!safePhone || safePhone.replace(/\D/g, '').length < 10) {
    alert('Please enter a valid phone number.');
    document.getElementById('customerPhone').focus();
    return;
  }

  const placeBtn = document.getElementById('placeBtn');
  placeBtn.disabled = true;
  placeBtn.textContent = 'Placing...';

  const items = keys.map(k => ({ name: k, qty: cart[k].qty, price: cart[k].price }));
  const order = await OrderStore.addOrder(safeCustomer, safePhone, items);
  placeBtn.textContent = 'Confirm order';

  document.getElementById('tToken').textContent = '#' + order.token;
  document.getElementById('tCustomer').textContent = safeCustomer;
  document.getElementById('tTotal').textContent = '₹' + order.total;
  document.getElementById('tStatus').textContent = 'Waiting for acceptance...';

  let thtml = '';
  items.forEach(i => { thtml += `<div class="ticket-item-line"><span>${escHtml(i.name)} ×${i.qty}</span><span>₹${i.qty * i.price}</span></div>`; });
  document.getElementById('tItems').innerHTML = thtml;

  closeOrder();
  document.getElementById('ticket-panel').classList.add('open');

  /* Poll for status changes every 5 seconds */
  const pollId = setInterval(async () => {
    await OrderStore.sync();
    const updated = OrderStore.getByToken(order.token);
    if (updated) {
      const labels = { pending: 'Waiting for acceptance...', accepted: 'Order accepted! Being prepared...', ready: 'Your order is ready! Collect at counter.', completed: 'Served. Enjoy!', cancelled: 'Order was cancelled. Please re-order.' };
      const statusEl = document.getElementById('tStatus');
      if (statusEl) {
        statusEl.textContent = labels[updated.status] || updated.status;
        statusEl.style.background = updated.status === 'cancelled' ? 'rgba(226,75,74,0.12)' : updated.status === 'ready' ? 'rgba(93,189,66,0.12)' : '';
        statusEl.style.color = updated.status === 'cancelled' ? '#F09595' : updated.status === 'ready' ? '#97C459' : '';
      }
      if (updated.status === 'completed' || updated.status === 'cancelled') clearInterval(pollId);
    }
  }, 5000);
}

function newOrder() {
  cart = {};
  document.getElementById('customerName').value = '';
  document.getElementById('customerPhone').value = '';
  document.getElementById('ticket-panel').classList.remove('open');
  renderMenuSection(); updateCartBar();
  document.getElementById('menu-section').scrollIntoView({ behavior: 'smooth' });
}

/* ---- INIT ---- */
renderMenuSection();
updateCartBar();
