# Compare APYs with different sample lengths

Keep Net APY and refresh controls in `frontend/src/components/APYDisplay.tsx`. Place the comparison below Net APY. Illustrative values only.

```text
Annual percentage yield (APY)

Blend                           DEX
6.20% APY                       7.10% APY
30 days observed                7 days observed · Shorter
As of 12 Jun 2026, 14:00 UTC    As of 12 Jun 2026, 12:00 UTC

▸ How these rates compare
```

Keep source, rate, duration and observation end together as one group. Stack Blend above DEX on small screens. Let the timestamp wrap. Use equal typographic weight for rates and a text label on the shorter period. Avoid a winner badge. A shorter sample can be more sensitive to a brief spike.

## Expanded details

```text
▾ How these rates compare
  Both figures express an estimated one-year yield.
  7.10% is an annualized rate, not a seven-day gain.

  Blend   13 May 14:00 → 12 Jun 14:00 UTC, 2026
  DEX      5 Jun 12:00 → 12 Jun 12:00 UTC, 2026

  The samples differ in length and end time.
  Past yields can change.
```

Use each source's observation metadata. A page refresh must never advance the observation time on cached values. Preserve the existing cached warning. Show the provider's compounding method only when supplied.

## Partial data

```text
DEX
7.10% APY
Observation period unknown
As of 12 Jun 2026, 12:00 UTC
```

Keep any known timestamp. If missing, say “Observation time unavailable.” When either duration is missing, omit “Shorter” and replace the comparison in details with “We can’t tell which sample is shorter.” Never infer a period from refresh frequency. Equal durations also omit the badge.

## Keyboard and speech

Use source headings and labelled groups in visual order. Example reading sequence “DEX, 7.10 percent annual percentage yield, 7 days observed, shorter period, as of 12 June 2026 at 12:00 UTC.” Use semantic time elements. Keep static rates out of the tab order. Tab from Refresh APY to the native summary “How these rates compare”. Enter or Space toggles details with focus retained. Shift+Tab returns to Refresh. Preserve disclosure state through updates and announce manual refresh completion once, skipping animated counter frames.

## Usability check

Ask which rate uses less history, when it was observed and what 7.10% means. Have the participant open details by keyboard. Then hide the DEX duration. Pass if they identify DEX, seven days and noon UTC, describe the annual basis and decline to rank sample lengths when data is missing.
