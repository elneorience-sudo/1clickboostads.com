"use client";

import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { authFetch } from '@/lib/supabase';

interface RevenueHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  clients: any[];
  theme: 'light' | 'dark';
  lang?: 'kh' | 'en';
}

interface PaymentEntry {
  id: string;
  clientName: string;
  email: string;
  phone: string;
  date: string;
  dateKey: string; // YYYY-MM-DD (Asia/Phnom_Penh)
  amount: number;
  planName: string;
  planTier: 'starter' | 'pro' | 'vip' | 'other';
  status: 'approved' | 'pending' | 'rejected';
  approvalType: 'auto' | 'manual' | 'none';
  approvedBy: string | null;
  trxId: string;
  slipUrl: string | null;
  rejectReason: string | null;
}

interface BankTxRow {
  id: string;
  trx_id: string;
  amount: number;
  currency: string;
  sender_name: string | null;
  received_at: string;
  status: 'unmatched' | 'matched';
  matched_email: string | null;
}

type PeriodKey = 'all' | 'today' | '7d' | 'month' | 'last_month' | 'year' | 'custom';

function toPPDateKey(input: string | Date): string {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' });
}

function classifyPlanTier(planName: string, amount: number): 'starter' | 'pro' | 'vip' | 'other' {
  const lower = (planName || '').toLowerCase();
  if (lower.includes('vip') || lower.includes('agency') || Math.abs(amount - 35) <= 0.5) return 'vip';
  if (lower.includes('pro') || Math.abs(amount - 10) <= 0.5) return 'pro';
  if (lower.includes('starter') || Math.abs(amount - 5) <= 0.5) return 'starter';
  return 'other';
}

export default function RevenueHistoryModal({
  isOpen,
  onClose,
  clients,
  theme,
  lang = 'kh',
}: RevenueHistoryModalProps) {
  const isDark = theme === 'dark';
  const [activeTab, setActiveTab] = useState<'payments' | 'bank'>('payments');
  const [period, setPeriod] = useState<PeriodKey>('month');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [planFilter, setPlanFilter] = useState<'all' | 'starter' | 'pro' | 'vip'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'auto' | 'manual' | 'pending' | 'rejected'>('approved');
  const [search, setSearch] = useState('');

  const [bankTxs, setBankTxs] = useState<BankTxRow[]>([]);
  const [loadingBank, setLoadingBank] = useState(false);

  const fetchBankTxs = useCallback(async () => {
    setLoadingBank(true);
    try {
      const res = await authFetch('/api/admin/bank-transactions');
      const data = await res.json();
      if (data.success && Array.isArray(data.transactions)) {
        setBankTxs(data.transactions);
      }
    } catch {
      // ignore
    } finally {
      setLoadingBank(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/admin/bank-transactions');
        const data = await res.json();
        if (!cancelled && data.success && Array.isArray(data.transactions)) {
          setBankTxs(data.transactions);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const todayKey = useMemo(() => toPPDateKey(new Date()), []);
  const monthKey = todayKey.slice(0, 7);
  const yearKey = todayKey.slice(0, 4);

  const lastMonthKey = useMemo(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, [monthKey]);

  const sevenDaysAgoKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toPPDateKey(d);
  }, []);

  const allEntries = useMemo<PaymentEntry[]>(() => {
    const rows: PaymentEntry[] = [];
    for (const c of clients || []) {
      const history = Array.isArray(c.payment_history) ? c.payment_history : [];
      if (history.length > 0) {
        history.forEach((h: any, idx: number) => {
          const dt = h.verified_at || h.date || c.created_at || new Date().toISOString();
          const status: 'approved' | 'pending' | 'rejected' =
            h.status === 'approved' ? 'approved' : h.status === 'rejected' ? 'rejected' : 'pending';
          const amt = Number(h.amount ?? c.amount ?? 0);
          const planName = String(h.package || c.package_name || 'Standard');
          const approvedBy = h.approved_by ? String(h.approved_by) : null;
          const approvalType: 'auto' | 'manual' | 'none' =
            status !== 'approved' ? 'none' : h.verified_trx_id && !approvedBy ? 'auto' : 'manual';

          rows.push({
            id: `${c.id || c.email}_${idx}_${h.reference || dt}`,
            clientName: c.client_name || c.email?.split('@')[0] || 'Client',
            email: c.email || '',
            phone: c.phone || '',
            date: dt,
            dateKey: toPPDateKey(dt),
            amount: Number.isFinite(amt) ? amt : 0,
            planName,
            planTier: classifyPlanTier(planName, amt),
            status,
            approvalType,
            approvedBy,
            trxId: String(h.verified_trx_id || h.ocr_trx_id || h.reference || '-'),
            slipUrl: h.slip_url || null,
            rejectReason: h.reject_reason || null,
          });
        });
      } else if (c.slip_status === 'approved' && Number(c.amount) > 0) {
        const dt = c.start_date || c.created_at || new Date().toISOString();
        const amt = Number(c.amount || 0);
        const planName = String(c.package_name || 'Standard');
        rows.push({
          id: `${c.id || c.email}_base`,
          clientName: c.client_name || c.email?.split('@')[0] || 'Client',
          email: c.email || '',
          phone: c.phone || '',
          date: dt,
          dateKey: toPPDateKey(dt),
          amount: amt,
          planName,
          planTier: classifyPlanTier(planName, amt),
          status: 'approved',
          approvalType: 'manual',
          approvedBy: 'Admin',
          trxId: '-',
          slipUrl: c.slip_url || null,
          rejectReason: null,
        });
      }
    }
    return rows.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [clients]);

  const matchesPeriod = useCallback(
    (dateKey: string): boolean => {
      if (!dateKey || period === 'all') return true;
      if (period === 'today') return dateKey === todayKey;
      if (period === '7d') return dateKey >= sevenDaysAgoKey && dateKey <= todayKey;
      if (period === 'month') return dateKey.startsWith(monthKey);
      if (period === 'last_month') return dateKey.startsWith(lastMonthKey);
      if (period === 'year') return dateKey.startsWith(yearKey);
      if (period === 'custom') {
        if (customFrom && dateKey < customFrom) return false;
        if (customTo && dateKey > customTo) return false;
        return true;
      }
      return true;
    },
    [period, todayKey, sevenDaysAgoKey, monthKey, lastMonthKey, yearKey, customFrom, customTo]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allEntries.filter((e) => {
      if (!matchesPeriod(e.dateKey)) return false;
      if (planFilter !== 'all' && e.planTier !== planFilter) return false;
      if (statusFilter === 'approved' && e.status !== 'approved') return false;
      if (statusFilter === 'auto' && e.approvalType !== 'auto') return false;
      if (statusFilter === 'manual' && e.approvalType !== 'manual') return false;
      if (statusFilter === 'pending' && e.status !== 'pending') return false;
      if (statusFilter === 'rejected' && e.status !== 'rejected') return false;
      if (q) {
        const hay = `${e.clientName} ${e.email} ${e.planName} ${e.trxId} ${e.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEntries, matchesPeriod, planFilter, statusFilter, search]);

  const filteredBankTxs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bankTxs.filter((tx) => {
      const dk = tx.received_at ? toPPDateKey(tx.received_at) : '';
      if (!matchesPeriod(dk)) return false;
      if (q) {
        const hay = `${tx.trx_id} ${tx.sender_name || ''} ${tx.matched_email || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bankTxs, matchesPeriod, search]);

  // Global KPI stats
  const kpis = useMemo(() => {
    const approvedAll = allEntries.filter((e) => e.status === 'approved');
    const todaySum = approvedAll.filter((e) => e.dateKey === todayKey).reduce((s, e) => s + e.amount, 0);
    const monthSum = approvedAll.filter((e) => e.dateKey.startsWith(monthKey)).reduce((s, e) => s + e.amount, 0);
    const filteredApproved = filteredEntries.filter((e) => e.status === 'approved');
    const filteredSum = filteredApproved.reduce((s, e) => s + e.amount, 0);
    const autoCount = filteredApproved.filter((e) => e.approvalType === 'auto').length;
    const manualCount = filteredApproved.filter((e) => e.approvalType === 'manual').length;
    const avg = filteredApproved.length > 0 ? filteredSum / filteredApproved.length : 0;

    return { todaySum, monthSum, filteredSum, filteredCount: filteredApproved.length, autoCount, manualCount, avg };
  }, [allEntries, filteredEntries, todayKey, monthKey]);

  // 14-day revenue bar chart
  const dailyTrend = useMemo(() => {
    const approvedAll = allEntries.filter((e) => e.status === 'approved');
    const days: { key: string; label: string; amount: number; count: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = toPPDateKey(d);
      const label = key.slice(5); // MM-DD
      const dayItems = approvedAll.filter((e) => e.dateKey === key);
      days.push({
        key,
        label,
        amount: dayItems.reduce((s, e) => s + e.amount, 0),
        count: dayItems.length,
      });
    }
    const maxVal = Math.max(...days.map((x) => x.amount), 1);
    return { days, maxVal };
  }, [allEntries]);

  // Breakdown by plan
  const planBreakdown = useMemo(() => {
    const approved = filteredEntries.filter((e) => e.status === 'approved');
    const total = approved.reduce((s, e) => s + e.amount, 0) || 1;
    const tiers = [
      { key: 'starter', label: 'Starter Plan ($5)', color: 'bg-sky-500' },
      { key: 'pro', label: 'Pro Plan ($10)', color: 'bg-indigo-500' },
      { key: 'vip', label: 'VIP Agency ($35)', color: 'bg-amber-500' },
      { key: 'other', label: 'ផ្សេងៗ (Other)', color: 'bg-slate-400' },
    ] as const;

    return tiers.map((t) => {
      const items = approved.filter((e) => e.planTier === t.key);
      const amount = items.reduce((s, e) => s + e.amount, 0);
      return {
        ...t,
        count: items.length,
        amount,
        pct: Math.round((amount / total) * 100),
      };
    });
  }, [filteredEntries]);

  const bankSummary = useMemo(() => {
    let usdTotal = 0;
    let khrTotal = 0;
    let usdMatched = 0;
    let khrMatched = 0;
    for (const tx of filteredBankTxs) {
      const amt = Number(tx.amount) || 0;
      if (tx.currency === 'KHR') {
        khrTotal += amt;
        if (tx.status === 'matched') khrMatched += amt;
      } else {
        usdTotal += amt;
        if (tx.status === 'matched') usdMatched += amt;
      }
    }
    return { usdTotal, khrTotal, usdMatched, khrMatched };
  }, [filteredBankTxs]);

  const handleExportCSV = () => {
    const header = ['Date', 'Client Name', 'Email', 'Phone', 'Plan', 'Amount ($)', 'Status', 'Approval Type', 'Approved By', 'Trx ID / Ref', 'Slip URL'];
    const lines = filteredEntries.map((e) =>
      [
        new Date(e.date).toLocaleString('en-GB', { timeZone: 'Asia/Phnom_Penh' }),
        e.clientName,
        e.email,
        e.phone,
        e.planName,
        e.amount.toFixed(2),
        e.status,
        e.approvalType,
        e.approvedBy || '',
        e.trxId,
        e.slipUrl || '',
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = '\uFEFF' + [header.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `revenue-history-${period}-${todayKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className={`w-full max-w-6xl max-h-[92vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden ${
          isDark ? 'bg-[#0D1117] border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b shrink-0 ${
            isDark ? 'bg-[#161B22] border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-xl text-white shadow-md">
              💰
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black">
                {lang === 'kh' ? 'ប្រវត្តិចំណូលសរុប (Revenue History — Full Option)' : 'Total Revenue History (Full Option)'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {lang === 'kh'
                  ? 'តាមដានចំណូលប្រចាំថ្ងៃ, ប្រចាំខែ, គម្រោង, Auto/Manual Approve និងប្រតិបត្តិការធនាគារពិត'
                  : 'Track daily, monthly, per-plan, Auto/Manual approvals & real bank transactions'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer transition flex items-center gap-1.5 shadow-sm"
            >
              <span>📥</span> <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className={`w-9 h-9 rounded-xl border font-bold text-sm cursor-pointer transition flex items-center justify-center ${
                isDark ? 'border-slate-700 hover:bg-slate-800 text-slate-300' : 'border-slate-200 hover:bg-slate-100 text-slate-600'
              }`}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Period Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['today', 'ថ្ងៃនេះ'],
                ['7d', '៧ ថ្ងៃ'],
                ['month', 'ខែនេះ'],
                ['last_month', 'ខែមុន'],
                ['year', 'ឆ្នាំនេះ'],
                ['all', 'ទាំងអស់'],
                ['custom', 'ជ្រើសថ្ងៃ'],
              ] as [PeriodKey, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPeriod(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
                  period === k
                    ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                    : isDark
                      ? 'bg-[#161B22] border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}

            {period === 'custom' && (
              <div className="flex items-center gap-1.5 ml-1">
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className={`px-2 py-1 rounded-lg border text-xs ${
                    isDark ? 'bg-[#161B22] border-slate-700 text-white' : 'bg-white border-slate-300'
                  }`}
                />
                <span className="text-xs text-slate-400">→</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className={`px-2 py-1 rounded-lg border text-xs ${
                    isDark ? 'bg-[#161B22] border-slate-700 text-white' : 'bg-white border-slate-300'
                  }`}
                />
              </div>
            )}
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-amber-500/30' : 'bg-amber-50 border-amber-200'}`}>
              <div className="text-[10px] font-bold uppercase text-amber-500">ចំណូលតាម Filter</div>
              <div className="text-2xl font-black font-mono text-amber-500 mt-1">${kpis.filteredSum.toFixed(2)}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{kpis.filteredCount} ប្រតិបត្តិការ</div>
            </div>
            <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-slate-800' : 'bg-emerald-50 border-emerald-200'}`}>
              <div className="text-[10px] font-bold uppercase text-emerald-500">ថ្ងៃនេះ</div>
              <div className="text-xl font-black font-mono text-emerald-500 mt-1">${kpis.todaySum.toFixed(2)}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">{todayKey}</div>
            </div>
            <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-slate-800' : 'bg-indigo-50 border-indigo-200'}`}>
              <div className="text-[10px] font-bold uppercase text-indigo-500">ខែនេះ ({monthKey})</div>
              <div className="text-xl font-black font-mono text-indigo-500 mt-1">${kpis.monthSum.toFixed(2)}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">Avg: ${kpis.avg.toFixed(2)} / វិក្កយបត្រ</div>
            </div>
            <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-slate-800' : 'bg-sky-50 border-sky-200'}`}>
              <div className="text-[10px] font-bold uppercase text-sky-500">🤖 Auto vs 👨‍💻 Manual</div>
              <div className="text-lg font-black mt-1 flex items-center gap-2">
                <span className="text-emerald-500">{kpis.autoCount}</span>
                <span className="text-slate-400 text-xs">/</span>
                <span className="text-blue-500">{kpis.manualCount}</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Auto-Approved / Manual</div>
            </div>
            <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <div className="text-[10px] font-bold uppercase text-slate-400">🏦 ចូលកុងធនាគារ</div>
              <div className="text-sm font-black font-mono text-emerald-500 mt-1">${bankSummary.usdTotal.toFixed(2)}</div>
              <div className="text-xs font-bold font-mono text-blue-500">{bankSummary.khrTotal.toLocaleString('en-US')} ៛</div>
            </div>
          </div>

          {/* Charts Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 14-day Trend */}
            <div className={`lg:col-span-2 p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-black">📈 និន្នាការចំណូល ១៤ ថ្ងៃចុងក្រោយ (USD)</h3>
                <span className="text-[10px] text-slate-400">Hover លើរបារដើម្បីមើលលម្អិត</span>
              </div>
              <div className="h-32 flex items-end gap-1.5">
                {dailyTrend.days.map((d) => {
                  const pct = Math.max(d.amount > 0 ? 8 : 2, Math.round((d.amount / dailyTrend.maxVal) * 100));
                  return (
                    <div key={d.key} className="flex-1 flex flex-col items-center gap-1 group relative h-full justify-end">
                      <div className="opacity-0 group-hover:opacity-100 transition pointer-events-none absolute -top-7 bg-slate-900 text-white text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap z-10 shadow">
                        {d.label}: ${d.amount.toFixed(2)} ({d.count})
                      </div>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-md transition-all ${
                          d.amount > 0
                            ? 'bg-gradient-to-t from-amber-500 to-orange-400 group-hover:from-emerald-500 group-hover:to-emerald-400'
                            : isDark
                              ? 'bg-slate-800'
                              : 'bg-slate-200'
                        }`}
                      />
                      <span className="text-[9px] text-slate-400 font-mono truncate w-full text-center">
                        {d.label.slice(3)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Plan Breakdown */}
            <div className={`p-4 rounded-2xl border ${isDark ? 'bg-[#161B22] border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
              <h3 className="text-xs font-black mb-3">📦 បែងចែកចំណូលតាមគម្រោង</h3>
              <div className="space-y-3">
                {planBreakdown.map((p) => (
                  <div key={p.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span>{p.label}</span>
                      <span className="font-mono">
                        ${p.amount.toFixed(2)} <span className="text-slate-400 font-normal">({p.count})</span>
                      </span>
                    </div>
                    <div className={`w-full h-2 rounded-full overflow-hidden ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                      <div className={`h-full ${p.color} transition-all`} style={{ width: `${p.pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sub-Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('payments')}
                className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer border transition ${
                  activeTab === 'payments'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : isDark
                      ? 'bg-[#161B22] border-slate-700 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                🧾 ប្រវត្តិបង់ប្រាក់អតិថិជន ({filteredEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bank')}
                className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer border transition ${
                  activeTab === 'bank'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : isDark
                      ? 'bg-[#161B22] border-slate-700 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                🏦 លុយចូលកុងធនាគារ ({filteredBankTxs.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'payments' && (
                <>
                  <select
                    value={planFilter}
                    onChange={(e) => setPlanFilter(e.target.value as any)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none ${
                      isDark ? 'bg-[#161B22] border-slate-700 text-white' : 'bg-white border-slate-200'
                    }`}
                  >
                    <option value="all">គ្រប់គម្រោង</option>
                    <option value="starter">Starter ($5)</option>
                    <option value="pro">Pro ($10)</option>
                    <option value="vip">VIP ($35)</option>
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none ${
                      isDark ? 'bg-[#161B22] border-slate-700 text-white' : 'bg-white border-slate-200'
                    }`}
                  >
                    <option value="approved">✓ Approved ទាំងអស់</option>
                    <option value="auto">🤖 Auto-Approved</option>
                    <option value="manual">👨‍💻 Manual Approved</option>
                    <option value="pending">⏳ Pending</option>
                    <option value="rejected">✕ Rejected</option>
                    <option value="all">ទាំងអស់ (All)</option>
                  </select>
                </>
              )}
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ស្វែងរកឈ្មោះ / Email / Trx ID..."
                className={`px-3 py-1.5 rounded-xl border text-xs outline-none min-w-[200px] ${
                  isDark ? 'bg-[#161B22] border-slate-700 text-white placeholder-slate-500' : 'bg-white border-slate-200'
                }`}
              />
            </div>
          </div>

          {/* Data Table */}
          <div className={`overflow-x-auto rounded-2xl border ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
            {activeTab === 'payments' ? (
              <table className="w-full text-xs text-left">
                <thead className={isDark ? 'bg-[#161B22] text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <tr>
                    <th className="py-3 px-3 font-bold">ថ្ងៃម៉ោង</th>
                    <th className="py-3 px-3 font-bold">អតិថិជន</th>
                    <th className="py-3 px-3 font-bold">គម្រោង</th>
                    <th className="py-3 px-3 font-bold">ទឹកប្រាក់</th>
                    <th className="py-3 px-3 font-bold text-center">ស្ថានភាព / វិធី</th>
                    <th className="py-3 px-3 font-bold">Trx ID / Ref</th>
                    <th className="py-3 px-3 font-bold text-center">Slip</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400 italic">
                        មិនមានប្រវត្តិបង់ប្រាក់តាមលក្ខខណ្ឌនេះទេ។
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((e) => (
                      <tr key={e.id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                          {new Date(e.date).toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' })}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold">{e.clientName}</div>
                          <div className="text-[10px] text-slate-400">{e.email}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium">{e.planName}</td>
                        <td className="py-2.5 px-3 font-black font-mono text-emerald-500 whitespace-nowrap">
                          ${e.amount.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          {e.status === 'approved' ? (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                e.approvalType === 'auto'
                                  ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                                  : 'bg-blue-500/15 text-blue-500 border-blue-500/30'
                              }`}
                            >
                              {e.approvalType === 'auto' ? '🤖 Auto-Approved' : `👨‍💻 Manual${e.approvedBy ? ` (${e.approvedBy})` : ''}`}
                            </span>
                          ) : e.status === 'rejected' ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/15 text-red-500 border border-red-500/30">
                                ✕ Rejected
                              </span>
                              {e.rejectReason && (
                                <span className="text-[9px] text-red-400 max-w-[160px] truncate" title={e.rejectReason}>
                                  {e.rejectReason}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                              ⏳ Pending
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{e.trxId}</td>
                        <td className="py-2.5 px-3 text-center">
                          {e.slipUrl ? (
                            <a
                              href={e.slipUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-500 hover:underline font-bold"
                            >
                              មើល ↗
                            </a>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className={isDark ? 'bg-[#161B22] text-slate-400' : 'bg-slate-50 text-slate-500'}>
                  <tr>
                    <th className="py-3 px-3 font-bold">ថ្ងៃម៉ោង</th>
                    <th className="py-3 px-3 font-bold">Trx ID</th>
                    <th className="py-3 px-3 font-bold">ទឹកប្រាក់</th>
                    <th className="py-3 px-3 font-bold">អ្នកផ្ញើ</th>
                    <th className="py-3 px-3 font-bold text-center">ស្ថានភាព</th>
                    <th className="py-3 px-3 font-bold">អតិថិជន (Email)</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                  {loadingBank ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-400">កំពុងទាញទិន្នន័យ...</td>
                    </tr>
                  ) : filteredBankTxs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-slate-400 italic">
                        មិនមានប្រតិបត្តិការធនាគារទេ។
                      </td>
                    </tr>
                  ) : (
                    filteredBankTxs.map((tx) => (
                      <tr key={tx.id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                        <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                          {new Date(tx.received_at).toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' })}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[11px]">{tx.trx_id}</td>
                        <td className="py-2.5 px-3 font-black font-mono whitespace-nowrap">
                          <span className={tx.currency === 'KHR' ? 'text-blue-500' : 'text-emerald-500'}>
                            {tx.currency === 'KHR'
                              ? `${Number(tx.amount).toLocaleString('en-US')} ៛`
                              : `$${Number(tx.amount).toFixed(2)}`}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">{tx.sender_name || '-'}</td>
                        <td className="py-2.5 px-3 text-center">
                          {tx.status === 'matched' ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                              ✓ Matched
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                              ⏳ Unmatched
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">{tx.matched_email || '-'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
