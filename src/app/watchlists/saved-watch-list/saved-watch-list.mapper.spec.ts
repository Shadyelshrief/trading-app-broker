import { resolveSymbolsForWatchList } from './saved-watch-list.mapper';
import type { SymbolOption, WatchListConfig } from './saved-watch-list.models';

describe('resolveSymbolsForWatchList', () => {
  const config: WatchListConfig = {
    id: 'all-symbols',
    name: 'All Symbols',
    sourceType: 'ALL_SYMBOLS',
    createdAt: 1,
    updatedAt: 1
  };

  it('uses the complete symbol universe loaded from the markets API', () => {
    const universe: SymbolOption[] = [
      { assetId: 'asset-1', symbolId: 'AAA', symbolName: 'Asset A', market: 'ADX', marketShortName: 'ADX', currency: 'AED' },
      { assetId: 'asset-2', symbolId: 'BBB', symbolName: 'Asset B', market: 'DFM', marketShortName: 'DFM', currency: 'AED' },
      { assetId: 'asset-3', symbolId: 'CCC', symbolName: 'Asset C', market: 'TADAWUL', marketShortName: 'TADAWUL', currency: 'SAR' }
    ];

    expect(resolveSymbolsForWatchList(config, universe)).toEqual(universe);
  });
});
