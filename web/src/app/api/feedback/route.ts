import { NextResponse } from 'next/server';
import { sendFeedbackEmail } from '@/lib/email';
import { RULES, rateLimit } from '@/lib/rate-limit';
import { requestUserId } from '@/lib/request-user';
import { adminClient } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Comments and suggestions from the app (Help > Comments and Suggestions...).
 *
 * Anyone may send one (signed in or not), rate-limited per address. Each is
 * **kept** in `feedback` and **emailed** to the comments address with the
 * sender as the reply-to, so the team sees it at once and can answer it. Either
 * one landing is a success: a lost email still leaves the row, and a database
 * hiccup still leaves the email.
 */
const KINDS = ['suggestion', 'workflow', 'comment', 'problem'] as const;
type Kind = (typeof KINDS)[number];
const MAX_MESSAGE = 5000;

const text = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, max);
};

const looksLikeEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export async function POST(request: Request): Promise<Response> {
  const limited = await rateLimit(request, RULES.feedback);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Send JSON' }, { status: 400 });
  }

  const kind = (KINDS as readonly string[]).includes(String(body['kind'])) ? (body['kind'] as Kind) : 'comment';
  const raw = typeof body['message'] === 'string' ? body['message'].trim() : '';
  if (raw.length === 0) return NextResponse.json({ error: 'Write something to send' }, { status: 400 });
  if (raw.length > MAX_MESSAGE)
    return NextResponse.json({ error: `Keep it under ${MAX_MESSAGE} characters` }, { status: 400 });

  const givenEmail = text(body['email'], 320);
  if (givenEmail && !looksLikeEmail(givenEmail))
    return NextResponse.json({ error: 'That email address does not look right' }, { status: 400 });

  let userId: string | null = null;
  let accountEmail: string | null = null;
  try {
    userId = await requestUserId(request);
    if (userId) {
      const { data } = await adminClient().auth.admin.getUserById(userId);
      accountEmail = data.user?.email ?? null;
    }
  } catch {
    // Not signed in, or the check failed: the comment is still welcome.
  }

  const row = {
    kind,
    message: raw,
    email: givenEmail ?? accountEmail,
    user_id: userId,
    app_version: text(body['appVersion'], 64),
    platform: text(body['platform'], 32),
    os: text(body['os'], 128),
  };

  const mail = await sendFeedbackEmail({
    kind: row.kind,
    message: row.message,
    email: row.email,
    appVersion: row.app_version,
    platform: row.platform,
    os: row.os,
    userId,
  }).catch((cause: unknown) => ({ sent: false, error: String(cause) }));

  let stored = false;
  try {
    const { error } = await adminClient().from('feedback').insert({ ...row, emailed: mail.sent });
    stored = !error;
    if (error) console.error('feedback insert', error.message);
  } catch (cause) {
    console.error('feedback insert', cause);
  }

  if (!stored && !mail.sent)
    return NextResponse.json({ error: 'It could not be sent just now. Please try again.' }, { status: 502 });
  return NextResponse.json({ ok: true });
}
