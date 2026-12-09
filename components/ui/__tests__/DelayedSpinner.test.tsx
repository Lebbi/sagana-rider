import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
}));

import { useDelayedSpinner } from "../DelayedSpinner";

let shown = false;
function Probe({ loading }: { loading: boolean }) {
  shown = useDelayedSpinner(loading);
  return null;
}

describe("useDelayedSpinner", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    shown = false;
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
    expect(shown).toBe(false);
  });

  it("shows after 300 ms and stays at least 500 ms", () => {
    let tree!: ReturnType<typeof create>;
    act(() => {
      tree = create(<Probe loading />);
    });
    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(shown).toBe(true);
    act(() => {
      jest.advanceTimersByTime(100);
    });
    act(() => tree.update(<Probe loading={false} />));
    act(() => {
      jest.advanceTimersByTime(350);
    });
    expect(shown).toBe(true);
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(shown).toBe(false);
  });
});
