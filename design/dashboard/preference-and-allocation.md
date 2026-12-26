# Strategy · What does my choice change?

Replace “Current Strategy” in [StrategyBadge](../../frontend/src/components/StrategyBadge.tsx) with two permanently labeled blocks. Keep the vault first in reading order, including when stacked on mobile.

```text
Vault allocation · All depositors                 As of 14:05 UTC
Blend lending 60%       DEX liquidity 30%       Idle USDC 10%
Your shares represent a stake in this shared pool.

Your saved preference · Conservative           [Edit preference]
You prefer lending. The shared vault also holds DEX liquidity.
Saving a preference does not move funds into a separate account.
```

The example uses 600 USDC in Blend, 300 USDC equivalent in DEX and 100 USDC idle. Keep the percentages as text beside each name. Place any verified vault APY under the vault heading. Remove preference-specific return claims.

## What each block can show

Follow the [vault storage model and invariant I-7](../../ARCHITECTURE.md). UserStrategy(Address) supplies only the connected account's saved choice. Calculate the example weights from a complete, same-ledger snapshot of live holdings in common units, including idle funds. Use their sum for this breakdown. Share pricing uses TotalAssets separately. BlendAllocationBps and DexAllocationBps describe targets and cannot establish actual holdings.

| Situation | Vault block | Personal block |
| --- | --- | --- |
| Missing, partial or stale holdings | **Current allocation unavailable** · [Retry vault allocation] | **Saved preference · Conservative** with shared pool explanation |
| Verified empty pool | **No assets in the vault yet** | Keep the saved choice |
| Preference read failed | Keep verified holdings and time | **Preference unavailable** · [Retry preference] |
| No saved choice confirmed | Keep verified holdings and time | **No preference saved** · [Choose preference] |

Hide comparison copy whenever either value is unknown. Never fill missing weights from a badge, targets or assumed zeros. During save, keep the previous saved label until confirmation. Update only the personal block on success.

## Keyboard and labels

Use sections named by their visible headings and a definition list for holdings. Tab follows visible actions with a clear focus outline. Enter or Space activates the named buttons. Edit opens an inline radio group **Your strategy preference** with arrow navigation, **Save preference** and **Cancel**. Escape cancels. Return focus to Edit after save or cancel. Announce “Conservative saved. Vault allocation unchanged by this selection.” politely. On successful retry focus the restored heading if the button disappears.

## Usability check · proposed

Ask a Conservative saver how much of the vault is in DEX and whether saving again removes that exposure. Then hide holdings. Pass if they answer 30%, explain the shared exposure and say the current split is unknown after the outage.
