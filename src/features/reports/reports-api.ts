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
  return userApi<ReportData>(`/reports/${type}?${query(filters)}&offset=${offset}`, { cache: "no-store" });
}

export async function downloadReport(type: ReportType, filters: ReportFilters, format: "pdf" | "xlsx", shouldDownload: () => boolean = () => true): Promise<ReportData> {
  const result = await userApi<{ report: ReportData; file_base64: string; content_type: string }>(`/reports/${type}/export?${query(filters)}&format=${format}&include_preview=true`, { cache: "no-store" });
  if (!result.report || typeof result.file_base64 !== "string") throw new Error("The reports service needs to be updated. Deploy the latest backend before using this frontend.");
  if (shouldDownload()) {
    const content = Uint8Array.from(atob(result.file_base64), character => character.charCodeAt(0));
    const blob = new Blob([content], { type: result.content_type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = `ryte-${type}-${filters.start_date}-${filters.end_date}.${format}`;
    document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return result.report;
}
