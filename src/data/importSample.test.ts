import { describe, expect, it } from 'vitest';
import strongCsv from '../../tests/fixtures/strong-export.csv?raw';
import ExcelJS from 'exceljs';
import { makeSample, SAMPLE_MAX_BYTES, xlsxToCsv } from './importSample';
import { parseCsv, splitCsv, ImportFormatError } from './csvImport';

async function xlsxFrom(rows: unknown[][]): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Arkusz1');
  for (const r of rows) ws.addRow(r);
  const buf = new Uint8Array((await wb.xlsx.writeBuffer()) as ArrayBuffer);
  return buf.slice().buffer;
}

describe('import samples and Excel (0.9.32)', () => {
  it('a Strong export saved in Excel is recognised like the CSV (dates as Excel dates too)', async () => {
    const csv = strongCsv;
    const want = parseCsv(csv);
    const lines = splitCsv(csv);
    const header = lines[0];
    const iDate = header.findIndex((h) => h.toLowerCase() === 'date');
    // Excel turns the date column into real dates (stored as UTC fields) and numbers into numbers.
    const rows = lines.slice(1).map((r) =>
      r.map((v, i) => {
        if (i === iDate) {
          const m = /(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(v)!;
          return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
        }
        return v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
      }),
    );
    const got = parseCsv(await xlsxToCsv(await xlsxFrom([header, ...rows])));
    expect(got.format).toBe('strong');
    expect(got.rows.map((r) => [r.startedAt, r.exercise, r.weight, r.reps, !!r.warmup])).toEqual(want.rows.map((r) => [r.startedAt, r.exercise, r.weight, r.reps, !!r.warmup]));
  });

  it('an unknown Excel file fails detection and its sample is the header + 20 rows', async () => {
    const rows = [['Dzień', 'Ruch', 'Kilo, netto', 'Ile'], ...Array.from({ length: 30 }, (_, i) => [`2026-12-${(i % 28) + 1}`, 'Przysiad "low bar"', 100 + i, 5])];
    const text = await xlsxToCsv(await xlsxFrom(rows));
    expect(() => parseCsv(text)).toThrow(ImportFormatError);
    const sample = makeSample(text);
    const lines = sample.split('\n');
    expect(lines).toHaveLength(21);
    expect(lines[0]).toBe('Dzień,Ruch,"Kilo, netto",Ile');
    expect(lines[1]).toBe('2026-12-1,"Przysiad ""low bar""",100,5');
  });

  it('the sample never exceeds 20 KB', () => {
    const long = ['a,b', ...Array.from({ length: 20 }, () => 'x'.repeat(3000))].join('\n');
    const s = makeSample(long);
    expect(new TextEncoder().encode(s).length).toBeLessThanOrEqual(SAMPLE_MAX_BYTES);
    expect(s.split('\n').length).toBeLessThan(21);
    expect(new TextEncoder().encode(makeSample('ż'.repeat(30_000))).length).toBeLessThanOrEqual(SAMPLE_MAX_BYTES);
  });
});
