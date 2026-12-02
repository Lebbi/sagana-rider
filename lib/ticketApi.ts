import api from "@/lib/api";

/** APP-120 My reports. `from_support` comes with BE `be/qa-dec2`; older servers send only `sender_id`. */
export interface TicketMessage {
  id: number;
  body: string;
  created_at: string;
  sender_id?: number | null;
  from_support?: boolean;
}

export interface TicketSummary {
  id: number;
  subject: string;
  status: string;
  created_at: string;
  latest_message?: TicketMessage | null;
}

export interface TicketDetail extends TicketSummary {
  messages: TicketMessage[];
}

export const isFromSupport = (message: TicketMessage, userId?: number | null) =>
  message.from_support ?? message.sender_id !== userId;

/** The server refuses replies to resolved or closed tickets (422). */
export const canReplyToTicket = (status: string) => status !== "resolved" && status !== "closed";

export async function listMyTickets(): Promise<TicketSummary[]> {
  const { data } = await api.get("/tickets");
  return Array.isArray(data?.data) ? data.data : [];
}

export async function getTicket(id: number | string): Promise<TicketDetail> {
  const { data } = await api.get(`/tickets/${id}`);
  return { ...data, messages: Array.isArray(data?.messages) ? data.messages : [] };
}

export async function replyToTicket(id: number | string, body: string): Promise<TicketMessage> {
  const { data } = await api.post(`/tickets/${id}/messages`, { body: body.trim() });
  return data;
}
