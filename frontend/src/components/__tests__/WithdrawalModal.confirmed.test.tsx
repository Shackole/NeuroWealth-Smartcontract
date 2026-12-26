import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WithdrawalModal } from '../WithdrawalModal';
import { executeWithdrawal, previewWithdrawShares } from '@/lib/vaultHelpers';

vi.mock('@/lib/vaultHelpers', () => ({
  executeWithdrawal: vi.fn(),
  previewWithdrawShares: vi.fn(),
}));

describe('confirmed withdrawal regression', () => {
  beforeEach(() => vi.clearAllMocks());

  it('preserves all stroops above the safe integer range and rejects excess precision', async () => {
    vi.mocked(previewWithdrawShares).mockResolvedValue(1n);
    const userPublicKey = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';
    render(
      <WithdrawalModal isOpen onClose={vi.fn()} userPublicKey={userPublicKey} balance="900719925.4740993" />,
    );
    const input = screen.getByLabelText(/withdrawal amount in usdc/i);
    const preview = screen.getByRole('button', { name: /preview withdrawal/i });
    for (const value of ['0', '1e2', '0.00000001', '900719925.4740994']) {
      fireEvent.change(input, { target: { value } });
      expect(preview).toBeDisabled();
    }
    fireEvent.click(screen.getByRole('button', { name: /withdraw all funds/i }));
    fireEvent.click(preview);
    expect(await screen.findByText('0.0000001 NV-SHARES')).toBeInTheDocument();
    expect(previewWithdrawShares).toHaveBeenCalledWith(userPublicKey, 9_007_199_254_740_993n);
  });

  it('updates the dashboard only after the real withdrawal flow confirms a ledger hash', async () => {
    vi.mocked(previewWithdrawShares).mockResolvedValue(97_500_000n);
    vi.mocked(executeWithdrawal).mockResolvedValue({
      txHash: 'a'.repeat(64),
      newBalance: '12.5',
    });
    const onSuccess = vi.fn();
    render(
      <WithdrawalModal
        isOpen
        onClose={vi.fn()}
        userPublicKey="GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
        balance="20"
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/withdrawal amount in usdc/i), { target: { value: '7.5' } });
    fireEvent.click(screen.getByRole('button', { name: /preview withdrawal/i }));
    await screen.findByText(/confirm withdrawal/i);
    fireEvent.click(screen.getByRole('button', { name: /sign & withdraw/i }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith('12.5'));
    expect(executeWithdrawal).toHaveBeenCalledWith(
      'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
      75_000_000n,
      false,
    );
    expect(await screen.findByText(/confirmed on stellar network/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view on stellar expert/i })).toHaveAttribute(
      'href',
      `https://stellar.expert/explorer/testnet/tx/${'a'.repeat(64)}`,
    );
  });

  it('keeps the displayed balance unchanged when Soroban rejects the submission', async () => {
    vi.mocked(previewWithdrawShares).mockResolvedValue(45_000_000n);
    vi.mocked(executeWithdrawal).mockRejectedValue(new Error('Soroban transaction failed'));
    const onSuccess = vi.fn();
    render(
      <WithdrawalModal
        isOpen
        onClose={vi.fn()}
        userPublicKey="GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF"
        balance="20"
        onSuccess={onSuccess}
      />,
    );

    fireEvent.change(screen.getByLabelText(/withdrawal amount in usdc/i), { target: { value: '5' } });
    fireEvent.click(screen.getByRole('button', { name: /preview withdrawal/i }));
    await screen.findByText(/confirm withdrawal/i);
    fireEvent.click(screen.getByRole('button', { name: /sign & withdraw/i }));

    expect(await screen.findByText(/soroban transaction failed/i)).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(screen.queryByText(/confirmed on stellar network/i)).not.toBeInTheDocument();
  });
});
