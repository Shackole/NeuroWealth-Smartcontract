# Vault capacity at the deposit limit

Annotated mobile layouts for [VaultCapIndicator](../frontend/src/components/VaultCapIndicator.tsx).
The first line answers how much room is left. The meter gives scale.
The final sentence explains whether a deposit fits.

All three examples use a 10,000 USDC vault cap, 25 USDC of personal
room and the [deposit form's 1 USDC minimum](../frontend/src/lib/depositSchema.ts).
Keep the personal meter visible below the vault meter in each state.

## A · Exactly enough for one minimum deposit

```text
Vault TVL                    <100% used
1 USDC remaining
██████████████████████████████████████▏
9,999 of 10,000 USDC

Your deposit cap               75% used
25 USDC remaining
█████████████████████████████░░░░░░░░░░
75 of 100 USDC

You can deposit exactly 1 USDC.
[ Deposit 1 USDC ]
```

## B · Below minimum

```text
Vault TVL                    <100% used
0.004 USDC remaining
██████████████████████████████████████▏
9,999.996 of 10,000 USDC

Your deposit cap               75% used
25 USDC remaining
█████████████████████████████░░░░░░░░░░
75 of 100 USDC

Below minimum
The vault has less than the 1 USDC
minimum. You cannot deposit right now.
[ Deposit unavailable ]
```

## C · Exact exhaustion

```text
Vault TVL                     100% used
0 USDC remaining
███████████████████████████████████████
10,000 of 10,000 USDC

Your deposit cap               75% used
25 USDC remaining
█████████████████████████████░░░░░░░░░░
75 of 100 USDC

Vault full
No space remains for deposits.
[ Deposit unavailable ]
```

## Display and interaction notes

1. Compute each active limit's room in integer base units, clamped at
   zero. Use the smaller remaining amount to decide eligibility. If the
   personal limit binds, name it explicitly, for example “Your deposit cap
   is reached.” Keep the vault's own remaining amount visible.
2. Show up to seven USDC decimals, trimming trailing zeros. In B the
   utilization is 99.99996%. Whenever one-decimal rounding would show
   100% with positive room, display “<100% used”. Reserve “Vault full”
   for zero vault room. Show the applicable minimum from validation,
   independent of the component's four cap and usage inputs.
3. Keep each meter out of the tab order. Give the progress bars stable
   accessible names “Vault TVL” and “Your deposit cap”, range 0–100 and
   unrounded numeric values. For B use `aria-valuetext="Less than 100% used,
   0.004 USDC remaining"`. For C use “100% used, 0 USDC remaining”.
   Put the reason outside the meter and associate it with the button
   using `aria-describedby`. Announce state changes once via a polite status.
4. Tab and Shift+Tab reach and leave the button. Enter or Space activates
   A. In B and C keep the button focusable with `aria-disabled="true"`
   and block pointer, keyboard and form submission. Preserve focus if room
   changes while entering an amount. Recheck capacity before submission.

## Short usability check to run

Show B and C in grayscale in random order. Ask how much room remains,
whether a deposit fits and why. Pass if the reader identifies 0.004 versus
zero and explains the minimum without relying on bar width. Then navigate
by keyboard with a screen reader. Confirm both reasons are announced,
neither blocked action submits, and A permits exactly 1 USDC.
