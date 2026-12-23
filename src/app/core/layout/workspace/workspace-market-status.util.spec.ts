import { restoreWorkspaceMarketStatuses } from './workspace-market-status.util';
import { WorkspaceSerializerService } from './workspace-serializer.service';

describe('workspace market status persistence', () => {
  it('saves and restores multiple independent rows', () => {
    const rows = [
      { id: 'status-1', market: 'adx', index: 'fadx15' },
      { id: 'status-2', market: 'dfm', index: 'dfmgi' }
    ];
    const serializer = new WorkspaceSerializerService();
    const saved = serializer.serializeWorkspace({ name: 'Desk', mainLayout: {}, globalState: { marketStatuses: rows } });
    const restored = serializer.deserializeWorkspace(JSON.parse(JSON.stringify(saved)));

    expect(restoreWorkspaceMarketStatuses(restored!.globalState)).toEqual(rows);
  });

  it('migrates the old header selection but preserves an intentionally empty status area', () => {
    expect(restoreWorkspaceMarketStatuses({ market: 'dfm', index: 'dfmgi' })).toEqual([
      { id: 'legacy-market-status', market: 'dfm', index: 'dfmgi' }
    ]);
    expect(restoreWorkspaceMarketStatuses({ market: 'dfm', marketStatuses: [] })).toEqual([]);
    expect(restoreWorkspaceMarketStatuses({})).toEqual([]);
  });

  it('ignores malformed rows and duplicate identifiers', () => {
    expect(restoreWorkspaceMarketStatuses({ marketStatuses: [
      null,
      { id: 'one', market: 'adx', index: 'fadx15' },
      { id: 'one', market: 'dfm', index: 'dfmgi' },
      { id: '', market: 'dfm' }
    ] } as never)).toEqual([{ id: 'one', market: 'adx', index: 'fadx15' }]);
  });
});
