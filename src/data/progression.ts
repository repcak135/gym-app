import { rirToRpeLabel } from './difficulty'
import { formatDistance, formatDuration } from './measure'
import { S } from '../i18n'

export type SetValue ={ weight: number; reps: number }
type FullSet = SetValue & { warmup: boolean }

const round1 = (n: number) => Math.round(n * 10) / 10
const round2 = (n: number) => Math.round(n * 100) / 100

export function epley1RM(weight: number, reps: number): number {
  if (reps <= 0 || weight <= 0) return 0
  if (reps === 1) return weight
  return round1(weight * (1 + reps / 30))
}

export function formatKg(n: number): string {
  return String(round2(n)).replace('.', S.workout.decimalSep)
}

export function buildPrefill(
  lastSets: FullSet[],
  warmupCount: number,
  workingCount: number,
  repsMin: number,
): FullSet[] {
  const warm = lastSets.filter((s) => s.warmup)
  const work = lastSets.filter((s) => !s.warmup)
  const pick = (src: FullSet[], i: number, warmup: boolean): FullSet => {
    const from = src.length ? src[Math.min(i, src.length - 1)] : undefined
    return from
      ? { weight: from.weight, reps: from.reps, warmup }
      : { weight: 0, reps: repsMin, warmup }
  }
  const out: FullSet[] = []
  for (let i = 0; i < warmupCount; i++) out.push(pick(warm, i, true))
  for (let i = 0; i < workingCount; i++) out.push(pick(work, i, false))
  return out
}

/** RIR as shown to the user: 5 means 5 or more. */
export function formatRir(rir: number): string {
  return rir >= 5 ? '5+' : String(rir)
}

/** "30×10" or "30×10 (RPE 9)". */
/** Long form of a set for history lists: "30 kg × 10 powt." or, for time / distance sets, "20 kg · 0:45". */
export function formatSetLine(s: SetValue & { durationSec?: number; distanceM?: number }): string {
  if ((s.durationSec ?? 0) > 0 || (s.distanceM ?? 0) > 0) return formatSetShort(s)
  return S.workout.progression.setLine(formatKg(s.weight), s.reps)
}

export function formatSetShort(s: SetValue & { rir?: number; durationSec?: number; distanceM?: number }): string {
  const rir = s.rir !== undefined ? ` (${rirToRpeLabel(s.rir)})` : ''
  const sec = s.durationSec ?? 0
  const m = s.distanceM ?? 0
  if (sec > 0 || m > 0) {
    const parts: string[] = []
    if (s.weight > 0) parts.push(`${formatKg(s.weight)} kg`)
    if (sec > 0) parts.push(formatDuration(sec))
    if (m > 0) parts.push(formatDistance(m, sec > 0 ? 'timeDistance' : 'distance'))
    return parts.join(' · ') + rir
  }
  return `${formatKg(s.weight)}×${s.reps}${rir}`
}

export function parseWeight(text: string): number | null {
  const t = text.trim()
  if (!/^\d+([.,]\d+)?$/.test(t)) return null
  const n = Number(t.replace(',', '.'))
  if (!Number.isFinite(n) || n < 0) return null
  return round2(n)
}

export function restRemainingSec(restEndsAt: number | undefined, now: number): number {
  if (restEndsAt === undefined) return 0
  return Math.max(0, Math.ceil((restEndsAt - now) / 1000))
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  if (h === 0) return `${m}:${ss}`
  return `${h}:${String(m).padStart(2, '0')}:${ss}`
}

export function workingVolume(sets: FullSet[]): number {
  return sets.filter((s) => !s.warmup).reduce((sum, s) => sum + s.weight * s.reps, 0)
}
