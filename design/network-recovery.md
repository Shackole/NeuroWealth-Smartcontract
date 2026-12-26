# Recover a connected wallet on the wrong network

Anchor the warning to the connected account in `frontend/src/components/WalletConnect.tsx`. Keep the account visible. Show a persistent “Network mismatch · Fix network” button on desktop and mobile. Gate signing while mismatched or unverified. Preserve the draft.

## 1 · Open Fix network

```text
Switch Freighter to Testnet                  [Close]

App requires        Stellar Testnet
Freighter uses      Stellar Mainnet     Mismatch

1. Open Freighter from your browser extensions.
2. Open its network selector and choose Testnet.
3. Return here and check the network.

You never need to enter a recovery phrase here.

[Check wallet network]                [Leave for now]
```

The app configuration determines the target in both heading and instructions. Stack each label above its value on narrow screens. Use text alongside the warning icon. The app never changes its own target to follow the wallet.

## 2 · Verify after returning

Check on explicit activation. Show “Checking Freighter…” while reading the connected account and network again. Suppress repeat activation. Compare the fresh network identifier to the configured Stellar network, independently of the display label. Discard stale reads after account or target changes.

```text
Still on Mainnet
App requires        Stellar Testnet
Freighter uses      Stellar Mainnet

Select Testnet in Freighter and check again.
[Check again]                         [Leave for now]
```

Keep the instructions above the retry controls. If the read fails, replace the wallet value with “Network not confirmed” and say “Unlock Freighter and check again.” Never infer success from returning to the tab or cached data.

## 3 · Return after a match

```text
Networks match
App requires        Stellar Testnet
Freighter uses      Stellar Testnet     Verified

[Return to deposit review]
```

Update the account badge. Return restores the draft for review and a fresh estimate. If the account changed, require review of the new account and balance. Recheck before signing. Never sign automatically. Outside an action, use “Return to dashboard”.

## Keyboard and speech

Use a labelled modal dialog. Focus its heading on open. Tab and Shift+Tab cycle through Close, Check wallet network and Leave for now. Enter or Space activates buttons. Escape, Close and Leave for now restore focus to Fix network with signing still blocked. Use a definition list for both networks. Announce the result and both values once in a polite atomic status region. Keep focus on retry after failure. On success focus the replacement return button within the dialog, then the review heading on return.

## Usability check

Start a Testnet deposit with a Mainnet mock wallet. Ask which network must change. Have the participant check once without switching, then switch and return by keyboard. Pass if they identify both networks, recover from the unchanged result and reach the original draft without entering secrets or signing.
