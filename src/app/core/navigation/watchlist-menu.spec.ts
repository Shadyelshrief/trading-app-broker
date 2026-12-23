import { APP_MENU_GROUPS } from './app-menu.config';

describe('watchlist navigation', () => {
  it('exposes one Watchlist menu item without separate saved and create children', () => {
    const pricingItems = APP_MENU_GROUPS.find((group) => group.id === 'pricing')?.items ?? [];
    const watchlistItems = pricingItems.filter((item) => item.id.includes('watch-list'));

    expect(watchlistItems.length).toBe(1);
    expect(watchlistItems[0].label).toBe('Watchlist');
    expect(watchlistItems[0].children).toBeUndefined();
    expect(watchlistItems[0].routerLink).toEqual(['/app/pricing/watch-lists']);
  });
});
