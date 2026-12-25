"use client";

/**
 * Compresses an image file directly in the browser before uploading:
 * - Resizes down to maxDimension (default 1280px), keeping aspect ratio
 * - Encodes to WebP (with JPEG fallback for older browsers)
 * - Never enlarges small images, skips GIFs/non-images, and falls back to the original file on any error
 * Typically shrinks 3-8 MB phone screenshots/photos down to ~80-250 KB (saves Vercel RAM + Storage + Bandwidth).
 */
export async function compressImageFile(
  file: File,
  options?: { maxDimension?: number; quality?: number }
): Promise<File> {
  if (typeof window === "undefined" || !file) return file;
  const type = String(file.type || "").toLowerCase();
  // Skip non-images or animated GIFs
  if (!type.startsWith("image/") || type === "image/gif") return file;
  // Already tiny (< 120 KB) -> skip unnecessary re-encode
  if (file.size < 120 * 1024 && (type === "image/webp" || type === "image/jpeg")) return file;

  const maxDimension = options?.maxDimension ?? 1280;
  const quality = options?.quality ?? 0.82;

  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image load failed"));
        el.src = objectUrl;
      });

      const origW = img.naturalWidth || img.width;
      const origH = img.naturalHeight || img.height;
      if (!origW || !origH) return file;

      const scale = Math.min(1, maxDimension / Math.max(origW, origH));
      const targetW = Math.max(1, Math.round(origW * scale));
      const targetH = Math.max(1, Math.round(origH * scale));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;

      ctx.drawImage(img, 0, 0, targetW, targetH);

      const toBlob = (mime: string) =>
        new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

      let blob = await toBlob("image/webp");
      let ext = "webp";
      let outMime = "image/webp";
      if (!blob || blob.type !== "image/webp") {
        blob = await toBlob("image/jpeg");
        ext = "jpg";
        outMime = "image/jpeg";
      }

      if (!blob || blob.size >= file.size) {
        return file;
      }

      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      return new File([blob], `${baseName}.${ext}`, {
        type: outMime,
        lastModified: Date.now(),
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}
