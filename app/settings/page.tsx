"use client";

import { useState, useEffect } from "react";
import { supabase, authFetch } from "@/lib/supabase";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { validateNewPasswordPolicy } from "@/lib/password-policy";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";

export default function SettingsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState({ text: "", type: "" });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [isRecoveryFlow, setIsRecoveryFlow] = useState(false);
  const [isSavedSuccess, setIsSavedSuccess] = useState(false);

  // ឆែកមើលថាតើ User បាន Login ឬចូលតាម Email Recovery Link
  useEffect(() => {
    let isMounted = true;
    if (typeof window !== "undefined") {
      const searchParams = new URLSearchParams(window.location.search);
      const tokenHash = searchParams.get("token_hash");
      const typeParam = searchParams.get("type");
      const modeParam = searchParams.get("mode");
      const codeParam = searchParams.get("code");

      if (
        window.location.hash.includes("error_code=otp_expired") ||
        sessionStorage.getItem("sb_recovery_expired") === "1"
      ) {
        sessionStorage.removeItem("sb_recovery_expired");
        sessionStorage.removeItem("sb_recovery_mode");
        router.replace("/login?reset_error=expired");
        return;
      }

      if (
        window.location.hash.includes("type=recovery") ||
        typeParam === "recovery" ||
        modeParam === "recovery" ||
        sessionStorage.getItem("sb_recovery_mode") === "1"
      ) {
        setIsRecoveryFlow(true);
      }

      if (tokenHash && typeParam === "recovery") {
        fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ token_hash: tokenHash, type: 'recovery' }),
        })
          .then((r) => {
            if (!r.ok && isMounted) {
              setMsg({
                text: "❌ លិង្កប្ដូរលេខសម្ងាត់មិនត្រឹមត្រូវ ឬបានផុតកំណត់ហើយ! សូមស្នើសុំលិង្កថ្មីម្ដងទៀត។",
                type: "error",
              });
            }
          })
          .catch(() => {});
      } else if (codeParam) {
        fetch('/api/auth/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ code: codeParam }),
        }).catch(() => {});
      } else {
        supabase.auth.getUser().then(({ data: { user } }) => {
          if (!isMounted || user) return;
          const hasRecoveryInUrl =
            window.location.hash.includes("type=recovery") ||
            window.location.search.includes("type=recovery") ||
            sessionStorage.getItem("sb_recovery_mode") === "1";
          if (!hasRecoveryInUrl) {
            router.push("/login");
          }
        });
      }
    }

    return () => {
      isMounted = false;
    };
  }, [router]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg({ text: "", type: "" });

    if (!isRecoveryFlow && !currentPassword) {
      setMsg({ text: "❌ សូមបញ្ចូលលេខសម្ងាត់បច្ចុប្បន្នរបស់អ្នកជាមុនសិន!", type: "error" });
      return;
    }

    if (newPassword !== confirmPassword) {
      setMsg({ text: "❌ លេខសម្ងាត់ថ្មី និងការបញ្ជាក់លេខសម្ងាត់មិនដូចគ្នាទេ!", type: "error" });
      return;
    }

    const policyErr = validateNewPasswordPolicy(
      newPassword,
      isRecoveryFlow ? undefined : currentPassword
    );
    if (policyErr) {
      setMsg({ text: "❌ " + policyErr, type: "error" });
      return;
    }

    setLoading(true);

    try {
      const localTelegramId =
        typeof window !== "undefined"
          ? localStorage.getItem("client_telegram_chat_id")
          : null;

      if (isRecoveryFlow) {
        const res = await authFetch("/api/auth/complete-recovery", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            newPassword,
            telegramChatId: localTelegramId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setMsg({
            text: "❌ " + (data.error || "បរាជ័យក្នុងការកំណត់លេខសម្ងាត់ថ្មី"),
            type: "error",
          });
          return;
        }
      } else {
        const res = await authFetch("/api/auth/change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            currentPassword,
            newPassword,
            telegramChatId: localTelegramId || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          setMsg({ text: "❌ " + (data.error || "បរាជ័យក្នុងការប្ដូរលេខសម្ងាត់"), type: "error" });
          return;
        }
      }

      if (typeof window !== "undefined") {
        localStorage.removeItem("remembered_password");
        sessionStorage.removeItem("sb_recovery_mode");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMsg({ text: "", type: "" });
      setIsSavedSuccess(true);

      // បញ្ជូនទៅកាន់ទំព័រដើម https://www.1clickboostads.com/ ដោយស្វ័យប្រវត្តិ
      setTimeout(() => {
        router.replace("/");
      }, 1500);
    } catch (err: any) {
      setMsg({ text: "❌ បរាជ័យក្នុងការប្ដូរលេខសម្ងាត់: " + (err.message || "សូមព្យាយាមម្ដងទៀត"), type: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans flex flex-col">
      
      {/* Header */}
      <header className="bg-white border-b border-slate-200 py-3.5 px-6 flex items-center justify-between sticky top-0 z-20 shadow-xs">
        <div className="flex items-center gap-3">
          <Link href="/" className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700 font-bold transition">
            ←
          </Link>
          <h1 className="text-base font-black text-blue-600">1Click Boost Ads</h1>
        </div>
        <Link href="/" className="text-xs font-bold text-slate-600 hover:text-blue-600 transition">
          ត្រឡប់ទៅ Dashboard វិញ
        </Link>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-lg border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
          {isSavedSuccess ? (
            <div className="flex flex-col items-center text-center py-6 animate-in zoom-in-95 duration-200">
              <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center text-3xl mb-4 shadow-xs">
                ✓
              </div>
              <h2 className="text-lg font-black text-emerald-600 mb-1.5">
                បានផ្លាស់ប្ដូរលេខសម្ងាត់ថ្មីដោយជោគជ័យ!
              </h2>
              <p className="text-xs text-slate-500 mb-6">
                កំពុងនាំអ្នកចូលទៅកាន់ផ្ទាំងគ្រប់គ្រង 1Click Boost Ads...
              </p>
              <Link
                href="/"
                className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition shadow-md text-center block"
              >
                ចូលទៅកាន់ Dashboard ឥឡូវនេះ →
              </Link>
            </div>
          ) : (
            <>
          <div className="flex items-center gap-3 mb-6 border-b pb-4 border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center text-xl shadow-xs">
              🔒
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">ការកំណត់គណនី (Settings)</h2>
              <p className="text-xs text-slate-500">ផ្លាស់ប្ដូរលេខសម្ងាត់ថ្មីដើម្បីសុវត្ថិភាពគណនីរបស់អ្នក</p>
            </div>
          </div>

          {isRecoveryFlow && (
            <div className="mb-5 p-3.5 rounded-xl text-xs font-semibold bg-blue-50 border border-blue-200 text-blue-700 leading-relaxed">
              🔑 អ្នកកំពុងកំណត់លេខសម្ងាត់ថ្មីតាមរយៈ Email Reset Link (សុពលភាព ១៥ នាទី)។ សូមបញ្ចូលលេខសម្ងាត់ថ្មីខាងក្រោម។
            </div>
          )}

          {msg.text && (
            <div className={`mb-5 p-3.5 rounded-xl text-xs font-bold text-center border ${
              msg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-600' : 'bg-red-50 border-red-200 text-red-600'
            }`}>
              {msg.text}
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-4">
            {!isRecoveryFlow && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">លេខសម្ងាត់បច្ចុប្បន្ន (Current Password)</label>
                <div className="relative">
                  <input
                    type={showCurrentPass ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="វាយលេខសម្ងាត់ចាស់របស់អ្នក"
                    className="w-full px-3.5 py-3 pr-10 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass(!showCurrentPass)}
                    className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-700 text-sm font-bold cursor-pointer"
                  >
                    {showCurrentPass ? "🙈" : "👁️"}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">លេខសម្ងាត់ថ្មី (New Password)</label>
              <div className="relative">
                <input 
                  type={showPass ? "text" : "password"} 
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="យ៉ាងតិច ៨ តួអក្សរ (អក្សរ + លេខ)"
                  className="w-full px-3.5 py-3 pr-10 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-700 text-sm font-bold cursor-pointer"
                >
                  {showPass ? "🙈" : "👁️"}
                </button>
              </div>
              <PasswordStrengthMeter
                password={newPassword}
                currentPassword={isRecoveryFlow ? undefined : currentPassword}
                theme="light"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1 uppercase">បញ្ជាក់លេខសម្ងាត់ថ្មី (Confirm Password)</label>
              <input 
                type={showPass ? "text" : "password"} 
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="វាយបញ្ចូលលេខសម្ងាត់ថ្មីម្ដងទៀត"
                className="w-full px-3.5 py-3 border border-slate-300 rounded-xl text-sm outline-none focus:border-blue-500 text-slate-900 font-medium bg-slate-50"
              />
            </div>

            <button 
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition shadow-md cursor-pointer disabled:opacity-50 mt-4 flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                  <span>កំពុងរក្សាទុក...</span>
                </>
              ) : (
                "✓ រក្សាទុកការផ្លាស់ប្ដូរ"
              )}
            </button>
          </form>
            </>
          )}

        </div>
      </main>

    </div>
  );
}