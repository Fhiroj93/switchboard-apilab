/**
 * A small sliding-window limit per visitor, kept in memory.
 *
 * It needs no database, and it stops one person from hammering the server by accident or on purpose.
 * Each server instance counts on its own, so treat it as a first line of defence. For a busy public
 * deployment, add a rule in your host's firewall as well.
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function createRateLimiter({ limit, windowMs, maxVisitors = 5000 }: { limit: number; windowMs: number; maxVisitors?: number }) {
  const visits = new Map<string, number[]>();

  return function check(visitor: string, now = Date.now()): RateLimitResult {
    const recent = (visits.get(visitor) ?? []).filter((time) => now - time < windowMs);
    const allowed = recent.length < limit;
    if (allowed) recent.push(now);
    // Re-inserting moves the visitor to the end, so the oldest entries are dropped first.
    visits.delete(visitor);
    visits.set(visitor, recent);
    if (visits.size > maxVisitors) visits.delete(visits.keys().next().value as string);
    return {
      allowed,
      remaining: Math.max(0, limit - recent.length),
      retryAfterSeconds: allowed ? 0 : Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)),
    };
  };
}

/** The visitor's address as reported by the hosting platform. Used only to count requests and never stored. */
export function visitorAddress(headers: Headers): string {
  return headers.get("x-vercel-forwarded-for") ?? headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
}
