/**
 * IF-13: interest notifications to Spyre staff and a confirmation to the member, sent with
 * Resend's HTTP API. Plain text only, so nothing a member types can become markup.
 * Without RESEND_API_KEY and EMAIL_FROM (local stand-in, or before the domain is set up)
 * emails are skipped and logged; the interest is still saved.
 */
import type { Viewer } from '../session';
import type { InterestRecord } from '../interest';
import { env, notifyRecipients } from './config';

interface Mail {
  to: string[];
  subject: string;
  text: string;
  replyTo?: string;
}

export async function sendEmail(mail: Mail): Promise<'sent' | 'skipped' | 'failed'> {
  const key = env('RESEND_API_KEY');
  const from = env('EMAIL_FROM');
  if (!key || !from || mail.to.length === 0) {
    console.warn(`[email] not configured; skipped "${mail.subject}"`);
    return 'skipped';
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from, to: mail.to, subject: mail.subject, text: mail.text, ...(mail.replyTo ? { reply_to: mail.replyTo } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`[email] Resend returned ${res.status} for "${mail.subject}"`);
      return 'failed';
    }
    return 'sent';
  } catch (e) {
    console.error(`[email] send failed for "${mail.subject}"`, e instanceof Error ? e.message : e);
    return 'failed';
  }
}

/** Keeps a header line to one line, so member input cannot add lines to a subject. */
const oneLine = (s: string) => s.replace(/[\r\n]+/g, ' ').slice(0, 150);

export function interestEmails(opts: {
  record: InterestRecord;
  updated: boolean;
  viewer: Viewer;
  offerLabel: string;
  pageUrl: string;
  interestNotice: string;
  irEmail: string | undefined;
}): Mail[] {
  const { record: r, updated, viewer, offerLabel, pageUrl, interestNotice, irEmail } = opts;
  const verb = updated ? 'updated their interest' : 'expressed interest';
  const staff: Mail = {
    to: notifyRecipients(),
    subject: oneLine(`${updated ? 'Updated interest' : 'New interest'}: ${offerLabel} · ${r.name} · ${r.amount}`),
    replyTo: r.email,
    text: [
      `${r.name} ${verb} in ${offerLabel}.`,
      '',
      `Name: ${r.name}`,
      `Email given: ${r.email}`,
      `Account email: ${viewer.email}`,
      `Potential amount: ${r.amount}`,
      `Questions: ${r.questions || '(none)'}`,
      `${updated ? 'Updated' : 'Submitted'}: ${r.updatedAt}`,
      `Legal text version shown: ${r.legalVersion}`,
      `Member ID: ${viewer.memberId}`,
      '',
      `Offer page: ${pageUrl}`,
      '',
      'This email contains investor data. Handle it under the investor data policy.',
    ].join('\n'),
  };
  // DRAFT copy for the member confirmation; Spyre to review before launch.
  const member: Mail = {
    to: [viewer.email],
    subject: oneLine(`We received your interest in ${offerLabel}`),
    ...(irEmail ? { replyTo: irEmail } : {}),
    text: [
      `Hello ${viewer.firstName},`,
      '',
      `Thank you. We received your ${updated ? 'updated ' : ''}interest in ${offerLabel} (${r.amount}). A member of the Spyre team will be in touch.`,
      '',
      `You can review or update your response at ${pageUrl}`,
      '',
      interestNotice,
    ].join('\n'),
  };
  return [staff, member];
}
