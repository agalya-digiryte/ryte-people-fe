import { fetchAuthSession } from "aws-amplify/auth";

const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://v1hm5wpr64.execute-api.ap-south-1.amazonaws.com/dev";

export async function userApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(`${apiUrl.replace(/\/$/, "")}${path}`, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(45000) });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) throw new Error("The request timed out. Check pending invitations before retrying; the operation may have completed.");
    throw error;
  }
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const detail = data?.detail;
    const missingCompHours = path.startsWith("/leave/comp-off") && Array.isArray(detail) && detail.some((item: { loc?: unknown; type?: string }) => Array.isArray(item.loc) && item.loc.some((field: unknown) => field === "planned_hours" || field === "actual_hours") && (item.type === "missing" || item.type === "value_error.missing"));
    const validation = Array.isArray(detail) ? detail.map((item: { msg?: unknown }) => typeof item.msg === "string" ? item.msg : "").filter(Boolean).join("; ") : "";
    const message = missingCompHours ? "The leave service needs to be updated for the new time fields. Ask an administrator to deploy the latest backend." : typeof detail === "string" ? detail : typeof detail?.message === "string" ? `${detail.message}${Array.isArray(detail.documents) ? ` ${detail.documents.join(", ")}` : ""}${Array.isArray(detail.fields) ? ` ${detail.fields.join(", ")}` : ""}` : validation || `Request failed (${response.status}). Please try again.`;
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}
