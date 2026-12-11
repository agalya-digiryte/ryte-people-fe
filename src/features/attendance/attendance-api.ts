import { userApi } from "@/lib/user-api";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";
import { myLeaveRequests } from "@/features/leave/leave-api";

export type AttendanceRecord = { user_id: string; work_date: string; sessions: { check_in: string; check_out?: string }[]; status: string; schedule: EmployeeWorkSchedule; synthetic?: boolean; employee_name?: string; department?: string; leave_checkout_at?: string; half_day_leave?: { part: "first" | "second"; start: string; end: string } };
export type AttendanceToday = { user_id: string; work_date: string; schedule: EmployeeWorkSchedule; record: AttendanceRecord | null; prior_exception: AttendanceRecord | null };
export type Correction = { user_id: string; work_date: string; correction_id: string; check_in: string; check_out: string; comments: string; status: string; can_decide?: boolean; screenshot_key?: string; employee_name: string; time_zone: string; review_reason?: string; reviewed_at?: string };
function localInstant(date: string, time: string, zone: string) {
  const utc = Date.parse(`${date}T${time.length === 5 ? `${time}:00` : time}Z`);
  const formatted = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(utc).find(part => part.type === "timeZoneName")?.value ?? "GMT";
  const offset = /^GMT([+-])(\d{1,2})(?::(\d{2}))?$/.exec(formatted);
  const minutes = offset ? (Number(offset[2]) * 60 + Number(offset[3] ?? 0)) * (offset[1] === "+" ? 1 : -1) : 0;
  return new Date(utc - minutes * 60000).toISOString();
}

export async function getToday(): Promise<AttendanceToday> {
  const [today, leave] = await Promise.all([
    userApi<AttendanceToday>("/attendance/me", { cache: "no-store" }),
    myLeaveRequests().catch(() => null),
  ]);
  const approved = leave?.requests.filter(request => request.status === "Approved" && request.day_parts?.[today.work_date]) ?? [];
  if (!approved.length) return today;
  const parts = new Set(approved.map(request => request.day_parts?.[today.work_date]));
  const record: AttendanceRecord = today.record ?? { user_id: today.user_id, work_date: today.work_date, schedule: today.schedule, sessions: [], status: "Absent" };
  if (parts.has("full") || (parts.has("first") && parts.has("second"))) {
    return { ...today, record: { ...record, sessions: [], status: "On leave" } };
  }
  const part = parts.has("first") ? "first" : "second";
  const period = approved.find(request => request.day_parts?.[today.work_date] === part)?.day_periods?.[today.work_date];
  const zone = period?.time_zone || today.schedule.timeZone;
  const start = today.schedule.startTime;
  const end = today.schedule.endTime;
  if (!zone || !start || !end) return today;
  const [hours, minutes] = start.split(":").map(Number);
  const split = hours * 60 + minutes + 270;
  const middle = `${String(Math.floor(split / 60)).padStart(2, "0")}:${String(split % 60).padStart(2, "0")}`;
  const leaveStart = localInstant(today.work_date, period?.start_time || (part === "first" ? start : middle), zone);
  const leaveEnd = localInstant(today.work_date, period?.end_time || (part === "first" ? middle : end), zone);
  const availableStart = Date.parse(part === "first" ? leaveEnd : localInstant(today.work_date, start, zone));
  const availableEnd = Date.parse(part === "second" ? leaveStart : localInstant(today.work_date, end, zone));
  const now = Date.now();
  const sessions = record.sessions.flatMap(session => {
    const sessionStart = Math.max(Date.parse(session.check_in), availableStart);
    const sessionEnd = Math.min(session.check_out ? Date.parse(session.check_out) : now, availableEnd);
    if (sessionEnd < sessionStart || (sessionEnd === sessionStart && session.check_out)) return [];
    return [{ check_in: new Date(sessionStart).toISOString(), ...(session.check_out || now >= availableEnd ? { check_out: new Date(sessionEnd).toISOString() } : {}) }];
  });
  return { ...today, record: { ...record, sessions, status: "Half day", half_day_leave: { part, start: leaveStart, end: leaveEnd }, ...(part === "second" ? { leave_checkout_at: leaveStart } : {}) } };
}
export const punch = (action: "check-in" | "check-out", request_id: string) => userApi<{ record: AttendanceRecord }>("/attendance/me/punches", { method: "POST", body: JSON.stringify({ action, request_id }) });

export function halfDayLeaveLabel(record?: AttendanceRecord | null) {
  const part = record?.half_day_leave?.part;
  return part ? (part === "first" ? "First half on leave" : "Second half on leave") : "";
}

export function halfDayAttendanceStatus(record: AttendanceRecord, now: number) {
  const part = record.half_day_leave?.part;
  if (!part) return record.status;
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
