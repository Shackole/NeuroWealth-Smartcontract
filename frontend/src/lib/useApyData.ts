'use client';

import { useEffect, useState } from 'react';
import type { ApyData } from '@/app/api/apy/route';

/** How often re-fetches APY data (5 minutes = 300 000 ms) */
const REFRESH_INTERVAL_MS = 300_000;

async function fetcher(url: string, signal: AbortSignal): Promise<ApyData> {
  const res = await fetch(url, { signal, cache: 'no-store' });
  if (!res.ok || res.headers.get('X-APY-Source') === 'fallback-cache') {
    throw new Error(`APY fetch failed: ${res.status}`);
  }
  return res.json();
}

export interface UseApyDataResult {
  /** Blend protocol APY (percentage) */
  blend: number;
  /** DEX liquidity pool APY (percentage) */
  dex: number;
  /** Currently active vault APY (percentage) */
  current: number;
  /** ISO-8601 timestamp of when the data was last refreshed */
  updatedAt: string | null;
  /** True while the first fetch is in-flight */
  isLoading: boolean;
  /** True when is re-validating in the background */
  isValidating: boolean;
  /** Network or parse error, if any */
  error: Error | null;
  /** Manually trigger an immediate re-fetch */
  refresh: () => void;
}

const DEFAULT_APY: Omit<ApyData, 'updatedAt'> = {
  blend: 5.2,
  dex: 9.1,
  current: 8.4,
};

interface Snapshot {
  url: string;
  data?: ApyData;
  error?: Error;
  pending: boolean;
}

export function useApyData(network = 'unknown', strategy = 'all'): UseApyDataResult {
  const url = '/api/apy?' + new URLSearchParams({ network, strategy });
  const [revision, retry] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>({ url, pending: true });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;

    async function request(attempt = 0) {
      if (signal.aborted) return;
      setSnapshot(previous => ({
        url, pending: true, data: previous.url === url ? previous.data : undefined,
      }));
      try {
        const data = await fetcher(url, signal);
        if (signal.aborted) return;
        if (![data.current, data.blend, data.dex].every(Number.isFinite) ||
            !Number.isFinite(Date.parse(data.updatedAt))) throw new Error('Invalid APY response');
        setSnapshot({ url, data, pending: false });
        timer = setTimeout(() => request(), REFRESH_INTERVAL_MS);
      } catch (cause) {
        if (signal.aborted) return;
        if (attempt < 2) {
          timer = setTimeout(() => request(attempt + 1), 1000 * 2 ** attempt);
          return;
        }
        const error = cause instanceof Error ? cause : new Error('APY unavailable');
        setSnapshot(previous => ({ ...previous, pending: false, error }));
      }
    }

    void request();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [url, revision]);

  const { data, pending, error }: Snapshot = snapshot.url === url ? snapshot : { url, pending: true };
  return {
    blend: data?.blend ?? DEFAULT_APY.blend,
    dex: data?.dex ?? DEFAULT_APY.dex,
    current: data?.current ?? DEFAULT_APY.current,
    updatedAt: data?.updatedAt ?? null,
    isLoading: pending && !data,
    isValidating: pending,
    error: error ?? null,
    refresh: () => retry(value => value + 1),
  };
}
