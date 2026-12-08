import { userApi } from "@/lib/user-api";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";

export type AttendanceRecord = { user_id: string; work_date: string; sessions: { check_in: string; check_out?: string }[]; status: string; schedule: EmployeeWorkSchedule; synthetic?: boolean; employee_name?: string; department?: string; leave_checkout_at?: string };
export type AttendanceToday = { user_id: string; work_date: string; schedule: EmployeeWorkSchedule; record: AttendanceRecord | null; prior_exception: AttendanceRecord | null };
export type Correction = { user_id: string; work_date: string; correction_id: string; check_in: string; check_out: string; comments: string; status: string; can_decide?: boolean; screenshot_key?: string; employee_name: string; time_zone: string; review_reason?: string; reviewed_at?: string };
export const getToday = () => userApi<AttendanceToday>("/attendance/me");
export const punch = (action: string, request_id: string) => userApi("/attendance/me/punches", { method: "POST", body: JSON.stringify({ action, request_id }) });
export async function allPages<T>(path: string, field: string): Promise<T[]> {
  const items: T[] = []; let cursor: string | null = null;
  do {
    const page: { next_cursor: string | null; [key: string]: unknown } = await userApi(`${path}${path.includes("?") ? "&" : "?"}${cursor ? `cursor=${encodeURIComponent(cursor)}` : ""}`);
    items.push(...page[field] as T[]); cursor = page.next_cursor;
  } while (cursor);
  return items;
}

export function checkInWithinSchedule(schedule: EmployeeWorkSchedule, now: number): boolean {
  if (!schedule.workingDays.length || !schedule.startTime || !schedule.endTime || !schedule.timeZone) return false;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: schedule.timeZone, weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now));
  const value = (type: string) => parts.find(part => part.type === type)?.value ?? "";
  const time = `${value("hour")}:${value("minute")}`;
  return schedule.workingDays.includes(value("weekday")) && time >= schedule.startTime && time < schedule.endTime;
}
