"use client";

import React from "react";

interface CreateBoostTabProps {
  ctx: Record<string, any>;
}

export default function CreateBoostTab({ ctx }: CreateBoostTabProps) {
  const {
    adName,
    adsetName,
    ageMax,
    ageMin,
    alert,
    authFetch,
    autoFillInput,
    budget,
    budgetType,
    callToAction,
    campaignName,
    canUseAutoFill,
    conversionLocation,
    customEndDateTime,
    customStartDateTime,
    detailedPlacements,
    deviceType,
    duration,
    editingTemplateId,
    expandedPlacements,
    facebookPages,
    fetchingPosts,
    gender,
    gridDragState,
    handleAiAutoFill,
    handleApplySavedTemplate,
    handleAutoBoost,
    handleDeleteSavedTemplate,
    handleDetailedPlacementChange,
    handleGroupToggle,
    handleOpenCreateTemplate,
    handlePlatformChange,
    handleTabChange,
    interestQuery,
    isAutoFilling,
    isBudgetError,
    isExpiredClient,
    isGroupChecked,
    isPageMenuOpen,
    lang,
    loading,
    location,
    msgGreeting,
    msgQuestions,
    normalizeCallToAction,
    objective,
    osType,
    pages,
    performanceGoal,
    placementType,
    platforms,
    previewMode,
    saveParam,
    savedMsgTemplates,
    scheduleEnabled,
    scheduleGrid,
    selectedAdAccount,
    selectedPage,
    selectedPageData,
    selectedPost,
    selectedPostData,
    setActiveTab,
    setAdName,
    setAdsetName,
    setAgeMax,
    setAgeMin,
    setAutoFillInput,
    setBudget,
    setBudgetType,
    setCallToAction,
    setCampaignName,
    setConversionLocation,
    setCustomEndDateTime,
    setCustomStartDateTime,
    setDeviceType,
    setDuration,
    setFbPageName,
    setGender,
    setGridDragState,
    setInterestQuery,
    setIsCreatePostOpen,
    setIsEditingConversations,
    setIsEnterPostIdModalOpen,
    setIsPageMenuOpen,
    setIsPostMenuOpen,
    setLocation,
    setObjective,
    setOsType,
    setPerformanceGoal,
    setPlacementType,
    setPostSelectionContext,
    setPresetModalOpen,
    setPreviewMode,
    setScheduleEnabled,
    setScheduleGrid,
    setSelectedPage,
    setShowAdvancedSettings,
    setShowConversationSection,
    setShowDevices,
    setShowPlacementCtrls,
    setShowPlacementsSection,
    setShowPlatforms,
    setTargeting,
    setTemplateTab,
    setUseCustomScheduleDates,
    setWifiOnly,
    showAdvancedSettings,
    showConversationSection,
    showDevices,
    showPlacementCtrls,
    showPlacementsSection,
    showPlatforms,
    targeting,
    templateTab,
    theme,
    toggleAccordion,
    useCustomScheduleDates,
    wifiOnly,
  } = ctx;

  const [isCaptionExpanded, setIsCaptionExpanded] = React.useState(false);
  const postMessage = (selectedPostData?.message || "").trim();
  const selectedPostKey = selectedPostData?.id || selectedPost || "";

  React.useEffect(() => {
    setIsCaptionExpanded(false);
  }, [selectedPostKey, previewMode]);

  const { previewCaption, isCaptionTruncated } = React.useMemo(() => {
    const MAX_CHARS = 120;
    const MAX_LINES = 3;
    if (!postMessage) return { previewCaption: "", isCaptionTruncated: false };

    const lines = postMessage.split(/\r?\n/);
    const segmentText = (text: string): string[] => {
      if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
        const segmenter = new (Intl as any).Segmenter("km", { granularity: "grapheme" });
        return Array.from(segmenter.segment(text), (s: any) => s.segment);
      }
      return Array.from(text);
    };

    const graphemes = segmentText(postMessage);
    const hasTooManyLines = lines.length > MAX_LINES;
    const hasTooManyChars = graphemes.length > MAX_CHARS;

    if (!hasTooManyLines && !hasTooManyChars) {
      return { previewCaption: postMessage, isCaptionTruncated: false };
    }

    let truncated = hasTooManyLines
      ? lines.slice(0, MAX_LINES).join("\n")
      : postMessage;
    const truncatedGraphemes = segmentText(truncated);
    if (truncatedGraphemes.length > MAX_CHARS) {
      truncated = truncatedGraphemes.slice(0, MAX_CHARS).join("");
      const lastSpace = truncated.lastIndexOf(" ");
      if (lastSpace > MAX_CHARS * 0.65) {
        truncated = truncated.slice(0, lastSpace);
      }
    }
    truncated = truncated.replace(/[\s,.;:!?]+$/, "").trimEnd();
    return { previewCaption: truncated, isCaptionTruncated: true };
  }, [postMessage]);

  return (
              <form onSubmit={handleAutoBoost} className="grid grid-cols-1 xl:grid-cols-12 gap-6 animate-in fade-in duration-200 w-full items-start">
                
                {/* ========================================== */}
                {/* 🌟 ផ្នែកខាងឆ្វេង (Left Column): យក 7 ផ្នែក */}
                {/* ========================================== */}
                <div className="xl:col-span-7 flex flex-col gap-6 w-full min-w-0">
                  
                  {/* --- {lang === 'kh' ? '១. ព័ត៌មានយុទ្ធនាការ' : '1. Campaign Details'} Card --- */}
                  <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                    
                    {/* ============================================== */}
                    {/* 🌟 AI Auto-Fill Smart Box (សម្រាប់អ្នកថ្មីងាយស្រួលប្រើ) */}
                    {/* ============================================== */}
                    <div className={`p-5 rounded-2xl border mb-4 shadow-sm ${theme === 'dark' ? 'bg-gradient-to-r from-indigo-950/40 to-purple-950/40 border-indigo-900/50 text-white' : 'bg-gradient-to-r from-indigo-50/80 to-purple-50/80 border-indigo-100 text-slate-900'}`}>
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-9 h-9 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center text-white text-lg shadow-md">✨</div>
                        <div>
                          <h4 className="font-bold text-[14px]">ជំនួយការ AI Auto-Fill (សម្រាប់អ្នកមិនសូវចេះប៊ូត)</h4>
                          <p className="text-xs opacity-75">គ្រាន់តែវាយឈ្មោះផលិតផល AI នឹងជួយរៀបចំការកំណត់ទាំងអស់ជូនដោយស្វ័យប្រវត្តិ</p>
                        </div>
                      </div>

                      <div className="flex gap-2 flex-col sm:flex-row">
                        <input 
                          type="text"
                          value={autoFillInput}
                          onChange={(e) => setAutoFillInput(e.target.value)}
                          placeholder="ឧ. លក់ស្បែកជើងកីឡាបុរស, សម្លៀកបំពាក់នារី..."
                          className={`w-full border rounded-xl p-3 text-sm outline-none font-medium shadow-xs ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400 focus:border-indigo-400' : 'bg-white border-slate-300 text-slate-800 focus:border-indigo-500'}`}
                        />
                        
                        <button 
                          type="button"
                          onClick={handleAiAutoFill}
                          disabled={isAutoFilling || !autoFillInput.trim() || !canUseAutoFill} // 👈 ថែម !canUseAutoFill ត្រង់នេះ
                          className={`px-6 py-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 transition shadow-md shadow-indigo-500/20 shrink-0 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5 ${!canUseAutoFill ? 'grayscale cursor-not-allowed' : ''}`} // 👈 ថែម style តិចតួច
                        >
                          {isAutoFilling ? (
                            <><div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div><span>កំពុងគិត...</span></>
                          ) : !canUseAutoFill ? (
                            <><span>⏳</span><span>សាកល្បងម្ដងទៀតនៅថ្ងៃស្អែក</span></> // 👈 ប្តូរអត្ថបទពេល disabled
                          ) : (
                            <><span>⚡</span><span>AI Auto-Fill</span></>
                          )}
                        </button>
                      </div>
                    </div>
                    
                    <div className="flex justify-between items-center border-b pb-3">
                      <h3 className={`font-bold flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                        <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>📁</span> {lang === 'kh' ? '១. ព័ត៌មានយុទ្ធនាការ' : '1. Campaign Details'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowAdvancedSettings(!showAdvancedSettings)}
                        className="text-[12px] font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1.5 cursor-pointer bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 rounded-xl transition-all"
                      >
                        <span>{showAdvancedSettings ? "▲ បិទព័ត៌មានលម្អិត" : "⚙️ បើកទម្លាក់មើលបន្ថែម"}</span>
                      </button>
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{lang === 'kh' ? 'ឈ្មោះយុទ្ធនាការ' : 'Campaign Name'}</label>
                      <input id="boost-field-campaign-name" type="text" value={campaignName} onChange={(e) => saveParam("campaignName", e.target.value, setCampaignName)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                    </div>
                    
                    {showAdvancedSettings && (
                      <div className="flex flex-col gap-4 p-4 rounded-xl border bg-slate-50/80 dark:bg-[#0B0F17] border-slate-200 dark:border-slate-700 animate-in slide-in-from-top-2 duration-200">
                        <div className="flex gap-4 flex-col sm:flex-row">
                          <div className="flex-1 min-w-0">
                            <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Objective</label>
                            <select value={objective} onChange={(e) => saveParam("obj", e.target.value, setObjective)} className={`w-full border rounded-xl p-3 outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                              <option value="ENGAGEMENT">💬 Engagement</option>
                            </select>
                          </div>
                          <div className="flex-1 min-w-0">
                            <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Conversion Location</label>
                            <select value={conversionLocation} onChange={(e) => saveParam("conversionLoc", e.target.value, setConversionLocation)} className={`w-full border rounded-xl p-3 outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                              <option value="MESSAGES">📨 Message destinations</option>
                              <option value="ON_AD">👍 On your ad</option>
                            </select>
                          </div>
                        </div>

                        <div className={`p-4 rounded-xl border ${theme === 'dark' ? 'bg-blue-950/20 border-blue-900' : 'bg-[#f2f6fc] border-blue-100'}`}>
                          <label className={`block text-sm font-bold mb-1 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>Performance goal</label>
                          <p className={`text-[12px] mb-3 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>How you measure success for your ads.</p>
                          <select value={performanceGoal} onChange={(e) => saveParam("performanceGoal", e.target.value, setPerformanceGoal)} className={`w-full border rounded-xl p-3 text-sm outline-none focus:border-blue-500 shadow-sm font-semibold cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                            <option value="CONVERSATIONS">💬 Maximize number of conversations</option>
                            <option value="LEAD_GENERATION">📝 Maximize number of leads through messaging</option>
                            <option value="LINK_CLICKS">🔗 Maximize number of link clicks</option>
                            <option value="POST_ENGAGEMENT">👍 Maximize engagement with a post</option>
                          </select>
                        </div>
                      </div>
                    )}
                    
                    <div className={`p-4 rounded-xl border mt-1 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                      <label className={`block text-sm font-bold mb-2 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>{lang === 'kh' ? 'ទឹកលុយចំណាយ' : 'Budget Strategy'}</label>
                      <div className="flex flex-col sm:flex-row gap-3">
                        <div className="flex-1 min-w-0">
                          <select value={budgetType} onChange={(e) => saveParam("budgetType", e.target.value, setBudgetType)} className={`w-full border rounded-xl p-3 text-sm outline-none font-medium cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                            <option value="DAILY">Daily budget</option>
                            <option value="LIFETIME">Lifetime budget</option>
                          </select>
                        </div>
                        <div className="flex-1 relative min-w-0">
                          <span className="absolute left-3.5 top-3 font-bold text-slate-500">$</span>
                          <input id="boost-field-budget" type="number" min="1" step="0.5" value={budget} onChange={(e) => saveParam("budget", e.target.value, setBudget)} className={`w-full border rounded-xl p-3 pl-8 text-sm outline-none font-bold focus:border-blue-500 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`} />
                        </div>
                      </div>

                      {budgetType === "LIFETIME" && (
                        <div className="mt-4 flex flex-col gap-3">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <label className={`text-sm font-medium ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>ដំណើរការរយៈពេល (ថ្ងៃ)៖</label>
                              <input
                                type="number"
                                min="1"
                                disabled={useCustomScheduleDates}
                                value={duration}
                                onChange={(e) => saveParam("duration", e.target.value, setDuration)}
                                className={`w-24 border rounded-xl p-2.5 text-sm outline-none text-center font-bold focus:border-blue-500 disabled:opacity-50 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                              />
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-semibold">
                              <input
                                type="checkbox"
                                checked={useCustomScheduleDates}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setUseCustomScheduleDates(checked);
                                  if (checked && !customStartDateTime) {
                                    const startD = new Date(Date.now() + 15 * 60000);
                                    const endD = new Date(startD.getTime() + (Number(duration) || 5) * 86400000);
                                    const toLocalInput = (dt: Date) => {
                                      const pad = (n: number) => String(n).padStart(2, '0');
                                      return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
                                    };
                                    setCustomStartDateTime(toLocalInput(startD));
                                    setCustomEndDateTime(toLocalInput(endD));
                                  }
                                }}
                                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                              />
                              <span className={theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}>
                                📅 កំណត់ថ្ងៃ-ម៉ោងចាប់ផ្តើម & បញ្ចប់ផ្ទាល់
                              </span>
                            </label>
                          </div>

                          {useCustomScheduleDates && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className={`block text-xs font-semibold mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                  Start date & time (ចាប់ផ្តើម)
                                </label>
                                <input
                                  type="datetime-local"
                                  value={customStartDateTime}
                                  onChange={(e) => setCustomStartDateTime(e.target.value)}
                                  className={`w-full border rounded-xl p-2.5 text-xs font-bold outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                                />
                              </div>
                              <div>
                                <label className={`block text-xs font-semibold mb-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                  End date & time (បញ្ចប់)
                                </label>
                                <input
                                  type="datetime-local"
                                  value={customEndDateTime}
                                  onChange={(e) => setCustomEndDateTime(e.target.value)}
                                  className={`w-full border rounded-xl p-2.5 text-xs font-bold outline-none ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                                />
                              </div>
                            </div>
                          )}
                          
                          {(() => {
                            const hasCustomRange = Boolean(useCustomScheduleDates && customStartDateTime && customEndDateTime);
                            const startMs = hasCustomRange ? new Date(customStartDateTime).getTime() : NaN;
                            const endMs = hasCustomRange ? new Date(customEndDateTime).getTime() : NaN;
                            const isInvalidCustomRange = hasCustomRange && (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs + 3600000);
                            const effectiveDays =
                              hasCustomRange && !isInvalidCustomRange
                                ? Math.max(0.05, (endMs - startMs) / 86400000)
                                : Math.max(1, Number(duration) || 1);
                            const avgPerDay = (Number(budget) || 0) / effectiveDays;
                            const isLowBudget = (Number(budget) || 0) > 0 && avgPerDay < 1;

                            return (
                              <div className={`text-[13px] p-3.5 rounded-xl border flex flex-col gap-1 shadow-sm ${theme === 'dark' ? 'bg-blue-950/20 border-blue-800 text-slate-300' : 'bg-blue-50 border-blue-100 text-slate-700'}`}>
                                <div className={`font-bold flex items-center gap-1 ${theme === 'dark' ? 'text-blue-400' : 'text-blue-700'}`}>
                                  <span>📅 ព័ត៌មានសង្ខេបការចំណាយ៖</span>
                                </div>
                                <div>
                                  • រយៈពេលដំណើរការ៖{' '}
                                  {hasCustomRange && !isInvalidCustomRange ? (
                                    <span className="font-bold">
                                      {new Date(customStartDateTime).toLocaleString('km-KH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} → {new Date(customEndDateTime).toLocaleString('km-KH', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} ({effectiveDays.toFixed(1)} ថ្ងៃ)
                                    </span>
                                  ) : (
                                    <>
                                      <span className="font-bold">{duration} ថ្ងៃ</span> (ចាប់ពីថ្ងៃនេះ ដល់ថ្ងៃទី {(() => {
                                        const d = new Date();
                                        d.setDate(d.getDate() + (Number(duration) || 1));
                                        return d.toLocaleDateString('km-KH', { month: 'long', day: 'numeric', year: 'numeric' });
                                      })()})
                                    </>
                                  )}
                                </div>
                                <div>
                                  • ថវិកាសរុបត្រូវកាត់អស់៖ <span className="font-bold text-red-500">${Number(budget || 0).toFixed(2)}</span>{' '}
                                  (ប្រហែល <span className={`font-bold ${isLowBudget ? 'text-amber-600 dark:text-amber-400' : ''}`}>${avgPerDay.toFixed(2)}</span> ក្នុងមួយថ្ងៃ)
                                </div>
                                {isInvalidCustomRange && (
                                  <div className="mt-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                                    ⚠️ ថ្ងៃ-ម៉ោងបញ្ចប់ ត្រូវតែយូរជាងថ្ងៃ-ម៉ោងចាប់ផ្ដើមយ៉ាងតិច ១ ម៉ោង!
                                  </div>
                                )}
                                {!isInvalidCustomRange && isLowBudget && (
                                  <div className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                    ⚠️ ចំណាំ៖ ថវិកាជាមធ្យមទាបជាង <strong>$1.00/ថ្ងៃ</strong> — Meta អាចបដិសេធ ឬដើរយឺត! គួរដាក់យ៉ាងតិច ${(Math.ceil(effectiveDays)).toFixed(2)}។
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {/* ⏰ Facebook-style 7x24 Ad Scheduling Grid */}
                          <div
                            className={`p-3.5 rounded-xl border transition-colors ${theme === 'dark' ? 'bg-[#11161F] border-slate-700' : 'bg-white border-slate-200'}`}
                            onMouseUp={() => setGridDragState((prev: any) => ({ ...prev, active: false }))}
                            onMouseLeave={() => setGridDragState((prev: any) => ({ ...prev, active: false }))}
                            onTouchEnd={() => setGridDragState((prev: any) => ({ ...prev, active: false }))}
                            onTouchCancel={() => setGridDragState((prev: any) => ({ ...prev, active: false }))}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="flex items-center gap-2 cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={scheduleEnabled}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setScheduleEnabled(checked);
                                    if (typeof window !== 'undefined') localStorage.setItem('scheduleEnabled', String(checked));
                                  }}
                                  className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
                                />
                                <span className={`text-sm font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                  ⏰ កំណត់ម៉ោងដំណើរការ (Ad Scheduling ដូច Facebook)
                                </span>
                              </label>
                              {scheduleEnabled && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Array.from({ length: 7 }, () =>
                                        Array.from({ length: 24 }, (_, h) => h >= 6 && h < 23)
                                      );
                                      setScheduleGrid(next);
                                      if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                    }}
                                    className={`text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${theme === 'dark' ? 'bg-indigo-950/50 border-indigo-700 text-indigo-300 hover:bg-indigo-900/60' : 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'}`}
                                  >
                                    🌙 សម្រាក 11PM–6AM
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => true));
                                      setScheduleGrid(next);
                                      if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                    }}
                                    className={`text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${theme === 'dark' ? 'bg-emerald-950/50 border-emerald-700 text-emerald-300 hover:bg-emerald-900/60' : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'}`}
                                  >
                                    ☀️ ២៤ម៉ោងពេញ
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const next = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => false));
                                      setScheduleGrid(next);
                                      if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                    }}
                                    className={`text-[11px] font-semibold px-2 py-1 rounded-lg border transition-colors cursor-pointer ${theme === 'dark' ? 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'}`}
                                  >
                                    🧹 សម្អាត
                                  </button>
                                </div>
                              )}
                            </div>

                            {scheduleEnabled && (
                              <div className="mt-3 flex flex-col gap-2.5">
                                <p className={`text-[11px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                                  ចុច ឬ អូសលើប្រអប់ពណ៌ខៀវ = <strong>ដំណើរការ</strong> | ប្រអប់ប្រផេះ = <strong>សម្រាក</strong> (ចុចឈ្មោះថ្ងៃ ឬលេខម៉ោងដើម្បីបើក/បិទទាំងជួរ)
                                </p>

                                <div className="overflow-x-auto pb-1 select-none">
                                  <div className="min-w-[540px]">
                                    {/* Hour Header Row */}
                                    <div className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-[2px] mb-1">
                                      <div className="text-[10px] font-bold text-slate-400 flex items-center">ថ្ងៃ / ម៉ោង</div>
                                      {Array.from({ length: 24 }, (_, h) => (
                                        <button
                                          key={h}
                                          type="button"
                                          title={`ចុចដើម្បីបើក/បិទម៉ោង ${String(h).padStart(2, '0')}:00 គ្រប់ថ្ងៃ`}
                                          onClick={() => {
                                            const allOn = scheduleGrid.every((r: any) => r[h]);
                                            const next = scheduleGrid.map((r: any) => {
                                              const copy = [...r];
                                              copy[h] = !allOn;
                                              return copy;
                                            });
                                            setScheduleGrid(next);
                                            if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                          }}
                                          className={`text-[9px] font-bold py-0.5 rounded text-center cursor-pointer transition-colors ${
                                            theme === 'dark'
                                              ? 'text-slate-400 hover:bg-slate-800 hover:text-white'
                                              : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                                          }`}
                                        >
                                          {String(h).padStart(2, '0')}
                                        </button>
                                      ))}
                                    </div>

                                    {/* 7 Days Rows (Mon -> Sun like Facebook Ads Manager) */}
                                    {[
                                      { id: 1, label: 'ច័ន្ទ' },
                                      { id: 2, label: 'អង្គារ' },
                                      { id: 3, label: 'ពុធ' },
                                      { id: 4, label: 'ព្រហស្បតិ៍' },
                                      { id: 5, label: 'សុក្រ' },
                                      { id: 6, label: 'សៅរ៍' },
                                      { id: 0, label: 'អាទិត្យ' },
                                    ].map((day) => {
                                      const row = scheduleGrid[day.id] || Array(24).fill(false);
                                      const allDayOn = row.every(Boolean);
                                      return (
                                        <div key={day.id} className="grid grid-cols-[64px_repeat(24,minmax(0,1fr))] gap-[2px] mb-[2px]">
                                          <button
                                            type="button"
                                            title={`ចុចដើម្បីបើក/បិទថ្ងៃ ${day.label} ទាំងមូល`}
                                            onClick={() => {
                                              const next = scheduleGrid.map((r: any, idx: any) =>
                                                idx === day.id ? Array(24).fill(!allDayOn) : r
                                              );
                                              setScheduleGrid(next);
                                              if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                            }}
                                            className={`text-[11px] font-bold px-1.5 py-1 rounded text-left truncate cursor-pointer transition-colors ${
                                              theme === 'dark'
                                                ? 'text-slate-300 hover:bg-slate-800'
                                                : 'text-slate-700 hover:bg-slate-100'
                                            }`}
                                          >
                                            {day.label}
                                          </button>
                                          {Array.from({ length: 24 }, (_, h) => {
                                            const active = Boolean(row[h]);
                                            return (
                                              <div
                                                key={h}
                                                data-sched-day={day.id}
                                                data-sched-hour={h}
                                                title={`${day.label} ${String(h).padStart(2, '0')}:00 - ${String(h + 1).padStart(2, '0')}:00 (${active ? 'ដំណើរការ' : 'សម្រាក'})`}
                                                onMouseDown={(e) => {
                                                  e.preventDefault();
                                                  const newVal = !active;
                                                  setGridDragState({ active: true, value: newVal });
                                                  const next = scheduleGrid.map((r: any, idx: any) => {
                                                    if (idx !== day.id) return r;
                                                    const copy = [...r];
                                                    copy[h] = newVal;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                onMouseEnter={() => {
                                                  if (!gridDragState.active) return;
                                                  if (row[h] === gridDragState.value) return;
                                                  const next = scheduleGrid.map((r: any, idx: any) => {
                                                    if (idx !== day.id) return r;
                                                    const copy = [...r];
                                                    copy[h] = gridDragState.value;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                onTouchStart={() => {
                                                  const newVal = !active;
                                                  setGridDragState({ active: true, value: newVal });
                                                  const next = scheduleGrid.map((r: any, idx: any) => {
                                                    if (idx !== day.id) return r;
                                                    const copy = [...r];
                                                    copy[h] = newVal;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                onTouchMove={(e) => {
                                                  if (!gridDragState.active || !e.touches?.[0]) return;
                                                  const touch = e.touches[0];
                                                  const el = document.elementFromPoint(touch.clientX, touch.clientY) as HTMLElement | null;
                                                  const dAttr = el?.getAttribute('data-sched-day');
                                                  const hAttr = el?.getAttribute('data-sched-hour');
                                                  if (dAttr === null || hAttr === null || dAttr === undefined || hAttr === undefined) return;
                                                  const td = Number(dAttr);
                                                  const th = Number(hAttr);
                                                  if (Number.isNaN(td) || Number.isNaN(th) || td < 0 || td > 6 || th < 0 || th > 23) return;
                                                  if (scheduleGrid[td]?.[th] === gridDragState.value) return;
                                                  e.preventDefault();
                                                  const next = scheduleGrid.map((r: any, idx: any) => {
                                                    if (idx !== td) return r;
                                                    const copy = [...r];
                                                    copy[th] = gridDragState.value;
                                                    return copy;
                                                  });
                                                  setScheduleGrid(next);
                                                  if (typeof window !== 'undefined') localStorage.setItem('scheduleGrid', JSON.stringify(next));
                                                }}
                                                className={`h-6 rounded-[3px] cursor-pointer transition-colors touch-none ${
                                                  active
                                                    ? 'bg-blue-600 hover:bg-blue-500'
                                                    : theme === 'dark'
                                                    ? 'bg-slate-800/80 hover:bg-slate-700'
                                                    : 'bg-slate-200/80 hover:bg-slate-300'
                                                }`}
                                              />
                                            );
                                          })}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>

                                {(() => {
                                  const activeCount = scheduleGrid.reduce(
                                    (sum: any, r: any) => sum + r.filter(Boolean).length,
                                    0
                                  );
                                  const restCount = 168 - activeCount;
                                  return (
                                    <div className={`text-xs p-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${theme === 'dark' ? 'bg-emerald-950/20 border-emerald-800/60 text-emerald-300' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
                                      {activeCount === 0 ? (
                                        <span className="text-red-500 font-bold">⚠️ សូមជ្រើសរើសយ៉ាងហោចណាស់ ១ ម៉ោង!</span>
                                      ) : (
                                        <span>
                                          ✅ ដំណើរការ <strong>{activeCount} ម៉ោង</strong>/សប្តាហ៍ • 💤 សម្រាក <strong>{restCount} ម៉ោង</strong>/សប្តាហ៍ (តាមម៉ោងអ្នកមើល — ឧ. ម៉ោងកម្ពុជា UTC+7)
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                      {budgetType === "DAILY" && (
                        <p className={`mt-2.5 text-[11px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                          💡 ចង់កំណត់ម៉ោង/ថ្ងៃសម្រាក (ឧ. សម្រាក 11PM–6AM)? សូមប្តូរទៅ <strong>Lifetime budget</strong>។
                        </p>
                      )}
                    </div>
                  </div>

                  {/* --- ២. Ad Set Details --- */}
                  <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full min-w-0 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                    <h3 className={`font-bold border-b pb-3 flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'border-slate-700 text-white' : 'border-slate-200 text-slate-800'}`}>
                      <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>🎯</span> {lang === 'kh' ? '២. ការកំណត់គោលដៅ' : '2. Ad Set (Targeting & Placements)'}
                    </h3>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Ad set name</label>
                      <input type="text" value={adsetName} onChange={(e) => saveParam("adsetName", e.target.value, setAdsetName)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} />
                    </div>
                    
                    <div className="flex gap-4 flex-col sm:flex-row">
                      <div className="flex-1 min-w-0">
                        <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Locations</label>
                        <select id="boost-field-location" value={location} onChange={(e) => saveParam("location", e.target.value, setLocation)} className={`w-full border rounded-xl p-3 outline-none text-sm font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                          <option value="CAMBODIA">📍 ទូទាំងប្រទេសកម្ពុជា</option>
                          <option value="PHNOM_PENH">🏙️ រាជធានីភ្នំពេញ</option>
                          <option value="SIEM_REAP">🏛️ ខេត្តសៀមរាប</option>
                          <option value="BATTAMBANG">🌾 ខេត្តបាត់ដំបង</option>
                          <option value="SIANOUKVILLE">🌊 ខេត្តព្រះសីហនុ</option>
                          <option value="KAMPOT">🌴 ខេត្តកំពត</option>
                          <option value="KAMPONG_CHAM">🌳 ខេត្តកំពង់ចាម</option>
                          <option value="KAMPONG_SPEU">⛰️ ខេត្តកំពង់ស្ពឺ</option>
                          <option value="KAMPONG_THOM">🌾 ខេត្តកំពង់ធំ</option>
                          <option value="KANDAL">🏘️ ខេត្តកណ្ដាល</option>
                          <option value="KOH_KONG">🏝️ ខេត្តកោះកុង</option>
                          <option value="KRATIE">🌿 ខេត្តក្រចេះ</option>
                          <option value="MONDUL_KIRI">🌲 ខេត្តមណ្ឌលគីរី</option>
                          <option value="PREY_VENG">🌾 ខេត្តព្រៃវែង</option>
                          <option value="PURSAT">🏞️ ខេត្តពោធិ៍សាត់</option>
                          <option value="RATANAK_KIRI">🌲 ខេត្តរតនគីរី</option>
                          <option value="STUNG_TRENG">🌊 ខេត្តស្ទឹងត្រែង</option>
                          <option value="SVAY_RIENG">🛣️ ខេត្តស្វាយរៀង</option>
                          <option value="TAKEV">🏺 ខេត្តតាកែវ</option>
                          <option value="ODOR_MEANCHEY">🌳 ខេត្តឧត្តរមានជ័យ</option>
                          <option value="KEP">🏖️ ខេត្តកែប</option>
                          <option value="PAILIN">💎 ខេត្តប៉ៃលិន</option>
                          <option value="PREAH_VIHEAR">🏛️ ខេត្តព្រះវិហារ</option>
                          <option value="TBONG_KHMUM">🌴 ខេត្តត្បូងឃ្មុំ</option>
                          <option value="BANTEAY_MEANCHEY">🌾 ខេត្តបន្ទាយមានជ័យ</option>
                          <option value="KAMPONG_CHHNANG">🏺 ខេត្តកំពង់ឆ្នាំង</option>
                        </select>
                      </div>
                      <div className="flex-1 min-w-0">
                        <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Gender</label>
                        <select value={gender} onChange={(e) => saveParam("gender", e.target.value, setGender)} className={`w-full border rounded-xl p-3 outline-none text-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}>
                          <option value="ALL">All genders</option>
                          <option value="MALE">Men</option>
                          <option value="FEMALE">Women</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Age</label>
                      <div className="flex items-center gap-3">
                        <input id="boost-field-age" type="number" min="13" max="65" value={ageMin} onChange={(e) => saveParam("ageMin", e.target.value, setAgeMin)} className={`w-full border rounded-xl p-3 outline-none text-center ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                        <span className="text-slate-400 font-bold">-</span>
                        <input type="number" min="13" max="65" value={ageMax} onChange={(e) => saveParam("ageMax", e.target.value, setAgeMax)} className={`w-full border rounded-xl p-3 outline-none text-center ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`} />
                      </div>
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Detailed Targeting (Interests)</label>
                      
                      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          id="boost-field-targeting"
                          type="text"
                          value={interestQuery}
                          onChange={(e) => {
                            setInterestQuery(e.target.value);
                            localStorage.setItem("interestQuery", e.target.value);
                          }}
                          placeholder="Search interests (e.g. Shoes, Footwear)..."
                          className={`w-full border rounded-xl p-3 text-sm outline-none focus:border-blue-500 shadow-sm font-medium ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white placeholder-slate-400' : 'bg-white border-slate-300 text-slate-800'}`}
                        />
                        
                        <button
                          type="button"
                          onClick={async () => {
                            if (!interestQuery.trim()) { alert("⚠️ សូមវាយពាក្យគន្លឹះចូលក្នុងប្រអប់ជាមុនសិន!"); return; }
                            try {
                              const res = await authFetch(`/api/interests?q=${encodeURIComponent(interestQuery)}`);
                              const result = await res.json();
                              if (result.success && result.data.length > 0) {
                                const proKeywords = result.data.map((item: any) => item.name).join(", ");
                                setTargeting(proKeywords);
                                localStorage.setItem("targeting", proKeywords);
                                alert(`🔥 ទាញយក AI Pro - Fill ចំនួន ${result.data.length} ដោយជោគជ័យ!`);
                              } else { alert("⚠️ រកមិនឃើញទិន្នន័យទេ: " + (result.error || "Unknown error")); }
                            } catch (err) { console.error("Error:", err); }
                          }}
                          className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-4 py-2.5 rounded-xl text-xs font-bold hover:from-emerald-700 hover:to-teal-700 transition shrink-0 cursor-pointer shadow-sm"
                        >
                          AI Pro - Fill
                        </button>

                        <button
                          type="button"
                          onClick={() => { setTargeting(""); localStorage.removeItem("targeting"); }}
                          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-slate-700 hover:bg-slate-600 text-slate-200' : 'bg-slate-200 hover:bg-slate-300 text-slate-700'}`}
                        >
                          Clear
                        </button>
                      </div>

                      <textarea 
                        rows={3}
                        value={targeting} 
                        onChange={(e) => { setTargeting(e.target.value); localStorage.setItem("targeting", e.target.value); }} 
                        className={`w-full border rounded-xl p-3 mt-2 outline-none focus:border-blue-500 text-sm font-medium resize-y shadow-inner ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700 text-slate-200 placeholder-slate-500' : 'bg-slate-50 border-slate-300 text-slate-700'}`} 
                        placeholder="Selected keywords will appear here and sync to Ad Set..."
                      />
                    </div>

                    <div className={`border rounded-xl overflow-visible mt-2 flex-1 ${theme === 'dark' ? 'border-slate-700' : 'border-slate-200'}`}>
                      
                      {/* Placements Dropdown Header ជាមួយនឹង Smart Presets ធំជាងមុន */}
                      <div className={`p-3.5 border-b flex flex-wrap justify-between items-center select-none transition-colors gap-3 ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700 text-white' : 'bg-slate-100 border-slate-200 text-slate-800'}`}>
                        
                        <div id="boost-field-placement" onClick={() => setShowPlacementsSection(!showPlacementsSection)} className="flex items-center gap-2 cursor-pointer">
                          <label className="block text-[14px] font-extrabold cursor-pointer tracking-wide">
                            📍 Placements
                          </label>
                        </div>
                        
                        <div className="flex items-center gap-3">
                          
                          {/* 🌟 ប៊ូតុង Boost រូបភាព (ទំហំធំ) */}
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPresetModalOpen('photo'); }}
                            className="px-5 py-2.5 min-w-[125px] justify-center rounded-xl text-[13px] font-bold btn-futuristic-emerald btn-shimmer flex items-center gap-2 cursor-pointer shadow-md"
                          >
                            <span className="relative z-10 flex items-center gap-1.5">
                              <span className="text-[15px] leading-none">🖼️</span> 
                              <span className="tracking-wide">រូបភាព</span>
                            </span>
                          </button>

                          {/* 🌟 ប៊ូតុង Boost វីដេអូ (ទំហំធំ) */}
                          <button 
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPresetModalOpen('video'); }}
                            className="px-5 py-2.5 min-w-[125px] justify-center rounded-xl text-[13px] font-bold btn-futuristic-indigo btn-shimmer flex items-center gap-2 cursor-pointer shadow-md"
                          >
                            <span className="relative z-10 flex items-center gap-1.5">
                              <span className="text-[15px] leading-none">🎬</span> 
                              <span className="tracking-wide">វីដេអូ</span>
                            </span>
                          </button>

                          <button 
                            type="button" 
                            onClick={() => setShowPlacementsSection(!showPlacementsSection)}
                            className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1 cursor-pointer ml-1 transition-colors"
                          >
                            {showPlacementsSection ? "▲ លាក់" : "⚙️ បើកមើល"}
                          </button>
                        </div>

                      </div>

                      {showPlacementsSection && (
                        <div className={`p-4 flex flex-col gap-4 animate-in slide-in-from-top-2 duration-200 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                          <select 
                            value={placementType} 
                            onChange={(e) => saveParam("placementType", e.target.value, setPlacementType)} 
                            className="..."
                          >
                            <option value="ADVANTAGE">✨ Advantage+ placements</option>
                            <option value="MANUAL">⚙️ Manual placements</option>
                        </select>

                          {placementType === "MANUAL" && (
                            <div className={`flex flex-col gap-4 pt-4 border-t animate-in fade-in text-sm ${theme === 'dark' ? 'border-slate-700' : 'border-slate-100'}`}>
                              
                              {/* Devices and OS */}
                              <div className={`rounded-xl border shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                                <div className="flex justify-between items-center p-3.5 cursor-pointer select-none" onClick={() => setShowDevices(!showDevices)}>
                                    <h4 className={`font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>Devices and operating systems</h4>
                                    <span className="text-slate-500 font-black text-xs">{showDevices ? '▲' : '▼'}</span>
                                </div>
                                
                                {showDevices && (
                                    <div className="flex flex-col gap-3 px-3.5 pb-4 animate-in fade-in slide-in-from-top-2">
                                      <select value={deviceType} onChange={(e) => saveParam("deviceType", e.target.value, setDeviceType)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                          <option value="ALL">All devices (recommended)</option>
                                          <option value="MOBILE">Mobile</option>
                                          <option value="DESKTOP">Desktop</option>
                                      </select>
                                      <select value={osType} onChange={(e) => saveParam("osType", e.target.value, setOsType)} className={`w-full border rounded-xl p-2.5 outline-none cursor-pointer shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
                                          <option value="ALL">All mobile devices</option>
                                          <option value="ANDROID">Android devices only</option>
                                          <option value="IOS">iOS devices only</option>
                                          <option value="FEATURE">Feature phones only</option>
                                      </select>
                                      <label className={`flex items-center gap-2 mt-1 cursor-pointer font-medium select-none ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                          <input 
                                            type="checkbox" 
                                            checked={wifiOnly} 
                                            onChange={(e) => { 
                                              setWifiOnly(e.target.checked); 
                                              localStorage.setItem("wifiOnly", String(e.target.checked)); 
                                            }} 
                                            className={`w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer ${theme === 'dark' ? 'border-slate-600 bg-[#1C2128]' : 'border-slate-300'}`} 
                                          /> 
                                          Only when connected to Wi-Fi
                                      </label>
                                    </div>
                                )}
                              </div>

                              {/* Platforms */}
                              <div className={`border rounded-xl shadow-sm transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                                <div className={`p-3.5 font-bold flex justify-between cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlatforms(!showPlatforms)}>
                                    Platforms <span className="text-slate-500 font-black text-xs">{showPlatforms ? '▲' : '▼'}</span>
                                </div>
                                
                                {showPlatforms && (
                                  <div className={`p-4 grid grid-cols-2 gap-y-4 gap-x-2 font-medium animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.facebook} onChange={() => handlePlatformChange('facebook')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Facebook</label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.instagram} onChange={() => handlePlatformChange('instagram')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Instagram</label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.audienceNetwork} onChange={() => handlePlatformChange('audienceNetwork')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Audience Network</label>
                                    <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={platforms.messenger} onChange={() => handlePlatformChange('messenger')} className="w-4 h-4 text-blue-600 rounded border-slate-500" /> Messenger</label>
                                    <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp</label>
                                    <label className="flex items-center gap-2 cursor-not-allowed opacity-40"><input type="checkbox" disabled checked={false} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads</label>
                                  </div>
                                )}
                              </div>

                              {/* Placement Controls */}
                              <div className={`border rounded-xl shadow-sm mb-2 transition-all ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-slate-200'}`}>
                                <div className={`p-3.5 font-bold flex justify-between items-center cursor-pointer select-none ${theme === 'dark' ? 'bg-[#1C2128] text-slate-200' : 'bg-slate-50 text-slate-700'}`} onClick={() => setShowPlacementCtrls(!showPlacementCtrls)}>
                                    <span className="flex items-center gap-1">Placement controls <span className="w-3.5 h-3.5 rounded-full bg-slate-400 text-[9px] flex items-center justify-center font-bold text-white">i</span></span>
                                    <span className="text-slate-500 font-black text-xs">{showPlacementCtrls ? '▲' : '▼'}</span>
                                </div>
                                
                                {showPlacementCtrls && (
                                  <div className={`flex flex-col divide-y animate-in fade-in slide-in-from-top-2 ${theme === 'dark' ? 'divide-slate-700' : 'divide-slate-100'}`}>
                                    
                                    {/* Feeds */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('feeds')} onChange={(e) => handleGroupToggle('feeds', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('feeds')}>🪟 Feeds</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('feeds')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.feeds ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.feeds && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_feed} onChange={()=>handleDetailedPlacementChange('fb_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_profile} onChange={()=>handleDetailedPlacementChange('fb_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook profile feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_feed} onChange={()=>handleDetailedPlacementChange('ig_feed')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_profile} onChange={()=>handleDetailedPlacementChange('ig_profile')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram profile feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_marketplace} onChange={()=>handleDetailedPlacementChange('fb_marketplace')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Marketplace</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_right_col} onChange={()=>handleDetailedPlacementChange('fb_right_col')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook right column</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_explore} onChange={()=>handleDetailedPlacementChange('ig_explore')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Explore home</label>
                                            <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.fb_business} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Facebook Business Explore</label>
                                            <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.threads_feed} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Threads feed</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_notifications} onChange={()=>handleDetailedPlacementChange('fb_notifications')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Notifications</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* Stories, Status, Reels */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('stories')} onChange={(e) => handleGroupToggle('stories', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('stories')}>📱 Stories, Status, Reels</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('stories')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.stories ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.stories && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_stories} onChange={()=>handleDetailedPlacementChange('ig_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Stories</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_stories} onChange={()=>handleDetailedPlacementChange('fb_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Stories</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.msg_stories} onChange={()=>handleDetailedPlacementChange('msg_stories')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Messenger Stories</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.ig_reels} onChange={()=>handleDetailedPlacementChange('ig_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Instagram Reels</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels} onChange={()=>handleDetailedPlacementChange('fb_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook Reels</label>
                                            <label className="flex items-center gap-3 cursor-not-allowed opacity-50"><input type="checkbox" disabled checked={detailedPlacements.wa_status} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> WhatsApp Status</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* In-stream ads for reels */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('instream')} onChange={(e) => handleGroupToggle('instream', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('instream')}>▷ In-stream ads for reels</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('instream')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.instream ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.instream && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.instream_reels} onChange={()=>handleDetailedPlacementChange('instream_reels')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> In-stream for Reels</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_reels_ads} onChange={()=>handleDetailedPlacementChange('fb_reels_ads')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Ads on Facebook Reels</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* Search results */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('search')} onChange={(e) => handleGroupToggle('search', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('search')}>🔍 Search results</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('search')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.search ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.search && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.fb_search} onChange={()=>handleDetailedPlacementChange('fb_search')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Facebook search results</label>
                                            <label className="flex items-center gap-3 cursor-pointer opacity-50"><input type="checkbox" disabled checked={detailedPlacements.ig_search} className="w-4 h-4 rounded border-slate-500 bg-slate-500/20" /> Instagram search results</label>
                                          </div>
                                        )}
                                    </div>

                                    {/* Apps and sites */}
                                    <div>
                                        <div className={`p-3.5 flex justify-between items-center transition-colors ${theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-50'}`}>
                                          <div className="flex items-center gap-3">
                                            <input type="checkbox" checked={isGroupChecked('apps')} onChange={(e) => handleGroupToggle('apps', e.target.checked)} className="w-4 h-4 text-blue-600 rounded border-slate-500 cursor-pointer" />
                                            <span className={`font-semibold cursor-pointer select-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`} onClick={() => toggleAccordion('apps')}>💻 Apps and sites</span>
                                          </div>
                                          <div className="cursor-pointer px-2" onClick={() => toggleAccordion('apps')}>
                                            <span className="text-slate-500 font-black text-[10px]">{expandedPlacements.apps ? '▲' : '▼'}</span>
                                          </div>
                                        </div>
                                        {expandedPlacements.apps && (
                                          <div className={`px-10 pb-4 pt-2 flex flex-col gap-3.5 text-[13px] font-medium ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-400' : 'bg-slate-50/50 text-slate-600'}`}>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_native} onChange={()=>handleDetailedPlacementChange('an_native')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network native, banner and interstitial</label>
                                            <label className="flex items-center gap-3 cursor-pointer"><input type="checkbox" checked={detailedPlacements.an_rewarded} onChange={()=>handleDetailedPlacementChange('an_rewarded')} className="w-4 h-4 rounded border-slate-500 text-blue-600 cursor-pointer" /> Audience Network rewarded videos</label>
                                          </div>
                                        )}
                                    </div>

                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* --- {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'} Card (រួមបញ្ចូលគ្នា) --- */}
                  <div className={`p-6 rounded-2xl shadow-sm border flex flex-col gap-5 w-full min-w-0 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'}`}>
                    <h3 className={`font-bold border-b pb-3 flex items-center gap-2 text-[15px] ${theme === 'dark' ? 'border-slate-700 text-white' : 'border-slate-200 text-slate-800'}`}>
                      <span className={`p-1.5 rounded-xl ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-slate-100'}`}>🖼️</span> {lang === 'kh' ? '៣. ការរៀបចំការផ្សាយ' : '3. Ad Setup & Conversations'}
                    </h3>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>{lang === 'kh' ? 'ឈ្មោះការផ្សាយ' : 'Ad Name'}</label>
                      <input type="text" value={adName} onChange={(e) => saveParam("adName", e.target.value, setAdName)} className={`w-full border rounded-xl p-3 outline-none focus:border-blue-500 font-semibold ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'}`} placeholder="New Engagement Ad" />
                    </div>

                    {/* 🌟 Custom Dropdown ទំនើបបង្ហាញទាំង Logo Page និងឈ្មោះ */}
                    <div className="relative">
                      <div 
                        onClick={() => setIsPageMenuOpen(!isPageMenuOpen)}
                        className={`p-3 flex justify-between items-center cursor-pointer border rounded-xl transition ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-900'}`}
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                          {/* ឆែករកមើល Logo ពី pages ឬ facebookPages */}
                          {(() => {
                            const currentSelectedPage = pages.find((p: any) => p.id === selectedPage) || facebookPages.find((p: any) => p.id === selectedPage);
                            return currentSelectedPage?.picture?.data?.url ? (
                              <img loading="lazy" decoding="async" src={currentSelectedPage.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border" alt="Page Logo" />
                            ) : (
                              <div className="w-7 h-7 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                            );
                          })()}
                          
                          <span className="font-bold text-sm truncate block flex-1 min-w-0">
                            {selectedPage ? (pages.find((p: any) => p.id === selectedPage)?.name || facebookPages.find((p: any) => p.id === selectedPage)?.name || "Selected Page") : "Select a Page..."}
                          </span>
                        </div>
                        <span className="text-xs text-blue-500 shrink-0 font-bold">▼</span>
                      </div>

                      {/* Menu List ធ្លាក់ចុះ */}
                      {isPageMenuOpen && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setIsPageMenuOpen(false)}></div>
                          <div className={`absolute top-[110%] left-0 w-full border rounded-xl shadow-2xl z-50 max-h-60 overflow-y-auto p-1.5 flex flex-col gap-1 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-300'}`}>
                            {pages && pages.length > 0 ? (
                              pages.map((page: any) => (
                                <div 
                                  key={page.id} 
                                  onClick={() => {
                                    setSelectedPage(page.id);
                                    localStorage.setItem("selectedPage", page.id);
                                    setFbPageName(page.name);
                                    localStorage.setItem("fbPageName", page.name);
                                    setIsPageMenuOpen(false);
                                  }}
                                  className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                                >
                                  {page.picture?.data?.url ? (
                                    <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200" alt="Page Logo" />
                                  ) : (
                                    <div className="w-7 h-7 bg-[#1877F2] text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                                  )}
                                  <span className="text-sm truncate">{page.name}</span>
                                </div>
                              ))
                            ) : facebookPages && facebookPages.length > 0 ? (
                              facebookPages.map((page: any) => (
                                <div 
                                  key={page.id} 
                                  onClick={() => {
                                    setSelectedPage(page.id);
                                    localStorage.setItem("selectedPage", page.id);
                                    setFbPageName(page.name);
                                    localStorage.setItem("fbPageName", page.name);
                                    setIsPageMenuOpen(false);
                                  }}
                                  className={`p-2.5 rounded-lg flex items-center gap-3 cursor-pointer transition ${selectedPage === page.id ? 'bg-blue-600 text-white font-bold' : (theme === 'dark' ? 'hover:bg-[#1C2128]' : 'hover:bg-slate-100')}`}
                                >
                                  {page.picture?.data?.url ? (
                                    <img loading="lazy" decoding="async" src={page.picture.data.url} className="w-8 h-8 rounded-full object-cover shrink-0 border" alt="Logo" />
                                  ) : (
                                    <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center text-xs font-bold shrink-0">f</div>
                                  )}
                                  <span className="text-sm truncate">{page.name}</span>
                                </div>
                              ))
                            ) : (
                              <div className="p-3 text-xs text-slate-400 text-center">គ្មាន Page ត្រូវបង្ហាញទេ (សូម Connect Facebook)</div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div>
                      <label className={`block text-sm font-semibold mb-1.5 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-600'}`}>Ad creative</label>
                      <div className={`border rounded-xl overflow-visible shadow-sm relative ${theme === 'dark' ? 'border-slate-700 bg-[#0B0F17]' : 'border-slate-200 bg-white'}`}>
                        <div className="p-4">
                          <div className={`w-full border rounded-xl p-3 flex items-center justify-between mb-4 shadow-sm relative overflow-hidden group ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600' : 'bg-white border-slate-300'}`}>
                            <div className="flex items-center gap-3 flex-1 min-w-0 pr-2">
                              {fetchingPosts ? (
                                <span className="text-slate-500 font-medium text-sm">⏳ កំពុងទាញយក...</span>
                              ) : (
                                <>
                                  {selectedPostData?.full_picture ? (
                                    <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-12 h-12 object-cover rounded-xl shrink-0 border" />
                                  ) : (
                                    <div className="w-12 h-12 rounded-xl shrink-0 flex items-center justify-center text-[10px] border bg-slate-100 text-slate-400">No Img</div>
                                  )}
                                  <div className="flex flex-col min-w-0 flex-1">
                                    <span className={`font-medium text-[13px] line-clamp-2 leading-snug ${theme === 'dark' ? 'text-slate-200' : 'text-slate-700'}`}>
                                      {selectedPostData?.message || (selectedPost ? `Post ID: ${selectedPost}` : "[សូមចុច Select post ជាមុនសិន]")}
                                    </span>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 mb-2">
                            <button id="boost-field-post" type="button" onClick={() => { setPostSelectionContext('create'); setIsPostMenuOpen(true); }} className="flex-1 btn-futuristic btn-shimmer rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md">
                              <span className="relative z-10 flex items-center gap-2">
                                <span className="text-lg leading-none mb-0.5">📄</span> <span>{lang === 'kh' ? 'ជ្រើសរើសផុស' : 'Select Post'}</span>
                              </span>
                            </button>
                            <button type="button" onClick={() => setIsCreatePostOpen(true)} className={`flex-1 border rounded-xl py-3 text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                              + Create post
                            </button>
                          </div>
                          <span onClick={() => setIsEnterPostIdModalOpen(true)} className="text-[#1877F2] text-[13px] font-semibold cursor-pointer hover:underline inline-block mt-2">Enter post ID</span>
                        </div>
                      </div>
                    </div>

                    {/* Call to Action */}
                    <div>
                      <label className={`block text-[13px] font-bold mb-1.5 flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>Call to action</label>
                      <select id="boost-field-cta" value={normalizeCallToAction(callToAction)} onChange={(e) => saveParam("callToAction", e.target.value, setCallToAction)} className={`w-full border rounded-xl p-3 text-[14px] font-medium outline-none focus:border-[#1877F2] focus:ring-1 focus:ring-[#1877F2] shadow-sm cursor-pointer ${theme === 'dark' ? 'bg-[#0D1117] border-slate-600 text-white' : 'bg-white border-slate-300 text-slate-800'}`}>
                        <option value="SEND_MESSAGE">Send message</option>
                        <option value="LEARN_MORE">Learn more</option>
                        <option value="SHOP_NOW">Shop now</option>
                        <option value="NO_BUTTON">No button</option>
                      </select>
                      {(selectedPostData?.attachments?.data?.[0]?.subattachments?.data?.length || 0) > 1 && normalizeCallToAction(callToAction) === 'SEND_MESSAGE' && (
                        <p className={`mt-2 text-[11px] leading-relaxed rounded-lg px-3 py-2 border ${theme === 'dark' ? 'bg-blue-950/30 border-blue-800/60 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
                          💡 <strong>ចំណាំសម្រាប់ផុសរូបច្រើនសន្លឹក៖</strong> Facebook មិនអនុញ្ញាតឱ្យកែបន្ថែមប៊ូតុង Send Message លើផុសរូបច្រើនសន្លឹកចាស់ៗដោយផ្ទាល់ទេ — ពេលបងចុច Boost ប្រព័ន្ធនឹងបម្លែងរូបភាពទាំងអស់ជា Ad Creative មានប៊ូតុង Send Message ដោយស្វ័យប្រវត្តិ (ឬបងអាចប្រើ + Create post ថ្មីក៏បាន)។
                        </p>
                      )}
                    </div>

                    {/* ============================================== */}
                    {/* 🌟 ផ្នែក Conversation (ស្ថិតក្នុងទម្រង់ Dropdown ទំនើប) */}
                    {/* ============================================== */}
                    <div className={`rounded-2xl border shadow-sm overflow-hidden mb-6 transition-colors ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-white' : 'bg-white border-slate-200 text-slate-800'}`}>
                      
                      {/* Header សម្រាប់ចុចបើក/បិទ */}
                      <div 
                        onClick={() => setShowConversationSection(!showConversationSection)}
                        className={`p-4 flex justify-between items-center cursor-pointer select-none transition-colors ${theme === 'dark' ? 'bg-[#1C2128] hover:bg-[#4E4F50]' : 'bg-slate-100 hover:bg-slate-200'}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="text-xl">💬</span>
                          <div>
                            <h3 className="font-bold text-[14px]">Conversations</h3>
                            <p className="text-xs text-slate-400">Create the messaging experience people see after they tap on your ad.</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-blue-600">
                            {showConversationSection ? "▲ លាក់ការកំណត់" : "▼ បើកទម្លាក់មើល"}
                          </span>
                        </div>
                      </div>

                      {/* មាតិកាខាងក្នុង (លាក់/បង្ហាញ អាស្រ័យលើ State) */}
                      {showConversationSection && (
                        <div className="p-5 border-t border-slate-200 dark:border-slate-700 animate-in fade-in duration-200 space-y-4">
                          
                          <div className="flex gap-2 mb-4 flex-wrap">
                            <button type="button" onClick={() => setTemplateTab("suggested")} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition cursor-pointer ${templateTab === "suggested" ? (theme === 'dark' ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-50 text-[#1877F2]') : (theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-slate-600 hover:bg-slate-100')}`}>
                              {lang === 'kh' ? 'គំរូណែនាំ (Suggested)' : 'Suggested template'}
                            </button>
                            <button type="button" onClick={() => setTemplateTab("saved")} className={`px-4 py-2 rounded-xl text-[13px] font-bold transition cursor-pointer flex items-center gap-1.5 ${templateTab === "saved" ? (theme === 'dark' ? 'bg-blue-900/50 text-blue-400' : 'bg-blue-50 text-[#1877F2]') : (theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-slate-600 hover:bg-slate-100')}`}>
                              <span>{lang === 'kh' ? 'គំរូបានរក្សាទុក (Saved)' : 'Saved templates'}</span>
                              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${templateTab === 'saved' ? 'bg-[#1877F2] text-white' : (theme === 'dark' ? 'bg-slate-700 text-slate-300' : 'bg-slate-200 text-slate-600')}`}>
                                {savedMsgTemplates.length}
                              </span>
                            </button>
                          </div>

                          {templateTab === "suggested" ? (
                            <div className={`border rounded-xl p-5 mb-4 shadow-sm min-w-0 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                              <div className={`font-bold text-sm mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Greeting</div>
                              <div className={`text-[13px] mb-4 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-400' : 'text-slate-700'}`}>{msgGreeting}</div>

                              <div className={`font-bold text-sm mb-1.5 ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>Questions and responses</div>
                              <div className={`text-[13px] flex flex-col gap-1.5 mb-2 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-400' : 'text-slate-700'}`}>
                                {msgQuestions.filter((q: any) => q.q.trim() !== "").map((item: any, idx: any) => (
                                  <div key={idx}>{idx + 1}. {item.q}</div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <div className={`border rounded-xl p-4 mb-4 shadow-sm min-w-0 space-y-2.5 ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                              {savedMsgTemplates.length === 0 ? (
                                <div className={`text-center py-6 text-[13px] ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
                                  {lang === 'kh'
                                    ? 'មិនទាន់មានគំរូរក្សាទុកទេ — ចុច "+ Create template" ដើម្បីបង្កើតថ្មី។'
                                    : 'No saved templates yet — click "+ Create template" to create one.'}
                                </div>
                              ) : (
                                savedMsgTemplates.map((tpl: any) => (
                                  <div
                                    key={tpl.id}
                                    className={`p-3 rounded-xl border flex flex-col gap-2 ${
                                      editingTemplateId === tpl.id
                                        ? (theme === 'dark' ? 'border-blue-500 bg-blue-950/20' : 'border-[#1877F2] bg-blue-50/60')
                                        : (theme === 'dark' ? 'border-slate-700 bg-[#1C2128]' : 'border-slate-200 bg-white')
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className={`font-bold text-[13px] truncate ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                          {tpl.name}
                                          {tpl.creativeId && (
                                            <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                              FB Synced
                                            </span>
                                          )}
                                        </div>
                                        <div className={`text-[12px] truncate ${theme === 'dark' ? 'text-slate-400' : 'text-slate-600'}`}>
                                          {tpl.greeting}
                                        </div>
                                        <div className={`text-[11px] mt-0.5 ${theme === 'dark' ? 'text-slate-500' : 'text-slate-400'}`}>
                                          {tpl.questions.filter((q: any) => q.q.trim() !== "").length} {lang === 'kh' ? 'សំណួរ' : 'questions'}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => handleApplySavedTemplate(tpl)}
                                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-[#1877F2] hover:bg-[#166FE5] text-white cursor-pointer transition"
                                        >
                                          {lang === 'kh' ? 'ប្រើ' : 'Use'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            handleApplySavedTemplate(tpl);
                                            setIsEditingConversations(true);
                                          }}
                                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition border ${theme === 'dark' ? 'border-slate-600 text-slate-200 hover:bg-slate-700' : 'border-slate-300 text-slate-700 hover:bg-slate-100'}`}
                                        >
                                          ✎
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteSavedTemplate(tpl.id)}
                                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/40 dark:hover:bg-rose-900/50 dark:text-rose-300 cursor-pointer transition"
                                        >
                                          🗑
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          )}

                          <div className="flex gap-3 flex-wrap">
                            <button type="button" onClick={() => setIsEditingConversations(true)} className={`border rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                              <span>✎</span> {lang === 'kh' ? 'កែប្រែ (Edit)' : 'Edit'}
                            </button>
                            <button type="button" onClick={handleOpenCreateTemplate} className={`border rounded-xl px-5 py-2.5 text-sm font-semibold shadow-sm flex items-center gap-2 transition cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
                              <span>+</span> {lang === 'kh' ? 'បង្កើតគំរូថ្មី (Create template)' : 'Create template'}
                            </button>
                          </div>

                        </div>
                      )}

                    </div>
                  </div>
                  

                </div>

                {/* ========================================== */}
                {/* 🌟 ផ្នែកខាងស្តាំ (Right Column): យក 5 ផ្នែក */}
                {/* ========================================== */}
                <div className="xl:col-span-5 w-full sticky top-20 shrink-0 flex flex-col gap-6">
                  
                  {/* Campaign Score (Dynamic Bilingual Checklist) */}
                  {(() => {
                    const budgetNum = Number(budget);
                    const durationNum = Number(duration);
                    const minAgeNum = Number(ageMin);
                    const maxAgeNum = Number(ageMax);
                    const isLifetimeValid =
                      budgetType !== "LIFETIME" ||
                      (useCustomScheduleDates
                        ? Boolean(customStartDateTime && customEndDateTime)
                        : Number.isFinite(durationNum) && durationNum >= 1);
                    const hasAdAccount = Boolean(String(selectedAdAccount || "").trim());
                    const hasPage = Boolean(String(selectedPage || "").trim());
                    const hasPost = Boolean(String(selectedPost || "").trim());
                    const hasCampaignName = String(campaignName || "").trim().length >= 3;
                    const hasValidBudget = Number.isFinite(budgetNum) && budgetNum >= 1 && isLifetimeValid;
                    const hasLocation = String(location || "").trim().length > 0;
                    const hasValidAge =
                      Number.isFinite(minAgeNum) &&
                      Number.isFinite(maxAgeNum) &&
                      minAgeNum >= 13 &&
                      maxAgeNum <= 65 &&
                      minAgeNum <= maxAgeNum;
                    const hasTargeting = String(targeting || "").trim().length > 0;
                    const normalizedCta = normalizeCallToAction(callToAction);
                    const hasCtaAndMsg =
                      conversionLocation === "MESSAGES"
                        ? normalizedCta !== "NO_BUTTON" && String(msgGreeting || "").trim().length > 0
                        : Boolean(normalizedCta);
                    const hasPlacement = Boolean(String(placementType || "").trim());

                    const scoreChecks = [
                      {
                        key: "account_page",
                        ok: hasAdAccount && hasPage,
                        points: 15,
                        kh: "ភ្ជាប់ Ad Account និង Page",
                        en: "Ad Account & Page selected",
                        hintKh: !hasAdAccount ? "សូមជ្រើសរើស Ad Account" : "សូមជ្រើសរើស Facebook Page",
                        hintEn: !hasAdAccount ? "Please select an Ad Account" : "Please select a Facebook Page",
                      },
                      {
                        key: "post",
                        ok: hasPost,
                        points: 20,
                        kh: "ជ្រើសរើស Post សម្រាប់ Boost",
                        en: "Select a post to boost",
                        hintKh: "សូមជ្រើសរើស Post ឬបញ្ចូល Post ID",
                        hintEn: "Select a post or enter a Post ID",
                      },
                      {
                        key: "campaign_name",
                        ok: hasCampaignName,
                        points: 10,
                        kh: "ឈ្មោះយុទ្ធនាការ",
                        en: "Campaign name",
                        hintKh: "សូមបញ្ចូលឈ្មោះយុទ្ធនាការយ៉ាងតិច 3 តួ",
                        hintEn: "Enter at least 3 characters",
                      },
                      {
                        key: "budget",
                        ok: hasValidBudget,
                        points: 15,
                        kh: "ទឹកលុយ និងរយៈពេល",
                        en: "Budget & duration",
                        hintKh:
                          budgetType === "LIFETIME" && !isLifetimeValid
                            ? "សូមកំណត់ចំនួនថ្ងៃ ឬកាលបរិច្ឆេទចាប់ផ្តើម/បញ្ចប់"
                            : "សូមដាក់ទឹកប្រាក់យ៉ាងតិច $1",
                        hintEn:
                          budgetType === "LIFETIME" && !isLifetimeValid
                            ? "Set duration days or custom start/end dates"
                            : "Set budget to at least $1",
                      },
                      {
                        key: "location",
                        ok: hasLocation,
                        points: 10,
                        kh: "ទីតាំងគោលដៅ",
                        en: "Target location",
                        hintKh: "សូមជ្រើសរើសទីតាំងអតិថិជន",
                        hintEn: "Please select a target location",
                      },
                      {
                        key: "age",
                        ok: hasValidAge,
                        points: 5,
                        kh: "ជួរអាយុ (13–65)",
                        en: "Age range (13–65)",
                        hintKh: "សូមកំណត់អាយុចាប់ពី 13 ដល់ 65 ឱ្យត្រឹមត្រូវ",
                        hintEn: "Set a valid age range between 13 and 65",
                      },
                      {
                        key: "targeting",
                        ok: hasTargeting,
                        points: 10,
                        kh: "ចំណាប់អារម្មណ៍ (Interests)",
                        en: "Detailed targeting (Interests)",
                        hintKh: "សូមវាយឬប្រើ AI Pro - Fill ដើម្បីបំពេញ Interests",
                        hintEn: "Add keywords or click AI Pro - Fill",
                      },
                      {
                        key: "cta_msg",
                        ok: hasCtaAndMsg,
                        points: 10,
                        kh: "ប៊ូតុង CTA និងសារស្វាគមន៍",
                        en: "CTA button & greeting message",
                        hintKh: "សូមជ្រើសរើសប៊ូតុង CTA និងបំពេញសារស្វាគមន៍",
                        hintEn: "Select a CTA button and enter a greeting message",
                      },
                      {
                        key: "placement",
                        ok: hasPlacement,
                        points: 5,
                        kh: "ទីតាំងបង្ហាញ (Placement)",
                        en: "Placement setting",
                        hintKh: "សូមជ្រើសរើស Placement",
                        hintEn: "Please select a placement setting",
                      },
                    ];

                    const totalScore = scoreChecks.reduce((sum, item) => sum + (item.ok ? item.points : 0), 0);
                    const missingChecks = scoreChecks.filter((item) => !item.ok);
                    const isComplete = totalScore === 100;
                    const isMedium = totalScore >= 70 && totalScore < 100;

                    const ringColor = isComplete
                      ? "border-[#31A24C]"
                      : isMedium
                      ? "border-amber-500"
                      : "border-rose-500";
                    const cardTone = isComplete
                      ? theme === "dark"
                        ? "bg-emerald-950/30 border-emerald-700"
                        : "bg-emerald-50/80 border-emerald-400"
                      : isMedium
                      ? theme === "dark"
                        ? "bg-amber-950/25 border-amber-700"
                        : "bg-amber-50/90 border-amber-400"
                      : theme === "dark"
                      ? "bg-rose-950/25 border-rose-700"
                      : "bg-rose-50/90 border-rose-400";
                    const barColor = isComplete
                      ? "bg-[#31A24C]"
                      : isMedium
                      ? "bg-amber-500"
                      : "bg-rose-500";

                    const jumpToMissingField = (key: string) => {
                      const targetMap: Record<string, string> = {
                        account_page: "boost-field-campaign-name",
                        post: "boost-field-post",
                        campaign_name: "boost-field-campaign-name",
                        budget: "boost-field-budget",
                        location: "boost-field-location",
                        age: "boost-field-age",
                        targeting: "boost-field-targeting",
                        cta_msg: "boost-field-cta",
                        placement: "boost-field-placement",
                      };

                      if (key === "placement") setShowPlacementsSection(true);
                      if (key === "cta_msg" && conversionLocation === "MESSAGES") setShowConversationSection(true);

                      const targetId = targetMap[key];
                      if (!targetId) return;

                      window.setTimeout(() => {
                        const el = document.getElementById(targetId);
                        if (!el) return;
                        el.scrollIntoView({ behavior: "smooth", block: "center" });
                        if (typeof (el as HTMLElement).focus === "function") {
                          try {
                            (el as HTMLElement).focus({ preventScroll: true });
                          } catch {}
                        }
                        el.classList.add("ring-4", "ring-[#1877F2]/50", "transition-shadow");
                        window.setTimeout(() => {
                          el.classList.remove("ring-4", "ring-[#1877F2]/50");
                        }, 1600);
                      }, 80);
                    };

                    return (
                      <div className={`border rounded-2xl w-full shadow-sm overflow-hidden transition-colors ${cardTone}`}>
                        <div className="w-full p-4 flex items-center gap-3 text-left">
                          <div className={`w-11 h-11 shrink-0 rounded-full bg-white border-[3px] ${ringColor} flex items-center justify-center text-[13px] font-extrabold text-[#050505] shadow-sm`}>
                            {totalScore}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className={`font-bold text-[14px] flex items-center gap-1.5 ${theme === "dark" ? "text-white" : "text-[#050505]"}`}>
                              <span>{lang === "kh" ? "ពិន្ទុយុទ្ធនាការ (Campaign Score)" : "Campaign Score"}</span>
                            </div>
                            <div className={`text-[12px] leading-snug ${theme === "dark" ? "text-slate-300" : "text-[#4B4F56]"}`}>
                              {isComplete
                                ? lang === "kh"
                                  ? "ល្អឥតខ្ចោះ! បងបានបំពេញគ្រប់លក្ខខណ្ឌ 100% ហើយ។"
                                  : "You're using our recommended setup (100% complete)."
                                : lang === "kh"
                                ? `ចុចលើចំណុចខាងក្រោមដើម្បីទៅបំពេញឱ្យដល់ 100%`
                                : `Click any missing item below to jump right to it`}
                            </div>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="px-4 pb-3">
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${theme === "dark" ? "bg-slate-700" : "bg-white/90"}`}>
                            <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${totalScore}%` }} />
                          </div>
                        </div>

                        {/* Only show missing items (no point numbers, click to scroll & focus) */}
                        {!isComplete && (
                          <div className={`border-t px-3 py-2.5 flex flex-col gap-1.5 text-[12px] ${theme === "dark" ? "border-white/10 bg-[#0D1117]/60" : "border-black/5 bg-white/75"}`}>
                            {missingChecks.map((item) => (
                              <button
                                key={item.key}
                                type="button"
                                onClick={() => jumpToMissingField(item.key)}
                                className={`w-full text-left flex items-start gap-2 rounded-xl px-2.5 py-2 cursor-pointer transition group ${
                                  theme === "dark"
                                    ? "hover:bg-white/10"
                                    : "hover:bg-amber-100/70"
                                }`}
                              >
                                <span className="shrink-0 mt-0.5">⚠️</span>
                                <div className="min-w-0 flex-1">
                                  <div className={`font-semibold leading-snug group-hover:underline ${theme === "dark" ? "text-white" : "text-slate-800"}`}>
                                    {lang === "kh" ? item.kh : item.en}
                                    <span className={`ml-1 font-normal text-[11px] ${theme === "dark" ? "text-slate-400" : "text-slate-500"}`}>
                                      ({lang === "kh" ? item.en : item.kh})
                                    </span>
                                  </div>
                                  <div className={`text-[11px] ${theme === "dark" ? "text-amber-300/90" : "text-amber-700"}`}>
                                    {lang === "kh" ? item.hintKh : item.hintEn}
                                  </div>
                                </div>
                                <span className={`shrink-0 self-center text-[12px] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition ${theme === "dark" ? "text-slate-200" : "text-slate-700"}`}>
                                  →
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Ad Preview Area */}
                  <div className={`rounded-2xl border overflow-hidden shadow-sm flex flex-col w-full ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-[#F0F2F5] border-gray-300'}`}>
                    <div className={`border-b ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-gray-200'}`}>
                      <div className={`flex justify-between items-center p-3 border-b ${theme === 'dark' ? 'border-slate-700' : 'border-gray-100'}`}>
                        <div className="flex items-center gap-2">
                          <div className="w-9 h-5 bg-[#1877F2] rounded-full relative cursor-pointer"><div className="w-4 h-4 bg-white rounded-full absolute right-0.5 top-0.5 shadow"></div></div>
                          <span className={`font-semibold text-[14px] ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>Ad preview</span>
                        </div>
                        <div className={`flex rounded-xl p-0.5 border ${theme === 'dark' ? 'bg-[#0B0F17] border-slate-700' : 'bg-[#F5F6F8] border-gray-200'}`}>
                          <button type="button" className={`px-3 py-1 rounded-lg shadow-sm text-[12px] font-semibold text-[#1877F2] ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-white'}`}>Ad</button>
                          <button type="button" className={`px-3 py-1 text-[12px] font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>Destination</button>
                        </div>
                      </div>
                      
                      {/* Real Placement Switcher */}
                      <div className={`flex items-center justify-between p-2.5 overflow-x-auto min-w-0 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button type="button" className={`w-8 h-8 rounded-xl flex items-center justify-center border border-transparent ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>💻</button>
                          <button type="button" className={`w-12 h-8 rounded-xl flex items-center justify-center gap-1 text-[10px] border border-transparent ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>📱 ▼</button>
                          <div className={`h-4 w-px mx-2 ${theme === 'dark' ? 'bg-slate-600' : 'bg-gray-300'}`}></div>
                          
                          <div className="relative group">
                            <select value={previewMode} onChange={(e) => setPreviewMode(e.target.value)} className={`appearance-none border rounded-xl px-3 py-1.5 pr-8 text-[12px] font-bold outline-none cursor-pointer transition shadow-sm ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200' : 'bg-slate-50 border-slate-300 text-slate-700'}`}>
                                <option value="fb_feed">Facebook Feed</option>
                                <option value="ig_feed">Instagram Feed</option>
                                <option value="stories">Stories & Reels</option>
                                <option value="marketplace">Marketplace</option>
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-500 text-xs">▼</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" className={`w-8 h-8 rounded-xl flex items-center justify-center text-[14px] ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>⤢</button>
                          <button type="button" className={`w-8 h-8 rounded-xl flex items-center justify-center text-[14px] ${theme === 'dark' ? 'text-slate-400 hover:bg-[#1C2128]' : 'text-[#65676B] hover:bg-gray-100'}`}>➦ ▼</button>
                        </div>
                      </div>
                    </div>

                    <div className={`p-4 flex gap-4 overflow-x-auto items-start min-h-[450px] justify-center ${theme === 'dark' ? 'bg-[#0B0F17]' : 'bg-[#F0F2F5]'}`}>
                      {selectedPostData ? (
                        <>
                          {/* FB Feed Card */}
                          {previewMode === "fb_feed" && (
                            <div className={`w-[280px] shrink-0 rounded-2xl shadow border overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 mx-auto ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-gray-200'}`}>
                              <div className="p-3.5 flex justify-between items-start">
                                <div className="flex items-center gap-2.5">
                                  {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className={`w-9 h-9 rounded-full object-cover border ${theme === 'dark' ? 'border-slate-600' : 'border-gray-100'}`} /> : <div className="w-9 h-9 bg-gray-400 rounded-full"></div>}
                                  <div>
                                    <div className={`font-bold text-[13px] leading-tight ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>{selectedPageData?.name || "Page Name"}</div>
                                    <div className={`text-[11px] flex items-center gap-1 ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>Sponsored <span className="text-[5px]">●</span> 🌎</div>
                                  </div>
                                </div>
                                <span className={`tracking-widest text-[16px] -mt-2 ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>...</span>
                              </div>
                              {postMessage && (
                                <div className={`px-3.5 pb-2.5 text-[13px] leading-[1.5] break-words whitespace-pre-line ${theme === 'dark' ? 'text-slate-300' : 'text-[#050505]'}`}>
                                  {isCaptionExpanded || !isCaptionTruncated ? (
                                    <>
                                      {postMessage}
                                      {isCaptionTruncated && (
                                        <>
                                          {" "}
                                          <button
                                            type="button"
                                            onClick={() => setIsCaptionExpanded(false)}
                                            className={`font-semibold hover:underline cursor-pointer ${theme === 'dark' ? 'text-slate-400 hover:text-slate-200' : 'text-[#65676B] hover:text-[#050505]'}`}
                                          >
                                            {lang === 'kh' ? 'បង្រួម' : 'See less'}
                                          </button>
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      {previewCaption}
                                      <span>... </span>
                                      <button
                                        type="button"
                                        onClick={() => setIsCaptionExpanded(true)}
                                        className={`font-semibold hover:underline cursor-pointer ${theme === 'dark' ? 'text-slate-400 hover:text-slate-200' : 'text-[#65676B] hover:text-[#050505]'}`}
                                      >
                                        {lang === 'kh' ? 'មើលបន្ថែម' : 'See more'}
                                      </button>
                                    </>
                                  )}
                                </div>
                              )}
                              
                              {selectedPostData?.attachments?.data?.[0]?.subattachments?.data ? (
                                <div className={`grid grid-cols-2 gap-0.5 w-full max-h-[280px] overflow-hidden relative ${theme === 'dark' ? 'bg-slate-800' : 'bg-gray-200'}`}>
                                  {selectedPostData.attachments.data[0].subattachments.data.slice(0, 3).map((sub: any, idx: number) => (
                                    <img loading="lazy" decoding="async" key={idx} src={sub.media?.image?.src || selectedPostData.full_picture} className="w-full h-[135px] object-cover" alt="Ad sub" />
                                  ))}
                                  {selectedPostData.attachments.data[0].subattachments.data.length > 3 ? (
                                    <div className="relative w-full h-[135px]">
                                      <img loading="lazy" decoding="async" src={selectedPostData.attachments.data[0].subattachments.data[3].media?.image?.src || selectedPostData.full_picture} className="w-full h-full object-cover brightness-75" alt="Ad extra" />
                                      <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-white font-bold text-xl">
                                        +{selectedPostData.attachments.data[0].subattachments.data.length - 3}
                                      </div>
                                    </div>
                                  ) : (
                                    selectedPostData.attachments.data[0].subattachments.data[2] && (
                                      <img loading="lazy" decoding="async" src={selectedPostData.attachments.data[0].subattachments.data[2].media?.image?.src} className="w-full h-[135px] object-cover" alt="Ad 3" />
                                    )
                                  )}
                                </div>
                              ) : selectedPostData?.full_picture ? (
                                <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-full object-cover max-h-[300px]" alt="Ad single" />
                              ) : (
                                <div className={`w-full h-[200px] flex items-center justify-center text-xs ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-500' : 'bg-gray-100 text-gray-400'}`}>No Image</div>
                              )}

                              {normalizeCallToAction(callToAction) !== 'NO_BUTTON' && (
                                <div className={`px-3.5 py-2.5 flex justify-between items-center ${theme === 'dark' ? 'bg-[#1C2128]' : 'bg-[#F0F2F5]'}`}>
                                  <div className="flex flex-col">
                                      <span className={`text-[10px] uppercase font-semibold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>
                                        {normalizeCallToAction(callToAction) === 'SEND_MESSAGE' ? 'CHAT IN MESSENGER' : 'FACEBOOK PAGE'}
                                      </span>
                                      <span className={`font-bold text-[14px] ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>
                                        {normalizeCallToAction(callToAction) === 'SEND_MESSAGE' ? 'Send message' : normalizeCallToAction(callToAction) === 'LEARN_MORE' ? 'Learn more' : 'Shop now'}
                                      </span>
                                  </div>
                                  <button type="button" className={`px-3.5 py-1.5 rounded-xl text-[13px] font-bold ${theme === 'dark' ? 'bg-[#4E4F50] text-white' : 'bg-[#E4E6EB] text-[#050505]'}`}>
                                    {normalizeCallToAction(callToAction) === 'SEND_MESSAGE' ? 'Send' : normalizeCallToAction(callToAction) === 'SHOP_NOW' ? 'Shop' : 'More'}
                                  </button>
                                </div>
                              )}

                              <div className={`px-3.5 py-2.5 flex justify-between text-[12px] border-t ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-400' : 'bg-white border-gray-200 text-[#65676B]'}`}>
                                <div className="flex gap-4 font-semibold">
                                  <span className="cursor-pointer hover:text-blue-500 transition">👍 {selectedPostData?.likesCount > 0 ? selectedPostData.likesCount : 'Like'}</span>
                                  <span className="cursor-pointer hover:text-blue-500 transition">💬 {selectedPostData?.commentsCount > 0 ? selectedPostData.commentsCount : 'Comment'}</span>
                                  <span className="cursor-pointer hover:text-blue-500 transition">⤴️ {selectedPostData?.sharesCount > 0 ? selectedPostData.sharesCount : 'Share'}</span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* IG Feed Card */}
                          {previewMode === "ig_feed" && (
                            <div className={`w-[280px] shrink-0 rounded-2xl shadow border overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 mx-auto ${theme === 'dark' ? 'bg-[#000000] border-slate-800' : 'bg-white border-gray-200'}`}>
                              <div className={`p-3.5 flex justify-between items-center border-b ${theme === 'dark' ? 'border-slate-800' : 'border-gray-100'}`}>
                                <div className="flex items-center gap-2.5">
                                  {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-7 h-7 rounded-full object-cover" /> : <div className="w-7 h-7 bg-gray-400 rounded-full"></div>}
                                  <span className={`font-bold text-[12px] ${theme === 'dark' ? 'text-white' : 'text-[#262626]'}`}>{selectedPageData?.name || "Page Name"}</span>
                                </div>
                                <span className={`text-[16px] font-bold ${theme === 'dark' ? 'text-white' : 'text-[#262626]'}`}>⋮</span>
                              </div>
                              {selectedPostData?.full_picture ? (
                                <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-full aspect-square object-cover" alt="Ad" />
                              ) : (
                                <div className={`w-full aspect-square flex items-center justify-center text-xs ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-500' : 'bg-gray-100 text-slate-400'}`}>No Image</div>
                              )}
                              <div className={`px-3.5 py-2.5 flex justify-between items-center border-y ${theme === 'dark' ? 'bg-[#121212] border-slate-800' : 'bg-[#F0F2F5] border-gray-200'}`}>
                                <span className={`font-bold text-[13px] flex items-center gap-1 ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>💬 Chat in Messenger</span>
                                <span className="text-[#1877F2] text-[14px] font-bold">›</span>
                              </div>
                              <div className={`p-3.5 ${theme === 'dark' ? 'bg-[#000000]' : 'bg-white'}`}>
                                <div className={`flex gap-3 text-[18px] mb-1 ${theme === 'dark' ? 'text-white' : 'text-black'}`}><span className="cursor-pointer">♡</span><span className="cursor-pointer">🗨</span><span className="cursor-pointer">↗</span></div>
                                <div className={`text-[12px] line-clamp-2 mt-1 break-words whitespace-normal ${theme === 'dark' ? 'text-slate-300' : 'text-[#262626]'}`}><span className="font-bold">{selectedPageData?.name || "Page"}</span> {selectedPostData?.message}</div>
                              </div>
                            </div>
                          )}

                          {/* Stories & Reels Card */}
                          {previewMode === "stories" && (
                            <div className="w-[240px] h-[426px] shrink-0 bg-black rounded-2xl shadow-lg border border-slate-700 overflow-hidden flex flex-col relative animate-in fade-in zoom-in-95 duration-200 mx-auto">
                                {selectedPostData?.full_picture ? (
                                  <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="absolute inset-0 w-full h-full object-cover opacity-85" alt="Ad" />
                                ) : (
                                  <div className="absolute inset-0 w-full h-full bg-slate-800 flex items-center justify-center text-slate-500 text-xs">No Image</div>
                                )}
                                <div className="absolute top-0 left-0 right-0 p-3.5 flex items-center gap-2.5 bg-gradient-to-b from-black/60 to-transparent">
                                  {selectedPageData?.picture?.data?.url ? <img loading="lazy" decoding="async" src={selectedPageData.picture.data.url} className="w-8 h-8 rounded-full object-cover border border-white/50" /> : <div className="w-8 h-8 bg-gray-400 rounded-full border border-white/50"></div>}
                                  <div className="text-white">
                                      <div className="font-bold text-[12px] shadow-sm">{selectedPageData?.name || "Page Name"}</div>
                                      <div className="text-[10px] font-medium opacity-80">Sponsored</div>
                                  </div>
                                </div>
                                <div className="absolute bottom-0 left-0 right-0 p-3.5 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col gap-2 pb-6">
                                  <div className="text-white text-[12px] line-clamp-3 leading-snug drop-shadow-md">
                                      {selectedPostData?.message || ""}
                                  </div>
                                  <div className="bg-white/25 backdrop-blur-md border border-white/30 text-white text-center py-2.5 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 cursor-pointer hover:bg-white/35 transition shadow-lg mt-1">
                                      Send Message
                                  </div>
                                </div>
                            </div>
                          )}

                          {/* Marketplace Card */}
                          {previewMode === "marketplace" && (
                            <div className={`w-[280px] shrink-0 rounded-2xl shadow border overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 mx-auto ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700' : 'bg-white border-gray-200'}`}>
                                <div className={`p-3.5 flex items-center justify-between border-b ${theme === 'dark' ? 'bg-[#1C2128] border-slate-700' : 'bg-slate-50 border-gray-100'}`}>
                                  <span className={`font-bold text-[13px] ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>Marketplace</span>
                                  <span className={`text-[11px] font-bold ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>Sponsored</span>
                                </div>
                                <div className="aspect-square w-full relative">
                                  {selectedPostData?.full_picture ? (
                                      <img loading="lazy" decoding="async" src={selectedPostData.full_picture} className="w-full h-full object-cover" alt="Ad" />
                                  ) : (
                                      <div className={`w-full h-full flex items-center justify-center text-xs ${theme === 'dark' ? 'bg-[#0B0F17] text-slate-500' : 'bg-gray-100 text-slate-400'}`}>No Image</div>
                                  )}
                                  <div className="absolute bottom-2.5 left-2.5 bg-black/70 text-white font-bold px-2.5 py-1 rounded-xl text-xs backdrop-blur-sm">$25</div>
                                </div>
                                <div className={`p-3.5 ${theme === 'dark' ? 'bg-[#0D1117]' : 'bg-white'}`}>
                                  <div className={`font-bold text-[14px] line-clamp-1 mb-1 ${theme === 'dark' ? 'text-white' : 'text-[#050505]'}`}>{selectedPageData?.name || "Product"}</div>
                                  <div className={`text-[12px] line-clamp-2 mb-3 leading-snug ${theme === 'dark' ? 'text-slate-400' : 'text-[#65676B]'}`}>{selectedPostData?.message || ""}</div>
                                  <button className={`w-full py-2 rounded-xl text-[13px] font-bold transition ${theme === 'dark' ? 'bg-[#1C2128] text-white hover:bg-[#4E4F50]' : 'bg-[#E4E6EB] text-[#050505] hover:bg-slate-200'}`}>Shop Now</button>
                                </div>
                            </div>
                          )}

                        </>
                      ) : (
                        <div className={`w-full h-full flex flex-col items-center justify-center ${theme === 'dark' ? 'text-slate-600' : 'text-gray-400'}`}>
                          <span className="text-4xl mb-2">👁️</span>
                          <p className="text-sm font-medium">Select a post to see preview</p>
                        </div>
                      )}
                    </div>
                  </div>
                  {/* --- Action Buttons (Close / Publish) នៅបាតខាងឆ្វេង --- */}
                  <div className={`p-5 rounded-2xl border flex flex-col sm:flex-row justify-between items-center gap-4 shadow-sm w-full mt-2 mb-16 md:mb-4 relative z-30 ${theme === 'dark' ? 'bg-[#0D1117] border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
                    <div className="text-[12px] hidden sm:block opacity-80">
                      By clicking Publish, you acknowledge Meta's <span className="text-[#1877F2] cursor-pointer hover:underline">Terms and Conditions</span>.
                    </div>
                    <div className="flex gap-3 w-full sm:w-auto justify-end">
                      <button 
                        type="button" 
                        onClick={() => setActiveTab("MANAGE")}
                        className={`px-6 py-3 border rounded-xl font-bold text-[14px] transition shadow-sm cursor-pointer ${theme === 'dark' ? 'bg-[#1C2128] border-slate-600 text-slate-200 hover:bg-[#4E4F50]' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                      >
                        Close
                      </button>
                      
                      {isExpiredClient ? (
                        <button
                          type="button"
                          data-allow-expired="true"
                          onClick={() => handleTabChange('PAYMENTS')}
                          className="px-8 py-3.5 rounded-xl font-black text-[14px] transition-all cursor-pointer bg-rose-600 hover:bg-rose-700 text-white shadow-lg shadow-rose-500/25 active:scale-[0.98]"
                        >
                          <span className="flex items-center justify-center gap-2">
                            <span>🔒</span>
                            <span>{lang === 'kh' ? 'បន្តកញ្ចប់ $5/ខែ ដើម្បី Boost' : 'Renew $5/mo to Boost'}</span>
                          </span>
                        </button>
                      ) : (
                        <button 
                          type="submit" 
                          disabled={loading || !selectedPost || isBudgetError} 
                          className={`px-8 py-3.5 rounded-xl font-black text-[14px] transition-all cursor-pointer relative ${
                            loading || !selectedPost || isBudgetError 
                              ? (theme === 'dark' ? 'bg-[#1C2128] text-slate-500 cursor-not-allowed border border-slate-700' : 'bg-[#E4E6EB] text-[#BCC0C4] cursor-not-allowed border border-slate-300') 
                              : 'btn-futuristic btn-shimmer active:scale-[0.98]'
                          }`}
                        >
                          {loading ? (
                            <span className="relative z-10 flex items-center justify-center gap-2">
                              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                              <span>{lang === 'kh' ? 'កំពុងបោះពុម្ព...' : 'Publishing...'}</span>
                            </span>
                          ) : (
                            <span className="relative z-10 flex items-center justify-center gap-2">
                              <span className="text-base">🚀</span>
                              <span>{lang === 'kh' ? 'Boost ឥឡូវនេះ (Publish)' : 'Boost Now (Publish)'}</span>
                            </span>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

              </form>
  );
}
