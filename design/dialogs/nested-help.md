# Amount help inside a financial dialog

Proposed behavior for [TooltipInfo](../../frontend/src/components/TooltipInfo.tsx)
inside the [active dialog](README.md). Keep help inside its focus boundary.

## Deposit review at 320 CSS pixels

```text
┌ Review deposit ─────────────┐
│ Amount             12 USDC  │  1
│ Estimated shares       [i]  │  2
│ ┌─────────────────────────┐ │
│ │ Your estimate uses the  │ │  3
│ │ current vault totals.   │ │
│ │ If these change before  │ │
│ │ execution, the number   │ │
│ │ of shares you receive   │ │
│ │ may change.             │ │
│ └─────────────────────────┘ │
│ [Cancel]         [Confirm]  │  4
└─────────────────────────────┘
```

1. Protect the amount, its errors and the footer from overlap. On wide screens
   try the preferred side, then its opposite. Use a floating hint only if its
   entire measured box fits inside the visible dialog and clears these areas.
2. Use a 44 × 44 button of type button named “How estimated shares are calculated”.
   Hide the icon from assistive technology. While open, point aria-describedby
   at a unique role=tooltip text node. Keep interactive content out of the hint.
3. If neither side fits, insert the text below its trigger in normal flow.
   Use 16 px viewport gutters, min-width zero, max-width 100%, overflow-wrap
   anywhere and no line clamp. Recompute on zoom, resize or software keyboard.
4. Let the dialog body scroll vertically within the visual viewport. Reserve
   footer space outside that scroll area. If the footer leaves too little room
   for a line, scroll the entire dialog including actions in document order.

## Interaction rules

| Input | Open and dismiss |
| --- | --- |
| Mouse | Hover to preview. Allow 200 ms to cross to the hint. Keep it open while either surface is hovered or the button has keyboard focus. Click to pin an existing preview, click again to close. |
| Touch | First tap pins, second tap closes. Use one activation event and ignore synthetic hover or pointer-induced focus. An outside tap dismisses help only. Consume the full gesture so it cannot confirm or dismiss the dialog. |
| Keyboard | Tab focus previews. Enter or Space pins, then toggles closed. Tab or Shift+Tab closes and continues in the modal without stopping on help text. Show a visible focus ring. |

Use one Escape handler for the dialog stack. On keydown with help open, prevent
default, stop propagation and close only help. Retain current focus, including
an amount field during hover. Suppress reopening until fresh entry or activation.
Ignore repeats until keyup. A second Escape follows the parent pending-state
rules. Replace any previous hint when another opens.

## Usability check

At 320 px with enlarged text, ask a reader to find the last sentence, amount
and Confirm without horizontal scrolling. Repeat with an unbroken identifier.
Cross from icon to text with a mouse, then tap outside over Confirm on touch.
Expect no submission. With a keyboard, hold Escape on open help, release,
then press again. Only the second press may close an idle dialog.
