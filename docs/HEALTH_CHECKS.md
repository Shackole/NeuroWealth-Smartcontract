# Agent Health and Readiness

| Endpoint | Meaning | Dependency behavior |
|----------|---------|---------------------|
| `GET /health/live` | The Node process is alive. | Always returns `200` while the HTTP server can answer; it does not query dependencies, so an outage does not trigger an orchestrator restart loop. |
| `GET /health/ready` | The instance can accept work. | Returns `503` if any configured database, Redis, or Stellar RPC check fails. |
| `GET /health` | Operator summary and metrics. | Returns `503` for degraded configured dependencies, listener errors or a fully degraded configured AI-key pool; payload contains safe status/latency and aggregate metrics, not connection strings, API keys, or provider error text. |

In `NODE_ENV=production`, database and Stellar RPC are required by default. A
missing required service is not considered ready. In local development, a
service may remain unconfigured. `HEALTH_REQUIRED_DEPENDENCIES` can override
the required set with comma-separated names (`database`, `stellar_rpc`, or
`redis`). Redis affects readiness when the process has been configured with a
Redis health adapter; the current main entrypoint does not expose queue
credentials or Redis error details in the response.

Dependency failures change readiness to `503` and leave liveness at `200`.
Point orchestrator traffic checks to `/health/ready` and restart checks to
`/health/live`. See [`HTTP_DEPLOYMENT.md`](HTTP_DEPLOYMENT.md) for the reverse
proxy path and timeout budgets.

## When probes and scheduled work disagree

Compare [probe responses](../agent/src/health.ts) from the same instance
over time. Use `timestamp` and `uptime` to spot a restart before comparing
counters. The codes below are in **live / ready / health** order.
Each row shows selected fields and the next read-only check.

| Codes and observations | Interpretation | What to inspect next |
|---|---|---|
| 200 / 200 / 200 · `alive=true`, `ready=true`, `status=ok`, hourly logs on time | Healthy at this sample | Follow the latest evaluation through `Strategy distribution updated` and check for a later `Decision loop error`. A cycle may need no rebalance. |
| 200 / 200 / 200 · old or null `rebalance.last_iso`, `rebalance.queue_depth=0` | Work freshness unknown | Compare the last two `Running hourly yield evaluation` times with uptime. If a full interval passed without a start, check instance logs for shutdown or a logging gap. |
| 200 / 200 / 200 · scheduler reports `scheduled_rebalance_missed` | Delayed work despite healthy HTTP | Compare the alert's `lastRunAt` with the configured interval. Inspect execution history and changes in `queueDepth` and `totalSkippedGas` for backlog or gas skips. |
| 200 / 200 / 503 · `status=degraded` | Summary includes extra checks | For `checks.openai_api_keys=degraded`, compare `metrics.openAiKeys.healthyCount` with `totalConfigured`. For `checks.event_listener_transport=error` or `checks.event_listener_processing=error`, inspect the corresponding listener logs. |
| 200 / 503 / 503 · `ready=false`, `checks.database=error` | Process alive, unavailable for traffic | Compare both dependency snapshots and database pool metrics at `metrics.dbPool`. For `not_configured`, read the required dependency settings above. |
| No HTTP response on any path | Unavailable from this probe location | Compare a direct instance GET of `/health/live` with the proxy response and inspect process and ingress logs before attributing failure to the agent. |

### Which scheduler evidence applies?

The [entrypoint](../agent/src/index.ts) starts an hourly decision loop.
Its first callback is due one hour after initialization. A start log alone
cannot establish completion. [Shared health state](../agent/src/healthState.ts)
starts with a null timestamp and zero queue depth.
[Harvest success](../agent/src/harvestJob.ts) writes `rebalance.last_timestamp`
in milliseconds. The main loop does not populate queue depth from scheduler
statistics. Neither field proves that hourly evaluations are current.

For deployments running [RebalanceScheduler](../agent/src/scheduler.ts),
use existing snapshots of `getStats()`, `getHistory()` or the
`Rebalance scheduler alert` logs. These are separate from the HTTP payload.
A tick can report a missed run after two intervals since a recorded run.
A tripped breaker returns before that check, and a stopped ticker cannot
emit the alert. If execution counts stall, inspect `circuitBreakerTripped`,
`consecutiveFailures` and the last failure before inferring an idle queue.
Compare `totalSucceeded` as well as `totalExecuted` to confirm progress.
