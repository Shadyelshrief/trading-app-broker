import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, of } from 'rxjs';

import { APP_MENU_GROUPS } from '../../navigation/app-menu.config';
import { ReferenceDataLookupsService } from '../../../shared/lookups/reference-data-lookups.service';
import { ShellLayoutService } from '../shell-layout.service';
import { CrossWindowWorkspaceService } from './cross-window-workspace.service';
import { WorkspaceLayoutService } from './workspace-layout.service';
import { WorkspaceManagerService } from './workspace-manager.service';
import { WorkspacePopoutService } from './workspace-popout.service';
import { MARKET_STATUS_ROUTE } from './workspace-market-status.util';
import { WorkspaceSerializerService } from './workspace-serializer.service';

describe('workspace market status menu', () => {
  let markDirty: jasmine.Spy;
  let loadWorkspace: jasmine.Spy;
  let deserializePreference: jasmine.Spy;

  beforeEach(() => {
    markDirty = jasmine.createSpy('markDirty');
    loadWorkspace = jasmine.createSpy('loadWorkspace').and.returnValue(of([]));
    deserializePreference = jasmine.createSpy('deserializePreference');
    TestBed.configureTestingModule({ providers: [
      { provide: WorkspaceManagerService, useValue: {
        dirty: signal(false), restoreState: signal('IDLE'), pendingPopoutCount: signal(0), blockedPopoutCount: signal(0),
        markDirty, loadWorkspace, deserializePreference, restoreMainLayout: jasmine.createSpy('restoreMainLayout')
      } },
      { provide: WorkspacePopoutService, useValue: {} },
      { provide: CrossWindowWorkspaceService, useValue: { observe: () => EMPTY, publish: jasmine.createSpy('publish') } },
      { provide: ShellLayoutService, useValue: {} },
      { provide: ReferenceDataLookupsService, useValue: {} },
      { provide: MatDialog, useValue: {} }
    ] });
  });

  it('adds independent rows in the workspace instead of opening a popup or a grid panel', () => {
    const workspace = TestBed.inject(WorkspaceLayoutService);
    const menu = APP_MENU_GROUPS.find((group) => group.id === 'pricing')!.items;
    expect(menu.some((item) => item.label === 'Market Status' && item.routerLink?.join('') === MARKET_STATUS_ROUTE)).toBeTrue();
    expect(menu.some((item) => item.label === 'Depth by Order' && item.routerLink?.join('') === '/app/pricing/market-depth-by-order')).toBeTrue();

    workspace.openRouteInNewWindow(MARKET_STATUS_ROUTE);
    workspace.openRouteInNewWindow(MARKET_STATUS_ROUTE);
    const [first, second] = workspace.marketStatuses();
    expect(first.id).not.toBe(second.id);
    workspace.updateMarketStatus(second.id, { market: 'dfm', index: 'dfmgi' });
    expect(workspace.marketStatuses().map((row) => row.market)).toEqual(['adx', 'dfm']);
    workspace.removeMarketStatus(first.id);
    expect(workspace.marketStatuses().map((row) => row.id)).toEqual([second.id]);
    expect(markDirty).toHaveBeenCalledTimes(4);
  });

  it('preserves added, edited and closed rows when navigation remounts the workspace', () => {
    const saved = new WorkspaceSerializerService().serializeWorkspace({
      name: 'Desk', mainLayout: {},
      globalState: { marketStatuses: [{ id: 'saved', market: 'adx', index: 'fadx15' }] }
    });
    loadWorkspace.and.returnValue(of([{ id: 'desk', name: 'Desk', layoutJson: saved }]));
    deserializePreference.and.returnValue(saved);
    const workspace = TestBed.inject(WorkspaceLayoutService);
    const lifecycle = workspace as unknown as { loadWorkspace(): void; loadCurrentLayout(): void; syncSize(): void };
    spyOn(lifecycle, 'loadCurrentLayout');
    spyOn(lifecycle, 'syncSize');

    lifecycle.loadWorkspace();
    workspace.removeMarketStatus('saved');
    workspace.addMarketStatus();
    workspace.addMarketStatus();
    workspace.updateMarketStatus(workspace.marketStatuses()[1].id, { market: 'dfm', index: 'dfmgi' });
    const editedRows = workspace.marketStatuses();

    workspace.destroy();
    lifecycle.loadWorkspace();

    expect(workspace.marketStatuses()).toEqual(editedRows);
    expect(workspace.selectedWorkspaceId()).toBe('desk');
    expect(deserializePreference).toHaveBeenCalledTimes(1);
  });
});
