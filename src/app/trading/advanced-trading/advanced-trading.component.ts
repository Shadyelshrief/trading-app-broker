import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, ViewChild, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { forkJoin, of, switchMap, take } from 'rxjs';

import { MarketLookupOption, ProductLookupOption, ReferenceDataLookupsService } from '../../shared/lookups/reference-data-lookups.service';

type AdvancedTradingScreen = 'deals' | 'institutional' | 'splitting';

@Component({
  selector: 'app-advanced-trading',
  standalone: true,
  template: '<iframe #screenFrame class="screen-frame" [src]="frameUrl()" [title]="state()?.title || \'Trading\'" (load)="sendLookups()"></iframe>',
  styles: [':host { display: block; width: 100%; height: 100%; min-height: 0; } .screen-frame { display: block; width: 100%; height: 100%; min-height: 0; border: 0; background: #f5f7fb; }'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AdvancedTradingComponent implements AfterViewInit, OnDestroy {
  readonly state = input<{ title: string; route: string; screen?: string }>();
  @ViewChild('screenFrame') private frame?: ElementRef<HTMLIFrameElement>;

  private readonly lookups = inject(ReferenceDataLookupsService);
  private readonly sanitizer = inject(DomSanitizer);
  private markets: MarketLookupOption[] = [];
  private assetsByMarket: Record<string, ProductLookupOption[]> = {};
  private loaded = false;
  private lookupSubscription?: { unsubscribe(): void };

  readonly frameUrl = computed<SafeResourceUrl>(() => {
    const route = this.state()?.route ?? '';
    const screen: AdvancedTradingScreen = route.endsWith('/institutional-trading')
      ? 'institutional'
      : route.endsWith('/order-splitting') ? 'splitting' : 'deals';
    return this.sanitizer.bypassSecurityTrustResourceUrl(`/assets/advanced-trading/index.html?embedded=1#${screen}`);
  });

  ngAfterViewInit(): void {
    this.lookupSubscription = this.lookups.getMarkets().pipe(
      take(1),
      switchMap(markets => {
        this.markets = markets;
        return markets.length
          ? forkJoin(markets.map(market => this.lookups.getAssetsByMarket(market.code).pipe(take(1))))
          : of([] as ProductLookupOption[][]);
      })
    ).subscribe(groups => {
      this.assetsByMarket = Object.fromEntries(this.markets.map((market, index) => [market.code, groups[index] ?? []]));
      this.loaded = true;
      this.sendLookups();
    });
  }

  ngOnDestroy(): void {
    this.lookupSubscription?.unsubscribe();
  }

  sendLookups(): void {
    if (!this.loaded) return;
    this.frame?.nativeElement.contentWindow?.postMessage({
      type: 'advanced-trading-lookups',
      markets: this.markets.map(market => ({ code: market.code, label: market.name ?? market.label })),
      assetsByMarket: Object.fromEntries(
        Object.entries(this.assetsByMarket).map(([code, assets]) => [code, assets.map(asset => ({ symbol: asset.symbol, name: asset.name ?? asset.label }))])
      )
    }, window.location.origin);
  }
}
