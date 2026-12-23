import { resolveWorkspacePanelTitle } from './workspace-panel-title.util';

describe('resolveWorkspacePanelTitle', () => {
  it('uses the navigation label for every workspace panel title', () => {
    expect(resolveWorkspacePanelTitle('/app/pricing/full-market', 'Full Market')).toBe('Market Watch');
    expect(resolveWorkspacePanelTitle('/app/pricing/time-and-sales', 'Trading')).toBe('Time & Sales');
    expect(resolveWorkspacePanelTitle('/app/trading/order-entry', 'Order Entry')).toBe('Order Ticket');
    expect(resolveWorkspacePanelTitle('/app/trading/order-monitor', 'Order Monitor')).toBe('Order Blotter');
    expect(resolveWorkspacePanelTitle('/app/trading/portfolio-position', 'Portfolio Positioning')).toBe('Positions');
    expect(resolveWorkspacePanelTitle('/app/management/client-search', 'Client Search')).toBe('Client Directory');
    expect(resolveWorkspacePanelTitle('/app/management/client-information/client-1', 'Client Information')).toBe('Client Profile');
  });

  it('keeps a contextual title when no navigation route matches', () => {
    expect(resolveWorkspacePanelTitle('/app/pricing/watch-lists/watch-1', 'My DFM List')).toBe('My DFM List');
  });
});
