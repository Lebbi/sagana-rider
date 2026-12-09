import { describe, expect, it } from "@jest/globals";
import { shouldDismissSheet } from "../SheetHandle";

describe("shouldDismissSheet", () => {
  it("closes past a quarter of the sheet height", () => {
    expect(shouldDismissSheet(101, 0, 400)).toBe(true);
    expect(shouldDismissSheet(99, 0.1, 400)).toBe(false);
  });

  it("closes on a downward flick faster than 0.4 px/ms", () => {
    expect(shouldDismissSheet(20, 0.5, 400)).toBe(true);
    expect(shouldDismissSheet(20, 0.3, 400)).toBe(false);
  });

  it("never closes on an upward drag", () => {
    expect(shouldDismissSheet(-50, 1, 400)).toBe(false);
  });
});
