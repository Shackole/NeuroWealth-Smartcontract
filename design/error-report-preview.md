# Recovery after a rendering failure

Use this default [ErrorBoundary](../frontend/src/components/ErrorBoundary.tsx) panel in place of the raw error message. Keep the rest of the page usable.

## Initial state

> **We couldn’t display your dashboard**
>
> Try loading this section again. If you just sent a transaction, check your history before sending it again.
>
> **[Try again]**
>
> ▸ **Preview report**
>
> Nothing is sent automatically. You choose whether to share the report.

## Expanded state

Keep recovery available above the disclosure. Only show Copy beside a visible preview.

> ▾ **Preview report**
>
> **Exactly what will be copied**
>
>     Problem: Display error
>     Section: Dashboard
>     Reference: NW-7K2M9Q4R
>
> **[Copy report]**

### Without a reference

> **Exactly what will be copied**
>
>     Problem: Display error
>     Section: Dashboard
>     Reference: Unavailable
>
> **[Copy report]**
>
> You can still share this report. Tell support which button you used just before the problem. Leave out account details.

## Copy contract

- Build one immutable plain-text string per failure. Use the three lines shown, separated by LF with no trailing newline. Display it in a wrapping read-only textarea and copy that same string only after explicit activation. Never append hidden metadata.
- Problem is fixed. Map known section keys to Dashboard, Deposit, Withdraw, History or Docs. Unknown input becomes “Unknown” and the heading becomes “We couldn’t display this section”.
- The ID above is illustrative. The current boundary has no ID source, so default to Unavailable. Only accept a dedicated opaque support reference issued for this failure matching NW- followed by eight uppercase ASCII letters or digits. Missing, malformed or untrusted values use the fallback. Freeze the preview even if an ID arrives late.
- Exclude exception text, stack, arbitrary section strings, URLs, wallet identifiers, balances, form values and browser data. Keep fallback guidance and copy feedback outside the payload.

## Focus and feedback

Announce the heading once as an alert. If focus was lost with the failed content, focus “Try again”. Enter or Space retries rendering this section only. On success focus the restored heading. On repeat failure keep retry focused and reset the preview.

Tab order follows Try again → Preview report → Exactly what will be copied → Copy report. Shift+Tab reverses. Use a native details/summary disclosure with Enter and Space. Skip hidden controls when closed. Use visible labels as accessible names and a visible focus ring. Keep focus on Copy after success and announce “Report copied” in a polite status. If clipboard access fails, focus and select the text and announce “Copy blocked. Press Ctrl+C or Command+C, or choose Copy on your device.”

## Short usability check (planned)

Ask a keyboard user to predict the pasted text, copy and compare it in a blank editor, then explain how to seek help without an ID. Pass if the text matches exactly, no private details appear and the user can recover or manually copy when clipboard access is denied.
