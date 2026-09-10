import { buildTradesTopic, parseTradesTopic } from '../../core/market-data';
import { buildReferenceFullMarketRows } from '../../market/full-market/full-market-reference.data';
import { resolveDirection } from '../../market/utils/direction.util';
import { MarketTickerItem } from '../../shared/components/market-ticker/market-ticker.component';
import { getSharedSymbolOptions } from '../../shared/utils/symbol-reference.util';
import { TickerMode, TickerSettings } from '../ticker-settings.models';
import { TradingTickerItem } from './trading-ticker.models';

type UnknownRecord = Record<string, unknown>;

interface TradingTickerSymbol {
  symbolId: string;
  symbolName: string;
  market: string;
  marketShortName: string;
  sector?: string;
  currency: string;
}

const MAX_TICKER_TRADES = 120;

export function resolveTradingTickerSymbols(
  settings: TickerSettings
): TradingTickerSymbol[] {
  return getTradingTickerSymbolUniverse().filter((symbol) => {
    const marketMatches =
      !settings.market ||
      settings.market === 'all' ||
      symbol.marketShortName.toLowerCase() === settings.market.toLowerCase();
    const sectorMatches = !settings.sector || settings.sector === 'all' || symbol.sector === settings.sector;

    return marketMatches && sectorMatches;
  });
}

export function buildTradingTickerTopics(settings: TickerSettings, symbols: readonly TradingTickerSymbol[]): string[] {
  return symbols.map((symbol) => buildTradesTopic(resolveExchange(symbol), symbol.symbolId));
}

export function mapTradePayloadToTradingTickerItems(
  payload: unknown,
  topic: string,
  symbols: readonly TradingTickerSymbol[]
): TradingTickerItem[] {
  const symbolLookup = new Map(symbols.map((symbol) => [`${resolveExchange(symbol)}:${symbol.symbolId.toUpperCase()}`, symbol]));

  return unwrapTradePayload(payload)
    .map((record, index) => mapTradeRecord(record, topic, symbolLookup, index))
    .filter((item): item is TradingTickerItem => item !== null);
}

export function mergeTradingTickerItems(
  current: readonly TradingTickerItem[],
  incoming: readonly TradingTickerItem[],
  mode: TickerMode | undefined
): TradingTickerItem[] {
  if (incoming.length === 0) {
    return [...current];
  }

  const next = [...incoming, ...current];

  if (mode === 'LATEST_PRICE') {
    const latestBySymbol = new Map<string, TradingTickerItem>();

    for (const item of next) {
      const key = `${item.market}:${item.symbolId}`;

      if (!latestBySymbol.has(key)) {
        latestBySymbol.set(key, item);
      }
    }

    return Array.from(latestBySymbol.values()).slice(0, MAX_TICKER_TRADES);
  }

  if (mode === 'ACCUMULATED_VOLUME_BY_PRICE') {
    const accumulated = new Map<string, TradingTickerItem>();

    for (const item of next) {
      const key = `${item.market}:${item.symbolId}:${item.tradePrice}`;
      const existing = accumulated.get(key);

      accumulated.set(key, {
        ...item,
        tradedQuantity: (existing?.tradedQuantity ?? 0) + item.tradedQuantity,
        receivedAt: Math.max(existing?.receivedAt ?? 0, item.receivedAt)
      });
    }

    return Array.from(accumulated.values())
      .sort((left, right) => right.receivedAt - left.receivedAt)
      .slice(0, MAX_TICKER_TRADES);
  }

  const incomingIds = new Set(incoming.map((item) => item.id));
  return [...incoming, ...current.filter((item) => !incomingIds.has(item.id))].slice(0, MAX_TICKER_TRADES);
}

export function mapTradingTickerItemToMarketTicker(item: TradingTickerItem): MarketTickerItem {
  return {
    id: item.id,
    primary: item.symbolId,
    secondary: item.symbolName,
    market: item.market,
    price: item.tradePrice,
    quantity: item.tradedQuantity,
    change: item.change,
    changePercent: item.changePercent,
    direction: item.changeDirection,
    time: item.executionTime,
    raw: item
  };
}

export function getTradingTickerSectors(settings: TickerSettings): string[] {
  const symbols = getTradingTickerSymbolUniverse().filter(
    (symbol) =>
      !settings.market ||
      settings.market === 'all' ||
      symbol.marketShortName.toLowerCase() === settings.market.toLowerCase()
  );

  return ['all', ...new Set(symbols.map((symbol) => symbol.sector).filter((sector): sector is string => Boolean(sector)))];
}

function getTradingTickerSymbolUniverse(): TradingTickerSymbol[] {
  const references = [
    ...buildReferenceFullMarketRows('ADX'),
    ...buildReferenceFullMarketRows('DFM')
  ];
  const sectors = new Map(references.map((row) => [`${row.market}:${row.symbolId}`, row.sector]));

  return getSharedSymbolOptions().map((symbol) => ({
    symbolId: symbol.symbolId,
    symbolName: symbol.symbolName,
    market: symbol.market,
    marketShortName: symbol.market,
    sector: sectors.get(`${symbol.market}:${symbol.symbolId}`),
    currency: symbol.currency
  }));
}

function mapTradeRecord(
  value: unknown,
  topic: string,
  symbolLookup: ReadonlyMap<string, TradingTickerSymbol>,
  index: number
): TradingTickerItem | null {
  const record = toRecord(value);

  if (!record) {
    return null;
  }

  const parsedTopic = safeParseTradesTopic(topic);
  const exchange = (
    toString(record['exchange'] ?? record['market'] ?? record['marketShortName'] ?? record['venue']) ??
    parsedTopic.exchange
  ).toLowerCase();
  const symbolId = resolveTradeSymbolId(record, parsedTopic.symbolId);

  if (!symbolId) {
    return null;
  }

  const metadata = symbolLookup.get(`${exchange}:${symbolId}`);
  const receivedAt =
    toTimestamp(record['timestamp'] ?? record['ts'] ?? record['executionTime'] ?? record['tradeTime']) ?? Date.now();
  const tradePrice =
    toNumber(record['tradePrice'] ?? record['trade_price'] ?? record['price'] ?? record['last_price']) ?? 0;
  const tradedQuantity =
    toNumber(record['tradedQuantity'] ?? record['tradeQuantity'] ?? record['executedQuantity'] ?? record['quantity'] ?? record['qty'] ?? record['size']) ?? 0;
  const change = toNumber(record['change'] ?? record['netChange'] ?? record['net_change']) ?? 0;
  const changePercent = toNumber(record['changePercent'] ?? record['change_percent']) ?? 0;

  return {
    id: `${exchange}:${symbolId}:${tradePrice}:${tradedQuantity}:${toString(record['sequence']) ?? `${index}-${receivedAt}`}`,
    symbolId,
    symbolName:
      toString(
        record['symbolName'] ??
          record['symbol_name'] ??
          record['securityName'] ??
          record['security_name'] ??
          record['assetName'] ??
          record['asset_name'] ??
          record['companyName'] ??
          record['company_name'] ??
          record['name']
      ) ?? metadata?.symbolName ?? symbolId,
    tradedQuantity,
    tradePrice,
    change,
    changePercent,
    changeDirection: resolveTradeDirection(record, change),
    market: metadata?.marketShortName ?? exchange.toUpperCase(),
    currency: toString(record['currency'] ?? record['ccy']) ?? metadata?.currency ?? 'AED',
    executionTime: formatTime(record['executionTime'] ?? record['execution_time'] ?? record['tradeTime'] ?? record['time'], receivedAt),
    receivedAt
  };
}

function resolveTradeDirection(record: UnknownRecord, change: number): TradingTickerItem['changeDirection'] {
  const direction = toString(record['direction'] ?? record['changeDirection'] ?? record['change_direction'])?.toUpperCase();

  if (direction === 'UP' || direction === 'DOWN' || direction === 'UNCHANGED') {
    return direction;
  }

  return resolveDirection(change);
}

function unwrapTradePayload(payload: unknown): unknown[] {
  if (Array.isArray(payload)) {
    return payload;
  }

  const record = toRecord(payload);

  if (!record) {
    return [];
  }

  for (const key of ['trades', 'items', 'rows', 'data']) {
    if (Array.isArray(record[key])) {
      return record[key] as unknown[];
    }
  }

  return [record];
}

function resolveExchange(symbol: TradingTickerSymbol): string {
  return symbol.marketShortName === 'TADAWUL' ? 'tadawul' : symbol.marketShortName.toLowerCase();
}

function resolveTradeSymbolId(record: UnknownRecord, topicSymbolId?: string): string | undefined {
  const candidates = [
    record['symbolId'],
    record['symbol_id'],
    record['symbolCode'],
    record['symbol_code'],
    record['symbolShortName'],
    record['symbol_short_name'],
    record['securityId'],
    record['security_id'],
    record['securityCode'],
    record['security_code'],
    record['instrumentId'],
    record['instrument_id'],
    record['assetCode'],
    record['asset_code'],
    record['ticker'],
    record['symbol'],
    topicSymbolId
  ];

  for (const candidate of candidates) {
    const value = toString(candidate)?.toUpperCase();

    if (value && value !== 'TRADE' && value !== 'TRADES') {
      return value;
    }
  }

  return undefined;
}

function safeParseTradesTopic(topic: string): { exchange: string; symbolId?: string } {
  try {
    return parseTradesTopic(topic);
  } catch {
    return { exchange: 'adx' };
  }
}

function toRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

function toString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function toTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);

    if (Number.isFinite(numeric)) {
      return numeric;
    }

    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function formatTime(value: unknown, fallback: number): string {
  if (typeof value === 'string' && /^\d{2}:\d{2}:\d{2}/.test(value.trim())) {
    return value.trim().slice(0, 8);
  }

  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(toTimestamp(value) ?? fallback);
}
