import type { Metadata } from 'next';
import { currentAdmin } from '@/lib/admin';
import { FEEDBACK_KINDS, FEEDBACK_STATUSES, loadFeedback } from '@/lib/admin-console';
import { AdminGate } from '../_components/gate';
import { FeedbackList } from './feedback-list';

export const metadata: Metadata = { title: 'Comments' };
export const dynamic = 'force-dynamic';

const KIND_LABEL: Record<string, string> = {
  suggestion: 'Feature suggestion',
  workflow: 'Workflow improvement',
  comment: 'Comment',
  problem: 'Problem',
};

/**
 * Comments and suggestions from the app (Help > Comments and Suggestions...),
 * newest first. Each is also emailed to the comments address as it arrives;
 * here they are worked through: New, Read, Done.
 */
export default async function CommentsPage({ searchParams }: { searchParams: { status?: string; kind?: string } }) {
  const admin = await currentAdmin();
  if (!admin) return <AdminGate title="Comments" next="/admin/comments" />;

  const status = (FEEDBACK_STATUSES as readonly string[]).includes(searchParams.status ?? '') ? searchParams.status : undefined;
  const kind = (FEEDBACK_KINDS as readonly string[]).includes(searchParams.kind ?? '') ? searchParams.kind : undefined;
  const rows = await loadFeedback({ status, kind });

  return (
    <>
      <div className="hero">
        <h1>Comments and suggestions</h1>
        <p>What customers sent from the app, newest first. Mark each one read or done as you go.</p>
      </div>

      <form method="get" className="filters">
        <label htmlFor="status">Status</label>
        <select id="status" name="status" defaultValue={status ?? ''}>
          <option value="">All</option>
          {FEEDBACK_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <label htmlFor="kind">Kind</label>
        <select id="kind" name="kind" defaultValue={kind ?? ''}>
          <option value="">All</option>
          {FEEDBACK_KINDS.map((value) => (
            <option key={value} value={value}>
              {KIND_LABEL[value]}
            </option>
          ))}
        </select>
        <button type="submit" className="button secondary">
          Filter
        </button>
      </form>

      <FeedbackList rows={rows} kindLabel={KIND_LABEL} />
    </>
  );
}
