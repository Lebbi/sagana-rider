import { expect, it, jest } from "@jest/globals";
import React from "react";
import { AccessibilityInfo, Modal, ScrollView, StyleSheet } from "react-native";
import { act, create, type ReactTestInstance, type ReactTestRenderer } from "react-test-renderer";

import OrderPreviewSheet from "../OrderPreviewSheet";
import type { RiderOrder } from "@/types/maps";
import { setLanguage } from "@/lib/i18n";

// The app starts in Tagalog; these tests read the English text.
setLanguage("en");

jest.mock("@/features/riders/presentation/components/NativeMapView", () => ({ __esModule: true, default: "RiderMap" }));
jest.mock("@/features/riders/presentation/components/MapboxAttribution", () => ({ __esModule: true, default: "MapboxCredit" }));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: () => Promise.resolve(null),
  setItem: () => Promise.resolve(),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 0, left: 0, right: 0 }) }));

const address = { street: "", barangay: "Sample", city: "Sample City", coordinatesMissing: true };
const order = {
  orderId: 1,
  orderNumber: "TEST-1",
  status: "searching",
  shippingFee: 50,
  pickup: {
    farmerName: "Sample Garden",
    address,
    items: ["Kangkong", "Eggplant", "Squash", "Okra"].map((productName, i) => ({
      productId: i,
      productName,
      quantity: 1,
      unit: "kg",
    })),
  },
  delivery: { buyerName: "Sample Buyer", address },
} as unknown as RiderOrder;

it("keeps room for the map and keeps Accept in reach when the text is large (RID-76)", async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <OrderPreviewSheet order={order} riderLocation={null} accepting={false} onAccept={() => {}} onClose={() => {}} />,
    );
  });
  const scrolls = tree.root.findAllByType(ScrollView);
  expect(scrolls).toHaveLength(1);
  const inScroll = (match: (n: ReactTestInstance) => boolean) => scrolls[0].findAll(match).length > 0;
  const accept = (n: ReactTestInstance) => n.props.accessibilityLabel === "Accept this delivery";

  // The long text scrolls; the button stays below it, outside the scrolling part.
  expect(inScroll((n) => n.props.children === "Sample Garden")).toBe(true);
  expect(inScroll((n) => String(n.props.children).includes("Okra"))).toBe(true);
  expect(inScroll(accept)).toBe(false);
  expect(tree.root.findAll(accept).length).toBeGreaterThan(0);

  let panel: ReactTestInstance | null = scrolls[0].parent;
  while (panel && !StyleSheet.flatten(panel.props.style)?.maxHeight) panel = panel.parent;
  expect(StyleSheet.flatten(panel?.props.style)).toMatchObject({ maxHeight: "70%" });
  await act(async () => tree.unmount());
}, 20000);

it("tells the map how much the credit covers, also when large text makes it taller (RID-77)", async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <OrderPreviewSheet order={order} riderLocation={null} accepting={false} onAccept={() => {}} onClose={() => {}} />,
    );
  });
  const ofType = (name: string) => tree.root.find((n) => (n.type as unknown) === name);
  let box = ofType("MapboxCredit").parent;
  while (box && !box.props.onLayout) box = box.parent;
  await act(async () => box?.props.onLayout({ nativeEvent: { layout: { height: 60 } } }));
  // 24 dp below the credit, the credit itself, and a 6 dp gap.
  expect(StyleSheet.flatten(box?.props.style)).toMatchObject({ bottom: 24 });
  expect(ofType("RiderMap").props).toMatchObject({ coveredBottom: 90, sideRoom: 84 });
  await act(async () => tree.unmount());
}, 20000);

// Android rebuilds the whole dialog when this prop changes, and the map in it stops following the app.
it("never changes the dialog's animation while the preview is open (RID-77)", async () => {
  let answer!: (reduceMotion: boolean) => void;
  const setting = jest
    .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <OrderPreviewSheet order={order} riderLocation={null} accepting={false} onAccept={() => {}} onClose={() => {}} />,
    );
  });
  const opened = tree.root.findByType(Modal).props.animationType;
  await act(async () => answer(true));
  expect(tree.root.findByType(Modal).props.animationType).toBe(opened);
  await act(async () => tree.unmount());
  setting.mockRestore();
}, 20000);
