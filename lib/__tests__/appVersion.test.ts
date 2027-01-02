import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import axios from "axios";

jest.mock("@/lib/api", () => ({ getBaseUrl: () => "https://api.test/api" }));
jest.mock("expo-constants", () => ({ __esModule: true, default: { expoConfig: { version: "9.9.9" } } }));
jest.mock("expo-updates", () => ({
  runtimeVersion: "1.9.0",
  updateId: "a1b2c3d4-0000-0000-0000-000000000000",
  isEmbeddedLaunch: false,
}));

const LINK = "https://example.com/sagana.apk";
const get = jest.spyOn(axios, "get");

/** A fresh copy, as an app start gives, with this phone's expo-updates values. */
function load(updates: Record<string, unknown> = {}): typeof import("../appVersion") {
  jest.resetModules();
  jest.doMock("axios", () => ({ __esModule: true, default: axios }));
  jest.doMock("expo-updates", () => ({
    runtimeVersion: "1.9.0",
    updateId: "a1b2c3d4-0000-0000-0000-000000000000",
    isEmbeddedLaunch: false,
    ...updates,
  }));
  return require("../appVersion");
}

const answer = (entry: unknown) => get.mockResolvedValue({ data: { data: { rider: entry } } } as never);

beforeEach(() => void get.mockReset());

describe("version on screen", () => {
  it("is the installed build's version, not the one in the running bundle's config", () => {
    expect(load().installedVersion).toBe("1.9.0");
    expect(load().shortUpdateId).toBe("a1b2c3d4");
  });

  it("has no update ID on the bundle inside the APK, or with updates off", () => {
    expect(load({ isEmbeddedLaunch: true }).shortUpdateId).toBeNull();
    const off = load({ runtimeVersion: null, updateId: null });
    expect(off.shortUpdateId).toBeNull();
    expect(off.installedVersion).toBe("9.9.9");
  });
});

it.each([
  ["1.9.0", "1.10.0", true],
  ["1.10.0", "1.9.0", false],
  ["1.1.0", "1.1.0", false],
  ["1.1", "1.1.0", false],
  ["1.1", "1.1.1", true],
  ["2.0.0", "1.9.9", false],
  ["0.9.9", "1.0.0", true],
])("%s older than %s: %s", (version, minimum, expected) => {
  expect(load().isOlder(version, minimum)).toBe(expected);
});

describe("checkForRequiredUpdate", () => {
  it("gives the link when the installed version is below the minimum, without a login token", async () => {
    answer({ minimum_version: "1.10.0", download_url: LINK });
    expect(await load().checkForRequiredUpdate("rider")).toBe(LINK);
    expect(get).toHaveBeenCalledWith("https://api.test/api/app-versions", { timeout: 5_000 });
  });

  it.each([
    ["no minimum", { minimum_version: null, download_url: LINK }],
    ["the same version", { minimum_version: "1.9.0", download_url: LINK }],
    ["an older minimum", { minimum_version: "1.8.0", download_url: LINK }],
    ["a minimum that is not a version", { minimum_version: "latest", download_url: LINK }],
    ["a minimum sent as a number", { minimum_version: 2, download_url: LINK }],
    ["no link", { minimum_version: "2.0.0", download_url: null }],
    ["an http link", { minimum_version: "2.0.0", download_url: "http://example.com/a.apk" }],
    ["another kind of link", { minimum_version: "2.0.0", download_url: "javascript:alert(1)" }],
    ["a broken link", { minimum_version: "2.0.0", download_url: "https://" }],
    ["no entry for this app", undefined],
    ["an entry of the wrong kind", "2.0.0"],
  ])("lets the user in with %s", async (_name, entry) => {
    answer(entry);
    expect(await load().checkForRequiredUpdate("rider")).toBeNull();
  });

  it.each([["nothing", undefined], ["null", null], ["a web page", "<html></html>"], ["a list", []]])(
    "lets the user in when the server sends %s",
    async (_name, data) => {
      get.mockResolvedValue({ data } as never);
      expect(await load().checkForRequiredUpdate("rider")).toBeNull();
    },
  );

  it.each([
    ["offline", { code: "ERR_NETWORK" }],
    ["a timeout", { code: "ECONNABORTED" }],
    ["an old server without the route", { response: { status: 404 } }],
    ["a server error", { response: { status: 500 } }],
  ])("lets the user in on %s, and asks again next time", async (_name, error) => {
    const { checkForRequiredUpdate } = load();
    get.mockRejectedValueOnce(error as never);
    expect(await checkForRequiredUpdate("rider")).toBeNull();
    answer({ minimum_version: "2.0.0", download_url: LINK });
    expect(await checkForRequiredUpdate("rider")).toBe(LINK);
  });

  it("lets a build with no known version in", () => {
    const { updateLink } = load();
    expect(updateLink({ minimum_version: "2.0.0", download_url: LINK }, null)).toBeNull();
  });

  it("asks again an hour after an OK, and every time while an update is required", async () => {
    const now = jest.spyOn(Date, "now").mockReturnValue(1_000_000);
    const { checkForRequiredUpdate, RECHECK_AFTER_MS } = load();
    answer({ minimum_version: null, download_url: null });
    await checkForRequiredUpdate("rider");
    await checkForRequiredUpdate("rider");
    expect(get).toHaveBeenCalledTimes(1);

    now.mockReturnValue(1_000_000 + RECHECK_AFTER_MS);
    answer({ minimum_version: "2.0.0", download_url: LINK });
    expect(await checkForRequiredUpdate("rider")).toBe(LINK);
    answer({ minimum_version: null, download_url: null }); // the owner undid the minimum
    expect(await checkForRequiredUpdate("rider")).toBeNull();
    expect(get).toHaveBeenCalledTimes(3);
    now.mockRestore();
  });
});
