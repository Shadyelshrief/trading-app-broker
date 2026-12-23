import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NEVER, of, Subject } from 'rxjs';

import { MarketDataService } from '../../core/market-data';
import { ReferenceDataLookupsService } from '../../shared/lookups/reference-data-lookups.service';
import { TimeSalesFacade } from './time-sales.facade';
import { TimeSalesViewModel } from './time-sales.models';

describe('TimeSalesFacade', () => {
  it('renders a burst once while retaining every trade in newest-first order', fakeAsync(() => {
    const trades = new Subject<unknown>();
    TestBed.configureTestingModule({ providers: [
      TimeSalesFacade,
      { provide: MarketDataService, useValue: {
        observe: () => trades,
        getConnectionState: () => of({ status: 'connected' })
      } },
      { provide: ReferenceDataLookupsService, useValue: {
        getAllAssets: () => of([{ symbol: 'IHC', name: 'IHC', label: 'IHC', marketCode: 'ADX', value: 'IHC' }]),
        searchAssets: () => of([])
      } }
    ] });
    const updates: TimeSalesViewModel[] = [];
    const subscription = TestBed.inject(TimeSalesFacade).vm$.subscribe((vm) => updates.push(vm));
    updates.length = 0;
    for (let i = 0; i < 1000; i++) {
      trades.next({ symbol: 'IHC', price: 400, quantity: i + 1, sequence: String(i) });
    }
    expect(updates.length).toBe(0);
    tick(100);
    expect(updates.length).toBe(1);
    expect(updates[0].rows.length).toBe(1000);
    expect(updates[0].rows[0].executedQuantity).toBe(1000);
    expect(updates[0].rows[999].executedQuantity).toBe(1);
    tick(500);
    expect(updates.length).toBe(1);
    subscription.unsubscribe();
  }));

  it('subscribes to API asset topics instead of anonymous market-wide trade topics', () => {
    const observe = jasmine.createSpy('observe').and.returnValue(NEVER);

    TestBed.configureTestingModule({
      providers: [
        TimeSalesFacade,
        {
          provide: MarketDataService,
          useValue: {
            observe,
            getConnectionState: () => of({
              status: 'connected',
              reconnectAttempt: 0,
              connectedAt: 1,
              authenticatedAt: 1,
              lastMessageAt: 1,
              lastError: null
            })
          }
        },
        {
          provide: ReferenceDataLookupsService,
          useValue: {
            getAllAssets: () =>
              of([
                {
                  id: 'asset-1',
                  symbol: 'IHC',
                  name: 'International Holding Company',
                  label: 'IHC - International Holding Company',
                  marketCode: 'ADX',
                  value: 'IHC',
                  currency: 'AED'
                },
                {
                  id: 'asset-2',
                  symbol: 'EMAAR',
                  name: 'Emaar Properties',
                  label: 'EMAAR - Emaar Properties',
                  marketCode: 'DFM',
                  value: 'EMAAR',
                  currency: 'AED'
                }
              ]),
            searchAssets: () => of([])
          }
        }
      ]
    });

    const subscription = TestBed.inject(TimeSalesFacade).vm$.subscribe();
    const topics = observe.calls.allArgs().map(([topic]) => topic as string);

    expect(topics).toContain('market:adx:ihc:trades');
    expect(topics).toContain('market:dfm:emaar:trades');
    expect(topics).not.toContain('market:adx:trades');
    expect(topics).not.toContain('market:dfm:trades');
    subscription.unsubscribe();
  });
});
