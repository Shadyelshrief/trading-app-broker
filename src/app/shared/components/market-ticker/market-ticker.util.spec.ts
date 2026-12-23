import { resolveTickerDurationSeconds } from './market-ticker.util';

describe('resolveTickerDurationSeconds', () => {
  it('uses the configured speed even when the ticker contains many items', () => {
    expect(resolveTickerDurationSeconds(20)).toBe(20);
  });

  it('keeps the configured speed inside the supported input range', () => {
    expect(resolveTickerDurationSeconds(2)).toBe(8);
    expect(resolveTickerDurationSeconds(180)).toBe(120);
  });
});
