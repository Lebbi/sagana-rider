import { expect, it, jest } from "@jest/globals";
import React from "react";

import { setLanguage } from "@/lib/i18n";
import { AppVersion } from "../AppVersion";

// Only the parts used: loading all of react-native can outlast the test timeout on a slow PC.
jest.mock("react-native", () => ({
  Platform: { OS: "android" },
  StyleSheet: { create: (s: unknown) => s },
  Text: "Text",
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/hooks/useColors", () => ({ useColors: () => ({}) }));
let mockUpdateId: string | null = null;
jest.mock("@/lib/appVersion", () => ({
  installedVersion: "1.1.0",
  get shortUpdateId() {
    return mockUpdateId;
  },
}));

const { act, create } = require("react-test-renderer");

function line() {
  let tree: any;
  act(() => {
    tree = create(<AppVersion />);
  });
  const { children, accessibilityLabel } = tree.root.findAll((n: any) => n.type === "Text")[0].props;
  return { children, accessibilityLabel };
}

it("shows the version and update in both languages, and spells the ID for a screen reader", () => {
  setLanguage("tl");
  expect(line().children).toBe("Bersyon 1.1.0 · Update: wala");
  mockUpdateId = "a1b2c3d4";
  setLanguage("en");
  expect(line()).toEqual({
    children: "Version 1.1.0 · Update a1b2c3d4",
    accessibilityLabel: "Version 1.1.0 · Update a 1 b 2 c 3 d 4",
  });
});
