# Portfolio · Independent recovery

In [PortfolioDashboard](../../frontend/src/components/PortfolioDashboard.tsx), derive the summary from each region's request state. Replace the global offline banner and “Retry update” for partial failures. Keep the balance first, then history and yield side by side or stacked in that order on narrow screens.

```text
Portfolio                                      Stellar Mainnet
Balances are current. History and yield are unavailable.

Balance · Updated 14:03 UTC
1,248.30 USDC                     [Deposit] [Withdraw]

Transaction history                    Yield
Unavailable                            Last known APY · 4.2%
We couldn't load your activity.        Yesterday 16:30 UTC · Out of date
[Retry transaction history]            [Retry yield]
```

The example has cached yield only. Use an absolute date and time for older snapshots. Keep stale labels adjacent to values. Suppress stale trend comparisons and any totals requiring missing inputs. Without a snapshot show **Yield unavailable**. Reserve “No transactions” and zero values for successful reads.

## Recovery sequence

| Event | Local change | What remains usable |
| --- | --- | --- |
| Retry transaction history | Request only history with existing filters. Show “Loading transaction history…” | Balance actions and Retry yield |
| History returns | Restore rows and filters. Summary reads “Yield is unavailable. Balance and history are current.” | Existing balance and yield state |
| Retry yield fails | Keep timestamp and snapshot. Show “Yield still unavailable” and re-enable Retry yield | History controls and balance actions |
| Yield returns | Replace snapshot and timestamp. Remove partial warning when every region is current | Preserve scroll, filters and open forms |

Allow simultaneous retries. Ignore duplicate activation while each request is pending. Discard late results after account, vault or network changes and clear unrelated snapshots. If balance alone fails, show **Retry balance** and withhold actions that require a fresh balance. Keep history and yield available. Apply normal transaction eligibility checks independently.

## Keyboard and labels

Name each section with its visible heading. Use text for status alongside decorative icons. Tab and Shift+Tab follow the layout, skipping static content. Native buttons use the exact labels shown, a visible focus outline and Enter or Space activation. Mark only the pending region aria-busy. Keep its button focused and aria-disabled while guarding activation.

Use one polite status region outside busy sections for messages such as “History restored. Yield still unavailable.” Keep focus on retry after failure. On success, if the disappearing button still has focus, focus its section heading with tabindex="-1". Never pull focus back from another control.

## Usability check · proposed

Show the initial state. Ask which figures are current, then ask for history only and have the participant open Withdraw while it loads. Pass if they identify both affected sections, treat APY as old, retry only history and retain focus in Withdraw when rows return.
