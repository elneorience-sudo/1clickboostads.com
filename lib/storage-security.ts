import { supabaseAdmin } from '@/lib/supabase-admin';

const SLIPS_BUCKET = 'slips';
const SLIP_PRIVATE_PREFIX = 'storage://slips/';

export interface ImageValidationResult {
  valid: boolean;
  ext?: 'png' | 'jpg' | 'webp' | 'gif';
  mime?: string;
}

/**
 * Validates actual image file magic bytes (prevents disguised HTML/SVG/JS uploads).
 */
export function validateImageMagicBytes(buffer: Buffer): ImageValidationResult {
  if (!buffer || buffer.length < 12) return { valid: false };

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, ext: 'png', mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, ext: 'jpg', mime: 'image/jpeg' };
  }

  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { valid: true, ext: 'gif', mime: 'image/gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, ext: 'webp', mime: 'image/webp' };
  }

  return { valid: false };
}

/**
 * Formats an object path inside the private `slips` bucket for storage in DB.
 */
export function toSlipStorageRef(objectPath: string): string {
  return `${SLIP_PRIVATE_PREFIX}${objectPath.replace(/^\/+/, '')}`;
}

/**
 * Extracts object path inside `slips` bucket from either `storage://slips/...`
 * or legacy Supabase public/signed URLs. Returns null for data URLs or external URLs.
 */
export function extractSlipObjectPath(storedValue?: string | null): string | null {
  if (!storedValue || typeof storedValue !== 'string') return null;
  const trimmed = storedValue.trim();
  if (!trimmed || trimmed.startsWith('data:')) return null;

  if (trimmed.startsWith(SLIP_PRIVATE_PREFIX)) {
    const path = trimmed.slice(SLIP_PRIVATE_PREFIX.length).split('?')[0].replace(/^\/+/, '');
    return path && !path.includes('..') ? path : null;
  }

  // Legacy Supabase storage URL format: /storage/v1/object/(public|sign)/slips/<path>
  const match = trimmed.match(/\/storage\/v1\/object\/(?:public|sign|authenticated)\/slips\/([^?#]+)/i);
  if (match?.[1]) {
    try {
      const decoded = decodeURIComponent(match[1]).replace(/^\/+/, '');
      return decoded && !decoded.includes('..') ? decoded : null;
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * Generates a short-lived signed URL for an object in the private `slips` bucket.
 * Backward-compatible: returns data URLs or unrelated URLs as-is.
 */
export async function signSlipUrl(
  storedValue?: string | null,
  expiresInSec = 3600
): Promise<string | null> {
  if (!storedValue) return null;
  const objectPath = extractSlipObjectPath(storedValue);
  if (!objectPath) return storedValue;

  try {
    const { data, error } = await supabaseAdmin.storage
      .from(SLIPS_BUCKET)
      .createSignedUrl(objectPath, expiresInSec);
    if (error || !data?.signedUrl) {
      return storedValue;
    }
    return data.signedUrl;
  } catch {
    return storedValue;
  }
}

/**
 * Signs `slip_url` and all `payment_history[].slip_url` entries for a subscription record.
 */
export async function signClientSlipUrls<T extends Record<string, any>>(
  record: T,
  expiresInSec = 3600
): Promise<T> {
  if (!record || typeof record !== 'object') return record;

  const signedTopSlip = record.slip_url
    ? await signSlipUrl(record.slip_url, expiresInSec)
    : record.slip_url;

  let signedHistory = record.payment_history;
  if (Array.isArray(record.payment_history)) {
    signedHistory = await Promise.all(
      record.payment_history.map(async (entry: any) => {
        if (!entry?.slip_url) return entry;
        const signed = await signSlipUrl(entry.slip_url, expiresInSec);
        return { ...entry, slip_url: signed };
      })
    );
  }

  return {
    ...record,
    slip_url: signedTopSlip,
    payment_history: signedHistory,
  };
}

/**
 * Converts signed/public `slips` URLs back into canonical `storage://slips/<path>`
 * before persisting `payment_history` updates so DB never stores expiring tokens.
 */
export function normalizePaymentHistorySlipRefs(history: any[]): any[] {
  if (!Array.isArray(history)) return history;
  return history.map((entry: any) => {
    if (!entry?.slip_url) return entry;
    const objectPath = extractSlipObjectPath(entry.slip_url);
    if (!objectPath) return entry;
    return { ...entry, slip_url: toSlipStorageRef(objectPath) };
  });
}
