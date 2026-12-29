import {
  notifySmartRuleZeroMsgPaused,
  notifySmartRuleHighCpaTriggered,
} from '@/lib/telegram';

export type SmartRuleDatePreset = 'today' | 'last_3d' | 'last_7d' | 'maximum';
export type SmartRuleHighCpaAction = 'pause' | 'reduce_budget' | 'alert_only' | 'off';

export interface SmartRuleConfigData {
  enabled: boolean;
  pauseZeroMessage: boolean;
  zeroMessageSpendThreshold: number;
  highCpaEnabled: boolean;
  highCpaAction: Exclude<SmartRuleHighCpaAction, 'off'> | 'off';
  cpaThreshold: number;
  datePreset: SmartRuleDatePreset;
  updatedAt?: string;
}

export interface SmartRuleLogEntry {
  adId: string;
  adName: string;
  rule: 'zero_message' | 'high_cpa';
  reason: string;
  action: 'PAUSED' | 'REDUCED_BUDGET' | 'ALERT_ONLY';
  budgetTarget?: 'adset' | 'campaign';
  budgetType?: 'daily_budget' | 'lifetime_budget';
  spend: number;
  messages: number;
  cpa?: number;
  newBudget?: number;
  datePreset: SmartRuleDatePreset;
  timestamp: string;
}

export interface SmartRuleExecutionResult {
  totalInspected: number;
  activeCount: number;
  triggeredCount: number;
  pausedCount: number;
  reducedBudgetCount: number;
  alertOnlyCount: number;
  skippedCooldownCount: number;
  errors: string[];
  actions: SmartRuleLogEntry[];
  updatedCooldowns: Record<string, string>;
  cooldownsChanged: boolean;
}

export const ALLOWED_DATE_PRESETS: SmartRuleDatePreset[] = ['today', 'last_3d', 'last_7d', 'maximum'];
export const ALLOWED_HIGH_CPA_ACTIONS: SmartRuleHighCpaAction[] = ['pause', 'reduce_budget', 'alert_only', 'off'];
export const MAX_LOGS_PER_ACCOUNT = 15;
export const MAX_TRACKED_ACCOUNTS = 15;
const MAX_PAGINATION_PAGES = 5;

export const DEFAULT_SMART_RULE_CONFIG: SmartRuleConfigData = {
  enabled: false,
  pauseZeroMessage: true,
  zeroMessageSpendThreshold: 5,
  highCpaEnabled: true,
  highCpaAction: 'pause',
  cpaThreshold: 1.2,
  datePreset: 'today',
};

export function cleanAccountId(raw: unknown): string {
  return String(raw || '').replace(/^act_/i, '').replace(/[^0-9]/g, '').trim();
}

export function getPhnomPenhDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function pruneCooldownsToToday(
  raw: unknown,
  todayKey: string
): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (String(val) === todayKey) {
      out[key] = todayKey;
    }
  }
  return out;
}

export function normalizeSmartRuleConfig(raw: unknown): SmartRuleConfigData {
  const input = (raw && typeof raw === 'object' && !Array.isArray(raw))
    ? (raw as Record<string, unknown>)
    : {};

  const rawAction = String(input.highCpaAction || 'pause').trim().toLowerCase() as SmartRuleHighCpaAction;
  const validAction: SmartRuleHighCpaAction = ALLOWED_HIGH_CPA_ACTIONS.includes(rawAction)
    ? rawAction
    : 'pause';

  const highCpaEnabled =
    typeof input.highCpaEnabled === 'boolean'
      ? input.highCpaEnabled
      : validAction !== 'off';

  const rawPreset = String(input.datePreset || input.date_preset || 'today').trim().toLowerCase() as SmartRuleDatePreset;
  const validPreset: SmartRuleDatePreset = ALLOWED_DATE_PRESETS.includes(rawPreset)
    ? rawPreset
    : 'today';

  const rawSpend = Number(input.zeroMessageSpendThreshold ?? 5);
  const rawCpa = Number(input.cpaThreshold ?? 1.2);

  return {
    enabled: Boolean(input.enabled),
    pauseZeroMessage: input.pauseZeroMessage !== undefined ? Boolean(input.pauseZeroMessage) : true,
    zeroMessageSpendThreshold: Number.isFinite(rawSpend) ? rawSpend : 0,
    highCpaEnabled,
    highCpaAction: validAction === 'off' && highCpaEnabled ? 'pause' : validAction,
    cpaThreshold: Number.isFinite(rawCpa) ? rawCpa : 0,
    datePreset: validPreset,
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : undefined,
  };
}

export function validateSmartRuleConfig(config: SmartRuleConfigData): string | null {
  if (config.pauseZeroMessage) {
    if (!Number.isFinite(config.zeroMessageSpendThreshold) || config.zeroMessageSpendThreshold <= 0) {
      return 'កម្រិតចំណាយ Rule 1 (Zero-Message Spend Limit) ត្រូវតែធំជាង $0!';
    }
  }
  if (config.highCpaEnabled && config.highCpaAction !== 'off') {
    if (!Number.isFinite(config.cpaThreshold) || config.cpaThreshold <= 0) {
      return 'កម្រិតថ្លៃសារ Rule 2 (Max CPA Threshold) ត្រូវតែធំជាង $0!';
    }
  }
  return null;
}

export function extractMessagingResults(actions?: any[]): number {
  if (!actions || !Array.isArray(actions)) return 0;

  const messagingTypes = [
    'onsite_conversion.messaging_conversation_started_7d',
    'onsite_conversion.total_messaging_connection',
    'messaging_conversation_started_7d',
    'onsite_conversion.messaging_first_reply',
    'onsite_conversion.messaging_user_depth_2_reply',
  ];

  for (const mType of messagingTypes) {
    const found = actions.find((a: any) => a.action_type === mType);
    if (found && Number(found.value) > 0) {
      return Number(found.value);
    }
  }

  const anyMsg = actions.find((a: any) => a.action_type && a.action_type.includes('messaging'));
  if (anyMsg) return Number(anyMsg.value || 0);

  const lead = actions.find(
    (a: any) => a.action_type === 'lead' || a.action_type === 'offsite_conversion.fb_pixel_lead'
  );
  if (lead) return Number(lead.value || 0);

  return 0;
}

interface BudgetTarget {
  id: string;
  level: 'adset' | 'campaign';
  budgetType: 'daily_budget' | 'lifetime_budget';
  currentBudget: number;
  newBudget: number;
}

function resolveBudgetReductionTarget(ad: any, spendUsd: number): BudgetTarget | null {
  const candidates: Array<{
    id?: string;
    level: 'adset' | 'campaign';
    budgetType: 'daily_budget' | 'lifetime_budget';
    raw?: unknown;
  }> = [
    { id: ad.adset?.id, level: 'adset', budgetType: 'daily_budget', raw: ad.adset?.daily_budget },
    { id: ad.adset?.id, level: 'adset', budgetType: 'lifetime_budget', raw: ad.adset?.lifetime_budget },
    { id: ad.campaign?.id, level: 'campaign', budgetType: 'daily_budget', raw: ad.campaign?.daily_budget },
    { id: ad.campaign?.id, level: 'campaign', budgetType: 'lifetime_budget', raw: ad.campaign?.lifetime_budget },
  ];

  for (const c of candidates) {
    const current = Number(c.raw || 0);
    if (!c.id || !Number.isFinite(current) || current <= 0) continue;

    if (c.budgetType === 'daily_budget') {
      if (current <= 100) return null; // Already at or below $1/day
      const next = Math.max(100, Math.round(current * 0.7));
      if (next >= current) return null;
      return { id: String(c.id), level: c.level, budgetType: c.budgetType, currentBudget: current, newBudget: next };
    } else {
      const minAllowed = Math.max(100, Math.round(spendUsd * 100) + 100);
      if (current <= minAllowed) return null;
      const next = Math.max(minAllowed, Math.round(current * 0.7));
      if (next >= current) return null;
      return { id: String(c.id), level: c.level, budgetType: c.budgetType, currentBudget: current, newBudget: next };
    }
  }

  return null;
}

async function fetchActiveAdsWithPagination(
  cleanAccId: string,
  datePreset: SmartRuleDatePreset,
  accessToken: string
): Promise<any[]> {
  const fbAuthHeader = { Authorization: `Bearer ${accessToken}` };
  const fields = `id,name,status,effective_status,adset_id,campaign_id,adset{id,name,daily_budget,lifetime_budget},campaign{id,name,daily_budget,lifetime_budget},insights.date_preset(${datePreset}){spend,impressions,reach,actions}`;
  const filtering = encodeURIComponent(
    JSON.stringify([{ field: 'effective_status', operator: 'IN', value: ['ACTIVE'] }])
  );

  const collected: any[] = [];
  let afterCursor = '';

  for (let page = 0; page < MAX_PAGINATION_PAGES; page++) {
    const cursorParam = afterCursor ? `&after=${encodeURIComponent(afterCursor)}` : '';
    const url = `https://graph.facebook.com/v24.0/act_${cleanAccId}/ads?fields=${fields}&filtering=${filtering}&limit=100${cursorParam}`;

    const fbRes = await fetch(url, { headers: fbAuthHeader, cache: 'no-store' });
    const fbData = await fbRes.json().catch(() => null);

    if (!fbRes.ok || fbData?.error) {
      throw new Error(fbData?.error?.message || `Meta API HTTP ${fbRes.status}`);
    }

    const batch: any[] = Array.isArray(fbData?.data) ? fbData.data : [];
    collected.push(...batch);

    const nextCursor = String(fbData?.paging?.cursors?.after || '').trim();
    const hasNext = Boolean(fbData?.paging?.next && nextCursor && nextCursor !== afterCursor);
    if (!hasNext || batch.length === 0) break;
    afterCursor = nextCursor;
  }

  return collected;
}

export async function executeSmartRulesForAccount(params: {
  adAccountId: string;
  accessToken: string;
  config: SmartRuleConfigData;
  chatId?: string;
  botToken?: string;
  existingCooldowns?: Record<string, string>;
  todayKey?: string;
}): Promise<SmartRuleExecutionResult> {
  const cleanAccId = cleanAccountId(params.adAccountId);
  const fullAccountId = `act_${cleanAccId}`;
  const todayKey = params.todayKey || getPhnomPenhDateKey();
  const cooldowns = pruneCooldownsToToday(params.existingCooldowns, todayKey);
  let cooldownsChanged =
    Object.keys(cooldowns).length !== Object.keys(params.existingCooldowns || {}).length;

  const result: SmartRuleExecutionResult = {
    totalInspected: 0,
    activeCount: 0,
    triggeredCount: 0,
    pausedCount: 0,
    reducedBudgetCount: 0,
    alertOnlyCount: 0,
    skippedCooldownCount: 0,
    errors: [],
    actions: [],
    updatedCooldowns: cooldowns,
    cooldownsChanged,
  };

  if (!cleanAccId) {
    throw new Error('Invalid Ad Account ID');
  }

  const validationError = validateSmartRuleConfig(params.config);
  if (validationError) {
    throw new Error(validationError);
  }

  if (!params.config.enabled) {
    return result;
  }

  const fbAuthHeader = { Authorization: `Bearer ${params.accessToken}` };
  const activeAds = await fetchActiveAdsWithPagination(
    cleanAccId,
    params.config.datePreset,
    params.accessToken
  );

  result.totalInspected = activeAds.length;
  result.activeCount = activeAds.length;

  const verifiedChatId = params.chatId ? String(params.chatId).trim() : '';

  for (const ad of activeAds) {
    const insight = ad.insights?.data?.[0];
    const spend = Number(insight?.spend || 0);
    const messages = extractMessagingResults(insight?.actions);
    const cpa = messages > 0 ? spend / messages : 0;

    // ------------------------------------------------------------------
    // RULE 1: Zero-Message Spend Guard
    // ------------------------------------------------------------------
    if (
      params.config.pauseZeroMessage &&
      spend >= params.config.zeroMessageSpendThreshold &&
      messages === 0
    ) {
      try {
        const pauseRes = await fetch(`https://graph.facebook.com/v24.0/${ad.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...fbAuthHeader },
          body: JSON.stringify({ status: 'PAUSED' }),
        });
        const pauseData = await pauseRes.json().catch(() => null);
        await new Promise((resolve) => setTimeout(resolve, 200));

        if (!pauseRes.ok || pauseData?.error || pauseData?.success === false) {
          result.errors.push(`Pause ${ad.id} failed: ${pauseData?.error?.message || pauseRes.status}`);
          continue;
        }

        if (verifiedChatId) {
          await notifySmartRuleZeroMsgPaused({
            adName: ad.name || `Ad #${ad.id}`,
            adId: String(ad.id),
            accountId: fullAccountId,
            spend,
            threshold: params.config.zeroMessageSpendThreshold,
            chatId: verifiedChatId,
            botToken: params.botToken,
          });
        }

        result.actions.push({
          adId: String(ad.id),
          adName: ad.name || `Ad #${ad.id}`,
          rule: 'zero_message',
          reason: `ចំណាយ $${spend.toFixed(2)} លើសពី $${params.config.zeroMessageSpendThreshold} តែគ្មានសារឆាត (0 messages) [${params.config.datePreset}]`,
          action: 'PAUSED',
          spend,
          messages: 0,
          datePreset: params.config.datePreset,
          timestamp: new Date().toISOString(),
        });
        result.pausedCount++;
        result.triggeredCount++;
        continue;
      } catch (err: any) {
        result.errors.push(`Pause ${ad.id} error: ${err?.message || 'Unknown'}`);
        continue;
      }
    }

    // ------------------------------------------------------------------
    // RULE 2: High CPA Guard
    // ------------------------------------------------------------------
    const runHighCpa =
      params.config.highCpaEnabled &&
      params.config.highCpaAction !== 'off' &&
      messages > 0 &&
      cpa >= params.config.cpaThreshold;

    if (!runHighCpa) continue;

    if (params.config.highCpaAction === 'pause') {
      try {
        const pauseRes = await fetch(`https://graph.facebook.com/v24.0/${ad.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...fbAuthHeader },
          body: JSON.stringify({ status: 'PAUSED' }),
        });
        const pauseData = await pauseRes.json().catch(() => null);
        await new Promise((resolve) => setTimeout(resolve, 200));

        if (!pauseRes.ok || pauseData?.error || pauseData?.success === false) {
          result.errors.push(`Pause ${ad.id} failed: ${pauseData?.error?.message || pauseRes.status}`);
          continue;
        }

        if (verifiedChatId) {
          await notifySmartRuleHighCpaTriggered({
            adName: ad.name || `Ad #${ad.id}`,
            adId: String(ad.id),
            accountId: fullAccountId,
            spend,
            messages,
            cpa,
            threshold: params.config.cpaThreshold,
            actionTaken: 'PAUSED',
            chatId: verifiedChatId,
            botToken: params.botToken,
          });
        }

        result.actions.push({
          adId: String(ad.id),
          adName: ad.name || `Ad #${ad.id}`,
          rule: 'high_cpa',
          reason: `CPA $${cpa.toFixed(2)} លើសកំណត់ $${params.config.cpaThreshold.toFixed(2)} [${params.config.datePreset}]`,
          action: 'PAUSED',
          spend,
          messages,
          cpa,
          datePreset: params.config.datePreset,
          timestamp: new Date().toISOString(),
        });
        result.pausedCount++;
        result.triggeredCount++;
      } catch (err: any) {
        result.errors.push(`Pause ${ad.id} error: ${err?.message || 'Unknown'}`);
      }
    } else if (params.config.highCpaAction === 'reduce_budget') {
      const target = resolveBudgetReductionTarget(ad, spend);
      if (!target) {
        result.errors.push(`No reducible budget found for Ad ${ad.id}`);
        continue;
      }

      const cooldownKey = `${cleanAccId}:${target.id}:reduce_budget`;
      if (cooldowns[cooldownKey] === todayKey) {
        result.skippedCooldownCount++;
        continue;
      }

      try {
        const budgetRes = await fetch(`https://graph.facebook.com/v24.0/${target.id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...fbAuthHeader },
          body: JSON.stringify({ [target.budgetType]: target.newBudget }),
        });
        const budgetData = await budgetRes.json().catch(() => null);
        await new Promise((resolve) => setTimeout(resolve, 200));

        if (!budgetRes.ok || budgetData?.error || budgetData?.success === false) {
          result.errors.push(
            `Reduce budget ${target.level}:${target.id} failed: ${budgetData?.error?.message || budgetRes.status}`
          );
          continue;
        }

        cooldowns[cooldownKey] = todayKey;
        cooldownsChanged = true;

        const levelLabel = target.level === 'campaign' ? 'CBO Campaign' : 'Ad Set';
        if (verifiedChatId) {
          await notifySmartRuleHighCpaTriggered({
            adName: ad.name || `Ad #${ad.id}`,
            adId: String(ad.id),
            accountId: fullAccountId,
            spend,
            messages,
            cpa,
            threshold: params.config.cpaThreshold,
            actionTaken: 'REDUCED_BUDGET',
            newBudget: target.newBudget / 100,
            chatId: verifiedChatId,
            botToken: params.botToken,
          });
        }

        result.actions.push({
          adId: String(ad.id),
          adName: ad.name || `Ad #${ad.id}`,
          rule: 'high_cpa',
          reason: `CPA $${cpa.toFixed(2)} លើស $${params.config.cpaThreshold.toFixed(2)} -> បន្ថយ ${levelLabel} Budget ៣០% ($${(target.currentBudget / 100).toFixed(2)} → $${(target.newBudget / 100).toFixed(2)}) [${params.config.datePreset}]`,
          action: 'REDUCED_BUDGET',
          budgetTarget: target.level,
          budgetType: target.budgetType,
          spend,
          messages,
          cpa,
          newBudget: target.newBudget / 100,
          datePreset: params.config.datePreset,
          timestamp: new Date().toISOString(),
        });
        result.reducedBudgetCount++;
        result.triggeredCount++;
      } catch (err: any) {
        result.errors.push(`Reduce budget ${target.id} error: ${err?.message || 'Unknown'}`);
      }
    } else if (params.config.highCpaAction === 'alert_only') {
      const cooldownKey = `${cleanAccId}:${ad.id}:alert_only`;
      if (cooldowns[cooldownKey] === todayKey) {
        result.skippedCooldownCount++;
        continue;
      }

      if (verifiedChatId) {
        await notifySmartRuleHighCpaTriggered({
          adName: ad.name || `Ad #${ad.id}`,
          adId: String(ad.id),
          accountId: fullAccountId,
          spend,
          messages,
          cpa,
          threshold: params.config.cpaThreshold,
          actionTaken: 'ALERT_ONLY',
          chatId: verifiedChatId,
          botToken: params.botToken,
        });
      }

      cooldowns[cooldownKey] = todayKey;
      cooldownsChanged = true;

      result.actions.push({
        adId: String(ad.id),
        adName: ad.name || `Ad #${ad.id}`,
        rule: 'high_cpa',
        reason: `CPA $${cpa.toFixed(2)} លើសកំណត់ $${params.config.cpaThreshold.toFixed(2)} (Alert ១ ដង/ថ្ងៃ) [${params.config.datePreset}]`,
        action: 'ALERT_ONLY',
        spend,
        messages,
        cpa,
        datePreset: params.config.datePreset,
        timestamp: new Date().toISOString(),
      });
      result.alertOnlyCount++;
      result.triggeredCount++;
    }
  }

  result.updatedCooldowns = cooldowns;
  result.cooldownsChanged = cooldownsChanged;
  return result;
}
