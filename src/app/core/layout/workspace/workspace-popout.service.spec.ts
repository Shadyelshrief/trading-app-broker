import { TestBed } from '@angular/core/testing';

import { SavedWorkspacePopout } from './workspace.models';
import { WorkspacePopoutHandle, WorkspacePopoutService } from './workspace-popout.service';

describe('WorkspacePopoutService', () => {
  let service: WorkspacePopoutService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(WorkspacePopoutService);
  });

  afterEach(() => service.closeAll());

  it('opens and tracks a popout successfully', () => {
    const handle = createHandle();

    expect(service.open(savedPopout(), () => handle)).toBe('opened');
    expect(service.activeCount()).toBe(1);
    expect(handle.getWindow().focus).toHaveBeenCalled();
  });

  it('detects a blocked popup', () => {
    expect(service.open(savedPopout(), () => {
      throw new Error('Popout blocked');
    })).toBe('blocked');
    expect(service.activeCount()).toBe(0);
  });

  it('restores window geometry when browser APIs permit it', () => {
    const handle = createHandle();
    const child = handle.getWindow();

    service.open(savedPopout(), () => handle);

    expect(child.moveTo).toHaveBeenCalledWith(120, 80);
    expect(child.resizeTo).toHaveBeenCalledWith(900, 640);
  });

  it('captures each moved popout at its current position and size', () => {
    const first = createHandle();
    const second = createHandle();
    service.register(first, 'FIRST');
    service.register(second, 'SECOND');
    Object.assign(first.getWindow(), { screenX: 240, screenY: 180, outerWidth: 1050, outerHeight: 730 });
    Object.assign(second.getWindow(), { screenX: 1920, screenY: 90, outerWidth: 840, outerHeight: 620 });

    expect(service.capture().map(({ id, geometry }) => ({ id, geometry }))).toEqual([
      { id: 'FIRST', geometry: { left: 240, top: 180, width: 1050, height: 730 } },
      { id: 'SECOND', geometry: { left: 1920, top: 90, width: 840, height: 620 } }
    ]);
  });

  it('preserves a saved second-monitor position in the desktop app', () => {
    const desktopWindow = window as Window & { isDesktopApp?: boolean };
    const previous = desktopWindow.isDesktopApp;
    desktopWindow.isDesktopApp = true;
    try {
      const handle = createHandle();
      service.open({ ...savedPopout(), geometry: { left: 1920, top: 90, width: 840, height: 620 } }, () => handle);
      expect(handle.getWindow().moveTo).toHaveBeenCalledWith(1920, 90);
      expect(handle.getWindow().resizeTo).toHaveBeenCalledWith(840, 620);
    } finally {
      desktopWindow.isDesktopApp = previous;
    }
  });

  it('reapplies saved bounds through Electron after the child window loads', () => {
    const desktopWindow = window as Window & { isDesktopApp?: boolean };
    const previous = desktopWindow.isDesktopApp;
    desktopWindow.isDesktopApp = true;
    try {
      const handle = createHandle();
      const child = handle.getWindow();
      let onLoad: EventListenerOrEventListenerObject | undefined;
      const setBounds = jasmine.createSpy('setBounds').and.resolveTo();
      Object.assign(child, {
        addEventListener: (_event: string, listener: EventListenerOrEventListenerObject) => { onLoad = listener; }
      });
      const popout = { ...savedPopout(), geometry: { left: -47, top: 0, width: 960, height: 516 } };

      service.open(popout, () => handle);
      expect(child.moveTo).toHaveBeenCalledWith(-47, 0);
      Object.assign(child, { desktopWindow: { setBounds } });
      expect(typeof onLoad).toBe('function');
      (onLoad as EventListener)(new Event('load'));
      expect(setBounds).toHaveBeenCalledWith(popout.geometry);
    } finally {
      desktopWindow.isDesktopApp = previous;
    }
  });

  it('focuses an existing saved popout instead of creating a duplicate', () => {
    const handle = createHandle();
    const opener = jasmine.createSpy('opener').and.returnValue(handle);

    expect(service.open(savedPopout(), opener)).toBe('opened');
    expect(service.open(savedPopout(), opener)).toBe('focused');
    expect(opener).toHaveBeenCalledTimes(1);
  });
});

function savedPopout(): SavedWorkspacePopout {
  return {
    id: 'POP-CHART-1',
    componentType: 'charts',
    componentState: { symbolId: 'IHC' },
    geometry: { left: 120, top: 80, width: 900, height: 640 },
    layout: { root: { type: 'component', componentType: 'charts' } }
  };
}

function createHandle(): WorkspacePopoutHandle {
  const child = {
    closed: false,
    outerWidth: 900,
    outerHeight: 640,
    screenX: 120,
    screenY: 80,
    focus: jasmine.createSpy('focus'),
    moveTo: jasmine.createSpy('moveTo'),
    resizeTo: jasmine.createSpy('resizeTo'),
    location: { assign: jasmine.createSpy('assign') }
  } as unknown as Window;

  return {
    getWindow: () => child,
    toConfig: () => ({ root: { type: 'component', componentType: 'charts' } }),
    close: jasmine.createSpy('close')
  };
}
