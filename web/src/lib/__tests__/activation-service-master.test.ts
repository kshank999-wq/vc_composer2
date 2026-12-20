import { describe, expect, it, vi } from 'vitest';

vi.mock('../env', () => ({ env: { siteUrl: 'https://vc-composer.com' } }));
vi.mock('../supabase', () => ({ adminClient: () => null }));

const { activateDevice } = await import('../activation-service');

const USER = 'df58f471-6afe-4f5b-8799-bd9663125427';
const row = (id: string, serial: string, grant: string, expires: string | null) => ({
  id,
  user_id: USER,
  order_id: '1624a6b0-4b9d-4d4b-bbc8-591038b5589c',
  serial,
  status: 'active',
  entitled_platforms: ['windows', 'macos'],
  max_activations: 2,
  expires_at: expires,
  grant_kind: grant,
  granted_to: '',
  created_at: '2026-11-16T08:19:38.085Z',
  updated_at: '2026-11-16T08:19:38.085Z',
});

describe('activateDevice without a serial', () => {
  it('uses the master licence before a limited one, so no seat is spent', async () => {
    const licenses = [
      row('bac35a25-3485-4730-bae9-8c6ceea5566f', 'VCC-YSSUD-DT4F6-J94SX-A6EEY', 'purchase', '2099-01-01T00:00:00Z'),
      row('5840d0e6-cc7c-4ab5-bc33-069a23d3aeb6', 'VCC-YC32T-B9NJ6-VG9EC-HSLJX', 'master', null),
    ];
    const upsert = vi.fn(async () => ({ error: null }));
    const client = {
      from: (table: string) => ({
        select: () => ({
          eq: async () => ({ data: table === 'licenses' ? licenses : [] }),
        }),
        upsert,
      }),
    };
    const result = await activateDevice(
      { userId: USER, deviceFingerprint: 'f'.repeat(64), deviceName: 'Studio Mac', platform: 'macos', appVersion: '0.9.65' },
      client as never,
    );
    expect(result.license?.serial).toBe('VCC-YC32T-B9NJ6-VG9EC-HSLJX');
    expect(result.license?.maxActivations).toBeNull();
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ license_id: '5840d0e6-cc7c-4ab5-bc33-069a23d3aeb6' }),
      expect.anything(),
    );
  });
});
