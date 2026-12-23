import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

@Component({
  standalone: true,
  template: '<section class="market-depth-page"><div class="market-depth-page__toolbar" style="height:100px">Filters</div><div class="market-depth-page__book">Book</div></section>',
  styleUrls: ['../../../market/market-depth-by-order/market-depth-by-order.component.scss']
})
class ScopedOrderBookTestComponent {}

describe('shared Golden Layout screen scrolling', () => {
  it('keeps content reachable in both axes when a widget is narrow and short', () => {
    const host = document.createElement('div');
    host.className = 'lm_content';
    host.style.cssText = 'position:relative;width:180px;height:90px;';
    host.innerHTML = '<section class="time-sales"><div class="time-sales__filters" style="height:64px">Filters</div><div class="time-sales__grid">Data</div></section>';
    document.body.appendChild(host);

    try {
      const screen = host.firstElementChild as HTMLElement;
      expect(getComputedStyle(host).overflowX).toBe('auto');
      expect(getComputedStyle(host).overflowY).toBe('auto');
      expect(host.scrollWidth).toBeGreaterThan(host.clientWidth);
      expect(host.scrollHeight).toBeGreaterThan(host.clientHeight);
      expect(screen.getBoundingClientRect().width).toBeGreaterThanOrEqual(704);
      expect(screen.getBoundingClientRect().height).toBeGreaterThanOrEqual(336);
      host.scrollLeft = 80;
      host.scrollTop = 60;
      expect(host.scrollLeft).toBeGreaterThan(0);
      expect(host.scrollTop).toBeGreaterThan(0);
      expect(getComputedStyle(screen).overflowY).toBe('auto');
      expect(screen.querySelector('.time-sales__grid')!.getBoundingClientRect().height).toBeGreaterThanOrEqual(150);
    } finally {
      host.remove();
    }
  });

  it('preserves scrollable book height with the real scoped widget styles loaded', () => {
    TestBed.configureTestingModule({ imports: [ScopedOrderBookTestComponent] });
    const fixture = TestBed.createComponent(ScopedOrderBookTestComponent);
    const host = document.createElement('div');
    host.className = 'lm_content';
    host.style.cssText = 'position:relative;width:180px;height:90px;';
    host.appendChild(fixture.nativeElement);
    document.body.appendChild(host);
    fixture.detectChanges();

    try {
      const screen = host.querySelector('.market-depth-page') as HTMLElement;
      const book = screen.querySelector('.market-depth-page__book') as HTMLElement;
      expect(book.getBoundingClientRect().height).toBeGreaterThanOrEqual(150);
      expect(getComputedStyle(book).flexShrink).toBe('0');
      expect(host.scrollHeight).toBeGreaterThan(host.clientHeight);
      host.scrollTop = 60;
      expect(host.scrollTop).toBeGreaterThan(0);
      expect(host.scrollWidth).toBeGreaterThan(host.clientWidth);
    } finally {
      fixture.destroy();
      host.remove();
    }
  });
});
