
import { Icon } from "@/components/icon";
import { useEffect, useRef, useState } from "react";
import type { AttendanceSession } from "@/features/attendance/attendance-types";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";
import { formatTime12 } from "@/lib/time-format";
import { allPages, checkInWithinSchedule, halfDayAttendanceStatus, halfDayLeaveLabel, isDuringHalfDayLeave, statusForWorkedTime, type AttendanceRecord, type AttendanceToday } from "@/features/attendance/attendance-api";
import { leaveBalances, myLeaveRequests, type LeaveRecord } from "@/features/leave/leave-api";
import { getSettingsHolidays, getSettingsPolicy, type SettingsHoliday } from "@/features/settings/settings-api";
import { useVisibleRefresh } from "@/lib/use-visible-refresh";

export type PreviewRole = "employee" | "admin" | "super-admin" | "hr" | "compliance" | "manager" | "leadership";

export const roleLabels: Record<PreviewRole, string> = {
  employee: "Employee",
  admin: "Admin",
  "super-admin": "Super Admin",
  hr: "HR",
  compliance: "Compliance",
  manager: "Manager role",
  leadership: "Leadership role",
};

type Props = { active: boolean; attendanceToday: AttendanceToday | null; onAttendanceHistory: () => void; onHolidays: () => void; role: PreviewRole; onNavigate: (page: string) => void; attendanceSession: AttendanceSession; schedule: EmployeeWorkSchedule; onToggleAttendance: () => void; onResolvePriorDay: (choice: "leave" | "correction") => void };

export function Dashboard({ active, attendanceToday, onAttendanceHistory, onHolidays, role, onNavigate, attendanceSession, schedule, onToggleAttendance, onResolvePriorDay }: Props) {
  const refreshRevision = useVisibleRefresh(active, "/attendance,/leave,/approvals,/settings");
  const isAdmin = role === "admin" || role === "super-admin";
  const isDesignated = role === "manager" || role === "leadership";
  const [todayLabel, setTodayLabel] = useState("");
  useEffect(() => setTodayLabel(new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date())), []);
  const [leaveCard, setLeaveCard] = useState<{ value: string; detail: string; label: string }>({ value: "—", detail: "Loading…", label: "Paid leave balance" });
  const [attendanceCard, setAttendanceCard] = useState<{ value: string; detail: string }>({ value: "—", detail: "Loading…" });
  const [recentLeave, setRecentLeave] = useState<LeaveRecord[]>([]);
  const [recentError, setRecentError] = useState("");
  const [recentLoading, setRecentLoading] = useState(true);
  const [holidayCard, setHolidayCard] = useState<{ value: string; detail: string }>({ value: "—", detail: "Loading…" });
  useEffect(() => {
    if (!active) return;
    let current = true;
    setRecentError("");
    myLeaveRequests().then(result => { if (current) { setRecentLeave(result.requests); setRecentLoading(false); } }).catch(() => { if (current) { setRecentError("Unable to load recent leave requests."); setRecentLoading(false); } });
    leaveBalances().then(result => { if (!current) return; const kind = result.balances["Paid leave"] ? "Paid leave" : "Consultant leave"; const balance = result.balances[kind]; setLeaveCard({ value: balance ? String(balance.available) : "—", detail: balance ? `of ${balance.allowance} days entitlement` : "No leave balance available.", label: `${kind} balance` }); })
      .catch(() => { if (current) setLeaveCard({ value: "—", detail: "Unable to load leave balance.", label: "Leave balance" }); });
    async function loadHoliday() {
      const policy = await getSettingsPolicy();
      const zone = attendanceToday?.schedule.timeZone || policy?.schedule?.timeZone;
      const today = zone ? new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()) : new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const countries: ("India" | "UK")[] = [policy.country];
      for (const year of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
        const entries = await Promise.all(countries.map(async country => { const result: SettingsHoliday[] = []; let cursor: string | undefined; do { const page = await getSettingsHolidays(country, cursor, year); result.push(...page.holidays); cursor = page.nextCursor ?? undefined; } while (cursor); return result; }));
        const next = entries.flat().filter(item => item.date >= today && item.category !== "Weekend working day").sort((a, b) => a.date.localeCompare(b.date))[0];
        if (next) return { value: new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${next.date}T12:00:00Z`)), detail: `${next.name} · ${next.country}` };
      }
      return { value: "—", detail: "No upcoming holiday in the configured calendars." };
    }
    loadHoliday().then(value => { if (current) setHolidayCard(value); }).catch(() => { if (current) setHolidayCard({ value: "—", detail: "Unable to load holidays." }); });
    return () => { current = false; };
  }, [active, role, attendanceToday?.work_date, attendanceToday?.schedule.timeZone, refreshRevision]);
  useEffect(() => {
    if (!active) return;
    let current = true;
    const workDate = attendanceToday?.work_date ?? null;
    if (workDate) {
      const day = new Date(`${workDate}T00:00:00Z`);
      const monday = new Date(day); monday.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
      const sunday = new Date(monday); sunday.setUTCDate(monday.getUTCDate() + 6);
      const path = `/attendance/records?scope=me&from_date=${monday.toISOString().slice(0, 10)}&to_date=${sunday.toISOString().slice(0, 10)}`;
      allPages<AttendanceRecord>(path, "records").then(records => { if (current) setAttendanceCard({ value: String(records.filter(record => record.sessions.length > 0).length), detail: "Days with a check-in this week" }); })
        .catch(() => { if (current) setAttendanceCard({ value: "—", detail: "Unable to load attendance." }); });
    } else setAttendanceCard({ value: "—", detail: "Working schedule unavailable." });
    return () => { current = false; };
  }, [active, attendanceToday?.work_date, attendanceToday?.record]);
  return <div className="dashboard">
    <div className="dashboard-heading"><div><h1>Welcome back<span className="title-period">.</span></h1></div></div>
    <div className="dashboard-grid"><div className="dashboard-primary">
      <section className="day-panel" aria-labelledby="day-heading"><div className="day-copy"><p className="day-date">{todayLabel || "Today"}</p><h2 id="day-heading">Your day, at a glance.</h2><button className="button button-light" onClick={() => onNavigate("Attendance")}>View my attendance <Icon name="arrow" /></button></div><CheckIn record={attendanceToday?.record} session={attendanceSession} schedule={schedule} onToggle={onToggleAttendance} onResolve={onResolvePriorDay} /></section>
      <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Your essentials</h2></div></div><div className="essentials-grid">
        <article className="dashboard-card"><span className="dashboard-card-icon lavender"><Icon name="calendar" /></span><p className="card-label">{leaveCard.label}</p><div className="card-value">{leaveCard.value} <span>days available</span></div><p className="card-detail">{leaveCard.detail}</p><button className="dashboard-link" onClick={() => onNavigate("Leave & holidays")}>View leave <Icon name="arrow" /></button></article>
        <article className="dashboard-card"><span className="dashboard-card-icon peach"><Icon name="clock" /></span><p className="card-label">My attendance</p><div className="card-value">{attendanceCard.value} <span>days this week</span></div><p className="card-detail">{attendanceCard.detail}</p><button className="dashboard-link" onClick={onAttendanceHistory}>View history <Icon name="arrow" /></button></article>
        <article className="dashboard-card"><span className="dashboard-card-icon mint"><Icon name="calendar" /></span><p className="card-label">Next holiday</p><div className="card-value card-date">{holidayCard.value}</div><p className="card-detail">{holidayCard.detail}</p><button className="dashboard-link" onClick={onHolidays}>View calendar <Icon name="arrow" /></button></article>
      </div></section>
      {(isAdmin || isDesignated) && <AccessPanel role={role} onNavigate={onNavigate} />}
      <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Recent leave requests</h2></div><button className="text-button" onClick={() => onNavigate("Leave & holidays")}>View leave <Icon name="arrow" /></button></div><div className="activity-list">{recentLoading ? <p role="status">Loading recent leave requests…</p> : recentError ? <p role="alert">{recentError}</p> : recentLeave.length ? [...recentLeave].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "")).slice(0, 3).map(request => <p key={`${request.user_id}/${request.request_id}`}>{request.leave_type} · {request.start_date} · {request.status}</p>) : <p>No leave requests yet.</p>}</div></section>
    </div><aside className="dashboard-side"><section className="side-panel"><div className="side-heading"><h2>My quick links</h2></div><button className="side-link" onClick={() => onNavigate("My Profile")}><span><Icon name="people" /> My profile</span><Icon name="chevron" /></button><button className="side-link" onClick={() => onNavigate("Leave & holidays")}><span><Icon name="calendar" /> My leave</span><Icon name="chevron" /></button><button className="side-link" onClick={() => onNavigate("Reports")}><span><Icon name="chart" /> My reports</span><Icon name="chevron" /></button></section>
      <div className="dashboard-side-note"><span>✳</span></div>
    </aside></div><footer className="page-footer"><span>Ryte People</span><span>Designed for the everyday.</span></footer>
  </div>;
}

function CheckIn({ record, session, schedule, onToggle, onResolve }: { record?: AttendanceRecord | null; session: AttendanceSession; schedule: EmployeeWorkSchedule; onToggle: () => void; onResolve: (choice: "leave" | "correction") => void }) {
  const [now, setNow] = useState(0);
  const [showResolutionOptions, setShowResolutionOptions] = useState(false);
  const resolutionDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = resolutionDialog.current;
    if (!dialog) return;
    if (showResolutionOptions && !dialog.open) dialog.showModal();
    if (!showResolutionOptions && dialog.open) dialog.close();
  }, [showResolutionOptions]);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session.startedAt]);
  if (record?.status === "On leave") return <div className="checkin-card"><h3 role="status">On leave</h3></div>;
  const timeZone = schedule.timeZone || "Asia/Kolkata";
  const todayWeekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone }).format(new Date());
  const hasWorkSchedule = Boolean(schedule.workingDays.length && schedule.startTime && schedule.endTime);
  const isScheduledToday = schedule.workingDays.includes(todayWeekday);
  const blocked = !session.priorDayResolved && session.startedAt === null;
  const outsideSchedule = hasWorkSchedule && now > 0 && !checkInWithinSchedule(schedule, now);
  const scheduleBlocked = session.startedAt === null && (!hasWorkSchedule || !isScheduledToday || !now || outsideSchedule);
  const leaveLabel = halfDayLeaveLabel(record);
  const duringLeave = isDuringHalfDayLeave(record, now);
  const timerEnd = record?.leave_checkout_at ? Math.min(now, Date.parse(record.leave_checkout_at)) : now;
  const elapsedMs = session.elapsedMs + (session.startedAt !== null && now ? Math.max(0, timerEnd - session.startedAt) : 0);
  const seconds = Math.floor(elapsedMs / 1000);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
  const status = leaveLabel && record ? halfDayAttendanceStatus(record, now) : session.startedAt !== null ? "Present" : session.checkedOut ? statusForWorkedTime(elapsedMs) : blocked ? "Action required" : !hasWorkSchedule ? "Schedule required" : !isScheduledToday ? "Not scheduled today" : "Absent";
  const title = session.startedAt !== null ? "You’re on the clock" : blocked ? "Resolve yesterday first" : !hasWorkSchedule ? "Work schedule required" : !isScheduledToday ? "Not scheduled today" : outsideSchedule ? "Outside working hours" : session.checkedOut ? "Ready to check in again?" : "Ready to work?";
  const detail = blocked ? "Apply leave or request a correction for the missed day before checking in." : !hasWorkSchedule ? "Ask HR to assign your schedule before checking in." : !isScheduledToday ? "Your assigned schedule does not include today." : outsideSchedule && session.startedAt === null ? "Check-in is available only during your scheduled working hours." : "Your work timer";
  const scheduleLabel = hasWorkSchedule ? `${schedule.workingDays.map(day => day.slice(0, 3)).join(" · ")} · ${formatTime12(schedule.startTime)}–${formatTime12(schedule.endTime)}` : "No working schedule assigned";
  return <div className="checkin-card"><div className="checkin-header"><span className="checkin-icon"><Icon name="clock" /></span><span className="checkin-status" role="status">{status}</span></div>{!duringLeave && <h3>{title}</h3>}<div className="checkin-time" aria-label={`Work timer: ${Math.floor(seconds / 3600)} hours, ${Math.floor(seconds / 60) % 60} minutes, ${seconds % 60} seconds`}>{time}</div><p>{duringLeave ? "Time worked" : detail}</p>{!duringLeave && <button className="button checkin-button" disabled={blocked || scheduleBlocked} onClick={onToggle}>{session.startedAt !== null ? "Check out" : session.checkedOut ? "Check in again" : "Check in"}</button>}<small>{scheduleLabel} · {timeZone}</small>{blocked && !duringLeave && <><button type="button" className="checkin-resolve" aria-haspopup="dialog" onClick={() => setShowResolutionOptions(true)}>Resolve prior day</button><dialog ref={resolutionDialog} className="checkin-resolution-dialog" aria-labelledby="resolve-prior-title" onCancel={event => { event.preventDefault(); setShowResolutionOptions(false); }} onClose={() => setShowResolutionOptions(false)}><h2 id="resolve-prior-title">Resolve prior day</h2><p>Choose how to resolve the missed day before checking in.</p><div className="checkin-resolutions"><button type="button" className="button button-secondary" onClick={() => { setShowResolutionOptions(false); onResolve("leave"); }}>Apply leave</button><button type="button" className="button button-secondary" onClick={() => { setShowResolutionOptions(false); onResolve("correction"); }}>Request correction</button><button type="button" className="button button-secondary" onClick={() => setShowResolutionOptions(false)}>Cancel</button></div></dialog></>}</div>;
}

function AccessPanel({ role, onNavigate }: { role: PreviewRole; onNavigate: (page: string) => void }) {
  if (role === "admin" || role === "super-admin") return <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Administration</h2></div><span className="access-tag">{roleLabels[role]}</span></div><div className="access-list"><button onClick={() => onNavigate("People")}><span className="access-count"><Icon name="people" /></span><span><strong>People and onboarding</strong></span><Icon name="chevron" /></button><button onClick={() => onNavigate("Attendance")}><span className="access-count"><Icon name="clock" /></span><span><strong>Attendance corrections</strong></span><Icon name="chevron" /></button><button onClick={() => onNavigate("Settings")}><span className="access-count"><Icon name="settings" /></span><span><strong>Workspace settings</strong></span><Icon name="chevron" /></button></div></section>;
  return <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Attendance visibility</h2></div><span className="access-tag">{roleLabels[role]}</span></div><div className="designation-panel"><span className="dashboard-card-icon lavender"><Icon name="people" /></span><div><strong>{role === "leadership" ? "Attendance history, including Leadership" : "Attendance history outside Leadership"}</strong><p>{role === "leadership" ? "Your role includes Manager visibility and Leadership attendance history." : "Your role provides attendance history for employees outside the Leadership Team."}</p></div><button className="button button-secondary" onClick={() => onNavigate("Attendance")}>View attendance</button></div><p className="access-footnote">Approvals appear only when a request is assigned to you.</p></section>;
}
