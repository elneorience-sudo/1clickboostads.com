"use client";

import React, { useState, useEffect } from "react";
import { supabase, authFetch } from "@/lib/supabase";
import { validateNewPasswordPolicy } from "@/lib/password-policy";
import PasswordStrengthMeter from "@/components/PasswordStrengthMeter";

interface RecoveryPasswordModalProps {
  theme?: "light" | "dark";
}

export default function RecoveryPasswordModal({ theme = "light" }: RecoveryPasswordModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSavedSuccess, setIsSavedSuccess] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const searchParams = new URLSearchParams(window.location.search);
    const tokenHash = searchParams.get("token_hash");
    const typeParam = searchParams.get("type");
    const modeParam = searchParams.get("mode");

    if (
      window.location.hash.includes("type=recovery") ||
      typeParam === "recovery" ||
      modeParam === "recovery" ||
      sessionStorage.getItem("sb_recovery_mode") === "1"
    ) {
      setIsOpen(true);
    }

    if (tokenHash && typeParam === "recovery") {
      supabase.auth
        .verifyOtp({ token_hash: tokenHash, type: "recovery" })
        .then(({ error }) => {
          if (error) {
            sessionStorage.removeItem("sb_recovery_mode");
            window.location.replace("/login?reset_error=expired");
          }
        });
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setIsOpen(true);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  if (!isOpen) return null;

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (newPassword !== confirmPassword) {
      setErrorMsg("❌ លេខសម្ងាត់ថ្មី និងការបញ្ជាក់លេខសម្ងាត់មិនដូចគ្នាទេ!");
      return;
    }

    const policyErr = validateNewPasswordPolicy(newPassword);
    if (policyErr) {
      setErrorMsg("❌ " + policyErr);
      return;
    }

    setLoading(true);
    try {
      const localTelegramId =
        typeof window !== "undefined"
          ? localStorage.getItem("client_telegram_chat_id")
          : null;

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
        setErrorMsg("❌ " + (data.error || "បរាជ័យក្នុងការកំណត់លេខសម្ងាត់ថ្មី"));
        return;
      }

      if (typeof window !== "undefined") {
        sessionStorage.removeItem("sb_recovery_mode");
        if (localStorage.getItem("remembered_password")) {
          localStorage.setItem("remembered_password", newPassword);
        }
        // សម្អាត query/hash ចេញពី URL ទុកត្រឹម https://www.1clickboostads.com/
        window.history.replaceState({}, document.title, "/");
      }

      setNewPassword("");
      setConfirmPassword("");
      setIsSavedSuccess(true);

      // បិទផ្ទាំងស្វ័យប្រវត្តិក្រោយ ១.៥ វិនាទី ដើម្បីចូលប្រើ https://www.1clickboostads.com/ ភ្លាមៗ
      setTimeout(() => {
        setIsOpen(false);
        setIsSavedSuccess(false);
      }, 1600);
    } catch (err: any) {
      setErrorMsg("❌ " + (err?.message || "មានបញ្ហាតភ្ជាប់ទៅ Server!"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div
        className={`w-full max-w-md rounded-2xl p-6 sm:p-8 shadow-2xl border transition-all ${
          theme === "dark"
            ? "bg-[#0D1117] border-slate-700 text-slate-100"
            : "bg-white border-slate-200 text-slate-900"
        }`}
      >
        {isSavedSuccess ? (
          <div className="flex flex-col items-center text-center py-4 animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center text-3xl mb-4 border border-emerald-500/30">
              ✓
            </div>
            <h3 className="text-lg font-black text-emerald-600 dark:text-emerald-400 mb-1.5">
              បានផ្លាស់ប្ដូរលេខសម្ងាត់ថ្មីដោយជោគជ័យ!
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
              កំពុងនាំអ្នកចូលទៅកាន់ផ្ទាំងគ្រប់គ្រង 1Click Boost Ads...
            </p>
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setIsSavedSuccess(false);
              }}
              className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition cursor-pointer shadow-md"
            >
              ចូលប្រើប្រាស់ឥឡូវនេះ →
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-5 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/50 flex items-center justify-center overflow-hidden shrink-0">
                <img src="/logo.png" alt="1Click Boost Ads" className="w-7 h-7 object-contain" />
              </div>
              <div>
                <h2 className="text-base font-black">កំណត់លេខសម្ងាត់ថ្មី (Reset Password)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  1clickboostads.com • សុពលភាពលិង្ក ១៥ នាទី
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="mb-4 p-3 rounded-xl text-xs font-bold text-center bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSaveNewPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                  លេខសម្ងាត់ថ្មី (New Password)
                </label>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="យ៉ាងតិច ៨ តួអក្សរ (អក្សរ + លេខ)"
                    className={`w-full px-3.5 py-3 pr-10 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${
                      theme === "dark"
                        ? "bg-[#1C2128] border-slate-600 text-white"
                        : "bg-slate-50 border-slate-300 text-slate-900"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-3.5 text-slate-500 hover:text-slate-700 text-sm font-bold cursor-pointer"
                  >
                    {showPass ? "🙈" : "👁️"}
                  </button>
                </div>
                <PasswordStrengthMeter password={newPassword} theme={theme} />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
                  បញ្ជាក់លេខសម្ងាត់ថ្មី (Confirm Password)
                </label>
                <input
                  type={showPass ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="វាយលេខសម្ងាត់ថ្មីម្ដងទៀត"
                  className={`w-full px-3.5 py-3 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${
                    theme === "dark"
                      ? "bg-[#1C2128] border-slate-600 text-white"
                      : "bg-slate-50 border-slate-300 text-slate-900"
                  }`}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-[#1877F2] hover:bg-blue-600 text-white font-bold rounded-xl text-sm transition shadow-md cursor-pointer disabled:opacity-50 mt-2 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>កំពុងរក្សាទុក...</span>
                  </>
                ) : (
                  "✓ រក្សាទុកលេខសម្ងាត់ថ្មី"
                )}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
