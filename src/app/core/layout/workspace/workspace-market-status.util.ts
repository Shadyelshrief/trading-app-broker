import type { WorkspaceGlobalState, WorkspaceMarketStatus } from './workspace.models';

export const MARKET_STATUS_ROUTE = '/app/pricing/market-status';

export function restoreWorkspaceMarketStatuses(state: WorkspaceGlobalState): WorkspaceMarketStatus[] {
  if (!Array.isArray(state.marketStatuses)) {
    return typeof state.market === 'string' && state.market
      ? [{ id: 'legacy-market-status', market: state.market, index: state.index ?? '' }]
      : [];
  }

  const ids = new Set<string>();
  return state.marketStatuses.filter((row) => {
    if (!row || typeof row.id !== 'string' || !row.id || ids.has(row.id) ||
        typeof row.market !== 'string' || !row.market || typeof row.index !== 'string') {
      return false;
    }
    ids.add(row.id);
    return true;
  }).map(({ id, market, index }) => ({ id, market, index }));
}
