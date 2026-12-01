import { afterEach, describe, expect, it, jest } from "@jest/globals";

import { getBaseUrl } from "../api";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const saved = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  process.env.EXPO_PUBLIC_API_URL = saved;
  jest.restoreAllMocks();
});

describe("API base URL (OPS-38)", () => {
  it("uses EXPO_PUBLIC_API_URL when set, adding /api", () => {
    process.env.EXPO_PUBLIC_API_URL = "https://example.test/";
    expect(getBaseUrl(false)).toBe("https://example.test/api");
  });

  it("a release bundle without the variable uses the production server, never localhost", () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    expect(getBaseUrl(false)).toBe("https://sagana-api.onrender.com/api");
    expect(warn).toHaveBeenCalled();
  });

  it("a dev bundle without the variable uses the local backend", () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    expect(getBaseUrl(true)).toBe("http://localhost:8000/api");
  });
});
