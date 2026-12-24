// Local development server. Requires Node.js 22.13+ with node:sqlite.
import { createServer } from 'node:http';
import { mkdirSync, existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { imageBodyLimit } from './images.mjs';
import { openDatabase, listingImage, directory, dashboard, favourites, supplierProfile, submitSupplier, supplierPhoto, change, InputError as BadInput } from './database.mjs';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const root = fileURLToPath(new URL('.', import.meta.url));
let port = Number(process.env.PORT || 3000);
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

const sessions = new Map();
const attempts = new Map();
const day = 86400000;
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions) if (session.expires <= now) sessions.delete(id);
  for (const [key, entry] of attempts) if (entry.until <= now) attempts.delete(key);
}, 60000).unref();
const mime = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.txt':'text/plain; charset=utf-8'
};
function reply(res, status, data) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}

function currentUser(sid) {
  const session = sessions.get(sid);
  if (!session || session.expires <= Date.now()) return null;
  return db.prepare('SELECT id,name,role FROM users WHERE active=1 AND id=?').get(session.userId) || null;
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

async function account(action, body, res, previousId) {
  const setup = action === 'setup';
  if (setup) checkSetup(body.code);
  const contact = contactValue(body.contact,false);
  const password = body.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128)
    throw new BadInput('পাসওয়ার্ড ৮ থেকে ১২৮ অক্ষরের হতে হবে।');
  const now = Date.now();
  const entry = attempts.get(contact);
  const hits = entry && entry.until > now ? entry : { count:0, until:now + 60000 };
  attempts.set(contact,hits);
  if (++hits.count > 8) return reply(res,429,{error:'এক মিনিট পরে আবার চেষ্টা করুন।'});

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
  attempts.delete(contact);
  sessions.delete(previousId);
  const id = randomBytes(32).toString('hex');
  sessions.set(id,{userId,expires:Date.now() + day});
  const user = publicUser(currentUser(id));
  res.setHeader('Set-Cookie',`sid=${id}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=86400`);
  reply(res,200,{user});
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
  const sid = req.headers.cookie?.match(/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (req.method === 'GET' && action === 'session')
    return reply(res,200,{user:publicUser(currentUser(sid))});
  if (req.method === 'GET' && action === 'directory')
    return reply(res,200,directory(db));
  if (req.method === 'GET' && action === 'setup')
    return reply(res,200,{available:!memory && !hasAdmin()});
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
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
    const path = /^admin\/([a-z]+)(?:\/(\d+))?$/.exec(action);
    if (!path || !['POST','PUT','DELETE'].includes(req.method)) return reply(res,404,{error:'Not found'});
    const allowPhoto = req.method!=='DELETE' && ['shops','products'].includes(path[1]);
    const body = await parseBody(req,allowPhoto ? imageBodyLimit : undefined);
    const admin = currentUser(sid);
    if (admin?.role !== 'admin') return reply(res,403,{error:'অ্যাডমিন হিসেবে লগইন করুন।'});
    const id = path[2] == null ? null : Number(path[2]);
    const saved = change(db,admin.id,req.method,path[1],id,body);
    if (path[1] === 'users' && admin.id !== id) {
      for (const [token,session] of sessions) if (session.userId === id) sessions.delete(token);
    }
    return reply(res,200,{saved:true,id:saved ?? id});
  }
  if (req.method !== 'POST') return reply(res,405,{error:'Method not allowed'});
  const body = await parseBody(req);
  if (action === 'logout') {
    sessions.delete(sid);
    res.setHeader('Set-Cookie','sid=; Path=/api; HttpOnly; SameSite=Strict; Max-Age=0');
    return reply(res,200,{ok:true});
  }
  if (['login','signup','setup','admin-login'].includes(action)) return account(action,body,res,sid);
  if (action === 'contact' || action === 'community') return saveSubmission(action,body,res);
  return reply(res,404,{error:'Not found'});
}

const server = createServer(async (req,res) => {
  try {
    res.setHeader('Cache-Control','no-cache');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    if (!['localhost:' + port,'127.0.0.1:' + port].includes(req.headers.host)) return reply(res,403,{error:'Invalid host'});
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
server.listen(port,'127.0.0.1',() => {
  port = server.address().port;
  console.log('Enterprisers running at http://127.0.0.1:' + port);
});
