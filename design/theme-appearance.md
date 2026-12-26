# Appearance

[ThemeToggle](../frontend/src/components/ThemeToggle.tsx) expanded in settings. The filled radio marks the saved choice. The sample below it uses the same surface, text and button tokens as the page.

```text
Appearance
Choose how NeuroWealth looks.

( ) Light    ( ) Dark    (●) Follow system

Saved choice       Follow system
Active now         Dark

┌─ Preview ─────────────────────────┐
│  Your dashboard                  │
│  View your latest activity.      │
│  [ View history ]                │
└──────────────────────────────────┘
Changes with your device settings.
```

| Preview | Surface | Heading | Body | Button background / text |
| --- | --- | --- | --- | --- |
| Light | #FFFFFF | #0F172A | #334155 | #047857 / #FFFFFF |
| Dark | #0F172A | #FFFFFF | #CBD5E1 | #6EE7B7 / #0F172A |

The sample is illustrative. Render “View history” as styled text with no tab stop. Let the options stack and the status rows wrap when space runs out.

## State transitions

Use [ThemeProvider](../frontend/src/components/ThemeProvider.tsx). Read the checked option from theme and “Active now” from resolvedTheme. Wait for initial preference resolution before announcing a value.

| Action | Saved choice | Active now and preview |
| --- | --- | --- |
| Select Light or Dark | Selected value | Same as choice, hide device hint |
| Select Follow system on a dark device | Follow system | Dark, show device hint |
| Device switches to light while following | Follow system | Light |
| Device switches to dark with Light selected | Light | Light |

On a system change while following, update the page, sample and active label together without animation, reload or focus movement. Announce “Active now, Light” once through a polite atomic status. Keep the stored value system. Returning to Follow system reads the current device setting immediately. If saving fails, label the selection “This session only” and explain “We couldn’t save this preference.”

## Keyboard and labels

Use a native radio group with legend “Appearance” and the three visible option labels. Tab enters at the checked radio, arrows move and apply immediately, Space selects, and Tab exits. Keep a visible focus outline separate from the selection dot. Name the sample “Appearance preview”.

## Short usability check (planned)

Ask a keyboard user to follow a dark device, switch the device to light and read both values. Pass if they report Follow system and Light, retain focus and can then lock Light through another device change.
