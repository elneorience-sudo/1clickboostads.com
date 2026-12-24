"use client";

import React from 'react';
import { evaluatePasswordStrength } from '@/lib/password-policy';

interface PasswordStrengthMeterProps {
  password: string;
  currentPassword?: string;
  theme?: 'light' | 'dark';
  lang?: 'kh' | 'en';
}

export default function PasswordStrengthMeter({
  password,
  currentPassword,
  theme = 'light',
  lang = 'kh',
}: PasswordStrengthMeterProps) {
  const evalResult = evaluatePasswordStrength(password);
  if (!password) {
    return null;
  }
  const isSameAsCurrent = Boolean(
    password && currentPassword && password === currentPassword
  );

  const activeColor =
    evalResult.level === 'strong'
      ? 'bg-emerald-500'
      : evalResult.level === 'medium'
      ? 'bg-amber-500'
      : 'bg-red-500';

  const labelColor =
    evalResult.level === 'strong'
      ? 'text-emerald-600 dark:text-emerald-400'
      : evalResult.level === 'medium'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-red-500 dark:text-red-400';

  const inactiveTrack = theme === 'dark' ? 'bg-slate-700' : 'bg-slate-200';

  return (
    <div className="mt-2 space-y-2 text-[11px]">
      {password.length > 0 && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className={theme === 'dark' ? 'text-slate-400 font-medium' : 'text-slate-500 font-medium'}>
              {lang === 'kh' ? 'កម្រិតសុវត្ថិភាព៖' : 'Password Strength:'}
            </span>
            <span className={`font-bold ${labelColor}`}>
              {lang === 'kh'
                ? evalResult.labelKh
                : evalResult.level === 'strong'
                  ? 'Strong'
                  : evalResult.level === 'medium'
                    ? 'Medium'
                    : 'Weak'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((seg) => (
              <div
                key={seg}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  evalResult.segments >= seg ? activeColor : inactiveTrack
                }`}
              />
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-x-3 gap-y-1">
        <span
          className={`flex items-center gap-1 font-medium ${
            evalResult.hasMinLength
              ? 'text-emerald-600 dark:text-emerald-400'
              : theme === 'dark'
              ? 'text-slate-400'
              : 'text-slate-500'
          }`}
        >
          <span>{evalResult.hasMinLength ? '✓' : '○'}</span>
          <span>{lang === 'kh' ? 'យ៉ាងតិច ៨ តួអក្សរ' : 'At least 8 characters'}</span>
        </span>

        <span
          className={`flex items-center gap-1 font-medium ${
            evalResult.hasLetter
              ? 'text-emerald-600 dark:text-emerald-400'
              : theme === 'dark'
              ? 'text-slate-400'
              : 'text-slate-500'
          }`}
        >
          <span>{evalResult.hasLetter ? '✓' : '○'}</span>
          <span>{lang === 'kh' ? 'មានតួអក្សរ (a-z)' : 'Contains letters (a-z)'}</span>
        </span>

        <span
          className={`flex items-center gap-1 font-medium ${
            evalResult.hasNumber
              ? 'text-emerald-600 dark:text-emerald-400'
              : theme === 'dark'
              ? 'text-slate-400'
              : 'text-slate-500'
          }`}
        >
          <span>{evalResult.hasNumber ? '✓' : '○'}</span>
          <span>{lang === 'kh' ? 'មានលេខ (0-9)' : 'Contains numbers (0-9)'}</span>
        </span>
      </div>

      {isSameAsCurrent && (
        <p className="text-red-500 dark:text-red-400 font-semibold">
          {lang === 'kh'
            ? '⚠️ លេខសម្ងាត់ថ្មីមិនអាចដូចគ្នានឹងលេខសម្ងាត់ចាស់បានទេ!'
            : '⚠️ New password cannot be the same as your current password!'}
        </p>
      )}
    </div>
  );
}
