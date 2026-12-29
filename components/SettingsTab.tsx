"use client";

import React, { useState, useEffect } from 'react';
import { supabase, authFetch } from '@/lib/supabase';
import { validateNewPasswordPolicy } from '@/lib/password-policy';
import PasswordStrengthMeter from '@/components/PasswordStrengthMeter';
import TrustedDevicesPanel from '@/components/TrustedDevicesPanel';

interface SettingsTabProps {
  theme: 'light' | 'dark';
  setTheme?: (theme: 'light' | 'dark') => void;
  lang?: 'kh' | 'en';
  setLang?: (lang: 'kh' | 'en') => void;
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export default function SettingsTab({ theme, setTheme, lang = 'kh', setLang, showToast }: SettingsTabProps) {
  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (showToast) showToast(msg, type);
    else if (typeof window !== 'undefined') window.alert(msg);
  };
  // Password states
  const [currentPassInput, setCurrentPassInput] = useState("");
  const [newPassInput, setNewPassInput] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isPasswordSavedSuccess, setIsPasswordSavedSuccess] = useState(false);
  const [passwordStatusMsg, setPasswordStatusMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Client Telegram Notification states
  const [telegramChatId, setTelegramChatId] = useState("");
  const [savedChatId, setSavedChatId] = useState<string | null>(null);
  const [alertDisapproved, setAlertDisapproved] = useState(true);
  const [alertBilling, setAlertBilling] = useState(true);
  const [alertExpiry, setAlertExpiry] = useState(true);
  const [alertBoost, setAlertBoost] = useState(true);
  const [alertApproved, setAlertApproved] = useState(true);
  const [isSavingTelegram, setIsSavingTelegram] = useState(false);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramStatusMsg, setTelegramStatusMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // ទាញយកព័ត៌មាន Telegram ពី Server (Supabase user_metadata) ជាប្រភពពិតតែមួយគត់ (ការពារច្រឡំ ID ពេលប្ដូរគណនីលើ Browser តែមួយ!)
  useEffect(() => {
    let isMounted = true;

    const applyLocalFallback = (skipKeys?: Set<string>) => {
      if (!isMounted) return;
      const readLocal = (key: string, setter: (v: boolean) => void) => {
        if (skipKeys?.has(key)) return;
        const val = localStorage.getItem(`client_alert_${key}`);
        if (val !== null) setter(val === 'true');
      };
      readLocal('disapproved', setAlertDisapproved);
      readLocal('billing', setAlertBilling);
      readLocal('expiry', setAlertExpiry);
      readLocal('boost', setAlertBoost);
      readLocal('approved', setAlertApproved);
    };

    const loadTelegramSettings = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!isMounted) return;

        const remoteId = String(user?.user_metadata?.telegram_chat_id || '').trim();
        if (remoteId) {
          setTelegramChatId(remoteId);
          setSavedChatId(remoteId);
          localStorage.setItem('client_telegram_chat_id', remoteId);
        } else {
          // លុប ID ចាស់ក្នុង localStorage ចោល ដើម្បីកុំឱ្យច្រឡំយក Telegram របស់គណនីផ្សេងមកប្រើ!
          localStorage.removeItem('client_telegram_chat_id');
          setTelegramChatId("");
          setSavedChatId(null);
        }

        const remotePrefs = user?.user_metadata?.telegram_alert_prefs;
        const syncedKeys = new Set<string>();
        if (remotePrefs && typeof remotePrefs === 'object' && !Array.isArray(remotePrefs)) {
          const applyRemote = (key: string, setter: (v: boolean) => void) => {
            if (key in remotePrefs) {
              const boolVal = Boolean(remotePrefs[key]);
              setter(boolVal);
              localStorage.setItem(`client_alert_${key}`, String(boolVal));
              syncedKeys.add(key);
            }
          };
          applyRemote('disapproved', setAlertDisapproved);
          applyRemote('billing', setAlertBilling);
          applyRemote('expiry', setAlertExpiry);
          applyRemote('boost', setAlertBoost);
          applyRemote('approved', setAlertApproved);
        }
        applyLocalFallback(syncedKeys);
      } catch {
        applyLocalFallback();
      }
    };
    loadTelegramSettings();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleToggleAlertPref = async (
    key: 'boost' | 'approved' | 'disapproved' | 'billing' | 'expiry',
    checked: boolean
  ) => {
    const prevValue =
      key === 'boost' ? alertBoost :
      key === 'approved' ? alertApproved :
      key === 'disapproved' ? alertDisapproved :
      key === 'billing' ? alertBilling :
      alertExpiry;

    const setState = (val: boolean) => {
      if (key === 'boost') setAlertBoost(val);
      else if (key === 'approved') setAlertApproved(val);
      else if (key === 'disapproved') setAlertDisapproved(val);
      else if (key === 'billing') setAlertBilling(val);
      else setAlertExpiry(val);
    };

    const storageKey = `client_alert_${key}`;
    setState(checked);
    try { localStorage.setItem(storageKey, String(checked)); } catch {}

    try {
      const { error: prefErr } = await supabase.auth.updateUser({
        data: { telegram_alert_prefs: { [key]: checked } }
      });
      if (prefErr) throw prefErr;
    } catch (err: any) {
      setState(prevValue);
      try { localStorage.setItem(storageKey, String(prevValue)); } catch {}
      const msg = (lang === 'kh' ? '❌ មិនអាចរក្សាទុកការកំណត់បាន: ' : '❌ Failed to save preference: ') + (err?.message || 'Error');
      setTelegramStatusMsg({ text: msg, type: 'error' });
      notify(msg, 'error');
    }
  };

  // 💾 រក្សាទុក Telegram Settings របស់អតិថិជន
  const handleSaveTelegram = async () => {
    if (!telegramChatId.trim()) {
      notify(lang === 'kh' ? "⚠️ សូមបញ្ចូលលេខ Telegram Chat ID របស់អ្នក!" : "⚠️ Please enter your Telegram Chat ID!", "error");
      return;
    }

    const cleanId = telegramChatId.trim();
    if (!/^[0-9]{5,20}$/.test(cleanId)) {
      const msg = lang === 'kh'
        ? "⚠️ សូមបញ្ចូល Telegram User ID ផ្ទាល់ខ្លួន (លេខវិជ្ជមាន 5–20 ខ្ទង់ពី @userinfobot) — មិនអនុញ្ញាត Group ID ទេ!"
        : "⚠️ Please enter your personal numeric Telegram User ID (5–20 digits from @userinfobot). Group IDs are not allowed.";
      setTelegramStatusMsg({ text: msg, type: 'error' });
      notify(msg, "error");
      return;
    }

    setIsSavingTelegram(true);
    setTelegramStatusMsg(null);

    try {
      // 🔒 រក្សាទុកចូល Server ជាមុនសិន — អនុញ្ញាតឱ្យ Server ពិនិត្យកុំឱ្យជាន់ ID ជាមួយគណនីផ្សេង!
      const { error: updateErr } = await supabase.auth.updateUser({
        data: {
          telegram_chat_id: cleanId,
          telegram_alert_prefs: {
            boost: alertBoost,
            approved: alertApproved,
            disapproved: alertDisapproved,
            billing: alertBilling,
            expiry: alertExpiry,
          }
        }
      });
      if (updateErr) {
        throw new Error(updateErr.message || (lang === 'kh' ? 'មិនអាចរក្សាទុក Telegram ID បានទេ!' : 'Failed to save Telegram ID!'));
      }

      localStorage.setItem('client_telegram_chat_id', cleanId);
      localStorage.setItem('client_alert_disapproved', String(alertDisapproved));
      localStorage.setItem('client_alert_billing', String(alertBilling));
      localStorage.setItem('client_alert_expiry', String(alertExpiry));
      localStorage.setItem('client_alert_boost', String(alertBoost));
      localStorage.setItem('client_alert_approved', String(alertApproved));

      setSavedChatId(cleanId);
      setTelegramStatusMsg({
        text: lang === 'kh'
          ? "✅ បានរក្សាទុកការកំណត់ Telegram ដោយជោគជ័យ! សូមចុចប៊ូតុង 'តេស្តផ្ញើសារ' ខាងក្រោមដើម្បីបញ្ជាក់ការតភ្ជាប់។"
          : "✅ Telegram settings saved! Click 'Send Test Alert' below to verify the connection.",
        type: 'success'
      });
    } catch (err: any) {
      setTelegramStatusMsg({ text: (lang === 'kh' ? "❌ បរាជ័យ: " : "❌ Failed: ") + err.message, type: 'error' });
    } finally {
      setIsSavingTelegram(false);
    }
  };

  // 📲 សាកល្បងតេស្តផ្ញើសារ Telegram ទៅកាន់ Client
  const handleTestClientTelegram = async () => {
    const targetId = telegramChatId.trim() || savedChatId;
    if (!targetId) {
      notify(lang === 'kh' ? "⚠️ សូមបញ្ចូល និងរក្សាទុក Telegram Chat ID ជាមុនសិន!" : "⚠️ Please enter and save your Telegram Chat ID first!", "error");
      return;
    }

    setIsTestingTelegram(true);
    setTelegramStatusMsg(null);

    try {
      const res = await authFetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'test',
          chatId: targetId
        })
      });
      const data = await res.json();
      if (data.success) {
        setTelegramStatusMsg({
          text: lang === 'kh'
            ? `🎉 សារតេស្តបានផ្ញើទៅកាន់ Telegram (ID: ${targetId}) របស់អ្នកជោគជ័យ! សូមបើក Telegram ដើម្បីពិនិត្យ។`
            : `🎉 Test alert sent successfully to Telegram (ID: ${targetId})! Please check your Telegram app.`,
          type: 'success'
        });
      } else {
        setTelegramStatusMsg({
          text: lang === 'kh'
            ? `⚠️ មិនអាចផ្ញើសារបាន: ${data.error || "សូមប្រាកដថាអ្នកបានចុច Start ជាមួយ Bot ឬ Chat ID ត្រឹមត្រូវ"}`
            : `⚠️ Could not send alert: ${data.error || "Please make sure you pressed Start on the Bot and your Chat ID is correct."}`,
          type: 'error'
        });
      }
    } catch (err: any) {
      setTelegramStatusMsg({ text: "❌ Error: " + err.message, type: 'error' });
    } finally {
      setIsTestingTelegram(false);
    }
  };

  // ✕ ផ្ដាច់ការតភ្ជាប់ Telegram
  const handleDisconnectTelegram = async () => {
    if (!confirm(lang === 'kh' ? "តើអ្នកពិតជាចង់ផ្ដាច់ការទទួលសារ Alert តាម Telegram មែនទេ?" : "Are you sure you want to disconnect Telegram alerts?")) return;
    const { error: discErr } = await supabase.auth.updateUser({ data: { telegram_chat_id: null } });
    if (discErr) {
      setTelegramStatusMsg({
        text: (lang === 'kh' ? "❌ មិនអាចផ្ដាច់បាន: " : "❌ Failed to disconnect: ") + discErr.message,
        type: 'error',
      });
      return;
    }
    localStorage.removeItem('client_telegram_chat_id');
    setTelegramChatId("");
    setSavedChatId(null);
    setTelegramStatusMsg({
      text: lang === 'kh' ? "ℹ️ បានផ្ដាច់ការតភ្ជាប់ Telegram រួចរាល់។" : "ℹ️ Telegram disconnected.",
      type: 'success'
    });
  };

  return (
    <div className={`p-6 rounded-2xl shadow-sm border w-full max-w-2xl mx-auto my-6 animate-in fade-in duration-300 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
      
      {/* ========================================================= */}
      {/* 🌟 ផ្នែកទី ០៖ ការកំណត់រូបរាង (Theme) & ភាសា (Language) */}
      {/* ========================================================= */}
      <div className="mb-8 border-b pb-8 border-slate-200 dark:border-slate-700">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400 flex items-center justify-center text-xl shadow-xs">
            🎨
          </div>
          <div>
            <h2 className={`text-base font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
              {lang === 'kh' ? 'រូបរាង & ភាសា' : 'Theme & Language'}
            </h2>
            <p className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
              {lang === 'kh'
                ? 'ប្ដូរទម្រង់ពន្លឺ/ងងឹត (Light / Dark Mode) និងជ្រើសរើសភាសាប្រើប្រាស់ក្នុងប្រព័ន្ធ'
                : 'Switch between Light / Dark mode and choose your preferred system language'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
          {/* ១. Theme Switcher */}
          <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
              {lang === 'kh' ? 'ទម្រង់ពណ៌' : 'Appearance Mode'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (setTheme) setTheme('light');
                  if (typeof window !== 'undefined') localStorage.setItem('theme', 'light');
                  notify(lang === 'kh' ? "☀️ បានប្ដូរទៅជា Light Mode" : "☀️ Switched to Light Mode", "success");
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border ${
                  theme === 'light'
                    ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                    : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <span>☀️</span>
                <span>{lang === 'kh' ? 'ពន្លឺថ្ងៃ' : 'Light'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (setTheme) setTheme('dark');
                  if (typeof window !== 'undefined') localStorage.setItem('theme', 'dark');
                  notify(lang === 'kh' ? "🌙 បានប្ដូរទៅជា Dark Mode" : "🌙 Switched to Dark Mode", "success");
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border ${
                  theme === 'dark'
                    ? 'bg-indigo-600 text-white border-indigo-500 shadow-sm'
                    : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <span>🌙</span>
                <span>{lang === 'kh' ? 'យប់ងងឹត' : 'Dark'}</span>
              </button>
            </div>
          </div>

          {/* ២. Language Switcher */}
          <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
              {lang === 'kh' ? 'ភាសាប្រព័ន្ធ (Language)' : 'System Language'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (setLang) setLang('kh');
                  if (typeof window !== 'undefined') localStorage.setItem('app_lang', 'kh');
                  notify("🇰🇭 បានប្ដូរទៅជា ភាសាខ្មែរ", "success");
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border ${
                  lang === 'kh'
                    ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                    : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <span>🇰🇭</span>
                <span>ខ្មែរ (KH)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (setLang) setLang('en');
                  if (typeof window !== 'undefined') localStorage.setItem('app_lang', 'en');
                  notify("🇺🇸 Switched to English", "success");
                }}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer border ${
                  lang === 'en'
                    ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                    : 'bg-white dark:bg-[#161B22] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                }`}
              >
                <span>🇺🇸</span>
                <span>English</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 🌟 ផ្នែកទី ១៖ ភ្ជាប់ Telegram Notification ផ្ទាល់ខ្លួនសម្រាប់អតិថិជន */}
      {/* ========================================================= */}
      <div className="mb-8 border-b pb-8 border-slate-200 dark:border-slate-700">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400 flex items-center justify-center text-xl shadow-xs">
              🤖
            </div>
            <div>
              <h2 className={`text-base font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                {lang === 'kh' ? 'ភ្ជាប់ Telegram ទទួលការជូនដំណឹងផ្ទាល់ខ្លួន' : 'Connect Telegram for Personal Alerts'}
              </h2>
              <p className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                {lang === 'kh'
                  ? 'ទទួលសារ Alert ភ្លាមៗលើទូរស័ព្ទរបស់អ្នកពេល Facebook Ad មានបញ្ហា ឬគាំងលុយ'
                  : 'Receive instant alerts on your phone when a Facebook Ad has issues or payment fails'}
              </p>
            </div>
          </div>

          {savedChatId ? (
            <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-full text-[11px] font-bold flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              {lang === 'kh' ? `ភ្ជាប់រួចរាល់ (ID: ${savedChatId})` : `Connected (ID: ${savedChatId})`}
            </span>
          ) : (
            <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 rounded-full text-[11px] font-bold">
              {lang === 'kh' ? 'មិនទាន់ភ្ជាប់' : 'Not Connected'}
            </span>
          )}
        </div>

        {/* ការណែនាំរបៀបយក Chat ID (How-to Guide) */}
        <div className={`p-4 rounded-xl border text-xs space-y-2 mb-4 leading-relaxed ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-sky-50/60 border-sky-200 text-slate-700'}`}>
          <h4 className="font-bold text-sky-700 dark:text-sky-400 flex items-center gap-1.5">
            <span>💡</span>{' '}
            <span>
              {lang === 'kh'
                ? 'របៀបយក Telegram Chat ID របស់អ្នក ងាយៗ ៣ ជំហាន៖'
                : 'How to get your Telegram Chat ID in 3 easy steps:'}
            </span>
          </h4>
          {lang === 'kh' ? (
            <ol className="list-decimal list-inside space-y-1 text-[11px]">
              <li>
                បើក Telegram រួចចុចលើ Bot នេះ៖{" "}
                <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-600 hover:underline">
                  @userinfobot ↗
                </a>{" "}
                (ឬ{" "}
                <a href="https://t.me/RawDataBot" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-600 hover:underline">
                  @RawDataBot ↗
                </a>
                )
              </li>
              <li>ចុចប៊ូតុង <strong>Start</strong> នោះវានឹងបង្ហាញលេខសម្គាល់របស់អ្នកត្រង់ពាក្យ <code>Id: 123456789</code></li>
              <li>ចម្លង (Copy) លេខនោះមកបិទភ្ជាប់ (Paste) ក្នុងប្រអប់ខាងក្រោម រួចចុច <strong>&quot;រក្សាទុក&quot;</strong>។</li>
            </ol>
          ) : (
            <ol className="list-decimal list-inside space-y-1 text-[11px]">
              <li>
                Open Telegram and start{" "}
                <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-600 hover:underline">
                  @userinfobot ↗
                </a>{" "}
                (or{" "}
                <a href="https://t.me/RawDataBot" target="_blank" rel="noopener noreferrer" className="font-bold text-sky-600 hover:underline">
                  @RawDataBot ↗
                </a>
                )
              </li>
              <li>Tap <strong>Start</strong> — it will reply with your numeric ID next to <code>Id: 123456789</code></li>
              <li>Copy that number, paste it into the box below, and click <strong>&quot;Save&quot;</strong>.</li>
            </ol>
          )}
        </div>

        {/* Input Form & Preferences */}
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
              {lang === 'kh' ? 'Telegram Chat ID របស់អ្នក' : 'Your Telegram Chat ID'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder={lang === 'kh' ? 'ឧ. 123456789' : 'e.g. 123456789'}
                className={`flex-1 px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-sky-500 font-mono font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
              />
              <button
                type="button"
                disabled={isSavingTelegram}
                onClick={handleSaveTelegram}
                className="px-4 py-2.5 bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs rounded-xl shadow-xs transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {isSavingTelegram
                  ? (lang === 'kh' ? 'កំពុងរក្សាទុក...' : 'Saving...')
                  : (lang === 'kh' ? '💾 រក្សាទុក' : '💾 Save')}
              </button>
            </div>
          </div>

          {/* Alert Options Checkboxes */}
          <div className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <span className="font-bold block text-slate-500 uppercase text-[10px]">
              {lang === 'kh' ? 'ជ្រើសរើសប្រភេទសារដែលចង់ទទួលបាន៖' : 'Choose which alerts you want to receive:'}
            </span>
            
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertBoost}
                onChange={(e) => handleToggleAlertPref('boost', e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
              />
              <span className="font-medium">
                {lang === 'kh'
                  ? '🚀 ជូនដំណឹងពេលបានបង្កើត & BOOST Ad ជោគជ័យ'
                  : '🚀 Notify when an ad is created & boosted successfully'}
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertApproved}
                onChange={(e) => handleToggleAlertPref('approved', e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
              />
              <span className="font-medium">
                {lang === 'kh'
                  ? '🎉 ជូនដំណឹងពេល Facebook បានយល់ព្រម (Ad Approved / Active)'
                  : '🎉 Notify when Facebook approves an ad (Approved / Active)'}
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertDisapproved}
                onChange={(e) => handleToggleAlertPref('disapproved', e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
              />
              <span className="font-medium">
                {lang === 'kh'
                  ? '🚨 ជូនដំណឹងពេល Facebook Ad ត្រូវបដិសេធ (Disapproved/Rejected)'
                  : '🚨 Notify when a Facebook ad is disapproved or rejected'}
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertBilling}
                onChange={(e) => handleToggleAlertPref('billing', e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
              />
              <span className="font-medium">
                {lang === 'kh'
                  ? '💳 ជូនដំណឹងពេល Ad Account គាំងលុយ / កាតកាត់មិនបាន (Payment Failed)'
                  : '💳 Notify when an Ad Account has billing issues or payment fails'}
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={alertExpiry}
                onChange={(e) => handleToggleAlertPref('expiry', e.target.checked)}
                className="w-4 h-4 accent-sky-600 rounded cursor-pointer"
              />
              <span className="font-medium">
                {lang === 'kh'
                  ? '⏳ ជូនដំណឹងរំលឹកពេលគណនីជិតផុតកំណត់សេវា (៣ ថ្ងៃមុន)'
                  : '⏳ Remind me before my subscription expires (3 days prior)'}
              </span>
            </label>
          </div>

          {/* Test & Disconnect Buttons */}
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              disabled={isTestingTelegram || !telegramChatId.trim()}
              onClick={handleTestClientTelegram}
              className="px-4 py-2 bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span>📲</span>
              <span>
                {isTestingTelegram
                  ? (lang === 'kh' ? 'កំពុងផ្ញើ...' : 'Sending...')
                  : (lang === 'kh' ? 'សាកល្បងតេស្តផ្ញើសារ (Test Alert)' : 'Send Test Alert')}
              </span>
            </button>

            {savedChatId && (
              <button
                type="button"
                onClick={handleDisconnectTelegram}
                className="px-3 py-2 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 font-bold text-xs rounded-xl transition cursor-pointer"
              >
                {lang === 'kh' ? '✕ ផ្ដាច់ការតភ្ជាប់' : '✕ Disconnect'}
              </button>
            )}
          </div>

          {/* Feedback Message */}
          {telegramStatusMsg && (
            <div className={`p-3 rounded-xl text-xs font-medium border animate-in fade-in duration-200 ${
              telegramStatusMsg.type === 'success' 
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300' 
                : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
            }`}>
              {telegramStatusMsg.text}
            </div>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 🛡️ ផ្នែកទី ១.៥៖ ឧបករណ៍ដែលបានចាក់សោ (1 PC + 1 Phone) */}
      {/* ========================================================= */}
      <TrustedDevicesPanel theme={theme} lang={lang} showToast={showToast} />

      {/* ========================================================= */}
      {/* 🌟 ផ្នែកទី ២៖ ផ្លាស់ប្ដូរលេខសម្ងាត់ (Change Password) */}
      {/* ========================================================= */}
      <div>
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400 flex items-center justify-center text-xl shadow-xs">
            🔒
          </div>
          <div>
            <h2 className={`text-base font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
              {lang === 'kh' ? 'ផ្លាស់ប្ដូរលេខសម្ងាត់' : 'Change Password'}
            </h2>
            <p className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
              {lang === 'kh'
                ? 'ផ្លាស់ប្ដូរលេខសម្ងាត់សម្រាប់ Login ចូលប្រើប្រាស់គណនីរបស់អ្នក'
                : 'Update the password used to sign in to your account'}
            </p>
          </div>
        </div>

        {isPasswordSavedSuccess ? (
          <div className={`p-6 rounded-2xl border text-center flex flex-col items-center animate-in zoom-in-95 duration-200 ${
            theme === 'dark'
              ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-300'
              : 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
          }`}>
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center text-2xl mb-3 border border-emerald-500/30">
              ✓
            </div>
            <p className="text-sm font-black mb-1">
              {lang === 'kh' ? 'បានផ្លាស់ប្ដូរលេខសម្ងាត់ថ្មីដោយជោគជ័យ!' : 'Password changed successfully!'}
            </p>
            <p className={`text-xs mb-4 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
              {lang === 'kh'
                ? 'លេខសម្ងាត់គណនីរបស់អ្នកត្រូវបានរក្សាទុកដោយសុវត្ថិភាពរួចរាល់ហើយ។'
                : 'Your new password has been saved securely.'}
            </p>
            <button
              type="button"
              onClick={() => setIsPasswordSavedSuccess(false)}
              className={`px-4 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#1C2128] border-slate-700 text-slate-200 hover:bg-slate-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {lang === 'kh' ? 'ប្ដូរលេខសម្ងាត់ម្ដងទៀត' : 'Change Password Again'}
            </button>
          </div>
        ) : (
        <>
        {passwordStatusMsg && (
          <div className={`mb-4 p-3 rounded-xl text-xs font-semibold border animate-in fade-in duration-200 ${
            passwordStatusMsg.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
          }`}>
            {passwordStatusMsg.text}
          </div>
        )}

        <form onSubmit={async (e) => {
          e.preventDefault();
          setPasswordStatusMsg(null);
          const form = e.currentTarget;
          const currentPass = (form.elements.namedItem('currentPass') as HTMLInputElement).value;
          const newPass = (form.elements.namedItem('newPass') as HTMLInputElement).value;
          const confirmPass = (form.elements.namedItem('confirmPass') as HTMLInputElement).value;

          if (!currentPass) {
            const errText = lang === 'kh' ? "❌ សូមបញ្ចូលលេខសម្ងាត់បច្ចុប្បន្នរបស់អ្នកជាមុនសិន!" : "❌ Please enter your current password first!";
            setPasswordStatusMsg({ text: errText, type: 'error' });
            notify(errText, "error");
            return;
          }
          if (newPass !== confirmPass) {
            const errText = lang === 'kh' ? "❌ លេខសម្ងាត់ថ្មី និងការបញ្ជាក់មិនដូចគ្នាទេ!" : "❌ New password and confirmation do not match!";
            setPasswordStatusMsg({ text: errText, type: 'error' });
            notify(errText, "error");
            return;
          }
          const policyErr = validateNewPasswordPolicy(newPass, currentPass);
          if (policyErr) {
            const errText = "❌ " + policyErr;
            setPasswordStatusMsg({ text: errText, type: 'error' });
            notify(errText, "error");
            return;
          }

          setIsChangingPassword(true);
          try {
            const localTelegramId = typeof window !== 'undefined' ? localStorage.getItem('client_telegram_chat_id') : null;
            const res = await authFetch('/api/auth/change-password', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                currentPassword: currentPass,
                newPassword: newPass,
                telegramChatId: localTelegramId || savedChatId || undefined,
              }),
            });
            const data = await res.json();

            if (!res.ok || !data.success) {
              const errMsg = "❌ " + (data.error || (lang === 'kh' ? "បរាជ័យក្នុងការប្ដូរលេខសម្ងាត់!" : "Failed to change password!"));
              setPasswordStatusMsg({ text: errMsg, type: 'error' });
              notify(errMsg, "error");
              return;
            }

            if (typeof window !== "undefined") {
              localStorage.removeItem("remembered_password");
            }

            const okMsg = lang === 'kh' ? "✅ បានផ្លាស់ប្ដូរលេខសម្ងាត់ថ្មីដោយជោគជ័យ!" : "✅ Password changed successfully!";
            setPasswordStatusMsg(null);
            setIsPasswordSavedSuccess(true);
            notify(okMsg, "success");
            setCurrentPassInput("");
            setNewPassInput("");
            form.reset();
          } catch (err: any) {
            const errMsg = "❌ " + (lang === 'kh' ? "បរាជ័យ: " : "Failed: ") + (err.message || (lang === 'kh' ? "មានបញ្ហាតភ្ជាប់ទៅ Server" : "Connection error"));
            setPasswordStatusMsg({ text: errMsg, type: 'error' });
            notify(errMsg, "error");
          } finally {
            setIsChangingPassword(false);
          }
        }} className="space-y-4 text-xs">

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
              {lang === 'kh' ? 'លេខសម្ងាត់បច្ចុប្បន្ន (Current Password)' : 'Current Password'}
            </label>
            <div className="relative">
              <input
                type={showCurrentPassword ? "text" : "password"}
                name="currentPass"
                value={currentPassInput}
                onChange={(e) => setCurrentPassInput(e.target.value)}
                autoComplete="current-password"
                required
                placeholder={lang === 'kh' ? 'វាយលេខសម្ងាត់ចាស់របស់អ្នក' : 'Enter your current password'}
                className={`w-full px-3.5 py-2.5 pr-10 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
              />
              <button
                type="button"
                onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-base cursor-pointer select-none"
                title={showCurrentPassword ? (lang === 'kh' ? "លាក់លេខសម្ងាត់" : "Hide password") : (lang === 'kh' ? "បង្ហាញលេខសម្ងាត់" : "Show password")}
              >
                {showCurrentPassword ? "👁️‍🗨️" : "👁️"}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
              {lang === 'kh' ? 'លេខសម្ងាត់ថ្មី (New Password)' : 'New Password'}
            </label>
            <div className="relative">
              <input
                type={showNewPassword ? "text" : "password"}
                name="newPass"
                value={newPassInput}
                onChange={(e) => setNewPassInput(e.target.value)}
                autoComplete="new-password"
                required
                placeholder={lang === 'kh' ? 'យ៉ាងតិច ៨ តួអក្សរ (អក្សរ + លេខ)' : 'At least 8 characters (letters + numbers)'}
                className={`w-full px-3.5 py-2.5 pr-10 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
              />
              <button
                type="button"
                onClick={() => setShowNewPassword(!showNewPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-base cursor-pointer select-none"
                title={showNewPassword ? (lang === 'kh' ? "លាក់លេខសម្ងាត់" : "Hide password") : (lang === 'kh' ? "បង្ហាញលេខសម្ងាត់" : "Show password")}
              >
                {showNewPassword ? "👁️‍🗨️" : "👁️"}
              </button>
            </div>
            <PasswordStrengthMeter
              password={newPassInput}
              currentPassword={currentPassInput}
              theme={theme}
              lang={lang}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
              {lang === 'kh' ? 'បញ្ជាក់លេខសម្ងាត់ថ្មី (Confirm New Password)' : 'Confirm New Password'}
            </label>
            <div className="relative">
              <input
                type={showConfirmPassword ? "text" : "password"}
                name="confirmPass"
                autoComplete="new-password"
                required
                placeholder="••••••••"
                className={`w-full px-3.5 py-2.5 pr-10 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-base cursor-pointer select-none"
                title={showConfirmPassword ? (lang === 'kh' ? "លាក់លេខសម្ងាត់" : "Hide password") : (lang === 'kh' ? "បង្ហាញលេខសម្ងាត់" : "Show password")}
              >
                {showConfirmPassword ? "👁️‍🗨️" : "👁️"}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isChangingPassword}
            className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition shadow-md cursor-pointer disabled:opacity-50"
          >
            {isChangingPassword
              ? (lang === 'kh' ? 'កំពុងផ្ទៀងផ្ទាត់ និងរក្សាទុក...' : 'Verifying & saving...')
              : (lang === 'kh' ? '✓ រក្សាទុកលេខសម្ងាត់ថ្មី' : '✓ Save New Password')}
          </button>
        </form>
        </>
        )}
      </div>

    </div>
  );
}
