import { mapCalculationResponse } from './order.mapper';

describe('order calculator response mapping', () => {
  it('keeps commission and VAT separate in the confirmation totals', () => {
    const result = mapCalculationResponse({
      status: 'SUCCESS',
      body: {
        tradeValue: 1000,
        estimatedCommission: 12.5,
        estimatedVat: 0.63,
        totalRequiredOrReceived: 1013.13
      }
    });

    expect(result.tradeAmount).toBe(1000);
    expect(result.commission).toBe(12.5);
    expect(result.vat).toBe(0.63);
    expect(result.fees).toBe(13.13);
    expect(result.orderAmount).toBe(1013.13);
  });
});
