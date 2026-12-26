/**
 * vault-helpers.ts
 *
 * Helper functions for interacting with the NeuroWealth vault contract
 * from the frontend using @stellar/stellar-sdk v13.
 *
 * Key constants from the contract:
 *   DECIMAL_PLACES = 7  →  1 USDC = 10_000_000 stroops
 */

import { stellarConfig } from '@/lib/stellarConfig';
import {
  rpc as SorobanRpc,
  TransactionBuilder,
  Contract,
  Address,
  nativeToScVal,
  scValToNative,
} from '@stellar/stellar-sdk';

import { formatUnitsToAmount } from './amountCodec';
import { getExplorerUrl } from './explorer';
import { signWithFreighter } from '@/lib/freighter';
import type { Strategy } from '@/lib/depositSchema';
export { translateVaultError as humanizeError } from '@/lib/vaultErrors';

import { getServer, NETWORK_PASSPHRASE, VAULT_CONTRACT_ID, requireVaultNetwork } from './vaultNetwork';

export const DECIMAL_PLACES = 7;
export const STROOP = 10 ** DECIMAL_PLACES; // 1 USDC in raw units

const { rpcUrl: RPC_URL, passphrase: NETWORK_PASSPHRASE, vaultId: VAULT_CONTRACT_ID } = stellarConfig;

/** Build an explorer link for the same network used to submit vault transactions. */
export function explorerUrl(txHash: string): string | undefined {
  return getExplorerUrl(txHash, NETWORK_PASSPHRASE);
}

// ─── Unit helpers ─────────────────────────────────────────────────────────────

/** Convert a human-readable USDC amount (e.g. 100) to raw contract units. */
export function toRawUnits(usdc: number): bigint {
  return BigInt(Math.round(usdc * STROOP));
}

/** Convert raw contract units back to human-readable USDC. */
export function fromRawUnits(raw: bigint): number {
  return Number(raw) / STROOP;
}

// ─── Strategy mapping ─────────────────────────────────────────────────────────

/** Map UI strategy names to the lowercase symbols the contract expects. */
export function strategyToSymbol(strategy: Strategy): string {
  return strategy.toLowerCase(); // 'Conservative' → 'conservative'
}

// ─── Soroban RPC server ───────────────────────────────────────────────────────

function getContract() {
  return new Contract(VAULT_CONTRACT_ID);
}

// ─── USDC balance ─────────────────────────────────────────────────────────────

/**
 * Fetch the user's current USDC wallet balance (not vault balance).
 * Uses the USDC SEP-41 token contract if configured, otherwise falls back
 * to the vault balance.
 */
export async function fetchUsdcWalletBalance(publicKey: string): Promise<number> {
  const usdcTokenId = stellarConfig.tokenId;

  if (!usdcTokenId) {
    try {
      return await getVaultBalance(publicKey);
    } catch {
      return 0;
    }
  }

  try {
    const server = getServer();
    await requireVaultNetwork();
    const account = await server.getAccount(publicKey);

    const usdcContract = new Contract(usdcTokenId);
    const tx = new TransactionBuilder(account, {
      fee: '100',
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(
        usdcContract.call('balance', new Address(publicKey).toScVal()),
      )
      .setTimeout(30)
      .build();

    const sim = await server.simulateTransaction(tx);
    if (SorobanRpc.Api.isSimulationError(sim)) {
      console.warn('USDC balance simulation error:', (sim as SorobanRpc.Api.SimulateTransactionErrorResponse).error);
      return 0;
    }
    const result = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
    if (!result) return 0;
    const raw = scValToNative(result.retval) as bigint;
    return fromRawUnits(raw);
  } catch (err) {
    console.warn('Could not fetch USDC wallet balance:', err);
    return 0;
  }
}

/** Fetch the user's vault balance (deposited USDC). */
export async function getVaultBalance(publicKey: string): Promise<number> {
  try {
    return fromRawUnits(await readVaultBalance(publicKey));
  } catch {
    return 0;
  }
}

async function readVaultBalance(publicKey: string): Promise<bigint> {
  const server = getServer();
  const account = await server.getAccount(publicKey);
  const contract = getContract();

  const tx = new TransactionBuilder(account, {
    fee: '100',
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      contract.call('get_balance', new Address(publicKey).toScVal()),
    )
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(sim)) throw new Error('Vault balance unavailable');
  const result = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
  if (!result) throw new Error('Missing vault balance');
  const raw = scValToNative(result.retval) as bigint;
  return raw;
}

// ─── Preview shares ───────────────────────────────────────────────────────────

/**
 * Simulate preview_deposit_to_shares via Soroban RPC (no signing required).
 * Returns the number of shares (human-readable) the user would receive.
 */
export async function previewDepositToShares(
  publicKey: string,
  amountUsdc: number,
): Promise<number> {
  const server = getServer();
  const contract = getContract();
  const rawAmount = toRawUnits(amountUsdc);

  await requireVaultNetwork();
  const account = await server.getAccount(publicKey);
  const tx = new TransactionBuilder(account, {
    fee: '100',
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      contract.call(
        'preview_deposit_to_shares',
        nativeToScVal(rawAmount, { type: 'i128' }),
      ),
    )
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(sim)) {
    const errSim = sim as SorobanRpc.Api.SimulateTransactionErrorResponse;
    throw new Error(`Preview failed: ${errSim.error}`);
  }

  const result = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
  if (!result) return amountUsdc; // fallback: 1:1 ratio

  const rawShares = scValToNative(result.retval) as bigint;
  return fromRawUnits(rawShares);
}

/** Simulate preview_withdraw against Soroban and return shares to be burned. */
export async function previewWithdrawShares(publicKey: string, units: bigint): Promise<bigint> {
  const server = getServer();
  await requireVaultNetwork();
  const account = await server.getAccount(publicKey);
  const tx = new TransactionBuilder(account, {
    fee: '100',
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(getContract().call(
      'preview_withdraw',
      nativeToScVal(units, { type: 'i128' }),
    ))
    .setTimeout(30)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simulation)) {
    throw new Error((simulation as SorobanRpc.Api.SimulateTransactionErrorResponse).error ?? 'Withdrawal preview failed');
  }
  const result = (simulation as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
  if (!result) throw new Error('Withdrawal preview returned no result');
  const shares = scValToNative(result.retval);
  if (typeof shares !== 'bigint' || shares <= 0n) throw new Error('Invalid vault share estimate');
  return shares;
}

// ─── Build + sign helpers ─────────────────────────────────────────────────────

/**
 * Build, simulate, and sign a transaction using Freighter.
 * Returns the signed XDR for submission.
 */
async function buildAndSignTx(
  publicKey: string,
  operation: ReturnType<Contract['call']>,
): Promise<string> {
  const server = getServer();
  await requireVaultNetwork();
  const account = await server.getAccount(publicKey);

  const tx = new TransactionBuilder(account, {
    fee: '100000', // 0.01 XLM — sufficient for Soroban
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(operation)
    .setTimeout(30)
    .build();

  // Prepare (simulate + attach resource footprint)
  const sim = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(sim)) {
    const errSim = sim as SorobanRpc.Api.SimulateTransactionErrorResponse;
    throw new Error(errSim.error ?? 'Transaction simulation failed');
  }

  const prepared = SorobanRpc.assembleTransaction(tx, sim).build();
  const xdr = prepared.toXDR();

  // Sign with Freighter (non-custodial — private key stays in extension)
  const signedXdr = await signWithFreighter(xdr, NETWORK_PASSPHRASE, publicKey);
  if (!signedXdr) {
    throw new Error('Transaction was rejected or Freighter signing failed');
  }

  return signedXdr;
}

/** Submit a signed XDR and poll until confirmed. Returns the tx hash. */
async function submitAndConfirm(signedXdr: string): Promise<string> {
  const server = getServer();

  // Parse the signed XDR back to a transaction
  const { Transaction } = await import('@stellar/stellar-sdk');
  const tx = new Transaction(signedXdr, NETWORK_PASSPHRASE);

  await requireVaultNetwork();
  const sendResp = await server.sendTransaction(tx);

  if (sendResp.status === 'ERROR') {
    const errResult = sendResp.errorResult;
    throw new Error(
      errResult
        ? `Transaction failed: ${JSON.stringify(errResult)}`
        : 'Transaction submission failed',
    );
  }

  if (sendResp.status === 'TRY_AGAIN_LATER') {
    throw new Error('Stellar RPC is busy. Please try again later.');
  }

  // Poll until confirmed (up to 30s)
  const deadline = Date.now() + 30_000;
  let getResp = await server.getTransaction(sendResp.hash);

  while (
    getResp.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND &&
    Date.now() < deadline
  ) {
    await new Promise((r) => setTimeout(r, 1500));
    getResp = await server.getTransaction(sendResp.hash);
  }

  if (getResp.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
    throw new Error('Transaction was included in a ledger but execution failed');
  }

  if (getResp.status === SorobanRpc.Api.GetTransactionStatus.NOT_FOUND) {
    throw new Error('Transaction timed out — it may still be pending. Check the explorer.');
  }

  if (getResp.status !== SorobanRpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error('Transaction was submitted but has not been confirmed yet. Check the explorer before retrying.');
  }

  return sendResp.hash;
}

/** Submit a real partial or full withdrawal and wait for ledger confirmation. */
export async function executeWithdrawal(
  publicKey: string,
  units: bigint,
  withdrawAll: boolean,
): Promise<{ txHash: string; newBalance: string | null }> {
  if (!publicKey) throw new Error('Connect the wallet that owns this vault position.');
  if (units <= 0n) {
    throw new Error('Enter a withdrawal amount greater than zero.');
  }
  const contract = getContract();
  const operation = withdrawAll
    ? contract.call('withdraw_all', new Address(publicKey).toScVal())
    : contract.call(
      'withdraw',
      new Address(publicKey).toScVal(),
      nativeToScVal(units, { type: 'i128' }),
    );
  const signedXdr = await buildAndSignTx(publicKey, operation);
  const txHash = await submitAndConfirm(signedXdr);
  // A read failure after ledger success must never prompt a second withdrawal.
  try {
    return { txHash, newBalance: formatUnitsToAmount(await readVaultBalance(publicKey)) };
  } catch {
    return { txHash, newBalance: null };
  }
}

// ─── Deposit flow ─────────────────────────────────────────────────────────────

class DepositLimitError extends Error {}

function formatLimit(raw: bigint) {
  const value = raw > 0n ? raw : 0n;
  return `${value / 10000000n}.${String(value % 10000000n).padStart(7, '0')} USDC`;
}

// Simulate read-only getters with the same account, network and vault as the write.
async function checkDepositLimits(publicKey: string, amount: bigint) {
  const server = getServer();
  const contract = getContract();

  async function read(method: string) {
    // TransactionBuilder increments the source sequence, so use separate accounts.
    const account = await server.getAccount(publicKey);
    const args = method === 'get_balance' ? [new Address(publicKey).toScVal()] : [];
    const tx = new TransactionBuilder(account, {
      fee: '100', networkPassphrase: NETWORK_PASSPHRASE,
    }).addOperation(contract.call(method, ...args)).setTimeout(30).build();
    const sim = await server.simulateTransaction(tx);
    if (!SorobanRpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error(method);
    const value = scValToNative(sim.result.retval);
    if (typeof value !== 'bigint' || value < 0n) throw new Error(method);
    return value;
  }

  const [min, max, userCap, balance, tvlCap, assets] = await Promise.all([
    read('get_min_deposit'), read('get_max_deposit'), read('get_user_deposit_cap'),
    read('get_balance'), read('get_tvl_cap'), read('get_total_assets'),
  ]).catch(() => {
    throw new DepositLimitError('Cannot verify current deposit limits. Try again before signing.');
  });

  if (amount < min) throw new DepositLimitError(`Minimum deposit is ${formatLimit(min)}.`);
  const limits = [{ label: 'Per-transaction maximum', remaining: max }];
  if (userCap > 0n) limits.push({ label: 'User deposit cap', remaining: userCap - balance });
  if (tvlCap > 0n) limits.push({ label: 'Vault TVL cap', remaining: tvlCap - assets });
  const limit = limits.reduce((a, b) => a.remaining <= b.remaining ? a : b);
  if (amount > limit.remaining) {
    throw new DepositLimitError(`${limit.label} allows up to ${formatLimit(limit.remaining)} now.`);
  }
}

export interface DepositResult {
  strategyHash?: string;
  depositHash: string;
}

/**
 * Execute the full deposit flow:
 *   1. set_user_strategy
 *   2. deposit USDC into vault
 *
 * Both transactions are signed with Freighter and submitted in sequence.
 */
export async function executeDeposit(
  publicKey: string,
  amountUsdc: string,
  strategy: Strategy,
): Promise<DepositResult> {
  const contract = getContract();
  const input = amountUsdc.trim();
  if (!/^\d+(?:\.\d{1,7})?$/.test(input)) {
    throw new DepositLimitError('Enter a USDC amount with up to seven decimal places.');
  }
  const [whole, fraction = ''] = input.split('.');
  const rawAmount = BigInt(whole + fraction.padEnd(7, '0'));
  if (rawAmount <= 0n) throw new DepositLimitError('Deposit must be positive.');
  await checkDepositLimits(publicKey, rawAmount);
  const strategySymbol = strategyToSymbol(strategy);

  // ── 1. Set user strategy ──────────────────────────────────────────────────
  const strategyOp = contract.call(
    'set_user_strategy',
    new Address(publicKey).toScVal(),
    nativeToScVal(strategySymbol, { type: 'symbol' }),
  );

  const strategyXdr = await buildAndSignTx(publicKey, strategyOp);
  const strategyHash = await submitAndConfirm(strategyXdr);

  // ── 2. Deposit into vault ─────────────────────────────────────────────────
  await checkDepositLimits(publicKey, rawAmount);
  const depositOp = contract.call(
    'deposit',
    new Address(publicKey).toScVal(),
    nativeToScVal(rawAmount, { type: 'i128' }),
  );

  const depositXdr = await buildAndSignTx(publicKey, depositOp);
  const depositHash = await submitAndConfirm(depositXdr);

  return { strategyHash, depositHash };
}

// ─── Human-readable error messages ───────────────────────────────────────────

/**
 * Translate raw contract / SDK error messages into user-friendly strings.
 */
export function humanizeError(error: unknown): string {
  if (error instanceof DepositLimitError) return error.message;
  const presentation = getVaultErrorPresentation(error);
  return `${presentation.message} ${presentation.action}`;
}
