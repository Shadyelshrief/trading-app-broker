import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { BehaviorSubject, EMPTY } from 'rxjs';

import { WorkspaceLayoutService } from '../../core/layout/workspace/workspace-layout.service';
import { LinkedFilterGroupService } from '../../shared/services/linked-filter-group.service';
import { ProductDetailsDialogService } from '../price-quote/product-details-dialog.service';
import { TopSymbolsComponent } from './top-symbols.component';
import { TopSymbolsFacade } from './top-symbols.facade';

describe('TopSymbolsComponent', () => {
  it('does not write a local slider change back into the same form control', () => {
    const facade = jasmine.createSpyObj<TopSymbolsFacade>('TopSymbolsFacade', [
      'selectMarket',
      'selectView',
      'selectNumberOfSymbols'
    ]);
    const linkedFilters = {
      createSourceId: () => 'top-symbols-test',
      createGroupSubject: () => new BehaviorSubject(null),
      observe: () => EMPTY,
      joinGroup: () => ({}),
      publish: () => undefined
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: TopSymbolsFacade, useValue: facade },
        { provide: WorkspaceLayoutService, useValue: {} },
        { provide: ProductDetailsDialogService, useValue: {} },
        { provide: LinkedFilterGroupService, useValue: linkedFilters }
      ]
    });

    const component = TestBed.runInInjectionContext(() => new TopSymbolsComponent());
    const control = (component as unknown as { numberOfSymbolsControl: FormControl<number> })
      .numberOfSymbolsControl;
    const setValue = spyOn(control, 'setValue').and.callThrough();

    control.setValue(20);

    expect(setValue).toHaveBeenCalledTimes(1);
    expect(facade.selectNumberOfSymbols).toHaveBeenCalledOnceWith(20);
  });
});
