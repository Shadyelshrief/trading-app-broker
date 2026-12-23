import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { EMPTY, of } from 'rxjs';

import { ReferenceDataLookupsService } from '../../../shared/lookups/reference-data-lookups.service';
import { ShellLayoutService } from '../shell-layout.service';
import { CrossWindowWorkspaceService } from './cross-window-workspace.service';
import { WorkspaceLayoutService } from './workspace-layout.service';
import { WorkspaceManagerService } from './workspace-manager.service';
import { WorkspacePopoutService } from './workspace-popout.service';
import { WORKSPACE_STORAGE_ADAPTER } from './workspace-storage.adapter';

describe('desktop workspace restore', () => {
  const desktopWindow = window as Window & { isDesktopApp?: boolean };
  let previousDesktopFlag: boolean | undefined;

  beforeEach(() => {
    previousDesktopFlag = desktopWindow.isDesktopApp;
    desktopWindow.isDesktopApp = true;
    TestBed.configureTestingModule({
      providers: [
        { provide: WORKSPACE_STORAGE_ADAPTER, useValue: { load: () => of([]), save: () => of([]) } },
        { provide: CrossWindowWorkspaceService, useValue: { observe: () => EMPTY, publish: () => undefined } },
        { provide: ShellLayoutService, useValue: { setTheme: () => undefined } },
        { provide: ReferenceDataLookupsService, useValue: {} },
        { provide: MatDialog, useValue: {} }
      ]
    });
  });

  afterEach(() => {
    desktopWindow.isDesktopApp = previousDesktopFlag;
    TestBed.inject(WorkspacePopoutService).closeAll();
  });

  it('reopens saved external windows when a workspace loads', async () => {
    const service = TestBed.inject(WorkspaceLayoutService);
    const manager = TestBed.inject(WorkspaceManagerService);
    const opened = jasmine.createSpy('createPopout').and.callFake(() => {
      const child = {
        closed: false,
        focus: () => undefined,
        moveTo: () => undefined,
        resizeTo: () => undefined
      } as unknown as Window;
      return {
        getWindow: () => child,
        toConfig: () => ({}),
        close: () => { (child as unknown as { closed: boolean }).closed = true; }
      };
    });
    Object.assign(service, {
      layout: {
        layoutConfig: { settings: {} },
        closeAllOpenPopouts: () => undefined,
        createPopout: opened
      }
    });

    const preference = {
      id: 'desk',
      name: 'Desk',
      layoutJson: {
        version: 2,
        id: 'desk',
        name: 'Desk',
        mainLayout: {},
        globalState: {},
        popouts: [{
          id: 'POP-1',
          geometry: { left: 40, top: 50, width: 800, height: 600 },
          layout: { root: { type: 'component', componentType: 'charts', componentState: {} } }
        }]
      }
    };
    spyOn(TestBed.inject(WORKSPACE_STORAGE_ADAPTER), 'load').and.returnValue(of([preference]));

    service.restoreWorkspace();

    await Promise.resolve();
    expect(opened).toHaveBeenCalledTimes(1);
    expect(manager.pendingPopoutCount()).toBe(0);
    expect(manager.restoreState()).toBe('RESTORED');
  });
});
