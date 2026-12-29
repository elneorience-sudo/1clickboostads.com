import { NextRequest, NextResponse } from 'next/server';
import { requireAuthUser } from '@/lib/auth-guard';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  cleanAccountId,
  DEFAULT_SMART_RULE_CONFIG,
  MAX_LOGS_PER_ACCOUNT,
  MAX_TRACKED_ACCOUNTS,
  normalizeSmartRuleConfig,
  validateSmartRuleConfig,
} from '@/lib/smart-rules-engine';

export async function GET(req: NextRequest) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const { searchParams } = new URL(req.url);
  const accId = cleanAccountId(searchParams.get('ad_account_id'));
  const meta = user.user_metadata || {};
  const rulesMap =
    meta.smart_rules_by_account && typeof meta.smart_rules_by_account === 'object' && !Array.isArray(meta.smart_rules_by_account)
      ? meta.smart_rules_by_account
      : {};
  const logsMap =
    meta.smart_rules_logs_by_account && typeof meta.smart_rules_logs_by_account === 'object' && !Array.isArray(meta.smart_rules_logs_by_account)
      ? meta.smart_rules_logs_by_account
      : {};

  if (!accId) {
    return NextResponse.json({
      success: true,
      rulesByAccount: rulesMap,
      logsByAccount: logsMap,
    });
  }

  const rawConfig = rulesMap[accId];
  const config = rawConfig ? normalizeSmartRuleConfig(rawConfig) : { ...DEFAULT_SMART_RULE_CONFIG };
  const logs = Array.isArray(logsMap[accId]) ? logsMap[accId].slice(0, MAX_LOGS_PER_ACCOUNT) : [];

  return NextResponse.json({
    success: true,
    adAccountId: accId,
    config,
    logs,
    telegramChatId: String(meta.telegram_chat_id || '').trim() || null,
    hasSavedConfig: Boolean(rawConfig),
  });
}

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  try {
    const body = await req.json();
    const accId = cleanAccountId(body?.ad_account_id);
    if (!accId) {
      return NextResponse.json({ success: false, error: 'Invalid Ad Account ID' }, { status: 400 });
    }

    const config = normalizeSmartRuleConfig(body?.config);
    config.updatedAt = new Date().toISOString();

    const validationError = validateSmartRuleConfig(config);
    if (validationError) {
      return NextResponse.json({ success: false, error: validationError }, { status: 400 });
    }

    const meta = { ...(user.user_metadata || {}) };
    const existingRules =
      meta.smart_rules_by_account && typeof meta.smart_rules_by_account === 'object' && !Array.isArray(meta.smart_rules_by_account)
        ? { ...meta.smart_rules_by_account }
        : {};

    existingRules[accId] = config;

    // Keep metadata bounded
    const keys = Object.keys(existingRules);
    if (keys.length > MAX_TRACKED_ACCOUNTS) {
      const sorted = keys.sort((a, b) => {
        const ta = Date.parse(String(existingRules[a]?.updatedAt || 0)) || 0;
        const tb = Date.parse(String(existingRules[b]?.updatedAt || 0)) || 0;
        return tb - ta;
      });
      const trimmed: Record<string, any> = {};
      for (const k of sorted.slice(0, MAX_TRACKED_ACCOUNTS)) {
        trimmed[k] = existingRules[k];
      }
      meta.smart_rules_by_account = trimmed;
    } else {
      meta.smart_rules_by_account = existingRules;
    }

    const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
      user_metadata: meta,
    });
    if (updateErr) throw updateErr;

    return NextResponse.json({
      success: true,
      adAccountId: accId,
      config,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Failed to save Smart Rules' }, { status: 500 });
  }
}
