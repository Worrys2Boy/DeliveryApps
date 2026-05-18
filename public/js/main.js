/* ===== State ===== */
let menuItems = [];
let categories = [];
let cart = [];
let carouselIndex = 0;
let currentUser = null;
let modalCount = 0;
let orderPersons = 0;
let currentPromo = null;
const API = window.location.origin && window.location.origin !== 'null' ? window.location.origin : '';
const AVAILABLE_CITIES = ['Бирск', 'Уфа', 'Орск'];
let currentSearchQuery = '';
let activeCategory = 'all';

function getSearchFilteredItems(items = menuItems) {
  const query = currentSearchQuery.trim().toLowerCase();
  if (!query) return items;
  return items.filter(item => {
    const text = `${item.name} ${item.description || ''}`.toLowerCase();
    return text.includes(query);
  });
}

function initSearch() {
  const headerInput = document.getElementById('headerSearchInput');
  const clearBtn = document.getElementById('headerSearchClear');
  const popupInput = document.getElementById('searchPopupInput');
  if (headerInput) {
    headerInput.addEventListener('input', (e) => {
      currentSearchQuery = e.target.value;
      toggleSearchClear();
      renderMenu(activeCategory);
    });
    headerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') clearSearch();
    });
  }
  if (popupInput) {
    popupInput.addEventListener('input', updateSearchPopupResults);
    popupInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeSearchPopup();
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', clearSearch);
  }
}

function toggleSearchClear() {
  const clearBtn = document.getElementById('headerSearchClear');
  if (!clearBtn) return;
  clearBtn.classList.toggle('visible', currentSearchQuery.trim().length > 0);
}

function clearSearch() {
  currentSearchQuery = '';
  const headerInput = document.getElementById('headerSearchInput');
  const popupInput = document.getElementById('searchPopupInput');
  if (headerInput) headerInput.value = '';
  if (popupInput) popupInput.value = '';
  toggleSearchClear();
  renderMenu(activeCategory);
  const results = document.getElementById('searchResults');
  if (results) renderSearchPopupResults(getSearchFilteredItems());
}

function openSearchPopup() {
  const popup = document.getElementById('searchPopup');
  const popupInput = document.getElementById('searchPopupInput');
  if (!popup) return;
  if (popupInput) {
    popupInput.value = currentSearchQuery;
    setTimeout(() => popupInput.focus(), 100);
  }
  renderSearchPopupResults(getSearchFilteredItems());
  popup.classList.add('open');
  openModal();
}

function closeSearchPopup() {
  const popup = document.getElementById('searchPopup');
  if (!popup) return;
  popup.classList.remove('open');
  closeModal();
}

function updateSearchPopupResults(e) {
  if (e && e.target) {
    currentSearchQuery = e.target.value;
  }
  const headerInput = document.getElementById('headerSearchInput');
  if (headerInput) headerInput.value = currentSearchQuery;
  toggleSearchClear();
  renderMenu(activeCategory);
  renderSearchPopupResults(getSearchFilteredItems());
}

function renderSearchPopupResults(items) {
  const results = document.getElementById('searchResults');
  if (!results) return;
  if (!items.length) {
    results.innerHTML = '<div class="search-empty">Ничего не найдено</div>';
    return;
  }
  results.innerHTML = items.map(item => {
    const categoryName = categories.find(c => c.id == item.category_id)?.name || '';
    return `
      <div class="search-card" onclick="openProductPopup(${item.id})">
        <img src="${item.image_url || 'https://via.placeholder.com/80?text=+'}" alt="${item.name}" />
        <div class="search-card-info">
          <h4>${item.name}</h4>
          <span>${categoryName}</span>
        </div>
      </div>
    `;
  }).join('');
}

/* ===== Cart Persistence ===== */
function saveCart() {
  localStorage.setItem('cart', JSON.stringify(cart));
}

function loadCart() {
  const saved = localStorage.getItem('cart');
  if (saved) {
    try {
      cart = JSON.parse(saved);
    } catch (e) {
      console.error('Ошибка при загрузке корзины:', e);
      cart = [];
    }
  }
}

/* ===== Modal Scroll Management ===== */
function openModal() {
  modalCount++;
  document.body.classList.add('no-scroll');
}

function closeModal() {
  modalCount--;
  if (modalCount <= 0) {
    modalCount = 0;
    document.body.classList.remove('no-scroll');
  }
}

function openMobileNav() {
  document.getElementById('mobileNav').classList.add('open');
  document.getElementById('mobileNavOverlay').classList.add('open');
  document.body.classList.add('no-scroll');
}

function closeMobileNav() {
  document.getElementById('mobileNav').classList.remove('open');
  document.getElementById('mobileNavOverlay').classList.remove('open');
  document.body.classList.remove('no-scroll');
}

/* ===== Header City Select ===== */
function initHeaderCitySelect() {
  const headerCitySelect = document.getElementById('headerCitySelect');
  if (!headerCitySelect) return;
  
  // Загружаем сохранённый город
  const savedCity = localStorage.getItem('selectedCity') || AVAILABLE_CITIES[0];
  headerCitySelect.value = savedCity;
  
  // Сохраняем при изменении
  headerCitySelect.addEventListener('change', (e) => {
    localStorage.setItem('selectedCity', e.target.value);
  });
}

function updateCategoriesStickyOffset() {
  const header = document.querySelector('.header');
  if (!header) return;
  document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
}

function updateCategoriesStickyState() {
  const header = document.querySelector('.header');
  const categories = document.querySelector('.categories-wrapper');
  if (!header || !categories) return;
  const headerHeight = header.offsetHeight;
  const rect = categories.getBoundingClientRect();
  categories.classList.toggle('stuck', rect.top <= headerHeight);
}

function toggleMobileNav() {
  const nav = document.getElementById('mobileNav');
  if (nav.classList.contains('open')) {
    closeMobileNav();
  } else {
    openMobileNav();
  }
}

/* ===== Validation Functions ===== */
function validatePhone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length !== 11) return { valid: false, error: 'Номер телефона должен содержать ровно 11 цифр' };
  const firstDigit = digits[0];
  if (firstDigit !== '7' && firstDigit !== '8') return { valid: false, error: 'Номер должен начинаться с 7 или 8' };
  return { valid: true };
}

function validateAddress(address) {
  const trimmed = address.trim();
  if (trimmed.length < 5) return { valid: false, error: 'Адрес слишком короткий' };
  if (trimmed.length > 150) return { valid: false, error: 'Адрес слишком длинный' };
  // Проверяем, чтобы в адресе были буквы и цифры, а не только спецсимволы
  if (!/[а-яА-Я0-9]/.test(trimmed)) return { valid: false, error: 'Адрес должен содержать буквы или цифры' };
  // Проверяем на подозрительные паттерны (много одинаковых символов)
  if (/([а-яА-Я])\1{4,}|([0-9])\2{4,}|([!@#$%^&*])\3{2,}/i.test(trimmed)) {
    return { valid: false, error: 'Адрес содержит подозрительные символы' };
  }
  return { valid: true };
}

/* ===== Init ===== */
document.addEventListener('DOMContentLoaded', async () => {
  initCarousel();
  await loadCategories();
  await loadMenu();
  initAddressSuggest();
  refreshCaptcha();
  loadCart(); // Загружаем корзину из localStorage
  updateCartUI(); // Обновляем UI корзины после загрузки
  
  // Инициализация выбора города в header
  initHeaderCitySelect();
  initSearch();
  updateCategoriesStickyOffset();
  updateCategoriesStickyState();
  window.addEventListener('resize', () => {
    updateCategoriesStickyOffset();
    updateCategoriesStickyState();
  });
  window.addEventListener('scroll', updateCategoriesStickyState);
  
  // Валидация телефона при оформлении заказа
  const phoneInput = document.getElementById('orderPhone');
  if (phoneInput) {
    phoneInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '');
      if (val.length > 11) val = val.slice(0, 11);
      e.target.value = val;
    });
    
    phoneInput.addEventListener('keypress', (e) => {
      if (!/[0-9]/.test(e.key)) {
        e.preventDefault();
      }
    });
  }

  document.querySelectorAll('input[name="deliveryType"]').forEach(el => {
    el.addEventListener('change', updateAddressFieldsVisibility);
  });
  updateAddressFieldsVisibility();

  // Валидация телефона при регистрации
  const regPhoneInput = document.getElementById('regPhone');
  if (regPhoneInput) {
    regPhoneInput.addEventListener('input', (e) => {
      let val = e.target.value.replace(/\D/g, '');
      if (val.length > 11) val = val.slice(0, 11);
      e.target.value = val;
    });

    regPhoneInput.addEventListener('keypress', (e) => {
      if (!/[0-9]/.test(e.key)) {
        e.preventDefault();
      }
    });
  }
});

/* ===== Carousel ===== */
async function initCarousel() {
  const track = document.getElementById('carouselTrack');
  const dotsContainer = document.getElementById('carouselDots');
  if (!track || !dotsContainer) return;

  try {
    const res = await fetch('/api/slides');
    const slides = await res.json();
    renderCarouselSlides(slides);
  } catch (e) {
    console.error('Error loading slides:', e);
    // Fallback to default slides
    renderCarouselSlides([
      { image_url: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200', title: 'Вкусная еда', description: 'Наслаждайтесь нашими блюдами' },
      { image_url: 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=1200', title: 'Быстрая доставка', description: 'Доставим горячим и свежим' },
      { image_url: 'https://images.unsplash.com/photo-1559410545-0bdcd187e0a6?w=1200', title: 'Качество гарантировано', description: 'Только свежие ингредиенты' }
    ]);
  }
}

function renderCarouselSlides(slides) {
  const track = document.getElementById('carouselTrack');
  const dotsContainer = document.getElementById('carouselDots');

  track.innerHTML = slides.map(slide => `
    <div class="carousel-slide" style="background-image:url('${slide.image_url}')">
      <div class="carousel-content">
        <h2>${slide.title || ''}</h2>
        <p>${slide.description || ''}</p>
      </div>
    </div>
  `).join('');

  dotsContainer.innerHTML = '';
  for (let i = 0; i < slides.length; i++) {
    const dot = document.createElement('button');
    dot.className = 'carousel-dot';
    dot.onclick = () => goToSlide(i);
    dotsContainer.appendChild(dot);
  }

  updateDots();

  // Auto-play
  setInterval(() => {
    moveCarousel(1);
  }, 4000);
}

function moveCarousel(direction) {
  const track = document.getElementById('carouselTrack');
  const slides = track.children;
  const numSlides = slides.length;

  carouselIndex = (carouselIndex + direction + numSlides) % numSlides;
  track.style.transform = `translateX(-${carouselIndex * 100}%)`;
  updateDots();
}

function goToSlide(index) {
  carouselIndex = index;
  const track = document.getElementById('carouselTrack');
  track.style.transform = `translateX(-${carouselIndex * 100}%)`;
  updateDots();
}

function updateDots() {
  const dots = document.querySelectorAll('.carousel-dot');
  const slides = document.querySelectorAll('.carousel-slide');
  dots.forEach((dot, i) => {
    dot.classList.toggle('active', i === carouselIndex);
  });
  slides.forEach((slide, i) => {
    slide.classList.toggle('active', i === carouselIndex);
  });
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
    updateArrowVisibility();
    bar.addEventListener('scroll', updateArrowVisibility);
    window.addEventListener('resize', updateArrowVisibility);
  } catch (e) { console.error(e); }
}

function scrollCategories(direction) {
  const bar = document.getElementById('categoriesBar');
  const scrollAmount = 200; // Adjust as needed
  bar.scrollBy({ left: direction * scrollAmount, behavior: 'smooth' });
}

function updateArrowVisibility() {
  const bar = document.getElementById('categoriesBar');
  const leftArrow = document.querySelector('.cat-arrow.left');
  const rightArrow = document.querySelector('.cat-arrow.right');
  if (leftArrow && rightArrow) {
    leftArrow.style.display = bar.scrollLeft > 5 ? 'flex' : 'none';
    rightArrow.style.display = bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 5 ? 'flex' : 'none';
  }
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
  activeCategory = catId || activeCategory;
  const grid = document.getElementById('menuGrid');
  grid.innerHTML = '';
  let filtered = catId === 'all' ? menuItems : menuItems.filter(m => m.category_id == catId);
  filtered = getSearchFilteredItems(filtered);
  filtered.forEach((item, idx) => {
    const card = document.createElement('div');
    card.className = 'menu-card';
    card.style.animationDelay = `${idx * 0.04}s`;
    const inCart = cart.find(c => c.id === item.id);
    const qty = inCart ? inCart.quantity : 0;
    const description = item.description || 'Нежный ролл с лососем, авокадо и огурцом. Подаётся с соусом терияки.';
    const weight = item.weight || '250 г';
    const price = Number(item.price);
    const displayPrice = Number.isFinite(price) ? Math.round(price) : item.price;
    
    // Build badges for flags
    let badgesHTML = '';
    if (item.is_hit) badgesHTML += '<span class="badge-hit">🔥 Хит</span>';
    if (item.is_spicy) badgesHTML += '<span class="badge-spicy">🌶 Острое</span>';
    if (item.is_new) badgesHTML += '<span class="badge-new">⭐ Новинка</span>';
    
    card.innerHTML = `
      <div class="menu-card-image-container">
        <img src="${item.image_url || 'https://via.placeholder.com/400x300?text=No+Image'}" alt="${item.name}" onclick="openProductPopup(${item.id})" />
        ${badgesHTML ? `<div class="menu-card-badges">${badgesHTML}</div>` : ''}
      </div>
      <div class="menu-card-body">
        <div class="menu-card-header">
          <h3>${item.name}</h3>
          <p class="weight">${weight}</p>
        </div>
        <p class="desc">${description}</p>
        <div class="menu-card-footer">
          <span class="price" id="price-${item.id}">${displayPrice} ₽</span>
          <button class="add-button" id="add-btn-${item.id}" onclick="onAddButtonClick(${item.id})" aria-label="В корзину" style="display:${qty > 0 ? 'none' : 'inline-flex'}">
            <span class="add-btn-price">${displayPrice} ₽ </span>
            <span class="add-btn-plus"><svg xmlns="http://www.w3.org/2000/svg" height="20px" viewBox="0 -960 960 960" width="20px" fill="#000000"><path d="M444-444H240v-72h204v-204h72v204h204v72H516v204h-72v-204Z"/></svg></span>
            <span class="add-btn-text">В корзину</span>
          </button>
          <div class="add-controls" id="controls-${item.id}" style="display:${qty > 0 ? 'flex' : 'none'}">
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
  activeCategory = catId;
  document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderMenu(catId);
}

function toggleControls(id) {
  const controls = document.getElementById(`controls-${id}`);
  const price = document.getElementById(`price-${id}`);
  const showControls = controls.style.display === 'none' || controls.style.display === '';
  controls.style.display = showControls ? 'flex' : 'none';
  if (price) {
    price.style.display = showControls ? 'none' : 'inline-flex';
  }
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
  refreshMenuCard(id);
  saveCart(); // Сохраняем корзину
}

function onAddButtonClick(id) {
  if (window.innerWidth <= 600) {
    openProductPopup(id);
    return;
  }
  changeQty(id, 1);
}

function addCurrentPopupItem() {
  if (!currentPopupItemId) return;
  changeQty(currentPopupItemId, 1);
  const qty = cart.find(c => c.id === currentPopupItemId)?.quantity || 0;
  const qtyEl = document.getElementById('popupQty');
  if (qtyEl) qtyEl.textContent = qty;
  saveCart(); // Сохраняем корзину
}

function refreshMenuCard(id) {
  const qtyEl = document.getElementById(`qty-${id}`);
  const addBtn = document.getElementById(`add-btn-${id}`);
  const controlsEl = document.getElementById(`controls-${id}`);
  const found = cart.find(c => c.id === id);

  if (qtyEl) {
    qtyEl.textContent = found ? found.quantity : 0;
  }
  if (!addBtn || !controlsEl) return;

  if (found) {
    addBtn.style.display = 'none';
    controlsEl.style.display = 'flex';
  } else {
    addBtn.style.display = 'inline-flex';
    controlsEl.style.display = 'none';
  }
}

let currentPopupItemId = null;

function openProductPopup(id) {
  const item = menuItems.find(m => m.id === id);
  if (!item) return;

  currentPopupItemId = id;
  document.getElementById('popupImage').src = item.image_url || 'https://via.placeholder.com/400x300?text=No+Image';
  document.getElementById('popupName').textContent = item.name;
  document.getElementById('popupWeight').textContent = item.weight || '250 г';
  
  const protein = item.protein ?? 15;
  const fat = item.fat ?? 18;
  const carbs = item.carbs ?? 24;
  const calories = item.calories ?? 340;
  document.getElementById('popupProtein').textContent = `${protein} г`;
  document.getElementById('popupFat').textContent = `${fat} г`;
  document.getElementById('popupCarbs').textContent = `${carbs} г`;
  document.getElementById('popupCalories').textContent = `${calories} ккал`;
  
  document.getElementById('popupDesc').textContent = item.description || 'Нежный ролл с лососем, авокадо и хрустящим огурцом. Подаётся с соусом терияки.';
  const price = Number(item.price);
  const displayPrice = Number.isFinite(price) ? Math.round(price) : item.price;
  document.getElementById('popupPrice').textContent = `${displayPrice} ₽`;
  const qty = cart.find(c => c.id === id)?.quantity || 0;
  document.getElementById('popupQty').textContent = qty;
  document.getElementById('productPopup').classList.add('open');
  openModal();
}

function closeProductPopup() {
  document.getElementById('productPopup').classList.remove('open');
  currentPopupItemId = null;
  closeModal();
}

function changeQtyPopup(delta) {
  if (currentPopupItemId) {
    changeQty(currentPopupItemId, delta);
    const qty = cart.find(c => c.id === currentPopupItemId)?.quantity || 0;
    document.getElementById('popupQty').textContent = qty;
  }
}

function updateCartUI() {
  const count = cart.reduce((s, c) => s + c.quantity, 0);
  const total = cart.reduce((s, c) => s + c.price * c.quantity, 0);
  document.getElementById('cartCount').textContent = count;
  const mobileBtn = document.querySelector('.cart-btn-mobile');
  if (mobileBtn) {
    mobileBtn.innerHTML = `🛒 ${total} ₽ <span class="cart-count-mobile" id="cartCountMobile">${count}</span>`;
  }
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
  document.getElementById('cartTotal').textContent = total + ' ₽';
}

function changeCartQty(id, delta) {
  const item = cart.find(c => c.id === id);
  if (item) {
    item.quantity += delta;
    if (item.quantity <= 0) cart = cart.filter(c => c.id !== id);
  }
  updateCartUI();
  refreshMenuCard(id);
  saveCart(); // Сохраняем корзину
}
function removeCartItem(id) {
  cart = cart.filter(c => c.id !== id);
  updateCartUI();
  refreshMenuCard(id);
  saveCart(); // Сохраняем корзину
}

function toggleCart() {
  if (!currentUser) {
    openAuthModal();
    switchAuthTab('register');
    return;
  }
  const overlay = document.getElementById('cartOverlay');
  const panel = document.getElementById('cartPanel');
  const isOpening = !overlay.classList.contains('open');
  overlay.classList.toggle('open');
  panel.classList.toggle('open');
  if (isOpening) {
    openModal();
  } else {
    closeModal();
  }
}

/* ===== Order Modal ===== */
function openOrderModal() {
  if (!currentUser) {
    openAuthModal();
    switchAuthTab('register');
    return;
  }
  if (cart.length === 0) return alert('Корзина пуста');
  orderPersons = 0;
  document.getElementById('orderModal').classList.add('open');
  openModal();
  const citySelect = document.getElementById('orderCity');
  if (citySelect) {
    const savedCity = localStorage.getItem('selectedCity') || AVAILABLE_CITIES[0];
    citySelect.value = savedCity;
  }
  if (currentUser && currentUser.phone) {
    document.getElementById('orderPhone').value = currentUser.phone;
    document.getElementById('orderPhone').readOnly = true;
  }
  document.getElementById('orderPersonsCount').textContent = orderPersons;
  document.getElementById('orderAgree').checked = false;
  document.querySelector('input[name="paymentMethod"][value="cash"]').checked = true;
  updateOrderSummary();
}
function closeOrderModal() {
  document.getElementById('orderModal').classList.remove('open');
  closeModal();
}

/* Clear errors when user types */
document.addEventListener('DOMContentLoaded', () => {
  const requiredFields = ['orderCity', 'orderName', 'orderPhone', 'orderStreet', 'orderHouse', 'orderFlat'];
  requiredFields.forEach(fieldId => {
    const field = document.getElementById(fieldId);
    if (field) {
      field.addEventListener('input', () => {
        clearFieldError(fieldId);
      });
      field.addEventListener('change', () => {
        clearFieldError(fieldId);
      });
    }
  });
});

function changeOrderPersons(delta) {
  orderPersons = Math.max(0, orderPersons + delta);
  document.getElementById('orderPersonsCount').textContent = orderPersons;
  updateOrderSummary();
}

function updateOrderSummary() {
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const delivery = 0;
  const personsFee = orderPersons * 50;
  const promoDiscount = currentPromo?.discount || 0;
  const total = Math.max(0, subtotal + delivery + personsFee - promoDiscount);
  const format = (value) => `${value} р.`;
  const subtotalEl = document.getElementById('orderSubtotal');
  const deliveryEl = document.getElementById('orderDelivery');
  const totalEl = document.getElementById('orderTotal');
  const discountRow = document.getElementById('orderPromoDiscountRow');
  const discountEl = document.getElementById('orderPromoDiscount');
  if (subtotalEl) subtotalEl.textContent = format(subtotal);
  if (deliveryEl) deliveryEl.textContent = format(delivery);
  if (totalEl) totalEl.textContent = format(total);
  if (discountRow && discountEl) {
    if (promoDiscount > 0) {
      discountRow.style.display = 'flex';
      discountEl.textContent = `- ${promoDiscount} р.`;
    } else {
      discountRow.style.display = 'none';
    }
  }
}

async function applyPromo() {
  const promo = document.getElementById('orderPromo')?.value.trim();
  if (!promo) return alert('Введите промокод');
  if (cart.length === 0) return alert('Добавьте товары в корзину');

  const items = cart.map(c => ({ menu_item_id: c.id, quantity: c.quantity, price: c.price }));
  const city = document.getElementById('orderCity')?.value || AVAILABLE_CITIES[0];

  try {
    const res = await fetch(`${API}/api/promos/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: promo, city, items, user_id: currentUser?.id || null })
    });
    const data = await res.json();
    if (!res.ok) {
      currentPromo = null;
      updateOrderSummary();
      return alert(data.error || 'Неверный промокод');
    }
    currentPromo = { code: promo, discount: data.discount || 0 };
    updateOrderSummary();
    alert(`Промокод применён, скидка ${currentPromo.discount} р.`);
  } catch (e) {
    console.error('Promo validation error:', e);
    alert('Ошибка проверки промокода');
  }
}

/* ===== Address Suggestions ===== */
function initAddressSuggest() {
  const input = document.getElementById('orderStreet');
  const box = document.getElementById('addressSuggest');
  if (!input || !box) return;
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
          body: JSON.stringify({ query: val, city: document.getElementById('orderCity')?.value || AVAILABLE_CITIES[0] })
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
  document.getElementById('orderStreet').value = addr;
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

/* ===== Auth ===== */
function handleAuthClick() {
  if (currentUser) {
    openProfileModal();
  } else {
    openAuthModal();
  }
}

function openAuthModal() {
  document.getElementById('authModal').classList.add('open');
  openModal();
}

function closeAuthModal() {
  document.getElementById('authModal').classList.remove('open');
  closeModal();
}

function switchAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  document.querySelector(`[onclick="switchAuthTab('${tab}')"]`).classList.add('active');
  document.getElementById('loginForm').style.display = tab === 'login' ? 'block' : 'none';
  document.getElementById('registerForm').style.display = tab === 'register' ? 'block' : 'none';
}

async function registerUser() {
  const email = document.getElementById('regEmail').value.trim();
  const phone = document.getElementById('regPhone').value.replace(/\D/g, '').trim();
  const password = document.getElementById('regPassword').value;
  const confirmPassword = document.getElementById('regConfirmPassword').value;

  if (!email && !phone) return alert('Укажите email или телефон');
  if (password !== confirmPassword) return alert('Пароли не совпадают');

  try {
    const res = await fetch(`${API}/api/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email || null, phone: phone || null, password, confirmPassword })
    });
    const data = await res.json();
    if (res.ok) {
      alert('Регистрация успешна! Теперь войдите в аккаунт.');
      switchAuthTab('login');
    } else {
      alert(data.error);
    }
  } catch (e) {
    alert('Ошибка сервера');
  }
}

async function loginUser() {
  let login = document.getElementById('loginInput').value.trim();
  const password = document.getElementById('loginPassword').value;
  if (!login.includes('@')) {
    login = login.replace(/\D/g, '');
  }

  try {
    const res = await fetch(`${API}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ login, password })
    });
    const data = await res.json();
    if (res.ok) {
      currentUser = data.user;
      console.log('✓ Вход успешен, user_id:', currentUser.id);
      localStorage.setItem('user', JSON.stringify(data.user));
      updateAuthUI();
      closeAuthModal();
      // Очищаем форму
      document.getElementById('loginInput').value = '';
      document.getElementById('loginPassword').value = '';
      alert('Вход выполнен');
    } else {
      alert(data.error);
    }
  } catch (e) {
    alert('Ошибка сервера');
  }
}

function logoutUser() {
  currentUser = null;
  localStorage.removeItem('user');
  updateAuthUI();
  closeProfileModal();
}

function updateAuthUI() {
  const btn = document.getElementById('authBtn');
  if (currentUser) {
    btn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" height="24px" viewBox="0 -960 960 960" width="24px" fill="#000000"><path d="M367-527q-47-47-47-113t47-113q47-47 113-47t113 47q47 47 47 113t-47 113q-47 47-113 47t-113-47ZM160-160v-112q0-34 17.5-62.5T224-378q62-31 126-46.5T480-440q66 0 130 15.5T736-378q29 15 46.5 43.5T800-272v112H160Zm80-80h480v-32q0-11-5.5-20T700-306q-54-27-109-40.5T480-360q-56 0-111 13.5T260-306q-9 5-14.5 14t-5.5 20v32Zm296.5-343.5Q560-607 560-640t-23.5-56.5Q513-720 480-720t-56.5 23.5Q400-673 4₀₀₋₆₄₀t₂₃.₅ ₅₆.₅Q₄₄₇₋₅₆₀ ₄₈₀₋₅₆₀t₅₆.⁵₋₂³.⁵ZM₄₈₀₋₆⁴⁰Zm₀ ⁴⁰⁰Z"/></svg>`;
  } else {
    btn.textContent = 'Войти';
  }
}

function openProfileModal() {
  document.getElementById('profileModal').classList.add('open');
  loadUserOrders();
  openModal();
}

function closeProfileModal() {
  document.getElementById('profileModal').classList.remove('open');
  closeModal();
}

async function loadUserOrders() {
  if (!currentUser) {
    console.log('❌ currentUser не определен');
    return;
  }
  console.log('📥 Загружаю заказы для user_id:', currentUser.id);
  try {
    const res = await fetch(`${API}/api/user/orders`, {
      headers: { 'x-user-id': currentUser.id }
    });
    const orders = await res.json();
    console.log('✓ Получены заказы:', orders);
    renderUserOrders(orders);
  } catch (e) {
    console.error('Ошибка:', e);
    document.getElementById('profileContent').innerHTML = '<p>Ошибка загрузки заказов</p>';
  }
}

function renderUserOrders(orders) {
  if (orders.length === 0) {
    document.getElementById('profileContent').innerHTML = '<p>У вас нет заказов</p>';
    return;
  
  }
  
  const deliveryTypeMap = { delivery: 'Доставка', pickup: 'Самовывоз' };
  const paymentMethodMap = { cash: 'Наличные', card: 'Карта', online: 'Онлайн' };
  
  const html = `
    <div class="orders-list user-orders-list">
      ${orders.map(o => `
        <div class="order-card">
          <div class="order-header">
            <span class="order-id">Заказ #${o.city_order_number || o.id}</span>
            <span class="order-status badge ${getStatusClass(o.status)}">${getStatusText(o.status)}</span>
          </div>
          <div class="order-details">
            <p><strong>Имя:</strong> ${o.customer_name}</p>
            <p><strong>Телефон:</strong> ${o.phone}</p>
            <p><strong>Адрес:</strong> ${o.address}</p>
            <p><strong>Тип заказа:</strong> ${deliveryTypeMap[o.delivery_type] || o.delivery_type || '-'}</p>
            <p><strong>Способ оплаты:</strong> ${paymentMethodMap[o.payment_method] || o.payment_method || '-'}</p>
            ${o.persons ? `<p><strong>Кол-во персон:</strong> ${o.persons}</p>` : ''}
            <p><strong>Комментарий:</strong> ${o.comment || '-'}</p>
            <p><strong>Сумма:</strong> ${o.total_price} ₽</p>
            <p><strong>Дата:</strong> ${new Date(o.created_at).toLocaleString('ru-RU', { timeZone: 'Asia/Yekaterinburg' })}</p>
          </div>
          <div class="order-items">
            <h4>Позиции:</h4>
            <ul>
              ${o.items.map(i => `<li>${i.item_name} x${i.quantity} - ${i.price * i.quantity} ₽</li>`).join('')}
            </ul>
          </div>
        </div>
      `).join('')}
    </div>
  `;
  document.getElementById('profileContent').innerHTML = html;
}

function getStatusClass(status) {
  const classes = { new: 'new', accepted: 'accepted', ready: 'ready', cancelled: 'cancelled', fake: 'fake' };
  return classes[status] || '';
}

function getStatusText(status) {
  const texts = { new: 'Новый', accepted: 'Принят', ready: 'Готов', cancelled: 'Отменен', fake: 'Ложный' };
  return texts[status] || status;
}

/* ===== Init Auth ===== */
document.addEventListener('DOMContentLoaded', () => {
  const savedUser = localStorage.getItem('user');
  if (savedUser) {
    try {
      currentUser = JSON.parse(savedUser);
      console.log('✓ Пользователь восстановлен из localStorage, user_id:', currentUser.id);
    } catch (e) {
      console.error('Ошибка при восстановлении пользователя:', e);
      localStorage.removeItem('user');
    }
  } else {
    console.log('ℹ Сохраненного пользователя нет');
  }
  updateAuthUI();
});

/* ===== Error Display ===== */
function clearErrors() {
  document.querySelectorAll('.form-error').forEach(el => el.remove());
}

function showError(fieldId, message) {
  clearErrors();
  const field = document.getElementById(fieldId);
  if (field) {
    const parent = field.parentElement;
    const errorDiv = document.createElement('div');
    errorDiv.className = 'form-error';
    errorDiv.textContent = message;
    parent.insertBefore(errorDiv, field);
    field.style.borderColor = 'var(--danger)';
    field.focus();
  }
}

function clearFieldError(fieldId) {
  const field = document.getElementById(fieldId);
  if (field) {
    field.style.borderColor = '';
    const errorDiv = field.parentElement.querySelector('.form-error');
    if (errorDiv) errorDiv.remove();
  }
}

function updateAddressFieldsVisibility() {
  const deliveryType = document.querySelector('input[name="deliveryType"]:checked')?.value || 'delivery';
  const addressFields = document.getElementById('addressFields');
  if (!addressFields) return;
  const hidden = deliveryType === 'pickup';
  addressFields.classList.toggle('hidden', hidden);
  addressFields.querySelectorAll('input').forEach(input => {
    input.disabled = hidden;
    if (hidden) {
      input.style.borderColor = '';
      input.value = '';
      const errorDiv = input.parentElement.querySelector('.form-error');
      if (errorDiv) errorDiv.remove();
    }
  });
}

/* ===== Submit Order ===== */
async function submitOrder() {
  clearErrors();
  
  if (!currentUser) {
    openAuthModal();
    switchAuthTab('register');
    return;
  }
  const name = document.getElementById('orderName').value.trim();
  const phone = document.getElementById('orderPhone').value.trim();
  const city = document.getElementById('orderCity')?.value;
  const street = document.getElementById('orderStreet').value.trim();
  const house = document.getElementById('orderHouse').value.trim();
  const flat = document.getElementById('orderFlat').value.trim();
  const entrance = document.getElementById('orderEntrance').value.trim();
  const floor = document.getElementById('orderFloor').value.trim();
  const promo = document.getElementById('orderPromo')?.value.trim();
  const comment = document.getElementById('orderComment').value.trim();
  const deliveryType = document.querySelector('input[name="deliveryType"]:checked')?.value || 'delivery';
  const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'cash';
  const agree = document.getElementById('orderAgree')?.checked;

  const isPickup = deliveryType === 'pickup';

  if (!city) return showError('orderCity', 'Выберите город');
  if (!name) return showError('orderName', 'Укажите имя');
  if (!phone) return showError('orderPhone', 'Укажите телефон');
  if (!isPickup) {
    if (!street) return showError('orderStreet', 'Укажите улицу');
    if (!house) return showError('orderHouse', 'Укажите номер дома');
    if (!flat) return showError('orderFlat', 'Укажите номер квартиры/офиса');
  }
  if (!AVAILABLE_CITIES.includes(city)) return showError('orderCity', 'Выберите корректный город доставки');
  
  const phoneValidation = validatePhone(phone);
  if (!phoneValidation.valid) return showError('orderPhone', 'Ошибка номера телефона: ' + phoneValidation.error);
  
  if (!agree) return showError('orderAgree', 'Необходимо согласие на использование персональных данных');

  let address = '';
  if (!isPickup) {
    let addressStr = street;
    if (house) addressStr += `, дом ${house}`;
    if (flat) addressStr += `, кв/офис ${flat}`;
    if (entrance) addressStr += `, подъезд ${entrance}`;
    if (floor) addressStr += `, этаж ${floor}`;
    
    const addressValidation = validateAddress(addressStr);
    if (!addressValidation.valid) return showError('orderStreet', 'Ошибка адреса: ' + addressValidation.error);
    
    address = addressStr;
    try {
      const res = await fetch(`${API}/api/validate-address`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: addressStr, city })
      });
      const data = await res.json();
      if (!data.valid) {
        showError('orderStreet', 'Ошибка адреса: ' + data.error);
        return;
      }
      if (data.cleaned) address = data.cleaned;
    } catch (e) {
      console.error('Ошибка валидации адреса:', e);
    }
  }

  const btn = document.getElementById('submitOrderBtn');
  btn.disabled = true;
  btn.textContent = 'Отправка...';

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (currentUser) {
      headers['x-user-id'] = currentUser.id;
      console.log('📤 Отправляю заказ с user_id:', currentUser.id);
    } else {
      console.log('📤 Отправляю заказ без user_id (гость)');
    }
    const res = await fetch(`${API}/api/orders`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer_name: name,
        phone,
        city,
        address,
        delivery_type: deliveryType,
        payment_method: paymentMethod,
        comment,
        persons: orderPersons,
        promo_code: promo || null,
        items: cart.map(c => ({ menu_item_id: c.id, quantity: c.quantity, price: c.price }))
      })
    });
    const data = await res.json();
    if (!res.ok) {
      const errorMessage = data.error || 'Ошибка';
      if (/доставка только в/i.test(errorMessage) || /город/i.test(errorMessage)) {
        return showError('orderCity', errorMessage);
      }
      if (/адрес/i.test(errorMessage)) {
        return showError('orderStreet', errorMessage);
      }
      throw new Error(errorMessage);
    }
    cart = [];
    saveCart();
    updateCartUI();
    document.getElementById('orderName').value = '';
    document.getElementById('orderPhone').value = '';
    document.getElementById('orderStreet').value = '';
    document.getElementById('orderHouse').value = '';
    document.getElementById('orderFlat').value = '';
    document.getElementById('orderEntrance').value = '';
    document.getElementById('orderFloor').value = '';
    if (document.getElementById('orderPromo')) document.getElementById('orderPromo').value = '';
    document.getElementById('orderComment').value = '';
    document.getElementById('orderAgree').checked = false;
    orderPersons = 0;
    updateOrderSummary();
    closeOrderModal();
    document.getElementById('successModal').classList.add('open');
    openModal();
    document.querySelectorAll('.qty-value').forEach(el => el.textContent = '0');
    if (currentUser) {
      setTimeout(() => loadUserOrders(), 500);
    }
  } catch (e) {
    if (/доставка только в/i.test(e.message) || /город/i.test(e.message)) {
      showError('orderCity', e.message);
    } else if (/адрес/i.test(e.message)) {
      showError('orderStreet', e.message);
    } else {
      showError('orderCity', e.message);
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Заказать';
  }
}

function closeSuccessModal() {
  document.getElementById('successModal').classList.remove('open');
  closeModal();
}
