# Navigation at 320 CSS pixels

[NavbarShell](../frontend/src/components/NavbarShell.tsx) supplies wallet state. Keep one wallet control and the five locale-prefixed destinations from [Navbar](../frontend/src/components/Navbar.tsx). German sample strings stress the available width.

## Closed header

```text
[ NW ]                 [ Menü ▾ ]
Aktuelle Seite
Transaktionsverlauf und
Kontobewegungen

Wallet verbunden · GABC…7XYZ
[ Wallet verwalten ]
Netzwerk · Testnet
```

## Open header

```text
[ NW ]                 [ Menü ▴ ]
Aktuelle Seite
Transaktionsverlauf und
Kontobewegungen

[ Übersicht aller Geldanlagen   ]
[ Guthaben einzahlen            ]
[ Guthaben auf ein externes     ]
[ Konto auszahlen               ]
[ ✓ Transaktionsverlauf und     ]
[   Kontobewegungen · Aktuell   ]
[ Dokumentation und häufig      ]
[ gestellte Fragen              ]

Wallet verbunden · GABC…7XYZ
[ Wallet verwalten ]
Netzwerk · Testnet
```

Each wrapped destination is one link. In order they target /, /deposit, /withdraw, /history and /docs under the current locale. Mark only the matching route with aria-current="page". Keep the current title above the list in both states.

## Priority and overflow

1. When the full row stops fitting, collapse the wordmark to the home link and all destinations into one disclosure. At 320px, use 12px side padding, leaving 296px. Reserve 44px for home and 8px gap, leaving up to 244px for Menu.
2. Give the title, wallet and network separate full-width rows. Only the address shortens. For disconnected show “Wallet getrennt” and “Wallet verbinden”. During connection show “Verbindung wird hergestellt…” in a polite status and prevent duplicate activation. Preserve status when expanding the list.
3. Use border-box sizing, min-inline-size zero, normal wrapping and overflow-wrap anywhere on labels and controls. Allow rows to grow from a 44px minimum height. Expand in document flow with ordinary vertical page scrolling. Drop sticky positioning so a short viewport can scroll past the header.

## Keyboard and labels

Name the home link “NeuroWealth – zur Übersicht” and navigation landmark “Hauptnavigation”. Tab from home to “Menü”. Enter or Space toggles aria-expanded and the list referenced by aria-controls. Keep focus on the trigger. Tab through visible links, then the wallet action. Shift+Tab reverses. Hide collapsed links from focus and assistive technology. Escape inside the list closes it and returns focus to Menü. Enter on a link closes the list and focuses the new page heading. Show a visible inset focus ring throughout.

## Short usability check (planned)

At 320 CSS pixels with the sample labels, ask a keyboard user to name the current page and connection state, reach all five links, dismiss with Escape and reopen to visit Docs. Pass if focus stays visible, all labels remain readable and only vertical scrolling is needed. Repeat disconnected.
