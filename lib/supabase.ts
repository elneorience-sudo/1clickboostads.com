import { createClient } from '@supabase/supabase-js';

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ktffbvofphhstlnjgjjo.supabase.co';
export const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_cWumcarcxCV4weKVJdHQ3w_0WwLj6sd';

// ចាប់យកសញ្ញា Email Password Recovery មុនពេល Supabase លុប URL Hash (#access_token=...&type=recovery)
if (typeof window !== 'undefined' && window.location.hash) {
  if (window.location.hash.includes('type=recovery')) {
    try {
      sessionStorage.setItem('sb_recovery_mode', '1');
    } catch {}
  }
  if (
    window.location.hash.includes('error_code=otp_expired') ||
    window.location.hash.includes('error=access_denied')
  ) {
    try {
      sessionStorage.setItem('sb_recovery_expired', '1');
    } catch {}
  }
}

// Client-safe Supabase client with persistent 30-day session storage & automatic background token refresh
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

// 🛡️ Singleton Lock & Deduplication for Supabase Auth to prevent Refresh Token Rotation Race Conditions
// Multiple concurrent calls on page load (e.g. checkAdminRole, fetchClientExpiry, verifySession)
// will share the exact same promise instead of triggering conflicting refresh requests.
let activeSessionPromise: Promise<any> | null = null;
let activeUserPromise: Promise<any> | null = null;
let cachedUser: { user: any; timestamp: number } | null = null;

if (typeof window !== 'undefined') {
  const originalGetSession = supabase.auth.getSession.bind(supabase.auth);
  const originalGetUser = supabase.auth.getUser.bind(supabase.auth);

  supabase.auth.getSession = async function () {
    if (activeSessionPromise) {
      return activeSessionPromise;
    }
    activeSessionPromise = (originalGetSession() as any).finally(() => {
      activeSessionPromise = null;
    });
    return activeSessionPromise;
  };

  supabase.auth.getUser = async function (jwt?: string) {
    const now = Date.now();
    // Cache user for 5 seconds to prevent hammering Supabase Auth on initial render
    if (cachedUser && (now - cachedUser.timestamp) < 5000 && !jwt) {
      return { data: { user: cachedUser.user }, error: null };
    }

    if (activeUserPromise) {
      return activeUserPromise;
    }

    activeUserPromise = (originalGetUser(jwt) as any)
      .then((res: any) => {
        if (res?.data?.user) {
          cachedUser = { user: res.data.user, timestamp: Date.now() };
        }
        return res;
      })
      .finally(() => {
        activeUserPromise = null;
      });

    return activeUserPromise;
  };
}

/**
 * Authenticated fetch wrapper: automatically attaches the logged-in user's Supabase JWT Bearer token
 * so server API routes can cryptographically verify identity and prevent unauthorized access.
 */
export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  try {
    if (typeof window !== 'undefined') {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${session.access_token}`);
      }
    }
  } catch {
    // Let the server enforce 401 if session cannot be retrieved
  }
  return fetch(input, { ...init, headers });
}


