import type { GeoPoint } from "@/types/maps";

export type MapSize = { width: number; height: number };

/** About a street; also the zoom when every point is the same. */
const MAX_FIT_ZOOM = 18;

const mercatorX = (longitude: number) => (longitude + 180) / 360;
const mercatorY = (latitude: number) => {
  const sin = Math.sin((latitude * Math.PI) / 180);
  return 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
};

/**
 * Centre and Google zoom that show every point, with `padding` free on each side (dp,
 * at most a quarter of that side, so a short map still zooms in). `bottom` is the height of
 * something that covers the map's lower edge; the points stay above it (RID-77).
 * Replaces react-native-maps' fitToCoordinates and animateToRegion, which crash the
 * whole app on Android while Google's map has no size (RID-76).
 * shortcut: Google zoom only, Apple Maps needs `altitude`; add it if an iPhone app ships (APP-124).
 */
export function fitCamera(
  points: GeoPoint[],
  size: MapSize,
  padding: { x: number; y: number; bottom?: number } = { x: 0, y: 0 },
): { center: GeoPoint; zoom: number } {
  const xs = points.map((p) => mercatorX(p.longitude));
  const ys = points.map((p) => mercatorY(p.latitude));
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  const padX = Math.min(padding.x, size.width / 4);
  const padTop = Math.min(padding.y, size.height / 4);
  const padBottom = Math.max(padTop, Math.min(padding.bottom ?? 0, size.height / 2));
  // At zoom z the world is 256 * 2^z dp wide.
  const zoomFor = (free: number, span: number) => Math.log2(free / (256 * span));
  const zoom = Math.min(
    MAX_FIT_ZOOM,
    zoomFor(size.width - 2 * padX, right - left),
    zoomFor(size.height - padTop - padBottom, bottom - top),
  );
  // More space below than above moves the map's own centre down, so the points move up.
  const middle = (top + bottom) / 2 + (padBottom - padTop) / 2 / (256 * 2 ** zoom);

  return {
    center: {
      latitude: (Math.atan(Math.sinh(Math.PI * (1 - 2 * middle))) * 180) / Math.PI,
      longitude: ((left + right) / 2) * 360 - 180,
    },
    zoom,
  };
}
