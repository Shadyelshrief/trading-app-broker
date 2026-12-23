import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { OrderEntryComponent } from './order-entry.component';
import { OrderEntryFacade } from './order-entry.facade';
import { OrderEntryMarketDepthComponent } from './order-entry-market-depth.component';
import { resolveExpiryDateState } from './order-entry.mapper';

describe('resolveExpiryDateState', () => {
  it('allows a custom expiry only for Good Till Date', () => {
    expect(resolveExpiryDateState('GTD', '2026-09-15', '2026-08-29')).toEqual({ value: '2026-09-15', enabled: true });
  });

  it('uses the trading date for day-based instructions and clears GTC', () => {
    expect(resolveExpiryDateState('DAY', '2026-09-15', '2026-08-29')).toEqual({ value: '2026-08-29', enabled: false });
    expect(resolveExpiryDateState('GTC', '2026-09-15', '2026-08-29')).toEqual({ value: '', enabled: false });
  });

  for (const [date, expected] of [
    ['2026-09-07', '2026-09-11'],
    ['2026-09-11', '2026-09-11'],
    ['2026-09-05', '2026-09-11'],
    ['2026-12-31', '2027-01-01']
  ]) {
    it(`sets GTW to Friday ${expected} from ${date}`, () => {
      expect(resolveExpiryDateState('GTW', '', date)).toEqual({ value: expected, enabled: false });
    });
  }

  for (const [date, expected] of [
    ['2026-09-05', '2026-09-30'],
    ['2026-02-01', '2026-02-28'],
    ['2028-02-01', '2028-02-29'],
    ['2026-12-31', '2026-12-31']
  ]) {
    it(`sets GTM to month end ${expected} from ${date}`, () => {
      expect(resolveExpiryDateState('GTM', '', date)).toEqual({ value: expected, enabled: false });
    });
  }

  for (const goodTill of ['GTC', 'FOK', 'FAK', 'AT_OPENING'] as const) {
    it(`clears stale expiry for ${goodTill}`, () => {
      expect(resolveExpiryDateState(goodTill, '2026-09-15', '2026-09-05')).toEqual({ value: '', enabled: false });
    });
  }
});

describe('Order Entry expiry controls', () => {
  beforeEach(() => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date('2026-09-05T12:00:00Z'));
    TestBed.configureTestingModule({
      imports: [OrderEntryComponent],
      providers: [provideNoopAnimations()]
    }).overrideComponent(OrderEntryComponent, {
      remove: { imports: [OrderEntryMarketDepthComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] }
    }).overrideComponent(OrderEntryComponent, {
      set: { providers: [{ provide: OrderEntryFacade, useValue: {
        vm$: of({ clientOptions: [], portfolioOptions: [], cashAccountOptions: [], symbolOptions: [],
          lookups: null, symbolOptionsState: null, selectedClient: null, selectedSymbol: null, calculation: null }),
        preTrade$: of({ snapshot: null, loading: false }),
        clientOptions$: of([]), symbolOrderOptions$: of(null),
        selectCashAccount: () => {}, selectClient: () => {}, selectMarket: () => {}, selectSymbol: () => {},
        clearResult: () => {}, updateClientQuery: () => {}, updateSymbolQuery: () => {}
      } }] }
    });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    jasmine.clock().uninstall();
  });

  it('updates the displayed date when Good Till changes and restores DAY on Clear', () => {
    const fixture = TestBed.createComponent(OrderEntryComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    const controls = component['form'].controls;
    const input = fixture.nativeElement.querySelector('input[formControlName="expiryDate"]') as HTMLInputElement;
    expect(input.value).toBe('2026-09-05');
    expect(input.disabled).toBeTrue();
    controls.goodTill.setValue('GTM');
    fixture.detectChanges();
    expect(input.value).toBe('2026-09-30');
    expect(component['currentOrder']().expiryDate).toBe('2026-09-30');
    controls.goodTill.setValue('GTW');
    fixture.detectChanges();
    expect(input.value).toBe('2026-09-11');
    component['clear']();
    fixture.detectChanges();
    expect(controls.goodTill.value).toBe('DAY');
    expect(input.value).toBe('2026-09-05');
    expect(input.disabled).toBeTrue();
  });

  it('requires a custom future GTD date and removes expiry validation for undated choices', () => {
    const fixture = TestBed.createComponent(OrderEntryComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    const controls = component['form'].controls;
    controls.goodTill.setValue('GTM');
    controls.goodTill.setValue('GTD');
    expect(controls.expiryDate.enabled).toBeTrue();
    expect(controls.expiryDate.value).toBe('');
    expect(controls.expiryDate.invalid).toBeTrue();
    for (const date of ['2026-09-04', '2026-09-05']) {
      controls.expiryDate.setValue(date);
      expect(controls.expiryDate.invalid).toBeTrue();
    }
    controls.expiryDate.setValue('2026-09-06');
    expect(controls.expiryDate.valid).toBeTrue();
    for (const goodTill of ['GTC', 'FOK', 'FAK', 'AT_OPENING'] as const) {
      controls.goodTill.setValue('GTD');
      controls.expiryDate.setValue('2026-09-15');
      controls.goodTill.setValue(goodTill);
      expect(controls.expiryDate.disabled).toBeTrue();
      expect(controls.expiryDate.errors).toBeNull();
      expect(component['currentOrder']().expiryDate).toBe('');
    }
  });

  it('preserves a GTD expiry loaded through the screen input', () => {
    const fixture = TestBed.createComponent(OrderEntryComponent);
    fixture.componentRef.setInput('state', { title: 'Order', route: '', context: {
      order: { goodTill: 'GTD', expiryDate: '2026-09-20' }
    } });
    fixture.detectChanges();
    const controls = fixture.componentInstance['form'].controls;
    expect(controls.goodTill.value).toBe('GTD');
    expect(controls.expiryDate.value).toBe('2026-09-20');
    expect(controls.expiryDate.enabled).toBeTrue();
  });
});
