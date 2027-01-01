import { describe, expect, it } from "@jest/globals";
import { getSheetStops } from "../sheetStops";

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

  it("drops the default stop when the content doesn't fit below it (RID-79)", () => {
    expect(getSheetStops(420, 136, false)).toEqual([136, 420]);
  });
});
