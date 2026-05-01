/* ===== State ===== */
let menuItems = [];
let categories = [];
let cart = [];
let carouselIndex = 0;
const API = '';

/* ===== Init ===== */
document.addEventListener('DOMContentLoaded', async () => {
  initCarousel();
  await loadCategories();
  await loadMenu();
  initAddressSuggest();
  refreshCaptcha();
  // Валидация телефона
  document.getElementById('orderPhone').addEventListener('input', (e) => {
    let val = e.target.value.replace(/\D/g, ''); // Оставляем только цифры
    if (val.length > 11) val = val.slice(0, 11); // Ограничиваем не более 11 цифр
    // Форматируем как +7 (999) 000-00-00
    if (val.length === 0) {
      e.target.value = '';
    } else if (val.length <= 1) {
      e.target.value = val;
    } else if (val.length <= 3) {
      e.target.value = '+' + val;
    } else if (val.length <= 6) {
      e.target.value = '+' + val.slice(0, 1) + ' (' + val.slice(1) + ')';
    } else if (val.length <= 9) {
      e.target.value = '+' + val.slice(0, 1) + ' (' + val.slice(1, 4) + ') ' + val.slice(4);
    } else {
      e.target.value = '+' + val.slice(0, 1) + ' (' + val.slice(1, 4) + ') ' + val.slice(4, 7) + '-' + val.slice(7, 9) + '-' + val.slice(9, 11);
    }
  });
});

/* ===== Carousel ===== */
function initCarousel() {
  const track = document.getElementById('carouselTrack');
  const dotsContainer = document.getElementById('carouselDots');
  const slides = track.children;
  for (let i = 0; i < slides.length; i++) {
    const dot = document.createElement('button');
    dot.className = 'dot' + (i === 0 ? ' active' : '');
    dot.onclick = () => setCarousel(i);
    dotsContainer.appendChild(dot);
  }
  setInterval(() => moveCarousel(1), 5000);
}
function setCarousel(idx) {
  const track = document.getElementById('carouselTrack');
  const dots = document.querySelectorAll('.dot');
  const slides = track.children;
  carouselIndex = (idx + slides.length) % slides.length;
  track.style.transform = `translateX(-${carouselIndex * 100}%)`;
  dots.forEach((d, i) => d.classList.toggle('active', i === carouselIndex));
}
function moveCarousel(dir) {
  setCarousel(carouselIndex + dir);
}

/* ===== Load Data ===== */
async function loadCategories() {
  try {
    const res = await fetch(`${API}/api/categories`);
    categories = await res.json();
    const bar = document.getElementById('categoriesBar');
    categories.forEach(c => {
      const btn = document.createElement('button');
      btn.className = 'cat-btn';
      btn.dataset.id = c.id;
      btn.textContent = c.name;
      btn.onclick = () => filterCategory(c.id, btn);
      bar.appendChild(btn);
    });
    // Добавить обработчик для кнопки "Все"
    const allBtn = document.querySelector('.cat-btn[data-id="all"]');
    if (allBtn) {
      allBtn.onclick = () => filterCategory('all', allBtn);
    }
  } catch (e) { console.error(e); }
}

async function loadMenu() {
  try {
    const res = await fetch(`${API}/api/menu`);
    menuItems = await res.json();
    renderMenu('all');
  } catch (e) { console.error(e); }
}

/* ===== Render Menu ===== */
function renderMenu(catId) {
  const grid = document.getElementById('menuGrid');
  grid.innerHTML = '';
  const filtered = catId === 'all' ? menuItems : menuItems.filter(m => m.category_id == catId);
  filtered.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'menu-card';
    card.style.animationDelay = `${idx * 0.04}s`;
    const inCart = cart.find(c => c.id === item.id);
    const qty = inCart ? inCart.quantity : 0;
    card.innerHTML = `
      <img src="${item.image_url || 'https://via.placeholder.com/400x300?text=No+Image'}" alt="${item.name}" />
      <div class="menu-card-body">
        <h3>${item.name}</h3>
        <p class="desc">${item.description || ''}</p>
        <div class="menu-card-footer">
          <span class="price">${item.price} ₽</span>
          <div class="add-controls">
            <button class="qty-btn" onclick="changeQty(${item.id}, -1)">−</button>
            <span class="qty-value" id="qty-${item.id}">${qty}</span>
            <button class="qty-btn" onclick="changeQty(${item.id}, 1)">+</button>
          </div>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function filterCategory(catId, btn) {
  document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderMenu(catId);
}

/* ===== Cart ===== */
function changeQty(id, delta) {
  const item = menuItems.find(m => m.id === id);
  if (!item) return;
  const existing = cart.find(c => c.id === id);
  if (existing) {
    existing.quantity += delta;
    if (existing.quantity <= 0) cart = cart.filter(c => c.id !== id);
  } else if (delta > 0) {
    cart.push({ id, name: item.name, price: item.price, image_url: item.image_url, quantity: 1 });
  }
  updateCartUI();
  const el = document.getElementById(`qty-${id}`);
  if (el) {
    const found = cart.find(c => c.id === id);
    el.textContent = found ? found.quantity : 0;
  }
}

function updateCartUI() {
  const count = cart.reduce((s, c) => s + c.quantity, 0);
  document.getElementById('cartCount').textContent = count;
  const body = document.getElementById('cartBody');
  const footer = document.getElementById('cartFooter');
  if (cart.length === 0) {
    body.innerHTML = '<div class="cart-empty">Корзина пуста</div>';
    footer.style.display = 'none';
    return;
  }
  footer.style.display = 'block';
  body.innerHTML = cart.map(c => `
    <div class="cart-item">
      <img src="${c.image_url || 'https://via.placeholder.com/100?text=No+Image'}" alt="${c.name}" />
      <div class="cart-item-info">
        <h4>${c.name}</h4>
        <span>${c.price} ₽</span>
      </div>
      <div class="cart-item-controls">
        <button class="qty-btn" onclick="changeCartQty(${c.id}, -1)">−</button>
        <span>${c.quantity}</span>
        <button class="qty-btn" onclick="changeCartQty(${c.id}, 1)">+</button>
      </div>
      <button class="remove-item" onclick="removeCartItem(${c.id})">🗑</button>
    </div>
  `).join('');
  const total = cart.reduce((s, c) => s + c.price * c.quantity, 0);
  document.getElementById('cartTotal').textContent = total + ' ₽';
}

function changeCartQty(id, delta) {
  const item = cart.find(c => c.id === id);
  if (item) {
    item.quantity += delta;
    if (item.quantity <= 0) cart = cart.filter(c => c.id !== id);
  }
  updateCartUI();
  const el = document.getElementById(`qty-${id}`);
  if (el) el.textContent = cart.find(c => c.id === id)?.quantity || 0;
}
function removeCartItem(id) {
  cart = cart.filter(c => c.id !== id);
  updateCartUI();
  const el = document.getElementById(`qty-${id}`);
  if (el) el.textContent = 0;
}

function toggleCart() {
  document.getElementById('cartOverlay').classList.toggle('open');
  document.getElementById('cartPanel').classList.toggle('open');
}

/* ===== Order Modal ===== */
function openOrderModal() {
  if (cart.length === 0) return alert('Корзина пуста');
  document.getElementById('orderModal').classList.add('open');
}
function closeOrderModal() {
  document.getElementById('orderModal').classList.remove('open');
}

/* ===== Address Suggestions ===== */
function initAddressSuggest() {
  const input = document.getElementById('orderAddress');
  const box = document.getElementById('addressSuggest');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const val = input.value.trim();
    if (val.length < 2) { box.style.display = 'none'; return; }
    timer = setTimeout(async () => {
      try {
        const res = await fetch(`${API}/api/address-suggest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: val })
        });
        const list = await res.json();
        if (list.length === 0) { box.style.display = 'none'; return; }
        box.innerHTML = list.map(a => `<div class="suggest-item" onclick="selectAddress('${a.replace(/'/g, "\\'")}')">${a}</div>`).join('');
        box.style.display = 'block';
      } catch (e) { box.style.display = 'none'; }
    }, 300);
  });
  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !box.contains(e.target)) box.style.display = 'none';
  });
}
function selectAddress(addr) {
  document.getElementById('orderAddress').value = addr;
  document.getElementById('addressSuggest').style.display = 'none';
}

/* ===== Captcha ===== */
async function refreshCaptcha() {
  try {
    const res = await fetch(`${API}/api/captcha`);
    const data = await res.json();
    document.getElementById('captchaQuestion').textContent = data.question;
    document.getElementById('captchaToken').value = data.token;
    document.getElementById('captchaAnswer').value = '';
  } catch (e) { console.error(e); }
}

/* ===== Submit Order ===== */
async function submitOrder() {
  const name = document.getElementById('orderName').value.trim();
  const phone = document.getElementById('orderPhone').value.trim();
  const address = document.getElementById('orderAddress').value.trim();
  const comment = document.getElementById('orderComment').value.trim();
  const captchaToken = document.getElementById('captchaToken').value;
  const captchaAnswer = document.getElementById('captchaAnswer').value.trim();

  if (!name || !phone || !address) return alert('Заполните все обязательные поля');
  if (!captchaAnswer) return alert('Введите ответ на капчу');

  const btn = document.getElementById('submitOrderBtn');
  btn.disabled = true;
  btn.textContent = 'Отправка...';

  try {
    const res = await fetch(`${API}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name: name,
        phone,
        address,
        comment,
        captcha_token: captchaToken,
        captcha_answer: captchaAnswer,
        items: cart.map(c => ({ menu_item_id: c.id, quantity: c.quantity, price: c.price }))
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Ошибка');
    cart = [];
    updateCartUI();
    // Очищаем поля формы
    document.getElementById('orderName').value = '';
    document.getElementById('orderPhone').value = '';
    document.getElementById('orderAddress').value = '';
    document.getElementById('orderComment').value = '';
    document.getElementById('addressSuggest').style.display = 'none';
    closeOrderModal();
    document.getElementById('successModal').classList.add('open');
    document.querySelectorAll('.qty-value').forEach(el => el.textContent = '0');
  } catch (e) {
    alert(e.message);
    refreshCaptcha();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Подтвердить заказ';
  }
}

function closeSuccessModal() {
  document.getElementById('successModal').classList.remove('open');
}
