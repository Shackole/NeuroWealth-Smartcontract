# Protocol Risk Scoring Model

[Jump to liquidity risk and protocol rank](#liquidity-risk-and-protocol-rank)

NeuroWealth AI Agent uses a multi-dimensional risk scoring engine to evaluate and filter DeFi protocols before capital allocation.

---

## Risk Dimensions (1-100 Scale, Lower is Safer)

| Dimension | Default Weight | Key Evaluation Factors |
| --- | --- | --- |
| **Smart Contract Risk** | 30% | Audit status, formal verification, time in production, code complexity |
| **Liquidity & TVL Risk** | 25% | Pool TVL depth, 24h volume/liquidity ratio, withdrawal queue size |
| **Oracle Risk** | 20% | Price feed redundancy, update latency, DEX pool manipulation resistance |
| **Governance Risk** | 15% | Timelock delays on upgrades, multisig threshold, voting decentralization |
| **Centralization Risk** | 10% | Admin keys, pause triggers, privileged parameter modification rights |

---

## Composite Score Calculation

$$\text{Composite Risk} = \sum_{i} (\text{Score}_i \times \text{Weight}_i)$$

- **Low Risk (0 - 30)**: Eligible for Conservative, Balanced, and Growth strategies. Max allocation 50% TVL.
- **Medium Risk (31 - 60)**: Eligible for Balanced and Growth strategies. Max allocation 30% TVL.
- **High Risk (61 - 80)**: Eligible only for Growth strategy with strict 10% TVL cap.
- **Critical Risk (81 - 100)**: Prohibited from all strategies. Triggers immediate rebalance exit alert.

## Liquidity risk and protocol rank

Run the comparison on paper with two snapshots of the same synthetic
protocol. Only `liquidityRisk` changes. A uses the inputs from the
[weighted composite test](../agent/src/riskScoring.test.ts#L10).
The [risk engine](../agent/src/riskScoring.ts) multiplies each input by its
default weight, sums the contributions and rounds to two decimal places.

| Input | Weight | A input → contribution | B input → contribution |
| --- | ---: | ---: | ---: |
| smartContractRisk | 0.30 | 20 → 6 | 20 → 6 |
| liquidityRisk | 0.25 | 30 → 7.5 | 70 → 17.5 |
| oracleRisk | 0.20 | 25 → 5 | 25 → 5 |
| governanceRisk | 0.15 | 40 → 6 | 40 → 6 |
| centralizationRisk | 0.10 | 20 → 2 | 20 → 2 |
| **Composite → category** | | **26.5 → LOW** | **36.5 → MEDIUM** |

Pass each composite as `riskScore` to the [yield ranking engine](../agent/src/yieldComparison.ts#L60)
in separate calls, each with the same peer. Use `protocolId` and `name`
both equal to `sample` for the candidate and `peer` for the peer. Give
the peer a fixed score of 30. For all rows use `type = other`,
`currentApy = historicalApy7d = historicalApy30d = 0.08`, `tvlUsdc = 1000000`,
`volatility = 0.02` and omit `fetchedAt`.

With the default risk-free rate, every Sharpe ratio is
`(0.08 - 0.04) / 0.02 = 2`. The engine sorts the rounded products highest first.

| Observation | (100 − riskScore) / 100 | Sharpe × factor | Rank in A | Rank in B |
| --- | ---: | ---: | ---: | ---: |
| sample A | 0.735 | 1.47 | 1 | — |
| peer | 0.700 | 1.40 | 2 | 1 |
| sample B | 0.635 | 1.27 | — | 2 |

The 40-point liquidity increase adds 10 risk points and costs 0.20 ranking
points at unchanged APY. The [ranking test](../agent/src/yieldComparison.test.ts#L35)
uses a different fixture. Rank expresses a model preference and guarantees
neither safety nor realized yield. Rebalancing has a separate APY check.
