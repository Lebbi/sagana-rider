/** Report a chat or a person, and block a chat partner (APP-125). */
import api from "@/lib/api";
import type { TextKey } from "@/lib/i18n";

export const REPORT_REASONS = ["abuse", "sexual", "scam", "spam", "private_info", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_NOTE_MAX = 1000;

export type ReportAbout = "chat" | "person";

export interface BlockedPerson {
  /** The block's own id, used to unblock. */
  id: number;
  name: string;
}

/** "Something else" needs a few words; the other reasons stand alone. */
export const canSendReport = (reason: ReportReason | null, note: string): boolean =>
  reason !== null && (reason !== "other" || note.trim().length > 0);

export async function sendReport(
  conversationId: number,
  about: ReportAbout,
  reason: ReportReason,
  note: string,
): Promise<void> {
  const text = note.trim();
  await api.post(`/conversations/${conversationId}/report`, { about, reason, ...(text ? { note: text } : {}) });
}

/** Blocks the other person in the chat and returns the block's id. */
export async function blockChatPartner(conversationId: number): Promise<number> {
  const { data } = await api.post(`/conversations/${conversationId}/block`);
  return Number(data.data.id);
}

export async function unblock(blockId: number): Promise<void> {
  await api.delete(`/blocks/${blockId}`);
}

export async function listBlocked(): Promise<BlockedPerson[]> {
  const { data } = await api.get("/blocks");
  return data.data.map((b: { id: unknown; user?: { name?: unknown } | null }) => ({
    id: Number(b.id),
    name: String(b.user?.name ?? ""),
  }));
}

/** The server allows a limited number of reports and blocks, then answers 429. */
export const failureText = (error: unknown, fallback: TextKey): TextKey =>
  (error as { response?: { status?: number } })?.response?.status === 429 ? "safety.tooMany" : fallback;
