import { userApi } from "@/lib/user-api";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";

export type AttendanceRecord = { user_id: string; work_date: string; sessions: { check_in: string; check_out?: string }[]; status: string; schedule: EmployeeWorkSchedule; synthetic?: boolean; employee_name?: string; department?: string; leave_checkout_at?: string; half_day_leave?: { part: "first" | "second"; start: string; end: string } };
export type AttendanceToday = { user_id: string; work_date: string; schedule: EmployeeWorkSchedule; record: AttendanceRecord | null; prior_exception: AttendanceRecord | null; prior_exceptions?: AttendanceRecord[] };
export type Correction = { user_id: string; work_date: string; correction_id: string; check_in: string; check_out: string; comments: string; status: string; can_decide?: boolean; screenshot_key?: string; employee_name: string; time_zone: string; review_reason?: string; reviewed_at?: string };
export function getToday(): Promise<AttendanceToday> {
  return userApi<AttendanceToday>("/attendance/me", { cache: "no-store" });
}
export const punch = (action: "check-in" | "check-out", request_id: string) => userApi<{ record: AttendanceRecord }>("/attendance/me/punches", { method: "POST", body: JSON.stringify({ action, request_id }) });

export function halfDayLeaveLabel(record?: AttendanceRecord | null) {
  const part = record?.half_day_leave?.part;
  if (!part || !record) return "";
  const period = record.half_day_leave!;
  if (!period.start || !period.end) return part === "first" ? "First half on leave" : "Second half on leave";
  const format = (value: string) => new Intl.DateTimeFormat("en-US", { timeZone: record.schedule.timeZone || "UTC", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(value));
  return `${format(period.start)}–${format(period.end)} · On leave`;
}

export function halfDayAttendanceStatus(record: AttendanceRecord, now: number) {
  const part = record.half_day_leave?.part;
  if (!part) return record.status;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: record.schedule.timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(now));
  const value = (type: string) => parts.find(item => item.type === type)?.value;
  const today = `${value("year")}-${value("month")}-${value("day")}`;
  if (record.work_date > today) return halfDayLeaveLabel(record);
  const cutoff = record.leave_checkout_at ? Date.parse(record.leave_checkout_at) : Infinity;
  const worked = workedMilliseconds(record.sessions, Math.min(now, cutoff));
  const status = worked >= 4 * 60 * 60 * 1000 ? "present" : "absent";
  return part === "first" ? `First half leave · Second half ${status}` : `First half ${status} · Second half leave`;
}

export function isDuringHalfDayLeave(record: AttendanceRecord | null | undefined, now: number) {
  const period = record?.half_day_leave;
  return !!period && Date.parse(period.start) <= now && now < Date.parse(period.end);
}

export function workedMilliseconds(sessions: AttendanceRecord["sessions"], openUntil?: number) {
  return sessions.reduce((total, session, index) => {
    const end = session.check_out ? Date.parse(session.check_out) : index === sessions.length - 1 ? openUntil : undefined;
    const start = Date.parse(session.check_in);
    return end !== undefined && end > start ? total + end - start : total;
  }, 0);
}

export function statusForWorkedTime(milliseconds: number) {
  if (milliseconds >= 9 * 60 * 60 * 1000) return "Present";
  if (milliseconds >= 4 * 60 * 60 * 1000) return "Half day";
  return "Absent";
}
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
