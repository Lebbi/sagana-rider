/**
 * src/features/riders/presentation/hooks/useRiderNavigation.ts
 *
 * The brain of the rider navigation experience.
 * Manages GPS tracking, route fetching, snap-to-road, step tracking,
 * voice triggers, auto-reroute, and location broadcasting.
 *
 * @see docs/maps-implementation-plan.md
 */

import { broadcastRiderLocation } from "@/lib/riderOrdersApi";
import { getDirections } from "@/lib/routingApi";
import { routeProgress, tripFraction } from "@/features/riders/presentation/utils/routeProgress";
import type { GeoPoint, RouteResponse, RouteStep } from "@/types/maps";
import * as Location from "expo-location";
import { getCurrentPositionAsync, watchPositionAsync } from "@/lib/googleServices";
import { useCallback, useEffect, useRef, useState } from "react";

// ============================================================
// Types
// ============================================================

export interface UseRiderNavigationParams {
  orderId: number;
  /** null while there is no real pin to go to. */
  destination: GeoPoint | null;
  destinationType: "pickup" | "delivery";
}

export interface UseRiderNavigationReturn {
  // GPS
  riderLocation: GeoPoint | null;
  riderHeading: number | null;
  /** Metres per second from GPS, null when the phone gives none. */
  riderSpeed: number | null;
  gpsAccuracy: number | null;
  gpsPermissionGranted: boolean;
  locationStatus: "idle" | "requesting" | "granted" | "denied" | "failed";

  // Route
  route: RouteResponse | null;
  currentStep: RouteStep | null;
  nextStep: RouteStep | null;
  distanceToNextStep: number; // meters
  etaMinutes: number;
  /** Metres left on the route; 0 before a route and GPS fix exist. */
  remainingDistance: number;
  /** 0 to 1, measured against the first route to this destination. */
  tripProgress: number;
  isRerouting: boolean;
  isLoadingRoute: boolean;
  /** No route yet, or the rider is farther than the reroute threshold from it. */
  isOffRoute: boolean;

  // Actions
  startNavigation: () => void;
  stopNavigation: () => void;
  reroute: () => void;
}

// ============================================================
// Constants
// ============================================================

const GPS_UPDATE_INTERVAL = 3000; // 3 seconds
const REROUTE_THRESHOLD = 50; // meters off route before rerouting
// Each reroute is a billed directions call; GPS drift near the line must not repeat it every tick.
const REROUTE_COOLDOWN = 20000;
// A rider parked off the road (a farm yard) must not reroute again until they move.
const REROUTE_MIN_MOVE = 30;

// ============================================================
// Hook
// ============================================================

export function useRiderNavigation(
  params: UseRiderNavigationParams,
): UseRiderNavigationReturn {
  const { orderId, destination, destinationType } = params;

  const [riderLocation, setRiderLocation] = useState<GeoPoint | null>(null);
  const [riderHeading, setRiderHeading] = useState<number | null>(null);
  const [riderSpeed, setRiderSpeed] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsPermissionGranted, setGpsPermissionGranted] = useState(false);
  const [locationStatus, setLocationStatus] = useState<
    "idle" | "requesting" | "granted" | "denied" | "failed"
  >("idle");

  const [route, setRoute] = useState<RouteResponse | null>(null);
  // First route's length per destination, so the progress bar survives reroutes.
  const [startDistance, setStartDistance] = useState(0);
  const startKeyRef = useRef("");
  const [isRerouting, setIsRerouting] = useState(false);
  const [isLoadingRoute, setIsLoadingRoute] = useState(false);

  const locationSubscriptionRef = useRef<Location.LocationSubscription | null>(
    null,
  );
  const isNavigatingRef = useRef(false);
  const lastBroadcastRef = useRef(0);
  // Set when a phase switch happens before a GPS fix is available;
  // the next watch tick flushes it and re-fetches the Phase 2 route.
  const pendingRerouteRef = useRef(false);
  // The GPS watch callback outlives renders, so it reads the latest route and fetcher from refs.
  const routeRef = useRef<RouteResponse | null>(null);
  const fetchRouteRef = useRef<(origin: GeoPoint) => Promise<void>>(async () => {});
  const reroutingRef = useRef(false);
  const lastRerouteRef = useRef(0);
  const lastRouteOriginRef = useRef<GeoPoint | null>(null);

  // ----------------------------------------------------------
  // Request GPS permission
  // ----------------------------------------------------------

  const requestLocationPermission = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      const granted = status === "granted";
      setGpsPermissionGranted(granted);
      setLocationStatus(granted ? "requesting" : "denied");

      if (!granted && __DEV__) {
        console.warn("[useRiderNavigation] Location permission denied");
      }

      return granted;
    } catch (e) {
      if (__DEV__) {
        console.error("[useRiderNavigation] Error requesting permission:", e);
      }
      setLocationStatus("denied");
      return false;
    }
  }, []);

  // ----------------------------------------------------------
  // Fetch route from OSRM
  // ----------------------------------------------------------

  const fetchRoute = useCallback(
    async (origin: GeoPoint) => {
      if (!destination) return;
      lastRouteOriginRef.current = origin;
      setIsLoadingRoute(true);
      try {
        const response = await getDirections({
          origin,
          destination,
          mode: "driving",
        });
        setRoute(response);
        const key = `${orderId}:${destination.latitude},${destination.longitude}`;
        if (startKeyRef.current !== key) {
          startKeyRef.current = key;
          setStartDistance(response.totalDistance);
        }
      } catch (e: any) {
        // OSRM demo server is rate-limited and may return 502/503.
        // Non-blocking — the map still shows, just without a route line.
        if (__DEV__) {
          console.warn("[useRiderNavigation] Route fetch failed (non-blocking):", e?.response?.status ?? e?.message);
        }
      } finally {
        setIsLoadingRoute(false);
      }
    },
    [destination, orderId],
  );

  useEffect(() => {
    routeRef.current = route;
    fetchRouteRef.current = fetchRoute;
  }, [route, fetchRoute]);

  // ----------------------------------------------------------
  // Auto-reroute (called from the GPS watch, so refs only)
  // ----------------------------------------------------------

  const rerouteIfOff = useCallback((currentPos: GeoPoint) => {
    const current = routeRef.current;
    if (!current?.polyline?.length || reroutingRef.current) return;
    if (Date.now() - lastRerouteRef.current < REROUTE_COOLDOWN) return;
    const from = lastRouteOriginRef.current;
    if (from && haversineDistance(from, currentPos) < REROUTE_MIN_MOVE) return;
    if (distanceToPolyline(currentPos, current.polyline) <= REROUTE_THRESHOLD) return;
    lastRerouteRef.current = Date.now();
    reroutingRef.current = true;
    setIsRerouting(true);
    fetchRouteRef.current(currentPos).finally(() => {
      reroutingRef.current = false;
      setIsRerouting(false);
    });
  }, []);

  // ----------------------------------------------------------
  // Start GPS tracking + navigation
  // ----------------------------------------------------------

  const startNavigation = useCallback(async () => {
    const granted = await requestLocationPermission();
    if (!granted) return;

    isNavigatingRef.current = true;

    try {
      // Get initial position
      const initialPos = await getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
      });

      const initialLocation: GeoPoint = {
        latitude: initialPos.coords.latitude,
        longitude: initialPos.coords.longitude,
      };

      setRiderLocation(initialLocation);
      setRiderHeading(initialPos.coords.heading ?? null);
      setRiderSpeed(initialPos.coords.speed ?? null);
      setGpsAccuracy(initialPos.coords.accuracy ?? null);
      setLocationStatus("granted");

      lastBroadcastRef.current = Date.now();
      broadcastRiderLocation(
        orderId,
        initialLocation.latitude,
        initialLocation.longitude,
        initialPos.coords.heading ?? null,
        initialPos.coords.speed ?? null,
      ).catch(() => {
        // Silent fail — broadcasting is best-effort
      });

      // Fetch route to destination
      await fetchRoute(initialLocation);

      // Start watching position
      const subscription = await watchPositionAsync(
        {
          accuracy: Location.Accuracy.Highest,
          timeInterval: GPS_UPDATE_INTERVAL,
          // A rider waiting at the farm must keep reporting, or the buyer sees a stale pin.
          distanceInterval: 0,
        },
        (location) => {
          if (!isNavigatingRef.current) return;

          const newLocation: GeoPoint = {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          };

          setRiderLocation(newLocation);
          setRiderHeading(location.coords.heading ?? null);
          setRiderSpeed(location.coords.speed ?? null);
          setGpsAccuracy(location.coords.accuracy ?? null);

          // Flush a deferred phase-switch reroute once, then clear it.
          if (pendingRerouteRef.current) {
            pendingRerouteRef.current = false;
            fetchRouteRef.current(newLocation);
          }

          // Broadcast to backend (throttled)
          const now = Date.now();
          if (now - lastBroadcastRef.current >= GPS_UPDATE_INTERVAL) {
            lastBroadcastRef.current = now;
            broadcastRiderLocation(
              orderId,
              newLocation.latitude,
              newLocation.longitude,
              location.coords.heading ?? null,
              location.coords.speed ?? null,
            ).catch(() => {
              // Silent fail — broadcasting is best-effort
            });
          }

          rerouteIfOff(newLocation);
        },
      );

      locationSubscriptionRef.current = subscription;
    } catch (e) {
      if (__DEV__) {
        console.error("[useRiderNavigation] Error starting navigation:", e);
      }
      setLocationStatus("failed");
    }
  }, [requestLocationPermission, fetchRoute, rerouteIfOff, orderId]);

  // ----------------------------------------------------------
  // Stop navigation
  // ----------------------------------------------------------

  const stopNavigation = useCallback(() => {
    isNavigatingRef.current = false;
    if (locationSubscriptionRef.current) {
      locationSubscriptionRef.current.remove();
      locationSubscriptionRef.current = null;
    }
  }, []);

  // ----------------------------------------------------------
  // Manual reroute
  // ----------------------------------------------------------

  const reroute = useCallback(async () => {
    if (!riderLocation) return;
    setIsRerouting(true);
    await fetchRoute(riderLocation);
    setIsRerouting(false);
  }, [riderLocation, fetchRoute]);


  // ----------------------------------------------------------
  // Cleanup on unmount
  // ----------------------------------------------------------

  useEffect(() => {
    return () => {
      stopNavigation();
    };
  }, [stopNavigation]);

  // ----------------------------------------------------------
  // Re-fetch route when destination changes (phase switch)
  // ----------------------------------------------------------

  useEffect(() => {
    if (!isNavigatingRef.current) return;
    if (riderLocation) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- refetch on destination change; fetchRoute only sets loading flags
      fetchRoute(riderLocation);
    } else {
      // No fix yet — defer the re-fetch until the next watch tick
      // instead of dropping it (the effect deps do not list riderLocation).
      pendingRerouteRef.current = true;
    }
  }, [destination, destinationType]); // eslint-disable-line react-hooks/exhaustive-deps

  // ----------------------------------------------------------
  // Return
  // ----------------------------------------------------------

  const progress = route && riderLocation ? routeProgress(route, riderLocation) : null;
  const stepIndex = progress?.stepIndex ?? 0;
  const currentStep = route?.steps[stepIndex] ?? null;
  const nextStep = route?.steps[stepIndex + 1] ?? null;
  const distanceToNextStep = progress?.distanceToManeuver ?? currentStep?.distance ?? 0;
  const remainingDistance = progress?.remainingDistance ?? route?.totalDistance ?? 0;
  const etaMinutes = route
    ? Math.max(0, Math.ceil((progress?.remainingSeconds ?? route.totalDuration) / 60))
    : 0;
  const tripProgress = progress ? tripFraction(remainingDistance, startDistance) : 0;
  const isOffRoute =
    !route?.polyline?.length ||
    (!!riderLocation &&
      distanceToPolyline(riderLocation, route.polyline) > REROUTE_THRESHOLD);

  return {
    riderLocation,
    riderHeading,
    riderSpeed,
    gpsAccuracy,
    gpsPermissionGranted,
    locationStatus,
    route,
    currentStep,
    nextStep,
    distanceToNextStep,
    etaMinutes,
    remainingDistance,
    tripProgress,
    isRerouting,
    isLoadingRoute,
    isOffRoute,
    startNavigation,
    stopNavigation,
    reroute,
  };
}

// ============================================================
// Utility functions
// ============================================================

/**
 * Haversine distance between two GeoPoints in meters.
 */
function haversineDistance(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000; // Earth radius in meters
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));

  return R * c;
}

/**
 * Distance from a point to the nearest segment of a polyline (meters).
 */
function distanceToPolyline(point: GeoPoint, polyline: GeoPoint[]): number {
  if (polyline.length === 0) return Infinity;
  if (polyline.length === 1) return haversineDistance(point, polyline[0]);

  let minDist = Infinity;
  for (let i = 0; i < polyline.length - 1; i++) {
    const dist = distanceToSegment(point, polyline[i], polyline[i + 1]);
    if (dist < minDist) minDist = dist;
  }
  return minDist;
}

/**
 * Distance from a point to a line segment (meters).
 */
function distanceToSegment(
  point: GeoPoint,
  segStart: GeoPoint,
  segEnd: GeoPoint,
): number {
  // Approximate by projecting onto the segment
  const l2 =
    (segStart.latitude - segEnd.latitude) ** 2 +
    (segStart.longitude - segEnd.longitude) ** 2;
  if (l2 === 0) return haversineDistance(point, segStart);

  let t =
    ((point.latitude - segStart.latitude) *
      (segEnd.latitude - segStart.latitude) +
      (point.longitude - segStart.longitude) *
        (segEnd.longitude - segStart.longitude)) /
    l2;
  t = Math.max(0, Math.min(1, t));

  const projection: GeoPoint = {
    latitude: segStart.latitude + t * (segEnd.latitude - segStart.latitude),
    longitude: segStart.longitude + t * (segEnd.longitude - segStart.longitude),
  };

  return haversineDistance(point, projection);
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}
