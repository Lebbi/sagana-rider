import api from "@/lib/api";

/** APP-118: server route added in BE `be/qa-dec2`. Until that is deployed it answers 404. Rider alerts are never muted (APP-119), so no preferences call. */

type HttpError = { response?: { status?: number; data?: { message?: string; errors?: Record<string, string[] | string> } } };

/** True when the server doesn't have the route yet, so the screen says "not available yet" instead of failing. */
export const isNotDeployed = (error: unknown) => (error as HttpError)?.response?.status === 404;

/** First message per field from a Laravel 422, e.g. `{ current_password: "Your current password is not correct." }`. */
export function fieldErrors(error: unknown): Record<string, string> {
  const errors = (error as HttpError)?.response?.data?.errors ?? {};
  const out: Record<string, string> = {};
  for (const [field, messages] of Object.entries(errors)) {
    const first = Array.isArray(messages) ? messages[0] : messages;
    if (typeof first === "string") out[field] = first;
  }
  return out;
}

export async function changePassword(current: string, next: string, confirmation: string): Promise<void> {
  await api.put("/user/password", {
    current_password: current,
    password: next,
    password_confirmation: confirmation,
  });
}
