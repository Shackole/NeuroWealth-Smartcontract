/** Current version of the scoring algorithm — bump when weights change. */
export const RISK_SCORING_VERSION = '1' as const;

/** Named contributions from each risk dimension (issue #1002). */
export interface RiskScoreBreakdown {
  /** Algorithm version — allows consumers to detect weight changes. */
  version: typeof RISK_SCORING_VERSION;
  /** Weighted contribution from each dimension (dimension_score × weight). */
  components: {
    smartContract: number;
    liquidity: number;
    oracle: number;
    governance: number;
    centralization: number;
  };
  /** Sum of all component contributions — equals calculateCompositeRisk(). */
  composite: number;
}

export interface RiskDimensionScores {
  smartContractRisk: number; // 1-100
  liquidityRisk: number;     // 1-100
  oracleRisk: number;        // 1-100
  governanceRisk: number;    // 1-100
  centralizationRisk: number;// 1-100
}

export interface RiskWeights {
  smartContract: number; // e.g. 0.30
  liquidity: number;     // e.g. 0.25
  oracle: number;        // e.g. 0.20
  governance: number;    // e.g. 0.15
  centralization: number;// e.g. 0.10
}

export const DEFAULT_RISK_WEIGHTS: RiskWeights = {
  smartContract: 0.30,
  liquidity: 0.25,
  oracle: 0.20,
  governance: 0.15,
  centralization: 0.10,
};

export class ProtocolRiskScoringEngine {
  constructor(private weights: RiskWeights = DEFAULT_RISK_WEIGHTS) {}

  /**
   * Calculate the composite risk score.
   * Existing aggregate-only consumers continue to call this unchanged.
   */
  public calculateCompositeRisk(scores: RiskDimensionScores): number {
    const composite =
      scores.smartContractRisk * this.weights.smartContract +
      scores.liquidityRisk * this.weights.liquidity +
      scores.oracleRisk * this.weights.oracle +
      scores.governanceRisk * this.weights.governance +
      scores.centralizationRisk * this.weights.centralization;

    return Math.round(composite * 100) / 100;
  }

  /**
   * Return named component contributions and scoring version alongside the
   * aggregate (issue #1002).
   *
   * Components reconcile to the displayed score:
   *   breakdown.components.smartContract
   *   + breakdown.components.liquidity
   *   + breakdown.components.oracle
   *   + breakdown.components.governance
   *   + breakdown.components.centralization
   *   === breakdown.composite   (within floating-point rounding)
   *
   * Existing callers that only need the scalar score should keep using
   * calculateCompositeRisk(); this method adds no breaking changes.
   */
  public calculateRiskBreakdown(scores: RiskDimensionScores): RiskScoreBreakdown {
    const sc  = Math.round(scores.smartContractRisk  * this.weights.smartContract  * 100) / 100;
    const liq = Math.round(scores.liquidityRisk      * this.weights.liquidity      * 100) / 100;
    const orc = Math.round(scores.oracleRisk         * this.weights.oracle         * 100) / 100;
    const gov = Math.round(scores.governanceRisk     * this.weights.governance     * 100) / 100;
    const cen = Math.round(scores.centralizationRisk * this.weights.centralization * 100) / 100;

    // Composite is computed from the raw (unrounded) weighted values to avoid
    // accumulated rounding drift and must equal calculateCompositeRisk().
    const composite = this.calculateCompositeRisk(scores);

    return {
      version: RISK_SCORING_VERSION,
      components: {
        smartContract:   sc,
        liquidity:       liq,
        oracle:          orc,
        governance:      gov,
        centralization:  cen,
      },
      composite,
    };
  }

  public getRiskCategory(compositeScore: number): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    if (compositeScore <= 30) return 'LOW';
    if (compositeScore <= 60) return 'MEDIUM';
    if (compositeScore <= 80) return 'HIGH';
    return 'CRITICAL';
  }

  public shouldTriggerRebalanceAlert(compositeScore: number, threshold = 65): boolean {
    return compositeScore > threshold;
  }
}
