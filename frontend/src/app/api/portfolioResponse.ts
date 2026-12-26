import { NextResponse } from 'next/server';

export async function agentData(path: string) {
  const base = process.env.AGENT_METRICS_URL;
  if (!base) throw new Error('Missing AGENT_METRICS_URL');
  const response = await fetch(base + path, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Agent unavailable');
  return response.json();
}

export function metric(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Invalid metric');
  return value;
}

// Only use for vault-wide aggregates. Never pass request data to the loader.
export function portfolioResponse<T extends object>(ttl: number, load: () => Promise<T>) {
  type Snapshot = { data: T; time: number };
  let cached: Snapshot | undefined;

  return async function GET(request: Request) {
    const privateRequest = request.headers.has('authorization') || request.headers.has('cookie')
      || Boolean(new URL(request.url).search);
    let snapshot = privateRequest ? undefined : cached;
    let stale = false;
    if (!snapshot || Date.now() - snapshot.time >= ttl * 1000) {
      try {
        snapshot = { data: await load(), time: Date.now() };
        if (!privateRequest) cached = snapshot;
      } catch {
        if (!snapshot || Date.now() - snapshot.time >= (ttl + 300) * 1000) {
          return NextResponse.json({ error: 'Upstream data unavailable' }, {
            status: 502, headers: { 'Cache-Control': 'private, no-store' },
          });
        }
        stale = true;
      }
    }

    const updatedAt = new Date(snapshot.time).toISOString();
    const remaining = Math.max(0, ttl - Math.ceil((Date.now() - snapshot.time) / 1000));
    return NextResponse.json({ ...snapshot.data, updatedAt, stale }, {
      headers: {
        'Cache-Control': privateRequest || stale ? 'private, no-store'
          : `public, max-age=0, s-maxage=${remaining}, must-revalidate`,
        Vary: 'Authorization, Cookie',
        'X-Data-Updated-At': updatedAt,
        'X-Data-Freshness': stale ? 'stale' : 'fresh',
      },
    });
  };
}
