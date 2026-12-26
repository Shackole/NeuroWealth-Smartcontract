# Withdrawal review · Will anything remain?

Place the comparison after the amount field in [WithdrawForm](../../frontend/src/components/WithdrawForm.tsx), before any wallet request. This example uses one USDC per share and a two-decimal summary.

```text
Position ≈ 12.34 USDC
Custom amount (USDC)  [12.34       ]

(●) Custom amount             ( ) Withdraw all shares
    Receive ≈ 12.34 USDC          Receive ≈ 12.34 USDC
    Less than 0.01 USDC left      Expected shares left · 0
    Position stays open           Aims to close your position

▸ Show exact withdrawal amounts
[Review custom withdrawal]
```

Keep the remainder sentence visible even when details are closed. “Your balance includes fractions of a cent. Typing the displayed balance can leave shares behind.” Stack options on mobile with each outcome directly under its radio.

## Expanded disclosure · same quote

| Estimate | Custom amount | Withdraw all shares |
| --- | ---: | ---: |
| Starting shares | 12.3400007 | 12.3400007 |
| Shares redeemed | 12.3400000 | 12.3400007 |
| USDC received | 12.3400000 | 12.3400007 |
| Shares left | 0.0000007 | 0.0000000 |
| USDC left | 0.0000007 (7 smallest units) | 0.0000000 |

Use integer units from the quote before formatting. Determine closure from remaining shares. If shares remain even when their estimated value rounds to zero, show “Shares remain” and the exact share count. Without a quote show “Remainder unavailable” and **Refresh preview**. Withhold review until refreshed.

Selecting all preserves the custom draft and changes the button to **Review full withdrawal**. Review shows the selected method and exact figures. Only explicit confirmation invokes withdrawAllFromVault for all shares or withdrawFromVault for the custom amount. Refresh changed quotes for review and verify the resulting share balance before reporting closure.

## Keyboard and labels

Tab from the labeled input into a native radio group named **Withdrawal method**. Arrow keys change method. Associate each outcome with its radio via aria-describedby. Tab to the native details summary, then review. Enter or Space toggles details without moving focus. Use row and column headers in the table. Announce revised outcomes politely after edits settle. Keep a visible focus ring. Selection never signs.

## Usability check · proposed

Show the collapsed example. Ask someone to find what remains after entering 12.34 and then prepare to leave the vault using only the keyboard. Pass if they discover seven units, select all shares and identify full withdrawal at review before signing.
