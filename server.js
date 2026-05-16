require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const XLSX = require('xlsx');
const { getPool, initDatabase, getDbStatus } = require('./db');

function normalizePhone(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '');
  return digits || null;
}

const app = express();
const PORT = process.env.PORT || 3000;
const DEFAULT_CITY = process.env.DEFAULT_CITY || 'Бирск';

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/images', express.static(path.join(__dirname, 'public/images')));
app.use('/data', express.static(path.join(__dirname, 'data')));

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, 'public/images');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// Simple admin auth middleware
const adminTokens = new Map(); // token -> { type: 'admin'|'owner', expires: timestamp }
function requireAdmin(req, res, next) {
  const auth = req.headers['authorization'];
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.slice(7);
  const session = adminTokens.get(token);
  if (!session || Date.now() > session.expires) {
    adminTokens.delete(token);
    return res.status(401).json({ error: 'Token expired' });
  }
  req.adminType = session.type;
  req.adminCity = session.city || null;
  next();
}

// Login endpoints
app.post('/api/admin/login', (req, res) => {
  const { login, password } = req.body;
  if (!login || !password) return res.status(400).json({ error: 'Укажите логин и пароль' });
  const account = findAdminAccount(login);
  if (!account || account.password !== password) {
    return res.status(401).json({ error: 'Неверный логин или пароль' });
  }

  const token = Math.random().toString(36).substring(2) + Date.now().toString(36);
  adminTokens.set(token, { type: 'admin', city: account.city, expires: Date.now() + 24 * 60 * 60 * 1000 }); // 24 hours
  res.json({ token, type: 'admin', city: account.city });
});

app.post('/api/owner/login', (req, res) => {
  const { password } = req.body;
  if (password === process.env.OWNER_PASSWORD) {
    const token = Math.random().toString(36).substring(2) + Date.now().toString(36);
    adminTokens.set(token, { type: 'owner', expires: Date.now() + 24 * 60 * 60 * 1000 });
    res.json({ token, type: 'owner' });
  } else {
    res.status(401).json({ error: 'Invalid password' });
  }
});

// In-memory captcha store
const captchaStore = new Map();
function generateCaptcha() {
  const a = Math.floor(Math.random() * 10) + 1;
  const b = Math.floor(Math.random() * 10) + 1;
  const token = Math.random().toString(36).substring(2, 15);
  captchaStore.set(token, { a, b, answer: a + b, createdAt: Date.now() });
  setTimeout(() => captchaStore.delete(token), 10 * 60 * 1000);
  return { token, question: `${a} + ${b} = ?` };
}

function verifyCaptcha(token, answer) {
  const rec = captchaStore.get(token);
  if (!rec) return false;
  const ok = parseInt(answer, 10) === rec.answer;
  if (ok) captchaStore.delete(token);
  return ok;
}

// Predefined address suggestions (demo data, expandable)
const STREETS = [
  'ул. Ленина', 'ул. Пушкина', 'ул. Гагарина', 'ул. Советская', 'ул. Мира',
  'пр. Победы', 'ул. Кирова', 'ул. Энгельса', 'ул. Чехова', 'ул. Толстого',
  'ул. Достоевского', 'ул. Горького', 'ул. Маяковского', 'ул. Лермонтова',
  'ул. Некрасова', 'ул. Баумана', 'ул. Тверская', 'ул. Арбат', 'ул. Садовая',
  'ул. Парковая', 'ул. Школьная', 'ул. Новая', 'ул. Центральная', 'ул. Заречная',
  'ул. Полевая', 'ул. Лесная', 'ул. Речная', 'ул. Горная', 'ул. Вокзальная',
  'ул. Солнечная', 'ул. Цветочная', 'ул. Ягодная', 'ул. Вишневая', 'ул. Яблоневая',
  'пр. Мира', 'пр. Ленина', 'пр. Победы', 'ш. Энтузиастов', 'ш. Варшавское',
  'наб. Реки Москвы', 'наб. Реки Фонтанки', 'пер. Арbatский', 'пер. Гнездниковский',
  'б-р Тверской', 'пл. Красная', 'пл. Революции', 'пл. Свободы', 'пл. Победы',
  'ул. Красная', 'ул. Октябрьская', 'ул. 1 Мая', 'ул. Пролетарская', 'ул. Трудовая',
  'ул. Фабричная', 'ул. Заводская', 'ул. Промышленная', 'ул. Строительная',
  'ул. Комсомольская', 'ул. Спортивная', 'ул. Юбилейная', 'ул. Северная',
  'ул. Южная', 'ул. Западная', 'ул. Восточная', 'ул. Нагорная', 'ул. Степная',
  'ул. Тихая', 'ул. Широкая', 'ул. Узкая', 'ул. Короткая', 'ул. Длинная',
  'ул. Высокая', 'ул. Низкая', 'ул. Малая', 'ул. Большая', 'ул. Кольцевая',
  'ул. Космонавтов', 'ул. Пилотов', 'ул. Морская', 'ул. Береговая',
  'ул. Набережная', 'ул. Дачная', 'ул. Садовая-Триумфальная', 'ул. Петровка',
  'ул. Мясницкая', 'ул. Покровка', 'ул. Маросейка', 'ул. Солянка',
  'ул. Ордынка', 'ул. Пречистенка', 'ул. Остоженка', 'ул. Никитская',
  'ул. Бронная', 'ул. Таганская', 'ул. Китай-город', 'ул. Басманная',
  'ул. Сретенка', 'ул. Рождественка', 'ул. Кузнецкий мост'
];

const CITIES = ['Бирск', 'Уфа', 'Орск'];

const ADMIN_ACCOUNTS = {
  [process.env.ADMIN_BIRSK_LOGIN || 'birsk']: {
    password: process.env.ADMIN_BIRSK_PASSWORD || process.env.ADMIN_PASSWORD || 'birsk123',
    city: 'Бирск'
  },
  [process.env.ADMIN_UFA_LOGIN || 'ufa']: {
    password: process.env.ADMIN_UFA_PASSWORD || process.env.ADMIN_PASSWORD || 'ufa123',
    city: 'Уфа'
  },
  [process.env.ADMIN_ORSK_LOGIN || 'orsk']: {
    password: process.env.ADMIN_ORSK_PASSWORD || process.env.ADMIN_PASSWORD || 'orsk123',
    city: 'Орск'
  }
};

function findAdminAccount(login) {
  if (!login) return null;
  const normalized = String(login).trim().toLowerCase();
  const accountKey = Object.keys(ADMIN_ACCOUNTS).find(key => key.toLowerCase() === normalized);
  if (accountKey) return ADMIN_ACCOUNTS[accountKey];
  return Object.values(ADMIN_ACCOUNTS).find(acc => acc.city.toLowerCase() === normalized) || null;
}

// API Routes

// Database status check
app.get('/api/db-status', (req, res) => {
  const status = getDbStatus();
  res.json(status);
});

// Captcha
app.get('/api/captcha', (req, res) => {
  res.json(generateCaptcha());
});

// Address suggestions via DaData
app.post('/api/address-suggest', async (req, res) => {
  const { query, city } = req.body;
  if (!query || query.length < 2) return res.json([]);
  const selectedCity = city && CITIES.includes(city) ? city : DEFAULT_CITY;

  const apiKey = process.env.DADATA_API_KEY;
  const sanitizedQuery = query.replace(/\b(?:г(?:ород)?\.?\s*)[^,]+,?/gi, '').trim() || query;
  if (!apiKey) {
    console.warn('DADATA_API_KEY not configured, using fallback suggestions');
    // Fallback to local suggestions
    const q = query.toLowerCase();
    const suggestions = [];
    for (const street of STREETS) {
      const addr = `${street}`;
      if (addr.toLowerCase().includes(q)) suggestions.push(addr);
    }
    return res.json(suggestions.slice(0, 8));
  }

  try {
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Token ${apiKey}`
    };

    const response = await fetch('https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest/address', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        query: sanitizedQuery,
        count: 8,
        language: 'ru',
        locations: [{ city: selectedCity }]
      })
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        console.warn('DaData API auth failed:', response.status);
      }
      throw new Error(`DaData API error: ${response.status}`);
    }
    
    const data = await response.json();
    const suggestions = data.suggestions
      .filter(s => s.data.street_with_type || s.data.house_type) // Только с улицей или домом
      .map(s => {
        const d = s.data;
        const parts = [];
        if (d.street_with_type) parts.push(d.street_with_type);
        if (d.house) parts.push(d.house);
        if (d.block) parts.push(`корп. ${d.block}`);
        return parts.join(', ');
      });
    res.json(suggestions);
  } catch (error) {
    console.error('DaData API error:', error.message);
    // Fallback to local suggestions
    const q = query.toLowerCase();
    const suggestions = [];
    for (const street of STREETS) {
      const addr = `${street}`;
      if (addr.toLowerCase().includes(q)) suggestions.push(addr);
    }
    res.json(suggestions.slice(0, 8));
  }
});

// Validate address via DaData
app.post('/api/validate-address', async (req, res) => {
  const { address, city } = req.body;
  if (!address || address.length < 5) return res.json({ valid: false, error: 'Адрес слишком короткий' });
  const selectedCity = city && CITIES.includes(city) ? city : DEFAULT_CITY;

  const apiKey = process.env.DADATA_API_KEY;
  if (!apiKey) {
    // Fallback validation
    const trimmed = address.trim();
    if (trimmed.length > 150) return res.json({ valid: false, error: 'Адрес слишком длинный' });
    if (!/[а-яА-Я0-9]/.test(trimmed)) return res.json({ valid: false, error: 'Адрес должен содержать буквы или цифры' });
    return res.json({ valid: true });
  }

  try {
    const headers = {
      'Content-Type': 'application/json',
      'Authorization': `Token ${apiKey}`
    };
    const secretKey = process.env.DADATA_SECRET_KEY;
    if (secretKey) {
      headers['X-Secret'] = secretKey;
    }

    // Отправляем адрес с указанием города для DaData
    const fullAddress = `${selectedCity}, ${address}`;
    const response = await fetch('https://cleaner.dadata.ru/api/v1/clean/address', {
      method: 'POST',
      headers,
      body: JSON.stringify([fullAddress])
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        console.warn('DaData API auth failed:', response.status);
      }
      throw new Error(`DaData API error: ${response.status}`);
    }
    
    const data = await response.json();
    const cleaned = data[0];
    if (!cleaned || !cleaned.result) {
      return res.json({ valid: false, error: 'Адрес не найден' });
    }

    // Проверяем, что адрес найден в нужном городе
    const addressCity = cleaned.data?.city || cleaned.data?.settlement;
    if (addressCity && addressCity !== selectedCity) {
      return res.json({ valid: false, error: `Адрес найден в городе ${addressCity}, не в ${selectedCity}` });
    }

    // Build cleaned address without city/region
    const parts = [];
    if (cleaned.data?.street_with_type) parts.push(cleaned.data.street_with_type);
    if (cleaned.data?.house) parts.push(cleaned.data.house);
    if (cleaned.data?.block) parts.push(`корп. ${cleaned.data.block}`);
    const cleanedAddress = parts.length > 0 ? parts.join(', ') : cleaned.result.replace(/^.*?,\s*/, '');

    res.json({ valid: true, cleaned: cleanedAddress });
  } catch (error) {
    console.error('DaData validation error:', error.message);
    // Fallback
    const trimmed = address.trim();
    if (trimmed.length > 150) return res.json({ valid: false, error: 'Адрес слишком длинный' });
    if (!/[а-яА-Я0-9]/.test(trimmed)) return res.json({ valid: false, error: 'Адрес должен содержать буквы или цифры' });
    res.json({ valid: true });
  }
});

// Register user
app.post('/api/register', async (req, res) => {
  const { email, phone, password, confirmPassword } = req.body;
  const normalizedPhone = normalizePhone(phone);
  if (!email && !normalizedPhone) return res.status(400).json({ error: 'Укажите email или телефон' });
  if (!password || password !== confirmPassword) return res.status(400).json({ error: 'Пароли не совпадают' });
  if (password.length < 6) return res.status(400).json({ error: 'Пароль должен быть не менее 6 символов' });

  try {
    const pool = await getPool();
    let existingByPhone = null;
    let existingByEmail = null;

    if (normalizedPhone) {
      const [rows] = await pool.execute('SELECT * FROM users WHERE phone = ?', [normalizedPhone]);
      if (rows.length) existingByPhone = rows[0];
    }
    if (email) {
      const [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
      if (rows.length) existingByEmail = rows[0];
    }

    if (existingByPhone && existingByEmail && existingByPhone.id !== existingByEmail.id) {
      return res.status(400).json({ error: 'Пользователь с таким email или телефоном уже существует' });
    }

    const existing = existingByPhone || existingByEmail;
    if (existing) {
      if (existing.password === '') {
        await pool.execute('UPDATE users SET email = ?, phone = ?, password = ? WHERE id = ?', [email || existing.email, normalizedPhone || existing.phone, password, existing.id]);
        return res.json({ id: existing.id, message: 'Пароль обновлён' });
      }
      return res.status(400).json({ error: 'Пользователь с таким email или телефоном уже существует' });
    }

    const [result] = await pool.execute(
      'INSERT INTO users (email, phone, password) VALUES (?, ?, ?)',
      [email || null, normalizedPhone, password]
    );
    res.json({ id: result.insertId, message: 'Регистрация успешна' });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Login user
app.post('/api/login', async (req, res) => {
  const { login, password } = req.body; // login can be email or phone
  if (!login || !password) return res.status(400).json({ error: 'Укажите логин и пароль' });
  const normalizedLoginPhone = normalizePhone(login);
  const isEmail = login.includes('@');

  try {
    const pool = await getPool();
    let rows;
    if (isEmail) {
      [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [login]);
    } else {
      [rows] = await pool.execute('SELECT * FROM users WHERE phone = ?', [normalizedLoginPhone]);
    }
    if (rows.length === 0) return res.status(401).json({ error: 'Неверный логин или пароль' });

    const user = rows[0];
    if (password !== user.password) return res.status(401).json({ error: 'Неверный логин или пароль' });

    // Simple session token (in production use JWT)
    const token = Math.random().toString(36).substring(2, 15);
    res.json({ token, user: { id: user.id, email: user.email, phone: user.phone } });
  } catch (e) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Get user orders
app.get('/api/user/orders', async (req, res) => {
  const userId = req.headers['x-user-id'];
  if (!userId) return res.status(401).json({ error: 'Не авторизован' });

  try {
    const pool = await getPool();
    const [orders] = await pool.execute('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC', [userId]);
    const [items] = await pool.execute(`
      SELECT oi.*, m.name as item_name
      FROM order_items oi
      JOIN menu_items m ON oi.menu_item_id = m.id
    `);
    const enriched = orders.map(o => ({
      ...o,
      items: items.filter(i => i.order_id === o.id)
    }));
    res.json(enriched);
  } catch (e) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Categories
app.get('/api/categories', async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.execute('SELECT * FROM categories ORDER BY sort_order');
  res.json(rows);
});

// Create category
app.post('/api/categories', requireAdmin, async (req, res) => {
  const { name, sort_order } = req.body;
  if (!name) return res.status(400).json({ error: 'Название категории обязательно' });
  const pool = await getPool();
  const [result] = await pool.execute(
    'INSERT INTO categories (name, sort_order) VALUES (?, ?)',
    [name, sort_order || 0]
  );
  res.json({ id: result.insertId });
});

// Menu (active items with categories)
app.get('/api/menu', async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.execute(`
    SELECT m.*, c.name as category_name
    FROM menu_items m
    JOIN categories c ON m.category_id = c.id
    WHERE m.is_active = 1
    ORDER BY c.sort_order, m.id
  `);
  res.json(rows);
});

// All menu (for owner admin)
app.get('/api/menu/all', requireAdmin, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.execute(`
    SELECT m.*, c.name as category_name
    FROM menu_items m
    JOIN categories c ON m.category_id = c.id
    ORDER BY c.sort_order, m.id
  `);
  res.json(rows);
});

// Create menu item
app.post('/api/menu', requireAdmin, upload.single('image'), async (req, res) => {
  const { category_id, name, description, price, weight, protein, fat, carbs, calories, is_hit, is_spicy, is_new } = req.body;
  const image_url = req.file ? `/images/${req.file.filename}` : (req.body.image_url || '');
  const pool = await getPool();
  const [result] = await pool.execute(
    'INSERT INTO menu_items (category_id, name, description, price, weight, image_url, protein, fat, carbs, calories, is_hit, is_spicy, is_new) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [category_id, name, description || '', price, weight || '', image_url, protein || 0, fat || 0, carbs || 0, calories || 0, is_hit === '1' || is_hit === 1 ? 1 : 0, is_spicy === '1' || is_spicy === 1 ? 1 : 0, is_new === '1' || is_new === 1 ? 1 : 0]
  );
  res.json({ id: result.insertId });
});

// Update menu item
app.put('/api/menu/:id', requireAdmin, upload.single('image'), async (req, res) => {
  const { category_id, name, description, price, weight, is_active, protein, fat, carbs, calories, is_hit, is_spicy, is_new } = req.body;
  const pool = await getPool();
  const [existing] = await pool.execute('SELECT image_url FROM menu_items WHERE id = ?', [req.params.id]);
  let image_url = existing[0]?.image_url || '';
  if (req.file) image_url = `/images/${req.file.filename}`;
  else if (req.body.image_url) image_url = req.body.image_url;

  await pool.execute(
    'UPDATE menu_items SET category_id = ?, name = ?, description = ?, price = ?, weight = ?, image_url = ?, is_active = ?, protein = ?, fat = ?, carbs = ?, calories = ?, is_hit = ?, is_spicy = ?, is_new = ? WHERE id = ?',
    [category_id, name, description || '', price, weight || '', image_url, is_active !== undefined ? parseInt(is_active, 10) : 1, protein || 0, fat || 0, carbs || 0, calories || 0, is_hit === '1' || is_hit === 1 ? 1 : 0, is_spicy === '1' || is_spicy === 1 ? 1 : 0, is_new === '1' || is_new === 1 ? 1 : 0, req.params.id]
  );
  res.json({ success: true });
});

// Delete menu item
app.delete('/api/menu/:id', requireAdmin, async (req, res) => {
  const pool = await getPool();
  await pool.execute('DELETE FROM menu_items WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// ===== Slides API =====
app.get('/api/slides', async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.execute(`
    SELECT id, image_url, title, description
    FROM slides
    WHERE is_active = 1
    ORDER BY sort_order, id
  `);
  res.json(rows);
});

app.get('/api/slides/all', requireAdmin, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.execute(`
    SELECT *
    FROM slides
    ORDER BY sort_order, id
  `);
  res.json(rows);
});

app.post('/api/slides', requireAdmin, upload.single('image'), async (req, res) => {
  const { title, description, sort_order, is_active } = req.body;
  const image_url = req.file ? `/images/${req.file.filename}` : (req.body.image_url || '');
  if (!image_url) return res.status(400).json({ error: 'Image is required' });
  
  const pool = await getPool();
  const [result] = await pool.execute(
    'INSERT INTO slides (image_url, title, description, sort_order, is_active) VALUES (?, ?, ?, ?, ?)',
    [image_url, title || '', description || '', sort_order || 0, is_active === '1' || is_active === 1 ? 1 : 0]
  );
  res.json({ id: result.insertId });
});

app.put('/api/slides/:id', requireAdmin, upload.single('image'), async (req, res) => {
  const { title, description, sort_order, is_active } = req.body;
  const pool = await getPool();
  const [existing] = await pool.execute('SELECT image_url FROM slides WHERE id = ?', [req.params.id]);
  let image_url = existing[0]?.image_url || '';
  if (req.file) image_url = `/images/${req.file.filename}`;
  else if (req.body.image_url) image_url = req.body.image_url;

  if (!image_url) return res.status(400).json({ error: 'Image is required' });

  await pool.execute(
    'UPDATE slides SET image_url = ?, title = ?, description = ?, sort_order = ?, is_active = ? WHERE id = ?',
    [image_url, title || '', description || '', sort_order || 0, is_active === '1' || is_active === 1 ? 1 : 0, req.params.id]
  );
  res.json({ success: true });
});

app.delete('/api/slides/:id', requireAdmin, async (req, res) => {
  const pool = await getPool();
  await pool.execute('DELETE FROM slides WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// Validation functions
function validatePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length !== 11) return { valid: false, error: 'Номер телефона должен содержать ровно 11 цифр' };
  const firstDigit = digits[0];
  if (firstDigit !== '7' && firstDigit !== '8') return { valid: false, error: 'Номер должен начинаться с 7 или 8' };
  return { valid: true };
}

function validateAddress(address) {
  const trimmed = String(address || '').trim();
  if (trimmed.length < 5) return { valid: false, error: 'Адрес слишком короткий' };
  if (trimmed.length > 150) return { valid: false, error: 'Адрес слишком длинный' };
  // Проверяем, чтобы в адресе были буквы и цифры, а не только спецсимволы
  if (!/[а-яА-Я0-9]/.test(trimmed)) return { valid: false, error: 'Адрес должен содержать буквы или цифры' };
  // Проверяем на подозрительные паттерны (много одинаковых символов)
  if (/([ а-яА-Я])\\1{4,}|([0-9])\\2{4,}|([!@#$%^&*])\\3{2,}/.test(trimmed)) {
    return { valid: false, error: 'Адрес содержит подозрительные символы' };
  }
  return { valid: true };
}

// Create order
app.post('/api/orders', async (req, res) => {
  const { customer_name, phone, city, address, comment, items, captcha_token, captcha_answer, delivery_type, payment_method, persons } = req.body;
  const userId = req.headers['x-user-id'] || null; // Optional user id
  const normalizedPhone = normalizePhone(phone);
  const selectedCity = String(city || '').trim();
  const rawAddress = String(address || '').trim();
  
  if (!selectedCity || !CITIES.includes(selectedCity)) {
    return res.status(400).json({ error: 'Выберите корректный город доставки' });
  }

  // Проверяем капчу первой
  // Временно отключено — закомментировано для локальной отладки
  // if (!captcha_token || !captcha_answer) return res.status(400).json({ error: 'Заполните проверку на робота' });
  // if (!verifyCaptcha(captcha_token, captcha_answer)) {
  //   return res.status(400).json({ error: 'Неверная капча' });
  // }
  
  // Валидация телефона
  const phoneValidation = validatePhone(phone);
  if (!phoneValidation.valid) return res.status(400).json({ error: 'Ошибка номера телефона: ' + phoneValidation.error });
  
  const isPickup = delivery_type === 'pickup';
  let formattedAddress = rawAddress;
  if (!isPickup) {
    const addressValidation = validateAddress(rawAddress);
    if (!addressValidation.valid) return res.status(400).json({ error: 'Ошибка адреса: ' + addressValidation.error });
    if (!rawAddress) return res.status(400).json({ error: 'Укажите адрес доставки' });
  } else {
    formattedAddress = '';
  }

  if (!items || items.length === 0) return res.status(400).json({ error: 'Корзина пуста' });

  const pool = await getPool();
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const createdAt = new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

  const [[{ nextNumber }]] = await pool.execute(
    'SELECT COALESCE(MAX(city_order_number), 0) + 1 AS nextNumber FROM orders WHERE city = ?',
    [selectedCity]
  );

  const [orderRes] = await pool.execute(
    'INSERT INTO orders (user_id, customer_name, phone, city, city_order_number, address, comment, total_price, delivery_type, payment_method, persons, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [userId, customer_name, normalizedPhone, selectedCity, nextNumber, formattedAddress, comment || '', total, delivery_type || 'delivery', payment_method || 'cash', persons || 0, createdAt]
  );
  const orderId = orderRes.insertId;

  for (const it of items) {
    await pool.execute(
      'INSERT INTO order_items (order_id, menu_item_id, quantity, price) VALUES (?, ?, ?, ?)',
      [orderId, it.menu_item_id, it.quantity, it.price]
    );
  }

  // Save to JSON file
  const orderData = {
    id: orderId,
    customer_name,
    phone: normalizedPhone,
    city: selectedCity,
    city_order_number: nextNumber,
    address: formattedAddress,
    comment: comment || '',
    total_price: total,
    delivery_type: delivery_type || 'delivery',
    payment_method: payment_method || 'cash',
    persons: persons || 0,
    status: 'new',
    created_at: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
    items
  };
  const jsonPath = path.join(__dirname, 'data', 'orders.json');
  const dir = path.dirname(jsonPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  let allOrders = [];
  if (fs.existsSync(jsonPath)) {
    try { allOrders = JSON.parse(fs.readFileSync(jsonPath, 'utf8')); } catch (e) { allOrders = []; }
  }
  allOrders.push(orderData);
  fs.writeFileSync(jsonPath, JSON.stringify(allOrders, null, 2), 'utf8');

  res.json({ id: orderId, total });
});

// Get orders (admin)
app.get('/api/orders', requireAdmin, async (req, res) => {
  const pool = await getPool();
  let query = 'SELECT * FROM orders';
  const params = [];
  if (req.adminType === 'admin' && req.adminCity) {
    query += ' WHERE city = ?';
    params.push(req.adminCity);
  }
  query += ' ORDER BY city_order_number DESC, created_at DESC';

  const [orders] = await pool.execute(query, params);
  const [items] = await pool.execute(`
    SELECT oi.*, m.name as item_name
    FROM order_items oi
    JOIN menu_items m ON oi.menu_item_id = m.id
  `);
  const enriched = orders.map(o => ({
    ...o,
    items: items.filter(i => i.order_id === o.id)
  }));
  res.json(enriched);
});

// Update order status
app.put('/api/orders/:id/status', requireAdmin, async (req, res) => {
  const { status } = req.body;
  const pool = await getPool();
  await pool.execute('UPDATE orders SET status = ? WHERE id = ?', [status, req.params.id]);
  res.json({ success: true });
});

// Delete order
app.delete('/api/orders/:id', requireAdmin, async (req, res) => {
  const pool = await getPool();
  await pool.execute('DELETE FROM order_items WHERE order_id = ?', [req.params.id]);
  await pool.execute('DELETE FROM orders WHERE id = ?', [req.params.id]);
  res.json({ success: true });
});

// Export orders to Excel
app.get('/api/orders/export/excel', requireAdmin, async (req, res) => {
  const pool = await getPool();
  let filter = '';
  const filterParams = [];
  if (req.adminType === 'admin' && req.adminCity) {
    filter = ' WHERE city = ?';
    filterParams.push(req.adminCity);
  }
  const [orders] = await pool.execute(`SELECT * FROM orders${filter} ORDER BY city_order_number DESC, created_at DESC`, filterParams);
  const [items] = await pool.execute(`
    SELECT oi.*, m.name as item_name
    FROM order_items oi
    JOIN menu_items m ON oi.menu_item_id = m.id
  `);

  const wsData = [
    ['Номер', 'ID', 'Имя', 'Телефон', 'Адрес', 'Комментарий', 'Сумма', 'Статус', 'Дата', 'Позиции']
  ];
  for (const o of orders) {
    const orderItems = items.filter(i => i.order_id === o.id).map(i => `${i.item_name} x${i.quantity}`).join(', ');
    const statusMap = { new: 'Новый', accepted: 'Принят', ready: 'Готов', cancelled: 'Отменен', fake: 'Ложный' };
    wsData.push([
      o.city_order_number || o.id, o.id, o.customer_name, o.phone, o.address, o.comment || '', o.total_price,
      statusMap[o.status] || o.status, o.created_at, orderItems
    ]);
  }
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  XLSX.utils.book_append_sheet(wb, ws, 'Orders');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', 'attachment; filename="orders.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
});

// Export orders to JSON
app.get('/api/orders/export/json', requireAdmin, async (req, res) => {
  const pool = await getPool();
  let filter = '';
  const filterParams = [];
  if (req.adminType === 'admin' && req.adminCity) {
    filter = ' WHERE city = ?';
    filterParams.push(req.adminCity);
  }
  const [orders] = await pool.execute(`SELECT * FROM orders${filter} ORDER BY city_order_number DESC, created_at DESC`, filterParams);
  const [items] = await pool.execute(`
    SELECT oi.*, m.name as item_name
    FROM order_items oi
    JOIN menu_items m ON oi.menu_item_id = m.id
  `);
  const enriched = orders.map(o => ({ ...o, items: items.filter(i => i.order_id === o.id) }));
  res.setHeader('Content-Disposition', 'attachment; filename="orders.json"');
  res.setHeader('Content-Type', 'application/json');
  res.send(JSON.stringify(enriched, null, 2));
});

// Dashboard stats
app.get('/api/stats', requireAdmin, async (req, res) => {
  const pool = await getPool();
  let filter = '';
  const filterParams = [];
  if (req.adminType === 'admin' && req.adminCity) {
    filter = ' AND city = ?';
    filterParams.push(req.adminCity);
  }
  const [[total]] = await pool.execute(`SELECT COUNT(*) as c FROM orders WHERE 1=1${filter}`, filterParams);
  const [[today]] = await pool.execute(`SELECT COUNT(*) as c FROM orders WHERE DATE(created_at) = CURDATE()${filter}`, filterParams);
  const [[revenue]] = await pool.execute(`SELECT COALESCE(SUM(total_price),0) as s FROM orders WHERE status IN ("accepted","ready")${filter}`, filterParams);
  const [[revenueToday]] = await pool.execute(`SELECT COALESCE(SUM(total_price),0) as s FROM orders WHERE status IN ("accepted","ready") AND DATE(created_at) = CURDATE()${filter}`, filterParams);
  res.json({
    totalOrders: total.c,
    todayOrders: today.c,
    revenue: revenue.s,
    revenueToday: revenueToday.s
  });
});

// Reset password
app.post('/api/reset-password', requireAdmin, async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: 'Номер телефона обязателен' });
  const pool = await getPool();
  const normalizedPhone = normalizePhone(phone);
  await pool.execute('UPDATE users SET password = "" WHERE phone = ?', [normalizedPhone]);
  res.json({ success: true });
});

// Fallback to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

async function start() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
  
}

app.get('/health', (req, res) => {
    res.status(200).send('OK');
});

start().catch(console.error);
  