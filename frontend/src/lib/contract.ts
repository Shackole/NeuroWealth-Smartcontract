/**
 * Contract interaction helper module.
 * Executes contract calls against Soroban RPC or backend contract endpoints.
 * Intercepted by MSW in test environments.
 */

import { requireVaultNetwork } from './vaultNetwork';

export interface ContractResponse<T = any> {
  success: boolean;
  txHash?: string;
  status?: 'submitted' | 'confirmed';
  data?: T;
  error?: string;
  requestId?: string;
}

export async function depositToVault(user: string, amount: number): Promise<ContractResponse<{ amount: number }>> {
  if (amount <= 0) {
    throw new Error('Deposit amount must be greater than zero');
  }
  await requireVaultNetwork();
  const res = await fetch('/api/contract/deposit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user, amount })
  });
  if (!res.ok) {
    throw new Error(`Deposit failed: ${res.statusText}`);
  }
  return await res.json();
}

async function readWithdrawal<T>(res: Response): Promise<ContractResponse<T>> {
  const body: ContractResponse<T> | null = await res.json().catch(() => null);
  if (!res.ok || !body?.success) {
    throw Object.assign(new Error(typeof body?.error === 'string' ? body.error : `HTTP ${res.status}`), {
      requestId: res.headers.get('x-request-id') ?? body?.requestId,
    });
  }
  return body;
}

export async function withdrawFromVault(user: string, amount: number): Promise<ContractResponse<{ amount?: number; sharesBurned?: number }>> {
  if (amount <= 0) {
    throw new Error('Withdrawal amount must be greater than zero');
  }
  await requireVaultNetwork();
  const res = await fetch('/api/contract/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user, amount })
  });
  return readWithdrawal(res);
}

export async function withdrawAllFromVault(user: string): Promise<ContractResponse<{ amountWithdrawn?: number; sharesBurned?: number }>> {
  await requireVaultNetwork();
  const res = await fetch('/api/contract/withdraw_all', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user })
  });
  return readWithdrawal(res);
}

export async function setUserStrategy(user: string, strategy: 'conservative' | 'balanced' | 'growth'): Promise<ContractResponse<{ strategy: string }>> {
  await requireVaultNetwork();
  const res = await fetch('/api/contract/set_user_strategy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ user, strategy })
  });
  if (!res.ok) {
    throw new Error(`Set strategy failed: ${res.statusText}`);
  }
  return await res.json();
}
