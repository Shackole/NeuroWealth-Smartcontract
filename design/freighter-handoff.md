# Finding the Freighter prompt

In `frontend/src/components/TransactionProgress.tsx`, keep the action summary above the step list. Example after the user chooses to sign once in ActionModal.

```text
Deposit 25 USDC                         Stellar Testnet
✓ Review       ② Wallet approval       ③ Submit       ④ Confirm

Waiting for approval in Freighter
Review the deposit in the separate wallet window.
Nothing has been submitted to Stellar.

▸ Can't find the Freighter window?
```

## When help appears

Show the collapsed disclosure immediately on entering `signature_request`. After 10 seconds with the same request pending, expand it once if the user has never toggled it. The delay gives time for the normal handoff. Background tabs may defer the reveal until return. Never move focus automatically.

```text
▾ Can't find the Freighter window?
  1. Check behind this browser. Use Alt+Tab on Windows
     or Command+backtick for browser windows on Mac.
  2. Still missing? Open Freighter from Extensions and
     look for the pending request.
  3. Check the amount and network. Approve or decline
     there, then return here. Keep this tab open.
  Can't see a request? Wait here for the wallet response.
  Don't start another deposit.
```

Opening help, returning to the tab and reopening progress only read the existing request state. Keep signing disabled across these paths. Elapsed time or a focus change cannot establish rejection. Clear the timer on resolution or unmount and ignore stale callbacks.

| Signal | Current step and copy |
| --- | --- |
| Wallet declines | Approval declined. Nothing submitted. **Back to review** restores the draft. Only a fresh explicit consent can request another signature. |
| Signed result | Approval received. Preparing submission. Remove help. |
| Send starts | **Submitting to Stellar** · No wallet action needed. |
| Submission acknowledged | **Awaiting ledger confirmation** · Show the explorer link when a hash is available. Reserve `delayed` for this stage. |

## Keyboard and speech

Use native details/summary named “Can't find the Freighter window?” with Enter or Space to toggle. Tab continues to the next control. Escape in the app never declines a wallet request. If help disappears while focused, focus the new step heading with tabindex −1. Give the current list item aria-current="step". In stepStatusLabel's equivalent, announce “Step 2 of 4, waiting for Freighter approval, nothing submitted” and “Step 3 of 4, submitting to Stellar” once via a polite status region. Announce help availability once, without a countdown.

## Usability check

Hide a mock approval window behind the browser for 12 seconds. Ask “Has Stellar received the deposit? How would you continue?” Observe whether the participant finds the original prompt by keyboard, approves once and recognizes submission. Repeat with decline. Pass if both paths use one request each and decline returns to an unsigned review.
