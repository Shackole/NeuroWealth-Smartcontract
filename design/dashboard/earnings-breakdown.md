# EarningsCard · Where did my balance change?

Place this expanded view directly below the existing Today, Week and Month
buttons. Use the active period for every row. The examples use synthetic USDC
balances with no fees, price changes or transfers outside the listed flows.

## Week selected · Complete history

```text
Yield earnings            USDC
 Today    [Week ✓]    Month

Dec 1–7, 2026 · UTC
✓ Complete history

Opening balance       1,000.00
──────────────────────────────
Cash flows
  Deposits             +200.00
  Withdrawals          −350.00
Net cash flow          −150.00

Investment result
  Earnings              +12.50
──────────────────────────────
Closing balance         862.50

Balance fell by 137.50 USDC.
You earned 12.50 USDC.
▸ How balances reconcile
```

Use a definition list with right-aligned tabular numbers. Stack each amount
below its label when the pair cannot fit. Keep signs and labels visible without
color. Emphasize earnings in bold. Net cash flow is a subtotal, counted once.

Expand “How balances reconcile” to show the arithmetic in USDC.

**1,000.00 + 200.00 − 350.00 + 12.50 = 862.50**

Use verified cash flows and earnings. If the data source supplies only the
existing earnings total, request the missing records before showing a breakdown.
Never classify an unexplained balance difference as yield.

## Month selected · Gap in transaction history

```text
Yield earnings            USDC
 Today     Week    [Month ✓]

Dec 1–31, 2026 · UTC
⚠ Incomplete history
Dec 8–10 transactions missing.
Earnings cannot be verified.
[Retry history]

Opening balance       1,000.00
Deposits           Unavailable
Withdrawals        Unavailable
Net cash flow      Unavailable
Earnings           Unavailable
Closing balance       2,400.00
```

Only show independently verified snapshots. Replace missing snapshots with
“Unavailable” too. Clear the old result on period change. Put “Checking history”
or the warning before any amounts, including the existing headline. Suppress
balance comparisons and reconciliation until coverage is complete.

## Interaction and usability check

- Label the button group “Earnings period”. Keep the visible period names as
  accessible names and set aria-pressed on the active button. Use 44 px minimum
  targets and a visible focus ring.
- Tab and Shift+Tab move through buttons and the native disclosure or retry
  action. Enter and Space activate. Keep focus on the period after switching.
  Announce dates and coverage first in a polite atomic status region. Label
  the list “Balance breakdown in USDC”. After successful retry, move focus to
  the updated summary heading if the retry button disappears.
- Ask a participant to explain the weekly decline using only the keyboard.
  Expect net withdrawals of 150 and earnings of 12.50. Then select Month and
  ask how much was earned. Pass if they notice the gap before quoting a gain,
  answer “unknown” and can reach Retry history.
