"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { authFetch } from "@/lib/supabase";

export interface ChartPoint {
  date: string;
  label: string;
  messages: number;
  spend: number;
  cpa: number;
  impressions: number;
  reach: number;
}

export interface SpendDistItem {
  id: string;
  name: string;
  spend: number;
  messages: number;
  cpa: number;
  pct: number;
  effective_status?: string;
  isInactive?: boolean;
}

interface ChartSummary {
  totalMessages: number;
  totalSpend: number;
  avgCpa: number;
  avgMessages: number;
  avgSpend: number;
  messagesChangePct: number;
  spendChangePct: number;
  peakMessagesLabel: string;
  peakMessagesValue: number;
  peakSpendLabel: string;
  peakSpendValue: number;
}

interface TradingViewAnalyticsProps {
  theme: "light" | "dark";
  selectedAdAccount: string;
  isFbConnected: boolean;
  campaignsList?: any[];
  onSelectCampaign?: (campaignId: string, campaignName: string) => void;
  lang?: 'kh' | 'en';
}

type ChartType = "area" | "bars" | "candles";
type Granularity = "hourly" | "daily" | "monthly" | "yearly";
type HourlyInterval = "10m" | "30m" | "1h" | "4h";
type RangePreset = "1d" | "3d" | "7d" | "14d" | "30d" | "90d" | "1y" | "all" | "custom";

const DONUT_COLORS = [
  "#F59E0B", // Amber/Orange
  "#10B981", // Emerald
  "#3B82F6", // Blue
  "#8B5CF6", // Violet
  "#EC4899", // Pink
  "#06B6D4", // Cyan
  "#64748B", // Slate (Other)
];

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x} ${coords[0].y}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(i - 1, 0)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(i + 2, coords.length - 1)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

interface MessagesChartPaneProps {
  theme: "light" | "dark";
  series: ChartPoint[];
  chartType: ChartType;
  granularity: Granularity;
  loading: boolean;
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
  summary: ChartSummary;
}

function MessagesChartPane({
  theme,
  series,
  chartType,
  granularity,
  loading,
  hoveredIdx,
  onHoverIdx,
  summary,
}: MessagesChartPaneProps) {
  const accentHex = "#10B981";
  const accentGlow = "rgba(16,185,129,0.35)";
  const gradientId = "msgGrad2026";
  const isPositive = summary.messagesChangePct >= 0;

  const W = 640;
  const H = 235;
  const padL = 12;
  const padR = 58;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const values = useMemo(() => series.map((s) => s.messages), [series]);
  const maxVal = useMemo(() => {
    const m = Math.max(...values, summary.avgMessages, 1);
    return m * 1.15;
  }, [values, summary.avgMessages]);

  const coords = useMemo(() => {
    if (series.length === 0) return [];
    const step = series.length === 1 ? 0 : plotW / (series.length - 1);
    return series.map((pt, idx) => {
      const val = pt.messages;
      const x = series.length === 1 ? padL + plotW / 2 : padL + idx * step;
      const y = padT + plotH - (val / maxVal) * plotH;
      return { x, y, val };
    });
  }, [series, plotW, plotH, maxVal]);

  const smoothLine = useMemo(() => buildSmoothPath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return "";
    if (coords.length === 1) {
      return `M ${coords[0].x - 20} ${padT + plotH} L ${coords[0].x - 20} ${coords[0].y} L ${coords[0].x + 20} ${coords[0].y} L ${coords[0].x + 20} ${padT + plotH} Z`;
    }
    return `${smoothLine} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`;
  }, [smoothLine, coords, plotH]);

  const avgY = padT + plotH - (summary.avgMessages / maxVal) * plotH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => ({
    val: maxVal * r,
    y: padT + plotH - r * plotH,
  }));

  const formatYLabel = (v: number) => {
    if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
    return String(Math.round(v));
  };

  const activePoint = hoveredIdx !== null && series[hoveredIdx] ? series[hoveredIdx] : null;
  const activeCoord = hoveredIdx !== null && coords[hoveredIdx] ? coords[hoveredIdx] : null;

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (series.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    let closest = 0;
    let minDist = Infinity;
    coords.forEach((c, idx) => {
      const dist = Math.abs(c.x - relX);
      if (dist < minDist) {
        minDist = dist;
        closest = idx;
      }
    });
    onHoverIdx(closest);
  };

  return (
    <div
      className={`relative rounded-2xl border overflow-hidden transition-all duration-300 backdrop-blur-xl ${
        theme === "dark"
          ? "bg-[#0B0F17]/95 border-slate-800/90 shadow-[0_8px_32px_rgba(0,0,0,0.45)]"
          : "bg-white/95 border-slate-200/90 shadow-[0_8px_30px_rgba(15,23,42,0.06)]"
      }`}
    >
      <div
        className="h-[2px] w-full"
        style={{ background: "linear-gradient(90deg, #10B981, #06B6D4, transparent)" }}
      />

      <div className="px-4 pt-3.5 pb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-md text-[10px] font-black tracking-wider border bg-emerald-500/15 text-emerald-500 border-emerald-500/30">
              MSG / CONV
            </span>
            <h4 className={`text-sm font-black tracking-tight ${theme === "dark" ? "text-white" : "text-slate-900"}`}>
              {granularity === "hourly" ? "ក្រាហ្វវិភាគម៉ោងឆាតច្រើន (Hourly)" : "ក្រាហ្វវិភាគទិន្នន័យ Messages"}
            </h4>
            {granularity === "hourly" && summary.peakMessagesValue > 0 && (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-amber-500/15 text-amber-500 border-amber-500/30">
                🔥 ម៉ោងកំពូល: {summary.peakMessagesLabel} ({summary.peakMessagesValue})
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            {granularity === "hourly"
              ? "ចំនួនភ្ញៀវឆាតចូលតាមម៉ោងប្រចាំថ្ងៃនីមួយៗ (តាមម៉ោង Ad Account)"
              : "ចំនួនភ្ញៀវឆាតចូល (Messaging Conversations) តាមថ្ងៃ ខែ ឆ្នាំ"}
          </p>
        </div>

        <div className="text-right">
          <div className="flex items-center justify-end gap-2">
            <span className="text-xl sm:text-2xl font-black tabular-nums tracking-tight text-emerald-500">
              {summary.totalMessages.toLocaleString()}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-black border ${
                isPositive
                  ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                  : "bg-rose-500/15 text-rose-500 border-rose-500/30"
              }`}
            >
              {isPositive ? `+${summary.messagesChangePct}% ▲` : `${summary.messagesChangePct}% ▼`}
            </span>
          </div>
          <div className="flex items-center justify-end gap-3 text-[10px] font-bold text-slate-400 mt-0.5 tabular-nums">
            <span>Avg: {summary.avgMessages}</span>
            <span>•</span>
            <span>Peak ({summary.peakMessagesLabel}): {summary.peakMessagesValue}</span>
            <span>•</span>
            <span>CPA: ${summary.avgCpa.toFixed(2)}</span>
          </div>
        </div>
      </div>

      <div className="relative px-2 pb-3">
        {loading ? (
          <div className="h-[235px] flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
            <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            <span>កំពុងទាញទិន្នន័យ...</span>
          </div>
        ) : series.length === 0 ? (
          <div className="h-[235px] flex flex-col items-center justify-center text-xs text-slate-400 gap-1">
            <span className="text-2xl">📉</span>
            <span>មិនទាន់មានទិន្នន័យក្នុងចន្លោះពេលនេះទេ</span>
          </div>
        ) : (
          <div className="relative select-none">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-[220px] sm:h-[240px] overflow-visible cursor-crosshair"
              onMouseMove={handlePointerMove}
              onMouseLeave={() => onHoverIdx(null)}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentHex} stopOpacity="0.38" />
                  <stop offset="70%" stopColor={accentHex} stopOpacity="0.08" />
                  <stop offset="100%" stopColor={accentHex} stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {yTicks.map((tick, i) => (
                <g key={i}>
                  <line
                    x1={padL}
                    y1={tick.y}
                    x2={W - padR}
                    y2={tick.y}
                    stroke={theme === "dark" ? "rgba(148,163,184,0.12)" : "rgba(100,116,139,0.12)"}
                    strokeDasharray="3 3"
                  />
                  <text
                    x={W - padR + 6}
                    y={tick.y + 3}
                    fontSize="10"
                    fontWeight="700"
                    fill={theme === "dark" ? "#64748B" : "#94A3B8"}
                    className="tabular-nums"
                  >
                    {formatYLabel(tick.val)}
                  </text>
                </g>
              ))}

              {summary.avgMessages > 0 && (
                <g>
                  <line
                    x1={padL}
                    y1={avgY}
                    x2={W - padR}
                    y2={avgY}
                    stroke={accentHex}
                    strokeOpacity="0.45"
                    strokeWidth="1"
                    strokeDasharray="5 4"
                  />
                  <rect x={W - padR + 2} y={avgY - 8} width={52} height={16} rx={4} fill={accentHex} fillOpacity="0.9" />
                  <text x={W - padR + 28} y={avgY + 3} fontSize="9" fontWeight="800" fill="#FFFFFF" textAnchor="middle">
                    AVG
                  </text>
                </g>
              )}

              {chartType === "area" && (
                <>
                  <path d={areaPath} fill={`url(#${gradientId})`} />
                  <path
                    d={smoothLine}
                    fill="none"
                    stroke={accentHex}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    style={{ filter: `drop-shadow(0 0 6px ${accentGlow})` }}
                  />
                  {coords.length > 0 && (
                    <circle
                      cx={coords[coords.length - 1].x}
                      cy={coords[coords.length - 1].y}
                      r="4"
                      fill={accentHex}
                      stroke="#FFFFFF"
                      strokeWidth="1.5"
                    />
                  )}
                </>
              )}

              {chartType === "bars" &&
                coords.map((c, idx) => {
                  const barW = Math.max(1.5, Math.min(22, (plotW / Math.max(series.length, 1)) * 0.62));
                  const barH = Math.max(2, padT + plotH - c.y);
                  const isHovered = hoveredIdx === idx;
                  return (
                    <rect
                      key={idx}
                      x={c.x - barW / 2}
                      y={c.y}
                      width={barW}
                      height={barH}
                      rx={3}
                      fill={accentHex}
                      fillOpacity={isHovered ? 1 : 0.72}
                      style={isHovered ? { filter: `drop-shadow(0 0 8px ${accentGlow})` } : undefined}
                    />
                  );
                })}

              {chartType === "candles" &&
                coords.map((c, idx) => {
                  const prevY = idx > 0 ? coords[idx - 1].y : padT + plotH;
                  const isBull = c.y <= prevY;
                  const candleColor = isBull ? "#10B981" : "#F43F5E";
                  const bodyTop = Math.min(c.y, prevY);
                  const bodyH = Math.max(4, Math.abs(c.y - prevY));
                  const bodyW = Math.max(5, Math.min(16, (plotW / Math.max(series.length, 1)) * 0.55));
                  const wickTop = Math.max(padT, bodyTop - 6);
                  const wickBot = Math.min(padT + plotH, bodyTop + bodyH + 6);
                  return (
                    <g key={idx}>
                      <line x1={c.x} y1={wickTop} x2={c.x} y2={wickBot} stroke={candleColor} strokeWidth="1.5" />
                      <rect
                        x={c.x - bodyW / 2}
                        y={bodyTop}
                        width={bodyW}
                        height={bodyH}
                        rx={2}
                        fill={candleColor}
                        fillOpacity={hoveredIdx === idx ? 1 : 0.85}
                      />
                    </g>
                  );
                })}

              {series.map((pt, idx) => {
                const maxLabels = 6;
                const step = Math.max(1, Math.ceil(series.length / maxLabels));
                if (idx % step !== 0 && idx !== series.length - 1) return null;
                return (
                  <text
                    key={idx}
                    x={coords[idx]?.x || 0}
                    y={H - 6}
                    fontSize="10"
                    fontWeight="600"
                    fill={theme === "dark" ? "#64748B" : "#94A3B8"}
                    textAnchor="middle"
                  >
                    {pt.label}
                  </text>
                );
              })}

              {activeCoord && activePoint && (
                <g>
                  <line
                    x1={activeCoord.x}
                    y1={padT}
                    x2={activeCoord.x}
                    y2={padT + plotH}
                    stroke={theme === "dark" ? "#94A3B8" : "#475569"}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padL}
                    y1={activeCoord.y}
                    x2={W - padR}
                    y2={activeCoord.y}
                    stroke={theme === "dark" ? "#94A3B8" : "#475569"}
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={activeCoord.x}
                    cy={activeCoord.y}
                    r="5.5"
                    fill={accentHex}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    style={{ filter: `drop-shadow(0 0 8px ${accentGlow})` }}
                  />
                  <rect
                    x={W - padR + 2}
                    y={activeCoord.y - 9}
                    width={54}
                    height={18}
                    rx={4}
                    fill={theme === "dark" ? "#1E293B" : "#0F172A"}
                  />
                  <text
                    x={W - padR + 29}
                    y={activeCoord.y + 3}
                    fontSize="9.5"
                    fontWeight="800"
                    fill="#FFFFFF"
                    textAnchor="middle"
                  >
                    {activePoint.messages}
                  </text>
                </g>
              )}
            </svg>

            {activePoint && activeCoord && (
              <div
                className={`pointer-events-none absolute top-2 z-20 px-3 py-2 rounded-xl border text-[11px] shadow-xl backdrop-blur-md transition-all duration-75 ${
                  activeCoord.x > W * 0.55 ? "left-3" : "right-16"
                } ${
                  theme === "dark"
                    ? "bg-[#0F172A]/90 border-slate-700 text-slate-100"
                    : "bg-white/95 border-slate-200 text-slate-800"
                }`}
              >
                <div className="font-black text-[11px] border-b pb-1 mb-1 border-slate-200/40 flex items-center justify-between gap-4">
                  <span>📅 {activePoint.date}</span>
                  <span className="text-[10px] opacity-70">{activePoint.label}</span>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 tabular-nums">
                  <span className="text-slate-400">💬 Messages:</span>
                  <span className="font-black text-emerald-500 text-right">{activePoint.messages.toLocaleString()}</span>
                  <span className="text-slate-400">💵 Ad Spend:</span>
                  <span className="font-black text-indigo-500 text-right">${activePoint.spend.toFixed(2)}</span>
                  <span className="text-slate-400">🎯 CPA:</span>
                  <span className="font-bold text-right">${activePoint.cpa.toFixed(2)}</span>
                  <span className="text-slate-400">👁️ Impr.:</span>
                  <span className="font-bold text-right">{activePoint.impressions.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface AdsSpendDistributionPaneProps {
  theme: "light" | "dark";
  items: SpendDistItem[];
  loading: boolean;
  campaignsList?: any[];
  onSelectCampaign?: (campaignId: string, campaignName: string) => void;
  lang?: 'kh' | 'en';
}

const INACTIVE_STATUSES = new Set([
  "PAUSED",
  "CAMPAIGN_PAUSED",
  "ADSET_PAUSED",
  "ARCHIVED",
  "DELETED",
  "DISAPPROVED",
  "WITH_ISSUES",
  "OFF",
]);

function AdsSpendDistributionPane({ theme, items, loading, campaignsList = [], onSelectCampaign }: AdsSpendDistributionPaneProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // ផ្ទៀងផ្ទាត់ស្ថានភាពពិតរបស់ Campaign ម្នាក់ៗ (បើបិទ ឬមិនដំណើរការ -> ពណ៌ខ្មៅ #111827)
  const enrichedItems = useMemo(() => {
    return items.map((item) => {
      const liveCamp = campaignsList.find(
        (c) => String(c.id) === String(item.id) || String(c.name) === String(item.name)
      );
      const liveStatus = String(
        liveCamp?.effective_status || liveCamp?.status || item.effective_status || ""
      ).toUpperCase();
      const isInactive = liveStatus ? INACTIVE_STATUSES.has(liveStatus) : Boolean(item.isInactive);
      return { ...item, isInactive };
    });
  }, [items, campaignsList]);

  // Group top 5 campaigns and combine remaining into "ផ្សេងៗ (Other Ads)"
  const displayItems = useMemo(() => {
    if (enrichedItems.length <= 6) return enrichedItems;
    const top = enrichedItems.slice(0, 5);
    const rest = enrichedItems.slice(5);
    const restSpend = Number(rest.reduce((s, r) => s + r.spend, 0).toFixed(2));
    const restMsgs = rest.reduce((s, r) => s + r.messages, 0);
    const totalAll = enrichedItems.reduce((s, r) => s + r.spend, 0);
    const allRestInactive = rest.every((r) => r.isInactive);
    return [
      ...top,
      {
        id: "other-ads",
        name: `Ads ផ្សេងៗទៀត (${rest.length} យុទ្ធនាការ)`,
        spend: restSpend,
        messages: restMsgs,
        cpa: restMsgs > 0 ? Number((restSpend / restMsgs).toFixed(2)) : 0,
        pct: totalAll > 0 ? Number(((restSpend / totalAll) * 100).toFixed(1)) : 0,
        isInactive: allRestInactive,
      },
    ];
  }, [enrichedItems]);

  const totalSpend = useMemo(
    () => Number(enrichedItems.reduce((s, i) => s + i.spend, 0).toFixed(2)),
    [enrichedItems]
  );

  // Build SVG Donut arcs
  const size = 188;
  const center = size / 2;
  const radius = 68;
  const circumference = 2 * Math.PI * radius;

  const slices = useMemo(() => {
    if (totalSpend <= 0) return [];
    let cumulative = 0;
    let activeColorCursor = 0;
    return displayItems.map((item) => {
      const ratio = item.spend / totalSpend;
      const arcLength = ratio * circumference;
      const offset = -cumulative * circumference;
      cumulative += ratio;
      const color = item.isInactive
        ? "#111827"
        : DONUT_COLORS[activeColorCursor++ % DONUT_COLORS.length];
      return {
        ...item,
        color,
        arcLength,
        offset,
      };
    });
  }, [displayItems, totalSpend, circumference]);

  const activeSlice = hoveredIdx !== null && slices[hoveredIdx] ? slices[hoveredIdx] : null;

  return (
    <div
      className={`relative rounded-2xl border overflow-hidden transition-all duration-300 backdrop-blur-xl flex flex-col justify-between ${
        theme === "dark"
          ? "bg-[#0B0F17]/95 border-slate-800/90 shadow-[0_8px_32px_rgba(0,0,0,0.45)]"
          : "bg-white/95 border-slate-200/90 shadow-[0_8px_30px_rgba(15,23,42,0.06)]"
      }`}
    >
      <div
        className="h-[2px] w-full"
        style={{ background: "linear-gradient(90deg, #F59E0B, #10B981, #3B82F6, transparent)" }}
      />

      {/* Header matching reference image #2 */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-3 border-b border-slate-200/60 dark:border-slate-800/80">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0 text-sm">
            🏷️
          </div>
          <div className="min-w-0">
            <h4 className={`text-xs sm:text-sm font-black tracking-tight truncate ${theme === "dark" ? "text-white" : "text-slate-900"}`}>
              ការបែងចែកចំណាយតាម Ads
            </h4>
            <p className="text-[11px] text-slate-400 truncate">
              សមាមាត្រចំណាយរបស់ Ads ទាំងអស់
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${
            theme === "dark"
              ? "bg-[#161B22] border-slate-700 text-slate-300"
              : "bg-slate-100 border-slate-200 text-slate-700"
          }`}
        >
          សរុប {items.length} Ads
        </span>
      </div>

      {/* Body: Donut Left + Campaign Breakdown List Right */}
      <div className="p-4 flex-1 flex items-center">
        {loading ? (
          <div className="w-full h-[215px] flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
            <div className="w-6 h-6 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
            <span>កំពុងវិភាគការចំណាយរបស់ Ads...</span>
          </div>
        ) : slices.length === 0 ? (
          <div className="w-full h-[215px] flex flex-col items-center justify-center text-xs text-slate-400 gap-1">
            <span className="text-2xl">🍩</span>
            <span>មិនទាន់មានទិន្នន័យចំណាយក្នុងចន្លោះពេលនេះទេ</span>
          </div>
        ) : (
          <div className="w-full flex flex-col sm:flex-row items-center gap-5">
            {/* Left: Donut Chart */}
            <div className="flex flex-col items-center shrink-0">
              <div className="relative w-[188px] h-[188px] flex items-center justify-center">
                <svg
                  width={size}
                  height={size}
                  viewBox={`0 0 ${size} ${size}`}
                  className="-rotate-90 drop-shadow-sm"
                >
                  {slices.map((slice, idx) => {
                    const isHovered = hoveredIdx === idx;
                    return (
                      <circle
                        key={slice.id}
                        cx={center}
                        cy={center}
                        r={radius}
                        fill="transparent"
                        stroke={slice.color}
                        strokeWidth={isHovered ? 34 : 28}
                        strokeDasharray={`${Math.max(slice.arcLength - 1.5, 1)} ${circumference}`}
                        strokeDashoffset={slice.offset}
                        className="transition-all duration-200 cursor-pointer"
                        style={{
                          opacity: hoveredIdx !== null && !isHovered ? 0.45 : 1,
                        }}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onClick={() => onSelectCampaign && onSelectCampaign(slice.id, slice.name)}
                      >
                        <title>{`ចុចដើម្បីរំកិលទៅ: ${slice.name} ($${slice.spend.toFixed(2)} • ${slice.pct}%)`}</title>
                      </circle>
                    );
                  })}
                </svg>

                {/* Inner Donut Center Circle */}
                <div
                  className={`absolute w-[108px] h-[108px] rounded-full flex flex-col items-center justify-center text-center px-2 shadow-inner border ${
                    theme === "dark"
                      ? "bg-[#111827] border-slate-800 text-white"
                      : "bg-white border-slate-100 text-slate-900"
                  }`}
                >
                  <span className="text-lg font-black tabular-nums tracking-tight leading-tight">
                    ${activeSlice ? activeSlice.spend.toFixed(2) : totalSpend.toFixed(2)}
                  </span>
                  <span className="text-[10.5px] font-bold text-slate-400 mt-0.5 truncate max-w-[92px]">
                    {activeSlice ? `${activeSlice.pct}%` : `${items.length} ចំណាយ Ads`}
                  </span>
                </div>
              </div>

              <div
                className={`mt-2 px-3 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 shadow-2xs ${
                  theme === "dark"
                    ? "bg-[#161B22] border-slate-700 text-slate-300"
                    : "bg-slate-50 border-slate-200 text-slate-700"
                }`}
              >
                <span>🍩</span>
                <span>សមាមាត្រចំណាយសរុប</span>
              </div>
            </div>

            {/* Right: Breakdown List Rows */}
            <div className="flex-1 w-full flex flex-col gap-2 max-h-[230px] overflow-y-auto pr-0.5">
              {slices.map((slice, idx) => {
                const isHovered = hoveredIdx === idx;
                return (
                  <div
                    key={slice.id}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => onSelectCampaign && onSelectCampaign(slice.id, slice.name)}
                    title="ចុចដើម្បីរំកិលអេក្រង់ទៅរកផុស/យុទ្ធនាការនេះ"
                    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border transition-all cursor-pointer ${
                      isHovered
                        ? theme === "dark"
                          ? "bg-[#1C2128] border-slate-600 scale-[1.01]"
                          : "bg-slate-100/90 border-slate-300 scale-[1.01]"
                        : theme === "dark"
                        ? "bg-[#111827]/70 border-slate-800 hover:border-slate-700"
                        : "bg-slate-50/80 border-slate-200/80 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                          slice.isInactive ? "ring-1 ring-slate-400/70" : ""
                        }`}
                        style={{ backgroundColor: slice.color }}
                      />
                      <span
                        className={`text-xs font-bold truncate ${
                          slice.isInactive
                            ? "text-slate-500 dark:text-slate-400"
                            : theme === "dark"
                            ? "text-slate-200"
                            : "text-slate-800"
                        }`}
                        title={slice.name}
                      >
                        {slice.name}
                      </span>
                      {slice.isInactive && (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black bg-slate-900 text-white dark:bg-black dark:border dark:border-slate-700 shrink-0">
                          បិទ
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                      <span
                        className={`text-xs font-black ${
                          theme === "dark" ? "text-white" : "text-slate-900"
                        }`}
                      >
                        ${slice.spend.toFixed(2)}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold border min-w-[42px] text-center ${
                          theme === "dark"
                            ? "bg-[#0B0F17] border-slate-700 text-slate-300"
                            : "bg-white border-slate-200 text-slate-600"
                        }`}
                        title={`${slice.messages} Messages`}
                      >
                        {slice.pct}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function TradingViewAnalytics({
  theme,
  selectedAdAccount,
  isFbConnected,
  campaignsList = [],
  onSelectCampaign,
  lang = 'kh',
}: TradingViewAnalyticsProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [granularity, setGranularity] = useState<Granularity>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("analytics_granularity") as Granularity | null;
      if (saved === "hourly" || saved === "daily" || saved === "monthly" || saved === "yearly") return saved;
    }
    return "daily";
  });
  const [hourlyInterval, setHourlyInterval] = useState<HourlyInterval>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("analytics_hourly_interval") as HourlyInterval | null;
      if (saved === "10m" || saved === "30m" || saved === "1h" || saved === "4h") return saved;
    }
    return "1h";
  });
  const [range, setRange] = useState<RangePreset>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("analytics_range") as RangePreset | null;
      if (saved && ["1d", "3d", "7d", "14d", "30d", "90d", "1y", "all", "custom"].includes(saved)) return saved;
    }
    return "30d";
  });
  const [chartType, setChartType] = useState<ChartType>("area");

  const updateGranularity = useCallback((next: Granularity | ((prev: Granularity) => Granularity)) => {
    setGranularity((prev) => {
      const resolved = typeof next === "function" ? next(prev) : next;
      if (typeof window !== "undefined") localStorage.setItem("analytics_granularity", resolved);
      return resolved;
    });
  }, []);

  const updateHourlyInterval = useCallback((next: HourlyInterval) => {
    setHourlyInterval(next);
    if (typeof window !== "undefined") localStorage.setItem("analytics_hourly_interval", next);
  }, []);

  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const thirtyDaysAgoStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 29);
    return d.toISOString().slice(0, 10);
  }, []);

  const [customSince, setCustomSince] = useState(thirtyDaysAgoStr);
  const [customUntil, setCustomUntil] = useState(todayStr);
  const [showCustomPicker, setShowCustomPicker] = useState(false);

  const [series, setSeries] = useState<ChartPoint[]>([]);
  const [spendDistribution, setSpendDistribution] = useState<SpendDistItem[]>([]);
  const [summary, setSummary] = useState<ChartSummary>({
    totalMessages: 0,
    totalSpend: 0,
    avgCpa: 0,
    avgMessages: 0,
    avgSpend: 0,
    messagesChangePct: 0,
    spendChangePct: 0,
    peakMessagesLabel: "-",
    peakMessagesValue: 0,
    peakSpendLabel: "-",
    peakSpendValue: 0,
  });
  const [loading, setLoading] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const fetchChartData = useCallback(async () => {
    const token = typeof window !== "undefined" ? localStorage.getItem("fb_user_token") : null;
    if (!token || !selectedAdAccount) return;

    setLoading(true);
    try {
      const params = new URLSearchParams({
        adAccountId: selectedAdAccount,
        granularity,
        interval: hourlyInterval,
        range,
      });
      if (range === "custom" && customSince && customUntil) {
        params.append("since", customSince);
        params.append("until", customUntil);
      }

      const res = await authFetch(`/api/insights-chart?${params.toString()}`, {
        headers: { 'x-fb-access-token': token },
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setSeries(json.series || []);
        setSpendDistribution(json.spendDistribution || []);
        if (json.summary) setSummary(json.summary);
      }
    } catch (err) {
      console.warn("Insights chart fetch warning:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedAdAccount, granularity, hourlyInterval, range, customSince, customUntil]);

  useEffect(() => {
    if (!isFbConnected || !selectedAdAccount || !isExpanded) return;
    let cancelled = false;
    const token = typeof window !== "undefined" ? localStorage.getItem("fb_user_token") : null;
    if (!token) return;

    (async () => {
      try {
        const params = new URLSearchParams({
          adAccountId: selectedAdAccount,
          granularity,
          interval: hourlyInterval,
          range,
        });
        if (range === "custom" && customSince && customUntil) {
          params.append("since", customSince);
          params.append("until", customUntil);
        }

        const res = await authFetch(`/api/insights-chart?${params.toString()}`, {
          headers: { 'x-fb-access-token': token },
        });
        const json = await res.json();
        if (!cancelled && res.ok && json.success) {
          setSeries(json.series || []);
          setSpendDistribution(json.spendDistribution || []);
          if (json.summary) setSummary(json.summary);
        }
      } catch (err) {
        if (!cancelled) console.warn("Insights chart fetch warning:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isFbConnected, selectedAdAccount, isExpanded, granularity, hourlyInterval, range, customSince, customUntil]);

  const handleSelectRange = (r: RangePreset) => {
    setRange(r);
    if (typeof window !== "undefined") localStorage.setItem("analytics_range", r);
    setShowCustomPicker(r === "custom");
  };

  return (
    <div
      className={`border-b transition-colors ${
        theme === "dark" ? "bg-[#090D14]/90 border-slate-800/80" : "bg-slate-50/70 border-slate-200/80"
      }`}
    >
      {/* Analytics Toolbar */}
      <div className="px-4 py-3 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              updateGranularity("daily");
              if (!isExpanded) setIsExpanded(true);
            }}
            title="ចុចដើម្បីមើលក្រាហ្វទិន្នន័យធម្មតា (តាមថ្ងៃ)"
            className={`px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              granularity !== "hourly"
                ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                : theme === "dark"
                ? "bg-[#161B22] border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <span>📊</span>
            <span>ក្រាហ្វវិភាគទិន្នន័យ</span>
          </button>
          <button
            type="button"
            onClick={() => {
              updateGranularity("hourly");
              if (!isExpanded) setIsExpanded(true);
            }}
            title="ចុចដើម្បីមើលម៉ោងដែលមានភ្ញៀវឆាតមកច្រើនជាងគេ"
            className={`px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              granularity === "hourly"
                ? "bg-amber-500 border-amber-500 text-white shadow-sm"
                : theme === "dark"
                ? "bg-[#161B22] border-slate-700 text-amber-400 hover:bg-slate-800 hover:border-amber-500/50"
                : "bg-white border-amber-300 text-amber-700 hover:bg-amber-50"
            }`}
          >
            <span>⏰</span>
            <span>ម៉ោងឆាតច្រើន {granularity === "hourly" ? `(${hourlyInterval})` : "(Hourly)"}</span>
          </button>
        </div>

        {/* Full-Option Timeframe & Chart Controls */}
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 overflow-x-auto">
          {isExpanded && (
            <>
              {/* Hourly Intervals: 10m / 30m / 1h / 4h */}
              <div
                className={`flex items-center gap-0.5 rounded-xl p-1 border text-xs font-bold shrink-0 ${
                  theme === "dark" ? "bg-[#0D1117] border-slate-700" : "bg-white border-slate-200 shadow-2xs"
                }`}
              >
                {(["10m", "30m", "1h", "4h"] as const).map((iv) => (
                  <button
                    key={iv}
                    type="button"
                    onClick={() => {
                      updateHourlyInterval(iv);
                      if (granularity !== "hourly") updateGranularity("hourly");
                    }}
                    title={
                      iv === "10m" || iv === "30m"
                        ? `${iv} (Meta API គាំទ្រទិន្នន័យលម្អិតបំផុត 1h)`
                        : `មើលទិន្នន័យតាមចន្លោះ ${iv}`
                    }
                    className={`px-2.5 py-1.5 min-h-[28px] rounded-lg transition cursor-pointer whitespace-nowrap ${
                      granularity === "hourly" && hourlyInterval === iv
                        ? "bg-blue-600 text-white shadow-xs"
                        : theme === "dark"
                        ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {iv}
                  </button>
                ))}
              </div>

              {/* Quick Timeframe Pills */}
              <div
                className={`flex items-center gap-0.5 rounded-xl p-1 border text-xs font-black shrink-0 ${
                  theme === "dark" ? "bg-[#0D1117] border-slate-700" : "bg-white border-slate-200 shadow-2xs"
                }`}
              >
                {(
                  [
                    { id: "1d", label: "1D" },
                    { id: "3d", label: "3D" },
                    { id: "7d", label: "7D" },
                    { id: "14d", label: "14D" },
                    { id: "30d", label: "30D" },
                    { id: "90d", label: "90D" },
                    { id: "1y", label: "1Y" },
                    { id: "all", label: "ALL" },
                    { id: "custom", label: "📅 Custom" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectRange(p.id)}
                    className={`px-2.5 py-1.5 min-h-[28px] rounded-lg transition cursor-pointer whitespace-nowrap ${
                      range === p.id
                        ? "bg-indigo-600 text-white shadow-xs"
                        : theme === "dark"
                        ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Chart Style Switcher */}
              <div
                className={`flex items-center gap-0.5 rounded-xl p-1 border text-xs font-bold shrink-0 ${
                  theme === "dark" ? "bg-[#0D1117] border-slate-700" : "bg-white border-slate-200 shadow-2xs"
                }`}
              >
                {(
                  [
                    { id: "area", label: "📈 Area" },
                    { id: "bars", label: "📊 Bars" },
                    { id: "candles", label: "🕯️ Candles" },
                  ] as const
                ).map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => setChartType(ct.id)}
                    className={`px-2.5 py-1.5 min-h-[28px] rounded-lg transition cursor-pointer whitespace-nowrap ${
                      chartType === ct.id
                        ? "bg-emerald-600 text-white shadow-xs"
                        : theme === "dark"
                        ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Collapse / Expand */}
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={`px-3 py-1.5 min-h-[34px] rounded-xl border text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              theme === "dark"
                ? "bg-[#161B22] border-slate-700 text-slate-300 hover:bg-slate-800"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {isExpanded ? "▲ បង្រួម" : "▼ បើកមើលក្រាហ្វ"}
          </button>
        </div>
      </div>

      {/* Custom Date Range Picker Row (ថ្ងៃ-ខែ-ឆ្នាំ) */}
      {isExpanded && showCustomPicker && (
        <div className="px-4 pb-3 flex flex-wrap items-center gap-2 text-xs animate-in fade-in duration-200">
          <span className="font-bold text-slate-500">ជ្រើសរើសថ្ងៃខែឆ្នាំផ្ទាល់៖</span>
          <input
            type="date"
            value={customSince}
            onChange={(e) => setCustomSince(e.target.value)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none ${
              theme === "dark" ? "bg-[#0D1117] border-slate-700 text-white" : "bg-white border-slate-300 text-slate-800"
            }`}
          />
          <span className="text-slate-400 font-bold">→</span>
          <input
            type="date"
            value={customUntil}
            onChange={(e) => setCustomUntil(e.target.value)}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold outline-none ${
              theme === "dark" ? "bg-[#0D1117] border-slate-700 text-white" : "bg-white border-slate-300 text-slate-800"
            }`}
          />
          <button
            type="button"
            onClick={fetchChartData}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer shadow-xs"
          >
            ✓ អនុវត្ត (Apply)
          </button>
        </div>
      )}

      {/* Dual Analytics Grid: Left = Messages Chart, Right = Ads Spend Distribution Donut */}
      {isExpanded && (
        <div className="px-4 pb-4 grid grid-cols-1 xl:grid-cols-2 gap-4 animate-in fade-in duration-300">
          <MessagesChartPane
            theme={theme}
            series={series}
            chartType={chartType}
            granularity={granularity}
            loading={loading}
            hoveredIdx={hoveredIdx}
            onHoverIdx={setHoveredIdx}
            summary={summary}
          />

          <AdsSpendDistributionPane
            theme={theme}
            items={spendDistribution}
            loading={loading}
            campaignsList={campaignsList}
            onSelectCampaign={onSelectCampaign}
          />
        </div>
      )}
    </div>
  );
}
