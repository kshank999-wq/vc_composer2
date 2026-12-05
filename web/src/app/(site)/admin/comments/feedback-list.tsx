'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { FeedbackRow } from '@/lib/admin-console';
import { customerHref, formatDate } from '../_components/format';

const TONE: Record<string, string> = { new: 'pill warn', read: 'pill', done: 'pill ok' };

/** The comments, each with its status to change in place. */
export function FeedbackList({ rows, kindLabel }: { rows: readonly FeedbackRow[]; kindLabel: Record<string, string> }) {
  const [items, setItems] = useState(rows);
  const [error, setError] = useState<string | null>(null);

  const mark = async (id: string, status: string) => {
    setError(null);
    const response = await fetch('/api/admin/feedback', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id, status }),
    });
    if (!response.ok) {
      setError('It could not be changed. Try again.');
      return;
    }
    setItems((was) => was.map((one) => (one.id === id ? { ...one, status } : one)));
  };

  return (
    <>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="data-table">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Kind</th>
              <th>Comment</th>
              <th>From</th>
              <th>Version</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td className="empty" colSpan={6}>
                  No comments yet.
                </td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id}>
                  <td>{formatDate(row.created_at)}</td>
                  <td>{kindLabel[row.kind] ?? row.kind}</td>
                  <td className="wrap" style={{ whiteSpace: 'pre-wrap', minWidth: '22rem' }}>
                    {row.message}
                  </td>
                  <td>
                    {row.email ? (
                      <>
                        <Link href={customerHref(row.email)}>{row.email}</Link>
                        <br />
                        <a href={`mailto:${row.email}?subject=${encodeURIComponent('Re: your VC Composer ' + (kindLabel[row.kind] ?? 'comment').toLowerCase())}`}>
                          Reply
                        </a>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {row.app_version ?? '—'}
                    {row.platform || row.os ? (
                      <>
                        <br />
                        <small>{[row.platform, row.os].filter(Boolean).join(' · ')}</small>
                      </>
                    ) : null}
                  </td>
                  <td>
                    <span className={TONE[row.status] ?? 'pill'}>{row.status}</span>
                    <br />
                    <select
                      aria-label="Change status"
                      value={row.status}
                      onChange={(event) => void mark(row.id, event.target.value)}
                    >
                      <option value="new">new</option>
                      <option value="read">read</option>
                      <option value="done">done</option>
                    </select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
