import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { Platform } from "react-native";

// About 5 km/h. Below it the GPS course is noise, so the compass decides.
const MOVING_SPEED = 1.5;
// Compass readings jitter by a few degrees; turning the camera for each one makes the map swim.
const COMPASS_STEP = 10;

export function isMoving(course: number | null, speed: number | null): boolean {
  return course != null && course >= 0 && (speed ?? 0) >= MOVING_SPEED;
}

export function pickCameraHeading(
  course: number | null,
  speed: number | null,
  compass: number | null,
): number {
  if (isMoving(course, speed)) return course!;
  return compass ?? 0;
}

/**
 * Half-width of the rider's direction beam in degrees (RID-43): narrow when the
 * direction is trustworthy, wide when the compass needs calibrating.
 * Android reports calibration as 0 (none) to 3 (high); iOS reports error in degrees.
 */
export function beamHalfAngle(
  accuracy: number | null,
  moving: boolean,
  os: string = Platform.OS,
): number {
  if (moving) return 12; // GPS course, not the compass
  if (accuracy == null || accuracy < 0) return 60;
  if (os === "ios") return Math.max(12, Math.min(60, accuracy));
  return [60, 45, 30, 15][Math.max(0, Math.min(3, Math.round(accuracy)))];
}

export interface RiderHeading {
  /** Map heading for heading-up navigation, or null when it is off. */
  cameraHeading: number | null;
  /** Where the rider faces, for the arrow on the map. */
  arrowHeading: number;
  /** Beam half-width in degrees. */
  beamDegrees: number;
}

/** Compass + GPS course for the camera and the rider arrow, read while `active`. */
export function useCameraHeading(
  active: boolean,
  headingUp: boolean,
  course: number | null,
  speed: number | null,
): RiderHeading {
  const [compass, setCompass] = useState<{ heading: number; accuracy: number } | null>(null);

  useEffect(() => {
    if (!active) return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    Location.watchHeadingAsync(({ trueHeading, magHeading, accuracy }) => {
      const next = trueHeading >= 0 ? trueHeading : magHeading;
      setCompass((prev) =>
        prev == null || angleGap(prev.heading, next) >= COMPASS_STEP || prev.accuracy !== accuracy
          ? { heading: next, accuracy }
          : prev,
      );
    })
      .then((s) => {
        if (cancelled) s.remove();
        else sub = s;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [active]);

  const arrowHeading = pickCameraHeading(course, speed, compass?.heading ?? null);
  return {
    cameraHeading: headingUp ? arrowHeading : null,
    arrowHeading,
    beamDegrees: beamHalfAngle(compass?.accuracy ?? null, isMoving(course, speed)),
  };
}

function angleGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}
