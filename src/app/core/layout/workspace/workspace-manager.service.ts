import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { WorkspacePreferences, WorkspaceThemePreference } from './workspace-preferences.service';
import { WorkspaceSerializerService } from './workspace-serializer.service';
import { WORKSPACE_STORAGE_ADAPTER } from './workspace-storage.adapter';
import {
  SavedWorkspace,
  WorkspaceGlobalState,
  WorkspacePopoutRuntimeSnapshot,
  WorkspaceRestoreResult,
  WorkspaceRestoreState
} from './workspace.models';
import { WorkspacePopoutOpener, WorkspacePopoutService } from './workspace-popout.service';

export interface SaveManagedWorkspaceInput {
  id?: string;
  name: string;
  theme: WorkspaceThemePreference;
  languageId: string;
  mainLayout: unknown;
  popouts: WorkspacePopoutRuntimeSnapshot[];
  globalState: WorkspaceGlobalState;
}

@Injectable({ providedIn: 'root' })
export class WorkspaceManagerService {
  private readonly serializer = inject(WorkspaceSerializerService);
  private readonly popoutService = inject(WorkspacePopoutService);
  private readonly storage = inject(WORKSPACE_STORAGE_ADAPTER);
  private activeWorkspace: SavedWorkspace | null = null;

  readonly dirty = signal(false);
  readonly restoreState = signal<WorkspaceRestoreState>('IDLE');
  readonly pendingPopoutCount = signal(0);
  readonly blockedPopoutCount = signal(0);
  /** Number of external windows saved with the active workspace. */
  readonly savedPopoutCount = signal(0);

  loadWorkspace(refresh = false): Observable<WorkspacePreferences[]> {
    return this.storage.load(refresh);
  }

  deserializePreference(preference: WorkspacePreferences): SavedWorkspace | null {
    const workspace = this.serializer.deserializeWorkspace(preference.layoutJson, {
      id: preference.id,
      name: preference.name
    });

    this.activeWorkspace = workspace;
    this.savedPopoutCount.set(workspace?.popouts.length ?? 0);
    this.pendingPopoutCount.set(workspace?.popouts.length ?? 0);
    this.blockedPopoutCount.set(0);
    this.restoreState.set('IDLE');
    this.dirty.set(false);
    return workspace;
  }

  saveWorkspace(input: SaveManagedWorkspaceInput): Observable<WorkspacePreferences[]> {
    const serialized = this.serializer.serializeWorkspace({
      id: input.id,
      name: input.name,
      mainLayout: input.mainLayout,
      popouts: input.popouts,
      globalState: input.globalState,
      createdAt: this.activeWorkspace?.createdAt
    });

    return this.storage.save({
      id: input.id,
      name: input.name,
      theme: input.theme,
      languageId: input.languageId,
      layoutJson: serialized
    }).pipe(
      tap(() => {
        this.activeWorkspace = serialized;
        this.savedPopoutCount.set(serialized.popouts.length);
        // The windows being saved are the ones already open: nothing to restore.
        this.pendingPopoutCount.set(serialized.popouts.filter((popout) => !this.popoutService.isOpen(popout.id)).length);
        this.dirty.set(false);
      })
    );
  }

  restoreMainLayout(workspace: SavedWorkspace, loader: (layout: unknown) => void): void {
    loader(workspace.mainLayout);
  }

  /**
   * Opens the saved external windows that are not open yet, in order, until
   * the browser blocks one. Browsers allow a single pop-up per click unless
   * pop-ups are allowed for the site, so windows that did open are kept and the
   * rest stay pending for the next click ("Open next window").
   *
   * `opened` is how many saved windows are open afterwards, `blocked` how many
   * are still waiting.
   */
  restorePopouts(opener: WorkspacePopoutOpener): WorkspaceRestoreResult {
    const popouts = this.activeWorkspace?.popouts ?? [];
    const countOpen = () => popouts.filter((popout) => this.popoutService.isOpen(popout.id)).length;

    if (this.restoreState() === 'RESTORING') {
      return { requested: popouts.length, opened: countOpen(), blocked: this.blockedPopoutCount() };
    }

    this.restoreState.set('RESTORING');

    for (const popout of popouts) {
      if (this.popoutService.isOpen(popout.id)) {
        continue;
      }

      if (this.popoutService.open(popout, opener) === 'blocked') {
        // This click's pop-up allowance is used up; later windows would be
        // blocked too, so leave them for the next click.
        break;
      }
    }

    const opened = countOpen();
    const remaining = popouts.length - opened;

    this.blockedPopoutCount.set(remaining);
    this.pendingPopoutCount.set(remaining);
    this.restoreState.set(remaining === 0 ? 'RESTORED' : opened > 0 ? 'PARTIAL' : 'FAILED');
    return { requested: popouts.length, opened, blocked: remaining };
  }

  openPopout(popoutId: string, opener: WorkspacePopoutOpener): boolean {
    const popout = this.activeWorkspace?.popouts.find((item) => item.id === popoutId);
    return popout ? this.popoutService.open(popout, opener) !== 'blocked' : false;
  }

  closePopout(popoutId: string): void {
    this.popoutService.close(popoutId);
    this.markDirty();
  }

  resetWorkspace(): void {
    this.popoutService.closeAll();
    this.activeWorkspace = null;
    this.pendingPopoutCount.set(0);
    this.blockedPopoutCount.set(0);
    this.restoreState.set('IDLE');
    this.dirty.set(false);
  }

  continueWithMainWindow(): void {
    this.pendingPopoutCount.set(0);
  }

  markDirty(): void {
    this.dirty.set(true);
  }

  getRestoreState(): WorkspaceRestoreState {
    return this.restoreState();
  }

  activeSavedWorkspace(): SavedWorkspace | null {
    return this.activeWorkspace;
  }
}
