import { beforeEach, describe, expect, it, vi } from 'vitest';

const insert = vi.fn();
const send = vi.fn();
const userId = vi.fn();

vi.mock('@/lib/supabase', () => ({
  adminClient: () => ({
    from: () => ({ insert }),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: 'account@b.co' } } }) } },
  }),
}));
vi.mock('@/lib/rate-limit', () => ({ RULES: { feedback: {} }, rateLimit: async () => null }));
vi.mock('@/lib/request-user', () => ({ requestUserId: (...a: unknown[]) => userId(...a) }));
vi.mock('@/lib/email', () => ({ sendFeedbackEmail: (...a: unknown[]) => send(...a) }));

const { POST } = await import('../route');
const post = (body: unknown) =>
  POST(new Request('https://vc-composer.com/api/feedback', { method: 'POST', body: JSON.stringify(body) }));

describe('POST /api/feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    insert.mockResolvedValue({ error: null });
    send.mockResolvedValue({ sent: true, error: null });
    userId.mockResolvedValue(null);
  });

  it('keeps and emails a suggestion, with the sender to reply to', async () => {
    const r = await post({ kind: 'suggestion', message: 'A tempo map editor', email: 'me@b.co', appVersion: '0.9.63' });
    expect(r.status).toBe(200);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ kind: 'suggestion', email: 'me@b.co', appVersion: '0.9.63' }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'suggestion', message: 'A tempo map editor', emailed: true }));
  });

  it('refuses an empty message and a bad address', async () => {
    expect((await post({ kind: 'comment', message: '   ' })).status).toBe(400);
    expect((await post({ kind: 'comment', message: 'hi', email: 'nope' })).status).toBe(400);
    expect(insert).not.toHaveBeenCalled();
  });

  it('uses the signed-in account’s address when none is given', async () => {
    userId.mockResolvedValue('u1');
    await post({ kind: 'workflow', message: 'Faster note entry' });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ email: 'account@b.co', user_id: 'u1' }));
  });

  it('succeeds when only one of email and storage works, fails when neither does', async () => {
    send.mockResolvedValue({ sent: false, error: 'down' });
    expect((await post({ message: 'x' })).status).toBe(200);
    insert.mockResolvedValue({ error: { message: 'db' } });
    expect((await post({ message: 'x' })).status).toBe(502);
  });
});
