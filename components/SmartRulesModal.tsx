"use client";

import React, { useState, useEffect } from 'react';
import { authFetch } from '@/lib/supabase';

export type SmartRuleDatePreset = 'today' | 'last_3d' | 'last_7d' | 'maximum';

export interface SmartRuleConfig {
  enabled: boolean;
  pauseZeroMessage: boolean;
  zeroMessageSpendThreshold: number;
  highCpaEnabled: boolean;
  highCpaAction: 'pause' | 'reduce_budget' | 'alert_only' | 'off';
  cpaThreshold: number;
  datePreset: SmartRuleDatePreset;
  autoScanInterval: number;
}

interface SmartRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  selectedAdAccount: string;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onRulesTriggered?: () => void;
  lang?: 'kh' | 'en';
}

export const DEFAULT_SMART_RULES_CONFIG: SmartRuleConfig = {
  enabled: false,
  pauseZeroMessage: true,
  zeroMessageSpendThreshold: 5,
  highCpaEnabled: true,
  highCpaAction: 'pause',
  cpaThreshold: 1.20,
  datePreset: 'today',
  autoScanInterval: 15,
};

function formatSummaryToast(data: any): string {
  const parts: string[] = [];
  if (Number(data?.pausedCount) > 0) parts.push(`ផ្អាក ${data.pausedCount} Ad`);
  if (Number(data?.reducedBudgetCount) > 0) parts.push(`បន្ថយ Budget ${data.reducedBudgetCount}`);
  if (Number(data?.alertOnlyCount) > 0) parts.push(`Alert ${data.alertOnlyCount}`);
  if (parts.length === 0) {
    return `🎯 Smart Rules: អនុវត្តសកម្មភាព ${data?.triggeredCount || 0} Ad(s)!`;
  }
  return `🎯 Smart Rules: ${parts.join(', ')}!`;
}

export default function SmartRulesModal({
  isOpen,
  onClose,
  theme,
  selectedAdAccount,
  showToast,
  onRulesTriggered,
  lang = 'kh'
}: SmartRulesModalProps) {
  const [config, setConfig] = useState<SmartRuleConfig>(DEFAULT_SMART_RULES_CONFIG);
  const [telegramChatId, setTelegramChatId] = useState<string>('');
  const [isLoadingServer, setIsLoadingServer] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunningCheck, setIsRunningCheck] = useState(false);
  const [checkResult, setCheckResult] = useState<any | null>(null);
  const [recentLogs, setRecentLogs] = useState<any[]>([]);

  const cleanAdAccountId = (selectedAdAccount || '').replace(/^act_/, '').trim();
  const configStorageKey = cleanAdAccountId ? `smart_ad_rules_config_${cleanAdAccountId}` : '';
  const logsStorageKey = cleanAdAccountId ? `smart_ad_rules_logs_${cleanAdAccountId}` : '';

  useEffect(() => {
    if (!isOpen) return;
    setCheckResult(null);

    let cancelled = false;
    const loadFromLocalFallback = () => {
      try {
        if (configStorageKey) {
          const saved = localStorage.getItem(configStorageKey);
          if (saved) {
            const parsed = JSON.parse(saved);
            setConfig({
              ...DEFAULT_SMART_RULES_CONFIG,
              ...parsed,
              highCpaEnabled:
                typeof parsed?.highCpaEnabled === 'boolean'
                  ? parsed.highCpaEnabled
                  : parsed?.highCpaAction !== 'off',
              datePreset: parsed?.datePreset || 'today',
            });
          } else {
            setConfig({ ...DEFAULT_SMART_RULES_CONFIG });
          }
        } else {
          setConfig({ ...DEFAULT_SMART_RULES_CONFIG });
        }

        const savedChatId = localStorage.getItem('client_telegram_chat_id') || '';
        setTelegramChatId(savedChatId);

        if (logsStorageKey) {
          const logs = localStorage.getItem(logsStorageKey);
          setRecentLogs(logs ? JSON.parse(logs) : []);
        } else {
          setRecentLogs([]);
        }
      } catch (e) {
        console.error("Failed to load smart rules local fallback:", e);
      }
    };

    loadFromLocalFallback();

    if (!cleanAdAccountId) return;

    const loadFromServer = async () => {
      setIsLoadingServer(true);
      try {
        const res = await authFetch(`/api/smart-rules/config?ad_account_id=${encodeURIComponent(cleanAdAccountId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data?.success) return;

        if (data.telegramChatId !== undefined) {
          setTelegramChatId(data.telegramChatId || '');
          try {
            if (data.telegramChatId) localStorage.setItem('client_telegram_chat_id', data.telegramChatId);
            else localStorage.removeItem('client_telegram_chat_id');
          } catch {}
        }

        if (data.hasSavedConfig && data.config) {
          const merged: SmartRuleConfig = {
            ...DEFAULT_SMART_RULES_CONFIG,
            ...data.config,
          };
          setConfig(merged);
          try {
            if (configStorageKey) localStorage.setItem(configStorageKey, JSON.stringify(merged));
          } catch {}
        }

        if (Array.isArray(data.logs)) {
          setRecentLogs(data.logs);
          try {
            if (logsStorageKey) localStorage.setItem(logsStorageKey, JSON.stringify(data.logs));
          } catch {}
        }
      } catch (e) {
        console.error("Failed to load smart rules from server:", e);
      } finally {
        if (!cancelled) setIsLoadingServer(false);
      }
    };

    loadFromServer();
    return () => {
      cancelled = true;
    };
  }, [isOpen, cleanAdAccountId, configStorageKey, logsStorageKey]);

  if (!isOpen) return null;

  const validateThresholds = (): string | null => {
    if (config.pauseZeroMessage) {
      if (!Number.isFinite(config.zeroMessageSpendThreshold) || config.zeroMessageSpendThreshold <= 0) {
        return lang === 'kh'
          ? '⚠️ កម្រិតចំណាយ Rule 1 ត្រូវតែធំជាង $0!'
          : '⚠️ Rule 1 spend limit must be greater than $0!';
      }
    }
    if (config.highCpaEnabled && config.highCpaAction !== 'off') {
      if (!Number.isFinite(config.cpaThreshold) || config.cpaThreshold <= 0) {
        return lang === 'kh'
          ? '⚠️ កម្រិត CPA Rule 2 ត្រូវតែធំជាង $0!'
          : '⚠️ Rule 2 CPA threshold must be greater than $0!';
      }
    }
    return null;
  };

  const handleSave = async () => {
    if (!configStorageKey || !cleanAdAccountId) {
      if (showToast) showToast("⚠️ សូមជ្រើសរើស Ad Account ជាមុនសិន!", "error");
      return;
    }

    const validationError = validateThresholds();
    if (validationError) {
      if (showToast) showToast(validationError, "error");
      return;
    }

    setIsSaving(true);
    try {
      const normalizedPayload: SmartRuleConfig = {
        ...config,
        highCpaAction: config.highCpaEnabled && config.highCpaAction === 'off' ? 'pause' : config.highCpaAction,
      };

      const res = await authFetch('/api/smart-rules/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ad_account_id: cleanAdAccountId,
          config: normalizedPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to save Smart Rules on server');
      }

      localStorage.setItem(configStorageKey, JSON.stringify(normalizedPayload));
      if (showToast) {
        showToast(
          lang === 'kh'
            ? `✅ បានរក្សាទុក Smart Ad Rules លើ Server (act_${cleanAdAccountId}) ជោគជ័យ! ប្រព័ន្ធនឹងតាមដាន 24/7`
            : `✅ Smart Ad Rules saved on server (act_${cleanAdAccountId})! 24/7 monitoring active.`,
          "success"
        );
      }
      onClose();
    } catch (err: any) {
      if (showToast) showToast("❌ បរាជ័យក្នុងការរក្សាទុក: " + err.message, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunCheckNow = async () => {
    if (!selectedAdAccount || !cleanAdAccountId) {
      if (showToast) showToast("⚠️ សូមជ្រើសរើស Ad Account ជាមុនសិន!", "error");
      return;
    }

    const validationError = validateThresholds();
    if (validationError) {
      if (showToast) showToast(validationError, "error");
      return;
    }

    setIsRunningCheck(true);
    setCheckResult(null);

    try {
      const customBotToken = typeof window !== 'undefined'
        ? (localStorage.getItem('system_telegram_bot_token') || undefined)
        : undefined;

      const res = await authFetch('/api/smart-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ad_account_id: cleanAdAccountId,
          config: {
            ...config,
            highCpaAction: config.highCpaEnabled && config.highCpaAction === 'off' ? 'pause' : config.highCpaAction,
            botToken: customBotToken,
          }
        })
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setCheckResult(data);
        if (Array.isArray(data.logs)) {
          setRecentLogs(data.logs);
          if (logsStorageKey) localStorage.setItem(logsStorageKey, JSON.stringify(data.logs));
        } else if (data.triggeredCount > 0) {
          const updatedLogs = [...data.actions, ...recentLogs].slice(0, 15);
          setRecentLogs(updatedLogs);
          if (logsStorageKey) localStorage.setItem(logsStorageKey, JSON.stringify(updatedLogs));
        }

        if (data.triggeredCount > 0) {
          if (showToast) showToast(formatSummaryToast(data), "info");
          if (onRulesTriggered) onRulesTriggered();
        } else if (Array.isArray(data.errors) && data.errors.length > 0) {
          if (showToast) showToast(`⚠️ ពិនិត្យចប់ តែមានបញ្ហា ${data.errors.length} ចំណុច`, "error");
        } else {
          if (showToast) {
            showToast(`✅ ពិនិត្យចប់: Ads កំពុងដំណើរការល្អ (${data.activeCount} Active Ads)!`, "success");
          }
        }
      } else {
        if (showToast) showToast("❌ Error: " + (data?.error || 'Scan failed'), "error");
      }
    } catch (err: any) {
      if (showToast) showToast("❌ មិនអាចភ្ជាប់ទៅកាន់ប្រព័ន្ធបានទេ: " + err.message, "error");
    } finally {
      setIsRunningCheck(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[999999] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className={`w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl shadow-2xl border overflow-hidden transition-all ${
          theme === 'dark'
            ? 'bg-[#0D1117] border-slate-800 text-slate-100 shadow-[0_25px_60px_rgba(0,0,0,0.8)]'
            : 'bg-white border-slate-200 text-slate-900 shadow-2xl'
        }`}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center text-white text-2xl shadow-lg shadow-indigo-500/25 shrink-0">
              🎯
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-black tracking-tight">
                  {lang === 'kh' ? 'ច្បាប់ការពារខាតលុយ' : 'Smart Ad Rules'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                  24/7 Server Guard
                </span>
                {isLoadingServer && (
                  <span className="text-[10px] text-slate-400">កំពុង Sync...</span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ប្រព័ន្ធតាមដានលើ Server 24/7 (ទោះបិទ Web) បិទ Ad អូតូពេលស៊ីលុយអត់សារ ឬ CPA ឡើងខ្ពស់
                {cleanAdAccountId && (
                  <span className="ml-2 inline-block px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 font-mono text-[10px] font-bold">
                    Account: act_{cleanAdAccountId}
                  </span>
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors text-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 custom-scrollbar text-xs sm:text-sm">

          {/* Master Switch */}
          <div className={`p-4 rounded-2xl border flex items-center justify-between gap-4 transition-all ${
            config.enabled
              ? (theme === 'dark' ? 'bg-indigo-950/20 border-indigo-500/40' : 'bg-indigo-50/80 border-indigo-300')
              : (theme === 'dark' ? 'bg-[#161B22]/60 border-slate-800' : 'bg-slate-50 border-slate-200')
          }`}>
            <div className="flex items-center gap-3">
              <span className="text-2xl">{config.enabled ? '🛡️' : '⚪'}</span>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  {lang === 'kh' ? 'ដំណើរការប្រព័ន្ធការពារខាតលុយស្វ័យប្រវត្តិ' : 'Enable Auto-Protection (Master Guard)'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {config.enabled
                    ? 'ប្រព័ន្ធតាមដានលើ Server រៀងរាល់ ៤ ម៉ោងម្ដង (24/7) និងរាល់ ១៥ នាទីពេលបើក Web'
                    : 'ប្រព័ន្ធការពារកំពុងបិទផ្អាក'}
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
                className="sr-only peer"
              />
              <div className="w-12 h-6 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-blue-600 peer-checked:to-indigo-600"></div>
            </label>
          </div>

          {/* Date Preset Selector */}
          <div className={`p-4 rounded-2xl border space-y-2 ${
            theme === 'dark' ? 'bg-[#161B22]/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
          }`}>
            <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
              📅 ចន្លោះពេលគណនា Spend &amp; CPA (Date Range):
            </label>
            <div className="flex flex-wrap gap-2">
              {([
                { key: 'today', label: 'ថ្ងៃនេះ (Today) 🔥' },
                { key: 'last_3d', label: '3 ថ្ងៃចុងក្រោយ' },
                { key: 'last_7d', label: '7 ថ្ងៃចុងក្រោយ' },
                { key: 'maximum', label: 'ទាំងអស់ (Lifetime)' },
              ] as Array<{ key: SmartRuleDatePreset; label: string }>).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setConfig({ ...config, datePreset: opt.key })}
                  className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer border ${
                    config.datePreset === opt.key
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-indigo-500 shadow-sm'
                      : (theme === 'dark' ? 'bg-[#0D1117] border-slate-800 text-slate-300 hover:border-slate-700' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200')
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Rule 1: Zero-Message Spend Guard */}
          <div className={`p-5 rounded-2xl border transition-all space-y-3.5 ${
            theme === 'dark' ? 'bg-[#161B22]/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
          }`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <span className="text-lg">🛑</span>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    {lang === 'kh' ? 'ច្បាប់ទី ១៖ បិទ Ad ពេលស៊ីលុយអត់សារ' : 'Rule 1: Zero-Message Guard'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ការពារកុំឱ្យស៊ីលុយឥតប្រយោជន៍ពេលគេងយប់។ ប្រសិនបើ Ad ចំណាយដល់កំណត់ហើយគ្មានអ្នកឆាតទាល់តែសោះ (0 Messages) ➡️ ផ្អាក (Pause) ភ្លាម!
                  </p>
                </div>
              </div>

              <input
                type="checkbox"
                checked={config.pauseZeroMessage}
                onChange={(e) => setConfig({ ...config, pauseZeroMessage: e.target.checked })}
                className="w-5 h-5 accent-indigo-600 cursor-pointer rounded mt-1 shrink-0"
              />
            </div>

            {config.pauseZeroMessage && (
              <div className="pt-2 pl-7 space-y-2">
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                  កម្រិតចំណាយអតិបរមាគ្មានសារ (Spend Limit):
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {[3, 5, 10, 15, 20].map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setConfig({ ...config, zeroMessageSpendThreshold: amount })}
                      className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer border ${
                        config.zeroMessageSpendThreshold === amount
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-indigo-500 shadow-sm'
                          : (theme === 'dark' ? 'bg-[#0D1117] border-slate-800 text-slate-300 hover:border-slate-700' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200')
                      }`}
                    >
                      ${amount} {amount === 5 ? '🔥 (ណែនាំ)' : ''}
                    </button>
                  ))}

                  <div className="flex items-center gap-1 ml-auto">
                    <span className="text-slate-400 font-bold">$</span>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      value={config.zeroMessageSpendThreshold || ''}
                      onChange={(e) => {
                        const v = e.target.value === '' ? 0 : Number(e.target.value);
                        setConfig({ ...config, zeroMessageSpendThreshold: Number.isFinite(v) ? v : 0 });
                      }}
                      className={`w-20 px-2.5 py-1.5 rounded-xl border text-xs font-mono font-bold outline-none ${
                        config.zeroMessageSpendThreshold <= 0
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300'
                          : (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900')
                      }`}
                    />
                  </div>
                </div>
                {config.zeroMessageSpendThreshold <= 0 && (
                  <p className="text-[10px] text-rose-500 font-bold">⚠️ កម្រិតចំណាយត្រូវតែធំជាង $0</p>
                )}
              </div>
            )}
          </div>

          {/* Rule 2: High CPA Guard */}
          <div className={`p-5 rounded-2xl border transition-all space-y-3.5 ${
            theme === 'dark' ? 'bg-[#161B22]/60 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
          }`}>
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-2.5">
                <span className="text-lg">📈</span>
                <div className="flex-1">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {lang === 'kh' ? 'ច្បាប់ទី ២៖ គ្រប់គ្រងថ្លៃដើមសារឡើងខ្ពស់' : 'Rule 2: High CPA Guard'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    ប្រសិនបើថ្លៃក្នុងមួយសារ (CPA) ឡើងលើសពីកម្រិតកំណត់ ➡️ អនុវត្តសកម្មភាពដែលអ្នកបានជ្រើសរើស (បន្ថយ Budget / Alert មាន Cooldown ១ ដង/ថ្ងៃ)។
                  </p>
                </div>
              </div>

              <input
                type="checkbox"
                checked={config.highCpaEnabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setConfig({
                    ...config,
                    highCpaEnabled: checked,
                    highCpaAction: checked && config.highCpaAction === 'off' ? 'pause' : config.highCpaAction,
                  });
                }}
                className="w-5 h-5 accent-indigo-600 cursor-pointer rounded mt-1 shrink-0"
              />
            </div>

            {config.highCpaEnabled && (
              <div className="pl-7 space-y-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1.5">
                    សកម្មភាពត្រូវអនុវត្តពេលថ្លៃសារឡើងខ្ពស់៖
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      { key: 'pause', label: '🛑 ផ្អាក Ad ភ្លាមៗ', desc: 'សុវត្ថិភាពបំផុត (ណែនាំ)' },
                      { key: 'reduce_budget', label: '📉 បន្ថយ Budget ៣០%', desc: 'Ad Set & CBO (១ ដង/ថ្ងៃ)' },
                      { key: 'alert_only', label: '🔔 Alert តាម Telegram', desc: 'កុំទាន់បិទ (១ ដង/ថ្ងៃ)' },
                    ].map((act) => (
                      <div
                        key={act.key}
                        onClick={() => setConfig({ ...config, highCpaAction: act.key as any })}
                        className={`p-3 rounded-xl border cursor-pointer transition-all ${
                          config.highCpaAction === act.key
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : (theme === 'dark' ? 'border-slate-800 bg-[#0D1117] text-slate-400 hover:border-slate-700' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100')
                        }`}
                      >
                        <div className="font-bold text-xs">{act.label}</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{act.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                    កម្រិតថ្លៃសារអតិបរមា (Max CPA Threshold):
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {[0.60, 0.80, 1.00, 1.20, 1.50, 2.00].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setConfig({ ...config, cpaThreshold: rate })}
                        className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer border ${
                          config.cpaThreshold === rate
                            ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white border-indigo-500 shadow-sm'
                            : (theme === 'dark' ? 'bg-[#0D1117] border-slate-800 text-slate-300 hover:border-slate-700' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200')
                        }`}
                      >
                        ${rate.toFixed(2)} {rate === 1.20 ? '🔥 (ណែនាំ)' : ''}
                      </button>
                    ))}

                    <div className="flex items-center gap-1 ml-auto">
                      <span className="text-slate-400 font-bold">$</span>
                      <input
                        type="number"
                        min="0.1"
                        step="0.05"
                        value={config.cpaThreshold || ''}
                        onChange={(e) => {
                          const v = e.target.value === '' ? 0 : Number(e.target.value);
                          setConfig({ ...config, cpaThreshold: Number.isFinite(v) ? v : 0 });
                        }}
                        className={`w-20 px-2.5 py-1.5 rounded-xl border text-xs font-mono font-bold outline-none ${
                          config.cpaThreshold <= 0
                            ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300'
                            : (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900')
                        }`}
                      />
                    </div>
                  </div>
                  {config.cpaThreshold <= 0 && (
                    <p className="text-[10px] text-rose-500 font-bold">⚠️ កម្រិត CPA ត្រូវតែធំជាង $0</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Telegram Status & Manual Check Trigger */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-center justify-between gap-4 ${
            theme === 'dark' ? 'bg-[#161B22]/40 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}>
            <div className="flex items-center gap-3">
              <span className="text-2xl">🤖</span>
              <div>
                <div className="font-bold text-xs text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Telegram Alert:</span>
                  {telegramChatId ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-mono text-[11px] flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      បានភ្ជាប់ (ID: {telegramChatId})
                    </span>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 text-[11px]">
                      ⚠️ មិនទាន់ភ្ជាប់ (សូមចូលទៅ Tab Telegram ដើម្បីភ្ជាប់)
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  រាល់ពេលប្រព័ន្ធបិទ Ad បន្ថយ Budget ឬ CPA ឡើងខ្ពស់ វានឹងផ្ញើសារប្រាប់តាម Telegram ភ្លាម!
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRunCheckNow}
              disabled={isRunningCheck}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shrink-0 ${
                isRunningCheck
                  ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm hover:scale-105 active:scale-95'
              }`}
            >
              {isRunningCheck ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  <span>កំពុងពិនិត្យ...</span>
                </>
              ) : (
                <>
                  <span>⚡ {lang === 'kh' ? 'ត្រួតពិនិត្យ Ad ឥឡូវនេះ' : 'Scan Ads Now'}</span>
                </>
              )}
            </button>
          </div>

          {/* Live Check Result Banner */}
          {checkResult && (
            <div className={`p-4 rounded-2xl border animate-in fade-in duration-200 text-xs ${
              checkResult.triggeredCount > 0
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}>
              <div className="font-bold flex items-center gap-2 mb-1">
                <span>{checkResult.triggeredCount > 0 ? '⚠️' : '✅'}</span>
                <span>លទ្ធផលនៃការត្រួតពិនិត្យជាក់ស្ដែង៖</span>
              </div>
              <p>
                បានពិនិត្យ <strong>{checkResult.activeCount} Active Ads</strong>។
                អនុវត្តសកម្មភាព <strong>{checkResult.triggeredCount} Ads</strong>
                {checkResult.pausedCount > 0 ? ` (ផ្អាក ${checkResult.pausedCount})` : ''}
                {checkResult.reducedBudgetCount > 0 ? ` (បន្ថយ Budget ${checkResult.reducedBudgetCount})` : ''}
                {checkResult.alertOnlyCount > 0 ? ` (Alert ${checkResult.alertOnlyCount})` : ''}
                {checkResult.skippedCooldownCount > 0 ? ` • រំលង Cooldown ថ្ងៃនេះ ${checkResult.skippedCooldownCount}` : ''}។
              </p>
              {Array.isArray(checkResult.errors) && checkResult.errors.length > 0 && (
                <div className="mt-2 pt-2 border-t border-rose-500/20 text-[10px] text-rose-600 dark:text-rose-300 space-y-0.5">
                  <div className="font-bold">⚠️ ចំណាំ / បញ្ហាពី Facebook API:</div>
                  {checkResult.errors.slice(0, 3).map((e: string, i: number) => (
                    <div key={i}>• {e}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Activity History Logs */}
          <div>
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center gap-2">
              <span>📋</span> កំណត់ត្រាសកម្មភាពថ្មីៗ (Recent Guard Logs)
            </h4>

            {recentLogs.length === 0 ? (
              <div className={`p-4 rounded-2xl border text-center text-xs text-slate-500 dark:text-slate-400 ${
                theme === 'dark' ? 'bg-[#0D1117] border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}>
                មិនទាន់មានកំណត់ត្រា Ad ជាប់ច្បាប់ខាតលុយនៅឡើយទេ (Ad ដំណើរការល្អ)
              </div>
            ) : (
              <div className="space-y-2 max-h-48 overflow-y-auto custom-scrollbar">
                {recentLogs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs font-mono ${
                      theme === 'dark' ? 'bg-[#161B22]/50 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-slate-100 truncate">
                        {log.adName || `Ad #${log.adId}`}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-400 break-words">
                        {log.reason}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        log.action === 'PAUSED'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30'
                          : log.action === 'REDUCED_BUDGET'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-400 border border-sky-500/30'
                      }`}>
                        {log.action}
                      </span>
                      <div className="text-[9px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {new Date(log.timestamp).toLocaleTimeString('km-KH', { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer border ${
              theme === 'dark' ? 'border-slate-800 text-slate-400 hover:bg-[#161B22]' : 'border-slate-300 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {lang === 'kh' ? 'បោះបង់' : 'Cancel'}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="btn-futuristic btn-shimmer px-6 py-2.5 rounded-xl font-black text-xs cursor-pointer shadow-lg disabled:opacity-60"
          >
            {isSaving ? (lang === 'kh' ? 'កំពុងរក្សាទុក...' : 'Saving...') : `💾 ${lang === 'kh' ? 'រក្សាទុកការកំណត់' : 'Save Smart Rules'}`}
          </button>
        </div>

      </div>
    </div>
  );
}
