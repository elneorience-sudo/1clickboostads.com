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
}

type ChartType = "area" | "bars" | "candles";
type Granularity = "daily" | "monthly" | "yearly";
type RangePreset = "7d" | "14d" | "30d" | "90d" | "1y" | "all" | "custom";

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

interface SingleTVPaneProps {
  title: string;
  ticker: string;
  subtitle: string;
  metric: "messages" | "spend";
  theme: "light" | "dark";
  series: ChartPoint[];
  chartType: ChartType;
  loading: boolean;
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
  totalDisplay: string;
  changePct: number;
  avgValue: number;
  avgDisplay: string;
  peakLabel: string;
  peakDisplay: string;
  extraStatLabel: string;
  extraStatValue: string;
}

function SingleTradingViewPane({
  title,
  ticker,
  subtitle,
  metric,
  theme,
  series,
  chartType,
  loading,
  hoveredIdx,
  onHoverIdx,
  totalDisplay,
  changePct,
  avgValue,
  avgDisplay,
  peakLabel,
  peakDisplay,
  extraStatLabel,
  extraStatValue,
}: SingleTVPaneProps) {
  const isMsg = metric === "messages";
  const accentHex = isMsg ? "#10B981" : "#6366F1";
  const accentGlow = isMsg ? "rgba(16,185,129,0.35)" : "rgba(99,102,241,0.35)";
  const gradientId = isMsg ? "tvMsgGrad2026" : "tvSpendGrad2026";
  const isPositive = changePct >= 0;

  const W = 640;
  const H = 235;
  const padL = 12;
  const padR = 58;
  const padT = 18;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const values = useMemo(() => series.map((s) => (isMsg ? s.messages : s.spend)), [series, isMsg]);
  const maxVal = useMemo(() => {
    const m = Math.max(...values, avgValue, 1);
    return m * 1.15;
  }, [values, avgValue]);

  const coords = useMemo(() => {
    if (series.length === 0) return [];
    const step = series.length === 1 ? 0 : plotW / (series.length - 1);
    return series.map((pt, idx) => {
      const val = isMsg ? pt.messages : pt.spend;
      const x = series.length === 1 ? padL + plotW / 2 : padL + idx * step;
      const y = padT + plotH - (val / maxVal) * plotH;
      return { x, y, val };
    });
  }, [series, isMsg, plotW, plotH, maxVal]);

  const smoothLine = useMemo(() => buildSmoothPath(coords), [coords]);
  const areaPath = useMemo(() => {
    if (coords.length === 0) return "";
    if (coords.length === 1) {
      return `M ${coords[0].x - 20} ${padT + plotH} L ${coords[0].x - 20} ${coords[0].y} L ${coords[0].x + 20} ${coords[0].y} L ${coords[0].x + 20} ${padT + plotH} Z`;
    }
    return `${smoothLine} L ${coords[coords.length - 1].x} ${padT + plotH} L ${coords[0].x} ${padT + plotH} Z`;
  }, [smoothLine, coords, plotH]);

  const avgY = padT + plotH - (avgValue / maxVal) * plotH;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => ({
    val: maxVal * r,
    y: padT + plotH - r * plotH,
  }));

  const formatYLabel = (v: number) => {
    if (isMsg) {
      if (v >= 1000) return `${(v / 1000).toFixed(1)}k`;
      return String(Math.round(v));
    }
    if (v >= 1000) return `$${(v / 1000).toFixed(1)}k`;
    return `$${v.toFixed(v >= 10 ? 0 : 1)}`;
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
      {/* Top Neon Accent Line */}
      <div
        className="h-[2px] w-full"
        style={{
          background: isMsg
            ? "linear-gradient(90deg, #10B981, #06B6D4, transparent)"
            : "linear-gradient(90deg, #6366F1, #F43F5E, transparent)",
        }}
      />

      {/* Chart Header (TradingView Ticker Style) */}
      <div className="px-4 pt-3.5 pb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-wider border ${
                isMsg
                  ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                  : "bg-indigo-500/15 text-indigo-500 border-indigo-500/30"
              }`}
            >
              {ticker}
            </span>
            <h4 className={`text-sm font-black tracking-tight ${theme === "dark" ? "text-white" : "text-slate-900"}`}>
              {title}
            </h4>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="text-right">
          <div className="flex items-center justify-end gap-2">
            <span
              className={`text-xl sm:text-2xl font-black tabular-nums tracking-tight ${
                isMsg ? "text-emerald-500" : "text-indigo-500 dark:text-indigo-400"
              }`}
            >
              {totalDisplay}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-black border ${
                isPositive
                  ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/30"
                  : "bg-rose-500/15 text-rose-500 border-rose-500/30"
              }`}
            >
              {isPositive ? `+${changePct}% ▲` : `${changePct}% ▼`}
            </span>
          </div>
          <div className="flex items-center justify-end gap-3 text-[10px] font-bold text-slate-400 mt-0.5 tabular-nums">
            <span>Avg: {avgDisplay}</span>
            <span>•</span>
            <span>Peak ({peakLabel}): {peakDisplay}</span>
            <span>•</span>
            <span>
              {extraStatLabel}: {extraStatValue}
            </span>
          </div>
        </div>
      </div>

      {/* TradingView SVG Chart Canvas */}
      <div className="relative px-2 pb-3">
        {loading ? (
          <div className="h-[235px] flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
            <div
              className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin"
              style={{ borderColor: `${accentHex} transparent ${accentHex} ${accentHex}` }}
            />
            <span>កំពុងទាញទិន្នន័យ TradingView...</span>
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

              {/* Horizontal Gridlines & Right Y-Axis Price Scale */}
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

              {/* Average Reference Dashed Line + Right-Axis Tag */}
              {avgValue > 0 && (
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
                  <rect
                    x={W - padR + 2}
                    y={avgY - 8}
                    width={52}
                    height={16}
                    rx={4}
                    fill={accentHex}
                    fillOpacity="0.9"
                  />
                  <text
                    x={W - padR + 28}
                    y={avgY + 3}
                    fontSize="9"
                    fontWeight="800"
                    fill="#FFFFFF"
                    textAnchor="middle"
                  >
                    AVG
                  </text>
                </g>
              )}

              {/* Chart Mode: AREA */}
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

              {/* Chart Mode: BARS */}
              {chartType === "bars" &&
                coords.map((c, idx) => {
                  const barW = Math.max(4, Math.min(22, (plotW / Math.max(series.length, 1)) * 0.62));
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

              {/* Chart Mode: TRADINGVIEW CANDLES (Momentum Bull/Bear) */}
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
                      <line
                        x1={c.x}
                        y1={wickTop}
                        x2={c.x}
                        y2={wickBot}
                        stroke={candleColor}
                        strokeWidth="1.5"
                      />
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

              {/* X-Axis Date Labels (up to 6 evenly spaced labels) */}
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

              {/* Interactive TradingView Crosshair */}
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
                  {/* Right-axis crosshair value badge */}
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
                    {isMsg ? activePoint.messages : `$${activePoint.spend.toFixed(2)}`}
                  </text>
                </g>
              )}
            </svg>

            {/* Floating Glassmorphic TradingView Tooltip */}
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

export default function TradingViewAnalytics({
  theme,
  selectedAdAccount,
  isFbConnected,
}: TradingViewAnalyticsProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [granularity, setGranularity] = useState<Granularity>("daily");
  const [range, setRange] = useState<RangePreset>("30d");
  const [chartType, setChartType] = useState<ChartType>("area");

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
        access_token: token,
        granularity,
        range,
      });
      if (range === "custom" && customSince && customUntil) {
        params.append("since", customSince);
        params.append("until", customUntil);
      }

      const res = await authFetch(`/api/insights-chart?${params.toString()}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setSeries(json.series || []);
        if (json.summary) setSummary(json.summary);
      }
    } catch (err) {
      console.warn("Insights chart fetch warning:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedAdAccount, granularity, range, customSince, customUntil]);

  useEffect(() => {
    if (isFbConnected && selectedAdAccount && isExpanded) {
      fetchChartData();
    }
  }, [isFbConnected, selectedAdAccount, isExpanded, fetchChartData]);

  const handleSelectRange = (r: RangePreset) => {
    setRange(r);
    setShowCustomPicker(r === "custom");
  };

  return (
    <div
      className={`border-b transition-colors ${
        theme === "dark" ? "bg-[#090D14]/90 border-slate-800/80" : "bg-slate-50/70 border-slate-200/80"
      }`}
    >
      {/* TradingView Pro Toolbar */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_#10B981]" />
            <span className="text-[10px] font-black text-emerald-500 uppercase tracking-wider">LIVE TERMINAL</span>
          </div>
          <div>
            <h3 className={`text-xs sm:text-sm font-black tracking-tight ${theme === "dark" ? "text-white" : "text-slate-900"}`}>
              📊 ក្រាហ្វវិភាគទិន្នន័យ TradingView Pro (2026–2027)
            </h3>
          </div>
        </div>

        {/* Full-Option Timeframe & Chart Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {isExpanded && (
            <>
              {/* Granularity: ថ្ងៃ / ខែ / ឆ្នាំ */}
              <div
                className={`flex rounded-xl p-0.5 border text-[11px] font-bold ${
                  theme === "dark" ? "bg-[#0D1117] border-slate-700" : "bg-white border-slate-200"
                }`}
              >
                {(
                  [
                    { id: "daily", label: "ថ្ងៃ (Daily)" },
                    { id: "monthly", label: "ខែ (Monthly)" },
                    { id: "yearly", label: "ឆ្នាំ (Yearly)" },
                  ] as const
                ).map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setGranularity(g.id);
                      if (g.id === "yearly" && (range === "7d" || range === "14d" || range === "30d")) {
                        setRange("all");
                      } else if (g.id === "monthly" && (range === "7d" || range === "14d")) {
                        setRange("1y");
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                      granularity === g.id
                        ? "bg-blue-600 text-white shadow-xs"
                        : theme === "dark"
                        ? "text-slate-400 hover:text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>

              {/* Quick Timeframe Pills */}
              <div
                className={`flex rounded-xl p-0.5 border text-[11px] font-black ${
                  theme === "dark" ? "bg-[#0D1117] border-slate-700" : "bg-white border-slate-200"
                }`}
              >
                {(
                  [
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
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                      range === p.id
                        ? "bg-indigo-600 text-white shadow-xs"
                        : theme === "dark"
                        ? "text-slate-400 hover:text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Chart Style Switcher */}
              <div
                className={`flex rounded-xl p-0.5 border text-[11px] font-bold ${
                  theme === "dark" ? "bg-[#0D1117] border-slate-700" : "bg-white border-slate-200"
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
                    className={`px-2 py-1 rounded-lg transition cursor-pointer ${
                      chartType === ct.id
                        ? "bg-emerald-600 text-white shadow-xs"
                        : theme === "dark"
                        ? "text-slate-400 hover:text-white"
                        : "text-slate-600 hover:text-slate-900"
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
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold transition cursor-pointer ${
              theme === "dark"
                ? "bg-[#161B22] border-slate-700 text-slate-300 hover:bg-slate-800"
                : "bg-white border-slate-300 text-slate-700 hover:bg-slate-100"
            }`}
          >
            {isExpanded ? "▲ បង្រួម" : "▼ បើកមើលក្រាហ្វ ២"}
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

      {/* Dual TradingView Charts Grid */}
      {isExpanded && (
        <div className="px-4 pb-4 grid grid-cols-1 xl:grid-cols-2 gap-4 animate-in fade-in duration-300">
          {/* 1. Chart ផ្ដោតលើ Messages */}
          <SingleTradingViewPane
            title="ក្រាហ្វវិភាគទិន្នន័យ Messages"
            ticker="MSG / CONV"
            subtitle="ចំនួនភ្ញៀវឆាតចូល (Messaging Conversations) តាមថ្ងៃ ខែ ឆ្នាំ"
            metric="messages"
            theme={theme}
            series={series}
            chartType={chartType}
            loading={loading}
            hoveredIdx={hoveredIdx}
            onHoverIdx={setHoveredIdx}
            totalDisplay={summary.totalMessages.toLocaleString()}
            changePct={summary.messagesChangePct}
            avgValue={summary.avgMessages}
            avgDisplay={`${summary.avgMessages}`}
            peakLabel={summary.peakMessagesLabel}
            peakDisplay={`${summary.peakMessagesValue}`}
            extraStatLabel="CPA"
            extraStatValue={`$${summary.avgCpa.toFixed(2)}`}
          />

          {/* 2. Chart ផ្ដោតលើ ការចំណាយលុយ */}
          <SingleTradingViewPane
            title="ក្រាហ្វវិភាគទិន្នន័យ ការចំណាយលុយ"
            ticker="SPEND / USD"
            subtitle="ប្រាក់ចំណាយផ្សាយពាណិជ្ជកម្ម (Ad Spend $) តាមថ្ងៃ ខែ ឆ្នាំ"
            metric="spend"
            theme={theme}
            series={series}
            chartType={chartType}
            loading={loading}
            hoveredIdx={hoveredIdx}
            onHoverIdx={setHoveredIdx}
            totalDisplay={`$${summary.totalSpend.toFixed(2)}`}
            changePct={summary.spendChangePct}
            avgValue={summary.avgSpend}
            avgDisplay={`$${summary.avgSpend.toFixed(2)}`}
            peakLabel={summary.peakSpendLabel}
            peakDisplay={`$${Number(summary.peakSpendValue || 0).toFixed(2)}`}
            extraStatLabel="Total Impr."
            extraStatValue={series.reduce((s, p) => s + p.impressions, 0).toLocaleString()}
          />
        </div>
      )}
    </div>
  );
}
