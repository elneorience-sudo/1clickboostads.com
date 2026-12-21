"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global Error Boundary:", error);
  }, [error]);

  return (
    <html lang="km">
      <body className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6 font-sans">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-950/70 text-2xl">
            🚨
          </div>
          <h2 className="text-xl font-bold mb-2">
            ប្រព័ន្ធបានជួបបញ្ហាធ្ងន់ធ្ងរ
          </h2>
          <p className="text-sm text-slate-400 mb-6 leading-relaxed">
            សូមចុចប៊ូតុងខាងក្រោមដើម្បីផ្ទុកទំព័រឡើងវិញ។
          </p>
          {error?.digest && (
            <p className="mb-5 text-xs font-mono text-slate-500">
              Error ID: {error.digest}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => reset()}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition cursor-pointer"
            >
              សាកល្បងម្ដងទៀត
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = "/";
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800 text-sm font-semibold transition cursor-pointer"
            >
              ត្រឡប់ទៅទំព័រដើម
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
