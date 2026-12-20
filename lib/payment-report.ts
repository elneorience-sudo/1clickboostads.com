import { supabaseAdmin } from '@/lib/supabase-admin';

function toPhnomPenhDateKey(dateInput: string | Date): string {
  return new Date(dateInput).toLocaleDateString('en-CA', { timeZone: 'Asia/Phnom_Penh' }); // YYYY-MM-DD
}

export async function buildPaymentSummaryReport(): Promise<string> {
  const now = new Date();
  const todayKey = toPhnomPenhDateKey(now); // YYYY-MM-DD
  const monthKey = todayKey.slice(0, 7); // YYYY-MM

  const [{ data: subs }, { data: bankTxs }] = await Promise.all([
    supabaseAdmin
      .from('customer_subscriptions')
      .select('email, slip_status, created_at, payment_history'),
    supabaseAdmin
      .from('bank_transactions')
      .select('amount, currency, status, received_at, matched_at'),
  ]);

  let newUsersToday = 0;
  let newUsersMonth = 0;
  let autoApprovedToday = 0;
  let manualApprovedToday = 0;
  let autoApprovedMonth = 0;
  let manualApprovedMonth = 0;
  let pendingTotal = 0;

  for (const sub of subs || []) {
    if (sub.created_at) {
      const createdKey = toPhnomPenhDateKey(sub.created_at);
      if (createdKey === todayKey) newUsersToday++;
      if (createdKey.startsWith(monthKey)) newUsersMonth++;
    }

    if (sub.slip_status === 'pending') pendingTotal++;

    const history = Array.isArray(sub.payment_history) ? sub.payment_history : [];
    for (const h of history) {
      if (h?.status !== 'approved') continue;
      const approvedAt = h.verified_at || h.date;
      if (!approvedAt) continue;
      const key = toPhnomPenhDateKey(approvedAt);
      const isManual = Boolean(h.approved_by);
      if (key === todayKey) {
        if (isManual) manualApprovedToday++;
        else autoApprovedToday++;
      }
      if (key.startsWith(monthKey)) {
        if (isManual) manualApprovedMonth++;
        else autoApprovedMonth++;
      }
    }
  }

  let matchedUsdToday = 0;
  let matchedKhrToday = 0;
  let matchedUsdMonth = 0;
  let matchedKhrMonth = 0;
  let bankUsdToday = 0;
  let bankKhrToday = 0;
  let unmatchedCount = 0;

  for (const tx of bankTxs || []) {
    const amt = Number(tx.amount) || 0;
    const isKhr = tx.currency === 'KHR';
    const recvKey = tx.received_at ? toPhnomPenhDateKey(tx.received_at) : '';
    const matchKey = tx.matched_at ? toPhnomPenhDateKey(tx.matched_at) : recvKey;

    if (recvKey === todayKey) {
      if (isKhr) bankKhrToday += amt;
      else bankUsdToday += amt;
    }

    if (tx.status === 'matched') {
      if (matchKey === todayKey) {
        if (isKhr) matchedKhrToday += amt;
        else matchedUsdToday += amt;
      }
      if (matchKey.startsWith(monthKey)) {
        if (isKhr) matchedKhrMonth += amt;
        else matchedUsdMonth += amt;
      }
    } else {
      unmatchedCount++;
    }
  }

  const timeLabel = now.toLocaleString('km-KH', { timeZone: 'Asia/Phnom_Penh' });

  return `
📊 <b>របាយការណ៍សង្ខេបចំណូល &amp; ការបង់ប្រាក់</b>
━━━━━━━━━━━━━━━━━━━━━
📅 <b>ថ្ងៃនេះ (${todayKey}):</b>
• 👤 អ្នកចុះឈ្មោះថ្មី: <b>${newUsersToday}</b> នាក់
• 🤖 Auto-Approved: <b>${autoApprovedToday}</b>
• 👨‍💻 Manual Approved: <b>${manualApprovedToday}</b>
• ⏳ កំពុងរង់ចាំ (Pending): <b>${pendingTotal}</b>
• 💵 ចំណូល Approved ថ្ងៃនេះ: <b>$${matchedUsdToday.toFixed(2)}</b> / <b>${matchedKhrToday.toLocaleString('en-US')} ៛</b>
• 🏦 លុយចូលកុងសរុបថ្ងៃនេះ: <b>$${bankUsdToday.toFixed(2)}</b> / <b>${bankKhrToday.toLocaleString('en-US')} ៛</b>

🗓️ <b>ប្រចាំខែ (${monthKey}):</b>
• 👤 អ្នកចុះឈ្មោះថ្មីខែនេះ: <b>${newUsersMonth}</b> នាក់
• 🤖 Auto-Approved: <b>${autoApprovedMonth}</b> | 👨‍💻 Manual: <b>${manualApprovedMonth}</b>
• 💰 ចំណូល Approved ខែនេះ: <b>$${matchedUsdMonth.toFixed(2)}</b> / <b>${matchedKhrMonth.toLocaleString('en-US')} ៛</b>
• 🧾 ប្រតិបត្តិការធនាគារមិនទាន់ Match: <b>${unmatchedCount}</b>

⏰ <i>គិតត្រឹម: ${timeLabel}</i>
`.trim();
}
