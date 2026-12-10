import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Text } from "react-native";
import { act, create } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

import { useDelayedSpinner } from "../DelayedSpinner";

function Probe({ loading }: { loading: boolean }) {
  return <Text>{String(useDelayedSpinner(loading))}</Text>;
}

describe("useDelayedSpinner", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("never shows for a load shorter than 300 ms", () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Probe loading />);
    });
    act(() => {
      jest.advanceTimersByTime(250);
    });
    act(() => tree.update(<Probe loading={false} />));
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(tree.root.findByType(Text).props.children).toBe("false");
  });

  it("shows after 300 ms and stays at least 500 ms", () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Probe loading />);
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(tree.root.findByType(Text).props.children).toBe("true");
    act(() => {
      jest.advanceTimersByTime(100);
    });
    act(() => tree.update(<Probe loading={false} />));
    act(() => {
      jest.advanceTimersByTime(350);
    });
    expect(tree.root.findByType(Text).props.children).toBe("true");
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(tree.root.findByType(Text).props.children).toBe("false");
  });
});
