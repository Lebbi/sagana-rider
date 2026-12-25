import { describe, expect, it } from "@jest/globals";
import type { RiderOrder } from "@/types/maps";
import { getPreviewRoute, roughKm } from "../orderPreview";

const addr = (latitude: number, longitude: number, coordinatesMissing?: boolean) =>
  ({ latitude, longitude, coordinatesMissing } as never);

const order = (pickup: unknown, delivery: unknown) =>
  ({ pickup: { address: pickup }, delivery: { address: delivery } }) as RiderOrder;

const rider = { latitude: 15.03, longitude: 120.68 };

describe("roughKm", () => {
  it("gives whole kilometres, never less than 1 (RID-72)", () => {
    expect([40, 1499, 1500, 14320].map(roughKm)).toEqual([1, 1, 2, 14]);
  });
});

describe("getPreviewRoute", () => {
  it("routes the rider to the farm and never to the buyer (RID-67)", () => {
    const result = getPreviewRoute(order(addr(15.04, 120.69), addr(15.05, 120.7)), rider);
    expect(result.request).toMatchObject({ origin: rider, destination: { latitude: 15.04, longitude: 120.69 } });
    expect(JSON.stringify(result)).not.toContain("15.05");
  });

  it("keeps the farm pin but has no route when the rider location is unknown", () => {
    expect(getPreviewRoute(order(addr(15.04, 120.69), addr(15.05, 120.7)), null)).toEqual({
      pickup: { latitude: 15.04, longitude: 120.69 },
      request: null,
    });
  });

  it("has no pin and no route when the farm pin is a placeholder", () => {
    const none = { pickup: null, request: null };
    expect(getPreviewRoute(order(addr(15.0319, 120.6894, true), addr(15.05, 120.7)), rider)).toEqual(none);
    expect(getPreviewRoute(order(addr(0, 0), addr(15.05, 120.7)), rider)).toEqual(none);
  });
});
