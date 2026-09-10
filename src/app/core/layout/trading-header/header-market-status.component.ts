import { AsyncPipe, DecimalPipe, NgClass } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { MatSelectModule } from '@angular/material/select';

import { HeaderMarketStatusFacade } from './header-market-status.facade';

@Component({
  selector: 'app-header-market-status',
  standalone: true,
  imports: [AsyncPipe, DecimalPipe, NgClass, MatSelectModule],
  providers: [HeaderMarketStatusFacade],
  templateUrl: './header-market-status.component.html',
  styleUrl: './header-market-status.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HeaderMarketStatusComponent {
  readonly state = input<unknown>();
  readonly selection = input<{ market: string; index: string }>();
  readonly closable = input(false);
  readonly selectionChange = output<{ market: string; index: string }>();
  readonly closeRequested = output<void>();
  protected readonly facade = inject(HeaderMarketStatusFacade);
  protected readonly vm$ = this.facade.vm$;

  constructor() {
    effect(() => {
      const selection = this.selection();
      if (selection) {
        this.facade.restoreContext(selection.market, selection.index);
      }
    });
  }

  protected selectMarket(marketId: string): void {
    this.facade.selectMarket(marketId);
    this.selectionChange.emit(this.facade.getCurrentContext());
  }

  protected selectIndex(indexId: string): void {
    this.facade.selectIndex(indexId);
    this.selectionChange.emit(this.facade.getCurrentContext());
  }
}
