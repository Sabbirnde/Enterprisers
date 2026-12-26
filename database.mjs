import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { encodePhoto } from './images.mjs';
import seedDirectory from './js/data.js';
import listingDuplicates from './js/duplicates.js';

export class InputError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const fields = {
  categories: ['name','published'],
  products: ['name','categoryId','description','aliases','featured','published'],
  markets: ['name','city','address','description','tags','aliases','published'],
  shops: ['name','marketId','address','phone','verified','mapUrl','note','published']
};
const settingsFields = {
  siteName:40, headline:110, accent:110, description:600, summary:200,
  helpline:30, email:150, hours:100, address:240, supportNumber:30
};
const imageOwner = {shops:'shopId', products:'productId'};
const relation = {markets:'market_products',shops:'shop_products'};

function transaction(db,callback) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function openDatabase(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL');
  transaction(db,() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, contact TEXT NOT NULL UNIQUE,
        salt BLOB NOT NULL, password_hash BLOB NOT NULL
      );
      CREATE TABLE IF NOT EXISTS submissions (
        id INTEGER PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL,
        subject INTEGER NOT NULL, detail TEXT, message TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);
    if (db.prepare('PRAGMA user_version').get().user_version >= 1) {
      if (!db.prepare('PRAGMA table_info(shops)').all().some(c=>c.name==='guide')) db.exec('ALTER TABLE shops ADD COLUMN guide TEXT');
      return;
    }
    db.exec(`
      ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member'));
      ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE submissions ADD COLUMN status TEXT NOT NULL DEFAULT 'new';
      ALTER TABLE submissions ADD COLUMN notes TEXT NOT NULL DEFAULT '';
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL COLLATE NOCASE, published INTEGER NOT NULL
      );
      CREATE TABLE products (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE NOT NULL COLLATE NOCASE,
        categoryId INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
        description TEXT NOT NULL, aliases TEXT NOT NULL, featured INTEGER NOT NULL, published INTEGER NOT NULL
      );
      CREATE TABLE markets (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL COLLATE NOCASE, city TEXT NOT NULL COLLATE NOCASE,
        address TEXT NOT NULL, description TEXT NOT NULL, tags TEXT NOT NULL, aliases TEXT NOT NULL,
        published INTEGER NOT NULL, UNIQUE(name,city)
      );
      CREATE TABLE shops (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
        marketId INTEGER NOT NULL REFERENCES markets(id) ON DELETE RESTRICT,
        address TEXT NOT NULL, phone TEXT NOT NULL, verified TEXT NOT NULL,
        mapUrl TEXT NOT NULL, note TEXT NOT NULL, published INTEGER NOT NULL, guide TEXT
      );
      CREATE TABLE market_products (
        ownerId INTEGER REFERENCES markets(id) ON DELETE CASCADE,
        productId INTEGER REFERENCES products(id) ON DELETE CASCADE, PRIMARY KEY(ownerId,productId)
      );
      CREATE TABLE shop_products (
        ownerId INTEGER REFERENCES shops(id) ON DELETE CASCADE,
        productId INTEGER REFERENCES products(id) ON DELETE RESTRICT, PRIMARY KEY(ownerId,productId)
      );
      CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
      PRAGMA user_version=1;
    `);
    const data = seedDirectory();
    for (const table of Object.keys(fields)) {
      for (const row of data[table]) writeRow(db,table,row,null,row.id);
    }
    db.prepare('INSERT INTO settings VALUES (1,?)').run(JSON.stringify(data.settings));
  });
  db.exec(`CREATE TABLE IF NOT EXISTS distinct_shops (
    leftId INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    rightId INTEGER NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    PRIMARY KEY(leftId,rightId), CHECK(leftId < rightId)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS favourites (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    productId INTEGER REFERENCES products(id) ON DELETE CASCADE,
    shopId INTEGER REFERENCES shops(id) ON DELETE CASCADE,
    CHECK((productId IS NULL) <> (shopId IS NULL)),
    UNIQUE(userId,productId), UNIQUE(userId,shopId)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS listing_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shopId INTEGER UNIQUE REFERENCES shops(id) ON DELETE CASCADE,
    productId INTEGER UNIQUE REFERENCES products(id) ON DELETE CASCADE,
    full BLOB NOT NULL, thumb BLOB NOT NULL,
    CHECK((shopId IS NULL) <> (productId IS NULL))
  )`);
  // A new listing belongs to its creator. Claims on existing shops require a separate ownership check.
  db.exec(`CREATE TABLE IF NOT EXISTS suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    shopId INTEGER UNIQUE REFERENCES shops(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK(status IN ('new','approved','rejected')),
    draft TEXT, feedback TEXT NOT NULL DEFAULT '',
    photoMode TEXT NOT NULL DEFAULT 'keep' CHECK(photoMode IN ('keep','replace','remove')),
    full BLOB, thumb BLOB,
    revision TEXT NOT NULL DEFAULT (lower(hex(randomblob(12)))),
    updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS password_resets (
    userId INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    token_hash BLOB NOT NULL,
    expires INTEGER NOT NULL,
    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS sessions (
    token_hash BLOB PRIMARY KEY,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires INTEGER NOT NULL,
    created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS sessions_user ON sessions(userId)`);
  db.exec(`CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL,
    until INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS rate_limits_until ON rate_limits(until)`);
  transaction(db,() => {
    for (const table of ['markets','shops']) {
      const existing = db.prepare(`PRAGMA table_info(${table})`).all();
      for (const name of ['latitude','longitude']) {
        if (!existing.some(column=>column.name===name))
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${name} REAL`);
      }
    }
  });
  return db;
}

// Table and column names only come from the internal field lists above.
function writeRow(db,table,row,id,seedId = null) {
  const names = 'latitude' in row && seedId===null ? [...fields[table],'latitude','longitude'] : fields[table];
  const values = names.map(key => typeof row[key] === 'boolean' ? Number(row[key]) : row[key]);
  if (id === null) {
    const sql = `INSERT INTO ${table} (id,${names.join(',')}) VALUES (?,${names.map(() => '?').join(',')})`;
    id = db.prepare(sql).run(seedId,...values).lastInsertRowid;
    if (table === 'shops' && row.guide) db.prepare('UPDATE shops SET guide=? WHERE id=?').run(JSON.stringify(row.guide),id);
  } else {
    const sql = `UPDATE ${table} SET ${names.map(name => name + '=?').join(',')} WHERE id=?`;
    db.prepare(sql).run(...values,id);
  }
  if (relation[table]) {
    db.prepare(`DELETE FROM ${relation[table]} WHERE ownerId=?`).run(id);
    const insert = db.prepare(`INSERT INTO ${relation[table]} VALUES (?,?)`);
    for (const product of row.productIds) insert.run(id,product);
  }
  return id;
}

export function directory(db,admin = false) {
  const data = {settings:JSON.parse(db.prepare('SELECT value FROM settings').get().value)};
  for (const table of Object.keys(fields)) {
    const links = new Map();
    if (relation[table]) {
      for (const {ownerId,productId} of db.prepare(`SELECT * FROM ${relation[table]}`).all()) {
        if (!links.has(ownerId)) links.set(ownerId,[]);
        links.get(ownerId).push(productId);
      }
    }
    const owner = imageOwner[table];
    const query = owner
      ? `SELECT r.*, i.id AS imageId FROM ${table} r LEFT JOIN listing_images i ON i.${owner}=r.id ORDER BY r.id`
      : `SELECT * FROM ${table} ORDER BY id`;
    data[table] = db.prepare(query).all().map(row => {
      row.published = Boolean(row.published);
      if (row.guide) row.guide = JSON.parse(row.guide);
      if ('featured' in row) row.featured = Boolean(row.featured);
      if (relation[table]) row.productIds = links.get(row.id) || [];
      return row;
    });
  }
  if (admin) return data;
  const active = rows => new Set(rows.map(row => row.id));
  data.categories = data.categories.filter(row => row.published);
  const categories = active(data.categories);
  data.products = data.products.filter(p => p.published && categories.has(p.categoryId));
  const products = active(data.products);
  data.markets = data.markets.filter(m => m.published);
  const markets = active(data.markets);
  data.shops = data.shops.filter(s => s.published && markets.has(s.marketId));
  for (const row of [...data.shops,...data.markets]) {
    row.productIds = row.productIds.filter(id => products.has(id));
  }
  data.shops = data.shops.filter(s => s.productIds.length);
  return data;
}

// Public images follow the same visibility rules as the directory, including
// shops whose last visible product or parent market has been unpublished.
export function listingImage(db,id,thumb,admin) {
  if (!Number.isSafeInteger(id) || id<=0) return;
  return db.prepare(`
    WITH visible_products AS (
      SELECT p.id FROM products p JOIN categories c ON p.categoryId=c.id
      WHERE p.published AND c.published
    )
    SELECT i.${thumb ? 'thumb' : 'full'} AS bytes FROM listing_images i
    WHERE i.id=? AND (? OR i.productId IN visible_products OR EXISTS (
      SELECT 1 FROM shops s JOIN markets m ON s.marketId=m.id
      JOIN shop_products sp ON sp.ownerId=s.id
      WHERE s.id=i.shopId AND s.published AND m.published AND sp.productId IN visible_products
    ))`).get(id,Number(admin))?.bytes;
}

function writePhoto(db,owner,id,photo) {
  const image = photo===null ? null : encodePhoto(photo);
  if (photo!==null && !image) throw new InputError('ছবিটি সঠিক নয়। অন্য ছবি বেছে নিন।');
  storeImage(db,owner,id,image);
}

function storeImage(db,owner,id,image) {
  // Replacing the row gives the new photo its own URL.
  db.prepare(`DELETE FROM listing_images WHERE ${owner}=?`).run(id);
  if (image) db.prepare(`INSERT INTO listing_images (${owner},full,thumb) VALUES (?,?,?)`)
    .run(id,image.full,image.thumb);
}

// Routes are stable even if a shop and a product have the same numeric ID.
// Hidden items remain saved, but are only returned while publicly available.
export function favourites(db,userId,update = null) {
  const read = () => db.prepare(`SELECT productId,shopId FROM favourites
    WHERE userId=? ORDER BY seq DESC`).all(userId).map(row =>
      row.productId == null ? 'shop/'+row.shopId : 'product/'+row.productId);
  if (!update && !db.prepare('SELECT 1 FROM favourites WHERE userId=? LIMIT 1').get(userId)) return [];
  const run = () => {
    const {products,shops} = directory(db);
    const visible = new Set([...products.map(p=>'product/'+p.id),...shops.map(s=>'shop/'+s.id)]);
    if (update) {
      const {routes,saved} = update;
      if (!Array.isArray(routes) || !routes.length || typeof saved !== 'boolean')
        throw new InputError('ভুল তথ্য।');
      const insert = db.prepare('INSERT OR IGNORE INTO favourites(userId,productId,shopId) VALUES (?,?,?)');
      const remove = db.prepare('DELETE FROM favourites WHERE userId=? AND productId IS ? AND shopId IS ?');
      // The first item in an imported list should stay the newest.
      for (const route of [...new Set(routes)].reverse()) {
        if (typeof route !== 'string' || !/^(product|shop)\/(0|[1-9]\d*)$/.test(route))
          throw new InputError('ভুল তথ্য।');
        const [kind,number] = route.split('/');
        const id = validId(Number(number));
        if (saved && !visible.has(route)) throw new InputError('এই তথ্যটি এখন পাওয়া যাচ্ছে না।',404);
        (saved ? insert : remove).run(userId,kind==='product' ? id : null,kind==='shop' ? id : null);
      }
    }
    return read().filter(route => visible.has(route));
  };
  return update ? transaction(db,run) : run();
}

export function dashboard(db,adminId) {
  const data = directory(db,true);
  data.adminId = adminId;
  const distinct = new Set(db.prepare('SELECT leftId,rightId FROM distinct_shops').all().map(r=>r.leftId+':'+r.rightId));
  data.duplicates = listingDuplicates.scan(data.shops).map(pair => ({
    ...pair,distinct:distinct.has(pair.left+':'+pair.right)
  }));
  data.users = db.prepare('SELECT id,name,contact,role,active FROM users ORDER BY id DESC').all();
  data.suppliers = db.prepare(`SELECT s.id,s.userId,s.shopId,s.status,s.draft,s.feedback,s.photoMode,
    s.updated AS created,s.revision,u.name,u.contact,u.active FROM suppliers s JOIN users u ON s.userId=u.id
    WHERE s.shopId IS NOT NULL OR json_extract(s.draft,'$.claimId') IS NOT NULL
    ORDER BY s.status='new' DESC,s.updated DESC,s.id DESC`).all().map(r => r.shopId==null ?
      {...r,draft:JSON.parse(r.draft)} : {...r,status:r.active ? 'active' : 'inactive',draft:null,feedback:''});
  data.submissions = db.prepare('SELECT * FROM submissions ORDER BY id DESC').all();
  return data;
}

function text(value,max,required = false) {
  if (value == null && !required) return '';
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw new InputError('প্রয়োজনীয় তথ্য ও লেখার দৈর্ঘ্য পরীক্ষা করুন।');
  return value.trim();
}

function validId(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw new InputError('সঠিক তালিকা থেকে বেছে নিন।');
  return value;
}

function flag(value) {
  if (typeof value !== 'boolean') throw new InputError('সঠিক অবস্থা বেছে নিন।');
  return value;
}

function phone(number) {
  if (!number) return '';
  const value = number.replace(/[০-৯]/g,d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[\s-]/g,'');
  if (!/^\+?\d{6,15}$/.test(value)) throw new InputError('ফোন নম্বরটি পরীক্ষা করুন।');
  return value;
}

function checkMap(value) {
  if (!value) return;
  const parsed = URL.parse(value);
  if (!parsed || parsed.protocol !== 'https:' || parsed.username || parsed.password ||
    !['google.com','www.google.com','maps.google.com','maps.app.goo.gl','goo.gl','g.co'].includes(parsed.hostname))
    throw new InputError('গুগল ম্যাপের HTTPS লিংক দিন।');
}

function mapCoordinates(row) {
  const read = value => {
    if (value==null || (typeof value==='string' && !value.trim())) return null;
    if (typeof value==='number') return value;
    if (typeof value!=='string') return NaN;
    const digits = value.trim().replace(/[০-৯]/g,d=>'০১২৩৪৫৬৭৮৯'.indexOf(d));
    return /^\d{1,3}(?:\.\d+)?$/.test(digits) ? Number(digits) : NaN;
  };
  const latitude = read(row.latitude), longitude = read(row.longitude);
  if ((latitude===null && longitude===null) ||
      (latitude>=20 && latitude<=27 && longitude>=87 && longitude<=93)) return {latitude,longitude};
  throw new InputError('বাংলাদেশের অক্ষাংশ ও দ্রাঘিমাংশ দুটোই দিন অথবা দুটোই ফাঁকা রাখুন।');
}

function listing(table,row,previous) {
  const values = {};
  for (const key of fields[table]) {
    const value = row[key];
    if (['published','featured'].includes(key)) values[key] = flag(value);
    else if (key.endsWith('Id')) values[key] = validId(value);
    else {
      const required = key === 'city' || (key === 'name' && !(table === 'shops' && previous?.name === ''));
      const max = {description:800,note:800,mapUrl:1500,aliases:300,address:300,tags:300}[key] ?? 120;
      values[key] = text(value,max,required);
    }
  }
  if (relation[table]) {
    if ('latitude' in row || 'longitude' in row) Object.assign(values,mapCoordinates(row));
    if (!Array.isArray(row.productIds)) throw new InputError('পণ্যের তালিকা দিন।');
    values.productIds = [...new Set(row.productIds.map(validId))];
  }
  if (table === 'shops') {
    if (!values.productIds.length) throw new InputError('অন্তত একটি পণ্য বেছে নিন।');
    values.phone = phone(values.phone);
    checkMap(values.mapUrl);
    const date = values.verified;
    if (date && !values.name) throw new InputError('সরবরাহকারী যাচাই করতে দোকানের নাম দিন।');
    const today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0,10);
    if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10) !== date || date > today))
      throw new InputError('সঠিক যাচাইয়ের তারিখ দিন।');
  }
  return values;
}

function updateSettings(db,body) {
  const values = {};
  for (const [field,max] of Object.entries(settingsFields)) {
    values[field] = text(body[field],max,['siteName','headline','accent','description','summary'].includes(field));
  }
  values.helpline = phone(values.helpline);
  values.supportNumber = phone(values.supportNumber);
  if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))
    throw new InputError('সঠিক ইমেইল দিন।');
  db.prepare('UPDATE settings SET value=? WHERE id=1').run(JSON.stringify(values));
}

function updateUser(db,adminId,id,body) {
  const name = text(body.name,150,true);
  const active = flag(body.active);
  if (!['member','admin'].includes(body.role)) throw new InputError('সঠিক ভূমিকা বেছে নিন।');
  if (id === adminId && (!active || body.role !== 'admin'))
    throw new InputError('নিজের অ্যাডমিন অধিকার পরিবর্তন করা যাবে না।',409);
  db.prepare('UPDATE users SET name=?,role=?,active=? WHERE id=?').run(name,body.role,Number(active),id);
  if (!active) db.prepare('DELETE FROM password_resets WHERE userId=?').run(id);
}

const resetTTL = 3600000;
const tokenHash = code => createHash('sha256').update(code).digest();

export function createPasswordReset(db,id) {
  const user = db.prepare('SELECT id,active FROM users WHERE id=?').get(validId(id));
  if (!user) throw new InputError('তথ্য পাওয়া যায়নি।',404);
  if (!user.active) throw new InputError('নিষ্ক্রিয় একাউন্টের জন্য রিসেট কোড তৈরি করা যায় না।',409);
  const code = randomBytes(18).toString('base64url');
  const expires = Date.now() + resetTTL;
  db.prepare('INSERT OR REPLACE INTO password_resets(userId,token_hash,expires,created) VALUES (?,?,?,CURRENT_TIMESTAMP)')
    .run(user.id,tokenHash(code),expires);
  return {code,expires};
}

export function verifyPasswordReset(db,userId,code) {
  if (typeof code !== 'string' || !code || code.length > 64) return false;
  const row = db.prepare('SELECT token_hash,expires FROM password_resets WHERE userId=?').get(userId);
  if (!row || row.expires <= Date.now()) return false;
  const candidate = tokenHash(code);
  return row.token_hash.length === candidate.length && timingSafeEqual(row.token_hash,candidate);
}

export function consumePasswordReset(db,userId,code,salt,hash) {
  return transaction(db,() => {
    const user = db.prepare('SELECT active FROM users WHERE id=?').get(userId);
    if (!user?.active || !verifyPasswordReset(db,userId,code))
      throw new InputError('রিসেট কোড সঠিক নয় বা মেয়াদ শেষ হয়েছে।',403);
    db.prepare('UPDATE users SET salt=?,password_hash=? WHERE id=?').run(salt,hash,userId);
    db.prepare('DELETE FROM password_resets WHERE userId=?').run(userId);
    db.prepare('DELETE FROM sessions WHERE userId=?').run(userId);
    return true;
  });
}

export function changeUserPassword(db,userId,salt,hash) {
  return transaction(db,() => {
    const user = db.prepare('SELECT active FROM users WHERE id=?').get(userId);
    if (!user?.active) throw new InputError('আবার লগইন করুন।',401);
    db.prepare('UPDATE users SET salt=?,password_hash=? WHERE id=?').run(salt,hash,userId);
    db.prepare('DELETE FROM password_resets WHERE userId=?').run(userId);
    db.prepare('DELETE FROM sessions WHERE userId=?').run(userId);
    return true;
  });
}

export function createSession(db,userId,expires) {
  const id = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions(token_hash,userId,expires) VALUES (?,?,?)').run(tokenHash(id),userId,expires);
  return id;
}

export function readSession(db,sid) {
  if (typeof sid !== 'string' || !/^[a-f0-9]{64}$/.test(sid)) return null;
  return db.prepare(`SELECT u.id,u.name,u.role FROM sessions s
    JOIN users u ON u.id=s.userId
    WHERE s.token_hash=? AND s.expires>? AND u.active=1`).get(tokenHash(sid),Date.now()) || null;
}

export function deleteSession(db,sid) {
  if (typeof sid !== 'string' || !/^[a-f0-9]{64}$/.test(sid)) return;
  db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(sid));
}

export function deleteUserSessions(db,userId) {
  db.prepare('DELETE FROM sessions WHERE userId=?').run(userId);
}

export function pruneSessions(db) {
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
}

export function hitRateLimit(db,key,limit = 8,windowMs = 60000) {
  const now = Date.now();
  const nextUntil = now + windowMs;
  const row = db.prepare(`INSERT INTO rate_limits(key,count,until) VALUES (?,1,?)
    ON CONFLICT(key) DO UPDATE SET
      count = CASE WHEN until<=? THEN 1 ELSE count + 1 END,
      until = CASE WHEN until<=? THEN ? ELSE until END
    RETURNING count`).get(key,nextUntil,now,now,nextUntil);
  return row.count <= limit;
}

export function clearRateLimit(db,key) {
  db.prepare('DELETE FROM rate_limits WHERE key=?').run(key);
}

export function pruneRateLimits(db) {
  db.prepare('DELETE FROM rate_limits WHERE until<=?').run(Date.now());
}

function review(db,id,body,kind) {
  const allowed = kind === 'community' ? ['new','approved','rejected'] : ['new','read','resolved'];
  if (!allowed.includes(body.status)) throw new InputError('সঠিক অবস্থা বেছে নিন।');
  db.prepare('UPDATE submissions SET status=?,notes=? WHERE id=?').run(body.status,text(body.notes,2000),id);
}

function reviewPair(db,body) {
  const left = validId(body.left);
  const right = validId(body.right);
  const distinct = flag(body.distinct);
  if (left >= right) throw new InputError('সঠিক তালিকা থেকে বেছে নিন।');
  return transaction(db,() => {
    if (distinct) {
      const {shops} = directory(db,true);
      const a = shops.find(s => s.id === left);
      const b = shops.find(s => s.id === right);
      if (!a || !b || !listingDuplicates.compare(listingDuplicates.identity(a),listingDuplicates.identity(b)))
        throw new InputError('মিলের তথ্য বদলেছে। তালিকা হালনাগাদ করুন।',409);
      db.prepare('INSERT OR IGNORE INTO distinct_shops (leftId,rightId) VALUES (?,?)').run(left,right);
    } else {
      db.prepare('DELETE FROM distinct_shops WHERE leftId=? AND rightId=?').run(left,right);
    }
  });
}

export function change(db,adminId,method,table,id,body) {
  const catalogue = Object.hasOwn(fields,table);
  const missing = () => { throw new InputError('তথ্য পাওয়া যায়নি।',404); };
  if (table === 'suppliers' && method === 'PUT' && id!==null)
    return transaction(db,() => reviewSupplier(db,adminId,validId(id),body));
  if (table === 'duplicates' && method === 'POST' && id === null) return reviewPair(db,body);
  if (table === 'settings' && method === 'PUT' && id === null) return updateSettings(db,body);
  if (!catalogue && table !== 'users' && table !== 'submissions') missing();
  if (method === 'POST' ? !catalogue || id !== null : id === null) missing();
  const previous = id === null ? null : db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(validId(id));
  if (id !== null && !previous) missing();
  if (!catalogue) {
    if (method !== 'PUT') missing();
    if (table === 'users') return updateUser(db,adminId,id,body);
    return review(db,id,body,previous.kind);
  }
  try {
    return transaction(db,() => {
      if (method === 'DELETE') {
        db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id);
        return;
      }
      const values = listing(table,body,previous);
      if (table === 'shops' && previous) {
        updateShopReviews(db,previous,values);
        db.prepare(`UPDATE suppliers SET revision=lower(hex(randomblob(12))) WHERE shopId=? OR json_extract(draft,'$.claimId')=?`).run(id,id);
      }
      const savedId = writeRow(db,table,values,id);
      if (imageOwner[table] && Object.hasOwn(body,'photo'))
        writePhoto(db,imageOwner[table],savedId,body.photo);
      return savedId;
    });
  } catch (error) {
    if (error.errcode === 2067) throw new InputError('এই নামে একটি তথ্য ইতিমধ্যে আছে।',409);
    if ([787,1811].includes(error.errcode))
      throw new InputError('সংযুক্ত পণ্য বা দোকানের তথ্য আগে পরিবর্তন করুন।',409);
    throw error;
  }
}

function updateShopReviews(db,previous,values) {
  const id = previous.id;
  const productIds = db.prepare('SELECT productId FROM shop_products WHERE ownerId=?').all(id).map(r=>r.productId);
  const before = listingDuplicates.identity({...previous,productIds});
  const after = listingDuplicates.identity({...values,id});
  if (JSON.stringify(before) !== JSON.stringify(after))
    db.prepare('DELETE FROM distinct_shops WHERE leftId=? OR rightId=?').run(id,id);
}

const supplierFields = ['name','marketId','phone','address','note','mapUrl','productIds'];
const editableShop = row => Object.fromEntries(supplierFields.map(key=>[key,row[key]]));
const staleRequest = () => { throw new InputError('তথ্য বদলেছে। পেজটি রিফ্রেশ করে আবার চেষ্টা করুন।',409); };

function validateSupplierShop(body,visible) {
  const draft = editableShop(listing('shops',{...editableShop(body),published:true,verified:''}));
  if (!draft.phone || !draft.address)
    throw new InputError('দোকানের ফোন নম্বর ও ঠিকানা দিন।');
  const products = new Set(visible.products.map(p=>p.id));
  if (!visible.markets.some(m=>m.id===draft.marketId) || draft.productIds.some(id=>!products.has(id)))
    throw new InputError('প্রকাশিত মার্কেট ও পণ্য বেছে নিন।');
  return draft;
}

function claimTarget(db,visible,id) {
  const target = visible.shops.find(s=>s.id===validId(id));
  if (!target?.name || db.prepare('SELECT 1 FROM suppliers WHERE shopId=?').get(id))
    throw new InputError('এই দোকানের জন্য আবেদন করা যাচ্ছে না। সহায়তার জন্য যোগাযোগ করুন।',409);
  return target;
}

function supplierRecord(db,userId) {
  return db.prepare(`SELECT id,shopId,status,draft,feedback,revision,photoMode,updated
    FROM suppliers WHERE userId=?`).get(userId);
}

export function supplierProfile(db,userId) {
  const row = supplierRecord(db,userId);
  if (!row) return {owner:userId,revision:'',status:'start'};
  const shop = row.shopId==null ? null : directory(db,true).shops.find(s=>s.id===row.shopId);
  const visible = !!shop && directory(db).shops.some(s=>s.id===shop.id);
  const hasPhoto = row.photoMode==='replace' || (row.photoMode==='keep' && !!shop?.imageId);
  return {...row,owner:userId,draft:JSON.parse(row.draft),shop:shop && editableShop(shop),visible,hasPhoto};
}

export function supplierPhoto(db,user,id,revision,thumb) {
  if (!user || !Number.isSafeInteger(id)) return;
  const size = thumb ? 'thumb' : 'full';
  return db.prepare(`SELECT CASE s.photoMode WHEN 'replace' THEN s.${size} WHEN 'keep' THEN i.${size} END AS bytes
    FROM suppliers s LEFT JOIN listing_images i ON i.shopId=s.shopId
    WHERE s.id=? AND s.revision=? AND (s.userId=? OR ?)`).get(id,revision,user.id,Number(user.role==='admin'))?.bytes;
}

export function submitSupplier(db,userId,body) {
  transaction(db,() => {
    const row = supplierRecord(db,userId);
    if (body.owner!==userId || body.revision!==(row?.revision ?? '')) staleRequest();
    if (body.discard===true) {
      if (!row || row.status==='approved') staleRequest();
      if (row.shopId==null) db.prepare('DELETE FROM suppliers WHERE id=?').run(row.id);
      else linkSupplierShop(db,row.id,row.shopId);
      return;
    }
    if (body.authorised!==true) throw new InputError('দোকানের পক্ষে তথ্য দেওয়ার অনুমতি নিশ্চিত করুন।');
    const visible = directory(db);
    const id = row?.id ?? db.prepare("INSERT INTO suppliers(userId,status) VALUES (?,'new')").run(userId).lastInsertRowid;
    if (body.claimId!=null) {
      if (row?.shopId!=null) throw new InputError('একটি একাউন্ট থেকে একটি দোকান পরিচালনা করা যায়।',409);
      const shop = claimTarget(db,visible,body.claimId);
      const claim = {claimId:shop.id,name:shop.name,reason:text(body.reason,800,true)};
      db.prepare(`UPDATE suppliers SET draft=?,status='new',feedback='',photoMode='keep',full=NULL,thumb=NULL,
        revision=lower(hex(randomblob(12))),updated=CURRENT_TIMESTAMP WHERE id=?`).run(JSON.stringify(claim),id);
      return;
    }

    // The session's existing association is the only source of the shop ID.
    const values = validateSupplierShop(body,visible);
    const shopId = saveSupplierShop(db,row?.shopId ?? null,values);
    if (Object.hasOwn(body,'photo')) {
      writePhoto(db,'shopId',shopId,body.photo);
    } else if (row && row.photoMode!=='keep') {
      // Preserve a photo staged before immediate publishing was enabled.
      const image = row.photoMode==='replace' ? db.prepare('SELECT full,thumb FROM suppliers WHERE id=?').get(id) : null;
      storeImage(db,'shopId',shopId,image);
    }
    linkSupplierShop(db,id,shopId);
  });
}

function linkSupplierShop(db,id,shopId) {
  db.prepare(`UPDATE suppliers SET status='approved',shopId=?,draft=NULL,feedback='',photoMode='keep',
    full=NULL,thumb=NULL,revision=lower(hex(randomblob(12))),updated=CURRENT_TIMESTAMP WHERE id=?`).run(shopId,id);
}

function reviewSupplier(db,adminId,id,body) {
  const row = db.prepare(`SELECT s.*,u.active FROM suppliers s JOIN users u ON u.id=s.userId WHERE s.id=?`).get(id);
  if (!row || row.revision!==body.revision) staleRequest();
  if (body.status==='revoke' && row.shopId!=null) {
    db.prepare('DELETE FROM suppliers WHERE id=?').run(id);
    return;
  }
  const draft = JSON.parse(row.draft);
  if (row.userId===adminId || row.status!=='new' || draft?.claimId==null || row.shopId!=null) staleRequest();
  if (body.status==='rejected') {
    const feedback = text(body.feedback,800,true);
    db.prepare(`UPDATE suppliers SET status='rejected',feedback=?,revision=lower(hex(randomblob(12))),
      updated=CURRENT_TIMESTAMP WHERE id=?`).run(feedback,id);
    return;
  }
  if (body.status!=='approved' || !row.active) throw new InputError('সঠিক অবস্থা বেছে নিন।');
  if (body.confirmOwner!==true) throw new InputError('দোকানের মালিকানা নিশ্চিত করুন।');
  const target = claimTarget(db,directory(db),draft.claimId);
  linkSupplierShop(db,id,target.id);
}

function saveSupplierShop(db,shopId,values) {
  const previous = shopId==null ? null : db.prepare('SELECT * FROM shops WHERE id=?').get(shopId);
  // A supplier cannot undo moderation or grant a verified badge.
  values.published = previous ? !!previous.published : true;
  values.verified = '';
  if (previous) {
    updateShopReviews(db,previous,values);
    const moved = ['address','marketId','mapUrl'].some(key=>values[key]!==previous[key]);
    if (moved) Object.assign(values,{latitude:null,longitude:null});
    if (!moved && values.name===previous.name && values.phone===previous.phone) values.verified=previous.verified;
  }
  return writeRow(db,'shops',values,shopId);
}
