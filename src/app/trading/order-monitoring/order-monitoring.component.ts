import { AsyncPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import type { GridOptions } from 'ag-grid-community';
import { Observable, debounceTime, finalize } from 'rxjs';

import { ProductDetailsDialogService } from '../../market/price-quote/product-details-dialog.service';
import { WorkspaceLayoutService } from '../../core/layout/workspace/workspace-layout.service';
import { AssetAutocompleteComponent, MarketDropdownComponent } from '../../shared/components';
import { MarketGridComponent } from '../../shared/components/market-grid/market-grid.component';
import type { MarketGridContextAction } from '../../shared/models/market-grid.model';
import { formatClientDisplay } from '../../shared/utils/client-display.util';
import { hasFocusWithin } from '../../shared/utils/keyboard-shortcut.util';
import { OrderConfirmationDialogComponent } from '../order-confirmation/order-confirmation-dialog.component';
import { OrderModifyDialogComponent } from '../order-modify/order-modify-dialog.component';
import { OrderModifyDialogResult } from '../order-modify/order-modify-dialog.models';
import { OrderTransactionDetailsDialogComponent } from '../order-transaction-details/order-transaction-details-dialog.component';
import type { ClientOption, OrderActionResult, OrderMonitoringRow, SymbolOption } from '../services/order.models';
import { createOrderMonitoringColumns } from './order-monitoring.columns';
import { OrderMonitoringFacade } from './order-monitoring.facade';

@Component({
  selector: 'app-order-monitoring',
  standalone: true,
  imports: [
    AsyncPipe,
    DatePipe,
    MatAutocompleteModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    AssetAutocompleteComponent,
    MarketDropdownComponent,
    MarketGridComponent,
    ReactiveFormsModule
  ],
  templateUrl: './order-monitoring.component.html',
  styleUrl: './order-monitoring.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [OrderMonitoringFacade]
})
export class OrderMonitoringComponent {
  readonly state = input<{ title: string; route: string; section?: string; screen?: string; context?: Record<string, unknown> }>();

  protected readonly facade = inject(OrderMonitoringFacade);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly productDetails = inject(ProductDetailsDialogService);
  private readonly workspace = inject(WorkspaceLayoutService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly vm$ = this.facade.vm$;
  protected readonly columns = createOrderMonitoringColumns({
    canModify: (row) => this.facade.permissions.canModify(row.status),
    canCancel: (row) => this.facade.permissions.canCancel(row.status),
    modify: (row) => this.openModify(row),
    cancel: (row) => this.confirmCancel(row)
  });
  protected readonly selectedRow = signal<OrderMonitoringRow | null>(null);
  protected readonly actionBusy = signal(false);
  protected readonly actionFeedback = signal<{ success: boolean; message: string } | null>(null);
  protected readonly gridOptions: GridOptions<OrderMonitoringRow> = {
    getRowId: (params) => params.data.orderId,
    rowSelection: {
      mode: 'singleRow',
      checkboxes: false,
      enableClickSelection: true
    },
    suppressScrollOnNewData: true
  };
  protected readonly filters = this.fb.nonNullable.group({
    client: ['' as string | ClientOption],
    market: [''],
    symbol: ['' as string | SymbolOption],
    type: [''],
    portfolioId: [''],
    fromDate: [''],
    toDate: [''],
    orderNumber: [''],
    status: ['']
  });
  protected readonly contextActions: MarketGridContextAction<OrderMonitoringRow>[] = [
    { id: 'transaction-details', label: 'Order Transaction Details' },
    { id: 'quote', label: 'Product Details' },
    { id: 'modify', label: 'Modify Order', disabled: (row) => !row || !this.facade.permissions.canModify(row.status) },
    { id: 'cancel', label: 'Cancel Order', disabled: (row) => !row || !this.facade.permissions.canCancel(row.status) },
    { id: 'copy', label: 'Copy' },
    { id: 'export', label: 'Export To Excel' },
    { id: 'fit-ideal', label: 'Fit Columns To Ideal Size' },
    { id: 'fit-window', label: 'Fit Columns To Fit Window' },
    { id: 'print', label: 'Print' },
    { id: 'selection-type', label: 'Set Selection Type' }
  ];

  constructor() {
    this.filters.controls.client.valueChanges.pipe(debounceTime(180), takeUntilDestroyed()).subscribe((value) => {
      if (typeof value === 'string') {
        this.facade.updateClientQuery(value);
      }
    });
    this.filters.controls.symbol.valueChanges.pipe(debounceTime(180), takeUntilDestroyed()).subscribe((value) => {
      if (typeof value === 'string') {
        this.facade.updateSymbolQuery(value);
        if (!value.trim()) {
          this.facade.selectSymbol(null);
        }
      }
    });
    this.filters.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      this.facade.patchFilters({
        market: value.market,
        type: value.type,
        portfolioId: value.portfolioId,
        fromDate: value.fromDate,
        toDate: value.toDate,
        orderNumber: value.orderNumber,
        status: value.status
      });
    });
  }

  @HostListener('document:keydown.f8', ['$event'])
  protected onOpenMonitor(event: KeyboardEvent): void {
    if (event.defaultPrevented || !this.hasKeyboardFocus()) {
      return;
    }

    event.preventDefault();
    this.facade.search();
  }

  @HostListener('document:keydown.f9', ['$event'])
  protected onCancelShortcut(event: KeyboardEvent): void {
    const row = this.selectedRow();
    if (event.defaultPrevented || !this.hasKeyboardFocus() || !row || !this.facade.permissions.canCancel(row.status)) {
      return;
    }

    event.preventDefault();
    this.confirmCancel(row);
  }

  @HostListener('document:keydown.f11', ['$event'])
  protected onModifyShortcut(event: KeyboardEvent): void {
    const row = this.selectedRow();
    if (event.defaultPrevented || !this.hasKeyboardFocus() || !row || !this.facade.permissions.canModify(row.status)) {
      return;
    }

    event.preventDefault();
    this.openModify(row);
  }

  private hasKeyboardFocus(): boolean {
    return hasFocusWithin(this.host.nativeElement);
  }

  protected displayClient(value: string | ClientOption | null): string {
    return formatClientDisplay(value);
  }

  protected selectClient(client: ClientOption): void {
    this.filters.controls.client.setValue(client, { emitEvent: false });
    this.facade.selectClient(client);
  }

  protected selectSymbol(symbol: SymbolOption): void {
    this.filters.controls.symbol.setValue(symbol, { emitEvent: false });
    this.facade.selectSymbol(symbol);
  }

  protected reset(): void {
    this.filters.reset({ client: '', market: '', symbol: '', type: '', portfolioId: '', fromDate: '', toDate: '', orderNumber: '', status: '' });
    this.facade.reset();
  }

  protected selectRow(row: OrderMonitoringRow): void {
    this.selectedRow.set(row);
  }

  protected handleCellClick(event: { row: OrderMonitoringRow; field: string }): void {
    if (event.field !== 'clientFriendlyId') {
      return;
    }

    this.facade.resolveClient(event.row).subscribe((client) => {
      if (!client) {
        this.actionFeedback.set({ success: false, message: `Client ${event.row.clientFriendlyId} could not be resolved.` });
        return;
      }

      this.workspace.openPanel({
        type: 'client-information',
        state: {
          title: 'Client Profile',
          route: `/app/management/client-information/${encodeURIComponent(client.clientId)}`,
          section: 'management',
          screen: 'client-information',
          context: { clientId: client.clientId }
        }
      });
    });
  }

  protected openDetails(row: OrderMonitoringRow): void {
    this.selectedRow.set(row);
    this.dialog.open(OrderTransactionDetailsDialogComponent, {
      width: 'min(1180px, 96vw)',
      maxHeight: '92vh',
      data: { orderNumber: row.orderNumber, row }
    });
  }

  protected handleContextAction(event: { actionId: string; row: OrderMonitoringRow | null }): void {
    const row = event.row;
    if (!row) {
      return;
    }
    this.selectedRow.set(row);
    switch (event.actionId) {
      case 'transaction-details':
        this.openDetails(row);
        return;
      case 'quote':
        this.openProductDetails(row);
        return;
      case 'modify':
        this.openModify(row);
        return;
      case 'cancel':
        this.confirmCancel(row);
        return;
    }
  }

  protected openModify(row: OrderMonitoringRow): void {
    if (!this.facade.permissions.canModify(row.status)) {
      this.actionFeedback.set({ success: false, message: `Order ${row.orderNumber} can no longer be modified.` });
      return;
    }

    this.dialog
      .open<OrderModifyDialogComponent, { row: OrderMonitoringRow }, OrderModifyDialogResult | undefined>(OrderModifyDialogComponent, {
        width: 'min(620px, 94vw)',
        maxWidth: '94vw',
        data: { row }
      })
      .afterClosed()
      .subscribe((changes) => {
        if (changes) {
          this.runAction(this.facade.modify(row, changes), 'Order modification submitted.');
        }
      });
  }

  protected openProductDetails(row: OrderMonitoringRow): void {
    this.productDetails.open(row);
  }

  protected confirmCancel(row: OrderMonitoringRow): void {
    if (!this.facade.permissions.canCancel(row.status)) {
      this.actionFeedback.set({ success: false, message: `Order ${row.orderNumber} can no longer be cancelled.` });
      return;
    }

    this.dialog
      .open(OrderConfirmationDialogComponent, {
        width: 'min(520px, 94vw)',
        data: {
          title: `Cancel Order ${row.orderNumber}`,
          actionLabel: 'Confirm Cancellation',
          order: {
            clientId: row.clientId,
            portfolioId: row.portfolioId ?? row.portfolio,
            cashAccountId: '',
            symbolId: row.symbolId,
            market: row.market ?? '',
            orderSide: row.orderSide ?? 'BUY',
            orderType: row.orderType.toUpperCase().includes('MARKET') ? 'MARKET' : 'LIMIT',
            quantity: row.quantity,
            orderPrice: typeof row.price === 'number' ? row.price : undefined,
            goodTill: 'DAY',
            sessionId: '',
            fillTerm: 'MARKET_DEFAULT'
          },
          fees: 0,
          orderAmount: 0,
          expiresOn: row.expiryDate,
          portfolioLabel: row.portfolio,
          sessionLabel: ''
        }
      })
      .afterClosed()
      .subscribe((result) => {
        if (result?.confirmed) {
          this.runAction(this.facade.cancel(row), 'Order cancellation submitted.');
        }
      });
  }

  private runAction(action$: Observable<OrderActionResult>, fallbackMessage: string): void {
    this.actionBusy.set(true);
    this.actionFeedback.set(null);

    action$
      .pipe(finalize(() => this.actionBusy.set(false)))
      .subscribe({
        next: (result) => {
          this.actionFeedback.set({
            success: result.success,
            message: result.message || fallbackMessage
          });

          if (result.success) {
            this.facade.search();
          }
        },
        error: (error: unknown) => {
          this.actionFeedback.set({
            success: false,
            message: resolveActionError(error)
          });
        }
      });
  }

  captureState() {
    return this.state();
  }
}

function resolveActionError(error: unknown): string {
  if (error && typeof error === 'object') {
    const candidate = error as { error?: { message?: unknown; messageLocale?: unknown }; message?: unknown };
    const message = candidate.error?.messageLocale ?? candidate.error?.message ?? candidate.message;

    if (typeof message === 'string' && message.trim()) {
      return message.trim();
    }
  }

  return 'The order action could not be completed. Please refresh and try again.';
}
