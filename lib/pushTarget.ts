export type PushData = {
  type?: string;
  order_id?: unknown;
  status?: string;
  ticket_id?: unknown;
  redirect_params?: Record<string, unknown>;
};

const isId = (value: unknown) => /^[1-9]\d*$/.test(String(value));

export function pushTarget(data?: PushData | null): string {
  // APP-120: a support reply opens the report; the server's redirect_route names a Buyer screen.
  if (data?.type === "ticket_reply") {
    const id = data.ticket_id ?? data.redirect_params?.ticketId;
    return isId(id) ? `/account/reports/${id}` : "/account/reports";
  }
  const orderId = String(data?.order_id);
  if (data?.status === "cancelled" || !isId(orderId)) return "/tabs";
  return `/rider/orders/${orderId}`;
}
