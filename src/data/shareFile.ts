export type SaveResult = 'shared' | 'downloaded' | 'cancelled' | 'needs-tap';

/**
 * iPhone/Android: the share sheet (Messenger, mail, "Zachowaj w Plikach"...).
 * Elsewhere: a normal file download. Nothing is sent anywhere by the app itself.
 */
export function canShareFile(file: File): boolean {
  return typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
}

/**
 * `title: false` shares only the file: iOS then shows the image itself at the top of the share
 * sheet; with a title/text it shows that text and a generic file icon instead (0.9.35).
 */
export async function shareFile(file: File, opts: { title?: boolean } = {}): Promise<SaveResult> {
  if (canShareFile(file)) {
    try {
      await navigator.share(opts.title === false ? { files: [file] } : { files: [file], title: file.name });
      return 'shared';
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === 'AbortError') return 'cancelled';
      // Safari needs a fresh tap when preparing the file took too long.
      if (name === 'NotAllowedError') return 'needs-tap';
      // Anything else: fall back to a download.
    }
  }
  downloadFile(file);
  return 'downloaded';
}

/** A normal file download (on iPhone Safari shows its own download prompt). */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
