import { Networks, StrKey } from '@stellar/stellar-sdk';

function invalid(field: string): never {
  throw new Error(`Stellar configuration error — missing or invalid ${field}`);
}

function contractId(value: string | undefined, field: string) {
  if (!value || !StrKey.isValidContract(value)) invalid(field);
  return value;
}

// Next inlines these named public fields at build time. Never spread process.env.
function readConfig() {
  const network = process.env.NEXT_PUBLIC_STELLAR_NETWORK;
  if (network !== 'testnet' && network !== 'mainnet') invalid('NEXT_PUBLIC_STELLAR_NETWORK');
  const testnet = network === 'testnet';
  const passphrase = testnet ? Networks.TESTNET : Networks.PUBLIC;
  if (process.env.NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE !== passphrase) {
    invalid(`NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE for ${network}`);
  }

  const rpcUrl = process.env.NEXT_PUBLIC_SOROBAN_RPC_URL;
  const expectedRpc = testnet ? 'https://soroban-testnet.stellar.org' : 'https://mainnet.sorobanrpc.com';
  if (rpcUrl !== expectedRpc && rpcUrl !== expectedRpc + '/') {
    invalid(`NEXT_PUBLIC_SOROBAN_RPC_URL for ${network}`);
  }

  const explorer = 'https://stellar.expert/explorer/' + (testnet ? 'testnet' : 'public');
  const configuredExplorer = process.env.NEXT_PUBLIC_STELLAR_EXPLORER_URL;
  if (configuredExplorer !== undefined && configuredExplorer !== explorer) {
    invalid(`NEXT_PUBLIC_STELLAR_EXPLORER_URL for ${network}`);
  }

  // StrKeys carry no network tag. Never reuse legacy testnet IDs on mainnet.
  const vault = testnet ? process.env.NEXT_PUBLIC_VAULT_CONTRACT_ID
    : process.env.NEXT_PUBLIC_MAINNET_VAULT_CONTRACT_ID;
  const token = testnet ? process.env.NEXT_PUBLIC_USDC_TOKEN_CONTRACT_ID
    : process.env.NEXT_PUBLIC_MAINNET_USDC_TOKEN_CONTRACT_ID;
  const prefix = testnet ? 'NEXT_PUBLIC_' : 'NEXT_PUBLIC_MAINNET_';
  const vaultId = contractId(vault, prefix + 'VAULT_CONTRACT_ID');
  const tokenId = token === undefined ? undefined : contractId(token, prefix + 'USDC_TOKEN_CONTRACT_ID');
  if (tokenId === vaultId) invalid(prefix + 'USDC_TOKEN_CONTRACT_ID');
  return Object.freeze({
    network, passphrase, rpcUrl, explorer, vaultId, tokenId,
    label: testnet ? 'Stellar Testnet' : 'Stellar Mainnet',
  } as const);
}

export const stellarConfig = readConfig();
