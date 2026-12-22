import { Networks, rpc } from '@stellar/stellar-sdk';
import { getNetwork } from '@stellar/freighter-api';
import { requireVaultNetwork } from '../vaultNetwork';
import { withdrawFromVault } from '../contract';

jest.mock('@stellar/freighter-api', () => ({ getNetwork: jest.fn() }));

describe('testnet vault network boundary', () => {
  const wallet = getNetwork as jest.Mock;
  beforeEach(() => {
    wallet.mockReset().mockResolvedValue({ networkPassphrase: Networks.TESTNET });
    jest.spyOn(rpc.Server.prototype, 'getNetwork').mockResolvedValue({
      passphrase: Networks.TESTNET, protocolVersion: '23', friendbotUrl: '',
    });
    jest.spyOn(rpc.Server.prototype, 'getContractData').mockResolvedValue({} as rpc.Api.LedgerEntryResult);
  });
  afterEach(() => { jest.restoreAllMocks(); });

  it('blocks a mismatched wallet before the backend request', async () => {
    const post = jest.spyOn(global, 'fetch').mockRejectedValue(new Error('unexpected POST'));
    wallet.mockResolvedValue({ networkPassphrase: Networks.PUBLIC });
    await expect(withdrawFromVault('GTEST', 1)).rejects.toThrow('testnet');
    expect(post).not.toHaveBeenCalled();
  });

  it('checks the deployment again after a network switch', async () => {
    wallet.mockResolvedValueOnce({ networkPassphrase: Networks.PUBLIC });
    await expect(requireVaultNetwork()).rejects.toThrow('testnet');
    await expect(requireVaultNetwork()).resolves.toBeUndefined();
    expect(rpc.Server.prototype.getContractData).toHaveBeenCalledTimes(1);
  });

  it('blocks an unresolved vault and a wallet change during verification', async () => {
    jest.mocked(rpc.Server.prototype.getContractData).mockRejectedValueOnce(new Error('missing'));
    await expect(requireVaultNetwork()).rejects.toThrow('deployment');
    wallet.mockResolvedValueOnce({ networkPassphrase: Networks.TESTNET })
      .mockResolvedValueOnce({ networkPassphrase: Networks.PUBLIC });
    await expect(requireVaultNetwork()).rejects.toThrow('changed');
  });
});
