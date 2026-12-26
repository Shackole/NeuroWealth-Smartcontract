import { agentData, portfolioResponse } from '@/app/api/portfolioResponse';

export interface VaultStatus {
  availability: 'available' | 'unavailable';
  mode: 'normal' | 'pause' | 'emergency' | 'recovery' | 'unknown';
  /** Whether the vault is currently paused */
  paused: boolean;
  deposits_allowed: boolean | null;
  withdrawals_allowed: boolean | null;
  /** Human-readable reason for the pause, or null when not paused */
  reason: string | null;
  /**
   * ISO-8601 datetime of expected resumption, or null.
   * Example: "2026-09-30T12:00:00.000Z"
   */
  expected_resume: string | null;
}

export const dynamic = 'force-dynamic';

export const GET = portfolioResponse(30, async () => {
  const json: Partial<VaultStatus> = await agentData('/api/vault/status');
  if (typeof json.paused !== 'boolean' || json.availability === 'unavailable') {
    throw new Error('Vault status unavailable');
  }
  const paused = json.paused ?? false;
  const acceptedModes = ['normal', 'pause', 'emergency', 'recovery', 'unknown'] as const;
  const mode = acceptedModes.includes(json.mode as typeof acceptedModes[number])
    ? json.mode as VaultStatus['mode']
    : paused ? 'pause' : 'normal';
  const defaultCapability = paused ? false : mode === 'normal' ? true : null;
  return {
    availability: 'available',
    mode,
    paused,
    deposits_allowed: json.deposits_allowed ?? defaultCapability,
    withdrawals_allowed: json.withdrawals_allowed ?? defaultCapability,
    reason: json.reason ?? null,
    expected_resume: json.expected_resume ?? null,
  };
});
