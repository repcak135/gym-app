// Texts of the current language: `S.area.key` (strings) or `S.area.key(params)` (functions).
import { LANG } from './lang';
import plCommon from './pl/common';
import plSettings from './pl/settings';
import plData from './pl/data';
import plWorkout from './pl/workout';
import plPlans from './pl/plans';
import plHistory from './pl/history';
import plExercises from './pl/exercises';
import enCommon from './en/common';
import enSettings from './en/settings';
import enData from './en/data';
import enWorkout from './en/workout';
import enPlans from './en/plans';
import enHistory from './en/history';
import enExercises from './en/exercises';

export const DICTS = {
  pl: { common: plCommon, settings: plSettings, data: plData, workout: plWorkout, plans: plPlans, history: plHistory, exercises: plExercises },
  en: { common: enCommon, settings: enSettings, data: enData, workout: enWorkout, plans: enPlans, history: enHistory, exercises: enExercises },
};

export type Strings = (typeof DICTS)['pl'];

/** The texts of the language this page was loaded with. */
export const S: Strings = DICTS[LANG];

export { getLang, setLang, locale, isLang, storeLang, langPendingReload, initLang, type Lang } from './lang';
export { pluralPl, pluralEn } from './plural';
