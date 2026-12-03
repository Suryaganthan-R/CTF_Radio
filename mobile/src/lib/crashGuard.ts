import { toast } from '@/store/toast';

/**
 * In release builds React Native closes the app on any uncaught JS error. This keeps the app alive:
 * the error is shown as a toast and the app carries on. Native (non-JS) crashes cannot be caught here.
 */
export function installCrashGuard() {
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } };
  const eu = g.ErrorUtils;
  if (!eu) return;
  const previous = eu.getGlobalHandler();
  eu.setGlobalHandler((error, isFatal) => {
    const msg = String((error as Error | undefined)?.message ?? error).slice(0, 140);
    if (__DEV__) { previous(error, isFatal); return; }
    try { toast.error(`Something went wrong: ${msg}`); } catch { /* never let the guard itself throw */ }
  });
}
