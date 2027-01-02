import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { setLanguage } from "@/lib/i18n";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { Text } from "react-native";

const mockGetOrder = jest.fn<() => Promise<unknown>>();
const mockAccept = jest.fn<() => Promise<unknown>>();
const mockRouter = { back: jest.fn(), replace: jest.fn() };

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: "7" }),
}));
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-safe-area-context", () => ({ SafeAreaView: "SafeArea" }));
jest.mock("@/hooks/useColors", () => ({ useColors: () => ({}) }));
jest.mock("@/constants/IconTheme", () => ({
  IconTheme: new Proxy({}, { get: () => "x" }),
  MaterialIcons: () => null,
}));
jest.mock("@/lib/riderOrdersApi", () => ({
  getRiderOrderById: () => mockGetOrder(),
  acceptOrder: () => mockAccept(),
}));
jest.mock("@/lib/permissionAsk", () => ({ askRiderPermissions: async () => false }));
jest.mock("@/utils/errorHandler", () => ({ handleApiError: jest.fn(), handleApiSuccess: jest.fn() }));

import RiderOrderDetailScreen from "@/app/rider/orders/[id]";

// The app starts in Tagalog; these tests read the English text.
setLanguage("en");

const address = { street: "", barangay: "San Agustin", city: "San Fernando", province: "Pampanga", landmarkNote: "" };
const order = (status: string) => ({
  orderId: 7,
  orderNumber: "SG-7",
  status,
  shippingFee: 60,
  paymentMethod: "cod",
  codAmount: 210,
  pickup: { farmerName: "Farm", farmerPhone: "FARM-PHONE", address, items: [] },
  delivery: { buyerName: "Buyer", buyerPhone: "BUYER-PHONE", address, noteToRider: "" },
});
const httpError = (status: number) => Object.assign(new Error(`Request failed with status code ${status}`), { response: { status } });
const GONE = "This order is no longer available. Another rider may have taken it, or it was cancelled.";

const texts = (tree: ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(""));

async function open() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<RiderOrderDetailScreen />);
  });
  return tree;
}
const pressAccept = (tree: ReactTestRenderer) =>
  act(async () => {
    tree.root
      .find((n) => n.props.onPress && n.props.disabled === false && texts({ root: n } as ReactTestRenderer).includes("ACCEPT DELIVERY"))
      .props.onPress();
  });

describe("order details (RID-60)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("offers Accept on an available order and goes to the delivery", async () => {
    mockGetOrder.mockResolvedValue(order("searching"));
    mockAccept.mockResolvedValue({ success: true });
    const tree = await open();
    expect(texts(tree)).toContain("You see the farm’s address and phone after you accept, and the buyer’s after pickup.");
    expect(texts(tree)).not.toContain("BUYER-PHONE");
    expect(texts(tree)).not.toContain("FARM-PHONE");
    expect(texts(tree)).toContain("₱210.00");
    await pressAccept(tree);
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: "/tabs/ActiveDeliveryPage", params: { orderId: "7" } });
    act(() => tree.unmount());
  });

  it("keeps Accept above the phone's bottom bar (RID-79)", async () => {
    mockGetOrder.mockResolvedValue(order("searching"));
    const tree = await open();
    expect(tree.root.find((n) => (n.type as unknown) === "SafeArea").props.edges).toContain("bottom");
  });

  it("says when the buyer's details come while the rider goes to the farm (RID-71)", async () => {
    const before = order("accepted");
    mockGetOrder.mockResolvedValue({ ...before, delivery: { ...before.delivery, buyerPhone: "" } });
    const tree = await open();
    expect(texts(tree)).toContain("FARM-PHONE");
    expect(texts(tree)).toContain("You see the buyer’s address and phone after pickup.");
    expect(texts(tree)).not.toContain("ACCEPT DELIVERY");
    act(() => tree.unmount());
  });

  it("has no Accept, and shows the buyer's phone, after pickup", async () => {
    mockGetOrder.mockResolvedValue(order("to_delivery"));
    const tree = await open();
    expect(texts(tree)).not.toContain("You see the buyer’s address and phone after pickup.");
    expect(texts(tree)).toContain("BUYER-PHONE");
    expect(texts(tree)).not.toContain("ACCEPT DELIVERY");
    act(() => tree.unmount());
  });

  it("has no empty Contact row when the phones are hidden (RID-68, 69)", async () => {
    const hidden = order("delivered");
    mockGetOrder.mockResolvedValue({ ...hidden, pickup: { ...hidden.pickup, farmerPhone: "" }, delivery: { ...hidden.delivery, buyerPhone: "" } });
    const tree = await open();
    expect(texts(tree)).toContain("Buyer");
    expect(texts(tree)).not.toContain("Contact");
    act(() => tree.unmount());
  });

  it("says the order is gone when another rider takes it first", async () => {
    mockGetOrder.mockResolvedValue(order("searching"));
    mockAccept.mockRejectedValue(httpError(404));
    const tree = await open();
    await pressAccept(tree);
    expect(texts(tree)).toContain(GONE);
    expect(texts(tree)).not.toContain("ACCEPT DELIVERY");
    expect(mockRouter.replace).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it("says the order is gone when it can't be opened any more", async () => {
    mockGetOrder.mockRejectedValue(httpError(404));
    const tree = await open();
    expect(texts(tree)).toContain(GONE);
    act(() => tree.unmount());
  });
});
