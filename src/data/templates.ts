import { db } from './db';
import { S } from '../i18n';
import { getSettings } from './settings';
import { exercisesReady } from './exercises';
import type { Plan, PlanItem } from './types';

export interface TemplateItem {
  exerciseId: string;
  fallback?: string[];
  sets: number;
  repsMin: number;
  repsMax: number;
  targetSec?: number;
}
export interface TemplateDay {
  name: string;
  note: string;
  items: TemplateItem[];
}
export interface PlanTemplate {
  id: string;
  name: string;
  tagline: string;
  description: string[];
  days: TemplateDay[];
}

export const TEMPLATE_CREDIT = S.plans.tpl.credit;

const main = (exerciseId: string, fallback?: string[]): TemplateItem => ({
  exerciseId,
  ...(fallback ? { fallback } : {}),
  sets: 5,
  repsMin: 5,
  repsMax: 5,
});
const acc = (exerciseId: string, sets = 3, repsMin = 8, repsMax = 10, fallback?: string[]): TemplateItem => ({
  exerciseId,
  ...(fallback ? { fallback } : {}),
  sets,
  repsMin,
  repsMax,
});
const plank = (sets: number): TemplateItem => ({ exerciseId: 'Plank', sets, repsMin: 8, repsMax: 12, targetSec: 30 });

const T = S.plans.tpl;

const FBW_TAGLINE = T.fbwTagline;

const fbwDescription = T.fbwDescription;

export const PLAN_TEMPLATES: PlanTemplate[] = [
  {
    id: 'fbw-women',
    name: T.womenName,
    tagline: FBW_TAGLINE,
    description: fbwDescription(T.womenExtra),
    days: [
      {
        name: 'A',
        note: T.noteA,
        items: [
          main('Barbell_Squat'),
          main('Barbell_Bench_Press_-_Medium_Grip'),
          main('Bent_Over_Barbell_Row'),
          acc('Side_Lateral_Raise'),
          acc('Barbell_Hip_Thrust', 3, 8, 10, ['x-dumbbell-hip-thrust']),
          acc('Cable_Crunch'),
          acc('Standing_Calf_Raises'),
        ],
      },
      {
        name: 'B',
        note: T.noteB,
        items: [
          main('Barbell_Deadlift'),
          main('Standing_Military_Press'),
          main('Chin-Up', ['Close-Grip_Front_Lat_Pulldown']),
          acc('Dumbbell_Rear_Lunge', 3, 8, 10, ['Crossover_Reverse_Lunge']),
          acc('Thigh_Abductor', 3, 8, 10, ['x-cable-hip-abduction']),
          plank(3),
          acc('Standing_Calf_Raises'),
        ],
      },
    ],
  },
  {
    id: 'fbw-men',
    name: T.menName,
    tagline: FBW_TAGLINE,
    description: fbwDescription(T.menExtra),
    days: [
      {
        name: 'A',
        note: T.noteA,
        items: [
          main('Barbell_Squat'),
          main('Barbell_Bench_Press_-_Medium_Grip'),
          main('Bent_Over_Barbell_Row'),
          acc('Side_Lateral_Raise'),
          acc('Barbell_Curl'),
          acc('Triceps_Pushdown'),
          acc('Cable_Crunch'),
          acc('Standing_Calf_Raises'),
        ],
      },
      {
        name: 'B',
        note: T.noteB,
        items: [
          main('Barbell_Deadlift'),
          main('Standing_Military_Press'),
          main('Chin-Up', ['Close-Grip_Front_Lat_Pulldown']),
          acc('Close-Grip_Barbell_Bench_Press'),
          acc('Dumbbell_Bicep_Curl'),
          plank(3),
          acc('Standing_Calf_Raises'),
        ],
      },
    ],
  },
  {
    id: 'intermediate-4',
    name: T.i4Name,
    tagline: T.i4Tagline,
    description: T.i4Description,
    days: [
      {
        name: T.i4Day1,
        note: T.i4Day1Note,
        items: [
          acc('Barbell_Squat', 4, 3, 5),
          acc('Barbell_Deadlift', 4, 3, 5),
          acc('Barbell_Bench_Press_-_Medium_Grip', 4, 3, 5),
          acc('Pullups', 4, 3, 5, ['Wide-Grip_Lat_Pulldown']),
          acc('Standing_Military_Press', 4, 3, 5),
          acc('Face_Pull', 2),
        ],
      },
      {
        name: T.i4Day2,
        note: T.i4Day2Note,
        items: [
          acc('Leg_Press', 4),
          acc('Romanian_Deadlift', 4),
          acc('Split_Squat_with_Dumbbells', 4, 8, 10),
          acc('Barbell_Hip_Thrust', 4),
          acc('Lying_Leg_Curls', 2),
          acc('Standing_Calf_Raises', 2),
          acc('Cable_Crunch', 2),
        ],
      },
      {
        name: T.i4Day3,
        note: T.i4Day3Note,
        items: [
          acc('Barbell_Bench_Press_-_Medium_Grip', 4),
          acc('Wide-Grip_Lat_Pulldown', 4),
          acc('Dumbbell_Shoulder_Press', 4, 8, 10, ['Standing_Military_Press']),
          acc('Seated_Cable_Rows', 4),
          acc('Barbell_Curl', 2),
          acc('Triceps_Pushdown', 2),
          acc('Side_Lateral_Raise', 2),
          acc('Face_Pull', 2),
        ],
      },
      {
        name: T.i4Day4,
        note: T.i4Day4Note,
        items: [
          acc('Leg_Press', 2, 12, 15),
          acc('Incline_Dumbbell_Press', 2, 12, 15),
          acc('One-Arm_Dumbbell_Row', 2, 12, 15),
          acc('Side_Lateral_Raise', 2),
          acc('Reverse_Flyes', 2),
          acc('Lying_Leg_Curls', 2),
          plank(2),
        ],
      },
    ],
  },
];

function todayLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Adds an editable copy of a template as a new plan; never changes the active plan. */
export async function createPlanFromTemplate(templateId: string): Promise<Plan> {
  const tpl = PLAN_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) throw new Error(S.plans.templateNotFound);
  await exercisesReady();
  const settings = await getSettings();

  const wanted = new Set(tpl.days.flatMap((d) => d.items.flatMap((i) => [i.exerciseId, ...(i.fallback ?? [])])));
  const present = new Set((await db.exercises.bulkGet([...wanted])).filter((e) => e).map((e) => e!.id));

  const names = new Set((await db.plans.toArray()).map((p) => p.name));
  let name = tpl.name;
  for (let n = 2; names.has(name); n++) name = `${tpl.name} (${n})`;

  const plan: Plan = {
    id: crypto.randomUUID(),
    name,
    startedAt: todayLocal(),
    days: tpl.days.map((d) => ({
      id: crypto.randomUUID(),
      name: d.name,
      items: d.items.flatMap((it): PlanItem[] => {
        const exerciseId = [it.exerciseId, ...(it.fallback ?? [])].find((id) => present.has(id));
        if (!exerciseId) return [];
        return [
          {
            exerciseId,
            sets: it.sets,
            warmupSets: 0,
            repsMin: it.repsMin,
            repsMax: it.repsMax,
            restSec: settings.defaultRestSec,
            ...(it.targetSec !== undefined ? { targetSec: it.targetSec } : {}),
          },
        ];
      }),
    })),
  };
  await db.plans.add(plan);
  return plan;
}
