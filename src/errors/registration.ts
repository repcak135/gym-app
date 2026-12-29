// 0.9.48: a browser can expose serviceWorker but refuse registration.
let failed = false;
const listeners = new Set<() => void>();

export const registrationFailed = () => failed;
export function watchRegistration(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function registerWorker() {
  const scope = import.meta.env.BASE_URL;
  try {
    await navigator.serviceWorker.register(scope + 'sw.js', { scope });
  } catch {
    failed = true;
    listeners.forEach((listener) => listener());
  }
}
