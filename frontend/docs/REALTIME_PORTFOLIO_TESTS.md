# Realtime Portfolio Reconnect Tests (#974)

Regression coverage for `frontend/src/lib/useRealtimePortfolio.ts`. The hook owns
the browser's realtime portfolio subscription, so the tests simulate a websocket
outage and recovery at the component level instead of requiring a live realtime
server or a full browser session.

## What is covered

`frontend/src/lib/__tests__/useRealtimePortfolio.test.tsx` replaces the global
`WebSocket` with a controllable mock and stubs `fetch`, then asserts the three
scenarios from the issue:

1. **Missed balances appear without a reload.** The hook connects, receives a
   live update, the socket drops, and the vault balance changes while the
   browser is disconnected. When the subscription recovers, the hook resubscribes
   and refetches `/api/portfolio?address=<account>&network=<network>`. The new
   balance appears on the same mounted hook instance, and the test also checks
   that the revalidation request targets the active account and network.
2. **Repeated reconnect signals stay single-subscription.** `reconnect()` is
   called while a socket is still `CONNECTING` and again while one is already
   `OPEN`. Exactly one `WebSocket` instance exists and exactly one subscribe
   handshake per contract/account is sent to that socket.
3. **Updates reconcile by freshness.** After recovery, a replayed
   `portfolio_update` carrying an older server timestamp cannot roll the
   recovered balance back, while a newer update still applies.

## How to run

The suite runs with Jest (jsdom) configured by `frontend/jest.config.js`:

```bash
cd frontend
npm install          # installs jest, testing-library, msw, swr, zustand
npm test             # all frontend unit/component tests
npm test -- useRealtimePortfolio   # only the realtime reconnect regression
npm run test:watch                  # watch mode while iterating
```

The tests need no running frontend, websocket server, or Stellar network:
everything realtime is driven through the in-test socket mock, and `/api/portfolio`
is served by the stubbed `fetch` implementation.
