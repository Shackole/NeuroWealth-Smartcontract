# When dashboard cards take longer to load

Proposed states for [SkeletonCard](../../frontend/src/components/SkeletonCard.tsx).
Each card owns its request timer. The dashboard owns announcements.

## Same card, different moments

```text
Initial                  Delayed                 Failed
Vault balance            Vault balance           Vault balance
██████████               ░░░░░░░░░░              Balance unavailable
██████                   Still loading…          [Retry]

Loaded                   Refreshing              Refresh failed
Vault balance            Vault balance           Vault balance
125.00 USDC              125.00 USDC             125.00 USDC
As of 10:42              Updating…               As of 10:42  [Retry]
```

The balance and time are illustrative. Reserve rows for the heading, value
and status/action from first paint. Use the configured card height as a
minimum and allow wrapping at large text sizes. Never display zero as a
placeholder. On refresh failure label the retained value “Last known balance”
and show “Update failed” beside Retry. Leave other loaded cards untouched.

## Timing and speech

| Since request start | Visual state | Announcement |
| --- | --- | --- |
| 0 to under 3 seconds | Show placeholder bars on first load or retain the previous value on refresh. | Silent for automatic loads. Announce “Retrying vault balance” on explicit retry. |
| 3 seconds, still pending | Stop shimmer. Show “Still loading…” or “Still updating…” | Once, “Vault balance is still loading” or “Vault balance is still updating”. |
| Success at any time | Cancel timers, replace bars or update the value and timestamp in place. | After delay or retry, say “Vault balance updated” once. Fast automatic success stays silent. |
| Error or 15 seconds pending | Cancel the request, clear timers and show the failure state. | Once, “Vault balance unavailable. Retry available” or “Update failed. Showing last known balance. Retry available”. |

Use one mounted, polite, atomic role=status outside the busy cards. Combine
simultaneous changes by state and name the affected cards. Never read a
countdown or individual bars. Give each section a visible heading linked by
aria-labelledby. Set aria-busy only while pending and hide placeholder shapes
from assistive technology. Ignore completions from superseded requests.

## Reduced motion and controls

With prefers-reduced-motion set to reduce, show static bars from the first
frame. Swap text directly without shimmer, fades, sliding or number animation.
In the refresh example, keep 125.00 USDC in the same position throughout.
Use tabular digits. Keep the last update time accessible during refresh.

Skip placeholders in the tab order. Tab or Shift+Tab reaches the outlined
“Retry vault balance” button. Enter, Space or tap starts one fresh attempt
and resets both timers. Keep the focused button mounted as “Retrying…”
with aria-disabled and guard duplicate activation. On failure restore Retry.
On success move focus to the card heading (tabindex -1) only if the removed
control still had focus. Automatic changes never pull focus from another card.

## Usability check

With reduced motion enabled, show a loaded balance beside a delayed activity
card. Ask what is current and what is still loading. Let activity time out,
retry by keyboard and recover after four seconds. Expect one delayed message
per attempt, one error, one recovery and no movement of the balance.
