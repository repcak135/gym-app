// Unknown import files (0.9.32): Excel → CSV text, the sample a person may send, and sending it.
import { PUSH_URL } from '../push/config';
import { APP_VERSION } from '../version';

export const SAMPLE_ROWS = 20;
export const SAMPLE_MAX_BYTES = 20 * 1024;

const pad = (n: number) => String(n).padStart(2, '0');

/** One Excel cell as CSV text. Excel dates carry no time zone: ExcelJS gives them in UTC fields. */
function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}:${pad(v.getUTCSeconds())}`;
  }
  if (typeof v === 'object') {
    const o = v as { result?: unknown; text?: unknown; richText?: { text: string }[]; error?: unknown };
    if (o.richText) return o.richText.map((r) => r.text).join('');
    if ('result' in o) return cellText(o.result);
    if (o.text !== undefined) return cellText(o.text);
    return '';
  }
  return String(v);
}

const csvField = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** First worksheet of an .xlsx file as CSV text (comma-separated), so the same detection runs on it. */
export async function xlsxToCsv(data: ArrayBuffer): Promise<string> {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const ws = wb.worksheets[0];
  if (!ws) return '';
  const lines: string[] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    const cells: string[] = [];
    for (let c = 1; c <= row.cellCount; c++) cells.push(csvField(cellText(row.getCell(c).value)));
    lines.push(cells.join(','));
  });
  return lines.join('\n');
}

/** The header and at most the first 20 rows, cut to 20 KB: exactly what the person sees before sending. */
export function makeSample(text: string): string {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, SAMPLE_ROWS + 1);
  let out = '';
  const enc = new TextEncoder();
  for (const l of lines) {
    const next = out ? `${out}\n${l}` : l;
    if (enc.encode(next).length > SAMPLE_MAX_BYTES) {
      if (!out) {
        // A single huge line: cut it by characters until it fits.
        let cut = l;
        while (enc.encode(cut).length > SAMPLE_MAX_BYTES) cut = cut.slice(0, Math.floor(cut.length * 0.9));
        return cut;
      }
      break;
    }
    out = next;
  }
  return out;
}

export class SampleError extends Error {
  status: number;
  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

/** Opt-in only: no nick, no account, no token. */
export async function sendImportSample(b: { sample: string; kind: 'csv' | 'xlsx'; app: string }): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${PUSH_URL}/import-samples`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ version: APP_VERSION, kind: b.kind, app: b.app.trim().slice(0, 60), sample: b.sample }),
    });
  } catch {
    throw new SampleError(0);
  }
  if (!res.ok) throw new SampleError(res.status);
}
