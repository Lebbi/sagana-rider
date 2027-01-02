import { afterEach, describe, expect, it, jest } from "@jest/globals";
import type { ReactTestRenderer } from "react-test-renderer";

let mockMapsKey = "";
let mockHasGoogle = true;
const mockAnimateCamera = jest.fn();
const mockFitToCoordinates = jest.fn();
const mockAnimateToRegion = jest.fn();
let mockMapProps: { mapPadding?: unknown; initialRegion?: unknown; onMapReady?: () => void } = {};

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return { extra: { googleMapsApiKey: mockMapsKey } };
    },
  },
}));
jest.mock("react-native-maps", () => {
  const R = require("react");
  const MapView = R.forwardRef(
    ({ children, ...props }: { children: unknown }, ref: unknown) => {
      mockMapProps = props;
      R.useImperativeHandle(ref, () => ({
        fitToCoordinates: mockFitToCoordinates,
        animateToRegion: mockAnimateToRegion,
        animateCamera: mockAnimateCamera,
      }));
      return children;
    },
  );
  return {
    __esModule: true,
    default: MapView,
    Circle: "Circle",
    Marker: "Marker",
    Polyline: "Polyline",
    PROVIDER_DEFAULT: null,
  };
});
jest.mock(
  "@/features/riders/presentation/components/SimpleMapFallback",
  () => ({
    __esModule: true,
    default: () => null,
  }),
);
jest.mock(
  "@/features/riders/presentation/components/RiderNavigationWebView",
  () => ({
    __esModule: true,
    default: "RiderNavigationWebView",
  }),
);
jest.mock("@/lib/googleServices", () => ({
  get hasGoogleServices() {
    return mockHasGoogle;
  },
}));
jest.mock("@/hooks/useColors", () => ({ useColors: () => ({}) }));
jest.mock("@/constants/IconTheme", () => ({ MaterialIcons: "Icon" }));
jest.mock("@/lib/i18n", () => ({ useT: () => (key: string) => key }));
jest.mock("@/lib/mapTiles", () => ({
  DEFAULT_MAP_CENTER: { latitude: 15, longitude: 120 },
}));

const farmer = { latitude: 15.03, longitude: 120.69 };
const buyer = { latitude: 15.05, longitude: 120.7 };

// The map picks Google Maps or tiles when its module loads, so each case loads a fresh copy.
function renderMap(props: Record<string, unknown> = {}) {
  let tree!: ReactTestRenderer;
  let rerender!: (next: Record<string, unknown>) => void;
  let mapReady!: () => void;
  let layout!: (width: number, height: number) => void;
  jest.isolateModules(() => {
    const { act, create } = require("react-test-renderer");
    const NativeMapView = require("../NativeMapView").default;
    const el = (p: Record<string, unknown>) => (
      <NativeMapView
        route={null}
        riderLocation={null}
        riderHeading={null}
        destination={buyer}
        destinationType="delivery"
        extraStops={[{ point: farmer, type: "pickup" }]}
        isDarkMode={false}
        {...p}
      />
    );
    act(() => {
      tree = create(el(props));
    });
    rerender = (next) => act(() => tree.update(el(next)));
    mapReady = () => act(() => mockMapProps.onMapReady?.());
    layout = (width, height) =>
      act(() =>
        tree.root
          .find((n) => (n.type as unknown) === "View" && n.props.testID === "map-frame")
          .props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }),
      );
  });
  return Object.assign(tree, { rerender, mapReady, layout });
}

const pinIcons = (tree: ReactTestRenderer) =>
  tree.root
    .findAll((n) => (n.type as unknown) === "Icon")
    .map((n) => n.props.name)
    .sort();

const circles = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => (n.type as unknown) === "Circle").map((n) => n.props.center);
const tileAreas = (tree: ReactTestRenderer) =>
  tree.root.findAll((n) => typeof n.type === "string" && n.props.testID === "farm-area").length;

describe("NativeMapView on a phone", () => {
  afterEach(() => {
    mockHasGoogle = true;
  });

  it("shows the farmer pin beside the buyer pin on Google Maps", () => {
    mockMapsKey = "key";
    const tree = renderMap();
    expect(
      tree.root.findAll((n) => (n.type as unknown) === "Marker"),
    ).toHaveLength(2);
    expect(pinIcons(tree)).toEqual(["home", "warehouse"]);
  });

  it("shows the farmer pin beside the buyer pin on the keyless tile map", () => {
    mockMapsKey = "";
    expect(pinIcons(renderMap())).toEqual(["home", "warehouse"]);
  });

  const nearOrder = { latitude: 15.052, longitude: 120.701 };
  const farOrder = { latitude: 16.4, longitude: 120.6 };

  it("shows available-order pins only inside the visible area on Google Maps", () => {
    mockMapsKey = "key";
    const tree = renderMap({
      extraStops: undefined,
      areaPins: [nearOrder, farOrder],
    });
    expect(circles(tree)).toEqual([nearOrder]);
    expect(pinIcons(tree)).toEqual(["home"]);
  });

  it("draws a waiting order's farm as an area, never as a pin (RID-72)", () => {
    const area = { destination: farmer, destinationType: "area", extraStops: undefined };
    mockMapsKey = "key";
    const google = renderMap(area);
    expect(circles(google)).toEqual([farmer]);
    expect(pinIcons(google)).toEqual([]);

    mockMapsKey = "";
    const tiles = renderMap(area);
    expect(tileAreas(tiles)).toBe(1);
    expect(pinIcons(tiles)).toEqual([]);
  });

  it("shows available-order pins only inside the visible area on the keyless tile map", () => {
    mockMapsKey = "";
    const tree = renderMap({
      extraStops: undefined,
      areaPins: [nearOrder, farOrder],
    });
    expect(tileAreas(tree)).toBe(1);
    expect(pinIcons(tree)).toEqual(["home"]);
  });

  const rider = { latitude: 15.04, longitude: 120.695 };

  it("moves the camera only while the map is ready and has a size, then catches up (RID-76)", () => {
    mockMapsKey = "key";
    [mockAnimateCamera, mockFitToCoordinates, mockAnimateToRegion].forEach((fn) => fn.mockClear());
    const map = renderMap();
    map.rerender({ riderLocation: rider });
    map.mapReady();
    map.layout(0, 0);
    map.rerender({ riderLocation: { ...rider } });
    // These crash Android when Google's map has no size, whatever size the app knows of.
    expect(mockFitToCoordinates).not.toHaveBeenCalled();
    expect(mockAnimateToRegion).not.toHaveBeenCalled();
    expect(mockMapProps.initialRegion).toBeUndefined();
    expect(mockAnimateCamera).not.toHaveBeenCalled();

    map.layout(360, 640);
    expect(mockAnimateCamera).toHaveBeenCalledTimes(1);
    expect(mockAnimateCamera).toHaveBeenLastCalledWith(
      expect.objectContaining({ center: { latitude: expect.closeTo(15.04, 3), longitude: expect.closeTo(120.695, 5) }, heading: 0, pitch: 0 }),
      { duration: 500 },
    );

    // Back to no size, for example while the screen is hidden: hold, then show the newest position.
    map.layout(360, 0);
    const moved = { latitude: 15.09, longitude: 120.695 };
    map.rerender({ riderLocation: moved, followRider: true });
    expect(mockAnimateCamera).toHaveBeenCalledTimes(1);
    map.layout(360, 640);
    expect(mockAnimateCamera).toHaveBeenLastCalledWith({ center: moved, zoom: 17, heading: 0, pitch: 0 }, { duration: 500 });
  });

  it("moves the fitted points up when something covers the map's lower edge (RID-77)", () => {
    mockMapsKey = "key";
    mockAnimateCamera.mockClear();
    const map = renderMap({ riderLocation: rider });
    map.layout(360, 192);
    map.mapReady();
    map.rerender({ riderLocation: rider, coveredBottom: 74 });
    const [free, covered] = mockAnimateCamera.mock.calls.map(
      ([camera]) => camera as { center: { latitude: number }; zoom: number },
    );
    expect(covered.center.latitude).toBeLessThan(free.center.latitude);
    expect(covered.zoom).toBeLessThan(free.zoom);
  });

  it("waits for the map to be ready when the size comes first (RID-76)", () => {
    mockMapsKey = "key";
    mockAnimateCamera.mockClear();
    const map = renderMap({ riderLocation: rider });
    map.layout(360, 640);
    expect(mockAnimateCamera).not.toHaveBeenCalled();
    map.mapReady();
    expect(mockAnimateCamera).toHaveBeenCalledTimes(1);
  });

  it("turns and tilts the map to the rider's heading, and goes back to north up for the route", () => {
    mockMapsKey = "key";
    const map = renderMap({ riderLocation: rider, followRider: true, heading: 90 });
    map.layout(360, 640);
    map.mapReady();
    expect(mockAnimateCamera).toHaveBeenLastCalledWith(
      { center: rider, zoom: 18, heading: 90, pitch: 50 },
      { duration: 500 },
    );

    map.rerender({ riderLocation: rider, followRider: false, heading: null });
    expect(mockAnimateCamera).toHaveBeenLastCalledWith(expect.objectContaining({ heading: 0, pitch: 0 }), { duration: 500 });
  });

  it("sends the map padding only once the Google map is ready (RID-74)", () => {
    mockMapsKey = "key";
    const rider = { latitude: 15.04, longitude: 120.695 };
    const following = { riderLocation: rider, followRider: true };
    const map = renderMap({ ...following, followPadding: { top: 100, bottom: 200 } });
    map.rerender({ ...following, followPadding: { top: 240, bottom: 200 } });
    expect(mockMapProps.mapPadding).toBeUndefined();

    map.mapReady();
    expect(mockMapProps.mapPadding).toEqual({ top: 240, bottom: 200, left: 0, right: 0 });
  });

  it("uses the Leaflet map with the farm stop on a phone without Google services", () => {
    mockMapsKey = "key";
    mockHasGoogle = false;
    const rider = { latitude: 15.04, longitude: 120.695 };
    const tree = renderMap({ riderLocation: rider });
    expect(tree.root.findAll((n) => (n.type as unknown) === "Marker")).toHaveLength(0);
    const leaflet = tree.root.findByType("RiderNavigationWebView" as never);
    expect(leaflet.props).toMatchObject({
      destination: buyer,
      riderLocation: rider,
      extraStops: [{ point: farmer, type: "pickup" }],
    });
  });

  it("uses the tile grid with pins for the orders map on a phone without Google services", () => {
    mockMapsKey = "key";
    mockHasGoogle = false;
    const tree = renderMap({ extraStops: undefined, areaPins: [nearOrder, farOrder] });
    expect(tree.root.findAll((n) => (n.type as unknown) === "RiderNavigationWebView")).toHaveLength(0);
    expect(tree.root.findAll((n) => (n.type as unknown) === "Marker")).toHaveLength(0);
    expect(tileAreas(tree)).toBe(1);
    expect(pinIcons(tree)).toEqual(["home"]);
  });
});
