import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { FEEDBACK_STATUSES, loadFeedback } from '@/lib/admin-console';
import { adminClient } from '@/lib/supabase';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Comments and suggestions from the app: read them, and mark them read or done. Administrators only. */
const forbidden = () => NextResponse.json({ error: 'This area is for administrators.' }, { status: 403 });

const markSchema = z.object({ id: z.string().uuid(), status: z.enum(FEEDBACK_STATUSES) });

export async function GET(): Promise<Response> {
  try {
    await requireAdmin();
  } catch {
    return forbidden();
  }
  return NextResponse.json({ feedback: await loadFeedback() });
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    await requireAdmin();
  } catch {
    return forbidden();
  }
  const parsed = markSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'An id and a status (new, read, done) are required' }, { status: 400 });
  const { error } = await adminClient().from('feedback').update({ status: parsed.data.status }).eq('id', parsed.data.id);
  if (error) return NextResponse.json({ error: 'It could not be changed' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
