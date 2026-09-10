const WORKSPACE_GRID_GAP = 8;
const WORKSPACE_MIN_PANEL_WIDTH_RATIO = 0.25;
const WORKSPACE_DESKTOP_WIDTH = 1440;
const WORKSPACE_DESKTOP_HEIGHT = 720;
const WORKSPACE_VISIBLE_ROWS = 2;

// Golden Layout sums the minimum height of both side-by-side children when it
// calculates the travel range of a vertical row splitter. Keeping this fixed
// leaves room for the splitter to move while widget content remains scrollable.
export const GOLDEN_LAYOUT_MIN_ITEM_HEIGHT = 80;

export function calculateWorkspaceMinimumItemSize(width: number): { width: number; height: number } {
  return {
    width: Math.max(160, Math.floor(Math.max(0, width - WORKSPACE_GRID_GAP) * WORKSPACE_MIN_PANEL_WIDTH_RATIO)),
    height: GOLDEN_LAYOUT_MIN_ITEM_HEIGHT
  };
}

export function calculateWorkspaceCanvasSize(width: number, height: number, rows: number): { width: number; height: number } {
  const canvasHeight = Math.max(WORKSPACE_DESKTOP_HEIGHT, height);
  const rowHeight = Math.floor((canvasHeight - WORKSPACE_GRID_GAP) / WORKSPACE_VISIBLE_ROWS);
  const rowCount = Math.max(1, rows);

  return {
    width: Math.max(WORKSPACE_DESKTOP_WIDTH, width),
    height: Math.max(canvasHeight, rowCount * rowHeight + Math.max(0, rowCount - 1) * WORKSPACE_GRID_GAP)
  };
}
