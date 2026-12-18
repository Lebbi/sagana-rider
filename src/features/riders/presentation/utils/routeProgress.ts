import type { GeoPoint, RouteResponse } from "@/types/maps";

export interface RouteProgress {
  /** Step the rider is driving on. Its end is where the next maneuver happens. */
  stepIndex: number;
  /** Metres to the end of that step, i.e. to the next maneuver. */
  distanceToManeuver: number;
  /** Metres left on the route. */
  remainingDistance: number;
  /** Seconds left, scaled from the route's own duration. */
  remainingSeconds: number;
}

const EARTH_RADIUS = 6371000;
// GPS rarely lands exactly on the route's last point; this close counts as arrived.
const ARRIVED_WITHIN = 30;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Local flat projection in metres around `origin`; accurate enough for a few km. */
function toXY(p: GeoPoint, origin: GeoPoint): [number, number] {
  const x = toRad(p.longitude - origin.longitude) * Math.cos(toRad(origin.latitude)) * EARTH_RADIUS;
  const y = toRad(p.latitude - origin.latitude) * EARTH_RADIUS;
  return [x, y];
}

/**
 * Where the rider is along the route: projects the GPS point onto the nearest
 * polyline segment, then maps metres travelled onto the steps' distances.
 * shortcut: nearest segment wins, so a route that doubles back on itself can
 * jump ahead; track the last index if riders report that.
 */
export function routeProgress(route: RouteResponse, position: GeoPoint): RouteProgress | null {
  const line = route.polyline;
  if (!line?.length || !route.steps?.length) return null;

  let travelled = 0;
  let lineLength = 0;
  let best = Infinity;
  const [px, py] = toXY(position, line[0]);
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, ay] = toXY(line[i], line[0]);
    const [bx, by] = toXY(line[i + 1], line[0]);
    const dx = bx - ax;
    const dy = by - ay;
    const segLength = Math.hypot(dx, dy);
    const t = segLength ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / segLength ** 2)) : 0;
    const gap = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (gap < best) {
      best = gap;
      travelled = lineLength + t * segLength;
    }
    lineLength += segLength;
  }
  const fraction = lineLength > 0 ? travelled / lineLength : 0;

  // Step distances come from the router and rarely sum exactly to the drawn line.
  const stepsTotal = route.steps.reduce((sum, s) => sum + (s.distance || 0), 0);
  const along = fraction * stepsTotal;
  let stepIndex = route.steps.length - 1;
  let stepEnd = stepsTotal;
  let cumulative = 0;
  for (let i = 0; i < route.steps.length; i++) {
    cumulative += route.steps[i].distance || 0;
    if (cumulative > along) {
      stepIndex = i;
      stepEnd = cumulative;
      break;
    }
  }

  const remainingDistance = Math.max(0, route.totalDistance * (1 - fraction));
  if (remainingDistance < ARRIVED_WITHIN) {
    stepIndex = route.steps.length - 1;
    stepEnd = along;
  }

  return {
    stepIndex,
    distanceToManeuver: Math.max(0, stepEnd - along),
    remainingDistance,
    remainingSeconds: Math.max(0, route.totalDuration * (1 - fraction)),
  };
}

/** "50 m", "250 m", "1.2 km", "12 km": rounded so the number doesn't flicker every GPS tick. */
export function formatDistance(metres: number): string {
  const m = Math.max(0, metres);
  if (m < 100) return `${Math.round(m / 10) * 10} m`;
  if (m < 950) return `${Math.round(m / 50) * 50} m`;
  if (m < 9950) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000)} km`;
}

/** Share of the trip done, against the first route's length so a reroute doesn't reset the bar. */
export function tripFraction(remainingDistance: number, startDistance: number): number {
  if (!(startDistance > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - remainingDistance / startDistance));
}
