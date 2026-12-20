/**
 * Best-effort in-memory limiter. On Vercel this is per function instance,
 * not a global quota across the fleet.
 */

const buckets = new Map();

function prune(now, windowMs) {
  for (const [key, entry] of buckets) {
    if (now - entry.start >= windowMs) buckets.delete(key);
  }
}

function peek(key, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now - entry.start >= windowMs) {
    return { count: 0, retryAfterSec: 0 };
  }
  return {
    count: entry.count,
    retryAfterSec: Math.max(1, Math.ceil((entry.start + windowMs - now) / 1000)),
  };
}

function hit(key, limit, windowMs) {
  const now = Date.now();
  if (buckets.size > 5000) prune(now, windowMs);

  let entry = buckets.get(key);
  if (!entry || now - entry.start >= windowMs) {
    entry = { start: now, count: 0 };
    buckets.set(key, entry);
  }
  entry.count += 1;
  const retryAfterSec = Math.max(1, Math.ceil((entry.start + windowMs - now) / 1000));
  return {
    allowed: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    retryAfterSec,
    count: entry.count,
  };
}

function resetRateLimits() {
  buckets.clear();
}

module.exports = {
  hit,
  peek,
  resetRateLimits,
};
