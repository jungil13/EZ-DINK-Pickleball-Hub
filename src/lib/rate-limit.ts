const rateLimitStore = new Map<string, number[]>();

export function checkRateLimit(params: {
  key: string;
  maxRequests: number;
  windowMs: number;
}): { allowed: boolean; retryAfterSeconds: number } {
  const { key, maxRequests, windowMs } = params;
  const now = Date.now();
  const windowStart = now - windowMs;

  const timestamps = (rateLimitStore.get(key) ?? []).filter(
    (t) => t > windowStart
  );

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.ceil((oldest + windowMs - now) / 1000);
    rateLimitStore.set(key, timestamps);
    return { allowed: false, retryAfterSeconds: Math.max(1, retryAfterSeconds) };
  }

  timestamps.push(now);
  rateLimitStore.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}
