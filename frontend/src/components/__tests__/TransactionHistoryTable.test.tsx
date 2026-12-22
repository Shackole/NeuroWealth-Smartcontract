/**
 * Regression tests for TransactionHistoryTable — issue #988
 *
 * Scenarios covered
 * ─────────────────
 * 1. Opening a row's detail panel exposes the corresponding tx hash.
 * 2. Closing the panel returns keyboard focus to the same row's toggle button.
 * 3. Focus is restored to the correct row even when new activity prepends to
 *    the list (simulating real-time updates arriving while a row is open).
 *
 * How to run
 * ──────────
 *   cd frontend
 *   npm test
 *
 * Or in watch mode:
 *   npm test -- --watch
 *
 * Individual file:
 *   npm test -- TransactionHistoryTable
 */

import React from 'react';
import { render, screen, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TransactionHistoryTable } from '../TransactionHistoryTable';
import { TransactionRecord } from '@/lib/database';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const TX_A: TransactionRecord = {
  id: 'tx-a',
  type: 'deposit',
  amount: 1000,
  txHash: '0xAAAA1111deadbeef',
  timestamp: '2026-07-26 14:32',
  status: 'confirmed',
};

const TX_B: TransactionRecord = {
  id: 'tx-b',
  type: 'withdrawal',
  amount: 250,
  txHash: '0xBBBB2222cafebabe',
  timestamp: '2026-07-27 09:15',
  status: 'confirmed',
};

const TX_NEW: TransactionRecord = {
  id: 'tx-new',
  type: 'rebalance',
  amount: 1250,
  txHash: '0xNEWW3333feedfeed',
  timestamp: '2026-07-28 01:00',
  status: 'pending',
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Returns the toggle button for a given transaction (by label substring). */
function getToggleFor(txHash: string): HTMLElement {
  return screen.getByRole('button', { name: new RegExp(txHash, 'i') });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('TransactionHistoryTable', () => {
  it('renders all transactions without any detail panels open', () => {
    render(<TransactionHistoryTable transactions={[TX_A, TX_B]} />);

    // Both toggle buttons are present and collapsed
    const toggleA = getToggleFor(TX_A.txHash);
    const toggleB = getToggleFor(TX_B.txHash);
    expect(toggleA).toHaveAttribute('aria-expanded', 'false');
    expect(toggleB).toHaveAttribute('aria-expanded', 'false');

    // No detail panels visible
    expect(screen.queryByTestId(`tx-hash-${TX_A.id}`)).not.toBeInTheDocument();
    expect(screen.queryByTestId(`tx-hash-${TX_B.id}`)).not.toBeInTheDocument();
  });

  // ── Acceptance criterion 1 ───────────────────────────────────────────────
  it('opening details exposes the corresponding hash', async () => {
    const user = userEvent.setup();
    render(<TransactionHistoryTable transactions={[TX_A, TX_B]} />);

    // Expand row A
    await user.click(getToggleFor(TX_A.txHash));

    // The toggle is now marked expanded
    expect(getToggleFor(TX_A.txHash)).toHaveAttribute('aria-expanded', 'true');

    // The full hash is visible in the detail panel
    const hashEl = screen.getByTestId(`tx-hash-${TX_A.id}`);
    expect(hashEl).toBeInTheDocument();
    expect(hashEl).toHaveTextContent(TX_A.txHash);

    // The other row's detail is still closed
    expect(screen.queryByTestId(`tx-hash-${TX_B.id}`)).not.toBeInTheDocument();
  });

  // ── Acceptance criterion 2 ───────────────────────────────────────────────
  it('closing returns focus to the same row toggle button', async () => {
    const user = userEvent.setup();
    render(<TransactionHistoryTable transactions={[TX_A, TX_B]} />);

    const toggleA = getToggleFor(TX_A.txHash);

    // Open
    await user.click(toggleA);
    expect(toggleA).toHaveAttribute('aria-expanded', 'true');

    // Close — focus must return to the toggle
    await user.click(toggleA);
    expect(toggleA).toHaveAttribute('aria-expanded', 'false');

    // Allow queueMicrotask to settle
    await act(async () => {});

    expect(document.activeElement).toBe(toggleA);
  });

  // ── Acceptance criterion 3 ───────────────────────────────────────────────
  it('restores focus to the correct row after new activity arrives', async () => {
    const user = userEvent.setup();

    // Start with two transactions
    const { rerender } = render(
      <TransactionHistoryTable transactions={[TX_A, TX_B]} />,
    );

    // Open row B's details
    const toggleB = getToggleFor(TX_B.txHash);
    await user.click(toggleB);
    expect(toggleB).toHaveAttribute('aria-expanded', 'true');

    // Simulate a real-time update that prepends a new transaction
    rerender(
      <TransactionHistoryTable transactions={[TX_NEW, TX_A, TX_B]} />,
    );

    // Row B's detail panel should still be open
    expect(screen.getByTestId(`tx-hash-${TX_B.id}`)).toBeInTheDocument();

    // Close row B — focus must return to row B's toggle, not to TX_NEW or TX_A
    const toggleBAfterUpdate = getToggleFor(TX_B.txHash);
    await user.click(toggleBAfterUpdate);
    expect(toggleBAfterUpdate).toHaveAttribute('aria-expanded', 'false');

    await act(async () => {});

    expect(document.activeElement).toBe(toggleBAfterUpdate);
  });

  it('can open multiple rows independently', async () => {
    const user = userEvent.setup();
    render(<TransactionHistoryTable transactions={[TX_A, TX_B]} />);

    await user.click(getToggleFor(TX_A.txHash));
    await user.click(getToggleFor(TX_B.txHash));

    expect(screen.getByTestId(`tx-hash-${TX_A.id}`)).toBeInTheDocument();
    expect(screen.getByTestId(`tx-hash-${TX_B.id}`)).toBeInTheDocument();
  });

  it('detail panel is linked to its toggle via aria-controls', async () => {
    const user = userEvent.setup();
    render(<TransactionHistoryTable transactions={[TX_A]} />);

    const toggle = getToggleFor(TX_A.txHash);
    const controlsId = toggle.getAttribute('aria-controls');
    expect(controlsId).toBeTruthy();

    await user.click(toggle);

    // The detail region element exists and matches the aria-controls value
    const panel = document.getElementById(controlsId!);
    expect(panel).toBeInTheDocument();
    expect(within(panel!).getByTestId(`tx-hash-${TX_A.id}`)).toBeInTheDocument();
  });
});
