require('dotenv').config();

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { Pool } = require('pg');

const projectRoot = path.join(__dirname, '..');
const sourcePath = path.join(projectRoot, 'data', 'himsi-learning-hub.sqlite');
const schemaPath = path.join(projectRoot, 'supabase', 'migrations', '20261123000000_initial.sql');
const tables = ['users', 'menus', 'menu_items', 'schedule_items', 'media_items'];

function readSourceDatabase() {
  const db = new DatabaseSync(sourcePath, { readOnly: true });

  try {
    const sourceTables = new Set(
      db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row => row.name)
    );
    const missingTables = tables.filter(table => !sourceTables.has(table));
    if (missingTables.length) {
      throw new Error(`Tabel SQLite tidak ditemukan: ${missingTables.join(', ')}`);
    }

    return Object.fromEntries(
      tables.map(table => [
        table,
        db.prepare(`SELECT * FROM "${table}" ORDER BY id`).all()
      ])
    );
  } finally {
    db.close();
  }
}

function parseLines(value, menuId) {
  const lines = typeof value === 'string' ? JSON.parse(value) : value;
  if (!Array.isArray(lines) || lines.some(line => !Number.isInteger(line))) {
    throw new Error(`Nilai lines pada menu ID ${menuId} bukan array integer yang valid`);
  }
  return lines;
}

async function insertRows(client, table, columns, rows, mapRow = row => columns.map(column => row[column])) {
  for (const row of rows) {
    const values = mapRow(row);
    const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');
    await client.query(
      `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`,
      values
    );
  }
}

async function migrate() {
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`File SQLite tidak ditemukan: ${sourcePath}`);
  }

  const source = readSourceDatabase();
  for (const menu of source.menus) {
    parseLines(menu.lines, menu.id);
  }

  if (process.argv.includes('--dry-run')) {
    for (const table of tables) {
      console.log(`${table}: ${source[table].length} baris siap dimigrasikan`);
    }
    return;
  }
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL belum diatur pada .env');
  }

  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
    ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false }
  });

  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(fs.readFileSync(schemaPath, 'utf8'));

      for (const table of tables) {
        const result = await client.query(`SELECT COUNT(*)::int AS count FROM ${table}`);
        if (result.rows[0].count > 0) {
          throw new Error(
            `Tabel Supabase "${table}" sudah berisi data. Migrasi dibatalkan tanpa menimpa data.`
          );
        }
      }

      await insertRows(
        client,
        'users',
        ['id', 'username', 'password_hash', 'role', 'active'],
        source.users,
        row => [
          row.id,
          row.username,
          row.password_hash,
          row.username === 'admin' ? 'super_admin' : 'editor',
          true
        ]
      );
      await insertRows(
        client,
        'menus',
        ['id', 'number', 'name', 'chinese', 'lines', 'card_layout', 'judgment', 'image'],
        source.menus,
        row => [
          row.id,
          row.number,
          row.name,
          row.chinese,
          parseLines(row.lines, row.id),
          row.card_layout,
          row.judgment,
          row.image
        ]
      );
      await insertRows(
        client,
        'menu_items',
        ['id', 'menu_id', 'title', 'url', 'sort_order'],
        source.menu_items
      );
      await insertRows(
        client,
        'schedule_items',
        ['id', 'menu_id', 'day', 'topic', 'time', 'duration', 'sort_order'],
        source.schedule_items
      );
      await insertRows(
        client,
        'media_items',
        ['id', 'menu_id', 'src', 'caption', 'date', 'sort_order'],
        source.media_items
      );

      for (const table of tables) {
        if (source[table].length === 0) continue;
        await client.query(
          `SELECT setval(pg_get_serial_sequence($1, 'id'), MAX(id), true) FROM ${table}`
        );
      }

      await client.query('COMMIT');
      for (const table of tables) {
        console.log(`${table}: ${source[table].length} baris dipindahkan`);
      }
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

migrate().catch(error => {
  console.error(`Migrasi gagal: ${error.message}`);
  process.exitCode = 1;
});
