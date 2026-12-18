require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const multer = require('multer');
const { createClient } = require('@supabase/supabase-js');

const app = express();
const projectRoot = path.join(__dirname, '..');
const port = Number(process.env.PORT || 3000);
const jwtSecret = process.env.JWT_SECRET?.trim();
if (!jwtSecret || jwtSecret.length < 32) {
  throw new Error('JWT_SECRET harus diatur dengan nilai acak minimal 32 karakter');
}
const connectionString = process.env.DATABASE_URL;
const isVercel = process.env.VERCEL === '1';
const corsAllowedOrigins = new Set(
  (process.env.CORS_ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean)
);
const pool = new Pool({
  connectionString,
  max: isVercel ? 1 : 10,
  idleTimeoutMillis: isVercel ? 5000 : 10000,
  connectionTimeoutMillis: 10000,
  ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: true }
});
const query = (text, params = []) => pool.query(text, params);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype));
  }
});
const supabase = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  : null;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || corsAllowedOrigins.has(origin));
  }
}));
app.use(express.json({ limit: '10mb' }));

async function initializeDatabase() {
  await query(`CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'editor', active BOOLEAN NOT NULL DEFAULT true)`);
  await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT \'editor\'');
  await query('ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true');
  await query(`CREATE TABLE IF NOT EXISTS menus (id SERIAL PRIMARY KEY, number INTEGER UNIQUE NOT NULL, name TEXT NOT NULL, chinese TEXT NOT NULL DEFAULT '', lines INTEGER[] NOT NULL, card_layout TEXT NOT NULL, judgment TEXT NOT NULL DEFAULT '', image TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT '', published BOOLEAN NOT NULL DEFAULT true, is_draft BOOLEAN NOT NULL DEFAULT false)`);
  await query('ALTER TABLE menus ADD COLUMN IF NOT EXISTS icon TEXT NOT NULL DEFAULT \'\'');
  await query('ALTER TABLE menus ADD COLUMN IF NOT EXISTS published BOOLEAN NOT NULL DEFAULT true');
  await query('ALTER TABLE menus ADD COLUMN IF NOT EXISTS is_draft BOOLEAN NOT NULL DEFAULT false');
  await query(`CREATE TABLE IF NOT EXISTS menu_items (id SERIAL PRIMARY KEY, menu_id INTEGER NOT NULL REFERENCES menus(id) ON DELETE CASCADE, title TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`);
  await query(`CREATE TABLE IF NOT EXISTS schedule_items (id SERIAL PRIMARY KEY, menu_id INTEGER NOT NULL REFERENCES menus(id) ON DELETE CASCADE, day TEXT NOT NULL, topic TEXT NOT NULL, time TEXT NOT NULL, duration TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`);
  await query(`CREATE TABLE IF NOT EXISTS media_items (id SERIAL PRIMARY KEY, menu_id INTEGER NOT NULL REFERENCES menus(id) ON DELETE CASCADE, src TEXT NOT NULL, caption TEXT NOT NULL DEFAULT '', date TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0)`);
  await query(`CREATE TABLE IF NOT EXISTS activity_logs (id SERIAL PRIMARY KEY, user_id INTEGER, username TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT NOT NULL DEFAULT '', details JSONB NOT NULL DEFAULT '{}'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
  await query(`CREATE TABLE IF NOT EXISTS admin_trash (id SERIAL PRIMARY KEY, entity TEXT NOT NULL, entity_id TEXT NOT NULL, payload JSONB NOT NULL, deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);

  const count = await query('SELECT COUNT(*)::int AS count FROM menus');
  if (count.rows[0].count === 0) {
    const seedMenus = [
      { number: 1, name: 'Menu Belajar', lines: [0, 0, 1], layout: 'rect', cards: [
        ['Algoritma & Pemrograman', 'https://roadmap.sh'], ['Pengembangan Web', 'https://developer.mozilla.org'],
        ['Basis Data & SQL', 'https://www.w3schools.com/sql/'], ['UI/UX & Desain Sistem', 'https://www.figma.com/resource-library/'],
        ['Analisis Sistem Informasi', 'https://www.coursera.org'], ['Cloud & DevOps Dasar', 'https://www.freecodecamp.org']
      ] },
      { number: 2, name: 'Sumber Pelajaran', lines: [1, 0, 1], layout: 'square', cards: [
        ['Dicoding', 'https://www.dicoding.com'], ['freeCodeCamp', 'https://www.freecodecamp.org'],
        ['MDN Web Docs', 'https://developer.mozilla.org'], ['Coursera', 'https://www.coursera.org'],
        ['W3Schools', 'https://www.w3schools.com'], ['Roadmap.sh', 'https://roadmap.sh'],
        ['Kaggle Learn', 'https://www.kaggle.com/learn'], ['CS50 Harvard', 'https://cs50.harvard.edu']
      ] },
      { number: 3, name: 'Dokumentasi', lines: [1, 0, 0], layout: 'media', media: [
        ['https://placehold.co/900x560/004b82/f4f7fa?text=Dokumentasi+Kegiatan+01', 'Sesi Pertemuan Tatap Muka & Diskusi Algoritma', 'Pertemuan 01'],
        ['https://placehold.co/900x560/003a66/f4f7fa?text=Workshop+Web+Dev+02', 'Praktikum Pengembangan Web & UI Modern', 'Pertemuan 02'],
        ['https://placehold.co/900x560/002b4d/f4f7fa?text=Sharing+Session+HIMSI+03', 'Bedah Studi Kasus & Perancangan Sistem Informasi', 'Pertemuan 03']
      ] },
      { number: 4, name: 'Jadwal', lines: [0, 1, 0], layout: 'schedule', schedule: [
        ['Senin', 'Logika Algoritma & Struktur Data', '13:00 - 15:00 WITA', 'Estimasi: 2 Jam'],
        ['Rabu', 'Pengembangan Web & UI Modern', '15:30 - 17:30 WITA', 'Estimasi: 2 Jam'],
        ['Jumat', 'Perancangan Basis Data & SQL', '09:00 - 11:30 WITA', 'Estimasi: 2 Jam 30 Menit']
      ] }
    ];
    for (const menu of seedMenus) {
      const created = await query(
        'INSERT INTO menus(number,name,chinese,lines,card_layout,judgment,image) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        [menu.number, menu.name, '', menu.lines, menu.layout, '', '']
      );
      const menuId = created.rows[0].id;
      for (let i = 0; i < (menu.cards || []).length; i++) {
        await query('INSERT INTO menu_items(menu_id,title,url,sort_order) VALUES($1,$2,$3,$4)', [menuId, menu.cards[i][0], menu.cards[i][1], i]);
      }
      for (let i = 0; i < (menu.media || []).length; i++) {
        await query('INSERT INTO media_items(menu_id,src,caption,date,sort_order) VALUES($1,$2,$3,$4,$5)', [menuId, menu.media[i][0], menu.media[i][1], menu.media[i][2], i]);
      }
      for (let i = 0; i < (menu.schedule || []).length; i++) {
        await query('INSERT INTO schedule_items(menu_id,day,topic,time,duration,sort_order) VALUES($1,$2,$3,$4,$5,$6)', [menuId, menu.schedule[i][0], menu.schedule[i][1], menu.schedule[i][2], menu.schedule[i][3], i]);
      }
    }
  }
  const userCount = await query('SELECT COUNT(*)::int AS count FROM users');
  if (userCount.rows[0].count === 0) {
    const username = (process.env.ADMIN_USERNAME || 'admin').trim();
    const password = process.env.ADMIN_PASSWORD || '';
    if (!username || password.length < 12) {
      throw new Error('ADMIN_USERNAME harus diisi dan ADMIN_PASSWORD minimal 12 karakter untuk membuat admin pertama');
    }
    await query(
      'INSERT INTO users(username,password_hash,role,active) VALUES($1,$2,$3,$4) ON CONFLICT (username) DO NOTHING',
      [username, await bcrypt.hash(password, 12), 'super_admin', true]
    );
  }
}

let initialization;
function ensureDatabase(req, res, next) {
  if (!connectionString) return res.status(503).json({ error: 'DATABASE_URL belum dikonfigurasi' });
  initialization = initialization || initializeDatabase();
  initialization.then(() => next()).catch(next);
}
app.use('/api', ensureDatabase);

async function writeAudit(req, action, entity, entityId = '', details = {}, client) {
  const execute = client ? client.query.bind(client) : query;
  await execute(
    'INSERT INTO activity_logs(user_id,username,action,entity,entity_id,details) VALUES($1,$2,$3,$4,$5,$6)',
    [req.user?.sub || null, req.user?.username || '', action, entity, String(entityId), details]
  );
}

async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function archiveAndDelete(req, entity, entityId, payload, table, client) {
  const archived = await client.query(
    'INSERT INTO admin_trash(entity,entity_id,payload) VALUES($1,$2,$3) RETURNING id',
    [entity, String(entityId), payload]
  );
  await client.query(`DELETE FROM ${table} WHERE id=$1`, [entityId]);
  await writeAudit(req, 'delete', entity, entityId, { trashId: archived.rows[0].id }, client);
  return archived.rows[0].id;
}

async function getMenu(idOrNumber) {
  const result = await query('SELECT * FROM menus WHERE number=$1 OR id=$2 LIMIT 1', [idOrNumber, idOrNumber]);
  if (!result.rows.length) return null;
  const menu = result.rows[0];
  const cards = await query('SELECT id,title,url,sort_order FROM menu_items WHERE menu_id=$1 ORDER BY sort_order,id', [menu.id]);
  const schedule = await query('SELECT id,day,topic,time,duration,sort_order FROM schedule_items WHERE menu_id=$1 ORDER BY sort_order,id', [menu.id]);
  const mediaItems = await query('SELECT id,src,caption,date,sort_order FROM media_items WHERE menu_id=$1 ORDER BY sort_order,id', [menu.id]);
  return { id: menu.id, number: menu.number, name: menu.name, chinese: menu.chinese, lines: menu.lines, cardLayout: menu.card_layout, cards: cards.rows, schedule: schedule.rows, mediaItems: mediaItems.rows, judgment: menu.judgment, image: menu.image, icon: menu.icon, published: menu.published, isDraft: menu.is_draft };
}

app.get('/api/health', (req, res) => res.json({ status: 'ok', database: 'supabase-postgresql' }));
app.post('/api/auth/login', async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM users WHERE username=$1', [req.body.username]);
    const user = result.rows[0];
    if (!user || user.active === false || !await bcrypt.compare(req.body.password || '', user.password_hash)) return res.status(401).json({ error: 'Username atau password salah atau akun dinonaktifkan' });
    const token = jwt.sign({ sub: user.id, username: user.username, role: user.role }, jwtSecret, { expiresIn: '8h' });
    res.json({ token, user: { id: user.id, username: user.username, role: user.role } });
  } catch (error) { next(error); }
});
async function requireAuth(req, res, next) {
  const token = (req.headers.authorization || '').startsWith('Bearer ') ? req.headers.authorization.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Token diperlukan' });
  let claims;
  try {
    claims = jwt.verify(token, jwtSecret);
  } catch {
    return res.status(401).json({ error: 'Token tidak valid atau kedaluwarsa' });
  }
  const result = await query(
    'SELECT id,username,role,active FROM users WHERE id=$1',
    [claims.sub]
  );
  const user = result.rows[0];
  if (!user || user.active === false) {
    return res.status(401).json({ error: 'Akun tidak aktif atau tidak ditemukan' });
  }
  req.user = { sub: user.id, username: user.username, role: user.role };
  next();
}

function requireSuperAdmin(req, res, next) {
  if (req.user.role !== 'super_admin') return res.status(403).json({ error: 'Akses super admin diperlukan' });
  next();
}

app.get('/api/admin/users', requireAuth, requireSuperAdmin, async (req, res, next) => {
  try {
    const result = await query('SELECT id,username,role,active FROM users ORDER BY id');
    res.json(result.rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/users', requireAuth, requireSuperAdmin, async (req, res, next) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const role = ['super_admin', 'editor'].includes(req.body.role) ? req.body.role : 'editor';
    const active = req.body.active !== false;
    if (!username || !password) return res.status(400).json({ error: 'Username dan password wajib diisi' });
    if (password.length < 6) return res.status(400).json({ error: 'Password minimal 6 karakter' });
    const result = await query(
      'INSERT INTO users(username,password_hash,role,active) VALUES($1,$2,$3,$4) RETURNING id,username,role,active',
      [username, await bcrypt.hash(password, 12), role, active]
    );
    await writeAudit(req, 'create', 'admin', result.rows[0].id, { username, role });
    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Username sudah digunakan' });
    next(error);
  }
});

app.put('/api/admin/users/:id', requireAuth, requireSuperAdmin, async (req, res, next) => {
  try {
    const result = await query('SELECT id,username,role,active FROM users WHERE id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Akun admin tidak ditemukan' });
    const username = req.body.username ? String(req.body.username).trim() : result.rows[0].username;
    const password = req.body.password ? String(req.body.password) : '';
    const role = ['super_admin', 'editor'].includes(req.body.role) ? req.body.role : result.rows[0].role;
    const active = typeof req.body.active === 'boolean' ? req.body.active : result.rows[0].active;
    if (password && password.length < 6) return res.status(400).json({ error: 'Password minimal 6 karakter' });
    if (password) {
      await query(
        'UPDATE users SET username=$1,password_hash=$2,role=$3,active=$4 WHERE id=$5',
        [username, await bcrypt.hash(password, 12), role, active, req.params.id]
      );
    } else {
      await query('UPDATE users SET username=$1,role=$2,active=$3 WHERE id=$4', [username, role, active, req.params.id]);
    }
    await writeAudit(req, password ? 'reset_password' : 'update', 'admin', req.params.id, { username, role, active });
    const updated = await query('SELECT id,username,role,active FROM users WHERE id=$1', [req.params.id]);
    res.json(updated.rows[0]);
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Username sudah digunakan' });
    next(error);
  }
});

app.delete('/api/admin/users/:id', requireAuth, requireSuperAdmin, async (req, res, next) => {
  try {
    const count = await query('SELECT COUNT(*)::int AS count FROM users');
    if (count.rows[0].count <= 1) return res.status(400).json({ error: 'Minimal satu akun admin harus tersedia' });
    if (Number(req.user.sub) === Number(req.params.id)) {
      return res.status(400).json({ error: 'Akun yang sedang login tidak dapat dihapus' });
    }
    const result = await query('DELETE FROM users WHERE id=$1', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Akun admin tidak ditemukan' });
    await writeAudit(req, 'delete', 'admin', req.params.id);
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get('/api/menus', async (req, res, next) => {
  try {
    const result = await query('SELECT number FROM menus WHERE published=true AND is_draft=false ORDER BY number');
    res.json(await Promise.all(result.rows.map(row => getMenu(row.number))));
  } catch (error) { next(error); }
});
app.get('/api/admin/menus', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT number FROM menus ORDER BY number');
    res.json(await Promise.all(result.rows.map(row => getMenu(row.number))));
  } catch (error) { next(error); }
});
app.get('/api/menus/:number', async (req, res, next) => {
  try {
    const menu = await getMenu(req.params.number);
    if (!menu || !menu.published || menu.isDraft) return res.status(404).json({ error: 'Menu tidak ditemukan' });
    res.json(menu);
  } catch (error) { next(error); }
});

app.post('/api/admin/menus', requireAuth, async (req, res, next) => {
  try {
    const { number, name, chinese = '', lines = [], cardLayout = 'rect', judgment = '', image = '', icon = '', published = true, isDraft = false } = req.body;
    if (!number || !name || !Array.isArray(lines) || lines.length === 0) {
      return res.status(400).json({ error: 'number, name, dan lines wajib diisi' });
    }
    const result = await query(
      'INSERT INTO menus(number,name,chinese,lines,card_layout,judgment,image,icon,published,is_draft) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id',
      [number, name, chinese, lines, cardLayout, judgment, image, icon, published, isDraft]
    );
    await writeAudit(req, 'create', 'menu', result.rows[0].id, { number, name, cardLayout });
    res.status(201).json(await getMenu(result.rows[0].id));
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Nomor menu sudah digunakan' });
    next(error);
  }
});

app.put('/api/admin/menus/:id', requireAuth, async (req, res, next) => {
  try {
    const menu = await getMenu(req.params.id);
    if (!menu) return res.status(404).json({ error: 'Menu tidak ditemukan' });
    await query(
      'UPDATE menus SET number=$1,name=$2,chinese=$3,lines=$4,card_layout=$5,judgment=$6,image=$7,icon=$8,published=$9,is_draft=$10 WHERE id=$11',
      [
        req.body.number ?? menu.number,
        req.body.name ?? menu.name,
        req.body.chinese ?? menu.chinese,
        req.body.lines ?? menu.lines,
        req.body.cardLayout ?? menu.cardLayout,
        req.body.judgment ?? menu.judgment,
        req.body.image ?? menu.image,
        req.body.icon ?? menu.icon,
        req.body.published ?? menu.published,
        req.body.isDraft ?? menu.isDraft,
        req.params.id
      ]
    );
    await writeAudit(req, 'update', 'menu', req.params.id, {
      number: req.body.number,
      name: req.body.name,
      published: req.body.published,
      isDraft: req.body.isDraft
    });
    res.json(await getMenu(req.params.id));
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Nomor menu sudah digunakan' });
    next(error);
  }
});

app.delete('/api/admin/menus/:id', requireAuth, async (req, res, next) => {
  try {
    const menu = await getMenu(req.params.id);
    if (!menu) return res.status(404).json({ error: 'Menu tidak ditemukan' });
    const trashId = await withTransaction(client =>
      archiveAndDelete(req, 'menu', req.params.id, menu, 'menus', client)
    );
    res.json({ trashId });
  } catch (error) { next(error); }
});

app.post('/api/admin/menus/:menuId/items', requireAuth, async (req, res, next) => {
  try {
    const { title, url = '', sortOrder = 0 } = req.body;
    if (!title) return res.status(400).json({ error: 'title wajib diisi' });
    if (url && !/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'URL harus diawali http:// atau https://' });
    const menu = await query('SELECT id FROM menus WHERE id=$1', [req.params.menuId]);
    if (!menu.rows.length) return res.status(404).json({ error: 'Menu tidak ditemukan' });
    const result = await query(
      'INSERT INTO menu_items(menu_id,title,url,sort_order) VALUES($1,$2,$3,$4) RETURNING id',
      [req.params.menuId, title, url, sortOrder]
    );
    await writeAudit(req, 'create', 'card', result.rows[0].id, { menuId: req.params.menuId, title, url });
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) { next(error); }
});

app.post('/api/admin/menus/:menuId/schedules', requireAuth, async (req, res, next) => {
  try {
    const { day, topic, time, duration = '', sortOrder = 0 } = req.body;
    if (!day || !topic || !time) return res.status(400).json({ error: 'day, topic, dan time wajib diisi' });
    const menu = await query('SELECT id FROM menus WHERE id=$1', [req.params.menuId]);
    if (!menu.rows.length) return res.status(404).json({ error: 'Menu tidak ditemukan' });
    const result = await query(
      'INSERT INTO schedule_items(menu_id,day,topic,time,duration,sort_order) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',
      [req.params.menuId, day, topic, time, duration, sortOrder]
    );
    await writeAudit(req, 'create', 'schedule', result.rows[0].id, { menuId: req.params.menuId, day, topic });
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) { next(error); }
});

app.post('/api/admin/menus/:menuId/media', requireAuth, async (req, res, next) => {
  try {
    const { src, caption = '', date = '', sortOrder = 0 } = req.body;
    if (!src) return res.status(400).json({ error: 'src wajib diisi' });
    const menu = await query('SELECT id FROM menus WHERE id=$1', [req.params.menuId]);
    if (!menu.rows.length) return res.status(404).json({ error: 'Menu tidak ditemukan' });
    const result = await query(
      'INSERT INTO media_items(menu_id,src,caption,date,sort_order) VALUES($1,$2,$3,$4,$5) RETURNING id',
      [req.params.menuId, src, caption, date, sortOrder]
    );
    await writeAudit(req, 'create', 'media', result.rows[0].id, { menuId: req.params.menuId, caption, date });
    res.status(201).json({ id: result.rows[0].id });
  } catch (error) { next(error); }
});

app.put('/api/admin/items/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM menu_items WHERE id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Item tidak ditemukan' });
    const existing = result.rows[0];
    if (req.body.url && !/^https?:\/\//i.test(req.body.url)) {
      return res.status(400).json({ error: 'URL harus diawali http:// atau https://' });
    }
    const updated = await query('UPDATE menu_items SET title=$1,url=$2,sort_order=$3 WHERE id=$4 RETURNING *', [req.body.title ?? existing.title, req.body.url ?? existing.url, req.body.sortOrder ?? existing.sort_order, req.params.id]);
    await writeAudit(req, 'update', 'card', req.params.id, { title: updated.rows[0].title, url: updated.rows[0].url });
    res.json(updated.rows[0]);
  } catch (error) { next(error); }
});
app.delete('/api/admin/items/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      'SELECT i.*,m.number AS menu_number FROM menu_items i JOIN menus m ON m.id=i.menu_id WHERE i.id=$1',
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Materi tidak ditemukan' });
    const trashId = await withTransaction(client =>
      archiveAndDelete(req, 'card', req.params.id, result.rows[0], 'menu_items', client)
    );
    res.json({ trashId });
  } catch (error) { next(error); }
});
app.put('/api/admin/schedules/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM schedule_items WHERE id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    const existing = result.rows[0];
    const updated = await query('UPDATE schedule_items SET day=$1,topic=$2,time=$3,duration=$4,sort_order=$5 WHERE id=$6 RETURNING *', [req.body.day ?? existing.day, req.body.topic ?? existing.topic, req.body.time ?? existing.time, req.body.duration ?? existing.duration, req.body.sortOrder ?? existing.sort_order, req.params.id]);
    await writeAudit(req, 'update', 'schedule', req.params.id, { day: updated.rows[0].day, topic: updated.rows[0].topic });
    res.json(updated.rows[0]);
  } catch (error) { next(error); }
});
app.delete('/api/admin/schedules/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      'SELECT s.*,m.number AS menu_number FROM schedule_items s JOIN menus m ON m.id=s.menu_id WHERE s.id=$1',
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Jadwal tidak ditemukan' });
    const trashId = await withTransaction(client =>
      archiveAndDelete(req, 'schedule', req.params.id, result.rows[0], 'schedule_items', client)
    );
    res.json({ trashId });
  } catch (error) { next(error); }
});
app.put('/api/admin/media/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM media_items WHERE id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Media tidak ditemukan' });
    const existing = result.rows[0];
    const updated = await query('UPDATE media_items SET src=$1,caption=$2,date=$3,sort_order=$4 WHERE id=$5 RETURNING *', [req.body.src ?? existing.src, req.body.caption ?? existing.caption, req.body.date ?? existing.date, req.body.sortOrder ?? existing.sort_order, req.params.id]);
    await writeAudit(req, 'update', 'media', req.params.id, { caption: updated.rows[0].caption, date: updated.rows[0].date });
    res.json(updated.rows[0]);
  } catch (error) { next(error); }
});
app.delete('/api/admin/media/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      'SELECT i.*,m.number AS menu_number FROM media_items i JOIN menus m ON m.id=i.menu_id WHERE i.id=$1',
      [req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: 'Dokumentasi tidak ditemukan' });
    const trashId = await withTransaction(client =>
      archiveAndDelete(req, 'media', req.params.id, result.rows[0], 'media_items', client)
    );
    res.json({ trashId });
  } catch (error) { next(error); }
});

app.get('/api/admin/trash', requireAuth, async (req, res, next) => {
  try {
    const result = await query(
      'SELECT id,entity,entity_id,payload,deleted_at FROM admin_trash ORDER BY deleted_at DESC LIMIT 200'
    );
    res.json(result.rows);
  } catch (error) { next(error); }
});

app.post('/api/admin/trash/:id/restore', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT * FROM admin_trash WHERE id=$1', [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: 'Data sampah tidak ditemukan' });
    const entry = result.rows[0];
    const payload = entry.payload;
    if (!['menu', 'card', 'schedule', 'media'].includes(entry.entity)) {
      return res.status(400).json({ error: 'Jenis data sampah tidak dikenal' });
    }

    if (entry.entity === 'menu') {
      const existing = await query('SELECT id FROM menus WHERE number=$1', [payload.number]);
      if (existing.rows.length) {
        return res.status(409).json({ error: `Urutan menu ${payload.number} sudah digunakan. Ubah nomor menu yang ada sebelum memulihkan.` });
      }
    } else {
      const menuNumber = payload.menu_number;
      const menu = await query('SELECT id FROM menus WHERE number=$1', [menuNumber]);
      if (!menu.rows.length) {
        return res.status(409).json({ error: `Pulihkan menu nomor ${menuNumber} terlebih dahulu.` });
      }
    }

    await withTransaction(async client => {
      if (entry.entity === 'menu') {
        const inserted = await client.query(
          `INSERT INTO menus(number,name,chinese,lines,card_layout,judgment,image,icon,published,is_draft)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
          [payload.number, payload.name, payload.chinese || '', payload.lines || [], payload.cardLayout || 'rect',
            payload.judgment || '', payload.image || '', payload.icon || '', payload.published !== false, payload.isDraft === true]
        );
        const menuId = inserted.rows[0].id;
        for (const card of payload.cards || []) {
          await client.query(
            'INSERT INTO menu_items(menu_id,title,url,sort_order) VALUES($1,$2,$3,$4)',
            [menuId, card.title, card.url || '', card.sort_order || 0]
          );
        }
        for (const schedule of payload.schedule || []) {
          await client.query(
            'INSERT INTO schedule_items(menu_id,day,topic,time,duration,sort_order) VALUES($1,$2,$3,$4,$5,$6)',
            [menuId, schedule.day, schedule.topic, schedule.time, schedule.duration || '', schedule.sort_order || 0]
          );
        }
        for (const media of payload.mediaItems || []) {
          await client.query(
            'INSERT INTO media_items(menu_id,src,caption,date,sort_order) VALUES($1,$2,$3,$4,$5)',
            [menuId, media.src, media.caption || '', media.date || '', media.sort_order || 0]
          );
        }
      } else {
        const menu = await client.query('SELECT id FROM menus WHERE number=$1', [payload.menu_number]);
        const menuId = menu.rows[0].id;
        if (entry.entity === 'card') {
          await client.query(
            'INSERT INTO menu_items(menu_id,title,url,sort_order) VALUES($1,$2,$3,$4)',
            [menuId, payload.title, payload.url || '', payload.sort_order || 0]
          );
        } else if (entry.entity === 'schedule') {
          await client.query(
            'INSERT INTO schedule_items(menu_id,day,topic,time,duration,sort_order) VALUES($1,$2,$3,$4,$5,$6)',
            [menuId, payload.day, payload.topic, payload.time, payload.duration || '', payload.sort_order || 0]
          );
        } else if (entry.entity === 'media') {
          await client.query(
            'INSERT INTO media_items(menu_id,src,caption,date,sort_order) VALUES($1,$2,$3,$4,$5)',
            [menuId, payload.src, payload.caption || '', payload.date || '', payload.sort_order || 0]
          );
        }
      }
      await client.query('DELETE FROM admin_trash WHERE id=$1', [entry.id]);
      await writeAudit(req, 'restore', entry.entity, entry.entity_id, { trashId: entry.id }, client);
    });
    res.json({ success: true });
  } catch (error) { next(error); }
});

app.delete('/api/admin/trash/:id', requireAuth, async (req, res, next) => {
  try {
    const result = await query('DELETE FROM admin_trash WHERE id=$1', [req.params.id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Data sampah tidak ditemukan' });
    await writeAudit(req, 'permanent_delete', 'trash', req.params.id);
    res.status(204).end();
  } catch (error) { next(error); }
});

async function reorderTable(table, ids) {
  const allowed = { menu_items: 'menu_items', schedule_items: 'schedule_items', media_items: 'media_items' };
  if (!allowed[table]) throw new Error('Tabel urutan tidak valid');
  for (let i = 0; i < ids.length; i++) {
    await query(`UPDATE ${table} SET sort_order=$1 WHERE id=$2`, [i, ids[i]]);
  }
}

app.put('/api/admin/reorder/:entity', requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body.ids)) return res.status(400).json({ error: 'ids harus berupa array' });
    await reorderTable(req.body.entity || req.params.entity, req.body.ids);
    await writeAudit(req, 'reorder', req.params.entity, '', { ids: req.body.ids });
    res.json({ success: true });
  } catch (error) { next(error); }
});

app.post('/api/admin/bulk-import', requireAuth, async (req, res, next) => {
  try {
    const rows = req.body.rows;
    if (!Array.isArray(rows) || !rows.length) return res.status(400).json({ error: 'Tidak ada baris valid untuk diimpor.' });
    if (rows.length > 5000) return res.status(413).json({ error: 'Maksimal 5.000 baris dapat diimpor sekaligus.' });
    const allowedTypes = new Set(['materi', 'jadwal', 'dokumentasi']);
    for (const [index, row] of rows.entries()) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        return res.status(400).json({ error: `Baris ${index + 1}: format data tidak valid.` });
      }
      if (!Number.isInteger(Number(row.menuNumber)) || Number(row.menuNumber) < 1 || !allowedTypes.has(row.type)) {
        return res.status(400).json({ error: `Baris ${index + 1}: nomor menu atau jenis data tidak valid.` });
      }
      if (row.type === 'materi' && (!String(row.title || '').trim() || (row.url && !/^https?:\/\//i.test(row.url)))) {
        return res.status(400).json({ error: `Baris ${index + 1}: materi memerlukan nama dan tautan http(s) yang valid.` });
      }
      if (row.type === 'jadwal' && (!row.day || !row.topic || !row.time)) {
        return res.status(400).json({ error: `Baris ${index + 1}: jadwal memerlukan hari, topik, dan waktu.` });
      }
      if (row.type === 'dokumentasi' && !row.src) {
        return res.status(400).json({ error: `Baris ${index + 1}: dokumentasi memerlukan tautan foto.` });
      }
    }

    const counts = await withTransaction(async client => {
      const resultCounts = { materi: { added: 0, updated: 0 }, jadwal: { added: 0, updated: 0 }, dokumentasi: { added: 0, updated: 0 } };
      for (const [index, row] of rows.entries()) {
        const menu = await client.query('SELECT id,card_layout FROM menus WHERE number=$1', [row.menuNumber]);
        if (!menu.rows.length) {
          const error = new Error(`Baris ${index + 1}: menu nomor ${row.menuNumber} tidak ditemukan.`);
          error.status = 400;
          throw error;
        }
        const layout = menu.rows[0].card_layout;
        const compatible = row.type === 'materi' ? ['rect', 'square'].includes(layout)
          : row.type === 'jadwal' ? layout === 'schedule'
          : layout === 'media';
        if (!compatible) {
          const error = new Error(`Baris ${index + 1}: jenis data tidak sesuai dengan menu nomor ${row.menuNumber}.`);
          error.status = 400;
          throw error;
        }
        const entity = row.type === 'materi' ? 'card' : row.type === 'jadwal' ? 'schedule' : 'media';
        const item = row.type === 'materi'
          ? { title: String(row.title).trim(), url: String(row.url || '').trim(), sort_order: index }
          : row.type === 'jadwal'
            ? { day: String(row.day).trim(), topic: String(row.topic).trim(), time: String(row.time).trim(), duration: String(row.duration || '').trim(), sort_order: index }
            : { src: String(row.src).trim(), caption: String(row.caption || '').trim(), date: String(row.date || '').trim(), sort_order: index };
        const result = await mergeBackupChild(client, entity, menu.rows[0].id, item);
        resultCounts[row.type][result]++;
      }
      await writeAudit(req, 'import', 'spreadsheet', '', resultCounts, client);
      return resultCounts;
    });
    res.json({ success: true, counts });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.post('/api/admin/media/upload', requireAuth, upload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'File foto wajib dipilih (JPEG, PNG, atau WebP)' });
    if (!supabase) return res.status(503).json({ error: 'Supabase Storage belum dikonfigurasi' });
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'documentation';
    const extension = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const fileName = `documentation/${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
    const uploaded = await supabase.storage.from(bucket).upload(fileName, req.file.buffer, {
      contentType: req.file.mimetype,
      upsert: false
    });
    if (uploaded.error) throw uploaded.error;
    const publicUrl = supabase.storage.from(bucket).getPublicUrl(fileName).data.publicUrl;
    await writeAudit(req, 'upload', 'media', fileName);
    res.status(201).json({ src: publicUrl, path: fileName });
  } catch (error) { next(error); }
});

app.delete('/api/admin/media/upload', requireAuth, async (req, res, next) => {
  try {
    if (!supabase || !req.body.path) return res.status(400).json({ error: 'Path file wajib diisi' });
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || 'documentation';
    const removed = await supabase.storage.from(bucket).remove([req.body.path]);
    if (removed.error) throw removed.error;
    await writeAudit(req, 'delete_file', 'media', req.body.path);
    res.status(204).end();
  } catch (error) { next(error); }
});

app.get('/api/admin/activity', requireAuth, async (req, res, next) => {
  try {
    const result = await query('SELECT id,user_id,username,action,entity,entity_id,details,created_at FROM activity_logs ORDER BY created_at DESC LIMIT 200');
    res.json(result.rows);
  } catch (error) { next(error); }
});

app.get('/api/admin/export', requireAuth, async (req, res, next) => {
  try {
    const menus = await query('SELECT id,number,name,chinese,lines,card_layout,judgment,image,icon,published,is_draft FROM menus ORDER BY number');
    const cards = await query('SELECT i.menu_id,m.number AS menu_number,i.title,i.url,i.sort_order FROM menu_items i JOIN menus m ON m.id=i.menu_id ORDER BY m.number,i.sort_order');
    const schedules = await query('SELECT i.menu_id,m.number AS menu_number,i.day,i.topic,i.time,i.duration,i.sort_order FROM schedule_items i JOIN menus m ON m.id=i.menu_id ORDER BY m.number,i.sort_order');
    const media = await query('SELECT i.menu_id,m.number AS menu_number,i.src,i.caption,i.date,i.sort_order FROM media_items i JOIN menus m ON m.id=i.menu_id ORDER BY m.number,i.sort_order');
    res.setHeader('Content-Disposition', 'attachment; filename="himsi-learning-hub-backup.json"');
    res.json({ exportedAt: new Date().toISOString(), menus: menus.rows, cards: cards.rows, schedules: schedules.rows, media: media.rows });
  } catch (error) { next(error); }
});

async function findBackupMenu(client, item, legacyIds) {
  let number = item.menu_number;
  if (number === undefined || number === null) number = legacyIds.get(String(item.menu_id));
  let result;
  if (number !== undefined && number !== null) {
    result = await client.query('SELECT id,number FROM menus WHERE number=$1', [number]);
  } else if (item.menu_id !== undefined && item.menu_id !== null) {
    result = await client.query('SELECT id,number FROM menus WHERE id=$1', [item.menu_id]);
  } else {
    const error = new Error('Ada data tanpa referensi menu.');
    error.status = 400;
    throw error;
  }
  if (!result.rows.length) {
    const error = new Error(`Menu nomor ${number ?? item.menu_id} tidak ditemukan.`);
    error.status = 400;
    throw error;
  }
  return result.rows[0];
}

async function mergeBackupChild(client, entity, menuId, item) {
  if (entity === 'card') {
    const existing = await client.query(
      'SELECT id,sort_order FROM menu_items WHERE menu_id=$1 AND lower(title)=lower($2) ORDER BY id LIMIT 1',
      [menuId, item.title]
    );
    if (existing.rows.length) {
      await client.query('UPDATE menu_items SET url=$1,sort_order=$2 WHERE id=$3', [item.url || '', item.sort_order ?? existing.rows[0].sort_order, existing.rows[0].id]);
      return 'updated';
    }
    const nextOrder = item.sort_order ?? (await client.query('SELECT COALESCE(MAX(sort_order),-1)+1 AS next_order FROM menu_items WHERE menu_id=$1', [menuId])).rows[0].next_order;
    await client.query('INSERT INTO menu_items(menu_id,title,url,sort_order) VALUES($1,$2,$3,$4)', [menuId, item.title, item.url || '', nextOrder]);
    return 'added';
  }
  if (entity === 'schedule') {
    const existing = await client.query(
      'SELECT id,sort_order FROM schedule_items WHERE menu_id=$1 AND lower(day)=lower($2) AND lower(topic)=lower($3) ORDER BY id LIMIT 1',
      [menuId, item.day, item.topic]
    );
    if (existing.rows.length) {
      await client.query('UPDATE schedule_items SET time=$1,duration=$2,sort_order=$3 WHERE id=$4', [item.time, item.duration || '', item.sort_order ?? existing.rows[0].sort_order, existing.rows[0].id]);
      return 'updated';
    }
    const nextOrder = item.sort_order ?? (await client.query('SELECT COALESCE(MAX(sort_order),-1)+1 AS next_order FROM schedule_items WHERE menu_id=$1', [menuId])).rows[0].next_order;
    await client.query('INSERT INTO schedule_items(menu_id,day,topic,time,duration,sort_order) VALUES($1,$2,$3,$4,$5,$6)', [menuId, item.day, item.topic, item.time, item.duration || '', nextOrder]);
    return 'added';
  }
  const existing = await client.query(
    'SELECT id,sort_order FROM media_items WHERE menu_id=$1 AND src=$2 AND caption=$3 AND date=$4 ORDER BY id LIMIT 1',
    [menuId, item.src, item.caption || '', item.date || '']
  );
  if (existing.rows.length) {
    await client.query('UPDATE media_items SET sort_order=$1 WHERE id=$2', [item.sort_order ?? existing.rows[0].sort_order, existing.rows[0].id]);
    return 'updated';
  }
  const nextOrder = item.sort_order ?? (await client.query('SELECT COALESCE(MAX(sort_order),-1)+1 AS next_order FROM media_items WHERE menu_id=$1', [menuId])).rows[0].next_order;
  await client.query('INSERT INTO media_items(menu_id,src,caption,date,sort_order) VALUES($1,$2,$3,$4,$5)', [menuId, item.src, item.caption || '', item.date || '', nextOrder]);
  return 'added';
}

app.post('/api/admin/import', requireAuth, async (req, res, next) => {
  try {
    if (!Array.isArray(req.body.menus)) return res.status(400).json({ error: 'Format import tidak valid: menus wajib ada' });
    const data = req.body;
    const childLists = { cards: data.cards || [], schedules: data.schedules || [], media: data.media || [] };
    if (Object.values(childLists).some(items => !Array.isArray(items))) {
      return res.status(400).json({ error: 'Format backup tidak valid: daftar konten harus berupa array.' });
    }
    if (Object.values(childLists).some(items => items.some(item => !item || typeof item !== 'object' || Array.isArray(item)))) {
      return res.status(400).json({ error: 'Format backup tidak valid: setiap konten harus berupa objek.' });
    }
    if (data.menus.length > 500 || Object.values(childLists).some(items => items.length > 10000)) {
      return res.status(413).json({ error: 'Backup terlalu besar untuk diproses sekaligus.' });
    }
    const layouts = new Set(['rect', 'square', 'schedule', 'media']);
    const menuNumbers = new Set();
    const legacyIds = new Map();
    for (const menu of data.menus) {
      if (!menu || typeof menu !== 'object' || Array.isArray(menu)) {
        return res.status(400).json({ error: 'Format backup tidak valid: setiap menu harus berupa objek.' });
      }
      if (!Number.isInteger(Number(menu.number)) || Number(menu.number) < 1 || !String(menu.name || '').trim()) {
        return res.status(400).json({ error: 'Setiap menu harus memiliki nomor urut dan nama.' });
      }
      if (!layouts.has(menu.card_layout)) return res.status(400).json({ error: `Jenis konten menu nomor ${menu.number} tidak valid.` });
      if (!Array.isArray(menu.lines) || !menu.lines.length || menu.lines.some(line => line !== 0 && line !== 1)) {
        return res.status(400).json({ error: `Pola simbol menu nomor ${menu.number} tidak valid.` });
      }
      if (menuNumbers.has(Number(menu.number))) return res.status(400).json({ error: `Nomor menu ${menu.number} muncul lebih dari sekali.` });
      menuNumbers.add(Number(menu.number));
      if (menu.id !== undefined && menu.id !== null) legacyIds.set(String(menu.id), Number(menu.number));
    }
    for (const card of childLists.cards) {
      if (!String(card.title || '').trim()) return res.status(400).json({ error: 'Setiap materi harus memiliki judul.' });
      if (card.url && !/^https?:\/\//i.test(card.url)) return res.status(400).json({ error: `Tautan materi "${card.title}" harus diawali http:// atau https://.` });
    }
    for (const schedule of childLists.schedules) {
      if (!schedule.day || !schedule.topic || !schedule.time) return res.status(400).json({ error: 'Setiap jadwal harus memiliki hari, topik, dan waktu.' });
    }
    for (const item of childLists.media) {
      if (!item.src) return res.status(400).json({ error: 'Setiap dokumentasi harus memiliki tautan foto.' });
    }

    const counts = await withTransaction(async client => {
      const importedMenuIds = new Map();
      const resultCounts = {
        menus: { added: 0, updated: 0 },
        cards: { added: 0, updated: 0 },
        schedules: { added: 0, updated: 0 },
        media: { added: 0, updated: 0 }
      };
      for (const menu of data.menus) {
        const existing = await client.query('SELECT id FROM menus WHERE number=$1', [menu.number]);
        const result = await client.query(
          `INSERT INTO menus(number,name,chinese,lines,card_layout,judgment,image,icon,published,is_draft)
           VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT(number) DO UPDATE SET name=EXCLUDED.name,chinese=EXCLUDED.chinese,lines=EXCLUDED.lines,
           card_layout=EXCLUDED.card_layout,judgment=EXCLUDED.judgment,image=EXCLUDED.image,icon=EXCLUDED.icon,
           published=EXCLUDED.published,is_draft=EXCLUDED.is_draft RETURNING id`,
          [menu.number, menu.name.trim(), menu.chinese || '', menu.lines, menu.card_layout, menu.judgment || '',
            menu.image || '', menu.icon || '', menu.published !== false, menu.is_draft === true]
        );
        if (menu.id !== undefined && menu.id !== null) importedMenuIds.set(String(menu.id), menu.number);
        resultCounts.menus[existing.rows.length ? 'updated' : 'added']++;
      }
      for (const [key, entity] of [['cards', 'card'], ['schedules', 'schedule'], ['media', 'media']]) {
        for (const item of childLists[key]) {
          const menu = await findBackupMenu(client, item, importedMenuIds.size ? importedMenuIds : legacyIds);
          const result = await mergeBackupChild(client, entity, menu.id, item);
          resultCounts[key][result]++;
        }
      }
      await writeAudit(req, 'import', 'backup', '', resultCounts, client);
      return resultCounts;
    });
    res.json({ success: true, counts });
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.get('/api/search', requireAuth, async (req, res, next) => {
  try {
    const search = String(req.query.q || '').trim();
    if (!search) return res.json({ menus: [], cards: [], schedules: [], media: [] });
    const term = `%${search}%`;
    const menus = await query("SELECT id,number,name,icon FROM menus WHERE published=true AND is_draft=false AND (name ILIKE $1 OR chinese ILIKE $1) ORDER BY number", [term]);
    const cards = await query('SELECT id,menu_id,title,url FROM menu_items WHERE title ILIKE $1 OR url ILIKE $1 ORDER BY sort_order,id', [term]);
    const schedules = await query('SELECT id,menu_id,day,topic,time,duration FROM schedule_items WHERE day ILIKE $1 OR topic ILIKE $1 OR time ILIKE $1 OR duration ILIKE $1 ORDER BY sort_order,id', [term]);
    const media = await query('SELECT id,menu_id,src,caption,date FROM media_items WHERE src ILIKE $1 OR caption ILIKE $1 OR date ILIKE $1 ORDER BY sort_order,id', [term]);
    res.json({ menus: menus.rows, cards: cards.rows, schedules: schedules.rows, media: media.rows });
  } catch (error) { next(error); }
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, '..', 'pages', 'index.html')));
app.use('/admin', express.static(path.join(__dirname, '..', 'pages', 'admin')));
app.use(express.static(projectRoot));
app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({ error: 'Terjadi kesalahan pada server' });
});

if (process.env.VERCEL !== '1') app.listen(port, () => console.log(`HIMSI Learning Hub berjalan di http://localhost:${port}`));
module.exports = app;
