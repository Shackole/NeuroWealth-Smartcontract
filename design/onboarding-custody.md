# Before you choose a wallet

Place this comparison in [WelcomeStep](../frontend/src/components/OnboardingWizard.tsx) in place of the blanket “Non-custodial” badge. Show both cards before any connection or phone verification. Stack in reading order on narrow screens.

> **Web · You sign with Freighter**
>
> You review and approve each transaction in Freighter. Your wallet holds the signing key. NeuroWealth cannot restore your wallet. Keep your wallet recovery information private.
>
> **[Continue to Connect Wallet]**

> **WhatsApp · The service signs for you**
>
> You request a transfer in chat. NeuroWealth holds the key and signs for you. Phone verification confirms your number. It cannot restore a lost key.
>
> **Prototype only · Do not send real funds.** Wallet records live in server memory. A restart can erase the key and permanently block access to funds.
>
> **[Read the WhatsApp guide]**

## Entry from chat

After “hi”, send the complete WhatsApp card above through the warning, followed by this prompt. Never rely on a prior web visit.

> Continue with a practice account? Reply **Continue** to start phone verification or **Cancel** to leave.

Cancel ends the flow without enrollment. An unknown reply repeats the choices. Only Continue advances to the guide’s verification step. Keep the warning inline even on a returning visit before enrollment.

## Interaction notes

- Use two sections named by their visible headings. Keep the warning in normal reading order and associate it with the guide link via aria-describedby.
- Tab and Shift+Tab traverse the web button and guide link in order. Enter or Space advances the button and focuses the Connect Wallet heading. Enter follows the link in the same tab. Neither action enrolls a chat account.
- In chat, support typed replies with Enter as well as quick replies named “Continue” and “Cancel”.

## Short usability check (planned)

Ask someone to choose a channel for signing personally, then explain who signs a chat transfer and what happens after a server restart. Pass if they choose Freighter, identify the service as chat signer, describe possible permanent loss and can cancel before verification.

[README wallet options and storage](../README.md#whatsapp-integration) describe the current prototype. The [WhatsApp guide](../docs/WHATSAPP_USER_GUIDE.md) describes verification and signing. Its backend storage language should not imply durable recovery.
