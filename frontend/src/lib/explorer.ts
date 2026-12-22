import { stellarConfig } from '@/lib/stellarConfig';
import { Networks } from '@stellar/stellar-sdk';

/** Returns a Stellar Expert URL for a valid transaction hash on a supported network. */
export function getExplorerUrl(
  txHash: string | null | undefined,
  network: string = stellarConfig.network,
): string | undefined {
  if (txHash?.length !== 64 || !/^[0-9a-f]+$/i.test(txHash)) return undefined;

  const name = network.trim().toLowerCase();
  switch (name) {
    case 'mainnet':
    case 'stellar mainnet':
    case 'public':
    case Networks.PUBLIC.toLowerCase():
      return stellarConfig.network === 'mainnet' ? `${stellarConfig.explorer}/tx/${txHash}` : undefined;
    case 'testnet':
    case 'stellar testnet':
    case Networks.TESTNET.toLowerCase():
      return stellarConfig.network === 'testnet' ? `${stellarConfig.explorer}/tx/${txHash}` : undefined;
    default:
      return undefined;
  }
}
