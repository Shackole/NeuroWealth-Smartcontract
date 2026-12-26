/**
 * Regression tests — bidirectional (BiDi) text safety for Stellar wallet
 * identifiers in right-to-left UI locales.  Issue #981.
 *
 * Problem: Unicode's bidirectional algorithm can reorder characters in long
 * alphanumeric strings when the surrounding UI direction is RTL (Arabic,
 * Hebrew, etc.).  For a 56-character Stellar public key this means the first
 * and last visible characters can swap, making abbreviated "GABC…XYZ9" labels
 * misleading, and copy-pasted text could carry stray direction control
 * characters that corrupt the identifier before submission.
 *
 * Fix strategy (AccountAddress and AddressCopyButton):
 *   1. Wrap every rendered address in a <bdi dir="ltr"> element with
 *      unicode-bidi: isolate-override so the layout engine treats the address
 *      as an isolated LTR run regardless of the document direction.
 *   2. Surround the text with U+202A (LEFT-TO-RIGHT EMBEDDING) / U+202C (POP
 *      DIRECTIONAL FORMATTING) as a belt-and-suspenders guard for environments
 *      that ignore CSS direction on inline elements.
 *   3. Copy handlers write navigator.clipboard.writeText(address) — the raw
 *      prop value — never a string derived from the DOM, so control characters
 *      never reach the clipboard.
 *
 * How to run:
 *   cd frontend
 *   npx jest --testPathPattern="AccountAddress.rtl" --no-coverage
 *
 * Or as part of the full Jest suite:
 *   cd frontend
 *   npx jest --no-coverage
 */

import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { AccountAddress } from '../AccountAddress';
import { AddressCopyButton } from '../AddressCopyButton';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** A realistic 56-character Stellar public key (G-address). */
const STELLAR_ADDRESS = 'GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN';

/** Abbreviated form produced by shortenAddress(STELLAR_ADDRESS, 4). */
const SHORTENED = 'GAAZI4...WCCWN';

/** Strip all Unicode direction-control characters from a string. */
function stripBidiControls(s: string): string {
  // Covers LRE, RLE, PDF, LRO, RLO, LRM, RLM, LRI, RLI, FSI, PDI
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '');
}

// ---------------------------------------------------------------------------
// AccountAddress — full address variant
// ---------------------------------------------------------------------------

describe('AccountAddress — BiDi safety', () => {
  it('renders a <bdi> element wrapping the full address', () => {
    const { container } = render(<AccountAddress address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi');
    expect(bdi).not.toBeNull();
  });

  it('sets dir="ltr" on the wrapper element', () => {
    const { container } = render(<AccountAddress address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi');
    expect(bdi).toHaveAttribute('dir', 'ltr');
  });

  it('applies unicode-bidi: isolate-override via inline style', () => {
    const { container } = render(<AccountAddress address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi') as HTMLElement;
    expect(bdi.style.unicodeBidi).toBe('isolate-override');
  });

  it('preserves the first character of the address in the DOM', () => {
    const { container } = render(<AccountAddress address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi') as HTMLElement;
    const visibleText = stripBidiControls(bdi.textContent ?? '');
    expect(visibleText[0]).toBe(STELLAR_ADDRESS[0]);
  });

  it('preserves the last character of the address in the DOM', () => {
    const { container } = render(<AccountAddress address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi') as HTMLElement;
    const visibleText = stripBidiControls(bdi.textContent ?? '');
    expect(visibleText[visibleText.length - 1]).toBe(
      STELLAR_ADDRESS[STELLAR_ADDRESS.length - 1],
    );
  });

  it('stores the raw address without control characters in data-address', () => {
    const { container } = render(<AccountAddress address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi');
    expect(bdi?.getAttribute('data-address')).toBe(STELLAR_ADDRESS);
  });

  it('copies the raw identifier — no BiDi control characters — to the clipboard', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(<AccountAddress address={STELLAR_ADDRESS} />);
    const copyBtn = screen.getByRole('button', { name: /copy address/i });

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const written: string = writeText.mock.calls[0][0];
    // The written value must be the exact address — no leading/trailing
    // direction control characters or any other decoration.
    expect(written).toBe(STELLAR_ADDRESS);
    expect(stripBidiControls(written)).toBe(written);
  });
});

// ---------------------------------------------------------------------------
// AddressCopyButton — abbreviated + expanded variants
// ---------------------------------------------------------------------------

describe('AddressCopyButton — BiDi safety', () => {
  it('renders a <bdi dir="ltr"> around the abbreviated address chip', () => {
    const { container } = render(<AddressCopyButton address={STELLAR_ADDRESS} />);
    // The chip button contains the shortened address wrapped in <bdi>.
    const bdiElements = container.querySelectorAll('bdi[dir="ltr"]');
    expect(bdiElements.length).toBeGreaterThanOrEqual(1);
  });

  it('applies isolate-override to the abbreviated chip wrapper', () => {
    const { container } = render(<AddressCopyButton address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi[dir="ltr"]') as HTMLElement;
    expect(bdi.style.unicodeBidi).toBe('isolate-override');
  });

  it('abbreviated chip preserves the first character of the shortened form', () => {
    const { container } = render(<AddressCopyButton address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi[dir="ltr"]') as HTMLElement;
    const visibleText = stripBidiControls(bdi.textContent ?? '');
    // shortenAddress default: first 6 chars (prefix 2 + chars 4)
    expect(visibleText[0]).toBe(STELLAR_ADDRESS[0]);
  });

  it('abbreviated chip preserves the last character of the shortened form', () => {
    const { container } = render(<AddressCopyButton address={STELLAR_ADDRESS} />);
    const bdi = container.querySelector('bdi[dir="ltr"]') as HTMLElement;
    const visibleText = stripBidiControls(bdi.textContent ?? '');
    expect(visibleText[visibleText.length - 1]).toBe(
      STELLAR_ADDRESS[STELLAR_ADDRESS.length - 1],
    );
  });

  it('copies the raw identifier without direction control characters', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    // Provide a secure-context-like environment so the modern clipboard branch runs.
    Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true });
    Object.assign(navigator, { clipboard: { writeText } });

    render(<AddressCopyButton address={STELLAR_ADDRESS} />);
    const copyBtn = screen.getByRole('button', { name: /copy full address/i });

    await act(async () => {
      fireEvent.click(copyBtn);
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const written: string = writeText.mock.calls[0][0];
    expect(written).toBe(STELLAR_ADDRESS);
    expect(stripBidiControls(written)).toBe(written);
  });

  it('expanded fallback input value is the raw address without control characters', async () => {
    render(<AddressCopyButton address={STELLAR_ADDRESS} showFullAddressToggle />);

    // Open the expanded panel.
    const inspectBtn = screen.getByRole('button', { name: /inspect full/i });
    await act(async () => {
      fireEvent.click(inspectBtn);
    });

    const input = screen.getByRole('textbox', {
      name: /full stellar address for manual selection/i,
    }) as HTMLInputElement;

    expect(input.value).toBe(STELLAR_ADDRESS);
    expect(stripBidiControls(input.value)).toBe(input.value);
  });
});

// ---------------------------------------------------------------------------
// Mixed-direction label scenario
// ---------------------------------------------------------------------------

describe('Mixed-direction label — first and last characters preserved', () => {
  /**
   * Simulates a label rendered in an RTL paragraph containing an embedded
   * address.  Even though we cannot truly exercise the browser's BiDi
   * algorithm in jsdom, we verify that the structural guards (dir attribute,
   * data-address, and no control chars in clipboard/input) are all in place —
   * which is what a real browser BiDi engine requires to do the right thing.
   */
  it('data-address equals the original address in a simulated RTL context', () => {
    // Render inside an RTL container to replicate the issue scenario.
    const { container } = render(
      <div dir="rtl" lang="ar">
        <AccountAddress address={STELLAR_ADDRESS} />
      </div>,
    );

    const bdi = container.querySelector('bdi');
    expect(bdi?.getAttribute('data-address')).toBe(STELLAR_ADDRESS);
    expect(bdi).toHaveAttribute('dir', 'ltr');
  });

  it('AddressCopyButton data-address equals the original address in a simulated RTL context', () => {
    const { container } = render(
      <div dir="rtl" lang="he">
        <AddressCopyButton address={STELLAR_ADDRESS} />
      </div>,
    );

    const bdi = container.querySelector('bdi[dir="ltr"]');
    expect(bdi?.getAttribute('data-address')).toBe(STELLAR_ADDRESS);
  });
});
