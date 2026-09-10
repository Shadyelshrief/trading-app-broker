import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, distinctUntilChanged, map, shareReplay, startWith, switchMap, timer } from 'rxjs';

import { MarketDataService, WebSocketState, normalizeTopic } from '../../market-data';

import {
  HeaderMarketOption,
  HeaderMarketStatusViewModel
} from './header-market-status.models';
import {
  createEmptyHeaderMarketStatusSnapshot,
  formatMarketDate,
  formatMarketTime,
  mapConnectionLabel,
  mapConnectionTone,
  mapHeaderMarketStatus,
  withDerivedMarketStatus
} from './header-market-status.mapper';

const HEADER_MARKETS: readonly HeaderMarketOption[] = [
  {
    id: 'adx',
    label: 'ADX',
    timeZone: 'Asia/Dubai',
    indexes: [
      { id: 'fadx15', label: 'FADX 15' },
      { id: 'adi', label: 'ADX General' }
    ]
  },
  {
    id: 'dfm',
    label: 'DFM',
    timeZone: 'Asia/Dubai',
    indexes: [
      { id: 'dfmgi', label: 'DFM General' },
      { id: 'dfmgiall', label: 'DFM All Shares' }
    ]
  },
  {
    id: 'tadawul',
    label: 'Saudi Arabian Stock Market',
    timeZone: 'Asia/Riyadh',
    indexes: [
      { id: 'tasi', label: 'Tadawul All Share' },
      { id: 'nomuc', label: 'Nomu Parallel Market' }
    ]
  }
] as const;

@Injectable()
export class HeaderMarketStatusFacade {
  private readonly marketData = inject(MarketDataService);

  private readonly selectedMarketSubject = new BehaviorSubject<string>(HEADER_MARKETS[0].id);
  private readonly selectedIndexSubject = new BehaviorSubject<string>(HEADER_MARKETS[0].indexes[0].id);

  readonly selectedMarket$ = this.selectedMarketSubject.asObservable();
  readonly selectedIndex$ = this.selectedIndexSubject.asObservable();

  readonly vm$ = combineLatest([
    this.selectedMarket$,
    this.selectedIndex$,
    timer(0, 1000),
    this.marketData.getConnectionState().pipe(startWith(null as WebSocketState | null)),
    combineLatest([this.selectedMarket$, this.selectedIndex$]).pipe(
      distinctUntilChanged(
        ([leftMarket, leftIndex], [rightMarket, rightIndex]) =>
          leftMarket === rightMarket && leftIndex === rightIndex
      ),
      switchMap(([market, indexId]) => {
        const topics = [
          normalizeTopic(`market:${market}:status`),
          normalizeTopic(`market:${market}:summary`),
          normalizeTopic(`market:${market}:index:${indexId}`)
        ];

        return this.marketData.observeMany<unknown>(topics).pipe(
          startWith({} as Record<string, unknown>),
          map((payloads) => ({
            statusPayload: payloads[topics[0]],
            summaryPayload: payloads[topics[1]],
            indexPayload: payloads[topics[2]]
          }))
        );
      })
    )
  ]).pipe(
    map(([market, indexId, _, state, payloads]) => {
      const selectedMarket = HEADER_MARKETS.find((option) => option.id === market) ?? HEADER_MARKETS[0];
      const indexes = selectedMarket.indexes;
      const selectedIndex = indexes.find((index) => index.id === indexId)?.id ?? indexes[0]?.id ?? '';
      const now = new Date();
      const connectionTone = mapConnectionTone(state);
      const rawSnapshot = mapHeaderMarketStatus(
        payloads.summaryPayload,
        payloads.statusPayload,
        payloads.indexPayload
      );
      const snapshot = withDerivedMarketStatus(rawSnapshot, {
        hasSummaryPayload: payloads.summaryPayload !== undefined,
        hasIndexPayload: payloads.indexPayload !== undefined,
        connectionTone
      });

      return {
        markets: HEADER_MARKETS,
        indexes,
        selectedMarket: selectedMarket.id,
        selectedIndex,
        marketTime: formatMarketTime(now, selectedMarket.timeZone),
        marketDate: formatMarketDate(now, selectedMarket.timeZone),
        connectionLabel: mapConnectionLabel(connectionTone),
        connectionTone,
        ...createEmptyHeaderMarketStatusSnapshot(),
        ...snapshot
      } satisfies HeaderMarketStatusViewModel;
    }),
    shareReplay({ bufferSize: 1, refCount: true })
  );

  selectMarket(marketId: string): void {
    const market = HEADER_MARKETS.find((option) => option.id === marketId.toLowerCase());

    if (!market || market.id === this.selectedMarketSubject.value) {
      return;
    }

    this.selectedMarketSubject.next(market.id);

    const currentIndex = this.selectedIndexSubject.value;
    const indexStillValid = market.indexes.some((index) => index.id === currentIndex);

    if (!indexStillValid) {
      this.selectedIndexSubject.next(market.indexes[0]?.id ?? '');
    }
  }

  selectIndex(indexId: string): void {
    const market = HEADER_MARKETS.find((option) => option.id === this.selectedMarketSubject.value);
    if (!market?.indexes.some((index) => index.id === indexId) || indexId === this.selectedIndexSubject.value) {
      return;
    }

    this.selectedIndexSubject.next(indexId);
  }

  getCurrentContext(): { market: string; index: string } {
    return {
      market: this.selectedMarketSubject.value,
      index: this.selectedIndexSubject.value
    };
  }

  restoreContext(market?: string, index?: string): void {
    if (market) {
      this.selectMarket(market);
    }
    if (index) {
      this.selectIndex(index);
    }
  }
}
