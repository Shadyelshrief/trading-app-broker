import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { WorkspaceLayoutService } from '../../core/layout/workspace/workspace-layout.service';
import { ProductDetailsDialogService } from '../../market/price-quote/product-details-dialog.service';
import { PortfolioPositioningComponent } from './portfolio-positioning.component';
import { PortfolioPositioningFacade } from './portfolio-positioning.facade';
import type { PortfolioPositioningViewModel } from './portfolio-positioning.models';

describe('PortfolioPositioningComponent', () => {
  it('shows cash details inside the positions widget', () => {
    const facade = {
      vm$: of(viewModel()),
      updateClientQuery: () => undefined,
      selectClient: () => undefined,
      selectPortfolio: () => undefined,
      refresh: () => undefined
    };

    TestBed.configureTestingModule({
      imports: [PortfolioPositioningComponent, NoopAnimationsModule],
      providers: [
        { provide: WorkspaceLayoutService, useValue: { openScreen: () => undefined } },
        { provide: ProductDetailsDialogService, useValue: { open: () => undefined } }
      ]
    });
    TestBed.overrideComponent(PortfolioPositioningComponent, {
      set: { providers: [{ provide: PortfolioPositioningFacade, useValue: facade }] }
    });

    const fixture = TestBed.createComponent(PortfolioPositioningComponent);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.css('app-cash-details'))).toBeNull();

    const button = fixture.debugElement.query(By.css('[data-testid="cash-details-toggle"]'));
    button.triggerEventHandler('click');
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.css('app-cash-details'))).not.toBeNull();
    expect(document.querySelector('.cdk-overlay-container .cash-dialog')).toBeNull();
  });
});

function viewModel(): PortfolioPositioningViewModel {
  return {
    clientOptions: [],
    selectedClient: { clientId: 'client-1', clientName: 'Client One' },
    portfolioOptions: [],
    selectedPortfolio: { portfolioId: 'portfolio-1', portfolioName: 'Main', currency: 'AED' },
    positionCurrency: 'AED',
    rows: [],
    wallets: [
      {
        walletId: 'wallet-1',
        walletName: 'AED Wallet',
        currency: 'AED',
        isMargin: false,
        availableAmount: 100,
        blockedAmount: 0,
        coverRatio: 0,
        holdingMarketValue: 50,
        limitAmount: 0,
        marginableValue: 0,
        pendingBuyAmount: 0,
        ppMargin: 0,
        purchasingPower: 100,
        reservedSellAmount: 0,
        unsettledBuyAmount: 0,
        unsettledSellAmount: 0
      }
    ],
    cashSummary: {
      currency: 'AED',
      totalCashAvailable: 100,
      totalHoldingValue: 50,
      totalPurchasingPower: 100,
      totalUnsettledBuy: 0,
      totalUnsettledSell: 0,
      totalPendingBuy: 0,
      totalReservedSell: 0,
      totalLimit: 0
    },
    totals: { totalCostCcc: 0, totalMarketValueCcc: 0, totalUnrealizedGainLossCcc: 0 },
    loading: false,
    connectionState: {
      status: 'connected',
      reconnectAttempt: 0,
      connectedAt: 1,
      authenticatedAt: 1,
      lastMessageAt: 1,
      lastError: null
    },
    settings: {
      autoScroll: false,
      bidColor: '#00aa66',
      offerColor: '#cc3344',
      highlightColor: '#f0b429',
      fontSize: 13,
      fontFamily: 'sans-serif',
      theme: 'dark',
      presetId: 'portfolio-positioning'
    }
  };
}
