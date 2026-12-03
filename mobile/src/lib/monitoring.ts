import * as Sentry from '@sentry/react-native';
import PostHog from 'posthog-react-native';
import { SENTRY_DSN, POSTHOG_KEY, POSTHOG_HOST } from './config';

// Both are strictly opt-in via build-time keys; without a key nothing is collected or sent.
export const sentryEnabled = !!SENTRY_DSN;
export function initMonitoring() {
  if (sentryEnabled) Sentry.init({ dsn: SENTRY_DSN, sendDefaultPii: false, tracesSampleRate: 0.1, enableAutoSessionTracking: true });
}
export const wrapRoot = <T extends React.ComponentType<any>>(c: T): T => (sentryEnabled ? (Sentry.wrap(c) as unknown as T) : c);
export const captureError = (e: unknown) => { if (sentryEnabled) Sentry.captureException(e); };

export const posthog = POSTHOG_KEY ? new PostHog(POSTHOG_KEY, { host: POSTHOG_HOST, disableGeoip: true, captureAppLifecycleEvents: true }) : null;
/** Privacy-conscious analytics: event names and coarse properties only, never emails, tokens or content. */
export const track = (event: string, props?: Record<string, string | number | boolean>) => { posthog?.capture(event, props); };
export const identify = (id: string) => { posthog?.identify(id); };
export const resetAnalytics = () => { posthog?.reset(); };
