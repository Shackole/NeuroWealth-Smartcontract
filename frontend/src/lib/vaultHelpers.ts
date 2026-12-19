/**
 * vault-helpers.ts
 *
 * Helper functions for interacting with the NeuroWealth vault contract
 * from the frontend using @stellar/stellar-sdk v13.
 *
 * Key constants from the contract:
 *   DECIMAL_PLACES = 7  →  1 USDC = 10_000_000 stroops
 */

import {
  rpc as SorobanRpc,
  TransactionBuilder,
  Networks,
  Contract,
  Address,
  nativeToScVal,
  scValToNative,
} from '@stellar/stellar-sdk';

import { beginOperation, updateOperation, useVaultProgress, vaultPassphrase, vaultNetwork } from './vaultProgress';
import { useWalletStore } from './walletStore';
import { getExplorerUrl } from './explorer';
import { signWithFreighter } from '@/lib/freighter';
import type { Strategy } from '@/lib/depositSchema';
import { getVaultErrorPresentation } from '@/lib/vaultErrors';

export const DECIMAL_PLACES = 7;
export const STROOP = 10 ** DECIMAL_PLACES; // 1 USDC in raw units

const RPC_URL =
  process.env.NEXT_PUBLIC_SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org';
const NETWORK_PASSPHRASE = vaultPassphrase;
const VAULT_CONTRACT_ID =
  process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID ||
  'CDLZFC3SYJYD7M6LJEFAPCHRLHAFKP6WYTHRF3EGO5CYD3EP4GZGM37T';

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

function getServer() {
  return new SorobanRpc.Server(RPC_URL, {
    allowHttp: RPC_URL.startsWith('http://'),
  });
}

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
  const usdcTokenId = process.env.NEXT_PUBLIC_USDC_TOKEN_CONTRACT_ID;

  if (!usdcTokenId) {
    try {
      return await getVaultBalance(publicKey);
    } catch {
      return 0;
    }
  }

  try {
    const server = getServer();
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
    if (SorobanRpc.Api.isSimulationError(sim)) return 0;
    const result = (sim as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
    if (!result) return 0;
    const raw = scValToNative(result.retval) as bigint;
    return fromRawUnits(raw);
  } catch {
    return 0;
  }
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
export async function previewWithdrawShares(publicKey: string, amountUsdc: number): Promise<number> {
  const server = getServer();
  const account = await server.getAccount(publicKey);
  const tx = new TransactionBuilder(account, {
    fee: '100',
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(getContract().call(
      'preview_withdraw',
      nativeToScVal(toRawUnits(amountUsdc), { type: 'i128' }),
    ))
    .setTimeout(30)
    .build();
  const simulation = await server.simulateTransaction(tx);
  if (SorobanRpc.Api.isSimulationError(simulation)) {
    throw new Error((simulation as SorobanRpc.Api.SimulateTransactionErrorResponse).error ?? 'Withdrawal preview failed');
  }
  const result = (simulation as SorobanRpc.Api.SimulateTransactionSuccessResponse).result;
  if (!result) throw new Error('Withdrawal preview returned no result');
  return fromRawUnits(scValToNative(result.retval) as bigint);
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
  assertSigner(publicKey);
  updateOperation(publicKey, { stage: 'signing' });
  const signedXdr = await signWithFreighter(xdr, NETWORK_PASSPHRASE, publicKey);
  if (!signedXdr) {
    throw new Error('Transaction was rejected or Freighter signing failed');
  }

  return signedXdr;
}

function assertSigner(wallet: string) {
  const state = useWalletStore.getState();
  if (!wallet || (state.publicKey && state.publicKey !== wallet) || state.networkMismatch ||
      vaultNetwork === 'unknown' || state.network !== vaultNetwork ||
      (NETWORK_PASSPHRASE === Networks.PUBLIC && !process.env.NEXT_PUBLIC_SOROBAN_RPC_URL)) {
    throw new Error('Check the connected signer and vault network before signing.');
  }
}

export async function checkSubmission(wallet: string, hash: string) {
  const update = (change: Parameters<typeof updateOperation>[1]) => {
    const current = useVaultProgress.getState().entries.find(item => item.wallet === wallet);
    if (current?.hash === hash && current.stage === 'submitted') updateOperation(wallet, change);
  };
  try {
    const result = await getServer().getTransaction(hash);
    if (result.status === SorobanRpc.Api.GetTransactionStatus.SUCCESS && result.ledger > 0) {
      update({ stage: 'confirmed', ledger: result.ledger, delayed: false });
      return 'confirmed';
    }
    if (result.status === SorobanRpc.Api.GetTransactionStatus.FAILED) {
      update({ stage: 'failed', delayed: false });
      return 'failed';
    }
  } catch {
    // A status transport failure cannot establish a ledger failure.
  }
  return 'pending';
}

async function runOperation(
  wallet: string,
  label: string,
  operation: ReturnType<Contract['call']>,
  amount?: number,
) {
  assertSigner(wallet);
  const update = beginOperation(wallet, label, amount);
  let hash: string | undefined;
  try {
    const xdr = await buildAndSignTx(wallet, operation);
    assertSigner(wallet);
    const { Transaction } = await import('@stellar/stellar-sdk');
    const tx = new Transaction(xdr, NETWORK_PASSPHRASE);
    if (tx.source !== wallet) throw new Error('Unexpected signing account.');
    hash = tx.hash().toString('hex');
    const response = await getServer().sendTransaction(tx);
    if (response.status === 'ERROR' || response.status === 'TRY_AGAIN_LATER') {
      hash = undefined;
      throw new Error('RPC declined the transaction.');
    }
    update({ stage: 'submitted', hash });
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const status = await checkSubmission(wallet, hash);
      if (status === 'confirmed') return hash;
      if (status === 'failed') {
        hash = undefined;
        throw new Error('Vault execution failed on the ledger.');
      }
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
    throw new Error('Confirmation delayed. Check transaction status before retrying.');
  } catch (error) {
    update(hash ? { stage: 'submitted', hash, delayed: true } : { stage: 'failed' });
    throw error;
  }
}

/** A dashboard deposit keeps the existing strategy. */
export function executeVaultAction(wallet: string, type: 'deposit' | 'withdraw', amount: number) {
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a positive USDC amount.');
  const operation = getContract().call(type, new Address(wallet).toScVal(),
    nativeToScVal(toRawUnits(amount), { type: 'i128' }));
  return runOperation(wallet, type, operation, amount);
}

/** Submit a real partial or full withdrawal and wait for ledger confirmation. */
export async function executeWithdrawal(
  publicKey: string,
  amountUsdc: number,
  withdrawAll: boolean,
): Promise<{ txHash: string; newBalance: number }> {
  if (!publicKey) throw new Error('Connect the wallet that owns this vault position.');
  if (!withdrawAll && (!Number.isFinite(amountUsdc) || amountUsdc <= 0)) {
    throw new Error('Enter a withdrawal amount greater than zero.');
  }
  const contract = getContract();
  const operation = withdrawAll
    ? contract.call('withdraw_all', new Address(publicKey).toScVal())
    : contract.call(
      'withdraw',
      new Address(publicKey).toScVal(),
      nativeToScVal(toRawUnits(amountUsdc), { type: 'i128' }),
    );
  const txHash = await runOperation(publicKey, withdrawAll ? 'Withdraw all' : 'Withdraw',
    operation, withdrawAll ? undefined : amountUsdc);
  return { txHash, newBalance: await getVaultBalance(publicKey) };
}

// ─── Deposit flow ─────────────────────────────────────────────────────────────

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
  amountUsdc: number,
  strategy: Strategy,
): Promise<DepositResult> {
  const contract = getContract();
  const rawAmount = toRawUnits(amountUsdc);
  const strategySymbol = strategyToSymbol(strategy);

  // ── 1. Set user strategy ──────────────────────────────────────────────────
  const strategyOp = contract.call(
    'set_user_strategy',
    new Address(publicKey).toScVal(),
    nativeToScVal(strategySymbol, { type: 'symbol' }),
  );

  const strategyHash = await runOperation(publicKey, 'Set strategy', strategyOp);

  // ── 2. Deposit into vault ─────────────────────────────────────────────────
  const depositOp = contract.call(
    'deposit',
    new Address(publicKey).toScVal(),
    nativeToScVal(rawAmount, { type: 'i128' }),
  );

  const depositHash = await runOperation(publicKey, 'Deposit', depositOp, amountUsdc);

  return { strategyHash, depositHash };
}

// ─── Human-readable error messages ───────────────────────────────────────────

/**
 * Translate raw contract / SDK error messages into user-friendly strings.
 */
export function humanizeError(error: unknown): string {
  const presentation = getVaultErrorPresentation(error);
  return `${presentation.message} ${presentation.action}`;
}
