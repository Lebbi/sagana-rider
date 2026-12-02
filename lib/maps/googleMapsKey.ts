import Constants from "expo-constants";

/**
 * The app.config built into the installed APK. An OTA update replaces
 * Constants.expoConfig, never this, so it says what the native build really has (OPS-39).
 * Android hands it over as a JSON string.
 */
export function readEmbeddedExtra(raw: unknown = readEmbeddedManifest()): Record<string, unknown> | null {
  try {
    const manifest = typeof raw === "string" ? JSON.parse(raw) : raw;
    const extra = (manifest as { extra?: unknown } | null)?.extra;
    return extra && typeof extra === "object" ? (extra as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readEmbeddedManifest(): unknown {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo").requireOptionalNativeModule("ExponentConstants")?.manifest ?? null;
  } catch {
    return null;
  }
}

/**
 * True when the build put a Google Maps key in AndroidManifest.xml. plugins/withGoogleMapsKey.js
 * sets extra.googleMapsApiKey in the same step, so the built-in config matches the manifest.
 * Only when that config can't be read (Expo Go, tests) does the running config decide.
 */
export function buildHasGoogleMapsKey(
  embeddedExtra: Record<string, unknown> | null = readEmbeddedExtra(),
  runningExtra: Record<string, unknown> | undefined = Constants.expoConfig?.extra,
): boolean {
  if (embeddedExtra) return !!embeddedExtra.googleMapsApiKey;
  return !!runningExtra?.googleMapsApiKey;
}
