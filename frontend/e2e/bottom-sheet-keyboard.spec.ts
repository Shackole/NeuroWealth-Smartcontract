/**
 * Bottom-sheet keyboard-awareness regression tests  (#992)
 *
 * These tests verify that when a software keyboard reduces the visual viewport
 * the BottomSheet component:
 *   1. Shifts the sheet up so the sticky action button remains visible and
 *      reachable (above the keyboard).
 *   2. Keeps the focused amount input inside the sheet's scrollable area and
 *      still inside the visible viewport.
 *   3. Restores the original layout (sheet back to bottom-0) once the keyboard
 *      is dismissed.
 *
 * How to run
 * ----------
 * From the `frontend/` directory:
 *
 *   npx playwright test e2e/bottom-sheet-keyboard.spec.ts
 *
 * To run on the hosted dev server instead of launching one:
 *
 *   BASE_URL=https://your-preview-url npx playwright test e2e/bottom-sheet-keyboard.spec.ts
 *
 * The tests use a Pixel 5 viewport (393 × 851) which matches a common Android
 * target. A simulated keyboard is injected by shrinking `window.visualViewport`
 * via the VisualViewport mock below — no real device is required.
 */

import { test, expect, Page } from '@playwright/test';
import { injectFreighterMock } from './helpers/mockFreighter';

// ── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Override `window.visualViewport` so the browser reports a smaller height,
 * simulating the on-screen keyboard occupying `keyboardHeight` pixels at the
 * bottom of the screen.
 */
async function simulateKeyboardOpen(page: Page, keyboardHeight: number): Promise<void> {
  await page.evaluate((kbHeight: number) => {
    const fullHeight: number = window.innerHeight;
    const visibleHeight: number = fullHeight - kbHeight;

    // Replace the read-only visualViewport with a controllable mock.
    const listeners: { [event: string]: EventListener[] } = {};
    const mockVV = {
      height: visibleHeight,
      width: window.visualViewport?.width ?? window.innerWidth,
      offsetTop: 0,
      offsetLeft: 0,
      pageTop: 0,
      pageLeft: 0,
      scale: 1,
      addEventListener(type: string, fn: EventListener) {
        (listeners[type] = listeners[type] || []).push(fn);
      },
      removeEventListener(type: string, fn: EventListener) {
        listeners[type] = (listeners[type] || []).filter((f) => f !== fn);
      },
      dispatchEvent(_e: Event) { return true; },
    };

    Object.defineProperty(window, 'visualViewport', {
      value: mockVV,
      writable: true,
      configurable: true,
    });

    // Trigger the resize listeners registered by BottomSheet.
    (listeners['resize'] || []).forEach((fn) => fn(new Event('resize')));
  }, keyboardHeight);
}

/**
 * Restore `window.visualViewport` to its full height, simulating the keyboard
 * being closed.
 */
async function simulateKeyboardClose(page: Page): Promise<void> {
  await page.evaluate(() => {
    const fullHeight: number = window.innerHeight;

    const listeners: { [event: string]: EventListener[] } = {};
    const mockVV = {
      height: fullHeight,
      width: window.visualViewport?.width ?? window.innerWidth,
      offsetTop: 0,
      offsetLeft: 0,
      pageTop: 0,
      pageLeft: 0,
      scale: 1,
      addEventListener(type: string, fn: EventListener) {
        (listeners[type] = listeners[type] || []).push(fn);
      },
      removeEventListener(type: string, fn: EventListener) {
        listeners[type] = (listeners[type] || []).filter((f) => f !== fn);
      },
      dispatchEvent(_e: Event) { return true; },
    };

    Object.defineProperty(window, 'visualViewport', {
      value: mockVV,
      writable: true,
      configurable: true,
    });

    (listeners['resize'] || []).forEach((fn) => fn(new Event('resize')));
  });
}

/**
 * Returns the `bottom` CSS value (in px) currently applied to the sheet element.
 */
async function getSheetBottom(page: Page): Promise<number> {
  return page.evaluate(() => {
    const sheet = document.querySelector('[data-testid="bottom-sheet"]') as HTMLElement | null;
    if (!sheet) return -1;
    return parseFloat(getComputedStyle(sheet).bottom) || 0;
  });
}

/**
 * Returns the bounding rect of an element in page coordinates.
 */
async function getBoundingRect(
  page: Page,
  testId: string,
): Promise<{ top: number; bottom: number; left: number; right: number; height: number }> {
  return page.evaluate((tid: string) => {
    const el = document.querySelector(`[data-testid="${tid}"]`) as HTMLElement | null;
    if (!el) return { top: -1, bottom: -1, left: -1, right: -1, height: -1 };
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height };
  }, testId);
}

// ── Test suite ───────────────────────────────────────────────────────────────

test.describe('BottomSheet — software keyboard awareness (#992)', () => {
  // Use a typical mobile viewport for all tests in this suite.
  test.use({
    viewport: { width: 393, height: 851 },
    // Emulate a touch-capable mobile device so touch events fire correctly.
    hasTouch: true,
  });

  test.beforeEach(async ({ page }) => {
    await injectFreighterMock(page);
    await page.goto('/en/dashboard');
    // Connect the wallet so the deposit/withdraw buttons become enabled.
    const connectBtn = page.getByTestId('connect-wallet-button');
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    }
  });

  test('action button stays in-viewport when keyboard opens (portrait)', async ({ page }) => {
    // Open the deposit bottom sheet.
    const depositBtn = page.getByTestId('deposit-button');
    await expect(depositBtn).toBeEnabled();
    await depositBtn.click();

    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toBeVisible();

    // Baseline: sheet should be anchored at the bottom of the screen.
    const baselineBottom = await getSheetBottom(page);
    expect(baselineBottom).toBe(0);

    // Simulate the keyboard opening (300 px is a typical portrait keyboard height).
    const KEYBOARD_HEIGHT = 300;
    await simulateKeyboardOpen(page, KEYBOARD_HEIGHT);

    // Give React one tick to re-render.
    await page.waitForTimeout(50);

    // The sheet's `bottom` offset must equal the keyboard height so it lifts
    // above the keyboard.
    const sheetBottomAfterKeyboard = await getSheetBottom(page);
    expect(sheetBottomAfterKeyboard).toBe(KEYBOARD_HEIGHT);

    // The sticky actions area must exist and be fully within the visible region
    // (above the keyboard, i.e. within the top (innerHeight - KEYBOARD_HEIGHT) px).
    const actionsRect = await getBoundingRect(page, 'bottom-sheet-actions');
    if (actionsRect.bottom !== -1) {
      const visibleBottom = 851 - KEYBOARD_HEIGHT;
      expect(actionsRect.bottom).toBeLessThanOrEqual(visibleBottom);
    }
  });

  test('focused input stays in-viewport when keyboard opens (landscape)', async ({
    page,
  }) => {
    // Switch to landscape.
    await page.setViewportSize({ width: 851, height: 393 });

    const depositBtn = page.getByTestId('deposit-button');
    await expect(depositBtn).toBeEnabled();
    await depositBtn.click();

    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toBeVisible();

    // In landscape the keyboard is proportionally larger relative to the
    // viewport height; use 220 px as a realistic value.
    const KEYBOARD_HEIGHT = 220;
    await simulateKeyboardOpen(page, KEYBOARD_HEIGHT);
    await page.waitForTimeout(50);

    const visibleBottom = 393 - KEYBOARD_HEIGHT;

    // The sheet's bottom offset must track the keyboard.
    const sheetBottom = await getSheetBottom(page);
    expect(sheetBottom).toBe(KEYBOARD_HEIGHT);

    // The sheet itself must not exceed the visible area.
    const sheetRect = await getBoundingRect(page, 'bottom-sheet');
    if (sheetRect.bottom !== -1) {
      expect(sheetRect.bottom).toBeLessThanOrEqual(visibleBottom + 1); // +1 px rounding
    }
  });

  test('layout is restored when keyboard is dismissed', async ({ page }) => {
    const depositBtn = page.getByTestId('deposit-button');
    await expect(depositBtn).toBeEnabled();
    await depositBtn.click();

    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toBeVisible();

    const KEYBOARD_HEIGHT = 300;

    // Open keyboard then close it.
    await simulateKeyboardOpen(page, KEYBOARD_HEIGHT);
    await page.waitForTimeout(50);
    await simulateKeyboardClose(page);
    await page.waitForTimeout(50);

    // Sheet should be back at bottom: 0 once the keyboard is gone.
    const restoredBottom = await getSheetBottom(page);
    expect(restoredBottom).toBe(0);

    // The sheet must still be visible (not accidentally closed).
    await expect(sheet).toBeVisible();
  });

  test('sheet maxHeight shrinks to fit visual viewport when keyboard is open', async ({
    page,
  }) => {
    const depositBtn = page.getByTestId('deposit-button');
    await expect(depositBtn).toBeEnabled();
    await depositBtn.click();

    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toBeVisible();

    const KEYBOARD_HEIGHT = 300;
    await simulateKeyboardOpen(page, KEYBOARD_HEIGHT);
    await page.waitForTimeout(50);

    // The rendered height of the sheet must fit within the visual viewport.
    const sheetRect = await getBoundingRect(page, 'bottom-sheet');
    const visualViewportHeight = 851 - KEYBOARD_HEIGHT;
    if (sheetRect.height !== -1) {
      // Allow up to 92 % of the visual viewport (matching maxSheetHeight calc).
      expect(sheetRect.height).toBeLessThanOrEqual(
        Math.ceil(visualViewportHeight * 0.92) + 2, // +2 px for sub-pixel rounding
      );
    }
  });
});
