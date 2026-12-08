import { describe, expect, it } from 'vitest';
import badgeUrl from '../../public/badge-96.png?inline';
import pushSw from '../../public/push-sw.js?raw';

// Android shows only the alpha channel of a notification badge: an opaque PNG becomes a white square.
const png = Uint8Array.from(atob(badgeUrl.split(',')[1]), (c) => c.charCodeAt(0));
const u32 = (p: number) => new DataView(png.buffer).getUint32(p);

describe('notification badge', () => {
  it('is a 96x96 8-bit RGBA PNG used by push-sw.js', () => {
    expect(u32(16)).toBe(96);
    expect(u32(20)).toBe(96);
    expect(png[24]).toBe(8);
    expect(png[25]).toBe(6); // colour type 6 = RGBA
    expect(pushSw).toContain("badge: 'badge-96.png'");
  });

  it('has a transparent background', async () => {
    const chunks: Uint8Array[] = [];
    for (let p = 8; p < png.length; ) {
      const len = u32(p);
      if (String.fromCharCode(...png.subarray(p + 4, p + 8)) === 'IDAT') chunks.push(png.subarray(p + 8, p + 8 + len));
      p += 12 + len;
    }
    const raw = new Uint8Array(await new Response(new ReadableStream<Uint8Array<ArrayBuffer>>({ start(c) { chunks.forEach((x) => c.enqueue(new Uint8Array(x))); c.close(); } }).pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    // Top-left pixel alpha: the first pixel of row 0 is stored unchanged by every PNG filter type.
    expect(raw[1 + 3]).toBe(0);
    // ...and the banana itself is opaque somewhere.
    let opaque = 0;
    for (let i = 0; i < raw.length; i++) if (raw[i] === 255) opaque++;
    expect(opaque).toBeGreaterThan(500);
  });
});
