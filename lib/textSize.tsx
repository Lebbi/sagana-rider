import AsyncStorage from "@react-native-async-storage/async-storage";
import { createElement, useSyncExternalStore, type ComponentType } from "react";
import { StyleSheet, type StyleProp, type TextStyle } from "react-native";

/** APP-122: the Text size setting. The factor multiplies every font size and line height in the app. */
export const TEXT_SIZES = { normal: 1, large: 1.15, larger: 1.3 } as const;
export type TextSize = keyof typeof TEXT_SIZES;

const STORAGE_KEY = "sagana_text_size";
let current: TextSize = "normal";
const listeners = new Set<() => void>();

const isTextSize = (value: unknown): value is TextSize =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(TEXT_SIZES, value);

export const getTextSize = () => current;

export async function loadTextSize(): Promise<void> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (isTextSize(saved)) setCurrent(saved);
  } catch {
    // Unreadable storage keeps Normal.
  }
}

export async function setTextSize(size: TextSize): Promise<void> {
  setCurrent(size);
  await AsyncStorage.setItem(STORAGE_KEY, size).catch(() => {});
}

function setCurrent(size: TextSize) {
  current = size;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useTextSize = () => useSyncExternalStore(subscribe, getTextSize, getTextSize);

/**
 * The style to lay over `style`, or null when nothing changes. Only sizes the screen set are scaled; nested text inherits its parent's.
 * A text or input box with a fixed `height` keeps its size, so its text can't be cut off.
 */
export function scaledTextStyle(style: StyleProp<TextStyle>, factor: number): TextStyle | null {
  if (factor === 1) return null;
  const flat = StyleSheet.flatten(style);
  if (!flat || typeof flat.height === "number") return null;
  const extra: TextStyle = {};
  if (typeof flat.fontSize === "number") extra.fontSize = flat.fontSize * factor;
  if (typeof flat.lineHeight === "number") extra.lineHeight = flat.lineHeight * factor;
  return extra.fontSize === undefined && extra.lineHeight === undefined ? null : extra;
}

type StyledProps = { style?: StyleProp<TextStyle> };
type Patchable = { default: ComponentType<StyledProps> & { __textSize?: true } };

function scaled(Base: ComponentType<StyledProps>) {
  // React 19 passes `ref` as a normal prop, so it reaches Base through `props`.
  function ScaledText(props: StyledProps) {
    const extra = scaledTextStyle(props.style, TEXT_SIZES[useTextSize()]);
    return createElement(Base, extra ? { ...props, style: [props.style, extra] } : props);
  }
  return Object.assign(ScaledText, Base, { __textSize: true as const, displayName: "Text" });
}

/**
 * Most screens set literal font sizes in StyleSheet.create, so scaling the FontTheme tokens alone
 * would miss them. `react-native` hands out Text and TextInput through getters that read these
 * modules' `default` on each use, so swapping it here reaches every screen.
 * shortcut: relies on React Native's internal module paths; recheck on an SDK upgrade (a test fails if the swap stops working).
 */
export function installTextScaling() {
  const modules: Patchable[] = [
    require("react-native/Libraries/Text/Text"),
    require("react-native/Libraries/Components/TextInput/TextInput"),
  ];
  for (const mod of modules) {
    try {
      if (!mod.default.__textSize) mod.default = scaled(mod.default);
    } catch {
      // A read-only export means no scaling, never a crash at start.
    }
  }
}
