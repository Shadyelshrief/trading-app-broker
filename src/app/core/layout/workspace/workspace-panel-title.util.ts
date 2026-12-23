import { APP_MENU_GROUPS } from '../../navigation/app-menu.config';
import type { NavMenuItem } from '../../navigation/app-menu.types';

export function resolveWorkspacePanelTitle(route: string, fallback: string): string {
  const normalizedRoute = normalizeRoute(route);

  // Legacy saved-workspace routes include the watchlist id and carry its name as the panel title.
  if (normalizedRoute.startsWith('/app/pricing/watch-lists/') && fallback.trim()) {
    return fallback;
  }

  for (const group of APP_MENU_GROUPS) {
    for (const item of group.items) {
      const title = findMenuTitle(item, normalizedRoute);

      if (title) {
        return title;
      }
    }
  }

  return fallback;
}

function findMenuTitle(item: NavMenuItem, route: string): string | null {
  const itemRoute = item.routerLink?.map(String).join('');

  if (itemRoute && (route === itemRoute || (itemRoute !== '/app' && route.startsWith(`${itemRoute}/`)))) {
    return item.label;
  }

  for (const child of item.children ?? []) {
    const title = findMenuTitle(child, route);

    if (title) {
      return title;
    }
  }

  return null;
}

function normalizeRoute(route: string): string {
  return route.split(/[?#]/, 1)[0].replace(/\/$/, '') || '/app';
}
