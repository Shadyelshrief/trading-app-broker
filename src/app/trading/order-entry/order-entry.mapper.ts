import type { OrderEntryForm } from '../services/order.models';

export function calculateOrderAmount(order: OrderEntryForm): number {
  const quantity = order.quantity ?? 0;
  const price = order.orderPrice ?? 0;
  const amount = Number((quantity * price).toPrecision(15));
  return order.orderType === 'LIMIT' ? amount : order.tradeAmount ?? amount;
}

export function resolveDisclosedVolume(order: OrderEntryForm): number | undefined {
  return order.disclosedVolume === undefined || order.disclosedVolume === null ? order.quantity : order.disclosedVolume;
}

export function mapTakeHitType(order: OrderEntryForm): OrderEntryForm {
  return order.orderType === 'TAKE' || order.orderType === 'HIT'
    ? {
        ...order,
        orderType: 'MARKET'
      }
    : order;
}

export function resolveExpiryDateState(
  goodTill: OrderEntryForm['goodTill'],
  currentValue: string | null | undefined,
  tradingDate: string
): { value: string; enabled: boolean } {
  if (goodTill === 'GTD') {
    return { value: currentValue ?? '', enabled: true };
  }

  if (goodTill === 'GTC' || goodTill === 'FOK' || goodTill === 'FAK' || goodTill === 'AT_OPENING') {
    return { value: '', enabled: false };
  }

  if (goodTill === 'GTW' || goodTill === 'GTM') {
    // Calendar expiry: Friday week-end as requested; no exchange holiday calendar is available.
    const date = new Date(`${tradingDate}T00:00:00Z`);
    if (goodTill === 'GTW') {
      const friday = 5;
      date.setUTCDate(date.getUTCDate() + (friday - date.getUTCDay() + 7) % 7);
    } else {
      date.setUTCMonth(date.getUTCMonth() + 1, 0);
    }
    return { value: date.toISOString().slice(0, 10), enabled: false };
  }

  return { value: tradingDate, enabled: false };
}
