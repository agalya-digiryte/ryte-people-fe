export type AttendanceSession = {
  startedAt: number | null;
  lastCheckInAt: number | null;
  lastCheckOutAt: number | null;
  elapsedMs: number;
  checkedOut: boolean;
  priorDayResolved: boolean;
  priorDayResolvedDate: string | null;
};

export const initialAttendanceSession: AttendanceSession = {
  startedAt: null,
  lastCheckInAt: null,
  lastCheckOutAt: null,
  elapsedMs: 0,
  checkedOut: false,
  priorDayResolved: false,
  priorDayResolvedDate: null,
};

export function attendanceDate(offset: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: "year" | "month" | "day") => Number(parts.find(item => item.type === type)?.value);
  const date = new Date(Date.UTC(part("year"), part("month") - 1, part("day") + offset));
  return {
    value: date.toISOString().slice(0, 10),
    weekday: new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(date),
    label: new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" }).format(date),
  };
}

export function formatClock(timestamp: number) {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false }).format(timestamp);
}
