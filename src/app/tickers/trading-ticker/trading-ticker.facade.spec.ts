import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';

import { MarketDataService } from '../../core/market-data';
import { TradingTickerFacade } from './trading-ticker.facade';
import type { TradingTickerViewModel } from './trading-ticker.models';

describe('TradingTickerFacade', () => {
  const storageKey = 'trading-ticker-settings-v1';

  afterEach(() => localStorage.removeItem(storageKey));

  it('starts the all-market feed without loading watchlists', () => {
    const observe = jasmine.createSpy('observe').and.returnValue(new Subject<unknown>());

    TestBed.configureTestingModule({
      providers: [
        TradingTickerFacade,
        {
          provide: MarketDataService,
          useValue: {
            observe,
            getConnectionState: () => of(null)
          }
        }
      ]
    });

    const facade = TestBed.inject(TradingTickerFacade);
    const subscription = facade.vm$.subscribe();

    expect(observe).toHaveBeenCalledWith('market:adx:ihc:trades');
    expect(observe).toHaveBeenCalledWith('market:dfm:emaar:trades');
    expect(observe).toHaveBeenCalledWith('market:tadawul:aramco:trades');
    subscription.unsubscribe();
  });

  it('changes ticker speed without clearing items or rebuilding the feed', () => {
    localStorage.removeItem(storageKey);
    const streams = new Map<string, Subject<unknown>>();
    const observe = jasmine.createSpy('observe').and.callFake((topic: string) => {
      const stream = new Subject<unknown>();
      streams.set(topic, stream);
      return stream;
    });

    TestBed.configureTestingModule({
      providers: [
        TradingTickerFacade,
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
        }
      ]
    });

    const facade = TestBed.inject(TradingTickerFacade);
    let latest: TradingTickerViewModel | undefined;
    const subscription = facade.vm$.subscribe((vm) => (latest = vm));

    streams
      .get('market:adx:aldar:trades')
      ?.next({ symbolId: 'ALDAR', symbolName: 'Aldar Properties', price: 5.25, quantity: 100 });
    const subscriptionCount = observe.calls.count();

    expect(latest?.items.map((item) => item.symbolId)).toEqual(['ALDAR']);

    facade.updateSpeed(18);

    expect(latest?.settings.speed).toBe(18);
    expect(latest?.items.map((item) => item.symbolId)).toEqual(['ALDAR']);
    expect(observe.calls.count()).toBe(subscriptionCount);
    subscription.unsubscribe();
  });
});
