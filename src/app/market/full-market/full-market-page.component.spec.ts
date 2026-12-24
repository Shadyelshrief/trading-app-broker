import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { WorkspaceLayoutService } from '../../core/layout/workspace/workspace-layout.service';
import { LinkedFilterGroupService } from '../../shared/services/linked-filter-group.service';
import { ProductDetailsDialogService } from '../price-quote/product-details-dialog.service';
import { FullMarketRow } from '../models/full-market-row.model';
import { FullMarketFacade } from './full-market.facade';
import { FullMarketPageComponent } from './full-market-page.component';

describe('FullMarketPageComponent grouped symbol selection', () => {
  it('links Symbol ID without opening details, while Symbol Name still opens details', () => {
    const openDetails = jasmine.createSpy('openDetails');
    TestBed.configureTestingModule({
      imports: [FullMarketPageComponent],
      providers: [
        { provide: WorkspaceLayoutService, useValue: { openScreen: () => undefined } },
        { provide: ProductDetailsDialogService, useValue: { open: openDetails } }
      ]
    });
    TestBed.overrideComponent(FullMarketPageComponent, {
      set: {
        template: '',
        providers: [{ provide: FullMarketFacade, useValue: { vm$: of({}), updateFilters: () => undefined } }]
      }
    });

    const component = TestBed.createComponent(FullMarketPageComponent).componentInstance as unknown as {
      setLinkedFilterGroup(group: 'group-1'): void;
      handleSymbolCellClick(event: { row: FullMarketRow; field: string }): void;
    };
    component.setLinkedFilterGroup('group-1');
    const publish = spyOn(TestBed.inject(LinkedFilterGroupService), 'publish');
    const row = { symbolId: 'BOROUGE', symbolName: 'Borouge PLC', market: 'ADX', currency: 'AED' } as FullMarketRow;

    component.handleSymbolCellClick({ row, field: 'symbolName' });
    expect(publish).not.toHaveBeenCalled();
    expect(openDetails).toHaveBeenCalledOnceWith(row);

    component.handleSymbolCellClick({ row, field: 'symbolId' });
    expect(openDetails).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith('group-1', jasmine.stringMatching(/full-market/), 'symbol', {
      symbolId: 'BOROUGE', symbolName: 'Borouge PLC', market: 'ADX', currency: 'AED'
    });
  });
});
