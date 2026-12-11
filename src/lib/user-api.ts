import { fetchAuthSession } from "aws-amplify/auth";

const apiUrl = process.env.NEXT_PUBLIC_API_URL || "https://v1hm5wpr64.execute-api.ap-south-1.amazonaws.com/dev";

// Per-tab, per-session cache. Other users' changes are seen on the next read
// after the short lifetime expires; no data is persisted to browser storage.
const inFlightReads = new Map<string, Promise<unknown>>();
const cachedReads = new Map<string, { value: unknown; expires: number }>();
const cachedPaths = new Set([
  "/settings/holidays", "/user/list-users", "/leave/balances", "/leave/requests",
  "/leave/records", "/leave/away-today", "/leave/comp-off", "/approvals/leave",
  "/approvals/leave/history", "/approvals/comp-off", "/approvals/comp-off/history",
  "/attendance/records", "/attendance/corrections",
]);
function cacheLifetime(path: string) {
  const endpoint = path.split("?")[0];
  if (endpoint === "/settings/holidays" || endpoint === "/user/list-users") return 60_000;
  if (endpoint.startsWith("/approvals/") || endpoint === "/leave/records") return 30_000;
  return 10_000;
}
let cacheToken = "";
let cacheGeneration = 0;
let activeWrites = 0;

export function clearUserApiCache() {
  cacheGeneration++;
  inFlightReads.clear();
  cachedReads.clear();
}

export async function userApi<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!token) { cacheToken = ""; clearUserApiCache(); throw new Error("Your session has expired. Please sign in again."); }
  if (cacheToken !== token) { clearUserApiCache(); cacheToken = token; }
  const method = (init.method || "GET").toUpperCase();
  const write = method !== "GET" && method !== "HEAD";
  const shareable = method === "GET" && !init.signal && !init.headers && (!init.cache || init.cache === "default" || init.cache === "no-store") && !init.body && activeWrites === 0;
  const cacheable = shareable && init.cache !== "no-store" && (cachedPaths.has(path.split("?")[0]) || path.startsWith("/reports/"));
  const inFlightKey = `${init.cache || "default"}:${path}`;
  if (write) { activeWrites++; clearUserApiCache(); }
  const generation = cacheGeneration;
  if (cacheable) {
    const cached = cachedReads.get(path);
    if (cached && cached.expires > Date.now()) return structuredClone(cached.value) as T;
    cachedReads.delete(path);
  }
  if (shareable) {
    const pending = inFlightReads.get(inFlightKey);
    if (pending) return structuredClone(await pending) as T;
  }
  const request = performUserApi<T>(path, init, token);
  if (shareable) inFlightReads.set(inFlightKey, request);
  let succeeded = false;
  try {
    const value = await request;
    succeeded = true;
    if (cacheable && generation === cacheGeneration && activeWrites === 0) {
      if (cachedReads.size >= 100) cachedReads.delete(cachedReads.keys().next().value!);
      cachedReads.set(path, { value: structuredClone(value), expires: Date.now() + cacheLifetime(path) });
    }
    return value;
  } finally {
    if (write) {
      activeWrites--; clearUserApiCache();
      if (succeeded && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("ryte:data-changed", { detail: path }));
    }
    if (inFlightReads.get(inFlightKey) === request) inFlightReads.delete(inFlightKey);
  }
}

async function performUserApi<T>(path: string, init: RequestInit, token: string): Promise<T> {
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
