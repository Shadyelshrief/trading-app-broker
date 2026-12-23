import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { EMPTY, of } from 'rxjs';

import { MarketDataService } from '../../market-data';
import { CrossWindowWorkspaceService } from '../workspace/cross-window-workspace.service';
import { HeaderMarketStatusComponent } from './header-market-status.component';
import { HeaderMarketStatusFacade } from './header-market-status.facade';

describe('independent market status rows', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HeaderMarketStatusComponent, NoopAnimationsModule],
      providers: [
        { provide: MarketDataService, useValue: { getConnectionState: () => of(null), observeMany: () => of({}) } },
        { provide: CrossWindowWorkspaceService, useValue: { observe: () => EMPTY, publish: () => undefined } }
      ]
    });
  });

  it('keeps each row market and index independent', () => {
    const first = TestBed.createComponent(HeaderMarketStatusComponent);
    const second = TestBed.createComponent(HeaderMarketStatusComponent);
    const firstState = first.debugElement.injector.get(HeaderMarketStatusFacade);
    const secondState = second.debugElement.injector.get(HeaderMarketStatusFacade);

    firstState.selectMarket('dfm');
    secondState.selectMarket('adx');

    expect(firstState).not.toBe(secondState);
    expect(firstState.getCurrentContext()).toEqual({ market: 'dfm', index: 'dfmgi' });
    expect(secondState.getCurrentContext()).toEqual({ market: 'adx', index: 'fadx15' });
  });

  it('supports Saudi market status and rejects an index belonging to another market', () => {
    const fixture = TestBed.createComponent(HeaderMarketStatusComponent);
    const state = fixture.debugElement.injector.get(HeaderMarketStatusFacade);
    state.selectMarket('tadawul');
    state.selectIndex('dfmgi');

    expect(state.getCurrentContext()).toEqual({ market: 'tadawul', index: 'tasi' });
  });

  it('renders a compact row and keeps all metrics horizontally reachable on narrow screens', fakeAsync(() => {
    const fixture = TestBed.createComponent(HeaderMarketStatusComponent);
    fixture.componentRef.setInput('closable', true);
    fixture.componentRef.setInput('selection', { market: 'dfm', index: 'dfmgi' });
    const host = fixture.nativeElement as HTMLElement;
    host.style.width = '1400px';
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();
    tick(0);
    fixture.detectChanges();

    expect(host.getBoundingClientRect().height).toBeLessThanOrEqual(34);
    expect(host.textContent).toContain('DFM');

    host.style.width = '320px';
    const scroll = host.querySelector('.header-market-status__scroll') as HTMLElement;
    const metrics = Array.from(host.querySelectorAll<HTMLElement>('.header-market-status__metric'));
    expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth);
    expect(metrics.every((metric) => getComputedStyle(metric).display !== 'none')).toBeTrue();
    scroll.scrollLeft = 100;
    expect(scroll.scrollLeft).toBeGreaterThan(0);
    expect(host.querySelector('button')!.getBoundingClientRect().right).toBeLessThanOrEqual(host.getBoundingClientRect().right);
    fixture.destroy();
  }));
});
