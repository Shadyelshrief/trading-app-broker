import { Injectable } from '@angular/core';

type SelectedRow = Record<string, unknown>;

interface SelectionEntry {
  host: HTMLElement;
  row: SelectedRow;
}

const MAX_ENTRIES = 50;

/**
 * Remembers the row last selected in each grid so that function-key hotkeys
 * can open a screen "populated with data based on the screen from where it was
 * opened". The selection of the screen that has keyboard focus wins; otherwise
 * the most recent selection anywhere in the workspace is used.
 */
@Injectable({ providedIn: 'root' })
export class ScreenSelectionService {
  private entries: SelectionEntry[] = [];

  record(host: HTMLElement, row: unknown): void {
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      return;
    }

    this.entries = this.entries.filter((entry) => entry.host !== host && entry.host.isConnected);
    this.entries.push({ host, row: row as SelectedRow });

    if (this.entries.length > MAX_ENTRIES) {
      this.entries.shift();
    }
  }

  forget(host: HTMLElement): void {
    this.entries = this.entries.filter((entry) => entry.host !== host);
  }

  /** The selection that belongs to the focused screen, else the latest one. */
  resolve(active: Element | null): SelectedRow | null {
    const live = this.entries.filter((entry) => entry.host.isConnected);
    const scope = active?.closest('.lm_content, .cdk-overlay-pane');

    if (scope) {
      for (let index = live.length - 1; index >= 0; index -= 1) {
        if (scope.contains(live[index].host)) {
          return live[index].row;
        }
      }
    }

    return live.at(-1)?.row ?? null;
  }
}
