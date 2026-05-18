const mysql = require('mysql2/promise');
const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

// Функция для создания конфига из URL или переменных окружения
function getDbConfig() {
  const connectionUrl = process.env.DATABASE_URL || process.env.CONNECTION_URL;
  
  if (connectionUrl) {
    try {
      const url = new URL(connectionUrl);
      return {
        host: url.hostname,
        port: url.port || 3306,
        user: url.username,
        password: url.password,
        database: url.pathname.slice(1),
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        dateStrings: true
      };
    } catch (e) {
      console.warn('Ошибка парсинга DATABASE_URL, используются переменные окружения:', e.message);
    }
  }
  
  // Fallback на отдельные переменные окружения
  return {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'Ьныйд040106',
    database: process.env.DB_NAME || 'delivery_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true
  };
}

const DB_CONFIG = getDbConfig();
let pool;
let dbType = null; // 'mysql' или 'sqlite3'
let sqliteDb = null;
let SQL = null;
const dbPath = path.join(__dirname, process.env.SQLITE_DB_PATH || 'delivery.db');

// Обертка для единообразного API между MySQL и SQLite3
class DbAdapter {
  async execute(sql, params = []) {
    if (dbType === 'mysql') {
      return await pool.execute(sql, params);
    } else if (dbType === 'sqlite3') {
      return this._executeSqlite(sql, params);
    }
  }

  _executeSqlite(sql, params = []) {
    const normalizedParams = Array.isArray(params)
      ? params.map(value => value === undefined ? null : value)
      : [params === undefined ? null : params];

    try {
      if (sql.toLowerCase().trim().startsWith('select')) {
        const stmt = sqliteDb.prepare(sql);
        stmt.bind(normalizedParams);
        const rows = [];
        while (stmt.step()) {
          rows.push(stmt.getAsObject());
        }
        stmt.free();
        return [rows, null];
      } else {
        const stmt = sqliteDb.prepare(sql);
        stmt.bind(normalizedParams);
        stmt.step();
        stmt.free();
        const lastRow = sqliteDb.exec('SELECT last_insert_rowid() AS id');
        const insertId = Array.isArray(lastRow) && lastRow[0] && Array.isArray(lastRow[0].values) && lastRow[0].values[0]
          ? lastRow[0].values[0][0]
          : null;
        saveSqliteDb();
        return [{ affectedRows: 1, insertId, lastID: insertId }, null];
      }
    } catch (err) {
      console.error('SQLite error:', err, 'SQL:', sql, 'params:', normalizedParams);
      throw err;
    }
  }
}

function saveSqliteDb() {
  if (!sqliteDb) return;
  try {
    const data = sqliteDb.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(dbPath, buffer);
  } catch (err) {
    console.error('Error saving SQLite database:', err);
  }
}

const dbAdapter = new DbAdapter();

async function getPool() {
  if (!pool && dbType === null) {
    await initializeDatabase();
  }
  return dbAdapter;
}

async function initializeDatabase() {
  // Попытка подключиться к MySQL
  try {
    console.log('Попытка подключения к MySQL...');
    pool = mysql.createPool(DB_CONFIG);
    
    // Проверим соединение
    const connection = await pool.getConnection();
    await connection.ping();
    connection.release();
    
    dbType = 'mysql';
    console.log('✓ Успешно подключено к MySQL');
    return;
  } catch (mysqlError) {
    console.warn('✗ Не удалось подключиться к MySQL:', mysqlError.message);
    pool = null;
  }

  // Fallback на SQLite3
  try {
    console.log('Попытка подключения к SQLite3 (sql.js)...');
    
    // Инициализируем sql.js
    SQL = await initSqlJs();
    
    // Загружаем существующую БД или создаем новую
    if (fs.existsSync(dbPath)) {
      const fileBuffer = fs.readFileSync(dbPath);
      sqliteDb = new SQL.Database(fileBuffer);
      console.log('✓ Загружена существующая база данных');
    } else {
      sqliteDb = new SQL.Database();
      console.log('✓ Создана новая база данных');
    }

    dbType = 'sqlite3';
    console.log('✓ Успешно подключено к SQLite3 базе:', dbPath);
  } catch (sqliteError) {
    console.error('✗ Критическая ошибка: не удалось подключиться ни к MySQL, ни к SQLite3:', sqliteError);
    throw new Error('Не удалось подключиться к базе данных');
  }
}

async function getDbType() {
  if (dbType === null) {
    await initializeDatabase();
  }
  return dbType;
}

async function initDatabase() {
  await initializeDatabase();
  const type = await getDbType();

  if (type === 'sqlite3') {
    await initSqliteDatabase();
  } else {
    await initMysqlDatabase();
  }

  console.log('База данных инициализирована');
}

async function initMysqlDatabase() {
  const db = await getPool();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      category_id INT NOT NULL,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      price DECIMAL(10,2) NOT NULL,
      weight VARCHAR(50) DEFAULT '',
      image_url VARCHAR(500),
      is_active TINYINT DEFAULT 1,
      protein DECIMAL(10,2) DEFAULT 0,
      fat DECIMAL(10,2) DEFAULT 0,
      carbs DECIMAL(10,2) DEFAULT 0,
      calories DECIMAL(10,2) DEFAULT 0,
      is_hit TINYINT DEFAULT 0,
      is_spicy TINYINT DEFAULT 0,
      is_new TINYINT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) UNIQUE,
      phone VARCHAR(50) UNIQUE,
      password VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      customer_name VARCHAR(255) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      city VARCHAR(100) NOT NULL DEFAULT '',
      city_order_number INT NOT NULL DEFAULT 1,
      address VARCHAR(500) NOT NULL,
      comment TEXT,
      total_price DECIMAL(10,2) NOT NULL,
      delivery_type VARCHAR(50) DEFAULT 'delivery',
      payment_method VARCHAR(50) DEFAULT 'cash',
      persons INT DEFAULT 0,
      promo_id INT NULL,
      promo_code VARCHAR(255),
      promo_discount DECIMAL(10,2) DEFAULT 0,
      status ENUM('new','accepted','ready','cancelled','fake') DEFAULT 'new',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  try {
    await db.execute('ALTER TABLE orders ADD COLUMN promo_id INT NULL');
  } catch (e) {}
  try {
    await db.execute('ALTER TABLE orders ADD COLUMN promo_code VARCHAR(255)');
  } catch (e) {}
  try {
    await db.execute('ALTER TABLE orders ADD COLUMN promo_discount DECIMAL(10,2) DEFAULT 0');
  } catch (e) {}

  await db.execute(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id INT NOT NULL,
      menu_item_id INT NOT NULL,
      quantity INT NOT NULL,
      price DECIMAL(10,2) NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS promos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(255) UNIQUE NOT NULL,
      type VARCHAR(50) NOT NULL,
      value DECIMAL(10,2) NOT NULL,
      scope VARCHAR(50) NOT NULL,
      items TEXT,
      cities TEXT,
      max_uses INT,
      used_count INT DEFAULT 0,
      one_per_user TINYINT DEFAULT 0,
      expires_at DATETIME,
      active TINYINT DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS promo_usages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      promo_id INT NOT NULL,
      order_id INT NOT NULL,
      user_id INT,
      used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (promo_id) REFERENCES promos(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  // Seed default categories and menu items if empty
  const [cats] = await db.execute('SELECT COUNT(*) as cnt FROM categories');
  if (cats[0].cnt === 0) {
    await seedMenuItems(db);
  }

  console.log('MySQL база данных инициализирована');
}

async function initSqliteDatabase() {
  const db = await getPool();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      weight TEXT DEFAULT '',
      image_url TEXT,
      is_active INTEGER DEFAULT 1,
      protein REAL DEFAULT 0,
      fat REAL DEFAULT 0,
      carbs REAL DEFAULT 0,
      calories REAL DEFAULT 0,
      is_hit INTEGER DEFAULT 0,
      is_spicy INTEGER DEFAULT 0,
      is_new INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      customer_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      city TEXT NOT NULL DEFAULT '',
      city_order_number INTEGER NOT NULL DEFAULT 1,
      address TEXT NOT NULL,
      comment TEXT,
      total_price REAL NOT NULL,
      payment_method TEXT DEFAULT 'cash',
      delivery_type TEXT DEFAULT 'delivery',
      persons INTEGER DEFAULT 0,
      promo_id INTEGER,
      promo_code TEXT,
      promo_discount REAL DEFAULT 0,
      status TEXT DEFAULT 'new' CHECK (status IN ('new','accepted','ready','cancelled','fake')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      menu_item_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      price REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    )
  `);

  try {
    await db.execute('ALTER TABLE orders ADD COLUMN promo_id INTEGER');
  } catch (e) {}
  try {
    await db.execute('ALTER TABLE orders ADD COLUMN promo_code TEXT');
  } catch (e) {}
  try {
    await db.execute('ALTER TABLE orders ADD COLUMN promo_discount REAL DEFAULT 0');
  } catch (e) {}

  await db.execute(`
    CREATE TABLE IF NOT EXISTS promos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      type TEXT NOT NULL,
      value REAL NOT NULL,
      scope TEXT NOT NULL,
      items TEXT,
      cities TEXT,
      max_uses INTEGER,
      used_count INTEGER DEFAULT 0,
      one_per_user INTEGER DEFAULT 0,
      expires_at DATETIME,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS promo_usages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      promo_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      user_id INTEGER,
      used_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (promo_id) REFERENCES promos(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  // Seed default categories and menu items if empty
  const [cats] = await db.execute('SELECT COUNT(*) as cnt FROM categories');
  if ((cats[0] && cats[0].length > 0 && cats[0][0].cnt === 0) || (cats[0] && cats[0].cnt === 0)) {
    await seedMenuItems(db);
  }

  console.log('SQLite база данных инициализирована');
}

async function seedMenuItems(db) {
  await db.execute(`INSERT INTO categories (name, sort_order) VALUES
    ('Пицца', 1),
    ('Суши', 2),
    ('Роллы', 3),
    ('Сеты', 4),
    ('Напитки', 5)
  `);

 // await db.execute(`INSERT INTO menu_items (category_id, name, description, price, image_url) VALUES
  //  (1, 'Маргарита', 'Томатный соус, моцарелла, базилик', 450.00, 'https://avatars.mds.yandex.net/get-altay/4660612/2a0000017b07abc817890e3f5afef5127cc3/L_height'),
    //(1, 'Пепперони', 'Томатный соус, моцарелла, пепперони', 520.00, 'https://avatars.mds.yandex.net/i?id=8294ce7f1722a4afb3f4afb3e312d697fe3f2d23-5009205-images-thumbs&n=13'),
    //(1, '4 сыра', 'Моцарелла, пармезан, горгонзола, чеддер', 580.00, 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQKcopNLFiH1i4mb2NhNoED5pDI51ercKYGJA&s'),
    //(5, 'Coca-Cola 0.5л', 'Холодный газированный напиток', 120.00, 'https://avatars.mds.yandex.net/i?id=c40c13de6675ee475cafe76e4c4cd17bba7efa47-5285886-images-thumbs&n=13'),
    //(5, 'Зеленый чай', 'Японский зеленый чай, 0.5л', 100.00, 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTu5sZ95uj9hY5hhg67TISKRQlPrT-FU6XMRw&s')
  //`);
  
  console.log('Меню и категории добавлены в базу');
}

function getDbStatus() {
  return {
    type: dbType,
    sqlitePath: dbType === 'sqlite3' ? dbPath : null,
    mysqlConfig: dbType === 'mysql' ? DB_CONFIG : null
  };
}

module.exports = { getPool, initDatabase, getDbType, getDbStatus };
