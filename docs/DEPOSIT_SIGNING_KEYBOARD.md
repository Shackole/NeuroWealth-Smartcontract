# Keyboard walkthrough for deposit signing

Use this manual script to review the handoff from the app to Freighter and back.
Start with the [accessibility contribution checklist](ACCESSIBILITY.md#contribution-checklist-for-deposit-and-withdrawal-changes-issue-464).

## Before you begin

- Use a desktop Chrome profile with Freighter installed, unlocked, and allowed
  on the local app origin. Use Stellar Testnet, a disposable funded account,
  and a matching Testnet vault that supports the strategy simulation. Record
  the OS, browser and Freighter versions, and whether you used NVDA on Windows
  or VoiceOver on macOS. Run a keyboard-only pass and a screen reader pass.
- Use [DepositForm](../frontend/src/components/DepositForm.tsx) in a local
  preview. The [standalone deposit page](../frontend/src/app/%5Blocale%5D/deposit/DepositView.tsx)
  only updates its in-app review state. The
  [dashboard modal](../frontend/src/components/ActionModal.tsx) uses a
  placeholder transaction. Use the signing form for this walkthrough.
- Reject the **first** wallet request. The app signs, submits, and confirms the
  strategy update before asking for the deposit signature. Rejecting the first
  request keeps both transactions unsubmitted. See the
  [deposit execution order](../frontend/src/lib/vaultHelpers.ts).

For a local preview, use the [frontend setup guide](LOCAL_DEVELOPMENT.md) and
temporarily create `frontend/src/app/[locale]/deposit-signing-preview/page.tsx`.
Replace the sample string with your disposable account's **public key**, and
start with a fresh browser profile so the app has no different wallet key
persisted. Set `NEXT_PUBLIC_VAULT_CONTRACT_ID` to the Testnet vault address in
your local frontend environment. Open
`http://localhost:3000/en/deposit-signing-preview`.

```tsx
'use client';

import { useState } from 'react';
import { DepositForm } from '@/components/DepositForm';

export default function DepositSigningPreview() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <main>
      <button onClick={() => setIsOpen(true)}>Open Deposit</button>
      <DepositForm
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        userPublicKey="REPLACE_WITH_TESTNET_PUBLIC_KEY"
      />
    </main>
  );
}
```

## Keyboard script and expected results

The focus column gives the expected review targets. Record a failure if focus
falls to the page body or escapes to controls behind the active dialog.
The form currently has no explicit focus transfer, trap, or restoration logic
for these transitions. Its signing and error views also sit under a backdrop
with `aria-hidden` enabled, which can suppress announcements. Record the actual
behavior and the screen reader's wording.

| Step | Keyboard action | Expected focus and announcement |
| --- | --- | --- |
| 1. Open and enter the amount | Tab to **Open Deposit** and press Enter. Find the amount field and enter `10.50`. Leave **Balanced** selected or choose another strategy. | Focus enters **Deposit USDC**, ideally on **Amount (USDC)**. The dialog title, field purpose and unit, and selected strategy are available to the screen reader. Tab and Shift+Tab stay in the form. |
| 2. Review | Tab to **Preview Deposit** and press Enter. Read the preview, then Tab to **Confirm & Sign**. | Focus moves inside **Transaction Preview**, to its heading or first control (**Cancel preview**). Read the amount in USDC, strategy, estimated shares or preview availability, and the separate XLM network fee. Focus stays in the preview. |
| 3. Request signing | Press Enter on **Confirm & Sign**. Wait for Freighter. | The app exposes **Processing Transaction** and progress through a polite live region. When Freighter opens, focus moves into the extension window and its transaction prompt is announced. Record the first focused control and its label. Freighter controls the order and wording. |
| 4. Reject | Use Tab or Shift+Tab within Freighter to locate its reject or cancel control. Press Enter or Space while that control is focused. | The popup closes and focus returns to the app, inside the active error view on its heading or a recovery action. Listen for **Transaction Failed** and the error explanation from the alert. Verify there is no submission, success state, or second prompt. If the browser leaves focus outside the app, switch back by keyboard and record where focus lands. |
| 5. Return to entry | Tab to **Try Again** and press Enter. | Focus returns to **Amount (USDC)** in **Deposit USDC**. The amount and strategy are still available to review and edit. **Try Again** opens the form and makes no signing request. |
| 6. Close | Tab to **Close deposit form** and press Enter. | Focus returns to **Open Deposit**. A Tab from there continues through the app in its usual order. |

If no wallet prompt appears and the app reports an RPC or simulation failure,
record the handoff as blocked. For rejection copy, record whether the message
explains that the wallet did not approve and gives a next step. The RPC helper
can collapse cancellation and other signing failures into the same error, so
record the text that actually appears. See the [error mapping](../frontend/src/lib/vaultErrors.ts).

## Alternative when Freighter is unavailable

With the extension disabled and the same local Testnet preview loaded, use the
following stub in the browser console before activating **Confirm & Sign**.
The [Freighter adapter](../frontend/src/lib/freighter.ts) checks
`window.freighter` first. This stub rejects the signing request without opening a
wallet or returning a signature. The account lookup and strategy simulation
still need to succeed before the stub is called.

```js
window.freighter = {
  signTransaction: async () => {
    throw new Error('User declined transaction signing');
  },
};
```

Repeat the app steps, then check the error announcement and **Try Again**.
Record the extension focus and announcement as unverified. Remove the stub by
reloading the page, and delete the temporary preview when done.
