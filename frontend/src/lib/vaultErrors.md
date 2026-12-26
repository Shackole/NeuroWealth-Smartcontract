# Wallet and RPC recovery copy matrix (Issue #495)

`getVaultErrorPresentation()` in `vaultErrors.ts` provides the primary message,
the next action, retry guidance and a failure category. DepositForm uses
the humanizeError alias of translateVaultError. WithdrawForm and WithdrawalModal
use translateVaultError directly. All three render only mapped copy.

| Failure | Primary message | Next action | Retry guidance |
|---|---|---|---|
| Wallet signing rejected | “Signing was not completed. Your wallet did not approve this transaction. No retry was submitted.” | Review amount and network, then start a new transaction only if still intended. | No automatic retry. The user must explicitly begin a new signing request. |
| Wrong network | “Your wallet is connected to a different Stellar network than this vault.” | Switch to the selected network, reconnect, and review the transaction again. | Do not retry against the old network. |
| Insufficient USDC/XLM | “Your available USDC or XLM does not cover this action and its network fee.” | Check both balances and correct the amount. | No retry until the amount/balance changes. |
| Expired simulation | “Network state changed after this transaction was simulated.” | Refresh balance and create a new preview before signing. | A new simulation/preview is safe; never resubmit the stale XDR. |
| Soroban RPC outage | “The app could not get a reliable response from the selected Stellar network.” | Refresh balance and preview. If a wallet signed or the request may have been submitted, check transaction status first. | Read/simulation retry only when nothing was signed or submitted. An uncertain submission is not safe to repeat. |
| Unknown contract/SDK failure | “The app could not safely complete this action.” | Check transaction status and contact support with the reference details. | No retry is offered until the result is known. |

Deposit bounds should name the actual current minimum or maximum and whether
the per-transaction, personal, or vault cap applies. A withdrawal amount error
must not be described as a deposit limit. A rejected signature is not a failed
on-chain transaction, while a network timeout after submission may have an
indeterminate result; keep these states separate.

Unknown failures retain a UUID or short req-prefixed request ID. A generated
local reference cannot be looked up in server logs. Never render exception
messages, signed envelopes or raw response bodies.

## Review with local mocks (#398)

Reject the deposit and withdrawal calls with each fixture below. Inspect the
alert and confirm no automatic retry or new signature prompt appears.

- `Error(Contract, #35)` should explain that the vault is paused.
- `User rejected` should instruct the user to review the amount and network.
- `RPC timeout` should instruct the user to check transaction status.
- `{ requestId: 'req-398', message: 'privateKey=demo', xdr: 'signed-demo' }`
  should show only generic guidance and req-398. Remove the ID and confirm
  a local reference appears.
