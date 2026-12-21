"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { authFetch } from '@/lib/supabase';

interface BankTx {
  id: string;
  trx_id: string;
  amount: number;
  currency: string;
  sender_name: string | null;
  raw_message: string;
  telegram_msg_id: number | null;
  received_at: string;
  status: 'unmatched' | 'matched';
  matched_email: string | null;
  matched_at: string | null;
}

interface BankTransactionsPanelProps {
  theme: 'light' | 'dark';
  lang?: 'kh' | 'en';
}

export default function BankTransactionsPanel({ theme, lang = 'kh' }: BankTransactionsPanelProps) {
  const [transactions, setTransactions] = useState<BankTx[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unmatched' | 'matched'>('all');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(false);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/bank-transactions');
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load bank transactions');
      }
      setTransactions(data.transactions || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/admin/bank-transactions');
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'Failed to load bank transactions');
        }
        setTransactions(data.transactions || []);
        setError(null);
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load bank transactions');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const unmatchedCount = transactions.filter((t) => t.status === 'unmatched').length;
  const matchedCount = transactions.filter((t) => t.status === 'matched').length;

  const filtered = transactions.filter((t) => {
    if (filter !== 'all' && t.status !== filter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (t.trx_id || '').toLowerCase().includes(q) ||
      (t.sender_name || '').toLowerCase().includes(q) ||
      (t.matched_email || '').toLowerCase().includes(q) ||
      (t.raw_message || '').toLowerCase().includes(q)
    );
  });

  const isDark = theme === 'dark';

  return (
    <div
      className={`mb-6 rounded-2xl border overflow-hidden shadow-sm ${
        isDark ? 'bg-[#161B22] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b ${
          isDark ? 'border-slate-800 bg-[#0D1117]/60' : 'border-slate-100 bg-slate-50'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex items-center gap-2 font-black text-sm cursor-pointer hover:opacity-80"
          >
            <span>🏦</span>
            <span>{lang === 'kh' ? 'បញ្ជីលុយចូលកុង (Bank Transactions)' : 'Bank Transactions'}</span>
            <span className="text-[11px] opacity-60">{expanded ? '▲' : '▼'}</span>
          </button>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            ⏳ Unmatched: {unmatchedCount}
          </span>
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
            ✓ Matched: {matchedCount}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadTransactions}
            disabled={loading}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition ${
              isDark
                ? 'bg-slate-800 border-slate-700 hover:bg-slate-700 text-slate-200'
                : 'bg-white border-slate-200 hover:bg-slate-100 text-slate-700'
            }`}
          >
            {loading ? '⏳...' : '🔄 Refresh'}
          </button>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white cursor-pointer transition"
          >
            {expanded
              ? lang === 'kh' ? 'លាក់តារាង' : 'Hide'
              : lang === 'kh' ? 'បើកមើលតារាង' : 'Show Table'}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['all', 'unmatched', 'matched'] as const).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition border ${
                    filter === key
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : isDark
                        ? 'bg-slate-800/70 text-slate-300 border-slate-700 hover:bg-slate-800'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {key === 'all'
                    ? `${lang === 'kh' ? 'ទាំងអស់' : 'All'} (${transactions.length})`
                    : key === 'unmatched'
                      ? `⏳ Unmatched (${unmatchedCount})`
                      : `✓ Matched (${matchedCount})`}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={lang === 'kh' ? 'ស្វែងរក Trx ID / ឈ្មោះ / Email...' : 'Search Trx ID / Sender / Email...'}
              className={`px-3 py-1.5 rounded-lg text-xs border outline-none min-w-[220px] ${
                isDark
                  ? 'bg-[#0D1117] border-slate-700 text-slate-100 placeholder-slate-500'
                  : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400'
              }`}
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs font-bold">
              ❌ {error}
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs text-left">
              <thead className={isDark ? 'bg-[#0D1117] text-slate-400' : 'bg-slate-50 text-slate-500'}>
                <tr>
                  <th className="py-2.5 px-3 font-bold">ថ្ងៃម៉ោង</th>
                  <th className="py-2.5 px-3 font-bold">Trx ID</th>
                  <th className="py-2.5 px-3 font-bold">ទឹកប្រាក់</th>
                  <th className="py-2.5 px-3 font-bold">អ្នកផ្ញើ</th>
                  <th className="py-2.5 px-3 font-bold text-center">ស្ថានភាព</th>
                  <th className="py-2.5 px-3 font-bold">អតិថិជន (Email)</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-6 text-slate-400 italic">
                      {loading ? 'កំពុងទាញទិន្នន័យ...' : 'មិនមានប្រតិបត្តិការទេ។'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((tx) => (
                    <tr
                      key={tx.id}
                      className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {tx.received_at
                          ? new Date(tx.received_at).toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' })
                          : '-'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-[11px]">{tx.trx_id}</td>
                      <td className="py-2.5 px-3 font-black whitespace-nowrap">
                        <span className={tx.currency === 'KHR' ? 'text-blue-500' : 'text-emerald-500'}>
                          {tx.currency === 'KHR'
                            ? `${Number(tx.amount).toLocaleString('en-US')} ៛`
                            : `$${Number(tx.amount).toFixed(2)}`}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">{tx.sender_name || '-'}</td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {tx.status === 'matched' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                            ✓ Matched
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            ⏳ Unmatched
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium">
                        {tx.matched_email ? (
                          <span className="text-indigo-500 dark:text-indigo-400">{tx.matched_email}</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
