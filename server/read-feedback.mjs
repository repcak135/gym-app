// Prints the newest in-app feedback ("Zgłoś błąd lub pomysł", 0.9.39) and downloads its pictures and
// screen recordings into C:\Claude\gym-app-private\feedback\<id>\ (never commit them):
//   node server/read-feedback.mjs [limit]
//   node server/read-feedback.mjs --delete <id>     (removes one item and its files from the server)
// Same token as read-errors.mjs: $ERRORS_TOKEN or C:\Claude\gym-app-private\errors-token.txt (never in git).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_BASE = 'https://banana-gym-push.banana-gym-push.workers.dev';
const token = process.env.ERRORS_TOKEN ?? readFileSync(new URL('../../gym-app-private/errors-token.txt', import.meta.url), 'utf8').trim();
const auth = { Authorization: `Bearer ${token}` };
const OUT = fileURLToPath(new URL('../../gym-app-private/feedback/', import.meta.url));

if (process.argv[2] === '--delete') {
  const id = String(process.argv[3] ?? '');
  if (!/^[0-9a-f]{32}$/.test(id)) {
    console.error('Podaj id (32 znaki hex).');
    process.exit(1);
  }
  const res = await fetch(`${URL_BASE}/feedback/${id}`, { method: 'DELETE', headers: auth });
  console.log(res.status === 204 ? 'Usunięto.' : `HTTP ${res.status}`);
  process.exit(res.ok ? 0 : 1);
}

const limit = Number(process.argv[2] ?? 20);
const res = await fetch(`${URL_BASE}/feedback?limit=${limit}`, { headers: auth });
if (!res.ok) {
  console.error(`HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}
// Texts come from the internet: never let them drive the terminal (escape sequences).
const clean = (v) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '?');
const KIND = { bug: 'BŁĄD', idea: 'POMYSŁ', other: 'INNE' };
const items = await res.json();
if (!items.length) console.log('Brak zgłoszeń.');
for (const it of items) {
  const id = String(it.id);
  if (!/^[0-9a-f]{32}$/.test(id)) continue;
  console.log(`${KIND[it.kind] ?? 'INNE'}  ${new Date(Number(it.receivedAt) || 0).toISOString()}  v${clean(it.version)}  ${clean(it.device)}  ${clean(it.lang)}  ekran: ${clean(it.screen)}`);
  console.log(`  id: ${id}   kontakt: ${clean(it.contact) || '(nie podano)'}`);
  console.log(String(it.text ?? '').split(/\r?\n/).map((l) => `    ${clean(l)}`).join('\n'));
  for (const f of it.files ?? []) {
    const ext = /^(jpg|png|webp|mp4|webm|mov)$/.test(String(f.ext)) ? f.ext : 'bin';
    const n = Number(f.n);
    const dir = `${OUT}${id}`;
    const path = join(dir, `${n}.${ext}`);
    if (!existsSync(path)) {
      const r = await fetch(`${URL_BASE}/feedback/${id}/file/${n}`, { headers: auth });
      if (!r.ok) {
        console.log(`    [plik ${n}: HTTP ${r.status}]`);
        continue;
      }
      mkdirSync(dir, { recursive: true });
      writeFileSync(path, Buffer.from(await r.arrayBuffer()));
    }
    console.log(`    [${f.kind === 'video' ? 'nagranie' : 'zdjęcie'}] ${path} (${Math.round(Number(f.size) / 1024)} KB)`);
  }
  console.log();
}
