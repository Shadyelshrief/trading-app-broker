import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MarketTickerComponent, MarketTickerItem } from './market-ticker.component';

describe('MarketTickerComponent', () => {
  let fixture: ComponentFixture<MarketTickerComponent>;

  const items: MarketTickerItem[] = [
    { id: 'adx:ihc:1', primary: 'IHC', price: 400, quantity: 100 },
    { id: 'dfm:emaar:1', primary: 'EMAAR', price: 12, quantity: 200 }
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [MarketTickerComponent] });
    fixture = TestBed.createComponent(MarketTickerComponent);
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('loading', false);
    fixture.componentRef.setInput('speed', 8);
    fixture.detectChanges();
  });

  it('uses a fixed pixel distance for each completed loop', () => {
    const ticker = fixture.nativeElement.querySelector('.market-ticker') as HTMLElement;
    const track = fixture.nativeElement.querySelector('.market-ticker__track') as HTMLElement;
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 800 });

    track.dispatchEvent(new Event('animationiteration'));
    fixture.detectChanges();

    expect(ticker.style.getPropertyValue('--market-ticker-direction-end')).toBe('-400px');
  });

  it('restarts the scroll animation when its duration changes', () => {
    const track = fixture.nativeElement.querySelector('.market-ticker__track') as HTMLElement;
    const initialAnimationName = track.style.animationName;

    fixture.componentRef.setInput('speed', 120);
    fixture.detectChanges();

    expect(track.style.animationDuration).toBe('120s');
    expect(track.style.animationName).not.toBe(initialAnimationName);
  });
});
