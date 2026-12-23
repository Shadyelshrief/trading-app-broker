import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { WorkspaceLayoutService } from '../../core/layout/workspace/workspace-layout.service';
import { ProductDetailsDialogService } from '../../market/price-quote/product-details-dialog.service';
import { SavedWatchListComponent } from './saved-watch-list.component';
import { SavedWatchListFacade } from './saved-watch-list.facade';
import type { WatchListConfig } from './saved-watch-list.models';

describe('SavedWatchListComponent', () => {
  it('switches saved watchlists in the same widget and keeps the common grid visible', () => {
    const first = watchList('first', 'My DFM');
    const second = watchList('second', 'My ADX');
    const facade = {
      vm$: of({
        watchLists: [first, second],
        config: first,
        rows: [],
        loading: false,
        connectionTone: 'connected',
        lastUpdatedAt: null,
        settings: {
          autoScroll: false,
          bidColor: '#00aa66',
          offerColor: '#cc3344',
          highlightColor: '#f0b429',
          fontSize: 13,
          fontFamily: 'sans-serif',
          theme: 'dark',
          presetId: 'saved-watch-list'
        }
      }),
      columns: [],
      openWatchList: jasmine.createSpy('openWatchList'),
      deleteWatchList: jasmine.createSpy('deleteWatchList'),
      deleteSymbol: jasmine.createSpy('deleteSymbol')
    };

    TestBed.configureTestingModule({
      imports: [SavedWatchListComponent, NoopAnimationsModule],
      providers: [
        { provide: WorkspaceLayoutService, useValue: { openRoute: () => undefined, openScreen: () => undefined } },
        { provide: ProductDetailsDialogService, useValue: { open: () => undefined } }
      ]
    });
    TestBed.overrideComponent(SavedWatchListComponent, {
      set: { providers: [{ provide: SavedWatchListFacade, useValue: facade }] }
    });

    const fixture = TestBed.createComponent(SavedWatchListComponent);
    fixture.detectChanges();
    const selector = fixture.debugElement.query(By.css('mat-select[aria-label="Watchlist"]'));

    expect(selector).not.toBeNull();
    selector?.triggerEventHandler('valueChange', second.id);
    expect(facade.openWatchList).toHaveBeenCalledWith(second.id);
    expect(fixture.nativeElement.querySelector('app-market-grid')).not.toBeNull();
  });
});

function watchList(id: string, name: string): WatchListConfig {
  return {
    id,
    name,
    sourceType: 'SELECTED_SYMBOLS',
    selectedSymbols: [],
    conditions: [],
    createdAt: 1,
    updatedAt: 1
  };
}
