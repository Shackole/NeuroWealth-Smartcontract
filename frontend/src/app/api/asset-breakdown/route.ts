import { portfolioResponse } from '@/app/api/portfolioResponse';
import { VaultClient } from '@neurowealth/vault-client';
import { stellarConfig } from '@/lib/stellarConfig';

/**
 * GET /api/asset-breakdown
 *
 * Returns the vault's idle and deployed USDC balances in a single RPC call
 * by using the contract's `get_asset_breakdown` function.
 *
 * This avoids two separate RPC round-trips that would be needed when calling
 * `get_idle_balance` + `get_deployed_assets` individually — the on-chain
 * optimisation described in Issue #59.
 *
 * Response shape:
 *   { idle: string, deployed: string, total: string, updatedAt: string }
 *
 * All amounts are raw i128 values (7 decimal places).
 * 1 USDC = 10_000_000 raw units.
 */

const { rpcUrl: RPC_URL, passphrase: NETWORK_PASSPHRASE, vaultId: VAULT_CONTRACT_ID } = stellarConfig;

const SERVICE_PUBLIC_KEY =
  process.env.SERVICE_PUBLIC_KEY ?? '';


export const dynamic = 'force-dynamic';

export const GET = portfolioResponse(15, async () => {
  const client = new VaultClient({
    contractId: VAULT_CONTRACT_ID,
    rpcUrl: RPC_URL,
    networkPassphrase: NETWORK_PASSPHRASE,
  });

  // Single RPC call — replaces the two-call pattern (Issue #59)
  const breakdown = await client.getAssetBreakdown(SERVICE_PUBLIC_KEY);
  const { idle, deployed } = breakdown;
  return { idle: idle.toString(), deployed: deployed.toString(), total: (idle + deployed).toString() };
});
