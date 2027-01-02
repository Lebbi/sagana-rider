import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { TextInput } from "react-native";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { setLanguage } from "@/lib/i18n";

const mockSend = jest.fn<(...a: unknown[]) => Promise<void>>();
const mockBlock = jest.fn<(...a: unknown[]) => Promise<number>>();
const mockUnblock = jest.fn<(...a: unknown[]) => Promise<void>>();

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/lib/api", () => ({ __esModule: true, default: {} }));
jest.mock("@/components/ui/saganaToastConfig", () => ({ showSaganaToast: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/lib/reportBlockApi", () => ({
  ...(jest.requireActual("@/lib/reportBlockApi") as object),
  sendReport: (...a: unknown[]) => mockSend(...a),
  blockChatPartner: (...a: unknown[]) => mockBlock(...a),
  unblock: (...a: unknown[]) => mockUnblock(...a),
}));

import ReportBlockSheet from "../ReportBlockSheet";

// The app starts in Tagalog; these tests read the English text.
setLanguage("en");

jest.setTimeout(20000);

const onClose = jest.fn();
const onBlockChange = jest.fn();

const open = async (blockId: number | null) => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(
      <ReportBlockSheet visible onClose={onClose} conversationId={5} blockId={blockId} onBlockChange={onBlockChange} />,
    );
  });
  return tree;
};
const find = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];
const press = (tree: ReactTestRenderer, label: string) =>
  act(async () => {
    find(tree, label).props.onPress();
  });

beforeEach(() => {
  onClose.mockReset();
  onBlockChange.mockReset();
  mockSend.mockReset().mockResolvedValue(undefined);
  mockBlock.mockReset().mockResolvedValue(31);
  mockUnblock.mockReset().mockResolvedValue(undefined);
});

describe("ReportBlockSheet (APP-125)", () => {
  it("reports a person, and asks for words with 'Something else'", async () => {
    const tree = await open(null);
    await press(tree, "Report this person");
    expect(find(tree, "Send report").props.disabled).toBe(true);
    await press(tree, "Something else");
    expect(find(tree, "Send report").props.disabled).toBe(true);
    await act(async () => tree.root.findByType(TextInput).props.onChangeText("Keeps calling at night"));
    await press(tree, "Send report");
    expect(mockSend).toHaveBeenCalledWith(5, "person", "other", "Keeps calling at night");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("asks before blocking, then hands back the block", async () => {
    const tree = await open(null);
    await press(tree, "Block this person");
    expect(mockBlock).not.toHaveBeenCalled();
    await press(tree, "Block this person");
    expect(mockBlock).toHaveBeenCalledWith(5);
    expect(onBlockChange).toHaveBeenCalledWith(31);
  });

  it("unblocks someone already blocked", async () => {
    const tree = await open(31);
    expect(find(tree, "Block this person")).toBeUndefined();
    await press(tree, "Unblock this person");
    expect(mockUnblock).toHaveBeenCalledWith(31);
    expect(onBlockChange).toHaveBeenCalledWith(null);
  });

  it("stays open and says why when sending fails", async () => {
    mockSend.mockRejectedValue({ response: { status: 429 } });
    const tree = await open(null);
    await press(tree, "Report this chat");
    await press(tree, "Spam or fake");
    await press(tree, "Send report");
    expect(mockSend).toHaveBeenCalledWith(5, "chat", "spam", "");
    expect(onClose).not.toHaveBeenCalled();
    expect(JSON.stringify(tree.toJSON())).toContain("You've done this many times");
  });
});
