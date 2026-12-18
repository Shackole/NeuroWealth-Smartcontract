import {
  ProtocolRiskScoringEngine,
  RiskDimensionScores,
  RISK_SCORING_VERSION,
} from './riskScoring';

describe('ProtocolRiskScoringEngine', () => {
  let engine: ProtocolRiskScoringEngine;

  beforeEach(() => {
    engine = new ProtocolRiskScoringEngine();
  });

  it('calculates weighted composite score accurately', () => {
    const scores: RiskDimensionScores = {
      smartContractRisk: 20,
      liquidityRisk: 30,
      oracleRisk: 25,
      governanceRisk: 40,
      centralizationRisk: 20,
    };
    // 20*0.30 + 30*0.25 + 25*0.20 + 40*0.15 + 20*0.10 = 6 + 7.5 + 5 + 6 + 2 = 26.5
    const composite = engine.calculateCompositeRisk(scores);
    expect(composite).toBe(26.5);
    expect(engine.getRiskCategory(composite)).toBe('LOW');
  });

  it('identifies critical risk and triggers rebalance alerts', () => {
    const highRiskScores: RiskDimensionScores = {
      smartContractRisk: 85,
      liquidityRisk: 80,
      oracleRisk: 75,
      governanceRisk: 90,
      centralizationRisk: 80,
    };
    const composite = engine.calculateCompositeRisk(highRiskScores);
    expect(composite).toBeGreaterThan(80);
    expect(engine.getRiskCategory(composite)).toBe('CRITICAL');
    expect(engine.shouldTriggerRebalanceAlert(composite)).toBe(true);
  });

  // ── Breakdown tests (issue #1002) ──────────────────────────────────────────

  it('#1002 breakdown includes scoring version', () => {
    const scores: RiskDimensionScores = {
      smartContractRisk: 20,
      liquidityRisk: 30,
      oracleRisk: 25,
      governanceRisk: 40,
      centralizationRisk: 20,
    };
    const breakdown = engine.calculateRiskBreakdown(scores);
    expect(breakdown.version).toBe(RISK_SCORING_VERSION);
  });

  it('#1002 breakdown composite equals calculateCompositeRisk', () => {
    const scores: RiskDimensionScores = {
      smartContractRisk: 50,
      liquidityRisk: 60,
      oracleRisk: 40,
      governanceRisk: 70,
      centralizationRisk: 30,
    };
    const composite = engine.calculateCompositeRisk(scores);
    const breakdown = engine.calculateRiskBreakdown(scores);
    expect(breakdown.composite).toBe(composite);
  });

  it('#1002 component contributions reconcile to composite (within rounding)', () => {
    const scores: RiskDimensionScores = {
      smartContractRisk: 20,
      liquidityRisk: 30,
      oracleRisk: 25,
      governanceRisk: 40,
      centralizationRisk: 20,
    };
    const { components, composite } = engine.calculateRiskBreakdown(scores);
    const sumOfComponents =
      components.smartContract +
      components.liquidity +
      components.oracle +
      components.governance +
      components.centralization;

    // Components are individually rounded, so they may differ from composite
    // by up to 0.05 (sum of rounding errors across 5 components).
    expect(Math.abs(sumOfComponents - composite)).toBeLessThanOrEqual(0.05);
  });

  it('#1002 breakdown names match the expected dimensions', () => {
    const scores: RiskDimensionScores = {
      smartContractRisk: 50,
      liquidityRisk: 50,
      oracleRisk: 50,
      governanceRisk: 50,
      centralizationRisk: 50,
    };
    const { components } = engine.calculateRiskBreakdown(scores);
    expect(typeof components.smartContract).toBe('number');
    expect(typeof components.liquidity).toBe('number');
    expect(typeof components.oracle).toBe('number');
    expect(typeof components.governance).toBe('number');
    expect(typeof components.centralization).toBe('number');
  });

  it('#1002 existing calculateCompositeRisk callers are unaffected', () => {
    // Verifies that calculateCompositeRisk signature is unchanged.
    const scores: RiskDimensionScores = {
      smartContractRisk: 20,
      liquidityRisk: 30,
      oracleRisk: 25,
      governanceRisk: 40,
      centralizationRisk: 20,
    };
    // Returns a plain number — no breaking change.
    const result = engine.calculateCompositeRisk(scores);
    expect(typeof result).toBe('number');
    expect(result).toBe(26.5);
  });
});
