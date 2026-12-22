# Returning after a vault pause

Proposed transition for [VaultPauseBanner](../frontend/src/components/VaultPauseBanner.tsx)
in the existing slot above navigation. Replace the amber restriction with a
text-led notice. Avoid a transaction success checkmark.

```text
Vault operations have resumed                         [×]
Deposits and withdrawals are available again.
Nothing was submitted automatically. We can’t tell from
vault status whether your earlier request went through.

Check transaction history before trying again. Review
your current balance, amount and share estimate before
you sign.
```

Keep the heading and close button on the first row, allowing the heading
to wrap. At 320 px let the copy fill the next row and scroll with the page
so the notice cannot cover the form. Keep the notice until dismissed or
superseded. Never reopen a signing prompt or replay a draft.

## What changes on each 30-second status poll

| Observation | Display and memory |
| --- | --- |
| First normal visit | Stay quiet unless this session recorded a restriction for this vault. |
| Pause, emergency or recovery | Immediately replace any resume notice with current restrictions. Record the restriction even if the user dismisses its banner. |
| Timeout, unknown or unavailable | Show that availability is unconfirmed. Preserve the last known restriction. An estimated end time cannot trigger resumption. |
| Partial reopening | Name only actions explicitly allowed. Keep the restriction recorded. |
| Available, normal, unpaused and both permissions true after restriction | Show the notice once. Mark the restriction resolved and clear its dismissal. Refresh estimates before enabling a new review. |
| Further normal polls | Leave the current notice or its dismissal unchanged. |

Ignore stale responses. Scope session memory by vault and observed pause
cycle. Replace the single session dismissal flag with separate pause and
resume dismissals for that cycle. A new observed pause starts a fresh cycle
even if the reason matches. Escalation to emergency always resurfaces.
Without a server incident ID, a complete resume and re-pause between polls
can be indistinguishable from one continuous pause.

## Keyboard and announcements

Keep a mounted polite, atomic status region for the copy. Announce each
transition once without moving focus. Place the 44 px close button outside
the live text, labelled “Dismiss vault resumed notice”. Hide the × glyph
from screen readers. Tab and Shift+Tab follow page order with a visible
outline. Enter, Space or tap dismisses. If focus was on the removed button,
move it to the next navigation link. Escape remains available to open dialogs.

## Usability check

Show a paused draft, then the notice. Ask whether a transaction went through
and what to check next. Expect the reader to consult history and fresh values
before signing. Dismiss with Space, repeat a normal poll, then pause again
with the same reason. Expect silence on the repeat and a visible, announced
pause on the next transition.
