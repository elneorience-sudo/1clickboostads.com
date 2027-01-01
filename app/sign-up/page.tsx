"use client";

import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { validateNewPasswordPolicy } from "@/lib/password-policy";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";
import TurnstileWidget, { isTurnstileClientEnabled } from "@/components/TurnstileWidget";

export default function SignUpPage() {
  const router = useRouter();
  const [clientName, setClientName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSuccessModal, setIsSuccessModal] = useState(false);
  const [lang, setLang] = useState<'kh' | 'en'>('kh');
  const [turnstileToken, setTurnstileToken] = useState("");
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);

  useEffect(() => {
    const savedLang = typeof window !== 'undefined' ? localStorage.getItem('app_lang') : null;
    if (savedLang === 'en' || savedLang === 'kh') setLang(savedLang);
  }, []);

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    const policyErr = validateNewPasswordPolicy(password);
    if (policyErr) {
      setErrorMsg(policyErr);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg("⚠️ លេខសម្ងាត់ទាំងពីរមិនដូចគ្នាទេ! សូមពិនិត្យម្តងទៀត");
      return;
    }

    if (isTurnstileClientEnabled && !turnstileToken) {
      setErrorMsg(lang === 'kh' ? "សូមបញ្ជាក់ថាអ្នកមិនមែនជា Bot (CAPTCHA) ជាមុនសិន!" : "Please complete the CAPTCHA verification first.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientName,
          email: email.trim().toLowerCase(),
          password,
          phone,
          packageName: '១ ខែ (Standard)',
          turnstileToken,
        }),
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || "មិនអាចបង្កើតគណនីបានទេ");
      }

      setLoading(false);
      setIsSuccessModal(true);

    } catch (err: any) {
      setLoading(false);
      setTurnstileResetKey((k) => k + 1);
      setErrorMsg(err.message || "មានបញ្ហាក្នុងការចុះឈ្មោះ សូមព្យាយាមម្ដងទៀត។");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4 font-sans relative">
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

      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-xl w-full max-w-md border border-slate-200 animate-in fade-in zoom-in-95 duration-200">

        {/* Header Logo */}
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 bg-white rounded-[22.5%] overflow-hidden shadow-sm border border-slate-200 flex items-center justify-center mb-2">
            <img src="/logo.webp" alt="Logo" className="w-[85%] h-[85%] object-contain" />
          </div>
          <h1 className="text-xl font-black text-blue-600">Ads Manager Pro</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'kh' ? 'បង្កើតគណនីថ្មីសម្រាប់ហាងរបស់អ្នក' : 'Create a new account for your shop'}
          </p>
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-xs font-bold rounded-xl text-center">
            ❌ {errorMsg}
          </div>
        )}

        <form onSubmit={handleSignUp} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'kh' ? 'ឈ្មោះហាង ឬឈ្មោះអតិថិជន' : 'Shop or Customer Name'}
            </label>
            <input 
              type="text" 
              required 
              value={clientName} 
              onChange={(e) => setClientName(e.target.value)} 
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
              placeholder={lang === 'kh' ? 'បញ្ចូលឈ្មោះ...' : 'Enter name...'} 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'kh' ? 'អ៊ីមែល (Gmail)' : 'Email (Gmail)'}
            </label>
            <input 
              type="email" 
              required 
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
              placeholder="example@gmail.com" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'kh' ? 'លេខទូរស័ព្ទ' : 'Phone Number'}
            </label>
            <input 
              type="text" 
              value={phone} 
              onChange={(e) => setPhone(e.target.value)} 
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
              placeholder="012 345 678" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'kh' ? 'លេខសម្ងាត់ (Password)' : 'Password'}
            </label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"} 
                required 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                className="w-full px-3.5 py-2.5 pr-10 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
                placeholder={lang === 'kh' ? 'យ៉ាងតិច ៨ តួអក្សរ (អក្សរ + លេខ)' : 'At least 8 characters (letters + numbers)'} 
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-3 text-slate-500 hover:text-slate-700 text-sm font-bold cursor-pointer"
              >
                {showPassword ? "🙈" : "👁️"}
              </button>
            </div>
            <PasswordStrengthMeter password={password} theme="light" />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {lang === 'kh' ? 'បញ្ជាក់លេខសម្ងាត់ (Confirm Password)' : 'Confirm Password'}
            </label>
            <div className="relative">
              <input 
                type={showConfirmPassword ? "text" : "password"} 
                required 
                value={confirmPassword} 
                onChange={(e) => setConfirmPassword(e.target.value)} 
                className={`w-full px-3.5 py-2.5 pr-10 border rounded-xl text-sm outline-none text-slate-900 font-medium bg-slate-50 ${
                  confirmPassword.length > 0
                    ? password === confirmPassword
                      ? "border-emerald-500 focus:border-emerald-500"
                      : "border-red-400 focus:border-red-500"
                    : "border-slate-300 focus:border-blue-500"
                }`}
                placeholder={lang === 'kh' ? 'វាយលេខសម្ងាត់ម្តងទៀតដើម្បីផ្ទៀងផ្ទាត់' : 'Re-enter password to verify'} 
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-3 text-slate-500 hover:text-slate-700 text-sm font-bold cursor-pointer"
              >
                {showConfirmPassword ? "🙈" : "👁️"}
              </button>
            </div>
            {confirmPassword.length > 0 && (
              <p className={`mt-1 text-[11px] font-semibold ${password === confirmPassword ? "text-emerald-600" : "text-red-500"}`}>
                {password === confirmPassword ? "✅ លេខសម្ងាត់ត្រូវគ្នា" : "❌ លេខសម្ងាត់មិនត្រូវគ្នា"}
              </p>
            )}
          </div>

          <TurnstileWidget
            onToken={setTurnstileToken}
            resetKey={turnstileResetKey}
            theme="light"
          />

          <button 
            type="submit" 
            disabled={loading || (isTurnstileClientEnabled && !turnstileToken)}
            className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition shadow-md cursor-pointer disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                <span>{lang === 'kh' ? 'កំពុងបង្កើតគណនី...' : 'Creating account...'}</span>
              </>
            ) : (
              lang === 'kh' ? 'ចុះឈ្មោះ (Sign Up)' : 'Sign Up'
            )}
          </button>
        </form>

        <div className="text-center mt-5 pt-4 border-t border-slate-100 text-xs text-slate-500">
          {lang === 'kh' ? 'មានគណនីរួចហើយ?' : 'Already have an account?'}{" "}
          <Link href="/login" className="text-blue-600 font-bold hover:underline">
            {lang === 'kh' ? 'ចូលគណនី (Login)' : 'Login'}
          </Link>
        </div>

      </div>

      {/* Success Modal */}
      {isSuccessModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white p-8 rounded-3xl shadow-2xl flex flex-col items-center max-w-md w-full mx-4 border border-slate-100 text-center animate-in fade-in zoom-in-95 duration-200">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center text-3xl font-bold mb-4 shadow-inner">
              ✅
            </div>
            
            <h3 className="text-[20px] font-black text-slate-800 mb-2">
              {lang === 'kh' ? 'ចុះឈ្មោះជោគជ័យ!' : 'Sign Up Successful!'}
            </h3>
            
            <p className="text-[14px] text-slate-600 leading-relaxed mb-6 font-medium">
              {lang === 'kh'
                ? 'សូមទាក់ទង admin ដើម្បីដំណើរការគណនី'
                : 'Please contact admin to activate your account'}
            </p>

            <div className="flex flex-col gap-2.5 w-full">
              {/* 🌟 ប៊ូតុងទាក់ទង Admin តាម Telegram */}
              <a
                href="https://t.me/One_Click_Boost_FB"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 text-white font-bold text-sm transition shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2"
              >
                <span>✈️</span> <span>{lang === 'kh' ? 'ទាក់ទង Admin តាម Telegram' : 'Contact Admin on Telegram'}</span>
              </a>

              {/* ប៊ូតុងទៅកាន់ Login វិញ */}
              <button
                type="button"
                onClick={() => router.push('/login')}
                className="w-full py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer border border-slate-200"
              >
                {lang === 'kh' ? 'ទៅកាន់ទំព័រ Login' : 'Go to Login'}
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}