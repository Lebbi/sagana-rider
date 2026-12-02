import { describe, expect, it } from "@jest/globals";

import { pushTarget } from "../pushTarget";

describe("pushTarget", () => {
  it("opens the order page for a delivery offer", () => {
    expect(pushTarget({ type: "delivery_offer", order_id: 12 })).toBe(
      "/rider/orders/12",
    );
  });

  it("goes to the home tab when the order was cancelled", () => {
    expect(
      pushTarget({ type: "order", order_id: 12, status: "cancelled" }),
    ).toBe("/tabs");
  });

  it.each([[undefined], [null], [{}], [{ order_id: "abc" }], [{ order_id: 0 }]])(
    "goes to the home tab with no usable order id: %j",
    (data) => {
      expect(pushTarget(data)).toBe("/tabs");
    },
  );
});

describe("ticket_reply (APP-120)", () => {
  it("opens the report thread from ticket_id or redirect_params", () => {
    expect(pushTarget({ type: "ticket_reply", ticket_id: 5, redirect_params: { ticketId: 5 } })).toBe("/account/reports/5");
    expect(pushTarget({ type: "ticket_reply", redirect_params: { ticketId: 7 } })).toBe("/account/reports/7");
  });

  it("falls back to My reports without an id", () => {
    expect(pushTarget({ type: "ticket_reply" })).toBe("/account/reports");
  });
});
