
import { Icon } from "@/components/icon";
import { useEffect, useState } from "react";
import type { AttendanceSession } from "@/features/attendance/attendance-types";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";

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

type Props = { role: PreviewRole; onNavigate: (page: string) => void; attendanceSession: AttendanceSession; schedule: EmployeeWorkSchedule; onToggleAttendance: () => void };

export function Dashboard({ role, onNavigate, attendanceSession, schedule, onToggleAttendance }: Props) {
  const isAdmin = role === "admin" || role === "super-admin";
  const isDesignated = role === "manager" || role === "leadership";
  const [todayLabel, setTodayLabel] = useState("");
  useEffect(() => setTodayLabel(new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" }).format(new Date())), []);
  return <div className="dashboard">
    <div className="dashboard-heading"><div><h1>Welcome back, Alex<span className="title-period">.</span></h1><p>Here’s a look at your workday.</p></div></div>
    <div className="dashboard-grid"><div className="dashboard-primary">
      <section className="day-panel" aria-labelledby="day-heading"><div className="day-copy"><p className="day-date">{todayLabel || "Today"}</p><h2 id="day-heading">Your day, at a glance.</h2><p>Your schedule and time away, together in one place.</p><button className="button button-light" onClick={() => onNavigate("Attendance")}>View my attendance <Icon name="arrow" /></button></div><CheckIn session={attendanceSession} schedule={schedule} onToggle={onToggleAttendance} onResolve={() => onNavigate("Attendance")} /></section>
      <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Your essentials</h2><p>The details you come back to most.</p></div></div><div className="essentials-grid">
        <article className="dashboard-card"><span className="dashboard-card-icon lavender"><Icon name="calendar" /></span><p className="card-label">Paid leave balance</p><div className="card-value">8 <span>days available</span></div><p className="card-detail">2 days pending approval</p><button className="dashboard-link" onClick={() => onNavigate("Leave & holidays")}>View leave <Icon name="arrow" /></button></article>
        <article className="dashboard-card"><span className="dashboard-card-icon peach"><Icon name="clock" /></span><p className="card-label">My attendance</p><div className="card-value">4 <span>days this week</span></div><p className="card-detail">Your personal attendance history</p><button className="dashboard-link" onClick={() => onNavigate("Attendance")}>View history <Icon name="arrow" /></button></article>
        <article className="dashboard-card"><span className="dashboard-card-icon mint"><Icon name="calendar" /></span><p className="card-label">Next holiday</p><div className="card-value card-date">25 <span>December</span></div><p className="card-detail">Holiday · assigned calendar</p><button className="dashboard-link" onClick={() => onNavigate("Leave & holidays")}>View calendar <Icon name="arrow" /></button></article>
      </div></section>
      {(isAdmin || isDesignated) && <AccessPanel role={role} onNavigate={onNavigate} />}
      <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Latest updates</h2><p>A few things to keep you in the loop.</p></div><button className="text-button" onClick={() => onNavigate("Notifications")}>View all <Icon name="arrow" /></button></div><div className="activity-list"><div className="activity-row"><span className="activity-icon lavender"><Icon name="bell" /></span><div><strong>New workplace announcement</strong><p>Take a moment to read the latest team update.</p></div><time>Today</time></div><div className="activity-row"><span className="activity-icon mint"><Icon name="calendar" /></span><div><strong>Your leave request was approved</strong><p>Your personal request has been updated.</p></div><time>Yesterday</time></div></div></section>
    </div><aside className="dashboard-side"><section className="side-panel"><div className="side-heading"><h2>My quick links</h2><p>Pick up where you left off.</p></div><button className="side-link" onClick={() => onNavigate("My Profile")}><span><Icon name="people" /> My profile</span><Icon name="chevron" /></button><button className="side-link" onClick={() => onNavigate("Leave & holidays")}><span><Icon name="calendar" /> My leave</span><Icon name="chevron" /></button><button className="side-link" onClick={() => onNavigate("Reports")}><span><Icon name="chart" /> My reports</span><Icon name="chevron" /></button></section>
      <div className="dashboard-side-note"><span>✳</span><p>Your workspace brings the everyday details together.</p></div>
    </aside></div><footer className="page-footer"><span>Ryte People</span><span>Designed for the everyday.</span></footer>
  </div>;
}

function CheckIn({ session, schedule, onToggle, onResolve }: { session: AttendanceSession; schedule: EmployeeWorkSchedule; onToggle: () => void; onResolve: () => void }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    setNow(Date.now());
    if (session.startedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session.startedAt]);
  const timeZone = schedule.timeZone || "Asia/Kolkata";
  const todayWeekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone }).format(new Date());
  const hasWorkSchedule = Boolean(schedule.workingDays.length && schedule.startTime && schedule.endTime);
  const isScheduledToday = schedule.workingDays.includes(todayWeekday);
  const blocked = !session.priorDayResolved && session.startedAt === null;
  const scheduleBlocked = session.startedAt === null && (!hasWorkSchedule || !isScheduledToday);
  const elapsedMs = session.elapsedMs + (session.startedAt !== null && now ? now - session.startedAt : 0);
  const seconds = Math.floor(elapsedMs / 1000);
  const time = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(value => String(value).padStart(2, "0")).join(":");
  const status = session.startedAt !== null ? "Checked in" : blocked ? "Action required" : !hasWorkSchedule ? "Schedule required" : !isScheduledToday ? "Not scheduled today" : session.checkedOut ? "Checked out" : "Not checked in";
  const title = session.startedAt !== null ? "You’re on the clock" : blocked ? "Resolve yesterday first" : !hasWorkSchedule ? "Work schedule required" : !isScheduledToday ? "Not scheduled today" : session.checkedOut ? "Your workday is complete" : "Ready to work?";
  const detail = blocked ? "Resolve the missed punch before checking in." : !hasWorkSchedule ? "Ask HR to assign your schedule before checking in." : !isScheduledToday ? "Your assigned schedule does not include today." : "Your work timer";
  const scheduleLabel = hasWorkSchedule ? `${schedule.workingDays.map(day => day.slice(0, 3)).join(" · ")} · ${schedule.startTime}–${schedule.endTime}` : "No working schedule assigned";
  return <div className="checkin-card"><div className="checkin-header"><span className="checkin-icon"><Icon name="clock" /></span><span className="checkin-status" role="status">{status}</span></div><h3>{title}</h3><div className="checkin-time" aria-label={`Work timer: ${Math.floor(seconds / 3600)} hours, ${Math.floor(seconds / 60) % 60} minutes, ${seconds % 60} seconds`}>{time}</div><p>{detail}</p><button className="button checkin-button" disabled={blocked || scheduleBlocked} onClick={onToggle}>{session.startedAt !== null ? "Check out" : session.checkedOut ? "Check in again" : "Check in"}</button><small>{scheduleLabel} · {timeZone}</small>{blocked && <button className="checkin-resolve" onClick={onResolve}>Resolve prior day</button>}</div>;
}

function AccessPanel({ role, onNavigate }: { role: PreviewRole; onNavigate: (page: string) => void }) {
  if (role === "admin" || role === "super-admin") return <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Administration</h2><p>HR operations alongside your personal workspace.</p></div><span className="access-tag">{roleLabels[role]}</span></div><div className="access-list"><button onClick={() => onNavigate("People")}><span className="access-count">03</span><span><strong>People and onboarding</strong><small>Create or continue employee records in People</small></span><Icon name="chevron" /></button><button onClick={() => onNavigate("Attendance")}><span className="access-count">02</span><span><strong>Attendance corrections</strong><small>Requests awaiting an Admin review</small></span><Icon name="chevron" /></button><button onClick={() => onNavigate("Settings")}><span className="access-count"><Icon name="settings" /></span><span><strong>Workspace settings</strong><small>Policies, permissions and configuration</small></span><Icon name="chevron" /></button></div></section>;
  return <section className="dashboard-section"><div className="dashboard-section-head"><div><h2>Attendance visibility</h2><p>Additional access from your role.</p></div><span className="access-tag">{roleLabels[role]}</span></div><div className="designation-panel"><span className="dashboard-card-icon lavender"><Icon name="people" /></span><div><strong>{role === "leadership" ? "Attendance history, including Leadership" : "Attendance history outside Leadership"}</strong><p>{role === "leadership" ? "Your role includes Manager visibility and Leadership attendance history." : "Your role provides attendance history for employees outside the Leadership Team."}</p></div><button className="button button-secondary" onClick={() => onNavigate("Attendance")}>View attendance</button></div><p className="access-footnote">Approvals appear only when a request is assigned to you.</p></section>;
}
