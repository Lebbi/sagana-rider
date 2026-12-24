import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockGet = jest.fn<(url: string) => Promise<{ data: unknown }>>();
jest.mock("@/lib/api", () => ({ __esModule: true, default: { get: (url: string) => mockGet(url) } }));

import { getRiderOrderById, getRiderOrders } from "@/lib/riderOrdersApi";

const PRIVATE = ["BUYER-PHONE", "buyer.jpg", "123 Mabini", "90210", "Blue gate", "15.2345", "120.6789"];

/** What a server from before RID-67 sends for every order, accepted or not. */
const fullOrder = (status: string) => ({
  orderId: 7,
  status,
  shippingFee: 60,
  codAmount: 210,
  pickup: { farmerName: "Farm", farmerPhone: "FARM-PHONE", address: { latitude: 15.05, longitude: 120.7, street: "Purok 3" }, items: [] },
  delivery: {
    buyerId: 3,
    buyerName: "Test Buyer",
    buyerPhone: "BUYER-PHONE",
    buyerPhoto: "buyer.jpg",
    noteToRider: "Blue gate",
    address: {
      latitude: 15.2345,
      longitude: 120.6789,
      coordinatesMissing: false,
      street: "123 Mabini St",
      barangay: "San Agustin",
      city: "San Fernando",
      province: "Pampanga",
      postalCode: "90210",
      landmarkNote: "Blue gate",
      recipientName: "Test Buyer",
      recipientPhone: "BUYER-PHONE",
    },
  },
});

describe("buyer details before accept (RID-67)", () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it("drops them from an unaccepted order in the list, and keeps the area, fare and cash", async () => {
    mockGet.mockResolvedValue({ data: [fullOrder("searching"), fullOrder("accepted")] });
    const [waiting, mine] = await getRiderOrders();

    for (const value of PRIVATE) expect(JSON.stringify(waiting)).not.toContain(value);
    expect(waiting.delivery.address).toMatchObject({ barangay: "San Agustin", city: "San Fernando", coordinatesMissing: true });
    expect(waiting).toMatchObject({ shippingFee: 60, codAmount: 210, pickup: fullOrder("searching").pickup });

    expect(mine).toEqual(fullOrder("accepted"));
  });

  it("drops them when the order is opened by id, until it is accepted", async () => {
    mockGet.mockResolvedValue({ data: fullOrder("searching") });
    const waiting = JSON.stringify(await getRiderOrderById(7));
    for (const value of PRIVATE) expect(waiting).not.toContain(value);

    mockGet.mockResolvedValue({ data: fullOrder("to_delivery") });
    expect(await getRiderOrderById(7)).toEqual(fullOrder("to_delivery"));
  });
});
