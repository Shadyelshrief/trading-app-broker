import { TestBed } from '@angular/core/testing';
import { Observable, of } from 'rxjs';

import { MarketDataService } from '../../core/market-data';
import { ReferenceDataLookupsService } from '../../shared/lookups/reference-data-lookups.service';
import { TopSymbolsFacade } from './top-symbols.facade';
import { TopSymbolsViewModel } from './top-symbols.models';

describe('TopSymbolsFacade', () => {
  it('keeps feed subscriptions and columns stable while adjusting ranking controls', () => {
    let subscriptions = 0;
    let teardowns = 0;
    TestBed.configureTestingModule({ providers: [
      TopSymbolsFacade,
      { provide: ReferenceDataLookupsService, useValue: { getAssetsByMarket: () => of([]) } },
      { provide: MarketDataService, useValue: {
        getConnectionState: () => of({ status: 'connected' }),
        observeMany: () => new Observable((subscriber) => {
          subscriptions++;
          subscriber.next({});
          return () => teardowns++;
        })
      } }
    ] });
    const facade = TestBed.inject(TopSymbolsFacade);
    const subscription = facade.vm$.subscribe();
    const columns = facade.columns('MOST_ACTIVE_VOLUME');
    facade.selectNumberOfSymbols(20);
    facade.selectView('TOP_GAINERS_PERCENT');
    expect(subscriptions).toBe(2);
    expect(teardowns).toBe(0);
    expect(facade.columns('MOST_ACTIVE_VOLUME')).toBe(columns);
    expect(facade.columns('TOP_GAINERS_PERCENT')).not.toBe(columns);
    subscription.unsubscribe();
    expect(teardowns).toBe(2);
  });

  beforeEach(() => {
    localStorage.removeItem('top-symbols-settings-v1');
  });

  afterEach(() => {
    localStorage.removeItem('top-symbols-settings-v1');
  });

  it('uses backend market assets to include symbols outside the fallback list', () => {
    const dynamicTopic = 'market:adx:newco:tick';
    const marketData = {
      observeMany: (topics: string[]) => of(
        topics.includes(dynamicTopic)
          ? {
              [dynamicTopic]: {
                symbol: 'NEWCO',
                last_price: 25.5,
                total_volume: 7500,
                change: 1.25,
                change_percent: 5,
                timestamp: 1_788_560_000_000
              }
            }
          : {}
      ),
      getConnectionState: () => of({
        status: 'authenticated',
        reconnectAttempt: 0,
        connectedAt: 1,
        authenticatedAt: 1,
        lastMessageAt: 1,
        lastError: null
      })
    };
    const referenceData = {
      getAssetsByMarket: () => of([
        {
          id: 'asset-newco',
          symbol: 'NEWCO',
          marketCode: 'ADX',
          value: 'NEWCO',
          label: 'NEWCO - New Company',
          name: 'New Company',
          sector: 'Industrials',
          status: 'ACTIVE',
          currency: 'AED'
        }
      ])
    };

    TestBed.configureTestingModule({
      providers: [
        TopSymbolsFacade,
        { provide: MarketDataService, useValue: marketData },
        { provide: ReferenceDataLookupsService, useValue: referenceData }
      ]
    });

    let latest: TopSymbolsViewModel | undefined;
    const subscription = TestBed.inject(TopSymbolsFacade).vm$.subscribe((vm) => (latest = vm));

    expect(latest?.rows.map((row) => row.symbolId)).toContain('NEWCO');
    expect(latest?.rows.find((row) => row.symbolId === 'NEWCO')?.symbolName).toBe('New Company');
    subscription.unsubscribe();
  });

  it('uses the selected symbol count for assets that have not received a tick yet', () => {
    const assets = Array.from({ length: 15 }, (_, index) => {
      const symbol = `SYM${index + 1}`;

      return {
        id: `asset-${index + 1}`,
        symbol,
        marketCode: 'ADX',
        value: symbol,
        label: `${symbol} - Company ${index + 1}`,
        name: `Company ${index + 1}`,
        status: 'ACTIVE',
        currency: 'AED'
      };
    });
    const marketData = {
      observeMany: () => of({}),
      getConnectionState: () => of({
        status: 'authenticated',
        reconnectAttempt: 0,
        connectedAt: 1,
        authenticatedAt: 1,
        lastMessageAt: 1,
        lastError: null
      })
    };
    const referenceData = {
      getAssetsByMarket: () => of(assets)
    };

    TestBed.configureTestingModule({
      providers: [
        TopSymbolsFacade,
        { provide: MarketDataService, useValue: marketData },
        { provide: ReferenceDataLookupsService, useValue: referenceData }
      ]
    });

    const facade = TestBed.inject(TopSymbolsFacade);
    let latest: TopSymbolsViewModel | undefined;
    const subscription = facade.vm$.subscribe((vm) => (latest = vm));

    facade.selectNumberOfSymbols(20);

    expect(latest?.filters.numberOfSymbols).toBe(20);
    expect(latest?.rows.length).toBe(15);
    subscription.unsubscribe();
  });
});
