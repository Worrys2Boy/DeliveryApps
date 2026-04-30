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
      image_url VARCHAR(500),
      is_active TINYINT DEFAULT 1,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
    )
  `);

  await p.execute(`
    CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_name VARCHAR(255) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      address VARCHAR(500) NOT NULL,
      comment TEXT,
      total_price DECIMAL(10,2) NOT NULL,
      status ENUM('new','accepted','ready','cancelled','fake') DEFAULT 'new',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
      (1, 'Маргарита', 'Томатный соус, моцарелла, базилик', 450.00, 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=400'),
      (1, 'Пепперони', 'Томатный соус, моцарелла, пепперони', 520.00, 'https://images.unsplash.com/photo-1628840042765-356cda07504e?w=400'),
      (1, '4 сыра', 'Моцарелла, пармезан, горгонзола, чеддер', 580.00, 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=400'),
      (2, 'Филадельфия', 'Лосось, сливочный сыр, авокадо', 420.00, 'https://images.unsplash.com/photo-1617196034796-73dfa7b1fd56?w=400'),
      (2, 'Калифорния', 'Краб, авокадо, огурец, икра тобико', 390.00, 'https://images.unsplash.com/photo-1579584425555-c3ce17fd4351?w=400'),
      (3, 'Ролл Дракон', 'Угорь, авокадо, соус унаги', 450.00, 'https://images.unsplash.com/photo-1553621042-f6e147245754?w=400'),
      (3, 'Спайси тунец', 'Тунец, спайси соус, огурец', 410.00, 'https://images.unsplash.com/photo-1559410545-0bdcd187e0a6?w=400'),
      (4, 'Сет №1', '24 шт: Филадельфия, Калифорния, Ролл с креветкой', 890.00, 'https://images.unsplash.com/photo-1553621042-f6e147245754?w=400'),
      (4, 'Сет №2', '32 шт: ассорти роллов', 1190.00, 'https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=400'),
      (5, 'Coca-Cola 0.5л', 'Холодный газированный напиток', 120.00, 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?w=400'),
      (5, 'Зеленый чай', 'Японский зеленый чай, 0.5л', 100.00, 'https://images.unsplash.com/photo-1627435601361-ec25f5b1d0e5?w=400')
    `);
  }

  console.log('Database initialized');
  return p;
}

module.exports = { getPool, initDatabase };
