import { beforeEach, expect, it, jest } from "@jest/globals";
import React from "react";
import { AppState, Linking } from "react-native";

import { setLanguage } from "@/lib/i18n";
import { UpdateGate } from "../UpdateGate";

const LINK = "https://example.com/sagana.apk";
let mockPath = "/tabs";
const mockCheck = jest.fn<(app: string) => Promise<string | null>>();
let mockUser: { id: number } | null = { id: 1 };
const mockOrders = jest.fn<() => Promise<{ status: string }[]>>();
const mockSetOpen = jest.fn();

// Only the parts used: loading all of react-native can outlast the test timeout on a slow PC.
jest.mock("react-native", () => ({
  Alert: { alert: jest.fn() },
  AppState: { addEventListener: jest.fn() },
  BackHandler: { exitApp: jest.fn() },
  Linking: { openURL: jest.fn() },
  Modal: "Modal",
  Platform: { OS: "android" },
  ScrollView: "ScrollView",
  StyleSheet: { create: (s: unknown) => s },
  Text: "Text",
}));
jest.mock("@/components/ui/SaganaPressable", () => ({ SaganaPressable: "Pressable" }));
jest.mock("@/hooks/useColors", () => ({ useColors: () => ({}) }));
jest.mock("expo-router", () => ({ usePathname: () => mockPath }));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("@/constants/IconTheme", () => ({ MaterialIcons: () => null }));
jest.mock("@/context/UserContext", () => ({ useUser: () => ({ user: mockUser }) }));
jest.mock("@/context/AutoAcceptContext", () => ({ ACTIVE_STATUSES: ["accepted", "picked_up"] }));
jest.mock("@/lib/riderOrdersApi", () => ({ getRiderOrders: () => mockOrders() }));
jest.mock("@/lib/appVersion", () => ({
  checkForRequiredUpdate: (app: string) => mockCheck(app),
  setUpdateScreenOpen: (open: boolean) => mockSetOpen(open),
  installedVersion: "1.0.0",
  shortUpdateId: null,
}));

const { act, create } = require("react-test-renderer");

let onAppState: (state: string) => void = () => {};
const remove = jest.fn();
jest.spyOn(AppState, "addEventListener").mockImplementation(((_event: string, listener: never) => {
  onAppState = listener;
  return { remove };
}) as never);

const button = (tree: any) => tree.root.findAll((n: any) => n.props.accessibilityRole === "button" && n.props.onPress)[0];
const isShown = (tree: any) => button(tree) !== undefined;
const settle = () => act(async () => {});

let tree: any;
async function open() {
  act(() => {
    tree = create(<UpdateGate />);
  });
  await settle();
}
async function goTo(path: string) {
  mockPath = path;
  act(() => tree.update(<UpdateGate />));
  await settle();
}
const comeBack = () => act(async () => onAppState("active"));

beforeEach(() => {
  setLanguage("tl");
  mockPath = "/tabs";
  mockCheck.mockReset().mockResolvedValue(LINK);
  mockUser = { id: 1 };
  mockOrders.mockReset().mockResolvedValue([{ status: "delivered" }, { status: "searching" }]);
  mockSetOpen.mockClear();
});

it("shows nothing while the check runs, then the screen in the chosen language, and opens the link", async () => {
  let answer: (link: string) => void = () => {};
  mockCheck.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await open();
  expect(tree.toJSON()).toBeNull();

  await act(async () => answer(LINK));
  expect(mockCheck).toHaveBeenCalledWith("rider");
  expect(button(tree).props.accessibilityLabel).toBe("I-download ang update");
  act(() => setLanguage("en"));
  expect(button(tree).props.accessibilityLabel).toBe("Download the update");

  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true as never);
  await act(async () => button(tree).props.onPress());
  expect(openURL).toHaveBeenCalledWith(LINK);
});

it("lets the user in when no update is needed or the check failed", async () => {
  mockCheck.mockResolvedValue(null);
  await open();
  expect(tree.toJSON()).toBeNull();
});

it("checks again when the app comes back, and goes away once the minimum is undone", async () => {
  mockCheck.mockResolvedValue(null);
  await open();
  mockCheck.mockResolvedValue(LINK);
  await comeBack();
  expect(isShown(tree)).toBe(true);
  mockCheck.mockResolvedValue(null);
  await comeBack();
  expect(isShown(tree)).toBe(false);
});

it.each(["/tabs/ActiveDeliveryPage", "/tabs/DeliveryChatPage", "/register"])("never covers %s, and waits for home", async (path) => {
  mockPath = path;
  await open();
  expect(mockCheck).not.toHaveBeenCalled();
  expect(isShown(tree)).toBe(false);
  await goTo("/tabs");
  expect(isShown(tree)).toBe(true);
});

it("stays away when the user left home before the answer came", async () => {
  let answer: (link: string) => void = () => {};
  mockCheck.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await open();
  await goTo("/tabs/ActiveDeliveryPage");
  await act(async () => answer(LINK));
  expect(isShown(tree)).toBe(false);
});

it("waits on Home while a delivery is under way, then shows once it is done", async () => {
  mockOrders.mockResolvedValue([{ status: "searching" }, { status: "picked_up" }]);
  await open();
  await comeBack();
  expect(isShown(tree)).toBe(false);

  await goTo("/tabs/ActiveDeliveryPage");
  mockOrders.mockResolvedValue([{ status: "delivered" }]);
  await goTo("/tabs");
  expect(isShown(tree)).toBe(true);
});

it("lets the rider in when the orders can't be read", async () => {
  mockOrders.mockRejectedValue(new Error("offline"));
  await open();
  expect(isShown(tree)).toBe(false);
});

it("shows on login without asking for orders", async () => {
  mockUser = null;
  mockPath = "/login";
  await open();
  expect(isShown(tree)).toBe(true);
  expect(mockOrders).not.toHaveBeenCalled();
});

it("tells auto-accept while it is open", async () => {
  await open();
  expect(mockSetOpen).toHaveBeenLastCalledWith(true);
  await goTo("/tabs/RiderProfile");
  expect(mockSetOpen).toHaveBeenLastCalledWith(false);
});
