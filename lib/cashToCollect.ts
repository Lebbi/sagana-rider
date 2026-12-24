import type { RiderOrder } from "@/types/maps";

/** RID-63: cash the rider takes from the buyer at the door, or null when the order is not Cash on Delivery. */
export function cashToCollect(order: Pick<RiderOrder, "paymentMethod" | "codAmount">): number | null {
  return order.paymentMethod === "cod" ? (order.codAmount ?? 0) : null;
}
