import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { setLanguage } from "@/lib/i18n";
import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { StyleSheet, Text } from "react-native";

type Server = { status: string };
let mockServer: Server;
let mockSaved: boolean;
let mockOnline: boolean;
const mockGetOrder = jest.fn();
const mockSend = jest.fn();
const mockNav = jest.fn();
const mockStart = jest.fn();

jest.mock("expo-router", () => {
  const R = require("react");
  const router = { back: jest.fn(), replace: jest.fn(), push: jest.fn() };
  return {
    useRouter: () => router,
    useLocalSearchParams: () => ({ orderId: "7" }),
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
  };
});
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("expo-keep-awake", () => ({ activateKeepAwakeAsync: async () => {}, deactivateKeepAwake: async () => {} }));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: async () => ({ granted: true }),
  launchCameraAsync: async () => ({ canceled: false, assets: [{ base64: "PHOTO" }] }),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 48, left: 0 }),
}));
jest.mock("@/constants/IconTheme", () => ({
  IconTheme: new Proxy({}, { get: () => "x" }),
  MaterialIcons: () => null,
}));
jest.mock("@/features/riders/presentation/components/NativeMapView", () => ({ __esModule: true, default: () => null }));
jest.mock("@/features/riders/presentation/components/MapboxAttribution", () => ({ __esModule: true, default: () => null }));
jest.mock("@/features/riders/presentation/components/TurnByTurnCard", () => ({ __esModule: true, default: () => null }));
jest.mock("@/features/riders/presentation/components/InAppCallModal", () => ({ __esModule: true, default: () => null }));
jest.mock("@/features/riders/presentation/hooks/useCameraHeading", () => ({
  useCameraHeading: () => ({ cameraHeading: 0, arrowHeading: 0, beamDegrees: 0 }),
}));
jest.mock("@/features/riders/presentation/hooks/useRiderNavigation", () => ({
  useRiderNavigation: (params: unknown) => {
    mockNav(params);
    return { route: null, riderLocation: null, locationStatus: "granted", startNavigation: mockStart, stopNavigation: () => {} };
  },
}));
jest.mock("@/components/ui/saganaToastConfig", () => ({ showSaganaToast: jest.fn() }));
jest.mock("@/utils/errorHandler", () => ({ handleApiError: jest.fn(), handleApiSuccess: jest.fn() }));
jest.mock("@/lib/riderOrdersApi", () => ({
  getRiderOrderById: () => mockGetOrder(),
  getRiderOrders: jest.fn(),
  cancelOrder: jest.fn(),
}));
jest.mock("@/lib/riderOutbox", () => ({
  getOutbox: async () => [],
  hasPendingFor: async () => mockSaved,
  sendOrQueueStatus: (...args: unknown[]) => mockSend(...args),
}));

import ActiveDeliveryPage from "../ActiveDeliveryPage";

// The app starts in Tagalog; these tests read the English text.
setLanguage("en");

const WAITING = "The buyer’s phone and full address will show here once SAGANA gets your pickup. This needs signal.";

/** What the server sends: the buyer's details only from pickup on. */
function serverOrder() {
  const open = !["accepted", "to_pickup", "arrived_pickup"].includes(mockServer.status);
  return {
    orderId: 7,
    orderNumber: "SG-7",
    status: mockServer.status,
    shippingFee: 60,
    paymentMethod: "cod",
    codAmount: 210,
    pickup: {
      farmerName: "Farm",
      farmerPhone: "FARM-PHONE",
      address: { latitude: 15.05, longitude: 120.7, street: "Purok 3", barangay: "Sta. Lucia", city: "Mexico", province: "" },
      items: [{ productId: 1, productName: "Kamatis", quantity: 3, unit: "kg" }],
    },
    delivery: {
      buyerName: "Test Buyer",
      buyerPhone: open ? "BUYER-PHONE" : "",
      noteToRider: open ? "Blue gate" : "",
      address: {
        latitude: open ? 15.2 : 0,
        longitude: open ? 120.6 : 0,
        coordinatesMissing: !open,
        street: open ? "123 Mabini St" : "",
        barangay: "San Agustin",
        city: "San Fernando",
        province: "",
      },
    },
  };
}

const run = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(""));
const press = (tree: ReactTestRenderer, label: string) =>
  act(async () => {
    tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0].props.onPress();
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
const destination = () => (mockNav.mock.lastCall?.[0] as { destination: unknown }).destination;

async function open() {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<ActiveDeliveryPage />);
  });
  await run(0);
  return tree;
}
async function pickUp(tree: ReactTestRenderer) {
  await press(tree, "Take photo of produce at pickup");
  await press(tree, "Mark item collected: Kamatis - 3 kg");
  await run(0);
}

// The first render loads the whole screen, which can pass 5 s on a busy PC.
jest.setTimeout(20000);

describe("buyer details after pickup (RID-71)", () => {
  let tree: ReactTestRenderer;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    mockServer = { status: "accepted" };
    mockSaved = false;
    mockOnline = true;
    mockGetOrder.mockImplementation(async () => {
      if (!mockOnline) throw new Error("Network Error");
      return serverOrder();
    });
    mockSend.mockImplementation(async (_id: unknown, status: unknown) => {
      if (!mockOnline) {
        mockSaved = true;
        return "queued";
      }
      mockServer.status = status as string;
      return "sent";
    });
  });
  afterEach(async () => {
    await act(async () => tree.unmount());
    jest.useRealTimers();
  });

  it("keeps the next step above the phone's bar, outside the part that moves and scrolls (RID-79)", async () => {
    tree = await open();
    const part = (id: string) => tree.root.findAll((n) => n.props.testID === id)[0];
    const has = (id: string, label: string) => part(id).findAll((n) => n.props.accessibilityLabel === label).length > 0;
    const bar = () => StyleSheet.flatten(part("sheet-actions").props.style);

    expect(has("sheet-actions", "Take photo of produce at pickup")).toBe(true);
    expect(has("sheet-content", "Take photo of produce at pickup")).toBe(false);
    expect(bar()).toMatchObject({ position: "absolute", bottom: 0, paddingBottom: 64 });

    await pickUp(tree);
    await run(1200);
    for (const label of ["Take photo of delivered package", "Mark order as delivered"]) {
      expect(has("sheet-actions", label)).toBe(true);
      expect(has("sheet-content", label)).toBe(false);
    }
  });

  it("loads them right after an online pickup, without restarting GPS", async () => {
    tree = await open();
    expect(texts(tree)).toContain("FARM-PHONE");
    expect(texts(tree)).not.toContain("BUYER-PHONE");
    expect(destination()).toEqual({ latitude: 15.05, longitude: 120.7 });

    await pickUp(tree);
    await run(1200);

    expect(texts(tree)).toContain("BUYER-PHONE");
    expect(texts(tree)).not.toContain(WAITING);
    expect(destination()).toEqual({ latitude: 15.2, longitude: 120.6 });
    expect(mockStart).toHaveBeenCalledTimes(1);
  });

  it("waits for a pickup saved offline, then loads them and keeps the delivery photo", async () => {
    tree = await open();
    mockOnline = false;
    await pickUp(tree);
    await run(1200);

    expect(texts(tree)).toContain(WAITING);
    expect(destination()).toBeNull();
    await press(tree, "Take photo of delivered package");
    expect(texts(tree)).toContain("DELIVERY PHOTO TAKEN");

    // Signal is back, but the saved pickup has not gone out yet.
    mockOnline = true;
    await run(10000);
    expect(texts(tree)).toContain(WAITING);

    mockServer.status = "to_delivery";
    mockSaved = false;
    await run(10000);
    expect(texts(tree)).toContain("BUYER-PHONE");
    expect(texts(tree)).not.toContain(WAITING);
    expect(texts(tree)).toContain("DELIVERY PHOTO TAKEN");

    const calls = mockGetOrder.mock.calls.length;
    await run(60000);
    expect(mockGetOrder.mock.calls.length).toBe(calls);
  });

  it("keeps a rider who reopens the app on the way to the buyer", async () => {
    mockSaved = true;
    // The saved pickup goes out while the order is being fetched.
    mockGetOrder.mockImplementationOnce(async () => {
      const before = serverOrder();
      mockSaved = false;
      mockServer.status = "to_delivery";
      return before;
    });
    tree = await open();
    expect(texts(tree)).not.toContain("ITEMS TO COLLECT");
    await run(10000);
    expect(texts(tree)).toContain("BUYER-PHONE");
  });

  it("goes back to the pickup when the server refuses the saved one", async () => {
    tree = await open();
    mockOnline = false;
    await pickUp(tree);
    await run(1200);
    mockOnline = true;
    mockSaved = false;
    await run(10000);
    expect(texts(tree)).toContain("FARM-PHONE");
    expect(texts(tree)).toContain("ITEMS TO COLLECT");
  });
});
