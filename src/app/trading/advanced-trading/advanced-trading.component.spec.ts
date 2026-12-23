import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ReferenceDataLookupsService } from '../../shared/lookups/reference-data-lookups.service';
import { AdvancedTradingComponent } from './advanced-trading.component';

describe('AdvancedTradingComponent', () => {
  it('sends integrated venues and instruments to the embedded screen', () => {
    const lookups = jasmine.createSpyObj<ReferenceDataLookupsService>('ReferenceDataLookupsService', [
      'getMarkets', 'getAssetsByMarket'
    ]);
    lookups.getMarkets.and.returnValue(of([{ code: 'DFM', name: 'Dubai Financial Market', value: 'dfm', label: 'DFM' }]));
    lookups.getAssetsByMarket.and.returnValue(of([{
      marketCode: 'DFM', symbol: 'EMAAR', name: 'Emaar Properties', value: 'EMAAR', label: 'EMAAR'
    }]));

    TestBed.configureTestingModule({
      imports: [AdvancedTradingComponent],
      providers: [{ provide: ReferenceDataLookupsService, useValue: lookups }]
    });
    const fixture = TestBed.createComponent(AdvancedTradingComponent);
    fixture.componentRef.setInput('state', { title: 'Negotiated deals', route: '/app/trading/negotiated-deals' });
    fixture.detectChanges();

    const frame = fixture.nativeElement.querySelector('iframe') as HTMLIFrameElement;
    const postMessage = spyOn(frame.contentWindow!, 'postMessage');
    fixture.componentInstance.sendLookups();

    expect(frame.getAttribute('src')).toContain('#deals');
    expect(lookups.getAssetsByMarket).toHaveBeenCalledWith('DFM');
    const [message, targetOrigin] = postMessage.calls.mostRecent().args as unknown as [unknown, string];
    expect(message).toEqual({
      type: 'advanced-trading-lookups',
      markets: [{ code: 'DFM', label: 'Dubai Financial Market' }],
      assetsByMarket: { DFM: [{ symbol: 'EMAAR', name: 'Emaar Properties' }] }
    });
    expect(targetOrigin).toBe(window.location.origin);
    fixture.destroy();
  });
});
