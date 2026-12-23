import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { MarketDataService } from './market-data.service';
import { MarketWebsocketService } from './market-websocket.service';

describe('MarketDataService snapshot batching', () => {
  it('coalesces 1000 ticks into one latest snapshot while preserving raw events', fakeAsync(() => {
    const messages = new Subject<any>();
    TestBed.configureTestingModule({ providers: [
      MarketDataService,
      { provide: MarketWebsocketService, useValue: {
        observeMessages: () => messages, connect: () => undefined,
        subscribeTopic: () => undefined, unsubscribeTopic: () => undefined
      } }
    ] });
    const service = TestBed.inject(MarketDataService);
    const topics = Array.from({ length: 100 }, (_, i) => `market:adx:sym${i}:tick`);
    const snapshots: Record<string, { price: number }>[] = [];
    let rawCount = 0;
    const raw = service.observe(topics[0]).subscribe(() => rawCount++);
    const subscription = service.observeMany<{ price: number }>(topics).subscribe((value) => snapshots.push(value));
    tick(100);
    snapshots.length = 0;
    for (let i = 0; i < 1000; i++) {
      messages.next({ topic: topics[i % 100], payload: { price: i } });
    }
    expect(rawCount).toBe(10);
    expect(snapshots.length).toBe(0);
    tick(100);
    expect(snapshots.length).toBe(1);
    expect(Object.keys(snapshots[0]).length).toBe(100);
    expect(snapshots[0][topics[0]].price).toBe(900);
    expect(snapshots[0][topics[99]].price).toBe(999);
    subscription.unsubscribe();
    raw.unsubscribe();
    messages.complete();
  }));
});
