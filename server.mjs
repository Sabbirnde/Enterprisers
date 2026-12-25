// Local development server. Requires Node.js 22.13+ with node:sqlite.
import { createServer } from 'node:http';
import { mkdirSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageBodyLimit } from './images.mjs';
import { openDatabase, listingImage, directory, dashboard, favourites, supplierProfile, submitSupplier, supplierPhoto, change, createPasswordReset, verifyPasswordReset, consumePasswordReset, changeUserPassword, createSession, readSession, deleteSession, deleteUserSessions, pruneSessions, hitRateLimit, clearRateLimit, pruneRateLimits, InputError as BadInput } from './database.mjs';
import { createBackup } from './backup.mjs';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const root = fileURLToPath(new URL('.', import.meta.url));
let port = Number(process.env.PORT || 3000);
const host = (process.env.HOST || '127.0.0.1').trim();
const trustProxy = ['1','true'].includes(String(process.env.TRUST_PROXY || '').trim().toLowerCase());
function loadPublicUrl() {
  const value = (process.env.PUBLIC_URL || '').trim();
  if (!value) return null;
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('Invalid PUBLIC_URL'); }
  if (!['http:','https:'].includes(parsed.protocol) || parsed.username || parsed.password ||
      parsed.pathname !== '/' || parsed.search || parsed.hash)
    throw new Error('PUBLIC_URL must be an origin such as https://directory.example.com');
  return parsed;
}
const publicUrl = loadPublicUrl();
const isSecure = req => publicUrl?.protocol === 'https:' ||
  (trustProxy && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https');
const sessionCookie = (sid,maxAge,secure) =>
  `sid=${sid}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
function loadTileConfig() {
  const url = (process.env.TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png').trim();
  const sample = url.replace(/\{s\}/g,'sub-placeholder').replace(/\{[zxyr]\}/g,'0');
  let parsed;
  try { parsed = new URL(sample); } catch { throw new Error('Invalid TILE_URL'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password)
    throw new Error('TILE_URL must be an https:// URL without credentials');
  const host = parsed.hostname.startsWith('sub-placeholder.')
    ? '*.' + parsed.hostname.slice('sub-placeholder.'.length)
    : parsed.hostname;
  const tileOrigin = `https://${host}${parsed.port ? ':' + parsed.port : ''}`;
  const attribution = (process.env.TILE_ATTRIBUTION ||
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors').trim();
  const rawZoom = Number(process.env.TILE_MAX_ZOOM || 19);
  const maxZoom = Number.isInteger(rawZoom) && rawZoom >= 1 && rawZoom <= 22 ? rawZoom : 19;
  const subdomains = (process.env.TILE_SUBDOMAINS || (url.includes('{s}') ? 'abc' : '')).trim();
  return {
    tileOrigin,
    config: { url, attribution, maxZoom, ...(subdomains ? { subdomains } : {}) }
  };
}
const { tileOrigin, config: tileConfig } = loadTileConfig();
const dataDir = process.env.ENTERPRISERS_DATA || join(root, '.data');
const memory = process.env.DEMO_DB === 'memory';
if (!memory) mkdirSync(dataDir, {recursive:true});
const db = openDatabase(memory ? ':memory:' : join(dataDir,'enterprisers.sqlite'));
const hasAdmin = () => !!db.prepare("SELECT 1 FROM users WHERE role='admin' AND active=1").get();
const setupFile = join(dataDir,'admin-setup.txt');
if (!memory && !hasAdmin() && !existsSync(setupFile)) {
  writeFileSync(setupFile,randomBytes(24).toString('base64url'),{flag:'wx',mode:0o600});
}

function checkSetup(code) {
  if (memory || hasAdmin() || !existsSync(setupFile)) throw new BadInput('সেটআপ বন্ধ আছে।',403);
  const token = readFileSync(setupFile);
  const supplied = Buffer.from(typeof code === 'string' ? code.trim() : '');
  if (token.length < 30 || token.length !== supplied.length || !timingSafeEqual(token,supplied))
    throw new BadInput('সেটআপ কোড সঠিক নয়।',403);
}

const rawContactLimit = Number(process.env.RATE_LIMIT_CONTACT || 8);
const contactLimit = Number.isInteger(rawContactLimit) && rawContactLimit >= 1 ? rawContactLimit : 8;
const rawIpLimit = Number(process.env.RATE_LIMIT_IP || 40);
const ipLimit = Number.isInteger(rawIpLimit) && rawIpLimit >= 1 ? rawIpLimit : 40;
function clientIp(req) {
  if (trustProxy) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      String(req.headers['x-real-ip'] || '').trim();
    if (forwarded && forwarded.length <= 64 && /^[0-9a-fA-F:.]+$/.test(forwarded)) return forwarded;
  }
  return req.socket?.remoteAddress || 'unknown';
}
function allowAuthAttempt(req,contact) {
  const byContact = hitRateLimit(db,`contact:${contact}`,contactLimit,60000);
  const byIp = hitRateLimit(db,`ip:${clientIp(req)}`,ipLimit,60000);
  return byContact && byIp;
}
const day = 86400000;
pruneSessions(db);
pruneRateLimits(db);
setInterval(() => {
  pruneSessions(db);
  pruneRateLimits(db);
}, 60000).unref();
const backupHours = Number(process.env.BACKUP_INTERVAL_HOURS || 0);
if (!memory && Number.isFinite(backupHours) && backupHours > 0) {
  setInterval(() => {
    try {
      const result = createBackup(db);
      console.log(`Scheduled backup: ${result.name} (${result.bytes} bytes)`);
    } catch (err) {
      console.error('Scheduled backup failed:', err.message || err);
    }
  }, backupHours * 3600000).unref();
}
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8'
};
function reply(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}

function currentUser(sid) {
  return readSession(db,sid);
}

function publicUser(user) {
  if (!user) return null;
  return user.role === 'admin' ? {name:user.name,admin:true} : {name:user.name};
}
function required(value, max = 150) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new BadInput('প্রয়োজনীয় তথ্য সঠিকভাবে পূরণ করুন।');
  return value.trim();
}

function contactValue(value, phoneOnly) {
  const contact = required(value).toLowerCase();
  if (!phoneOnly && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return contact;
  const phone = contact.replace(/[০-৯]/g, digit => '০১২৩৪৫৬৭৮৯'.indexOf(digit)).replace(/[\s-]/g,'').replace(/^\+?88/,'');
  if (!/^01[3-9]\d{8}$/.test(phone)) throw new BadInput(phoneOnly ? 'সঠিক মোবাইল নম্বর দিন।' : 'সঠিক মোবাইল নম্বর বা ইমেইল দিন।');
  return phone;
}

async function parseBody(req,limit=20000) {
  if (req.headers['content-type'] !== 'application/json') throw new BadInput('JSON প্রয়োজন।');
  const chunks = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > limit) throw new BadInput('বার্তাটি খুব বড়।');
    chunks.push(chunk);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadInput('ভুল তথ্য।');
  return body;
}

async function account(action, body, req, res, previousId) {
  const setup = action === 'setup';
  if (setup) checkSetup(body.code);
  const contact = contactValue(body.contact,false);
  const password = body.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128)
    throw new BadInput('পাসওয়ার্ড ৮ থেকে ১২৮ অক্ষরের হতে হবে।');
  if (!allowAuthAttempt(req,contact)) return reply(res,429,{error:'এক মিনিট পরে আবার চেষ্টা করুন।'});

  const existing = db.prepare('SELECT * FROM users WHERE contact=?').get(contact);
  const salt = existing?.salt ?? randomBytes(16);
  const hash = await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864});
  let userId;
  if (action === 'signup' || setup) {
    // Recheck after the asynchronous password hash, before any write.
    if (setup) checkSetup(body.code);
    else if (body.consent !== 'on') throw new BadInput('শর্তাবলী মেনে নেওয়া প্রয়োজন।');
    const name = required(body.name);
    const result = db.prepare('INSERT OR IGNORE INTO users(name,contact,salt,password_hash,role) VALUES (?,?,?,?,?)')
      .run(name,contact,salt,hash,setup ? 'admin' : 'member');
    if (!result.changes) return reply(res,409,{error:'এই নম্বর বা ইমেইল দিয়ে আগে থেকেই একাউন্ট আছে।'});
    userId = result.lastInsertRowid;
    if (setup) {
      try { unlinkSync(setupFile); } catch { console.warn('Setup complete. The setup file is now inactive.'); }
    }
  } else {
    if (!existing || !timingSafeEqual(existing.password_hash,hash))
      return reply(res,401,{error:'মোবাইল নম্বর, ইমেইল বা পাসওয়ার্ড সঠিক নয়।'});
    const live = db.prepare('SELECT active,role FROM users WHERE id=?').get(existing.id);
    if (!live?.active || (action === 'admin-login' && live.role !== 'admin'))
      return reply(res,403,{error:'এই একাউন্টে প্রবেশের অনুমতি নেই।'});
    userId = existing.id;
  }
  clearRateLimit(db,`contact:${contact}`);
  deleteSession(db,previousId);
  const id = createSession(db,userId,Date.now() + day);
  const user = publicUser(currentUser(id));
  res.setHeader('Set-Cookie',sessionCookie(id,86400,isSecure(req)));
  reply(res,200,{user});
}

async function resetPassword(body, req, res, previousId) {
  const contact = contactValue(body.contact,false);
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  const password = body.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128)
    throw new BadInput('পাসওয়ার্ড ৮ থেকে ১২৮ অক্ষরের হতে হবে।');
  if (!allowAuthAttempt(req,contact)) return reply(res,429,{error:'এক মিনিট পরে আবার চেষ্টা করুন।'});

  const existing = db.prepare('SELECT id,active FROM users WHERE contact=?').get(contact);
  const salt = randomBytes(16);
  const hash = await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:67108864});
  if (!existing?.active || !verifyPasswordReset(db,existing.id,code))
    return reply(res,403,{error:'রিসেট কোড সঠিক নয় বা মেয়াদ শেষ হয়েছে।'});
  consumePasswordReset(db,existing.id,code,salt,hash);
  clearRateLimit(db,`contact:${contact}`);
  deleteSession(db,previousId);
  deleteUserSessions(db,existing.id);
  res.setHeader('Set-Cookie',sessionCookie('',0,isSecure(req)));
  reply(res,200,{reset:true});
}

async function changePassword(body, req, res, sid) {
  const sessionUser = currentUser(sid);
  if (!sessionUser) return reply(res,401,{error:'আবার লগইন করুন।'});
  const currentPassword = body.currentPassword;
  const newPassword = body.newPassword;
  if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 128)
    throw new BadInput('বর্তমান পাসওয়ার্ড লিখুন।');
  if (typeof newPassword !== 'string' || newPassword.length < 8 || newPassword.length > 128)
    throw new BadInput('পাসওয়ার্ড ৮ থেকে ১২৮ অক্ষরের হতে হবে।');
  const existing = db.prepare('SELECT id,contact,salt,password_hash,active FROM users WHERE id=?').get(sessionUser.id);
  if (!existing?.active) return reply(res,401,{error:'আবার লগইন করুন।'});
  if (!allowAuthAttempt(req,existing.contact)) return reply(res,429,{error:'এক মিনিট পরে আবার চেষ্টা করুন।'});
  const currentHash = await derive(currentPassword,existing.salt,64,{N:32768,r:8,p:3,maxmem:67108864});
  if (!timingSafeEqual(existing.password_hash,currentHash))
    return reply(res,403,{error:'বর্তমান পাসওয়ার্ড সঠিক নয়।'});
  if (newPassword === currentPassword)
    throw new BadInput('নতুন পাসওয়ার্ড বর্তমান পাসওয়ার্ডের চেয়ে আলাদা হতে হবে।');
  const salt = randomBytes(16);
  const hash = await derive(newPassword,salt,64,{N:32768,r:8,p:3,maxmem:67108864});
  changeUserPassword(db,existing.id,salt,hash);
  clearRateLimit(db,`contact:${existing.contact}`);
  const newSid = createSession(db,existing.id,Date.now() + day);
  res.setHeader('Set-Cookie',sessionCookie(newSid,86400,isSecure(req)));
  reply(res,200,{changed:true,user:publicUser(currentUser(newSid))});
}

function saveSubmission(kind, body, res) {
  const name = required(body.name);
  const community = kind === 'community';
  const contact = contactValue(body.contact,community);
  const subject = community ? body.role : body.topic;
  if (!(community ? /^[0-2]$/ : /^[0-3]$/).test(required(subject)))
    throw new BadInput('একটি বিষয় বেছে নিন।');
  const detail = community ? required(body.product) : ['1','2'].includes(subject) ? required(body.place) : '';
  const message = community && (body.message == null || (typeof body.message === 'string' && !body.message.trim()))
    ? '' : required(body.message,3000);
  db.prepare('INSERT INTO submissions(kind,name,contact,subject,detail,message) VALUES (?,?,?,?,?,?)')
    .run(kind,name,contact,Number(subject),detail,message);
  reply(res,201,{saved:true});
}

async function api(req,res,action) {
  if (req.method === 'GET' && action === 'health') {
    db.prepare('SELECT 1').get();
    return reply(res,200,{ok:true});
  }
  const sid = req.headers.cookie?.match(/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (req.method === 'GET' && action === 'session')
    return reply(res,200,{user:publicUser(currentUser(sid))});
  if (req.method === 'GET' && action === 'directory')
    return reply(res,200,{...directory(db),tiles:tileConfig});
  if (req.method === 'GET' && action === 'setup')
    return reply(res,200,{available:!memory && !hasAdmin()});
  const expectedOrigin = (isSecure(req) ? 'https://' : 'http://') + req.headers.host;
  if (req.headers.origin && req.headers.origin !== expectedOrigin && req.headers.origin !== publicUrl?.origin)
    return reply(res,403,{error:'Forbidden'});
  if (action==='supplier' && ['GET','POST'].includes(req.method)) {
    const user = currentUser(sid);
    if (!user) return reply(res,401,{error:'আবার লগইন করুন।'});
    if (user.role!=='member') return reply(res,403,{error:'সরবরাহকারী হিসেবে ব্যক্তিগত একাউন্ট ব্যবহার করুন।'});
    if (req.method==='POST') {
      const body = await parseBody(req,imageBodyLimit);
      const live = currentUser(sid);
      if (live?.id!==user.id || live.role!=='member') return reply(res,401,{error:'আবার লগইন করুন।'});
      submitSupplier(db,live.id,body);
    }
    return reply(res,200,supplierProfile(db,user.id));
  }
  const draft = /^supplier-photo\/(\d+)\/([a-f0-9]{24})(\/thumb)?$/.exec(action);
  if (req.method==='GET' && draft) {
    const bytes = supplierPhoto(db,currentUser(sid),Number(draft[1]),draft[2],!!draft[3]);
    if (!bytes) return reply(res,404,{error:'Not found'});
    res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length,'Cache-Control':'private, no-store'});
    return res.end(bytes);
  }
  const image = /^images\/(\d+)(\/thumb)?$/.exec(action);
  if (req.method === 'GET' && image) {
    const bytes = listingImage(db,Number(image[1]),!!image[2],currentUser(sid)?.role==='admin');
    if (!bytes) return reply(res,404,{error:'Not found'});
    res.writeHead(200,{'Content-Type':'image/png','Content-Length':bytes.length,'Cache-Control':'private, no-cache'});
    return res.end(bytes);
  }
  if (action === 'favourites' && ['GET','POST'].includes(req.method)) {
    const body = req.method === 'POST' ? await parseBody(req) : null;
    const user = currentUser(sid);
    if (!user) return reply(res,401,{error:'আবার লগইন করুন।'});
    // A second tab may have switched accounts since the list was displayed.
    if (body && body.owner !== undefined && body.owner !== user.id)
      return reply(res,409,{error:'একাউন্ট বদলেছে। তালিকা আবার দেখুন।'});
    return reply(res,200,{owner:user.id,routes:favourites(db,user.id,body)});
  }
  if (action === 'admin' || action.startsWith('admin/')) {
    if (currentUser(sid)?.role !== 'admin') return reply(res,403,{error:'অ্যাডমিন হিসেবে লগইন করুন।'});
    if (req.method === 'GET' && action === 'admin/source') {
      const source = await readFile(join(root,'guide.json'));
      res.writeHead(200,{'Content-Type':'application/json','Content-Disposition':'attachment; filename="directory-source.json"'});
      return res.end(source);
    }
    if (req.method === 'GET' && action === 'admin') return reply(res,200,dashboard(db,currentUser(sid).id));
    const resetMatch = /^admin\/users\/(\d+)\/reset-code$/.exec(action);
    if (resetMatch && req.method === 'POST') {
      const admin = currentUser(sid);
      if (admin?.role !== 'admin') return reply(res,403,{error:'অ্যাডমিন হিসেবে লগইন করুন।'});
      return reply(res,200,createPasswordReset(db,Number(resetMatch[1])));
    }
    const path = /^admin\/([a-z]+)(?:\/(\d+))?$/.exec(action);
    if (!path || !['POST','PUT','DELETE'].includes(req.method)) return reply(res,404,{error:'Not found'});
    const allowPhoto = req.method!=='DELETE' && ['shops','products'].includes(path[1]);
    const body = await parseBody(req,allowPhoto ? imageBodyLimit : undefined);
    const admin = currentUser(sid);
    if (admin?.role !== 'admin') return reply(res,403,{error:'অ্যাডমিন হিসেবে লগইন করুন।'});
    const id = path[2] == null ? null : Number(path[2]);
    const saved = change(db,admin.id,req.method,path[1],id,body);
    if (path[1] === 'users' && admin.id !== id) deleteUserSessions(db,id);
    return reply(res,200,{saved:true,id:saved ?? id});
  }
  if (req.method !== 'POST') return reply(res,405,{error:'Method not allowed'});
  const body = await parseBody(req);
  if (action === 'logout') {
    deleteSession(db,sid);
    res.setHeader('Set-Cookie',sessionCookie('',0,isSecure(req)));
    return reply(res,200,{ok:true});
  }
  if (['login','signup','setup','admin-login'].includes(action)) return account(action,body,req,res,sid);
  if (action === 'reset-password') return resetPassword(body,req,res,sid);
  if (action === 'change-password') return changePassword(body,req,res,sid);
  if (action === 'contact' || action === 'community') return saveSubmission(action,body,res);
  return reply(res,404,{error:'Not found'});
}

const server = createServer(async (req,res) => {
  try {
    res.setHeader('Cache-Control','no-cache');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    if (isSecure(req)) res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
    res.setHeader('Content-Security-Policy',`default-src 'self'; img-src 'self' data: ${tileOrigin}; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`);
    const allowedHosts = ['localhost:' + port,'127.0.0.1:' + port];
    if (publicUrl) allowedHosts.push(publicUrl.host);
    if (!allowedHosts.includes(req.headers.host)) return reply(res,403,{error:'Invalid host'});
    const path = new URL(req.url,'http://localhost').pathname;
    if (path.startsWith('/api/')) return await api(req,res,path.slice(5));
    const file = path === '/' ? 'index.html' : ['/admin','/admin/'].includes(path) ? 'admin.html' : path.slice(1);
    if (req.method !== 'GET' || !/^((?:index|admin)\.html|(?:css|js|assets(?:\/fonts)?)\/[a-zA-Z0-9-]+\.(?:css|js|svg|woff2|txt))$/.test(file))
      return reply(res,404,{error:'Not found'});
    const contents = await readFile(join(root,file));
    res.writeHead(200,{'Content-Type':mime[extname(file)]});
    res.end(contents);
  } catch (err) {
    if (err instanceof BadInput) return reply(res,err.status,{error:err.message});
    if (err instanceof SyntaxError) return reply(res,400,{error:'Invalid JSON'});
    if (err.code === 'ENOENT') return reply(res,404,{error:'Not found'});
    console.error(err.code || err.name);
    reply(res,500,{error:'সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।'});
  }
});
server.listen(port,host,() => {
  port = server.address().port;
  console.log('Enterprisers running at http://' + (host === '0.0.0.0' ? '127.0.0.1' : host) + ':' + port);
});
function shutdown() {
  const timer = setTimeout(() => process.exit(1), 5000);
  timer.unref();
  server.close(() => {
    try { db.close(); } finally { process.exit(0); }
  });
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
