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

describe('Order Entry pre-trade snapshot', () => {
  let fixture: ComponentFixture<OrderEntryComponent>;
  let component: OrderEntryComponent;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/clients/client-1/orders/pre-trade`;
  const snapshot = {
    purchasingPower: 1200.5,
    availableQuantity: 12.5,
    pendingBuyQuantity: 2,
    pendingSellQuantity: 3,
    unsettledBuyQuantity: 4,
    unsettledSellQuantity: 5,
    pendingBuyAmount: 60.5,
    isMargin: true,
    marginableValue: 700,
    coverRatio: 1.25,
    facilityLimit: 2000
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [OrderEntryComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(),
        {
          provide: BrokerLookupsService,
          useValue: {
            searchClients: () => of([]),
            getClientPortfolios: () => of([{ portfolioId: 'portfolio-1', portfolioName: 'Main', currency: 'AED' }]),
            getPortfolioWallets: () => of([
              { walletId: 'wallet-1', walletName: 'Cash', currency: 'AED' },
              { walletId: 'wallet-2', walletName: 'Margin', currency: 'AED' }
            ])
          }
        },
        {
          provide: ReferenceDataLookupsService,
          useValue: {
            getMarkets: () => of([{ id: 'market-1', code: 'DFM', value: 'dfm', label: 'DFM' }]),
            searchAssets: () => of([])
          }
        }
      ]
    }).overrideComponent(OrderEntryComponent, {
      remove: { imports: [OrderEntryMarketDepthComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] }
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    fixture.destroy();
    http.verify();
  });

  function render(): void {
    tick(400);
    fixture.detectChanges();
    flush();
  }

  function selectContext(): void {
    fixture = TestBed.createComponent(OrderEntryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    render();
    component['selectClient']({ clientId: 'client-1', clientName: 'Test Client' });
    component['selectPortfolio']('portfolio-1');
    component['form'].controls.market.setValue('dfm');
    component['selectMarket']('dfm');
    component['selectSymbol']({
      productId: 'asset-1', marketId: 'market-1', symbolId: 'EMAAR', symbolName: 'Emaar',
      symbolShortName: 'EMAAR', market: 'DFM', currency: 'AED', tradingEnabled: true, productEnabled: true
    });
    http.expectOne((request) => request.url.endsWith('/orders/sessions')).flush({
      body: [{ id: 'session-1', name: 'Regular', isDefault: true }]
    });
    render();
  }

  function displayedValues(): Record<string, string> {
    const entries = fixture.nativeElement.querySelectorAll('[aria-label="Pre-trade snapshot"] dl > div') as NodeListOf<HTMLElement>;
    return Object.fromEntries(Array.from(entries, (entry) => [
      entry.querySelector('dt')?.textContent?.trim() ?? '',
      entry.querySelector('dd')?.textContent?.trim() ?? ''
    ]));
  }

  it('waits for all four identifiers, requests the snapshot, and displays all eleven values', fakeAsync(() => {
    selectContext();
    http.expectNone((request) => request.url.endsWith('/pre-trade'));
    component['form'].controls.cashAccountId.setValue('wallet-1');
    render();

    const request = http.expectOne((candidate) => candidate.url === url);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.keys().sort()).toEqual(['assetId', 'portfolioId', 'walletId']);
    expect(request.request.params.get('assetId')).toBe('asset-1');
    expect(request.request.params.get('portfolioId')).toBe('portfolio-1');
    expect(request.request.params.get('walletId')).toBe('wallet-1');
    request.flush({ status: 'SUCCESS', body: snapshot });
    render();

    expect(displayedValues()).toEqual({
      'Purchasing Power': '1,200.50', 'Available Quantity': '12.5',
      'Pending Buy Quantity': '2', 'Pending Sell Quantity': '3',
      'Unsettled Buy Quantity': '4', 'Unsettled Sell Quantity': '5',
      'Pending Buy Amount': '60.50', 'Margin Account': 'Yes',
      'Marginable Value': '700.00', 'Cover Ratio': '1.25', 'Facility Limit': '2,000.00'
    });
    component['form'].patchValue({ quantity: 100000, orderPrice: 100 });
    component['form'].controls.cashAccountId.setValue('wallet-1');
    component['facade'].clearResult();
    render();
    expect(component['form'].valid).toBeTrue();
    http.expectNone((candidate) => candidate.url.endsWith('/pre-trade'));
  }));

  it('clears stale values on wallet changes and cancels the request when the client changes', fakeAsync(() => {
    selectContext();
    component['form'].controls.cashAccountId.setValue('wallet-1');
    render();
    http.expectOne((request) => request.url === url).flush({ status: 'SUCCESS', body: snapshot });
    render();

    component['form'].controls.cashAccountId.setValue('wallet-2');
    render();
    expect(displayedValues()).toEqual({});
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    const pending = http.expectOne((request) => request.url === url && request.params.get('walletId') === 'wallet-2');

    component['selectClient']({ clientId: 'client-2', clientName: 'Other Client' });
    render();
    expect(pending.cancelled).toBeTrue();
    expect(displayedValues()).toEqual({});
    http.expectNone((request) => request.url.endsWith('/pre-trade'));
  }));

  it('keeps zero and false values and renders unavailable margin fields as dashes', fakeAsync(() => {
    selectContext();
    component['form'].controls.cashAccountId.setValue('wallet-1');
    render();
    http.expectOne((request) => request.url === url).flush({
      status: 'SUCCESS',
      body: {
        purchasingPower: 0, availableQuantity: 0, pendingBuyQuantity: 0, pendingSellQuantity: 0,
        unsettledBuyQuantity: 0, unsettledSellQuantity: 0, pendingBuyAmount: 0, isMargin: false,
        marginableValue: null, coverRatio: null, facilityLimit: null
      }
    });
    render();
    expect(displayedValues()).toEqual({
      'Purchasing Power': '0.00', 'Available Quantity': '0', 'Pending Buy Quantity': '0',
      'Pending Sell Quantity': '0', 'Unsettled Buy Quantity': '0', 'Unsettled Sell Quantity': '0',
      'Pending Buy Amount': '0.00', 'Margin Account': 'No',
      'Marginable Value': '--', 'Cover Ratio': '--', 'Facility Limit': '--'
    });
  }));

  it('renders the snapshot directly below the NAT/MID range', fakeAsync(() => {
    selectContext();
    component['form'].controls.cashAccountId.setValue('wallet-1');
    render();
    http.expectOne((request) => request.url === url).flush({ status: 'SUCCESS', body: snapshot });
    render();

    const host = fixture.nativeElement as HTMLElement;
    const range = host.querySelector('.order-entry__nat-mid');
    const preTrade = host.querySelector('[aria-label="Pre-trade snapshot"]');

    expect(range?.nextElementSibling).toBe(preTrade);
  }));

  it('keeps all snapshot values inside narrow and wide widgets', fakeAsync(() => {
    selectContext();
    component['form'].controls.cashAccountId.setValue('wallet-1');
    render();
    http.expectOne((request) => request.url === url).flush({ status: 'SUCCESS', body: snapshot });
    render();
    const host = fixture.nativeElement as HTMLElement;
    const section = host.querySelector('[aria-label="Pre-trade snapshot"]') as HTMLElement;

    for (const width of [320, 768, 1440]) {
      host.style.width = `${width}px`;
      render();
      const bounds = section.getBoundingClientRect();
      expect(bounds.width).toBeGreaterThan(0);
      expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth + 1);
      for (const value of Array.from(section.querySelectorAll('dd'))) {
        const rect = value.getBoundingClientRect();
        expect(rect.left).toBeGreaterThanOrEqual(bounds.left);
        expect(rect.right).toBeLessThanOrEqual(bounds.right);
      }
    }
  }));

  for (const failure of ['http', 'application', 'missing body', 'malformed body'] as const) {
    it(`shows a recoverable ${failure} error without blocking order validation`, fakeAsync(() => {
      selectContext();
      component['form'].patchValue({ cashAccountId: 'wallet-1', quantity: 10, orderPrice: 1 });
      render();
      const request = http.expectOne((candidate) => candidate.url === url);
      if (failure === 'http') {
        request.flush({ message: 'Snapshot unavailable' }, { status: 503, statusText: 'Unavailable' });
      } else if (failure === 'application') {
        request.flush({ status: 'ERROR_POPUP', message: 'Snapshot unavailable', body: snapshot });
      } else {
        request.flush({ status: 'SUCCESS', body: failure === 'malformed body' ? { ...snapshot, purchasingPower: null } : null });
      }
      render();
      expect(displayedValues()).toEqual({});
      expect(component['form'].valid).toBeTrue();
      const section = fixture.nativeElement.querySelector('[aria-label="Pre-trade snapshot"]') as HTMLElement;
      expect(section.querySelector('[role="alert"]')?.textContent?.trim()).toBeTruthy();
      section.querySelector<HTMLButtonElement>('button')?.click();
      render();
      http.expectOne((candidate) => candidate.url === url).flush({ status: 'SUCCESS', body: snapshot });
      render();
      expect(displayedValues()['Purchasing Power']).toBe('1,200.50');
    }));
  }

  for (const change of ['portfolio', 'market', 'clear'] as const) {
    it(`clears the snapshot when ${change} resets required selections`, fakeAsync(() => {
      selectContext();
      component['form'].controls.cashAccountId.setValue('wallet-1');
      render();
      http.expectOne((request) => request.url === url).flush({ status: 'SUCCESS', body: snapshot });
      render();

      if (change === 'portfolio') component['selectPortfolio']('portfolio-2');
      if (change === 'market') component['selectMarket']('adx');
      if (change === 'clear') component['clear']();
      render();
      expect(displayedValues()).toEqual({});
      http.expectNone((request) => request.url.endsWith('/pre-trade'));
    }));
  }

  it('fetches a new snapshot when the asset changes', fakeAsync(() => {
    selectContext();
    component['form'].controls.cashAccountId.setValue('wallet-1');
    render();
    http.expectOne((request) => request.url === url).flush({ status: 'SUCCESS', body: snapshot });
    render();

    component['selectSymbol']({
      productId: 'asset-2', marketId: 'market-1', symbolId: 'DIB', symbolName: 'Dubai Islamic Bank',
      symbolShortName: 'DIB', market: 'DFM', currency: 'AED', tradingEnabled: true, productEnabled: true
    });
    http.expectOne((request) => request.url.endsWith('/orders/sessions')).flush({
      body: [{ id: 'session-1', name: 'Regular', isDefault: true }]
    });
    render();
    expect(displayedValues()).toEqual({});
    http.expectOne((request) => request.url === url && request.params.get('assetId') === 'asset-2')
      .flush({ status: 'SUCCESS', body: { ...snapshot, availableQuantity: 99 } });
    render();
    expect(displayedValues()['Available Quantity']).toBe('99');
  }));
});
