import type { ColDef, ValueFormatterParams } from 'ag-grid-community';

import type { OrderMonitoringRow } from '../services/order.models';

export interface OrderMonitoringColumnActions {
  canModify(row: OrderMonitoringRow): boolean;
  canCancel(row: OrderMonitoringRow): boolean;
  modify(row: OrderMonitoringRow): void;
  cancel(row: OrderMonitoringRow): void;
}

export function createOrderMonitoringColumns(actions?: OrderMonitoringColumnActions): ColDef<OrderMonitoringRow>[] {
  return [
    { headerName: 'Order Number', field: 'orderNumber', minWidth: 150, pinned: 'left' },
    {
      headerName: 'Actions',
      colId: 'actions',
      minWidth: 88,
      maxWidth: 88,
      pinned: 'left',
      sortable: false,
      filter: false,
      cellRenderer: (params: { data?: OrderMonitoringRow }) => actionButtons(params.data, actions)
    },
    {
      headerName: 'Client ID',
      field: 'clientFriendlyId',
      minWidth: 130,
      cellRenderer: (params: { value?: unknown }) => `<button class="order-monitoring__client-link" type="button">${escapeHtml(params.value)}</button>`
    },
    { headerName: 'Client Name', field: 'clientName', minWidth: 190 },
    { headerName: 'Portfolio', field: 'portfolio', minWidth: 150 },
    { headerName: 'Status', field: 'status', minWidth: 180, cellClass: statusClass },
    { headerName: 'Order Type', field: 'orderType', minWidth: 140 },
    { headerName: 'Order Direction', field: 'orderSide', minWidth: 150 },
    { headerName: 'Broker Name', field: 'brokerName', minWidth: 160 },
    { headerName: 'Market', field: 'market', minWidth: 110 },
    { headerName: 'Market Name', field: 'marketName', minWidth: 190 },
    { headerName: 'Market Order Number', field: 'marketOrderNumber', minWidth: 190 },
    { headerName: 'Symbol ID', field: 'symbolId', minWidth: 130, cellClass: symbolClass },
    { headerName: 'Symbol Name', field: 'symbolName', minWidth: 210, cellClass: symbolClass },
    { headerName: 'Price', field: 'price', minWidth: 120, valueFormatter: priceFormatter },
    { headerName: 'Currency', field: 'currency', minWidth: 110 },
    { headerName: 'Quantity', field: 'quantity', minWidth: 130, valueFormatter: numberFormatter },
    { headerName: 'Executed Quantity', field: 'executedQuantity', minWidth: 170, valueFormatter: numberFormatter },
    { headerName: 'Remaining Quantity', field: 'remainingQuantity', minWidth: 180, valueFormatter: numberFormatter },
    { headerName: 'Expiry Date', field: 'expiryDate', minWidth: 140 }
  ];
}

function actionButtons(row: OrderMonitoringRow | undefined, actions: OrderMonitoringColumnActions | undefined): HTMLElement {
  const container = document.createElement('div');
  container.className = 'order-monitoring__row-actions-cell';
  container.append(
    actionButton('Modify order', '✎', !row || !actions?.canModify(row), () => row && actions?.modify(row)),
    actionButton('Cancel order', '×', !row || !actions?.canCancel(row), () => row && actions?.cancel(row), true)
  );
  return container;
}

function actionButton(label: string, icon: string, disabled: boolean, action: () => void, danger = false): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `order-monitoring__row-action${danger ? ' order-monitoring__row-action--danger' : ''}`;
  button.ariaLabel = label;
  button.title = label;
  button.textContent = icon;
  button.disabled = disabled;
  button.addEventListener('click', (event) => {
    event.stopPropagation();
    action();
  });
  return button;
}

function escapeHtml(value: unknown): string {
  return `${value ?? ''}`
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function symbolClass(params: { data?: OrderMonitoringRow }): string {
  return params.data?.removedFromSystem ? 'order-cell--removed' : '';
}

function statusClass(params: { value?: unknown }): string {
  const value = `${params.value ?? ''}`.toUpperCase();
  if (value.includes('REJECT') || value.includes('CANCEL') || value.includes('EXPIRED')) {
    return 'market-cell--down';
  }
  if (value.includes('EXECUTED') || value.includes('ACCEPTED') || value.includes('PLACED')) {
    return 'market-cell--up';
  }
  return 'market-cell--flat';
}

function priceFormatter(params: ValueFormatterParams<OrderMonitoringRow, number | string>): string {
  return typeof params.value === 'number' ? formatNumber(params.value, 3) : `${params.value ?? '--'}`;
}

function numberFormatter(params: ValueFormatterParams<OrderMonitoringRow, number>): string {
  return formatNumber(params.value, 0);
}

function formatNumber(value: number | null | undefined, digits: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  }).format(value ?? 0);
}
