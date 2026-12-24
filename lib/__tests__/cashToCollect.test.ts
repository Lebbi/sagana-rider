import { describe, expect, it } from "@jest/globals";

import { cashToCollect } from "../cashToCollect";

describe("cashToCollect", () => {
  it("is the order's COD amount on a Cash on Delivery order", () => {
    expect(cashToCollect({ paymentMethod: "cod", codAmount: 168.41 })).toBe(168.41);
  });

  it("is null for any other payment method, even if an amount is sent", () => {
    expect(cashToCollect({ paymentMethod: "gcash" })).toBeNull();
    expect(cashToCollect({ paymentMethod: "gcash", codAmount: 350 })).toBeNull();
  });
});
