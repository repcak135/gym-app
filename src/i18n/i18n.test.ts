import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { DICTS } from './index';
import { chosenLang, initLang, LANG_KEY, phoneLang, storedLang } from './lang';
import { pluralEn, pluralPl } from './plural';

type Tree = Record<string, unknown>;

function compare(pl: Tree, en: Tree, path: string, out: string[]) {
  for (const k of new Set([...Object.keys(pl), ...Object.keys(en)])) {
    const p = pl[k];
    const e = en[k];
    const at = `${path}.${k}`;
    if (typeof p !== typeof e) out.push(`${at}: ${typeof p} vs ${typeof e}`);
    else if (typeof p === 'function' && (p as () => void).length !== (e as () => void).length) out.push(`${at}: arity`);
    else if (k === 'confirmWords') continue; // accepted typed words: any number per language
    else if (p && typeof p === 'object') compare(p as Tree, e as Tree, at, out);
  }
}

function strings(t: unknown, path: string, out: [string, string][]) {
  if (typeof t === 'string') out.push([path, t]);
  else if (Array.isArray(t)) t.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (t && typeof t === 'object') for (const [k, v] of Object.entries(t)) strings(v, `${path}.${k}`, out);
}

describe('dictionaries', () => {
  it('English has exactly the Polish keys, kinds and parameters', () => {
    const problems: string[] = [];
    compare(DICTS.pl as unknown as Tree, DICTS.en as unknown as Tree, '', problems);
    expect(problems).toEqual([]);
  });

  it('English texts are filled in and contain no Polish letters', () => {
    const all: [string, string][] = [];
    strings(DICTS.en, 'en', all);
    expect(all.filter(([, v]) => v.trim() === '').map(([k]) => k)).toEqual([]);
    // Proper names may keep Polish letters: the language switch and the book title.
    const allowed = new Set(['en.settings.language.title', 'en.plans.tpl.credit']);
    expect(all.filter(([k, v]) => /[ąćęłńóśźż]/i.test(v) && !allowed.has(k)).map(([k]) => k)).toEqual([]);
  });

  it('plural labels read naturally in both languages', () => {
    expect([1, 2, 5, 12, 22].map((n) => DICTS.pl.common.workouts(n))).toEqual([
      '1 trening', '2 treningi', '5 treningów', '12 treningów', '22 treningi',
    ]);
    expect([0, 1, 2].map((n) => DICTS.en.common.workouts(n))).toEqual(['0 workouts', '1 workout', '2 workouts']);
    expect(pluralPl(3, 'a', 'b', 'c')).toBe('b');
    expect(pluralEn(1.5, 'set', 'sets')).toBe('sets');
  });
});

describe('language choice', () => {
  afterEach(async () => {
    localStorage.setItem(LANG_KEY, 'pl');
    await Dexie.delete('lang-test-db');
  });

  it('follows the phone language', () => {
    expect(phoneLang({ language: 'pl-PL' })).toBe('pl');
    expect(phoneLang({ language: 'pl' })).toBe('pl');
    expect(phoneLang({ language: 'en-US' })).toBe('en');
    expect(phoneLang({ language: 'de-DE' })).toBe('en');
    expect(phoneLang({})).toBe('en');
  });

  it('a stored choice wins and is kept', async () => {
    localStorage.setItem(LANG_KEY, 'en');
    expect(await initLang('lang-test-db')).toBe(false); // already chosen: nothing to decide
    expect(storedLang()).toBe('en');
    expect(chosenLang()).toBe('en');
  });

  it('an existing user (database already there) stays Polish', async () => {
    const d = new Dexie('lang-test-db');
    d.version(1).stores({ t: 'id' });
    await d.open();
    d.close();
    localStorage.removeItem(LANG_KEY);
    expect(await initLang('lang-test-db')).toBe(false);
    expect(storedLang()).toBe('pl');
  });

  it('a new install stores the phone language', async () => {
    localStorage.removeItem(LANG_KEY);
    await initLang('lang-test-db');
    expect(storedLang()).toBe(phoneLang());
  });
});

describe('English exercise content', () => {
  it('built-in names swap, custom ones stay', async () => {
    const { englishNames } = await import('../data/db');
    const built = { id: 'a', name: 'Wyciskanie', nameEn: 'Bench Press' } as never;
    expect(englishNames(built)).toMatchObject({ name: 'Bench Press', nameEn: 'Wyciskanie' });
    const own = { id: 'c', name: 'Moje', custom: true } as never;
    expect(englishNames(own)).toBe(own);
  });

  it('English steps replace Polish ones even when the step count differs', async () => {
    const { pickInstructions, loadEnglishContent } = await import('../data/exercises');
    const ex = { id: 'og-0002', instructions: ['Stań', 'Pochyl', 'Wróć', 'Powtórz', 'Dalej'] };
    const en = await loadEnglishContent();
    expect(en.instructions['og-0002'][0]).toMatch(/^Stand/);
    expect(pickInstructions(ex, { 'og-0002': ['One', 'Two'] }, false)).toEqual(['One', 'Two']);
    expect(pickInstructions(ex, { 'og-0002': ['One', 'Two'] }, true)).toEqual(ex.instructions);
    expect(en.tips['Barbell_Bench_Press_-_Medium_Grip'].length).toBeGreaterThan(0);
  });
});
