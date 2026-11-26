
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { attendanceDate, formatClock, type AttendanceSession } from "./attendance-types";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";

type AttendanceRecord = {
  id: string;
  employee: string;
  designation: "Employee" | "Manager" | "Leadership Team";
  department: string;
  dateValue: string;
  dateLabel: string;
  dayOffset?: number;
  checkIn: string;
  checkOut: string;
  correctionPending?: boolean;
  inProgress?: boolean;
};

type Correction = {
  id: string;
  employee: string;
  dateValue: string;
  dateLabel: string;
  dayOffset: number;
  checkInTime: string;
  checkOutTime: string;
  comments: string;
  screenshot?: File;
  status: "Pending" | "Updated" | "Rejected";
  reviewNote?: string;
  reviewedAt?: string;
  savedCheckIn?: string;
  savedCheckOut?: string;
};

type Mode = "correction" | "leave" | null;

export type AttendanceLeaveSubmission = { date: string; leaveType: string; reason: string };

const startingRecords: AttendanceRecord[] = [
  { id: "alex-19", employee: "Alex Lee", designation: "Employee", department: "Product & Design", dateValue: "2026-11-19", dateLabel: "Thu, 19 Nov", dayOffset: -1, checkIn: "09:06", checkOut: "" },
  { id: "alex-18", employee: "Alex Lee", designation: "Employee", department: "Product & Design", dateValue: "2026-11-18", dateLabel: "Wed, 18 Nov", dayOffset: -5, checkIn: "09:03", checkOut: "17:25" },
  { id: "alex-17", employee: "Alex Lee", designation: "Employee", department: "Product & Design", dateValue: "2026-11-17", dateLabel: "Tue, 17 Nov", dayOffset: -6, checkIn: "09:00", checkOut: "16:45" },
  { id: "alex-16", employee: "Alex Lee", designation: "Employee", department: "Product & Design", dateValue: "2026-11-16", dateLabel: "Mon, 16 Nov", dayOffset: -7, checkIn: "09:02", checkOut: "17:44" },
  { id: "jordan-19", employee: "Jordan Morgan", designation: "Manager", department: "Development and Operations Team", dateValue: "2026-11-19", dateLabel: "Thu, 19 Nov", dayOffset: -4, checkIn: "08:55", checkOut: "17:45" },
  { id: "maya-18", employee: "Maya Patel", designation: "Employee", department: "Development Team", dateValue: "2026-11-18", dateLabel: "Wed, 18 Nov", dayOffset: -5, checkIn: "09:03", checkOut: "", correctionPending: true },
  { id: "sam-19", employee: "Sam Kim", designation: "Leadership Team", department: "Management Team", dateValue: "2026-11-19", dateLabel: "Thu, 19 Nov", dayOffset: -4, checkIn: "09:10", checkOut: "18:20" },
];

const startingCorrections: Correction[] = [{ id: "COR-204", employee: "Maya Patel", dateValue: "2026-11-18", dateLabel: "Wed, 18 Nov", dayOffset: -5, checkInTime: "09:03", checkOutTime: "17:30", comments: "Completed a client call that ran past the scheduled end time.", status: "Pending" }];
const missedPunchId = "alex-19";

function isScheduledOnDate(schedule: EmployeeWorkSchedule | undefined, dateValue: string) {
  if (!schedule?.workingDays.length) return false;
  const [year, month, day] = dateValue.split("-").map(Number);
  if (!year || !month || !day) return false;
  const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
  return schedule.workingDays.includes(weekday);
}

function localDate(offset: number, timeZone = "Asia/Kolkata") {
  return attendanceDate(offset, timeZone);
}

function workedMinutes(checkIn: string, checkOut: string) {
  if (!checkIn || !checkOut) return null;
  const [inHour, inMinute] = checkIn.split(":").map(Number);
  const [outHour, outMinute] = checkOut.split(":").map(Number);
  let total = outHour * 60 + outMinute - (inHour * 60 + inMinute);
  if (total < 0) total += 24 * 60;
  return total;
}

function recordStatus(record: AttendanceRecord) {
  if (record.inProgress) return "In progress";
  if (record.correctionPending) return "Correction pending";
  const total = workedMinutes(record.checkIn, record.checkOut);
  if (total === null) return "Missing punch";
  return total < 480 ? "Half day" : "Present";
}

function durationLabel(minutes: number | null) {
  if (minutes === null) return "—";
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

export function AttendancePage({ role, session, schedules, onTogglePunch, onResolvePriorDay, onCreateLeaveRequest, onNavigate, approvalOnly = false, onBackToApprovals }: { role: PreviewRole; session: AttendanceSession; schedules: Record<string, EmployeeWorkSchedule>; onTogglePunch: () => void; onResolvePriorDay: () => void; onCreateLeaveRequest: (request: AttendanceLeaveSubmission) => void; onNavigate: (page: string) => void; approvalOnly?: boolean; onBackToApprovals?: () => void }) {
  const schedule = schedules["Alex Lee"] ?? { workingDays: [], startTime: "", endTime: "", contractedHours: "", timeZone: "Asia/Kolkata" };
  const [records, setRecords] = useState(startingRecords);
  const [corrections, setCorrections] = useState(startingCorrections);
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [search, setSearch] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [attendanceView, setAttendanceView] = useState<"history" | "approvals">("history");
  const [mode, setMode] = useState<Mode>(null);
  const [selectedRecord, setSelectedRecord] = useState<AttendanceRecord | null>(null);
  const [correctedCheckIn, setCorrectedCheckIn] = useState("");
  const [correctedCheckOut, setCorrectedCheckOut] = useState("17:30");
  const [comments, setComments] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [leaveType, setLeaveType] = useState("Paid leave");
  const [notice, setNotice] = useState("");
  const [rejectingId, setRejectingId] = useState("");
  const [editingCorrectionId, setEditingCorrectionId] = useState("");
  const [editCheckIn, setEditCheckIn] = useState("");
  const [editCheckOut, setEditCheckOut] = useState("");
  const [editError, setEditError] = useState("");
  const [reviewReason, setReviewReason] = useState("");
  const [now, setNow] = useState(0);
  const [todayLabel, setTodayLabel] = useState("Today");

  useEffect(() => {
    setTodayLabel(new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: schedule.timeZone || "Asia/Kolkata" }).format(new Date()));
    setRecords(current => current.map(record => {
      const date = localDate(record.dayOffset ?? 0, schedule.timeZone || "Asia/Kolkata");
      return { ...record, dateValue: date.value, dateLabel: date.label };
    }));
    setCorrections(current => current.map(correction => {
      const date = localDate(correction.dayOffset, schedule.timeZone || "Asia/Kolkata");
      return { ...correction, dateValue: date.value, dateLabel: date.label };
    }));
  }, [schedule.timeZone]);

  useEffect(() => setAttendanceView(approvalOnly ? "approvals" : "history"), [approvalOnly]);

  useEffect(() => {
    setNow(Date.now());
    if (session.startedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [session.startedAt]);

  const isAdmin = role === "admin" || role === "super-admin";
  const canReview = role === "admin" || role === "super-admin";
  const isManager = role === "manager";
  const isLeadership = role === "leadership";
  const timeZone = schedule.timeZone || "Asia/Kolkata";
  const todayWeekday = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone }).format(new Date());
  const isScheduledToday = schedule.workingDays.includes(todayWeekday);
  const hasWorkSchedule = schedule.workingDays.length > 0 && Boolean(schedule.startTime && schedule.endTime);
  const scheduleDays = schedule.workingDays.length ? schedule.workingDays.map(day => day.slice(0, 3)).join(" · ") : "No working days assigned";
  const priorDayDate = localDate(-1, timeZone).value;
  const exception = records.find(record => record.id === missedPunchId && record.dateValue === priorDayDate && isScheduledOnDate(schedules[record.employee], record.dateValue)) ?? null;
  const todayRecord = session.lastCheckInAt === null ? null : {
    id: "today", employee: "Alex Lee", designation: "Employee" as const, department: "Product & Design", dateValue: "today", dateLabel: "Today", checkIn: formatClock(session.lastCheckInAt), checkOut: session.startedAt !== null ? "Working" : session.lastCheckOutAt ? formatClock(session.lastCheckOutAt) : "", inProgress: session.startedAt !== null,
  };

  const visibleRecords = useMemo(() => {
    const todayAlreadyListed = todayRecord && records.some(record => record.employee === todayRecord.employee && record.dateValue === localDate(0, timeZone).value);
    const source = todayRecord && !todayAlreadyListed ? [todayRecord, ...records] : records;
    return source.filter(record => {
      const inScope = isAdmin || isLeadership || (isManager && record.designation !== "Leadership Team") || (!isAdmin && !isLeadership && !isManager && record.employee === "Alex Lee");
      const matchesSearch = !search.trim() || `${record.employee} ${record.department}`.toLowerCase().includes(search.trim().toLowerCase());
      const status = recordStatus(record);
      const scheduled = record.dateValue === "today" ? isScheduledToday : isScheduledOnDate(schedules[record.employee], record.dateValue);
      const offScheduleException = (status === "Missing punch" || status === "Correction pending") && !scheduled;
      const dateValue = record.dateValue === "today" ? localDate(0, timeZone).value : record.dateValue;
      const matchesDate = !selectedDate || dateValue === selectedDate;
      return inScope && !offScheduleException && matchesSearch && matchesDate && (statusFilter === "All statuses" || status === statusFilter);
    });
  }, [records, todayRecord, isAdmin, isLeadership, isManager, search, statusFilter, selectedDate, schedules, isScheduledToday]);

  const visibleCorrections = useMemo(() => corrections.filter(correction => isScheduledOnDate(schedules[correction.employee], correction.dateValue)), [corrections, schedules]);
  const pendingCorrectionCount = visibleCorrections.filter(correction => correction.status === "Pending").length;

  const elapsedMs = session.elapsedMs + (session.startedAt !== null && now ? now - session.startedAt : 0);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const elapsed = [Math.floor(elapsedSeconds / 3600), Math.floor(elapsedSeconds / 60) % 60, elapsedSeconds % 60].map(value => String(value).padStart(2, "0")).join(":");
  const completedMinutes = visibleRecords.reduce((sum, record) => sum + (record.inProgress ? Math.floor(elapsedMs / 60_000) : workedMinutes(record.checkIn, record.checkOut) ?? 0), 0);

  function openForm(nextMode: Exclude<Mode, null>, record: AttendanceRecord) {
    setSelectedRecord(record);
    setCorrectedCheckIn(record.checkIn || "09:00");
    setCorrectedCheckOut(record.checkOut || "17:30");
    setComments("");
    setScreenshot(null);
    setMode(nextMode);
    setNotice("");
  }

  function submitResolution(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRecord) return;
    const id = `REQ-${Date.now()}`;
    const date = selectedRecord.dateValue === "today" ? localDate(0, timeZone) : { value: selectedRecord.dateValue, label: selectedRecord.dateLabel };
    if (mode === "correction") {
      const recordId = selectedRecord.dateValue === "today" ? `attendance-${selectedRecord.employee}-${date.value}` : selectedRecord.id;
      const correction: Correction = { id, employee: selectedRecord.employee, dateValue: date.value, dateLabel: date.label, dayOffset: selectedRecord.dayOffset ?? 0, checkInTime: correctedCheckIn, checkOutTime: correctedCheckOut, comments: comments.trim(), screenshot: screenshot ?? undefined, status: "Pending" };
      setCorrections(current => [correction, ...current]);
      setRecords(current => current.some(item => item.employee === selectedRecord.employee && item.dateValue === date.value)
        ? current.map(item => item.employee === selectedRecord.employee && item.dateValue === date.value ? { ...item, correctionPending: true } : item)
        : [{ ...selectedRecord, id: recordId, dateValue: date.value, dateLabel: date.label, correctionPending: true }, ...current]);
    } else onCreateLeaveRequest({ date: date.value, leaveType, reason: comments.trim() });
    if (selectedRecord.id === missedPunchId) onResolvePriorDay();
    setNotice(mode === "correction" ? `Correction request submitted for ${selectedRecord.dateLabel}. You can now check in.` : `Leave request submitted for ${selectedRecord.dateLabel}. You can now check in.`);
    setMode(null);
    setSelectedRecord(null);
    setScreenshot(null);
    if (mode === "leave") onNavigate("Leave & holidays");
  }

  function openCorrectionEditor(correction: Correction) {
    const record = records.find(item => item.employee === correction.employee && item.dateValue === correction.dateValue);
    setEditingCorrectionId(correction.id);
    setRejectingId("");
    setEditCheckIn(correction.checkInTime || record?.checkIn || "");
    setEditCheckOut(correction.checkOutTime || record?.checkOut || "");
    setEditError(record ? "" : `Attendance for ${correction.dateLabel} could not be found.`);
  }

  function saveCorrectionAttendance(event: React.FormEvent<HTMLFormElement>, correction: Correction) {
    event.preventDefault();
    const record = records.find(item => item.employee === correction.employee && item.dateValue === correction.dateValue);
    if (!record) {
      setEditError(`Attendance for ${correction.dateLabel} could not be found.`);
      return;
    }
    const totalMinutes = workedMinutes(editCheckIn, editCheckOut);
    if (!editCheckIn || !editCheckOut || totalMinutes === null) {
      setEditError("Enter both check-in and check-out times for this date.");
      return;
    }
    if (totalMinutes === 0) {
      setEditError("Check-out must be later than check-in.");
      return;
    }
    const reviewedAt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date());
    setRecords(current => current.map(item => item.id === record.id ? { ...item, checkIn: editCheckIn, checkOut: editCheckOut, correctionPending: false } : item));
    setCorrections(current => current.map(item => item.id === correction.id ? { ...item, status: "Updated", savedCheckIn: editCheckIn, savedCheckOut: editCheckOut, reviewNote: "Attendance record updated.", reviewedAt } : item));
    setNotice(`Attendance updated for ${correction.employee} on ${correction.dateLabel}.`);
    setEditingCorrectionId("");
    setEditError("");
  }

  function reviewCorrection(id: string, decision: "Rejected", decisionReason = "") {
    const correction = corrections.find(item => item.id === id);
    if (!correction) return;
    const reviewedAt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date());
    setCorrections(current => current.map(item => item.id === id ? { ...item, status: decision, reviewNote: decisionReason, reviewedAt } : item));
    setRecords(current => current.map(item => item.employee === correction.employee && item.dateValue === correction.dateValue ? { ...item, correctionPending: false } : item));
    setNotice(`The attendance correction for ${correction.employee} was rejected.`);
    setRejectingId("");
    setEditingCorrectionId("");
    setReviewReason("");
  }

  return <section className="attendance-page" aria-labelledby="attendance-title">
    <header className="attendance-heading"><div><h1 id="attendance-title">{approvalOnly ? "Attendance approvals" : "Attendance"}<span className="title-period">.</span></h1><p>{approvalOnly ? "Edit attendance for the requested date or reject the correction." : "Record your workday and review attendance history."}</p></div>{approvalOnly ? <button type="button" className="button button-secondary" onClick={onBackToApprovals}>← All approvals</button> : isAdmin && <span className="attendance-access-tag">All employee records</span>}</header>

    {attendanceView === "history" && <>
    <section className="attendance-workday" aria-label="Today’s workday"><div className="attendance-workday-copy"><p className="attendance-date">Today · {todayLabel}</p><h2>{session.startedAt !== null ? "You’re on the clock." : !hasWorkSchedule ? "Work schedule required." : !isScheduledToday ? "No scheduled workday today." : session.checkedOut ? "Your workday is complete." : session.priorDayResolved ? "Ready to work?" : "Resolve yesterday first."}</h2><p>{session.startedAt !== null ? "Your work time is counting." : !hasWorkSchedule ? "Ask HR to assign your working days and shift before you check in." : !isScheduledToday ? "Your assigned schedule does not include today." : session.priorDayResolved ? "Check in to start recording your hours." : "Choose a resolution for the missing punch before you check in."}</p><div className="attendance-clock-value" aria-label={`Work timer: ${elapsed}`}>{elapsed}</div><span className="attendance-clock-caption">Work timer</span></div><div className="attendance-workday-action"><div className="attendance-schedule"><span>Today’s schedule</span><strong>{scheduleDays} · {schedule.startTime || "--:--"}–{schedule.endTime || "--:--"}</strong><small>{timeZone}</small></div><button className="button attendance-punch-button" disabled={(!session.priorDayResolved && session.startedAt === null) || (!hasWorkSchedule || !isScheduledToday) && session.startedAt === null} onClick={onTogglePunch}>{session.startedAt !== null ? "Check out" : session.checkedOut ? "Check in again" : "Check in"}</button>{!session.priorDayResolved && session.startedAt === null && <small className="attendance-blocked-copy">Resolve the prior day to continue.</small>}</div></section>

    {!session.priorDayResolved && exception && <section className="attendance-exception" aria-labelledby="exception-title"><span className="attendance-exception-mark"><Icon name="clock" /></span><div className="attendance-exception-copy"><h2 id="exception-title">Missing check-out · {exception.dateLabel}</h2><p>Your end time is missing. A reminder was sent one hour after the scheduled end time. Resolve this day before checking in.</p><div className="attendance-exception-actions"><button className="button button-secondary" onClick={() => openForm("correction", exception)}>Request a correction</button><button className="attendance-text-action" onClick={() => openForm("leave", exception)}>Apply leave for this day</button></div></div></section>}
    

    {mode && selectedRecord && <Modal labelledBy="attendance-request-title" className="app-modal-attendance" onClose={() => setMode(null)}><section className="attendance-request-panel" aria-labelledby="attendance-request-title">
      <div className="attendance-panel-heading">
        <div><h2 id="attendance-request-title">{mode === "correction" ? "Request an attendance correction" : "Apply leave for this day"}</h2><p>{selectedRecord.dateLabel} · {selectedRecord.employee}</p></div>
        <button type="button" className="icon-button" aria-label="Close request form" onClick={() => setMode(null)}><Icon name="close" /></button>
      </div>
      <form className="attendance-request-form" onSubmit={submitResolution}>
        {mode === "correction" ? <>
          <label className="attendance-field"><span>Check-in time</span><input type="time" value={correctedCheckIn} onChange={event => setCorrectedCheckIn(event.target.value)} required /></label>
          <label className="attendance-field"><span>Check-out time</span><input type="time" value={correctedCheckOut} onChange={event => setCorrectedCheckOut(event.target.value)} required /></label>
        </> : <label className="attendance-field"><span>Leave type</span><select value={leaveType} onChange={event => setLeaveType(event.target.value)}><option>Paid leave</option><option>Festive leave</option><option>Unpaid leave</option></select></label>}
        <label className="attendance-field attendance-field-wide"><span>{mode === "correction" ? "Comments" : "Reason (optional)"}</span><textarea value={comments} onChange={event => setComments(event.target.value)} required={mode === "correction"} rows={3} placeholder={mode === "correction" ? "Describe the work you completed and why these attendance times need correction." : "Add a note for the approver"} /></label>
        {mode === "correction" && <label className="attendance-field attendance-field-wide"><span>Screenshot of work completed</span><input type="file" accept="image/*" onChange={event => setScreenshot(event.target.files?.[0] ?? null)} /><small>{screenshot ? `Selected: ${screenshot.name}` : "Upload a screenshot that supports the work described in your comments."}</small></label>}
        <footer className="attendance-request-actions"><button className="button button-secondary" type="button" onClick={() => setMode(null)}>Cancel</button><button className="button button-primary" type="submit">{mode === "correction" ? "Submit correction request" : "Submit leave request"}</button></footer>
      </form>
    </section></Modal>}

    {!approvalOnly && <section className="attendance-summary" aria-label="Attendance summary"><div><span>Recorded this week</span><strong>{durationLabel(completedMinutes)}</strong></div><div><span>Days recorded</span><strong>{visibleRecords.filter(record => recordStatus(record) === "Present" || recordStatus(record) === "Half day").length}</strong></div><div><span>Needs attention</span><strong>{visibleRecords.filter(record => recordStatus(record) === "Missing punch" || recordStatus(record) === "Correction pending").length}</strong></div></section>}

    {attendanceView === "history" && <section className="attendance-history" aria-labelledby="attendance-history-title"><header className="attendance-section-heading"><div><h2 id="attendance-history-title">Attendance history</h2><p>{isAdmin ? "Review attendance across the organisation." : isManager ? "Attendance outside the Leadership Team." : isLeadership ? "Attendance history, including the Leadership Team." : "Your recorded workdays and exceptions."}</p></div><div className="attendance-filters">{(isAdmin || isManager || isLeadership) && <label className="attendance-search"><span className="sr-only">Search employees</span><Icon name="search" /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search employees" /></label>}<label className="attendance-date-filter"><span>Date</span><input type="date" aria-label="Filter by date" value={selectedDate} onChange={event => setSelectedDate(event.target.value)} /></label><label className="attendance-filter"><span className="sr-only">Filter by status</span><select aria-label="Filter by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>All statuses</option><option>Present</option><option>Half day</option><option>Missing punch</option><option>Correction pending</option><option>In progress</option></select></label>{(search || selectedDate || statusFilter !== "All statuses") && <button className="attendance-clear-filters" type="button" onClick={() => { setSearch(""); setSelectedDate(""); setStatusFilter("All statuses"); }}>Clear</button>}</div></header>
      {visibleRecords.length ? <div className="attendance-record-list">{visibleRecords.map(record => { const status = recordStatus(record); const minutes = record.inProgress ? Math.floor(elapsedMs / 60_000) : workedMinutes(record.checkIn, record.checkOut); const scheduled = record.dateValue === "today" ? isScheduledToday : isScheduledOnDate(schedules[record.employee], record.dateValue); return <article className="attendance-record" key={record.id}><div className="attendance-record-person"><span className="attendance-avatar" aria-hidden="true">{record.employee.split(" ").map(part => part[0]).join("")}</span><span><strong>{record.employee}</strong><small>{record.dateLabel} · {record.department}</small></span></div><div className="attendance-record-time"><span>Check in</span><strong>{record.checkIn || "—"}</strong></div><div className="attendance-record-time"><span>Check out</span><strong>{record.checkOut || "—"}</strong></div><div className="attendance-record-time"><span>Hours</span><strong>{durationLabel(minutes)}</strong></div><span className={`attendance-status status-${status.toLowerCase().replaceAll(" ", "-")}`}>{status}</span>{record.employee === "Alex Lee" && scheduled && !record.inProgress && status !== "Present" && status !== "Correction pending" && <button className="attendance-text-action attendance-record-action" onClick={() => openForm("correction", record)}>Request correction</button>}</article>; })}</div> : <div className="attendance-empty"><Icon name="calendar" /><strong>No attendance records match these filters.</strong><span>Change the date, status or employee search.</span><button className="attendance-text-action" onClick={() => { setSearch(""); setSelectedDate(""); setStatusFilter("All statuses"); }}>Clear filters</button></div>}
    </section>}

    </>}

    {notice && <p className="attendance-notice" role="status">{notice}</p>}

    {canReview && attendanceView === "approvals" && <section className="attendance-corrections" aria-labelledby="corrections-title"><header className="attendance-section-heading"><div><h2 id="corrections-title">Attendance approvals</h2><p>Edit attendance for the requested date or reject the correction.</p></div><span className="correction-count">{pendingCorrectionCount} pending</span></header>{visibleCorrections.length ? <div className="correction-list">{visibleCorrections.map(correction => <article className="correction-item" key={correction.id}>
      <div className="correction-person"><span className="attendance-avatar" aria-hidden="true">{correction.employee.split(" ").map(part => part[0]).join("")}</span><div><strong>{correction.employee}</strong><small>{correction.dateLabel} · Check-in {correction.checkInTime} · Check-out {correction.checkOutTime}</small></div></div>
      <p>{correction.comments}{correction.screenshot && <small className="correction-attachment">Screenshot attached: {correction.screenshot.name}</small>}</p>
      {correction.status === "Pending" ? editingCorrectionId === correction.id ? <Modal labelledBy={`attendance-edit-title-${correction.id}`} className="app-modal-attendance" onClose={() => { setEditingCorrectionId(""); setEditError(""); }}><section className="attendance-request-panel"><div className="attendance-panel-heading"><div><h2 id={`attendance-edit-title-${correction.id}`}>Edit attendance</h2><p>{correction.employee} · {correction.dateLabel}</p></div><button type="button" className="icon-button" aria-label="Close attendance editor" onClick={() => { setEditingCorrectionId(""); setEditError(""); }}><Icon name="close" /></button></div><form className="correction-edit-form" onSubmit={event => saveCorrectionAttendance(event, correction)}>
        <div className="attendance-field"><span>Attendance date</span><input type="text" value={`${correction.dateLabel} · ${correction.dateValue}`} readOnly /></div>
        <label className="attendance-field"><span>Check-in time</span><input type="time" value={editCheckIn} onChange={event => setEditCheckIn(event.target.value)} required /></label>
        <label className="attendance-field"><span>Check-out time</span><input type="time" value={editCheckOut} onChange={event => setEditCheckOut(event.target.value)} required /></label>
        {editError && <p className="correction-edit-error" role="alert">{editError}</p>}
        <footer className="correction-edit-actions"><button className="button button-secondary" type="button" onClick={() => { setEditingCorrectionId(""); setEditError(""); }}>Cancel</button><button className="button button-primary" type="submit">Save attendance</button></footer>
      </form></section></Modal> : rejectingId === correction.id ? <Modal labelledBy={`attendance-reject-title-${correction.id}`} className="app-modal-attendance" onClose={() => setRejectingId("")}><section className="attendance-request-panel"><div className="attendance-panel-heading"><div><h2 id={`attendance-reject-title-${correction.id}`}>Reject attendance correction</h2><p>{correction.employee} · {correction.dateLabel}</p></div><button type="button" className="icon-button" aria-label="Close rejection form" onClick={() => setRejectingId("")}><Icon name="close" /></button></div><form className="correction-reject-form" onSubmit={event => { event.preventDefault(); if (reviewReason.trim()) reviewCorrection(correction.id, "Rejected", reviewReason.trim()); }}><label className="attendance-field"><span>Reason for rejection</span><textarea value={reviewReason} onChange={event => setReviewReason(event.target.value)} required rows={2} /></label><div><button className="button button-secondary" type="button" onClick={() => setRejectingId("")}>Cancel</button><button className="button button-primary" type="submit">Confirm rejection</button></div></form></section></Modal> : <div className="correction-actions"><button type="button" className="button button-secondary" onClick={() => { setRejectingId(correction.id); setReviewReason(""); }}>Reject</button><button type="button" className="button button-primary" onClick={() => openCorrectionEditor(correction)}>Edit attendance</button></div> : <div className="correction-outcome"><span className={`attendance-status status-${correction.status.toLowerCase()}`}>{correction.status}</span>{correction.status === "Updated" && correction.savedCheckIn && correction.savedCheckOut && <small>Saved attendance · {correction.savedCheckIn}–{correction.savedCheckOut}</small>}<small>{correction.reviewedAt}{correction.reviewNote ? ` · ${correction.reviewNote}` : ""}</small></div>}
    </article>)}</div> : <div className="attendance-empty"><strong>No attendance correction requests.</strong><span>New requests from employees will appear here.</span></div>}</section>}
    {!approvalOnly && <footer className="page-footer"><span>Ryte People</span><span>Schedule: 09:00–18:00 · {timeZone}</span></footer>}
  </section>;
}
