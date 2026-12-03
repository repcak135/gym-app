# English version: design (2026-12-03)

## Why

Banana Gym is used by the owner and friends. Some friends (and future users) do not read Polish. The UI has been Polish-only; the English version was postponed only to save tokens and is now done on Google's Antigravity quota.

## Goals

- Settings › first section "Język / Language": Polski | English. Switching changes the whole app at once, no reload.
- Everything the user sees is in English in EN mode: screens, sheets, toasts, plurals, dates, the Excel report, plan templates, muscle and equipment names, badges, the "Co nowego" sheet (new entries), exercise names, instructions and tips.
- English is natural (gym vocabulary, not word-for-word) and gender-neutral.
- Polish looks exactly as today: every Polish string moves verbatim into the Polish dictionary.

## Non-goals

- Other languages. Translated gym slang search (Polish slang stays searchable in both modes).
- Translating user data (plan names, notes, custom exercises).
- Translating server-side admin scripts.

## Decisions (owner, 2026-12-03)

- **Default language:** existing users stay Polish. A new install (no settings row in Dexie) follows the phone: `navigator.language` starting with `pl` → Polish, anything else → English. Always changeable in Settings.
- **Backup:** the language travels in the backup (top-level `lang`, like `theme`), restored on import.

## Approaches considered

1. **Own tiny i18n module (picked).** `src/i18n/`: `pl/*.ts` dictionaries are the source of truth, `en/*.ts` must have the same keys (TypeScript `typeof` check), `t(key, params)` + `useT()` hook, plurals through `Intl.PluralRules`. No new dependency, tree-shaken, the store is one module-level variable plus a subscriber list (re-render on switch).
2. i18next + react-i18next: mature, but ~40 KB and runtime JSON with no compile-time key check; nothing here needs its extras.
3. Two separate builds (/pl, /en): breaks the single-PWA install and the shared IndexedDB; rejected.

## Design

- **Storage:** `localStorage gym.lang` (`'pl' | 'en'`), read synchronously at start (no flash). If missing, `initLang()` in `main.tsx` runs before the first render: an existing Dexie `settings` row → `pl` (stored); otherwise phone language (stored).
- **Dictionaries:** split by area (`common`, `workout`, `plans`, `history`, `stats`, `settings`, `exercises`, ...), so parallel workers never edit the same file. Plural entries are `{ one, few, many }` in Polish and `{ one, other }` in English; `src/data/plural.ts` helpers become language-aware.
- **Dates/numbers:** locale `pl-PL` / `en-GB` (day-month order, 24 h, kg) for `Intl`; hand-written Polish month/day name arrays move to the dictionaries.
- **Exercise catalogue in EN mode:** name = `nameEn` (Polish name not shown under it; search still matches both). Instructions: free-exercise-db originals (already English); the 761 openGym exercises whose stored instructions are Polish get the English originals from the openGym checkout (`instructions-en.json`, lazy chunk like `instructions-pl.json`); the 46 `x-` extras get translated instructions. Tips: `tips-en.json` (translated from `tips-pl.json`, lazy-loaded only in EN).
- **Changelog:** entries get an optional `en` text; the full history is translated so the "Co nowego" sheet and the changelog list read in English.
- **Tests:** vitest setup and Playwright pin Polish (`gym.lang = 'pl'`, locale `pl-PL`) so all existing tests keep checking the Polish UI unchanged. New: dictionary key parity test (every PL key exists in EN, same params), language default/backup round-trip tests, and an e2e spec that switches to English and checks several screens.

## Left to the builder

Key naming inside each area; which hard-coded strings in `.ts` data helpers (templates, badges, report) get keys vs. per-language tables.
