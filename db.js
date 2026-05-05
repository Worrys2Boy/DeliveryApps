const mysql = require('mysql2/promise');

const DB_CONFIG = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'Ьныйд040106',
  database: process.env.DB_NAME || 'delivery_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true
};

let pool;

async function getPool() {
  if (!pool) {
    pool = mysql.createPool(DB_CONFIG);
  }
  return pool;
}

async function initDatabase() {
  const p = await getPool();

  await p.execute(`
    CREATE TABLE IF NOT EXISTS categories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(255) NOT NULL,
      sort_order INT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await p.execute(`
    CREATE TABLE IF NOT EXISTS menu_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      category_id INT NOT NULL,
      name VARCHAR(255) NOT NULL,
      description TEXT,
      price DECIMAL(10,2) NOT NULL,
      weight VARCHAR(50) DEFAULT '',
      image_url VARCHAR(500),
      is_active TINYINT DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  try {
    const [menuColumns] = await p.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = 'menu_items' AND TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'weight'
    `);
    if (menuColumns.length === 0) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN weight VARCHAR(50) DEFAULT ''");
    }
  } catch (e) {
    console.error('Menu items weight column migration error:', e);
  }

  // Add nutrition and flag columns if they don't exist
  try {
    const [columns] = await p.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = 'menu_items' AND TABLE_SCHEMA = DATABASE()
    `);
    const columnNames = columns.map(c => c.COLUMN_NAME);

    if (!columnNames.includes('protein')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN protein DECIMAL(10,2) DEFAULT 0");
      console.log('Added protein column');
    }
    if (!columnNames.includes('fat')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN fat DECIMAL(10,2) DEFAULT 0");
      console.log('Added fat column');
    }
    if (!columnNames.includes('carbs')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN carbs DECIMAL(10,2) DEFAULT 0");
      console.log('Added carbs column');
    }
    if (!columnNames.includes('calories')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN calories DECIMAL(10,2) DEFAULT 0");
      console.log('Added calories column');
    }
    if (!columnNames.includes('is_hit')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN is_hit TINYINT DEFAULT 0");
      console.log('Added is_hit column');
    }
    if (!columnNames.includes('is_spicy')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN is_spicy TINYINT DEFAULT 0");
      console.log('Added is_spicy column');
    }
    if (!columnNames.includes('is_new')) {
      await p.execute("ALTER TABLE menu_items ADD COLUMN is_new TINYINT DEFAULT 0");
      console.log('Added is_new column');
    }
  } catch (e) {
    console.error('Menu items nutrition columns migration error:', e);
  }

  await p.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      email VARCHAR(255) UNIQUE,
      phone VARCHAR(50) UNIQUE,
      password VARCHAR(255) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Ensure users table has password column and migrate old password_hash if necessary
  try {
    const [columns] = await p.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = 'users' AND TABLE_SCHEMA = DATABASE()
    `);
    const names = columns.map(c => c.COLUMN_NAME);
    const hasPassword = names.includes('password');
    const hasPasswordHash = names.includes('password_hash');

    if (!hasPassword) {
      await p.execute('ALTER TABLE users ADD COLUMN password VARCHAR(255) NOT NULL DEFAULT ""');
    }
    if (hasPasswordHash) {
      await p.execute('UPDATE users SET password = password_hash WHERE password = ""');
      await p.execute('ALTER TABLE users DROP COLUMN password_hash');
    }
  } catch (e) {
    console.error('User table migration error:', e);
  }

  await p.execute(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT,
      customer_name VARCHAR(255) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      address VARCHAR(500) NOT NULL,
      comment TEXT,
      total_price DECIMAL(10,2) NOT NULL,
      status ENUM('new','accepted','ready','cancelled','fake') DEFAULT 'new',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  await p.execute(`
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

  // Seed default categories and menu items if empty
  const [cats] = await p.execute('SELECT COUNT(*) as cnt FROM categories');
  if (cats[0].cnt === 0) {
    await p.execute(`INSERT INTO categories (name, sort_order) VALUES
      ('Пицца', 1),
      ('Суши', 2),
      ('Роллы', 3),
      ('Сеты', 4),
      ('Напитки', 5)
    `);

    await p.execute(`INSERT INTO menu_items (category_id, name, description, price, image_url) VALUES
      (1, 'Маргарита', 'Томатный соус, моцарелла, базилик', 450.00, 'https://avatars.mds.yandex.net/get-altay/4660612/2a0000017b07abc817890e3f5afef5127cc3/L_height'),
      (1, 'Пепперони', 'Томатный соус, моцарелла, пепперони', 520.00, 'https://avatars.mds.yandex.net/i?id=8294ce7f1722a4afb3f4afb3e312d697fe3f2d23-5009205-images-thumbs&n=13'),
      (1, '4 сыра', 'Моцарелла, пармезан, горгонзола, чеддер', 580.00, 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQKcopNLFiH1i4mb2NhNoED5pDI51ercKYGJA&s'),
      (2, 'Филадельфия', 'Лосось, сливочный сыр, авокадо', 420.00, 'https://venus-img-ms-ru.snet.su/ms-ru/products/0001--filadelfiya-s-ogurtsom.jpg?&w=991&h=700&format=auto&mode=fit&q=80'),
      (2, 'Калифорния', 'Краб, авокадо, огурец, икра тобико', 390.00, 'https://avatars.mds.yandex.net/i?id=9e1c442e50a05561a977c1ab2e34d6ee34c30563-8709977-images-thumbs&n=13'),
      (3, 'Ролл Дракон', 'Угорь, авокадо, соус унаги', 450.00, 'https://s3.smartofood.ru/ostrovsushi/menu/004e3ce0-5a5d-5546-920a-f866bcb8b430.webp'),
      (3, 'Спайси тунец', 'Тунец, спайси соус, огурец', 410.00, 'https://resizer.avtosushi.ru/resize?quality=90&height=600&width=600&url=https%3A%2F%2Fresizer.avtosushi.ru%2Fcache%2F2%2Fd%2F2%2F2d26a160-12c2-40c2-9d84-6fb50fbb9091.png&sign=rXwnLNgXQTwbUPnz-Xl_3qnsdC190iqEtOGZQGmzbZM'),
      (4, 'Сет №1', '24 шт: Филадельфия, Калифорния, Ролл с креветкой', 890.00, 'https://isakovo.sushi-tunec.ru/img.php?image=model_5444920871752944791.jpg'),
      (4, 'Сет №2', '32 шт: ассорти роллов', 1190.00, 'https://sushi-shef.ru/__/images/menuProduct/69d7ac2cddb87_w900_jpg.webp'),
      (5, 'Coca-Cola 0.5л', 'Холодный газированный напиток', 120.00, 'https://avatars.mds.yandex.net/i?id=c40c13de6675ee475cafe76e4c4cd17bba7efa47-5285886-images-thumbs&n=13'),
      (5, 'Зеленый чай', 'Японский зеленый чай, 0.5л', 100.00, 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTu5sZ95uj9hY5hhg67TISKRQlPrT-FU6XMRw&s')
    `);
  }

  // Убедимся, что колонка user_id существует в таблице orders
  try {
    const [columns] = await p.execute(`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'orders' AND COLUMN_NAME = 'user_id' AND TABLE_SCHEMA = DATABASE()`);
    if (columns.length === 0) {
      await p.execute('ALTER TABLE orders ADD COLUMN user_id INT, ADD FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL');
    }
  } catch (e) {
    // Колонка уже существует или другая ошибка - игнорируем
  }

  console.log('Database initialized');
  return p;
}

module.exports = { getPool, initDatabase };
