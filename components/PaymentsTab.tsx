"use client";

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { supabase, authFetch } from '@/lib/supabase';
import { compressImageFile } from '@/lib/image-compress';
import DigitalInvoiceModal, { InvoiceData } from './DigitalInvoiceModal';

interface PaymentsTabProps {
  theme: 'light' | 'dark';
  isAdmin: boolean;
  adminQrUrl: string;
  handleUploadAdminQR: (e: React.ChangeEvent<HTMLInputElement>) => void;
  clients: any[];
  fetchClients: () => void;
  showToast: (msg: string, type: 'success' | 'error' | 'info') => void;
  onPaymentSuccess?: () => void;
  lang?: 'kh' | 'en';
}

export default function PaymentsTab({
  theme,
  isAdmin,
  adminQrUrl,
  handleUploadAdminQR,
  clients,
  fetchClients,
  showToast,
  lang = 'kh',
  onPaymentSuccess,
}: PaymentsTabProps) {
  const [payMethod, setPayMethod] = useState<'khqr' | 'slip'>('khqr');
  const [selectedPlan, setSelectedPlan] = useState<{ name: string; amount: number }>({
    name: 'កញ្ចប់ស្តង់ដារ (Starter)',
    amount: 5.00
  });
  const [hasSelectedPlan, setHasSelectedPlan] = useState(false);
  const [isVerifyingKHQR, setIsVerifyingKHQR] = useState(false);
  const [khqrSuccessData, setKhqrSuccessData] = useState<any>(null);
  const [isTestingTelegram, setIsTestingTelegram] = useState(false);
  const [telegramStatus, setTelegramStatus] = useState<string | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceData | null>(null);
  const [isInvoiceModalOpen, setIsInvoiceModalOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string>('');
  const [mySubscription, setMySubscription] = useState<any>(null);

  // 📸 Slip File & Preview States (សម្រាប់ KHQR Card)
  const [slipFile, setSlipFile] = useState<File | null>(null);
  const [slipPreview, setSlipPreview] = useState<string | null>(null);

  // 📸 Dedicated Manual Slip Form States
  const [manualSlipFile, setManualSlipFile] = useState<File | null>(null);
  const [manualSlipPreview, setManualSlipPreview] = useState<string | null>(null);
  const [isUploadingManualSlip, setIsUploadingManualSlip] = useState(false);

  // ⏱️ Elapsed Timer for Modern Slip Verification Pop-up Overlay
  const isSlipProcessing = isVerifyingKHQR || isUploadingManualSlip;
  const [uploadElapsedSec, setUploadElapsedSec] = useState(0);
  const activeSlipPreview = slipPreview || manualSlipPreview;

  // 🚫 Auto-Rejected Duplicate Slip Modal State
  const [rejectedSlipModal, setRejectedSlipModal] = useState<{
    reason: string;
    trxId?: string;
    previousDate?: string;
    previousStatus?: string;
  } | null>(null);

  // 🎉 Modern Payment Result Pop-up Modal (Success w/ Bouquet, Pending, Error)
  const [paymentResultModal, setPaymentResultModal] = useState<{
    kind: 'success' | 'pending' | 'error';
    title?: string;
    message: string;
    trxId?: string;
    amount?: number;
    planName?: string;
    expiryDate?: string;
  } | null>(null);

  useEffect(() => {
    if (!isSlipProcessing) return;
    let elapsed = 0;
    const resetTimer = window.setTimeout(() => setUploadElapsedSec(0), 0);
    const timer = window.setInterval(() => {
      elapsed += 1;
      setUploadElapsedSec(elapsed);
    }, 1000);
    return () => {
      window.clearTimeout(resetTimer);
      window.clearInterval(timer);
    };
  }, [isSlipProcessing]);

  // Lock body scroll while upload overlay is visible
  useEffect(() => {
    if (!isSlipProcessing || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isSlipProcessing]);

  // ទាញយកព័ត៌មាន Subscription ផ្ទាល់ខ្លួនរបស់ Client តាម API សុវត្ថិភាព
  const loadMySubscription = async (_email?: string) => {
    try {
      const res = await authFetch('/api/client/me');
      const json = await res.json();
      if (json.success && json.subscription) setMySubscription(json.subscription);
    } catch (e) {
      console.warn("Error fetching client subscription:", e);
    }
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user?.email) {
        setUserEmail(user.email);
        loadMySubscription(user.email);
      }
    });
  }, []);

  // ដោះស្រាយពេលជ្រើសរើសរូបភាព Slip ក្នុង KHQR Card
  const handleSlipFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setSlipFile(f);
      const reader = new FileReader();
      reader.onload = (ev) => {
        setSlipPreview(ev.target?.result as string);
      };
      reader.readAsDataURL(f);
    }
  };

  const handleRemoveSlip = () => {
    setSlipFile(null);
    setSlipPreview(null);
  };

  const [isCopiedAba, setIsCopiedAba] = useState(false);

  const handleCopyAba = () => {
    navigator.clipboard.writeText("010723080");
    setIsCopiedAba(true);
    showToast("📋 បានចម្លងលេខគណនី ABA: 010 72 30 80", "success");
    setTimeout(() => setIsCopiedAba(false), 2500);
  };

  const handleDownloadQR = async () => {
    if (!adminQrUrl) return;
    try {
      const response = await fetch(adminQrUrl);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `KHQR_Payment_${selectedPlan.amount}USD.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
      showToast("📥 បានទាញយករូប QR រួចរាល់! សូមចូល App ABA រួច Scan ពីរូបថត", "success");
    } catch {
      window.open(adminQrUrl, '_blank');
    }
  };

  // ⚡ មុខងារផ្ទៀងផ្ទាត់ និង Activate ស្វ័យប្រវត្តិតាម KHQR (គាំទ្រទាំងមានភ្ជាប់ Slip និងគ្មាន Slip)
  const handleVerifyKHQRPayment = async () => {
    if (!hasSelectedPlan) {
      showToast("⚠️ សូមជ្រើសរើសគម្រោងណាមួយជាមុនសិន មុននឹងចុច Submit Slip!", "error");
      return;
    }
    setIsVerifyingKHQR(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !user.email) {
        showToast("❌ រកមិនឃើញគណនី Login ទេ សូម Login ជាថ្មី!", "error");
        return window.location.href = '/login';
      }

      let result: any = null;

      // ១. បើមានភ្ជាប់រូប Slip បង្រួមជា WebP (max 1280px) មុនផ្ញើទៅ /api/payments/upload-slip (សន្សំ RAM & Bandwidth!)
      if (slipFile) {
        const compressedSlip = await compressImageFile(slipFile, { maxDimension: 1280, quality: 0.82 });
        const formData = new FormData();
        formData.append('slipFile', compressedSlip);
        formData.append('email', user.email);
        formData.append('amount', String(selectedPlan.amount));
        formData.append('planName', selectedPlan.name);

        const res = await authFetch('/api/payments/upload-slip', {
          method: 'POST',
          body: formData,
        });
        result = await res.json();
      } else {
        // ២. ហាមឃាត់ការ Approve ស្វ័យប្រវត្តិដោយគ្មាន Slip
        setIsVerifyingKHQR(false);
        showToast("⚠️ សូមអាប់ឡូដរូបភាពវិក្កយបត្រ (Bank Slip) ជាមុនសិន!", "error");
        return;
      }

      if (result.success) {
        setKhqrSuccessData(result);
        const successNotice = result.autoApproved
          ? (result.message || "🎉 ប្រព័ន្ធបានផ្ទៀងផ្ទាត់ និងបើកសិទ្ធិប្រើប្រាស់ជូនអ្នកភ្លាមៗ!")
          : "⏳ បានបញ្ជូន Slip រួចរាល់! កំពុងរង់ចាំផ្ទៀងផ្ទាត់ ឬ Admin Approve។";
        showToast(successNotice, result.autoApproved ? "success" : "info");
        setPaymentResultModal({
          kind: result.autoApproved ? 'success' : 'pending',
          message: successNotice,
          trxId: result.trxId || result.reference,
          amount: selectedPlan.amount,
          planName: selectedPlan.name,
          expiryDate: result.expiry_date,
        });
        setSlipFile(null);
        setSlipPreview(null);
        loadMySubscription(user.email);
        fetchClients();
        if (onPaymentSuccess) onPaymentSuccess();
      } else {
        if (result.duplicate || result.rejected) {
          setKhqrSuccessData(null);
          setRejectedSlipModal({
            reason: result.rejectReason || result.error || 'Slip នេះជា Slip ចាស់ដែលធ្លាប់បាន Upload រួចហើយ។',
            trxId: result.trxId,
            previousDate: result.previousDate,
            previousStatus: result.previousStatus,
          });
          setSlipFile(null);
          setSlipPreview(null);
          loadMySubscription(user.email);
          fetchClients();
        } else {
          setPaymentResultModal({
            kind: 'error',
            message: result.error || 'មិនអាចផ្ទៀងផ្ទាត់ការទូទាត់បានទេ។ សូមពិនិត្យរូបភាព Slip ហើយសាកល្បងម្ដងទៀត!',
          });
        }
        showToast("❌ បរាជ័យ: " + (result.error || "មិនអាចផ្ទៀងផ្ទាត់បានទេ"), "error");
      }
    } catch (err: any) {
      setPaymentResultModal({
        kind: 'error',
        message: err?.message || 'មានបញ្ហាការតភ្ជាប់អ៊ីនធឺណិត ឬម៉ាស៊ីនមេ។ សូមសាកល្បងម្ដងទៀត!',
      });
      showToast("❌ Error: " + err.message, "error");
    } finally {
      setIsVerifyingKHQR(false);
    }
  };

  // 🧾 មុខងារ Upload Slip លើទម្រង់ Form ដាច់ដោយឡែក (Option 2)
  const handleManualSlipSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!manualSlipFile) {
      showToast("⚠️ សូមជ្រើសរើសរូបភាព Slip ផ្ទេរប្រាក់ជាមុនសិន!", "error");
      return;
    }

    setIsUploadingManualSlip(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !user.email) {
        showToast("❌ រកមិនឃើញគណនី Login ទេ សូម Login ម្ដងទៀត។", "error");
        return window.location.href = '/login';
      }

      const form = e.currentTarget;
      const amountInput = (form.elements.namedItem('amount') as HTMLInputElement).value;

      const compressedManualSlip = await compressImageFile(manualSlipFile, { maxDimension: 1280, quality: 0.82 });
      const formData = new FormData();
      formData.append('slipFile', compressedManualSlip);
      formData.append('email', user.email);
      formData.append('amount', amountInput || String(selectedPlan.amount));
      formData.append('planName', selectedPlan.name);

      const res = await authFetch('/api/payments/upload-slip', {
        method: 'POST',
        body: formData,
      });

      const result = await res.json();
      if (result.success) {
        setKhqrSuccessData(result);
        const notice = result.autoApproved
          ? (result.message || "🎉 ប្រព័ន្ធបានផ្ទៀងផ្ទាត់ និងបើកសិទ្ធិប្រើប្រាស់ជូនអ្នកភ្លាមៗ!")
          : "🎉 បានបញ្ជូន Slip ផ្ទេរប្រាក់ជូន Admin រួចរាល់! សូមរង់ចាំ Admin ពិនិត្យ និង Approve។";
        showToast(notice, result.autoApproved ? "success" : "info");
        setPaymentResultModal({
          kind: result.autoApproved ? 'success' : 'pending',
          message: notice,
          trxId: result.trxId || result.reference,
          amount: Number(amountInput) || selectedPlan.amount,
          planName: selectedPlan.name,
          expiryDate: result.expiry_date,
        });
        setManualSlipFile(null);
        setManualSlipPreview(null);
        form.reset();
        loadMySubscription(user.email);
        fetchClients();
        if (onPaymentSuccess) onPaymentSuccess();
      } else {
        if (result.duplicate || result.rejected) {
          setKhqrSuccessData(null);
          setRejectedSlipModal({
            reason: result.rejectReason || result.error || 'Slip នេះជា Slip ចាស់ដែលធ្លាប់បាន Upload រួចហើយ។',
            trxId: result.trxId,
            previousDate: result.previousDate,
            previousStatus: result.previousStatus,
          });
          setManualSlipFile(null);
          setManualSlipPreview(null);
          loadMySubscription(user.email);
          fetchClients();
        } else {
          setPaymentResultModal({
            kind: 'error',
            message: result.error || 'មិនអាចបញ្ជូន Slip បានទេ។ សូមសាកល្បងម្ដងទៀត!',
          });
        }
        showToast("❌ បរាជ័យ: " + (result.error || "មិនអាចបញ្ជូនបានទេ"), "error");
      }
    } catch (err: any) {
      setPaymentResultModal({
        kind: 'error',
        message: err?.message || 'មានបញ្ហាការតភ្ជាប់អ៊ីនធឺណិត ឬម៉ាស៊ីនមេ។ សូមសាកល្បងម្ដងទៀត!',
      });
      showToast("❌ Error: " + err.message, "error");
    } finally {
      setIsUploadingManualSlip(false);
    }
  };

  // 🤖 Admin សាកល្បងតេស្ត Telegram Bot
  const handleTestTelegram = async () => {
    setIsTestingTelegram(true);
    setTelegramStatus(null);
    try {
      const res = await authFetch('/api/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test' })
      });
      const data = await res.json();
      if (data.success) {
        setTelegramStatus("✅ សារសាកល្បងបានផ្ញើទៅកាន់ Telegram ដោយជោគជ័យ!");
        showToast("✅ បានផ្ញើសារតេស្តទៅ Telegram!", "success");
      } else {
        setTelegramStatus("⚠️ " + (data.error || "មិនអាចផ្ញើបាន សូមពិនិត្យមើល TELEGRAM_BOT_TOKEN ក្នុង .env.local"));
      }
    } catch (err: any) {
      setTelegramStatus("❌ Error: " + err.message);
    } finally {
      setIsTestingTelegram(false);
    }
  };

  return (
    <div className={`p-6 rounded-2xl shadow-sm border w-full max-w-4xl mx-auto my-6 animate-in fade-in duration-300 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>

      {/* Header */}
      <div className="text-center max-w-xl mx-auto mb-8">
        <div className="w-14 h-14 bg-gradient-to-br from-red-500 via-rose-600 to-red-700 rounded-2xl flex items-center justify-center text-white text-2xl mx-auto mb-3 shadow-lg shadow-red-500/20">
          🇰🇭
        </div>
        <h1 className={`text-2xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
          {lang === 'kh' ? 'ទូទាត់ប្រាក់ KHQR (Bakong) & បញ្ជាក់សេវាកម្ម' : 'KHQR (Bakong) Payment & Activation'}
        </h1>
        <p className={`text-sm mt-1.5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
          {lang === 'kh'
            ? 'គាំទ្រការស្កេនទូទាត់ស្វ័យប្រវត្តិតាម Bakong, ABA, Wing, ACLEDA ជាមួយប្រព័ន្ធបន្តសុពលភាពភ្លាមៗ'
            : 'Supports Bakong, ABA, Wing, ACLEDA with instant subscription activation'}
        </p>
      </div>

      {/* ❌ ផ្ទាំងបង្ហាញមូលហេតុពេល Admin ចុច Reject Slip */}
      {(() => {
        if (khqrSuccessData || mySubscription?.slip_status !== 'rejected') return null;
        const hist = Array.isArray(mySubscription?.payment_history) ? mySubscription.payment_history : [];
        const latestRejected = hist.find((h: any) => h?.status === 'rejected');
        const rejectReason = latestRejected?.reject_reason || 'សូមពិនិត្យមើលរូបភាព Slip និងចំនួនទឹកប្រាក់ឡើងវិញ រួច Upload ម្តងទៀត!';
        return (
          <div className="mb-8 p-5 rounded-2xl bg-gradient-to-br from-red-500/15 via-red-500/5 to-transparent border-2 border-red-500/40 text-center shadow-lg">
            <div className="text-3xl mb-1.5">❌</div>
            <h2 className="text-base font-black text-red-600 dark:text-red-400">
              {lang === 'kh' ? 'វិក្កយបត្រ (Slip) របស់អ្នកត្រូវបានបដិសេធ' : 'Your Payment Slip Was Rejected'}
            </h2>
            <p className="text-xs text-red-700 dark:text-red-300 mt-1.5 font-bold">
              📝 {lang === 'kh' ? 'មូលហេតុ៖' : 'Reason:'} {rejectReason}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
              {lang === 'kh'
                ? 'សូមពិនិត្យឱ្យបានត្រឹមត្រូវ រួចជ្រើសរើសគម្រោង និង Upload Slip ឡើងវិញ។'
                : 'Please review your payment details, select your plan, and re-upload your slip.'}
            </p>
          </div>
        );
      })()}

      {/* 🌟 ផ្ទាំងជូនដំណឹងក្រោយ Upload Slip (បែងចែក Approved vs Pending) */}
      {khqrSuccessData && (
        <div
          className={`mb-8 p-6 rounded-2xl text-center animate-in zoom-in-95 duration-300 shadow-xl border-2 ${
            khqrSuccessData.autoApproved
              ? 'bg-gradient-to-br from-emerald-500/15 via-emerald-500/5 to-transparent border-emerald-500/40'
              : 'bg-gradient-to-br from-amber-500/15 via-amber-500/5 to-transparent border-amber-500/40'
          }`}
        >
          <div className="text-4xl mb-2">{khqrSuccessData.autoApproved ? '🎉' : '⏳'}</div>
          <h2
            className={`text-lg font-black ${
              khqrSuccessData.autoApproved
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {khqrSuccessData.autoApproved
              ? 'ការទូទាត់ប្រាក់ទទួលបានជោគជ័យ! (Auto-Approved)'
              : 'កំពុងរង់ចាំការផ្ទៀងផ្ទាត់ (Pending)'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 font-medium">
            {khqrSuccessData.message}
          </p>
          <div
            className={`inline-block mt-3 px-3 py-1 rounded-lg text-xs font-mono font-bold border ${
              khqrSuccessData.autoApproved
                ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                : 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border-amber-500/30'
            }`}
          >
            Ref: {khqrSuccessData.trxId || khqrSuccessData.reference || 'REF-PENDING'}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            {khqrSuccessData.autoApproved && (
              <button
                type="button"
                onClick={() => {
                  const client = mySubscription || (clients && clients.length > 0 ? clients[0] : null);
                  setSelectedInvoice({
                    invoiceNumber: khqrSuccessData.trxId || khqrSuccessData.reference || `INV-${Date.now().toString().slice(-6)}`,
                    issueDate: new Date().toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                    clientName: client?.client_name || userEmail || 'អតិថិជន',
                    clientEmail: userEmail || client?.email || '',
                    amount: selectedPlan.amount,
                    planName: selectedPlan.name,
                    paymentMethod: 'KHQR (Bakong / ABA)',
                    transactionRef: khqrSuccessData.trxId || khqrSuccessData.reference || `REF-${Date.now().toString().slice(-6)}`,
                    status: 'PAID',
                    expiryDate: khqrSuccessData.expiry_date ? new Date(khqrSuccessData.expiry_date).toLocaleDateString('km-KH') : '+30 ថ្ងៃ'
                  });
                  setIsInvoiceModalOpen(true);
                }}
                className="px-5 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
              >
                <span>🧾</span> <span>ទាញយកវិក្កយបត្រ (View & Download Invoice)</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setKhqrSuccessData(null);
                window.location.reload();
              }}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition cursor-pointer flex items-center gap-1.5"
            >
              <span>🚀</span> <span>ចូលទៅ Boost Ads ឥឡូវនេះ</span>
            </button>
          </div>
        </div>
      )}

      {/* 🌟 OPTION 1: KHQR (BAKONG) FLOW ជាមួយ DIRECT SLIP UPLOAD */}
      {payMethod === 'khqr' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* KHQR Card View */}
          <div className={`md:col-span-6 p-6 rounded-2xl border text-center flex flex-col items-center justify-center shadow-md relative ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-white border-slate-200'}`}>
            
            {/* 🟢 Live Connection Signal / Radar Badge */}
            <div className="w-full flex items-center justify-between px-3 py-2 mb-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                </span>
                <span className="text-[11px] font-black tracking-wide">
                  ប្រព័ន្ធទទួលប្រាក់ KHQR កំពុងរង់ចាំ (Online 24/7)
                </span>
              </div>
              <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.5 rounded font-mono font-bold">
                READY
              </span>
            </div>

            {/* National Bank of Cambodia KHQR Header */}
            <div className="w-full bg-[#E1251B] text-white py-2 px-4 rounded-xl flex items-center justify-between font-black tracking-wider text-xs shadow-sm mb-4">
              <span className="flex items-center gap-1.5">
                <span className="bg-white text-[#E1251B] px-1.5 py-0.5 rounded text-[10px] font-black">KHQR</span>
                <span>BAKONG</span>
              </span>
              <span className="text-[11px] font-mono tracking-widest">USD $</span>
            </div>

            {/* QR Code Frame */}
            <div className="w-56 h-56 bg-white p-3 rounded-2xl shadow-inner border-2 border-red-100 flex items-center justify-center mb-4 relative">
              {adminQrUrl ? (
                <img
                  loading="lazy" decoding="async"
                  src={adminQrUrl}
                  alt="Bakong KHQR Code"
                  className="w-full h-full object-contain pointer-events-none"
                />
              ) : (
                <div className="text-xs text-slate-400 text-center p-4">
                  <span>⏳ កំពុងទាញយក KHQR Code...</span>
                </div>
              )}
            </div>

            {/* Merchant Details */}
            <div className="w-full text-xs space-y-1 font-medium bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/60 mb-3 text-left">
              <div className="flex justify-between items-center">
                <span className="text-slate-500">{lang === 'kh' ? 'ឈ្មោះគណនី:' : 'Account Name:'}</span>
                <strong className="text-slate-900 dark:text-white">SENG SOVEASNA</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">ABA (USD $):</span>
                <strong className="text-blue-600 dark:text-blue-400 font-mono">010 72 30 80</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">ABA (KHR ៛):</span>
                <strong className="text-emerald-600 dark:text-emerald-400 font-mono">004 500 394</strong>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-700">
                <span className="text-slate-500">{lang === 'kh' ? 'ចំនួនទឹកប្រាក់:' : 'Amount:'}</span>
                <strong className="text-red-600 dark:text-red-400 font-black text-sm">${selectedPlan.amount.toFixed(2)} USD</strong>
              </div>
            </div>

            {/* 📸 Direct Slip Upload Dropzone (កន្លែងភ្ជាប់រូប Slip ភ្លាមៗ) */}
            <div className="w-full mb-3 p-3 rounded-xl border-2 border-dashed border-sky-400/50 bg-sky-50/60 dark:bg-sky-950/20 text-center transition-all hover:border-sky-500">
              {!slipPreview ? (
                <label className="cursor-pointer block p-1 group">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSlipFileSelect}
                    className="hidden"
                  />
                  <div className="flex flex-col items-center justify-center gap-1">
                    <div className="w-8 h-8 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-600 dark:text-sky-300 flex items-center justify-center text-sm shadow-xs group-hover:scale-110 transition">
                      📷
                    </div>
                    <strong className="text-xs text-sky-700 dark:text-sky-300 font-bold group-hover:underline">
                      + ភ្ជាប់រូបភាពវិក្កយបត្រ / Slip ផ្ទេរប្រាក់ (Bank Slip)
                    </strong>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      បាញ់លុយតាម ABA/Bakong រួច ចុចត្រង់នេះដើម្បី Upload រូប Slip ភ្លាមៗ
                    </span>
                  </div>
                </label>
              ) : (
                <div className="flex items-center gap-3 p-1">
                  <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-600 shrink-0 shadow-xs">
                    <img loading="lazy" decoding="async" src={slipPreview} alt="Slip" className="w-full h-full object-cover" />
                  </div>
                  <div className="text-left flex-1 min-w-0">
                    <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                      <span>✅</span>
                      <span className="truncate">បានភ្ជាប់រូប Slip: {slipFile?.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 block">
                      ទំហំ: {((slipFile?.size || 0) / 1024).toFixed(1)} KB
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveSlip}
                    className="text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 px-2 py-1 rounded text-xs font-bold transition cursor-pointer"
                  >
                    ✕ ប្ដូរ
                  </button>
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="w-full space-y-2">
              <button
                type="button"
                disabled={isVerifyingKHQR || !hasSelectedPlan}
                onClick={handleVerifyKHQRPayment}
                className="btn-futuristic-rose btn-shimmer w-full py-3.5 rounded-xl text-xs font-black cursor-pointer shadow-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:grayscale flex items-center justify-center gap-2"
              >
                <span className="relative z-10 flex items-center justify-center gap-2">
                  {isVerifyingKHQR ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="h-3.5 w-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      <span>
                        {lang === 'kh'
                          ? `កំពុងផ្ទៀងផ្ទាត់ Slip... (${uploadElapsedSec}s)`
                          : `Verifying & Confirming Slip... (${uploadElapsedSec}s)`}
                      </span>
                    </span>
                  ) : !hasSelectedPlan ? (
                    <span>{lang === 'kh' ? '⚠️ សូមជ្រើសរើសគម្រោងជាមុនសិន' : '⚠️ Select a Plan First'}</span>
                  ) : slipFile ? (
                    <span>🚀 បញ្ជូន Slip ជូន Admin ពិនិត្យ &amp; Approve</span>
                  ) : (
                    <span>{lang === 'kh' ? '📤 ផ្ញើវិក្កយបត្រ' : '📤 Submit Slip'}</span>
                  )}
                </span>
              </button>
            </div>
          </div>

          {/* Plan Selection and Instructions */}
          <div className="md:col-span-6 space-y-4">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              {lang === 'kh' ? 'ជ្រើសរើសកញ្ចប់សេវាកម្ម' : 'Choose Subscription Plan'}
            </h3>

            {/* Plans List */}
            {!hasSelectedPlan && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold">
                {lang === 'kh'
                  ? '⚠️ សូមចុចជ្រើសរើសគម្រោងណាមួយខាងក្រោមជាមុនសិន មុននឹងចុច Submit Slip!'
                  : '⚠️ Please select a subscription plan below before clicking Submit Slip!'}
              </div>
            )}
            <div className="space-y-3">
              {[
                {
                  name: lang === 'kh' ? 'កញ្ចប់សាកល្បង (Starter)' : 'Starter Plan',
                  amount: 5.00,
                  period: lang === 'kh' ? '/ ១ ខែ' : '/ 1 Month',
                  desc: lang === 'kh' ? 'ប្រើប្រាស់ 1Click Boost + AI រយៈពេល ៣០ ថ្ងៃ' : 'Use 1Click Boost + AI for 30 days'
                },
                {
                  name: lang === 'kh' ? 'កញ្ចប់ពេញនិយម (Pro)' : 'Pro Plan',
                  amount: 10.00,
                  period: lang === 'kh' ? '/ ៩០ ថ្ងៃ' : '/ 90 Days',
                  desc: lang === 'kh' ? 'ប្រើប្រាស់ 1Click Boost + AI រយៈពេល 90 ថ្ងៃ ទិញ 2 ខែ Free ១ខែ' : 'Use 1Click Boost + AI for 90 days (Buy 2 months, get 1 month free)'
                },
                {
                  name: lang === 'kh' ? 'កញ្ចប់អាជីវកម្ម (VIP Agency)' : 'VIP Agency Plan',
                  amount: 35.00,
                  period: lang === 'kh' ? '/ ១ ឆ្នាំ' : '/ 1 Year',
                  desc: lang === 'kh' ? 'ប្រើប្រាស់ 1Click Boost + AI រយៈពេល 1ឆ្នាំ' : 'Use 1Click Boost + AI for 1 year'
                }
              ].map((plan) => (
                <div
                  key={plan.name}
                  onClick={() => {
                    setSelectedPlan(plan);
                    setHasSelectedPlan(true);
                  }}
                  className={`p-4 rounded-xl border-2 transition-all cursor-pointer ${
                    hasSelectedPlan && selectedPlan.name === plan.name
                      ? 'border-red-500 bg-red-50/50 dark:bg-red-950/20 shadow-xs'
                      : (theme === 'dark' ? 'border-slate-700 hover:border-slate-600 bg-[#0B0F17]' : 'border-slate-200 hover:border-slate-300 bg-slate-50')
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 dark:text-white">{plan.name}</h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{plan.desc}</p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-black text-red-600 dark:text-red-400">${plan.amount.toFixed(2)}</span>
                      <span className="text-[10px] text-slate-400 block">{plan.period}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Instructions */}
            <div className={`p-4 rounded-xl border text-xs space-y-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-amber-50/60 border-amber-200 text-slate-700'}`}>
              <h5 className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <span>💡</span> <span>របៀបទូទាត់ប្រាក់រហ័ស 3 ជំហាន៖</span>
              </h5>
              <ol className="list-decimal list-inside space-y-2 text-[11px] leading-relaxed">
                <li>ចុចប៊ូតុង <strong>"📱 បើក App ABA"</strong> ឬចុច <strong>"📥 Save រូប QR"</strong> រួចចូលក្នុង App ABA / Bakong ស្កេនរូប QR ពីក្នុង Photo Gallery របស់អ្នក។</li>
                <li>ផ្ទៀងផ្ទាត់ឈ្មោះ <strong>SENG SOVEASNA</strong> និងចំនួនទឹកប្រាក់ <strong>${selectedPlan.amount.toFixed(2)}</strong> រួចធ្វើការទូទាត់។</li>
                <li>ភ្ជាប់រូបភាព <strong>Slip ផ្ទេរប្រាក់</strong> រួចចុចប៊ូតុង <strong>"⚡ បញ្ជាក់ការទូទាត់"</strong> នោះប្រព័ន្ធនឹង Active គណនី +៣០ ថ្ងៃភ្លាមៗ!</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* 🌟 OPTION 2: DEDICATED SLIP UPLOAD FLOW */}
      {payMethod === 'slip' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* ផ្នែកខាងឆ្វេង៖ QR Code */}
          <div className={`md:col-span-5 p-6 rounded-2xl border text-center flex flex-col items-center justify-center shadow-sm ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <h3 className="font-bold text-sm mb-4 text-blue-600 dark:text-blue-400">Scan to Pay (ABA / Bakong)</h3>
            <div className="w-48 h-48 bg-white p-3 rounded-2xl shadow-md border border-slate-200 flex items-center justify-center mb-4">
              {adminQrUrl ? (
                <img loading="lazy" decoding="async" src={adminQrUrl} alt="Admin QR" className="w-full h-full object-contain pointer-events-none" />
              ) : (
                <div className="text-xs text-slate-400 p-4">⏳ កំពុងទាញយក QR Code...</div>
              )}
            </div>
            <div className="text-xs space-y-1 font-medium text-slate-500 dark:text-slate-400 mb-2">
              <p>ឈ្មោះគណនី៖ <strong className="text-slate-800 dark:text-white">SENG SOVEASNA</strong></p>
              <p>លេខគណនី ABA៖ <strong className="text-blue-600 dark:text-blue-400 font-mono">010 72 30 80</strong></p>
              <p>ចំនួនទឹកប្រាក់៖ <strong className="text-red-600 font-bold">${selectedPlan.amount.toFixed(2)} USD</strong></p>
            </div>
          </div>

          {/* ផ្នែកខាងស្តាំ៖ Form Upload Slip */}
          <div className={`md:col-span-7 p-6 rounded-2xl border shadow-sm ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
            <h3 className="font-bold text-sm mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
              <span>🧾</span> <span>បញ្ជូនព័ត៌មាន និង Slip ផ្ទេរប្រាក់</span>
            </h3>

            <form onSubmit={handleManualSlipSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold mb-1 text-slate-500 uppercase">ទឹកប្រាក់បានបង់ ($)</label>
                <input
                  type="number"
                  name="amount"
                  step="0.01"
                  required
                  defaultValue={selectedPlan.amount.toFixed(2)}
                  placeholder="5.00"
                  className={`w-full p-3 rounded-xl border text-sm outline-none font-bold text-emerald-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                />
              </div>

              <div>
                <label className="block font-bold mb-1 text-slate-500 uppercase">រូបភាព Slip ផ្ទេរប្រាក់ (Bank Slip)</label>
                <input
                  type="file"
                  name="slipFile"
                  accept="image/*"
                  required
                  onChange={(e) => {
                    if (e.target.files && e.target.files[0]) {
                      const f = e.target.files[0];
                      setManualSlipFile(f);
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        setManualSlipPreview(ev.target?.result as string);
                      };
                      reader.readAsDataURL(f);
                    }
                  }}
                  className={`w-full p-2.5 rounded-xl border text-xs file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}
                />
              </div>

              {/* Preview នៃរូប Slip ដែលបានរើស */}
              {manualSlipPreview && (
                <div className="p-3 rounded-xl border bg-white dark:bg-slate-900 flex items-center gap-3">
                  <img loading="lazy" decoding="async" src={manualSlipPreview} alt="Slip" className="w-14 h-14 object-cover rounded-lg border" />
                  <div className="text-left flex-1 min-w-0">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 block truncate">
                      ✅ រូបភាពត្រៀមបញ្ជូន: {manualSlipFile?.name}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      ទំហំ: {((manualSlipFile?.size || 0) / 1024).toFixed(1)} KB
                    </span>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isUploadingManualSlip}
                className="btn-futuristic btn-shimmer w-full py-3.5 rounded-xl font-black text-sm cursor-pointer shadow-md mt-2 flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <span className="relative z-10 flex items-center justify-center gap-2">
                  {isUploadingManualSlip ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                      <span>
                        {lang === 'kh'
                          ? `កំពុងបញ្ជូន & ផ្ទៀងផ្ទាត់ Slip... (${uploadElapsedSec}s)`
                          : `Uploading & Verifying Slip... (${uploadElapsedSec}s)`}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>📤</span>
                      <span>
                        {lang === 'kh'
                          ? 'បញ្ជូន Slip ជូន Admin ពិនិត្យ & Approve'
                          : 'Submit Slip for Verification & Approval'}
                      </span>
                    </>
                  )}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 🌟 ផ្នែកគ្រប់គ្រងសម្រាប់ Admin (QR Upload & Telegram Bot Test) */}
      {isAdmin && (
        <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Admin Upload QR */}
          <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-amber-50/50 border-amber-200'}`}>
            <span className="text-xs font-bold text-amber-600 block mb-2">⚙️ Admin: ផ្លាស់ប្ដូររូបភាព QR Code</span>
            <label className="cursor-pointer bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-4 py-2 rounded-xl text-xs font-bold transition shadow-xs inline-flex items-center gap-2">
              <span>📁</span>
              <span>ជ្រើសរើសរូបភាព QR ថ្មី</span>
              <input type="file" accept="image/*" onChange={handleUploadAdminQR} className="hidden" />
            </label>
          </div>

          {/* Admin Telegram Bot Connection Test */}
          <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-sky-50/50 border-sky-200'}`}>
            <span className="text-xs font-bold text-sky-600 block mb-2">🤖 Admin: ពិនិត្យ Telegram Bot Notification</span>
            <button
              type="button"
              disabled={isTestingTelegram}
              onClick={handleTestTelegram}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition shadow-xs inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <span>📲</span>
              <span>{isTestingTelegram ? "កំពុងតេស្ត..." : "តេស្តផ្ញើសារ Telegram Bot"}</span>
            </button>
            {telegramStatus && (
              <p className="text-[11px] mt-2 font-medium text-slate-600 dark:text-slate-300">{telegramStatus}</p>
            )}
          </div>
        </div>
      )}

      {/* 🌟 ផ្នែកប្រវត្តិបង់ប្រាក់ (Payment History Table) */}
      <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-700">
        <h3 className="font-bold text-sm mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
          <span>📜</span> {lang === 'kh' ? 'ប្រវត្តិការទូទាត់ប្រាក់របស់អ្នក' : 'Payment History'}
        </h3>

        <div className={`rounded-xl border overflow-hidden ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-white border-slate-200'}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className={`border-b uppercase tracking-wider ${theme === 'dark' ? 'bg-[#1C2128] text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                  <th className="py-3 px-4 font-bold">កាលបរិច្ឆេទ (Date)</th>
                  <th className="py-3 px-4 font-bold">ទឹកប្រាក់ (Amount)</th>
                  <th className="py-3 px-4 font-bold">វិធីទូទាត់ (Method)</th>
                  <th className="py-3 px-4 font-bold text-center">ស្ថានភាព (Status)</th>
                  <th className="py-3 px-4 font-bold text-center">វិក្កយបត្រ (Invoice)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {(() => {
                  const currentClientData = mySubscription || (clients && clients.length > 0 ? clients.find((c: any) => c.email === userEmail) || clients[0] : null);
                  const historyRecords = currentClientData?.payment_history || (currentClientData?.slip_url ? [{
                    date: currentClientData.created_at || new Date().toISOString(),
                    amount: currentClientData.amount || 0,
                    method: 'MANUAL_SLIP',
                    slip_url: currentClientData.slip_url,
                    status: currentClientData.slip_status || 'approved'
                  }] : []);

                  return historyRecords.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-8 text-slate-400 italic">
                        មិនទាន់មានប្រវត្តិការទូទាត់ប្រាក់នៅឡើយទេ។
                      </td>
                    </tr>
                  ) : (
                    historyRecords.map((record: any, idx: number) => (
                      <tr key={idx} className={`transition ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                        <td className="py-3 px-4 font-medium">
                          {new Date(record.date).toLocaleString('km-KH')}
                        </td>
                        <td className="py-3 px-4 font-bold text-emerald-500">
                          ${Number(record.amount || 0).toFixed(2)}
                        </td>
                        <td className="py-3 px-4">
                          {record.method === 'KHQR_BAKONG' ? (
                            <span className="px-2 py-0.5 bg-red-500/10 text-red-600 dark:text-red-400 rounded text-[10px] font-bold border border-red-500/20">
                              ⚡ KHQR Bakong
                            </span>
                          ) : record.slip_url ? (
                            <a
                              href={record.slip_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-500 hover:underline font-bold flex items-center gap-1"
                            >
                              <span>មើល Slip 🧾</span>
                            </a>
                          ) : (
                            <span className="text-slate-400">ផ្ទេរប្រាក់</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {record.status === 'approved' ? (
                            <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-full font-bold text-[11px] border border-emerald-500/20">
                              បានទូទាត់ប្រាក់ ✓ (Approved)
                            </span>
                          ) : record.status === 'rejected' ? (
                            <div className="flex flex-col items-center gap-1">
                              <span className="px-2.5 py-1 bg-red-500/10 text-red-500 rounded-full font-bold text-[11px] border border-red-500/20">
                                បានបដិសេធ ✕ (Rejected)
                              </span>
                              {record.reject_reason && (
                                <span className="text-[10px] text-red-600 dark:text-red-400 font-medium max-w-[200px] leading-snug">
                                  {record.reject_reason}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="px-2.5 py-1 bg-amber-500/10 text-amber-600 rounded-full font-bold text-[11px] border border-amber-500/20 animate-pulse">
                              រង់ចាំពិនិត្យ ⏳ (Pending)
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center">
                          {record.status === 'approved' ? (
                            <button
                              type="button"
                              onClick={() => {
                                const client = mySubscription || (clients && clients.length > 0 ? clients[0] : null);
                                setSelectedInvoice({
                                  invoiceNumber: record.reference || `INV-${new Date(record.date).getTime().toString().slice(-6)}`,
                                  issueDate: new Date(record.date).toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                                  clientName: client?.client_name || userEmail || 'អតិថិជន',
                                  clientEmail: userEmail || client?.email || '',
                                  amount: Number(record.amount || 0),
                                  planName: record.package || '1Click Boost Ads Service',
                                  paymentMethod: record.method === 'KHQR_BAKONG' ? 'KHQR (Bakong / ABA)' : 'Manual Bank Transfer',
                                  transactionRef: record.reference || 'REF-VERIFIED',
                                  status: 'PAID',
                                  expiryDate: client?.expiry_date ? new Date(client.expiry_date).toLocaleDateString('km-KH') : undefined
                                });
                                setIsInvoiceModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 dark:text-indigo-400 border border-indigo-500/25 font-bold text-[11px] transition cursor-pointer inline-flex items-center gap-1 shadow-xs"
                            >
                              <span>🧾</span> <span>Invoice</span>
                            </button>
                          ) : (
                            <span className="text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 🧾 Digital Invoice Modal (វិក្កយបត្រផ្លូវការ) */}
      <DigitalInvoiceModal
        isOpen={isInvoiceModalOpen}
        onClose={() => setIsInvoiceModalOpen(false)}
        invoiceData={selectedInvoice}
        theme={theme}
      />

      {/* 🚀 Modern Glassmorphic Slip Upload & AI Verification Pop-up Overlay */}
      {isSlipProcessing && typeof document !== 'undefined' && createPortal(
        (() => {
          const steps = [
            {
              kh: 'កំពុងបញ្ជូនរូបភាព Slip ទៅកាន់ម៉ាស៊ីនមេ...',
              en: 'Uploading payment slip securely...',
              icon: '📤',
            },
            {
              kh: 'AI កំពុងស្កេន និងអានទិន្នន័យវិក្កយបត្រ...',
              en: 'AI scanning receipt & transaction ID...',
              icon: '🤖',
            },
            {
              kh: 'កំពុងផ្ទៀងផ្ទាត់ប្រតិបត្តិការធនាគារ & ពិនិត្យ Slip ស្ទួន...',
              en: 'Verifying bank transaction & duplicate check...',
              icon: '🔍',
            },
            {
              kh: 'កំពុងបញ្ចប់ & បញ្ជូនទៅកាន់ប្រព័ន្ធ...',
              en: 'Finalizing & activating your account...',
              icon: '⚡',
            },
          ];

          const activeStepIdx =
            uploadElapsedSec < 2 ? 0 : uploadElapsedSec < 6 ? 1 : uploadElapsedSec < 11 ? 2 : 3;

          const progressPct = Math.min(94, 18 + Math.round(uploadElapsedSec * 5.2));
          const isDark = theme === 'dark';

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-live="assertive"
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
            >
              <div
                className={`animate-modal-pop-in relative w-full max-w-md overflow-hidden rounded-3xl border shadow-2xl ${
                  isDark
                    ? 'bg-[#0F172A]/95 border-slate-700/80 text-white shadow-indigo-950/60'
                    : 'bg-white/95 border-slate-200/90 text-slate-900 shadow-slate-900/20'
                }`}
              >
                {/* Top animated gradient accent bar */}
                <div className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-indigo-500 to-sky-500 animate-slip-progress-flow" />

                {/* Subtle ambient glow */}
                <div className="pointer-events-none absolute -top-24 -right-24 h-48 w-48 rounded-full bg-indigo-500/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-24 h-48 w-48 rounded-full bg-rose-500/15 blur-3xl" />

                <div className="relative p-6 sm:p-7">
                  {/* Top live status badge + timer */}
                  <div className="flex items-center justify-between gap-2 mb-5">
                    <span
                      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-bold border ${
                        isDark
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      }`}
                    >
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                      </span>
                      <span>{lang === 'kh' ? 'ប្រព័ន្ធកំពុងដំណើរការ' : 'Processing Live'}</span>
                    </span>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-bold border ${
                        isDark
                          ? 'bg-slate-800/80 border-slate-700 text-slate-200'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      ⏱ {uploadElapsedSec}s
                    </span>
                  </div>

                  {/* Center Visual: Slip Thumbnail with AI Scan Beam OR Glowing Dual-Ring Spinner */}
                  <div className="flex flex-col items-center text-center">
                    {activeSlipPreview ? (
                      <div className="relative mb-5">
                        <div className="absolute -inset-2 rounded-2xl bg-gradient-to-tr from-rose-500/30 via-indigo-500/30 to-sky-500/30 blur-lg animate-pulse" />
                        <div className="relative w-28 h-28 rounded-2xl overflow-hidden border-2 border-indigo-400/60 bg-slate-900 shadow-lg">
                          <img
                            loading="lazy" decoding="async"
                            src={activeSlipPreview}
                            alt="Uploading slip"
                            className="w-full h-full object-cover opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-b from-indigo-500/15 via-transparent to-rose-500/15" />
                          {/* Laser scanning beam */}
                          <div className="animate-slip-scan-line absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-cyan-300 to-transparent shadow-[0_0_12px_2px_rgba(34,211,238,0.85)]" />
                        </div>
                        <span className="absolute -bottom-2.5 -right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-indigo-600 text-white shadow-lg ring-4 ring-white dark:ring-[#0F172A]">
                          <span className="h-4 w-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                        </span>
                      </div>
                    ) : (
                      <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                        <div className="absolute inset-0 rounded-full border-4 border-indigo-500/20" />
                        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-rose-500 border-r-indigo-500 animate-spin" />
                        <span className="text-2xl animate-pulse">🧾</span>
                      </div>
                    )}

                    {/* Title & Subtitle */}
                    <h3 className={`text-lg sm:text-xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                      {lang === 'kh' ? 'កំពុងបញ្ជូន & ផ្ទៀងផ្ទាត់ Slip...' : 'Verifying Your Payment Slip...'}
                    </h3>
                    <p className={`mt-1.5 text-xs sm:text-[13px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {lang === 'kh'
                        ? 'សូមអតិថិជនរង់ចាំមួយភ្លែត កុំបិទ ឬ Refresh ទំព័រនេះ។ ប្រព័ន្ធ AI កំពុងដំណើរការផ្ទៀងផ្ទាត់ជូនអ្នក មិនបានគាំងឡើយ!'
                        : 'Please wait a moment and do not close or refresh this page. Our system is actively verifying your slip — it is not frozen.'}
                    </p>

                    {/* Plan & Amount Pill */}
                    <div
                      className={`mt-3.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold border ${
                        isDark
                          ? 'bg-slate-800/70 border-slate-700 text-slate-200'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <span className="truncate max-w-[180px]">{selectedPlan.name}</span>
                      <span className="text-slate-400">•</span>
                      <span className="text-rose-500 dark:text-rose-400 font-black">
                        ${selectedPlan.amount.toFixed(2)} USD
                      </span>
                    </div>
                  </div>

                  {/* Smooth Progress Bar */}
                  <div className="mt-5">
                    <div className="flex items-center justify-between text-[11px] font-bold mb-1.5">
                      <span className={isDark ? 'text-slate-300' : 'text-slate-600'}>
                        {lang === 'kh' ? 'វឌ្ឍនភាព' : 'Progress'}
                      </span>
                      <span className="text-indigo-500 dark:text-indigo-400 font-mono">
                        {progressPct}%
                      </span>
                    </div>
                    <div className={`h-2.5 w-full overflow-hidden rounded-full ${isDark ? 'bg-slate-800' : 'bg-slate-200/80'}`}>
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-rose-500 via-indigo-500 to-sky-500 animate-slip-progress-flow transition-all duration-700 ease-out"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Step-by-step live checklist */}
                  <div className="mt-5 space-y-2">
                    {steps.map((step, idx) => {
                      const isDone = idx < activeStepIdx;
                      const isActive = idx === activeStepIdx;
                      return (
                        <div
                          key={idx}
                          className={`flex items-center gap-3 px-3 py-2 rounded-xl border text-xs transition-all duration-300 ${
                            isActive
                              ? isDark
                                ? 'bg-indigo-500/15 border-indigo-400/40 text-white shadow-xs'
                                : 'bg-indigo-50 border-indigo-200 text-indigo-950 shadow-xs'
                              : isDone
                                ? isDark
                                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                                  : 'bg-emerald-50/70 border-emerald-200/80 text-emerald-800'
                                : isDark
                                  ? 'bg-slate-800/30 border-slate-800 text-slate-500'
                                  : 'bg-slate-50/60 border-slate-100 text-slate-400'
                          }`}
                        >
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold">
                            {isDone ? (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white text-[10px]">
                                ✓
                              </span>
                            ) : isActive ? (
                              <span className="h-4 w-4 rounded-full border-2 border-indigo-400/40 border-t-indigo-500 animate-spin" />
                            ) : (
                              <span className="opacity-60">{step.icon}</span>
                            )}
                          </span>
                          <span className="font-semibold leading-snug">
                            {lang === 'kh' ? step.kh : step.en}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Gentle reassurance banner */}
                  <div
                    className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-[11px] leading-relaxed ${
                      uploadElapsedSec >= 10
                        ? isDark
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                        : isDark
                          ? 'bg-slate-800/60 border-slate-700/80 text-slate-300'
                          : 'bg-slate-50 border-slate-200/80 text-slate-600'
                    }`}
                  >
                    <span className="text-sm shrink-0 mt-0.5">{uploadElapsedSec >= 10 ? '⏳' : '🛡️'}</span>
                    <span>
                      {uploadElapsedSec >= 10
                        ? lang === 'kh'
                          ? 'កំពុងចំណាយពេលបន្តិចដោយសារ AI កំពុងអានរូបភាព Slip យ៉ាងលម្អិត (ធម្មតាប្រហែល ១៥–៣០ វិនាទី)។ សូមរង់ចាំបន្តិចទៀត...'
                          : 'AI verification can take 15–30 seconds to carefully read your receipt. Still working normally — thank you for your patience!'
                        : lang === 'kh'
                          ? 'ប្រព័ន្ធកំពុងរក្សាទុក និងផ្ទៀងផ្ទាត់ដោយសុវត្ថិភាព។ ទំព័រនេះនឹងបិទដោយស្វ័យប្រវត្តិភ្លាមៗនៅពេលរួចរាល់!'
                          : 'Your slip is being securely uploaded & verified. This popup will close automatically once complete.'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* 🚫 Modern Auto-Rejected Duplicate Slip Pop-up Modal */}
      {rejectedSlipModal && typeof document !== 'undefined' && createPortal(
        (() => {
          const isDark = theme === 'dark';
          return (
            <div
              role="alertdialog"
              aria-modal="true"
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
            >
              <div
                className={`animate-modal-pop-in relative w-full max-w-md overflow-hidden rounded-3xl border-2 shadow-2xl ${
                  isDark
                    ? 'bg-[#0F172A]/95 border-red-500/50 text-white shadow-red-950/50'
                    : 'bg-white border-red-200 text-slate-900 shadow-red-900/15'
                }`}
              >
                {/* Top red accent bar */}
                <div className="h-1.5 w-full bg-gradient-to-r from-red-600 via-rose-500 to-orange-500" />

                <div className="p-6 sm:p-7 text-center">
                  {/* Animated warning badge */}
                  <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-white text-3xl shadow-lg shadow-red-500/30">
                    🚫
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border mb-2.5 ${
                      isDark
                        ? 'bg-red-500/15 border-red-500/35 text-red-300'
                        : 'bg-red-50 border-red-200 text-red-600'
                    }`}
                  >
                    AUTO-REJECTED • SLIP ចាស់ / ស្ទួន
                  </span>

                  <h3 className={`text-lg sm:text-xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {lang === 'kh'
                      ? 'វិក្កយបត្រ (Slip) ត្រូវបានបដិសេធភ្លាមៗ!'
                      : 'Payment Slip Rejected Immediately!'}
                  </h3>

                  {/* Detailed reason box */}
                  <div
                    className={`mt-4 rounded-2xl border p-4 text-left text-xs leading-relaxed ${
                      isDark
                        ? 'bg-red-950/35 border-red-500/30 text-red-100'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    <div className="font-black text-[11px] uppercase tracking-wide mb-1 text-red-600 dark:text-red-400">
                      📝 {lang === 'kh' ? 'មូលហេតុ៖' : 'Reason:'}
                    </div>
                    <p className="font-semibold">{rejectedSlipModal.reason}</p>

                    {(rejectedSlipModal.trxId || rejectedSlipModal.previousDate) && (
                      <div className={`mt-3 pt-2.5 border-t flex flex-wrap gap-2 text-[11px] font-mono ${isDark ? 'border-red-500/25' : 'border-red-200'}`}>
                        {rejectedSlipModal.trxId && (
                          <span className={`px-2 py-0.5 rounded-lg font-bold ${isDark ? 'bg-slate-900/70 text-red-300' : 'bg-white text-red-700 border border-red-200'}`}>
                            Trx: {rejectedSlipModal.trxId}
                          </span>
                        )}
                        {rejectedSlipModal.previousDate && (
                          <span className={`px-2 py-0.5 rounded-lg font-bold ${isDark ? 'bg-slate-900/70 text-slate-300' : 'bg-white text-slate-700 border border-red-200'}`}>
                            📅 {rejectedSlipModal.previousDate}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <p className={`mt-3.5 text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {lang === 'kh'
                      ? 'ប្រព័ន្ធបានដករូបភាព Slip ចាស់ចេញរួចហើយ។ សូមធ្វើការបង់ប្រាក់ថ្មី រួច Upload រូបភាព Slip ប្រតិបត្តិការថ្មី!'
                      : 'The old slip has been cleared. Please complete a new payment and upload the new transaction slip.'}
                  </p>

                  <button
                    type="button"
                    onClick={() => setRejectedSlipModal(null)}
                    className="mt-5 w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 text-white font-black text-xs shadow-lg shadow-red-500/25 transition cursor-pointer"
                  >
                    {lang === 'kh' ? 'យល់ព្រម & Upload Slip ថ្មី' : 'Understood & Upload New Slip'}
                  </button>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}

      {/* 💐 Modern Payment Result Pop-up Modal (Congratulations w/ Bouquet, Pending, Failed) */}
      {paymentResultModal && typeof document !== 'undefined' && createPortal(
        (() => {
          const isDark = theme === 'dark';
          const isSuccess = paymentResultModal.kind === 'success';
          const isPending = paymentResultModal.kind === 'pending';

          const petals = [
            { emoji: '🌸', left: '6%', delay: '0s', duration: '3.6s' },
            { emoji: '🌹', left: '18%', delay: '0.5s', duration: '4.1s' },
            { emoji: '✨', left: '31%', delay: '0.2s', duration: '3.2s' },
            { emoji: '🎉', left: '46%', delay: '0.9s', duration: '3.8s' },
            { emoji: '🌷', left: '60%', delay: '0.3s', duration: '4.2s' },
            { emoji: '🌼', left: '74%', delay: '0.7s', duration: '3.5s' },
            { emoji: '🎊', left: '86%', delay: '0.1s', duration: '3.9s' },
            { emoji: '🌺', left: '92%', delay: '1.1s', duration: '4.0s' },
          ];

          const borderCls = isSuccess
            ? isDark
              ? 'border-emerald-500/50 shadow-emerald-950/50'
              : 'border-emerald-200 shadow-emerald-900/15'
            : isPending
              ? isDark
                ? 'border-amber-500/45 shadow-amber-950/50'
                : 'border-amber-200 shadow-amber-900/15'
              : isDark
                ? 'border-red-500/45 shadow-red-950/50'
                : 'border-red-200 shadow-red-900/15';

          const topBarCls = isSuccess
            ? 'from-emerald-500 via-teal-400 to-amber-400'
            : isPending
              ? 'from-amber-400 via-orange-500 to-yellow-400'
              : 'from-red-600 via-rose-500 to-orange-500';

          return (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md"
            >
              <div
                className={`animate-modal-pop-in relative w-full max-w-md overflow-hidden rounded-3xl border-2 shadow-2xl ${borderCls} ${
                  isDark ? 'bg-[#0F172A]/95 text-white' : 'bg-white/95 text-slate-900'
                }`}
              >
                {/* Top animated gradient accent bar */}
                <div className={`h-1.5 w-full bg-gradient-to-r ${topBarCls} animate-slip-progress-flow`} />

                {/* Falling flower petals & confetti when payment succeeds! */}
                {isSuccess && (
                  <div className="pointer-events-none absolute inset-0 overflow-hidden">
                    {petals.map((p, idx) => (
                      <span
                        key={idx}
                        className="animate-petal-fall absolute top-0 text-lg sm:text-xl select-none"
                        style={{
                          left: p.left,
                          animationDelay: p.delay,
                          animationDuration: p.duration,
                        }}
                      >
                        {p.emoji}
                      </span>
                    ))}
                  </div>
                )}

                {/* Ambient corner glow */}
                <div
                  className={`pointer-events-none absolute -top-20 -right-20 h-44 w-44 rounded-full blur-3xl ${
                    isSuccess ? 'bg-emerald-400/25' : isPending ? 'bg-amber-400/25' : 'bg-red-400/25'
                  }`}
                />
                <div
                  className={`pointer-events-none absolute -bottom-20 -left-20 h-44 w-44 rounded-full blur-3xl ${
                    isSuccess ? 'bg-pink-400/20' : isPending ? 'bg-orange-400/15' : 'bg-rose-400/15'
                  }`}
                />

                {/* Close button */}
                <button
                  type="button"
                  onClick={() => setPaymentResultModal(null)}
                  aria-label="Close"
                  className={`absolute top-4 right-4 z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition cursor-pointer ${
                    isDark
                      ? 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                  }`}
                >
                  ✕
                </button>

                <div className="relative z-10 p-6 sm:p-7 text-center">
                  {/* Hero visual */}
                  {isSuccess ? (
                    <div className="relative mx-auto mb-3 flex h-24 w-24 items-center justify-center">
                      <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-emerald-400/35 via-pink-400/25 to-amber-300/35 blur-xl animate-pulse" />
                      <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-emerald-50 to-pink-50 dark:from-emerald-950/60 dark:to-pink-950/40 border border-emerald-200/80 dark:border-emerald-500/30 shadow-lg">
                        <span className="animate-bouquet-float text-5xl leading-none select-none">💐</span>
                      </div>
                      <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white text-sm font-black shadow-lg ring-4 ring-white dark:ring-[#0F172A]">
                        ✓
                      </span>
                    </div>
                  ) : isPending ? (
                    <div className="relative mx-auto mb-4 flex h-18 w-18 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white text-3xl shadow-lg shadow-amber-500/30">
                      ⏳
                    </div>
                  ) : (
                    <div className="relative mx-auto mb-4 flex h-18 w-18 items-center justify-center rounded-2xl bg-gradient-to-br from-red-500 to-rose-600 text-white text-3xl shadow-lg shadow-red-500/30">
                      ❌
                    </div>
                  )}

                  {/* Status Pill */}
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black border mb-2.5 ${
                      isSuccess
                        ? isDark
                          ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : isPending
                          ? isDark
                            ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                            : 'bg-amber-50 border-amber-200 text-amber-700'
                          : isDark
                            ? 'bg-red-500/15 border-red-500/35 text-red-300'
                            : 'bg-red-50 border-red-200 text-red-600'
                    }`}
                  >
                    {isSuccess
                      ? lang === 'kh'
                        ? '✨ ជោគជ័យ • PAYMENT APPROVED'
                        : '✨ SUCCESS • PAYMENT APPROVED'
                      : isPending
                        ? lang === 'kh'
                          ? '⏳ រង់ចាំពិនិត្យ • PENDING'
                          : '⏳ SUBMITTED • PENDING REVIEW'
                        : lang === 'kh'
                          ? '⚠️ បរាជ័យ • PAYMENT FAILED'
                          : '⚠️ FAILED • PLEASE RETRY'}
                  </span>

                  {/* Headline */}
                  <h3 className={`text-lg sm:text-xl font-black tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    {isSuccess
                      ? lang === 'kh'
                        ? '🎉 អបអរសាទរ! ការទូទាត់ជោគជ័យ!'
                        : '🎉 Congratulations! Payment Successful!'
                      : isPending
                        ? lang === 'kh'
                          ? 'បានបញ្ជូន Slip រួចរាល់!'
                          : 'Slip Submitted Successfully!'
                        : lang === 'kh'
                          ? 'ការទូទាត់មិនទាន់ជោគជ័យទេ'
                          : 'Payment Verification Failed'}
                  </h3>

                  {/* Subtitle / Reason */}
                  <p className={`mt-2 text-xs sm:text-[13px] leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {paymentResultModal.message}
                  </p>

                  {/* Plan / Amount / Trx ID badge */}
                  {(paymentResultModal.planName || paymentResultModal.trxId) && (
                    <div
                      className={`mt-4 rounded-2xl border p-3.5 text-xs space-y-1.5 ${
                        isDark
                          ? 'bg-slate-800/60 border-slate-700/80 text-slate-200'
                          : 'bg-slate-50 border-slate-200/80 text-slate-700'
                      }`}
                    >
                      {paymentResultModal.planName && (
                        <div className="flex items-center justify-between gap-2">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                            {lang === 'kh' ? 'គម្រោង:' : 'Plan:'}
                          </span>
                          <span className="font-bold">
                            {paymentResultModal.planName}
                            {paymentResultModal.amount != null && (
                              <span className="ml-1.5 text-emerald-600 dark:text-emerald-400 font-black">
                                (${Number(paymentResultModal.amount).toFixed(2)})
                              </span>
                            )}
                          </span>
                        </div>
                      )}
                      {paymentResultModal.trxId && (
                        <div className="flex items-center justify-between gap-2">
                          <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>
                            {lang === 'kh' ? 'លេខកូដប្រតិបត្តិការ:' : 'Ref / Trx ID:'}
                          </span>
                          <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 border border-indigo-500/20">
                            {paymentResultModal.trxId}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="mt-5 flex flex-col gap-2.5">
                    {isSuccess ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setPaymentResultModal(null);
                            window.location.reload();
                          }}
                          className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:brightness-110 text-white font-black text-xs shadow-lg shadow-emerald-500/25 transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>🚀</span>
                          <span>{lang === 'kh' ? 'ចូលទៅ Boost Ads ឥឡូវនេះ' : 'Go to Boost Ads Now'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const client = mySubscription || (clients && clients.length > 0 ? clients[0] : null);
                            setSelectedInvoice({
                              invoiceNumber: paymentResultModal.trxId || `INV-${Date.now().toString().slice(-6)}`,
                              issueDate: new Date().toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                              clientName: client?.client_name || userEmail || 'អតិថិជន',
                              clientEmail: userEmail || client?.email || '',
                              amount: Number(paymentResultModal.amount || selectedPlan.amount),
                              planName: paymentResultModal.planName || selectedPlan.name,
                              paymentMethod: 'KHQR (Bakong / ABA)',
                              transactionRef: paymentResultModal.trxId || `REF-${Date.now().toString().slice(-6)}`,
                              status: 'PAID',
                              expiryDate: paymentResultModal.expiryDate
                                ? new Date(paymentResultModal.expiryDate).toLocaleDateString('km-KH')
                                : '+30 ថ្ងៃ',
                            });
                            setPaymentResultModal(null);
                            setIsInvoiceModalOpen(true);
                          }}
                          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:brightness-110 text-white font-bold text-xs shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <span>🧾</span>
                          <span>{lang === 'kh' ? 'ទាញយកវិក្កយបត្រ (Invoice)' : 'View & Download Invoice'}</span>
                        </button>
                      </>
                    ) : isPending ? (
                      <button
                        type="button"
                        onClick={() => setPaymentResultModal(null)}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-white font-black text-xs shadow-lg shadow-amber-500/25 transition cursor-pointer"
                      >
                        {lang === 'kh' ? 'យល់ព្រម & រង់ចាំការពិនិត្យ' : 'Got It & Wait for Approval'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPaymentResultModal(null)}
                        className="w-full py-3 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:brightness-110 text-white font-black text-xs shadow-lg shadow-red-500/25 transition cursor-pointer"
                      >
                        {lang === 'kh' ? 'យល់ព្រម & សាកល្បងម្ដងទៀត' : 'Close & Try Again'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })(),
        document.body
      )}
    </div>
  );
}
