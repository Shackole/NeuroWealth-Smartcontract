import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useRealtimePortfolio } from '../useRealtimePortfolio';

/**
 * Component regression tests for realtime portfolio recovery (#974).
 *
 * They drive the hook with a controllable WebSocket mock so the suite can
 * simulate a websocket outage followed by a reconnect without a browser or a
 * live realtime server. See frontend/docs/REALTIME_PORTFOLIO_TESTS.md for how
 * to run them.
 */

type MockSocketMessage = Record<string, unknown>;

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  static get mostRecent(): MockWebSocket {
    return MockWebSocket.instances[MockWebSocket.instances.length - 1];
  }

  url: string;
  readyState = MockWebSocket.CONNECTING;
  sentMessages: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: ((error: unknown) => void) | null = null;

  constructor(url: string) {
    this.url = url;
    MockWebSocket.instances.push(this);
  }

  send(message: string) {
    this.sentMessages.push(message);
  }

  close() {
    this.readyState = MockWebSocket.CLOSED;
  }

  // Test harness helpers.
  simulateOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.();
  }

  simulateServerMessage(payload: MockSocketMessage) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }

  simulateOutage() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}

const subscribeMessages = (socket: MockWebSocket) =>
  socket.sentMessages
    .map(raw => JSON.parse(raw) as MockSocketMessage)
    .filter(message => String(message.action).startsWith('subscribe'));

const portfolioSnapshot = (total: number, timestamp: number) => ({
  balance: { idle: total / 2, deployed: total / 2, total },
  yield: { rate: 5, earned24h: 1, earnedTotal: total / 10 },
  timestamp,
});

describe('useRealtimePortfolio reconnect recovery', () => {
  const originalWebSocket = global.WebSocket;
  let fetchMock: jest.Mock;

  beforeEach(() => {
    MockWebSocket.instances = [];
    (global as any).WebSocket = MockWebSocket;
    fetchMock = jest.fn();
    (global as any).fetch = fetchMock;
  });

  afterEach(() => {
    (global as any).WebSocket = originalWebSocket;
    (global as any).fetch = undefined;
    jest.restoreAllMocks();
  });

  it('recovers a balance missed during a websocket outage without reloading', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => portfolioSnapshot(100, 1_000),
    });

    const { result } = renderHook(() =>
      useRealtimePortfolio({ accountAddress: 'GACCOUNTONE', network: 'testnet' }),
    );

    const firstSocket = MockWebSocket.mostRecent;
    act(() => firstSocket.simulateOpen());

    await waitFor(() => expect(result.current.balance.total).toBe(100));
    expect(result.current.isConnected).toBe(true);

    // Push a live update, then drop the connection.
    act(() =>
      firstSocket.simulateServerMessage({
        type: 'portfolio_update',
        ...portfolioSnapshot(120, 2_000),
      }),
    );
    await waitFor(() => expect(result.current.balance.total).toBe(120));

    // While disconnected the vault balance changes; the browser never sees it.
    act(() => firstSocket.simulateOutage());
    expect(result.current.isConnected).toBe(false);

    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => portfolioSnapshot(250, 3_000),
    });

    act(() => result.current.reconnect());
    const recoveredSocket = MockWebSocket.mostRecent;
    expect(recoveredSocket).not.toBe(firstSocket);
    act(() => recoveredSocket.simulateOpen());

    // The missed balance appears on the same mounted hook, no reload needed.
    await waitFor(() => expect(result.current.balance.total).toBe(250));
    expect(result.current.isConnected).toBe(true);

    const requestUrl = new URL(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][0], 'http://localhost');
    expect(requestUrl.searchParams.get('address')).toBe('GACCOUNTONE');
    expect(requestUrl.searchParams.get('network')).toBe('testnet');
  });

  it('does not create parallel subscriptions for repeated reconnect signals', () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => portfolioSnapshot(100, 1_000),
    });

    const { result } = renderHook(() =>
      useRealtimePortfolio({ contractId: 'CONTRACTONE', accountAddress: 'GACCOUNTONE', network: 'testnet' }),
    );

    expect(MockWebSocket.instances).toHaveLength(1);
    const socket = MockWebSocket.mostRecent;

    // Reconnect signalled while the existing socket is still connecting.
    act(() => result.current.reconnect());
    act(() => result.current.reconnect());
    expect(MockWebSocket.instances).toHaveLength(1);

    // Reconnect signalled while the existing socket is already open.
    act(() => socket.simulateOpen());
    act(() => result.current.reconnect());
    act(() => result.current.reconnect());
    expect(MockWebSocket.instances).toHaveLength(1);

    // Exactly one subscription handshake for the contract and the account.
    const subscriptions = subscribeMessages(socket);
    expect(subscriptions).toHaveLength(2);
    expect(subscriptions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'subscribe', contractId: 'CONTRACTONE' }),
        expect.objectContaining({ action: 'subscribe_account', address: 'GACCOUNTONE' }),
      ]),
    );
  });

  it('reconciles incoming updates by freshness after recovery', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => portfolioSnapshot(300, 4_000),
    });

    const { result } = renderHook(() =>
      useRealtimePortfolio({ accountAddress: 'GACCOUNTONE', network: 'testnet' }),
    );

    const socket = MockWebSocket.mostRecent;
    act(() => socket.simulateOpen());
    await waitFor(() => expect(result.current.balance.total).toBe(300));

    // A replayed pre-outage update must not roll the recovered balance back.
    act(() =>
      socket.simulateServerMessage({
        type: 'portfolio_update',
        ...portfolioSnapshot(90, 2_000),
      }),
    );
    expect(result.current.balance.total).toBe(300);

    // A newer update still applies.
    act(() =>
      socket.simulateServerMessage({
        type: 'portfolio_update',
        ...portfolioSnapshot(310, 5_000),
      }),
    );
    await waitFor(() => expect(result.current.balance.total).toBe(310));
  });
});
