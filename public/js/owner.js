const API = '';
let allDishes = [];
let categories = [];
let allSlides = [];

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
