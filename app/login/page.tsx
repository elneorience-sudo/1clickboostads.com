"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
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

    setForgotLoading(true);
    setForgotMsg(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setForgotMsg({
          text: data.error || "មិនអាចផ្ញើលិង្កបានទេ សូមព្យាយាមម្ដងទៀត!",
          type: 'error',
        });
        return;
      }
      setForgotMsg({
        text: data.message || "បានផ្ញើលិង្កកំណត់លេខសម្ងាត់ថ្មីទៅកាន់អ៊ីមែលរបស់អ្នករួចរាល់! សូមពិនិត្យ Inbox ឬ Spam (លិង្កមានសុពលភាព ១៥ នាទី)។",
        type: 'success',
      });
    } catch (err: any) {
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

      // ២. ឆែកមើលព័ត៌មានដែលបានចងចាំទុក (Remember Me 30 ថ្ងៃ)
      const savedEmail = localStorage.getItem("remembered_email");
      const savedPassword = localStorage.getItem("remembered_password");
      const expiry = localStorage.getItem("remember_session_expiry");

      if (savedEmail) {
        setEmail(savedEmail);
      }
      if (savedPassword) {
        setPassword(savedPassword);
      }

      // ៣. ប្រសិនបើមាន Password ចងចាំទុក ហើយមិនទាន់ហួសកំណត់ ៣០ ថ្ងៃ (១ ខែ) -> ធ្វើការ Auto Login ដោយស្វ័យប្រវត្តិ
      if (savedEmail && savedPassword) {
        const isNotExpired = !expiry || parseInt(expiry, 10) > Date.now();
        if (isNotExpired) {
          setAutoLoggingIn(true);
          try {
            const { data, error } = await supabase.auth.signInWithPassword({
              email: savedEmail.trim(),
              password: savedPassword,
            });
            if (data?.session && isMounted) {
              // ពន្យារយៈពេល 30 ថ្ងៃបន្ថែមទៀតរាល់ពេល Login ជោគជ័យ
              const newExpiry = Date.now() + 30 * 24 * 60 * 60 * 1000;
              localStorage.setItem("remember_session_expiry", String(newExpiry));
              router.replace("/");
              return;
            }
          } catch (autoErr) {
            console.warn("Auto login silent error:", autoErr);
          } finally {
            if (isMounted) setAutoLoggingIn(false);
          }
        }
      }
    };

    checkAndRestoreSession();

    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");

    // ស្រង់ទិន្នន័យពី Form Elements ឬ React State ដើម្បីគាំទ្រ Browser AutoFill 100%
    const form = e.currentTarget;
    const formEmail = (form.elements.namedItem("email") as HTMLInputElement)?.value || email;
    const formPassword = (form.elements.namedItem("password") as HTMLInputElement)?.value || password;

    const trimmedEmail = formEmail.trim();

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password: formPassword,
      });

      if (error) throw error;

      if (data.session) {
        if (rememberMe) {
          // រក្សាទុក Login រយៈពេល ៣០ ថ្ងៃ (១ ខែ) ពេញ
          const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
          const expiryTimestamp = Date.now() + thirtyDaysMs;
          
          localStorage.setItem("remembered_email", trimmedEmail);
          localStorage.setItem("remembered_password", formPassword);
          localStorage.setItem("remember_session_expiry", String(expiryTimestamp));
          
          // រក្សាទុកក្នុង Document Cookie ផងដែរ (30 ថ្ងៃ)
          if (typeof document !== "undefined") {
            document.cookie = `sb_remember_30d=true; max-age=${30 * 24 * 60 * 60}; path=/; SameSite=Lax`;
          }
        } else {
          localStorage.removeItem("remembered_email");
          localStorage.removeItem("remembered_password");
          localStorage.removeItem("remember_session_expiry");
          if (typeof document !== "undefined") {
            document.cookie = `sb_remember_30d=; max-age=0; path=/; SameSite=Lax`;
          }
        }

        router.push("/");
        router.refresh();
      }
    } catch (err: any) {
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
            <img src="/logo.png" alt="Logo" className="w-[85%] h-[85%] object-contain" />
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

              <button
                type="submit"
                disabled={forgotLoading}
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

          <button 
            type="submit"
            disabled={loading || autoLoggingIn}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50 shadow-md shadow-blue-500/20"
          >
            {loading ? (lang === 'kh' ? "កំពុងចូល..." : "Signing in...") : (lang === 'kh' ? "ចូលប្រព័ន្ធ (Login)" : "Login")}
          </button>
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