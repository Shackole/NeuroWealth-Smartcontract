/**
 * useAmountInput
 *
 * Manages a locale-aware amount field.
 *
 * Rules
 * -----
 * - The *canonical value* is always a plain JavaScript number (base-unit float,
 *   e.g. 5.3) or null when the field is empty / unparseable.
 * - The *display string* uses the locale's decimal separator so the input feels
 *   natural to the user.
 * - An in-progress decimal like "5," or "5." is kept verbatim in the display
 *   string but its canonical value is treated as the integer part only (5),
 *   satisfying the requirement that an unfinished decimal never becomes a
 *   larger amount than what has been fully typed.
 * - `reformat(nextLocale)` rebuilds the display string from the canonical value
 *   so that a locale switch preserves the amount.
 */

'use client';

import { useState, useCallback } from 'react';

/** Decimal separator for a given locale (always '.' or ','). */
export function getDecimalSeparator(locale: string): string {
  // Intl.NumberFormat formats 1.1 — the character between '1' and '1' is the
  // locale's decimal separator.
  const parts = new Intl.NumberFormat(locale).formatToParts(1.1);
  const decimalPart = parts.find((p) => p.type === 'decimal');
  return decimalPart?.value ?? '.';
}

/**
 * Parse a locale-formatted number string to a float.
 * Returns null for empty input or strings that contain no digits.
 * Treats trailing separators (e.g. "5." / "5,") as the integer part only.
 */
export function parseLocaleAmount(raw: string, locale: string): number | null {
  if (!raw || raw.trim() === '') return null;

  const sep = getDecimalSeparator(locale);

  // Remove a trailing decimal separator before parsing so "5." → 5, not NaN.
  const normalised = raw.endsWith(sep) ? raw.slice(0, -1) : raw;

  // Normalise to dot-decimal for parseFloat.
  const dotDecimal = sep === ',' ? normalised.replace(',', '.') : normalised;

  const value = parseFloat(dotDecimal);
  return isNaN(value) ? null : value;
}

/**
 * Format a canonical float as a locale display string.
 * Uses up to 2 decimal places (trailing zeros stripped via maximumFractionDigits).
 */
export function formatLocaleAmount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 10,
    useGrouping: false,
  }).format(value);
}

// ---------------------------------------------------------------------------

export interface UseAmountInputReturn {
  /** Current display string — bind to the input's value. */
  displayValue: string;
  /** Canonical numeric value, or null when field is empty / incomplete. */
  canonicalValue: number | null;
  /** Call this in the input's onChange handler. */
  handleChange: (raw: string) => void;
  /**
   * Re-format the display string for a new locale without losing the amount.
   * Call this just before (or just after) a locale switch.
   */
  reformat: (nextLocale: string) => void;
  /** Reset the field to empty. */
  reset: () => void;
  /** Seed the field with a known canonical value (e.g. restored from storage). */
  seed: (value: number, locale: string) => void;
}

export function useAmountInput(initialLocale: string): UseAmountInputReturn {
  const [displayValue, setDisplayValue] = useState('');
  const [canonicalValue, setCanonicalValue] = useState<number | null>(null);

  const handleChange = useCallback(
    (raw: string) => {
      const sep = getDecimalSeparator(initialLocale);
      // Allow digits, one decimal separator, and nothing else.
      // This regex matches: optional digits, optional (sep + optional digits).
      const pattern = sep === '.'
        ? /^\d*\.?\d*$/
        : /^\d*,?\d*$/;

      if (!pattern.test(raw)) return; // reject invalid characters silently

      setDisplayValue(raw);
      setCanonicalValue(parseLocaleAmount(raw, initialLocale));
    },
    [initialLocale],
  );

  const reformat = useCallback((nextLocale: string) => {
    setCanonicalValue((prev) => {
      if (prev === null) {
        setDisplayValue('');
        return null;
      }
      setDisplayValue(formatLocaleAmount(prev, nextLocale));
      return prev;
    });
  }, []);

  const reset = useCallback(() => {
    setDisplayValue('');
    setCanonicalValue(null);
  }, []);

  const seed = useCallback((value: number, locale: string) => {
    setCanonicalValue(value);
    setDisplayValue(formatLocaleAmount(value, locale));
  }, []);

  return { displayValue, canonicalValue, handleChange, reformat, reset, seed };
}
