const mysql = require('mysql2/promise');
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
        database: url.pathname.slice(1), // Убираем слэш в начале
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
      city VARCHAR(100) NOT NULL DEFAULT '',
      city_order_number INT NOT NULL DEFAULT 1,
      address VARCHAR(500) NOT NULL,
      comment TEXT,
      total_price DECIMAL(10,2) NOT NULL,
      status ENUM('new','accepted','ready','cancelled','fake') DEFAULT 'new',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    )
  `);

  try {
    const [orderColumns] = await p.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = 'orders' AND TABLE_SCHEMA = DATABASE()
    `);
    const orderColumnNames = orderColumns.map(c => c.COLUMN_NAME);
    if (!orderColumnNames.includes('city')) {
      await p.execute("ALTER TABLE orders ADD COLUMN city VARCHAR(100) NOT NULL DEFAULT ''");
    }
    if (!orderColumnNames.includes('city_order_number')) {
      await p.execute('ALTER TABLE orders ADD COLUMN city_order_number INT NOT NULL DEFAULT 1');
    }
    if (!orderColumnNames.includes('payment_method')) {
      await p.execute("ALTER TABLE orders ADD COLUMN payment_method VARCHAR(50) DEFAULT 'cash'");
    }
    if (!orderColumnNames.includes('delivery_type')) {
      await p.execute("ALTER TABLE orders ADD COLUMN delivery_type VARCHAR(50) DEFAULT 'delivery'");
    }
    if (!orderColumnNames.includes('persons')) {
      await p.execute("ALTER TABLE orders ADD COLUMN persons INT DEFAULT 0");
    }

    // Rebuild city-specific order numbers for existing rows, ordered by city and creation time
    await p.execute(`
      UPDATE orders o
      SET o.city_order_number = (
        SELECT COUNT(*)
        FROM orders o2
        WHERE o2.city = o.city
        AND o2.created_at <= o.created_at
      )
    `);
  } catch (e) {
    console.error('Orders table migration error:', e);
  }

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
      (1, 'Гавайская', 'Томатный соус, ананас, ветчина, моцарелла', 570.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Четыре сезона', 'Ветчина, оливки, грибы, артишоки, моцарелла', 620.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Фермерская', 'Бекон, курица, картофель, лук, сметана', 650.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Мексиканская', 'Пепперони, перец халапеньо, кукуруза, кинза', 610.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Охотничья', 'Колбаски, грибной соус, красный лук, моцарелла', 640.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Маринара', 'Томатный соус с чесноком, базилик, моцарелла', 500.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Пицца с курицей BBQ', 'Курица, соус барбекю, красный лук, моцарелла', 630.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Везувий', 'Острая салями, перец чили, моцарелла', 590.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Сырная', 'Моцарелла, пармезан, чеддер, эдам', 600.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Вегетарианская', 'Баклажаны, перец, грибы, томаты, моцарелла', 560.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Дьябло', 'Свинина, острый перец, красный соус, моцарелла', 650.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Пицца с креветками', 'Креветки, чеснок, лимон, моцарелла', 670.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Пицца с ананасом', 'Ананас, ветчина, моцарелла, томатный соус', 580.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Три мяса', 'Пепперони, ветчина, бекон, говядина, моцарелла', 720.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Баварская', 'Колбаски, картофель, лук, горчица, моцарелла', 640.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Цезарь', 'Курица, салат, пармезан, соус Цезарь', 610.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Сицилийская', 'Артишоки, маслины, помидоры, моцарелла', 600.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Трюфельная', 'Грибы, трюфельное масло, рикотта, моцарелла', 720.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Пепперончино', 'Острая пепперони, перец чили, сыр', 630.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (1, 'Римская', 'Прошутто, рукола, пармезан, помидоры', 690.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Филадельфия', 'Лосось, сливочный сыр, авокадо', 420.00, 'https://venus-img-ms-ru.snet.su/ms-ru/products/0001--filadelfiya-s-ogurtsom.jpg?&w=991&h=700&format=auto&mode=fit&q=80'),
      (2, 'Калифорния', 'Краб, авокадо, огурец, икра тобико', 390.00, 'https://avatars.mds.yandex.net/i?id=9e1c442e50a05561a977c1ab2e34d6ee34c30563-8709977-images-thumbs&n=13'),
      (2, 'Нью-Йорк', 'Краб, огурец, сыр крем, икра летучей рыбы', 430.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Сакура', 'Тунец, манго, соус терияки', 440.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Окинава', 'Лосось, огурец, чили майонез', 410.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Токио', 'Севиче из тунца, соус спайси, авокадо', 450.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Самурай', 'Угорь, огурец, японский соус', 470.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Бонито', 'Тунец, кунжут, соус мисо', 430.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Осень', 'Лосось, яблоко, морковь, соус дижон', 420.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Мацури', 'Креветка, авокадо, огурец, икринки', 460.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Самурай Спайси', 'Тунец, острый соус, огурец', 450.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Снежная королева', 'Креветки, сыр, манго', 470.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Блю Дракон', 'Угорь, авокадо, соус унаги', 480.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Туна бэй', 'Тунец, огурец, сливочный сыр', 420.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (2, 'Токио фреш', 'Свежий лосось, авокадо, васаби', 460.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Ролл Дракон', 'Угорь, авокадо, соус унаги', 450.00, 'https://s3.smartofood.ru/ostrovsushi/menu/004e3ce0-5a5d-5546-920a-f866bcb8b430.webp'),
      (3, 'Спайси тунец', 'Тунец, спайси соус, огурец', 410.00, 'https://resizer.avtosushi.ru/resize?quality=90&height=600&width=600&url=https%3A%2F%2Fresizer.avtosushi.ru%2Fcache%2F2%2Fd%2F2%2F2d26a160-12c2-40c2-9d84-6fb50fbb9091.png&sign=rXwnLNgXQTwbUPnz-Xl_3qnsdC190iqEtOGZQGmzbZM'),
      (3, 'Ролл с креветкой', 'Креветка, огурец, соус чили', 390.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Филадельфия ролл', 'Лосось, сыр филадельфия, огурец', 430.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Ролл с угрем', 'Угорь, авокадо, огурец', 470.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Спайси лосось', 'Лосось, острый соус, огурец', 420.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Ролл Европеас', 'Тунец, манго, чипсы из риса', 460.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Дабл крим', 'Сливочный сыр, авокадо, лосось', 450.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Запеченный ролл', 'Запеченный лосось, сыр, соус терияки', 480.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Вулкан', 'Горячий ролл с крабом и острым соусом', 470.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Чиз ролл', 'Сыр, угорь, огурец, икра', 460.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Тигр', 'Креветка, салат айсберг, острый соус', 450.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Норимак', 'Морковь, огурец, авокадо, кунжут', 370.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Тортилья ролл', 'Курица, мексиканские специи, соус', 430.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Фудзияма', 'Грибы, сыр, соус унаги', 440.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (3, 'Мисо ролл', 'Мисо-карри, лосось, огурец', 450.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет №1', '24 шт: Филадельфия, Калифорния, Ролл с креветкой', 890.00, 'https://isakovo.sushi-tunec.ru/img.php?image=model_5444920871752944791.jpg'),
      (4, 'Сет №2', '32 шт: ассорти роллов', 1190.00, 'https://sushi-shef.ru/__/images/menuProduct/69d7ac2cddb87_w900_jpg.webp'),
      (4, 'Сет №3', '40 шт: разнообразие роллов и нигири', 1390.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет №4', '30 шт: острые и классические роллы', 1290.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет семейный', '48 шт: лучший выбор для компании', 1690.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет премиум', '36 шт: лосось, угорь, редкие роллы', 1790.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет острый', '28 шт: спайси роллы и сашими', 1350.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет овощной', '24 шт: вегетарианские роллы', 990.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет суши', '16 шт суши и 16 роллов', 1490.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет для двоих', '16 шт: мягкие и острые роллы', 990.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет лосось', '30 шт: роллы и суши с лососем', 1590.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет делюкс', '40 шт: роллы, суши и сашими', 1890.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет остро-сладкий', '32 шт: манго, острый соус, нори', 1420.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет мини', '18 шт: легкий набор', 840.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет сырный', '24 шт с сырной начинкой', 1190.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (4, 'Сет острый deluxe', '36 шт: острый краб и тунец', 1640.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Coca-Cola 0.5л', 'Холодный газированный напиток', 120.00, 'https://avatars.mds.yandex.net/i?id=c40c13de6675ee475cafe76e4c4cd17bba7efa47-5285886-images-thumbs&n=13'),
      (5, 'Зеленый чай', 'Японский зеленый чай, 0.5л', 100.00, 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTu5sZ95uj9hY5hhg67TISKRQlPrT-FU6XMRw&s'),
      (5, 'Апельсиновый сок', 'Свежевыжатый апельсиновый сок, 0.5л', 150.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Морс клюквенный', 'Освежающий морс из клюквы', 130.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Лимонад', 'Домашний лимонад со свежим лимоном', 140.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Имбирный чай', 'Травяной чай с имбирем', 120.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Кофе латте', 'Горячий кофе с молоком, 0.3л', 180.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Мохито безалкогольный', 'Мята, лайм, газировка', 170.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Грин Ти Фреш', 'Зеленый чай с лимоном', 130.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Гранатовый сок', 'Свежий гранатовый сок 0.4л', 160.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Малиновый морс', 'Малиновый морс со льдом', 140.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Энергетик', 'Газированный энергетический напиток', 170.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Чай матча', 'Матча латте 0.4л', 190.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Молочный коктейль', 'Кокосово-ванильный', 200.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Вода минералка', 'Негазированная 0.5л', 90.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Имбирный лимонад', 'Лимонад с имбирем и мятой', 155.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Черный чай', 'Классический черный чай 0.5л', 100.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png'),
      (5, 'Молоко шоколадное', 'Холодный шоколадный напиток', 180.00, 'https://img-c.udemycdn.com/redactor/raw/2021-06-24_11-40-38-cd7a41ff7cdf0b7a6842176232b5fe1e.png')
    `);
  }

  // Insert default slides if table is empty
  try {
    const [existingSlides] = await p.execute('SELECT COUNT(*) as count FROM slides');
    if (existingSlides[0].count === 0) {
      await p.execute(`
        INSERT INTO slides (image_url, title, description, sort_order, is_active) VALUES
        ('https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200', 'Вкусная еда', 'Наслаждайтесь нашими блюдами', 0, 1),
        ('https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=1200', 'Быстрая доставка', 'Доставим горячим и свежим', 1, 1),
        ('https://images.unsplash.com/photo-1559410545-0bdcd187e0a6?w=1200', 'Качество гарантировано', 'Только свежие ингредиенты', 2, 1)
      `);
      console.log('Default slides inserted');
    }
  } catch (e) {
    console.error('Slides initialization error:', e);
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
