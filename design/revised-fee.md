# Review a revised network fee

In `frontend/src/components/ActionModal.tsx`, interrupt the path from review to signing if a fresh simulation changes the fee. Replace the modal contents before calling Freighter. Both examples assume the depositor pays the fee separately in XLM.

## A · Increase

```text
Review a higher fee                     Stellar Testnet
Deposit                                  25.00 USDC

Previous network fee                    0.0020 XLM
Revised network fee                     0.0035 XLM
Change                                  0.0015 XLM more

Estimated wallet decrease
25.00 USDC deposited + 0.0035 XLM in fees
The deposit amount stays the same.

[Cancel deposit]              [Use 0.0035 XLM estimate]
```

## B · Decrease

```text
Review a lower fee                      Stellar Testnet
Deposit                                  25.00 USDC

Previous network fee                    0.0020 XLM
Revised network fee                     0.0012 XLM
Change                                  0.0008 XLM less

Estimated wallet decrease
25.00 USDC deposited + 0.0012 XLM in fees
The deposit amount stays the same.

[Cancel deposit]              [Use 0.0012 XLM estimate]
```

Keep amounts aligned and units visible, stacking rows on small screens. Compare exact values in stroops and show enough decimal places to expose the difference. Never add unlike assets into one numeric total.

## Decision and return

- **Use estimate** returns to the full review with the chosen fee, network, deposit and wallet impact. Only a separate **Continue to Freighter** action requests approval.
- If another estimate arrives, compare it with the last accepted estimate, reset consent and require a fresh choice. For a failed simulation show “Fee unavailable” with Retry and Cancel deposit. Block signing.
- **Cancel deposit** or Escape returns to the editable amount with “Review closed. Nothing was signed or submitted.” No transaction entry or failure banner.

## Keyboard and speech

Keep one modal dialog labelled by the new heading. Focus the heading with tabindex −1 on change so Enter cannot accept a new quote accidentally. Tab and Shift+Tab cycle between Cancel deposit and Use estimate. Enter or Space activates the focused button. Use a definition list for the three amounts. Announce the change once via a polite status, for example “Fee increased by 0.0015 XLM to 0.0035 XLM. Deposit unchanged.” Use visible button text as accessible names. Focus the review heading on acceptance or the amount input on cancellation.

## Usability check

Show A and ask what leaves the wallet and how to stop. Then show B and ask the participant to accept the estimate without opening Freighter. Pass if they explain both differences, identify the unchanged deposit and reach the intended screen by keyboard with zero signature requests.
