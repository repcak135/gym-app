import { expect, it, vi } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import PushSetting from '../push/PushSetting';
import { enablePush } from '../push/client';

vi.mock('../App', () => ({ default: () => null }));
vi.mock('../i18n/lang', async (original) => ({
  ...await original<typeof import('../i18n/lang')>(), storedLang: () => null, initLang: () => new Promise(() => {}),
}));

it('registers on load under the existing scope and immediately reports refusal', async () => {
  vi.stubEnv('PROD', true);
  vi.stubEnv('BASE_URL', '/gym-app/');
  const register = vi.fn().mockRejectedValue(new Error('blocked'));
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { requestPermission: vi.fn() });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register } });
  try {
    await import('../main');
    render(<PushSetting on={false} />);
    expect(register).not.toHaveBeenCalled();
    await act(async () => { window.dispatchEvent(new Event('load')); });
    expect(register).toHaveBeenCalledWith('/gym-app/sw.js', { scope: '/gym-app/' });
    expect((screen.getByRole('switch') as HTMLInputElement).disabled).toBe(true);
    expect(await enablePush()).toBe('unsupported');
    expect(Notification.requestPermission).not.toHaveBeenCalled();
  } finally {
    cleanup();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  }
});
