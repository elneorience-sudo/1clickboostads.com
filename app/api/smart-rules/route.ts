import { NextRequest, NextResponse } from 'next/server';
import { requireAuthUser, getClientIp } from '@/lib/auth-guard';
import { checkRateLimitDistributed } from '@/app/api/middleware/rateLimit';
import { getServerFbTokenForUser } from '@/lib/fb-server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import {
  cleanAccountId,
  executeSmartRulesForAccount,
  MAX_LOGS_PER_ACCOUNT,
  normalizeSmartRuleConfig,
  validateSmartRuleConfig,
} from '@/lib/smart-rules-engine';

export async function POST(req: NextRequest) {
  const { user, errorResponse } = await requireAuthUser(req);
  if (errorResponse || !user) return errorResponse;

  const ip = getClientIp(req);
  if (!(await checkRateLimitDistributed(`smart-rules:${user.email}:${ip}`, 20, 60000))) {
    return NextResponse.json({ success: false, error: 'Too many requests' }, { status: 429 });
  }

  try {
    const body = await req.json();
    const accId = cleanAccountId(body?.ad_account_id);
    if (!accId) {
      return NextResponse.json({ success: false, error: 'Missing or invalid Ad Account ID' }, { status: 400 });
    }

    const accessToken = await getServerFbTokenForUser(user);
    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: 'Missing Facebook connection. Please connect Facebook first.' },
        { status: 401 }
      );
    }

    const meta = { ...(user.user_metadata || {}) };
    const savedMap =
      meta.smart_rules_by_account && typeof meta.smart_rules_by_account === 'object' && !Array.isArray(meta.smart_rules_by_account)
        ? meta.smart_rules_by_account
        : {};

    const mergedRaw = body?.config
      ? { ...body.config, datePreset: body.config.datePreset || body.date_preset || savedMap[accId]?.datePreset || 'today' }
      : (savedMap[accId] || {});

    const ruleConfig = normalizeSmartRuleConfig(mergedRaw);

    const validationError = validateSmartRuleConfig(ruleConfig);
    if (validationError) {
      return NextResponse.json({ success: false, error: validationError }, { status: 400 });
    }

    if (!ruleConfig.enabled) {
      return NextResponse.json({
        success: true,
        message: 'Smart Rules are currently disabled in configuration.',
        totalInspected: 0,
        activeCount: 0,
        triggeredCount: 0,
        pausedCount: 0,
        reducedBudgetCount: 0,
        alertOnlyCount: 0,
        actions: [],
      });
    }

    // 🔒 Security: strictly verify Telegram Chat ID from server user_metadata (never trust arbitrary body chatId)
    const verifiedChatId = String(meta.telegram_chat_id || '').trim() || undefined;

    // Validate optional custom botToken format
    const rawBotToken = typeof body?.config?.botToken === 'string' ? body.config.botToken.trim() : '';
    if (rawBotToken && !/^[0-9]{5,15}:[A-Za-z0-9_-]{20,}$/.test(rawBotToken)) {
      return NextResponse.json({ success: false, error: 'Invalid Telegram Bot Token format' }, { status: 400 });
    }
    const safeBotToken = rawBotToken || undefined;

    const existingCooldowns =
      meta.smart_rules_cooldowns && typeof meta.smart_rules_cooldowns === 'object' && !Array.isArray(meta.smart_rules_cooldowns)
        ? meta.smart_rules_cooldowns
        : {};

    const execResult = await executeSmartRulesForAccount({
      adAccountId: accId,
      accessToken,
      config: ruleConfig,
      chatId: verifiedChatId,
      botToken: safeBotToken,
      existingCooldowns,
    });

    // Persist logs & cooldowns back to server user_metadata
    let metaChanged = execResult.cooldownsChanged;
    const logsMap =
      meta.smart_rules_logs_by_account && typeof meta.smart_rules_logs_by_account === 'object' && !Array.isArray(meta.smart_rules_logs_by_account)
        ? { ...meta.smart_rules_logs_by_account }
        : {};

    if (execResult.actions.length > 0) {
      const prevLogs = Array.isArray(logsMap[accId]) ? logsMap[accId] : [];
      logsMap[accId] = [...execResult.actions, ...prevLogs].slice(0, MAX_LOGS_PER_ACCOUNT);
      meta.smart_rules_logs_by_account = logsMap;
      metaChanged = true;
    }

    if (execResult.cooldownsChanged) {
      meta.smart_rules_cooldowns = execResult.updatedCooldowns;
    }

    if (metaChanged) {
      await supabaseAdmin.auth.admin
        .updateUserById(user.id, { user_metadata: meta })
        .catch(() => {});
    }

    return NextResponse.json({
      success: true,
      timestamp: new Date().toISOString(),
      totalInspected: execResult.totalInspected,
      activeCount: execResult.activeCount,
      triggeredCount: execResult.triggeredCount,
      pausedCount: execResult.pausedCount,
      reducedBudgetCount: execResult.reducedBudgetCount,
      alertOnlyCount: execResult.alertOnlyCount,
      skippedCooldownCount: execResult.skippedCooldownCount,
      errors: execResult.errors,
      actions: execResult.actions,
      logs: Array.isArray(logsMap[accId]) ? logsMap[accId].slice(0, MAX_LOGS_PER_ACCOUNT) : [],
    });
  } catch (error: any) {
    console.error('Smart Rules Execution Error:', error);
    return NextResponse.json({ success: false, error: error?.message || 'Execution failed' }, { status: 500 });
  }
}
