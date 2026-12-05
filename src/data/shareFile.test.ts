import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareFile } from './shareFile';

const file = new File(['x'], 'banana-gym-2026-11.png', { type: 'image/png' });

afterEach(() => {
  // @ts-expect-error test cleanup
  delete navigator.canShare;
  // @ts-expect-error test cleanup
  delete navigator.share;
});

describe('shareFile', () => {
  it('title: false shares only the file (iOS then previews the image itself)', async () => {
    const share = vi.fn(async () => {});
    Object.assign(navigator, { canShare: () => true, share });
    expect(await shareFile(file, { title: false })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ files: [file] });
    await shareFile(file);
    expect(share).toHaveBeenLastCalledWith({ files: [file], title: file.name });
  });

  it('cancel and the Safari fresh-tap error are reported', async () => {
    Object.assign(navigator, { canShare: () => true, share: async () => { throw new DOMException('x', 'AbortError'); } });
    expect(await shareFile(file)).toBe('cancelled');
    Object.assign(navigator, { share: async () => { throw new DOMException('x', 'NotAllowedError'); } });
    expect(await shareFile(file)).toBe('needs-tap');
  });
});
