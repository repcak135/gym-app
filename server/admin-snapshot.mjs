// Admin: copy the whole server (D1 tables + encrypted backup objects) to the owner's PC,
// so the weekly Google Drive backup holds it too. Backups stay encrypted there.
//   node server/admin-snapshot.mjs
// Output: C:\Claude\gym-app-private\server-snapshot\ (replaced each run). Files are split into
// parts below 14 MB, because the Drive backup script skips single files over 15 MB.
import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { adminGet } from './admin-lib.mjs';

const PART = 14 * 1024 * 1024;
let dir = fileURLToPath(new URL('../../gym-app-private/server-snapshot/', import.meta.url));

function save(name, bytes) {
  if (bytes.length <= PART) return writeFileSync(dir + name, bytes);
  for (let i = 0, n = 1; i < bytes.length; i += PART, n++) writeFileSync(`${dir}${name}.part${String(n).padStart(3, '0')}`, bytes.subarray(i, i + PART));
}

const res = await adminGet('/admin/snapshot');
if (!res.ok) {
  console.error(`Błąd HTTP ${res.status}`);
  process.exit(1);
}
const snap = await res.json();
// Written next to the last good snapshot first and swapped in only when every object arrived, so a
// network error never leaves an incomplete copy in its place (found by a Codex review).
const finalDir = dir;
dir = finalDir.replace(/[\\/]+$/, '') + '.new/';
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir + 'objects', { recursive: true });
let missing = 0;
save('d1.json', Buffer.from(JSON.stringify(snap, null, 1)));
let bytes = 0;
for (const { object_key } of snap.tables.backups) {
  const o = await adminGet(`/admin/backup-object?key=${encodeURIComponent(object_key)}`);
  if (!o.ok) {
    console.error(`Nie pobrano ${object_key}: HTTP ${o.status}`);
    missing++;
    continue;
  }
  const data = Buffer.from(await o.arrayBuffer());
  bytes += data.length;
  save('objects/' + object_key.replace(/\//g, '__'), data);
}
writeFileSync(
  dir + 'README.txt',
  `Kopia serwera Banana Gym z ${new Date(snap.at).toISOString()}.\n` +
    'd1.json: tabele D1 bez sesji i bez kluczy odzyskiwania (hasła tylko jako skróty). objects/: zaszyfrowane kopie z R2 (klucz backups/<id>/<czas>.bin, "/" zamienione na "__").\n' +
    'Części .partNNN skleja się po kolei. Odtworzenie: server/README.md.\n',
);
if (missing) {
  console.error(`Brakuje ${missing} kopii: zostawiam poprzednią pełną kopię serwera (niepełna w ${dir}).`);
  process.exit(1);
}
// The old copy is only moved aside, and removed once the new one is in place: a failed rename
// puts it back, so there is always one complete snapshot.
const oldDir = finalDir.replace(/[\\/]+$/, '') + '.old';
rmSync(oldDir, { recursive: true, force: true });
if (existsSync(finalDir)) renameSync(finalDir, oldDir);
try {
  renameSync(dir, finalDir);
} catch (e) {
  if (existsSync(oldDir)) renameSync(oldDir, finalDir);
  throw e;
}
rmSync(oldDir, { recursive: true, force: true });
dir = finalDir;
console.log(`Zapisano ${dir}: ${Object.values(snap.tables).reduce((n, t) => n + t.length, 0)} wierszy D1, ${snap.tables.backups.length} kopii (${(bytes / 1024 / 1024).toFixed(1)} MB).`);
