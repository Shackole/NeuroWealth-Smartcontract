import { agentData, metric, portfolioResponse } from '@/app/api/portfolioResponse';

export interface ApyData {
  /** Blend protocol APY (percentage, e.g. 5.2 = 5.2%) */
  blend: number;
  /** DEX liquidity pool APY */
  dex: number;
  /** Currently deployed strategy APY (whichever protocol is active) */
  current: number;
  /** ISO-8601 timestamp of when this data was last refreshed */
  updatedAt: string;
}

export const dynamic = 'force-dynamic';

export const GET = portfolioResponse(60, async () => {
  const data = await agentData('/apy');
  return { blend: metric(data.blend), dex: metric(data.dex), current: metric(data.current) };
});
