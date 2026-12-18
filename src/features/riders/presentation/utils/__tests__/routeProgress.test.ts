import { describe, expect, it } from "@jest/globals";

import type { RouteResponse, RouteStep } from "@/types/maps";
import { formatDistance, routeProgress, tripFraction } from "../routeProgress";

// About 111 m per 0.001 degree of latitude; the route runs due north.
const at = (north: number) => ({ latitude: 15 + north / 111195, longitude: 120.6 });
const step = (distance: number, maneuver: RouteStep["maneuver"]): RouteStep => ({
  instruction: "",
  maneuver,
  distance,
  duration: distance / 10,
  name: "",
  startCoord: at(0),
  endCoord: at(0),
});

// depart 0 → 300 m, turn at 300 → 1000 m, arrive at 1000 m.
const route: RouteResponse = {
  polyline: [at(0), at(300), at(1000)],
  totalDistance: 1000,
  totalDuration: 100,
  steps: [step(300, "depart"), step(700, "turn-left"), step(0, "arrive")],
  legs: [],
};

describe("routeProgress", () => {
  it("starts on the first step with its whole length to go", () => {
    const p = routeProgress(route, at(0))!;
    expect(p.stepIndex).toBe(0);
    expect(p.distanceToManeuver).toBeCloseTo(300, 0);
    expect(p.remainingDistance).toBeCloseTo(1000, 0);
    expect(p.remainingSeconds).toBeCloseTo(100, 0);
  });

  it("counts down to the next maneuver", () => {
    const p = routeProgress(route, at(200))!;
    expect(p.stepIndex).toBe(0);
    expect(p.distanceToManeuver).toBeCloseTo(100, 0);
  });

  it("moves to the next step once past the turn, even between GPS ticks", () => {
    const p = routeProgress(route, at(450))!;
    expect(p.stepIndex).toBe(1);
    expect(p.distanceToManeuver).toBeCloseTo(550, 0);
    expect(p.remainingDistance).toBeCloseTo(550, 0);
  });

  it("uses the nearest point on the line when the rider is off to the side", () => {
    const beside = { ...at(600), longitude: 120.6003 };
    expect(routeProgress(route, beside)!.remainingDistance).toBeCloseTo(400, 0);
  });

  it("ends on the arrive step at the destination", () => {
    const p = routeProgress(route, at(1000))!;
    expect(p.stepIndex).toBe(2);
    expect(p.remainingDistance).toBeCloseTo(0, 0);
  });

  it("counts a rider stopped just short of the end as arrived", () => {
    expect(routeProgress(route, at(985))!.stepIndex).toBe(2);
    expect(routeProgress(route, at(950))!.stepIndex).toBe(1);
  });

  it("returns null with no line or no steps", () => {
    expect(routeProgress({ ...route, polyline: [] }, at(0))).toBeNull();
    expect(routeProgress({ ...route, steps: [] }, at(0))).toBeNull();
  });
});

describe("formatDistance", () => {
  it.each([
    [0, "0 m"],
    [44, "40 m"],
    [96, "100 m"],
    [260, "250 m"],
    [949, "950 m"],
    [960, "1.0 km"],
    [1234, "1.2 km"],
    [12400, "12 km"],
    [-5, "0 m"],
  ])("%p m reads %p", (metres, text) => {
    expect(formatDistance(metres)).toBe(text);
  });
});

describe("tripFraction", () => {
  it("measures against the first route so a reroute doesn't reset the bar", () => {
    expect(tripFraction(750, 1000)).toBe(0.25);
    expect(tripFraction(1200, 1000)).toBe(0);
    expect(tripFraction(0, 1000)).toBe(1);
    expect(tripFraction(10, 0)).toBe(0);
  });
});
