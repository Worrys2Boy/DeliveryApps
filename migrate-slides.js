const mysql = require('mysql2/promise');

async function migrateSlides() {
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

  const pool = mysql.createPool(DB_CONFIG);

  try {
    console.log('Starting slides migration...');

    // Create slides table
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS slides (
        id INT AUTO_INCREMENT PRIMARY KEY,
        image_url VARCHAR(500) NOT NULL,
        title VARCHAR(255) DEFAULT '',
        description TEXT DEFAULT '',
        sort_order INT DEFAULT 0,
        is_active TINYINT DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('✓ Slides table created');

    // Check and add columns if needed
    const [columns] = await pool.execute(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_NAME = 'slides' AND TABLE_SCHEMA = DATABASE()
    `);
    const columnNames = columns.map(c => c.COLUMN_NAME);

    if (!columnNames.includes('title')) {
      await pool.execute("ALTER TABLE slides ADD COLUMN title VARCHAR(255) DEFAULT ''");
      console.log('✓ Added title column');
    }
    if (!columnNames.includes('description')) {
      await pool.execute("ALTER TABLE slides ADD COLUMN description TEXT DEFAULT ''");
      console.log('✓ Added description column');
    }
    if (!columnNames.includes('sort_order')) {
      await pool.execute("ALTER TABLE slides ADD COLUMN sort_order INT DEFAULT 0");
      console.log('✓ Added sort_order column');
    }
    if (!columnNames.includes('is_active')) {
      await pool.execute("ALTER TABLE slides ADD COLUMN is_active TINYINT DEFAULT 1");
      console.log('✓ Added is_active column');
    }

    // Insert default data if table is empty
    const [existingSlides] = await pool.execute('SELECT COUNT(*) as count FROM slides');
    if (existingSlides[0].count === 0) {
      await pool.execute(`
        INSERT INTO slides (image_url, title, description, sort_order, is_active) VALUES
        ('https://images.unsplash.com/photo-1513104890138-7c749659a591?w=1200', 'Вкусная еда', 'Наслаждайтесь нашими блюдами', 0, 1),
        ('https://images.unsplash.com/photo-1579871494447-9811cf80d66c?w=1200', 'Быстрая доставка', 'Доставим горячим и свежим', 1, 1),
        ('https://images.unsplash.com/photo-1559410545-0bdcd187e0a6?w=1200', 'Качество гарантировано', 'Только свежие ингредиенты', 2, 1)
      `);
      console.log('✓ Default slides inserted');
    } else {
      console.log(`✓ Table already has ${existingSlides[0].count} slides`);
    }

    console.log('Slides migration completed successfully!');
  } catch (error) {
    console.error('Migration error:', error);
  } finally {
    await pool.end();
  }
}

migrateSlides();