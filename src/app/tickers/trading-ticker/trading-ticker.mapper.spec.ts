import { buildTradingTickerTopics, mapTradePayloadToTradingTickerItems } from './trading-ticker.mapper';

describe('trading ticker trade mapping', () => {
  it('subscribes to symbol-specific topics for the all-symbols feed', () => {
    const topics = buildTradingTickerTopics(
      { market: 'all', sector: 'all', mode: 'MARKET_FEED', speed: 34 },
      [
        {
          symbolId: 'IHC',
          symbolName: 'International Holding Company',
          market: 'ADX',
          marketShortName: 'ADX',
          currency: 'AED'
        },
        {
          symbolId: 'EMAAR',
          symbolName: 'Emaar Properties',
          market: 'DFM',
          marketShortName: 'DFM',
          currency: 'AED'
        }
      ]
    );

    expect(topics).toEqual(['market:adx:ihc:trades', 'market:dfm:emaar:trades']);
    expect(topics).not.toContain('market:adx:trades');
    expect(topics).not.toContain('market:dfm:trades');
  });

  it('uses the payload symbol instead of the market trades topic name', () => {
    const items = mapTradePayloadToTradingTickerItems(
      {
        symbolId: 'EMAAR',
        symbolName: 'Emaar Properties',
        price: 12.4,
        quantity: 250,
        timestamp: '2026-08-29T10:00:00Z'
      },
      'market:dfm:trades',
      []
    );

    expect(items.length).toBe(1);
    expect(items[0].symbolId).toBe('EMAAR');
    expect(items[0].symbolName).toBe('Emaar Properties');
    expect(items[0].symbolId).not.toBe('TRADES');
  });

  it('ignores the trades channel label and resolves the actual asset fields', () => {
    const items = mapTradePayloadToTradingTickerItems(
      {
        symbol: 'TRADES',
        symbolCode: 'EMAAR',
        securityName: 'Emaar Properties',
        price: 12.4,
        quantity: 250,
        timestamp: '2026-08-29T10:00:00Z'
      },
      'market:dfm:trades',
      []
    );

    expect(items.length).toBe(1);
    expect(items[0].symbolId).toBe('EMAAR');
    expect(items[0].symbolName).toBe('Emaar Properties');
  });
});
