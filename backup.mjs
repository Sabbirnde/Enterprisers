// Online SQLite backup helper. Requires Node.js 22.13+ with node:sqlite.
// Usage: node backup.mjs [backupDir]
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, unlinkSync, chmodSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const pattern = /^enterprisers-\d{8}T\d{6}(?:\d{3})?Z(?:-\d{2})?-[a-f0-9]{6}\.sqlite$/;
let lastMs = 0;
let seq = 0;

function timestamp() {
  const now = Date.now();
  if (now === lastMs) seq++;
  else { lastMs = now; seq = 0; }
  return new Date(now).toISOString().replace(/[-:.]/g,'') +
    `-${String(seq).padStart(2,'0')}`;
}

export function createBackup(db, options = {}) {
  const dataDir = process.env.ENTERPRISERS_DATA || join(root, '.data');
  const backupDir = resolve(options.backupDir || process.env.BACKUP_DIR || join(dataDir, 'backups'));
  const rawKeep = Number(options.keep ?? process.env.BACKUP_KEEP ?? 14);
  const keep = Number.isInteger(rawKeep) && rawKeep >= 1 ? rawKeep : 14;

  mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  const name = `enterprisers-${timestamp()}-${randomBytes(3).toString('hex')}.sqlite`;
  const target = join(backupDir, name);

  db.prepare('VACUUM INTO ?').run(target);
  try { chmodSync(target, 0o600); } catch { /* Windows NTFS ignores POSIX mode */ }

  let check;
  try {
    check = new DatabaseSync(target, { readOnly: true });
    const result = check.prepare('PRAGMA integrity_check').get()?.integrity_check;
    if (result !== 'ok') throw new Error(`Backup integrity check failed: ${result}`);
  } catch (err) {
    check?.close();
    try { unlinkSync(target); } catch { /* Ignore cleanup failure */ }
    throw err;
  }
  const bytes = statSync(target).size;
  check.close();

  const existing = readdirSync(backupDir).filter(file => pattern.test(file)).sort();
  const pruned = [];
  while (existing.length > keep) {
    const old = existing.shift();
    if (old === name) { existing.push(old); break; }
    unlinkSync(join(backupDir, old));
    pruned.push(old);
  }
  return { file: target, name, bytes, pruned };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const dataDir = process.env.ENTERPRISERS_DATA || join(root, '.data');
  const dbPath = join(dataDir, 'enterprisers.sqlite');
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA busy_timeout=5000');
  try {
    const result = createBackup(db, { backupDir: process.argv[2] });
    console.log(`Backup created: ${result.file} (${result.bytes} bytes)` +
      (result.pruned.length ? `; pruned ${result.pruned.length} old backup(s)` : ''));
  } finally {
    db.close();
  }
}
