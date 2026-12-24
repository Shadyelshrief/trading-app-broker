import { AsyncPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, OnInit, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { debounceTime, take, takeUntil } from 'rxjs';

import { OrderConfirmationDialogComponent } from '../order-confirmation/order-confirmation-dialog.component';
import { AssetAutocompleteComponent } from '../../shared/components';
import { formatClientDisplay } from '../../shared/utils/client-display.util';
import { hasFocusWithin } from '../../shared/utils/keyboard-shortcut.util';
import { MarketDepthLevel } from '../../shared/utils/market-depth.mapper';
import type { ClientOption, OrderEntryForm, OrderSide, OrderType, SymbolOption } from '../services/order.models';
import { calculateOrderAmount, mapTakeHitType, resolveDisclosedVolume, resolveExpiryDateState } from './order-entry.mapper';
import { OrderEntryMarketDepthComponent } from './order-entry-market-depth.component';
import type { OrderConfirmationData, OrderEntryViewModel } from './order-entry.models';
import { OrderEntryFacade } from './order-entry.facade';
import { expiryAfterDateValidator, orderEntryValidator, pricePrecisionValidator } from './order-entry.validators';

@Component({
  selector: 'app-order-entry',
  standalone: true,
  imports: [
    AsyncPipe,
    DecimalPipe,
    MatAutocompleteModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    AssetAutocompleteComponent,
    OrderEntryMarketDepthComponent
  ],
  templateUrl: './order-entry.component.html',
  styleUrl: './order-entry.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [OrderEntryFacade]
})
export class OrderEntryComponent implements OnInit {
  readonly state = input<{ title: string; route: string; section?: string; screen?: string; context?: Record<string, unknown> }>();

  protected readonly facade = inject(OrderEntryFacade);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly vm$ = this.facade.vm$;
  protected readonly preTrade$ = this.facade.preTrade$;
  protected readonly today = new Date().toISOString().slice(0, 10);
  protected readonly sideOptions: readonly { label: string; value: OrderSide }[] = [
    { label: 'Buy', value: 'BUY' },
    { label: 'Sell', value: 'SELL' }
  ];
  protected readonly orderTypeOptions: readonly { label: string; value: OrderType }[] = [
    { label: 'Limit Order', value: 'LIMIT' },
    { label: 'Market Order', value: 'MARKET' },
    { label: 'Take Order', value: 'TAKE' },
    { label: 'Hit Order', value: 'HIT' }
  ];
  protected readonly goodTillOptions: readonly { label: string; value: OrderEntryForm['goodTill'] }[] = [
    { label: 'Day', value: 'DAY' },
    { label: 'GTW', value: 'GTW' },
    { label: 'GTM', value: 'GTM' },
    { label: 'GTD', value: 'GTD' },
    { label: 'FOK', value: 'FOK' },
    { label: 'GTC', value: 'GTC' },
    { label: 'FAK', value: 'FAK' },
    { label: 'At Opening', value: 'AT_OPENING' },
    { label: 'GTT', value: 'GTT' }
  ];
  protected readonly fillTermOptions: readonly { label: string; value: OrderEntryForm['fillTerm'] }[] = [
    { label: 'Market Default', value: 'MARKET_DEFAULT' },
    { label: 'AON', value: 'AON' },
    { label: 'MF', value: 'MF' },
    { label: 'MB', value: 'MB' }
  ];
  protected readonly form = this.fb.nonNullable.group(
    {
      clientId: ['', Validators.required],
      portfolioId: ['', Validators.required],
      cashAccountId: ['', Validators.required],
      symbolId: ['', Validators.required],
      market: ['', Validators.required],
      orderSide: ['BUY' as OrderSide, Validators.required],
      ucc: [''],
      orderType: ['LIMIT' as OrderType, Validators.required],
      quantity: [undefined as number | undefined],
      orderPrice: [undefined as number | undefined, pricePrecisionValidator],
      tradeAmount: [undefined as number | undefined],
      goodTill: ['DAY' as OrderEntryForm['goodTill'], Validators.required],
      expiryDate: [this.today],
      sessionId: ['', Validators.required],
      fillTerm: ['MARKET_DEFAULT' as OrderEntryForm['fillTerm'], Validators.required],
      minQuantity: [undefined as number | undefined],
      disclosedVolume: [undefined as number | undefined]
    },
    { validators: [orderEntryValidator] }
  );
  protected readonly clientSearch = this.fb.nonNullable.control<string | ClientOption>('');
  protected readonly symbolSearch = this.fb.nonNullable.control<string | SymbolOption>('');

  constructor() {
    this.form.controls.cashAccountId.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.facade.selectCashAccount(value);
    });
    this.clientSearch.valueChanges.pipe(debounceTime(160), takeUntilDestroyed()).subscribe((value) => {
      if (typeof value === 'string') {
        this.facade.updateClientQuery(value);
      }
    });
    this.facade.clientOptions$.pipe(takeUntilDestroyed()).subscribe((clients) => {
      const value = this.clientSearch.value;

      if (typeof value !== 'string') {
        return;
      }

      const normalized = value.trim().toLowerCase();
      const client = clients.find((item) =>
        [item.clientId, item.friendlyId].some((id) => id?.toLowerCase() === normalized)
      );

      if (client) {
        this.selectClient(client);
      }
    });
    this.symbolSearch.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      if (typeof value === 'string') {
        this.facade.updateSymbolQuery(value);
        if (!value.trim()) {
          this.form.patchValue({ symbolId: '', sessionId: '' });
          this.facade.selectSymbol(null);
        }
      }
    });
    this.facade.symbolOrderOptions$.pipe(takeUntilDestroyed()).subscribe((options) => {
      const sessions = options?.sessions ?? [];
      const current = this.form.controls.sessionId.value;

      if (!sessions.some((session) => session.value === current)) {
        this.form.controls.sessionId.setValue(
          sessions.find((session) => session.isDefault)?.value ?? sessions[0]?.value ?? ''
        );
      }
    });
    this.form.controls.orderType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncEnabledFields());
    this.form.controls.fillTerm.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncEnabledFields());
    this.form.controls.goodTill.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncExpiryDate(true));
    this.form.controls.orderSide.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.syncOrderTypeBySide());
    this.syncEnabledFields();
    this.syncExpiryDate();
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.syncTradeAmount();
      this.facade.clearResult();
    });
  }

  ngOnInit(): void {
    this.prefillFromState();
  }

  @HostListener('document:keydown.f12', ['$event'])
  protected onConfirmShortcut(event: KeyboardEvent): void {
    if (event.defaultPrevented || !hasFocusWithin(this.host.nativeElement)) {
      return;
    }

    event.preventDefault();
    this.vm$.pipe(take(1)).subscribe((vm) => this.confirmPlace(vm));
  }

  // While the user is working in this ticket, F1/F2 flip its side instead of
  // letting the global quick-order shortcut replace it with a blank ticket.
  @HostListener('document:keydown.f1', ['$event'])
  protected onBuySideShortcut(event: KeyboardEvent): void {
    this.switchSideFromShortcut(event, 'BUY');
  }

  @HostListener('document:keydown.f2', ['$event'])
  protected onSellSideShortcut(event: KeyboardEvent): void {
    this.switchSideFromShortcut(event, 'SELL');
  }

  private switchSideFromShortcut(event: KeyboardEvent, side: OrderSide): void {
    if (event.defaultPrevented || !hasFocusWithin(this.host.nativeElement)) {
      return;
    }

    event.preventDefault();

    if (this.form.controls.orderSide.value !== side) {
      this.form.controls.orderSide.setValue(side);
    }
  }

  protected displayClient(value: string | ClientOption | null): string {
    return formatClientDisplay(value);
  }

  protected selectClient(client: ClientOption): void {
    this.clientSearch.setValue(client, { emitEvent: false });
    this.form.patchValue({ clientId: client.clientId, portfolioId: '', cashAccountId: '', symbolId: '', market: '', sessionId: '' });
    this.symbolSearch.setValue('', { emitEvent: false });
    this.facade.updateSymbolQuery('');
    this.facade.selectClient(client);
  }

  protected selectSymbol(symbol: SymbolOption): void {
    this.symbolSearch.setValue(symbol, { emitEvent: false });
    this.form.patchValue({ symbolId: symbol.symbolId, sessionId: '' });
    this.facade.selectSymbol(symbol);
  }

  protected selectMarket(market: string): void {
    this.form.patchValue({ symbolId: '', sessionId: '' });
    this.symbolSearch.setValue('', { emitEvent: false });
    this.facade.updateSymbolQuery('');
    this.facade.selectMarket(market);
  }

  protected selectPortfolio(portfolioId: string): void {
    this.form.patchValue({ portfolioId, cashAccountId: '' });
    this.facade.selectPortfolio(portfolioId);
  }

  protected calculate(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const order = this.currentOrder();
    this.facade.calculateTakeHitOrder(order).pipe(
      takeUntil(this.form.valueChanges),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe((calculation) => {
      if (calculation) {
        this.form.patchValue({
          quantity: calculation.quantity,
          orderPrice: calculation.orderPrice,
          tradeAmount: calculation.tradeAmount
        }, { emitEvent: false });
        this.syncTradeAmount();
      }
    });
  }

  protected confirmPlace(vm: OrderEntryViewModel): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const order = this.currentOrder();
    const data: OrderConfirmationData = {
      title: `${order.orderSide === 'BUY' ? 'Buy' : 'Sell'} Order`,
      actionLabel: order.orderSide === 'BUY' ? 'Buy' : 'Sell',
      order,
      fees: vm.calculation?.fees ?? 0,
      commission: vm.calculation?.commission ?? 0,
      vat: vm.calculation?.vat ?? 0,
      orderAmount: vm.calculation?.orderAmount ?? calculateOrderAmount(order),
      expiresOn: order.expiryDate ?? '',
      portfolioLabel: vm.portfolioOptions.find((portfolio) => portfolio.portfolioId === order.portfolioId)?.portfolioName ?? order.portfolioId,
      sessionLabel: vm.symbolOptionsState?.sessions.find((session) => session.value === order.sessionId)?.label ?? order.sessionId
    };

    this.dialog
      .open(OrderConfirmationDialogComponent, {
        width: 'min(520px, 94vw)',
        data
      })
      .afterClosed()
      .subscribe((result) => {
        if (result?.confirmed) {
          this.facade.place(mapTakeHitType(order)).subscribe((placementResult) => {
            if (placementResult.success) {
              this.resetFormFields();
              this.facade.resetAfterSuccessfulOrder();
            }
          });
        }
      });
  }

  protected clear(): void {
    this.resetFormFields();
    this.facade.selectClient(null);
    this.facade.selectMarket('');
    this.facade.clearResult();
  }

  private resetFormFields(): void {
    this.form.reset({
      clientId: '',
      portfolioId: '',
      cashAccountId: '',
      symbolId: '',
      market: '',
      orderSide: 'BUY',
      ucc: '',
      orderType: 'LIMIT',
      goodTill: 'DAY',
      expiryDate: this.today,
      sessionId: '',
      fillTerm: 'MARKET_DEFAULT'
    });
    this.clientSearch.setValue('');
    this.symbolSearch.setValue('');
  }

  protected currentOrder(): OrderEntryForm {
    const value = this.form.getRawValue();
    return {
      ...value,
      ucc: value.ucc.trim(),
      disclosedVolume: resolveDisclosedVolume(value),
      quantity: value.quantity ?? undefined,
      orderPrice: value.orderPrice ?? undefined,
      tradeAmount: value.tradeAmount ?? undefined,
      minQuantity: value.minQuantity ?? undefined
    };
  }

  protected natMidPercent(vm: OrderEntryViewModel): number {
    const symbol = vm.selectedSymbol;
    const price = Number(this.form.controls.orderPrice.value ?? 0);

    if (!symbol?.natPrice || !symbol.midPrice || symbol.midPrice <= symbol.natPrice || !price) {
      return 50;
    }

    return Math.max(0, Math.min(100, ((price - symbol.natPrice) / (symbol.midPrice - symbol.natPrice)) * 100));
  }

  protected applyDepthLevel(side: OrderSide, level: MarketDepthLevel): void {
    this.form.patchValue({
      orderSide: side,
      orderType: 'LIMIT',
      orderPrice: level.price
    });
    this.syncEnabledFields();
    this.facade.clearResult();
  }

  private syncEnabledFields(): void {
    const orderType = this.form.controls.orderType.value;
    const fillTerm = this.form.controls.fillTerm.value;

    if (orderType === 'MARKET') {
      this.form.controls.orderPrice.disable({ emitEvent: false });
      this.form.controls.tradeAmount.disable({ emitEvent: false });
      this.form.patchValue({ orderPrice: undefined, tradeAmount: undefined }, { emitEvent: false });
    } else if (orderType === 'LIMIT') {
      this.form.controls.orderPrice.enable({ emitEvent: false });
      this.form.controls.tradeAmount.disable({ emitEvent: false });
    } else {
      this.form.controls.tradeAmount.enable({ emitEvent: false });
      this.form.controls.orderPrice.disable({ emitEvent: false });
    }

    if (fillTerm === 'MF' || fillTerm === 'MB') {
      this.form.controls.minQuantity.enable({ emitEvent: false });
    } else {
      this.form.controls.minQuantity.disable({ emitEvent: false });
      this.form.controls.minQuantity.setValue(undefined, { emitEvent: false });
    }
  }

  private syncTradeAmount(): void {
    const order = this.form.getRawValue();
    // Take/Hit retain their existing amount-based input; limit orders derive the amount.
    if (order.orderType !== 'LIMIT') return;
    const amount = order.quantity != null && order.orderPrice != null &&
      Number.isFinite(order.quantity) && Number.isFinite(order.orderPrice)
      ? calculateOrderAmount(order) : undefined;
    this.form.controls.tradeAmount.setValue(amount, { emitEvent: false });
  }

  private syncExpiryDate(fromSelection = false): void {
    const control = this.form.controls.expiryDate;
    const currentValue = fromSelection && control.disabled ? '' : control.value;
    const state = resolveExpiryDateState(this.form.controls.goodTill.value, currentValue, this.today);

    control.setValidators(state.enabled ? [Validators.required, expiryAfterDateValidator(() => this.today)] : []);
    control.setValue(state.value, { emitEvent: false });
    if (state.enabled) {
      control.enable({ emitEvent: false });
    } else {
      control.disable({ emitEvent: false });
    }
    control.updateValueAndValidity({ emitEvent: false });
  }

  private syncOrderTypeBySide(): void {
    const side = this.form.controls.orderSide.value;
    const type = this.form.controls.orderType.value;

    if (side === 'BUY' && type === 'HIT') {
      this.form.controls.orderType.setValue('TAKE');
    }
    if (side === 'SELL' && type === 'TAKE') {
      this.form.controls.orderType.setValue('HIT');
    }
  }

  private prefillFromState(): void {
    const context = this.state()?.context;
    const order = context?.['order'] as Record<string, unknown> | undefined;
    const side = context?.['side'];

    if (side === 'buy' || side === 'sell') {
      this.form.controls.orderSide.setValue(side === 'sell' ? 'SELL' : 'BUY');
    }

    if (!order) {
      return;
    }

    this.form.patchValue({
      clientId: typeof order['clientId'] === 'string' ? order['clientId'] : '',
      portfolioId: typeof order['portfolioNumber'] === 'string' ? order['portfolioNumber'] : '',
      symbolId: typeof order['symbolId'] === 'string' ? order['symbolId'] : '',
      market: typeof order['market'] === 'string' ? order['market'] : '',
      sessionId: typeof order['sessionId'] === 'string' ? order['sessionId'] : '',
      orderSide: side === 'sell' ? 'SELL' : 'BUY'
    });

    const goodTill = this.goodTillOptions.find((option) => option.value === order['goodTill'])?.value;
    if (goodTill) {
      this.form.patchValue({
        goodTill,
        expiryDate: typeof order['expiryDate'] === 'string' ? order['expiryDate'] : ''
      }, { emitEvent: false });
      this.syncExpiryDate();
    }
  }

  captureState() {
    return this.state();
  }
}
