import type { DeliveryStatus } from "@/types/maps";

/** Accepted but not picked up yet: the rider has the farmer's details, not the buyer's (RID-71). */
export function isBeforePickup(status: DeliveryStatus): boolean {
  return status === "accepted" || status === "to_pickup" || status === "arrived_pickup";
}

/**
 * The rider has done the pickup on the phone, but the loaded order is from before it.
 * What to do with a fresh copy from the server:
 * - "show": the server has the pickup, so the copy holds the buyer's details.
 * - "wait": the pickup is still saved on the phone, waiting for signal.
 * - "redo": the server refused the saved pickup, so the rider is still at the farm.
 * - "close": the order ended or is no longer this rider's.
 */
export function afterPickup(status: DeliveryStatus, pickupStillSaved: boolean): "show" | "wait" | "redo" | "close" {
  if (status === "searching" || status === "delivered" || status === "cancelled") return "close";
  if (!isBeforePickup(status)) return "show";
  return pickupStillSaved ? "wait" : "redo";
}
