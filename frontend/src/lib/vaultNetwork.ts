import { getNetwork } from '@stellar/freighter-api';
import { Networks, rpc, xdr } from '@stellar/stellar-sdk';
import type { NetworkType } from './walletStore';

export const RPC_URL = process.env.NEXT_PUBLIC_SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org';
export const REQUIRED_NETWORK = process.env.NEXT_PUBLIC_STELLAR_NETWORK || 'testnet';
export const NETWORK_PASSPHRASE = process.env.NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE || Networks.TESTNET;
export const VAULT_CONTRACT_ID = process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID ||
  'CDLZFC3SYJYD7M6LJEFAPCHRLHAFKP6WYTHRF3EGO5CYD3EP4GZGM37T';

function identify(passphrase: string): NetworkType {
  if (passphrase === Networks.TESTNET) return 'testnet';
  if (passphrase === Networks.PUBLIC) return 'mainnet';
  return 'unknown';
}

export async function walletNetwork(): Promise<NetworkType> {
  const injected = typeof window !== 'undefined'
    ? (window as Window & { freighter?: { getNetwork?: typeof getNetwork; getNetworkDetails?: typeof getNetwork } }).freighter
    : undefined;
  const info = injected?.getNetworkDetails
    ? await injected.getNetworkDetails()
    : injected?.getNetwork ? await injected.getNetwork() : await getNetwork();
  return info.error ? 'unknown' : identify(info.networkPassphrase);
}

export function getServer() {
  return new rpc.Server(RPC_URL, { allowHttp: RPC_URL.startsWith('http://') });
}

// Never authorize a write from a cached UI flag or a wallet network nickname.
export async function requireVaultNetwork(passphrase = NETWORK_PASSPHRASE): Promise<void> {
  const required = identify(NETWORK_PASSPHRASE);
  if (required === 'unknown' || required !== REQUIRED_NETWORK || passphrase !== NETWORK_PASSPHRASE) {
    throw new Error(`Check the configured Stellar ${REQUIRED_NETWORK} passphrase.`);
  }
  const wallet = await walletNetwork().catch(() => 'unknown');
  if (wallet !== required) {
    throw new Error(`Switch Freighter to Stellar ${required} before continuing.`);
  }
  try {
    const server = getServer();
    const network = await server.getNetwork();
    if (network.passphrase !== passphrase) throw new Error('RPC network mismatch');
    // Contract addresses alone do not identify a network. Resolve the instance on this RPC.
    const instance = await server.getContractData(VAULT_CONTRACT_ID, xdr.ScVal.scvLedgerKeyContractInstance());
    if (!instance) throw new Error('Vault missing');
  } catch {
    throw new Error(`Cannot verify the RPC and vault deployment on Stellar ${required}.`);
  }
  if (await walletNetwork().catch(() => 'unknown') !== required) {
    throw new Error(`Wallet network changed. Switch Freighter to Stellar ${required}.`);
  }
}
