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
 * at most a quarter of that side, so a short map still zooms in).
 * Replaces react-native-maps' fitToCoordinates and animateToRegion, which crash the
 * whole app on Android while Google's map has no size (RID-76).
 * shortcut: Google zoom only, Apple Maps needs `altitude`; add it if an iPhone app ships (APP-124).
 */
export function fitCamera(
  points: GeoPoint[],
  size: MapSize,
  padding: { x: number; y: number } = { x: 0, y: 0 },
): { center: GeoPoint; zoom: number } {
  const xs = points.map((p) => mercatorX(p.longitude));
  const ys = points.map((p) => mercatorY(p.latitude));
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  // At zoom z the world is 256 * 2^z dp wide.
  const zoomFor = (side: number, pad: number, span: number) =>
    Math.log2((side - 2 * Math.min(pad, side / 4)) / (256 * span));

  return {
    center: {
      latitude: (Math.atan(Math.sinh(Math.PI * (1 - (top + bottom)))) * 180) / Math.PI,
      longitude: ((left + right) / 2) * 360 - 180,
    },
    zoom: Math.min(
      MAX_FIT_ZOOM,
      zoomFor(size.width, padding.x, right - left),
      zoomFor(size.height, padding.y, bottom - top),
    ),
  };
}
