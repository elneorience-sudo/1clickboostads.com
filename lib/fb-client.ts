import { authFetch } from '@/lib/supabase';

// Global client-side Meta cooldown / revoked-token state so background pollers pause automatically
let fbCooldownUntilMs = 0;
let fbNeedsReconnect = false;

export function isFbPollingPaused(): boolean {
  return fbNeedsReconnect || Date.now() < fbCooldownUntilMs;
}

export function resetFbPollingPause(): void {
  fbCooldownUntilMs = 0;
  fbNeedsReconnect = false;
}

function emitFbAlert(detail: { type: 'rate_limit' | 'token_expired' | 'usage_high'; pct?: number }) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('fb-connection-alert', { detail }));
}

/**
 * Client-side helper that proxies Facebook Graph API requests through `/api/fb/proxy`.
 * Keeps all Facebook user & page access tokens strictly on the server (never in localStorage or browser JS).
 */
export async function fbGraphFetch(
  urlOrPath: string,
  init: RequestInit = {},
  options?: { pageTokenFor?: string }
): Promise<Response> {
  // Normalize either full Graph URL or relative path
  let path = urlOrPath.trim();
  const query: Record<string, string> = {};

  if (/^https?:\/\/graph\.facebook\.com/i.test(path)) {
    const parsed = new URL(path);
    path = parsed.pathname.replace(/^\/v\d+\.\d+\//, '/').replace(/^\/+/, '');
    parsed.searchParams.forEach((v, k) => {
      // Never send access_token from browser — server injects it
      if (k === 'access_token') return;
      query[k] = v;
    });
  } else {
    const [rawPath, rawSearch] = path.split('?');
    path = rawPath.replace(/^\/v\d+\.\d+\//, '/').replace(/^\/+/, '');
    if (rawSearch) {
      const sp = new URLSearchParams(rawSearch);
      sp.forEach((v, k) => {
        if (k === 'access_token') return;
        query[k] = v;
      });
    }
  }

  let body: any = undefined;
  if (init.body !== undefined) {
    if (typeof init.body === 'string') {
      try {
        const parsedBody = JSON.parse(init.body);
        if (parsedBody && typeof parsedBody === 'object') {
          delete parsedBody.access_token;
        }
        body = parsedBody;
      } catch {
        // Fallback for x-www-form-urlencoded body strings
        const sp = new URLSearchParams(init.body);
        const obj: Record<string, string> = {};
        sp.forEach((v, k) => {
          if (k === 'access_token') return;
          obj[k] = v;
        });
        body = obj;
      }
    } else if (init.body instanceof URLSearchParams) {
      const obj: Record<string, string> = {};
      init.body.forEach((v, k) => {
        if (k === 'access_token') return;
        obj[k] = v;
      });
      body = obj;
    }
  }

  const res = await authFetch('/api/fb/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      path,
      method: (init.method || 'GET').toUpperCase(),
      query,
      body,
      pageTokenFor: options?.pageTokenFor || undefined,
    }),
    cache: 'no-store',
  });

  if (res.headers.get('X-FB-Needs-Reconnect') === 'true') {
    fbNeedsReconnect = true;
    emitFbAlert({ type: 'token_expired' });
  } else if (res.headers.get('X-FB-Rate-Limited') === 'true' || res.status === 429) {
    fbCooldownUntilMs = Date.now() + 2 * 60 * 1000;
    emitFbAlert({ type: 'rate_limit' });
  } else if (res.headers.get('X-FB-Usage-Warning') === 'true') {
    const pct = Number(res.headers.get('X-FB-Usage-Max') || 75);
    emitFbAlert({ type: 'usage_high', pct });
  }

  return res;
}
