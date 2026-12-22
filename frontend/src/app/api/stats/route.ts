import { agentData, metric, portfolioResponse } from '@/app/api/portfolioResponse';

export interface PlatformStats {
  /** Total value locked in USDC */
  tvl: number;
  /** Platform-wide average APY (percentage, e.g. 8.4 = 8.4%) */
  avgApy: number;
  /** Number of active vault users */
  users: number;
  /** ISO-8601 timestamp */
  updatedAt: string;
}

export const dynamic = 'force-dynamic';

export const GET = portfolioResponse(60, async () => {
  const data = await agentData('/api/metrics/snapshot');
  return {
    tvl: metric(data.totalValueLocked ?? data.tvl),
    avgApy: metric(data.averageApy ?? data.currentApy),
    users: metric(data.activeUsers ?? data.userTrends?.uniqueUsers),
  };
});
