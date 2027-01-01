"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { collectClientDeviceLabel } from "@/lib/device-info-client";
import TurnstileWidget, { isTurnstileClientEnabled } from "@/components/TurnstileWidget";
import Link from "next/link";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [autoLoggingIn, setAutoLoggingIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isForgotMode, setIsForgotMode] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotMsg, setForgotMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [lang, setLang] = useState<'kh' | 'en'>('kh');
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  // 🔐 Device Lock (1 PC + 1 Phone) Telegram approval waiting state
  const [deviceLockState, setDeviceLockState] = useState<{
    requestId: string;
    pollSecret: string;
    deviceType: 'pc' | 'phone';
    oldDeviceLabel: string;
    newDeviceLabel: string;
    hasTelegram: boolean;
    telegramSent: boolean;
    status: 'pending' | 'approved' | 'rejected' | 'expired';
    message: string;
  } | null>(null);

  useEffect(() => {
    const savedLang = typeof window !== 'undefined' ? localStorage.getItem('app_lang') : null;
    if (savedLang === 'en' || savedLang === 'kh') setLang(savedLang);
  }, []);

  const toggleLang = () => {
    const next = lang === 'kh' ? 'en' : 'kh';
    setLang(next);
    if (typeof window !== 'undefined') localStorage.setItem('app_lang', next);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = forgotEmail.trim().toLowerCase();
    if (!cleanEmail) {
      setForgotMsg({ text: "សូមបញ្ចូលអ៊ីមែលរបស់អ្នកជាមុនសិន!", type: 'error' });
      return;
    }

    if (isTurnstileClientEnabled && !turnstileToken) {
      setForgotMsg({ text: "សូមបញ្ជាក់ថាអ្នកមិនមែនជា Bot (CAPTCHA) ជាមុនសិន!", type: 'error' });
      return;
    }

    setForgotLoading(true);
    setForgotMsg(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, turnstileToken }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setTurnstileResetKey((k) => k + 1);
        setForgotMsg({
          text: data.error || "មិនអាចផ្ញើលិង្កបានទេ សូមព្យាយាមម្ដងទៀត!",
          type: 'error',
        });
        return;
      }
      setTurnstileResetKey((k) => k + 1);
      setForgotMsg({
        text: data.message || "បានផ្ញើលិង្កកំណត់លេខសម្ងាត់ថ្មីទៅកាន់អ៊ីមែលរបស់អ្នករួចរាល់! សូមពិនិត្យ Inbox ឬ Spam (លិង្កមានសុពលភាព ១៥ នាទី)។",
        type: 'success',
      });
    } catch (err: any) {
      setTurnstileResetKey((k) => k + 1);
      setForgotMsg({
        text: err?.message || "មានបញ្ហាតភ្ជាប់ទៅ Server!",
        type: 'error',
      });
    } finally {
      setForgotLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const checkAndRestoreSession = async () => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("reason") === "device_revoked") {
          setErrorMessage(
            "⚠️ ឧបករណ៍នេះត្រូវបានចាកចេញពីប្រព័ន្ធដោយស្វ័យប្រវត្តិ ព្រោះអ្នកបានអនុញ្ញាតឱ្យឧបករណ៍ថ្មីចូលប្រើប្រាស់! (គណនីអនុញ្ញាតបានតែ PC 1 និង Phone 1 ប៉ុណ្ណោះ)"
          );
          try {
            window.history.replaceState({}, document.title, window.location.pathname);
          } catch {}
        }
        if (
          params.get("reset_error") === "expired" ||
          window.location.hash.includes("error_code=otp_expired")
        ) {
          sessionStorage.removeItem("sb_recovery_expired");
          setIsForgotMode(true);
          setForgotMsg({
            text: "លិង្កប្ដូរលេខសម្ងាត់នេះបានផុតកំណត់ ឬត្រូវបានចុចម្ដងរួចហើយ! សូមបញ្ចូលអ៊ីមែលដើម្បីស្នើសុំលិង្កថ្មីម្ដងទៀត។",
            type: "error",
          });
          return;
        }
      }

      try {
        // ១. ពិនិត្យមើលថាតើមាន Session ស្រាប់ក្នុង Supabase Auth ឬទេ
        const { data: { session } } = await supabase.auth.getSession();
        if (session && isMounted) {
          router.replace("/");
          return;
        }
      } catch (err) {
        console.warn("Session check warning:", err);
      }

      // ២. ឆែកមើល Email ដែលបានចងចាំទុក (សុវត្ថិភាព៖ ឈប់រក្សាទុក Password ជាអក្សរធម្មតាក្នុង localStorage)
      localStorage.removeItem("remembered_password");
      const savedEmail = localStorage.getItem("remembered_email");

      if (savedEmail) {
        setEmail(savedEmail);
      }
    };

    checkAndRestoreSession();

    return () => {
      isMounted = false;
    };
  }, [router]);

  const completeLoginSuccess = (trimmedEmail: string) => {
    localStorage.removeItem("remembered_password");
    localStorage.removeItem("fb_user_token");
    localStorage.removeItem("client_telegram_chat_id");
    localStorage.removeItem("system_telegram_bot_token");
    if (rememberMe) {
      const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
      const expiryTimestamp = Date.now() + thirtyDaysMs;
      localStorage.setItem("remembered_email", trimmedEmail);
      localStorage.setItem("remember_session_expiry", String(expiryTimestamp));
      if (typeof document !== "undefined") {
        const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `sb_remember_30d=true; max-age=${30 * 24 * 60 * 60}; path=/; SameSite=Lax${secureAttr}`;
      }
    } else {
      localStorage.removeItem("remembered_email");
      localStorage.removeItem("remember_session_expiry");
      if (typeof document !== "undefined") {
        const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `sb_remember_30d=; max-age=0; path=/; SameSite=Lax${secureAttr}`;
      }
    }
    router.push("/");
    router.refresh();
  };

  // 🔄 Auto-poll Telegram Device Transfer Approval every 3s while locked
  useEffect(() => {
    if (!deviceLockState || deviceLockState.status !== 'pending' || !deviceLockState.requestId || !deviceLockState.pollSecret) {
      return;
    }
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const res = await fetch('/api/auth/device-transfer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            requestId: deviceLockState.requestId,
            pollSecret: deviceLockState.pollSecret,
          }),
        });
        const json = await res.json();
        if (cancelled || !json?.status) return;

        if (json.status === 'approved') {
          clearInterval(timer);
          setDeviceLockState((prev) => (prev ? { ...prev, status: 'approved' } : null));
          // Re-submit login automatically now that this browser is the approved trusted device
          if (email && password) {
            const deviceLabel = await collectClientDeviceLabel();
            const retryRes = await fetch('/api/auth/session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({
                email: email.trim(),
                password,
                deviceLabel,
                transferRequestId: deviceLockState.requestId,
                transferPollSecret: deviceLockState.pollSecret,
              }),
            });
            const retryJson = await retryRes.json();
            if (retryRes.ok && retryJson?.success && retryJson?.user) {
              completeLoginSuccess(email.trim());
              return;
            }
          }
          setDeviceLockState(null);
          setErrorMessage("✅ បានអនុញ្ញាតផ្ទេរឧបករណ៍រួចរាល់! សូមចុច «ចូលប្រព័ន្ធ (Login)» ម្ដងទៀត។");
        } else if (json.status === 'rejected') {
          clearInterval(timer);
          setDeviceLockState((prev) => (prev ? { ...prev, status: 'rejected', message: '🚫 ម្ចាស់គណនីបានបដិសេធការព្យាយាម Login ពីឧបករណ៍នេះ!' } : null));
        } else if (json.status === 'expired') {
          clearInterval(timer);
          setDeviceLockState((prev) => (prev ? { ...prev, status: 'expired', message: '⏳ សំណើផ្ទេរឧបករណ៍បានផុតកំណត់ហើយ (10 នាទី)។ សូមព្យាយាម Login ម្ដងទៀត!' } : null));
        }
      } catch {}
    }, 3000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [deviceLockState, email, password]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");
    setDeviceLockState(null);

    if (isTurnstileClientEnabled && !turnstileToken) {
      setLoading(false);
      setErrorMessage(lang === 'kh' ? "សូមបញ្ជាក់ថាអ្នកមិនមែនជា Bot (CAPTCHA) ជាមុនសិន!" : "Please complete the CAPTCHA verification first.");
      return;
    }

    // ស្រង់ទិន្នន័យពី Form Elements ឬ React State ដើម្បីគាំទ្រ Browser AutoFill 100%
    const form = e.currentTarget;
    const formEmail = (form.elements.namedItem("email") as HTMLInputElement)?.value || email;
    const formPassword = (form.elements.namedItem("password") as HTMLInputElement)?.value || password;

    const trimmedEmail = formEmail.trim();
    setEmail(trimmedEmail);
    setPassword(formPassword);

    try {
      const deviceLabel = await collectClientDeviceLabel();
      const loginRes = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: trimmedEmail, password: formPassword, deviceLabel, turnstileToken }),
      });
      const loginJson = await loginRes.json();

      if (loginRes.status === 423 && loginJson?.deviceLocked) {
        setDeviceLockState({
          requestId: loginJson.requestId || '',
          pollSecret: loginJson.pollSecret || '',
          deviceType: loginJson.deviceType === 'phone' ? 'phone' : 'pc',
          oldDeviceLabel: loginJson.oldDeviceLabel || '',
          newDeviceLabel: loginJson.newDeviceLabel || '',
          hasTelegram: Boolean(loginJson.hasTelegram),
          telegramSent: Boolean(loginJson.telegramSent),
          status: 'pending',
          message: loginJson.error || '🔒 គណនីនេះត្រូវបានចាក់សោជាមួយឧបករណ៍ផ្សេង!',
        });
        return;
      }

      if (!loginRes.ok || !loginJson?.success) {
        throw new Error(loginJson?.error || "Email ឬ Password មិនត្រឹមត្រូវទេ!");
      }

      if (loginJson.user) {
        completeLoginSuccess(trimmedEmail);
      }
    } catch (err: any) {
      setTurnstileResetKey((k) => k + 1);
      setErrorMessage(err.message || "មានបញ្ហាពេលចូលគណនី។ សូមពិនិត្យ Email ឬ Password ឡើងវិញ!");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-slate-100 p-4 font-sans">
      {/* Modern Segmented Language Switcher */}
      <div className="absolute top-5 right-5 inline-flex items-center p-1 rounded-full bg-white/90 backdrop-blur-md border border-slate-200/80 shadow-md gap-0.5">
        <button
          type="button"
          onClick={() => {
            setLang('kh');
            if (typeof window !== 'undefined') localStorage.setItem('app_lang', 'kh');
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
            lang === 'kh'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <svg className="w-4 h-3 rounded-[2px] shrink-0 shadow-xs" viewBox="0 0 24 16" fill="none">
            <rect width="24" height="16" fill="#032EA1"/>
            <rect y="4" width="24" height="8" fill="#E00025"/>
            <path d="M12 5.2L13.2 7.5H14.5V10.5H9.5V7.5H10.8L12 5.2Z" fill="white"/>
          </svg>
          <span>ខ្មែរ</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setLang('en');
            if (typeof window !== 'undefined') localStorage.setItem('app_lang', 'en');
          }}
          className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer flex items-center gap-1.5 ${
            lang === 'en'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
          }`}
        >
          <svg className="w-4 h-3 rounded-[2px] shrink-0 shadow-xs" viewBox="0 0 24 16" fill="none">
            <rect width="24" height="16" fill="#B22234"/>
            <path d="M0 2.46H24M0 4.92H24M0 7.38H24M0 9.85H24M0 12.31H24M0 14.77H24" stroke="white" strokeWidth="1.23"/>
            <rect width="10.5" height="8.6" fill="#3C3B6E"/>
          </svg>
          <span>EN</span>
        </button>
      </div>

      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xl w-full max-w-md border border-slate-200">

        {/* Header Logo & Title */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 bg-white rounded-[22.5%] overflow-hidden shadow-sm border border-slate-200 flex items-center justify-center mb-2">
            <img src="/logo.webp" alt="Logo" className="w-[85%] h-[85%] object-contain" />
          </div>
          <h1 className="text-xl font-black text-blue-600">Ads Manager Pro</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'kh' ? 'សូម Login ចូលប្រព័ន្ធគ្រប់គ្រងរបស់អ្នក' : 'Sign in to manage your ads'}
          </p>
        </div>

        {autoLoggingIn && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-700 text-xs rounded-xl font-medium text-center flex items-center justify-center gap-2 animate-pulse">
            <span className="w-3.5 h-3.5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin"></span>
            កំពុងចូលគណនីដោយស្វ័យប្រវត្តិ (Session 30 ថ្ងៃ)...
          </div>
        )}

        {errorMessage && !isForgotMode && (
          <div className="mb-4 p-3 bg-red-50 text-red-600 text-xs rounded-xl font-medium text-center">
            ❌ {errorMessage}
          </div>
        )}

        {isForgotMode ? (
          <div className="flex flex-col gap-3.5 animate-in fade-in duration-200">
            <div className="p-3 bg-blue-50/70 border border-blue-200/80 rounded-xl text-xs text-slate-700 leading-relaxed">
              🔑 <strong>ភ្លេចលេខសម្ងាត់ (Forgot Password)</strong>
              <p className="mt-1 text-slate-500">
                បញ្ចូលអ៊ីមែលគណនីរបស់អ្នក យើងនឹងផ្ញើ <strong>Reset Link (សុពលភាពខ្លី ១៥ នាទី)</strong> ទៅកាន់អ៊ីមែលរបស់អ្នកដើម្បីកំណត់លេខសម្ងាត់ថ្មី។
              </p>
            </div>

            {forgotMsg && (
              <div className={`p-3 text-xs rounded-xl font-semibold text-center border ${
                forgotMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-red-50 border-red-200 text-red-600'
              }`}>
                {forgotMsg.type === 'success' ? '✅ ' : '❌ '}
                {forgotMsg.text}
              </div>
            )}

            <form onSubmit={handleForgotPassword} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Email គណនីរបស់អ្នក</label>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="example@gmail.com"
                  className="w-full border border-slate-300 rounded-xl p-3 text-sm bg-slate-50 text-slate-900 outline-none focus:border-blue-500 font-medium"
                />
              </div>

              <TurnstileWidget
                onToken={setTurnstileToken}
                resetKey={turnstileResetKey}
                theme="light"
              />

              <button
                type="submit"
                disabled={forgotLoading || (isTurnstileClientEnabled && !turnstileToken)}
                className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50 shadow-md shadow-blue-500/20"
              >
                {forgotLoading ? "កំពុងផ្ញើលិង្ក..." : "📩 ផ្ញើ Reset Link ទៅកាន់ Email"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsForgotMode(false);
                  setForgotMsg(null);
                }}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
              >
                ← ត្រឡប់ទៅផ្ទាំង Login វិញ
              </button>
            </form>
          </div>
        ) : (
        <form onSubmit={handleLogin} className="flex flex-col gap-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              {lang === 'kh' ? 'អ៊ីមែល (Email)' : 'Email'}
            </label>
            <input 
              type="email" 
              name="email"
              autoComplete="username email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@gmail.com"
              className="w-full border border-slate-300 rounded-xl p-3 text-sm bg-slate-50 text-slate-900 outline-none focus:border-blue-500 font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
              {lang === 'kh' ? 'លេខសម្ងាត់ (Password)' : 'Password'}
            </label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full border border-slate-300 rounded-xl p-3 pr-10 text-sm bg-slate-50 text-slate-900 outline-none focus:border-blue-500 font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-700 text-sm font-bold cursor-pointer"
                title={showPassword ? "លាក់ពាក្យសម្ងាត់" : "បង្ហាញពាក្យសម្ងាត់"}
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-600 py-0.5 flex-wrap gap-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input 
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 accent-blue-600 cursor-pointer"
              />
              <span className="font-semibold text-slate-700">{lang === 'kh' ? 'ចងចាំខ្ញុំ' : 'Remember me'}</span>
            </label>

            <button
              type="button"
              onClick={() => {
                setForgotEmail(email);
                setErrorMessage("");
                setForgotMsg(null);
                setIsForgotMode(true);
              }}
              className="text-blue-600 hover:text-blue-700 hover:underline font-bold cursor-pointer"
            >
              {lang === 'kh' ? 'ភ្លេចលេខសម្ងាត់?' : 'Forgot Password?'}
            </button>
          </div>

          <TurnstileWidget
            onToken={setTurnstileToken}
            resetKey={turnstileResetKey}
            theme="light"
          />

          <button 
            type="submit"
            disabled={loading || autoLoggingIn || (isTurnstileClientEnabled && !turnstileToken)}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50 shadow-md shadow-blue-500/20"
          >
            {loading ? (lang === 'kh' ? "កំពុងចូល..." : "Signing in...") : (lang === 'kh' ? "ចូលប្រព័ន្ធ (Login)" : "Login")}
          </button>

          {deviceLockState && (
            <div
              className={`mt-3 p-4 rounded-xl border text-xs space-y-2 ${
                deviceLockState.status === 'rejected' || deviceLockState.status === 'expired'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : deviceLockState.status === 'approved'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="font-black text-sm flex items-center gap-2">
                <span>
                  {deviceLockState.status === 'approved'
                    ? '✅'
                    : deviceLockState.status === 'rejected'
                    ? '🚫'
                    : deviceLockState.status === 'expired'
                    ? '⏳'
                    : '🔐'}
                </span>
                <span>
                  {deviceLockState.status === 'approved'
                    ? (lang === 'kh' ? 'បានអនុញ្ញាតផ្ទេរឧបករណ៍! កំពុងចូល...' : 'Approved! Signing you in...')
                    : deviceLockState.status === 'rejected'
                    ? (lang === 'kh' ? 'ត្រូវបានបដិសេធដោយម្ចាស់គណនី' : 'Blocked by Account Owner')
                    : deviceLockState.status === 'expired'
                    ? (lang === 'kh' ? 'សំណើផុតកំណត់' : 'Request Expired')
                    : (lang === 'kh' ? 'ជាប់ Device Lock (1 PC + 1 Phone)' : 'Device Lock Active (1 PC + 1 Phone)')}
                </span>
              </div>
              <p className="leading-relaxed font-medium">{deviceLockState.message}</p>
              {deviceLockState.status === 'pending' && deviceLockState.telegramSent && (
                <div className="flex items-center gap-2 pt-1 text-[11px] font-bold text-blue-700">
                  <span className="inline-block w-2 h-2 rounded-full bg-blue-600 animate-ping" />
                  <span>
                    {lang === 'kh'
                      ? 'កំពុងរង់ចាំបងចុច «✅ អនុញ្ញាតផ្ទេរ» លើ Telegram (Auto-login)...'
                      : 'Waiting for your Telegram approval (auto-login)...'}
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => setDeviceLockState(null)}
                className="text-[11px] font-bold underline cursor-pointer pt-1"
              >
                {lang === 'kh' ? 'បិទសារនេះ' : 'Dismiss'}
              </button>
            </div>
          )}
        </form>
        )}

        {/* 🌟 ផ្នែកប៊ូតុង Sign Up រៀបចំគម្លាតស្អាត មិនធ្លាក់បាត */}
        <div className="mt-5 pt-5 border-t border-slate-100 flex flex-col items-center gap-2">
          <span className="text-xs text-slate-500 font-medium">
            {lang === 'kh' ? 'មិនទាន់មានគណនីសម្រាប់ហាងរបស់អ្នកទេ?' : "Don't have an account yet?"}
          </span>
          <Link 
            href="/sign-up" 
            className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-blue-600 font-bold rounded-xl text-sm transition text-center block shadow-xs cursor-pointer border border-slate-200/60"
          >
            {lang === 'kh' ? '+ បង្កើតគណនីថ្មី (Sign Up)' : '+ Create New Account (Sign Up)'}
          </Link>
        </div>

      </div>
    </div>
  );
}