import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import api from "@/lib/api";
import { blockChatPartner, canSendReport, failureText, listBlocked, sendReport, unblock } from "../reportBlockApi";

jest.mock("@/lib/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));

const mocked = api as unknown as Record<"get" | "post" | "delete", jest.Mock<(...a: unknown[]) => Promise<unknown>>>;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("report and block API (APP-125)", () => {
  it("needs a reason, and a note only for 'other'", () => {
    expect(canSendReport(null, "text")).toBe(false);
    expect(canSendReport("spam", "")).toBe(true);
    expect(canSendReport("other", "   ")).toBe(false);
    expect(canSendReport("other", "fake farm")).toBe(true);
  });

  it("reports a chat and a person", async () => {
    await sendReport(5, "chat", "abuse", "  rude ");
    expect(mocked.post).toHaveBeenLastCalledWith("/conversations/5/report", { about: "chat", reason: "abuse", note: "rude" });
    await sendReport(5, "person", "scam", " ");
    expect(mocked.post).toHaveBeenLastCalledWith("/conversations/5/report", { about: "person", reason: "scam" });
  });

  it("blocks, lists and unblocks", async () => {
    mocked.post.mockResolvedValue({ data: { data: { id: 3 } } });
    expect(await blockChatPartner(5)).toBe(3);
    expect(mocked.post).toHaveBeenLastCalledWith("/conversations/5/block");
    mocked.get.mockResolvedValue({ data: { data: [{ id: 3, user: { name: "Rosa", profile_image: null } }] } });
    expect(await listBlocked()).toEqual([{ id: 3, name: "Rosa" }]);
    await unblock(3);
    expect(mocked.delete).toHaveBeenCalledWith("/blocks/3");
  });

  it("explains the limit when the server answers 429", () => {
    expect(failureText({ response: { status: 429 } }, "safety.blockFailed")).toBe("safety.tooMany");
    expect(failureText(new Error("offline"), "safety.blockFailed")).toBe("safety.blockFailed");
  });
});
