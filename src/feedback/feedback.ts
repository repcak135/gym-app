// In-app feedback (0.9.39): text + metadata first (POST /feedback → {id}), then each file in its own
// request (POST /feedback/<id>/file). Server: server/src/feedback.ts; admin: server/read-feedback.mjs.
import { PUSH_URL } from '../push/config';

export const MAX_TEXT = 2000;
export const MAX_IMAGES = 3;
export const MAX_VIDEO_BYTES = 15 * 1024 * 1024;
export const IMAGE_MAX_SIDE = 1280;
export const IMAGE_MAX_BYTES = 400 * 1024;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

export type FeedbackKind = 'bug' | 'idea' | 'other';
export type FeedbackMeta = { version: string; device: string; lang: 'pl' | 'en'; screen: string };
export type FeedbackDraft = { kind: FeedbackKind; text: string; contact?: string };

// ---- the screen the person came from (not the settings pages) ----
const SCREEN_KEY = 'gym.feedbackScreen';
export function noteScreen(path: string): void {
  if (path.startsWith('/ustawienia')) return;
  try {
    sessionStorage.setItem(SCREEN_KEY, path);
  } catch {
    // private mode: the screen falls back to the settings page
  }
}
export function lastScreen(): string {
  try {
    return `#${sessionStorage.getItem(SCREEN_KEY) ?? '/ustawienia'}`.split('?')[0].slice(0, 100);
  } catch {
    return '#/ustawienia';
  }
}

// ---- draft kept on this phone until it is sent ----
const DRAFT_KEY = 'gym.feedbackDraft';
export function loadDraft(): FeedbackDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as FeedbackDraft | null;
    return d && typeof d.text === 'string' ? d : null;
  } catch {
    return null;
  }
}
export function saveDraft(d: FeedbackDraft | null): void {
  try {
    if (d && (d.text.trim() || d.contact)) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // storage full or blocked: only the draft is lost
  }
}

// ---- pictures: shrink on the phone (max 1280 px, JPEG, ≤ 400 KB) ----
function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image'));
    };
    img.src = url;
  });
}

export function fitSize(w: number, h: number, max = IMAGE_MAX_SIDE): { w: number; h: number } {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export async function shrinkImage(file: Blob): Promise<Blob> {
  const img = await loadImage(file);
  let { w, h } = fitSize(img.naturalWidth, img.naturalHeight);
  let quality = 0.8;
  for (let i = 0; i < 8; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('canvas');
    ctx.fillStyle = '#fff'; // transparent PNGs become white, not black, in JPEG
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
    if (!blob) throw new Error('encode');
    if (blob.size <= IMAGE_MAX_BYTES) return blob;
    if (quality > 0.5) quality -= 0.15;
    else ({ w, h } = { w: Math.round(w * 0.8), h: Math.round(h * 0.8) });
  }
  throw new Error('too big');
}

// ---- sending ----
export type SendResult = { status: 'ok' | 'partial' } | { status: 'offline' | 'failed' | 'tooMany' | 'noServer' };

function uploadFile(url: string, file: Blob, onBytes: (sent: number) => void): Promise<boolean> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => onBytes(e.loaded);
    xhr.onload = () => {
      onBytes(file.size);
      resolve(xhr.status >= 200 && xhr.status < 300);
    };
    xhr.onerror = () => resolve(false);
    xhr.ontimeout = () => resolve(false);
    xhr.timeout = 5 * 60_000;
    xhr.send(file);
  });
}

export async function sendFeedback(
  body: FeedbackDraft & FeedbackMeta,
  files: Blob[],
  onProgress: (fraction: number) => void,
): Promise<SendResult> {
  if (!PUSH_URL) return { status: 'noServer' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { status: 'offline' };
  // The text counts as a small part of the progress so the bar moves at once.
  const total = files.reduce((n, f) => n + f.size, 0) + 20_000;
  let res: Response;
  try {
    res = await fetch(`${PUSH_URL}/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ ...body, text: body.text.slice(0, MAX_TEXT), contact: body.contact ?? '' }),
    });
  } catch {
    return { status: navigator.onLine === false ? 'offline' : 'failed' };
  }
  if (res.status === 429) return { status: 'tooMany' };
  if (!res.ok) return { status: 'failed' };
  const { id } = (await res.json()) as { id: string };
  let done = 20_000;
  onProgress(done / total);
  let allOk = true;
  for (const f of files) {
    const ok = await uploadFile(`${PUSH_URL}/feedback/${id}/file`, f, (sent) => onProgress((done + sent) / total));
    done += f.size;
    onProgress(done / total);
    if (!ok) allOk = false;
  }
  return { status: allOk ? 'ok' : 'partial' };
}
