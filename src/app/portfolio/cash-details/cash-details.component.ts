import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { startWith } from 'rxjs';

import { MarketGridComponent } from '../../shared/components/market-grid/market-grid.component';
import type { MarketGridSettings } from '../../shared/models/market-grid.model';
import { calculateCashPositionSummary } from '../portfolio-positioning/portfolio-positioning.mapper';
import { createCashDetailsColumns } from './cash-details.columns';
import type { CashDetailsRow, CashPositionSummary } from './cash-details.models';

@Component({
  selector: 'app-cash-details',
  standalone: true,
  imports: [DecimalPipe, MatFormFieldModule, MatSelectModule, MarketGridComponent, ReactiveFormsModule],
  templateUrl: './cash-details.component.html',
  styleUrl: './cash-details.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class CashDetailsComponent {
  readonly portfolioCurrency = input('');
  readonly wallets = input<readonly CashDetailsRow[]>([]);
  readonly summary = input.required<CashPositionSummary>();

  protected readonly currencyControl = new FormControl('', { nonNullable: true });
  protected readonly columns = createCashDetailsColumns();
  protected readonly settings: MarketGridSettings = {
    autoScroll: false,
    bidColor: '#3ddc97',
    offerColor: '#ff7d7d',
    fontSize: 13,
    fontFamily: 'IBM Plex Sans, sans-serif',
    theme: 'dark',
    presetId: 'cash-details'
  };
  private readonly selectedCurrency = toSignal(
    this.currencyControl.valueChanges.pipe(startWith(this.currencyControl.value)),
    { initialValue: '' }
  );
  private readonly normalizedWallets = computed(() =>
    this.wallets().map((wallet) => ({
      ...wallet,
      currency: wallet.currency || this.portfolioCurrency()
    }))
  );
  protected readonly rows = computed(() => {
    const currency = this.selectedCurrency();
    return this.normalizedWallets().filter((wallet) => !currency || wallet.currency === currency);
  });
  protected readonly displayedSummary = computed(() => {
    const currency = this.selectedCurrency();
    return currency
      ? calculateCashPositionSummary(this.rows(), currency)
      : {
          ...this.summary(),
          currency: this.summary().currency || this.portfolioCurrency()
        };
  });
  protected readonly currencyOptions = computed(() =>
    Array.from(
      new Set(
        [this.portfolioCurrency(), ...this.normalizedWallets().map((wallet) => wallet.currency)]
          .map((currency) => currency.trim())
          .filter(Boolean)
      )
    )
  );
}
