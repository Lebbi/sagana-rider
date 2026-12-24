import type { GeoPoint, PreciseAddress, RiderOrder, RouteRequest } from "@/types/maps";

/** The address's real map pin, or null when the server only sent a placeholder. */
export function usablePoint(addr: PreciseAddress): GeoPoint | null {
  if (addr.coordinatesMissing) return null;
  const { latitude, longitude } = addr;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude };
}

/**
 * Farm pin and rider-to-farm route for the Available Orders preview. The buyer's
 * pin is hidden until accept (RID-67), so the route stops at the farm.
 */
export function getPreviewRoute(
  order: RiderOrder,
  rider: GeoPoint | null,
): { pickup: GeoPoint | null; request: RouteRequest | null } {
  const pickup = usablePoint(order.pickup.address);
  return {
    pickup,
    request: pickup && rider ? { origin: rider, destination: pickup, mode: "driving" } : null,
  };
}
