import { userApi } from "@/lib/user-api";

export type LeaveRecord = {
  request_id: string; user_id: string; employee: string; leave_type: string;
  start_date: string; end_date: string; days: number; reason: string; day_parts?: Record<string, string>;
  day_periods?: Record<string, { start_time: string; end_time: string; time_zone: string }>;
  status: "Pending" | "Approved" | "Cancelled";
  can_cancel: boolean; first_approval_completed?: boolean | null; can_decide?: boolean; super_admin_approved?: boolean; super_admin_is_approver?: boolean; super_admin_approved_by?: string; approval_details?: { name: string; approved: boolean; is_current_user: boolean; approved_by?: string | null; approved_by_current_user?: boolean }[]; created_at: string;
  history?: { actor: string; decision: string; at: string; note?: string }[]; screenshot_count?: number;
};
export type CompRecord = {
  request_id: string; user_id: string; employee: string; status: "Awaiting approval" | "Pre-approved" | "Pending validation" | "Approved" | "Rejected";
  planned_date: string; planned_hours: number; reason: string; created_at?: string; can_decide?: boolean; approved_by_current_user?: boolean;
  actual_date?: string; actual_hours?: number; report?: string; credit_days?: number; rejection_reason?: string;
  super_admin_approved?: boolean; super_admin_is_approver?: boolean; super_admin_approved_by?: string; approval_details?: { name: string; approved: boolean; is_current_user: boolean; approved_by?: string | null; approved_by_current_user?: boolean }[];
  screenshot_count?: number;
  planned_start_time?: string; planned_end_time?: string; actual_start_time?: string; actual_end_time?: string;
  controls?: { compOffPrebook: boolean; compOffWorkReport: boolean; compOffValidation: boolean };
  history?: { actor: string; decision: string; at: string; note?: string }[];
};
export type LeaveBalances = Record<string, { allowance: number; reserved: number; used: number; available: number }>;

export function leaveBalances() { return userApi<{ year: number; balances: LeaveBalances }>("/leave/balances"); }
export function myLeaveRequests() { return userApi<{ requests: LeaveRecord[] }>("/leave/requests"); }
export async function leaveApprovalQueue(organization = false) {
  const result = await userApi<{ requests: LeaveRecord[]; scope?: string }>(`/approvals/leave${organization ? "?scope=organization" : ""}`);
  if (organization && result.scope !== "organization") throw new Error("Deploy the latest backend to load the organisation's pending approval queue.");
  return result;
}
export function leaveApprovalHistory() { return userApi<{ requests: LeaveRecord[] }>("/approvals/leave/history"); }
export function allLeaveRecords() { return userApi<{ requests: LeaveRecord[] }>("/leave/records"); }
export function leaveAwayToday(onDate?: string) { return userApi<{ people: { employee: string; designation: string; department: string; type: string }[] }>(`/leave/away-today${onDate ? `?on_date=${encodeURIComponent(onDate)}` : ""}`); }
export function myCompRequests() { return userApi<{ requests: CompRecord[] }>("/leave/comp-off"); }
export function compApprovalQueue() { return userApi<{ requests: CompRecord[] }>("/approvals/comp-off"); }
export function compApprovalHistory() { return userApi<{ requests: CompRecord[] }>("/approvals/comp-off/history"); }
export function submitLeaveRequest(input: { leave_type: string; start_date: string; end_date: string; reason: string; day_parts: Record<string, string>; screenshot_keys?: string[]; attendance_resolution_date?: string }) {
  return userApi<{ request: LeaveRecord }>("/leave/requests", { method: "POST", body: JSON.stringify(input) });
}
export function cancelLeaveRequest(userId: string, requestId: string) {
  return userApi(`/leave/requests/${encodeURIComponent(userId)}/${encodeURIComponent(requestId)}/cancel`, { method: "POST" });
}
export function decideLeaveRequest(userId: string, requestId: string, decision: "approve" | "reject", reason = "") {
  return userApi<{ request: LeaveRecord }>(`/approvals/leave/${encodeURIComponent(userId)}/${encodeURIComponent(requestId)}/decision`, { method: "POST", body: JSON.stringify({ decision, reason }) });
}
export function submitCompRequest(input: { planned_date: string; start_time: string; end_time: string; reason: string }) {
  return userApi<{ request: CompRecord }>("/leave/comp-off", { method: "POST", body: JSON.stringify(input) });
}
export function submitCompReport(id: string, input: { actual_date: string; start_time: string; end_time: string; note: string; screenshot_keys: string[] }) {
  return userApi<{ request: CompRecord }>(`/leave/comp-off/${encodeURIComponent(id)}/report`, { method: "POST", body: JSON.stringify(input) });
}
export async function uploadLeaveScreenshots(files: File[], allowDocuments = false): Promise<string[]> {
  const allowedTypes = allowDocuments ? ["application/pdf", "image/png", "image/jpeg"] : ["image/png", "image/jpeg"];
  if (files.length > 3 || files.some(file => !allowedTypes.includes(file.type) || file.size > 10 * 1024 * 1024 || !file.size)) throw new Error(allowDocuments ? "Choose up to 3 PDF, PNG or JPEG documents, each up to 10 MB." : "Choose up to 3 PNG or JPEG screenshots, each up to 10 MB.");
  return Promise.all(files.map(async file => {
    const signed = await userApi<{ url: string; fields: Record<string, string>; object_key: string }>("/leave/screenshots/upload-url", { method: "POST", body: JSON.stringify({ content_type: file.type }) });
    const data = new FormData();
    Object.entries(signed.fields).forEach(([key, value]) => data.append(key, value));
    data.append("file", file);
    let response: Response;
    try { response = await fetch(signed.url, { method: "POST", body: data, signal: AbortSignal.timeout(120000) }); }
    catch {
      // S3 may store the file while browser CORS prevents fetch from exposing the response.
      // The leave/comp-off submit API verifies the object with HeadObject before saving its key.
      return signed.object_key;
    }
    if (!response.ok) throw new Error(`Unable to upload ${file.name}. Please try again.`);
    return signed.object_key;
  }));
}
export function decideCompRequest(userId: string, requestId: string, decision: "approve" | "reject", reason = "") {
  return userApi(`/approvals/comp-off/${encodeURIComponent(userId)}/${encodeURIComponent(requestId)}/decision`, { method: "POST", body: JSON.stringify({ decision, reason }) });
}
