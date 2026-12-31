import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ktffbvofphhstlnjgjjo.supabase.co';
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_cWumcarcxCV4weKVJdHQ3w_0WwLj6sd';

let hashExchangePromise: Promise<void> | null = null;

// ចាប់យកសញ្ញា Email Password Recovery មុនពេលលុប URL Hash (#access_token=...&type=recovery)
// ហើយប្ដូរទៅជា HttpOnly Cookies នៅលើ Server ភ្លាមៗ (មិនរក្សាទុក JWT ក្នុង localStorage ឡើយ!)
if (typeof window !== 'undefined' && window.location.hash) {
  const hashStr = window.location.hash;
  if (hashStr.includes('type=recovery')) {
    try {
      sessionStorage.setItem('sb_recovery_mode', '1');
    } catch {}
  }
  if (hashStr.includes('error_code=otp_expired') || hashStr.includes('error=access_denied')) {
    try {
      sessionStorage.setItem('sb_recovery_expired', '1');
    } catch {}
  }

  const hashParams = new URLSearchParams(hashStr.replace(/^#/, ''));
  const accessToken = hashParams.get('access_token');
  const refreshToken = hashParams.get('refresh_token') || '';
  if (accessToken) {
    // លុប token ចេញពី URL ភ្លាមៗការពារ leak ក្នុង History/Referer
    try {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    } catch {}
    hashExchangePromise = fetch('/api/auth/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }),
    })
      .then(() => undefined)
      .catch(() => undefined);
  }

  // សម្អាត legacy localStorage Supabase tokens ចោល (ផ្លាស់ប្ដូរទៅ HttpOnly Cookies)
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        localStorage.removeItem(k);
      }
    }
  } catch {}
} else if (typeof window !== 'undefined') {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && k.startsWith('sb-') && k.endsWith('-auth-token')) {
        localStorage.removeItem(k);
      }
    }
  } catch {}
}

// 🔒 Non-persisting client: NEVER stores Supabase Access Token or Refresh Token in localStorage!
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

// 🛡️ Singleton Deduplication for HttpOnly Cookie Session Checks (`/api/auth/session`)
let activeUserPromise: Promise<{ data: { user: any }; error: any }> | null = null;
let cachedUser: { user: any; timestamp: number } | null = null;
let isRedirectingRevokedDevice = false;

export type TelegramAlertPrefKey = 'boost' | 'approved' | 'disapproved' | 'billing' | 'expiry';

const TELEGRAM_ALERT_LOCAL_KEYS: Record<TelegramAlertPrefKey, string> = {
  boost: 'client_alert_boost',
  approved: 'client_alert_approved',
  disapproved: 'client_alert_disapproved',
  billing: 'client_alert_billing',
  expiry: 'client_alert_expiry',
};

export function clearTelegramMetaFromLocalStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('client_telegram_chat_id');
    localStorage.removeItem('client_alert_boost');
    localStorage.removeItem('client_alert_approved');
    localStorage.removeItem('client_alert_disapproved');
    localStorage.removeItem('client_alert_billing');
    localStorage.removeItem('client_alert_expiry');
  } catch {}
}

export function syncTelegramMetaToLocalStorage(user: any): void {
  if (typeof window === 'undefined' || !user) return;
  try {
    const meta = user?.user_metadata || {};
    const remoteId = String(meta.telegram_chat_id || '').trim();
    if (remoteId) {
      localStorage.setItem('client_telegram_chat_id', remoteId);
    } else {
      localStorage.removeItem('client_telegram_chat_id');
    }

    const remotePrefs = meta.telegram_alert_prefs;
    if (remotePrefs && typeof remotePrefs === 'object' && !Array.isArray(remotePrefs)) {
      (Object.keys(TELEGRAM_ALERT_LOCAL_KEYS) as TelegramAlertPrefKey[]).forEach((key) => {
        if (key in remotePrefs) {
          localStorage.setItem(TELEGRAM_ALERT_LOCAL_KEYS[key], String(Boolean(remotePrefs[key])));
        }
      });
    }
  } catch {}
}

export function clearClientSessionCache(): void {
  cachedUser = null;
  activeUserPromise = null;
}

export function handleDeviceRevokedRedirect(): void {
  if (typeof window === 'undefined' || isRedirectingRevokedDevice) return;
  if (window.location.pathname === '/login') return;
  isRedirectingRevokedDevice = true;
  clearClientSessionCache();
  try {
    localStorage.removeItem('fb_user_token');
    localStorage.removeItem('system_telegram_bot_token');
    clearTelegramMetaFromLocalStorage();
    localStorage.removeItem('cached_ad_accounts');
    localStorage.removeItem('cached_fb_pages');
    const secureAttr = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `sb_remember_30d=; max-age=0; path=/; SameSite=Lax${secureAttr}`;
  } catch {}
  fetch('/api/auth/session', { method: 'DELETE', credentials: 'same-origin' })
    .catch(() => {})
    .finally(() => {
      window.location.replace('/login?reason=device_revoked');
    });
}

async function fetchHttpOnlyUser(): Promise<{ data: { user: any }; error: any }> {
  if (hashExchangePromise) {
    await hashExchangePromise;
    hashExchangePromise = null;
    cachedUser = null;
  }

  const now = Date.now();
  if (cachedUser && now - cachedUser.timestamp < 5000) {
    return { data: { user: cachedUser.user }, error: null };
  }

  if (activeUserPromise) {
    return activeUserPromise;
  }

  activeUserPromise = fetch('/api/auth/session', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok) {
        const errJson = await res.clone().json().catch(() => null);
        cachedUser = { user: null, timestamp: Date.now() };
        if (res.status === 401 && (errJson?.deviceRevoked || errJson?.accountDeleted)) {
          handleDeviceRevokedRedirect();
        }
        return { data: { user: null }, error: null };
      }
      const json = await res.json();
      const user = json?.user || null;
      cachedUser = { user, timestamp: Date.now() };
      if (user) {
        syncTelegramMetaToLocalStorage(user);
      }
      return { data: { user }, error: null };
    })
    .catch((err) => ({ data: { user: null }, error: err }))
    .finally(() => {
      activeUserPromise = null;
    });

  return activeUserPromise;
}

if (typeof window !== 'undefined') {
  supabase.auth.getUser = async function (_jwt?: string) {
    return fetchHttpOnlyUser() as any;
  };

  supabase.auth.getSession = async function () {
    const res = await fetchHttpOnlyUser();
    const user = res?.data?.user || null;
    // Never expose access_token / refresh_token to JS — cookies are HttpOnly!
    return {
      data: {
        session: user ? ({ user, access_token: '', refresh_token: '' } as any) : null,
      },
      error: res?.error || null,
    } as any;
  };

  supabase.auth.signOut = async function () {
    clearClientSessionCache();
    clearTelegramMetaFromLocalStorage();
    await fetch('/api/auth/session', {
      method: 'DELETE',
      credentials: 'same-origin',
    }).catch(() => {});
    return { error: null };
  };

  supabase.auth.updateUser = async function (attrs: any) {
    const payload: Record<string, any> = {};
    if (attrs?.data && 'telegram_chat_id' in attrs.data) {
      payload.telegram_chat_id = attrs.data.telegram_chat_id;
    }
    if (attrs?.data && 'telegram_alert_prefs' in attrs.data) {
      payload.telegram_alert_prefs = attrs.data.telegram_alert_prefs;
    }
    const res = await fetch('/api/auth/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (json?.user) {
      cachedUser = { user: json.user, timestamp: Date.now() };
      syncTelegramMetaToLocalStorage(json.user);
    }
    return {
      data: { user: json?.user || null },
      error: res.ok ? null : new Error(json?.error || 'Update failed'),
    } as any;
  };
}

/**
 * Authenticated fetch wrapper: relies on HttpOnly session cookies (`credentials: 'same-origin'`).
 * Browser JS never reads, touches, or attaches raw JWT Bearer tokens.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, {
    ...init,
    credentials: init.credentials || 'same-origin',
  });
  if (typeof window !== 'undefined' && res.status === 401) {
    res
      .clone()
      .json()
      .then((json) => {
        if (json?.deviceRevoked || json?.accountDeleted) {
          handleDeviceRevokedRedirect();
        }
      })
      .catch(() => {});
  }
  return res;
}
