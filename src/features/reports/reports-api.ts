import { fetchAuthSession } from "aws-amplify/auth";
import { userApi } from "@/lib/user-api";

export type ReportType = "attendance" | "employment" | "leave" | "approvals";
export type ReportData = { title: string; columns: string[]; rows: string[][]; total: number; next_offset: number | null };
export type ReportFilters = { start_date: string; end_date: string; scope: "me" | "organization"; employee?: string; designation?: string; team?: string };
const query = (filters: ReportFilters) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
  return params.toString();
};

export function getReport(type: ReportType, filters: ReportFilters, offset = 0) {
  return userApi<ReportData>(`/reports/${type}?${query(filters)}&offset=${offset}`);
}

export async function downloadReport(type: ReportType, filters: ReportFilters, format: "pdf" | "xlsx") {
  const token = (await fetchAuthSession()).tokens?.idToken?.toString();
  if (!token) throw new Error("Your session has expired. Please sign in again.");
  const base = (process.env.NEXT_PUBLIC_API_URL || "https://v1hm5wpr64.execute-api.ap-south-1.amazonaws.com/dev").replace(/\/$/, "");
  const accept = format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const response = await fetch(`${base}/reports/${type}/export?${query(filters)}&format=${format}`, { headers: { Authorization: `Bearer ${token}`, Accept: accept }, signal: AbortSignal.timeout(45000) });
  if (!response.ok) { const data = await response.json().catch(() => null); throw new Error(typeof data?.detail === "string" ? data.detail : `Download failed (${response.status}).`); }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a"); link.href = url; link.download = `ryte-${type}-${filters.start_date}-${filters.end_date}.${format}`;
  document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
