import axios from "axios";
import Constants from "expo-constants";
import * as Updates from "expo-updates";

import { getBaseUrl } from "./api";

/**
 * The installed build's version. runtimeVersion is compiled into the APK and always equals the app version
 * (app.config.ts), so an OTA update can't change it. It is null only where updates are off (development, web),
 * and there no OTA can change the config either.
 */
export const installedVersion: string | null = Updates.runtimeVersion ?? Constants.expoConfig?.version ?? null;

/** First 8 characters of the running OTA update's ID; null on the bundle that came inside the APK. */
export const shortUpdateId: string | null =
  Updates.isEmbeddedLaunch || !Updates.updateId ? null : Updates.updateId.slice(0, 8);

const CHECK_TIMEOUT_MS = 5_000;
/** How long an "OK" answer counts before the app asks again. */
export const RECHECK_AFTER_MS = 60 * 60_000;

const isVersion = (value: unknown): value is string => typeof value === "string" && /^\d+(\.\d+)*$/.test(value);
const isHttpsLink = (value: unknown): value is string =>
  typeof value === "string" && /^https:\/\/[^\s/@]+\.[^\s/@]+(\/\S*)?$/i.test(value);

/** Compares number by number, so 1.10.0 is newer than 1.9.0. */
export function isOlder(version: string, minimum: string): boolean {
  const a = version.split(".").map(Number);
  const b = minimum.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

/** The download link when this version is too old; null (let the user in) for anything missing or invalid. */
export function updateLink(entry: unknown, version: string | null): string | null {
  const { minimum_version: minimum, download_url: link } = (entry ?? {}) as Record<string, unknown>;
  if (!isVersion(version) || !isVersion(minimum) || !isHttpsLink(link)) return null;
  return isOlder(version, minimum) ? link : null;
}

let okUntil = 0;

/** Asks the server whether this app must update. Never throws: a failed check lets the user in. */
export async function checkForRequiredUpdate(app: "rider"): Promise<string | null> {
  if (Date.now() < okUntil) return null;
  try {
    // Plain axios, not our api instance: no login token and no 60 s wait.
    const { data } = await axios.get(`${getBaseUrl()}/app-versions`, { timeout: CHECK_TIMEOUT_MS });
    const link = updateLink(data?.data?.[app], installedVersion);
    if (!link) okUntil = Date.now() + RECHECK_AFTER_MS;
    return link;
  } catch {
    return null;
  }
}

let updateScreenOpen = false;
export const isUpdateScreenOpen = () => updateScreenOpen;
export const setUpdateScreenOpen = (open: boolean) => {
  updateScreenOpen = open;
};
