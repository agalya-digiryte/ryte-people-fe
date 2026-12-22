import { notificationRequestPath } from "@/features/notifications/notification-request";
import type { NotificationTarget } from "@/features/notifications/live-inbox";
import { ScreenshotPreviews } from "@/components/screenshot-previews";
import { showToast } from "@/components/toast";
import { uploadLeaveScreenshots } from "@/features/leave/leave-api";
import { DateInput } from "@/components/date-input";
import { useEffect, useRef, useState } from "react";
import { useWorkspaceBack } from "@/components/workspace-back";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { userApi } from "@/lib/user-api";
import { allPages, checkInWithinSchedule, halfDayAttendanceStatus, halfDayLeaveLabel, isDuringHalfDayLeave, workedMilliseconds, type AttendanceRecord, type AttendanceToday, type Correction } from "./attendance-api";
import styles from "./attendance-summary.module.css";
import { formatTime12 } from "@/lib/time-format";
import { Icon } from "@/components/icon";

function formatWorkingDays(days: string[]) {
  const week = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const sorted = [...days].sort((a, b) => week.indexOf(a) - week.indexOf(b));
  const first = week.indexOf(sorted[0]);
  if (sorted.length > 1 && first >= 0 && sorted.every((day, index) => week[first + index] === day)) {
    return `${sorted[0]}–${sorted[sorted.length - 1]}`;
  }
  return days.join(", ");
}

function localTime(value: string, zone: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(value));
}

function localInputTime(value: string, zone: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
}

function toUtc(date: string, time: string, zone: string) {
  const target = Date.parse(`${date}T${time}:00Z`);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
    const get = (key: string) => parts.find(part => part.type === key)?.value;
    const displayed = Date.parse(`${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:00Z`);
    guess += target - displayed;
  }
  const result = new Date(guess);
  const actualDate = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(result);
  const part = (key: string) => actualDate.find(value => value.type === key)?.value;
  if (`${part("year")}-${part("month")}-${part("day")}` !== date || localInputTime(result.toISOString(), zone) !== time) throw new Error("This local time does not exist in the selected time zone. Choose another time.");
  return result.toISOString();
}

function weekBounds(workDate: string, offset: number) {
  const monday = new Date(`${workDate}T00:00:00Z`);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7 + offset * 7);
  const start = monday.toISOString().slice(0, 10);
  monday.setUTCDate(monday.getUTCDate() + 6);
  return { from: start, to: monday.toISOString().slice(0, 10) };
}

function workedMinutes(record: AttendanceRecord, now: number, currentWorkDate?: string) {
  const currentDay = record.work_date === currentWorkDate || (!currentWorkDate && isCurrentWorkday(record, now));
  const cutoff = record.leave_checkout_at ? Date.parse(record.leave_checkout_at) : Infinity;
  return Math.floor(workedMilliseconds(record.sessions, currentDay ? Math.min(now, cutoff) : undefined) / 60_000);
}

function durationLabel(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

function shortDate(date: string, weekday = false) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...(weekday ? { weekday: "short" } : {}), day: "2-digit", month: "short" }).format(new Date(`${date}T12:00:00Z`));
}

function browserLocalDate() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function weekdayName(date: string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long" }).format(new Date(`${date}T12:00:00Z`));
}

function isCurrentWorkday(record: AttendanceRecord, now: number) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: record.schedule.timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const date = ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
  return record.work_date === date;
}

function recordStatus(record: AttendanceRecord) {
  if (record.half_day_leave) return halfDayAttendanceStatus(record, Date.now());
  if (record.status === "On leave" || record.status === "Correction pending") return record.status;
  const last = record.sessions.at(-1);
  if (last?.check_in && !last.check_out) return "Present";
  return ["Not checked in", "Missing punch", "Missing checkout"].includes(record.status) ? "Absent" : record.status;
}

function statusClass(status: string) {
  if (status.includes("half leave") || status.includes("half absent") || status.includes("half present")) return styles.statusWarning;
  if (status === "Present") return styles.statusGood;
  if (status === "Half day") return styles.statusWarning;
  if (status === "Correction pending" || status === "Absent") return styles.statusAttention;
  return styles.statusNeutral;
}

function Timeline({ record, schedule, date, today, now }: { record?: AttendanceRecord; schedule?: AttendanceRecord["schedule"]; date: string; today: string; now: number }) {
  const zone = record?.schedule.timeZone ?? schedule?.timeZone ?? "UTC";
  const planned = schedule && schedule.workingDays.includes(weekdayName(date));
  const firstCheckIn = record?.sessions[0]?.check_in;
  const lastCheckOut = record?.sessions.findLast(session => session.check_out)?.check_out;
  const isWorking = date === today && Boolean(record?.sessions.length && !record.sessions.at(-1)?.check_out);
  const actualMinutes = record ? workedMinutes(record, now, today) : 0;
  const status = record ? recordStatus(record) : (date < today ? planned ? "Absent" : "Day off" : planned ? date === today ? "Absent" : "Scheduled" : "Day off");
  const showPlanned = !record && date >= today && planned;
  const statusModifier = statusClass(status);
  const weekend = ["Saturday", "Sunday"].includes(weekdayName(date));

  return <article className={`${styles.day} ${date === today ? styles.today : ""} ${record ? styles.hasRecord : ""}`} aria-label={`${shortDate(date, true)} ${shortDate(date)}: ${status}`}>
    <header className={styles.dayHeader}>
      <div><span className={styles.weekday}>{shortDate(date, true)}</span><strong className={styles.dayDate}>{shortDate(date)}</strong></div>
      <span className={`${styles.status} ${statusModifier}`}>{status}</span>
    </header>
    {record?.half_day_leave && <div className={styles.periods}>{halfDayLeaveLabel(record)}</div>}
    {status === "On leave" && <div className={styles.periods}><span>Leave</span></div>}
    {status !== "On leave" && <><div className={`${styles.periods} ${((weekend && !record && !planned) || status === "Absent") ? styles.highlightPeriod : ""}`}>
      {weekend && !record && !planned ? <span className={styles.weekendTag}>Weekend</span> : firstCheckIn ? <span>{localTime(firstCheckIn, zone)} – {isWorking ? "Working" : lastCheckOut ? localTime(lastCheckOut, zone) : "No check-out"}</span> : status === "Absent" ? <span className={styles.absentTag}>Absent</span>
        : showPlanned ? null
          : <span className={styles.noPeriod}>{status === "Day off" ? "No scheduled shift" : status === "Scheduled" ? "Shift scheduled" : status === "Not started" ? "Not checked in" : "No punches recorded"}</span>}
    </div>
    <footer className={styles.dayFooter}><span>{record ? "Worked" : showPlanned ? "Shift" : "Attendance"}</span><strong>{record ? durationLabel(actualMinutes) : showPlanned ? `${formatTime12(schedule?.startTime ?? "")}–${formatTime12(schedule?.endTime ?? "")}` : "—"}</strong></footer></>}
  </article>;
}

function AttendanceWeekSummary({ today, records, weekOffset, loading, onWeekChange }: { today: AttendanceToday; records: AttendanceRecord[]; weekOffset: number; loading: boolean; onWeekChange: (offset: number) => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const bounds = weekBounds(today.work_date, weekOffset);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(`${bounds.from}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
  const byDate = new Map(records.map(record => [record.work_date, record]));

  return <section className={styles.summary} aria-labelledby="attendance-summary-title">
    <header className={styles.summaryHeader}>
      <div><h2 id="attendance-summary-title">Summary</h2><p>Your week · {shortDate(bounds.from)} – {shortDate(bounds.to)}</p></div>
      <div className={styles.weekControls} aria-label="Choose attendance week">
        <button type="button" onClick={() => onWeekChange(weekOffset - 1)} aria-label="Show previous week">Previous</button>
        {weekOffset !== 0 && <button type="button" onClick={() => onWeekChange(0)}>This week</button>}
        <button type="button" onClick={() => onWeekChange(weekOffset + 1)} disabled={weekOffset >= 0} aria-label="Show next week">Next</button>
      </div>
    </header>
    {loading ? <div className={styles.loading} role="status">Loading your week…</div>
      : <div className={styles.dayGrid}>{dates.map(date => {
        const record = byDate.get(date);
        const schedule = record?.schedule ?? (date >= today.work_date ? today.schedule : undefined);
        return <Timeline key={date} record={record} schedule={schedule} date={date} today={today.work_date} now={now} />;
      })}</div>}
  </section>;
}

function TeamAttendanceTable({ records, corrections, canEdit, now, onEdit }: { now: number; records: AttendanceRecord[]; corrections: Correction[]; canEdit: boolean; onEdit: (record: AttendanceRecord, correction?: Correction) => void }) {
  return <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th scope="col">Employee</th><th scope="col">Date</th><th scope="col">Check in</th><th scope="col">Check out</th><th scope="col">Work hours</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>{records.map(record => {
    const zone = record.schedule.timeZone;
    const sessions = record.sessions;
    const name = record.employee_name || "Employee";
    const lastCheckOut = sessions.findLast(session => session.check_out)?.check_out;
    const correction = corrections.find(item => item.user_id === record.user_id && item.work_date === record.work_date && item.status === "Pending");
    return <tr key={`${record.user_id}-${record.work_date}`}><td><div className={styles.tablePerson}><span className={styles.tableAvatar} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span><span><strong>{name}</strong><small>{record.department || "No department"}</small></span></div></td><td>{shortDate(record.work_date, true)}</td><td>{record.status === "On leave" ? "" : sessions[0] ? localTime(sessions[0].check_in, zone) : "—"}</td><td>{record.status === "On leave" ? "" : lastCheckOut ? localTime(lastCheckOut, zone) : "—"}</td><td>{record.status === "On leave" ? "" : record.synthetic ? "—" : durationLabel(workedMinutes(record, now))}</td><td><span className={`${styles.status} ${statusClass(recordStatus(record))}`}>{recordStatus(record)}</span></td><td>{canEdit ? <button type="button" className="button button-secondary" onClick={() => onEdit(record, correction)}>Edit</button> : correction ? <button type="button" className="button button-secondary" onClick={() => onEdit(record, correction)}>View request</button> : "—"}</td></tr>;
  })}</tbody></table></div>;
}

export function AttendanceConnected({ notificationTarget, onNotificationHandled, onNotificationViewed, role, today, refresh, toggle, approvalOnly, approvalReviewer = false, active = true, historyIntent = 0, correctionIntent, onCorrectionIntentHandled, onOpenCorrectionInHistory, resolutionToken, resolutionDate, onPendingCountChange, onBack, onReviewChange }: { notificationTarget?: NotificationTarget | null; onNotificationHandled?: () => void; onNotificationViewed?: () => void; role: PreviewRole; today: AttendanceToday | null; refresh: () => Promise<AttendanceToday>; toggle: () => void; approvalOnly: boolean; approvalReviewer?: boolean; active?: boolean; historyIntent?: number; correctionIntent?: { correction: Correction; token: number } | null; onCorrectionIntentHandled?: () => void; onOpenCorrectionInHistory?: (correction: Correction) => void; resolutionToken?: number; resolutionDate?: string; onPendingCountChange: (count: number) => void; onBack: () => void; onReviewChange?: (reviewing: boolean) => void }) {
  const [notificationLoaded, setNotificationLoaded] = useState<number | null>(null);
  const [notificationAttempt, setNotificationAttempt] = useState(0);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [clockNow, setClockNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setClockNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  const [savedWeekRecords, setWeekRecords] = useState<AttendanceRecord[]>([]);
  const [corrections, setCorrections] = useState<Correction[]>([]);
  const [reviewReason, setReviewReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [date, setDate] = useState("");
  const [weekOffset, setWeekOffset] = useState(0);
  const [error, setError] = useState("");
  const setNotice = showToast;
  const [weekLoading, setWeekLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEmployeeId, setHistoryEmployeeId] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const loadedWeek = useRef("");
  const loadedHistory = useRef("");
  const [selected, setSelected] = useState<AttendanceRecord | null>(null);
  const handledResolution = useRef<number | undefined>(undefined);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [comments, setComments] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState<Correction | null>(null);
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [adminEditIn, setAdminEditIn] = useState("");
  const [adminEditOut, setAdminEditOut] = useState("");
  useWorkspaceBack(() => { if (busy) return; if (reviewing) { setReviewing(null); onReviewChange?.(false); setError(""); if (notificationTarget) onNotificationHandled?.(); } else if (editingRecord) { setEditingRecord(null); setError(""); } else if (selected) { setSelected(null); setError(""); } else setHistoryOpen(false); }, active && Boolean(reviewing || editingRecord || selected || historyOpen), approvalOnly ? "Approvals" : "Attendance", 30);
  const [reviewIn, setReviewIn] = useState("");
  const [reviewOut, setReviewOut] = useState("");
  const admin = role === "admin" || role === "super-admin";
  const organization = admin || role === "manager" || role === "leadership";
  const personalToday = today;
  const reportDate = date || personalToday?.work_date || browserLocalDate();
  useEffect(() => { if (historyIntent && organization && !approvalOnly) setHistoryOpen(true); }, [historyIntent, organization, approvalOnly]);
  useEffect(() => {
    if (!active || approvalOnly || !organization || !correctionIntent) return;
    setDate(correctionIntent.correction.work_date);
    setHistoryEmployeeId(correctionIntent.correction.user_id);
    setSearch("");
    setStatusFilter("All statuses");
    setHistoryOpen(true);
    onCorrectionIntentHandled?.();
  }, [notificationTarget?.token, active, approvalOnly, organization, correctionIntent?.token]);
  const todayRecord = personalToday?.record;
  const onLeave = todayRecord?.status === "On leave";
  const duringHalfDayLeave = isDuringHalfDayLeave(todayRecord, clockNow);
  const timerEnd = todayRecord?.leave_checkout_at ? Math.min(clockNow, Date.parse(todayRecord.leave_checkout_at)) : clockNow;
  const weekRecords = weekOffset === 0 && todayRecord
    ? [...savedWeekRecords.filter(record => record.work_date !== todayRecord.work_date), todayRecord]
    : savedWeekRecords;
  const workedSeconds = Math.floor(workedMilliseconds(todayRecord?.sessions ?? [], timerEnd) / 1000);
  const timerLabel = [Math.floor(workedSeconds / 3600), Math.floor(workedSeconds / 60) % 60, workedSeconds % 60].map(value => String(value).padStart(2, "0")).join(":");
  const withinSchedule = !!personalToday && checkInWithinSchedule(personalToday.schedule, clockNow);
  const activePunch = Boolean(personalToday?.record?.sessions.at(-1) && !personalToday.record.sessions.at(-1)?.check_out);
  const weekMinutes = weekRecords.reduce((sum, record) => sum + workedMinutes(record, clockNow, personalToday?.work_date), 0);
  const recordedDays = weekRecords.filter(record => record.sessions.length > 0).length;
  const needsAttention = weekRecords.filter(record => record.status === "Correction pending").length;
  const visibleRecords = records.map(record => (
    todayRecord && record.user_id === todayRecord.user_id && record.work_date === todayRecord.work_date
      ? { ...record, ...todayRecord, synthetic: todayRecord.synthetic }
      : record
  )).filter(record => (!date || !organization || record.work_date === date)
    && (!historyEmployeeId || record.user_id === historyEmployeeId)
    && (statusFilter === "All statuses" || (statusFilter === "Half day" && Boolean(record.half_day_leave)) || recordStatus(record) === statusFilter)
    && (!search.trim() || `${record.employee_name ?? ""} ${record.department ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())));

  async function load(isCurrent: () => boolean = () => true) {
    if (!personalToday && !organization) return;
    const range = personalToday ? weekBounds(personalToday.work_date, weekOffset) : null;
    const mineQuery = range ? `?scope=me&from_date=${range.from}&to_date=${range.to}` : "";
    setError("");
    await Promise.all([
      (range ? allPages<AttendanceRecord>(`/attendance/records${mineQuery}`, "records") : Promise.resolve([])).then(week => {
        if (!isCurrent()) return;
        loadedWeek.current = `${personalToday?.user_id ?? ""}:${personalToday?.work_date ?? ""}:${weekOffset}:${role}`;
        setWeekRecords(week);
        if (!organization) setRecords(week);
        setWeekLoading(false);
      }),
      (admin ? allPages<Correction>("/attendance/corrections", "corrections") : Promise.resolve([])).then(requests => {
        if (!isCurrent()) return;
        setCorrections(requests);
        if (admin) onPendingCountChange(requests.length);
      }),
    ]);
  }

  useEffect(() => {
    if (!active || notificationTarget) return;
    let current = true;
    if (approvalOnly && (admin || approvalReviewer)) {
      allPages<Correction>("/attendance/corrections", "corrections").then(value => { if (current) { setCorrections(value); onPendingCountChange(value.length); } }).catch(e => { if (current) setError(e.message); });
    } else if (personalToday || organization) {
      const weekKey = `${personalToday?.user_id ?? ""}:${personalToday?.work_date ?? ""}:${weekOffset}:${role}`;
      setWeekLoading(!!personalToday && loadedWeek.current !== weekKey);
      load(() => current).catch(e => { if (current) setError(e instanceof Error ? e.message : "Unable to load attendance."); }).finally(() => { if (current) setWeekLoading(false); });
    }
    return () => { current = false; };
  }, [notificationTarget?.token, active, personalToday?.user_id, personalToday?.work_date, date, role, approvalOnly, approvalReviewer, weekOffset]);

  useEffect(() => {
    if (!active || notificationTarget || approvalOnly || !organization || !historyOpen) return;
    let current = true;
    const historyKey = `${reportDate}:${role}`;
    const alreadyLoaded = loadedHistory.current === historyKey;
    setHistoryLoading(!alreadyLoaded);
    setHistoryError("");
    if (!alreadyLoaded) setRecords([]);
    allPages<AttendanceRecord>(`/attendance/records?work_date=${encodeURIComponent(reportDate)}`, "records")
      .then(value => { if (current) { loadedHistory.current = historyKey; setRecords(value); } })
      .catch(error => { if (current) setHistoryError(error instanceof Error ? error.message : "Unable to load attendance history."); })
      .finally(() => { if (current) setHistoryLoading(false); });
    return () => { current = false; };
  }, [notificationTarget?.token, active, approvalOnly, organization, historyOpen, reportDate]);

  useEffect(() => {
    if (!active || notificationTarget || approvalOnly || !organization || !historyOpen) return;
    let current = true;
    let loading = false;
    const timer = window.setInterval(async () => {
      if (document.hidden || loading) return;
      loading = true;
      try {
        const updated = await allPages<AttendanceRecord>(`/attendance/records?work_date=${encodeURIComponent(reportDate)}`, "records");
        if (current) { setRecords(updated); setHistoryError(""); }
      } catch (error) {
        if (current) setHistoryError(error instanceof Error ? error.message : "Unable to load attendance history.");
      } finally { loading = false; }
    }, 30000);
    return () => { current = false; window.clearInterval(timer); };
  }, [notificationTarget?.token, active, approvalOnly, organization, historyOpen, reportDate]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setError("");
    if (checkOut <= checkIn) { setError("Check-out must be later than check-in on the same day."); return; }
    const period = selected.half_day_leave;
    if (period && Date.parse(toUtc(selected.work_date, checkIn, selected.schedule.timeZone)) < Date.parse(period.end) && Date.parse(toUtc(selected.work_date, checkOut, selected.schedule.timeZone)) > Date.parse(period.start)) {
      setError(`These times overlap approved leave. Enter attendance only for the ${period.part === "first" ? "second" : "first"} half.`); return;
    }
    if (!comments.trim()) { setError("Describe the work you completed."); return; }
    setBusy(true);
    try {
      const [screenshot_key] = file ? await uploadLeaveScreenshots([file]) : [];
      await userApi("/attendance/corrections", { method: "POST", body: JSON.stringify({ work_date: selected.work_date, check_in: toUtc(selected.work_date, checkIn, selected.schedule.timeZone), check_out: toUtc(selected.work_date, checkOut, selected.schedule.timeZone), comments: comments.trim(), screenshot_key }) });
      setSelected(null);
      setFile(null);
      setNotice("Correction request submitted.");
      try { await refresh(); await load(); } catch { setError("Request submitted, but attendance could not be refreshed. Please reload the page."); }
    } catch (e) {
      setError(e instanceof Error && e.message.includes("timed out") ? "The request timed out. Check your correction requests before submitting again." : e instanceof Error ? e.message : "Unable to submit correction.");
    } finally {
      setBusy(false);
    }
  }

  async function decide(correction: Correction, decision: "approve" | "reject") {
    const reason = decision === "reject" ? reviewReason.trim() : "";
    if (decision === "reject" && !reason) { setError("Enter a reason for rejection."); return; }
    if (decision === "approve" && reviewOut <= reviewIn) { setError("Check-out must be later than check-in."); return; }
    setBusy(true);
    setError("");
    try {
      const result = await userApi<{ message: string }>(`/attendance/corrections/${encodeURIComponent(correction.user_id)}/${correction.work_date}/${correction.correction_id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, reason, ...(decision === "approve" ? { check_in: toUtc(correction.work_date, reviewIn, correction.time_zone), check_out: toUtc(correction.work_date, reviewOut, correction.time_zone) } : {}) }),
      });
      setReviewing(null);
      if (notificationTarget) onNotificationHandled?.();
      onReviewChange?.(false);
      setNotice(result.message);
      try {
        const [updated, history] = await Promise.all([
          allPages<Correction>("/attendance/corrections", "corrections"),
          historyOpen ? allPages<AttendanceRecord>(`/attendance/records?work_date=${encodeURIComponent(reportDate)}`, "records") : Promise.resolve(null),
        ]);
        setCorrections(updated);
        onPendingCountChange(updated.length);
        if (history) setRecords(history);
        await refresh();
      } catch { setError("Decision saved, but attendance could not be refreshed. Please reload."); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to review correction.");
    } finally {
      setBusy(false);
    }
  }

  function openAdminEditor(record: AttendanceRecord) {
    const first = record.sessions[0]?.check_in;
    const last = record.sessions.findLast(session => session.check_out)?.check_out;
    setEditingRecord(record);
    setAdminEditIn(first ? localInputTime(first, record.schedule.timeZone) : "");
    setAdminEditOut(last ? localInputTime(last, record.schedule.timeZone) : "");
    setError("");
  }

  async function saveAdminAttendance(event: React.FormEvent) {
    event.preventDefault();
    if (!editingRecord || !admin) return;
    if (!adminEditIn) { setError("Enter a check-in time."); return; }
    if (adminEditOut && adminEditOut <= adminEditIn) { setError("Check-out must be later than check-in."); return; }
    setBusy(true);
    setError("");
    try {
      const result = await userApi<{ message: string }>(`/attendance/records/${encodeURIComponent(editingRecord.user_id)}/${editingRecord.work_date}`, {
        method: "PUT",
        body: JSON.stringify({ check_in: toUtc(editingRecord.work_date, adminEditIn, editingRecord.schedule.timeZone),
          ...(adminEditOut ? { check_out: toUtc(editingRecord.work_date, adminEditOut, editingRecord.schedule.timeZone) } : {}) }),
      });
      setEditingRecord(null);
      setNotice(result.message);
      try {
        const updated = await allPages<AttendanceRecord>(`/attendance/records?work_date=${encodeURIComponent(reportDate)}`, "records");
        setRecords(updated);
        await refresh();
      } catch { setError("Attendance saved, but history could not be refreshed. Please reload the page."); }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save attendance.");
    } finally {
      setBusy(false);
    }
  }

  function openCorrectionReview(correction: Correction, reject = false) {
    setReviewing(correction);
    onReviewChange?.(true);
    setReviewIn(localInputTime(correction.check_in, correction.time_zone));
    setReviewOut(localInputTime(correction.check_out, correction.time_zone));
    setReviewReason("");
    setRejecting(reject);
    setError("");
  }

  function editCorrection(correction: Correction) {
    if (admin) onOpenCorrectionInHistory?.(correction);
    else openCorrectionReview(correction);
  }

  async function viewScreenshot(correction: Correction) {
    try {
      const result = await userApi<{ url: string }>(`/attendance/corrections/${encodeURIComponent(correction.user_id)}/${correction.work_date}/${correction.correction_id}/screenshot`);
      window.open(result.url, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to open screenshot.");
    }
  }

  const requestCorrection = (record: AttendanceRecord) => {
    setSelected(record);
    setError("");
    setNotice("");
    setFile(null);
    setCheckIn("");
    setCheckOut("");
    setComments("");
  };
  useEffect(() => {
    if (!approvalOnly && resolutionToken && resolutionToken !== handledResolution.current && personalToday?.prior_exception) {
      const target = (personalToday.prior_exceptions ?? [personalToday.prior_exception]).find(record => record.work_date === (resolutionDate ?? personalToday.prior_exception!.work_date));
      if (!target) return;
      handledResolution.current = resolutionToken;
      requestCorrection(target);
    }
  }, [approvalOnly, resolutionToken, resolutionDate, personalToday?.prior_exception, personalToday?.prior_exceptions]);
  useEffect(() => {
    if (!active || !notificationTarget || (approvalOnly ? !notificationTarget.needs_action : notificationTarget.needs_action && admin)) return;
    let current = true;
    setError(""); setReviewing(null);
    const load = async () => {
      const result = await userApi<{ correction: Correction }>(notificationRequestPath(notificationTarget), { cache: "no-store" });
      if (!current) return;
      openCorrectionReview(result.correction);
      setNotificationLoaded(notificationTarget.token); onNotificationViewed?.();
    };
    void load().catch(error => { if (current) setError(error instanceof Error ? error.message : "Unable to open request."); });
    return () => { current = false; };
  }, [notificationTarget?.token, active, approvalOnly, notificationAttempt]);
  useWorkspaceBack(() => onNotificationHandled?.(), active && Boolean(notificationTarget), approvalOnly ? "Approvals" : "Attendance", 25);
  if (active && notificationTarget && notificationLoaded !== notificationTarget.token) return <section className="attendance-page"><h1>Request details</h1>{error ? <p role="alert">{error} <button type="button" onClick={() => setNotificationAttempt(value => value + 1)}>Retry</button></p> : <p role="status">Loading request…</p>}</section>;
  const canReviewSelected = admin && reviewing?.status === "Pending" && reviewing.can_decide === true;
  if (reviewing) return <section className="attendance-page" aria-labelledby="review-title">
    <header className="attendance-heading"><div><h1 id="review-title">Edit employee attendance<span className="title-period">.</span></h1><p>{reviewing.employee_name} · {reviewing.work_date} · {reviewing.time_zone}</p></div></header>
    <form className="attendance-request-panel" onSubmit={event => { event.preventDefault(); if (canReviewSelected) void decide(reviewing, "approve"); }}>
      <div className="attendance-panel-heading"><div><h2>Edit attendance</h2><p>{reviewing.comments}</p><p>Correct the last punch for this day. Earlier punches remain unchanged.</p></div></div>
      {reviewing.screenshot_key && <button type="button" className="button button-secondary" onClick={() => void viewScreenshot(reviewing)}>View screenshot</button>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="attendance-request-form">
        <label className="attendance-field"><span>Work date</span><input type="date" value={reviewing.work_date} readOnly /></label>
        <label className="attendance-field"><span>Check-in time *</span><input lang="en-US" type="time" required readOnly={!canReviewSelected} value={reviewIn} onChange={e => setReviewIn(e.target.value)} /></label>
        <label className="attendance-field"><span>Check-out time *</span><input lang="en-US" type="time" required readOnly={!canReviewSelected} value={reviewOut} onChange={e => setReviewOut(e.target.value)} /></label>
        {canReviewSelected && rejecting && <label className="attendance-field attendance-field-wide"><span>Reason for rejection *</span><textarea required rows={3} maxLength={2000} value={reviewReason} onChange={e => setReviewReason(e.target.value)} placeholder="Enter the reason for rejecting this request" /></label>}
        <footer className="attendance-request-actions">{canReviewSelected && (rejecting ? <><button type="button" className="button button-secondary" disabled={busy} onClick={() => { setRejecting(false); setReviewReason(""); setError(""); }}>Cancel</button><button type="button" className="button button-primary" disabled={busy || !reviewReason.trim()} onClick={() => void decide(reviewing, "reject")}>{busy ? "Rejecting…" : "Reject"}</button></> : <><button type="button" className="button button-secondary" disabled={busy} onClick={() => { setRejecting(true); setError(""); }}>Reject</button><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save"}</button></>)}</footer>
      </div>
    </form>
  </section>;
  if (editingRecord && admin) return <section className="attendance-page" aria-labelledby="admin-edit-title">
    <header className="attendance-heading"><div><h1 id="admin-edit-title">Edit employee attendance<span className="title-period">.</span></h1><p>{editingRecord.employee_name} · {editingRecord.work_date} · {editingRecord.schedule.timeZone}</p></div></header>
    <form className="attendance-request-panel" onSubmit={saveAdminAttendance}>
      <div className="attendance-panel-heading"><div><h2>Edit attendance</h2><p>Update this employee’s attendance for the selected date.</p></div></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="attendance-request-form">
        <label className="attendance-field"><span>Work date</span><input type="date" value={editingRecord.work_date} readOnly /></label>
        <label className="attendance-field"><span>Check-in time *</span><input lang="en-US" type="time" required value={adminEditIn} onChange={event => setAdminEditIn(event.target.value)} /></label>
        <label className="attendance-field"><span>Check-out time</span><input lang="en-US" type="time" value={adminEditOut} onChange={event => setAdminEditOut(event.target.value)} /><small>Leave blank when the employee has not checked out.</small></label>
        <footer className="attendance-request-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => { setEditingRecord(null); setError(""); }}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Saving…" : "Save attendance"}</button></footer>
      </div>
    </form>
  </section>;
  if (selected) return <section className="attendance-page" aria-labelledby="correction-title">
    <header className="attendance-heading"><div><h1 id="correction-title">Request attendance correction<span className="title-period">.</span></h1><p>Provide the correct times for {shortDate(selected.work_date, true)} {new Date(`${selected.work_date}T12:00:00Z`).getUTCFullYear()}.</p></div></header>
    <form className="attendance-request-panel" onSubmit={submit}>
      <div className="attendance-panel-heading"><div><h2>Attendance details</h2><p>Times use {selected.schedule.timeZone}. Enter the correct times for your last punch; earlier punches remain unchanged.</p></div></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="attendance-request-form">
        <label className="attendance-field"><span>Check-in time *</span><input lang="en-US" required type="time" value={checkIn} onChange={e => setCheckIn(e.target.value)} /></label>
        <label className="attendance-field"><span>Check-out time *</span><input lang="en-US" required type="time" value={checkOut} onChange={e => setCheckOut(e.target.value)} /></label>
        <label className="attendance-field attendance-field-wide"><span>Work details *</span><textarea required maxLength={2000} rows={4} value={comments} onChange={e => setComments(e.target.value)} placeholder="Describe the work you completed on this day" /></label>
        <label className="attendance-field attendance-field-wide"><span>Supporting screenshot (optional)</span><input type="file" accept="image/png,image/jpeg" onChange={e => setFile(e.target.files?.[0] ?? null)} /><small>PNG or JPEG, up to 10 MB.</small></label><ScreenshotPreviews files={file ? [file] : []} />
        <footer className="attendance-request-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => { setSelected(null); setError(""); }}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? "Submitting…" : "Submit correction"}</button></footer>
      </div>
    </form>
  </section>;
  if (!approvalOnly && organization && historyOpen) return <section className="attendance-page" aria-labelledby="attendance-history-page-title">
    <header className="attendance-heading"><div><h1 id="attendance-history-page-title">Attendance history<span className="title-period">.</span></h1></div></header>
    {error && <p className="form-error" role="alert">{error}</p>}
    <section className="attendance-history" aria-labelledby="team-summary-heading">
        <header className="attendance-section-heading"><div><h2 id="team-summary-heading" className="sr-only">Attendance records</h2></div>
          <div className="attendance-filters">{(admin || role === "manager" || role === "leadership") && <label className="attendance-search attendance-search-labeled"><span>Search employees</span><input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name or department" /></label>}<label className="attendance-date-filter">Date<DateInput value={reportDate} onChange={value => setDate(value)} /></label><label className="attendance-filter">Status<select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}><option>All statuses</option><option>Present</option><option>Half day</option><option>Correction pending</option><option>Absent</option><option>On leave</option><option>Holiday</option><option>Day off</option><option>Scheduled</option><option>Not started</option><option>Schedule unavailable</option></select></label>{(search || date || statusFilter !== "All statuses" || historyEmployeeId) && <button type="button" className="attendance-clear-filters" onClick={() => { setSearch(""); setDate(""); setStatusFilter("All statuses"); setHistoryEmployeeId(""); }}>Clear filters</button>}</div>
        </header>
        {historyEmployeeId && <p className="attendance-history-target">Showing the requested employee’s attendance. <button type="button" className="text-button" onClick={() => setHistoryEmployeeId("")}>Show everyone</button></p>}
        {historyLoading ? <p role="status">Loading attendance history…</p> : historyError ? <p className="form-error" role="alert">{historyError}</p> : visibleRecords.length ? <TeamAttendanceTable now={clockNow} records={visibleRecords} corrections={corrections} canEdit={admin} onEdit={(record, correction) => { if (correction) { setReviewing(correction); setReviewIn(localInputTime(correction.check_in, correction.time_zone)); setReviewOut(localInputTime(correction.check_out, correction.time_zone)); setReviewReason(""); setRejecting(false); setError(""); } else openAdminEditor(record); }} />
          : <div className="attendance-empty"><strong>No attendance records match these filters.</strong><span>Choose another date or clear the filters.</span></div>}
      </section>
  </section>;
  return <section className="attendance-page">
    {!approvalOnly && <><h1 className="sr-only">Attendance</h1>{organization && <header className="attendance-heading attendance-heading-actions-only"><button type="button" className="button button-secondary" onClick={() => setHistoryOpen(true)}>Attendance history</button></header>}</>}
    {error && <p className="form-error" role="alert">{error}</p>}
    
    {!approvalOnly && personalToday && <>
      <section className="attendance-workday">
        <div className="attendance-workday-copy"><span className="attendance-reference-icon" aria-hidden="true"><Icon name="calendar" /></span><div><h2>{new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${personalToday.work_date}T12:00:00Z`))}</h2><p>{personalToday.schedule.timeZone}</p><p>Work schedule · {formatWorkingDays(personalToday.schedule.workingDays)} · {formatTime12(personalToday.schedule.startTime)}–{formatTime12(personalToday.schedule.endTime)}</p></div></div>{onLeave ? <div className="attendance-live-timer"><strong role="status">On leave</strong></div> : <><div className="attendance-live-timer"><span>Work timer</span><strong aria-label={`Work timer ${timerLabel}`}>{timerLabel}</strong><span>{todayRecord?.half_day_leave ? halfDayAttendanceStatus(todayRecord, clockNow) : personalToday.prior_exception ? `No check-in on ${personalToday.prior_exception.work_date}` : todayRecord ? recordStatus(todayRecord) : "Absent"}</span>{todayRecord?.half_day_leave && <span>{halfDayLeaveLabel(todayRecord)}</span>}</div>
        {!duringHalfDayLeave && <div className="attendance-workday-action"><div className="attendance-punch-actions"><button className="button attendance-punch-button" onClick={toggle} disabled={activePunch || !!personalToday.prior_exception || !withinSchedule}>Check in</button><button className="button attendance-punch-button" onClick={toggle} disabled={!activePunch || !!personalToday.prior_exception}>Check out</button></div>{!withinSchedule && !activePunch && <p className="attendance-blocked-copy">Check-in is available only during your scheduled working hours.</p>}{personalToday.prior_exception && <><button className="button button-secondary" onClick={() => requestCorrection(personalToday.prior_exception!)}>Request correction</button></>}</div>}</>}
      </section>
      <section className="attendance-reference-metrics" aria-label="Attendance summary">{[{ label: weekOffset === 0 ? "This week" : "Selected week", value: durationLabel(weekMinutes), icon: "calendar" }, { label: "Days recorded", value: String(recordedDays), icon: "check" }, { label: "Average work hours", value: recordedDays ? durationLabel(Math.round(weekMinutes / recordedDays)) : "—", icon: "clock" }, { label: "Needs attention", value: String(needsAttention), icon: "bell" }].map(metric => <div className="attendance-reference-metric" key={metric.label}><span className="attendance-reference-icon"><Icon name={metric.icon} /></span><div><span>{metric.label}</span><strong>{weekLoading ? "—" : metric.value}</strong></div></div>)}</section>
    </>}

    {!approvalOnly && personalToday && <AttendanceWeekSummary today={personalToday} records={weekRecords} weekOffset={weekOffset} loading={weekLoading} onWeekChange={setWeekOffset} />}

    {approvalOnly && (admin || approvalReviewer) && <section className="attendance-corrections"><h2 className="sr-only">Attendance requests</h2>{corrections.length ? <div className="approval-list">{corrections.map(correction => <article className="approval-inline-row approval-leave-row correction-approval-row" key={correction.correction_id}><button type="button" className="approval-summary-copy approval-leave-summary" aria-label={`View attendance correction from ${correction.employee_name} for ${correction.work_date}`} onClick={() => editCorrection(correction)}><span className="approval-leave-person"><span className="approval-kind">Attendance correction</span><strong>{correction.employee_name}</strong></span><span className="approval-leave-fact"><small>Work date</small><strong>{shortDate(correction.work_date, true)}</strong></span><span className="approval-leave-fact"><small>Requested times</small><strong>{localTime(correction.check_in, correction.time_zone)} – {localTime(correction.check_out, correction.time_zone)}</strong></span></button><div className="approval-inline-controls">{admin && <button type="button" className="button button-secondary" onClick={() => openCorrectionReview(correction, true)}>Reject</button>}<button type="button" className="button button-primary" onClick={() => editCorrection(correction)}>{admin ? "Edit attendance" : "View request"}</button></div></article>)}</div> : <p>No pending corrections.</p>}</section>}
  </section>;
}
