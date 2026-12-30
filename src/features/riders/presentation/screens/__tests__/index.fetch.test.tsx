import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { setLanguage } from "@/lib/i18n";
import React from "react";
import { act, create } from "react-test-renderer";
import { AppState, ScrollView, Text } from "react-native";

const mockGetRiderOrders = jest.fn(async () => [] as unknown[]);
const mockGetRiderSettings = jest.fn(async () => ({ autoAccept: false, isOnline: true }));
const mockAskRiderPermissions = jest.fn(async () => false);
let mockLocation: { latitude: number; longitude: number } | null = null;
let mockParams: { delivered?: string } = {};
const mockRouter = { push: jest.fn(), setParams: jest.fn() };

jest.mock("expo-router", () => {
  const R = require("react");
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
  };
});
jest.mock("expo-image", () => ({ Image: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-safe-area-context", () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/hooks/useColors", () => ({ useColors: () => ({}) }));
jest.mock("@/features/riders/presentation/styles/index.styles", () => ({
  stylesFactory: () => new Proxy({}, { get: () => ({}) }),
}));
jest.mock("@/constants/IconTheme", () => ({
  IconTheme: new Proxy({}, { get: () => "x" }),
  MaterialIcons: () => null,
}));
const mockMap = jest.fn((_props: { destination: unknown }) => null);
const mockMapClosed = jest.fn();
jest.mock("@/features/riders/presentation/components/NativeMapView", () => {
  const R = require("react");
  function MockMap(props: { destination: unknown }) {
    R.useEffect(() => () => mockMapClosed(), []);
    return mockMap(props);
  }
  return { __esModule: true, default: MockMap };
});
jest.mock("@/features/riders/presentation/components/OrderPreviewSheet", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/ui/Celebration", () => {
  const { Text } = require("react-native");
  return { Celebration: ({ title }: { title: string }) => <Text>{title}</Text> };
});
jest.mock("@/lib/mapTiles", () => ({ DEFAULT_MAP_CENTER: { latitude: 0, longitude: 0 } }));
jest.mock("@/utils/errorHandler", () => ({
  handleApiError: jest.fn(),
  handleApiSuccess: jest.fn(),
}));
jest.mock("@/context/AutoAcceptContext", () => {
  const value = {
    autoAcceptEnabled: false,
    setAutoAcceptEnabled: jest.fn(),
    isOnline: true,
    setIsOnline: jest.fn(),
    phase: "idle",
  };
  return { useAutoAccept: () => value };
});
jest.mock("@/features/riders/presentation/hooks/useRiderLocation", () => ({
  useRiderLocation: () => ({ location: mockLocation, refreshLocation: jest.fn() }),
  calculateDistance: (_from: unknown, to: { latitude: number }) => to.latitude * 1000,
}));
jest.mock("@/lib/riderOrdersApi", () => ({
  getRiderOrders: () => mockGetRiderOrders(),
  acceptOrder: jest.fn(),
}));
jest.mock("@/lib/permissionAsk", () => ({
  askRiderPermissions: () => mockAskRiderPermissions(),
  // Location is missing: the banner shows whenever the rider is On Duty.
  readRiderPermissions: async () => ({
    notifications: { granted: true, canAskAgain: true },
    location: { granted: false, canAskAgain: true },
  }),
  permissionBanner: (onDuty: boolean) => (onDuty ? "allow" : null),
  allowRiderPermissions: jest.fn(),
}));
jest.mock("@/lib/riderSettingsApi", () => ({
  getRiderSettings: () => mockGetRiderSettings(),
  updateRiderSettings: jest.fn(),
}));

import HomeScreen, { ORDER_POLL_MS } from "../index";
import { PermissionBanner } from "@/features/riders/presentation/components/PermissionBanner";

// The app starts in Tagalog; these tests read the English text.
setLanguage("en");

const flush = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 0));
  });

describe("home screen order fetching", () => {
  beforeEach(() => {
    mockGetRiderOrders.mockClear();
    mockGetRiderSettings.mockClear();
    mockLocation = null;
  });

  it("does not refetch orders or settings when the GPS location updates", async () => {
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<HomeScreen />);
    });
    await flush();
    const ordersBefore = mockGetRiderOrders.mock.calls.length;
    const settingsBefore = mockGetRiderSettings.mock.calls.length;

    for (let i = 1; i <= 3; i++) {
      mockLocation = { latitude: 14 + i * 0.001, longitude: 121 };
      await act(async () => {
        tree.update(<HomeScreen />);
      });
      await flush();
    }

    const ordersAfter = mockGetRiderOrders.mock.calls.length;
    const settingsAfter = mockGetRiderSettings.mock.calls.length;
    await act(async () => {
      tree.unmount();
    });

    expect(ordersAfter).toBe(ordersBefore);
    expect(settingsAfter).toBe(settingsBefore);
  }, 20000);
});

describe("permission banner at Home load (RID-50)", () => {
  beforeEach(() => {
    mockAskRiderPermissions.mockClear();
  });

  // The mocked context keeps the rider On Duty; permissionBanner's own cases are in lib/__tests__/permissionAsk.test.ts.
  it("On Duty with location missing shows the banner and no prompt", async () => {
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<HomeScreen />);
    });
    await flush();
    expect(tree.root.findAllByType(PermissionBanner)).toHaveLength(1);
    await act(async () => {
      tree.unmount();
    });
    expect(mockAskRiderPermissions).not.toHaveBeenCalled();
  }, 20000);
});

describe("home screen order polling", () => {
  let appStateListeners: ((s: string) => void)[];
  let appState: string;

  const settle = () =>
    act(async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });
  const tick = (ms: number) =>
    act(async () => {
      jest.advanceTimersByTime(ms);
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });
  const setAppState = (s: string) =>
    act(async () => {
      appState = s;
      appStateListeners.forEach((l) => l(s));
      for (let i = 0; i < 20; i++) await Promise.resolve();
    });

  beforeEach(() => {
    jest.useFakeTimers();
    mockGetRiderOrders.mockClear();
    appState = "active";
    appStateListeners = [];
    Object.defineProperty(AppState, "currentState", { get: () => appState, configurable: true });
    jest.spyOn(AppState, "addEventListener").mockImplementation((_e, l) => {
      appStateListeners.push(l as (s: string) => void);
      return {
        remove: () => {
          appStateListeners = appStateListeners.filter((x) => x !== l);
        },
      };
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  async function mount() {
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<HomeScreen />);
    });
    await settle();
    return tree;
  }

  it("polls the order list every 10-15 s while open and in the foreground", async () => {
    expect(ORDER_POLL_MS).toBeGreaterThanOrEqual(10_000);
    expect(ORDER_POLL_MS).toBeLessThanOrEqual(15_000);
    const tree = await mount();
    const start = mockGetRiderOrders.mock.calls.length;

    await tick(ORDER_POLL_MS);
    expect(mockGetRiderOrders.mock.calls.length).toBe(start + 1);
    await tick(ORDER_POLL_MS * 2);
    expect(mockGetRiderOrders.mock.calls.length).toBe(start + 3);

    await act(async () => tree.unmount());
  });

  it("does not poll in the background and fetches again on return", async () => {
    const tree = await mount();
    await setAppState("background");
    const start = mockGetRiderOrders.mock.calls.length;

    await tick(ORDER_POLL_MS * 5);
    expect(mockGetRiderOrders.mock.calls.length).toBe(start);

    await setAppState("active");
    expect(mockGetRiderOrders.mock.calls.length).toBe(start + 1);

    await act(async () => tree.unmount());
  });

  it("stops polling when the screen loses focus", async () => {
    const tree = await mount();
    await act(async () => tree.unmount());
    const start = mockGetRiderOrders.mock.calls.length;

    await tick(ORDER_POLL_MS * 5);
    await setAppState("active");
    expect(mockGetRiderOrders.mock.calls.length).toBe(start);
  });
});

describe("last drop celebration", () => {
  const address = { street: "", barangay: "", city: "", province: "", latitude: 14, longitude: 121 };
  const activeOrder = {
    orderId: 9,
    orderNumber: "SG-9",
    status: "to_pickup",
    shippingFee: 40,
    pickup: { address, farmerName: "Farm" },
    delivery: { address, buyerName: "Buyer", buyerPhone: "", noteToRider: "" },
  };

  async function homeAfterDrop(orders: unknown[]) {
    mockParams = { delivered: "1" };
    mockGetRiderOrders.mockImplementation(async () => orders);
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<HomeScreen />);
    });
    await flush();
    const shown = tree.root
      .findAll((n) => typeof n.props.children === "string")
      .some((n) => n.props.children === "Last drop done!");
    await act(async () => tree.unmount());
    mockParams = {};
    mockGetRiderOrders.mockImplementation(async () => []);
    return shown;
  }

  it("celebrates when the rider comes back from a drop with nothing left to deliver", async () => {
    expect(await homeAfterDrop([])).toBe(true);
    expect(mockRouter.setParams).toHaveBeenCalledWith({ delivered: undefined });
  }, 20000);

  it("stays quiet while another delivery is still active", async () => {
    expect(await homeAfterDrop([activeOrder])).toBe(false);
  }, 20000);
});

describe("buyer details on the order card (RID-67)", () => {
  const order = (status: string, coordinatesMissing = false) => ({
    orderId: 9,
    orderNumber: "SG-9",
    status,
    shippingFee: 40,
    pickup: { farmerName: "Farm", address: { street: "Purok 3", barangay: "", city: "", province: "", latitude: 14, longitude: 121 } },
    delivery: {
      buyerName: "Test Buyer",
      buyerPhone: "BUYER-PHONE",
      noteToRider: "Blue gate",
      address: {
        street: "123 Mabini St", barangay: "San Agustin", city: "San Fernando", province: "Pampanga",
        latitude: 15, longitude: 120, coordinatesMissing,
      },
    },
  });

  async function homeText(orders: unknown[]) {
    mockLocation = { latitude: 14, longitude: 121 };
    mockMap.mockClear();
    mockGetRiderOrders.mockImplementation(async () => orders);
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<HomeScreen />);
    });
    await flush();
    const text = tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join("")).join("\n");
    await act(async () => tree.unmount());
    mockLocation = null;
    mockGetRiderOrders.mockImplementation(async () => []);
    return text;
  }

  it("shows only the name and area before accept, and no drop-off distance", async () => {
    const text = await homeText([order("searching")]);
    for (const value of ["BUYER-PHONE", "123 Mabini", "Blue gate", "map pin not set", "15.0 km away"]) {
      expect(text).not.toContain(value);
    }
    expect(text).toContain("Test Buyer");
    expect(text).toContain("San Agustin, San Fernando, Pampanga");
    expect(text).toContain("You see the farm’s address and phone after you accept, and the buyer’s after pickup.");
    expect(text).toContain("About 14 km away");
    expect(text).toContain("Circles show the approximate area of farms with waiting orders.");
  }, 20000);

  it("shows the name and area, and the farm on the map, until the pickup (RID-71)", async () => {
    const text = await homeText([order("accepted", true)]);
    for (const value of ["BUYER-PHONE", "123 Mabini", "Blue gate", "map pin not set"]) expect(text).not.toContain(value);
    expect(text).toContain("San Agustin, San Fernando, Pampanga");
    expect(text).toContain("You see the buyer’s address and phone after pickup.");
    expect(text).not.toContain("approximate");
    expect(mockMap.mock.lastCall?.[0]).toMatchObject({ destination: { latitude: 14, longitude: 121 }, destinationType: "pickup" });
  }, 20000);

  it("shows everything on the rider's own order after pickup", async () => {
    const text = await homeText([order("to_delivery")]);
    for (const value of ["BUYER-PHONE", "123 Mabini St, San Agustin", "Blue gate", "15.0 km away"]) {
      expect(text).toContain(value);
    }
    expect(mockMap.mock.lastCall?.[0].destination).toEqual({ latitude: 15, longitude: 120 });
  }, 20000);

  // A pin removed while Home is hidden comes back on Android, so only a new map is sure to have none.
  it("opens a new map when the stop changes and when the order ends (RID-78)", async () => {
    let orders = [order("accepted")];
    mockGetRiderOrders.mockImplementation(async () => orders);
    let tree!: ReturnType<typeof create>;
    await act(async () => {
      tree = create(<HomeScreen />);
    });
    await flush();
    const refetch = async (next: typeof orders) => {
      orders = next;
      mockMapClosed.mockClear();
      await act(async () => tree.root.findByType(ScrollView).props.refreshControl.props.onRefresh());
      await flush();
      return mockMapClosed.mock.calls.length;
    };
    expect(await refetch([order("to_pickup")])).toBe(0);
    expect(await refetch([order("picked_up")])).toBe(1);
    expect(await refetch([])).toBe(1);
    expect(mockMap.mock.lastCall?.[0].destination).toBeNull();
    await act(async () => tree.unmount());
    mockGetRiderOrders.mockImplementation(async () => []);
  }, 20000);

  it("never draws a placeholder as the buyer's pin", async () => {
    await homeText([order("to_delivery", true)]);
    expect(mockMap.mock.lastCall?.[0].destination).toBeNull();
  }, 20000);
});
