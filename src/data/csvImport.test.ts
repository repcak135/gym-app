import sample from '../../tests/fixtures/sample-export.csv?raw';
import hevy from '../../tests/fixtures/hevy-export.csv?raw';
import hevyLbs from '../../tests/fixtures/hevy-export-lbs.csv?raw';
import lyfta from '../../tests/fixtures/lyfta-export.csv?raw';
import strong from '../../tests/fixtures/strong-export.csv?raw';
import strongSemi from '../../tests/fixtures/strong-export-semicolon.csv?raw';
import { describe, expect, it } from 'vitest';
import { groupWorkouts, ImportFormatError, matchExercises, matchScore, parseCsv, splitCsv } from './csvImport';
import rawDb from './exercise-db.json';

const exercises = (rawDb as { id: string; name: string }[]).map((e) => ({ id: e.id, name: e.name }));
const idOf = (name: string) => exercises.find((e) => e.name === name)!.id;

describe('parseCsv', () => {
  it('skips impossible dates instead of rolling them into the next month', () => {
    const head = strong.split('\n')[0];
    const csv = `${head}\n2025-02-31 18:05:00,"A",1h,"Bench Press (Barbell)",1,60,8,0,0,,,\n2025-02-28 18:05:00,"A",1h,"Bench Press (Barbell)",1,60,8,0,0,,,\n2026-03-29 02:30:00,"A",1h,"Bench Press (Barbell)",1,60,8,0,0,,,\n`;
    const p = parseCsv(csv);
    expect(p.rows.map((r) => r.date)).toEqual(['2025-02-28 18:05:00', '2026-03-29 02:30:00']);
    expect(p.skipped).toBe(1);
  });

  it('reads the export with BOM, CRLF, a blank line, quotes and an empty reps cell', () => {
    const { rows, skipped } = parseCsv(sample);
    expect(rows).toHaveLength(12);
    expect(skipped).toBe(1);
    expect(rows[0]).toMatchObject({
      date: '2026-03-02 18:05:00',
      workoutName: 'Push A',
      exercise: 'Dumbbell Bench Press',
      set: 1,
      weight: 20,
      reps: 10,
    });
    expect(rows[0].startedAt).toBe(new Date(2026, 2, 2, 18, 5, 0).getTime());
    expect(rows.find((r) => r.exercise.startsWith('Curl'))!.exercise).toBe('Curl, Hammer Style');
    expect(rows.filter((r) => r.exercise === 'Wiosło Krzywe')).toHaveLength(3); // trailing space trimmed
  });

  it('converts lbs to kg', () => {
    const squat = parseCsv(sample).rows.filter((r) => r.exercise === 'Barbell Squat');
    expect(squat[0].weight).toBe(61.23);
    expect(squat[1].weight).toBe(60);
  });

  it('rejects a file without the expected columns', () => {
    expect(() => parseCsv('a,b,c\n1,2,3\n')).toThrow(ImportFormatError);
  });

  it('handles escaped quotes', () => {
    expect(splitCsv('a,"b ""x"", c"\n')).toEqual([['a', 'b "x", c']]);
  });
});

describe('Strong format', () => {
  const p = parseCsv(strong);
  it('is detected; Rest Timer is neither a row nor skipped', () => {
    expect(p.format).toBe('strong');
    expect(p.rows).toHaveLength(9);
    expect(p.skipped).toBe(0);
  });
  it('reads warm-up, timed set and quoted name with a comma', () => {
    expect(p.rows.filter((r) => r.warmup)).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ exercise: 'Bench Press (Barbell)', weight: 40, reps: 10, warmup: true });
    expect(p.rows[0].startedAt).toBe(new Date(2026, 2, 2, 18, 5, 0).getTime());
    const plank = p.rows.find((r) => r.exercise === 'Plank')!;
    expect(plank).toMatchObject({ reps: 0, durationSec: 60 });
    expect(p.rows.some((r) => r.exercise === 'Row, Seated (Cable)')).toBe(true);
  });
  it('groups into 3 workouts', () => {
    const ws = groupWorkouts(p.rows);
    expect(ws.map((w) => w.name)).toEqual(['Push A', 'Pull A', 'Legs A']);
    expect(ws.map((w) => w.rows.length)).toEqual([4, 3, 2]);
  });
});

describe('Strong format with semicolons', () => {
  const p = parseCsv(strongSemi);
  it('is parsed', () => {
    expect(p.format).toBe('strong');
    expect(p.rows).toHaveLength(3);
    expect(p.skipped).toBe(0);
    expect(p.rows[1].weight).toBe(62.5);
    expect(p.rows[0].warmup).toBe(true);
    expect(p.rows[2]).toMatchObject({ exercise: 'Plank', durationSec: 60 });
    expect(groupWorkouts(p.rows)).toHaveLength(1);
  });
});

describe('Hevy format', () => {
  const p = parseCsv(hevy);
  it('is detected with the right counts', () => {
    expect(p.format).toBe('hevy');
    expect(p.rows).toHaveLength(9);
    expect(p.skipped).toBe(0);
  });
  it('parses the date as local time', () => {
    expect(p.rows[0].startedAt).toBe(new Date(2025, 5, 30, 19, 56).getTime());
    expect(p.rows[0].date).toBe('30 Jun 2025, 19:56');
  });
  it('reads warm-up, timed set and running distance', () => {
    expect(p.rows.filter((r) => r.warmup)).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ weight: 40, reps: 10, warmup: true });
    expect(p.rows.find((r) => r.exercise === 'Plank')).toMatchObject({ reps: 0, durationSec: 45 });
    expect(p.rows.find((r) => r.exercise === 'Running')).toMatchObject({ distanceM: 2500, durationSec: 900 });
  });
  it('groups into 3 workouts', () => {
    const ws = groupWorkouts(p.rows);
    expect(ws).toHaveLength(3);
    expect(ws[0].importKey).toBe('csv|30 Jun 2025, 19:56|Push A');
  });
  it('converts weight_lbs to kg', () => {
    const l = parseCsv(hevyLbs);
    expect(l.format).toBe('hevy');
    expect(l.rows).toHaveLength(3);
    expect(l.rows[1].weight).toBe(61.23);
    expect(l.rows[0]).toMatchObject({ weight: 43.09, warmup: true });
  });
});

describe('Lyfta format', () => {
  const p = parseCsv(lyfta);
  it('is detected despite the leading space in the header', () => {
    expect(p.format).toBe('lyfta');
    expect(p.rows).toHaveLength(9);
    expect(p.skipped).toBe(0);
  });
  it('reads warm-up, bodyweight and timed plank', () => {
    expect(p.rows.filter((r) => r.warmup)).toHaveLength(1);
    expect(p.rows[0]).toMatchObject({ weight: 30, reps: 12, warmup: true });
    expect(p.rows[0].startedAt).toBe(new Date(2026, 6, 13, 7, 30, 19).getTime());
    expect(p.rows.find((r) => r.exercise === 'Push-Up')).toMatchObject({ weight: 0, reps: 15 });
    expect(p.rows.find((r) => r.exercise === 'Plank')).toMatchObject({ weight: 0, reps: 0, durationSec: 75 });
  });
  it('groups into 2 workouts', () => {
    expect(groupWorkouts(p.rows).map((w) => w.rows.length)).toEqual([5, 4]);
  });
});

describe('groupWorkouts', () => {
  it('one workout per Date + name, oldest first, stable keys', () => {
    const ws = groupWorkouts(parseCsv(sample).rows);
    expect(ws.map((w) => w.name)).toEqual(['Push A', 'Pull A', 'Legs A']);
    expect(ws[0].importKey).toBe('csv|2026-03-02 18:05:00|Push A');
    expect(ws.map((w) => w.rows.length)).toEqual([4, 5, 3]);
  });
});

describe('matchExercises', () => {
  it('alias first, then case-insensitive exact, then fuzzy, else none', () => {
    const custom = { id: 'custom-1', name: 'Wiosło Krzywe' };
    const list = [...exercises, custom];
    const m = matchExercises(
      ['Wide Grip Lat Pull Down', 'dumbbell bench press', 'Rotatory', 'Ferrari', 'Wiosło Krzywe'],
      list,
      [{ sourceName: 'Rotatory', exerciseId: idOf('Leg Extensions') }],
    );
    expect(m[0]).toMatchObject({ how: 'fuzzy', exerciseId: idOf('Wide-Grip Lat Pulldown'), score: 1 });
    expect(m[1]).toMatchObject({ how: 'exact', exerciseId: idOf('Dumbbell Bench Press') });
    expect(m[2]).toMatchObject({ how: 'alias', exerciseId: idOf('Leg Extensions') });
    expect(m[3]).toMatchObject({ how: 'none', exerciseId: null });
    expect(m[4]).toMatchObject({ how: 'exact', exerciseId: 'custom-1' });
  });

  it('finds the obvious database names for the owner-style names', () => {
    const cases: [string, string][] = [
      ['Pull Ups', 'Pullups'],
      ['Chin Ups', 'Chin-Up'],
      ['Barbell Bench Press', 'Barbell Bench Press - Medium Grip'],
      ['Dumbbell Shrugs', 'Dumbbell Shrug'],
      ['V Bar Pulldown', 'V-Bar Pulldown'],
      ['Preacher Curl Machine', 'Machine Preacher Curls'],
      ['Hack Squat Machine', 'Hack Squat'],
    ];
    const m = matchExercises(cases.map((c) => c[0]), exercises, []);
    cases.forEach(([, expected], i) => expect(m[i].exerciseId, cases[i][0]).toBe(idOf(expected)));
  });

  it('ignores aliases pointing at deleted exercises', () => {
    const m = matchExercises(['Ferrari'], exercises, [{ sourceName: 'Ferrari', exerciseId: 'gone' }]);
    expect(m[0].how).toBe('none');
  });

  it('scores are symmetric 0..1', () => {
    expect(matchScore('Leg Press', 'Leg Press')).toBe(1);
    expect(matchScore('Leg Press', 'Ferrari')).toBe(0);
  });
});

describe('matching with other names', () => {
  const list = [
    { id: 'fly', name: 'Butterfly', aka: ['Butterfly Machine (Pec Deck)'] },
    { id: 'lat', name: 'One Arm Lat Pulldown', similar: ['Lat pulldown klęcząc jedną ręką'] },
    { id: 'side', name: 'Side Lateral Raise', maybe: ['Tokarski lateral raises'] },
    { id: 'mach', name: 'Machine Lateral Raise' },
  ];
  it('aka = exact; similar = 0.8 (pre-selected); maybe = 0.7 even when a weak fuzzy match scores higher', () => {
    const m = matchExercises(['butterfly machine (pec deck)', 'Lat pulldown klęcząc jedną ręką ', 'Tokarski lateral raises'], list, []);
    expect(m[0]).toMatchObject({ how: 'exact', exerciseId: 'fly' });
    expect(m[1]).toMatchObject({ how: 'fuzzy', exerciseId: 'lat', score: 0.8 });
    expect(m[2]).toMatchObject({ how: 'fuzzy', exerciseId: 'side', score: 0.7 });
  });
});
