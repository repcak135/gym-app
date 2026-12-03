# English Version Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Polski | English switch in Settings; the whole app in English in EN mode; Polish unchanged.

**Architecture:** Language is read synchronously from `localStorage gym.lang` at module load; `S` (the dictionary of the current language) is a plain constant, so any module (components, data helpers, module-level tables) just reads `S.area.key`. Switching language stores the choice and reloads the page (rare action; keeps every module-level table and Dexie live query correct). Exercise names are swapped by a Dexie `reading` hook in EN mode.

**Tech Stack:** React 19, TypeScript, Dexie, Vitest, Playwright. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-03-english-version-design.md`

## Global Constraints

- Polish text moves verbatim (same characters, punctuation, spacing) into `src/i18n/pl/*.ts`.
- English: natural gym English, gender-neutral, en-GB dates, kg.
- Version stays 0.9.x (next: 0.9.25). Backup carries top-level `lang`.
- Existing users stay Polish; new install follows `navigator.language`.
- Never commit `C:\Claude\gym-app-private\`.

## Review Focus

- Existing install, English phone, first start after update → must stay Polish (one-time reload allowed).
- Module-level arrays of labels (options, months) → must show the chosen language.
- Plurals in Polish (1/2/5/12/22 forms) unchanged; English 1 vs other.
- Restoring an old backup without `lang` → language unchanged.
- Exercise objects read in EN mode are never written back with swapped names (only custom exercises are put; guard in hook).

---

### Task 1: i18n core (main session)

**Files:** Create `src/i18n/index.ts`, `src/i18n/plural.ts`, `src/i18n/pl/<area>.ts` + `src/i18n/en/<area>.ts` for areas `common, settings, data, workout, plans, history, exercises`; modify `src/main.tsx`, `src/data/plural.ts`, `src/data/backup.ts`, `src/test/setup` (pin `pl`), `playwright.config.ts` (locale `pl-PL`). Test `src/i18n/i18n.test.ts`.

**Interfaces (produces):**
- `type Lang = 'pl' | 'en'`; `getLang(): Lang`; `setLang(l: Lang): void` (store + reload); `isLang(x: unknown): x is Lang`; `initLang(): Promise<void>` (existing-user check); `locale(): 'pl-PL' | 'en-GB'`.
- `S` — current dictionary: `S.common.save`, functions for params: `S.workout.restEnded(time: string)`.
- `pluralPl(n, one, few, many)`, `pluralEn(n, one, other)` in `src/i18n/plural.ts`.
- Each `en/<area>.ts` is `const en: typeof pl = {...}`; the TS compiler enforces key parity.

- [ ] Tests: default from `navigator.language` (`pl-PL` → pl, `en-US` → en), stored value wins, `initLang` with existing Dexie settings row stores `pl`, backup round-trip of `lang`, parity of PL/EN keys including function arity.
- [ ] Implement, run `npx vitest run src/i18n`, commit.

### Task 2–7: extract strings per area (Gemini, parallel, one owner per file)

Each batch owns a disjoint list of source files and its own `pl/<area>.ts` + `en/<area>.ts`. Rules for the worker: replace every user-visible Polish literal by `S.<area>.<key>`; params as functions; plurals via `pluralPl`/`pluralEn`; dates via `locale()`; no logic changes; no edits outside the owned files; no terminal use.

Areas: settings (Settings, install guide, push, audio, theme, crash, nav, generic sheets), data (backup, cloud, ranking), workout (workout screen, rest, warm-up, progression, summary), plans (plans, templates, sharing, QR), history (history, stats, body, report, badges, motivation, start page), exercises (catalogue screens, labels, picker, import).

- [ ] For each batch: diff review, `npx tsc -b`, `npx vitest run`, commit.

### Task 8: catalogue content in English

- [ ] `src/data/instructions-en.json`: English openGym originals for `og-*` ids whose stored instructions are Polish (script from an openGym checkout), plus Gemini translations for the 46 `x-*` extras.
- [ ] `src/data/tips-en.json`: Gemini translation of `tips-pl.json` + extras' tips.
- [ ] `exercises.ts`: in EN, `pickInstructions` uses originals/`instructions-en`; tips from `tips-en` (lazy); Dexie reading hook swaps `name`/`nameEn` for built-ins; subtitles hidden in EN.
- [ ] Test: EN tip/instruction lookup; hook swap.

### Task 9: changelog EN + Settings switch + e2e

- [ ] `changelog.ts` entries get `en`; WhatsNew/changelog list use it in EN.
- [ ] Settings: first section "Język / Language" Polski | English.
- [ ] `e2e/english.spec.ts` (added to the `mobile` testMatch): switch to English, check Start, Plans, Workout, Stats, Settings headings in English; switch back to Polish.
- [ ] Full `npx vitest run`, `npm run build`, `npx playwright test`.

### Task 10: release 0.9.25

- [ ] Bump version, Polish changelog entry, CLAUDE.md State, commit, push, Actions green, live bundle contains `0.9.25`, English screenshots for the owner.
