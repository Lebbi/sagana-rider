export const SHEET_EXPANDED_OFFSET = 110;
export const SHEET_DEFAULT_OFFSET = 380;
export const MIN_STOP_GAP = 24;

/**
 * Snap stops for the delivery sheet, top to bottom. The default stop is dropped
 * when peek sits on or above it (short screen, long item list), so peek never
 * hides it and the two stops never coincide. It is also dropped when the content doesn't
 * fit below it, as on a 640 dp phone (RID-79).
 */
export function getSheetStops(
  peekOffset: number,
  expandedOffset = SHEET_EXPANDED_OFFSET,
  defaultFits = true,
): number[] {
  return defaultFits && peekOffset - SHEET_DEFAULT_OFFSET > MIN_STOP_GAP
    ? [expandedOffset, SHEET_DEFAULT_OFFSET, peekOffset]
    : [expandedOffset, peekOffset];
}
