import { NextResponse } from 'next/server';
import {
  isResendConfigured,
  sendResendEmail,
  sendResendBatch,
  getResendEmail,
  updateResendEmail,
  cancelResendEmail,
  shareResendEmail,
  listResendEmails,
  listResendAttachments,
  getResendAttachment,
  getResendMetrics
} from '../../../../lib/resend.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    if (!isResendConfigured()) {
      return NextResponse.json(
        { error: 'RESEND_API_KEY is not configured yet in .env.local.' },
        { status: 503 }
      );
    }

    const { searchParams } = new URL(req.url);
    const action = searchParams.get('action') || 'list';
    const id = searchParams.get('id') || '';
    const emailId = searchParams.get('emailId') || '';

    if (action === 'get' && id) {
      return NextResponse.json(await getResendEmail(id));
    }
    if (action === 'list') {
      return NextResponse.json(await listResendEmails());
    }
    if (action === 'attachments' && emailId) {
      return NextResponse.json(await listResendAttachments(emailId));
    }
    if (action === 'attachment' && id && emailId) {
      return NextResponse.json(await getResendAttachment({ id, emailId }));
    }
    if (action === 'metrics') {
      const startDate = searchParams.get('startDate');
      const endDate = searchParams.get('endDate');
      const dimensions = searchParams.get('dimensions')?.split(',').filter(Boolean);
      const broadcastId = searchParams.get('broadcastId')?.split(',').filter(Boolean);
      return NextResponse.json(await getResendMetrics({ startDate, endDate, dimensions, broadcastId }));
    }

    return NextResponse.json({ error: 'Invalid or incomplete Resend GET action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Resend GET error' }, { status: 500 });
  }
}

export async function POST(req) {
  try {
    if (!isResendConfigured()) {
      return NextResponse.json(
        { error: 'RESEND_API_KEY is not configured yet in .env.local.' },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'send';

    if (action === 'send') {
      return NextResponse.json(await sendResendEmail(body));
    }
    if (action === 'batch') {
      return NextResponse.json(await sendResendBatch(body.emails));
    }
    if (action === 'update') {
      return NextResponse.json(await updateResendEmail({ id: body.id, scheduledAt: body.scheduledAt }));
    }
    if (action === 'cancel') {
      return NextResponse.json(await cancelResendEmail(body.id));
    }
    if (action === 'share') {
      return NextResponse.json(await shareResendEmail(body.id));
    }

    return NextResponse.json({ error: 'Unsupported Resend POST action.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err.message || 'Resend POST error' }, { status: 500 });
  }
}
