'use client';

import { useEffect, useState } from 'react';
import type { ApyData } from '@/app/api/apy/route';

const REFRESH_INTERVAL_MS = 300_000;
const DEFAULT_APY: Omit<ApyData, 'updatedAt'> = {
  blend: 5.2,
  dex: 9.1,
  current: 8.4,
};

interface Snapshot {
  data?: ApyData;
  error?: Error;
  pending: boolean;
}

export interface UseApyDataResult {
  blend: number;
  dex: number;
  current: number;
  updatedAt: string | null;
  isLoading: boolean;
  isValidating: boolean;
  error: Error | null;
  refresh: () => void;
}

async function fetchApy(signal: AbortSignal): Promise<ApyData> {
  const response = await fetch('/api/apy', { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`APY fetch failed: ${response.status}`);
  if (response.headers.get('X-Data-Freshness') === 'stale') {
    throw new Error('APY data is stale; keeping the last verified value.');
  }
  const data = await response.json() as ApyData;
  if (![data.blend, data.dex, data.current].every(Number.isFinite) ||
      !Number.isFinite(Date.parse(data.updatedAt))) {
    throw new Error('Invalid APY response');
  }
  return data;
}

/** Keeps the last verified APY visible, cancels obsolete requests, and retries transient failures. */
export function useApyData(): UseApyDataResult {
  const [revision, refresh] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>({ pending: true });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function request(attempt = 0) {
      setSnapshot(previous => ({ ...previous, pending: true, error: undefined }));
      try {
        const data = await fetchApy(signal);
        if (!active || signal.aborted) return;
        setSnapshot({ data, pending: false });
        timer = setTimeout(() => { void request(); }, REFRESH_INTERVAL_MS);
      } catch (cause) {
        if (!active || signal.aborted) return;
        if (attempt < 2) {
          timer = setTimeout(() => { void request(attempt + 1); }, 1000 * 2 ** attempt);
          return;
        }
        const error = cause instanceof Error ? cause : new Error('APY unavailable');
        setSnapshot(previous => ({ ...previous, pending: false, error }));
      }
    }

    void request();
    return () => {
      active = false;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [revision]);

  return {
    blend: snapshot.data?.blend ?? DEFAULT_APY.blend,
    dex: snapshot.data?.dex ?? DEFAULT_APY.dex,
    current: snapshot.data?.current ?? DEFAULT_APY.current,
    updatedAt: snapshot.data?.updatedAt ?? null,
    isLoading: snapshot.pending && !snapshot.data,
    isValidating: snapshot.pending,
    error: snapshot.error ?? null,
    refresh: () => refresh(value => value + 1),
  };
}
