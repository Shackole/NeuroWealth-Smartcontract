import { getVaultErrorPresentation, translateVaultError } from './vaultErrors';

describe('vault error presentation', () => {
  it('prioritizes vault failures within RPC diagnostics', () => {
    expect(translateVaultError('RPC Error(Contract, #35)')).toMatch(/wait until the vault reopens/i);
  });

  it('keeps wallet rejection separate from stale SDK previews', () => {
    expect(getVaultErrorPresentation({ code: 4001 })).toMatchObject({ kind: 'wallet', retryable: false });
    expect(getVaultErrorPresentation('stale simulation')).toMatchObject({ kind: 'sdk', retryable: true });
  });

  it('retains only a safe reference for unknown failures', () => {
    const error = { message: 'privateKey=demo', xdr: 'signed-demo', requestId: 'req-398' };
    expect(translateVaultError(error)).toContain('req-398');
    expect(JSON.stringify(getVaultErrorPresentation(error))).not.toContain('demo');
    expect(translateVaultError({ requestId: 'signed-demo' })).not.toContain('signed-demo');
    expect(translateVaultError(null)).toMatch(/Reference: .+/);
  });
});
