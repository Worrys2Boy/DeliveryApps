const API = '';
let allOrders = [];
let autoRefreshInterval = null;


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
  await loadOrders();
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
