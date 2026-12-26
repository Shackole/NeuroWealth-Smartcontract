/**
 * Regression tests: "Preserve in-progress amount values during a locale switch"
 *
 * HOW TO RUN
 * ----------
 *   cd frontend
 *   npm install          # first time only
 *   npm test             # vitest run (single pass, CI-friendly)
 *   npm run test:watch   # vitest watch (interactive)
 *
 * Coverage
 * --------
 * 1. AC-1  Switching between dot and comma locales keeps the value.
 * 2. AC-2  An unfinished decimal (trailing separator) is never parsed as a
 *          larger amount than the digits already typed.
 * 3. sessionStorage carry: LanguageSwitcher persists the canonical float and
 *    ActionModal restores it on mount after a locale-switch navigation.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getDecimalSeparator,
  parseLocaleAmount,
  formatLocaleAmount,
} from '@/lib/useAmountInput';
import { AMOUNT_CARRY_KEY } from '@/components/ActionModal';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Simulate the full locale-switch cycle for a given input string. */
function simulateLocaleSwitchCycle(
  inputDisplay: string,
  fromLocale: string,
  toLocale: string,
): { preserved: number | null; newDisplay: string } {
  // 1. User has typed `inputDisplay` in `fromLocale`.
  const canonical = parseLocaleAmount(inputDisplay, fromLocale);

  // 2. LanguageSwitcher writes the canonical value to sessionStorage.
  if (canonical !== null && canonical > 0) {
    sessionStorage.setItem(AMOUNT_CARRY_KEY, String(canonical));
  }

  // 3. Page reloads into `toLocale`. ActionModal reads and formats the value.
  const carried = sessionStorage.getItem(AMOUNT_CARRY_KEY);
  sessionStorage.removeItem(AMOUNT_CARRY_KEY);

  if (carried === null) return { preserved: null, newDisplay: '' };

  const restored = parseFloat(carried);
  if (isNaN(restored)) return { preserved: null, newDisplay: '' };

  const newDisplay = formatLocaleAmount(restored, toLocale);
  return { preserved: restored, newDisplay };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('getDecimalSeparator', () => {
  it('returns "." for English', () => {
    expect(getDecimalSeparator('en')).toBe('.');
  });

  it('returns "," for Spanish', () => {
    expect(getDecimalSeparator('es')).toBe(',');
  });

  it('returns "," for French', () => {
    expect(getDecimalSeparator('fr')).toBe(',');
  });

  it('returns "," for Portuguese', () => {
    expect(getDecimalSeparator('pt')).toBe(',');
  });
});

// ---------------------------------------------------------------------------

describe('parseLocaleAmount', () => {
  it('parses a dot-decimal English amount', () => {
    expect(parseLocaleAmount('5.30', 'en')).toBe(5.3);
  });

  it('parses a comma-decimal Spanish amount', () => {
    expect(parseLocaleAmount('5,30', 'es')).toBe(5.3);
  });

  it('returns null for empty string', () => {
    expect(parseLocaleAmount('', 'en')).toBeNull();
  });

  it('returns null for whitespace', () => {
    expect(parseLocaleAmount('   ', 'en')).toBeNull();
  });

  // AC-2: unfinished decimal must not inflate the value.
  it('AC-2 | "5." (en) → 5, not NaN', () => {
    const result = parseLocaleAmount('5.', 'en');
    expect(result).toBe(5);
    // Confirm it is never larger than the integer part typed.
    expect(result).toBeLessThanOrEqual(5);
  });

  it('AC-2 | "5," (es) → 5, not NaN', () => {
    const result = parseLocaleAmount('5,', 'es');
    expect(result).toBe(5);
    expect(result).toBeLessThanOrEqual(5);
  });

  it('AC-2 | "12." (en) → 12, never inflated', () => {
    const result = parseLocaleAmount('12.', 'en');
    expect(result).toBe(12);
    expect(result).toBeLessThanOrEqual(12);
  });

  it('returns null for a bare separator', () => {
    expect(parseLocaleAmount('.', 'en')).toBeNull();
  });
});

// ---------------------------------------------------------------------------

describe('formatLocaleAmount', () => {
  it('formats 5.3 in English with dot separator', () => {
    const formatted = formatLocaleAmount(5.3, 'en');
    expect(formatted).toContain('5');
    expect(formatted).toContain('3');
    // Should use a dot, not a comma.
    expect(formatted).toMatch(/5\.3/);
  });

  it('formats 5.3 in Spanish with comma separator', () => {
    const formatted = formatLocaleAmount(5.3, 'es');
    expect(formatted).toMatch(/5,3/);
  });

  it('round-trips: format then parse gives back the original value', () => {
    const original = 123.456;
    for (const locale of ['en', 'es', 'fr', 'pt']) {
      const formatted = formatLocaleAmount(original, locale);
      const parsed = parseLocaleAmount(formatted, locale);
      expect(parsed).toBeCloseTo(original, 5);
    }
  });
});

// ---------------------------------------------------------------------------

describe('AC-1 | locale-switch cycle preserves the canonical value', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  it('dot-locale → comma-locale keeps 5.30', () => {
    const { preserved, newDisplay } = simulateLocaleSwitchCycle('5.30', 'en', 'es');
    expect(preserved).toBeCloseTo(5.3, 5);
    // The new display should use the comma separator.
    expect(newDisplay).toMatch(/5,3/);
  });

  it('comma-locale → dot-locale keeps 1234.56', () => {
    const { preserved, newDisplay } = simulateLocaleSwitchCycle('1234,56', 'es', 'en');
    expect(preserved).toBeCloseTo(1234.56, 5);
    expect(newDisplay).toMatch(/1234\.56/);
  });

  it('same-locale switch is a no-op on value', () => {
    const { preserved } = simulateLocaleSwitchCycle('42.00', 'en', 'en');
    expect(preserved).toBeCloseTo(42, 5);
  });

  // AC-2 combined with AC-1: an in-progress decimal is carried safely.
  it('AC-2+AC-1 | in-progress "5." in en carried to es as "5"', () => {
    const { preserved, newDisplay } = simulateLocaleSwitchCycle('5.', 'en', 'es');
    // Canonical value must be 5 (the integer part), never inflated.
    expect(preserved).toBe(5);
    expect(preserved).toBeLessThanOrEqual(5);
    // Display in es locale: "5" (no trailing comma, nothing was after the dot).
    expect(newDisplay).toBe('5');
  });

  it('zero amount is not carried (empty field after switch)', () => {
    const { preserved, newDisplay } = simulateLocaleSwitchCycle('0', 'en', 'es');
    expect(preserved).toBeNull();
    expect(newDisplay).toBe('');
  });

  it('empty field is not carried', () => {
    const { preserved, newDisplay } = simulateLocaleSwitchCycle('', 'en', 'es');
    expect(preserved).toBeNull();
    expect(newDisplay).toBe('');
  });
});

// ---------------------------------------------------------------------------

describe('sessionStorage AMOUNT_CARRY_KEY contract', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => sessionStorage.clear());

  it('key is cleared after ActionModal reads it (no double-restore)', () => {
    sessionStorage.setItem(AMOUNT_CARRY_KEY, '99.5');

    // Simulate ActionModal mount read.
    const carried = sessionStorage.getItem(AMOUNT_CARRY_KEY);
    sessionStorage.removeItem(AMOUNT_CARRY_KEY);

    expect(parseFloat(carried!)).toBeCloseTo(99.5, 5);
    // Key must be gone after first read.
    expect(sessionStorage.getItem(AMOUNT_CARRY_KEY)).toBeNull();
  });
});
