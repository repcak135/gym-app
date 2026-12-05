// Prints the newest import samples (export files the app did not recognise):
//   node server/read-import-samples.mjs [limit]
// Same token as read-errors.mjs: $ERRORS_TOKEN or C:\Claude\gym-app-private\errors-token.txt (never in git).
// Build a parser for any new format (src/data/csvImport.ts, made-up fixture in tests/fixtures), then release.
import { readFileSync } from 'node:fs';

const URL_BASE = 'https://banana-gym-push.banana-gym-push.workers.dev';
const token = process.env.ERRORS_TOKEN ?? readFileSync(new URL('../../gym-app-private/errors-token.txt', import.meta.url), 'utf8').trim();
const limit = Number(process.argv[2] ?? 20);

const res = await fetch(`${URL_BASE}/import-samples?limit=${limit}`, { headers: { Authorization: `Bearer ${token}` } });
if (!res.ok) {
  console.error(`HTTP ${res.status}: ${await res.text()}`);
  process.exit(1);
}
// Samples come from the internet: never let them drive the terminal (escape sequences).
const clean = (v) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, '?');
const samples = await res.json();
if (!samples.length) console.log('Brak próbek.');
for (const s of samples) {
  console.log(`#${Number(s.id)}  ${new Date(Number(s.receivedAt) || 0).toISOString()}  v${clean(s.version)}  ${clean(s.kind)}  aplikacja: ${clean(s.app) || '(nie podano)'}`);
  console.log(String(s.sample ?? '').split(/\r?\n/).map((l) => `    ${clean(l)}`).join('\n'));
  console.log();
}
