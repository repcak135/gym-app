import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';

import { filterExercises, getRecentExerciseIds, isAdvanced, isExactName } from '../data/exercises';
import type { Exercise } from '../data/types';
import { useScopedExercises, useUsedIds, type Scope } from './useExerciseScope';

/** State of the shared exercise toolbar (`ExerciseFinder`). */
export interface FinderState {
  query: string;
  muscle: string | null;
  equipment: string | null;
  scope: Scope;
  /** "Zaawansowane" are listed too (only matters in the scope "all"). */
  advanced: boolean;
}

/**
 * How the result is split: 'classic' = classics only, 'all' = classics then advanced,
 * 'advancedOnly' = no classic matches, so the advanced ones show at once, 'plain' = Moje / Używane.
 */
export interface ExerciseSplit {
  mode: 'classic' | 'all' | 'advancedOnly' | 'plain';
  classicCount: number;
  advancedCount: number;
}

export const EMPTY_FINDER: FinderState = { query: '', muscle: null, equipment: null, scope: 'all', advanced: false };

export function isFinderFiltered(s: FinderState): boolean {
  return !!(s.query || s.muscle || s.equipment) || s.scope !== 'all';
}

/** Filtered list for the toolbar state, plus "Ostatnio używane" (only when nothing is filtered). */
export function useExerciseFinder(all: Exercise[] | undefined, s: FinderState) {
  const pool = useScopedExercises(all, s.scope);
  const recentIds = useLiveQuery(() => getRecentExerciseIds(8), []);
  const isFiltered = isFinderFiltered(s);
  const usedIds = useUsedIds();
  const matching = useMemo(
    () =>
      filterExercises(pool, {
        query: s.query || undefined,
        muscle: s.muscle ?? undefined,
        equipment: s.equipment ?? undefined,
        classicsFirst: s.scope === 'all',
      }),
    [pool, s.query, s.muscle, s.equipment, s.scope],
  );
  // Friends' feedback: a search drowned in odd variations. Classics (and whatever the user has used,
  // created or typed by its exact name) come first; the rest waits behind "Zaawansowane".
  const { filtered, classicCount, split } = useMemo(() => {
    if (s.scope !== 'all') {
      const split: ExerciseSplit = { mode: 'plain', classicCount: matching.length, advancedCount: 0 };
      return { filtered: matching, classicCount: matching.length, split };
    }
    const classic: Exercise[] = [];
    const advanced: Exercise[] = [];
    for (const e of matching) (isAdvanced(e, usedIds) && !isExactName(e, s.query) ? advanced : classic).push(e);
    const mode = classic.length === 0 ? 'advancedOnly' : s.advanced ? 'all' : 'classic';
    const split: ExerciseSplit = { mode, classicCount: classic.length, advancedCount: advanced.length };
    return { filtered: mode === 'classic' ? classic : [...classic, ...advanced], classicCount: classic.length, split };
  }, [matching, usedIds, s.scope, s.advanced, s.query]);
  const recent = useMemo(() => {
    if (!all || !recentIds || isFiltered) return [];
    const byId = new Map(all.map((e) => [e.id, e]));
    return recentIds.map((id) => byId.get(id)).filter((e): e is Exercise => !!e);
  }, [all, recentIds, isFiltered]);
  return { filtered, recent, isFiltered, classicCount, split };
}
