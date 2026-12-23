import {
  ApplicationRef,
  ComponentRef,
  EnvironmentInjector,
  Injectable,
  Type,
  createComponent,
  inject,
  signal
} from '@angular/core';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import {
  BrowserPopout,
  ComponentContainer,
  ComponentItem,
  ComponentItemConfig,
  ContentItem,
  DragSource,
  GoldenLayout,
  LayoutConfig,
  ResolvedLayoutConfig,
  ResolvedComponentItemConfig,
  RowOrColumn,
  Stack,
  VirtualLayout
} from 'golden-layout';
import { catchError, EMPTY, finalize, of, switchMap, take, tap, timeout } from 'rxjs';

import { ScreenDialogComponent } from '../../../shared/components/screen-dialog/screen-dialog.component';

import { ClientInformationComponent } from '../../../clients/client-information/client-information.component';
import { ClientSearchComponent } from '../../../clients/client-search/client-search.component';
import { MarketChartsPageComponent } from '../../../charts/pages/market-charts-page.component';
import { FullMarketPageComponent } from '../../../market/full-market/full-market-page.component';
import { buildReferenceFullMarketRows } from '../../../market/full-market/full-market-reference.data';
import { HistoricalTopSymbolsComponent } from '../../../market/historical-top-symbols/historical-top-symbols.component';
import { MarketMapComponent } from '../../../market/market-map/market-map.component';
import { MarketDepthByOrderComponent } from '../../../market/market-depth-by-order/market-depth-by-order.component';
import { MarketDepthByPriceComponent } from '../../../market/market-depth-by-price/market-depth-by-price.component';
import { MarketIndicesComponent } from '../../../market/market-indices/market-indices.component';
import { MarketSummaryComponent } from '../../../market/market-summary/market-summary.component';
import { NewsAnnouncementsComponent } from '../../../market/news-announcements/news-announcements.component';
import { PriceSpectrumComponent } from '../../../market/price-spectrum/price-spectrum.component';
import { PriceQuoteComponent } from '../../../market/price-quote/price-quote.component';
import { TopSymbolsComponent } from '../../../market/top-symbols/top-symbols.component';
import { TimeSalesComponent } from '../../../market/time-sales/time-sales.component';
import { IndicesPerformanceComponent } from '../../../market-performance/indices-performance/indices-performance.component';
import { SecurityPerformanceComponent } from '../../../market-performance/security-performance/security-performance.component';
import { PortfolioPositioningComponent } from '../../../portfolio/portfolio-positioning/portfolio-positioning.component';
import { AnnouncementsTickerComponent } from '../../../tickers/announcements-ticker/announcements-ticker.component';
import { OrderEntryComponent } from '../../../trading/order-entry/order-entry.component';
import { OrderMonitoringComponent } from '../../../trading/order-monitoring/order-monitoring.component';
import { OrderStatisticsComponent } from '../../../trading/order-statistics/order-statistics.component';
import { AdvancedTradingComponent } from '../../../trading/advanced-trading/advanced-trading.component';
import { PricingTickerComponent } from '../../../tickers/pricing-ticker/pricing-ticker.component';
import { TradingTickerComponent } from '../../../tickers/trading-ticker/trading-ticker.component';
import { ExecutionTickerComponent } from '../../../trading/execution-ticker/execution-ticker.component';
import { SavedWatchListComponent } from '../../../watchlists/saved-watch-list/saved-watch-list.component';
import { ReferenceDataLookupsService } from '../../../shared/lookups/reference-data-lookups.service';
import { DashboardWidgetComponent } from '../widgets/dashboard-widget.component';
import { HeaderMarketStatusComponent } from '../trading-header/header-market-status.component';
import { PlaceholderWidgetComponent } from '../widgets/placeholder-widget.component';
import { ShellLayoutService } from '../shell-layout.service';
import {
  WorkspacePreferences,
  WorkspaceThemePreference
} from './workspace-preferences.service';
import { CrossWindowWorkspaceService } from './cross-window-workspace.service';
import { applyWorkspaceLanguage } from './workspace-language.util';
import { WorkspaceManagerService } from './workspace-manager.service';
import { SavedWorkspacePopout, WorkspaceMarketStatus } from './workspace.models';
import { MARKET_STATUS_ROUTE, restoreWorkspaceMarketStatuses } from './workspace-market-status.util';
import { WorkspacePopoutService } from './workspace-popout.service';
import { calculateWorkspacePopoutBounds, prepareWorkspacePopoutConfig } from './workspace-popout.util';
import { calculateWorkspaceCanvasSize, calculateWorkspaceMinimumItemSize } from './workspace-sizing.util';
import { resolveWorkspacePanelTitle } from './workspace-panel-title.util';
import { WorkspaceSaveDialogComponent } from './workspace-save-dialog.component';

type WorkspacePanelType =
  | 'dashboard'
  | 'market-status'
  | 'full-market'
  | 'market-indices'
  | 'market-summary'
  | 'top-symbols'
  | 'historical-top-symbols'
  | 'news-announcements'
  | 'market-map'
  | 'market-performance-indices'
  | 'market-performance-security'
  | 'market-depth-by-price'
  | 'market-depth-by-order'
  | 'price-spectrum'
  | 'time-sales'
  | 'trading-ticker'
  | 'pricing-ticker'
  | 'announcements-ticker'
  | 'execution-ticker'
  | 'order-entry'
  | 'order-monitoring'
  | 'order-statistics'
  | 'negotiated-deals'
  | 'institutional-trading'
  | 'order-splitting'
  | 'portfolio-positioning'
  | 'client-search'
  | 'client-information'
  | 'price-quote'
  | 'watchlists'
  | 'saved-watch-list'
  | 'charts'
  | 'placeholder';

const WORKSPACE_PANEL_TYPES = [
  'dashboard',
  'market-status',
  'full-market',
  'market-indices',
  'market-summary',
  'top-symbols',
  'historical-top-symbols',
  'news-announcements',
  'market-map',
  'market-performance-indices',
  'market-performance-security',
  'market-depth-by-price',
  'market-depth-by-order',
  'price-spectrum',
  'time-sales',
  'trading-ticker',
  'pricing-ticker',
  'announcements-ticker',
  'execution-ticker',
  'order-entry',
  'order-monitoring',
  'order-statistics',
  'negotiated-deals',
  'institutional-trading',
  'order-splitting',
  'portfolio-positioning',
  'client-search',
  'client-information',
  'price-quote',
  'watchlists',
  'saved-watch-list',
  'charts',
  'placeholder'
] satisfies WorkspacePanelType[];

interface WorkspacePanelState {
  title: string;
  route: string;
  section?: string;
  screen?: string;
  context?: Record<string, unknown>;
}

interface WorkspaceWidgetInstance {
  captureState?: () => WorkspacePanelState | undefined;
}

interface WorkspacePanelDescriptor {
  type: WorkspacePanelType;
  state: WorkspacePanelState;
}

/**
 * Maps the various `type` / `state.screen` / action-id values used across panel
 * context menus to a canonical panel-registry key, so a screen action can be
 * opened as a modal regardless of how the source panel labelled it.
 */
const SCREEN_TYPE_ALIASES: Record<string, WorkspacePanelType> = {
  'order-entry': 'order-entry',
  'market-depth-by-price': 'market-depth-by-price',
  'depth-price': 'market-depth-by-price',
  'market-depth-by-order': 'market-depth-by-order',
  'depth-order': 'market-depth-by-order',
  'depth-order-special': 'market-depth-by-order',
  'price-spectrum': 'price-spectrum',
  spectrum: 'price-spectrum',
  'time-sales': 'time-sales',
  'news-announcements': 'news-announcements',
  news: 'news-announcements',
  'price-quote': 'price-quote',
  quote: 'price-quote',
  'client-information': 'client-information',
  'client-search': 'client-search',
  'order-monitoring': 'order-monitoring',
  'order-monitor': 'order-monitoring',
  'negotiated-deals': 'negotiated-deals',
  'institutional-trading': 'institutional-trading',
  'order-splitting': 'order-splitting',
  'portfolio-positioning': 'portfolio-positioning',
  charts: 'charts',
  chart: 'charts'
};

/** Screen types that should open as a modal dialog rather than a docked panel. */
const MODAL_SCREEN_TYPES: ReadonlySet<WorkspacePanelType> = new Set<WorkspacePanelType>([
  'price-quote',
  'market-depth-by-price',
  'market-depth-by-order',
  'price-spectrum',
  'time-sales',
  'news-announcements',
  'order-entry',
  'order-monitoring',
  'portfolio-positioning',
  'client-information',
  'client-search'
]);

const DEFAULT_WORKSPACE_PANELS = [
  createWorkspacePanel('full-market', 'Full Market', '/app/pricing/full-market'),
  createWorkspacePanel('market-indices', 'Market Indices', '/app/pricing/market-indices'),
  createWorkspacePanel('price-spectrum', 'Spectrum', '/app/pricing/price-spectrum'),
  createWorkspacePanel('market-depth-by-order', 'Depth by Order', '/app/pricing/market-depth-by-order')
] satisfies WorkspacePanelDescriptor[];

const WORKSPACE_GRID_COLUMNS = 2;
const VISIBLE_WORKSPACE_ROWS = 2;

@Injectable({ providedIn: 'root' })
export class WorkspaceLayoutService {
  private readonly applicationRef = inject(ApplicationRef);
  private readonly environmentInjector = inject(EnvironmentInjector);
  private readonly manager = inject(WorkspaceManagerService);
  private readonly popouts = inject(WorkspacePopoutService);
  private readonly crossWindow = inject(CrossWindowWorkspaceService);
  private readonly shellLayout = inject(ShellLayoutService);
  private readonly referenceData = inject(ReferenceDataLookupsService);
  private readonly dialog = inject(MatDialog);
  private activeScreenDialog: MatDialogRef<ScreenDialogComponent> | null = null;
  private activeWorkspaceSaveDialog: MatDialogRef<WorkspaceSaveDialogComponent, string | undefined> | null = null;

  private readonly panelRegistry = {
    dashboard: DashboardWidgetComponent,
    'market-status': HeaderMarketStatusComponent,
    'full-market': FullMarketPageComponent,
    'market-indices': MarketIndicesComponent,
    'market-summary': MarketSummaryComponent,
    'top-symbols': TopSymbolsComponent,
    'historical-top-symbols': HistoricalTopSymbolsComponent,
    'news-announcements': NewsAnnouncementsComponent,
    'market-map': MarketMapComponent,
    'market-performance-indices': IndicesPerformanceComponent,
    'market-performance-security': SecurityPerformanceComponent,
    'market-depth-by-price': MarketDepthByPriceComponent,
    'market-depth-by-order': MarketDepthByOrderComponent,
    'price-spectrum': PriceSpectrumComponent,
    'time-sales': TimeSalesComponent,
    'trading-ticker': TradingTickerComponent,
    'pricing-ticker': PricingTickerComponent,
    'announcements-ticker': AnnouncementsTickerComponent,
    'execution-ticker': ExecutionTickerComponent,
    'order-entry': OrderEntryComponent,
    'order-monitoring': OrderMonitoringComponent,
    'order-statistics': OrderStatisticsComponent,
    'negotiated-deals': AdvancedTradingComponent,
    'institutional-trading': AdvancedTradingComponent,
    'order-splitting': AdvancedTradingComponent,
    'portfolio-positioning': PortfolioPositioningComponent,
    'client-search': ClientSearchComponent,
    'client-information': ClientInformationComponent,
    'price-quote': PriceQuoteComponent,
    watchlists: SavedWatchListComponent,
    'saved-watch-list': SavedWatchListComponent,
    charts: MarketChartsPageComponent,
    placeholder: PlaceholderWidgetComponent
  } satisfies Record<WorkspacePanelType, object>;

  private readonly componentRefs = new Map<ComponentContainer, ComponentRef<WorkspaceWidgetInstance>>();
  private readonly openPanels = new Map<string, WorkspacePanelDescriptor>();
  private readonly dragSources = new Map<HTMLElement, DragSource>();
  private readonly dragSourceConfigs = new Map<HTMLElement, () => ComponentItemConfig>();

  private layout?: GoldenLayout;
  private hostElement?: HTMLElement;
  private resizeObserver?: ResizeObserver;
  private activeRoute = '/app';
  private languageId = '00000000-0000-0000-0000-000000000000';
  private theme: WorkspaceThemePreference = 'DARK';
  private loadingRemoteLayout = false;
  private suppressNextSave = false;
  private ignoreLayoutChangesUntil = 0;
  private workspaceLoaded = false;
  private workspacePreferencesLoaded = false;
  private workspacePreferencesLoading = false;
  private isPopoutWindow = false;

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly workspaces = signal<WorkspacePreferences[]>([]);
  readonly selectedWorkspaceId = signal<string | null>(null);
  readonly dirty = this.manager.dirty;
  readonly restoreState = this.manager.restoreState;
  readonly pendingPopoutCount = this.manager.pendingPopoutCount;
  readonly blockedPopoutCount = this.manager.blockedPopoutCount;
  readonly savedPopoutCount = this.manager.savedPopoutCount;
  readonly isDesktopApp = typeof window !== 'undefined' && Boolean((window as Window & { isDesktopApp?: boolean }).isDesktopApp);
  readonly status = signal<string | null>(null);
  readonly marketStatuses = signal<WorkspaceMarketStatus[]>([]);
  readonly launcherPanels = DEFAULT_WORKSPACE_PANELS;

  constructor() {
    this.crossWindow.observe<string>('LANGUAGE_CHANGED').subscribe((message) => {
      this.applyLanguage(message.payload);
    });
  }

  init(hostElement: HTMLElement): void {
    if (typeof window === 'undefined') {
      return;
    }

    if (this.layout && this.hostElement === hostElement) {
      if (!this.isPopoutWindow) {
        this.loadCurrentLayout();
      }
      this.syncSize();
      return;
    }

    this.destroy();

    this.hostElement = hostElement;
    const popoutPreparation = prepareWorkspacePopoutConfig(
      window.location.href,
      window.localStorage,
      window.sessionStorage
    );

    if (popoutPreparation === 'missing') {
      this.isPopoutWindow = true;
      this.workspaceLoaded = true;
      this.loading.set(false);
      this.error.set('This detached screen can no longer be restored. Close this window and open the screen again from the workspace.');
      this.setPopoutBodyClass(true);
      return;
    }

    this.layout = new GoldenLayout(hostElement, this.bindComponent, this.unbindComponent);
    this.layout.resizeWithContainerAutomatically = false;
    this.layout.on('stateChanged', this.onLayoutStateChanged);
    this.layout.on('windowOpened', this.onPopoutOpened);
    this.layout.on('windowClosed', this.onPopoutClosed);
    this.resizeObserver = new ResizeObserver(() => this.syncSize());
    this.resizeObserver.observe(hostElement);
    this.isPopoutWindow = this.layout.isSubWindow;
    this.workspaceLoaded = false;

    if (this.isPopoutWindow) {
      this.workspaceLoaded = true;
      this.loading.set(false);
      this.error.set(null);
      this.setPopoutBodyClass(true);
      queueMicrotask(() => this.syncSize());
      return;
    }

    this.loadWorkspace();
    this.refreshDragSources();
    queueMicrotask(() => this.syncSize());
  }

  openRoute(route: string): void {
    if (this.isPopoutWindow) {
      return;
    }

    const normalizedRoute = this.normalizeRoute(route);

    if (normalizedRoute === '/app') {
      this.activeRoute = normalizedRoute;
      return;
    }

    this.activeRoute = normalizedRoute;

    if (!this.workspaceLoaded) {
      return;
    }

    this.addPanelToLayout(this.routeToPanel(normalizedRoute));
  }

  openRouteInNewWindow(route: string): void {
    if (this.normalizeRoute(route) === MARKET_STATUS_ROUTE) {
      this.addMarketStatus();
      return;
    }

    if (!this.layout || this.isPopoutWindow) {
      return;
    }

    const normalizedRoute = this.normalizeRoute(route);
    const panel = this.routeToPanel(normalizedRoute);
    const resolvedConfig = resolveLayoutConfig(this.createLayoutConfig(this.createPanelConfig(panel)));
    const root = resolvedConfig.root;

    if (!root) {
      this.error.set('The selected screen could not be opened in a new window.');
      return;
    }

    this.error.set(null);

    try {
      const popout = this.layout.createPopout(root, this.getPopoutWindowBounds(), null, null);
      const childWindow = popout.getWindow();
      this.popouts.register(popout);
      this.manager.markDirty();
      childWindow.focus();
    } catch {
      this.error.set('The new window was blocked. Allow pop-ups for this site and try again.');
    }
  }

  /**
   * Open a screen from a context-menu action. Most screens open as a modal
   * dialog; Charts (and any non-modal / unknown type) fall back to a docked panel.
   */
  openScreen(panel: { type: string; state: WorkspacePanelState }): void {
    if (this.isPopoutWindow) {
      return;
    }

    const type = this.resolveScreenType(panel);

    if (type === 'charts') {
      this.openRoute('/app/pricing/charts');
      return;
    }

    if (!type || !MODAL_SCREEN_TYPES.has(type)) {
      this.openPanel({ type: (type ?? 'placeholder'), state: panel.state });
      return;
    }

    this.openScreenDialog(type, panel.state);
  }

  /**
   * Brings an already docked panel of the given screen type to the front.
   * Returns false when no such panel is docked in this window.
   */
  revealDockedScreen(type: string): boolean {
    if (this.isPopoutWindow) {
      return false;
    }

    const item = this.findDockedComponentItem((candidate) => candidate.componentType === type);

    if (!item) {
      return false;
    }

    this.revealComponentItem(item);
    return true;
  }

  private resolveScreenType(panel: { type: string; state: WorkspacePanelState }): WorkspacePanelType | null {
    if (panel.type && panel.type !== 'placeholder' && panel.type in this.panelRegistry) {
      return panel.type as WorkspacePanelType;
    }

    const screen = panel.state.screen;
    return screen ? SCREEN_TYPE_ALIASES[screen] ?? null : null;
  }

  private openScreenDialog(type: WorkspacePanelType, state: WorkspacePanelState): void {
    this.activeScreenDialog?.close();

    this.activeScreenDialog = this.dialog.open(ScreenDialogComponent, {
      width: 'min(1180px, 94vw)',
      maxWidth: '94vw',
      height: 'min(820px, 90vh)',
      maxHeight: '90vh',
      autoFocus: false,
      restoreFocus: true,
      data: {
        title: state.title,
        component: this.panelRegistry[type],
        state
      }
    });

    this.activeScreenDialog.afterClosed().subscribe(() => {
      this.activeScreenDialog = null;
    });
  }

  openPanel(panel: WorkspacePanelDescriptor): void {
    if (this.isPopoutWindow) {
      return;
    }

    const normalizedRoute = this.normalizeRoute(panel.state.route);
    this.activeRoute = normalizedRoute;
    const normalizedPanel = {
      ...panel,
      state: {
        ...panel.state,
        route: normalizedRoute
      }
    };

    if (!this.workspaceLoaded) {
      return;
    }

    this.addPanelToLayout(normalizedPanel);
  }

  registerDragSource(element: HTMLElement, panel: WorkspacePanelDescriptor): void {
    if (this.isPopoutWindow || panel.type === 'market-status') {
      return;
    }

    this.dragSourceConfigs.set(element, () => this.createPanelConfig(panel));
    this.attachDragSource(element);
  }

  registerRouteDragSource(element: HTMLElement, route: string): void {
    const normalizedRoute = this.normalizeRoute(route);

    if (normalizedRoute === '/app') {
      return;
    }

    this.registerDragSource(element, this.routeToPanel(normalizedRoute));
  }

  unregisterDragSource(element: HTMLElement): void {
    const source = this.dragSources.get(element);

    if (source && this.layout) {
      this.layout.removeDragSource(source);
    }

    this.dragSources.delete(element);
    this.dragSourceConfigs.delete(element);
  }

  clearDragSources(): void {
    this.detachDragSources();
    this.dragSourceConfigs.clear();
  }

  private detachDragSources(): void {
    if (this.layout) {
      for (const source of this.dragSources.values()) {
        this.layout.removeDragSource(source);
      }
    }

    this.dragSources.clear();
  }

  private attachDragSource(element: HTMLElement): void {
    if (!this.layout) {
      return;
    }

    const config = this.dragSourceConfigs.get(element);

    if (!config || this.dragSources.has(element)) {
      return;
    }

    this.dragSources.set(element, this.layout.newDragSource(element, config));
  }

  private refreshDragSources(): void {
    if (!this.layout) {
      return;
    }

    this.detachDragSources();

    for (const element of this.dragSourceConfigs.keys()) {
      this.attachDragSource(element);
    }
  }

  resetLayout(): void {
    if (this.dirty() && typeof window !== 'undefined' && !window.confirm('Reset workspace and discard unsaved changes?')) {
      return;
    }

    this.error.set(null);
    this.status.set(null);
    this.closeAllPopouts();
    this.manager.resetWorkspace();
    this.crossWindow.publish('WORKSPACE_RESET');
    this.selectedWorkspaceId.set(null);
    this.marketStatuses.set([]);
    this.openPanels.clear();
    this.loadDefaultWorkspaceLayout();
    this.syncSize();
  }

  saveCurrentWorkspace(): void {
    if (this.activeWorkspaceSaveDialog) {
      return;
    }

    this.activeWorkspaceSaveDialog = this.dialog.open(WorkspaceSaveDialogComponent, {
      width: 'min(29rem, calc(100vw - 2rem))',
      maxWidth: 'calc(100vw - 2rem)',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      panelClass: 'workspace-save-dialog-panel',
      ariaLabelledBy: 'workspace-save-title',
      ariaDescribedBy: 'workspace-save-description',
      data: { defaultName: this.currentWorkspaceName() }
    });

    this.activeWorkspaceSaveDialog
      .afterClosed()
      .pipe(take(1))
      .subscribe((workspaceName) => {
        this.activeWorkspaceSaveDialog = null;

        if (workspaceName) {
          this.saveWorkspace(workspaceName).pipe(take(1)).subscribe();
        }
      });
  }

  restoreSavedWorkspace(): void {
    this.restoreWorkspace(this.selectedWorkspaceId());
  }

  restoreTradingWorkspace(): void {
    if (!this.layout || this.isPopoutWindow || this.restoreState() === 'RESTORING') {
      return;
    }

    this.error.set(null);
    this.status.set(null);
    const result = this.manager.restorePopouts((popout) => this.createSavedPopout(popout));

    if (result.requested === 0) {
      this.status.set('This workspace has no external windows.');
      return;
    }

    if (result.blocked === 0) {
      this.status.set(`Trading workspace restored with ${result.opened} external window${result.opened === 1 ? '' : 's'}.`);
      return;
    }

    if (result.opened === 0) {
      this.error.set(
        this.isDesktopApp
          ? 'The saved windows could not be opened. Select the workspace again to retry.'
          : 'The browser blocked the external window. Allow pop-ups for this site ' +
            '(pop-up icon at the right of the address bar), then click Restore again.'
      );
      return;
    }

    this.status.set(
      this.isDesktopApp
        ? `Opened ${result.opened} of ${result.requested} saved windows. Select the workspace again to retry the rest.`
        : `Opened ${result.opened} of ${result.requested} external windows. Your browser opens one window per click: ` +
          `click "Open next window" for the remaining ${result.blocked}, or allow pop-ups for this site to restore them all at once.`
    );
  }

  continueWithMainWindow(): void {
    this.manager.continueWithMainWindow();
    this.error.set(null);
    this.status.set('Continuing with the main workspace window.');
  }

  markDirty(): void {
    if (!this.loadingRemoteLayout && this.workspaceLoaded) {
      this.manager.markDirty();
    }
  }

  addMarketStatus(): void {
    this.marketStatuses.update((rows) => [
      ...rows,
      { id: globalThis.crypto?.randomUUID?.() ?? `market-status-${Date.now()}-${Math.random().toString(36).slice(2)}`, market: 'adx', index: 'fadx15' }
    ]);
    this.manager.markDirty();
  }

  updateMarketStatus(id: string, selection: { market: string; index: string }): void {
    this.marketStatuses.update((rows) => rows.map((row) => row.id === id ? { ...row, ...selection } : row));
    this.manager.markDirty();
  }

  removeMarketStatus(id: string): void {
    this.marketStatuses.update((rows) => rows.filter((row) => row.id !== id));
    this.manager.markDirty();
  }

  closeAllPopouts(): void {
    this.ignoreLayoutChangesUntil = Date.now() + 750;
    try {
      this.layout?.closeAllOpenPopouts();
    } finally {
      this.popouts.closeAll();
    }
  }

  restoreWorkspace(workspaceId?: string | null): void {
    if (!this.layout) {
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.manager
      .loadWorkspace(true)
      .pipe(
        take(1),
        tap((preferences) => {
          this.workspaces.set(preferences);
          const selected = workspaceId
            ? preferences.find((preference) => this.workspaceKey(preference) === workspaceId)
            : this.pickDefaultWorkspace(preferences) ?? preferences[0];

          if (selected) {
            this.applyWorkspacePreference(selected);
            this.selectedWorkspaceId.set(this.workspaceKey(selected));
          } else {
            this.error.set('No saved workspace preference found.');
          }

          this.syncSize();
        }),
        catchError(() => {
          this.error.set('Workspace preferences could not be restored.');
          return EMPTY;
        }),
        finalize(() => this.loading.set(false))
      )
      .subscribe();
  }

  deleteWorkspace(workspaceId = this.selectedWorkspaceId()): void {
    if (!workspaceId) {
      return;
    }

    const target = this.workspaces().find((workspace) => this.workspaceKey(workspace) === workspaceId);

    if (!target || !this.confirmDeleteWorkspace(target.name ?? 'Workspace')) {
      return;
    }

    this.error.set('Workspace delete is not supported by the current preferences API.');
  }

  destroy(): void {
    this.detachDragSources();
    this.activeScreenDialog?.close();
    this.activeScreenDialog = null;
    this.activeWorkspaceSaveDialog?.close();
    this.activeWorkspaceSaveDialog = null;

    this.layout?.off('stateChanged', this.onLayoutStateChanged);
    this.layout?.off('windowOpened', this.onPopoutOpened);
    this.layout?.off('windowClosed', this.onPopoutClosed);
    this.layout?.destroy();
    this.resizeObserver?.disconnect();
    this.layout = undefined;
    this.resizeObserver = undefined;
    this.isPopoutWindow = false;
    this.setPopoutBodyClass(false);

    for (const componentRef of this.componentRefs.values()) {
      this.applicationRef.detachView(componentRef.hostView);
      componentRef.destroy();
    }

    this.componentRefs.clear();
    this.hostElement = undefined;
  }

  private readonly bindComponent: VirtualLayout.BindComponentEventHandler = (container, itemConfig) => {
    const typeName = this.resolvePanelType(itemConfig);
    const componentType = this.panelRegistry[typeName] as Type<WorkspaceWidgetInstance>;
    const componentRef = createComponent(componentType, {
      environmentInjector: this.environmentInjector,
      hostElement: container.element
    });
    const state = this.resolveState(itemConfig);
    container.setTitle(state.title);

    componentRef.setInput('state', state);
    this.applicationRef.attachView(componentRef.hostView);
    componentRef.changeDetectorRef.detectChanges();

    container.stateRequestEvent = () => componentRef.instance.captureState?.() ?? state;
    this.componentRefs.set(container, componentRef);

    return {
      component: componentRef,
      virtual: false
    };
  };

  private readonly unbindComponent: VirtualLayout.UnbindComponentEventHandler = (container) => {
    const componentRef = this.componentRefs.get(container);

    if (!componentRef) {
      return;
    }

    this.applicationRef.detachView(componentRef.hostView);
    componentRef.destroy();
    this.componentRefs.delete(container);
  };

  private loadCurrentLayout(): void {
    if (!this.layout) {
      return;
    }

    if (this.shouldLoadDefaultWorkspace()) {
      this.loadDefaultWorkspaceLayout();
      return;
    }

    const panels = Array.from(this.openPanels.values());

    this.loadGridLayout(panels.map((panel) => this.createPanelConfig(panel)));
  }

  private addPanelToLayout(panel: WorkspacePanelDescriptor): void {
    if (panel.type === 'market-status') {
      this.addMarketStatus();
      return;
    }

    if (!this.layout) {
      return;
    }

    // Already docked: bring its tab to the front instead of adding a duplicate.
    const route = this.normalizeRoute(panel.state.route);
    const existing = this.findDockedComponentItem((candidate) => this.componentRoute(candidate) === route);

    if (existing) {
      this.revealComponentItem(existing);
      return;
    }

    this.openPanels.set(panel.state.route, panel);
    this.applyMinimumItemSizeLimits();

    const config = this.createPanelConfig(panel);

    // New screens always go to the next free slot at the end of the grid.
    // Golden Layout's own addItem() drops them into the focused/first stack,
    // i.e. next to the first widget, which is not what the workspace wants.
    if (!this.fillEmptyGridSlot(config)) {
      const saved = this.layout.saveLayout();
      const items = saved.root ? collectComponentConfigs(saved.root) : [];
      this.loadGridLayout([...items, config]);
    }

    this.syncSize();
  }

  /**
   * Places the panel in the empty placeholder that `buildWorkspaceGridRoot`
   * leaves at the end of a half-filled last row, without reloading the
   * layout (so the other panels keep their live state). Returns false when
   * there is no such slot and the grid has to be rebuilt instead.
   */
  private fillEmptyGridSlot(config: ComponentItemConfig): boolean {
    const root = this.layout?.rootItem;

    if (!root?.isColumn) {
      return false;
    }

    const lastRow = root.contentItems.at(-1);

    if (!lastRow?.isRow) {
      return false;
    }

    const slot = lastRow.contentItems.find(
      (item) => (item.isRow || item.isColumn) && item.contentItems.length === 0
    );

    if (!slot) {
      return false;
    }

    const index = lastRow.contentItems.indexOf(slot);
    (lastRow as RowOrColumn).addItem(config, index);
    slot.remove();
    return true;
  }

  private findDockedComponentItem(matches: (item: ComponentItem) => boolean): ComponentItem | null {
    const root = this.layout?.rootItem;

    if (!root) {
      return null;
    }

    const pending: ContentItem[] = [root];

    while (pending.length) {
      const item = pending.shift() as ContentItem;

      if (item.isComponent && matches(item as ComponentItem)) {
        return item as ComponentItem;
      }

      pending.push(...item.contentItems);
    }

    return null;
  }

  private componentRoute(item: ComponentItem): string | null {
    const state = item.container.state as { route?: unknown } | undefined;
    return typeof state?.route === 'string' ? this.normalizeRoute(state.route) : null;
  }

  private revealComponentItem(item: ComponentItem): void {
    const stack = item.parent;

    if (stack?.isStack) {
      (stack as Stack).setActiveComponentItem(item, true, false);
    }

    (stack?.element ?? item.element).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private loadDefaultWorkspaceLayout(): void {
    if (!this.layout) {
      return;
    }

    this.openPanels.clear();
    for (const panel of DEFAULT_WORKSPACE_PANELS) {
      this.openPanels.set(panel.state.route, panel);
    }

    this.loadGridLayout(DEFAULT_WORKSPACE_PANELS.map((panel) => this.createPanelConfig(panel)));
  }

  private loadGridLayout(items: ComponentItemConfig[]): void {
    if (!this.layout) {
      return;
    }

    this.beginProgrammaticLayoutChange();
    try {
      this.layout.loadLayout(this.createLayoutConfig(buildWorkspaceGridRoot(items)));
      queueMicrotask(() => this.syncSize());
    } finally {
      this.loadingRemoteLayout = false;
    }
  }

  private createLayoutConfig(root: NonNullable<LayoutConfig['root']>): LayoutConfig {
    const minSize = this.getMinimumItemSize();

    return {
      root,
      settings: {
        reorderEnabled: true,
        popoutWholeStack: false,
        constrainDragToContainer: true,
        blockedPopoutsThrowError: false,
        closePopoutsOnUnload: true,
        showMaximiseIcon: true,
        tabOverlapAllowance: 0,
        reorderOnTabMenuClick: true,
        popInOnClose: true
      },
      dimensions: {
        borderWidth: 8,
        borderGrabWidth: 16,
        headerHeight: 26,
        defaultMinItemHeight: `${minSize.height}px`,
        defaultMinItemWidth: `${minSize.width}px`,
        dragProxyWidth: 360,
        dragProxyHeight: 240
      },
      header: {
        show: 'top',
        popout: 'Open in window',
        popin: 'Dock panel',
        maximise: 'Maximise',
        close: 'Close',
        minimise: 'Minimise',
        tabDropdown: 'More tabs'
      }
    };
  }

  private shouldLoadDefaultWorkspace(): boolean {
    if (this.openPanels.size === 0) {
      return true;
    }

    const panels = Array.from(this.openPanels.values());
    return panels.length === 1 && panels[0].state.route === '/app';
  }

  private loadSavedLayout(layoutConfig: LayoutConfig): void {
    if (!this.layout) {
      return;
    }

    const config = LayoutConfig.isResolved(layoutConfig)
      ? LayoutConfig.fromResolved(layoutConfig)
      : layoutConfig;
    const sanitizedConfig = this.sanitizeLayoutConfig(config);

    this.beginProgrammaticLayoutChange();
    this.suppressNextSave = true;
    try {
      this.layout.loadLayout(sanitizedConfig);
    } finally {
      this.loadingRemoteLayout = false;
    }
    this.rebuildOpenPanelsFromLayout();
  }

  private loadWorkspace(): void {
    this.loading.set(true);
    this.error.set(null);
    this.workspaceLoaded = true;
    this.loadCurrentLayout();
    this.syncSize();

    if (this.workspacePreferencesLoaded || this.workspacePreferencesLoading) {
      this.loading.set(false);
      return;
    }
    this.workspacePreferencesLoading = true;

    const preferences$ = this.manager.loadWorkspace();

    preferences$
      .pipe(
        take(1),
        timeout({ first: 1500, with: () => of<WorkspacePreferences[] | null>(null) }),
        tap((preferences) => {
          if (!preferences) {
            return;
          }

          this.workspacePreferencesLoaded = true;
          this.workspaces.set(preferences);
          const selected = this.pickDefaultWorkspace(preferences) ?? preferences[0];

          this.selectedWorkspaceId.set(selected ? this.workspaceKey(selected) : null);
          this.languageId = selected?.languageId || this.languageId;
          this.theme = selected?.theme || this.theme;

          if (selected) {
            this.applyWorkspacePreference(selected);
          }

          this.syncSize();
        }),
        catchError(() => {
          this.error.set('Workspace preferences could not be loaded.');
          return EMPTY;
        }),
        finalize(() => {
          this.workspacePreferencesLoading = false;
          this.loading.set(false);
        })
      )
      .subscribe();

    preferences$
      .pipe(
        take(1),
        tap((preferences) => {
          this.workspaces.set(preferences);
        }),
        catchError(() => EMPTY)
      )
      .subscribe();
  }

  private readonly onLayoutStateChanged = (): void => {
    if (this.loadingRemoteLayout || Date.now() < this.ignoreLayoutChangesUntil) {
      return;
    }

    if (this.suppressNextSave) {
      this.suppressNextSave = false;
      return;
    }

    this.rebuildOpenPanelsFromLayout();
    this.enforceScrollableGrid();
    this.manager.markDirty();
  };

  private readonly onPopoutOpened = (popout: BrowserPopout): void => {
    const wasRegistered = this.popouts.isRegistered(popout);
    const isSavedRestore = this.popouts.isRestored(popout);
    this.popouts.register(popout);

    if (!wasRegistered && !isSavedRestore) {
      this.manager.markDirty();
    }

    try {
      const childWindow = popout.getWindow();
      const bounds = isSavedRestore ? null : this.getPopoutWindowBounds();

      if (bounds) {
        childWindow.resizeTo(bounds.width ?? childWindow.outerWidth, bounds.height ?? childWindow.outerHeight);

        if (bounds.left !== null && bounds.top !== null) {
          childWindow.moveTo(bounds.left, bounds.top);
        }
      }

      childWindow.focus();
    } catch {
      // Browser window-management policies can deny resize/move while still
      // allowing the pop-out itself. In that case the window remains usable.
    }
  };

  private readonly onPopoutClosed = (popout: BrowserPopout): void => {
    this.popouts.unregister(popout);
    if (!this.loadingRemoteLayout && Date.now() >= this.ignoreLayoutChangesUntil) {
      this.manager.markDirty();
    }
  };

  private beginProgrammaticLayoutChange(): void {
    this.loadingRemoteLayout = true;
    this.ignoreLayoutChangesUntil = Date.now() + 750;
  }

  private saveWorkspace(workspaceName: string) {
    if (!this.layout) {
      return EMPTY;
    }

    this.saving.set(true);

    return this.referenceData
      .getLanguageId()
      .pipe(
        take(1),
        switchMap((languageId) => {
          if (!languageId) {
            this.error.set('Workspace language could not be loaded.');
            return EMPTY;
          }

          this.languageId = languageId;

          const existingWorkspace = this.workspaces().find(
            (workspace) => workspace.name?.trim().toLowerCase() === workspaceName.toLowerCase()
          );
          const mainLayout = this.layout ? LayoutConfig.fromResolved(this.layout.saveLayout()) : null;
          const popouts = this.popouts.capture();

          if (this.layout && popouts.length < this.layout.openPopouts.length) {
            this.error.set('One or more external windows are still starting. Wait a moment and save again.');
            return EMPTY;
          }

          this.theme = this.shellLayout.theme() === 'light' ? 'LIGHT' : 'DARK';

          return this.manager.saveWorkspace({
            id: existingWorkspace?.id,
            name: workspaceName,
            theme: this.theme,
            languageId,
            mainLayout,
            popouts,
            globalState: {
              marketStatuses: this.marketStatuses(),
              theme: this.shellLayout.theme(),
              language: typeof document === 'undefined' ? languageId : document.documentElement.lang || languageId
            }
          }).pipe(switchMap(() => this.manager.loadWorkspace(true)));
        }),
        tap((preferences) => {
          this.workspaces.set(preferences);
          const selectedWorkspace =
            preferences.find((workspace) => workspace.name?.trim().toLowerCase() === workspaceName.toLowerCase()) ??
            this.pickDefaultWorkspace(preferences) ??
            preferences[0];

          this.selectedWorkspaceId.set(selectedWorkspace ? this.workspaceKey(selectedWorkspace) : null);
          this.languageId = selectedWorkspace?.languageId || this.languageId;
          this.theme = selectedWorkspace?.theme || this.theme;
          this.error.set(null);
          this.status.set('Workspace saved.');
        }),
        catchError(() => {
          this.error.set('Workspace preferences could not be saved.');
          return EMPTY;
        }),
        finalize(() => this.saving.set(false))
      );
  }

  private pickDefaultWorkspace(workspaces: WorkspacePreferences[]): WorkspacePreferences | undefined {
    return workspaces.find((workspace) => workspace.isDefault);
  }

  private currentWorkspaceName(): string {
    return this.currentWorkspace()?.name ?? 'Workspace';
  }

  private currentWorkspace(): WorkspacePreferences | undefined {
    const selectedKey = this.selectedWorkspaceId();

    return (
      this.workspaces().find((workspace) => selectedKey && this.workspaceKey(workspace) === selectedKey) ??
      this.pickDefaultWorkspace(this.workspaces()) ??
      this.workspaces()[0]
    );
  }

  private workspaceKey(workspace: WorkspacePreferences): string | null {
    return workspace.id ?? workspace.name ?? null;
  }

  private applyWorkspacePreference(preference: WorkspacePreferences): void {
    if (this.isDesktopApp) {
      this.closeAllPopouts();
    }

    this.languageId = preference.languageId || this.languageId;
    this.theme = preference.theme || this.theme;

    const savedWorkspace = this.manager.deserializePreference(preference);

    if (savedWorkspace) {
      const savedTheme = savedWorkspace.globalState.theme ?? preference.theme;
      if (savedTheme === 'light' || savedTheme === 'LIGHT') {
        this.shellLayout.setTheme('light');
      } else if (savedTheme === 'dark' || savedTheme === 'DARK') {
        this.shellLayout.setTheme('dark');
      }

      this.applyLanguage(savedWorkspace.globalState.language ?? preference.languageId);
      this.marketStatuses.set(restoreWorkspaceMarketStatuses(savedWorkspace.globalState));
      this.crossWindow.publish('LANGUAGE_CHANGED', savedWorkspace.globalState.language ?? preference.languageId);
      this.manager.restoreMainLayout(savedWorkspace, (layout) => {
        if (isLayoutConfig(layout)) {
          this.loadSavedLayout(layout);
        }
      });
      if (this.isDesktopApp && savedWorkspace.popouts.length > 0) {
        queueMicrotask(() => this.restoreTradingWorkspace());
      }
    }
  }

  private createSavedPopout(popout: SavedWorkspacePopout): BrowserPopout {
    if (!this.layout || !isLayoutConfig(popout.layout)) {
      throw new Error('Invalid saved popout layout.');
    }

    const resolved = LayoutConfig.isResolved(popout.layout)
      ? (popout.layout as ResolvedLayoutConfig)
      : resolveLayoutConfig(popout.layout);
    const root = resolved.root;

    if (!root) {
      throw new Error('Saved popout has no root item.');
    }

    const previousSettings = this.layout.layoutConfig.settings;
    this.layout.layoutConfig = {
      ...this.layout.layoutConfig,
      settings: {
        ...previousSettings,
        blockedPopoutsThrowError: true
      }
    };

    try {
      return this.layout.createPopout(root, {
        left: popout.geometry.left ?? null,
        top: popout.geometry.top ?? null,
        width: popout.geometry.width,
        height: popout.geometry.height
      }, null, null);
    } finally {
      this.layout.layoutConfig = {
        ...this.layout.layoutConfig,
        settings: previousSettings
      };
    }
  }

  private applyLanguage(language: string | undefined): void {
    if (!language || typeof document === 'undefined') {
      return;
    }

    applyWorkspaceLanguage(
      language,
      document,
      typeof window === 'undefined' ? undefined : window.localStorage
    );
  }

  private confirmDeleteWorkspace(name: string): boolean {
    return typeof window === 'undefined' || window.confirm(`Delete workspace "${name}"?`);
  }

  private rebuildOpenPanelsFromLayout(): void {
    const saved = this.layout?.saveLayout();
    const panels = saved?.root ? collectPanels(saved.root) : [];

    if (panels.length === 0) {
      return;
    }

    this.openPanels.clear();

    for (const panel of panels) {
      const normalizedRoute = this.normalizeRoute(panel.state.route);
      this.openPanels.set(normalizedRoute, {
        ...panel,
        state: {
          ...panel.state,
          route: normalizedRoute
        }
      });
    }
  }

  private createPanelConfig(panel: WorkspacePanelDescriptor): ComponentItemConfig {
    const title = resolveWorkspacePanelTitle(panel.state.route, panel.state.title);

    return {
      type: 'component',
      componentType: panel.type,
      title,
      isClosable: panel.state.route !== '/app',
      componentState: { ...panel.state, title }
    };
  }

  private resolvePanelType(itemConfig: ResolvedComponentItemConfig): WorkspacePanelType {
    const componentType = itemConfig.componentType;

    if (typeof componentType === 'string' && isWorkspacePanelType(componentType)) {
      return componentType;
    }

    return 'placeholder';
  }

  private resolveState(itemConfig: ResolvedComponentItemConfig): WorkspacePanelState {
    const rawState = itemConfig.componentState;

    if (rawState && typeof rawState === 'object' && !Array.isArray(rawState)) {
      const stateRecord = rawState as Record<string, unknown>;

      const route = typeof stateRecord['route'] === 'string' ? stateRecord['route'] : '/app';
      const fallbackTitle = typeof stateRecord['title'] === 'string' ? stateRecord['title'] : itemConfig.title ?? 'Workspace';

      return {
        title: resolveWorkspacePanelTitle(route, fallbackTitle),
        route,
        section: typeof stateRecord['section'] === 'string' ? stateRecord['section'] : undefined,
        screen: typeof stateRecord['screen'] === 'string' ? stateRecord['screen'] : undefined,
        context:
          stateRecord['context'] && typeof stateRecord['context'] === 'object' && !Array.isArray(stateRecord['context'])
            ? (stateRecord['context'] as Record<string, unknown>)
            : undefined
      };
    }

    return {
      title: itemConfig.title ?? 'Workspace',
      route: '/app'
    };
  }

  private routeToPanel(route: string): WorkspacePanelDescriptor {
    const normalizedRoute = this.normalizeRoute(route);
    const routeWithoutRoot = normalizedRoute.replace(/^\/app\/?/, '');

    if (normalizedRoute === MARKET_STATUS_ROUTE) {
      return createWorkspacePanel('market-status', 'Market Status', normalizedRoute);
    }

    if (!routeWithoutRoot) {
      return {
        type: 'dashboard',
        state: {
          title: 'Dashboard',
          route: '/app'
        }
      };
    }

    if (routeWithoutRoot === 'pricing/full-market') {
      return {
        type: 'full-market',
        state: {
          title: 'Full Market',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-summary') {
      return {
        type: 'market-summary',
        state: {
          title: 'Market Summary',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-indices') {
      return {
        type: 'market-indices',
        state: {
          title: 'Market Indices',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/time-and-sales') {
      return {
        type: 'time-sales',
        state: {
          title: 'Time & Sales',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/trading-ticker') {
      return {
        type: 'trading-ticker',
        state: {
          title: 'Trading Ticker',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/pricing-ticker' || routeWithoutRoot === 'pricing/tickers') {
      return {
        type: 'pricing-ticker',
        state: {
          title: 'Pricing Ticker',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/announcements-ticker') {
      return {
        type: 'announcements-ticker',
        state: {
          title: 'Announcements Ticker',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'trading/execution-ticker') {
      return {
        type: 'execution-ticker',
        state: {
          title: 'Execution Ticker',
          route: normalizedRoute,
          section: 'trading',
          screen: 'execution-ticker'
        }
      };
    }

    if (routeWithoutRoot === 'trading/order-entry' || routeWithoutRoot.startsWith('trading/order-entry/')) {
      return {
        type: 'order-entry',
        state: {
          title: routeWithoutRoot.includes('/modify/') ? 'Modify Order' : 'Order Entry',
          route: normalizedRoute,
          section: 'trading',
          screen: 'order-entry'
        }
      };
    }

    if (routeWithoutRoot === 'trading/order-monitor') {
      return {
        type: 'order-monitoring',
        state: {
          title: 'Order Monitor',
          route: normalizedRoute,
          section: 'trading',
          screen: 'order-monitoring'
        }
      };
    }

    if (routeWithoutRoot === 'trading/order-statistics') {
      return {
        type: 'order-statistics',
        state: {
          title: 'Order Statistics',
          route: normalizedRoute,
          section: 'trading',
          screen: 'order-statistics'
        }
      };
    }

    if (routeWithoutRoot === 'trading/negotiated-deals') {
      return createWorkspacePanel('negotiated-deals', 'Negotiated deals', normalizedRoute);
    }

    if (routeWithoutRoot === 'trading/institutional-trading') {
      return createWorkspacePanel('institutional-trading', 'Institutional trading', normalizedRoute);
    }

    if (routeWithoutRoot === 'trading/order-splitting') {
      return createWorkspacePanel('order-splitting', 'Order splitting', normalizedRoute);
    }

    if (routeWithoutRoot === 'trading/portfolio-position' || routeWithoutRoot.startsWith('trading/portfolio-position/')) {
      const clientId = routeWithoutRoot.split('/')[2];

      return {
        type: 'portfolio-positioning',
        state: {
          title: clientId ? `Portfolio Positioning - ${clientId.toUpperCase()}` : 'Portfolio Positioning',
          route: normalizedRoute,
          section: 'trading',
          screen: 'portfolio-positioning',
          context: clientId ? { clientId: decodeURIComponent(clientId) } : undefined
        }
      };
    }

    if (routeWithoutRoot === 'management/client-search') {
      return {
        type: 'client-search',
        state: {
          title: 'Client Search',
          route: normalizedRoute,
          section: 'management',
          screen: 'client-search'
        }
      };
    }

    if (routeWithoutRoot === 'management/client-information' || routeWithoutRoot.startsWith('management/client-information/')) {
      const clientId = routeWithoutRoot.split('/')[2];

      return {
        type: 'client-information',
        state: {
          title: clientId ? `Client Information - ${clientId.toUpperCase()}` : 'Client Information',
          route: normalizedRoute,
          section: 'management',
          screen: 'client-information',
          context: clientId ? { clientId: decodeURIComponent(clientId) } : undefined
        }
      };
    }

    if (routeWithoutRoot === 'pricing/top-symbols') {
      return {
        type: 'top-symbols',
        state: {
          title: 'Top Symbols',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/historical-top-symbols') {
      return {
        type: 'historical-top-symbols',
        state: {
          title: 'Historical Top Symbols',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/news-announcements') {
      return {
        type: 'news-announcements',
        state: {
          title: 'News & Corporate Actions',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-map') {
      return {
        type: 'market-map',
        state: {
          title: 'Market Map',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-performance-indices') {
      return {
        type: 'market-performance-indices',
        state: {
          title: 'Market Performance Indices',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-performance-security') {
      return {
        type: 'market-performance-security',
        state: {
          title: 'Market Performance Security',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-depth-by-price') {
      return {
        type: 'market-depth-by-price',
        state: {
          title: 'Depth by Price',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/market-depth-by-order') {
      return {
        type: 'market-depth-by-order',
        state: {
          title: 'Depth by Order',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot === 'pricing/price-spectrum') {
      return {
        type: 'price-spectrum',
        state: {
          title: 'Spectrum',
          route: normalizedRoute
        }
      };
    }

    if (routeWithoutRoot.startsWith('pricing/price-quote')) {
      const segments = routeWithoutRoot.split('/');
      const market = segments[2]?.toUpperCase() ?? 'ADX';
      const symbolId = segments[3]?.toUpperCase();
      const referenceRow = symbolId
        ? buildReferenceFullMarketRows(market).find((row) => row.symbolId === symbolId)
        : undefined;

      return {
        type: 'price-quote',
        state: {
          title: symbolId ? `Product Details - ${symbolId}` : 'Product Details',
          route: normalizedRoute,
          section: 'pricing',
          screen: 'price-quote',
          context:
            referenceRow !== undefined
              ? { quote: referenceRow }
              : symbolId
                ? { quote: { symbolId, market } }
                : undefined
        }
      };
    }

    if (routeWithoutRoot === 'pricing/watch-lists' || routeWithoutRoot === 'pricing/saved-watch-lists') {
      return {
        type: 'watchlists',
        state: {
          title: 'Watchlist',
          route: normalizedRoute,
          section: 'pricing',
          screen: 'watchlists'
        }
      };
    }

    if (routeWithoutRoot === 'pricing/create-watch-list') {
      return {
        type: 'watchlists',
        state: {
          title: 'Watchlist',
          route: normalizedRoute,
          section: 'pricing',
          screen: 'create-watch-list',
          context: { action: 'create' }
        }
      };
    }

    if (routeWithoutRoot.startsWith('pricing/watch-lists/')) {
      const watchListId = routeWithoutRoot.split('/')[2] ?? '';

      return {
        type: 'watchlists',
        state: {
          title: 'Watchlist',
          route: '/app/pricing/watch-lists',
          section: 'pricing',
          screen: 'watchlists',
          context: { watchListId }
        }
      };
    }

    if (routeWithoutRoot === 'pricing/charts') {
      return {
        type: 'charts',
        state: {
          title: 'Charts',
          route: normalizedRoute
        }
      };
    }

    const segments = routeWithoutRoot.split('/');
    const section = segments[0] ?? 'module';
    const screen = segments[1] ?? section;

    return {
      type: 'placeholder',
      state: {
        title: this.humanize(screen),
        route: normalizedRoute,
        section,
        screen
      }
    };
  }

  private normalizeRoute(route: string): string {
    const [path] = route.split('?');
    return path.replace(/\/+$/, '') || '/app';
  }

  private humanize(value: string): string {
    return value
      .split('-')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  private syncSize(): void {
    if (!this.layout || !this.hostElement) {
      return;
    }

    const width = this.hostElement.clientWidth;
    const height = this.hostElement.clientHeight;

    if (width > 0 && height > 0) {
      this.applyMinimumItemSizeLimits(width, height);
      const minSize = this.getMinimumItemSize(width);
      const saved = this.layout.saveLayout();
      const rowCount = Math.max(1, getWorkspaceGridSize(saved.root).rows);
      const canvasSize = calculateWorkspaceCanvasSize(width, height, rowCount);

      this.layout.setSize(Math.max(canvasSize.width, minSize.width * WORKSPACE_GRID_COLUMNS), canvasSize.height);
    }
  }

  private getPopoutWindowBounds() {
    const browserWindow = this.hostElement?.ownerDocument.defaultView;

    if (!browserWindow) {
      return calculateWorkspacePopoutBounds({ availableWidth: 1440, availableHeight: 900 });
    }

    const screen = browserWindow.screen as Screen & { availLeft?: number; availTop?: number };

    return calculateWorkspacePopoutBounds({
      availableWidth: screen.availWidth || browserWindow.outerWidth,
      availableHeight: screen.availHeight || browserWindow.outerHeight,
      availableLeft: screen.availLeft,
      availableTop: screen.availTop
    });
  }

  private applyMinimumItemSizeLimits(width = this.hostElement?.clientWidth ?? 0, height = this.hostElement?.clientHeight ?? 0): void {
    if (!this.layout || width <= 0 || height <= 0) {
      return;
    }

    const minSize = this.getMinimumItemSize(width);

    this.layout.layoutConfig = {
      ...this.layout.layoutConfig,
      dimensions: {
        ...this.layout.layoutConfig.dimensions,
        defaultMinItemWidth: minSize.width,
        defaultMinItemHeight: minSize.height
      }
    };
  }

  private getMinimumItemSize(width = this.hostElement?.clientWidth ?? 0): { width: number; height: number } {
    return calculateWorkspaceMinimumItemSize(width);
  }

  private sanitizeLayoutConfig(config: LayoutConfig): LayoutConfig {
    const next = structuredClone(config) as LayoutConfig;

    stripItemMinSize(next.root);
    next.openPopouts = [];

    // Saved workspaces carry the header/settings of whatever build saved them
    // (older ones have the popout button switched off). Always apply the
    // current workspace chrome so every workspace behaves the same.
    const current = this.createLayoutConfig(next.root ?? { type: 'column', content: [] });
    next.settings = current.settings;
    next.dimensions = current.dimensions;
    next.header = current.header;

    return next;
  }

  private enforceScrollableGrid(): void {
    if (!this.layout) {
      return;
    }

    const config = LayoutConfig.fromResolved(this.layout.saveLayout());
    const items = collectComponentConfigs(config.root);

    if (items.length <= WORKSPACE_GRID_COLUMNS * VISIBLE_WORKSPACE_ROWS || isScrollableWorkspaceGrid(config.root)) {
      // A splitter drag emits stateChanged continuously. Calling setSize() from
      // that event competes with Golden Layout's drag calculation and can make
      // a vertical splitter jump in the opposite direction or become pinned.
      // Host size changes are already handled by the ResizeObserver.
      return;
    }

    config.root = buildWorkspaceGridRoot(items);

    this.beginProgrammaticLayoutChange();
    this.suppressNextSave = true;
    try {
      this.layout.loadLayout(config);
    } finally {
      this.loadingRemoteLayout = false;
    }
    this.rebuildOpenPanelsFromLayout();
    this.syncSize();
  }

  private setPopoutBodyClass(enabled: boolean): void {
    if (typeof document === 'undefined') {
      return;
    }

    document.body.classList.toggle('gl-popout-window', enabled);
  }
}

function isWorkspacePanelType(value: string): value is WorkspacePanelType {
  return WORKSPACE_PANEL_TYPES.includes(value as WorkspacePanelType);
}

function resolveLayoutConfig(config: LayoutConfig): ResolvedLayoutConfig {
  const resolvableLayoutConfig = LayoutConfig as typeof LayoutConfig & {
    resolve(layoutConfig: LayoutConfig): ResolvedLayoutConfig;
  };

  return resolvableLayoutConfig.resolve(config);
}

function isLayoutConfig(value: unknown): value is LayoutConfig {
  return !!value && typeof value === 'object' && 'root' in value;
}

function createWorkspacePanel(type: WorkspacePanelType, title: string, route: string): WorkspacePanelDescriptor {
  return {
    type,
    state: {
      title,
      route
    }
  };
}

function collectPanels(item: unknown): WorkspacePanelDescriptor[] {
  const itemRecord = item as unknown as Record<string, unknown>;

  if (itemRecord['type'] === 'component') {
    const componentType = itemRecord['componentType'];

    if (typeof componentType === 'string' && isWorkspacePanelType(componentType)) {
      return [
        {
          type: componentType,
          state: resolvePanelState(itemRecord)
        }
      ];
    }
  }

  const content = itemRecord['content'];

  if (!Array.isArray(content)) {
    return [];
  }

  return content.flatMap((child) => collectPanels(child));
}

function stripItemMinSize(item: unknown): void {
  if (!item || typeof item !== 'object') {
    return;
  }

  const itemRecord = item as Record<string, unknown>;
  delete itemRecord['minSize'];
  delete itemRecord['minWidth'];
  delete itemRecord['minHeight'];

  const content = itemRecord['content'];

  if (Array.isArray(content)) {
    for (const child of content) {
      stripItemMinSize(child);
    }
  }
}

function collectComponentConfigs(item: unknown): ComponentItemConfig[] {
  if (!item || typeof item !== 'object') {
    return [];
  }

  const itemRecord = item as Record<string, unknown>;

  if (itemRecord['type'] === 'component') {
    const component = structuredClone(itemRecord);
    delete component['size'];
    delete component['minSize'];
    delete component['minWidth'];
    delete component['minHeight'];
    return [component as unknown as ComponentItemConfig];
  }

  const content = itemRecord['content'];

  return Array.isArray(content) ? content.flatMap((child) => collectComponentConfigs(child)) : [];
}

function buildWorkspaceGridRoot(items: ComponentItemConfig[]): NonNullable<LayoutConfig['root']> {
  const rowCount = Math.ceil(items.length / WORKSPACE_GRID_COLUMNS);
  const rows = Array.from({ length: rowCount }, (_, rowIndex) => {
    const rowItems = items.slice(rowIndex * WORKSPACE_GRID_COLUMNS, (rowIndex + 1) * WORKSPACE_GRID_COLUMNS);
    const content: NonNullable<LayoutConfig['root']>[] = rowItems.map((item) => ({
      ...item,
      size: `${100 / WORKSPACE_GRID_COLUMNS}%`
    }));

    if (content.length < WORKSPACE_GRID_COLUMNS) {
      content.push({
        type: 'row',
        size: `${100 / WORKSPACE_GRID_COLUMNS}%`,
        content: [],
        isClosable: false
      });
    }

    return {
      type: 'row' as const,
      size: `${100 / rowCount}%`,
      content
    };
  });

  return {
    type: 'column',
    content: rows
  };
}

function isScrollableWorkspaceGrid(root: unknown): boolean {
  if (!root || typeof root !== 'object') {
    return false;
  }

  const rootRecord = root as Record<string, unknown>;
  const rows = rootRecord['content'];

  return rootRecord['type'] === 'column' && Array.isArray(rows) && rows.every((row) => {
    if (!row || typeof row !== 'object') {
      return false;
    }

    const rowRecord = row as Record<string, unknown>;
    const content = rowRecord['content'];

    if (rowRecord['type'] !== 'row' || !Array.isArray(content) || content.length !== WORKSPACE_GRID_COLUMNS) {
      return false;
    }

    const componentCounts = content.map((item) => collectComponentConfigs(item).length);
    return componentCounts.some((count) => count === 1) && componentCounts.every((count) => count <= 1);
  });
}

function getWorkspaceGridSize(item: unknown): { columns: number; rows: number } {
  if (!item || typeof item !== 'object') {
    return { columns: 0, rows: 0 };
  }

  const itemRecord = item as Record<string, unknown>;
  const type = itemRecord['type'];

  if (type === 'component' || type === 'stack') {
    return { columns: 1, rows: 1 };
  }

  const content = itemRecord['content'];

  if (!Array.isArray(content) || content.length === 0) {
    return { columns: 0, rows: 0 };
  }

  const childSizes = content.map((child) => getWorkspaceGridSize(child));

  return type === 'row'
    ? {
        columns: childSizes.reduce((total, size) => total + size.columns, 0),
        rows: Math.max(...childSizes.map((size) => size.rows))
      }
    : {
        columns: Math.max(...childSizes.map((size) => size.columns)),
        rows: childSizes.reduce((total, size) => total + size.rows, 0)
      };
}

function resolvePanelState(itemRecord: Record<string, unknown>): WorkspacePanelState {
  const rawState = itemRecord['componentState'];
  const stateRecord = rawState && typeof rawState === 'object' && !Array.isArray(rawState)
    ? (rawState as Record<string, unknown>)
    : {};

  return {
    title: typeof stateRecord['title'] === 'string'
      ? stateRecord['title']
      : typeof itemRecord['title'] === 'string'
        ? itemRecord['title']
        : 'Workspace',
    route: typeof stateRecord['route'] === 'string' ? stateRecord['route'] : '/app',
    section: typeof stateRecord['section'] === 'string' ? stateRecord['section'] : undefined,
    screen: typeof stateRecord['screen'] === 'string' ? stateRecord['screen'] : undefined,
    context:
      stateRecord['context'] && typeof stateRecord['context'] === 'object' && !Array.isArray(stateRecord['context'])
        ? (stateRecord['context'] as Record<string, unknown>)
        : undefined
  };
}
