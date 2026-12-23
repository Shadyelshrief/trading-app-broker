import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { ProductDetailsDialogService } from '../../market/price-quote/product-details-dialog.service';
import { ReferenceDataLookupsService } from '../../shared/lookups/reference-data-lookups.service';
import { TradingTickerComponent } from './trading-ticker.component';
import { TradingTickerFacade } from './trading-ticker.facade';

describe('TradingTickerComponent', () => {
  it('applies speed changes on the input event', () => {
    const updateSpeed = jasmine.createSpy('updateSpeed');
    const facade = {
      vm$: of({
        items: [],
        settings: { market: 'all', sector: 'all', mode: 'MARKET_FEED', speed: 34 },
        sectorOptions: ['all'],
        loading: false,
        connectionState: 'CONNECTED'
      }),
      updateMarket: () => undefined,
      updateSector: () => undefined,
      updateMode: () => undefined,
      updateSpeed
    };

    TestBed.configureTestingModule({
      imports: [TradingTickerComponent, NoopAnimationsModule],
      providers: [
        { provide: ProductDetailsDialogService, useValue: { open: () => undefined } },
        { provide: ReferenceDataLookupsService, useValue: { getMarkets: () => of([]) } }
      ]
    });
    TestBed.overrideComponent(TradingTickerComponent, {
      set: { providers: [{ provide: TradingTickerFacade, useValue: facade }] }
    });

    const fixture = TestBed.createComponent(TradingTickerComponent);
    fixture.detectChanges();
    const speedInput = fixture.nativeElement.querySelector('input[type="number"]') as HTMLInputElement;

    speedInput.value = '18';
    speedInput.dispatchEvent(new Event('input'));

    expect(updateSpeed).toHaveBeenCalledOnceWith(18);
  });
});
