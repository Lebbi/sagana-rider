import { describe, expect, it } from "@jest/globals";
import { fitCamera } from "../fitCamera";

const farm = { latitude: 15.03, longitude: 120.69 };
const buyer = { latitude: 15.05, longitude: 120.7 };

describe("fitCamera (RID-76)", () => {
  it("centres between the points and fits the tighter side", () => {
    const { center, zoom } = fitCamera([farm, buyer], { width: 360, height: 640 }, { x: 40, y: 80 });
    expect(center.latitude).toBeCloseTo(15.04, 4);
    expect(center.longitude).toBeCloseTo(120.695, 6);

    // On screen the points span the free height (480 dp) and stay inside the free width (280 dp).
    const world = 256 * 2 ** zoom;
    expect((world * 0.02) / 360 / Math.cos((15.04 * Math.PI) / 180)).toBeCloseTo(480, 0);
    expect((world * 0.01) / 360).toBeLessThan(280);
  });

  it("gives a usable zoom when the points are the same or the map is smaller than its padding", () => {
    expect(fitCamera([farm, farm], { width: 360, height: 640 }).zoom).toBe(18);
    expect(Number.isFinite(fitCamera([farm, buyer], { width: 10, height: 10 }, { x: 40, y: 80 }).zoom)).toBe(true);
  });
});
