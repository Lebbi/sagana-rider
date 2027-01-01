export const SHEET_EXPANDED_OFFSET = 110;
export const SHEET_DEFAULT_OFFSET = 380;
export const MIN_STOP_GAP = 24;

/**
 * Sheet top that leaves `visibleHeight` (content plus the fixed action buttons) on screen,
 * but never closer than one gap to fully open; past that the content scrolls (RID-79).
 */
export function offsetShowing(sheetHeight: number, visibleHeight: number, expandedOffset: number): number {
  return Math.max(expandedOffset + MIN_STOP_GAP, sheetHeight - visibleHeight);
}

/**
 * Snap stops for the delivery sheet, top to bottom. The default stop is dropped
 * when peek sits on or above it (short screen, long item list), so peek never
 * hides it and the two stops never coincide.
 */
export function getSheetStops(
  peekOffset: number,
  expandedOffset = SHEET_EXPANDED_OFFSET,
  defaultOffset = SHEET_DEFAULT_OFFSET,
): number[] {
  return peekOffset - defaultOffset > MIN_STOP_GAP
    ? [expandedOffset, defaultOffset, peekOffset]
    : [expandedOffset, peekOffset];
}
