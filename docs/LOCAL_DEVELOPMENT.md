# Local Development from a Clean Checkout

This guide starts the repository services that can run locally. It does not
provision production accounts or deploy contracts. Use Stellar testnet/devnet
and disposable credentials for development.

For the smallest startup paths, caller-to-endpoint map, and port troubleshooting,
see the [local ports and service dependencies](LOCAL_SERVICE_MAP.md).

## Prerequisites

- Git
- Node.js 20.9 or later and npm 10 or later
- Docker Engine and Docker Compose v2 for local PostgreSQL and Redis
- Rust stable with `wasm32-unknown-unknown` and the Stellar CLI version pinned
  in [`.stellar-version`](../.stellar-version) for contract builds

## Fund a test depositor

For local services pointed at **Stellar Testnet**, start with an initialized
vault. Record its contract ID and the token ID returned by
[`get_usdc_token`](../neurowealth-vault/contracts/vault/src/lib.rs#L8834).
For a Stellar Asset Contract, get the exact asset code and issuer public key
from that deployment. Two issuers can use the same code. A standalone devnet
needs its own accounts, funding service, asset and endpoints.

### 1. Create the account and verify XLM

Use a fresh CLI alias and keep the signing key local. The depositor can pay
its own fees and authorize [deposit](../neurowealth-vault/contracts/vault/src/lib.rs#L2494).
It needs neither owner nor agent credentials.

```bash
stellar keys generate vault-tester --network testnet --fund
USER_ID=$(stellar keys address vault-tester)
ACCOUNT_URL="https://horizon-testnet.stellar.org/accounts/$USER_ID"
curl -fsS "$ACCOUNT_URL" | jq '.balances[] | select(.asset_type == "native")'
```

Expect a positive XLM balance. If Horizon returns 404, check the network and
fund the public address with [Testnet Friendbot](https://lab.stellar.org/account/fund).
Keep XLM available for fees and the additional trustline reserve. Funding
the account alone gives it no deposit tokens.

### 2. Trust and receive the configured asset

1. In [Stellar Lab](https://lab.stellar.org/) select Testnet and build a
   **Change Trust** transaction with `$USER_ID` as source. Enter the asset
   code and issuer (the G-address, never the token contract ID). Set a limit
   above the intended balance. Sign locally as the depositor and submit.
2. If the issuer restricts transfers, obtain trustline authorization.
   Request a payment to `$USER_ID` from the matching test faucet, issuer or
   funded distributor. A distributor also needs a funded account and a
   trustline to that asset. The issuer needs no trustline to its own asset.
3. Inspect the account again with the deployment values substituted below.

```bash
CODE=USDC
ISSUER='replace-with-issuer-public-key'
curl -fsS "$ACCOUNT_URL" | jq --arg code "$CODE" --arg issuer "$ISSUER" '
  .balances[] | select(.asset_code == $code and .asset_issuer == $issuer)
  | {balance, limit, is_authorized, selling_liabilities}'
```

No row means the matching trustline is missing. A zero balance means the
line exists but has no funds. Check that authorization is true and the
balance less selling liabilities covers the deposit. For example, 10 USDC
is 100000000 raw units at seven decimals. Check the vault's minimum, maximum
and remaining cap before submitting. Shares are internal balances and
require no trustline.

For a custom mock token, skip Change Trust. Have its authorized minter
credit the depositor or transfer from a funded holder. In either setup,
confirm the raw balance on the token contract the vault actually uses.

```bash
stellar contract invoke --network testnet --source vault-tester \
  --id "$TOKEN_ID" -- balance --id "$USER_ID"
```

Set `TOKEN_ID` to the vault's token ID before running the command. See
[Stellar's Testnet setup](https://developers.stellar.org/docs/build/agentic-payments/x402/quickstart-guide)
for the funding and trustline workflow.

## Install dependencies

From the repository root, install each service from its committed lockfile:

```bash
npm ci
cd agent && npm ci && cd ..
cd frontend && npm ci && cd ..
cd whatsapp && npm ci && cd ..
cd packages/vault-client && npm ci && cd ../..
```

Optional packages such as `packages/monitoring` have their own package
instructions; see that package's README before installing it.

## Start local database and Redis

The agent Compose file provides PostgreSQL 15 and Redis 7, as well as optional
agent and RedisInsight services. Copy the local template first:

```bash
cp agent/.env.local.template agent/.env.local
```

Replace placeholder API keys and secrets with disposable local values. The
template's PostgreSQL and Redis URLs target local Docker ports. Start only the
data services when running Node processes directly:

```bash
docker compose -f agent/docker-compose.yml up -d postgres redis
```

The database schema is mounted into PostgreSQL's initialization directory for
new volumes. If the persistent volume already exists, Docker will not reapply
the initialization script. Do not place production data in this local stack.

## Run the agent and web app

Use separate terminals:

```bash
cd agent
DOTENV_CONFIG_PATH=.env.local npm run start:dev
```

```bash
cd frontend
npm run dev
```

The agent listens on port `3001` by default. The Next.js app listens on port
`3000`. The agent needs `DATABASE_URL`, `REDIS_URL`, and appropriate testnet
RPC/contract settings for the features that use them. AI and notification
features need their own credentials; they are not required for a frontend
build.

## Optional services

The WhatsApp webhook defaults to port `3000`, which conflicts with the frontend.
Run it on a separate port and configure Twilio's webhook to that local endpoint
(for example, via a private tunnel):

```bash
cd whatsapp
PORT=3002 npm run dev
```

WhatsApp wallet data is currently stored in process memory; restarting the
service loses those records. Do not use real funds or treat this local flow as
durable custody.

Monitoring can be started separately with
`docker compose -f infra/docker-compose.monitoring.yml up -d`; configure its
Grafana admin password and verify the [Prometheus scrape target](../infra/prometheus.yml)
before exposing it beyond localhost.

## Build and stop

Build the Rust workspace from the repository root:

```bash
cd neurowealth-vault
stellar contract build
```

Stop local data services while keeping their volumes:

```bash
docker compose -f agent/docker-compose.yml down
```

To remove the disposable PostgreSQL and Redis data too, use
`docker compose -f agent/docker-compose.yml down -v` only when you are certain
the local volume contents can be discarded.

## Ports

| Service | Default port |
|---------|--------------|
| Next.js frontend | 3000 |
| WhatsApp webhook | 3000 (choose another port when frontend is running) |
| Agent API | 3001 |
| PostgreSQL | 5432 |
| Redis | 6379 |
| RedisInsight | 8001 |
| Agent Prometheus metrics | 3001 (`/metrics`) |
| Optional agent JSON metrics server | 9100 (separate launcher) |

For environment names, defaults, and secret handling, see
[`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md).
