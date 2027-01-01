/**
 * Cloudflare Turnstile server-side verification helper.
 *
 * Behavior:
 * - When `TURNSTILE_SECRET_KEY` is configured: strictly requires a valid token
 *   verified against Cloudflare's siteverify API.
 * - When `TURNSTILE_SECRET_KEY` is NOT configured: allows requests through
 *   (with a one-time warning in production) so existing Login/Sign Up flows
 *   keep working until the owner adds the Turnstile keys in Vercel.
 */

let warnedMissingSecret = false;

export function isTurnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

export async function verifyTurnstileToken(
  token: unknown,
  remoteIp?: string
): Promise<{ ok: boolean; error?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();

  if (!secret) {
    if (!warnedMissingSecret && process.env.NODE_ENV === 'production') {
      warnedMissingSecret = true;
      console.warn(
        '[Turnstile] TURNSTILE_SECRET_KEY is not set; CAPTCHA verification is currently bypassed. Set NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY to enable bot protection.'
      );
    }
    return { ok: true };
  }

  const cleanToken = typeof token === 'string' ? token.trim() : '';
  if (!cleanToken || cleanToken.length > 4096) {
    return {
      ok: false,
      error: 'សូមបញ្ជាក់ថាអ្នកមិនមែនជា Bot (CAPTCHA) ជាមុនសិន!',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const formData = new URLSearchParams();
    formData.set('secret', secret);
    formData.set('response', cleanToken);
    if (remoteIp && remoteIp !== 'unknown') {
      formData.set('remoteip', remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        error: 'មិនអាចផ្ទៀងផ្ទាត់ CAPTCHA បានទេ សូមព្យាយាមម្ដងទៀត!',
      };
    }

    const data = (await res.json()) as { success?: boolean };
    if (!data?.success) {
      return {
        ok: false,
        error: 'CAPTCHA ផុតកំណត់ ឬមិនត្រឹមត្រូវ! សូមផ្ទៀងផ្ទាត់ម្ដងទៀត។',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'ការផ្ទៀងផ្ទាត់ CAPTCHA មានបញ្ហាតភ្ជាប់ សូមព្យាយាមម្ដងទៀត!',
    };
  } finally {
    clearTimeout(timeout);
  }
}
