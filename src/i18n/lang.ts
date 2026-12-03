// The app language. Read synchronously at module load (localStorage), so every module, including
// module-level label tables, sees the right language. Switching stores the choice and reloads.
import Dexie from 'dexie';

export type Lang = 'pl' | 'en';
export const LANG_KEY = 'gym.lang';

export function isLang(v: unknown): v is Lang {
  return v === 'pl' || v === 'en';
}

export function phoneLang(nav: { language?: string } | undefined = globalThis.navigator): Lang {
  return (nav?.language ?? '').toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

export function storedLang(): Lang | null {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

/** Stores the choice without reloading (backup restore, first start). */
export function storeLang(l: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, l);
  } catch {
    /* private mode: stays for this session only */
  }
}

/** The language this page was loaded with. */
export const LANG: Lang = storedLang() ?? phoneLang();

export function getLang(): Lang {
  return LANG;
}

/** The user's choice: stored, else the loaded language. */
export function chosenLang(): Lang {
  return storedLang() ?? LANG;
}

export function locale(): 'pl-PL' | 'en-GB' {
  return LANG === 'pl' ? 'pl-PL' : 'en-GB';
}

/** True when the stored choice differs from the loaded one (a reload applies it). */
export function langPendingReload(): boolean {
  const s = storedLang();
  return s !== null && s !== LANG;
}

/** Settings switch: store and reload, so all text (and exercise names) switch at once. */
export function setLang(l: Lang): void {
  storeLang(l);
  if (l !== LANG) location.reload();
}

/**
 * First start of this version: a phone that already has app data (an existing user) stays Polish;
 * a new install keeps the phone language. Returns true when a reload is needed.
 */
export async function initLang(dbName = 'gym-app'): Promise<boolean> {
  if (storedLang()) return false;
  let existing = false;
  try {
    existing = await Dexie.exists(dbName);
  } catch {
    /* no IndexedDB: treat as new */
  }
  const l: Lang = existing ? 'pl' : phoneLang();
  storeLang(l);
  return l !== LANG;
}
