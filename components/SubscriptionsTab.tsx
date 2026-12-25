"use client";

import React, { useState } from "react";

const PAGE_SIZE = 30;

interface SubscriptionsTabProps {
  ctx: Record<string, any>;
}

export default function SubscriptionsTab({ ctx }: SubscriptionsTabProps) {
  const [visibleClients, setVisibleClients] = useState(PAGE_SIZE);
  const {
    BankTransactionsPanel,
    alert,
    amountPaid,
    authFetch,
    clientEmail,
    clientName,
    clientPassword,
    clientPhone,
    clientRowRefs,
    clientSearchQuery,
    clientStatusFilter,
    clients,
    fetchClients,
    fullscreenSlipUrl,
    getClientFbPicture,
    handleAddClient,
    handleCopyClientText,
    handleDeleteClient,
    handleExportClientsToCSV,
    handleOpenEditClient,
    handleOpenSlipModal,
    handleQuickExtendClient,
    handleResetClientDevices,
    highlightedClientId,
    isAdmin,
    isSlipModalFullScreen,
    isSlipModalOpen,
    lang,
    linkedFbPage,
    loadingClients,
    packageName,
    pages,
    pendingSlipsCount,
    selectedClientSlip,
    setActiveTab,
    setAmountPaid,
    setClientEmail,
    setClientName,
    setClientPassword,
    setClientPhone,
    setClientSearchQuery,
    setClientStatusFilter,
    setClients,
    setCustomRevenueInput,
    setDurationDays,
    setFullscreenSlipUrl,
    setHighlightedClientId,
    setIsAdminInvoiceModalOpen,
    setIsRevenueHistoryOpen,
    setIsRevenueModalOpen,
    setIsSlipModalFullScreen,
    setIsSlipModalOpen,
    setLinkedFbPage,
    setPackageName,
    setSelectedAdminInvoice,
    setShowSubModal,
    showSubModal,
    showToast,
    theme,
  } = ctx;

  return (
              <div className={`p-4 sm:p-6 lg:p-8 rounded-3xl shadow-2xl border w-full max-w-7xl mx-auto my-6 animate-in fade-in duration-300 transition-all backdrop-blur-xl relative ${
                theme === 'dark' 
                  ? 'bg-[#0B0F17]/95 border-slate-800 text-slate-100 shadow-[0_20px_60px_rgba(0,0,0,0.6)]' 
                  : 'bg-white/95 border-slate-200 text-slate-900 shadow-[0_20px_50px_rgba(0,0,0,0.06)]'
              }`}>
                
                {/* 🌟 ផ្ទាំង Alert ពណ៌ទឹកក្រូចអណ្តែតនៅខាងស្តាំលើ (Floating Top-Right) */}
                {isAdmin && pendingSlipsCount > 0 && (
                  <div className="fixed top-20 right-6 z-[999999] animate-in slide-in-from-top-5 fade-in duration-300">
                    <div 
                      onClick={() => {
                        setActiveTab("SUBSCRIPTIONS");
                        setClientStatusFilter('pending_slip');
                        const firstPending = clients.find((c: any) => c.slip_status === 'pending');
                        if (firstPending) {
                          setHighlightedClientId(firstPending.id);
                          setTimeout(() => {
                            const el = clientRowRefs.current[firstPending.id];
                            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          }, 200);
                        }
                      }}
                      className="flex items-center gap-3 px-5 py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-600 hover:from-amber-600 hover:to-rose-700 text-white font-bold rounded-2xl shadow-[0_10px_35px_rgba(249,115,22,0.45)] border border-orange-300/40 backdrop-blur-md cursor-pointer transition-transform hover:scale-105 active:scale-95"
                      title="ចុចដើម្បីពិនិត្យ Slip ថ្មីដែលរង់ចាំការ Approve"
                    >
                      <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-lg shrink-0 shadow-inner">
                        🔔
                      </div>
                      <div className="flex flex-col text-left">
                        <span className="text-[13.5px] font-black tracking-wide">មាន Slip ថ្មីរង់ចាំ Approve!</span>
                        <span className="text-[11px] opacity-95 font-medium">ចំនួន {pendingSlipsCount} ភ័ស្តុតាងទូទាត់ប្រាក់</span>
                      </div>
                      <span className="w-7 h-7 bg-white text-orange-600 rounded-full font-black text-xs flex items-center justify-center shadow-md ml-2 animate-bounce">
                        {pendingSlipsCount}
                      </span>
                    </div>
                  </div>
                )}

                {/* 🏦 តារាងមើលលុយចូលកុង (Bank Transactions: Unmatched vs Matched) */}
                {isAdmin && <BankTransactionsPanel theme={theme} lang={lang} />}

                {/* Header Section (Glassmorphism & Action Buttons) */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-0.5 shadow-lg flex items-center justify-center text-2xl shrink-0 text-white shadow-indigo-500/25">
                      👥
                    </div>
                    <div>
                      <h1 className={`text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                        {lang === 'kh' ? 'មជ្ឈមណ្ឌលគ្រប់គ្រងអតិថិជន (Client CRM Hub)' : 'Client CRM Hub'}
                      </h1>
                      <p className={`text-xs sm:text-sm mt-0.5 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                        {lang === 'kh'
                          ? 'គ្រប់គ្រងគណនី, តាមដានសុពលភាព, ពិនិត្យ Slip បង់ប្រាក់ និងភ្ជាប់ Facebook Page ស្វ័យប្រវត្តិ'
                          : 'Manage accounts, track subscriptions, verify payment slips & auto-link Facebook Pages'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
                    {/* 🔄 Refresh Button */}
                    <button 
                      type="button"
                      onClick={() => {
                        fetchClients();
                        showToast("🔄 កំពុងទាញយកទិន្នន័យអតិថិជនថ្មី...", "info");
                      }} 
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                        theme === 'dark' ? 'bg-[#161B22] border-slate-700 text-slate-300 hover:bg-slate-800' : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                      }`}
                      title="Refresh Client Data"
                    >
                      <span className={loadingClients ? 'animate-spin' : ''}>🔄</span>
                      <span className="hidden sm:inline">Refresh</span>
                    </button>

                    {/* 📊 Export to CSV / Excel Button */}
                    <button 
                      type="button"
                      onClick={handleExportClientsToCSV}
                      className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs transition-all shadow-md cursor-pointer flex items-center gap-1.5"
                      title="ទាញយកទិន្នន័យអតិថិជនជា File Excel / CSV"
                    >
                      <span>📥</span> <span>Export Excel</span>
                    </button>

                    {/* ➕ Create Client Button */}
                    <button 
                      type="button"
                      onClick={() => setShowSubModal(true)} 
                      className="btn-futuristic px-4 py-2.5 text-white font-bold rounded-xl text-xs transition-all shadow-lg cursor-pointer flex items-center gap-1.5"
                    >
                      <span className="text-sm font-black">+</span> <span>{lang === 'kh' ? 'បង្កើតគណនីថ្មី' : 'Create Account'}</span>
                    </button>
                  </div>
                </div>

                {/* 🌟 Futuristic Bento Metric KPI Cards ទាំង ៥ */}
                {(() => {
                  const totalClients = clients.length;
                  const activeClients = clients.filter((c: any) => new Date(c.expiry_date) >= new Date()).length;
                  const activePct = totalClients > 0 ? Math.round((activeClients / totalClients) * 100) : 0;
                  const expiringSoon = clients.filter((c: any) => {
                    const today = new Date();
                    const expiry = new Date(c.expiry_date);
                    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                    return diffDays >= 0 && diffDays <= 7;
                  }).length;
                  const expiredClients = clients.filter((c: any) => new Date(c.expiry_date) < new Date()).length;
                  const now = new Date();
                  let totalRevenue = 0;
                  let todayRevenue = 0;
                  let monthRevenue = 0;

                  clients.forEach((c: any) => {
                    const history = Array.isArray(c.payment_history) ? c.payment_history : [];
                    if (history.length > 0) {
                      history.forEach((h: any) => {
                        if (h?.status === 'approved') {
                          const amt = Number(h.amount) || 0;
                          totalRevenue += amt;
                          const d = new Date(h.verified_at || h.date || '');
                          if (!isNaN(d.getTime())) {
                            if (d.toDateString() === now.toDateString()) todayRevenue += amt;
                            if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) monthRevenue += amt;
                          }
                        }
                      });
                    } else if (c.slip_status === 'approved') {
                      const amt = Number(c.amount) || 0;
                      totalRevenue += amt;
                      const d = new Date(c.start_date || c.created_at || '');
                      if (!isNaN(d.getTime())) {
                        if (d.toDateString() === now.toDateString()) todayRevenue += amt;
                        if (d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) monthRevenue += amt;
                      }
                    }
                  });
                  const displayRevenue = Number(localStorage.getItem("admin_custom_revenue") || totalRevenue);
                  const pendingSlips = clients.filter((c: any) => c.slip_status === 'pending').length || 0;

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4 mb-7">
                      
                      {/* 1. សរុបអតិថិជន (TOTAL CLIENTS) */}
                      <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                            {lang === 'kh' ? 'សរុបអតិថិជន' : 'Total Clients'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center text-sm font-bold">👥</span>
                        </div>
                        <div>
                          <div className={`text-2xl sm:text-3xl font-black ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{totalClients}</div>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {lang === 'kh' ? 'គណនីក្នុងប្រព័ន្ធទាំងមូល' : 'All registered accounts'}
                          </span>
                        </div>
                      </div>

                      {/* 2. អតិថិជនសកម្ម (ACTIVE SUBSCRIPTIONS) */}
                      <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-500">
                            {lang === 'kh' ? 'កំពុងដំណើរការ' : 'Active'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center text-sm font-bold">✓</span>
                        </div>
                        <div>
                          <div className="text-2xl sm:text-3xl font-black text-emerald-500">{activeClients}</div>
                          <div className="flex items-center gap-1.5 mt-1">
                            <div className="flex-1 bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                              <div className="bg-emerald-500 h-full rounded-full transition-all duration-500" style={{ width: `${activePct}%` }}></div>
                            </div>
                            <span className="text-[10.5px] font-bold text-emerald-500">{activePct}%</span>
                          </div>
                        </div>
                      </div>

                      {/* 3. ជិតផុតកំណត់ & ផុតកំណត់ (EXPIRING / EXPIRED) */}
                      <div className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-amber-500">
                            {lang === 'kh' ? 'ជិត & ផុតកំណត់' : 'Expiring & Expired'}
                          </span>
                          <span className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center text-sm font-bold">⏳</span>
                        </div>
                        <div>
                          <div className="flex items-baseline gap-2">
                            <span className="text-2xl sm:text-3xl font-black text-amber-500">{expiringSoon}</span>
                            <span className="text-xs text-rose-500 font-bold">/ {expiredClients} {lang === 'kh' ? 'ផុត' : 'expired'}</span>
                          </div>
                          <span className="text-[11px] text-slate-400 font-medium">
                            {lang === 'kh' ? 'សល់ ≤ ៧ ថ្ងៃ / ផុតកំណត់' : '≤ 7 days left / Expired'}
                          </span>
                        </div>
                      </div>

                      {/* 4. ប្រាក់ចំណូលសរុប (TOTAL REVENUE) — ចុចដើម្បីមើលប្រវត្តិ Full Option */}
                      <div
                        onClick={() => setIsRevenueHistoryOpen(true)}
                        className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] hover:border-amber-500/60 cursor-pointer relative group ${theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200'}`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
                            {lang === 'kh' ? 'ចំណូលសរុប' : 'Total Revenue'}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsRevenueHistoryOpen(true);
                              }}
                              className="text-[10px] bg-amber-500 hover:bg-amber-600 text-white px-2 py-0.5 rounded-full font-bold transition shadow-xs cursor-pointer flex items-center gap-0.5"
                              title={lang === 'kh' ? 'មើលប្រវត្តិចំណូលលម្អិត (Full Option)' : 'View Revenue History'}
                            >
                              <span>📊</span> {lang === 'kh' ? 'ប្រវត្តិ' : 'History'}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                const currentVal = localStorage.getItem("admin_custom_revenue") || totalRevenue.toString();
                                setCustomRevenueInput(currentVal);
                                setIsRevenueModalOpen(true);
                              }}
                              className="text-[10px] bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white px-2 py-0.5 rounded-full font-bold transition shadow-xs cursor-pointer flex items-center gap-1"
                              title={lang === 'kh' ? 'កែប្រែប្រាក់ចំណូលសរុប' : 'Edit Total Revenue'}
                            >
                              <span>✏️</span> {lang === 'kh' ? 'កែ' : 'Edit'}
                            </button>
                          </div>
                        </div>
                        <div>
                          <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono">
                            ${displayRevenue.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-slate-400 font-medium mt-0.5 flex items-center gap-1.5 flex-wrap">
                            <span>{lang === 'kh' ? 'ថ្ងៃនេះ:' : 'Today:'} <strong className="text-emerald-400">${todayRevenue.toFixed(2)}</strong></span>
                            <span>•</span>
                            <span>{lang === 'kh' ? 'ខែនេះ:' : 'This Month:'} <strong className="text-amber-300">${monthRevenue.toFixed(2)}</strong></span>
                          </div>
                        </div>
                      </div>

                      {/* 5. រង់ចាំពិនិត្យ SLIP (PENDING SLIPS) */}
                      <div 
                        onClick={() => pendingSlips > 0 && setClientStatusFilter('pending_slip')}
                        className={`p-4 sm:p-5 rounded-2xl border shadow-sm flex flex-col justify-between transition-all hover:translate-y-[-2px] cursor-pointer ${
                          pendingSlips > 0 
                            ? 'bg-gradient-to-br from-rose-500/15 via-orange-500/10 to-amber-500/15 border-rose-500/40 animate-pulse' 
                            : (theme === 'dark' ? 'bg-[#0E1420]/80 border-slate-800' : 'bg-slate-50 border-slate-200')
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-[11px] font-black uppercase tracking-wider ${pendingSlips > 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                            {lang === 'kh' ? 'រង់ចាំពិនិត្យ SLIP' : 'Pending Slips'}
                          </span>
                          <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold ${pendingSlips > 0 ? 'bg-rose-500 text-white shadow-md' : 'bg-slate-200 dark:bg-slate-800 text-slate-400'}`}>
                            🧾
                          </span>
                        </div>
                        <div>
                          <div className={`text-2xl sm:text-3xl font-black ${pendingSlips > 0 ? 'text-rose-500' : (theme === 'dark' ? 'text-slate-500' : 'text-slate-400')}`}>
                            {pendingSlips}
                          </div>
                          <span className={`text-[11px] font-medium ${pendingSlips > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
                            {pendingSlips > 0 ? (lang === 'kh' ? 'ចុចទីនេះដើម្បីពិនិត្យ ↗' : 'Click to review ↗') : (lang === 'kh' ? 'គ្មាន Slip រង់ចាំ ✓' : 'No pending slips ✓')}
                          </span>
                        </div>
                      </div>

                    </div>
                  );
                })()}

                {/* 🌟 ផ្ទាំង Search & Filters ស្វែងរកអតិថិជនកម្រិតខ្ពស់ */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
                  {/* ប្រអប់ Search */}
                  <div className="relative flex-1 max-w-lg">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-sm">🔍</span>
                    <input
                      type="text"
                      value={clientSearchQuery}
                      onChange={(e) => setClientSearchQuery(e.target.value)}
                      placeholder={lang === 'kh' ? 'ស្វែងរកតាមឈ្មោះ, អ៊ីមែល, លេខទូរស័ព្ទ, ឬ Facebook Page...' : 'Search by name, email, phone, or Facebook Page...'}
                      className={`w-full pl-10 pr-9 py-2.5 rounded-2xl border text-xs sm:text-sm outline-none transition-all ${
                        theme === 'dark' 
                          ? 'bg-[#0E1420] border-slate-700 text-white placeholder-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20' 
                          : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'
                      }`}
                    />
                    {clientSearchQuery && (
                      <button
                        onClick={() => setClientSearchQuery("")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center cursor-pointer"
                        title="សម្អាត"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Filter Badges with Live Counts */}
                  <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1 md:pb-0 flex-nowrap text-xs">
                    {[
                      { key: 'all', label: lang === 'kh' ? 'ទាំងអស់' : 'All', count: clients.length },
                      { key: 'active', label: lang === 'kh' ? '🟢 កំពុងដំណើរការ' : '🟢 Active', count: clients.filter((c: any) => new Date(c.expiry_date) >= new Date()).length },
                      { key: 'expiring', label: lang === 'kh' ? '⏳ ជិតផុត (≤ ៧ថ្ងៃ)' : '⏳ Expiring (≤ 7d)', count: clients.filter((c: any) => {
                        const today = new Date();
                        const expiry = new Date(c.expiry_date);
                        const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / 86400000);
                        return diffDays >= 0 && diffDays <= 7;
                      }).length },
                      { key: 'expired', label: lang === 'kh' ? '🔴 ផុតកំណត់' : '🔴 Expired', count: clients.filter((c: any) => new Date(c.expiry_date) < new Date()).length },
                      { key: 'pending_slip', label: lang === 'kh' ? '🔔 រង់ចាំ Slip' : '🔔 Pending Slip', count: clients.filter((c: any) => c.slip_status === 'pending').length }
                    ].map((f) => (
                      <button
                        key={f.key}
                        onClick={() => setClientStatusFilter(f.key as any)}
                        className={`px-3 py-2 rounded-xl font-bold transition-all text-xs whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                          clientStatusFilter === f.key
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 scale-[1.02]'
                            : (theme === 'dark' ? 'bg-[#0E1420] text-slate-400 hover:text-white border border-slate-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')
                        }`}
                      >
                        <span>{f.label}</span>
                        <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                          clientStatusFilter === f.key ? 'bg-white/20 text-white' : 'bg-black/10 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                        }`}>
                          {f.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 🌟 Filter Results Info */}
                {(() => {
                  const displayedClients = clients.filter((c: any) => {
                    if (clientSearchQuery.trim()) {
                      const q = clientSearchQuery.toLowerCase();
                      const nameMatch = (c.client_name || '').toLowerCase().includes(q);
                      const emailMatch = (c.email || '').toLowerCase().includes(q);
                      const phoneMatch = (c.phone || '').toLowerCase().includes(q);
                      const pageMatch = (c.linked_fb_page || '').toLowerCase().includes(q);
                      if (!nameMatch && !emailMatch && !phoneMatch && !pageMatch) return false;
                    }
                    const isExpired = new Date(c.expiry_date) < new Date();
                    const today = new Date();
                    const expiry = new Date(c.expiry_date);
                    const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                    const isExpiringSoon = diffDays >= 0 && diffDays <= 7;

                    if (clientStatusFilter === 'active') return !isExpired;
                    if (clientStatusFilter === 'expiring') return isExpiringSoon;
                    if (clientStatusFilter === 'expired') return isExpired;
                    if (clientStatusFilter === 'pending_slip') return c.slip_status === 'pending';
                    return true;
                  });

                  if (loadingClients) {
                    return (
                      <div className="py-20 text-center flex flex-col items-center justify-center gap-3">
                        <div className="w-10 h-10 border-3 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-xs text-slate-400 font-bold">កំពុងទាញយកទិន្នន័យអតិថិជនពី Database...</p>
                      </div>
                    );
                  }

                  if (displayedClients.length === 0) {
                    return (
                      <div className={`p-12 text-center rounded-3xl border ${theme === 'dark' ? 'bg-[#0E1420]/60 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                        <span className="text-4xl block mb-2">🔍</span>
                        <h4 className="font-bold text-sm text-slate-700 dark:text-slate-300">មិនមានទិន្នន័យអតិថិជនត្រូវនឹងការស្វែងរកនេះទេ</h4>
                        <p className="text-xs text-slate-400 mt-1">សូមសាកល្បងសម្អាត Search ឬជ្រើសរើស Filter "ទាំងអស់"</p>
                      </div>
                    );
                  }

                  return (
                    <>
                      {/* ========================================================= */}
                      {/* 🖥️ Desktop Bento Table View (Hidden on Mobile) */}
                      {/* ========================================================= */}
                      <div className="hidden lg:block rounded-2xl shadow-sm border overflow-hidden border-slate-200 dark:border-slate-800">
                        <div className="overflow-x-auto custom-scrollbar">
                          <table className="w-full text-left border-collapse min-w-[1050px]">
                            <thead>
                              <tr className={`text-[11px] uppercase tracking-wider border-b ${
                                theme === 'dark' ? 'bg-[#161B22] text-slate-400 border-slate-800' : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'ព័ត៌មានអតិថិជន' : 'Client Info'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'គណនី Login & សុវត្ថិភាព' : 'Login & Security'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'Facebook Page ភ្ជាប់' : 'Linked FB Page'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'កញ្ចប់សេវា & តម្លៃ' : 'Plan & Price'}</th>
                                <th className="py-3.5 px-4 font-black">{lang === 'kh' ? 'សុពលភាព & ថ្ងៃផុតកំណត់' : 'Validity & Expiry'}</th>
                                <th className="py-3.5 px-4 font-black text-center">{lang === 'kh' ? 'សកម្មភាពគ្រប់គ្រង' : 'Actions'}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                              {displayedClients.slice(0, visibleClients).map((item: any) => {
                                const isExpired = new Date(item.expiry_date) < new Date();
                                const isPendingSlip = item.slip_status === 'pending';
                                const isHighlighted = highlightedClientId === item.id;

                                const today = new Date();
                                const expiry = new Date(item.expiry_date);
                                const diffTime = expiry.getTime() - today.getTime();
                                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                                const isNearExpiry = diffDays >= 0 && diffDays <= 7;

                                const initials = (item.client_name || 'U').slice(0, 2).toUpperCase();

                                return (
                                  <tr 
                                    key={item.id} 
                                    ref={(el) => { clientRowRefs.current[item.id] = el; }}
                                    className={`transition-colors ${isHighlighted ? 'bg-amber-500/20 ring-2 ring-amber-500' : ''} ${
                                      isNearExpiry 
                                        ? (theme === 'dark' ? 'bg-orange-950/30 border-l-4 border-orange-500' : 'bg-orange-50/70 border-l-4 border-orange-500') 
                                        : isPendingSlip 
                                        ? 'bg-rose-500/10 border-l-4 border-rose-500' 
                                        : (theme === 'dark' ? 'hover:bg-[#161B22]/60' : 'hover:bg-slate-50')
                                    }`}
                                  >
                                    {/* 1. ព័ត៌មានអតិថិជន & Avatar ពី Facebook */}
                                    <td className="py-4 px-4">
                                      <div className="flex items-center gap-3">
                                        {(() => {
                                          const fbPic = getClientFbPicture(item);
                                          return fbPic ? (
                                            <div className="relative w-10 h-10 shrink-0">
                                              <img 
                                                loading="lazy" decoding="async" 
                                                src={fbPic} 
                                                alt={item.client_name} 
                                                className="w-10 h-10 rounded-2xl object-cover border-2 border-blue-500/30 shadow-md hover:scale-105 transition-transform" 
                                                onError={(e) => {
                                                  (e.target as HTMLElement).style.display = 'none';
                                                  const fallback = document.getElementById(`avatar-fallback-${item.id}`);
                                                  if (fallback) fallback.style.display = 'flex';
                                                }}
                                              />
                                              <div 
                                                id={`avatar-fallback-${item.id}`} 
                                                style={{ display: 'none' }} 
                                                className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs items-center justify-center shrink-0 shadow-sm uppercase"
                                              >
                                                {initials}
                                              </div>
                                              {/* Facebook Mini Badge */}
                                              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#1877F2] text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-[#0B0F17] shadow-xs" title="ភ្ជាប់ជាមួយ Facebook">
                                                f
                                              </span>
                                            </div>
                                          ) : (
                                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 shadow-sm uppercase">
                                              {initials}
                                            </div>
                                          );
                                        })()}
                                        <div className="min-w-0">
                                          <div className={`font-bold text-[14px] truncate ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                                            {item.client_name}
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() => handleCopyClientText(item.phone, 'លេខទូរស័ព្ទ')}
                                            className="text-[11.5px] text-slate-400 hover:text-blue-500 flex items-center gap-1 mt-0.5 transition cursor-pointer"
                                            title="ចុចដើម្បីចម្លងលេខទូរស័ព្ទ"
                                          >
                                            <span>📞</span> <span>{item.phone || 'គ្មានលេខទូរស័ព្ទ'}</span>
                                            {item.phone && <span className="opacity-0 hover:opacity-100 text-[10px]">📋</span>}
                                          </button>
                                        </div>
                                      </div>
                                    </td>
                                    
                                    {/* 2. គណនី Login & Reset Password */}
                                    <td className="py-4 px-4">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-slate-400 text-xs">✉️</span>
                                        <span className={`text-[12px] font-mono font-medium truncate max-w-[200px] ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                                          {item.email}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyClientText(item.email, 'អ៊ីមែល')}
                                          className="text-slate-400 hover:text-blue-500 text-xs cursor-pointer p-0.5"
                                          title="ចម្លងអ៊ីមែល"
                                        >
                                          📋
                                        </button>
                                      </div>
                                      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            if (!confirm(`តើបងចង់ផ្ញើលិង្កកំណត់លេខសម្ងាត់ថ្មីទៅកាន់អ៊ីមែល ${item.email} មែនទេ?`)) return;
                                            try {
                                              const res = await fetch('/api/auth/forgot-password', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ email: item.email }),
                                              });
                                              const data = await res.json();
                                              if (!res.ok || !data.success) throw new Error(data.error || 'មិនអាចផ្ញើលិង្កបានទេ');
                                              showToast(`✅ បានផ្ញើលិង្កប្ដូរលេខសម្ងាត់ (សុពលភាព ១៥ នាទី) ទៅកាន់ ${item.email} រួចរាល់!`, "success");
                                            } catch (err: any) {
                                              alert("❌ បរាជ័យ: " + err.message);
                                            }
                                          }}
                                          className="text-[10.5px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 px-2 py-0.5 rounded-lg hover:bg-blue-100 transition cursor-pointer flex items-center gap-1 w-fit"
                                          title="ផ្ញើអ៊ីមែលឱ្យអតិថិជនប្ដូរលេខសម្ងាត់ដោយខ្លួនឯង"
                                        >
                                          <span>🔑</span> <span>Reset Password</span>
                                        </button>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => handleResetClientDevices(item)}
                                            title={`Reset ឧបករណ៍ (${Array.isArray(item.active_devices) && item.active_devices.length > 0 ? item.active_devices.join(', ') : 'មិនទាន់មាន'})`}
                                            className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 px-2 py-0.5 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/50 transition cursor-pointer flex items-center gap-1 w-fit whitespace-nowrap"
                                          >
                                            <span>🔓</span>
                                            <span>Reset Device</span>
                                            {Array.isArray(item.active_devices) && item.active_devices.length > 0 && (
                                              <span className="ml-0.5 opacity-90">
                                                ({item.active_devices.map((t: string) => (t === 'phone' ? '📱' : '💻')).join('')})
                                              </span>
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    </td>

                                    {/* 3. Linked Facebook Page & Logo ពី Facebook */}
                                    <td className="py-4 px-4">
                                      {(item.page_name || item.linked_fb_page || item.has_fb_connected) ? (
                                        <div className="flex items-center gap-2.5">
                                          {(() => {
                                            const pageLogo = getClientFbPicture(item);
                                            return pageLogo ? (
                                              <img 
                                                loading="lazy" decoding="async" 
                                                src={pageLogo} 
                                                alt="Page Logo" 
                                                className="w-7 h-7 rounded-full object-cover shrink-0 border border-blue-400/40 shadow-xs" 
                                                onError={(e) => {
                                                  (e.target as HTMLElement).style.display = 'none';
                                                  const fallback = document.getElementById(`pagelogo-fallback-${item.id}`);
                                                  if (fallback) fallback.style.display = 'inline-flex';
                                                }}
                                              />
                                            ) : (
                                              <span className="w-6 h-6 rounded-full bg-[#1877F2] text-white flex items-center justify-center text-[10px] font-bold shrink-0 shadow-xs">
                                                f
                                              </span>
                                            );
                                          })()}
                                          <span 
                                            id={`pagelogo-fallback-${item.id}`} 
                                            style={{ display: 'none' }} 
                                            className="w-6 h-6 rounded-full bg-[#1877F2] text-white items-center justify-center text-[10px] font-bold shrink-0 shadow-xs"
                                          >
                                            f
                                          </span>
                                          <div className="flex flex-col min-w-0">
                                            <span className="text-[12.5px] font-bold truncate max-w-[170px] text-blue-600 dark:text-blue-400">
                                              {item.page_name || item.linked_fb_page || 'Connected'}
                                            </span>
                                            {item.ad_account_id && (
                                              <span className="text-[10px] text-slate-400 font-mono">
                                                ID: {item.ad_account_id}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        <span className="text-[11px] text-slate-400 italic">មិនទាន់ភ្ជាប់</span>
                                      )}
                                    </td>

                                    {/* 4. Package & Price */}
                                    <td className="py-4 px-4">
                                      <div className="font-bold text-[12.5px] text-slate-800 dark:text-slate-200">
                                        {item.package_name || 'Starter'}
                                      </div>
                                      <div className="text-emerald-500 font-mono font-black text-xs mt-0.5">
                                        ${Number(item.amount || 0).toFixed(2)}
                                      </div>
                                      <div className="text-[10.5px] text-slate-400 mt-1">
                                        🤖 AI ខែនេះ: <strong className={Number(item.ai_usage_count || 0) >= 100 ? 'text-rose-500' : 'text-indigo-400'}>{item.ai_usage_count || 0} ដង</strong>
                                      </div>
                                    </td>

                                    {/* 5. Dates & Status */}
                                    <td className="py-4 px-4">
                                      <div className="text-[11px] text-slate-400">
                                        ផុតកំណត់៖ <strong className={isExpired ? 'text-rose-500' : (theme === 'dark' ? 'text-slate-200' : 'text-slate-700')}>{new Date(item.expiry_date).toLocaleDateString('km-KH')}</strong>
                                      </div>

                                      {/* Remaining Days Pill */}
                                      <div className="mt-1">
                                        {diffDays < 0 ? (
                                          <span className="text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                                            ផុតកំណត់ {Math.abs(diffDays)} ថ្ងៃមុន
                                          </span>
                                        ) : diffDays === 0 ? (
                                          <span className="text-[10px] font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 animate-pulse">
                                            ផុតកំណត់ថ្ងៃនេះ!
                                          </span>
                                        ) : isNearExpiry ? (
                                          <span className="text-[10px] font-bold text-orange-600 dark:text-orange-400 bg-orange-500/10 px-2 py-0.5 rounded-full border border-orange-500/20">
                                            ⏳ សល់ {diffDays} ថ្ងៃទៀត
                                          </span>
                                        ) : (
                                          <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                                            ✓ សល់ {diffDays} ថ្ងៃទៀត
                                          </span>
                                        )}
                                      </div>

                                      {/* Status Chip */}
                                      <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                                        {item.slip_status === 'pending' && (
                                          <span className="px-2 py-0.5 bg-rose-500/15 text-rose-600 dark:text-rose-400 rounded-full text-[10px] font-black border border-rose-500/30 animate-bounce">
                                            🔔 រង់ចាំ Slip
                                          </span>
                                        )}
                                        {item.slip_status === 'approved' && (
                                          <span className="px-2 py-0.5 bg-blue-500/10 text-blue-500 rounded-full text-[10px] font-bold border border-blue-500/20">
                                            Paid ✓
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* 6. Actions */}
                                    <td className="py-4 px-4 text-center align-middle">
                                      <div className="flex items-center justify-center gap-1.5 flex-nowrap">
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => handleQuickExtendClient(item, 30)}
                                            title="បន្តសុពលភាព +៣០ ថ្ងៃភ្លាមៗ"
                                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1"
                                          >
                                            <span>⚡</span> <span>+30 ថ្ងៃ</span>
                                          </button>
                                        )}
                                        {item.slip_url && (
                                          <button 
                                            type="button" 
                                            onClick={() => handleOpenSlipModal(item)} 
                                            className={`px-2.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1 ${
                                              item.slip_status === 'pending' 
                                                ? 'bg-gradient-to-r from-amber-500 to-rose-600 text-white animate-pulse' 
                                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                            }`}
                                            title="ពិនិត្យមើលរូប Slip បង់ប្រាក់"
                                          >
                                            <span>🧾</span> <span>Slip</span>
                                          </button>
                                        )}
                                        {item.slip_status === 'approved' && (
                                          <button 
                                            type="button" 
                                            onClick={() => {
                                              setSelectedAdminInvoice({
                                                invoiceNumber: `INV-${new Date(item.created_at || Date.now()).getTime().toString().slice(-6)}`,
                                                issueDate: new Date(item.created_at || Date.now()).toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                                                clientName: item.client_name || 'អតិថិជន',
                                                clientEmail: item.email,
                                                amount: Number(item.amount || 5.00),
                                                planName: item.package_name || '1Click Boost Ads Subscription',
                                                paymentMethod: item.payment_history?.[0]?.method === 'KHQR_BAKONG' ? 'KHQR (Bakong / ABA)' : 'KHQR / Bank Transfer',
                                                transactionRef: item.payment_history?.[0]?.reference || `REF-${item.id.slice(0, 8).toUpperCase()}`,
                                                status: 'PAID',
                                                expiryDate: new Date(item.expiry_date).toLocaleDateString('km-KH'),
                                                fbPageName: item.linked_fb_page || undefined
                                              });
                                              setIsAdminInvoiceModalOpen(true);
                                            }} 
                                            className="px-2.5 py-1.5 rounded-xl text-xs font-bold transition shadow-sm cursor-pointer flex items-center gap-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700"
                                            title="មើល / បោះពុម្ពវិក្កយបត្រផ្លូវការ"
                                          >
                                            <span>📄</span> <span>Invoice</span>
                                          </button>
                                        )}
                                        <button 
                                          type="button" 
                                          onClick={() => handleOpenEditClient(item)} 
                                          className="p-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-500 hover:text-blue-500 hover:bg-blue-500/10"
                                          title="កែប្រែព័ត៌មានអតិថិជន"
                                        >
                                          ✏️
                                        </button>
                                        <button 
                                          type="button" 
                                          onClick={() => handleDeleteClient(item.id)} 
                                          className="p-1.5 rounded-xl text-xs font-bold transition cursor-pointer text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                                          title="លុបគណនី"
                                        >
                                          🗑️
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                              {displayedClients.length > visibleClients && (
                                <tr>
                                  <td colSpan={6} className="py-4 px-4 text-center">
                                    <button
                                      type="button"
                                      onClick={() => setVisibleClients((prev) => prev + PAGE_SIZE)}
                                      className={`px-5 py-2.5 rounded-xl text-xs font-bold border transition cursor-pointer shadow-xs ${
                                        theme === 'dark'
                                          ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                                          : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                                      }`}
                                    >
                                      {lang === 'kh'
                                        ? `ផ្ទុកបន្ថែម +${Math.min(PAGE_SIZE, displayedClients.length - visibleClients)} (កំពុងបង្ហាញ ${visibleClients} / ${displayedClients.length})`
                                        : `Load more +${Math.min(PAGE_SIZE, displayedClients.length - visibleClients)} (showing ${visibleClients} / ${displayedClients.length})`}
                                    </button>
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* ========================================================= */}
                      {/* 📱 Mobile Client Cards Feed (Ultra Modern Touch View) */}
                      {/* ========================================================= */}
                      <div className="block lg:hidden space-y-3.5">
                        {displayedClients.slice(0, visibleClients).map((item: any) => {
                          const isExpired = new Date(item.expiry_date) < new Date();
                          const isPendingSlip = item.slip_status === 'pending';
                          const today = new Date();
                          const expiry = new Date(item.expiry_date);
                          const diffDays = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                          const isNearExpiry = diffDays >= 0 && diffDays <= 7;
                          const initials = (item.client_name || 'U').slice(0, 2).toUpperCase();

                          return (
                            <div 
                              key={item.id}
                              className={`p-4 rounded-2xl border shadow-sm transition-all ${
                                isPendingSlip 
                                  ? 'bg-rose-500/5 border-rose-500/40 ring-1 ring-rose-500/30' 
                                  : isNearExpiry 
                                  ? 'bg-orange-500/5 border-orange-500/40' 
                                  : (theme === 'dark' ? 'bg-[#0E1420] border-slate-800' : 'bg-white border-slate-200')
                              }`}
                            >
                              {/* Card Top: Avatar, Name & Status */}
                              <div className="flex items-start justify-between gap-3 mb-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {(() => {
                                    const fbPic = getClientFbPicture(item);
                                    return fbPic ? (
                                      <div className="relative w-10 h-10 shrink-0">
                                        <img 
                                          loading="lazy" decoding="async" 
                                          src={fbPic} 
                                          alt={item.client_name} 
                                          className="w-10 h-10 rounded-2xl object-cover border-2 border-blue-500/30 shadow-xs" 
                                          onError={(e) => {
                                            (e.target as HTMLElement).style.display = 'none';
                                            const fallback = document.getElementById(`m-avatar-fallback-${item.id}`);
                                            if (fallback) fallback.style.display = 'flex';
                                          }}
                                        />
                                        <div 
                                          id={`m-avatar-fallback-${item.id}`} 
                                          style={{ display: 'none' }} 
                                          className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs items-center justify-center shrink-0 uppercase shadow-xs"
                                        >
                                          {initials}
                                        </div>
                                        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#1877F2] text-white text-[9px] font-black flex items-center justify-center border border-white dark:border-[#0E1420]">
                                          f
                                        </span>
                                      </div>
                                    ) : (
                                      <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white font-black text-xs flex items-center justify-center shrink-0 uppercase shadow-xs">
                                        {initials}
                                      </div>
                                    );
                                  })()}
                                  <div className="min-w-0">
                                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                      {item.client_name}
                                    </h3>
                                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                                      <span>✉️</span>
                                      <span className="truncate max-w-[180px] font-mono text-[11px]">{item.email}</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="shrink-0 flex flex-col items-end gap-1">
                                  {item.slip_status === 'pending' ? (
                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white animate-pulse shadow-xs">
                                      🔔 Slip ថ្មី
                                    </span>
                                  ) : isExpired ? (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/10 text-rose-500 border border-rose-500/20">
                                      ផុតកំណត់
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                                      សកម្ម ✓
                                    </span>
                                  )}
                                  <span className="text-[11px] font-mono font-bold text-emerald-500">
                                    ${Number(item.amount || 0).toFixed(2)}
                                  </span>
                                </div>
                              </div>

                              {/* Card Info Grid */}
                              <div className="grid grid-cols-2 gap-2 text-xs mb-3">
                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase block">ទូរស័ព្ទ</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyClientText(item.phone, 'លេខទូរស័ព្ទ')}
                                    className="font-bold text-slate-700 dark:text-slate-300 text-[11px] truncate block text-left"
                                  >
                                    {item.phone || '-'}
                                  </button>
                                </div>

                                <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800">
                                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Facebook Page</span>
                                  <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                    {(() => {
                                      const pageLogo = getClientFbPicture(item);
                                      return pageLogo ? (
                                        <img loading="lazy" decoding="async" src={pageLogo} alt="Logo" className="w-4 h-4 rounded-full object-cover shrink-0 border border-blue-400/40" />
                                      ) : (
                                        <span className="w-4 h-4 rounded-full bg-[#1877F2] text-white text-[8px] font-bold flex items-center justify-center shrink-0">f</span>
                                      );
                                    })()}
                                    <span className="font-bold text-blue-600 dark:text-blue-400 text-[11px] truncate block">
                                      {item.page_name || item.linked_fb_page || 'មិនទាន់ភ្ជាប់'}
                                    </span>
                                  </div>
                                </div>

                                <div className="col-span-2 p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 flex items-center justify-between">
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    ផុតកំណត់៖ <strong className="text-slate-800 dark:text-slate-200">{new Date(item.expiry_date).toLocaleDateString('km-KH')}</strong>
                                  </div>
                                  <div>
                                    {diffDays < 0 ? (
                                      <span className="text-[10px] font-bold text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full">
                                        ផុត {Math.abs(diffDays)} ថ្ងៃ
                                      </span>
                                    ) : (
                                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                        ⏳ សល់ {diffDays} ថ្ងៃ
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Card Action Buttons (Touch Friendly) */}
                              <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleQuickExtendClient(item, 30)}
                                    className="flex-1 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                                  >
                                    <span>⚡</span> <span>+30 ថ្ងៃ</span>
                                  </button>
                                )}
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleResetClientDevices(item)}
                                    className="py-2 px-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer whitespace-nowrap"
                                  >
                                    <span>🔓</span>
                                    <span>Reset Device</span>
                                    {Array.isArray(item.active_devices) && item.active_devices.length > 0 && (
                                      <span className="ml-0.5">
                                        ({item.active_devices.map((t: string) => (t === 'phone' ? '📱' : '💻')).join('')})
                                      </span>
                                    )}
                                  </button>
                                )}
                                {item.slip_url && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenSlipModal(item)}
                                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-xs cursor-pointer ${
                                      item.slip_status === 'pending'
                                        ? 'bg-rose-600 text-white animate-pulse'
                                        : 'bg-indigo-600 text-white'
                                    }`}
                                  >
                                    <span>🧾</span> <span>Slip</span>
                                  </button>
                                )}
                                {item.slip_status === 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAdminInvoice({
                                        invoiceNumber: `INV-${new Date(item.created_at || Date.now()).getTime().toString().slice(-6)}`,
                                        issueDate: new Date(item.created_at || Date.now()).toLocaleDateString('km-KH', { year: 'numeric', month: 'short', day: 'numeric' }),
                                        clientName: item.client_name || 'អតិថិជន',
                                        clientEmail: item.email,
                                        amount: Number(item.amount || 5.00),
                                        planName: item.package_name || '1Click Boost Ads Subscription',
                                        paymentMethod: 'KHQR / Bank Transfer',
                                        transactionRef: `REF-${item.id.slice(0, 8).toUpperCase()}`,
                                        status: 'PAID',
                                        expiryDate: new Date(item.expiry_date).toLocaleDateString('km-KH'),
                                        fbPageName: item.linked_fb_page || undefined
                                      });
                                      setIsAdminInvoiceModalOpen(true);
                                    }}
                                    className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>📄</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditClient(item)}
                                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 cursor-pointer"
                                  title="កែប្រែ"
                                >
                                  <span>✏️</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteClient(item.id)}
                                  className="px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 border border-rose-200 dark:border-rose-900/40 flex items-center gap-1 cursor-pointer"
                                  title="លុប"
                                >
                                  <span>🗑️</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        {displayedClients.length > visibleClients && (
                          <div className="pt-2 text-center">
                            <button
                              type="button"
                              onClick={() => setVisibleClients((prev) => prev + PAGE_SIZE)}
                              className={`w-full py-3 rounded-xl text-xs font-bold border transition cursor-pointer shadow-xs ${
                                theme === 'dark'
                                  ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                              }`}
                            >
                              {lang === 'kh'
                                ? `ផ្ទុកបន្ថែម +${Math.min(PAGE_SIZE, displayedClients.length - visibleClients)} (កំពុងបង្ហាញ ${visibleClients} / ${displayedClients.length})`
                                : `Load more +${Math.min(PAGE_SIZE, displayedClients.length - visibleClients)} (showing ${visibleClients} / ${displayedClients.length})`}
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  );
                })()}

                {/* Pop-up បង្កើតគណនីអតិថិជន */}
                {showSubModal && (
                  <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className={`rounded-2xl max-w-2xl w-full p-6 shadow-2xl animate-in fade-in zoom-in duration-200 ${theme === 'dark' ? 'bg-[#0D1117] border border-slate-700' : 'bg-white'}`}>
                      <div className="flex justify-between items-center mb-5 border-b pb-3 dark:border-slate-700">
                        <h2 className={`text-lg font-bold flex items-center gap-2 ${theme === 'dark' ? 'text-white' : 'text-gray-800'}`}>
                          <span className="bg-blue-100 text-blue-600 p-1.5 rounded-lg text-sm">🔑</span> បង្កើតគណនីអតិថិជនថ្មី
                        </h2>
                        <button onClick={() => setShowSubModal(false)} className="text-gray-400 hover:text-red-500 text-xl font-bold cursor-pointer">&times;</button>
                      </div>

                      <form onSubmit={handleAddClient} className="space-y-5">
                        
                        {/* ផ្នែកទី១៖ គណនី Login (Account Credentials) */}
                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-blue-50/50 border-blue-100'}`}>
                          <h3 className={`text-[13px] font-bold mb-3 uppercase tracking-wider flex items-center gap-1.5 ${theme === 'dark' ? 'text-blue-400' : 'text-blue-600'}`}>
                            1. គណនីសម្រាប់អតិថិជនប្រើប្រាស់
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>អ៊ីមែល (Gmail) <span className="text-red-500">*</span></label>
                              <input type="email" required value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="customer@gmail.com" />
                            </div>
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>លេខសម្ងាត់ (Password) <span className="text-red-500">*</span></label>
                              <input type="text" required value={clientPassword} onChange={(e) => setClientPassword(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 font-bold tracking-wide ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-blue-400' : 'bg-white border-slate-300 text-blue-600'}`} placeholder="បង្កើតលេខសម្ងាត់..." />
                            </div>
                          </div>
                        </div>

                        {/* ផ្នែកទី២៖ ព័ត៌មានផ្ទាល់ខ្លួន និង ហ្វេសប៊ុក */}
                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          <h3 className={`text-[13px] font-bold mb-3 uppercase tracking-wider ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>2. ព័ត៌មានអតិថិជន & ការតភ្ជាប់</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ឈ្មោះអតិថិជន / ហាង <span className="text-red-500">*</span></label>
                              <input type="text" value={clientName} onChange={(e) => setClientName(e.target.value)} required className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="ឈ្មោះអតិថិជន..." />
                            </div>
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>លេខទូរស័ព្ទ (Phone)</label>
                              <input type="text" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="012 345 678" />
                            </div>
                            <div className="md:col-span-2">
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ភ្ជាប់ទៅកាន់ Facebook Page</label>
                              <select value={linkedFbPage} onChange={(e) => setLinkedFbPage(e.target.value)} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none cursor-pointer focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`}>
                                <option value="">-- អត់ទាន់ចង់ភ្ជាប់ឥឡូវនេះទេ --</option>
                                {pages.map((p: any) => (
                                  <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>

                        {/* ផ្នែកទី៣៖ កញ្ចប់ និងការបង់ប្រាក់ */}
                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                          <h3 className={`text-[13px] font-bold mb-3 uppercase tracking-wider ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>3. កញ្ចប់សេវាកម្ម & ការទូទាត់</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ជ្រើសរើសកញ្ចប់សេវា <span className="text-red-500">*</span></label>
                              <select value={packageName} onChange={(e) => { setPackageName(e.target.value); setDurationDays(e.target.value.includes('១ ខែ') ? 30 : e.target.value.includes('៣ ខែ') ? 90 : 365); }} className={`w-full px-3.5 py-2.5 border rounded-xl text-sm outline-none cursor-pointer focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`}>
                                <option value="១ ខែ (Standard)">កញ្ចប់ ១ ខែ (៣០ ថ្ងៃ)</option>
                                <option value="៣ ខែ (Pro)">កញ្ចប់ ៣ ខែ (៩០ ថ្ងៃ)</option>
                                <option value="១ ឆ្នាំ (VIP)">កញ្ចប់ ១ ឆ្នាំ (៣៦៥ ថ្ងៃ)</option>
                              </select>
                            </div>
                            <div>
                              <label className={`block text-xs font-bold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>ទឹកប្រាក់បានបង់ ($) <span className="text-red-500">*</span></label>
                              <div className="relative">
                                <span className="absolute left-3 top-2.5 text-gray-500 font-bold">$</span>
                                <input type="number" required value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} className={`w-full pl-7 pr-3.5 py-2.5 border rounded-xl text-sm outline-none focus:border-blue-500 font-bold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-gray-900'}`} placeholder="0.00" />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex justify-end gap-3 pt-2">
                          <button type="button" onClick={() => setShowSubModal(false)} className={`px-5 py-2.5 font-bold rounded-xl text-sm transition cursor-pointer border ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-slate-300 hover:bg-[#1C2128]' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>បោះបង់</button>
                          <button type="submit" className="px-8 py-2.5 bg-blue-600 text-white font-bold rounded-xl text-sm hover:bg-blue-700 transition cursor-pointer shadow-md flex items-center gap-2">
                            ✓ រក្សាទុក និង បង្កើតគណនី
                          </button>
                        </div>
                        
                      </form>
                    </div>
                  </div>
                )}
                {/* 🌟 Modal សម្រាប់ Admin មើល Slip និងកែប្រែទឹកប្រាក់មុន Approve */}
                {isSlipModalOpen && selectedClientSlip && (
                  <div className={`fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-[99999] ${isSlipModalFullScreen ? 'p-0' : 'p-2 sm:p-4'} animate-in fade-in duration-200`}>
                    <div className={`shadow-2xl border flex flex-col transition-all duration-300 ${
                      isSlipModalFullScreen 
                        ? 'w-screen h-screen max-w-none max-h-none rounded-none p-4 sm:p-6 overflow-y-auto' 
                        : 'rounded-3xl max-w-6xl w-full p-4 sm:p-6 max-h-[92vh] overflow-y-auto custom-scrollbar'
                    } ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-900'}`}>
                      
                      {/* Header */}
                      <div className="flex justify-between items-center mb-4 border-b pb-3 dark:border-slate-700 shrink-0">
                        <div>
                          <h3 className="font-bold text-base sm:text-lg flex items-center gap-2">
                            <span>🧾</span> ពិនិត្យ Slip និងកំណត់ទឹកប្រាក់
                          </h3>
                          <p className="text-xs text-slate-400">អតិថិជន៖ <strong className="text-blue-500">{selectedClientSlip.client_name}</strong> ({selectedClientSlip.email})</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {/* ⛶ Toggle Fullscreen Modal */}
                          <button 
                            type="button"
                            onClick={() => setIsSlipModalFullScreen((prev: any) => !prev)} 
                            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-blue-500/10 hover:text-blue-500 text-slate-600 dark:text-slate-300 flex items-center gap-1.5 text-xs font-bold transition cursor-pointer border border-slate-200 dark:border-slate-700"
                            title={isSlipModalFullScreen ? "បង្រួមធម្មតា" : "ពង្រីកពេញអេក្រង់ (Fullscreen)"}
                          >
                            <span>{isSlipModalFullScreen ? "🗗" : "⛶"}</span>
                            <span className="hidden sm:inline">{isSlipModalFullScreen ? "បង្រួមធម្មតា" : "ពេញអេក្រង់ (Full Screen)"}</span>
                          </button>

                          <button 
                            type="button"
                            onClick={() => {
                              setIsSlipModalOpen(false);
                              setIsSlipModalFullScreen(false);
                            }} 
                            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-slate-500 hover:text-red-500 cursor-pointer transition border border-slate-200 dark:border-slate-700"
                            title="បិទ (Close)"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {/* 🌟 2-Column Responsive Layout: Left = Large Slip Viewer, Right = Info & Approval */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start flex-1 min-h-0">
                        
                        {/* 🌟 Left Column: Large Bank Slip Preview Box */}
                        <div className="lg:col-span-7 flex flex-col h-full space-y-2">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <span>📷</span> រូបភាព Slip ផ្ទេរប្រាក់
                            </span>
                            <div className="flex items-center gap-2">
                              {selectedClientSlip.slip_url && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setFullscreenSlipUrl(selectedClientSlip.slip_url)}
                                    className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 text-xs font-bold transition flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>🔍</span> <span>ពង្រីកពេញអេក្រង់</span>
                                  </button>
                                  <a
                                    href={selectedClientSlip.slip_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold transition flex items-center gap-1"
                                    title="បើកមើលក្នុងផ្ទាំងថ្មី"
                                  >
                                    <span>↗</span> <span>Original</span>
                                  </a>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Slip Image Box */}
                          <div 
                            onClick={() => selectedClientSlip.slip_url && setFullscreenSlipUrl(selectedClientSlip.slip_url)}
                            className={`w-full bg-slate-950/90 dark:bg-black rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center relative group select-none ${
                              selectedClientSlip.slip_url ? 'cursor-zoom-in' : ''
                            } ${
                              isSlipModalFullScreen 
                                ? 'h-[calc(100vh-170px)]' 
                                : 'min-h-[380px] sm:min-h-[480px] lg:h-[580px]'
                            }`}
                          >
                            {selectedClientSlip.slip_url ? (
                              <>
                                <img 
                                  loading="lazy" decoding="async" 
                                  src={selectedClientSlip.slip_url} 
                                  alt="Bank Slip" 
                                  className="w-full h-full object-contain p-2 group-hover:scale-[1.01] transition-transform duration-300" 
                                />
                                {/* Overlay Hint */}
                                <div className="absolute bottom-3 bg-black/75 backdrop-blur-md text-white text-[11px] font-bold px-3 py-1.5 rounded-full border border-white/20 opacity-90 group-hover:opacity-100 transition shadow-lg flex items-center gap-1.5 pointer-events-none">
                                  <span>🔍</span> ចុចលើរូបភាពដើម្បីមើលពេញអេក្រង់ (Click to View Fullscreen)
                                </div>
                              </>
                            ) : (
                              <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
                                <span className="text-4xl">🧾</span>
                                <p className="text-xs font-medium">អតិថិជនរូបនេះមិនទាន់បាន Upload រូបភាព Slip មកទីកាន់ប្រព័ន្ធនៅឡើយទេ។</p>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* 🌟 Right Column: Payment Info Details, Custom Amount & Actions */}
                        <div className="lg:col-span-5 flex flex-col space-y-4">
                          <div className={`p-4 rounded-2xl border text-xs space-y-3 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>
                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">កញ្ចប់សេវា៖</span>
                              <span className="font-bold text-slate-900 dark:text-white">{selectedClientSlip.package_name || 'Starter'}</span>
                            </div>
                            
                            {/* 🌟 ប្រអប់ឱ្យ Admin វាយបញ្ចូលទឹកប្រាក់ (អាចកែប្រែ / Discount បាន) */}
                            <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700">
                              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase">ទឹកប្រាក់អនុម័ត ($)៖</span>
                              <div className="relative w-36">
                                <span className="absolute left-3 top-2 font-bold text-emerald-500">$</span>
                                <input 
                                  type="number" 
                                  id="adminCustomAmount" 
                                  step="0.01"
                                  defaultValue={selectedClientSlip.amount || 5.00} 
                                  className={`w-full pl-7 pr-3 py-1.5 rounded-xl border text-sm outline-none font-bold text-emerald-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                                />
                              </div>
                            </div>

                            <div className="flex justify-between items-center">
                              <span className="text-slate-400">ស្ថានភាព Slip ចុងក្រោយ៖</span>
                              <span className={`font-bold px-2.5 py-0.5 rounded-full text-[11px] ${
                                selectedClientSlip.slip_status === 'approved' 
                                  ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30' 
                                  : 'bg-amber-500/10 text-amber-500 border border-amber-500/30'
                              }`}>
                                {selectedClientSlip.slip_status === 'approved' ? 'បានទូទាត់ប្រាក់ ✓' : 'រង់ចាំការអនុម័ត (Pending)'}
                              </span>
                            </div>
                          </div>

                          {/* 🌟 ផ្នែកតារាងប្រវត្តិបង់ប្រាក់ និងប៊ូតុង Approve / Reject សម្រាប់ Admin */}
                          <div className="space-y-2">
                            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                              <span>📜</span> ប្រវត្តិការទូទាត់ប្រាក់ទាំងអស់របស់អតិថិជន
                            </h4>

                            <div className={`rounded-xl border overflow-hidden ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-white border-slate-200'}`}>
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className={`border-b uppercase ${theme === 'dark' ? 'bg-[#1C2128] text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                                      <th className="py-2.5 px-3 font-bold">កាលបរិច្ឆេទ</th>
                                      <th className="py-2.5 px-3 font-bold">ទឹកប្រាក់</th>
                                      <th className="py-2.5 px-3 font-bold">Slip</th>
                                      <th className="py-2.5 px-3 font-bold text-center">សកម្មភាព</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                    {(() => {
                                      const records = selectedClientSlip.payment_history || (selectedClientSlip.slip_url ? [{
                                        date: selectedClientSlip.created_at || new Date().toISOString(),
                                        amount: selectedClientSlip.amount || 0,
                                        slip_url: selectedClientSlip.slip_url,
                                        status: selectedClientSlip.slip_status || 'pending'
                                      }] : []);

                                      return records.length === 0 ? (
                                        <tr>
                                          <td colSpan={4} className="text-center py-6 text-slate-400 italic">គ្មានប្រវត្តិទូទាត់ប្រាក់</td>
                                        </tr>
                                      ) : (
                                        records.map((rec: any, idx: number) => (
                                          <tr key={idx} className={`transition ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                            <td className="py-2.5 px-3 font-medium">
                                              {new Date(rec.date).toLocaleDateString('km-KH')}
                                            </td>
                                            <td className="py-2.5 px-3 font-bold text-emerald-500">
                                              ${Number(rec.amount || 0).toFixed(2)}
                                            </td>
                                            <td className="py-2.5 px-3">
                                              {rec.slip_url ? (
                                                <button 
                                                  type="button"
                                                  onClick={() => setFullscreenSlipUrl(rec.slip_url)}
                                                  className="text-blue-500 hover:underline font-bold flex items-center gap-1 cursor-pointer"
                                                >
                                                  <span>👁️</span> Slip
                                                </button>
                                              ) : '-'}
                                            </td>
                                            <td className="py-2.5 px-3 text-center">
                                              <div className="flex items-center justify-center gap-1.5">
                                                {rec.status === 'approved' ? (
                                                  <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-500 rounded font-bold text-[10px]">Approved ✓</span>
                                                ) : rec.status === 'rejected' ? (
                                                  <span className="px-2 py-0.5 bg-red-500/10 text-red-500 rounded font-bold text-[10px]">Rejected ✕</span>
                                                ) : (
                                                  <>
                                                    {/* 🌟 ប៊ូតុង Approve */}
                                                    <button 
                                                      type="button"
                                                      onClick={async () => {
                                                        try {
                                                          const customAmountEl = document.getElementById('adminCustomAmount') as HTMLInputElement;
                                                          const finalAmount = customAmountEl ? Number(customAmountEl.value) || 0 : (selectedClientSlip.amount || 0);
                                                          const updatedHist = records.map((r: any, i: number) => i === idx ? { ...r, amount: finalAmount, status: 'approved' } : r);

                                                          const res = await authFetch('/api/admin/clients', {
                                                            method: 'PATCH',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({
                                                              id: selectedClientSlip.id,
                                                              action: 'approve_slip',
                                                              withExtension: true,
                                                              amount: finalAmount,
                                                              payment_history: updatedHist,
                                                            }),
                                                          });
                                                          const json = await res.json();
                                                          if (!res.ok || !json.success) throw new Error(json.error || 'Approve failed');

                                                          setClients((prev: any) => prev.map((c: any) => c.id === selectedClientSlip.id ? { ...c, slip_status: 'approved', status: 'active' } : c));

                                                          showToast(`✅ បាន Approve ទឹកប្រាក់ $${finalAmount.toFixed(2)} និងបន្តសេវា ៣០ថ្ងៃជោគជ័យ!`, "success");
                                                          setIsSlipModalOpen(false);
                                                          setIsSlipModalFullScreen(false);
                                                          fetchClients();
                                                        } catch (err: any) {
                                                          alert("Error: " + err.message);
                                                        }
                                                      }}
                                                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer flex items-center gap-1"
                                                    >
                                                      <span>✓</span> Approve
                                                    </button>

                                                    {/* 🌟 ប៊ូតុង Reject */}
                                                    <button 
                                                      type="button"
                                                      onClick={async () => {
                                                        if (!confirm("តើបងពិតជាចង់ Reject Slip នេះមែនទេ?")) return;
                                                        try {
                                                          const updatedHist = records.map((r: any, i: number) => i === idx ? { ...r, status: 'rejected' } : r);

                                                          const res = await authFetch('/api/admin/clients', {
                                                            method: 'PATCH',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({
                                                              id: selectedClientSlip.id,
                                                              action: 'reject_slip',
                                                              payment_history: updatedHist,
                                                            }),
                                                          });
                                                          const json = await res.json();
                                                          if (!res.ok || !json.success) throw new Error(json.error || 'Reject failed');

                                                          setClients((prev: any) => prev.map((c: any) => c.id === selectedClientSlip.id ? { ...c, slip_status: 'rejected' } : c));

                                                          showToast("❌ បាន Reject Slip រួចរាល់!", "error");
                                                          setIsSlipModalOpen(false);
                                                          setIsSlipModalFullScreen(false);
                                                          fetchClients();
                                                        } catch (err: any) {
                                                          alert("Error: " + err.message);
                                                        }
                                                      }}
                                                      className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer flex items-center gap-1"
                                                    >
                                                      <span>✕</span> Reject
                                                    </button>
                                                  </>
                                                )}
                                              </div>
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

                          {/* Footer Actions */}
                          <div className="flex gap-3 pt-2">
                            <button 
                              type="button" 
                              onClick={() => {
                                setIsSlipModalOpen(false);
                                setIsSlipModalFullScreen(false);
                              }} 
                              className="w-full py-3 rounded-xl font-bold text-xs border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                              បិទ (Close)
                            </button>
                          </div>
                        </div>

                      </div>

                    </div>
                  </div>
                )}

                {/* 🌟 Dedicated 100% Fullscreen Lightbox សម្រាប់មើលរូបភាព Slip ពេញអេក្រង់ធំទូលាយ */}
                {fullscreenSlipUrl && (
                  <div 
                    className="fixed inset-0 z-[100005] bg-black/95 backdrop-blur-md flex flex-col items-center justify-between p-3 sm:p-5 animate-in fade-in duration-200 select-none"
                    onClick={() => setFullscreenSlipUrl(null)}
                  >
                    {/* Top Bar */}
                    <div className="w-full flex items-center justify-between px-2 sm:px-6 py-2 text-white z-10 shrink-0" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center gap-3">
                        <span className="text-2xl">🧾</span>
                        <div>
                          <h4 className="font-black text-sm sm:text-base">រូបភាព Slip ពេញអេក្រង់ (Full Screen Slip)</h4>
                          <p className="text-xs text-slate-400">អតិថិជន៖ <strong className="text-blue-400">{selectedClientSlip?.client_name}</strong> ({selectedClientSlip?.email})</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <a 
                          href={fullscreenSlipUrl} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition flex items-center gap-1.5 border border-white/15 cursor-pointer"
                        >
                          <span>↗</span> បើកក្នុងផ្ទាំងថ្មី
                        </a>
                        <button 
                          type="button"
                          onClick={() => setFullscreenSlipUrl(null)}
                          className="w-10 h-10 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center font-black text-lg transition cursor-pointer border border-white/15"
                          title="បិទ (ESC)"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Centered Large High-Res Image */}
                    <div className="flex-1 w-full flex items-center justify-center p-2 sm:p-4 overflow-hidden" onClick={e => e.stopPropagation()}>
                      <img 
                        loading="lazy" decoding="async" 
                        src={fullscreenSlipUrl} 
                        alt="Bank Slip Fullscreen" 
                        className="max-h-[86vh] max-w-[96vw] object-contain rounded-2xl shadow-[0_0_60px_rgba(0,0,0,0.9)] border border-white/10"
                      />
                    </div>

                    {/* Bottom Helper Hint */}
                    <div className="text-xs text-slate-400 text-center py-1 flex items-center gap-2 shrink-0">
                      <span>💡 ចុចលើកន្លែងទទេ ឬចុចប៊ូតុង ✕ / ចុច ESC ដើម្បីបិទត្រឡប់មកវិញ</span>
                    </div>
                  </div>
                )}
              </div>
  );
}
