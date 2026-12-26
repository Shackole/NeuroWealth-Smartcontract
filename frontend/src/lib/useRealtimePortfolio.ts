'use client';

import { useState, useEffect, useCallback, useRef } from 'react';

interface PortfolioEvent {
  type: 'deposit' | 'withdrawal' | 'rebalance' | 'yield';
  amount?: string;
  asset?: string;
  timestamp: number;
  ledger?: number;
  txHash?: string;
}

interface PortfolioState {
  balance: {
    idle: number;
    deployed: number;
    total: number;
  };
  yieldAccrual: {
    rate: number;
    earned24h: number;
    earnedTotal: number;
  };
  lastUpdate: number;
  isConnected: boolean;
  connectionType: 'websocket' | 'polling' | 'disconnected';
}

interface UseRealtimePortfolioOptions {
  wsUrl?: string;
  pollIntervalMs?: number;
  contractId?: string;
  accountAddress?: string;
  network?: 'testnet' | 'mainnet' | 'unknown';
}

const DEFAULT_POLL_INTERVAL = 10000;

/** Normalises server timestamps so second- and millisecond-precision clocks compare consistently. */
function normalizeServerTimestamp(timestamp: unknown): number {
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) {
    return Date.now();
  }
  return timestamp < 1e12 ? timestamp * 1000 : timestamp;
}

export function useRealtimePortfolio(options: UseRealtimePortfolioOptions = {}) {
  const {
    wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001',
    pollIntervalMs = DEFAULT_POLL_INTERVAL,
    contractId,
    accountAddress,
    network = 'unknown',
  } = options;

  const [state, setState] = useState<PortfolioState>({
    balance: { idle: 0, deployed: 0, total: 0 },
    yieldAccrual: { rate: 0, earned24h: 0, earnedTotal: 0 },
    lastUpdate: Date.now(),
    isConnected: false,
    connectionType: 'disconnected',
  });

  const [events, setEvents] = useState<PortfolioEvent[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttempts = useRef(0);
  const contextGeneration = useRef(0);
  /** Newest server timestamp whose portfolio snapshot has already been applied. */
  const lastAppliedServerUpdate = useRef(0);
  const portfolioContext = `${network}:${accountAddress ?? ''}:${contractId ?? ''}`;
  const activePortfolioContext = useRef(portfolioContext);
  const isContextCurrent = activePortfolioContext.current === portfolioContext;

  const addEvent = useCallback((event: PortfolioEvent) => {
    setEvents(prev => {
      // After a reconnect the server replays events the browser may have
      // already applied, so reconcile by txHash/ledger before appending.
      const isReplay = prev.some(existing =>
        (event.txHash !== undefined && existing.txHash === event.txHash) ||
        (event.ledger !== undefined && existing.ledger === event.ledger),
      );
      if (isReplay) return prev;
      return [event, ...prev].slice(0, 100);
    });
  }, []);

  /**
   * Applies a portfolio snapshot only when it is at least as fresh as the
   * newest update already applied, so out-of-order or replayed websocket
   * payloads cannot roll a recovered balance back to a stale value.
   */
  const applyPortfolioSnapshot = useCallback((data: {
    balance?: PortfolioState['balance'];
    yield?: PortfolioState['yieldAccrual'];
    timestamp?: unknown;
  }) => {
    const serverTimestamp = normalizeServerTimestamp(data?.timestamp);
    if (serverTimestamp < lastAppliedServerUpdate.current) return;
    lastAppliedServerUpdate.current = serverTimestamp;

    setState(prev => ({
      ...prev,
      balance: data?.balance || prev.balance,
      yieldAccrual: data?.yield || prev.yieldAccrual,
      lastUpdate: Date.now(),
    }));
  }, []);

  /** Fetches the authoritative snapshot for the active account/network. */
  const fetchPortfolioSnapshot = useCallback(async (generation: number) => {
    try {
      const params = new URLSearchParams();
      if (contractId) params.set('contractId', contractId);
      if (accountAddress) params.set('address', accountAddress);
      params.set('network', network);

      const response = await fetch(`/api/portfolio?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to fetch portfolio');

      const data = await response.json();
      if (generation !== contextGeneration.current) return;
      applyPortfolioSnapshot(data);
    } catch (error) {
      console.error('[Realtime] Snapshot revalidation error:', error);
    }
  }, [contractId, accountAddress, network, applyPortfolioSnapshot]);

  const stopPolling = useCallback(() => {
    if (!pollRef.current) return;
    clearInterval(pollRef.current);
    pollRef.current = null;
  }, []);

  const startPolling = useCallback(() => {
    if (pollRef.current) return;
    const generation = contextGeneration.current;

    console.log('[Realtime] Falling back to polling');
    setState(prev => ({ ...prev, isConnected: true, connectionType: 'polling' }));

    pollRef.current = setInterval(() => {
      void fetchPortfolioSnapshot(generation);
    }, pollIntervalMs);
    void fetchPortfolioSnapshot(generation);
  }, [pollIntervalMs, fetchPortfolioSnapshot]);

  const connectWebSocket = useCallback(() => {
    // A socket that is already open or still connecting owns the active
    // subscription; repeated reconnect signals must not spawn a parallel one.
    const activeSocket = wsRef.current;
    if (
      activeSocket &&
      (activeSocket.readyState === WebSocket.OPEN ||
        activeSocket.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    const generation = contextGeneration.current;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (generation !== contextGeneration.current || wsRef.current !== ws) return;
        console.log('[Realtime] WebSocket connected');
        reconnectAttempts.current = 0;
        setState(prev => ({ ...prev, isConnected: true, connectionType: 'websocket' }));

        // The websocket may have missed updates during the outage, so the
        // subscription is resubscribed and the account snapshot is refetched.
        if (contractId) {
          ws.send(JSON.stringify({ action: 'subscribe', contractId, network }));
        }
        if (accountAddress) {
          ws.send(JSON.stringify({ action: 'subscribe_account', address: accountAddress, network }));
        }
        stopPolling();
        void fetchPortfolioSnapshot(generation);
      };

      ws.onmessage = (event) => {
        if (generation !== contextGeneration.current || wsRef.current !== ws) return;
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'portfolio_update') {
            applyPortfolioSnapshot({
              balance: data.balance,
              yield: data.yield,
              timestamp: data.timestamp,
            });
          } else if (data.type === 'vault_event') {
            addEvent({
              type: data.eventType,
              amount: data.amount,
              asset: data.asset,
              timestamp: Date.now(),
              ledger: data.ledger,
              txHash: data.txHash,
            });
          }
        } catch (e) {
          console.error('[Realtime] Failed to parse message:', e);
        }
      };

      ws.onclose = () => {
        if (generation !== contextGeneration.current || wsRef.current !== ws) return;
        console.log('[Realtime] WebSocket disconnected');
        setState(prev => ({ ...prev, isConnected: false, connectionType: 'disconnected' }));

        const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30000);
        reconnectAttempts.current++;
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
        }
        reconnectTimeoutRef.current = setTimeout(connectWebSocket, delay);
      };

      ws.onerror = (error) => {
        if (generation !== contextGeneration.current || wsRef.current !== ws) return;
        console.error('[Realtime] WebSocket error:', error);
        ws.close();
      };
    } catch (error) {
      console.error('[Realtime] Failed to connect WebSocket:', error);
      startPolling();
    }
  }, [wsUrl, contractId, accountAddress, network, addEvent, applyPortfolioSnapshot, fetchPortfolioSnapshot, stopPolling, startPolling]);

  const resetPortfolioState = useCallback(() => {
    lastAppliedServerUpdate.current = 0;
    setState({
      balance: { idle: 0, deployed: 0, total: 0 },
      yieldAccrual: { rate: 0, earned24h: 0, earnedTotal: 0 },
      lastUpdate: Date.now(),
      isConnected: false,
      connectionType: 'disconnected',
    });
    setEvents([]);
  }, []);

  const disconnect = useCallback(() => {
    contextGeneration.current += 1;
    if (wsRef.current) {
      const socket = wsRef.current;
      wsRef.current = null;
      socket.close();
    }
    stopPolling();
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    reconnectAttempts.current = 0;
    resetPortfolioState();
  }, [stopPolling, resetPortfolioState]);

  useEffect(() => {
    activePortfolioContext.current = portfolioContext;
    contextGeneration.current += 1;
    resetPortfolioState();
    connectWebSocket();
    return disconnect;
  }, [connectWebSocket, disconnect, portfolioContext, resetPortfolioState]);

  return {
    ...(isContextCurrent ? state : {
      balance: { idle: 0, deployed: 0, total: 0 },
      yieldAccrual: { rate: 0, earned24h: 0, earnedTotal: 0 },
      lastUpdate: Date.now(),
      isConnected: false,
      connectionType: 'disconnected' as const,
    }),
    events: isContextCurrent ? events : [],
    disconnect,
    reconnect: () => { if (accountAddress && network !== 'unknown') connectWebSocket(); },
  };
}
