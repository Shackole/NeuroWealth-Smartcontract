'use client';

import { useState, useEffect, useRef } from 'react';

import { useWalletStore } from './walletStore';
import { readVaultBalance } from './vaultHelpers';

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
  lastUpdate: number | null;
  isStale: boolean;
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

const empty: PortfolioState = {
  balance: { idle: 0, deployed: 0, total: 0 },
  yieldAccrual: { rate: 0, earned24h: 0, earnedTotal: 0 },
  lastUpdate: null,
  isStale: true,
  isConnected: false,
  connectionType: 'disconnected',
};

export function useRealtimePortfolio(options: UseRealtimePortfolioOptions = {}) {
  const walletNetwork = useWalletStore(state => state.network);
  const {
    wsUrl = process.env.NEXT_PUBLIC_WS_URL,
    pollIntervalMs = DEFAULT_POLL_INTERVAL,
    contractId,
    accountAddress,
    network = walletNetwork,
  } = options;
  const scope = JSON.stringify([network, accountAddress, contractId]);
  const [snapshot, setSnapshot] = useState({ scope, ...empty, events: [] as PortfolioEvent[] });
  const [enabled, setEnabled] = useState(true);
  const refresh = useRef<() => void>(() => {});

  useEffect(() => {
    setSnapshot(prev => prev.scope === scope
      ? { ...prev, isStale: true, isConnected: false, connectionType: 'disconnected' }
      : { scope, ...empty, events: [] });
    if (!enabled || !accountAddress) return;

    let active = true;
    let reading = false;
    let generation = 0;
    let offline = !navigator.onLine;
    let socket: WebSocket | undefined;
    let reconnectTimer: ReturnType<typeof setTimeout>;
    let poll: ReturnType<typeof setTimeout>;

    function stale() {
      setSnapshot(prev => ({ ...prev, isStale: true, isConnected: false, connectionType: 'disconnected' }));
    }

    async function read() {
      if (!active || reading || offline || !accountAddress) return;
      reading = true;
      const request = generation;
      clearTimeout(poll);
      try {
        const total = await readVaultBalance(accountAddress, network, contractId);
        if (!active || offline || request !== generation) return;
        const lastUpdate = Date.now();
        const streaming = socket?.readyState === 1;
        setSnapshot(prev => ({
          ...prev, balance: { ...prev.balance, total }, lastUpdate,
          isStale: false, isConnected: true, connectionType: streaming ? 'websocket' : 'polling',
        }));
      } catch {
        if (active && request === generation) stale();
      } finally {
        if (request === generation) {
          reading = false;
          if (active && !offline) poll = setTimeout(read, pollIntervalMs);
        }
      }
    }

    function connect(refreshOnOpen = false) {
      if (!active || !wsUrl || offline || socket) return;
      try {
        const ws = new WebSocket(wsUrl);
        socket = ws;
        ws.onopen = () => {
          if (socket !== ws) return;
          if (contractId) ws.send(JSON.stringify({ action: 'subscribe', contractId, network }));
          ws.send(JSON.stringify({ action: 'subscribe_account', address: accountAddress, network }));
          if (refreshOnOpen) void read();
        };
        ws.onmessage = event => {
          if (socket !== ws) return;
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'vault_event') {
              const item = { ...data, type: data.eventType, timestamp: Date.now() };
              setSnapshot(prev => ({ ...prev, events: [item, ...prev.events].slice(0, 100) }));
            }
            // A notification alone cannot attest to a successful ledger read.
            if (data.type === 'portfolio_update' || data.type === 'vault_event') void read();
          } catch {
            stale();
          }
        };
        ws.onerror = () => ws.close();
        ws.onclose = () => {
          if (socket !== ws) return;
          socket = undefined;
          stale();
          reconnectTimer = setTimeout(() => connect(true), 3000);
        };
      } catch {
        void read();
      }
    }

    function lostConnection() {
      offline = true;
      generation++;
      reading = false;
      clearTimeout(poll);
      clearTimeout(reconnectTimer);
      socket?.close();
      socket = undefined;
      stale();
    }

    function online() {
      if (!offline) return;
      offline = false;
      connect();
      void read();
    }

    refresh.current = read;
    window.addEventListener('offline', lostConnection);
    window.addEventListener('online', online);
    connect();
    void read();
    return () => {
      active = false;
      clearTimeout(poll);
      clearTimeout(reconnectTimer);
      socket?.close();
      socket = undefined;
      window.removeEventListener('offline', lostConnection);
      window.removeEventListener('online', online);
    };
  }, [scope, accountAddress, network, contractId, enabled, pollIntervalMs, wsUrl]);

  return {
    ...(snapshot.scope === scope ? snapshot : { ...empty, events: [] }),
    network,
    disconnect: () => setEnabled(false),
    reconnect: () => enabled ? refresh.current() : setEnabled(true),
  };
}
