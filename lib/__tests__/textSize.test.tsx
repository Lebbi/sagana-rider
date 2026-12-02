import { afterEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { StyleSheet, Text, TextInput } from "react-native";
import { act, create } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () => {
  const store: Record<string, string> = {};
  return {
    getItem: jest.fn(async (key: string) => store[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      store[key] = value;
    }),
  };
});

import { installTextScaling, loadTextSize, scaledTextStyle, setTextSize } from "@/lib/textSize";

const styles = StyleSheet.create({ title: { fontSize: 20, lineHeight: 26, color: "red" } });

const flatStyleOf = (tree: ReturnType<typeof create>, type: unknown) =>
  StyleSheet.flatten(tree.root.findByType(type as React.ElementType).props.style);

describe("text size", () => {
  afterEach(async () => {
    await act(async () => setTextSize("normal"));
  });

  it("scales only the sizes a style sets", () => {
    expect(scaledTextStyle(styles.title, 1)).toBeNull();
    expect(scaledTextStyle(styles.title, 1.3)).toEqual({ fontSize: 26, lineHeight: 33.800000000000004 });
    expect(scaledTextStyle([{ color: "red" }], 1.3)).toBeNull();
    expect(scaledTextStyle({ fontSize: 17, height: 20 }, 1.3)).toBeNull(); // fixed box: would clip
    expect(scaledTextStyle([{ fontSize: 10 }, { fontSize: 12 }], 1.15)).toEqual({ fontSize: 13.799999999999999 });
  });

  it("grows a literal StyleSheet size on screens that never import the setting", async () => {
    installTextScaling();
    installTextScaling(); // twice is harmless
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(
        <>
          <Text style={styles.title}>Hi</Text>
          <TextInput style={{ fontSize: 16 }} />
        </>,
      );
    });
    expect(flatStyleOf(tree, "Text").fontSize).toBe(20);

    await act(async () => setTextSize("larger"));
    expect(flatStyleOf(tree, "Text")).toMatchObject({ fontSize: 26, color: "red" });
    expect(flatStyleOf(tree, "TextInput").fontSize).toBeCloseTo(20.8);
  });

  it("restores the saved choice and ignores junk", async () => {
    const storage = require("@react-native-async-storage/async-storage");
    await storage.setItem("sagana_text_size", "huge");
    await act(async () => loadTextSize());
    expect(require("@/lib/textSize").getTextSize()).toBe("normal");
    await storage.setItem("sagana_text_size", "large");
    await act(async () => loadTextSize());
    expect(require("@/lib/textSize").getTextSize()).toBe("large");
  });
});
