import { DOCUMENT } from '@angular/common';
import { Injectable, OnDestroy, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';

import { WorkspaceLayoutService } from '../../core/layout/workspace/workspace-layout.service';
import { ScreenDialogComponent } from '../../shared/components/screen-dialog/screen-dialog.component';
import { ScreenSelectionService } from '../../shared/services/screen-selection.service';
import { ScreenActionDescriptor, buildScreenActionDescriptor } from '../../shared/utils/screen-action.util';

/**
 * TradeNetX function-key hotkeys.
 *
 * | Key | Screen                 |
 * |-----|------------------------|
 * | F1  | Buying an Order        |
 * | F2  | Selling an Order       |
 * | F3  | Client Search          |
 * | F4  | Portfolio Positioning  |
 * | F5  | Market Depth by Price  |
 * | F6  | Market Depth by Order  |
 * | F7  | News/Announcements     |
 * | F8  | Order Monitoring       |
 * | F9  | Cancelling an Order    |
 * | F10 | Charts                 |
 * | F11 | Modifying an Order     |
 * | F12 | Order Confirmation     |
 */
export type TradingHotkeyAction =
  | 'buy'
  | 'sell'
  | 'client-search'
  | 'portfolio-positioning'
  | 'depth-price'
  | 'depth-order'
  | 'news'
  | 'order-monitoring'
  | 'cancel-order'
  | 'chart'
  | 'modify-order'
  | 'confirm-order';

export const TRADING_HOTKEYS: Readonly<Record<string, TradingHotkeyAction>> = {
  F1: 'buy',
  F2: 'sell',
  F3: 'client-search',
  F4: 'portfolio-positioning',
  F5: 'depth-price',
  F6: 'depth-order',
  F7: 'news',
  F8: 'order-monitoring',
  F9: 'cancel-order',
  F10: 'chart',
  F11: 'modify-order',
  F12: 'confirm-order'
};

export interface TradingHotkeyTarget {
  descriptor: ScreenActionDescriptor;
  /** Bring an already docked panel of this type forward instead of opening another. */
  reuseDocked: boolean;
}

/**
 * Screens open with the row selected in the focused screen (or the last row
 * selected anywhere), the same way the right-click actions do. Screen-level
 * handlers run first (`document:keydown.fN`) and call `preventDefault()` when
 * they handle the key themselves, e.g. F9 with an order selected in Order
 * Monitoring, F12 in an order ticket, or F1/F2 flipping an open ticket's side.
 */
@Injectable({ providedIn: 'root' })
export class TradingHotkeysService implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly dialog = inject(MatDialog);
  private readonly workspace = inject(WorkspaceLayoutService);
  private readonly selection = inject(ScreenSelectionService);
  private started = false;

  private readonly keydownListener = (event: KeyboardEvent): void => {
    const action = resolveTradingHotkey(event);

    if (!action || event.defaultPrevented) {
      return;
    }

    // F12 only means something inside an order ticket (which handles it
    // itself); anywhere else leave the browser's developer tools alone.
    if (action === 'confirm-order') {
      return;
    }

    // Suppress browser defaults (F1 help, F3 find, F5 reload, F7 caret
    // browsing, F11 full screen...) for every trading hotkey.
    event.preventDefault();

    if (event.repeat || this.hasBlockingDialog()) {
      return;
    }

    const target = buildTradingHotkeyTarget(action, this.selection.resolve(this.document.activeElement));

    if (!target) {
      return;
    }

    if (target.reuseDocked && this.workspace.revealDockedScreen(target.descriptor.type)) {
      return;
    }

    this.workspace.openScreen(target.descriptor);
  };

  start(): void {
    if (this.started) {
      return;
    }

    this.started = true;
    this.document.defaultView?.addEventListener('keydown', this.keydownListener);
  }

  stop(): void {
    if (!this.started) {
      return;
    }

    this.started = false;
    this.document.defaultView?.removeEventListener('keydown', this.keydownListener);
  }

  ngOnDestroy(): void {
    this.stop();
  }

  /**
   * Screen dialogs are replaced by the new screen, but any other dialog
   * (order confirmation, cancel confirmation, product details...) must not be
   * yanked away from under the user.
   */
  private hasBlockingDialog(): boolean {
    return this.dialog.openDialogs.some((ref) => !(ref.componentInstance instanceof ScreenDialogComponent));
  }
}

export function resolveTradingHotkey(event: KeyboardEvent): TradingHotkeyAction | null {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return null;
  }

  return TRADING_HOTKEYS[event.key] ?? null;
}

export function buildTradingHotkeyTarget(
  action: TradingHotkeyAction,
  selectedRow: Record<string, unknown> | null
): TradingHotkeyTarget | null {
  switch (action) {
    case 'buy':
    case 'sell':
    case 'depth-price':
    case 'depth-order':
    case 'news':
    case 'chart': {
      const fromSelection = selectedRow ? buildScreenActionDescriptor(action, selectedRow) : null;

      if (fromSelection) {
        return { descriptor: fromSelection, reuseDocked: false };
      }

      if ((action === 'buy' || action === 'sell') && typeof selectedRow?.['clientId'] === 'string') {
        // A client row (e.g. Client Search) without a symbol: prefill the client.
        const ticket = blankScreen(action);
        return {
          descriptor: { ...ticket, state: { ...ticket.state, context: { side: action, order: selectedRow } } },
          reuseDocked: false
        };
      }

      return { descriptor: blankScreen(action), reuseDocked: action !== 'buy' && action !== 'sell' };
    }
    case 'client-search':
    case 'portfolio-positioning':
      return { descriptor: blankScreen(action), reuseDocked: true };
    case 'order-monitoring':
    case 'cancel-order':
    case 'modify-order':
      // Cancelling/modifying happens on an order selected in Order Monitoring;
      // when no monitored order is focused, take the user there.
      return { descriptor: blankScreen('order-monitoring'), reuseDocked: true };
    case 'confirm-order':
      return null;
  }
}

function blankScreen(
  action: Exclude<TradingHotkeyAction, 'cancel-order' | 'modify-order' | 'confirm-order'>
): ScreenActionDescriptor {
  switch (action) {
    case 'buy':
    case 'sell':
      return {
        type: 'order-entry',
        state: {
          title: action === 'buy' ? 'Buy Order' : 'Sell Order',
          route: '/app/trading/order-entry',
          section: 'trading',
          screen: 'order-entry',
          context: { side: action }
        }
      };
    case 'client-search':
      return screen('client-search', 'Client Search', '/app/management/client-search', 'management');
    case 'portfolio-positioning':
      return screen('portfolio-positioning', 'Portfolio Positioning', '/app/trading/portfolio-position', 'trading');
    case 'depth-price':
      return screen('market-depth-by-price', 'Depth by Price', '/app/pricing/market-depth-by-price', 'pricing');
    case 'depth-order':
      return screen('market-depth-by-order', 'Order Book', '/app/pricing/market-depth-by-order', 'pricing');
    case 'news':
      return screen('news-announcements', 'News & Corporate Actions', '/app/pricing/news-announcements', 'pricing');
    case 'order-monitoring':
      return screen('order-monitoring', 'Order Monitor', '/app/trading/order-monitor', 'trading');
    case 'chart':
      return screen('charts', 'Charts', '/app/pricing/charts', 'pricing');
  }
}

function screen(type: string, title: string, route: string, section: string): ScreenActionDescriptor {
  return { type, state: { title, route, section, screen: type } };
}
