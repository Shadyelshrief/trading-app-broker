const MIN_TICKER_DURATION_SECONDS = 8;
const MAX_TICKER_DURATION_SECONDS = 120;

export function resolveTickerDurationSeconds(speed: number): number {
  if (!Number.isFinite(speed)) {
    return 36;
  }

  return Math.min(MAX_TICKER_DURATION_SECONDS, Math.max(MIN_TICKER_DURATION_SECONDS, speed));
}
