"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { supabase, authFetch } from '@/lib/supabase';
import { collectClientDeviceLabel } from '@/lib/device-info-client';

interface DeviceItem {
  id: string;
  device_type: 'pc' | 'phone';
  device_label: string;
  last_ip: string | null;
  first_seen_at: string;
  last_seen_at: string;
  isCurrent: boolean;
}

interface TrustedDevicesPanelProps {
  theme: 'light' | 'dark';
  lang?: 'kh' | 'en';
  showToast?: (msg: string, type: 'success' | 'error' | 'info') => void;
}

export default function TrustedDevicesPanel({ theme, lang = 'kh', showToast }: TrustedDevicesPanelProps) {
  const [devices, setDevices] = useState<DeviceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);
  const [removingSlot, setRemovingSlot] = useState<'pc' | 'phone' | null>(null);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const notify = (msg: string, type: 'success' | 'error' | 'info' = 'info') => {
    if (showToast) showToast(msg, type);
  };

  const loadDevices = useCallback(async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setDevices([]);
        return;
      }
      const res = await authFetch('/api/devices');
      const json = await res.json();
      if (json.success) {
        const list: DeviceItem[] = json.devices || [];
        setDevices(list);
        setMigrationPending(Boolean(json.migrationPending));

        // Silently upgrade current device's stored label to detailed hardware/model name
        const currentItem = list.find((d) => d.isCurrent);
        if (currentItem && !json.migrationPending) {
          const richLabel = await collectClientDeviceLabel();
          if (richLabel && richLabel !== currentItem.device_label) {
            const patchRes = await authFetch('/api/devices', {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ deviceLabel: richLabel }),
            }).catch(() => null);
            if (patchRes?.ok) {
              const patchJson = await patchRes.json().catch(() => null);
              const updatedLabel = patchJson?.device?.device_label || richLabel;
              setDevices((prev) =>
                prev.map((d) => (d.id === currentItem.id ? { ...d, device_label: updatedLabel } : d))
              );
            }
          }
        }
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleConfirmRemove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removingSlot || !confirmPassword) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await authFetch('/api/devices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceType: removingSlot,
          currentPassword: confirmPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const msg = json.error || (lang === 'kh' ? 'បរាជ័យក្នុងការដកឧបករណ៍!' : 'Failed to remove device.');
        setFeedback({ text: `❌ ${msg}`, type: 'error' });
        notify(msg, 'error');
        return;
      }

      setFeedback({ text: `✅ ${json.message}`, type: 'success' });
      notify(json.message, 'success');
      setRemovingSlot(null);
      setConfirmPassword('');

      if (json.removedSelf) {
        setTimeout(() => {
          window.location.href = '/login';
        }, 700);
        return;
      }

      await loadDevices();
    } catch (err: any) {
      setFeedback({ text: `❌ ${err?.message || 'Error'}`, type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const pcDevice = devices.find((d) => d.device_type === 'pc') || null;
  const phoneDevice = devices.find((d) => d.device_type === 'phone') || null;

  const renderSlot = (slot: 'pc' | 'phone', device: DeviceItem | null) => {
    const icon = slot === 'pc' ? '💻' : '📱';
    const title = slot === 'pc'
      ? (lang === 'kh' ? 'កុំព្យូទ័រ (PC)' : 'Computer (PC)')
      : (lang === 'kh' ? 'ទូរស័ព្ទ (Phone)' : 'Phone (Mobile)');

    return (
      <div
        key={slot}
        className={`p-4 rounded-xl border transition-colors ${
          theme === 'dark'
            ? 'bg-[#1C2128] border-slate-700'
            : 'bg-slate-50 border-slate-200'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xl shrink-0">
              {icon}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-sm font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                  {title}
                </span>
                {device?.isCurrent && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                    {lang === 'kh' ? 'ឧបករណ៍នេះ' : 'This device'}
                  </span>
                )}
                {device && !device.isCurrent && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                    {lang === 'kh' ? 'បានចាក់សោ' : 'Locked'}
                  </span>
                )}
                {!device && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    {lang === 'kh' ? 'ទំនេរ' : 'Empty'}
                  </span>
                )}
              </div>

              {device ? (
                <div className={`text-[11px] mt-1.5 space-y-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  {(() => {
                    const parts = String(device.device_label || '')
                      .split('·')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const primaryModel = parts[0] || device.device_label;
                    const extraSpecs = parts.slice(1);
                    return (
                      <>
                        <p className={`text-[12px] font-bold break-words leading-snug ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                          {primaryModel}
                        </p>
                        {extraSpecs.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {extraSpecs.map((spec, idx) => (
                              <span
                                key={`${device.id}-spec-${idx}`}
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border ${
                                  theme === 'dark'
                                    ? 'bg-[#0D1117] border-slate-700 text-slate-300'
                                    : 'bg-white border-slate-200 text-slate-600'
                                }`}
                              >
                                {spec}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}
                  <p className="text-[10.5px] pt-0.5">
                    IP: <span className="font-mono">{device.last_ip || 'unknown'}</span> •{' '}
                    {new Date(device.last_seen_at).toLocaleString(lang === 'kh' ? 'km-KH' : 'en-US')}
                  </p>
                </div>
              ) : (
                <p className={`text-[11px] mt-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                  {lang === 'kh'
                    ? 'មិនទាន់មានឧបករណ៍ភ្ជាប់ទេ — អាច Login ឧបករណ៍ថ្មី 1 គ្រឿងបាន។'
                    : 'No device locked yet — 1 device can sign in.'}
                </p>
              )}
            </div>
          </div>

          {device && (
            <button
              type="button"
              onClick={() => {
                setRemovingSlot(slot);
                setConfirmPassword('');
                setFeedback(null);
              }}
              className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800/60 dark:hover:bg-rose-900/50 transition cursor-pointer shrink-0"
            >
              {lang === 'kh' ? 'ដកចេញ / ផ្ទេរ' : 'Remove'}
            </button>
          )}
        </div>

        {removingSlot === slot && (
          <form onSubmit={handleConfirmRemove} className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2.5">
            <p className={`text-[11px] font-semibold ${theme === 'dark' ? 'text-amber-300' : 'text-amber-700'}`}>
              {device?.isCurrent
                ? (lang === 'kh' ? '⚠️ បើដកឧបករណ៍នេះចេញ គណនីនឹង Logout ភ្លាមៗ! សូមវាយ Password បញ្ជាក់៖' : '⚠️ Removing this device will log you out immediately. Enter your password:')
                : (lang === 'kh' ? '🔐 វាយលេខសម្ងាត់បច្ចុប្បន្នដើម្បីដកឧបករណ៍ចាស់ចេញ (បន្ទាប់មកអាច Login ឧបករណ៍ថ្មីបាន)៖' : '🔐 Enter your current password to unlock this slot:')}
            </p>
            <div className="flex items-center gap-2">
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                placeholder={lang === 'kh' ? 'លេខសម្ងាត់បច្ចុប្បន្ន...' : 'Current password...'}
                className={`flex-1 px-3 py-2 rounded-lg border text-xs outline-none focus:border-rose-500 ${
                  theme === 'dark'
                    ? 'bg-[#0D1117] border-slate-600 text-white'
                    : 'bg-white border-slate-300 text-slate-900'
                }`}
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? '...' : (lang === 'kh' ? 'បញ្ជាក់ដក' : 'Confirm')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRemovingSlot(null);
                  setConfirmPassword('');
                }}
                className="px-2.5 py-2 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                {lang === 'kh' ? 'បោះបង់' : 'Cancel'}
              </button>
            </div>
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="mb-8 border-b pb-8 border-slate-200 dark:border-slate-700">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 flex items-center justify-center text-xl shadow-xs">
          🛡️
        </div>
        <div>
          <h2 className={`text-base font-black ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
            {lang === 'kh' ? 'ឧបករណ៍ដែលបានចាក់សោ (1 PC + 1 Phone)' : 'Trusted Devices (1 PC + 1 Phone)'}
          </h2>
          <p className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
            {lang === 'kh'
              ? 'ឧបករណ៍ថ្មីមិនអាច Login បានទេ បើគ្មានការអនុញ្ញាតពី Telegram ឬការដកឧបករណ៍ចាស់ពីទីនេះ'
              : 'New devices cannot sign in without Telegram approval or removing the old slot here'}
          </p>
        </div>
      </div>

      {migrationPending && (
        <div className="mb-3 p-3 rounded-xl text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800/60">
          {lang === 'kh'
            ? 'ℹ️ សូម Run supabase_device_lock.sql ក្នុង Supabase SQL Editor ដើម្បីបើកដំណើរការ Device Lock ពេញលេញ!'
            : 'ℹ️ Please run supabase_device_lock.sql in Supabase SQL Editor to enable Device Lock.'}
        </div>
      )}

      {feedback && (
        <div
          className={`mb-3 p-3 rounded-xl text-xs font-bold border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/60'
              : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800/60'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className={`text-xs py-4 text-center ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
          {lang === 'kh' ? 'កំពុងផ្ទុកបញ្ជីឧបករណ៍...' : 'Loading trusted devices...'}
        </div>
      ) : (
        <div className="space-y-3">
          {renderSlot('pc', pcDevice)}
          {renderSlot('phone', phoneDevice)}
        </div>
      )}
    </div>
  );
}
