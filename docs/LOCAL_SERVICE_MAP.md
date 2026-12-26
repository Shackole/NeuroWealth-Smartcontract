# Local ports and service dependencies

Use one of the startup paths below, then check the endpoint your feature
actually calls. Commands assume a shell on the host and the repository root
unless a command changes directories. See the
[clean checkout guide](LOCAL_DEVELOPMENT.md) for credentials and teardown.

## Minimal frontend path

Start only Next.js for a local page or copy preview. Leave `AGENT_METRICS_URL`
unset and skip PostgreSQL, Redis, and the agent. Open
`http://localhost:3000/en/learn` for a content page that needs no wallet. The
[frontend package](../frontend/package.json) and [learn page](../frontend/src/app/%5Blocale%5D/learn/page.tsx)
are the sources for this path.

```bash
cd frontend
npm ci
npm run dev
```

The current [Next.js config](../frontend/next.config.js) requires
`@next/bundle-analyzer`, which is absent from the
[frontend lockfile](../frontend/package-lock.json). If the config fails with
`Cannot find module '@next/bundle-analyzer'`, make the missing dependency
available in your local checkout before starting Next.js. That startup error
occurs before a port binds.

## Agent connected to local PostgreSQL and Redis

In an agent terminal, install its dependencies, copy the agent template if
you have no local configuration, and fill in disposable values where needed.
The default database settings match the Compose services. If you change the
database credentials, use matching values in Compose and the host agent URL.

```bash
cd agent
npm ci
if [ ! -f .env.local ]; then cp .env.local.template .env.local; fi
docker compose up -d postgres redis
docker compose ps postgres redis
DOTENV_CONFIG_PATH=.env.local npm run start:dev
```

The host script runs `src/index.ts`. Set `DOTENV_CONFIG_PATH` explicitly to load
`.env.local` through `dotenv/config`. Compose supplies that file for its own
agent container. Run either the host agent or the Compose agent on port 3001.
The command above starts the host agent and only the two data containers.
[Agent script](../agent/package.json), [agent entrypoint](../agent/src/index.ts),
[local template](../agent/.env.local.template), [Compose file](../agent/docker-compose.yml).

Check the agent from a second terminal. Liveness confirms the HTTP server is
up. Readiness reports database, Redis, and Stellar RPC status and can return
503 even when the port is reachable. Leave `VAULT_CONTRACT_ID` empty for a
local HTTP and data-service check. Set a matching testnet contract and RPC
for event polling. [Health endpoints](../agent/src/health.ts),
[event listener](../agent/src/eventListener.ts).

```bash
curl --include http://localhost:3001/health/live
curl --include http://localhost:3001/health/ready
```

Start the frontend in a separate terminal using the minimal path. Its
server-side routes can target a compatible metrics or vault status server
using `AGENT_METRICS_URL` in `frontend/.env.local`. Set this only after the
backend serves the path in the table below, then restart Next.js. Running the
default agent alongside Next.js still leaves the frontend's demo values and
unknown vault status in use by default.

## Host ports and callers

| Caller or service | Default endpoint or port | What to check |
| --- | --- | --- |
| Browser → **Next.js frontend** | `http://localhost:3000` | The frontend owns this port in the minimal path. The [admin panel](../packages/admin-panel/package.json) also uses `next dev` and defaults to 3000. [Vault UI](../packages/vault-ui/vite.config.ts) explicitly requests 3000. Give concurrent UIs distinct ports. |
| **Agent** → **PostgreSQL** | `DATABASE_URL` at `localhost:5432/neurowealth` | The host uses the port published by Compose. The Compose agent uses `postgres:5432` on the container network. [Template](../agent/.env.local.template), [Compose file](../agent/docker-compose.yml). |
| **Agent** → **Redis** | `REDIS_URL=redis://localhost:6379` | The Compose agent uses `redis:6379`. RedisInsight is optional on host port 8001, mapped to its container port 5540. [Template](../agent/.env.local.template), [Compose file](../agent/docker-compose.yml). |
| Browser → Next.js `/api/stats` → **JSON metrics server** | `${AGENT_METRICS_URL}/api/metrics/snapshot` | If separately launched, `startMetricsServer` defaults to 9100 via `METRICS_PORT`. The default agent on 3001 does not launch it. The route falls back to demo data when the endpoint or expected fields are unavailable. [Stats route](../frontend/src/app/api/stats/route.ts), [JSON metrics server](../agent/src/metricsApi.ts). |
| Browser → Next.js `/api/apy` or `/api/vault/status` → **compatible backend** | `${AGENT_METRICS_URL}/apy` and `${AGENT_METRICS_URL}/api/vault/status` | Neither default agent HTTP nor the standalone metrics server provides these paths. The frontend uses fallback APY and reports vault status as unavailable when the dependencies are missing. [APY route](../frontend/src/app/api/apy/route.ts), [vault status route](../frontend/src/app/api/vault/status/route.ts). |
| Portfolio WebSocket hook → **WebSocket server** | `NEXT_PUBLIC_WS_URL`, defaults to `ws://localhost:3001` | A client default does not start a WebSocket server. The agent's host entrypoint starts HTTP only. [Portfolio hook](../frontend/src/lib/useRealtimePortfolio.ts), [agent entrypoint](../agent/src/index.ts). |
| **Prometheus** → **agent HTTP** | `http://host.docker.internal:3001/metrics` | This is the configured container-to-host scrape target. If the agent moves, edit the static target in the [Prometheus configuration](../infra/prometheus.yml) and reload Prometheus. The [monitoring Compose file](../infra/docker-compose.monitoring.yml) publishes Prometheus on 9090, Grafana on 3030, Alertmanager on 9093, and the TLS exporter on 9469. |
| **Twilio** → **WhatsApp webhook** | `PORT` defaults to 3000, `POST /api/whatsapp/webhook` | Run it on a separate port, for example `PORT=3002 npm run dev` from `whatsapp`. Point Twilio to the matching webhook URL through your development tunnel. The webhook uses Redis at 6379 by default and PostgreSQL when `DATABASE_URL` is set. [Server](../whatsapp/src/index.ts), [webhook dependencies](../whatsapp/src/webhook.ts). |

Frontend features that read the live vault can also contact Soroban RPC
directly. They use `NEXT_PUBLIC_SOROBAN_RPC_URL` and a matching network and vault
configuration. The local agent API is a separate service. See the
[frontend RPC helper](../frontend/src/lib/vaultHelpers.ts).

## Diagnose an occupied port

1. Use the port printed in the error. Inspect the listener without sending it
   a signal. These examples inspect TCP port 3000.

   ```bash
   # Linux
   ss -ltnp 'sport = :3000'
   # macOS or Linux with lsof
   lsof -nP -iTCP:3000 -sTCP:LISTEN
   # Docker publishes ports on behalf of processes inside containers
   docker ps --format 'table {{.Names}}\t{{.Ports}}'
   ```

2. Identify the process or container from the output. If it already serves the
   correct project, reuse it. If it belongs to another project, leave it running
   and choose a free port for the new one. For example, from `frontend` run
   `npm run dev -- --port 3003` and open
   `http://localhost:3003/en/learn`. Next.js or Vite can select a different
   port if the default is occupied, so use the URL printed at startup.
3. Update callers that referenced the old endpoint. For a host agent port
   override, use `PORT=3004 DOTENV_CONFIG_PATH=.env.local npm run start:dev`
   from `agent`, then update probes and any Prometheus scrape target that used
   3001. For a Docker data service, changing the host side of a port mapping
   requires updating host URLs such as `DATABASE_URL` and `DIRECT_URL` or
   `REDIS_URL`. Container-to-container names and ports stay as configured.
4. Distinguish a bad port from a bad path. Connection refused usually means a
   listener is absent at that address or unreachable from the caller. A 404
   means the listener responded but did not serve that path. An agent 503
   from `/health/ready` calls for checking dependencies. A frontend 200 can
   still contain demo data or unavailable status. Inspect the actual response
   and the caller's logs before changing ports again.
