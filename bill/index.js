// LocalStorage helpers
const ls = {
  get: (k, d) => {
    try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; }
  },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v))
};

// Seed default menu on first run
(function seedDefaultMenu() {
  const seeded = localStorage.getItem('menu_seeded');
  if (seeded) return;
  const defaultMenu = [
    { id: 'idly', name: 'Idly', price: 10, image: 'images/idly.svg', active: true },
    { id: 'puttu', name: 'Puttu', price: 25, image: 'images/puttu.svg', active: true },
    { id: 'dosa', name: 'Dosa', price: 30, image: 'images/dosa.svg', active: true },
    { id: 'vada', name: 'Vada', price: 12, image: 'images/vada.svg', active: true },
    { id: 'poori', name: 'Poori', price: 28, image: 'images/poori.svg', active: true },
    { id: 'porata', name: 'Porata', price: 22, image: 'images/porata.svg', active: true },
    { id: 'coffee', name: 'Coffee', price: 15, image: 'images/coffee.svg', active: true }
  ];
  ls.set('menu', defaultMenu);
  localStorage.setItem('menu_seeded', '1');
})();

// App State
let state = {
  menu: ls.get('menu', []),
  cart: {}, // {id: { item, qty }}
  taxPercent: 0,
  discount: 0
};

// Elements
const tabs = document.querySelectorAll('.tab-btn');
const panels = {
  order: document.getElementById('tab-order'),
  manage: document.getElementById('tab-manage'),
  reports: document.getElementById('tab-reports')
};

// Tab switching
tabs.forEach(btn => {
  btn.addEventListener('click', () => {
    tabs.forEach(b => b.setAttribute('aria-selected', 'false'));
    btn.setAttribute('aria-selected', 'true');
    const target = btn.dataset.tab;
    Object.entries(panels).forEach(([k, el]) => {
      el.classList.toggle('hidden', k !== target);
    });
    localStorage.setItem('active_tab', target);
    if (target === 'reports') refreshReports();
    if (target === 'manage') renderManageList();
  });
});
const savedTab = localStorage.getItem('active_tab') || 'order';
document.querySelector(`.tab-btn[data-tab="${savedTab}"]`)?.click();

// ORDER TAB
const menuGrid = document.getElementById('menuGrid');
const cartItemsEl = document.getElementById('cartItems');
const cartCountEl = document.getElementById('cartCount');
const subtotalEl = document.getElementById('subtotal');
const taxInput = document.getElementById('taxInput');
const discountInput = document.getElementById('discountInput');
const totalEl = document.getElementById('total');
const clearCartBtn = document.getElementById('clearCartBtn');
const payNowBtn = document.getElementById('payNowBtn');
const printBillBtn = document.getElementById('printBillBtn');

function currency(n){ return `₹${Number(n).toFixed(2)}`; }

function renderMenuGrid(){
  state.menu = ls.get('menu', []);
  menuGrid.innerHTML = '';
  state.menu.filter(m => m.active !== false).forEach(item => {
    const card = document.createElement('div');
    card.className = 'card menu-item';
    card.innerHTML = `
      <img src="${item.image}" alt="${item.name}">
      <div class="name">${item.name}</div>
      <div class="price">${currency(item.price)}</div>
      <button aria-label="Add ${item.name}">Add</button>
    `;
    card.querySelector('button').addEventListener('click', () => addToCart(item));
    card.addEventListener('click', (e)=>{ if(e.target.tagName!== 'BUTTON') addToCart(item); });
    menuGrid.appendChild(card);
  });
}

function addToCart(item){
  const existing = state.cart[item.id];
  if (existing) existing.qty += 1; else state.cart[item.id] = { item, qty: 1 };
  renderCart();
}

function updateQty(itemId, delta){
  const entry = state.cart[itemId];
  if (!entry) return;
  entry.qty += delta;
  if (entry.qty <= 0) delete state.cart[itemId];
  renderCart();
}

function removeFromCart(itemId){
  delete state.cart[itemId];
  renderCart();
}

function computeTotals(){
  const items = Object.values(state.cart);
  const subtotal = items.reduce((s, e) => s + e.item.price * e.qty, 0);
  const tax = subtotal * (state.taxPercent/100);
  const discount = state.discount;
  const total = Math.max(0, subtotal + tax - discount);
  return { subtotal, tax, discount, total };
}

function renderCart(){
  cartItemsEl.innerHTML = '';
  const entries = Object.values(state.cart);
  cartCountEl.textContent = String(entries.reduce((s,e)=>s+e.qty,0));
  entries.forEach(({ item, qty }) => {
    const row = document.createElement('div');
    row.className = 'cart-row';
    row.innerHTML = `
      <div>${item.name}</div>
      <div class="qty">
        <button aria-label="Decrease">-</button>
        <span>${qty}</span>
        <button aria-label="Increase">+</button>
      </div>
      <div>${currency(item.price * qty)}</div>
      <button class="danger-btn" aria-label="Remove">✕</button>
    `;
    const [decBtn, incBtn] = row.querySelectorAll('.qty button');
    decBtn.addEventListener('click', ()=> updateQty(item.id, -1));
    incBtn.addEventListener('click', ()=> updateQty(item.id, +1));
    row.querySelector('.danger-btn').addEventListener('click', ()=> removeFromCart(item.id));
    cartItemsEl.appendChild(row);
  });
  const totals = computeTotals();
  subtotalEl.textContent = currency(totals.subtotal);
  totalEl.textContent = currency(totals.total);
}

taxInput.addEventListener('input', ()=>{
  state.taxPercent = Number(taxInput.value||0);
  renderCart();
});
discountInput.addEventListener('input', ()=>{
  state.discount = Number(discountInput.value||0);
  renderCart();
});
clearCartBtn.addEventListener('click', ()=>{
  state.cart = {}; renderCart();
});

// Billing and sales
const qrModal = document.getElementById('qrModal');
const confirmPaymentBtn = document.getElementById('confirmPaymentBtn');

function nextBillId(){
  const n = (parseInt(localStorage.getItem('bill_seq')||'0',10)+1);
  localStorage.setItem('bill_seq', String(n));
  return `BILL-${String(n).padStart(4,'0')}`;
}

function recordSale(order){
  const sales = ls.get('sales', []);
  sales.push(order);
  ls.set('sales', sales);
}

payNowBtn.addEventListener('click', async ()=>{
  if (Object.keys(state.cart).length === 0) return alert('Cart is empty');
  if (typeof qrModal.showModal === 'function') qrModal.showModal(); else qrModal.setAttribute('open','');
});

confirmPaymentBtn.addEventListener('click', ()=>{
  const items = Object.values(state.cart).map(e => ({ id: e.item.id, name: e.item.name, qty: e.qty, price: e.item.price }));
  const totals = computeTotals();
  const order = {
    id: nextBillId(),
    timestamp: Date.now(),
    items,
    subtotal: Number(totals.subtotal.toFixed(2)),
    tax: Number((totals.subtotal * (state.taxPercent/100)).toFixed(2)),
    discount: Number(state.discount.toFixed(2)),
    total: Number(totals.total.toFixed(2))
  };
  recordSale(order);
  buildReceipt(order);
  state.cart = {}; renderCart();
});

printBillBtn.addEventListener('click', ()=>{
  window.print();
});

// Receipt build
function buildReceipt(order){
  const printArea = document.getElementById('printArea');
  const receiptMeta = document.getElementById('receiptMeta');
  const receiptItems = document.getElementById('receiptItems');
  const receiptTotals = document.getElementById('receiptTotals');
  printArea.classList.remove('hidden');
  const dt = new Date(order.timestamp);
  receiptMeta.innerHTML = `
    <div class="row"><span>Bill No</span><span>${order.id}</span></div>
    <div class="row"><span>Date</span><span>${dt.toLocaleString()}</span></div>
  `;
  receiptItems.innerHTML = '';
  order.items.forEach(it => {
    const line = document.createElement('div');
    line.className = 'line';
    line.innerHTML = `<span>${it.name} × ${it.qty}</span><span>${currency(it.price * it.qty)}</span>`;
    receiptItems.appendChild(line);
  });
  receiptTotals.innerHTML = `
    <div class="line"><strong>Subtotal</strong><strong>${currency(order.subtotal)}</strong></div>
    <div class="line"><span>Tax</span><span>${currency(order.tax)}</span></div>
    <div class="line"><span>Discount</span><span>- ${currency(order.discount)}</span></div>
    <div class="line"><strong>Total</strong><strong>${currency(order.total)}</strong></div>
  `;
}

// MANAGE MENU
const addItemForm = document.getElementById('addItemForm');
const manageList = document.getElementById('manageList');

addItemForm.addEventListener('submit', (e)=>{
  e.preventDefault();
  const fd = new FormData(addItemForm);
  const name = String(fd.get('name')||'').trim();
  const price = Number(fd.get('price')||0);
  const image = String(fd.get('image')||'').trim() || 'images/placeholder.svg';
  if (!name || price < 0) return alert('Enter valid name and price');
  const id = name.toLowerCase().replace(/\s+/g,'-');
  const menu = ls.get('menu', []);
  if (menu.some(m => m.id === id)) return alert('Item already exists');
  menu.push({ id, name, price, image, active: true });
  ls.set('menu', menu);
  addItemForm.reset();
  renderMenuGrid();
  renderManageList();
});

function renderManageList(){
  const menu = ls.get('menu', []);
  manageList.innerHTML = '';
  menu.forEach(item => {
    const card = document.createElement('div');
    card.className = 'card manage-card';
    card.innerHTML = `
      <img src="${item.image}" alt="${item.name}">
      <div class="meta">
        <label>Name<input type="text" value="${item.name}"></label>
        <label>Price<input type="number" min="0" step="0.01" value="${item.price}"></label>
        <label>Image<input type="text" value="${item.image}"></label>
      </div>
      <div class="actions">
        <button class="secondary save">Save</button>
        <button class="danger-btn delete">Delete</button>
      </div>
    `;
    const [nameEl, priceEl, imgEl] = card.querySelectorAll('input');
    card.querySelector('.save').addEventListener('click', ()=>{
      const menu2 = ls.get('menu', []);
      const i = menu2.findIndex(m => m.id === item.id);
      if (i >= 0) {
        menu2[i].name = nameEl.value.trim() || menu2[i].name;
        menu2[i].price = Number(priceEl.value||menu2[i].price);
        menu2[i].image = imgEl.value.trim() || menu2[i].image;
        ls.set('menu', menu2);
        renderMenuGrid();
      }
    });
    card.querySelector('.delete').addEventListener('click', ()=>{
      if (!confirm('Delete item?')) return;
      const menu2 = ls.get('menu', []).filter(m => m.id !== item.id);
      ls.set('menu', menu2);
      renderMenuGrid();
      renderManageList();
    });
    manageList.appendChild(card);
  });
}

// REPORTS
const monthInput = document.getElementById('monthInput');
const exportCsvBtn = document.getElementById('exportCsvBtn');
const metricOrders = document.getElementById('metricOrders');
const metricRevenue = document.getElementById('metricRevenue');
const metricTop = document.getElementById('metricTop');
const reportTable = document.getElementById('reportTable');

function refreshReports(){
  const monthValue = monthInput.value || new Date().toISOString().slice(0,7);
  const [y,m] = monthValue.split('-').map(Number);
  const sales = ls.get('sales', []);
  const inMonth = sales.filter(s => {
    const d = new Date(s.timestamp);
    return d.getFullYear() === y && (d.getMonth()+1) === m;
  });
  metricOrders.textContent = String(inMonth.length);
  const revenue = inMonth.reduce((sum, s)=> sum + s.total, 0);
  metricRevenue.textContent = currency(revenue);
  const countByItem = {};
  inMonth.forEach(s => s.items.forEach(it => { countByItem[it.name] = (countByItem[it.name]||0) + it.qty; }));
  const top = Object.entries(countByItem).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([n,q])=>`${n} (${q})`).join(', ') || '—';
  metricTop.textContent = top;
  // table
  reportTable.innerHTML = '';
  const table = document.createElement('div');
  table.className = 'card';
  const header = document.createElement('div');
  header.className = 'row';
  header.innerHTML = '<strong>Bill</strong><strong>Date</strong><strong>Total</strong>';
  table.appendChild(header);
  inMonth.forEach(s => {
    const row = document.createElement('div');
    row.className = 'row';
    const dt = new Date(s.timestamp).toLocaleString();
    row.innerHTML = `<span>${s.id}</span><span>${dt}</span><span>${currency(s.total)}</span>`;
    table.appendChild(row);
  });
  reportTable.appendChild(table);
}

monthInput.addEventListener('change', refreshReports);
exportCsvBtn.addEventListener('click', ()=>{
  const monthValue = monthInput.value || new Date().toISOString().slice(0,7);
  const [y,m] = monthValue.split('-').map(Number);
  const sales = ls.get('sales', []);
  const inMonth = sales.filter(s => {
    const d = new Date(s.timestamp);
    return d.getFullYear() === y && (d.getMonth()+1) === m;
  });
  const rows = [['Bill','Date','Subtotal','Tax','Discount','Total']].concat(
    inMonth.map(s => [s.id, new Date(s.timestamp).toLocaleString(), s.subtotal, s.tax, s.discount, s.total])
  );
  const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g,'""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `sales-${monthValue}.csv`; a.click();
  URL.revokeObjectURL(url);
});

// Initial render
renderMenuGrid();
renderCart();



