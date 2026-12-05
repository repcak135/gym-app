// "Udostępnij obrazek": the month recap drawn on a canvas, 1080 × 1350 (4:5, fits Instagram and
// Messenger), in the app's dark style with the banana yellow accent. No body weight, no name.
import { S } from '../i18n';
import type { MonthView } from './monthView';
import { compareText, fmtKg, fmtNumber, fmtTime, monthTitle } from './monthView';

const W = 1080;
const H = 1350;
const BG = '#0e1015';
const SURFACE = '#171a21';
const BORDER = '#2a2f3a';
const TEXT = '#eceef2';
const MUTED = '#8a93a3';
const ACCENT = '#ffd23f';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Shortens text with "…" to fit the width. */
function fit(c: CanvasRenderingContext2D, text: string, max: number): string {
  if (c.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && c.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function tile(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, label: string, value: string, sub?: string) {
  roundRect(c, x, y, w, h, 28);
  c.fillStyle = SURFACE;
  c.fill();
  c.strokeStyle = BORDER;
  c.lineWidth = 2;
  c.stroke();
  c.fillStyle = MUTED;
  c.font = `500 30px ${FONT}`;
  c.fillText(fit(c, label, w - 64), x + 32, y + 56);
  c.fillStyle = TEXT;
  // Long exercise names shrink before they get cut with "…".
  let size = 64;
  c.font = `800 ${size}px ${FONT}`;
  while (size > 40 && c.measureText(value).width > w - 64) c.font = `800 ${(size -= 2)}px ${FONT}`;
  c.fillText(fit(c, value, w - 64), x + 32, y + 124);
  if (sub) {
    c.fillStyle = MUTED;
    c.font = `500 26px ${FONT}`;
    c.fillText(fit(c, sub, w - 64), x + 32, y + 166);
  }
}

/** Draws the recap; exported for tests and the screenshot. */
export function drawMonthImage(c: CanvasRenderingContext2D, view: MonthView): void {
  const { summary: s, names } = view;
  const T = S.history.month;
  c.fillStyle = BG;
  c.fillRect(0, 0, W, H);
  // Soft yellow glow in the corner.
  const g = c.createRadialGradient(W - 80, 80, 20, W - 80, 80, 620);
  g.addColorStop(0, 'rgba(255, 210, 63, 0.28)');
  g.addColorStop(1, 'rgba(255, 210, 63, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);

  c.textBaseline = 'alphabetic';
  c.fillStyle = ACCENT;
  c.font = `800 34px ${FONT}`;
  c.fillText('🍌 BANANA GYM', 80, 130);
  c.fillStyle = TEXT;
  c.font = `900 96px ${FONT}`;
  c.fillText(fit(c, monthTitle(s.month), W - 160), 80, 250);
  c.fillStyle = ACCENT;
  c.font = `700 48px ${FONT}`;
  c.fillText(T.imgRecap, 80, 316);

  const gap = 24;
  const tw = (W - 160 - gap) / 2;
  const th = 190;
  let y = 380;
  tile(c, 80, y, tw, th, T.workouts, String(s.workouts), compareText(s));
  tile(c, 80 + tw + gap, y, tw, th, T.volume, fmtKg(s.volumeKg));
  y += th + gap;
  tile(c, 80, y, tw, th, T.records, String(s.records.length), s.records.length ? undefined : T.recordsNone);
  tile(c, 80 + tw + gap, y, tw, th, T.time, s.totalSec > 0 ? fmtTime(s.totalSec) : '—');
  y += th + gap;
  if (s.topExercise) {
    tile(c, 80, y, W - 160, th, T.top, names.get(s.topExercise.exerciseId) ?? '', S.common.workouts(s.topExercise.workouts));
    y += th + gap;
  }

  if (s.records.length) {
    c.fillStyle = ACCENT;
    c.font = `800 32px ${FONT}`;
    c.fillText(`🏆 ${T.recordsList}`, 80, y + 40);
    y += 58;
    c.font = `600 32px ${FONT}`;
    for (const r of s.records.slice(0, 3)) {
      const val = `${fmtNumber(r.weight)} kg × ${r.reps}`;
      c.fillStyle = TEXT;
      const vw = c.measureText(val).width;
      c.fillText(fit(c, names.get(r.exerciseId) ?? '', W - 160 - vw - 40), 80, y + 40);
      c.fillText(val, W - 80 - vw, y + 40);
      y += 52;
    }
  }

  c.fillStyle = MUTED;
  c.font = `500 28px ${FONT}`;
  c.fillText(T.imgFooter, 80, H - 70);
}

export async function monthImageFile(view: MonthView): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const c = canvas.getContext('2d');
  if (!c) throw new Error('no canvas');
  drawMonthImage(c, view);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  if (!blob) throw new Error('no image');
  return new File([blob], `banana-gym-${view.summary.month}.png`, { type: 'image/png' });
}
