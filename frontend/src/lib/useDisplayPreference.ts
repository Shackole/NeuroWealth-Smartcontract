'use client';

import { useEffect, useState } from 'react';

const choices = {
  range: ['1D', '7D', '1M', '3M', 'All'],
  currency: ['USDC', 'USD'],
} as const;

type Choice<K extends keyof typeof choices> = typeof choices[K][number];

export function useDisplayPreference<K extends keyof typeof choices>(key: K, fallback: Choice<K>) {
  const [value, setValue] = useState<Choice<K>>(fallback);
  const storageKey = `neurowealth.display.${key}`;

  useEffect(() => {
    try {
      const stored = localStorage.getItem(storageKey);
      if (choices[key].some(option => option === stored)) setValue(stored as Choice<K>);
    } catch {
      // Storage can be disabled by browser policy.
    }
  }, [key, storageKey]);

  function select(next: string) {
    if (!choices[key].some(option => option === next)) return;
    setValue(next as Choice<K>);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Keep the in-memory selection if storage is full or blocked.
    }
  }

  return [value, select, choices[key]] as const;
}
