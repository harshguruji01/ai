import { Resend } from 'resend';

const PLACEHOLDER_KEY = 're_xxxxxxxxx';

export function getResendApiKey() {
  const key = String(process.env.RESEND_API_KEY || '').trim();
  if (!key || key === PLACEHOLDER_KEY) return '';
  return key;
}

export function isResendConfigured() {
  return Boolean(getResendApiKey());
}

export function getResendClient() {
  const apiKey = getResendApiKey();
  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured in environment variables.');
  }
  return new Resend(apiKey);
}

export function getDefaultResendFrom() {
  return process.env.RESEND_FROM_EMAIL || 'HarshGuruJi <info@webguruji.online>';
}

/** 1. Send single email */
export async function sendResendEmail({ from, to, subject, html, text }) {
  const resend = getResendClient();
  return await resend.emails.send({
    from: from || getDefaultResendFrom(),
    to: Array.isArray(to) ? to : [to],
    subject,
    html,
    ...(text ? { text } : {})
  });
}

/** 2. Send batch emails */
export async function sendResendBatch(emails) {
  const resend = getResendClient();
  const list = (Array.isArray(emails) ? emails : []).map((item) => ({
    from: item.from || getDefaultResendFrom(),
    to: Array.isArray(item.to) ? item.to : [item.to],
    subject: item.subject,
    html: item.html,
    ...(item.text ? { text: item.text } : {})
  }));
  return await resend.batch.send(list);
}

/** 3. Retrieve email by ID */
export async function getResendEmail(emailId) {
  const resend = getResendClient();
  return await resend.emails.get(emailId);
}

/** 4. Update scheduled email */
export async function updateResendEmail({ id, scheduledAt }) {
  const resend = getResendClient();
  return await resend.emails.update({ id, scheduledAt });
}

/** 5. Cancel scheduled email */
export async function cancelResendEmail(emailId) {
  const resend = getResendClient();
  return await resend.emails.cancel(emailId);
}

/** 6. Share email */
export async function shareResendEmail(emailId) {
  const resend = getResendClient();
  return await resend.emails.share(emailId);
}

/** 7. List emails */
export async function listResendEmails() {
  const resend = getResendClient();
  return await resend.emails.list();
}

/** 8. List email attachments */
export async function listResendAttachments(emailId) {
  const resend = getResendClient();
  return await resend.emails.attachments.list({ emailId });
}

/** 9. Retrieve specific email attachment */
export async function getResendAttachment({ id, emailId }) {
  const resend = getResendClient();
  return await resend.emails.attachments.get({ id, emailId });
}

/** 10. Retrieve email metrics */
export async function getResendMetrics({ startDate, endDate, dimensions, broadcastId }) {
  const resend = getResendClient();
  return await resend.emails.metrics({
    startDate,
    endDate,
    ...(dimensions ? { dimensions } : {}),
    ...(broadcastId ? { broadcastId } : {})
  });
}
