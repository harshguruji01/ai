/**
 * Google Apps Script — FamPay Gmail Receipt to GuruAI Auto-Verify Webhook
 * Account: totalearthshorts2024@gmail.com
 *
 * Setup:
 * 1. Open https://script.google.com (logged in as totalearthshorts2024@gmail.com)
 * 2. Create a new project and paste this code.
 * 3. Set WEBHOOK_URL to your deployed Supabase Edge Function:
 *    https://wumdbpyhpblvgjttsbpv.supabase.co/functions/v1/fampay-webhook
 * 4. Set WEBHOOK_SECRET to match FAMPAY_WEBHOOK_SECRET in Supabase Secrets.
 * 5. Add a Time-driven Trigger: checkFamPayReceipts -> Minutes timer -> Every 1 minute.
 */

const WEBHOOK_URL = 'https://wumdbpyhpblvgjttsbpv.supabase.co/functions/v1/fampay-webhook';
const WEBHOOK_SECRET = 'GuruAI_FamPay_2026_Secret_98765';

function checkFamPayReceipts() {
  // Search unread emails from FamPay / FamApp mentioning received or credited money
  const query = 'is:unread (from:fampay OR from:famapp OR subject:FamPay OR "9839780675@fam") (received OR credited OR ₹ OR Rs)';
  const threads = GmailApp.search(query, 0, 10);

  for (const thread of threads) {
    const messages = thread.getMessages();
    for (const msg of messages) {
      if (!msg.isUnread()) continue;

      const subject = msg.getSubject() || '';
      const body = msg.getPlainBody() || '';
      const combined = subject + '\n' + body;

      // Extract INR amount (e.g., ₹399, ₹ 399.00, Rs. 999, INR 399)
      const amtMatch = combined.match(/(?:₹|Rs\.?|INR)\s*([0-9]+(?:\.[0-9]{1,2})?)/i);
      if (!amtMatch) continue;

      const amount = parseFloat(amtMatch[1]);
      if (!amount || (amount !== 399 && amount !== 999)) {
        continue; // Only process GuruAI plan amounts (₹399 or ₹999)
      }

      // Extract optional 12-digit UTR / Ref ID or orderId (ord_...)
      const utrMatch = combined.match(/(?:UTR|Ref(?:erence)?\s*(?:No|ID)?|Txn\s*ID)[:\s#-]*([A-Z0-9]{10,24})/i);
      const orderMatch = combined.match(/(ord_[0-9]+_[a-z0-9]+)/i);

      const payload = {
        amount: amount,
        utr: utrMatch ? utrMatch[1] : msg.getId(),
        orderId: orderMatch ? orderMatch[1] : '',
        messageId: msg.getId(),
        receivedAt: msg.getDate().toISOString(),
        subject: subject.slice(0, 120),
      };

      try {
        const res = UrlFetchApp.fetch(WEBHOOK_URL, {
          method: 'post',
          contentType: 'application/json',
          headers: {
            'x-fampay-secret': WEBHOOK_SECRET,
          },
          payload: JSON.stringify(payload),
          muteHttpExceptions: true,
        });

        const code = res.getResponseCode();
        Logger.log('Webhook status ' + code + ': ' + res.getContentText());

        if (code >= 200 && code < 300) {
          msg.markRead();
        }
      } catch (err) {
        Logger.log('Webhook fetch error: ' + err);
      }
    }
  }
}
