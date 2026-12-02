import { describe, expect, it, jest } from "@jest/globals";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));

import { keyboardOverlap } from "@/hooks/useAndroidKeyboardLift";

describe("keyboardOverlap (APP-115 c)", () => {
  it("lifts a view ending above the nav bar by the keyboard height", () => {
    expect(keyboardOverlap(760, 800, 300, 40)).toBe(300);
  });
  it("is 0 when Android already shrank the window", () => {
    expect(keyboardOverlap(460, 800, 300, 40)).toBe(0);
  });
});
