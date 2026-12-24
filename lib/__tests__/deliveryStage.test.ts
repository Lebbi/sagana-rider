import { describe, expect, it } from "@jest/globals";

import { afterPickup } from "@/lib/deliveryStage";
import type { DeliveryStatus } from "@/types/maps";

describe("afterPickup (RID-71)", () => {
  it.each<[DeliveryStatus, boolean, string]>([
    ["picked_up", true, "show"], // the first try reached the server but its answer was lost
    ["to_delivery", false, "show"],
    ["accepted", true, "wait"],
    ["arrived_pickup", true, "wait"],
    ["accepted", false, "redo"],
    ["cancelled", true, "close"],
    ["delivered", false, "close"],
    ["searching", false, "close"],
  ])("%s, pickup still saved: %s -> %s", (status, saved, step) => {
    expect(afterPickup(status, saved)).toBe(step);
  });
});
