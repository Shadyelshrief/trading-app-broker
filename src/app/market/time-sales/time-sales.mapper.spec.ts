import { mapTradeMessageToTimeSalesRows } from './time-sales.mapper';

describe('time and sales trade mapping', () => {
  it('uses the payload symbol instead of the market trades topic name', () => {
    const rows = mapTradeMessageToTimeSalesRows(
      {
        symbolId: 'ALDAR',
        symbolName: 'Aldar Properties',
        price: 5.25,
        quantity: 100,
        timestamp: '2026-08-29T10:00:00Z'
      },
      'market:adx:trades',
      new Map()
    );

    expect(rows.length).toBe(1);
    expect(rows[0].symbolId).toBe('ALDAR');
    expect(rows[0].symbolName).toBe('Aldar Properties');
    expect(rows[0].symbolId).not.toBe('TRADES');
  });

  it('uses the asset code and name when the payload symbol is a trades channel label', () => {
    const rows = mapTradeMessageToTimeSalesRows(
      {
        symbol: 'TRADES',
        symbolCode: 'EMAAR',
        securityName: 'Emaar Properties',
        price: 12.4,
        quantity: 75,
        timestamp: '2026-08-29T10:00:00Z'
      },
      'market:dfm:trades',
      new Map()
    );

    expect(rows.length).toBe(1);
    expect(rows[0].symbolId).toBe('EMAAR');
    expect(rows[0].symbolName).toBe('Emaar Properties');
  });
});
