import { describe, expect, it, jest } from "@jest/globals";

jest.mock("expo-constants", () => ({ __esModule: true, default: {} }));

import { buildHasGoogleMapsKey, readEmbeddedExtra } from "../maps/googleMapsKey";

describe("map choice from the installed build (OPS-39)", () => {
  it("reads the built-in config, which Android sends as JSON", () => {
    expect(readEmbeddedExtra('{"extra":{"googleMapsApiKey":"k"}}')).toEqual({ googleMapsApiKey: "k" });
    expect(readEmbeddedExtra(null)).toBeNull();
    expect(readEmbeddedExtra("not json")).toBeNull();
  });

  it("an OTA without the key can't switch off the build's Google map", () => {
    expect(buildHasGoogleMapsKey({ googleMapsApiKey: "k" }, {})).toBe(true);
  });

  it("an OTA with the key can't switch on a map the build has no key for", () => {
    expect(buildHasGoogleMapsKey({}, { googleMapsApiKey: "k" })).toBe(false);
  });

  it("uses the running config only when the built-in one is unreadable", () => {
    expect(buildHasGoogleMapsKey(null, { googleMapsApiKey: "k" })).toBe(true);
    expect(buildHasGoogleMapsKey(null, undefined)).toBe(false);
  });
});
