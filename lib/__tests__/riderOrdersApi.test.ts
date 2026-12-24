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
  pickup: { farmerName: "Farm", farmerPhone: "FARM-PHONE", address: { latitude: 15.05, longitude: 120.7, street: "Purok 3", barangay: "Sta. Lucia", landmarkNote: "Mango tree", recipientPhone: "FARM-PHONE" }, items: [] },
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

const FARMER_PRIVATE = ["FARM-PHONE", "Purok 3", "Mango tree"];

describe("contact details outside a delivery (RID-67, 68, 69, 71, 73)", () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  it("drops them from an unaccepted order in the list, and keeps the area, fare and cash", async () => {
    mockGet.mockResolvedValue({ data: [fullOrder("searching"), fullOrder("picked_up")] });
    const [waiting, mine] = await getRiderOrders();

    for (const value of PRIVATE) expect(JSON.stringify(waiting)).not.toContain(value);
    expect(waiting.delivery.address).toMatchObject({ barangay: "San Agustin", city: "San Fernando", coordinatesMissing: true });
    for (const value of FARMER_PRIVATE) expect(JSON.stringify(waiting)).not.toContain(value);
    expect(waiting).toMatchObject({
      shippingFee: 60,
      codAmount: 210,
      pickup: { farmerName: "Farm", address: { barangay: "Sta. Lucia", latitude: 15.05, longitude: 120.7 } },
    });

    expect(mine).toEqual(fullOrder("picked_up"));
  });

  it("drops them when the order is opened by id, until it is picked up", async () => {
    mockGet.mockResolvedValue({ data: fullOrder("searching") });
    const waiting = JSON.stringify(await getRiderOrderById(7));
    for (const value of PRIVATE) expect(waiting).not.toContain(value);

    mockGet.mockResolvedValue({ data: fullOrder("to_delivery") });
    expect(await getRiderOrderById(7)).toEqual(fullOrder("to_delivery"));
  });

  it.each(["accepted", "to_pickup", "arrived_pickup", "cancelled"])("drops only the buyer's while the order is %s", async (status) => {
    mockGet.mockResolvedValue({ data: fullOrder(status) });
    const ended = await getRiderOrderById(7);
    for (const value of PRIVATE) expect(JSON.stringify(ended)).not.toContain(value);
    expect(ended).toMatchObject({
      status,
      shippingFee: 60,
      codAmount: 210,
      pickup: fullOrder(status).pickup,
      delivery: { buyerName: "Test Buyer", address: { barangay: "San Agustin", city: "San Fernando" } },
    });
  });

  it.each(["picked_up", "to_delivery", "arrived_delivery"])("keeps everything while the order is %s", async (status) => {
    mockGet.mockResolvedValue({ data: fullOrder(status) });
    expect(await getRiderOrderById(7)).toEqual(fullOrder(status));
  });

  it("drops both sides' once the order is delivered, and keeps the record", async () => {
    mockGet.mockResolvedValue({ data: fullOrder("delivered") });
    const ended = await getRiderOrderById(7);
    for (const value of [...PRIVATE, ...FARMER_PRIVATE]) expect(JSON.stringify(ended)).not.toContain(value);
    expect(ended).toMatchObject({
      status: "delivered",
      shippingFee: 60,
      codAmount: 210,
      pickup: { farmerName: "Farm", address: { barangay: "Sta. Lucia" } },
      delivery: { buyerName: "Test Buyer", address: { barangay: "San Agustin", city: "San Fernando" } },
    });
  });
});
