import { beforeEach, describe, expect, it, vi } from 'vitest';

const requireAdmin = vi.fn();
const update = vi.fn();
const eq = vi.fn();

vi.mock('@/lib/admin', () => ({ requireAdmin: () => requireAdmin() }));
vi.mock('@/lib/admin-console', () => ({
  FEEDBACK_STATUSES: ['new', 'read', 'done'],
  loadFeedback: async () => [{ id: 'a', message: 'hi' }],
}));
vi.mock('@/lib/supabase', () => ({
  adminClient: () => ({ from: () => ({ update: (row: unknown) => (update(row), { eq: (...a: unknown[]) => eq(...a) }) }) }),
}));

const { GET, PATCH } = await import('../route');
const patch = (body: unknown) =>
  PATCH(new Request('https://vc-composer.com/api/admin/feedback', { method: 'PATCH', body: JSON.stringify(body) }));
const ID = '0b0e6d1c-3c1a-4a52-9a43-3a6b2f1e9c11';

describe('/api/admin/feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdmin.mockResolvedValue({ userId: 'admin' });
    eq.mockResolvedValue({ error: null });
  });

  it('is for administrators only', async () => {
    requireAdmin.mockRejectedValue(new Error('no'));
    expect((await GET()).status).toBe(403);
    expect((await patch({ id: ID, status: 'done' })).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it('lists the comments', async () => {
    const body = (await (await GET()).json()) as { feedback: unknown[] };
    expect(body.feedback).toHaveLength(1);
  });

  it('marks one read or done, and refuses anything else', async () => {
    expect((await patch({ id: ID, status: 'done' })).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ status: 'done' });
    expect(eq).toHaveBeenCalledWith('id', ID);
    expect((await patch({ id: ID, status: 'deleted' })).status).toBe(400);
    expect((await patch({ id: 'x', status: 'read' })).status).toBe(400);
  });
});
