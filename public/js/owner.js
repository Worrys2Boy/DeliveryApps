const API = window.location.origin && window.location.origin !== 'null' ? window.location.origin : '';
let allDishes = [];
let categories = [];
let allSlides = [];
let allClients = [];
let allPromos = [];
let promoEditId = null;
let activeOwnerTab = 'menu';

/* ===== Auth ===== */
async function doLogin() {
  const pwd = document.getElementById('loginPassword').value;
  try {
    const res = await fetch(`${API}/api/owner/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: pwd })
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('owner_token', data.token);
      localStorage.setItem('owner_type', data.type);
      document.getElementById('loginOverlay').style.display = 'none';
      init();
    } else {
      alert('Неверный пароль');
    }
  } catch (e) {
    alert('Ошибка сети');
  }
}
function logout() {
  localStorage.removeItem('owner_token');
  localStorage.removeItem('owner_type');
  location.reload();
}

/* ===== Init ===== */
document.addEventListener('DOMContentLoaded', () => {
  if (localStorage.getItem('owner_token')) {
    document.getElementById('loginOverlay').style.display = 'none';
    init();
  }
});

async function init() {
  await loadCategories();
  await loadDishes();
  await loadSlides();
  switchOwnerTab(activeOwnerTab);
}

function switchOwnerTab(tab) {
  activeOwnerTab = tab;
  document.querySelectorAll('.owner-tab').forEach(el => el.style.display = 'none');
  const target = document.getElementById(`${tab}Tab`);
  if (target) target.style.display = 'block';
  document.querySelectorAll('#ownerNav button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  if (tab === 'slides') {
    loadSlides();
  } else if (tab === 'clients') {
    loadClients();
  } else if (tab === 'promos') {
    resetPromoForm();
    loadPromos();
  } else if (tab === 'analytics') {
    loadAnalytics();
  }
}

async function loadCategories() {
  try {
    const token = localStorage.getItem('owner_token');
    const res = await fetch(`${API}/api/categories`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    categories = await res.json();
    const sel = document.getElementById('dishCategory');
    sel.innerHTML = categories.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
  } catch (e) { console.error(e); }
}

async function loadDishes() {
  try {
    const token = localStorage.getItem('owner_token');
    const res = await fetch(`${API}/api/menu/all`, { headers: { 'Authorization': 'Bearer ' + token } });
    allDishes = await res.json();
    renderDishes();
  } catch (e) { console.error(e); }
}

async function loadClients() {
  try {
    const token = localStorage.getItem('owner_token');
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
    const token = localStorage.getItem('owner_token');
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
  const token = localStorage.getItem('owner_token');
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
    const token = localStorage.getItem('owner_token');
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
    const token = localStorage.getItem('owner_token');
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

async function saveCategory() {
  const name = document.getElementById('catName').value.trim();
  const sort_order = document.getElementById('catSort').value || 0;

  if (!name) return alert('Введите название категории');

  try {
    const token = localStorage.getItem('owner_token');
    await fetch(`${API}/api/categories`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token },
      body: JSON.stringify({ name, sort_order })
    });
    document.getElementById('catName').value = '';
    document.getElementById('catSort').value = '';
    await loadCategories();
    await loadDishes();
  } catch (e) { alert('Ошибка добавления категории'); }
}

function renderDishes() {
  const tbody = document.getElementById('menuTable');
  if (allDishes.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:#666;padding:24px">Нет блюд</td></tr>';
    return;
  }
  tbody.innerHTML = allDishes.map(d => `
    <tr>
      <td><img src="${d.image_url || 'https://via.placeholder.com/100?text=No+Image'}" alt="${d.name}" style="width:100px;height:100px;object-fit:cover" /></td>
      <td>${d.name}</td>
      <td>${d.category_name}</td>
      <td style="max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${d.description || ''}">${d.description || '-'}</td>
      <td>${d.price} ₽</td>
      <td>${d.weight || '-'}</td>
      <td><span class="badge ${d.is_active ? 'accepted' : 'cancelled'}">${d.is_active ? 'Активно' : 'Скрыто'}</span></td>
      <td>
        <div class="actions">
          <button class="btn-accept" onclick="editDish(${d.id})">✏ Изменить</button>
          <button class="btn-delete" onclick="deleteDish(${d.id})">🗑 Удалить</button>
        </div>
      </td>
    </tr>
  `).join('');
}

/* ===== Form ===== */
function resetForm() {
  document.getElementById('formTitle').textContent = 'Добавить блюдо';
  document.getElementById('dishId').value = '';
  document.getElementById('dishName').value = '';
  document.getElementById('dishDesc').value = '';
  document.getElementById('dishPrice').value = '';
  document.getElementById('dishWeight').value = '';
  document.getElementById('dishProtein').value = '';
  document.getElementById('dishFat').value = '';
  document.getElementById('dishCarbs').value = '';
  document.getElementById('dishCalories').value = '';
  document.getElementById('dishImageFile').value = '';
  document.getElementById('dishImageUrl').value = '';
  document.getElementById('dishActive').checked = true;
  document.getElementById('dishIsHit').checked = false;
  document.getElementById('dishIsSpicy').checked = false;
  document.getElementById('dishIsNew').checked = false;
}

function editDish(id) {
  const d = allDishes.find(x => x.id === id);
  if (!d) return;
  document.getElementById('formTitle').textContent = 'Изменить блюдо';
  document.getElementById('dishId').value = d.id;
  document.getElementById('dishName').value = d.name;
  document.getElementById('dishCategory').value = d.category_id;
  document.getElementById('dishDesc').value = d.description || '';
  document.getElementById('dishPrice').value = d.price;
  document.getElementById('dishWeight').value = d.weight || '';
  document.getElementById('dishProtein').value = d.protein || '';
  document.getElementById('dishFat').value = d.fat || '';
  document.getElementById('dishCarbs').value = d.carbs || '';
  document.getElementById('dishCalories').value = d.calories || '';
  document.getElementById('dishImageUrl').value = d.image_url || '';
  document.getElementById('dishActive').checked = !!d.is_active;
  document.getElementById('dishIsHit').checked = !!d.is_hit;
  document.getElementById('dishIsSpicy').checked = !!d.is_spicy;
  document.getElementById('dishIsNew').checked = !!d.is_new;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function saveDish() {
  const id = document.getElementById('dishId').value;
  const name = document.getElementById('dishName').value.trim();
  const category_id = document.getElementById('dishCategory').value;
  const description = document.getElementById('dishDesc').value.trim();
  const price = document.getElementById('dishPrice').value;
  const weight = document.getElementById('dishWeight').value.trim();
  const protein = document.getElementById('dishProtein').value || 0;
  const fat = document.getElementById('dishFat').value || 0;
  const carbs = document.getElementById('dishCarbs').value || 0;
  const calories = document.getElementById('dishCalories').value || 0;
  const is_active = document.getElementById('dishActive').checked ? 1 : 0;
  const is_hit = document.getElementById('dishIsHit').checked ? 1 : 0;
  const is_spicy = document.getElementById('dishIsSpicy').checked ? 1 : 0;
  const is_new = document.getElementById('dishIsNew').checked ? 1 : 0;
  const fileInput = document.getElementById('dishImageFile');
  const imageUrl = document.getElementById('dishImageUrl').value.trim();

  if (!name || !price) return alert('Заполните название и цену');

  const formData = new FormData();
  formData.append('category_id', category_id);
  formData.append('name', name);
  formData.append('description', description);
  formData.append('price', price);
  formData.append('weight', weight);
  formData.append('protein', protein);
  formData.append('fat', fat);
  formData.append('carbs', carbs);
  formData.append('calories', calories);
  formData.append('is_active', is_active);
  formData.append('is_hit', is_hit);
  formData.append('is_spicy', is_spicy);
  formData.append('is_new', is_new);
  if (fileInput.files[0]) formData.append('image', fileInput.files[0]);
  else if (imageUrl) formData.append('image_url', imageUrl);

  try {
    const token = localStorage.getItem('owner_token');
    const url = id ? `${API}/api/menu/${id}` : `${API}/api/menu`;
    const method = id ? 'PUT' : 'POST';
    await fetch(url, {
      method,
      headers: { 'Authorization': 'Bearer ' + token },
      body: formData
    });
    resetForm();
    await loadDishes();
  } catch (e) { alert('Ошибка сохранения'); }
}

async function deleteDish(id) {
  if (!confirm('Удалить блюдо #' + id + '?')) return;
  try {
    const token = localStorage.getItem('owner_token');
    await fetch(`${API}/api/menu/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    await loadDishes();
  } catch (e) { alert('Ошибка'); }
}

async function resetPassword() {
  const phone = document.getElementById('resetPhone').value.trim();
  if (!phone) {
    alert('Введите номер телефона');
    return;
  }
  try {
    const token = localStorage.getItem('owner_token');
    const res = await fetch(`${API}/api/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + token
      },
      body: JSON.stringify({ phone })
    });
    if (res.ok) {
      alert('Пароль сброшен');
      document.getElementById('resetPhone').value = '';
    } else {
      alert('Ошибка сброса пароля');
    }
  } catch (e) {
    alert('Ошибка сети');
  }
}

/* ===== Slides ===== */
async function loadSlides() {
  try {
    const token = localStorage.getItem('owner_token');
    const res = await fetch(`${API}/api/slides/all`, { headers: { 'Authorization': 'Bearer ' + token } });
    allSlides = await res.json();
    renderSlides();
  } catch (e) { console.error(e); }
}

async function loadAnalytics() {
  try {
    const token = localStorage.getItem('owner_token');
    const res = await fetch(`${API}/api/analytics`, {
      headers: { 'Authorization': 'Bearer ' + token }
    });
    if (!res.ok) {
      console.error('Analytics API Error:', res.status);
      return;
    }
    const data = await res.json();
    document.getElementById('topDishesWidget').innerHTML = `<h3>Топ блюд</h3>${(data.topDishes || []).map(d => `<div class="analytics-item"><strong>${d.name}</strong><span>${d.sold} шт · ${d.revenue} ₽</span></div>`).join('')}`;
    document.getElementById('citySalesWidget').innerHTML = `<h3>По городам</h3>${(data.citySales || []).map(c => `<div class="analytics-item"><strong>${c.city}</strong><span>${c.orders} заказов · ${c.revenue} ₽</span></div>`).join('')}`;
    document.getElementById('promoPerformanceWidget').innerHTML = `<h3>Промокоды</h3>${(data.promoPerformance || []).map(p => `<div class="analytics-item"><strong>${p.code}</strong><span>${p.usages} использований · ${p.used_count || 0}/${p.max_uses || '∞'}</span></div>`).join('')}`;
    document.getElementById('topClientsWidget').innerHTML = `<h3>Топ клиентов</h3>${(data.topClients || []).map(c => `<div class="analytics-item"><strong>${c.email || c.phone}</strong><span>${c.orders} заказов · ${c.spent} ₽</span></div>`).join('')}`;
  } catch (e) { console.error('Analytics fetch error:', e); }
}

function renderSlides() {
  const tbody = document.getElementById('slidesTable');
  if (allSlides.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#666;padding:24px">Нет слайдов</td></tr>';
    return;
  }
  tbody.innerHTML = allSlides.map(s => `
    <tr>
      <td><img src="${s.image_url || 'https://via.placeholder.com/100?text=No+Image'}" alt="${s.title}" style="width:100px;height:100px;object-fit:cover" /></td>
      <td>${s.title || '-'}</td>
      <td style="max-width:200px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${s.description || ''}">${s.description || '-'}</td>
      <td>${s.sort_order || 0}</td>
      <td><span class="badge ${s.is_active ? 'accepted' : 'cancelled'}">${s.is_active ? 'Активен' : 'Скрыт'}</span></td>
      <td>
        <div class="actions">
          <button class="btn-accept" onclick="editSlide(${s.id})">✏ Изменить</button>
          <button class="btn-delete" onclick="deleteSlide(${s.id})">🗑 Удалить</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function resetSlideForm() {
  document.getElementById('slideFormTitle').textContent = 'Добавить слайд';
  document.getElementById('slideId').value = '';
  document.getElementById('slideTitle').value = '';
  document.getElementById('slideDesc').value = '';
  document.getElementById('slideSort').value = '';
  document.getElementById('slideImageFile').value = '';
  document.getElementById('slideImageUrl').value = '';
  document.getElementById('slideActive').checked = true;
}

function editSlide(id) {
  const s = allSlides.find(x => x.id === id);
  if (!s) return;
  document.getElementById('slideFormTitle').textContent = 'Изменить слайд';
  document.getElementById('slideId').value = s.id;
  document.getElementById('slideTitle').value = s.title || '';
  document.getElementById('slideDesc').value = s.description || '';
  document.getElementById('slideSort').value = s.sort_order || 0;
  document.getElementById('slideImageUrl').value = s.image_url || '';
  document.getElementById('slideActive').checked = !!s.is_active;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function saveSlide() {
  const id = document.getElementById('slideId').value;
  const title = document.getElementById('slideTitle').value.trim();
  const description = document.getElementById('slideDesc').value.trim();
  const sort_order = document.getElementById('slideSort').value || 0;
  const is_active = document.getElementById('slideActive').checked ? 1 : 0;
  const fileInput = document.getElementById('slideImageFile');
  const imageUrl = document.getElementById('slideImageUrl').value.trim();

  const formData = new FormData();
  formData.append('title', title);
  formData.append('description', description);
  formData.append('sort_order', sort_order);
  formData.append('is_active', is_active);
  if (fileInput.files[0]) formData.append('image', fileInput.files[0]);
  else if (imageUrl) formData.append('image_url', imageUrl);

  if (!fileInput.files[0] && !imageUrl) return alert('Выберите изображение или укажите URL');

  try {
    const token = localStorage.getItem('owner_token');
    const url = id ? `${API}/api/slides/${id}` : `${API}/api/slides`;
    const method = id ? 'PUT' : 'POST';
    await fetch(url, {
      method,
      headers: { 'Authorization': 'Bearer ' + token },
      body: formData
    });
    resetSlideForm();
    await loadSlides();
  } catch (e) { alert('Ошибка сохранения'); }
}

async function deleteSlide(id) {
  if (!confirm('Удалить слайд #' + id + '?')) return;
  try {
    const token = localStorage.getItem('owner_token');
    await fetch(`${API}/api/slides/${id}`, {
      method: 'DELETE',
      headers: { 'Authorization': 'Bearer ' + token }
    });
    await loadSlides();
  } catch (e) { alert('Ошибка'); }
}
