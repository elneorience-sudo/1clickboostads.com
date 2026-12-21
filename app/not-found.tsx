import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center shadow-lg">
        <div className="text-6xl font-black text-blue-600 dark:text-blue-400 mb-3">
          404
        </div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          រកមិនឃើញទំព័រនេះទេ
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
          ទំព័រដែលបងកំពុងស្វែងរកប្រហែលជាត្រូវបានផ្លាស់ប្ដូរ ឬអត់មានទេ។
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
        >
          ត្រឡប់ទៅទំព័រដើម
        </Link>
      </div>
    </div>
  );
}
