import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { BrokerLookupsService } from '../../shared/lookups/broker-lookups.service';
import { ReferenceDataLookupsService } from '../../shared/lookups/reference-data-lookups.service';
import { OrderEntryMarketDepthComponent } from './order-entry-market-depth.component';
import { OrderEntryComponent } from './order-entry.component';

describe('Order Entry amount and preview actions', () => {
  let fixture: ComponentFixture<OrderEntryComponent>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/clients/client-1/orders/calculate`;
  const response = { status: 'SUCCESS', body: {
    tradeValue: 125, estimatedCommission: 2, estimatedVat: 0.1, totalRequiredOrReceived: 127.1
  } };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrderEntryComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations(),
        { provide: BrokerLookupsService, useValue: {
          searchClients: () => of([]), getClientPortfolios: () => of([]), getPortfolioWallets: () => of([])
        } },
        { provide: ReferenceDataLookupsService, useValue: {
          getMarkets: () => of([{ id: 'market-1', code: 'DFM', value: 'dfm', label: 'DFM' }]),
          searchAssets: () => of([{ id: 'asset-1', symbol: 'EMAAR', marketCode: 'DFM', label: 'EMAAR' }])
        } }
      ]
    }).overrideComponent(OrderEntryComponent, {
      remove: { imports: [OrderEntryMarketDepthComponent] }, add: { schemas: [NO_ERRORS_SCHEMA] }
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => { fixture.destroy(); http.verify(); });

  function render(): void { tick(400); fixture.detectChanges(); flush(); }
  function fillOrder(): void {
    fixture = TestBed.createComponent(OrderEntryComponent);
    fixture.detectChanges();
    render();
    fixture.componentInstance['form'].patchValue({
      clientId: 'client-1', portfolioId: 'portfolio-1', cashAccountId: 'wallet-1',
      market: 'dfm', symbolId: 'EMAAR', sessionId: 'session-1', quantity: 10, orderPrice: 12.5
    });
    render();
  }
  function button(action: string): HTMLButtonElement {
    return Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .find((element) => element.textContent?.trim() === action)!;
  }

  it('omits the removed Simulate action', fakeAsync(() => {
    fillOrder();
    const actions = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
      .map((element) => element.textContent?.trim());
    expect(actions).not.toContain('Simulate');
  }));

  it('displays Price × Quantity immediately, recomputes after edits, and clears on reset', fakeAsync(() => {
    fillOrder();
    const controls = fixture.componentInstance['form'].controls;
    const amount = fixture.nativeElement.querySelector('[formControlName="tradeAmount"]') as HTMLInputElement;
    expect(amount.value).toBe('125');
    expect(amount.disabled).toBeTrue();
    controls.quantity.setValue(20);
    expect(amount.value).toBe('250');
    controls.orderPrice.setValue(0.1);
    expect(amount.value).toBe('2');
    controls.quantity.setValue(3);
    expect(Number(amount.value)).toBe(0.3);
    controls.orderPrice.setValue(undefined);
    expect(amount.value).toBe('');
    button('Clear').click();
    render();
    expect(amount.value).toBe('');
  }));

  it('Calculate posts the entered order and displays the preview totals', fakeAsync(() => {
      fillOrder();
      expect(button('Calculate').disabled).toBeFalse();
      button('Calculate').click();
      const request = http.expectOne(url);
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toEqual({ targetClientId: 'client-1', portfolioId: 'portfolio-1',
        walletId: 'wallet-1', assetId: 'asset-1', marketId: 'market-1', direction: 'BUY',
        orderType: 'LIMIT', timeInForce: 'DAY', quantity: 10, price: 12.5 });
      render();
      expect(button('Calculate').disabled).toBeTrue();
      request.flush(response);
      render();
      const result = fixture.nativeElement.querySelector('.order-entry__result') as HTMLElement;
      expect(result?.textContent).toContain('127.10');
      expect(result?.textContent).toContain('125.00');
      expect(result?.textContent).toContain('2.10');
      expect(button('Calculate').disabled).toBeFalse();
      http.expectNone((candidate) => candidate.url.endsWith('/orders'));
  }));

  it('Calculate shows HTTP errors and allows a successful retry', fakeAsync(() => {
      fillOrder();
      button('Calculate').click();
      http.expectOne(url).flush({ message: 'Calculation service unavailable.' }, { status: 503, statusText: 'Unavailable' });
      render();
      expect(fixture.nativeElement.querySelector('.order-entry__error')?.textContent).toContain('Calculation service unavailable.');
      expect(button('Calculate').disabled).toBeFalse();
      button('Calculate').click();
      http.expectOne(url).flush(response);
      render();
      expect(fixture.nativeElement.querySelector('.order-entry__error')).toBeNull();
      expect(fixture.nativeElement.querySelector('.order-entry__result')?.textContent).toContain('127.10');
  }));

  it('Calculate reports a business rejection instead of fabricated successful totals', fakeAsync(() => {
      fillOrder();
      button('Calculate').click();
      http.expectOne(url).flush({ status: 'ERROR_POPUP', message: 'Price is outside the allowed range.', body: null });
      render();
      expect(fixture.nativeElement.querySelector('.order-entry__error')?.textContent).toContain('Price is outside the allowed range.');
      expect(fixture.nativeElement.querySelector('.order-entry__result')).toBeNull();
  }));
});
