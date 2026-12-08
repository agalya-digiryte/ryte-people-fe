import { userApi } from "@/lib/user-api";

export type SavedSetting<T = Record<string, unknown>> = { value: T | null; version: number };
export type SettingsConfig = { configs: Record<string, SavedSetting> };
export type SettingsHoliday = { id: string; country: "India" | "UK"; date: string; name: string; category: string };
export type SettingsAuditItem = { id: string; field: string; before: string; after: string; actor: string; date: string; reason: string };
export type SettingsUser = { user_id: string; employee_id?: string; legal_name?: string; email?: string; designation?: string; employment_status?: string };
export type CountryLeavePolicy = { annualLeave: number; festiveLeave: number; carryForward: number; accrual: "Monthly" | "Annually" | "By completed month"; carryForwardExpiry: "31 March" | "31 December" | "12 months after credit" };
export type ConsultantLeavePolicy = { daysPerMonth: number; eligibleFromServiceMonth: number; annualCap: number };
export type SettingsLeavePolicies = { india: CountryLeavePolicy; uk: CountryLeavePolicy; consultant: ConsultantLeavePolicy };
export const initialLeavePolicies: SettingsLeavePolicies = {
  india: { annualLeave: 25, festiveLeave: 2, carryForward: 5, accrual: "Monthly", carryForwardExpiry: "31 March" },
  uk: { annualLeave: 25, festiveLeave: 2, carryForward: 5, accrual: "Monthly", carryForwardExpiry: "31 March" },
  consultant: { daysPerMonth: 1, eligibleFromServiceMonth: 2, annualCap: 11 },
};
export type SettingsPolicy = {
  country: "India" | "UK";
  category: "Employee" | "Consultant";
  workPattern: "Full-time" | "Part-time";
  joiningDate: string;
  schedule: { workingDays: string[]; startTime: string; endTime: string; contractedHours: string; timeZone: string; gracePeriod: number } | null;
  leavePolicy: CountryLeavePolicy | null;
  consultantLeave: ConsultantLeavePolicy | null;
  isApprover?: boolean;
  compOffControls?: { compOffPrebook: boolean | null; compOffWorkReport: boolean | null; compOffValidation: boolean | null };
};

export function getSettingsConfig() {
  return userApi<SettingsConfig>("/settings/config");
}

export function saveSettingsConfig<T extends Record<string, unknown>>(key: string, value: T, version: number) {
  return userApi<SavedSetting<T>>(`/settings/config/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify({ value, version }),
  });
}

export function getSettingsHolidays(country?: "India" | "UK", cursor?: string, year?: number) {
  const query = new URLSearchParams();
  if (country) query.set("country", country);
  if (cursor) query.set("cursor", cursor);
  if (year) query.set("year", String(year));
  const encodedQuery = query.toString();
  const suffix = encodedQuery ? `?${encodedQuery}` : "";
  return userApi<{ holidays: SettingsHoliday[]; nextCursor: string | null }>(`/settings/holidays${suffix}`);
}

export function getSettingsPolicy() {
  return userApi<SettingsPolicy>("/settings/policy");
}

export function createSettingsHoliday(input: Omit<SettingsHoliday, "id">) {
  return userApi<{ holiday: SettingsHoliday }>("/settings/holidays", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function deleteSettingsHoliday(id: string) {
  return userApi<{ message: string }>(`/settings/holidays/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getSettingsAudit(cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return userApi<{ items: SettingsAuditItem[]; nextCursor: string | null }>(`/settings/audit${query}`);
}

export function getSettingsUsers(cursor?: string) {
  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return userApi<{ users: SettingsUser[]; next_cursor: string | null }>(`/user/list-users${query}`);
}

export function getPersonalPreferences() {
  return userApi<SavedSetting<{ theme: string; email: boolean; inApp: boolean; reminders: boolean }>>("/settings/preferences");
}

export function savePersonalPreferences(value: { theme: string; email: boolean; inApp: boolean; reminders: boolean }) {
  return userApi<SavedSetting<typeof value>>("/settings/preferences", {
    method: "PUT",
    body: JSON.stringify(value),
  });
}
