import { describe, expect, it, jest } from "@jest/globals";

jest.mock("expo-location", () => ({ watchHeadingAsync: jest.fn() }));

import { beamHalfAngle, pickCameraHeading } from "../useCameraHeading";

describe("pickCameraHeading", () => {
  it("follows the GPS course while the rider moves", () => {
    expect(pickCameraHeading(120, 8, 30)).toBe(120);
  });

  it("follows the compass while the rider stands still", () => {
    expect(pickCameraHeading(120, 0.3, 30)).toBe(30);
    expect(pickCameraHeading(-1, 8, 30)).toBe(30);
    expect(pickCameraHeading(null, null, 30)).toBe(30);
  });

  it("points north with no course and no compass", () => {
    expect(pickCameraHeading(null, null, null)).toBe(0);
  });
});

describe("beamHalfAngle", () => {
  it("is narrow while the GPS course gives the direction", () => {
    expect(beamHalfAngle(0, true, "android")).toBe(12);
  });

  it("widens as Android's compass calibration drops", () => {
    expect([3, 2, 1, 0].map((level) => beamHalfAngle(level, false, "android"))).toEqual([15, 30, 45, 60]);
  });

  it("uses iOS heading error in degrees, kept between 12 and 60", () => {
    expect(beamHalfAngle(5, false, "ios")).toBe(12);
    expect(beamHalfAngle(25, false, "ios")).toBe(25);
    expect(beamHalfAngle(90, false, "ios")).toBe(60);
  });

  it("is widest with no compass reading", () => {
    expect(beamHalfAngle(null, false, "android")).toBe(60);
    expect(beamHalfAngle(-1, false, "ios")).toBe(60);
  });
});
