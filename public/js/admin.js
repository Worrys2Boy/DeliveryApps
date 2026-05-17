const API = window.location.origin && window.location.origin !== 'null' ? window.location.origin : '';
let allOrders = [];
let autoRefreshInterval = null;
let activeAdminTab = 'orders';
let promoEditId = null;


// Авторизация
async function doLogin() {
  const login = document.getElementById('loginInput').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!login || !password) return alert('Укажите логин и пароль');

  try {
    const res = await fetch(`${API}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password })
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('admin_token', data.token);
      localStorage.setItem('admin_type', data.type);
      const city = typeof data.city === 'string' && data.city !== 'undefined' ? data.city : null;
      if (city) {
        localStorage.setItem('admin_city', city);
      } else {
        localStorage.removeItem('admin_city');
      }
      console.log('✓ Login successful, starting auto-refresh...');
      document.getElementById('loginOverlay').style.display = 'none';
      updateAdminUI();
      init();
      startAutoRefresh();
    } else {
      const error = await res.json().catch(() => null);
      alert(error?.error || 'Неверный логин или пароль');
    }
  } catch (e) {
    alert('Ошибка сети');
  }
}
function startAutoRefresh() {
  if (autoRefreshInterval) clearInterval(autoRefreshInterval);
  autoRefreshInterval = setInterval(() => {
    console.log('↻ Auto-refreshing orders and stats...');
    loadOrders();
    loadStats();
  }, 5000);
}
function logout() {
  if (autoRefreshInterval) clearInterval(autoRefreshInterval);
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_type');
  localStorage.removeItem('admin_city');
  console.log('✗ Logged out, auto-refresh stopped');
  location.reload();
}

function updateAdminUI() {
  const cityLabel = document.getElementById('adminCityLabel');
  if (cityLabel) {
    let city = localStorage.getItem('admin_city');
    if (!city || city === 'undefined') city = '—';
    cityLabel.textContent = city;
  }
}

/* ===== Init ===== */

document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('admin_token')) {
    console.log('✓ Admin session restored from localStorage');
    document.getElementById('loginOverlay').style.display = 'none';
    updateAdminUI();
    init();
    startAutoRefresh();
  }
});

async function init() {
  await loadStats();
  switchAdminTab(activeAdminTab);
}

function switchAdminTab(tab) {
  activeAdminTab = tab;
  document.querySelectorAll('.admin-tab').forEach(el => el.style.display = 'none');
  const target = document.getElementById(`${tab}Tab`);
  if (target) target.style.display = 'block';
  document.querySelectorAll('.admin-nav button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  if (tab === 'orders') {
    loadOrders();
  } else if (tab === 'clients') {
    loadClients();
  } else if (tab === 'promos') {
    loadPromos();
  }
}

async function loadClients() {
  try {
    const token = localStorage.getItem('admin_token');
    const res = await fetch(`${API}/api/clients`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      console.error('Clients API Error:', res.status);
      return;
    }
    const clients = await res.json();
    const body = document.getElementById('clientsTableBody');
    if (!body) return;
    if (clients.length === 0) {
      body.innerHTML = '<tr><td colspan="6" style="text-align:center;">Нет клиентов</td></tr>';
      return;
    }
    body.innerHTML = clients.map(client => `
      <tr>
        <td>${client.id}</td>
        <td>${client.email || '-'}</td>
        <td>${client.phone || '-'}</td>
        <td>${client.orders || 0}</td>
        <td>${client.spent || 0} ₽</td>
        <td>${client.last_order ? new Date(client.last_order).toLocaleString('ru-RU') : '-'}</td>
      </tr>
    `).join('');
  } catch (e) { console.error('Clients fetch error:', e); }
}

async function loadPromos() {
  try {
    const token = localStorage.getItem('admin_token');
    const res = await fetch(`${API}/api/promos`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      console.error('Promos API Error:', res.status);
      return;
    }
    const promos = await res.json();
    const body = document.getElementById('promosTableBody');
    if (!body) return;
    if (promos.length === 0) {
      body.innerHTML = '<tr><td colspan="8" style="text-align:center;">Нет промокодов</td></tr>';
      return;
    }
    body.innerHTML = promos.map(p => `
      <tr>
        <td>${p.code}</td>
        <td>${p.type}</td>
        <td>${p.value}</td>
        <td>${(p.cities || []).join(', ') || '-'}</td>
        <td>${(p.items || []).join(', ') || '-'}</td>
        <td>${p.used_count || 0}/${p.max_uses || '∞'}</td>
        <td>${p.active ? 'Да' : 'Нет'}</td>
        <td>
          <button class="btn-accept" onclick="editPromo(${p.id})">Ред.</button>
          <button class="btn-delete" onclick="deletePromo(${p.id})">Удал.</button>
        </td>
      </tr>
    `).join('');
  } catch (e) { console.error('Promos fetch error:', e); }
}

function resetPromoForm() {
  promoEditId = null;
  document.getElementById('promoId').value = '';
  document.getElementById('promoCode').value = '';
  document.getElementById('promoType').value = 'percent';
  document.getElementById('promoValue').value = '';
  document.getElementById('promoScope').value = 'all';
  document.getElementById('promoCities').value = '';
  document.getElementById('promoItems').value = '';
  document.getElementById('promoMaxUses').value = '';
  document.getElementById('promoOnePerUser').checked = false;
  document.getElementById('promoExpiresAt').value = '';
  document.getElementById('promoActive').checked = true;
}

function editPromo(id) {
  const token = localStorage.getItem('admin_token');
  fetch(`${API}/api/promos`, {
    headers: { 'Authorization': 'Bearer ' + token }
  }).then(res => res.json()).then(promos => {
    const promo = promos.find(p => p.id === id);
    if (!promo) return;
    promoEditId = id;
    document.getElementById('promoId').value = id;
    document.getElementById('promoCode').value = promo.code || '';
    document.getElementById('promoType').value = promo.type || 'percent';
    document.getElementById('promoValue').value = promo.value || '';
    document.getElementById('promoScope').value = promo.scope || 'all';
    document.getElementById('promoCities').value = (promo.cities || []).join(', ');
    document.getElementById('promoItems').value = (promo.items || []).join(', ');
    document.getElementById('promoMaxUses').value = promo.max_uses || '';
    document.getElementById('promoOnePerUser').checked = !!promo.one_per_user;
    document.getElementById('promoExpiresAt').value = promo.expires_at ? promo.expires_at.slice(0, 10) : '';
    document.getElementById('promoActive').checked = !!promo.active;
  }).catch(err => console.error('Promo load for edit failed', err));
}

async function savePromo() {
  try {
    const code = document.getElementById('promoCode').value.trim();
    const type = document.getElementById('promoType').value;
    const value = document.getElementById('promoValue').value;
    const scope = document.getElementById('promoScope').value;
    const cities = document.getElementById('promoCities').value.split(',').map(s => s.trim()).filter(Boolean);
    const items = document.getElementById('promoItems').value.split(',').map(s => s.trim()).filter(Boolean);
    const maxUses = document.getElementById('promoMaxUses').value;
    const onePerUser = document.getElementById('promoOnePerUser').checked;
    const expiresAt = document.getElementById('promoExpiresAt').value;
    const active = document.getElementById('promoActive').checked ? 1 : 0;

    if (!code || !type || !value) return alert('Заполните код, тип и значение');

    const payload = { code, type, value, scope, cities, items, max_uses: maxUses || null, one_per_user: onePerUser, expires_at: expiresAt || null, active };
    const token = localStorage.getItem('admin_token');
    const url = promoEditId ? `${API}/api/promos/${promoEditId}` : `${API}/api/promos`;
    const method = promoEditId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify(payload)
    });
    const result = await res.json();
    if (!res.ok) {
      return alert(result.error || 'Ошибка сохранения');
    }
    resetPromoForm();
    loadPromos();
    alert('Промокод сохранён');
  } catch (e) {
    console.error('Save promo error:', e);
    alert('Ошибка сохранения промокода');
  }
}

async function deletePromo(id) {
  if (!confirm(`Удалить промокод #${id}?`)) return;
  try {
    const token = localStorage.getItem('admin_token');
    const res = await fetch(`${API}/api/promos/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) throw new Error('Delete failed');
    loadPromos();
  } catch (e) {
    console.error('Delete promo error:', e);
    alert('Не удалось удалить промокод');
  }
}

/* ===== Stats ===== */
async function loadStats() {
  try {
    const token = localStorage.getItem('admin_token');
    const res = await fetch(`${API}/api/stats`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      console.error('Stats API Error:', res.status);
      return;
    }
    const s = await res.json();
    document.getElementById('statsGrid').innerHTML = `
      <div class="stat-card"><h4>Всего заказов</h4><p>${s.totalOrders}</p></div>
      <div class="stat-card"><h4>Сегодня</h4><p>${s.todayOrders}</p></div>
      <div class="stat-card"><h4>Выручка</h4><p>${s.revenue} ₽</p></div>
      <div class="stat-card"><h4>Выручка сегодня</h4><p>${s.revenueToday} ₽</p></div>
    `;
  } catch (e) { console.error('Stats fetch error:', e); }
}

/* ===== Load Orders ===== */
async function loadOrders() {
  try {
    const token = localStorage.getItem('admin_token');
    console.log('Loading orders with token:', token ? '***' : 'NO TOKEN');
    const res = await fetch(`${API}/api/orders`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      console.error('API Error:', res.status, res.statusText);
      const err = await res.json().catch(() => ({}));
      console.error('Error details:', err);
      return;
    }
    allOrders = await res.json();
    console.log('Orders loaded:', allOrders.length);
    renderOrders();
  } catch (e) { console.error('Fetch error:', e); }
}

function renderOrders() {
  const statusFilter = document.getElementById('statusFilter').value;
  const dateFilter = document.getElementById('dateFilter').value;

  let filtered = allOrders;
  if (statusFilter) filtered = filtered.filter(o => o.status === statusFilter);
  if (dateFilter) {
    const d = new Date(dateFilter).toISOString().slice(0, 10);
    filtered = filtered.filter(o => o.created_at && o.created_at.startsWith(d));
  }

  const container = document.getElementById('ordersList');
  if (filtered.length === 0) {
    container.innerHTML = '<div class="empty-orders">Нет заказов</div>';
    return;
  }

  container.innerHTML = filtered.map(o => {
    const statusMap = { new: 'Новый', accepted: 'Принят', ready: 'Готов', cancelled: 'Отменен', fake: 'Ложный' };
    const itemsText = (o.items || []).map(i => `${i.item_name} x${i.quantity}`).join(', ');
    const deliveryTypeMap = { delivery: 'Доставка', pickup: 'Самовывоз' };
    const paymentMethodMap = { cash: 'Наличные', card: 'Карта', online: 'Онлайн' };
    return `
      <article class="order-card">
        <div class="order-card-header">
          <div>
            <div class="order-id">Заказ #${o.city_order_number || o.id}</div>
            <div class="order-date">${new Date(o.created_at).toLocaleString('ru-RU', { timeZone: 'Asia/Yekaterinburg' })}</div>
          </div>
          <span class="badge ${o.status}">${statusMap[o.status] || o.status}</span>
        </div>
        <div class="order-card-body">
          <div class="order-card-row"><span>Клиент</span><strong>${o.customer_name}</strong></div>
          <div class="order-card-row"><span>Телефон</span><strong>${o.phone}</strong></div>
          <div class="order-card-row"><span>Город</span><strong>${o.city || '-'}</strong></div>
          <div class="order-card-row"><span>Адрес</span><strong>${o.address}</strong></div>
          <div class="order-card-row"><span>Тип заказа</span><strong>${deliveryTypeMap[o.delivery_type] || o.delivery_type || '-'}</strong></div>
          <div class="order-card-row"><span>Способ оплаты</span><strong>${paymentMethodMap[o.payment_method] || o.payment_method || '-'}</strong></div>
          ${o.persons ? `<div class="order-card-row"><span>Кол-во персон</span><strong>${o.persons}</strong></div>` : ''}
          <div class="order-card-row"><span>Комментарий</span><strong>${o.comment || '-'}</strong></div>
          <div class="order-card-row"><span>Сумма</span><strong>${o.total_price} ₽</strong></div>
          <div class="order-card-items" title="${itemsText}"><strong>Позиции:</strong> ${itemsText || '-'}</div>
        </div>
        <div class="order-card-actions">
          ${o.status !== 'accepted' ? `<button class="btn-accept" onclick="setStatus(${o.id}, 'accepted')">Принять</button>` : ''}
          ${o.status !== 'ready' ? `<button class="btn-ready" onclick="setStatus(${o.id}, 'ready')">Готов</button>` : ''}
          ${o.status !== 'cancelled' ? `<button class="btn-cancel" onclick="setStatus(${o.id}, 'cancelled')">Отмена</button>` : ''}
          ${o.status !== 'fake' ? `<button class="btn-fake" onclick="setStatus(${o.id}, 'fake')">Ложный</button>` : ''}
          <button class="btn-delete" onclick="deleteOrder(${o.id})">Удалить</button>
        </div>
      </article>
    `;
  }).join('');
}

/* old table render logic:
function renderOrders() {
  const statusFilter = document.getElementById('statusFilter').value;
  const dateFilter = document.getElementById('dateFilter').value;

  let filtered = allOrders;
  if (statusFilter) filtered = filtered.filter(o => o.status === statusFilter);
  if (dateFilter) {
    const d = new Date(dateFilter).toISOString().slice(0, 10);
    filtered = filtered.filter(o => o.created_at && o.created_at.startsWith(d));
  }

  const tbody = document.getElementById('ordersTable');
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#666;padding:24px">Нет заказов</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(o => {
    const statusMap = { new: 'Новый', accepted: 'Принят', ready: 'Готов', cancelled: 'Отменен', fake: 'Ложный' };
    const itemsText = (o.items || []).map(i => `${i.item_name} x${i.quantity}`).join(', ');
    return `<tr>
      <td>#${o.id}</td>
      <td>${new Date(o.created_at).toLocaleString('ru-RU')}</td>
      <td>${o.customer_name}</td>
      <td>${o.phone}</td>
      <td>${o.address}</td>
      <td><b>${o.total_price} ₽</b></td>
      <td><span class="badge ${o.status}">${statusMap[o.status] || o.status}</span></td>
      <td style="max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${itemsText}">${itemsText}</td>
      <td>
        <div class="actions">
          ${o.status !== 'accepted' ? `<button class="btn-accept" onclick="setStatus(${o.id}, 'accepted')">Принять</button>` : ''}
          ${o.status !== 'ready' ? `<button class="btn-ready" onclick="setStatus(${o.id}, 'ready')">Готов</button>` : ''}
          ${o.status !== 'cancelled' ? `<button class="btn-cancel" onclick="setStatus(${o.id}, 'cancelled')">Отмена</button>` : ''}
          ${o.status !== 'fake' ? `<button class="btn-fake" onclick="setStatus(${o.id}, 'fake')">Ложный</button>` : ''}
          <button class="btn-delete" onclick="deleteOrder(${o.id})">Удалить</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}
*/

/* ===== Actions ===== */
async function setStatus(id, status) {
  try {
    const token = localStorage.getItem('admin_token');
    await fetch(`${API}/api/orders/${id}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ status })
    });
    await loadOrders();
    await loadStats();
  } catch (e) { alert('Ошибка'); }
}

async function deleteOrder(id) {
  if (!confirm('Удалить заказ #' + id + '?')) return;
  try {
    const token = localStorage.getItem('admin_token');
    await fetch(`${API}/api/orders/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    await loadOrders();
    await loadStats();
  } catch (e) { alert('Ошибка'); }
}

async function exportExcel() {
  try {
    const token = localStorage.getItem('admin_token');
    const res = await fetch(`${API}/api/orders/export/excel`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orders.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) { alert('Ошибка экспорта'); }
}

async function exportJSON() {
  try {
    const token = localStorage.getItem('admin_token');
    const res = await fetch(`${API}/api/orders/export/json`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) throw new Error('Export failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orders.json';
    a.click();
    URL.revokeObjectURL(url);
  } catch (e) { alert('Ошибка экспорта'); }
}
