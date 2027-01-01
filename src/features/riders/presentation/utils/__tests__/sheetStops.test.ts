import { describe, expect, it } from "@jest/globals";
import { getSheetStops, offsetShowing } from "../sheetStops";

describe("getSheetStops", () => {
  it("keeps three stops on a tall screen", () => {
    expect(getSheetStops(520)).toEqual([110, 380, 520]);
  });

  it("opens no higher than the bottom of a tall top bar", () => {
    expect(getSheetStops(520, 170)).toEqual([170, 380, 520]);
    expect(getSheetStops(380, 170)).toEqual([170, 380]);
  });

  it("drops the default stop when peek sits on or above it", () => {
    expect(getSheetStops(380)).toEqual([110, 380]);
    expect(getSheetStops(300)).toEqual([110, 300]);
    expect(getSheetStops(400)).toEqual([110, 400]);
  });

  // A 640 dp phone with a 48 dp bar: 350 dp of content and buttons fit, 260 dp (the old fixed stop) did not.
  it("raises the middle stop on a short screen until everything shows (RID-79)", () => {
    const middle = offsetShowing(640, 350, 136);
    expect(middle).toBe(290);
    expect(getSheetStops(420, 136, middle)).toEqual([136, 290, 420]);
  });

  it("stops one gap below fully open when the content is taller than the screen", () => {
    expect(offsetShowing(640, 900, 136)).toBe(160);
  });
});
