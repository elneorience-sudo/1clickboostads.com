"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";

const PAGE_SIZE = 30;

interface ManageAdsTabProps {
  ctx: Record<string, any>;
}

export default function ManageAdsTab({ ctx }: ManageAdsTabProps) {
  const [visibleCampaigns, setVisibleCampaigns] = useState(PAGE_SIZE);
  const [visibleAdSets, setVisibleAdSets] = useState(PAGE_SIZE);
  const [visibleAds, setVisibleAds] = useState(PAGE_SIZE);
  const {
    TradingViewAnalytics,
    activeManageTab,
    activePreviewAdId,
    adsList,
    adsetsList,
    alert,
    auditLoading,
    authFetch,
    campaignsList,
    canUseAiAudit,
    editingAdNameId,
    editingAdSetBudgetId,
    editingAdSetEndTimeId,
    editingAdSetNameId,
    editingBudgetId,
    editingCampaignNameId,
    fetchAds,
    fetchAdsets,
    fetchCampaigns,
    formatCurrency,
    formatNumber,
    getActiveDailyBudgetSummary,
    getCpaBadge,
    getInsights,
    getResults,
    getSelectedDateLabel,
    handleAiAudit,
    handleDeleteSelectedAds,
    handleDuplicate,
    handleEditCampaign,
    handleExportReport,
    handleManualRefresh,
    handleOpenFullEditModal,
    handleSort,
    handleToggleAdStatus,
    handleToggleStatus,
    highlightedCampaignId,
    isFbConnected,
    isRefreshing,
    lang,
    loadingAds,
    loadingAdsets,
    loadingCampaigns,
    posts,
    renderDeliveryBadge,
    resolveCampaignDeliveryStatus,
    selectedAdAccount,
    selectedAdSets,
    selectedAds,
    selectedCampaigns,
    selectedPageData,
    selectedPost,
    sendTelegramDailyReport,
    setActiveManageTab,
    setActivePreviewAdId,
    setActiveTab,
    setAdsetsList,
    setCustomAlert,
    setDuplicateAdName,
    setDuplicatePostId,
    setEditingAdNameId,
    setEditingAdSetBudgetId,
    setEditingAdSetEndTimeId,
    setEditingAdSetNameId,
    setEditingBudgetId,
    setEditingCampaignNameId,
    setHighlightedCampaignId,
    setIsCustomDeleteModalOpen,
    setIsSingleAdDuplicateModalOpen,
    setIsSmartRulesModalOpen,
    setItemToDeleteData,
    setOriginalAdId,
    setSelectedAdSets,
    setSelectedAds,
    setSelectedCampaigns,
    showToast,
    sortDirection,
    sortField,
    theme,
  } = ctx;

  return (
              <div className={`rounded-3xl border shadow-xl overflow-x-clip backdrop-blur-xl animate-in fade-in duration-300 h-full flex flex-col min-h-[750px] mb-8 font-sans transition-all ${theme === 'dark' ? 'bg-[#0D1117]/85 border-slate-800/80 text-slate-100' : 'bg-white/95 border-slate-200/80 text-slate-900'}`}>
                {/* ========================================================= */}
                {/* 🌟 ផ្នែកប្រអប់សង្ខេបស្ថិតិទាំង ៤ (Bento-Grid & Neon Metrics) */}
                {/* ========================================================= */}
                <div className={`grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4 border-b transition-colors ${
                  theme === 'dark' ? 'bg-[#0D1117]/60 border-slate-800/80' : 'bg-slate-50/70 border-slate-200/80'
                }`}>
                  
                  {/* 1. លទ្ធផលសរុប & យុទ្ធនាការ Active (Results & Active Campaigns) */}
                  {(() => {
                    const activeCampaigns = campaignsList.filter(
                      (c: any) => resolveCampaignDeliveryStatus(c, adsList) === "ACTIVE"
                    );
                    const activeResults = activeCampaigns.reduce((acc: any, c: any) => {
                      const res = getResults(getInsights(c), c.objective);
                      return acc + (res !== "-" ? Number(res) : 0);
                    }, 0);
                    const activeSpend = activeCampaigns.reduce((acc: any, c: any) => {
                      const ins = getInsights(c);
                      return acc + parseFloat(ins?.spend || "0");
                    }, 0);
                    const totalCpa = activeResults > 0 ? activeSpend / activeResults : 0;

                    return (
                      <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                        theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-emerald-500/50' : 'bg-white/90 border-slate-200/80 hover:border-emerald-300'
                      }`}>
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-400 via-teal-500 to-blue-500"></div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                            {lang === 'kh' ? 'លទ្ធផលសរុប' : 'Results'}
                          </span>
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
                            </svg>
                          </div>
                        </div>
                        <div className="flex items-baseline gap-2 flex-wrap min-w-0">
                          <span className="text-2xl sm:text-3xl font-black text-emerald-500 tracking-tight truncate tabular-nums">
                            {formatNumber(activeResults)}
                          </span>
                          <span
                            className="text-xs sm:text-sm font-black text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap"
                            title="Total Cost Per Result (CPA)"
                          >
                            / ${totalCpa.toFixed(2)} CPA
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                          <span className="flex items-center gap-1.5 text-emerald-500/90 truncate">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_#10B981] animate-pulse"></span> Messages • {activeCampaigns.length} Active
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-0.5 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                            +24.6% ↗
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 3. ចំណាយសរុប & ថវិកាប្រចាំថ្ងៃ (Spent / Daily Budget) */}
                  {(() => {
                    const totalSpentCents = campaignsList.reduce((acc: any, c: any) => {
                      const ins = getInsights(c);
                      return acc + (ins?.spend ? Number(ins.spend) : 0);
                    }, 0) * 100;
                    const { totalDailyBudgetCents, activeCount } = getActiveDailyBudgetSummary();
                    const spendPct = totalDailyBudgetCents > 0
                      ? Math.min(100, Math.round((totalSpentCents / totalDailyBudgetCents) * 100))
                      : 0;

                    return (
                      <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-2.5 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                        theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-rose-500/50' : 'bg-white/90 border-slate-200/80 hover:border-rose-300'
                      }`}>
                        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-400"></div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                            {lang === 'kh' ? 'ចំណាយ / ថវិកាប្រចាំថ្ងៃ' : 'Spend / Daily Budget'}
                          </span>
                          <div className="w-8 h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="2" y="5" width="20" height="14" rx="2"/>
                              <line x1="2" y1="10" x2="22" y2="10"/>
                            </svg>
                          </div>
                        </div>
                        <div className="flex flex-col gap-1.5 min-w-0">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span className="text-2xl sm:text-3xl font-black text-rose-500 tracking-tight truncate tabular-nums">
                              {formatCurrency(totalSpentCents)}
                            </span>
                            <span className="text-xs sm:text-sm font-black text-amber-500 dark:text-amber-400 tabular-nums whitespace-nowrap" title="Daily Budget Target (Active Only)">
                              / {formatCurrency(totalDailyBudgetCents)}
                            </span>
                          </div>
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${theme === 'dark' ? 'bg-slate-800' : 'bg-slate-200/80'}`}>
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-500"
                              style={{ width: `${spendPct}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                          <span className="flex items-center gap-1.5 text-rose-500/90 truncate">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shadow-[0_0_6px_#F43F5E] animate-pulse"></span>
                            {getSelectedDateLabel()} • <span className="text-amber-500 dark:text-amber-400">{activeCount} Active</span>
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1 shadow-[0_0_8px_rgba(244,63,94,0.2)] shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span> LIVE
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* 4. ចំនួនបង្ហាញ (Impressions) */}
                  <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                    theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-purple-500/50' : 'bg-white/90 border-slate-200/80 hover:border-purple-300'
                  }`}>
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-purple-500 to-indigo-600"></div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                        {lang === 'kh' ? 'ចំនួនបង្ហាញ' : 'Impressions'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:bg-purple-500/20 dark:text-purple-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                          <circle cx="12" cy="12" r="3"/>
                        </svg>
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-purple-600 dark:text-purple-400 tracking-tight truncate tabular-nums">
                      {formatNumber(campaignsList.reduce((acc: any, c: any) => acc + Number(getInsights(c)?.impressions || 0), 0))}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-purple-500/90 truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500 shadow-[0_0_6px_#A855F7] animate-pulse"></span> Views
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-0.5 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                        +32.1% ↗
                      </span>
                    </div>
                  </div>

                  {/* 5. អ្នកបានឃើញ (Reach) */}
                  <div className={`relative overflow-hidden p-4 rounded-2xl border shadow-xs flex flex-col justify-between gap-3 group transition-all duration-300 hover:-translate-y-1 hover:shadow-lg backdrop-blur-md ${
                    theme === 'dark' ? 'bg-[#161B22]/80 border-slate-800/80 hover:border-teal-500/50' : 'bg-white/90 border-slate-200/80 hover:border-teal-300'
                  }`}>
                    <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-teal-400 to-cyan-600"></div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider truncate">
                        {lang === 'kh' ? 'អ្នកបានឃើញ' : 'Reach'}
                      </span>
                      <div className="w-8 h-8 rounded-xl bg-teal-500/10 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-110">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="12" cy="12" r="10"/>
                          <line x1="2" y1="12" x2="22" y2="12"/>
                          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
                        </svg>
                      </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-teal-600 dark:text-teal-400 tracking-tight truncate tabular-nums">
                      {formatNumber(campaignsList.reduce((acc: any, c: any) => acc + Number(getInsights(c)?.reach || 0), 0))}
                    </div>
                    <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                      <span className="flex items-center gap-1.5 text-teal-500/90 truncate">
                        <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shadow-[0_0_6px_#14B8A6] animate-pulse"></span> Unique
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-0.5 shadow-[0_0_8px_rgba(16,185,129,0.2)]">
                        +15.8% ↗
                      </span>
                    </div>
                  </div>

                </div>

                {/* 📊 {lang === 'kh' ? 'ក្រាហ្វវិភាគទិន្នន័យ' : 'Analytics Chart'} Messages & ការបែងចែកចំណាយរបស់ Ads ទាំងអស់ */}
                <TradingViewAnalytics
                  lang={lang}
                  theme={theme}
                  selectedAdAccount={selectedAdAccount}
                  isFbConnected={isFbConnected}
                  campaignsList={campaignsList}
                  onSelectCampaign={(campId: any, campName: any) => {
                    setActiveManageTab("CAMPAIGNS");
                    localStorage.setItem("activeManageTab", "CAMPAIGNS");

                    const matched = campaignsList.find(
                      (c: any) => String(c.id) === String(campId) || String(c.name) === String(campName)
                    );
                    const targetId = matched ? String(matched.id) : campId;

                    if (campId === "other-ads" || !matched) {
                      showToast(`📊 កំពុងរំកិលទៅកាន់តារាងយុទ្ធនាការ: "${campName}"`, "info");
                      setTimeout(() => {
                        const firstRow = document.querySelector('[id^="campaign-row-"]');
                        if (firstRow) firstRow.scrollIntoView({ behavior: "smooth", block: "center" });
                      }, 100);
                      return;
                    }

                    setSelectedCampaigns([targetId]);
                    setHighlightedCampaignId(targetId);
                    showToast(`🎯 បានរំកិលទៅកាន់: "${campName}"`, "info");

                    setTimeout(() => {
                      const rowEl = document.getElementById(`campaign-row-${targetId}`);
                      if (rowEl) {
                        rowEl.scrollIntoView({ behavior: "smooth", block: "center" });
                      }
                    }, 100);

                    setTimeout(() => {
                      setHighlightedCampaignId((prev: any) => (prev === targetId ? null : prev));
                    }, 3500);
                  }}
                />

                {/* របារឧបករណ៍ខាងលើ (Toolbar) */}
                <div className={`flex flex-col gap-3 p-3 border-b relative z-10 transition-colors backdrop-blur-md ${theme === 'dark' ? 'bg-[#0D1117]/85 border-slate-800 text-white' : 'bg-white/85 border-slate-200 text-slate-800'}`}>
                  
                  {/* ជួរទី១៖ ប៊ូតុងបញ្ជាសកម្មភាព (Create, Duplicate, Edit, Delete) */}
                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full">
                    <button 
                      onClick={() => setActiveTab("CREATE")}
                      className="btn-futuristic-emerald btn-shimmer py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="relative z-10 flex items-center gap-1.5">
                        <span className="text-base font-black">+</span> <span>Create</span>
                      </span>
                    </button>
                    {/* 🌟 ប៊ូតុង Edit ធំខាងលើ (Smart Full Edit ៣ ក្នុង ១) */}
                    <button 
                      type="button"
                      onClick={() => handleOpenFullEditModal()}
                      className="btn-futuristic py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="text-sm">✎</span> Edit
                    </button>
                    {/* 🌟 ប៊ូតុង Duplicate ធំខាងលើ ដើរតាមតួនាទីរបស់ Tab ទាំង ៣ (Campaigns, Ad sets, Ads) */}
                    <button 
                      type="button"
                      onClick={() => handleDuplicate()}
                      className="btn-futuristic-indigo py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="text-sm">📋</span> Duplicate
                    </button>
                    {/* 🌟 ប៊ូតុង Delete ធំខាងលើ៖ Select ប៉ុស្តិ៍ណា លុបតែប៉ុស្តិ៍នោះតាម Tab នីមួយៗ (ហាមប៉ះពាល់កន្លែងផ្សេង) */}
                    <button 
                      type="button"
                      onClick={() => handleDeleteSelectedAds()}
                      className="btn-futuristic-rose py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <span className="text-sm">🗑️</span> Delete
                    </button>

                    {/* 📊 ប៊ូតុង Export Report to Excel / CSV */}
                    <button 
                      type="button"
                      onClick={handleExportReport}
                      className="btn-futuristic-emerald py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
                      title="ទាញយករបាយការណ៍ចំណាយ Ad ជា Excel / CSV (Export Excel)"
                    >
                      <span className="text-sm">📊</span> 
                      <span className="font-bold">Export Excel</span>
                    </button>

                    {/* 📩 ប៊ូតុងផ្ញើរបាយការណ៍ទៅ Telegram */}
                    <button 
                      type="button"
                      onClick={() => sendTelegramDailyReport(false)}
                      className="btn-futuristic-cyan py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-1.5 cursor-pointer shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all"
                      title="ផ្ញើរបាយការណ៍សង្ខេបទៅ Telegram ភ្លាមៗ"
                    >
                      <span className="text-sm">✈️</span> 
                      <span className="font-bold">ផ្ញើរបាយការណ៍ទៅ Telegram</span>
                    </button>

                    {/* 🎯 Smart Ad Rules (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិកុំឱ្យខាតលុយ) */}
                    <button 
                      type="button"
                      onClick={() => setIsSmartRulesModalOpen(true)}
                      className="btn-futuristic-glass sm:ml-auto col-span-2 sm:col-span-1 py-2.5 px-4 rounded-xl text-[13px] flex items-center justify-center gap-2 cursor-pointer shadow-md border border-indigo-500/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-white/10 hover:text-indigo-900 dark:hover:text-white"
                      title="Smart Ad Rules (ច្បាប់បិទ Ad ស្វ័យប្រវត្តិការពារកុំឱ្យខាតលុយ)"
                    >
                      <span className="radar-pulse-ring w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_#10B981]"></span>
                      <span className="font-black">🎯 Smart Rules</span>
                      <span className="hidden lg:inline text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 uppercase tracking-wider font-extrabold">
                        Auto Guard ON
                      </span>
                    </button>
                  </div>
                  
                  {/* ជួរទី២៖ "Updated just now", "Refresh", "Discard drafts" និង "Review & publish" */}
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-700 w-full flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className={`flex items-center gap-1.5 text-[12px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                        <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Updated just now
                      </span>
                      <button 
                        type="button"
                        onClick={handleManualRefresh} 
                        disabled={isRefreshing}
                        className={`transition-all text-base p-1.5 rounded-xl cursor-pointer border shadow-xs flex items-center justify-center hover:-translate-y-0.5 active:translate-y-0 ${
                          theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`} 
                        title="Refresh data"
                      >
                        <span className={`inline-block ${isRefreshing ? 'animate-spin' : ''}`}>🔄</span>
                      </button>
                    </div>
                    
                    {/* អា ៣ ហ្នឹងតម្រៀបជាជួរតែមួយ (រត់លើ Desktop ប៉ុណ្ណោះ លាក់លើ Mobile) */}
                    <div className="hidden sm:flex items-center gap-2">
                      <span className={`text-[12px] font-medium hidden md:inline ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>Updated just now</span>
                      <button className={`font-semibold py-2 px-3.5 rounded-xl border text-xs transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0 ${theme === 'dark' ? 'bg-[#1C2128] hover:bg-[#4E4F50] text-slate-200 border-slate-600' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'}`}>Discard drafts</button>
                      <button className="btn-futuristic btn-shimmer py-2 px-4 rounded-xl text-xs cursor-pointer shadow-md">
                        <span className="relative z-10">Review & publish</span>
                      </button>
                    </div>
                  </div>

                </div>
                

                {/* ========================================================= */}
                {/* 🌟 ផ្ទាំង Tab ទាំង ៣៖ បែងចែកដាច់ពីគ្នារវាង Website និង Mobile App ១០០% */}
                {/* ========================================================= */}

                {/* 1. សម្រាប់ WEBSITE (បង្ហាញចំនួន Selected ត្រឹមត្រូវតាមចំនួនจริง និងមានប៊ូតុង AI Audit ក្នុង Tab Ads) */}
                <div className={`sticky top-[122px] md:top-[69px] z-30 px-3 pt-2 border-b hidden md:flex flex-col sm:flex-row justify-between items-start sm:items-end text-[13px] select-none gap-2 transition-colors shadow-sm ${
                  theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-[#F5F6F8] border-slate-200 text-slate-700'
                }`}>
                  
                  {/* ផ្នែកខាងឆ្វេង៖ Tabs ទាំង ៣ */}
                  <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 custom-scrollbar">
                    
                    {/* Tab: Campaigns */}
                    <div className={`flex items-center gap-1.5 px-3 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer shrink-0 ${
                      activeManageTab === 'CAMPAIGNS' 
                        ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                        : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                    }`}>
                      <button onClick={() => { setActiveManageTab('CAMPAIGNS'); localStorage.setItem('activeManageTab', 'CAMPAIGNS'); }} className="flex items-center gap-1.5 cursor-pointer">
                        <span className="text-blue-500 font-bold">📁</span> 
                        <span>
                          Campaigns
                          {selectedCampaigns.filter((id: any) => campaignsList.some((c: any) => c.id === id)).length === 0 && campaignsList.length > 0 && ` (${campaignsList.length})`}
                        </span>
                      </button>
                      {selectedCampaigns.filter((id: any) => campaignsList.some((c: any) => c.id === id)).length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-[#1877F2] text-white rounded-full text-[11px] font-bold flex items-center gap-1 shadow-xs">
                          {selectedCampaigns.filter((id: any) => campaignsList.some((c: any) => c.id === id)).length} selected
                          <span onClick={(e) => { e.stopPropagation(); handleEditCampaign(); }} className="hover:text-blue-200 cursor-pointer underline">Edit</span>
                        </span>
                      )}
                    </div>

                    {/* Tab: Ad sets (បង្ហាញចំនួន Selected តែពេលមានមែនទែន) */}
                    <div className={`flex items-center gap-1.5 px-3 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer shrink-0 ${
                      activeManageTab === 'ADSETS' 
                        ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                        : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                    }`}>
                      <button onClick={() => { setActiveManageTab('ADSETS'); localStorage.setItem('activeManageTab', 'ADSETS'); }} className="flex items-center gap-1.5 cursor-pointer">
                        <span className="text-indigo-500 font-bold">⊞</span> 
                        <span>
                          Ad sets
                          {selectedAdSets.filter((id: any) => adsetsList.some((a: any) => a.id === id)).length === 0 && adsetsList.length > 0 && ` (${adsetsList.length})`}
                        </span>
                      </button>
                      {selectedAdSets.filter((id: any) => adsetsList.some((a: any) => a.id === id)).length > 0 && (
                        <span className="ml-1 px-2 py-0.5 bg-indigo-600 text-white rounded-full text-[11px] font-bold">
                          {selectedAdSets.filter((id: any) => adsetsList.some((a: any) => a.id === id)).length} selected
                        </span>
                      )}
                    </div>

                    {/* Tab: Ads (បញ្ចូល AI Audit ទៅក្នុងនេះតែមួយ) */}
                    <div className={`flex items-center gap-2 px-3 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer shrink-0 ${
                      activeManageTab === 'ADS' 
                        ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                        : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                    }`}>
                      <button onClick={() => { setActiveManageTab('ADS'); localStorage.setItem('activeManageTab', 'ADS'); }} className="flex items-center gap-1.5 cursor-pointer">
                        <span className="text-sky-500 font-bold">📄</span> 
                        <span>
                          Ads
                          {selectedAds.filter((id: any) => adsList.some((a: any) => a.id === id)).length === 0 && adsList.length > 0 && ` (${adsList.length})`}
                        </span>
                      </button>

                      {selectedAds.filter((id: any) => adsList.some((a: any) => a.id === id)).length > 0 && (
                        <span className="px-2 py-0.5 bg-sky-600 text-white rounded-full text-[11px] font-bold">
                          {selectedAds.filter((id: any) => adsList.some((a: any) => a.id === id)).length} selected
                        </span>
                      )}

                      {/* ខណ្ឌបន្ទាត់បញ្ឈរតូចមួយ ដើម្បីឱ្យមើលទៅស្អាត */}
                      <div className="w-px h-4 bg-slate-300 dark:bg-slate-600 mx-0.5"></div>

                      {/* ប៊ូតុង AI Audit ស្ថិតក្នុងប្រអប់ Tab Ads តែមួយ */}
                      <button 
                        type="button"
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          setActiveManageTab('ADS'); 
                          localStorage.setItem('activeManageTab', 'ADS'); 
                        }}
                        className="btn-futuristic-indigo btn-shimmer inline-flex items-center gap-1 px-3 py-1 text-white font-bold rounded-lg text-[11px] shadow-sm cursor-pointer"
                      >
                        <span className="relative z-10 flex items-center gap-1">
                          <span>✨</span> <span>AI Audit</span>
                        </span>
                      </button>
                    </div>

                  </div>

                  {/* ផ្នែកខាងស្តាំ៖ Columns និង Breakdown */}
                  <div className="hidden sm:flex gap-2 pb-1.5 w-full sm:w-auto justify-end">
                    <button className={`flex items-center gap-1.5 border px-2.5 py-1 rounded text-[12px] font-semibold shadow-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Columns: Performance ▼</button>
                    <button className={`flex items-center gap-1.5 border px-2.5 py-1 rounded text-[12px] font-semibold shadow-xs cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>Breakdown ▼</button>
                  </div>

                </div>


                {/* 2. សម្រាប់ MOBILE APP (ទម្រង់ Grid ៣ ស្មើគ្នា ដាច់ដោយឡែកពី Website) */}
                <div className={`sticky top-[122px] md:top-[69px] z-30 px-3 pt-2 border-b grid md:hidden grid-cols-3 gap-2 text-[13px] select-none transition-colors shadow-sm ${
                  theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-300' : 'bg-[#F5F6F8] border-slate-200 text-slate-700'
                }`}>
                  
                  {/* Mobile Tab: Campaigns */}
                  <div className={`flex items-center justify-center gap-1 px-1 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer text-center ${
                    activeManageTab === 'CAMPAIGNS' 
                      ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                      : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                  }`}>
                    <button onClick={() => { setActiveManageTab('CAMPAIGNS'); localStorage.setItem('activeManageTab', 'CAMPAIGNS'); }} className="flex items-center justify-center gap-1 cursor-pointer truncate w-full text-[11.5px]">
                      <span className="text-blue-500 font-bold shrink-0">📁</span> 
                      <span className="truncate">Campaigns{campaignsList.length > 0 ? ` (${campaignsList.length})` : ''}</span>
                    </button>
                  </div>

                  {/* Mobile Tab: Ad sets */}
                  <div className={`flex items-center justify-center gap-1 px-1 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer text-center ${
                    activeManageTab === 'ADSETS' 
                      ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                      : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                  }`}>
                    <button onClick={() => { setActiveManageTab('ADSETS'); localStorage.setItem('activeManageTab', 'ADSETS'); }} className="flex items-center justify-center gap-1 cursor-pointer truncate w-full text-[11.5px]">
                      <span className="text-indigo-500 font-bold shrink-0">⊞</span> 
                      <span className="truncate">Ad sets{adsetsList.length > 0 ? ` (${adsetsList.length})` : ''}</span>
                    </button>
                  </div>

                  {/* Mobile Tab: Ads AI */}
                  <div className={`flex items-center justify-center gap-1 px-1 py-2 border-t border-l border-r rounded-t-md transition cursor-pointer text-center ${
                    activeManageTab === 'ADS' 
                      ? (theme === 'dark' ? 'bg-[#0D1117] border-slate-700 border-b-[#0D1117] font-bold text-white -mb-[1px] shadow-sm' : 'bg-white border-slate-300 border-b-white font-bold text-slate-900 -mb-[1px] shadow-sm') 
                      : (theme === 'dark' ? 'border-transparent hover:bg-[#1C2128]' : 'border-transparent hover:bg-slate-200/60')
                  }`}>
                    <button onClick={() => { setActiveManageTab('ADS'); localStorage.setItem('activeManageTab', 'ADS'); }} className="flex items-center justify-center gap-1 cursor-pointer truncate w-full text-[11.5px]">
                      <span className="text-purple-600 font-bold shrink-0">✨</span> 
                      <span className="truncate">Ads <span className="text-purple-600 font-extrabold text-[10.5px]">AI</span>{adsList.length > 0 ? ` (${adsList.length})` : ''}</span>
                    </button>
                  </div>

                </div>

                {/* 🌟 តារាងទិន្នន័យ (មានរុំដោយ overflow-x-auto ធានាមិនបែកប្លង់ទូរសព្ទ) */}
                <div className={`flex-1 overflow-x-auto relative transition-colors h-[500px] lg:h-[calc(100vh-230px)] custom-scrollbar ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                  {loadingCampaigns && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center z-30 ${theme === 'dark' ? 'bg-[#0D1117]/80' : 'bg-white/80'}`}>
                      <div className="w-8 h-8 border-4 border-[#1877F2]/20 border-t-[#1877F2] rounded-full animate-spin mb-4"></div>
                      <p className={`font-bold text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Loading data...</p>
                    </div>
                  )}
                {/* ========================================================= */}
                {/* 1. TABLE: CAMPAIGNS */}
                {/* ========================================================= */}
                {activeManageTab === 'CAMPAIGNS' && (
                <div className="w-full h-full flex flex-col justify-between min-w-full">
                  <div className="w-full overflow-x-auto flex-1 custom-scrollbar">
                    <table className="w-full text-left border-collapse min-w-[1650px]">
                      <thead className={`sticky top-0 z-20 shadow-[0_1px_0_0_rgba(0,0,0,0.1)] ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-[#F5F6F8] text-[#65676B]'}`}>
                        <tr className="text-[12px]">
                          <th className={`p-3 border-r w-10 text-center ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                            <input 
                              type="checkbox" 
                              onChange={(e) => {
                                if (e.target.checked) setSelectedCampaigns(campaignsList.map((c: any) => c.id));
                                else setSelectedCampaigns([]);
                              }}
                              checked={campaignsList.length > 0 && selectedCampaigns.length === campaignsList.length}
                              className={`w-3.5 h-3.5 rounded cursor-pointer accent-[#1877F2] ${theme === 'dark' ? 'border-slate-600' : 'border-slate-300'}`} 
                            />
                          </th>
                          <th className={`p-3 border-r w-16 text-center font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Off / On</th>
                          <th onClick={() => handleSort('name')} className={`p-3 border-r min-w-[280px] font-bold cursor-pointer transition select-none ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128] hover:bg-[#4E4F50] text-slate-200' : 'border-slate-200 bg-[#ECEEF2] hover:bg-[#DEE1E6] text-slate-800'}`}>
                            <div className="flex items-center justify-between"><span>Campaign</span><span>{sortField === 'name' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('status')} className={`p-3 border-r min-w-[120px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Delivery</span><span>{sortField === 'status' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th className={`p-3 border-r min-w-[140px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Actions</th>
                          <th onClick={() => handleSort('results')} className={`p-3 border-r min-w-[150px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Results</span><span>{sortField === 'results' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('cpa')} className={`p-3 border-r min-w-[140px] font-bold cursor-pointer select-none transition ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between gap-2"><span>Cost per result</span><span>{sortField === 'cpa' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          
                          {/* 🌟 ជួរឈរថ្មី៖ បង្ហាញការវាយតម្លៃ AI លើកម្រិត CPA */}
                          <th onClick={() => handleSort('ai_cpa')} className={`p-3 border-r min-w-[175px] font-bold text-blue-600 dark:text-blue-400 cursor-pointer select-none transition ${theme === 'dark' ? 'border-slate-700 bg-blue-950/20 hover:bg-blue-950/40' : 'border-slate-200 bg-blue-50/50 hover:bg-blue-100/70'}`}>
                            <div className="flex items-center justify-between gap-2"><span className="whitespace-nowrap">ការវាយតម្លៃ AI (CPA)</span><span>{sortField === 'ai_cpa' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>

                          <th onClick={() => handleSort('budget')} className={`p-3 border-r min-w-[100px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Budget</span><span>{sortField === 'budget' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('spend')} className={`p-3 border-r min-w-[120px] font-bold cursor-pointer transition ${theme === 'dark' ? 'border-slate-700 bg-[#1C2128] hover:bg-[#4E4F50] text-slate-200' : 'border-slate-200 bg-slate-100 hover:bg-slate-200 text-slate-900'}`}>
                            <div className="flex items-center justify-between"><span>Amount spent</span><span>{sortField === 'spend' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('impressions')} className={`p-3 border-r min-w-[100px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Impressions</span><span>{sortField === 'impressions' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th onClick={() => handleSort('reach')} className={`p-3 border-r min-w-[100px] font-bold cursor-pointer select-none ${theme === 'dark' ? 'border-slate-700 hover:bg-[#1C2128]' : 'border-slate-200 hover:bg-slate-200'}`}>
                            <div className="flex items-center justify-between"><span>Reach</span><span>{sortField === 'reach' ? (sortDirection === 'asc' ? '↑' : '↓') : '↕'}</span></div>
                          </th>
                          <th className="p-3 min-w-[100px] font-bold">Ends</th>
                        </tr>
                      </thead>
                      <tbody className={`text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                        {campaignsList.length === 0 && !loadingCampaigns ? (
                          <tr>
                            <td colSpan={13} className={`p-10 text-center font-medium ${theme === 'dark' ? 'bg-[#0D1117] text-slate-500' : 'bg-slate-50 text-slate-500'}`}>No campaigns found.</td>
                          </tr>
                        ) : (
                          campaignsList.slice(0, visibleCampaigns).map((c: any) => {
                            const ins = getInsights(c);
                            const results = getResults(ins, c.objective); 
                            const spend = ins ? ins.spend : null;
                            const cpa = (results !== "-" && spend && Number(results) > 0) ? (Number(spend) / Number(results)) : null;
                            const isSelected = selectedCampaigns.includes(c.id);
                            const isHighlighted = highlightedCampaignId === String(c.id);

                            return (
                              <tr
                                key={c.id}
                                id={`campaign-row-${c.id}`}
                                className={`border-b transition-all duration-300 group min-h-[48px] ${
                                  isHighlighted
                                    ? 'bg-amber-100/90 dark:bg-amber-900/40 ring-2 ring-inset ring-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.35)]'
                                    : theme === 'dark'
                                    ? (isSelected ? 'bg-blue-900/30 border-slate-700' : 'border-slate-700 hover:bg-[#1C2128]')
                                    : (isSelected ? 'bg-[#EBF5FF] border-slate-200' : 'border-slate-200 hover:bg-[#F0F2F5]')
                                }`}
                              >
                                <td className={`p-3 border-r text-center align-middle w-10 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <input 
                                    type="checkbox" 
                                    checked={selectedCampaigns.includes(c.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedCampaigns([...selectedCampaigns, c.id]);
                                      } else {
                                        setSelectedCampaigns(selectedCampaigns.filter((id: any) => id !== c.id));
                                      }
                                    }}
                                    className="w-3.5 h-3.5 rounded border-slate-300 cursor-pointer accent-[#1877F2]" 
                                  />
                                </td>
                                
                                <td className={`p-3 border-r text-center align-middle w-16 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div onClick={() => handleToggleStatus(c.id, c.status)} className={`w-8 h-4 rounded-full mx-auto relative cursor-pointer ${c.status === 'ACTIVE' ? 'bg-[#1877F2]' : 'bg-[#BCC0C4]'}`}>
                                    <div className={`w-3.5 h-3.5 bg-white rounded-full absolute top-[1px] shadow-xs transition-all ${c.status === 'ACTIVE' ? 'right-[2px]' : 'left-[2px]'}`}></div>
                                  </div>
                                </td>

                                {/* Campaign Name & Quick Edit */}
                                <td className={`p-3 border-r align-middle min-w-[280px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {editingCampaignNameId === c.id ? (
                                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                      <input 
                                        type="text" 
                                        defaultValue={c.name}
                                        id={`campNameInput_${c.id}`}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            (document.getElementById(`campNameSaveBtn_${c.id}`) as HTMLButtonElement)?.click();
                                          } else if (e.key === 'Escape') {
                                            setEditingCampaignNameId(null);
                                          }
                                        }}
                                        className="w-full px-2 py-1 text-xs border border-blue-400 rounded font-bold text-blue-600 bg-white dark:bg-[#1C2128] outline-none focus:ring-2 focus:ring-blue-500/30"
                                        autoFocus
                                      />
                                      <button 
                                        id={`campNameSaveBtn_${c.id}`}
                                        onClick={async () => {
                                          const val = (document.getElementById(`campNameInput_${c.id}`) as HTMLInputElement)?.value?.trim();
                                          if (!val) return;
                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/campaigns', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ campaignId: c.id, name: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            if (data.success) {
                                              showToast("✅ បានកែប្រែឈ្មោះ Campaign ដោយជោគជ័យ!", "success");
                                              setEditingCampaignNameId(null);
                                              fetchCampaigns();
                                            } else {
                                              alert("❌ បរាជ័យ: " + data.error);
                                            }
                                          } catch(err: any) {
                                            alert("❌ Error: " + err.message);
                                          }
                                        }}
                                        className="text-white bg-emerald-600 hover:bg-emerald-700 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                        title="Save"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        onClick={() => setEditingCampaignNameId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                        title="Cancel"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-col">
                                      <div className="flex items-center gap-1.5 min-w-0 group/campname">
                                        <span 
                                          onClick={() => {
                                            setSelectedCampaigns([c.id]);
                                            setActiveManageTab('ADSETS');
                                            localStorage.setItem('activeManageTab', 'ADSETS');
                                          }} 
                                          className="text-[#1877F2] font-semibold cursor-pointer hover:underline truncate max-w-[235px] block"
                                          title={c.name}
                                        >
                                          {c.name}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingCampaignNameId(c.id);
                                          }}
                                          className="opacity-100 md:opacity-0 md:group-hover/campname:opacity-100 focus:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded shrink-0 cursor-pointer"
                                          title={lang === 'kh' ? 'កែប្រែឈ្មោះ Campaign' : 'Edit Campaign Name'}
                                          aria-label={lang === 'kh' ? 'កែប្រែឈ្មោះ Campaign' : 'Edit Campaign Name'}
                                        >
                                          ✏️
                                        </button>
                                      </div>
                                      
                                      {/* 🌟 ប៊ូតុងបង្ហាញជាប់នៅខាងក្រោមឈ្មោះ ស្អាតដូចក្នុងរូប */}
                                      <div className="flex items-center gap-1.5 text-[12px] font-medium mt-1">
                                        <span onClick={(e) => { e.stopPropagation(); handleOpenFullEditModal('CAMPAIGN', c.id); }} className="text-[#1877F2] hover:underline cursor-pointer" title={lang === 'kh' ? 'កែប្រែ Campaign' : 'Edit Campaign'}>Edit</span>
                                        <span className="text-slate-400">|</span>
                                        <span onClick={() => { setSelectedCampaigns([c.id]); handleDuplicate(); }} className="text-[#1877F2] hover:underline cursor-pointer">Duplicate</span>
                                        <span className="text-slate-400">|</span>
                                        <span 
                                          onClick={() => {
                                            setItemToDeleteData({
                                              id: c.id,
                                              name: c.name || 'Campaign',
                                              type: 'CAMPAIGN',
                                              typeLabel: 'Campaign',
                                              items: [{ id: c.id, name: c.name || 'Campaign' }]
                                            });
                                            setIsCustomDeleteModalOpen(true);
                                          }} 
                                          className="text-[#1877F2] hover:underline cursor-pointer font-medium"
                                        >
                                          Delete
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </td>

                                {/* Delivery (បង្ហាញស្ថានភាពពិតពី Ad ខាងក្នុង: In review / Processing / Active / Paused) */}
                                <td className={`p-3 border-r align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {renderDeliveryBadge(resolveCampaignDeliveryStatus(c, adsList))}
                                </td>

                                <td className={`p-3 border-r align-middle min-w-[140px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <span className={`text-[11px] border px-2 py-0.5 rounded-full font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400 border-slate-600' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>2 recommendations</span>
                                </td>

                                <td className={`p-3 border-r text-right align-middle min-w-[150px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{results === "-" ? "-" : formatNumber(results)}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">{c.objective === 'OUTCOME_ENGAGEMENT' ? 'Messaging Conversations' : 'Results'}</div>
                                </td>

                                <td className={`p-3 border-r text-right align-middle min-w-[120px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{cpa ? "$" + cpa.toFixed(2) : "-"}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">Per Conversation</div>
                                </td>

                                <td className={`p-3 border-r align-middle min-w-[150px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {cpa !== null ? getCpaBadge(cpa) : <span className="text-slate-400 text-xs">-</span>}
                                </td>

                                {/* Budget */}
                                <td className={`p-3 border-r text-right align-middle text-slate-500 relative group/budget ${theme === 'dark' ? 'border-slate-700 text-slate-300' : 'border-slate-200 text-slate-700'}`}>
                                  {editingBudgetId === c.id ? (
                                    <div className="flex items-center justify-end gap-1">
                                      <input 
                                        type="number" 
                                        step="0.5"
                                        defaultValue={c.daily_budget ? Number(c.daily_budget)/100 : (c.lifetime_budget ? Number(c.lifetime_budget)/100 : 5)}
                                        id={`budgetInput_${c.id}`}
                                        className="w-20 px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                        autoFocus
                                      />
                                      <button 
                                        onClick={async () => {
                                          const val = (document.getElementById(`budgetInput_${c.id}`) as HTMLInputElement)?.value;
                                          if (!val) return;
                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/campaigns', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ campaignId: c.id, budget: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            if (data.success) {
                                              showToast("✅ បានកែប្រែថវិកា Campaign ដោយជោគជ័យ!", "success");
                                              setEditingBudgetId(null);
                                              fetchCampaigns();
                                            } else {
                                              alert("❌ បរាជ័យ: " + data.error);
                                            }
                                          } catch(err: any) {
                                            alert("❌ Error: " + err.message);
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        onClick={() => setEditingBudgetId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-end gap-2">
                                      <div>
                                        {c.daily_budget ? (
                                          <><div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{formatCurrency(c.daily_budget)}</div><div className="text-[10px] uppercase text-slate-400">Daily</div></>
                                        ) : c.lifetime_budget ? (
                                          <><div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{formatCurrency(c.lifetime_budget)}</div><div className="text-[10px] uppercase text-slate-400">Lifetime</div></>
                                        ) : (
                                          <div className="text-[11px] text-slate-400 italic">Using ad set budget</div>
                                        )}
                                      </div>
                                      {/* 🌟 ដក opacity-0 ចេញ ជំនួសដោយ opacity-100 md:opacity-0 ដើម្បីឱ្យវាបង្ហាញជាប់លើ Mobile */}
                                      <button 
                                        onClick={() => setEditingBudgetId(c.id)}
                                        className="opacity-100 md:opacity-0 md:group-hover/budget:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                        title="Quick Edit Budget"
                                      >
                                        ✏️
                                      </button>
                                    </div>
                                  )}
                                </td>

                                <td className={`p-3 border-r text-right font-black align-middle min-w-[120px] tabular-nums tracking-tight text-[13px] ${theme === 'dark' ? 'border-slate-700 bg-rose-950/20 text-rose-400' : 'border-slate-200 bg-rose-50/40 text-rose-600'}`}>
                                  {spend ? "$" + Number(spend).toFixed(2) : "$0.00"}
                                </td>

                                <td className={`p-3 border-r text-right align-middle min-w-[100px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.impressions)}</td>
                                <td className={`p-3 border-r text-right align-middle min-w-[100px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.reach)}</td>
                                
                                {/* 🌟 Ends Column (Inline Quick Edit សម្រាប់ Campaigns - ប្រើ State ផ្ទាល់ ធានាដេញចាប់តម្លៃបាន ១០០%) */}
                                <td className={`p-3 border-r text-left align-middle text-slate-500 relative group/campend ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {editingAdSetEndTimeId === c.id ? (
                                    <div className="flex items-center gap-1">
                                      <input 
                                        type="datetime-local" 
                                        defaultValue={c.stop_time ? new Date(c.stop_time).toISOString().slice(0, 16) : ''}
                                        id={`campEndTimeInput_${c.id}`}
                                        onChange={(e) => {
                                          // រក្សាទុកតម្លៃដែលបានជ្រើសរើសចូលក្នុង Element ផ្ទាល់ដើម្បីងាយស្រួលទាញយក
                                          (e.target as HTMLInputElement).setAttribute('data-val', e.target.value);
                                        }}
                                        className="px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                        autoFocus
                                      />
                                      <button 
                                        type="button"
                                        onClick={async (e) => {
                                          // 🌟 ផ្អាកកុំឱ្យព្រឹត្តិការណ៍ចុចរត់ទៅប៉ះពាល់ជួរតារាងផ្សេងទៀត
                                          e.stopPropagation();

                                          const inputEl = document.getElementById(`campEndTimeInput_${c.id}`) as HTMLInputElement;
                                          const val = inputEl ? (inputEl.value || inputEl.getAttribute('data-val')) : '';
                                          
                                          if (!val) {
                                            setCustomAlert({
                                              title: "សេចក្តីជូនដំណឹង",
                                              message: "⚠️ សូមជ្រើសរើសកាលបរិច្ឆេទជាមុនសិន!"
                                            });
                                            return;
                                          }

                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/campaigns', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ campaignId: c.id, stopTime: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            
                                                if (data.success) {
                                            showToast("✅ បានកែប្រែពេលវេលាបញ្ចប់ Campaign ដោយជោគជ័យ!", "success");
                                            setEditingAdSetEndTimeId(null);
                                            fetchCampaigns();
                                          } else {
                                            // 🌟 បម្លែងសារ Error របស់ Facebook ឱ្យទៅជាភាសាខ្មែរនៅទីនេះផ្ទាល់តែម្ដង
                                            let errMsg = data.error || "មានបញ្ហាកើតឡើង សូមព្យាយាមម្ដងទៀត";
                                            
                                            if (errMsg.includes("too far in the future") || errMsg.includes("one year")) {
                                              errMsg = "⚠️ កាលបរិច្ឆេទបញ្ចប់ (End Date) មិនអាចកំណត់លើសពី ១ ឆ្នាំ ាប់ពីថ្ងៃនេះបានទេ។ សូមជ្រើសរើសថ្ងៃខែឆ្នាំក្រោម ១ ឆ្នាំ។";
                                            } else if (errMsg.includes("The post you selected")) {
                                              errMsg = "⚠️ Post ដែលបានជ្រើសរើសសម្រាប់ការផ្សាយនេះ មិនអាចរកឃើញ ឬគ្មានសិទ្ធិប្រើប្រាស់ទេ។";
                                            }

                                            alert(errMsg);
                                          }
                                          } catch(err: any) {
                                            setCustomAlert({
                                              title: "សេចក្តីជូនដំណឹង",
                                              message: "❌ Error: " + err.message
                                            });
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-2 py-1 rounded text-xs font-bold cursor-pointer hover:bg-emerald-700 transition"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        type="button"
                                        onClick={() => setEditingAdSetEndTimeId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2">
                                      <div>
                                        {c.stop_time ? (
                                          <span>{new Date(c.stop_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                        ) : (
                                          <span className="text-slate-500">Ongoing</span>
                                        )}
                                      </div>

                                      {c.stop_time && (
                                        <button 
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setEditingAdSetEndTimeId(c.id);
                                          }}
                                          // 👇 កែប្រែបន្ទាត់នេះ
                                          className="opacity-100 md:opacity-0 md:group-hover/adsetend:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                          title="Quick Edit End Time"
                                        >
                                          ✏️
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                        {campaignsList.length > visibleCampaigns && (
                          <tr>
                            <td colSpan={13} className="p-4 text-center">
                              <button
                                type="button"
                                onClick={() => setVisibleCampaigns((prev) => prev + PAGE_SIZE)}
                                className={`px-5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shadow-xs ${
                                  theme === 'dark'
                                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                                }`}
                              >
                                {lang === 'kh'
                                  ? `ផ្ទុកបន្ថែម +${Math.min(PAGE_SIZE, campaignsList.length - visibleCampaigns)} Campaigns (កំពុងបង្ហាញ ${visibleCampaigns} / ${campaignsList.length})`
                                  : `Load more +${Math.min(PAGE_SIZE, campaignsList.length - visibleCampaigns)} Campaigns (showing ${visibleCampaigns} / ${campaignsList.length})`}
                              </button>
                            </td>
                          </tr>
                        )}
                      </tbody>


                        {/* 🌟 Footer បូកសរុប (បានតម្រឹមបន្ថែម ១ ជួរឈរ សម្រាប់ CPA Status ឱ្យស្មើគ្នា ១០០%) */}
                        <tfoot className={`sticky bottom-0 z-20 font-bold text-[13px] border-t-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-[#F5F6F8] border-slate-300 text-slate-900'}`}>
                          <tr>
                            <td colSpan={5} className="p-3 border-r border-slate-300 dark:border-slate-700">
                              <div className="flex items-center gap-2">
                                <span className="bg-blue-600 text-white text-[11px] px-2 py-0.5 rounded">Results</span>
                                <span>From {campaignsList.length} campaigns</span>
                              </div>
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatNumber(campaignsList.reduce((acc: any, c: any) => {
                                const res = getResults(getInsights(c), c.objective);
                                return acc + (res !== "-" ? Number(res) : 0);
                              }, 0))}
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                            <td className="p-3 border-r text-center border-slate-300 dark:border-slate-700">-</td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatCurrency(campaignsList.reduce((acc: any, c: any) => {
                                const bgt = c.daily_budget || c.lifetime_budget || 0;
                                return acc + Number(bgt);
                              }, 0))}
                            </td>
                            <td className="p-3 border-r text-right font-black text-blue-600 dark:text-blue-400 border-slate-300 dark:border-slate-700">
                              {formatCurrency(campaignsList.reduce((acc: any, c: any) => {
                                const ins = getInsights(c);
                                return acc + (ins?.spend ? Number(ins.spend) : 0);
                              }, 0) * 100)}
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatNumber(campaignsList.reduce((acc: any, c: any) => acc + Number(getInsights(c)?.impressions || 0), 0))}
                            </td>
                            <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                              {formatNumber(campaignsList.reduce((acc: any, c: any) => acc + Number(getInsights(c)?.reach || 0), 0))}
                            </td>
                            <td className="p-3">-</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                )}

                  {/* ========================================================= */}
                  {/* 2. TABLE: AD SETS */}
                  {/* ========================================================= */}
                  {activeManageTab === 'ADSETS' && (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[1800px]">
                      <thead className={`sticky top-0 z-20 shadow-[0_1px_0_0_rgba(0,0,0,0.1)] ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-[#F5F6F8] text-[#65676B]'}`}>
                        <tr className="text-[12px] uppercase">
                          <th className={`p-3 border-r w-10 text-center ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                            <input 
                              type="checkbox" 
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedAdSets(adsetsList.map((a: any) => a.id));
                                } else {
                                  setSelectedAdSets([]);
                                }
                              }}
                              checked={adsetsList.length > 0 && selectedAdSets.length === adsetsList.length}
                              className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                            />
                          </th>
                          <th className={`p-3 border-r w-16 text-center font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Off / On</th>
                          <th className={`p-3 border-r min-w-[250px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Ad set name</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Delivery</th>
                          <th className={`p-3 border-r min-w-[140px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Results</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Cost per result</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Budget</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Amount spent</th>
                          <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Impressions</th>
                          <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Reach</th>
                          <th className={`p-3 border-r min-w-[130px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Total messaging...</th>
                          <th className={`p-3 border-r min-w-[130px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>New messaging...</th>
                          <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Ends</th>
                          <th className={`p-3 border-r min-w-[130px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Bid strategy</th>
                          <th className="p-3 min-w-[150px] font-bold">Last significant edit</th>
                        </tr>
                      </thead>
                      <tbody className={`text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                        {loadingAdsets ? (
                          <tr><td colSpan={15} className="p-10 text-center text-slate-500">កំពុងទាញយកបញ្ជី Ad Sets...</td></tr>
                        ) : adsetsList.length === 0 ? (
                          <tr><td colSpan={15} className="p-10 text-center text-slate-500">រកមិនឃើញ Ad Sets ក្រោម Campaign នេះទេ</td></tr>
                        ) : (
                          adsetsList.slice(0, visibleAdSets).map((adset: any) => {
                            const ins = getInsights(adset);
                            const parentCamp = campaignsList.find((c: any) => c.id === selectedCampaigns[0]);
                            const objective = parentCamp?.objective || 'OUTCOME_ENGAGEMENT';
                            const results = getResults(ins, objective);
                            const spend = ins ? ins.spend : null;
                            const cpa = (results !== "-" && spend && Number(results) > 0) ? (Number(spend) / Number(results)) : null;

                            let totalMsg = "-";
                            let newMsg = "-";
                            if (ins && ins.actions) {
                              const tMsgObj = ins.actions.find((a: any) => a.action_type === 'onsite_conversion.messaging_conversation_started_7d');
                              const nMsgObj = ins.actions.find((a: any) => a.action_type === 'onsite_conversion.messaging_first_reply');
                              if (tMsgObj) totalMsg = tMsgObj.value;
                              if (nMsgObj) newMsg = nMsgObj.value;
                            }

                            const bidStrategy = adset.bid_strategy ? adset.bid_strategy.replace(/_/g, ' ').toLowerCase() : 'Highest volume';
                            const lastEditDate = adset.updated_time ? new Date(adset.updated_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-';
                            const endDate = adset.end_time ? new Date(adset.end_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Ongoing';

                            return (
                              <tr key={adset.id} className={`border-b transition min-h-[48px] ${theme === 'dark' ? (selectedAdSets.includes(adset.id) ? 'bg-blue-900/30 border-slate-700' : 'border-slate-700 hover:bg-[#1C2128]') : (selectedAdSets.includes(adset.id) ? 'bg-[#EBF5FF] border-slate-200' : 'border-slate-200 hover:bg-slate-50')}`}>
                                <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <input 
                                    type="checkbox" 
                                    checked={selectedAdSets.includes(adset.id)}
                                    onChange={(e) => {
                                      if (e.target.checked) {
                                        setSelectedAdSets([...selectedAdSets, adset.id]);
                                      } else {
                                        setSelectedAdSets(selectedAdSets.filter((id: any) => id !== adset.id));
                                      }
                                    }}
                                    className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                                  />
                                </td>
                                <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div 
                                    onClick={async () => {
                                      const newStatus = adset.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
                                      
                                      // 1. Update មុខងារបង្ហាញលើ UI ទុកមុនភ្លាមៗឱ្យរហ័ស
                                      setAdsetsList((prev: any) => prev.map((a: any) => a.id === adset.id ? { ...a, status: newStatus, effective_status: newStatus } : a));

                                      try {
                                        const token = isFbConnected ? 'server' : '';
                                        const res = await authFetch('/api/adsets', {
                                          method: 'PUT',
                                          headers: { 'Content-Type': 'application/json' },
                                          body: JSON.stringify({ 
                                            id: adset.id, 
                                            status: newStatus,
                                            access_token: token 
                                          })
                                        });
                                        const data = await res.json();
                                        if (data.success) {
                                          showToast(`✅ បាន${newStatus === 'ACTIVE' ? 'បើក (Active)' : 'បិទ (Paused)'} Ad Set ដោយជោគជ័យ!`, "success");
                                        } else {
                                          alert("❌ បរាជ័យក្នុងការប្ដូរ Status របស់ Ad Set: " + data.error);
                                          fetchAdsets(); // ទាញយកទិន្នន័យដើមមកវិញបើមាន Error
                                        }
                                      } catch (error: any) {
                                        alert("❌ Error: " + error.message);
                                        fetchAdsets();
                                      }
                                    }}
                                    className={`w-8 h-4 rounded-full mx-auto relative cursor-pointer transition-colors ${adset.status === 'ACTIVE' ? 'bg-[#1877F2]' : 'bg-[#BCC0C4]'}`}
                                  >
                                    <div className={`w-3.5 h-3.5 bg-white rounded-full absolute top-[1px] transition-all ${adset.status === 'ACTIVE' ? 'right-[2px]' : 'left-[2px]'}`}></div>
                                  </div>
                                </td>

                                {/* 🌟 ទីតាំងដាក់កូដ Quick Edit Ad Set Name ដ៏ត្រឹមត្រូវ */}
                                  <td className={`p-3 border-r font-semibold text-[#1877F2] relative group/adsetname align-middle min-w-[250px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {editingAdSetNameId === adset.id ? (
                                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                        <input 
                                          type="text" 
                                          defaultValue={adset.name}
                                          id={`adsetNameInput_${adset.id}`}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              (document.getElementById(`adsetNameSaveBtn_${adset.id}`) as HTMLButtonElement)?.click();
                                            } else if (e.key === 'Escape') {
                                              setEditingAdSetNameId(null);
                                            }
                                          }}
                                          className="w-full px-2 py-1 text-xs border border-blue-400 rounded font-bold text-blue-600 bg-white dark:bg-[#1C2128] outline-none focus:ring-2 focus:ring-blue-500/30"
                                          autoFocus
                                        />
                                        <button 
                                          id={`adsetNameSaveBtn_${adset.id}`}
                                          onClick={async () => {
                                            const val = (document.getElementById(`adsetNameInput_${adset.id}`) as HTMLInputElement)?.value?.trim();
                                            if (!val) return;
                                            try {
                                              const token = isFbConnected ? 'server' : '';
                                              const res = await authFetch('/api/adsets', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ adsetId: adset.id, name: val, access_token: token }) 
                                              });
                                              const data = await res.json();
                                              if (data.success) {
                                                showToast("✅ បានកែប្រែឈ្មោះ Ad Set ដោយជោគជ័យ!", "success");
                                                setEditingAdSetNameId(null);
                                                fetchAdsets(); 
                                              } else {
                                                alert("❌ Facebook បដិសេធ: " + data.error);
                                              }
                                            } catch(err: any) {
                                              alert("❌ Error: " + err.message);
                                            }
                                          }}
                                          className="text-white bg-emerald-600 hover:bg-emerald-700 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                          title="Save"
                                        >
                                          ✓
                                        </button>
                                        <button 
                                          onClick={() => setEditingAdSetNameId(null)}
                                          className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                          title="Cancel"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex flex-col">
                                        <div className="flex items-center gap-1.5 min-w-0 group/adsettitle">
                                          <span
                                            className="truncate max-w-[200px] block font-semibold text-slate-800 dark:text-slate-200"
                                            title={adset.name}
                                          >
                                            {adset.name}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setEditingAdSetNameId(adset.id);
                                            }}
                                            className="opacity-100 md:opacity-0 md:group-hover/adsettitle:opacity-100 focus:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded shrink-0 cursor-pointer"
                                            title={lang === 'kh' ? 'កែប្រែឈ្មោះ Ad Set' : 'Edit Ad Set Name'}
                                            aria-label={lang === 'kh' ? 'កែប្រែឈ្មោះ Ad Set' : 'Edit Ad Set Name'}
                                          >
                                            ✏️
                                          </button>
                                        </div>
                                        
                                        {/* 🌟 ប៊ូតុងបង្ហាញជាប់នៅខាងក្រោមឈ្មោះ Ad Set */}
                                        <div className="flex items-center gap-1.5 text-[12px] font-medium mt-1">
                                          <span onClick={(e) => { e.stopPropagation(); handleOpenFullEditModal('ADSET', adset.id); }} className="text-[#1877F2] hover:underline cursor-pointer" title={lang === 'kh' ? 'កែប្រែ Ad Set (Targeting & Placements)' : 'Edit Ad Set'}>Edit</span>
                                          <span className="text-slate-400">|</span>
                                          <span 
                                            onClick={() => {
                                              // 🌟 កំណត់យក Ad Set ID នេះទុកសម្រាប់ Duplicate Ad Set + បង្កើត Ad ថ្មី
                                              setOriginalAdId(adset.id);
                                              setDuplicateAdName(`${adset.name || 'Ad Set'} - Copy`);
                                              setDuplicatePostId(selectedPost || "");
                                              setIsSingleAdDuplicateModalOpen(true);
                                            }} 
                                            className="text-[#1877F2] hover:underline cursor-pointer"
                                          >
                                            Duplicate
                                          </span>
                                          <span className="text-slate-400">|</span>
                                          <span 
                                            onClick={() => {
                                              setItemToDeleteData({ 
                                                id: adset.id, 
                                                name: adset.name || 'Ad Set', 
                                                type: 'ADSET',
                                                typeLabel: 'Ad Set',
                                                items: [{ id: adset.id, name: adset.name || 'Ad Set' }]
                                              });
                                              setIsCustomDeleteModalOpen(true);
                                            }} 
                                            className="text-[#1877F2] hover:underline cursor-pointer font-medium"
                                          >
                                            Delete
                                          </span>
                                        </div>
                                      </div>
                                    )}
                                  </td>

                                <td className={`p-3 border-r align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {renderDeliveryBadge(adset.effective_status || adset.status)}
                                </td>
                                <td className={`p-3 border-r text-right align-middle min-w-[140px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{results === "-" ? "-" : formatNumber(results)}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">{objective === 'OUTCOME_ENGAGEMENT' || objective === 'MESSAGES' ? 'Messaging Conversations' : 'Results'}</div>
                                </td>
                                <td className={`p-3 border-r text-right align-middle min-w-[120px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{cpa ? "$" + cpa.toFixed(2) : "-"}</div>
                                  <div className="text-[10px] text-slate-500 uppercase mt-0.5">Per Result</div>
                                </td>

                                {/* 🌟 Budget (Inline Quick Edit សម្រាប់ Tab Ad Sets) */}
                                <td className={`p-3 border-r text-right align-middle text-slate-500 relative group/adsetbudget ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                {editingAdSetBudgetId === adset.id ? (
                                  <div className="flex items-center justify-end gap-1">
                                    <input 
                                      type="number" 
                                      step="0.5"
                                      defaultValue={adset.daily_budget ? Number(adset.daily_budget)/100 : (adset.lifetime_budget ? Number(adset.lifetime_budget)/100 : 5)}
                                      id={`adsetInput_${adset.id}`}
                                      className="w-20 px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                      autoFocus
                                    />
                                    <button 
                                      onClick={async () => {
                                        const val = (document.getElementById(`adsetInput_${adset.id}`) as HTMLInputElement)?.value;
                                        if (!val) return;
                                        try {
                                          const token = isFbConnected ? 'server' : '';
                                          const res = await authFetch('/api/adsets', {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json' },
                                            body: JSON.stringify({ adsetId: adset.id, budget: val, access_token: token })
                                          });
                                          const data = await res.json();
                                          if (data.success) {
                                            showToast("✅ បានកែប្រែថវិកា Ad Set ដោយជោគជ័យ!", "success");
                                            setEditingAdSetBudgetId(null);
                                            fetchAdsets(); 
                                          } else {
                                            alert("❌ បរាជ័យ: " + data.error);
                                          }
                                        } catch(err: any) {
                                          alert("❌ Error: " + err.message);
                                        }
                                      }}
                                      className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                    >
                                      ✓
                                    </button>
                                    <button 
                                      onClick={() => setEditingAdSetBudgetId(null)}
                                      className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-end gap-2">
                                    <div>
                                      {(() => {
                                        if (adset.daily_budget) {
                                          return <div className="font-semibold">${(Number(adset.daily_budget) / 100).toFixed(2)} Daily</div>;
                                        } else if (adset.lifetime_budget) {
                                          return <div className="font-semibold">${(Number(adset.lifetime_budget) / 100).toFixed(2)} Lifetime</div>;
                                        } else {
                                          return <div className="text-[11px] text-slate-500 italic">Using campaign budget</div>;
                                        }
                                      })()}
                                    </div>
                                    {/* 🌟 ដក opacity-0 ចេញ ជំនួសដោយ opacity-100 md:opacity-0 ដើម្បីឱ្យវាបង្ហាញជាប់លើ Mobile */}
                                    <button 
                                      onClick={() => setEditingAdSetBudgetId(adset.id)}
                                      className="opacity-100 md:opacity-0 md:group-hover/adsetbudget:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                      title="Quick Edit Budget"
                                    >
                                      ✏️
                                    </button>
                                  </div>
                                )}
                                </td>

                                <td className={`p-3 border-r text-right font-black align-middle tabular-nums tracking-tight text-[13px] ${theme === 'dark' ? 'border-slate-700 bg-rose-950/20 text-rose-400' : 'border-slate-200 bg-rose-50/40 text-rose-600'}`}>
                                  ${Number(spend).toFixed(2)}
                                </td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.impressions)}</td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(ins?.reach)}</td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{totalMsg}</td>
                                <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{newMsg}</td>
                                <td className={`p-3 border-r text-[12px] align-middle ${theme === 'dark' ? 'border-slate-700 text-slate-400' : 'border-slate-200 text-slate-600'}`}>{endDate}</td>
                                <td className={`p-3 border-r text-[12px] capitalize align-middle ${theme === 'dark' ? 'border-slate-700 text-slate-400' : 'border-slate-200 text-slate-600'}`}>{bidStrategy}</td>
                                {/* 🌟 Ends Column (Inline Quick Edit សម្រាប់ Ad Sets) */}
                                <td className={`p-3 border-r text-left align-middle text-slate-500 relative group/adsetend ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                  {editingAdSetEndTimeId === adset.id ? (
                                    <div className="flex items-center gap-1">
                                      <input 
                                        type="datetime-local" 
                                        defaultValue={adset.end_time ? new Date(adset.end_time).toISOString().slice(0, 16) : ''}
                                        id={`adsetEndTimeInput_${adset.id}`}
                                        className="px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none w-[130px]"
                                        autoFocus
                                      />
                                      <button 
                                        onClick={async () => {
                                          const val = (document.getElementById(`adsetEndTimeInput_${adset.id}`) as HTMLInputElement)?.value;
                                          if (!val) return;
                                          try {
                                            const token = isFbConnected ? 'server' : '';
                                            const res = await authFetch('/api/adsets', {
                                              method: 'POST',
                                              headers: { 'Content-Type': 'application/json' },
                                              body: JSON.stringify({ adsetId: adset.id, stopTime: val, access_token: token })
                                            });
                                            const data = await res.json();
                                            if (data.success) {
                                              showToast("✅ បានកែប្រែពេលវេលាបញ្ចប់ដោយជោគជ័យ!", "success");
                                              setEditingAdSetEndTimeId(null);
                                              fetchAdsets(); 
                                            } else {
                                              alert("❌ បរាជ័យ: " + data.error);
                                            }
                                          } catch(err: any) {
                                            alert("❌ Error: " + err.message);
                                          }
                                        }}
                                        className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer hover:bg-emerald-700 transition"
                                      >
                                        ✓
                                      </button>
                                      <button 
                                        onClick={() => setEditingAdSetEndTimeId(null)}
                                        className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center justify-between gap-2">
                                      <div>
                                        {adset.end_time ? (
                                          <div className="flex flex-col text-[11px] leading-tight font-medium text-slate-700 dark:text-slate-300">
                                            <span>{new Date(adset.end_time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                          </div>
                                        ) : (
                                          <span className="text-slate-500 text-[11px]">Ongoing</span>
                                        )}
                                      </div>

                                      {/* 🌟 បង្ហាញរូបខ្មៅដៃតែពេលមានថ្ងៃបញ្ចប់ (adset.end_time) ប៉ុណ្ណោះ បើ Ongoing គឺលាក់បាត់ */}
                                      {adset.end_time && (
                                        <button 
                                          onClick={() => setEditingAdSetEndTimeId(adset.id)}
                                          className="opacity-100 md:opacity-0 md:group-hover/adsetend:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                          title="Quick Edit End Time"
                                        >
                                          ✏️
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                        {adsetsList.length > visibleAdSets && (
                          <tr>
                            <td colSpan={15} className="p-4 text-center">
                              <button
                                type="button"
                                onClick={() => setVisibleAdSets((prev) => prev + PAGE_SIZE)}
                                className={`px-5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shadow-xs ${
                                  theme === 'dark'
                                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                                }`}
                              >
                                {lang === 'kh'
                                  ? `ផ្ទុកបន្ថែម +${Math.min(PAGE_SIZE, adsetsList.length - visibleAdSets)} Ad Sets (កំពុងបង្ហាញ ${visibleAdSets} / ${adsetsList.length})`
                                  : `Load more +${Math.min(PAGE_SIZE, adsetsList.length - visibleAdSets)} Ad Sets (showing ${visibleAdSets} / ${adsetsList.length})`}
                              </button>
                            </td>
                          </tr>
                        )}
                      </tbody>
                      
                      {/* 🌟 ដាក់កូដ Total Footer Ad Sets ថ្មីនៅទីនេះ */}
                      <tfoot className={`sticky bottom-0 z-20 font-bold text-[13px] border-t-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-[#F5F6F8] border-slate-300 text-slate-900'}`}>
                        <tr>
                          <td colSpan={4} className="p-3 border-r border-slate-300 dark:border-slate-700">
                            <div className="flex items-center gap-2">
                              <span className="bg-indigo-600 text-white text-[11px] px-2 py-0.5 rounded">Results</span>
                              <span>From {adsetsList.length} ad sets</span>
                            </div>
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsetsList.reduce((acc: any, a: any) => {
                              const parentCamp = campaignsList.find((c: any) => c.id === a.campaign_id) || campaignsList[0];
                              const res = getResults(getInsights(a), parentCamp?.objective || 'OUTCOME_ENGAGEMENT');
                              return acc + (res !== "-" ? Number(res) : 0);
                            }, 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatCurrency(adsetsList.reduce((acc: any, a: any) => acc + Number(a.daily_budget || a.lifetime_budget || 0), 0))}
                          </td>
                          <td className="p-3 border-r text-right font-black text-indigo-600 dark:text-indigo-400 border-slate-300 dark:border-slate-700">
                            {formatCurrency(adsetsList.reduce((acc: any, a: any) => acc + (getInsights(a)?.spend ? Number(getInsights(a).spend) : 0), 0) * 100)}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsetsList.reduce((acc: any, a: any) => acc + Number(getInsights(a)?.impressions || 0), 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsetsList.reduce((acc: any, a: any) => acc + Number(getInsights(a)?.reach || 0), 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3">-</td>
                        </tr>
                      </tfoot>

                    </table>
                  </div>
                )}

                  {/* ========================================================= */}
                  {/* 3. TABLE: ADS */}
                  {/* ========================================================= */}
                  {activeManageTab === 'ADS' && (
                    <div className="w-full overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[1650px]">
                        <thead className={`sticky top-0 z-20 shadow-[0_1px_0_0_rgba(0,0,0,0.1)] ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-[#F5F6F8] text-[#65676B]'}`}>
                          <tr className="text-[12px]">
                            <th className={`p-3 border-r w-10 text-center ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                              <input 
                                type="checkbox" 
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setSelectedAds(adsList.map((ad: any) => ad.id));
                                  } else {
                                    setSelectedAds([]);
                                  }
                                }}
                                checked={adsList.length > 0 && selectedAds.length === adsList.length}
                                className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                              />
                            </th>
                            <th className={`p-3 border-r w-16 text-center font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Off / On</th>
                            <th className={`p-3 border-r min-w-[300px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Ad name</th>
                            <th className={`p-3 border-r min-w-[120px] font-bold ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Delivery</th>
                            <th className={`p-3 border-r min-w-[140px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Results</th>
                            <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Cost per result</th>
                            
                            <th className={`p-3 border-r min-w-[150px] font-bold text-blue-600 dark:text-blue-400 ${theme === 'dark' ? 'border-slate-700 bg-blue-950/20' : 'border-slate-200 bg-blue-50/50'}`}>
                              ការវាយតម្លៃ AI (CPA)
                            </th>

                            <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Budget</th>
                            <th className={`p-3 border-r min-w-[120px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Amount spent</th>
                            <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Impressions</th>
                            <th className={`p-3 border-r min-w-[100px] font-bold text-right ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>Reach</th>
                            <th className="p-3 min-w-[100px] font-bold">Ends</th>
                          </tr>
                        </thead>
                        <tbody className={`text-[13px] ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                          {loadingAds ? (
                            <tr><td colSpan={12} className="p-10 text-center text-slate-500">កំពុងទាញយកបញ្ជី Ads...</td></tr>
                          ) : adsList.length === 0 ? (
                            <tr><td colSpan={12} className="p-10 text-center text-slate-500">រកមិនឃើញ Ads ក្រោម Campaign នេះទេ</td></tr>
                          ) : (
                            adsList.slice(0, visibleAds).map((ad: any) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              
                              const parentCamp = campaignsList.find((c: any) => c.id === (ad.campaign_id || selectedCampaigns[0])) || campaignsList[0];
                              const objective = parentCamp?.objective || 'OUTCOME_ENGAGEMENT';
                              const results = getResults(ins, objective);

                              const spend = ins?.spend || 0;
                              const impressions = ins?.impressions || 0;
                              const reach = ins?.reach || 0;
                              
                              const cpa = (results !== "-" && spend && Number(results) > 0) ? (Number(spend) / Number(results)) : null;
                              const isAdSelected = selectedAds.includes(ad.id);

                              return (
                                <tr key={ad.id} className={`border-b transition min-h-[48px] ${theme === 'dark' ? (isAdSelected ? 'bg-blue-900/30 border-slate-700' : 'border-slate-700 hover:bg-[#1C2128]') : (isAdSelected ? 'bg-[#EBF5FF] border-slate-200' : 'border-slate-200 hover:bg-slate-50')}`}>
                                  
                                  {/* Checkbox */}
                                  <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <input 
                                      type="checkbox" 
                                      checked={isAdSelected}
                                      onChange={(e) => {
                                        if (e.target.checked) {
                                          setSelectedAds([...selectedAds, ad.id]);
                                        } else {
                                          setSelectedAds(selectedAds.filter((id: any) => id !== ad.id));
                                        }
                                      }}
                                      className="w-3.5 h-3.5 accent-[#1877F2] cursor-pointer" 
                                    />
                                  </td>
                                  
                                  {/* Status Toggle */}
                                  <td className={`p-3 border-r text-center align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <div 
                                      onClick={() => handleToggleAdStatus(ad.id, ad.status)}
                                      className={`w-8 h-4 rounded-full mx-auto relative cursor-pointer transition-colors ${ad.status === 'ACTIVE' ? 'bg-[#1877F2]' : 'bg-[#BCC0C4]'}`}
                                    >
                                      <div className={`w-3.5 h-3.5 bg-white rounded-full absolute top-[1px] transition-all ${ad.status === 'ACTIVE' ? 'right-[2px]' : 'left-[2px]'}`}></div>
                                    </div>
                                  </td>

                                  {/* 🌟 ទីតាំង Quick Edit Ad Name & Thumbnail + Preview & Action Buttons */}
                                  <td className={`p-3 border-r align-middle relative group/adname hover:z-[60] min-w-[300px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {editingAdNameId === ad.id ? (
                                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                        <input 
                                          type="text" 
                                          defaultValue={ad.name}
                                          id={`adNameInput_${ad.id}`}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              (document.getElementById(`adNameSaveBtn_${ad.id}`) as HTMLButtonElement)?.click();
                                            } else if (e.key === 'Escape') {
                                              setEditingAdNameId(null);
                                            }
                                          }}
                                          className="w-full px-2 py-1 text-xs border border-blue-400 rounded font-bold text-blue-600 bg-white dark:bg-[#1C2128] outline-none focus:ring-2 focus:ring-blue-500/30"
                                          autoFocus
                                        />
                                        <button 
                                          id={`adNameSaveBtn_${ad.id}`}
                                          onClick={async () => {
                                            const val = (document.getElementById(`adNameInput_${ad.id}`) as HTMLInputElement)?.value?.trim();
                                            if (!val) return;
                                            try {
                                              const token = isFbConnected ? 'server' : '';
                                              const res = await authFetch('/api/ads', {
                                                method: 'PUT',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ id: ad.id, name: val, access_token: token })
                                              });
                                              const data = await res.json();
                                              if (data.success) {
                                                showToast("✅ បានកែប្រែឈ្មោះ Ad ដោយជោគជ័យ!", "success");
                                                setEditingAdNameId(null);
                                                fetchAds();
                                              } else {
                                                alert("❌ បរាជ័យ: " + data.error);
                                              }
                                            } catch(err: any) {
                                              alert("❌ Error: " + err.message);
                                            }
                                          }}
                                          className="text-white bg-emerald-600 hover:bg-emerald-700 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                          title="Save"
                                        >
                                          ✓
                                        </button>
                                        <button 
                                          onClick={() => setEditingAdNameId(null)}
                                          className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                          title="Cancel"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-between gap-3">
                                        
                                        {/* 🌟 បន្ថែម onClick ទីនេះដើម្បីអោយ Mobile ចុចបាន */}
                                        <div 
                                          className="relative group/preview flex items-center gap-2.5 min-w-0 cursor-pointer"
                                          onClick={(e) => { 
                                            e.stopPropagation(); 
                                            setActivePreviewAdId(activePreviewAdId === ad.id ? null : ad.id); 
                                          }}
                                        >
                                          <div className="w-10 h-10 rounded bg-slate-800 flex items-center justify-center text-white text-xs overflow-hidden shrink-0 shadow-xs border border-slate-300 dark:border-slate-600">
                                            {ad.creative?.thumbnail_url || ad.creative?.image_url ? (
                                              <img loading="lazy" decoding="async" src={ad.creative.thumbnail_url || ad.creative.image_url} className="w-full h-full object-cover" alt="Ad thumb" />
                                            ) : (
                                              '👟'
                                            )}
                                          </div>

                                          <div className="flex flex-col min-w-0">
                                            <div className="flex items-center gap-1.5 min-w-0 group/adtitle">
                                              <span
                                                className="font-semibold text-[#1877F2] hover:underline truncate max-w-[165px]"
                                                title={ad.name}
                                              >
                                                {ad.name}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setEditingAdNameId(ad.id);
                                                }}
                                                className="opacity-100 md:opacity-0 md:group-hover/adtitle:opacity-100 focus:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded shrink-0 cursor-pointer"
                                                title={lang === 'kh' ? 'កែប្រែឈ្មោះ Ad' : 'Edit Ad Name'}
                                                aria-label={lang === 'kh' ? 'កែប្រែឈ្មោះ Ad' : 'Edit Ad Name'}
                                              >
                                                ✏️
                                              </button>
                                            </div>
                                            
                                            <div className="flex items-center gap-1.5 text-[12px] font-medium mt-1">
                                              <span onClick={(e) => { e.stopPropagation(); handleOpenFullEditModal('AD', ad.id); }} className="text-[#1877F2] hover:underline cursor-pointer" title={lang === 'kh' ? 'កែប្រែ Ad (Post & Creative)' : 'Edit Ad'}>Edit</span>
                                              <span className="text-slate-400">|</span>
                                              
                                              <span 
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setOriginalAdId(ad.id);
                                                  setDuplicateAdName(`${ad.name || 'Ad'} - Copy`);
                                                  const creativeId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
                                                  if (creativeId) {
                                                    setDuplicatePostId(creativeId);
                                                  }
                                                  setIsSingleAdDuplicateModalOpen(true);
                                                }} 
                                                className="text-[#1877F2] hover:underline"
                                              >
                                                Duplicate
                                              </span>

                                              <span className="text-slate-400">|</span>
                                              <span 
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  setItemToDeleteData({ 
                                                    id: ad.id, 
                                                    name: ad.name || 'Ad', 
                                                    type: 'AD',
                                                    typeLabel: 'Ad',
                                                    items: [{ id: ad.id, name: ad.name || 'Ad' }]
                                                  });
                                                  setIsCustomDeleteModalOpen(true);
                                                }} 
                                                className="text-[#1877F2] hover:underline font-medium"
                                              >
                                                Delete
                                              </span>
                                            </div>
                                          </div>

                                          {/* 🚀 ផ្ទាំង Popover សម្រាប់ Desktop (Hover) និង Mobile (Click Portal) */}
                                          {(() => {
                                            const adPreviewContent = (
                                              <>
                                                <div className="p-3.5 flex justify-between items-start bg-white dark:bg-[#0D1117]">
                                                  <div className="flex items-center gap-2.5">
                                                    {selectedPageData?.picture?.data?.url ? (
                                                      <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-9 h-9 rounded-full object-cover border border-slate-100 dark:border-slate-600" />
                                                    ) : (
                                                      <div className="w-9 h-9 bg-gray-400 rounded-full flex items-center justify-center text-white font-bold">W</div>
                                                    )}
                                                    <div>
                                                      <div className="font-bold text-[13px] leading-tight text-[#050505] dark:text-white">{selectedPageData?.name || "Page Name"}</div>
                                                      <div className="text-[11px] flex items-center gap-1 text-[#65676B] dark:text-slate-400">Sponsored <span className="text-[5px]">●</span> 🌎</div>
                                                    </div>
                                                  </div>
                                                  <span className="tracking-widest text-[16px] -mt-2 text-[#65676B] dark:text-slate-400">...</span>
                                                </div>

                                                <div className="px-3.5 pb-2 text-[13px] break-words whitespace-normal line-clamp-4 text-[#050505] dark:text-slate-300 bg-white dark:bg-[#0D1117]">
                                                  {(() => {
                                                    const storyId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
                                                    const matchedPost = (storyId && typeof posts !== 'undefined') ? posts.find((p: any) => p.id === storyId || (p.id && p.id.endsWith(storyId.split('_').pop() || ''))) : null;
                                                    return ad.enriched_post?.message || matchedPost?.message || ad.creative?.body || ad.creative?.object_story_spec?.text || ad.creative?.name || "គ្មានអត្ថបទបង្ហាញ";
                                                  })()}
                                                </div>

                                                {/* 3. 🌟 បូមយករូបភាព និងតម្រៀប Auto Grid */}
                                                <div className="w-full bg-slate-100 dark:bg-slate-800 relative overflow-hidden flex flex-col justify-center border-t border-b dark:border-slate-700">
                                                  {(() => {
                                                    let adImages: string[] = [];
                                                    
                                                    const childAtts = ad.creative?.object_story_spec?.link_data?.child_attachments || ad.creative?.object_story_spec?.template_data?.link?.child_attachments;
                                                    if (childAtts && childAtts.length > 0) {
                                                        adImages = childAtts.map((att: any) => att.image_url || att.picture || att.image_crops?.['100x100']?.[0]?.[0]);
                                                    } 
                                                    else if (ad.creative?.asset_feed_spec?.images) {
                                                        adImages = ad.creative.asset_feed_spec.images.map((img: any) => img.url);
                                                    }

                                                    adImages = adImages.filter(Boolean);

                                                    if (adImages.length <= 1) {
                                                        const storyId = ad.creative?.effective_object_story_id || ad.creative?.object_story_id;
                                                        let matchedPost = null;
                                                        if (storyId && typeof posts !== 'undefined' && posts.length > 0) {
                                                            matchedPost = posts.find((p: any) => p.id === storyId || (p.id && p.id.endsWith(storyId.split('_').pop() || '')));
                                                        }
                                                        const sourcePost = ad.enriched_post || matchedPost;

                                                        let postImages: string[] = [];
                                                        if (sourcePost?.attachments?.data) {
                                                            for (const att of sourcePost.attachments.data) {
                                                                if (att.subattachments?.data) {
                                                                    postImages.push(...att.subattachments.data.map((sub: any) => sub.media?.image?.src));
                                                                } else if (att.media?.image?.src) {
                                                                    postImages.push(att.media.image.src);
                                                                }
                                                            }
                                                        }
                                                        postImages = postImages.filter(Boolean);
                                                        
                                                        if (postImages.length > adImages.length) {
                                                            adImages = postImages;
                                                        } else if (adImages.length === 0 && sourcePost?.full_picture) {
                                                            adImages = [sourcePost.full_picture];
                                                        }
                                                    }

                                                    if (adImages.length === 0) {
                                                        if (ad.creative?.image_url) adImages.push(ad.creative.image_url);
                                                        else if (ad.creative?.object_story_spec?.photo_data?.url) adImages.push(ad.creative.object_story_spec.photo_data.url);
                                                        else if (ad.creative?.object_story_spec?.link_data?.picture) adImages.push(ad.creative.object_story_spec.link_data.picture);
                                                        else if (ad.creative?.thumbnail_url) adImages.push(ad.creative.thumbnail_url);
                                                    }

                                                    if (adImages.length === 0) {
                                                        return <div className="w-full h-[200px] flex items-center justify-center text-xs text-slate-400">គ្មានរូបភាពបង្ហាញ</div>;
                                                    }

                                                    if (adImages.length === 1) return <img loading="lazy" decoding="async" src={adImages[0]} className="w-full object-cover max-h-[300px]" alt="Ad Preview" />;
                                                    
                                                    if (adImages.length === 2) return (
                                                        <div className="grid grid-cols-2 gap-0.5 w-full h-[300px]">
                                                          <img loading="lazy" decoding="async" src={adImages[0]} className="w-full h-full object-cover" alt="Img 1"/>
                                                          <img loading="lazy" decoding="async" src={adImages[1]} className="w-full h-full object-cover" alt="Img 2"/>
                                                        </div>
                                                    );

                                                    if (adImages.length === 3) return (
                                                        <div className="flex flex-col gap-0.5 w-full h-[300px]">
                                                          <img loading="lazy" decoding="async" src={adImages[0]} className="w-full h-[150px] object-cover" alt="Img 1" />
                                                          <div className="grid grid-cols-2 gap-0.5 h-[148px]">
                                                            <img loading="lazy" decoding="async" src={adImages[1]} className="w-full h-full object-cover" alt="Img 2" />
                                                            <img loading="lazy" decoding="async" src={adImages[2]} className="w-full h-full object-cover" alt="Img 3" />
                                                          </div>
                                                        </div>
                                                    );

                                                    if (adImages.length >= 4) return (
                                                        <div className="grid grid-cols-2 gap-0.5 w-full h-[300px]">
                                                          <img loading="lazy" decoding="async" src={adImages[0]} className="w-full h-[149px] object-cover" alt="Img 1" />
                                                          <img loading="lazy" decoding="async" src={adImages[1]} className="w-full h-[149px] object-cover" alt="Img 2" />
                                                          <img loading="lazy" decoding="async" src={adImages[2]} className="w-full h-[149px] object-cover" alt="Img 3" />
                                                          <div className="relative w-full h-[149px]">
                                                            <img loading="lazy" decoding="async" src={adImages[3]} className={`w-full h-full object-cover ${adImages.length > 4 ? 'brightness-[0.55]' : ''}`} alt="Img 4" />
                                                            {adImages.length > 4 && (
                                                              <div className="absolute inset-0 flex items-center justify-center text-white font-bold text-3xl drop-shadow-lg">
                                                                +{adImages.length - 3}
                                                              </div>
                                                            )}
                                                          </div>
                                                        </div>
                                                    );
                                                  })()}
                                                </div>

                                                <div className="px-3.5 py-2.5 flex justify-between items-center bg-[#F0F2F5] dark:bg-[#1C2128]">
                                                  <div className="flex flex-col">
                                                    <span className="text-[10px] uppercase font-bold text-[#65676B] dark:text-slate-400">CHAT IN MESSENGER</span>
                                                    <span className="font-bold text-[14px] text-[#050505] dark:text-white">Send message</span>
                                                  </div>
                                                  <button type="button" className="px-4 py-1.5 rounded-xl text-[13px] font-bold bg-[#E4E6EB] text-[#050505] dark:bg-[#4E4F50] dark:text-white shadow-sm">Send</button>
                                                </div>

                                                <div className="px-3.5 py-2.5 flex justify-between text-[12px] border-t bg-white border-gray-200 text-[#65676B] dark:bg-[#0D1117] dark:border-slate-700 dark:text-slate-400">
                                                  <div className="flex gap-4 font-semibold">
                                                    <span>👍 Like</span>
                                                    <span>💬 Comment</span>
                                                    <span>⤴️ Share</span>
                                                  </div>
                                                </div>
                                              </>
                                            );

                                            return (
                                              <>
                                                {/* Mobile Portal Modal (Escapes td stacking context & overflow-x-auto) */}
                                                {activePreviewAdId === ad.id && typeof document !== 'undefined' && createPortal(
                                                  <div
                                                    className="fixed inset-0 bg-black/70 backdrop-blur-sm z-[100000] lg:hidden flex items-center justify-center p-4"
                                                    onClick={(e) => { e.stopPropagation(); setActivePreviewAdId(null); }}
                                                  >
                                                    <div
                                                      className="relative flex flex-col w-[calc(100vw-2rem)] max-w-[340px] max-h-[85dvh] overflow-y-auto rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] border bg-white dark:bg-[#0D1117] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-200"
                                                      onClick={(e) => e.stopPropagation()}
                                                    >
                                                      <button
                                                        type="button"
                                                        onClick={() => setActivePreviewAdId(null)}
                                                        className="absolute top-2 right-2 w-8 h-8 bg-black/50 hover:bg-red-500 text-white rounded-full flex items-center justify-center font-bold z-10 transition-colors shadow cursor-pointer"
                                                        aria-label="Close preview"
                                                      >
                                                        ✕
                                                      </button>
                                                      {adPreviewContent}
                                                    </div>
                                                  </div>,
                                                  document.body
                                                )}

                                                {/* Desktop Hover Popover */}
                                                <div
                                                  className="hidden lg:group-hover/preview:flex flex-col w-[340px] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.5)] border overflow-hidden z-[999999] bg-white dark:bg-[#0D1117] border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-200 fixed top-1/2 right-[5%] transform -translate-y-1/2 pointer-events-none"
                                                  onClick={(e) => e.stopPropagation()}
                                                >
                                                  {adPreviewContent}
                                                </div>
                                              </>
                                            );
                                          })()}
                                        </div>

                                        <button 
                                          type="button"
                                          disabled={auditLoading || !canUseAiAudit}
                                          onClick={(e) => { e.stopPropagation(); handleAiAudit(ad); }}
                                          className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all flex items-center gap-1.5 shadow-sm shrink-0 ${
                                            !canUseAiAudit 
                                              ? 'bg-gray-300 text-gray-500 cursor-not-allowed dark:bg-slate-700 dark:text-slate-400' 
                                              : 'btn-futuristic-indigo btn-shimmer cursor-pointer shadow-indigo-500/25'
                                          }`}
                                          title={!canUseAiAudit ? "អាចប្រើបានម្ដងទៀតនៅថ្ងៃស្អែក" : "វិភាគជាមួយ AI"}
                                        >
                                          <span className="relative z-10 flex items-center gap-1">
                                            <span>✨</span> <span>{!canUseAiAudit ? "AI Audit (រួចរាល់)" : "AI Audit"}</span>
                                          </span>
                                        </button>
                                      </div>
                                    )}
                                  </td>

                                  {/* Delivery ADS */}
                                  <td className={`p-3 border-r align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {renderDeliveryBadge(ad.effective_status || ad.status)}
                                  </td>
                                  
                                  {/* Results */}
                                  <td className={`p-3 border-r text-right align-middle min-w-[140px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{results === "-" ? "-" : formatNumber(results)}</div>
                                    <div className="text-[10px] text-slate-500 uppercase mt-0.5">Results</div>
                                  </td>

                                  {/* Cost Per Result */}
                                  <td className={`p-3 border-r text-right align-middle min-w-[120px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    <div className="font-black text-slate-900 dark:text-white tabular-nums tracking-tight text-[13px]">{cpa !== null ? "$" + (Math.round((cpa + Number.EPSILON) * 100) / 100).toFixed(2) : "-"}</div>
                                    <div className="text-[10px] text-slate-500 uppercase mt-0.5">Per Result</div>
                                  </td>

                                  {/* 🌟 AI CPA Badge & Tooltip ៥ កម្រិត */}
                                  <td className={`p-3 border-r align-middle min-w-[150px] ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {cpa !== null ? getCpaBadge(cpa) : <span className="text-slate-400 text-xs">-</span>}
                                  </td>

                                  {/* 🌟 Budget (Inline Quick Edit សម្រាប់ Ad / Ad Set) */}
                                  <td className={`p-3 border-r text-right align-middle text-slate-500 relative group/adsetbudget ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                                    {editingAdSetBudgetId === ad.id ? (
                                      <div className="flex items-center justify-end gap-1">
                                        <input 
                                          type="number" 
                                          step="0.5"
                                          defaultValue={ad.daily_budget ? Number(ad.daily_budget)/100 : (ad.lifetime_budget ? Number(ad.lifetime_budget)/100 : 5)}
                                          id={`adsetInput_${ad.id}`}
                                          className="w-20 px-2 py-1 text-xs border rounded font-bold text-emerald-500 bg-white dark:bg-[#1C2128] outline-none"
                                          autoFocus
                                        />
                                        <button 
                                          onClick={async () => {
                                            const val = (document.getElementById(`adsetInput_${ad.id}`) as HTMLInputElement)?.value;
                                            if (!val) return;
                                            try {
                                              const token = isFbConnected ? 'server' : '';
                                              // 🌟 ហៅទៅកាន់ API /api/adsets ព្រោះ Budget ស្ថិតនៅកម្រិត Ad Set
                                              const res = await authFetch('/api/adsets', {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json' },
                                                body: JSON.stringify({ adsetId: ad.adset_id || ad.id, budget: val, access_token: token })
                                              });
                                              const data = await res.json();
                                              if (data.success) {
                                                showToast("✅ បានកែប្រែថវិកាដោយជោគជ័យ!", "success");
                                                setEditingAdSetBudgetId(null);
                                                fetchAds(); // ទាញយកទិន្នន័យ Ads មកបង្ហាញឡើងវិញ
                                              } else {
                                                alert("❌ បរាជ័យ: " + data.error);
                                              }
                                            } catch(err: any) {
                                              alert("❌ Error: " + err.message);
                                            }
                                          }}
                                          className="text-white bg-emerald-600 px-1.5 py-1 rounded text-[10px] font-bold cursor-pointer"
                                        >
                                          ✓
                                        </button>
                                        <button 
                                          onClick={() => setEditingAdSetBudgetId(null)}
                                          className="text-slate-500 hover:text-red-500 px-1 text-xs font-bold cursor-pointer"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center justify-end gap-2">
                                        <div>
                                          {(() => {
                                            if (ad.daily_budget) {
                                              return <div className="font-semibold">${(Number(ad.daily_budget) / 100).toFixed(2)} Daily</div>;
                                            } else if (ad.lifetime_budget) {
                                              return <div className="font-semibold">${(Number(ad.lifetime_budget) / 100).toFixed(2)} Lifetime</div>;
                                            } else {
                                              return <div className="text-[11px] text-slate-500 italic">Using campaign budget</div>;
                                            }
                                          })()}
                                        </div>

                                        {/* 🌟 ប្រើ opacity-100 md:opacity-0 ដើម្បីឱ្យរូបខ្មៅដៃបង្ហាញជាប់នៅលើ Mobile ជានិច្ច */}
                                        <button 
                                          onClick={() => setEditingAdSetBudgetId(ad.id)}
                                          className="opacity-100 md:opacity-0 md:group-hover/adsetbudget:opacity-100 transition-opacity p-1 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded cursor-pointer"
                                          title="Quick Edit Budget"
                                        >
                                          ✏️
                                        </button>
                                      </div>
                                    )}
                                  </td>

                                  {/* Amount Spent */}
                                  <td className={`p-3 border-r text-right font-black align-middle min-w-[120px] tabular-nums tracking-tight text-[13px] ${theme === 'dark' ? 'border-slate-700 bg-rose-950/20 text-rose-400' : 'border-slate-200 bg-rose-50/40 text-rose-600'}`}>
                                    ${Number(spend).toFixed(2)}
                                  </td>

                                  {/* Impressions */}
                                  <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(impressions)}</td>

                                  {/* Reach */}
                                  <td className={`p-3 border-r text-right align-middle ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>{formatNumber(reach)}</td>

                                  {/* Ends */}
                                  <td className={`p-3 text-[12px] align-middle min-w-[100px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>Ongoing</td>
                                </tr>
                              );
                            })
                          )}
                          {adsList.length > visibleAds && (
                            <tr>
                              <td colSpan={12} className="p-4 text-center">
                                <button
                                  type="button"
                                  onClick={() => setVisibleAds((prev) => prev + PAGE_SIZE)}
                                  className={`px-5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer shadow-xs ${
                                    theme === 'dark'
                                      ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                                      : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                                  }`}
                                >
                                  {lang === 'kh'
                                    ? `ផ្ទុកបន្ថែម +${Math.min(PAGE_SIZE, adsList.length - visibleAds)} Ads (កំពុងបង្ហាញ ${visibleAds} / ${adsList.length})`
                                    : `Load more +${Math.min(PAGE_SIZE, adsList.length - visibleAds)} Ads (showing ${visibleAds} / ${adsList.length})`}
                                </button>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      
                      {/* 🌟 ដាក់កូដ Total Footer Ads ថ្មីនៅទីនេះ */}
                      <tfoot className={`sticky bottom-0 z-20 font-bold text-[13px] border-t-2 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-600 text-white' : 'bg-[#F5F6F8] border-slate-300 text-slate-900'}`}>
                        <tr>
                          <td colSpan={4} className="p-3 border-r border-slate-300 dark:border-slate-700">
                            <div className="flex items-center gap-2">
                              <span className="bg-sky-600 text-white text-[11px] px-2 py-0.5 rounded">Results</span>
                              <span>From {adsList.length} ads</span>
                            </div>
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsList.reduce((acc: any, ad: any) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              const parentCamp = campaignsList.find((c: any) => c.id === (ad.campaign_id || selectedCampaigns[0])) || campaignsList[0];
                              const res = getResults(ins, parentCamp?.objective || 'OUTCOME_ENGAGEMENT');
                              return acc + (res !== "-" ? Number(res) : 0);
                            }, 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-center border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">-</td>
                          <td className="p-3 border-r text-right font-black text-sky-600 dark:text-sky-400 border-slate-300 dark:border-slate-700">
                            {formatCurrency(adsList.reduce((acc: any, ad: any) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              return acc + (ins?.spend ? Number(ins.spend) : 0);
                            }, 0) * 100)}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsList.reduce((acc: any, ad: any) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              return acc + Number(ins?.impressions || 0);
                            }, 0))}
                          </td>
                          <td className="p-3 border-r text-right border-slate-300 dark:border-slate-700">
                            {formatNumber(adsList.reduce((acc: any, ad: any) => {
                              const ins = ad.insights && ad.insights.data && ad.insights.data.length > 0 ? ad.insights.data[0] : null;
                              return acc + Number(ins?.reach || 0);
                            }, 0))}
                          </td>
                          <td className="p-3">-</td>
                        </tr>
                      </tfoot>

                    </table>
                  </div>
                  )}

                </div>
              </div>
  );
}
