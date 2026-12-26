# First deposit · Can this wallet deposit USDC?

Place this check inside [DepositForm](../../frontend/src/components/DepositForm.tsx) between amount entry and review. Keep the wallet, network, configured USDC issuer and amount visible above every frame. Show the full issuer on demand.

## 1 · Check the connected wallet

```text
Deposit amount (USDC)   [ 25.00                 ]
Stellar · Mainnet       [Show USDC issuer]
Checking whether this wallet accepts USDC…
```

Read the account for the selected network and exact asset issuer. Check acceptance first, then compare spendable USDC with the amount. A failed lookup shows “We couldn't check this wallet” and Recheck eligibility. Never infer a missing trustline from a timeout.

## 2 · Show one next step

| Wallet result | Inline panel | Primary action |
| --- | --- | --- |
| No matching trustline | **Allow this wallet to hold USDC.** A trustline lets your wallet receive USDC from this issuer. Adding it buys no tokens and makes no deposit. | **View wallet instructions** |
| Trustline present, 8 USDC available | **You need 17 more USDC.** Your wallet accepts USDC. Receive more or lower the amount to 8 USDC or less. | **Edit deposit amount** |
| Trustline present, 25 USDC available | **Ready to review.** You have enough USDC for this deposit. | **Review 25 USDC deposit** |

Expand instructions in place. “In your wallet, choose Add asset, match USDC and the issuer shown above, then review the trustline request in your wallet. Return here and select Recheck eligibility.” Edit returns focus to the amount with its value selected.

## 3 · Return without restarting

Keep **Recheck eligibility** below the panel on every path. Restore the draft for the same account and network on return. Recheck both conditions without opening the wallet or submitting a transaction. A newly added trustline with zero balance leads to the funding panel. Clear prior results on wallet or network change and ignore late replies. Enable review only for a valid amount and successful current check.

## Keyboard and reading order

Stack in the same order on narrow screens. Tab and Shift+Tab follow amount, issuer, panel action, recheck. Use visible button text as the accessible name. Enter or Space activates buttons. Both disclosures expose expanded state and the controlled panel. Associate the amount with its label and shortfall via aria-describedby. Keep focus on Recheck and announce the updated panel heading once in a polite status region. Show a visible focus ring.

## Usability check · proposed

Give a newcomer a 25 USDC draft and no trustline. Ask what adding the asset will do. Then show 8 USDC after recheck. Pass if they explain that no purchase occurred, identify the 17 USDC gap and reach review by editing or funding and rechecking without repeating setup.
