# Banana Gym: project guide for Claude

Read this first when you come back to this project after a long break. **Update it with every release** (the "State" section, plus any new rule or decision). Detailed history is in `docs/` and `src/data/changelog.ts`.

## What this is

A private gym-training app for the owner and their friends, on iPhone and Android. It is a free alternative to a paid app (Gym Day) that kept freezing.

- Installable web app (PWA). All data lives in IndexedDB on each phone. No account and no cost. The only server is our Cloudflare Worker (`server/`, free plan, plus D1) for the optional rest-end push, crash reports and the opt-in friends' ranking; it holds no workout data.
- Live at https://repcak135.github.io/gym-app/. Every push to `main` deploys through GitHub Actions (`npm ci`, then vitest, then build with `VITE_BASE=/gym-app/`).
- The repo is public (repcak135/gym-app, AGPL-3.0, because openGym catalogue text is reused). `NOTICE` credits openGym and free-exercise-db.
- The UI is Polish and English (0.9.25). Polish is the source of truth; English is a full translation.

## Stack

React 19 + TypeScript + Vite, `vite-plugin-pwa` (Workbox autoUpdate), HashRouter, Dexie (`src/data/db.ts`), lucide-react, Vitest + fake-indexeddb + jsdom, Playwright.

Lazy-loaded: ExcelJS (report), `qr-scanner`, and the openGym catalogue chunk. The body map uses MIT polygons from react-body-highlighter.

## Commands

- `npm run dev`: preview config "gym-app" in `C:\Claude\.claude\launch.json`, port 5173.
- `npx vitest run`: unit tests, 420+.
- `npm run build`: runs `tsc -b`, then vite.
- `npx playwright test`: e2e tests.
  - The `mobile` project has an explicit `testMatch` list in `playwright.config.ts`. **A new spec must be added there.**
  - Playwright reuses any server already running on :5173.
  - Known flaky e2e tests under load: `exercises.spec` (scroll), `polish.spec` (swipe). They fail on an untouched main too.

## Release rules (always)

1. Version stays **0.9.x**; the owner does not want 1.0 yet. Bump `package.json` (and `src/version.ts` if it is separate) on every user-visible release.
2. Add a Polish, user-friendly entry to `src/data/changelog.ts`, and the same items in English to `src/data/changelog-en.json`. The "Co nowego" sheet shows it once per device (`lastSeenVersion`, device-only setting).
3. Commit as repcak135 with the GitHub noreply address, push to `main`, and confirm the Actions run ends `completed success`.
4. Tell the owner to close and reopen the app twice to get the update.
5. Update the "State" section below.

## Data rules (do not break)

- **Never lose user data.** Schema changes need a new `this.version(n)` in `db.ts`. Never change old versions.
- **Backup** (`src/data/backup.ts`) must include every table and every user-set field.
  - Today it covers: plans, workouts, sets, notes, aliases, body, custom exercises, per-exercise overrides (weightStep, barWeight, measureOverride, userNames), the settings that travel between devices, and the colour theme (top-level `theme`, which lives in localStorage).
  - Device-only fields stay out of the backup: `exerciseDbVersion`, `lastBackupAt`, `backupReminderSnoozedUntil`, `lastSeenVersion`, `restPush`, `pushId`, `pushPromptDone`, `errorReports`, `rankToken`, `rankNick`, `rankSex`, `rankShareWorkouts`, `rankShareBench`, `cloudKey`, `cloudOn`, `cloudLastAt`, `cloudShareStats`, `cloudFingerprint`.
  - A new field means a round-trip test in `backup.test.ts`.
- **The built-in catalogue is re-seeded when `EXERCISE_DB_VERSION`** (in `src/data/exercises.ts`) **is bumped.** User fields such as `userNames` are kept. Bump it when catalogue data changes: names, Polish names, muscles, measures.
- **Plan-change suggestions** use the intended counts `WorkoutExercise.sets`/`warmupSets`, not the completed sets, so finishing a workout early never shrinks the plan.
- **Progression** is per-set "dynamic double progression" (`src/data/setTargets.ts`): +1 rep per set toward the top of the range. At the top, the set gets +weight step and restarts at the bottom of the range. Rep drop-off between sets is not equalized. Too heavy → lighter weight, today's done sets steer the next set, bodyweight past the range → add load, first time → advice only (0.9.29, see the hints audit). RPE is stored as RIR and read relative to the "Jak ciężko trenujesz?" effort setting. Explanations are written in plain language for beginners.

## Exercise catalogue

- **Sources:**
  - free-exercise-db (Unlicense): `exercise-db.json`
  - our extras with `x-` ids: `exercises-extra.json`
  - openGym catalogue text (AGPL): `exercises-og.json`, holding `added`, `polishNames` and `aliases` (names of merged duplicates, by kept id)
- **Duplicates:** `exercise-merged.json` = removed id → kept id (544 since 0.9.24), statically imported as `MERGED_EXERCISES`; `canonicalExerciseId()` in `exercises.ts`. `remapMergedExercises()` re-points sets, plans, live workouts, notes, import aliases, per-exercise settings and the anonymous-stats baseline; it runs on every catalogue re-seed and inside `restoreBackup` (old file or cloud backups). The CSV import (`importHistory.ts`) and old plan links (`planShare.ts`) map old ids too. **To merge more:** add pairs to a reviewed JSON like `scripts/merge-review-2.json`, run `node scripts/merge-exercises.ts`, bump `EXERCISE_DB_VERSION`. Never merge a `BENCH_IDS` id into a non-bench exercise. The owner approves every merge list (doubtful pairs separately).
- **Never use openGym's images or video, nor MuscleWiki content.**
- **Polish:**
  - names: `exercises-og.json` `polishNames` → `Exercise.name` (English kept in `nameEn`)
  - instructions: `instructions-pl.json`, applied only when the step count matches
  - tips: `tips-pl.json`
  - gym slang: `exercise-aka.json`, plus `SLANG` in `exercises.ts`
- **Shoulder heads:** `deltHeads.ts` + `delt-overrides.json`.
- **Timed and distance exercises:** `exercise-measure.json`.

## Platform limits (already researched; do not retry)

- Rest end while the phone is locked: solved with server push (0.9.17, `server/`). A lock-screen countdown stays impossible. iOS plays the beep through the silent switch via `navigator.audioSession`. Android has the experimental "Graj w tle" option.
- iOS: the installed PWA has storage separate from Safari. QR codes must be scanned with the in-app scanner, not the system camera.
- iOS 26 viewport bug: fixed with `html{min-height:calc(100% + env(safe-area-inset-top))}` plus a floating pill nav.
- Native iOS app: rejected for good. Sideloading needs re-signing every 7 days and the paid account costs money.
- Gym Day share links contain no plan data and its API is private, so importing from them is impossible. Gym Day, Strong, Hevy and Lyfta **CSV** import works (`csvImport.ts`).
- No Azure: it is not free for the owner. Any future server goes on Cloudflare Workers Free (D1 + Durable Objects).

## Private files: never commit

- `C:\Claude\gym-app-private\`: the owner's book digest (copyrighted PDF, "Fundamenty Treningu Siłowego"), page renders, branding sketches and ChatGPT images.
- The owner's Gym Day CSV export (in `.gitignore`).
- Template plans use our own wording, inspired by the book; never copy its text.

## How we work

- The owner is a "vibe coder": they judge results visually and talk in Polish. Show results, not diffs. They check Claude; Claude checks the helpers.
- Delegation ladder (see `~/.claude/CLAUDE.md`):
  1. Antigravity (`agy`), launched from the PowerShell tool through `~/.claude/scripts/run-agy.sh`;
  2. Claude helpers: `pomocnik` (Haiku), `wykonawca` (Sonnet);
  3. the main session verifies.
- Keep the main session's context small. Big pieces go to separate sessions; two writers never touch the same files.
- Friends send feedback as screenshots. Most use Android; the owner uses an iPhone.

## Backups of the source

- GitHub: `main` on repcak135/gym-app. Always pushed after a commit.
- Google Drive: the weekly scheduled task `claude-backup-drive` (Sundays 20:00, only while the desktop app is open) zips `C:\Claude` (including this repo and `gym-app-private`) into the Drive folder "Claude backup". Build output (`dist`, `test-results`) is skipped.

## State (update on every release)

- **Current version: 0.9.29** (2026-12-05), catalogue `EXERCISE_DB_VERSION` 9.
- **Hint audit (0.9.29, owner approved 4 fixes):** audit with sources and a before/after scenario table in `docs/superpowers/specs/2026-12-05-hints-audit.md`. `setTargets` now: too heavy (2+ under repsMin, or under and rated hard) → `lighterWeight()` (Epley down to repsMin, floored to the step, ≥1 step lighter; reason `heavy`); bodyweight ≥ repsMax+3 (`BODYWEIGHT_EXTRA`) → add the step as load (reason `load`); optional `today` (completed working sets by index) adjusts set N+1 via `adjustForToday` (too heavy → lighter; hard → last time's result capped by today; under its target → cap at today's set; easy and on target → +1 rep; reason `today`); no history → reason `first` (text only, no "Zastosuj"), later sets follow today's set 1 (`firstTimeAfter`). `isStagnating`: a lighter set = fresh start (the deload hint used to come back right after "Zastosuj −10%"), never for 0 kg; `ExercisePanel` shows stagnation only for rep sets. Dead `suggestProgression`/`progressionText` removed. e2e `hints.spec.ts`.
- **Live ranking + day labels (0.9.28, owner's report):** "dzisiaj/wczoraj/N dni temu" now counts calendar days in local time (`calendarDaysBetween` in `src/pages/backupFormat.ts`; it was 24-hour blocks, so yesterday 16:12 at 09:04 said "dzisiaj"); used by cloud status and backup reminder. `RankingSync` sends a waiting score at once when the app is hidden (iOS stops timers) and fires `gym:rank-sent`; `RankingPage` reloads on that event, on return to the app (after 15 s) and every 60 s while visible. Apple Watch: the rest-end Web Push already mirrors to the Watch (iPhone locked, Watch on the wrist; Watch app › Powiadomienia › Banana Gym › Odzwierciedlaj iPhone'a); nothing to build.
- **CSV import from Strong, Hevy, Lyfta (0.9.27, owner approved "tak zbuduj"):** `parseCsv` in `csvImport.ts` detects the format from the header (`detectFormat`: Hevy `exercise_title`+`start_time`, Strong `exercise name`, Lyfta `exercise`+`set type`+`title`, else Gym Day; `,` or `;` separator). Formats were taken from real exports in public repos (openweight fixtures, strong-statistics, a Lyfta export documented in lukr-99/workout-tracker); made-up samples in `tests/fixtures/{strong,hevy,lyfta}-export*.csv`. Strong weight has no unit in the header and is read as kg (unless `Weight (lbs)`); Hevy prefers `weight_kg`, else `weight_lbs`; warm-ups (Strong Set Order `W`, Hevy `warmup`, Lyfta `WARMUP_SET`) come in as warm-ups; Strong `Rest Timer` rows are skipped; timed sets keep `durationSec`, Hevy distance → `distanceM`. Dedupe is the same `importKey` (`csv|<date text>|<workout name>`). Lyfta's export menu path is not documented publicly; the import screen says "Ustawienia → eksport danych".
- **Gym notes 2026-12-04 (0.9.26):** "Poleć znajomemu" = `src/pages/RecommendPage.tsx`, route `/ustawienia/polec` (row at the top of Ustawienia + link on Start; reuses `ShareLinkPanel` with the app URL `location.origin + location.pathname`, bigger QR via `.recommend .qr`, and `InstallSteps`); owner confirmed "Poleć znajomemu" and the live rest-length change on the iPhone on 2026-12-05. Live-workout rest length: tap "przerwa 2:00" in `ExercisePanel` → `RestEditSheet` → `setExerciseRest()` in `workouts.ts` (superset rest goes on the group's last item; optional "Zapisz też w planie" writes the plan-day item). Owner's "brak opcji zmiany czasu w serii" was read as the rest length, because the timed-set "Czas" field was already editable. Exercise-list view: per-row swap button (`.wl-swap`), same `swapExercise` + refusal when the exercise has completed sets. Import question (Excel from another app): no .xlsx; Strong/Hevy/Lyfta CSV added in 0.9.27.
- **English version (0.9.25):** spec `docs/superpowers/specs/2026-12-03-english-version-design.md`. `src/i18n/`: `lang.ts` (language from `localStorage gym.lang`, read once at load; `setLang` stores and reloads the page; `initLang()` in `main.tsx` before anything opens the DB: an existing install stays `pl`, a new one follows `navigator.language`), `index.ts` exports `S` (texts of the current language; any module may read it, also at top level), dictionaries `pl/<area>.ts` (verbatim Polish) and `en/<area>.ts` (`typeof pl`, so keys must match; `i18n.test.ts` checks parity and no Polish letters in EN). Areas: common, settings, data, workout, plans, history, exercises. **Every new UI text goes into both dictionaries.** Exercise names in EN: a Dexie `reading` hook in `db.ts` swaps `name`/`nameEn` for built-ins (only custom exercises are ever written back whole). EN instructions and tips: lazy `src/data/content-en.json` (openGym English originals for exercises whose catalogue steps are Polish, translations of `tips-pl.json` and the `x-` extras). Changelog: **every release also adds the English items to `src/data/changelog-en.json`** (a test enforces it). Polish gym slang is shown only in Polish (still searchable). The language travels in backups (top-level `lang`; restore screens reload when it changed). Tests pin Polish: `src/test/setup.ts` sets `gym.lang`, Playwright uses `locale: 'pl-PL'`; `e2e/english.spec.ts` runs with `en-US`.
- **Duplicate merge (0.9.24, owner's feedback "wiele takich samych"):** second review, owner-approved list in `scripts/merge-review-2.json`: 165 more merged (72 same Polish name, 61 near-identical names such as "…stojąc", 32 camera-angle/"kontrola formy" copies) and 17 renamed (different movements that shared a Polish name; the 4 doubtful pairs stayed separate with descriptive names, owner's wish). Catalogue now 4566 exercises. Tests in `src/data/mergeExercises.test.ts`, including one on the owner's real Gym Day export (`.local-test/gym-day.csv`, git-excluded, skipped in CI).
- **Cloud backup (0.9.23):** spec `docs/superpowers/specs/2026-11-28-cloud-backup-design.md`, plan `docs/superpowers/plans/2026-11-28-cloud-backup.md`. Ustawienia › Dane › Kopia w chmurze (`src/pages/CloudPage.tsx`, route `/ustawienia/chmura`); `src/cloud/CloudSync.tsx` uploads after a change when no workout runs (10-minute gap); crypto in `src/cloud/crypto.ts` (no imports; the admin scripts run it with Node's TypeScript support). Backup key (BK) wrapped with the password (PBKDF2 with a labelled salt, so a server that sees the login key cannot forge it; min 300k iterations) and with the admin ECDH public key (`VITE_ADMIN_RECOVERY_KEY`/`_KID` in `.env`). Uploads carry `X-Key-Id`; a stale phone gets 409 and switches cloud off locally. Password change sends `pwWrapped` in the same request (atomic). Server: R2 bucket `banana-gym-backups`, D1 migration `0003`, caps in `server/src/cloud.ts` (free tier: never exceed). Device-only: `cloudKey`, `cloudOn`, `cloudLastAt`, `cloudShareStats`, `cloudFingerprint` (+ `localStorage gym.cloudStatsBaseline`). **Admin:** `node server/admin-recover.mjs <nick>` (friend lost the password: shows the last backup date, asks "tak", prints a one-time temporary password; private key in `C:\Claude\gym-app-private\banana-admin-recovery.json`, never commit or upload anywhere but the Drive backup); `node server/admin-snapshot.mjs` (server copy into `gym-app-private\server-snapshot\`). The Sunday Drive backup task runs it as step 0 (added 2026-11-28 in `~/.claude/scheduled-tasks/claude-backup-drive/SKILL.md`; on failure it continues). The snapshot leaves out sessions and the admin-wrapped keys, because it sits next to the admin private key on Drive. Security review before release found and fixed: login-key/wrap-key confusion, stale-key uploads, parallel-upload cap bypass.
- **DOTS help (0.9.22):** round "i" next to the bench heading opens `src/ranking/DotsHelpSheet.tsx` (same style as `ProgressionHelpSheet`; example computed live with `dots()`). Owner confirmed on the iPhone on 2026-11-28 that the ranking works ("ranking na telefonie działa").
- **Ranking change (0.9.21, owner's feedback):** Tydzień | Miesiąc only for "Treningi"; the bench is an all-time record (`records` table, migration `0002`, payload `benchBest`), each set scored with the Ciało weight of its day (`bodyWeightAt` in `src/ranking/scores.ts`). `GET /ranking` returns `{week:{workouts}, month:{workouts}, bench}` plus empty `week.bench`/`month.bench` for 0.9.20 apps. Owner joined on the iPhone and confirmed both tables on 2026-11-28.
- **Friends' ranking + accounts (0.9.20):** spec `docs/superpowers/specs/2026-11-27-ranking-design.md`. Statystyki › Ranking znajomych (`src/pages/RankingPage.tsx`), Ustawienia › Konto (`src/ranking/AccountSection.tsx`), `src/ranking/RankingSync.tsx` (mounted in App) resends scores whenever the live data differs from the last successful send (`localStorage gym.rankLastSent`). DOTS in `src/data/dots.ts`; bench = `BENCH_IDS` in `src/ranking/scores.ts` (flat barbell only). Password: PBKDF2-SHA-256 300k on the phone (`src/ranking/account.ts` = `server/admin-lib.mjs`), server stores SHA-256(serverSalt:key); sessions stored hashed; `rankToken`/`rankNick`/`rankSex`/`rankShare*` are device-only. Worker routes in `server/src/accounts.ts`, D1 database `banana-gym` (id in `wrangler.toml`, migrations in `server/migrations/`, tests run the real SQL on `node:sqlite`). Admin (token in `C:\Claude\gym-app-private\admin-token.txt` = Cloudflare secret `ADMIN_TOKEN`, never commit): `node server/admin-reset.mjs <nick>` prints a one-time temporary password (member must change it at login); `node server/admin-remove.mjs <nick>`. Read D1: `cd server; npx wrangler d1 execute banana-gym --remote --command "SELECT nick, share_workouts, share_bench FROM members"`. New migration: add `server/migrations/000N_*.sql`, then `npx wrangler d1 migrations apply banana-gym --remote`. Optional `JOIN_CODE` secret makes joining need a code.
- **Crash reports (0.9.19) — check them when you start a session:** `node server/read-errors.mjs [limit]` prints the newest reports (it reads the token from `C:\Claude\gym-app-private\errors-token.txt`; the same value is the Cloudflare secret `ERRORS_TOKEN`; never commit it). The app (`src/errors/reporter.ts`) sends on `CrashScreen`, `window` error and `unhandledrejection`: version, message (≤500), first 6 stack lines (≤2 KB), hash path and URLs without `?query`, a coarse device string, time. Max 1 per minute per device, an identical message once per session. Ustawienia › Dane › "Wysyłaj raporty błędów", on by default, device-only `errorReports`. Worker: `POST /errors` (app origins, 4 KB, 10/min per IP kept in memory only), one `ErrorLog` Durable Object keeps the newest 500 or 30 days; `GET /errors` needs `Authorization: Bearer <token>`.
- **Push on by default (0.9.18, owner's wish):** browsers allow the permission prompt only after a tap, so `src/push/PushPrompt.tsx` asks once on the workout screen, only in the installed app: "Powiadomienie o końcu przerwy?" Włącz / Nie teraz. The answer is the device-only `pushPromptDone`.
- **Rest-end push (0.9.17):** opt-in switch "Powiadomienie przy zablokowanym ekranie" (Ustawienia › Koniec przerwy, off by default). `src/push/RestPush.tsx` (mounted once in App) sends `/schedule` with `keepalive` on hide/pagehide while a rest runs and `/cancel` on show; `public/push-sw.js` is imported into the Workbox SW (`workbox.importScripts`) and shows the notification. Worker in `server/` (see its README): one SQLite Durable Object per device id, alarm at `endsAt`, own VAPID + aes128gcm code, push-host allowlist, CORS for the app only. Live at https://banana-gym-push.banana-gym-push.workers.dev on the owner's Cloudflare account (wrangler logged in on this PC). Public config in `.env`; the VAPID private key is only a Cloudflare secret (a copy in `gym-app-private\vapid-private.json`, never commit). `restPush`/`pushId` are device-only (not in backups). Spike 2026-11-27: 7/7 locks on the owner's iPhone delivered `/schedule` within 0.41 s, so the hide/show design shipped (no fallback). Owner confirmed on 2026-11-27 that the notification arrives on the locked iPhone.
- **0.9.10–0.9.14 (owner's gym feedback):** sets start as last time, the progression target is only a suggestion with a "Zastosuj" button (never auto-applied); iPhone audio uses the 'ambient' session and no audio at all when the preset is silent (it paused Spotify), 'playback' only with "Graj przy wyciszonym iPhonie"; `GlobalRest` shows the rest bar on every screen and a green "Koniec przerwy +m:ss" bar (`restEndedAt`) until the next set; `CrashScreen` + an index.html fallback replace blank screens; a 0-wide pager while hidden saved `currentIndex = NaN` and crashed the workout (guarded in 3 places).
- **Lesson:** iPhone web apps cannot vibrate and cannot show a lock-screen timer (owner declined the Shortcuts workaround: too many taps).
- **Exercise names (0.9.9):** a built-in exercise's `name` is Polish when one exists; the English original is in `nameEn` (shown smaller underneath, searchable, matched by the CSV import). Swapped in `fromDb` after delts/measure/aka, which key on the English name. e2e specs use the Polish names.
- **Done:** plans, live workout, history, stats + body map, body measurements, backup/restore (including the theme), plan and exercise sharing (link/QR), Excel report, Gym Day CSV import, motivation (weekly goal, streak, badges, yearly calendar), per-set progression, supersets (one rest per round, set on the last item), timed and distance exercises, warm-up generator ("Dobierz rozgrzewkę"), templates, shoulder heads, colour themes, gym slang search, consistency audits, gender-neutral wording.
- **Polish content:** every catalogue exercise has a Polish name and Polish instructions. Tips: 482 exercises (the popular strength ones). Olympic lifts use Polish terms: zarzut = clean, wybicie = jerk, rwanie = snatch, podrzut = clean and jerk.
- **Copy rule:** gender-neutral Polish. Use imperatives or impersonal forms, never "zrobiłeś", "dałbyś", "gotowy".
- **Open, waiting on the owner:** private body progress photos (deferred; remind them); the owner's iPhone check of the cloud backup ("Ostatnia kopia w chmurze") and the Cloudflare billing notification at 0.01 USD (asked 2026-11-28, reminded); a nicer address such as banana-gym.pages.dev (postponed; a move means reinstall + backup/restore for everyone, so do it once, with a notice on the old URL).
