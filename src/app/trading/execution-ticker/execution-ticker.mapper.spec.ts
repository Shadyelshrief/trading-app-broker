import { mapMonitoringRowToExecutionTickerRow } from './execution-ticker.mapper';
import type { OrderMonitoringRow } from '../services/order.models';

describe('mapMonitoringRowToExecutionTickerRow', () => {
  it('turns an executed broker order into an initial execution ticker row', () => {
    const order: OrderMonitoringRow = {
      orderId: 'order-uuid',
      orderNumber: '42',
      clientId: 'client-1',
      clientFriendlyId: '9',
      clientName: 'Client One',
      portfolio: 'Main',
      status: 'FILLED',
      orderType: 'LIMIT',
      orderSide: 'BUY',
      symbolId: 'ALDAR',
      symbolShortName: 'ALDAR',
      symbolName: 'Aldar Properties',
      market: 'ADX',
      marketName: 'Abu Dhabi Securities Exchange',
      brokerName: 'broker.user',
      marketOrderNumber: 'ADX-100',
      price: 5.25,
      currency: 'AED',
      quantity: 100,
      executedQuantity: 60,
      remainingQuantity: 40,
      expiryDate: '2026-08-29T10:00:00Z',
      removedFromSystem: false,
      updatedAt: 1787997600000
    };

    expect(mapMonitoringRowToExecutionTickerRow(order)).toEqual(jasmine.objectContaining({
      id: 'history:order-uuid:60',
      orderNumber: '42',
      symbolId: 'ALDAR',
      quantity: 60,
      remainingQuantity: 40,
      transactionType: 'FILLED'
    }));
  });
});
