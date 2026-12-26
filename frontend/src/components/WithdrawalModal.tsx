'use client';

import { formatUnitsToAmount, parseAmountToUnits } from '@/lib/amountCodec';
import { executeWithdrawal, previewWithdrawShares } from '@/lib/vaultHelpers';
import { useVaultActivity } from '@/lib/vaultActivity';
import { AssetAmountInput } from '@/components/AssetAmountInput';

import React, { useState, useCallback } from 'react';
import {
  X,
  ArrowUpRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Banknote,
} from 'lucide-react';
import { getExplorerUrl } from '@/lib/explorer';

interface WithdrawalModalProps {
  isOpen: boolean;
  onClose: () => void;
  userPublicKey: string | null;
  /** Exact USDC decimal string with at most seven fractional digits */
  balance: string;
  /** Whether the vault is currently paused */
  isPaused?: boolean;
  /** Called on success so the dashboard can refresh balance immediately */
  onSuccess?: (newBalance: string) => void;
}

function readUnits(value: string): bigint {
  try {
    return parseAmountToUnits(value);
  } catch {
    return 0n;
  }
}

type Step = 'previewing' | 'input' | 'preview' | 'processing' | 'success' | 'error';

export const WithdrawalModal: React.FC<WithdrawalModalProps> = (props) =>
  props.isOpen ? <WithdrawalForm key={props.userPublicKey} {...props} /> : null;

const WithdrawalForm: React.FC<WithdrawalModalProps> = ({
  onClose,
  userPublicKey,
  balance,
  isPaused = false,
  onSuccess,
}) => {
  const [step, setStep] = useState<Step>('input');
  const [amount, setAmount] = useState<string>('');
  const [isWithdrawAll, setIsWithdrawAll] = useState(false);
  const [previewShares, setPreviewShares] = useState(0n);
  const [txHash, setTxHash] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const beginActivity = useVaultActivity((state) => state.begin);
  const updateActivity = useVaultActivity((state) => state.update);

  const available = readUnits(balance);
  const units = readUnits(amount);
  const isValidAmount = units > 0n && units <= available && (!isWithdrawAll || units === available);
  const canProceed = Boolean(userPublicKey) && !isPaused && isValidAmount;

  const handleWithdrawAll = () => {
    setIsWithdrawAll(true);
    setAmount(formatUnitsToAmount(available));
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsWithdrawAll(false);
    setAmount(e.target.value);
  };

  const handlePreview = async () => {
    if (!canProceed || !userPublicKey) return;
    setStep('previewing');
    try {
      setPreviewShares(await previewWithdrawShares(userPublicKey, units));
      setStep('preview');
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Could not preview this withdrawal.');
      setStep('error');
    }
  };

  /** Step 2 → 3 → success/error: sign and submit */
  const handleConfirm = useCallback(async () => {
    if (!userPublicKey || !canProceed) return;

    setStep('processing');
    setErrorMsg('');
    const activityId = beginActivity({
      wallet: userPublicKey,
      operation: isWithdrawAll ? 'Withdraw all' : 'Withdraw',
      amount: Number(amount),
      network: process.env.NEXT_PUBLIC_STELLAR_NETWORK || 'testnet',
      message: 'Transaction submitted; waiting for ledger confirmation.',
    });

    try {
      const result = await executeWithdrawal(userPublicKey, units, isWithdrawAll);
      setTxHash(result.txHash);
      setStep('success');
      updateActivity(activityId, {
        stage: 'confirmed',
        hash: result.txHash,
        message: result.newBalance === null
          ? 'Confirmed on the ledger; the balance refresh is still unavailable.'
          : 'Confirmed on the Stellar ledger.',
      });
      if (result.newBalance !== null) {
        try {
          onSuccess?.(result.newBalance);
        } catch (error) {
          console.error('Could not refresh the confirmed balance', error);
        }
      }
    } catch (err: unknown) {
      const message = translateVaultError(err);
      setErrorMsg(message);
      setStep('error');
      updateActivity(activityId, { stage: 'failed', message });
    }
  }, [userPublicKey, isWithdrawAll, units, amount, canProceed, onSuccess, beginActivity, updateActivity]);

  const handleClose = () => {
    setStep('input');
    setAmount('');
    setIsWithdrawAll(false);
    setPreviewShares(0n);
    setTxHash('');
    setErrorMsg('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Withdrawal dialog"
    >
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 relative border border-slate-700 shadow-2xl animate-in fade-in zoom-in duration-200">
        {/* Close button — hidden during processing to prevent accidental close */}
        {step !== 'processing' && step !== 'previewing' && (
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            aria-label="Close withdrawal dialog"
          >
            <X size={20} />
          </button>
        )}

        {/* ── VAULT PAUSED BANNER ── */}
        {isPaused && step === 'input' && (
          <div className="mb-4 flex items-start gap-3 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 text-sm">
            <ShieldAlert size={18} className="text-amber-400 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-amber-300">Vault is temporarily paused</p>
              <p className="text-amber-200/70 text-xs mt-0.5">
                Withdrawals are disabled while the vault is paused. Please check back shortly or
                use the emergency withdrawal function if available.
              </p>
            </div>
          </div>
        )}

        {step === 'previewing' && <p role="status">Fetching the vault share estimate…</p>}

        {/* ── INPUT STEP ── */}
        {step === 'input' && (
          <>
            <div className="flex items-center gap-2 mb-6">
              <div className="h-10 w-10 bg-indigo-500/20 text-indigo-400 rounded-xl flex items-center justify-center">
                <ArrowUpRight size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Withdraw USDC</h3>
                <p className="text-xs text-slate-400">Burn shares &amp; receive USDC</p>
              </div>
            </div>

            <div className="mb-4">
              <div className="flex justify-between text-xs text-slate-400 mb-1.5 font-medium">
                <span>Amount (USDC)</span>
                <span>Available: {formatUnitsToAmount(available)} USDC</span>
              </div>
              <div className="relative">
                <AssetAmountInput
                  onPasteAmount={(value) => {
                    setIsWithdrawAll(false);
                    setAmount(value);
                  }}
                  decimalText
                  step="0.0000001"
                  min="0"
                  max={balance}
                  value={amount}
                  onChange={handleAmountChange}
                  placeholder="0.00"
                  disabled={isPaused}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl py-3 px-4 text-white font-mono text-lg focus:outline-none focus:border-indigo-500 focus-visible:ring-2 focus-visible:ring-focus-dark focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Withdrawal amount in USDC"
                />
                <button
                  type="button"
                  onClick={handleWithdrawAll}
                  disabled={isPaused || available <= 0n}
                  className="absolute right-3 top-3 text-xs font-semibold text-indigo-400 hover:text-indigo-300 bg-indigo-500/10 px-2 py-1 rounded transition-colors disabled:opacity-40"
                  aria-label="Withdraw all funds"
                >
                  Withdraw All
                </button>
              </div>
              {amount && !isValidAmount && (
                <p role="alert" className="mt-2 text-xs text-rose-400">
                  Enter a positive USDC amount within your balance using up to 7 decimal places.
                </p>
              )}
              {isWithdrawAll && (
                <p className="mt-1 text-xs text-indigo-400">
                  withdraw_all() will be called — burns all your shares at once.
                </p>
              )}
            </div>

            {/* Preview panel */}
            <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 text-xs space-y-2 mb-6 font-mono text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-400">You Receive:</span>
                <span className="text-emerald-400">
                  {isValidAmount ? formatUnitsToAmount(units) : '—'} USDC
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Network Fee:</span>
                <span className="text-slate-400">Review in Freighter</span>
              </div>
            </div>

            <button
              onClick={handlePreview}
              disabled={!canProceed}
              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Banknote size={18} />
              <span>Preview Withdrawal</span>
            </button>
          </>
        )}

        {/* ── PREVIEW / CONFIRM STEP ── */}
        {step === 'preview' && (
          <>
            <div className="flex items-center gap-2 mb-6">
              <div className="h-10 w-10 bg-amber-500/20 text-amber-400 rounded-xl flex items-center justify-center">
                <AlertTriangle size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">Confirm Withdrawal</h3>
                <p className="text-xs text-slate-400">Review before signing with Freighter</p>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-700 rounded-xl p-4 mb-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-400">Withdrawal Type:</span>
                <span className="text-white font-semibold">
                  {isWithdrawAll ? 'Full (withdraw_all)' : 'Partial (withdraw)'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">USDC to Receive:</span>
                <span className="text-emerald-400 font-semibold font-mono">
                  {formatUnitsToAmount(units)} USDC
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Estimated Shares to Burn:</span>
                <span className="text-indigo-400 font-semibold font-mono">
                  {formatUnitsToAmount(previewShares)} NV-SHARES
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Estimated Remaining Balance:</span>
                <span className="text-white font-mono">
                  {formatUnitsToAmount(available >= units ? available - units : 0n)} USDC
                </span>
              </div>
              <hr className="border-slate-700" />
              <div className="flex justify-between">
                <span className="text-slate-400">Contract Function:</span>
                <span className="text-slate-300 font-mono text-xs">
                  {isWithdrawAll
                    ? 'withdraw_all(user)'
                    : `withdraw(user, ${units})`}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep('input')}
                className="flex-1 py-3 rounded-xl border border-slate-600 text-slate-300 hover:bg-slate-800 font-semibold transition-colors"
              >
                Back
              </button>
              <button
                disabled={!canProceed}
                onClick={handleConfirm}
                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-600 hover:from-indigo-400 hover:to-violet-500 text-white font-bold transition-all shadow-lg"
              >
                Sign &amp; Withdraw
              </button>
            </div>
          </>
        )}

        {/* ── PROCESSING STEP ── */}
        {step === 'processing' && (
          <div className="text-center py-10">
            <div className="h-16 w-16 bg-indigo-500/20 rounded-full flex items-center justify-center mx-auto mb-4 border border-indigo-500/30 animate-pulse">
              <Loader2 size={32} className="text-indigo-400 animate-spin" />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Processing Withdrawal</h3>
            <p className="text-sm text-slate-400">
              Signing transaction and waiting for Stellar ledger confirmation…
            </p>

          </div>
        )}

        {/* ── SUCCESS STEP ── */}
        {step === 'success' && (
          <div className="text-center py-6">
            <div className="h-16 w-16 bg-emerald-500/20 text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-500/30">
              <CheckCircle2 size={36} />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Withdrawal Successful!</h3>
            <p className="text-sm text-slate-400 mb-1">
              <span className="text-emerald-400 font-semibold">{formatUnitsToAmount(units)} USDC</span>{' '}
              sent to your wallet
            </p>
            <p className="text-xs text-slate-500 mb-1 font-mono">
              {explorer ? (
                <a href={explorer} target="_blank" rel="noopener noreferrer">View on Stellar Expert</a>
              ) : <span className="break-all">{txHash}</span>}
            </p>
            <p className="text-xs text-emerald-400 bg-emerald-500/10 py-2 px-3 rounded-lg border border-emerald-500/20 mb-6">
              Confirmed on Stellar Network
            </p>
            <button
              onClick={handleClose}
              className="w-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-3 rounded-xl transition-all"
            >
              Done
            </button>
          </div>
        )}

        {/* ── ERROR STEP ── */}
        {step === 'error' && (
          <div className="text-center py-6">
            <div className="h-16 w-16 bg-red-500/20 text-red-400 rounded-full flex items-center justify-center mx-auto mb-4 border border-red-500/30">
              <AlertTriangle size={36} />
            </div>
            <h3 className="text-xl font-bold text-white mb-2">Withdrawal Failed</h3>
            <p className="text-sm text-red-300 mb-6 bg-red-500/10 px-3 py-2 rounded-xl border border-red-500/20">
              {errorMsg}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setStep('input')}
                className="flex-1 py-3 rounded-xl border border-slate-600 text-slate-300 hover:bg-slate-800 font-semibold transition-colors"
              >
                Try Again
              </button>
              <button
                onClick={handleClose}
                className="flex-1 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
