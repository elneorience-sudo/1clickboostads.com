import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { getServerFbTokenForUser } from '@/lib/fb-server';
import { sanitizeFbId } from '@/lib/auth-guard';
import {
  notifyAdApproved,
  notifyAdDisapproved,
  notifyPaymentFailed,
} from '@/lib/telegram';
import {
  executeSmartRulesForAccount,
  MAX_LOGS_PER_ACCOUNT,
  normalizeSmartRuleConfig,
  validateSmartRuleConfig,
} from '@/lib/smart-rules-engine';

export const maxDuration = 60;

const MAX_PENDING_AGE_MS = 48 * 60 * 60 * 1000;
const MAX_NOTIFIED_IDS = 200;
const MAX_DISAPPROVED_SCAN_ACCOUNTS = 10;
const MAX_DISAPPROVED_PER_ACCOUNT = 25;

function hasBlockingAdIssue(issuesInfo: unknown): boolean {
  if (!Array.isArray(issuesInfo) || issuesInfo.length === 0) return false;
  return issuesInfo.some((issue: any) => String(issue?.level || 'ERROR').toUpperCase() !== 'WARNING');
}

function verifyBearerSecret(authHeader: string, secret: string): boolean {
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function getPhnomPenhDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

async function fbGet(url: string, accessToken: string): Promise<any | null> {
  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.error) return null;
    return json;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const authHeader = req.headers.get('authorization') || '';
  const explicitCronSecret = process.env.CRON_SECRET;
  const fallbackSecret = process.env.BANK_WEBHOOK_SECRET;
  const isVercelCron = req.headers.get('x-vercel-cron') === '1';

  // 🔒 បើកំណត់ CRON_SECRET រួចហើយ ត្រូវបង្ខំឱ្យផ្ទៀងផ្ទាត់ Bearer Token ជានិច្ច (ការពារ Spoof Header x-vercel-cron)
  if (explicitCronSecret) {
    if (!verifyBearerSecret(authHeader, explicitCronSecret)) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
  } else if (!isVercelCron && fallbackSecret && !verifyBearerSecret(authHeader, fallbackSecret)) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const now = Date.now();
    const todayKey = getPhnomPenhDateKey(new Date(now));

    const { data: listed, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listErr) throw listErr;

    const users = listed?.users || [];
    let checkedUsers = 0;
    let approvedSent = 0;
    let disapprovedSent = 0;
    let paymentSent = 0;
    let smartRulePaused = 0;
    let smartRuleReduced = 0;
    let smartRuleAlerts = 0;
    let smartRuleErrors = 0;
    let errors = 0;

    for (const user of users) {
      const meta = { ...(user.user_metadata || {}) };
      const chatId = String(meta.telegram_chat_id || '').trim();

      const prefs = meta.telegram_alert_prefs;
      const allowApproved = Boolean(chatId) && !(prefs && typeof prefs === 'object' && 'approved' in prefs && prefs.approved === false);
      const allowDisapproved = Boolean(chatId) && !(prefs && typeof prefs === 'object' && 'disapproved' in prefs && prefs.disapproved === false);
      const allowBilling = Boolean(chatId) && !(prefs && typeof prefs === 'object' && 'billing' in prefs && prefs.billing === false);

      const smartRulesMap =
        meta.smart_rules_by_account && typeof meta.smart_rules_by_account === 'object' && !Array.isArray(meta.smart_rules_by_account)
          ? meta.smart_rules_by_account
          : {};
      const enabledSmartAccounts = Object.entries(smartRulesMap).filter(([, cfg]: [string, any]) => Boolean(cfg?.enabled));

      if (!allowApproved && !allowDisapproved && !allowBilling && enabledSmartAccounts.length === 0) continue;

      const fbToken = await getServerFbTokenForUser(user);
      if (!fbToken) continue;

      checkedUsers++;
      let metaChanged = false;

      try {
        const pendingRaw: any[] = Array.isArray(meta.pending_review_ads) ? meta.pending_review_ads : [];
        let pendingAds = pendingRaw.filter((p) => {
          if (!p?.id) return false;
          if (!p.createdAt) return true;
          const ms = Date.parse(String(p.createdAt));
          return Number.isNaN(ms) || now - ms < MAX_PENDING_AGE_MS;
        });
        if (pendingAds.length !== pendingRaw.length) {
          metaChanged = true;
        }

        const notifiedApproved: string[] = Array.isArray(meta.notified_approved_ads)
          ? meta.notified_approved_ads.map(String)
          : [];
        const notifiedDisapproved: string[] = Array.isArray(meta.notified_disapproved_ads)
          ? meta.notified_disapproved_ads.map(String)
          : [];
        const rawPaymentMap =
          meta.notified_payment_failed_accounts &&
          typeof meta.notified_payment_failed_accounts === 'object' &&
          !Array.isArray(meta.notified_payment_failed_accounts)
            ? (meta.notified_payment_failed_accounts as Record<string, unknown>)
            : {};
        const notifiedPaymentMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(rawPaymentMap)) {
          if (String(v) === todayKey) notifiedPaymentMap[k] = todayKey;
        }
        if (Object.keys(notifiedPaymentMap).length !== Object.keys(rawPaymentMap).length) {
          metaChanged = true;
        }

        // 1. Check Ad Accounts for Payment Failed (and gather account IDs for disapproved scan)
        let accounts: any[] = [];
        if (allowBilling || allowDisapproved) {
          const accData = await fbGet(
            'https://graph.facebook.com/v24.0/me/adaccounts?fields=account_id,name,account_status&limit=25',
            fbToken
          );
          if (Array.isArray(accData?.data)) {
            accounts = accData.data;
          }
        }

        if (allowBilling && accounts.length > 0) {
          for (const acc of accounts) {
            const accId = String(acc.account_id || '').trim();
            if (!accId) continue;
            if ((acc.account_status === 2 || acc.account_status === 3 || acc.account_status === 9) && notifiedPaymentMap[accId] !== todayKey) {
              const errorDetail =
                acc.account_status === 3
                  ? 'Unsettled balance / គាំងកាត់លុយមិនបាន'
                  : acc.account_status === 9
                  ? 'In grace period / កាតកាត់លុយមិនបាន (Facebook អាចផ្អាក Ads ឆាប់ៗ)'
                  : 'Disabled / Account ត្រូវ Facebook ផ្អាក';
              const res = await notifyPaymentFailed({
                accountName: acc.name || 'Ad Account',
                accountId: accId,
                clientName: String(user.email || '').split('@')[0] || 'អតិថិជន',
                errorDetail,
                chatId,
              });
              if (res.success) {
                paymentSent++;
                notifiedPaymentMap[accId] = todayKey;
                metaChanged = true;
              }
            }
          }
        }

        // 2. Check pending_review_ads for Approved / Disapproved
        if ((allowApproved || allowDisapproved) && pendingAds.length > 0) {
          const remainingPending: any[] = [];
          for (const item of pendingAds) {
            const safeAdId = sanitizeFbId(item.id);
            if (!safeAdId) {
              metaChanged = true;
              continue;
            }

            const adData = await fbGet(
              `https://graph.facebook.com/v24.0/${safeAdId}?fields=id,name,status,effective_status,issues_info,campaign{name}`,
              fbToken
            );
            if (!adData) {
              remainingPending.push(item);
              continue;
            }

            const eff = String(adData.effective_status || '').toUpperCase();
            const cfg = String(adData.status || '').toUpperCase();
            const hasBlockingIssue = hasBlockingAdIssue(adData.issues_info);
            const isDisapproved = eff === 'DISAPPROVED' || cfg === 'DISAPPROVED' || hasBlockingIssue;
            const isApproved = eff === 'ACTIVE' && cfg === 'ACTIVE' && !hasBlockingIssue;

            if (isDisapproved) {
              metaChanged = true;
              if (allowDisapproved && !notifiedDisapproved.includes(safeAdId)) {
                const res = await notifyAdDisapproved({
                  adName: adData.name || item.adName || 'Ad',
                  adId: safeAdId,
                  reason: adData.issues_info?.[0]?.error_summary || 'រំលោភលើគោលការណ៍ Ad Policy របស់ Facebook',
                  recommendation: adData.issues_info?.[0]?.error_message || 'សូមពិនិត្យមើលពាក្យពេចន៍ក្នុង Caption ឬប្ដូររូបភាព',
                  chatId,
                });
                if (res.success) {
                  disapprovedSent++;
                  notifiedDisapproved.push(safeAdId);
                }
              }
              continue;
            }

            if (isApproved) {
              metaChanged = true;
              if (allowApproved && !notifiedApproved.includes(safeAdId)) {
                const res = await notifyAdApproved({
                  adName: adData.name || item.adName || 'Ad',
                  adId: safeAdId,
                  campaignName: adData.campaign?.name || item.campaignName || '',
                  pageName: item.pageName || '',
                  budget: item.budget || '',
                  chatId,
                });
                if (res.success) {
                  approvedSent++;
                  notifiedApproved.push(safeAdId);
                }
              }
              continue;
            }

            remainingPending.push(item);
          }
          pendingAds = remainingPending;
        }

        // 3. Scan active ad accounts for newly DISAPPROVED ads (even created outside the web app)
        if (allowDisapproved && accounts.length > 0) {
          const activeAccounts = accounts
            .filter((acc) => acc.account_status === 1 && acc.account_id)
            .slice(0, MAX_DISAPPROVED_SCAN_ACCOUNTS);

          const filterParam = encodeURIComponent(
            JSON.stringify([{ field: 'effective_status', operator: 'IN', value: ['DISAPPROVED'] }])
          );

          for (const acc of activeAccounts) {
            const cleanAccId = String(acc.account_id).replace(/^act_/, '');
            const adsData = await fbGet(
              `https://graph.facebook.com/v24.0/act_${cleanAccId}/ads?fields=id,name,status,effective_status,issues_info&filtering=${filterParam}&limit=${MAX_DISAPPROVED_PER_ACCOUNT}`,
              fbToken
            );
            const ads: any[] = Array.isArray(adsData?.data) ? adsData.data : [];
            for (const ad of ads) {
              const safeAdId = sanitizeFbId(ad?.id);
              if (!safeAdId || notifiedDisapproved.includes(safeAdId)) continue;

              const res = await notifyAdDisapproved({
                accountName: acc.name || 'Ad Account',
                accountId: cleanAccId,
                adName: ad.name || 'Ad',
                adId: safeAdId,
                reason: ad.issues_info?.[0]?.error_summary || 'រំលោភលើគោលការណ៍ Ad Policy របស់ Facebook',
                recommendation: ad.issues_info?.[0]?.error_message || 'សូមពិនិត្យមើលពាក្យពេចន៍ក្នុង Caption ឬប្ដូររូបភាព',
                chatId,
              });
              if (res.success) {
                disapprovedSent++;
                notifiedDisapproved.push(safeAdId);
                metaChanged = true;
              }
            }
          }
        }

        // 4. Execute Smart Ad Rules 24/7 for every enabled Ad Account
        if (enabledSmartAccounts.length > 0) {
          const logsMap =
            meta.smart_rules_logs_by_account &&
            typeof meta.smart_rules_logs_by_account === 'object' &&
            !Array.isArray(meta.smart_rules_logs_by_account)
              ? { ...meta.smart_rules_logs_by_account }
              : {};
          let cooldowns =
            meta.smart_rules_cooldowns &&
            typeof meta.smart_rules_cooldowns === 'object' &&
            !Array.isArray(meta.smart_rules_cooldowns)
              ? { ...meta.smart_rules_cooldowns }
              : {};

          for (const [accId, rawCfg] of enabledSmartAccounts) {
            const ruleCfg = normalizeSmartRuleConfig(rawCfg);
            if (!ruleCfg.enabled || validateSmartRuleConfig(ruleCfg)) continue;

            try {
              const srRes = await executeSmartRulesForAccount({
                adAccountId: accId,
                accessToken: fbToken,
                config: ruleCfg,
                chatId: chatId || undefined,
                existingCooldowns: cooldowns,
                todayKey,
              });

              smartRulePaused += srRes.pausedCount;
              smartRuleReduced += srRes.reducedBudgetCount;
              smartRuleAlerts += srRes.alertOnlyCount;
              smartRuleErrors += srRes.errors.length;

              if (srRes.cooldownsChanged) {
                cooldowns = srRes.updatedCooldowns;
                meta.smart_rules_cooldowns = cooldowns;
                metaChanged = true;
              }

              if (srRes.actions.length > 0) {
                const prevLogs = Array.isArray(logsMap[accId]) ? logsMap[accId] : [];
                logsMap[accId] = [...srRes.actions, ...prevLogs].slice(0, MAX_LOGS_PER_ACCOUNT);
                meta.smart_rules_logs_by_account = logsMap;
                metaChanged = true;
              }
            } catch {
              smartRuleErrors++;
            }
          }
        }

        if (metaChanged) {
          meta.pending_review_ads = pendingAds.slice(-30);
          meta.notified_approved_ads = notifiedApproved.slice(-MAX_NOTIFIED_IDS);
          meta.notified_disapproved_ads = notifiedDisapproved.slice(-MAX_NOTIFIED_IDS);
          meta.notified_payment_failed_accounts = notifiedPaymentMap;

          await supabaseAdmin.auth.admin
            .updateUserById(user.id, { user_metadata: meta })
            .catch(() => {});
        }
      } catch {
        errors++;
      }
    }

    return NextResponse.json({
      ok: true,
      date: todayKey,
      checkedUsers,
      approvedSent,
      disapprovedSent,
      paymentSent,
      smartRulePaused,
      smartRuleReduced,
      smartRuleAlerts,
      smartRuleErrors,
      errors,
    });
  } catch (err: any) {
    console.error('Ad monitor cron error:', err);
    return NextResponse.json({ ok: false, error: err?.message || 'Cron error' }, { status: 500 });
  }
}
