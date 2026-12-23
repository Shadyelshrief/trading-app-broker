import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AgGridAngular } from 'ag-grid-angular';
import { ProductDetailsDialogService } from '../../../market/price-quote/product-details-dialog.service';
import { MarketGridComponent } from './market-grid.component';

describe('MarketGridComponent row identity', () => {
  it('keeps repeated trades and cross-market symbols distinct across updates', async () => {
    TestBed.configureTestingModule({
      imports: [MarketGridComponent],
      providers: [{ provide: ProductDetailsDialogService, useValue: {} }]
    });
    const fixture = TestBed.createComponent(MarketGridComponent);
    const warnings = spyOn(console, 'warn');
    const rows = [
      { id: 'trade-1', symbolId: 'IHC', marketShortName: 'ADX', price: 400 },
      { id: 'trade-2', symbolId: 'IHC', marketShortName: 'ADX', price: 401 },
      { symbolId: 'SAME', marketShortName: 'ADX', price: 10 },
      { symbolId: 'SAME', marketShortName: 'DFM', price: 20 }
    ];
    fixture.componentRef.setInput('columnDefs', [{ field: 'symbolId' }, { field: 'price' }]);
    fixture.componentRef.setInput('rowData', rows);
    fixture.detectChanges();
    await fixture.whenStable();
    const grid = fixture.debugElement.query(By.directive(AgGridAngular)).componentInstance as AgGridAngular;
    grid.api.getDisplayedRowAtIndex(0)!.setSelected(true);
    fixture.componentRef.setInput('rowData', rows.map((row) => ({ ...row, price: row.price + 1 })));
    fixture.detectChanges();
    await fixture.whenStable();

    const actual: unknown[] = [];
    grid.api.forEachNode((node) => actual.push(node.data));
    expect(actual).toEqual(rows.map((row) => ({ ...row, price: row.price + 1 })));
    expect(grid.api.getSelectedRows().map((row) => row.id)).toEqual(['trade-1']);
    expect(warnings.calls.allArgs().some((args) => args.join(' ').includes('duplicate node id'))).toBeFalse();
    fixture.destroy();
  });
});
