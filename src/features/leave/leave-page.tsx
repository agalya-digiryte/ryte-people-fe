import { notificationRequestPath } from "@/features/notifications/notification-request";
import { leaveAvailability } from "./leave-availability";
import type { NotificationTarget } from "@/features/notifications/live-inbox";
import { ScreenshotPreviews } from "@/components/screenshot-previews";
import { showToast } from "@/components/toast";
import { DateInput } from "@/components/date-input";
import { useWorkspaceBack } from "@/components/workspace-back";
import { userApi } from "@/lib/user-api";
import { useVisibleRefresh } from "@/lib/use-visible-refresh";
import { formatTime12 } from "@/lib/time-format";

import { useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type SetStateAction, type ReactNode } from "react";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { approverChain, type ApprovalRule } from "@/features/leave/approval-types";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";
import { getSettingsHolidays, getSettingsPolicy, type SettingsLeavePolicies, type SettingsPolicy } from "@/features/settings/settings-api";
import { leaveBalances, myLeaveRequests, leaveApprovalQueue as fetchLeaveApprovalQueue, leaveApprovalHistory, allLeaveRecords, leaveAwayToday, myCompRequests, compApprovalQueue, compApprovalHistory, submitLeaveRequest, cancelLeaveRequest, decideLeaveRequest, submitCompRequest, submitCompReport, decideCompRequest, uploadLeaveScreenshots, type LeaveRecord, type CompRecord, type LeaveBalances } from "@/features/leave/leave-api";

// Temporarily disabled for comp-off testing; restore after testing.
const ENFORCE_COMP_REPORT_WORK_DATE = false;

type Holiday = { id: string; name: string; date: string; category: string };
type ApprovalEvent = { approver: string; decision: string; at: string; note?: string };
type LeaveStatus = "Awaiting approval" | "Approved" | "Rejected" | "Cancelled" | "Withdrawn";
type LeaveDayPart = { portion: "full" | "half"; half: "first" | "second" };
export type LeaveRequest = {
  id: string;
  userId?: string;
  requestId?: string;
  kind: "leave" | "cancellation";
  employee: string;
  employeeName?: string;
  dayParts?: Record<string, string>;
  dayPeriods?: LeaveRecord["day_periods"];
  screenshotCount?: number;
  designation: "Employee" | "Manager" | "Leadership Team";
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  status: LeaveStatus;
  reason: string;
  canCancel?: boolean;
  firstApprovalCompleted?: boolean | null;
  superAdminApproved?: boolean;
  superAdminIsApprover?: boolean;
  superAdminApprovedBy?: string;
  approvalDetails?: { name: string; approved: boolean; isCurrentUser: boolean; approvedBy?: string | null; approvedByCurrentUser?: boolean }[];
  canDecide?: boolean;
  routeConfigured?: boolean;
  approvers: string[];
  stage: number;
  assignedTo: string;
  history: ApprovalEvent[];
  ledgerEntryId?: string;
  originalRequestId?: string;
};
type CompRequest = {
  id: string;
  userId?: string;
  requestId?: string;
  kind: "prebooking" | "report";
  employee: string;
  employeeName?: string;
  status: "Awaiting approval" | "Pre-approved" | "Pending validation" | "Approved" | "Rejected";
  plannedDate: string;
  createdAt?: string;
  canDecide?: boolean;
  plannedHours?: number;
  superAdminApproved?: boolean;
  superAdminIsApprover?: boolean;
  superAdminApprovedBy?: string;
  approvedByCurrentUser?: boolean;
  approvalDetails?: { name: string; approved: boolean; isCurrentUser: boolean; approvedBy?: string | null; approvedByCurrentUser?: boolean }[];
  plannedStart?: string; plannedEnd?: string; actualStart?: string; actualEnd?: string;
  actualDate?: string;
  actualHours?: number;
  plannedNotes?: string;
  notes: string;
  history: ApprovalEvent[];
  creditDays?: number;
  rejectionReason?: string;
  screenshotCount?: number;
  workReportRequired?: boolean;
};
export type LedgerEntry = {
  id: string;
  employee: string;
  balance: "annual" | "comp-off";
  date: string;
  description: string;
  amount: number;
  status: "Pending" | "Posted" | "Reversed" | "Released";
};
type LeaveTab = "my-leave" | "team" | "holidays" | "comp-off";
type ApprovalTab = "leave" | "cancellations" | "comp-off" | "attendance";
type MyLeaveFilter = "all" | "approved" | "pending" | "cancelled";

type WorkerLeaveProfile = { category: "Employee" | "Consultant"; workPattern: "Full-time" | "Part-time"; joinedOn: string; country: "India" | "United Kingdom" };
const leaveProfiles: Record<string, WorkerLeaveProfile> = {};
function consultantLeaveLimit(joinedOn: string, year: number, policy: SettingsPolicy["consultantLeave"]) {
  const joined = parseDate(joinedOn);
  if (Number.isNaN(joined.getTime())) return 0;
  const eligibleFromMonth = policy?.eligibleFromServiceMonth ?? 2;
  const daysPerMonth = policy?.daysPerMonth ?? 1;
  const annualCap = policy?.annualCap ?? 11;
  const serviceMonthAtJanuary = (year - joined.getFullYear()) * 12 - joined.getMonth() + 1;
  const firstEligibleMonth = Math.max(0, eligibleFromMonth - serviceMonthAtJanuary);
  const eligibleMonths = year < joined.getFullYear() ? 0 : Math.max(0, 12 - firstEligibleMonth);
  return Math.min(annualCap, eligibleMonths * daysPerMonth);
}

export const initialLeaveRequests: LeaveRequest[] = [];

const initialCompRequests: CompRequest[] = [];

export const initialLedger: LedgerEntry[] = [];

function displayLeaveStatus(status: LeaveStatus): "Pending" | "Approved" | "Cancelled" {
  return status === "Awaiting approval" ? "Pending" : status === "Approved" ? "Approved" : "Cancelled";
}

function leaveFromApi(record: LeaveRecord, own: boolean, assigned = false): LeaveRequest {
  const status = record.status === "Pending" ? "Awaiting approval" : record.status;
  const approvers = assigned && status === "Awaiting approval" ? ["Current user"] : [];
  return { id: `${record.user_id}/${record.request_id}`, userId: record.user_id, requestId: record.request_id,
    kind: "leave", employee: own ? "Current user" : record.employee, employeeName: record.employee, dayParts: record.day_parts, dayPeriods: record.day_periods, screenshotCount: record.screenshot_count, designation: "Employee", leaveType: record.leave_type,
    startDate: record.start_date, endDate: record.end_date, days: record.days, status, reason: record.reason,
    canCancel: record.can_cancel, firstApprovalCompleted: record.first_approval_completed, superAdminApproved: record.super_admin_approved, superAdminIsApprover: record.super_admin_is_approver, superAdminApprovedBy: record.super_admin_approved_by, approvalDetails: record.approval_details?.map(item => ({ name: item.name, approved: item.approved, isCurrentUser: item.is_current_user, approvedBy: item.approved_by, approvedByCurrentUser: item.approved_by_current_user })), canDecide: record.can_decide, approvers, stage: 0, assignedTo: approvers[0] ?? "", history: [] };
}

function compFromApi(record: CompRecord, own: boolean): CompRequest {
  return { id: `${record.user_id}/${record.request_id}`, userId: record.user_id, requestId: record.request_id,
    kind: record.actual_date ? "report" : "prebooking", employee: own ? "Current user" : record.employee, employeeName: record.employee,
    status: record.status, canDecide: record.can_decide, superAdminApproved: record.super_admin_approved, superAdminIsApprover: record.super_admin_is_approver, superAdminApprovedBy: record.super_admin_approved_by, approvedByCurrentUser: record.approved_by_current_user, approvalDetails: record.approval_details?.map(item => ({ name: item.name, approved: item.approved, isCurrentUser: item.is_current_user, approvedBy: item.approved_by, approvedByCurrentUser: item.approved_by_current_user })), plannedDate: record.planned_date, createdAt: record.created_at, plannedHours: record.planned_hours,
    actualDate: record.actual_date, actualHours: record.actual_hours, plannedStart: record.planned_start_time, plannedEnd: record.planned_end_time, actualStart: record.actual_start_time, actualEnd: record.actual_end_time, plannedNotes: record.reason,
    notes: record.report ?? record.reason, history: (record.history ?? []).map(item => ({ approver: item.actor, decision: item.decision, at: item.at, note: item.note })), creditDays: record.credit_days, rejectionReason: record.rejection_reason, screenshotCount: record.screenshot_count, workReportRequired: record.controls?.compOffWorkReport ?? true };
}

function LeaveBalanceCard({ label, year, balance, primary = false }: { label: string; year: string; balance: LeaveBalances[string] | undefined; primary?: boolean }) {
  return <div className={primary ? "leave-balance-primary leave-type-balance" : "leave-type-balance"}>
    <span className="leave-metric-icon"><Icon name="calendar" /></span>
    <span className="leave-type-name">{label} · {year}</span>
    <dl>
      <div><dt>Available</dt><dd>{balance ? formatDays(Math.max(0, balance.available)) : "—"}</dd></div>
      <div><dt>Booked</dt><dd>{balance ? formatDays(balance.reserved + balance.used) : "—"}</dd></div>
    </dl>
  </div>;
}

function parseDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(value: string, options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }) {
  return new Intl.DateTimeFormat("en-GB", options).format(parseDate(value));
}

function formatRange(start: string, end: string) {
  return start === end ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`;
}

function formatBookedDates(request: LeaveRequest) {
  const dates = Object.keys(request.dayParts ?? request.dayPeriods ?? {}).sort();
  if (!dates.length) return request.startDate === request.endDate ? formatDate(request.startDate) : null;

  const ranges: { start: string; end: string }[] = [];
  for (const date of dates) {
    const range = ranges.at(-1);
    if (range) {
      const next = parseDate(range.end);
      next.setDate(next.getDate() + 1);
      if (isoDate(next) === date) {
        range.end = date;
        continue;
      }
    }
    ranges.push({ start: date, end: date });
  }

  return ranges.map(({ start, end }) => formatRange(start, end)).join(", ");
}

function formatDays(days: number) {
  const value = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(days);
  return `${value} ${days === 1 ? "day" : "days"}`;
}

function halfDaySplitTime(startTime?: string) {
  if (!startTime || !/^\d{2}:\d{2}$/.test(startTime)) return "";
  const [hours, minutes] = startTime.split(":").map(Number);
  const splitMinutes = hours * 60 + minutes + 270;
  return `${String(Math.floor(splitMinutes / 60) % 24).padStart(2, "0")}:${String(splitMinutes % 60).padStart(2, "0")}`;
}

function scheduledWorkDates(start: string, end: string, holidays: Holiday[], scheduledDays?: string[]) {
  if (!start || !end || end < start) return [];
  const holidayByDate = new Map(holidays.map(holiday => [holiday.date, holiday]));
  const cursor = parseDate(start);
  const last = parseDate(end);
  const dates: string[] = [];
  while (cursor <= last) {
    const iso = isoDate(cursor);
    const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][cursor.getDay()];
    const holiday = holidayByDate.get(iso);
    const isScheduled = scheduledDays ? scheduledDays.includes(weekday) : cursor.getDay() !== 0 && cursor.getDay() !== 6;
    if (holiday?.category === "Weekend working day" || (!holiday && isScheduled)) dates.push(iso);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function statusClass(value: string) {
  return value.toLowerCase().replaceAll(" ", "-");
}

function timestamp() {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", hour12: true }).format(new Date());
}

function HolidayCalendarPreview({ country }: { country?: "India" | "UK" }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [items, setItems] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true); setError("");
      try {
        const result: Holiday[] = []; let cursor: string | undefined;
        do { const page = await getSettingsHolidays(country, cursor, month.getFullYear()); result.push(...page.holidays); cursor = page.nextCursor ?? undefined; } while (cursor);
        if (active) setItems(result);
      } catch { if (active) { setItems([]); setError("Unable to load holidays."); } }
      finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, [country, month.getFullYear()]);
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const today = isoDate(new Date());
  const upcoming = items.filter(item => item.date >= today && item.category !== "Weekend working day").sort((a, b) => a.date.localeCompare(b.date)).slice(0, 2);
  return <section className="leave-calendar-card" aria-labelledby="leave-calendar-heading"><header><h2 id="leave-calendar-heading">Holiday calendar</h2><div className="leave-calendar-nav"><strong>{new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(month)}</strong><button type="button" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>‹</button><button type="button" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>›</button></div></header><div className="leave-calendar-content"><div className="leave-calendar-grid" role="group" aria-label={new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(month)}>{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(day => <span className="leave-calendar-weekday" key={day}>{day}</span>)}{Array.from({length: firstDay}, (_, index) => <span key={`empty-${index}`} />)}{Array.from({length: days}, (_, index) => { const date = isoDate(new Date(month.getFullYear(), month.getMonth(), index + 1)); const holiday = items.find(item => item.date === date && item.category !== "Weekend working day"); return <span className={holiday ? "leave-calendar-day is-holiday" : "leave-calendar-day"} key={date} title={holiday?.name} aria-label={holiday ? `${date}: ${holiday.name}` : date}>{index + 1}</span>; })}</div><aside className="leave-upcoming"><h3>Upcoming holidays</h3>{loading ? <p role="status">Loading holidays…</p> : error ? <p role="alert">{error}</p> : upcoming.length ? upcoming.map(item => <div className="leave-upcoming-item" key={item.id}><span><strong>{formatDate(item.date, {day:"2-digit"})}</strong>{formatDate(item.date, {month:"short"})}</span><div><strong>{item.name}</strong><small>{item.category}</small></div></div>) : <p>No upcoming holidays found.</p>}</aside></div></section>;
}

export function LeavePage({ notificationTarget, onNotificationHandled, onNotificationViewed, currentUserId, holidaysIntent = 0, attendanceReviewing = false, canReviewApprovals = false, pageActive = true, view, resolutionIntent, onLeaveSubmitted, onResolutionHandled, role, approvalRule, currentSchedule, leaveRequests, setLeaveRequests, ledger, setLedger, festiveLeaveCounts, leavePolicies, attendanceApprovalsOpen = false, attendancePendingCount = 0, attendanceContent, onAttendanceApprovalsChange }: { notificationTarget?: NotificationTarget | null; onNotificationHandled?: () => void; onNotificationViewed?: () => void; currentUserId?: string; holidaysIntent?: number; attendanceReviewing?: boolean; canReviewApprovals?: boolean; pageActive?: boolean; view: "leave" | "approvals"; resolutionIntent?: { date: string; token: number }; onLeaveSubmitted?: () => void; onResolutionHandled?: () => void; role: PreviewRole; approvalRule: ApprovalRule; currentSchedule?: EmployeeWorkSchedule | null; leaveRequests: LeaveRequest[]; setLeaveRequests: Dispatch<SetStateAction<LeaveRequest[]>>; ledger: LedgerEntry[]; setLedger: Dispatch<SetStateAction<LedgerEntry[]>>; festiveLeaveCounts: { india: number; uk: number }; leavePolicies: SettingsLeavePolicies; attendanceApprovalsOpen?: boolean; attendancePendingCount?: number; attendanceContent?: ReactNode; onAttendanceApprovalsChange?: (open: boolean) => void }) {
  const [notificationLoaded, setNotificationLoaded] = useState<number | null>(null);
  const currentUser = "Current user";
  const fallbackWorker = leaveProfiles[currentUser] ?? { category: "Employee" as const, workPattern: "Full-time" as const, joinedOn: "", country: "India" as const };
  const [activeTab, setActiveTab] = useState<LeaveTab>("my-leave");
  const [applyFormOpen, setApplyFormOpen] = useState(false);
  const [balancePreviewOpen, setBalancePreviewOpen] = useState(false);
  const [activeApprovalTab, setActiveApprovalTab] = useState<ApprovalTab>("leave");
  useEffect(() => { if (!attendanceApprovalsOpen && activeApprovalTab === "attendance") setActiveApprovalTab("leave"); }, [attendanceApprovalsOpen, activeApprovalTab]);
  const [approvalHistoryOpen, setApprovalHistoryOpen] = useState(false);
  const [compApprovalTab, setCompApprovalTab] = useState<"requests" | "history">("requests");
  const notificationLeave = useRef<LeaveRequest | null>(null);
  const notificationComp = useRef<CompRequest | null>(null);
  const [viewedLeaveId, setViewedLeaveId] = useState("");
  useEffect(() => { if (view !== "approvals") setViewedLeaveId(""); }, [view]);
  const [decisionBusy, setDecisionBusy] = useState<string[]>([]);
  const [compDecisionBusy, setCompDecisionBusy] = useState<string[]>([]);
  const [approvalHistoryDate, setApprovalHistoryDate] = useState("");
  const [myLeaveFilter, setMyLeaveFilter] = useState<MyLeaveFilter>("all");
  useEffect(() => {
    if (view !== "leave" || !resolutionIntent) return;
    setResolutionDate(resolutionIntent.date); setStartDate(resolutionIntent.date); setEndDate(resolutionIntent.date);
    setLeaveType(""); setLeaveDayParts({}); setLeaveError(""); setActiveTab("my-leave"); setApplyFormOpen(true); onResolutionHandled?.();
  }, [view, resolutionIntent?.token]);
  const [today, setToday] = useState(() => isoDate(new Date()));
  const [compRequests, setCompRequests] = useState(initialCompRequests);
  const [compLoading, setCompLoading] = useState(false);
  const [holidaysByYear, setHolidaysByYear] = useState<Record<string, Holiday[]>>({});
  const [holidayYear, setHolidayYear] = useState(() => new Date().getFullYear());
  const [holidayFilter, setHolidayFilter] = useState("All dates");
  const [holidayError, setHolidayError] = useState("");
  const [holidayLoading, setHolidayLoading] = useState(false);
  const [holidayCursor, setHolidayCursor] = useState<string | null>(null);
  const [holidayAttempt, setHolidayAttempt] = useState(0);
  const [adminHolidayCountry, setAdminHolidayCountry] = useState<"India" | "UK">("India");
  const [employeePolicy, setEmployeePolicy] = useState<SettingsPolicy | null>(null);
  const [policyLoading, setPolicyLoading] = useState(false);
  const [policyError, setPolicyError] = useState("");
  const [policyAttempt, setPolicyAttempt] = useState(0);
  const [leaveType, setLeaveType] = useState("Paid leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [leaveNotes, setLeaveNotes] = useState("");
  const [leaveScreenshots, setLeaveScreenshots] = useState<File[]>([]);
  const [leaveSubmitting, setLeaveSubmitting] = useState(false);
  const [leaveDayParts, setLeaveDayParts] = useState<Record<string, LeaveDayPart>>({});
  const [leaveError, setLeaveError] = useState("");
  const [resolutionDate, setResolutionDate] = useState("");
  const setNotice = showToast;
  const [cancelError, setCancelError] = useState("");
  const [backendBalances, setBackendBalances] = useState<LeaveBalances | null>(null);
  const [balanceYear, setBalanceYear] = useState<number | null>(null);
  const [backendError, setBackendError] = useState("");
  const [backendLoading, setBackendLoading] = useState(true);
  const [backendRefresh, setBackendRefresh] = useState(0);
  const [approvalHistoryLoading, setApprovalHistoryLoading] = useState(false);
  const [awayToday, setAwayToday] = useState<{ employee: string; designation: "Employee" | "Manager" | "Leadership Team"; department: string; type: string; initials: string }[]>([]);
  const [leaveHistoryOpen, setLeaveHistoryOpen] = useState(false);
  useWorkspaceBack(() => { setViewedLeaveId(""); setRejectingLeaveId(""); setBackendError(""); if (notificationTarget) onNotificationHandled?.(); }, pageActive && Boolean(viewedLeaveId), view === "approvals" ? "Approvals" : "Leave & holidays", 20);
  useWorkspaceBack(() => setLeaveHistoryOpen(false), pageActive && view === "leave" && leaveHistoryOpen, "Leave & holidays", 20);
  const [leaveHistoryDate, setLeaveHistoryDate] = useState(() => isoDate(new Date()));
  const [leaveHistoryPeople, setLeaveHistoryPeople] = useState<{ employee: string; designation: string; department: string; type: string }[]>([]);
  const [leaveHistoryLoading, setLeaveHistoryLoading] = useState(false);
  const [leaveHistoryError, setLeaveHistoryError] = useState("");
  const [rejectingLeaveId, setRejectingLeaveId] = useState("");
  const [leaveRejectionReason, setLeaveRejectionReason] = useState("");
  const [leaveRejectionError, setLeaveRejectionError] = useState("");
  const [validatingId, setValidatingId] = useState("");
  const [validationError, setValidationError] = useState("");
  const [plannedDate, setPlannedDate] = useState("");
  const [plannedStart, setPlannedStart] = useState("");
  const [plannedEnd, setPlannedEnd] = useState("");
  const [plannedNotes, setPlannedNotes] = useState("");
  const [prebookingOpen, setPrebookingOpen] = useState(false);
  const [compError, setCompError] = useState("");
  const [compBusy, setCompBusy] = useState(false);
  const [workReportError, setWorkReportError] = useState("");
  const [reportingId, setReportingId] = useState("");
  const [viewedCompId, setViewedCompId] = useState("");
  const refreshRevision = useVisibleRefresh(!notificationTarget && pageActive && !applyFormOpen && !prebookingOpen && !viewedLeaveId && !viewedCompId && !reportingId && !validatingId && !leaveSubmitting && !compBusy && decisionBusy.length === 0 && compDecisionBusy.length === 0, "/leave,/approvals,/settings");
  const loadedViews = useRef(new Set<string>());
  const viewCache = useRef<Partial<Record<"leave" | "approvals", { leave?: LeaveRequest[]; comp?: CompRequest[] }>>>({});
  const displayedView = useRef<"leave" | "approvals" | null>(null);
  const [actualDate, setActualDate] = useState("");
  const [actualStart, setActualStart] = useState("");
  const [actualEnd, setActualEnd] = useState("");
  const [actualNotes, setActualNotes] = useState("");
  const [workScreenshots, setWorkScreenshots] = useState<File[]>([]);
  useEffect(() => setToday(isoDate(new Date())), []);

  const isAdmin = role === "admin" || role === "super-admin";
  useEffect(() => { if (holidaysIntent) setActiveTab("holidays"); }, [holidaysIntent]);
  useEffect(() => {
    if (notificationTarget || !pageActive || view !== "leave") return;
    let current = true;
    const cached = viewCache.current.leave;
    if (displayedView.current !== "leave") {
      setLeaveRequests(cached?.leave ?? []); setCompRequests(cached?.comp ?? []);
      displayedView.current = "leave";
    }
    setBackendLoading(!loadedViews.current.has("leave")); setBackendError("");
    const fail = (error: unknown) => { if (current) setBackendError(error instanceof Error ? error.message : "Unable to load leave information."); };
    void Promise.all([
      leaveBalances().then(result => { if (current) { setBackendBalances(result.balances); setBalanceYear(result.year); } }),
      myLeaveRequests().then(result => { if (current) {
        const rows = result.requests.map(item => leaveFromApi(item, true));
        viewCache.current.leave = { ...viewCache.current.leave, leave: rows }; setLeaveRequests(rows);
      } }),
      myCompRequests().then(result => { if (current) {
        const rows = result.requests.map(item => compFromApi(item, true));
        viewCache.current.leave = { ...viewCache.current.leave, comp: rows }; setCompRequests(rows);
      } }),
    ].map(task => task.catch(fail))).finally(() => { if (current) { loadedViews.current.add("leave"); setBackendLoading(false); setCompLoading(false); } });
    return () => { current = false; };
  }, [notificationTarget?.token, backendRefresh, refreshRevision, pageActive, view, setLeaveRequests]);

  useEffect(() => {
    if (notificationTarget || !pageActive || view !== "approvals") return;
    let current = true;
    if (displayedView.current !== "approvals") {
      const cached = viewCache.current.approvals;
      setLeaveRequests(cached?.leave ?? []); setCompRequests(cached?.comp ?? []);
      displayedView.current = "approvals";
    }
    if (activeApprovalTab === "attendance") { setBackendLoading(false); return; }
    const history = approvalHistoryOpen || (activeApprovalTab === "comp-off" && compApprovalTab === "history");
    setBackendError(""); setApprovalHistoryLoading(history);
    if (activeApprovalTab === "comp-off") setCompLoading(!history);
    else setBackendLoading(!history && !loadedViews.current.has("approvals"));
    const load = async () => {
      if (activeApprovalTab === "comp-off") {
        const result = await (history ? compApprovalHistory() : compApprovalQueue());
        if (!current) return;
        const rows = result.requests.map(item => compFromApi(item, item.user_id === currentUserId));
        viewCache.current.approvals = { ...viewCache.current.approvals, comp: rows }; setCompRequests(rows);
      } else {
        const result = await (history ? (isAdmin ? allLeaveRecords() : leaveApprovalHistory()) : fetchLeaveApprovalQueue(isAdmin));
        if (!current) return;
        const rows = result.requests.map(item => leaveFromApi(item, item.user_id === currentUserId, !history));
        viewCache.current.approvals = { ...viewCache.current.approvals, leave: rows }; setLeaveRequests(rows);
      }
    };
    void load().catch(error => { if (current) setBackendError(error instanceof Error ? error.message : "Unable to load approval information."); })
      .finally(() => { if (current) { loadedViews.current.add("approvals"); setBackendLoading(false); setCompLoading(false); setApprovalHistoryLoading(false); } });
    return () => { current = false; };
  }, [notificationTarget?.token, backendRefresh, refreshRevision, isAdmin, currentUserId, pageActive, view, approvalHistoryOpen, activeApprovalTab, compApprovalTab, setLeaveRequests]);
  useEffect(() => {
    if (notificationTarget || !pageActive || view !== "leave" || activeTab !== "team") return;
    let current = true;
    leaveAwayToday().then(result => { if (current) setAwayToday(result.people.map(person => ({ ...person, designation: person.designation === "Leadership Team" ? "Leadership Team" : person.designation === "Manager" ? "Manager" : "Employee", initials: person.employee.trim().slice(0, 2).toUpperCase() }))); }).catch(error => { if (current) setBackendError(error instanceof Error ? error.message : "Unable to load people on leave."); });
    return () => { current = false; };
  }, [notificationTarget?.token, pageActive, view, activeTab, backendRefresh, refreshRevision]);
  const canViewLeaveHistory = isAdmin || role === "manager" || role === "leadership";
  useEffect(() => {
    if (notificationTarget || !pageActive || !leaveHistoryOpen || !canViewLeaveHistory || !leaveHistoryDate) return;
    let active = true;
    setLeaveHistoryLoading(true); setLeaveHistoryError("");
    leaveAwayToday(leaveHistoryDate).then(result => { if (active) setLeaveHistoryPeople(result.people); })
      .catch(error => { if (active) { setLeaveHistoryPeople([]); setLeaveHistoryError(error instanceof Error ? error.message : "Unable to load leave history."); } })
      .finally(() => { if (active) setLeaveHistoryLoading(false); });
    return () => { active = false; };
  }, [notificationTarget?.token, pageActive, leaveHistoryOpen, leaveHistoryDate, canViewLeaveHistory]);
  const isLeadership = role === "leadership";
  const currentDesignation = role === "manager" ? "Manager" : role === "leadership" ? "Leadership Team" : "Employee";
  const currentWorker = employeePolicy ? {
    category: employeePolicy.category,
    workPattern: employeePolicy.workPattern,
    joinedOn: employeePolicy.joiningDate,
    country: employeePolicy.country === "UK" ? "United Kingdom" as const : "India" as const,
  } : fallbackWorker;
  const employeePolicyReady = Boolean(employeePolicy?.schedule && employeePolicy.leavePolicy && (employeePolicy.category !== "Consultant" || employeePolicy.consultantLeave));
  const isConsultant = currentWorker.category === "Consultant";
  const consultantCanTakeLeave = currentWorker.workPattern === "Full-time";
  useEffect(() => { setLeaveType(currentWorker.category === "Consultant" ? "Consultant leave" : "Paid leave"); }, [currentWorker.category]);
  const activeSchedule = employeePolicy?.schedule ?? currentSchedule ?? undefined;
  const halfDaySplit = halfDaySplitTime(activeSchedule?.startTime);
  const firstHalfLabel = activeSchedule?.startTime && halfDaySplit ? `${formatTime12(activeSchedule.startTime)}–${formatTime12(halfDaySplit)}` : "First half";
  const secondHalfLabel = activeSchedule?.endTime && halfDaySplit ? `${formatTime12(halfDaySplit)}–${formatTime12(activeSchedule.endTime)}` : "Second half";
  const leaveToday = activeSchedule?.timeZone ? new Intl.DateTimeFormat("en-CA", { timeZone: activeSchedule.timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()) : isoDate(new Date());
  const assignedLeavePolicy = employeePolicy?.leavePolicy ?? (currentWorker.country === "India" ? leavePolicies.india : leavePolicies.uk);
  const holidayCountry = isAdmin ? adminHolidayCountry : employeePolicy?.country ?? (currentWorker.country === "India" ? "India" : "UK");
  const holidayCountryName = holidayCountry === "UK" ? "United Kingdom" : "India";
  const holidayCacheKey = `${holidayCountry}:${holidayYear}`;
  const holidayYears = [new Date().getFullYear(), new Date().getFullYear() + 1];
  useEffect(() => {
    if (notificationTarget || !pageActive || !applyFormOpen || !startDate || !employeePolicy?.country) return;
    const year = Number(startDate.slice(0, 4));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return;
    let current = true;
    async function loadRequestCalendar() {
      try {
        const items: Holiday[] = [];
        let cursor: string | undefined;
        do {
          const page = await getSettingsHolidays(isAdmin ? employeePolicy!.country : undefined, cursor, year);
          items.push(...page.holidays);
          cursor = page.nextCursor ?? undefined;
        } while (cursor);
        if (current) setHolidaysByYear(existing => ({ ...existing, [`${employeePolicy!.country}:${year}`]: items }));
      } catch (error) {
        if (current) setLeaveError(error instanceof Error ? error.message : "Unable to load the holiday calendar.");
      }
    }
    void loadRequestCalendar();
    return () => { current = false; };
  }, [notificationTarget?.token, pageActive, applyFormOpen, startDate, employeePolicy, isAdmin]);
  useEffect(() => {
    if (notificationTarget || !pageActive || view !== "leave") return;
    let current = true;
    setPolicyLoading(true);
    setPolicyError("");
    getSettingsPolicy().then(policy => {
      if (!current) return;
      setEmployeePolicy(policy);
      if (!policy.schedule || !policy.leavePolicy || (policy.category === "Consultant" && !policy.consultantLeave)) {
        setPolicyError("Your work schedule or leave policy has not been configured yet. Ask an Admin to finish Settings.");
      }
    }).catch(error => {
      if (current) setPolicyError(error instanceof Error ? error.message : "Unable to load your country policy.");
    }).finally(() => { if (current) setPolicyLoading(false); });
    return () => { current = false; };
  }, [notificationTarget?.token, pageActive, view, policyAttempt]);
  useEffect(() => {
    if (notificationTarget || !pageActive || view !== "leave" || activeTab !== "holidays") return;
    let current = true;
    setHolidayLoading(true);
    setHolidayError("");
    const requestedCountry = isAdmin ? adminHolidayCountry : undefined;
    getSettingsHolidays(requestedCountry, undefined, holidayYear).then(result => {
      if (!current) return;
      setHolidaysByYear(value => ({ ...value, [holidayCacheKey]: result.holidays }));
      setHolidayCursor(result.nextCursor);
    }).catch(error => {
      if (current) setHolidayError(error instanceof Error ? error.message : "Unable to load the holiday calendar.");
    }).finally(() => { if (current) setHolidayLoading(false); });
    return () => { current = false; };
  }, [activeTab, adminHolidayCountry, holidayAttempt, holidayYear, holidayCountry, holidayCacheKey, isAdmin, view]);
  const holidays = holidaysByYear[holidayCacheKey] ?? [];
  const assignedHolidayCountry = employeePolicy?.country ?? (currentWorker.country === "India" ? "India" : "UK");
  const applicableHolidays = Object.entries(holidaysByYear).filter(([key]) => key.startsWith(`${assignedHolidayCountry}:`)).flatMap(([, items]) => items);
  const requestWorkDates = scheduledWorkDates(startDate, endDate, applicableHolidays, activeSchedule?.workingDays);

  const requestYear = startDate ? Number(startDate.slice(0, 4)) : balanceYear;
  const previewBalance = leaveType === "Unpaid leave" || requestYear !== balanceYear ? undefined : backendBalances?.[leaveType];
  const requestCalendarReady = !startDate || Boolean(employeePolicy?.country && holidaysByYear[`${employeePolicy.country}:${requestYear}`]);
  const annualBalance = backendBalances?.["Paid leave"]?.available ?? 0;
  const compBalance = backendBalances?.["Comp-off"]?.available ?? 0;
  const ownRequests = leaveRequests.filter(item => item.employee === currentUser);
  const requestCalendarDates = scheduledWorkDates(startDate, endDate, [], ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
  const availability = Object.fromEntries(requestCalendarDates.map(date => [date, leaveAvailability(date, ownRequests, requestWorkDates.includes(date))]));
  const selectionFor = (date: string): LeaveDayPart => {
    const available = availability[date];
    const selected = leaveDayParts[date] ?? { portion: "full", half: "first" };
    if (available.full || available.disabled) return selected;
    return { portion: "half", half: available[selected.half] ? selected.half : available.first ? "first" : "second" };
  };
  const requestDays = requestWorkDates.reduce((total, date) => total + (availability[date]?.disabled ? 0 : selectionFor(date).portion === "half" ? 0.5 : 1), 0);
  const festiveLeaveCount = assignedLeavePolicy.festiveLeave ?? (currentWorker.country === "India" ? festiveLeaveCounts.india : festiveLeaveCounts.uk);
  const festiveLeaveUsed = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Festive leave" && item.status !== "Rejected" && item.status !== "Cancelled" && item.status !== "Withdrawn" && item.startDate.startsWith(today.slice(0, 4))).reduce((sum, item) => sum + item.days, 0);
  const festiveLeaveBalance = backendBalances?.["Festive leave"]?.available ?? 0;
  const consultantRequestsThisYear = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Consultant leave" && item.status !== "Rejected" && item.status !== "Cancelled" && item.status !== "Withdrawn" && item.startDate.startsWith(today.slice(0, 4)));
  const consultantLeavesUsed = consultantRequestsThisYear.reduce((sum, item) => sum + item.days, 0);
  const consultantPolicy = employeePolicy?.consultantLeave ?? leavePolicies.consultant;
  const consultantDaysPerMonth = consultantPolicy?.daysPerMonth ?? 1;
  const consultantEligibleFromMonth = consultantPolicy?.eligibleFromServiceMonth ?? 2;
  const consultantAnnualLimit = consultantLeaveLimit(currentWorker.joinedOn, Number(today.slice(0, 4)), consultantPolicy);
  const reportableCompRequests = compRequests.filter(item => item.employee === currentUser && item.kind === "prebooking" && item.status === "Pre-approved");
  const pendingLeaveDays = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Paid leave" && item.status === "Awaiting approval").reduce((sum, item) => sum + item.days, 0);
  const usedAnnualDays = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Paid leave" && item.status === "Approved" && item.endDate < today).reduce((sum, item) => sum + item.days, 0);
  const scheduledAnnualDays = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Paid leave" && item.status === "Approved" && item.startDate >= today).reduce((sum, item) => sum + item.days, 0);
  const assignedLeave = leaveRequests.filter(item => item.status === "Awaiting approval" && (item.kind === "cancellation" ? isAdmin : item.approvers.includes(currentUser)));
  const assignedComp = canReviewApprovals ? compRequests.filter(item => item.status === "Awaiting approval" || item.status === "Pending validation") : [];
  const leaveApprovalQueue = (isAdmin ? leaveRequests.filter(item => item.status === "Awaiting approval") : assignedLeave).filter(item => item.kind === "leave");
  const cancellationQueue = assignedLeave.filter(item => item.kind === "cancellation");
  const accessibleAway = awayToday.filter(person => isAdmin || isLeadership || person.designation !== "Leadership Team");
  const displayedHolidays = holidays.filter(item => holidayFilter === "All dates" || (holidayFilter === "Upcoming" ? item.date >= today : item.date < today));
  const annualUsed = Math.max(0, usedAnnualDays);
  const filteredOwnRequests = ownRequests.filter(request => myLeaveFilter === "all" || (myLeaveFilter === "approved" && request.status === "Approved") || (myLeaveFilter === "pending" && request.status === "Awaiting approval") || (myLeaveFilter === "cancelled" && ["Rejected", "Cancelled", "Withdrawn"].includes(request.status)));
  const tabs: { id: LeaveTab; label: string }[] = [
    { id: "my-leave" as const, label: "My leave" },
    { id: "team", label: "Team leave" },
    { id: "holidays", label: "Holidays" },
    { id: "comp-off" as const, label: "Comp-off" },
  ];

  async function loadMoreHolidays() {
    if (!holidayCursor) return;
    setHolidayLoading(true);
    setHolidayError("");
    try {
      const result = await getSettingsHolidays(isAdmin ? adminHolidayCountry : undefined, holidayCursor, holidayYear);
      setHolidaysByYear(current => ({ ...current, [holidayCacheKey]: [...(current[holidayCacheKey] ?? []), ...result.holidays] }));
      setHolidayCursor(result.nextCursor);
    } catch (error) {
      setHolidayError(error instanceof Error ? error.message : "Unable to load more holidays.");
    } finally {
      setHolidayLoading(false);
    }
  }

  async function submitLeave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requestDays) { setLeaveError("Choose at least one available working day."); return; }
    setLeaveError("");
    if (!resolutionDate && startDate && startDate < leaveToday) { setLeaveError("Leave must start today or on a future date."); return; }
    if (startDate && endDate && endDate < startDate) { setLeaveError("End date must be on or after the start date."); return; }
    if (resolutionDate && (startDate !== resolutionDate || endDate !== resolutionDate)) { setLeaveError("Resolve leave must be for the selected missed working day only."); return; }
    if (requestDays > 3 && !leaveScreenshots.length) { setLeaveError("Upload a document for leave longer than three working days."); return; }
    if (leaveSubmitting) return;
    setLeaveSubmitting(true);
    try {
      const day_parts = Object.fromEntries(requestWorkDates.map(day => { const value = selectionFor(day); return [day, availability[day].disabled ? "skip" : value.portion === "full" ? "full" : value.half]; }));
      const screenshot_keys = await uploadLeaveScreenshots(leaveScreenshots, true);
      await submitLeaveRequest({ leave_type: leaveType, start_date: startDate, end_date: endDate, reason: leaveNotes.trim(), day_parts, screenshot_keys, ...(resolutionDate ? { attendance_resolution_date: resolutionDate } : {}) });
      setNotice("Leave request submitted for approval.");
      setStartDate(""); setEndDate(""); setLeaveNotes(""); setLeaveScreenshots([]); setLeaveDayParts({});
      setApplyFormOpen(false); setResolutionDate(""); setBackendRefresh(value => value + 1); onLeaveSubmitted?.();
    } catch (error) { setLeaveError(error instanceof Error ? error.message : "Unable to submit leave."); } finally { setLeaveSubmitting(false); }
  }

  async function requestCancellation(request: LeaveRequest) {
    if (!request.userId || !request.requestId) return;
    if (!window.confirm("Cancel this leave request?")) return;
    setCancelError("");
    try {
      await cancelLeaveRequest(request.userId, request.requestId);
      setViewedLeaveId(""); if (notificationTarget) onNotificationHandled?.(); setBackendBalances(null); setNotice("Leave request cancelled."); setBackendRefresh(value => value + 1);
    } catch (error) { setCancelError(error instanceof Error ? error.message : "Unable to cancel leave."); }
  }

  async function approveLeave(id: string) {
    const request = leaveRequests.find(item => item.id === id);
    if (!request?.userId || !request.requestId || decisionBusy.includes(id)) return;
    try {
      setDecisionBusy(current => [...current, id]);
      const result = await decideLeaveRequest(request.userId, request.requestId, "approve");
      setLeaveRequests(current => current.map(item => item.id === id ? leaveFromApi(result.request, item.employee === currentUser) : item));
      setNotice(result.request.status === "Approved" ? "Leave approved." : "Your approval was recorded. The request is still pending."); setBackendRefresh(value => value + 1);
    } catch (error) { setBackendError(error instanceof Error ? error.message : "Unable to approve leave."); } finally { setDecisionBusy(current => current.filter(item => item !== id)); }
  }

  async function rejectLeave(id: string, reason: string) {
    const request = leaveRequests.find(item => item.id === id);
    if (!request?.userId || !request.requestId || decisionBusy.includes(id)) return;
    try {
      setDecisionBusy(current => [...current, id]);
      await decideLeaveRequest(request.userId, request.requestId, "reject", reason);
      setRejectingLeaveId(""); setLeaveRejectionReason(""); setLeaveRejectionError(""); setViewedLeaveId(""); if (notificationTarget) onNotificationHandled?.();
      setNotice("Leave request cancelled."); setBackendRefresh(value => value + 1);
    } catch (error) { setLeaveRejectionError(error instanceof Error ? error.message : "Unable to cancel leave."); } finally { setDecisionBusy(current => current.filter(item => item !== id)); }
  }

  function openLeaveRejection(id: string) {
    setRejectingLeaveId(id); setLeaveRejectionReason(""); setLeaveRejectionError("");
  }

  function workHours(start: string, end: string) {
    if (!start || !end || end <= start) return 0;
    const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
    return (minutes(end) - minutes(start)) / 60;
  }

  async function submitPrebooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setCompError("");
    if (compBusy) return;
    if (plannedDate < leaveToday) { setCompError("Work date must be today or a future date."); return; }
    if (!workHours(plannedStart, plannedEnd)) { setCompError("End time must be later than start time on the same day."); return; }
    setCompBusy(true);
    try {
      const result = await submitCompRequest({ planned_date: plannedDate, start_time: plannedStart, end_time: plannedEnd, reason: plannedNotes.trim() });
      setNotice(result.request.status === "Pre-approved" ? "Comp-off request saved. Report your work after it is completed." : "Comp-off request submitted for approval.");
      setPlannedDate(""); setPlannedStart(""); setPlannedEnd(""); setPlannedNotes(""); setPrebookingOpen(false);
      setBackendRefresh(value => value + 1);
    } catch (error) { setCompError(error instanceof Error ? error.message : "Unable to submit comp-off."); } finally { setCompBusy(false); }
  }

  async function submitWorkReport(event: FormEvent<HTMLFormElement>, prebooking: CompRequest) {
    event.preventDefault(); setWorkReportError("");
    if (compBusy) return;
    if (!prebooking.requestId) return;
    if (prebooking.screenshotCount == null) { setWorkReportError("The leave service needs to be updated before work reports and screenshots can be submitted."); return; }
    if (workHours(actualStart, actualEnd) < 4) { setWorkReportError("Enter a valid time range of at least 4 hours on the same day."); return; }
    setCompBusy(true);
    try {
      const screenshot_keys = await uploadLeaveScreenshots(workScreenshots);
      const result = await submitCompReport(prebooking.requestId, { actual_date: actualDate, start_time: actualStart, end_time: actualEnd, note: actualNotes.trim(), screenshot_keys });
      setNotice(result.request.status === "Approved" ? "Work recorded and comp-off credit added." : "Work report submitted for validation.");
      setReportingId(""); setActualDate(""); setActualStart(""); setActualEnd(""); setActualNotes(""); setWorkScreenshots([]);
      setBackendRefresh(value => value + 1);
    } catch (error) { setWorkReportError(error instanceof Error ? error.message : "Unable to submit the work report."); } finally { setCompBusy(false); }
  }

  async function viewLeaveScreenshot(request: LeaveRequest, index: number) {
    if (!request.userId || !request.requestId) return;
    const tab = window.open("", "_blank");
    try {
      const result = await userApi<{ url: string }>(`/leave/requests/${encodeURIComponent(request.userId)}/${encodeURIComponent(request.requestId)}/screenshots/${index}`);
      if (!tab) throw new Error("Allow pop-ups to view the document.");
      tab.opener = null; tab.location.href = result.url;
    } catch (error) { tab?.close(); setBackendError(error instanceof Error ? error.message : "Unable to open document."); }
  }

  async function viewCompScreenshot(request: CompRequest, index: number) {
    if (!request.userId || !request.requestId) return;
    const tab = window.open("", "_blank");
    try {
      const result = await userApi<{ url: string }>(`/leave/comp-off/${encodeURIComponent(request.userId)}/${encodeURIComponent(request.requestId)}/screenshots/${index}`);
      if (tab) { tab.opener = null; tab.location.href = result.url; }
      else throw new Error("Allow pop-ups to view the screenshot.");
    } catch (error) { tab?.close(); setValidationError(error instanceof Error ? error.message : "Unable to open screenshot."); }
  }

  async function approveCompRequest(id: string) {
    const request = compRequests.find(item => item.id === id);
    if (!request?.userId || !request.requestId || compDecisionBusy.includes(id)) return;
    setCompDecisionBusy(current => [...current, id]);
    try {
      await decideCompRequest(request.userId, request.requestId, "approve");
      setNotice("Comp-off decision saved."); setValidatingId(""); if (notificationTarget) onNotificationHandled?.(); setValidationError("");
      setBackendRefresh(value => value + 1);
    } catch (error) { const message = error instanceof Error ? error.message : "Unable to approve comp-off."; if (validatingId === id) setValidationError(message); else setBackendError(message); } finally { setCompDecisionBusy(current => current.filter(item => item !== id)); }
  }

  async function rejectComp(id: string) {
    const request = compRequests.find(item => item.id === id);
    if (!request?.userId || !request.requestId || compDecisionBusy.includes(id)) return;
    const reason = window.prompt("Enter a reason for rejection:");
    if (!reason?.trim()) return;
    setCompDecisionBusy(current => [...current, id]);
    try {
      await decideCompRequest(request.userId, request.requestId, "reject", reason.trim());
      setNotice("Comp-off request rejected."); setValidatingId(""); if (notificationTarget) onNotificationHandled?.(); setBackendRefresh(value => value + 1);
    } catch (error) { const message = error instanceof Error ? error.message : "Unable to reject comp-off."; if (validatingId === id) setValidationError(message); else setBackendError(message); } finally { setCompDecisionBusy(current => current.filter(item => item !== id)); }
  }

  const compQueue = assignedComp;
  const approvalSubmodules = [
    { id: "leave" as const, label: "Leave requests", count: leaveApprovalQueue.length },
    { id: "comp-off" as const, label: "Comp-off requests", count: compQueue.length },
    ...(isAdmin ? [{ id: "attendance" as const, label: "Attendance requests", count: attendancePendingCount }] : []),
  ];

  useEffect(() => {
    if (!pageActive || !notificationTarget || notificationTarget.request_type === "attendance") return;
    let current = true;
    const target = notificationTarget;
    const id = `${target.request_user_id}/${target.request_id}`;
    setBackendError(""); setViewedLeaveId(""); setViewedCompId(""); setValidatingId(""); setApprovalHistoryOpen(false); setLeaveHistoryOpen(false);
    const load = async () => {
      const path = notificationRequestPath(target);
      if (target.request_type === "leave") {
        const { request } = await userApi<{ request: LeaveRecord }>(path, { cache: "no-store" });
        if (!current) return;
        notificationLeave.current = leaveFromApi(request, view === "leave", view === "approvals");
        setLeaveRequests(old => [...old.filter(item => item.id !== id), notificationLeave.current!]);
        setViewedLeaveId(id);
      } else {
        const { request } = await userApi<{ request: CompRecord }>(path, { cache: "no-store" });
        if (!current) return;
        notificationComp.current = compFromApi(request, view === "leave");
        setCompRequests(old => [...old.filter(item => item.id !== id), notificationComp.current!]);
        setActiveTab("comp-off"); setActiveApprovalTab("comp-off");
        if (view === "approvals") setValidatingId(id); else setViewedCompId(id);
      }
      setBackendLoading(false); setCompLoading(false); setNotificationLoaded(target.token); onNotificationViewed?.();
    };
    void load().catch(error => { if (current) setBackendError(error instanceof Error ? error.message : "Unable to open request."); });
    return () => { current = false; };
  }, [notificationTarget?.token, pageActive, view, backendRefresh]);
  useWorkspaceBack(() => onNotificationHandled?.(), pageActive && Boolean(notificationTarget), view === "approvals" ? "Approvals" : "Leave & holidays", 15);

  if (pageActive && notificationTarget?.request_type === "attendance") return <>{attendanceContent}</>;
  if (pageActive && notificationTarget && notificationLoaded !== notificationTarget.token) return <section className="leave-page"><h1>Request details</h1>{backendError ? <p role="alert">{backendError} <button type="button" onClick={() => setBackendRefresh(value => value + 1)}>Retry</button></p> : <p role="status">Loading request…</p>}</section>;

  if (view === "leave" && leaveHistoryOpen && canViewLeaveHistory) return <section className="leave-page" aria-labelledby="leave-history-title">
    <header className="leave-heading"><div><h1 id="leave-history-title">Leave history</h1></div></header>
    <section className="leave-panel"><header className="leave-section-heading"><div><h2>People on leave</h2><p>{role === "manager" ? "Showing people outside the Leadership Team." : "Showing people across the organisation."}</p></div><label className="leave-field"><span>Date</span><DateInput value={leaveHistoryDate} onChange={setLeaveHistoryDate} /></label></header>
      {leaveHistoryLoading ? <p role="status">Loading leave history…</p> : leaveHistoryError ? <p className="leave-form-error" role="alert">{leaveHistoryError}</p> : !leaveHistoryDate ? <p>Choose a date.</p> : leaveHistoryPeople.length ? <div className="away-list">{leaveHistoryPeople.map((person, index) => <article className="away-row" key={`${person.employee}-${index}`}><span className="leave-avatar" aria-hidden="true">{person.employee.trim().slice(0, 2).toUpperCase()}</span><div><strong>{person.employee}</strong><small>{person.designation} · {person.department || "No department"}</small></div><span className="leave-type-tag">{person.type}</span></article>)}</div> : <p>No people are on approved leave on this date.</p>}
    </section>
  </section>;

  const viewedLeave = leaveRequests.find(request => request.id === viewedLeaveId);
  if (viewedLeave) {
    const canReview = viewedLeave.status === "Awaiting approval" && viewedLeave.canDecide === true;
    const parts = Object.entries(viewedLeave.dayParts ?? {}).sort(([a], [b]) => a.localeCompare(b));
    const partLabel = (part: string) => ({ full: "Full day", first: "First half", second: "Second half", quarter_first: "First quarter", quarter_second: "Second quarter" }[part] ?? part);
    return <section className="leave-page" aria-labelledby="review-leave-title">
      <header className="leave-heading"><div><h1 id="review-leave-title">Leave request</h1><p>Submitted by {viewedLeave.employeeName || viewedLeave.employee}</p></div></header>
      {backendError && <p className="leave-form-error" role="alert">{backendError}</p>}
      {cancelError && <p className="leave-form-error" role="alert">{cancelError}</p>}

      <div className="leave-review-layout"><section className="leave-panel leave-form-panel" aria-labelledby="review-details-title"><header className="leave-panel-heading"><div><h2 id="review-details-title">Request time off</h2></div><span className={`leave-status status-${statusClass(viewedLeave.status)}`}>{displayLeaveStatus(viewedLeave.status)}</span></header>
        <div className="leave-request-form">
          <label className="leave-field"><span>Leave type</span><input value={viewedLeave.leaveType} readOnly /></label>
          <div className="leave-date-fields"><label className="leave-field"><span>Start date</span><input value={formatDate(viewedLeave.startDate)} readOnly /></label><label className="leave-field"><span>End date</span><input value={formatDate(viewedLeave.endDate)} readOnly /></label></div>
          <section className="leave-day-details leave-booked-days" aria-label="Requested days">
            {parts.length ? <table className="leave-booked-table"><thead><tr><th scope="col">Date</th><th scope="col">Day portion</th><th scope="col">Duration</th></tr></thead><tbody>{parts.map(([day, part]) => {
              const period = viewedLeave.dayPeriods?.[day];
              const times = period ? `${formatTime12(period.start_time)}–${formatTime12(period.end_time)}` : "";
              const duration = part === "full" ? 1 : part.startsWith("quarter_") ? 0.25 : 0.5;
              return <tr key={day}><th scope="row"><time dateTime={day}>{formatDate(day, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</time></th><td><div className={`leave-portion-bar is-${part}`} aria-hidden="true"><span /></div><span className="leave-portion-label">{partLabel(part)}</span>{times && <small className="leave-portion-times">{times}</small>}</td><td><span className="leave-duration-chip">{formatDays(duration)}</span></td></tr>;
            })}</tbody><tfoot><tr><th scope="row" colSpan={2}>Total</th><td>{formatDays(viewedLeave.days)}</td></tr></tfoot></table> : <p>Day selections are unavailable for this request.</p>}
          </section>
          <label className="leave-field leave-field-wide"><span>Reason for leave</span><textarea rows={3} value={viewedLeave.reason} readOnly /></label>{(viewedLeave.screenshotCount ?? 0) > 0 && <div className="leave-field leave-field-wide"><span>Documents</span><div>{Array.from({ length: viewedLeave.screenshotCount ?? 0 }, (_, index) => <button key={index} className="button button-secondary" type="button" onClick={() => void viewLeaveScreenshot(viewedLeave, index)}>View document {index + 1}</button>)}</div></div>}
          {rejectingLeaveId === viewedLeave.id && <form className="leave-request-form leave-field-wide" onSubmit={event => { event.preventDefault(); if (!leaveRejectionReason.trim()) { setLeaveRejectionError("Enter a comment to cancel this leave request."); return; } void rejectLeave(viewedLeave.id, leaveRejectionReason); }}><label className="leave-field leave-field-wide"><span>Cancellation comment</span><textarea rows={3} value={leaveRejectionReason} onChange={event => { setLeaveRejectionReason(event.target.value); setLeaveRejectionError(""); }} required /></label>{leaveRejectionError && <p className="leave-form-error" role="alert">{leaveRejectionError}</p>}<footer className="leave-form-actions"><button type="button" className="button button-secondary" onClick={() => setRejectingLeaveId("")}>Back</button><button type="submit" className="button button-primary" disabled={decisionBusy.includes(viewedLeave.id)}>Confirm cancellation</button></footer></form>}
          {rejectingLeaveId !== viewedLeave.id && (canReview || viewedLeave.canCancel) && <footer className="leave-form-actions">{canReview && <button type="button" className="button button-primary" disabled={decisionBusy.includes(viewedLeave.id)} onClick={() => void approveLeave(viewedLeave.id)}>{decisionBusy.includes(viewedLeave.id) ? "Saving…" : "Approve request"}</button>}<button type="button" className="button button-secondary" disabled={decisionBusy.includes(viewedLeave.id)} onClick={() => canReview ? openLeaveRejection(viewedLeave.id) : void requestCancellation(viewedLeave)}>Cancel leave</button></footer>}

        </div>
      </section>
      <aside className="leave-review-sidebar" aria-labelledby="approval-status-title"><h2 id="approval-status-title">Approval status</h2>{viewedLeave.superAdminApproved && !viewedLeave.superAdminIsApprover && <p>Approved by {viewedLeave.superAdminApprovedBy || "Super Admin"}</p>}{viewedLeave.approvalDetails?.length ? viewedLeave.approvalDetails.map((approver, index) => <div className="leave-review-approver" key={index}><strong>{approver.name}</strong><span className={`leave-status ${approver.approved ? "status-approved" : "status-pending"}`}>{approver.approved ? "Approved" : viewedLeave.superAdminApproved ? "Not required" : "Not approved"}</span>{approver.approvedBy && <small>Approved by {approver.approvedBy}</small>}</div>) : <p>Approval details are unavailable. Update the backend and try again.</p>}</aside></div>
    </section>;
  }

  return <section className={`leave-page${view === "approvals" ? " approvals-page" : ""}`} aria-labelledby="leave-title">
    {view === "leave" ? <header className="leave-heading leave-heading-actions-only"><h1 id="leave-title" className="sr-only">Leave &amp; holidays</h1><button type="button" className="button button-primary" disabled={backendLoading || !backendBalances || policyLoading || !employeePolicyReady || Boolean(policyError)} aria-expanded={applyFormOpen} aria-controls="leave-request-panel" onClick={() => { setActiveTab("my-leave"); setResolutionDate(""); setLeaveType(""); setBalancePreviewOpen(false); setApplyFormOpen(true); setLeaveError(""); setNotice(""); }}>Apply leave</button></header> : <h1 id="leave-title" className="sr-only">{view === "approvals" ? "Approvals" : "Leave & holidays"}</h1>}
    {backendLoading && <p role="status">{view === "approvals" ? "Loading approval requests…" : "Loading leave information…"}</p>}
    {backendError && <p className="leave-form-error" role="alert">{backendError} <button className="leave-inline-action" type="button" onClick={() => setBackendRefresh(value => value + 1)}>Retry</button></p>}
    {(!backendLoading || view === "approvals") && <>
    {view === "leave" && policyError && <p className="leave-form-error" role="alert">{policyError} {!isAdmin && <button className="leave-inline-action" type="button" onClick={() => setPolicyAttempt(value => value + 1)}>Retry</button>}</p>}
    {view === "leave" ? <nav className="leave-tabs" aria-label="Leave and holiday sections">{tabs.map(tab => <button key={tab.id} type="button" className={activeTab === tab.id ? "is-active" : ""} aria-current={activeTab === tab.id ? "page" : undefined} onClick={() => { setActiveTab(tab.id); if (tab.id !== "my-leave") setApplyFormOpen(false); setNotice(""); }}>{tab.label}</button>)}</nav> : <nav className="leave-tabs approval-module-tabs" style={attendanceReviewing ? { display: "none" } : undefined} aria-label="Approval submodules">{approvalSubmodules.map(tab => <button key={tab.id} type="button" className={activeApprovalTab === tab.id ? "is-active" : ""} aria-current={activeApprovalTab === tab.id ? "page" : undefined} onClick={() => { setActiveApprovalTab(tab.id); setApprovalHistoryOpen(false); setApprovalHistoryDate(""); setNotice(""); onAttendanceApprovalsChange?.(tab.id === "attendance"); }}>{tab.label}{tab.count > 0 && <span className="leave-tab-count" aria-label={`${tab.count} pending`}>{tab.count}</span>}</button>)}</nav>}

    {cancelError && <p className="leave-form-error" role="alert">{cancelError}</p>}

    {view === "leave" && <>
    {activeTab === "my-leave" && <>
      {(isAdmin || employeePolicyReady) && <>
        <section className="leave-balance-strip leave-type-balances" aria-label="My leave balances">
          {isConsultant ? <LeaveBalanceCard label="Consultant leave" year={today.slice(0, 4)} balance={backendBalances?.["Consultant leave"]} primary /> : <>
            <LeaveBalanceCard label="Paid leave" year={today.slice(0, 4)} balance={backendBalances?.["Paid leave"]} primary />
            <LeaveBalanceCard label="Festive leave" year={today.slice(0, 4)} balance={backendBalances?.["Festive leave"]} />
          </>}
          <LeaveBalanceCard label="Comp-off" year={today.slice(0, 4)} balance={backendBalances?.["Comp-off"]} />
        </section>
        <p className="leave-balance-note">Booked includes approved and pending leave, including days already taken.</p>
      </>}

      {applyFormOpen && <Modal id="leave-request-dialog" labelledBy="leave-request-title" className="app-modal-wide" onClose={() => setApplyFormOpen(false)}><div className={`leave-main-grid leave-request-layout${balancePreviewOpen ? "" : " is-preview-closed"}`} id="leave-request-panel">
        <section className="leave-panel leave-form-panel" aria-labelledby="leave-request-title"><header className="leave-panel-heading"><div><h2 id="leave-request-title">Request time off</h2><p>Choose the dates and leave type. Working days are counted against your assigned calendar.</p></div><span className="leave-policy-chip">{currentWorker.country === "India" ? "India" : "UK"} employee policy</span></header>
          <form className="leave-request-form" onSubmit={submitLeave}>
            <label className="leave-field"><span>Leave type</span><select required disabled={isConsultant && !consultantCanTakeLeave} value={leaveType} onFocus={() => { if (leaveType) setBalancePreviewOpen(true); }} onChange={event => { setLeaveType(event.target.value); setBalancePreviewOpen(Boolean(event.target.value)); }}><option value="" disabled>Choose leave type</option>{isConsultant ? <option>Consultant leave</option> : <><option>Paid leave</option><option>Festive leave</option><option>Unpaid leave</option><option>Comp-off</option></>}</select><small>{!leaveType ? "Choose a leave type to see your balance." : isConsultant ? consultantCanTakeLeave ? `Up to ${formatDays(consultantDaysPerMonth)} per month from service month ${consultantEligibleFromMonth} · ${Math.max(0, consultantAnnualLimit - consultantLeavesUsed)} of ${consultantAnnualLimit} days remain this year.` : "Part-time consultants are not eligible for leave." : leaveType === "Paid leave" ? `${formatDays(Math.max(0, annualBalance))} available.` : leaveType === "Festive leave" ? `${formatDays(festiveLeaveBalance)} of ${formatDays(festiveLeaveCount)} festive leave days available this year.` : leaveType === "Comp-off" ? `${formatDays(Math.max(0, compBalance))} available. Credit is added only after work is validated.` : "This request does not use your paid leave balance."}</small></label>
            <div className="leave-date-fields"><label className="leave-field"><span>Start date</span><DateInput value={startDate} min={resolutionDate || leaveToday} max={resolutionDate || undefined} aria-invalid={Boolean(!resolutionDate && startDate && startDate < leaveToday)} aria-describedby={!resolutionDate && startDate && startDate < leaveToday ? "leave-start-error" : undefined} onChange={value => { setStartDate(value); setLeaveError(""); }} required />{!resolutionDate && startDate && startDate < leaveToday && <small id="leave-start-error" className="leave-form-error" role="alert">Leave must start today or on a future date.</small>}</label><label className="leave-field"><span>End date</span><DateInput id="leave-end-date" value={endDate} min={resolutionDate || (startDate && startDate > leaveToday ? startDate : leaveToday)} max={resolutionDate || undefined} aria-invalid={Boolean(startDate && endDate && endDate < startDate)} aria-describedby={startDate && endDate && endDate < startDate ? "leave-date-error" : undefined} onChange={value => { setEndDate(value); setLeaveError(""); }} required />{startDate && endDate && endDate < startDate && <small id="leave-date-error" className="leave-form-error" role="alert">End date must be on or after the start date.</small>}</label></div>
            {requestCalendarDates.length > 0 && <section className="leave-day-details" aria-label="Choose full or half days"><div className="leave-day-details-heading"><strong>Day selection</strong><span>Choose a full or half day for each scheduled workday.</span></div>{requestCalendarDates.map(date => { const selection = selectionFor(date); const available = availability[date]; const unavailableLabel = !requestWorkDates.includes(date) ? applicableHolidays.some(holiday => holiday.date === date && holiday.category !== "Weekend working day") ? "Holiday" : "Weekend" : "Already booked"; return <div className="leave-day-detail-row" key={date}><time>{formatDate(date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</time><label className="leave-field"><span>Day length</span><select disabled={available.disabled} value={available.disabled ? "unavailable" : selection.portion} onChange={event => setLeaveDayParts(current => ({ ...current, [date]: { ...selection, portion: event.target.value as LeaveDayPart["portion"] } }))}>{available.disabled && <option value="unavailable">{unavailableLabel}</option>}<option value="full" disabled={!available.full}>Full day</option><option value="half" disabled={!available.first && !available.second}>Half day</option></select></label><label className="leave-field"><span>Time period</span><select disabled={available.disabled || selection.portion === "full"} value={available.disabled || selection.portion === "full" ? "" : selection.half} onChange={event => setLeaveDayParts(current => ({ ...current, [date]: { ...selection, half: event.target.value as LeaveDayPart["half"] } }))}><option value="" disabled>Select</option><option value="first" disabled={!available.first}>First half · {firstHalfLabel}</option><option value="second" disabled={!available.second}>Second half · {secondHalfLabel}</option></select></label>{!available.disabled && available.reason && <span className="leave-day-availability">{available.reason}</span>}</div>; })}<div className="leave-day-detail-total"><span>Total requested</span><strong>{formatDays(requestDays)}</strong></div></section>}
            {startDate && endDate && endDate >= startDate && requestWorkDates.length === 0 && <p className="leave-form-error" role="status">No scheduled workdays fall within the selected dates.</p>}

            <label className="leave-field leave-field-wide"><span>Reason for leave</span><textarea rows={3} value={leaveNotes} onChange={event => setLeaveNotes(event.target.value)} placeholder="Add a reason for your leave request" /></label><label className="leave-field leave-field-wide"><span>Document {requestDays > 3 ? "(required)" : "(optional)"}</span><input type="file" accept="application/pdf,image/png,image/jpeg" multiple required={requestDays > 3} onChange={event => setLeaveScreenshots(Array.from(event.target.files ?? []))} /><small>Required for more than 3 working days. Up to 3 PDF, PNG or JPEG files, up to 10 MB each.</small></label><ScreenshotPreviews files={leaveScreenshots} label="Selected documents" />
            {leaveError && <p className="leave-form-error" role="alert">{leaveError}</p>}
            <footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => { setApplyFormOpen(false); setStartDate(""); setEndDate(""); setLeaveNotes(""); setLeaveScreenshots([]); setLeaveDayParts({}); setLeaveError(""); }}>Cancel</button><button className="button button-primary" type="submit" disabled={leaveSubmitting || requestDays === 0 || (isConsultant && !consultantCanTakeLeave)}>{leaveSubmitting ? "Submitting…" : "Submit leave request"}</button></footer>
          </form>
        </section>
        {balancePreviewOpen && <aside id="leave-balance-preview" className="leave-balance-preview" aria-labelledby="leave-preview-title" onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); setBalancePreviewOpen(false); document.getElementById("leave-end-date")?.focus(); } }}>
          <div className="leave-preview-heading"><h2 id="leave-preview-title">Balance preview</h2><button type="button" className="icon-button" aria-label="Close balance preview" onClick={() => { setBalancePreviewOpen(false); document.getElementById("leave-end-date")?.focus(); }}><Icon name="close" /></button></div>
          <p>{leaveType}{startDate ? ` · ${formatDate(startDate)}` : ""}</p>
          {leaveType === "Unpaid leave" ? <p>Unpaid leave does not use a leave balance.</p> : requestYear !== balanceYear ? <p>Balance previews are available for the current year only.</p> : !previewBalance ? <p>Balance is unavailable. Check your leave policy or try again.</p> : <dl aria-live="polite">
            <div><dt>Available balance</dt><dd>{formatDays(previewBalance.available)}</dd></div>
            <div><dt>Current booking</dt><dd>{startDate && endDate && !requestCalendarReady ? "Loading calendar…" : formatDays(requestDays)}</dd></div>
            <div className="leave-preview-remaining"><dt>Balance after this booking</dt><dd>{startDate && endDate && !requestCalendarReady ? "—" : formatDays(previewBalance.available - requestDays)}</dd></div>
          </dl>}
          {previewBalance && requestCalendarReady && requestDays > previewBalance.available && <p className="leave-form-error" role="status">The requested days exceed your available balance.</p>}
          <small>The final balance is checked when you submit the request.</small>
        </aside>}
      </div></Modal>}

      <div className="leave-overview-grid"><section className="leave-section leave-overview-requests" aria-labelledby="my-requests-title"><header className="leave-section-heading"><div><h2 id="my-requests-title">My leave requests</h2></div><label className="leave-field leave-status-filter"><span>Status</span><select value={myLeaveFilter} onChange={event => setMyLeaveFilter(event.target.value as MyLeaveFilter)}><option value="all">All requests</option><option value="approved">Approved</option><option value="pending">Pending</option><option value="cancelled">Cancelled</option></select></label></header>
        {filteredOwnRequests.length ? <div className="leave-overview-table-wrap"><table className="leave-overview-table"><thead><tr><th scope="col">Request</th><th scope="col">Duration</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>{filteredOwnRequests.map(request => {
          const cancellation = request.kind === "leave" && leaveRequests.find(item => item.kind === "cancellation" && item.originalRequestId === request.id && item.status === "Awaiting approval");
          const canCancel = request.kind === "leave" && request.status === "Awaiting approval" && !cancellation;
          const routeStatus = displayLeaveStatus(request.status);
          return <tr key={request.id}><td><div className="leave-overview-request"><span className="leave-metric-icon"><Icon name="calendar" /></span><div><button type="button" className="leave-inline-action" aria-label={`View ${request.leaveType} request for ${formatBookedDates(request)}`} onClick={() => { setBackendError(""); setCancelError(""); setViewedLeaveId(request.id); }}>{request.leaveType}</button>{request.reason && <small>{request.reason}</small>}</div></div></td><td>{formatBookedDates(request)}<small>{formatDays(request.days)}</small></td><td><span className={`leave-status status-${statusClass(request.status)}`}>{routeStatus}</span></td><td><button type="button" className="leave-inline-action" onClick={() => { setBackendError(""); setCancelError(""); setViewedLeaveId(request.id); }}>View details</button>{canCancel && <>{request.canCancel === false ? <span>Contact an admin to cancel</span> : <button type="button" className="leave-inline-action" onClick={() => void requestCancellation(request)}>Cancel leave</button>}</>}</td></tr>;
        })}</tbody></table></div> : <div className="leave-empty">{ownRequests.length ? "No leave requests match this status." : "You have no leave requests yet."}</div>}
      </section></div>
    </>}

    {activeTab === "team" && <section className="leave-section" aria-labelledby="team-leave-title"><header className="leave-section-heading"><div><h2 id="team-leave-title">Away today</h2><p>{isAdmin ? "Current-day leave across the organisation." : isLeadership ? "Current-day leave, including the Leadership Team." : "Current-day leave outside the Leadership Team."} · {formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</p></div></header>
      <div className="away-list">{accessibleAway.map(person => <article className="away-row" key={person.employee}><span className="leave-avatar" aria-hidden="true">{person.initials}</span><div><strong>{person.employee}</strong><small>{person.designation} · {person.department}</small></div><span className="leave-type-tag">{person.type}</span><span className="away-today-tag">Away today</span></article>)}</div>
      {canViewLeaveHistory && <button type="button" className="button button-secondary" onClick={() => setLeaveHistoryOpen(true)}>View leave history</button>}
    </section>}

    {activeTab === "holidays" && <section className="leave-section" aria-labelledby="holiday-calendar-title">
      <header className="leave-section-heading">
        <div><h2 id="holiday-calendar-title">{holidayCountryName} holiday calendar</h2></div>
        <div className="holiday-toolbar">
          {isAdmin && <label className="leave-field"><span>Country</span><select value={adminHolidayCountry} onChange={event => setAdminHolidayCountry(event.target.value as "India" | "UK")}><option value="India">India</option><option value="UK">United Kingdom</option></select></label>}
          <label className="leave-field"><span>Calendar year</span><select value={holidayYear} onChange={event => { setHolidayYear(Number(event.target.value)); setHolidayFilter("All dates"); }}>{holidayYears.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
          {isAdmin && <span className="leave-policy-chip">Manage dates in Settings</span>}
        </div>
      </header>
      <HolidayCalendarPreview country={isAdmin ? adminHolidayCountry : undefined} />
      <div className="holiday-summary"><label className="holiday-filter"><span>Show</span><select value={holidayFilter} onChange={event => setHolidayFilter(event.target.value)}><option>All dates</option><option>Upcoming</option><option>Past</option></select></label></div>
      {holidayError && <p className="leave-form-error" role="alert">{holidayError} <button className="leave-inline-action" type="button" onClick={() => setHolidayAttempt(value => value + 1)}>Retry</button></p>}
      {holidayLoading && holidays.length === 0 && <p className="leave-notice" role="status">Loading {holidayCountryName} holidays…</p>}
      <div className="holiday-list">{displayedHolidays.map(holiday => <article className="holiday-row" key={holiday.id}><div className="holiday-date"><strong>{formatDate(holiday.date, { day: "2-digit" })}</strong><span>{formatDate(holiday.date, { month: "short" })}</span></div><div className="holiday-copy"><strong>{holiday.name}</strong><span>{formatDate(holiday.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span></div><span className={`holiday-category ${holiday.category === "Weekend working day" ? "is-festive" : ""}`}>{holiday.category}</span></article>)}</div>
      {!holidayLoading && !holidayError && !displayedHolidays.length && <div className="leave-empty">There are no {holidayFilter.toLowerCase()} holidays in {holidayYear}.</div>}
      {holidayCursor && <button className="button button-secondary" type="button" disabled={holidayLoading} onClick={() => void loadMoreHolidays()}>{holidayLoading ? "Loading…" : "Load more holidays"}</button>}
    </section>}

    {activeTab === "comp-off" && <>
      <section className="comp-off-banner" aria-label="Comp-off balance"><div className="comp-off-banner-title"><span className="comp-off-banner-icon"><Icon name="calendar" /></span><h2>Comp-off</h2></div><div className="comp-off-banner-balance"><span>Available balance</span><strong>{backendBalances ? formatDays(Math.max(0, compBalance)) : "—"}</strong></div><button className="button button-primary" type="button" onClick={() => { setCompError(""); setPrebookingOpen(true); }}>Request comp-off</button></section>
      {prebookingOpen && <Modal labelledBy="comp-off-prebooking-title" className="app-modal-attendance" onClose={() => setPrebookingOpen(false)}><section className="leave-panel"><header className="leave-panel-heading"><div><h2 id="comp-off-prebooking-title">{employeePolicy?.compOffControls?.compOffPrebook === false ? "Record extra work" : "Request pre-approval"}</h2><p>Enter the work date and details. Credit is based on the actual hours worked.</p></div><button className="icon-button" type="button" aria-label="Close request form" onClick={() => setPrebookingOpen(false)}><Icon name="close" /></button></header><form className="leave-request-form" onSubmit={submitPrebooking}><label className="leave-field"><span>Planned work date</span><DateInput value={plannedDate} min={leaveToday} onChange={value => setPlannedDate(value)} required /></label><label className="leave-field"><span>Start time</span><input type="time" lang="en-US" value={plannedStart} onChange={event => setPlannedStart(event.target.value)} required /></label><label className="leave-field"><span>End time</span><input type="time" lang="en-US" value={plannedEnd} onChange={event => setPlannedEnd(event.target.value)} required /></label><p className="leave-field-wide">Planned hours: {workHours(plannedStart, plannedEnd).toFixed(2)}</p><label className="leave-field leave-field-wide"><span>Reason for planned work</span><textarea rows={3} value={plannedNotes} onChange={event => setPlannedNotes(event.target.value)} required placeholder="Explain the work that needs to be completed" /></label>{compError && <p className="leave-form-error" role="alert">{compError}</p>}<footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => setPrebookingOpen(false)}>Cancel</button><button className="button button-primary" type="submit" disabled={compBusy}>{employeePolicy?.compOffControls?.compOffPrebook === false ? "Record extra work" : "Request pre-approval"}</button></footer></form></section></Modal>}
      <section className="comp-off-requests" aria-labelledby="comp-off-list-title"><h2 id="comp-off-list-title">My request list</h2>
        {compLoading ? <p role="status">Loading comp-off requests…</p> : compRequests.filter(request => request.employee === currentUser).length ? <div className="comp-off-table-wrap"><table className="comp-off-table"><thead><tr><th scope="col">Request date</th><th scope="col">Work date</th><th scope="col">Hours</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>{compRequests.filter(request => request.employee === currentUser).map(request => <tr key={request.id}><td>{request.createdAt && /^\d{4}-\d{2}-\d{2}/.test(request.createdAt) ? formatDate(request.createdAt.slice(0, 10)) : "—"}</td><td>{request.actualDate || request.plannedDate ? formatDate(request.actualDate || request.plannedDate) : "—"}</td><td>{request.actualHours ?? request.plannedHours ?? "—"}{(request.actualHours ?? request.plannedHours) != null ? "h" : ""}</td><td><span className={`leave-status status-${statusClass(request.status)}`}>{request.status}</span></td><td><button className="comp-off-view" type="button" aria-label={`View comp-off request for ${request.plannedDate}`} onClick={() => setViewedCompId(request.id)}><Icon name="eye" /></button>{reportableCompRequests.some(item => item.id === request.id) && <button className="button button-secondary" type="button" disabled={ENFORCE_COMP_REPORT_WORK_DATE && request.plannedDate > leaveToday} title={ENFORCE_COMP_REPORT_WORK_DATE && request.plannedDate > leaveToday ? "Share work on or after the planned work date." : undefined} onClick={() => { setReportingId(request.id); setActualDate(request.plannedDate); setActualStart(request.plannedStart ?? ""); setActualEnd(request.plannedEnd ?? ""); setActualNotes(""); setWorkScreenshots([]); setWorkReportError(""); }}>Share work</button>}</td></tr>)}</tbody></table></div> : <p className="comp-off-list-empty">You have no comp-off requests yet.</p>}
      </section>
      {compRequests.filter(request => request.employee === currentUser).map(request => <span key={request.id}>
        {viewedCompId === request.id && <Modal labelledBy="comp-off-details-title" className="app-modal-attendance" onClose={() => { setViewedCompId(""); if (notificationTarget) onNotificationHandled?.(); }}><section className="leave-panel comp-off-details"><header className="leave-panel-heading"><div><h2 id="comp-off-details-title">Comp-off request</h2></div><button className="icon-button" type="button" aria-label="Close details" onClick={() => { setViewedCompId(""); if (notificationTarget) onNotificationHandled?.(); }}><Icon name="close" /></button></header><dl><div><dt>Work date</dt><dd>{formatDate(request.actualDate || request.plannedDate)}</dd></div><div><dt>Hours</dt><dd>{request.actualHours ?? request.plannedHours ?? "—"}</dd></div>{(request.actualStart || request.plannedStart) && <div><dt>Work time</dt><dd>{formatTime12(request.actualStart || request.plannedStart || "")} – {formatTime12(request.actualEnd || request.plannedEnd || "")}</dd></div>}<div><dt>Status</dt><dd>{request.status}</dd></div><div><dt>Work details</dt><dd>{request.notes || "—"}</dd></div>{request.rejectionReason && <div><dt>Reason for rejection</dt><dd>{request.rejectionReason}</dd></div>}{request.creditDays != null && <div><dt>Credit added</dt><dd>{formatDays(request.creditDays)}</dd></div>}</dl>{reportableCompRequests.some(item => item.id === request.id) && <button className="button button-primary" type="button" disabled={ENFORCE_COMP_REPORT_WORK_DATE && request.plannedDate > leaveToday} title={ENFORCE_COMP_REPORT_WORK_DATE && request.plannedDate > leaveToday ? "Share work on or after the planned work date." : undefined} onClick={() => { setViewedCompId(""); setReportingId(request.id); setActualDate(request.plannedDate); setActualStart(request.plannedStart ?? ""); setActualEnd(request.plannedEnd ?? ""); setActualNotes(""); setWorkScreenshots([]); setWorkReportError(""); }}>Share work</button>}</section></Modal>}
        {reportingId === request.id && <Modal labelledBy={`comp-off-report-title-${request.id}`} className="app-modal-attendance" onClose={() => setReportingId("")}><section className="leave-panel"><header className="leave-panel-heading"><div><h2 id={`comp-off-report-title-${request.id}`}>Share work</h2><p>{formatDate(request.plannedDate)} · {request.plannedHours} planned hours</p></div><button className="icon-button" type="button" aria-label="Close report form" onClick={() => setReportingId("")}><Icon name="close" /></button></header><form className="work-report-form" onSubmit={event => submitWorkReport(event, request)}><label className="leave-field"><span>Actual work date</span><DateInput value={actualDate} min={request.plannedDate} max={request.plannedDate} onChange={value => setActualDate(value)} required /></label><label className="leave-field"><span>Actual start time</span><input type="time" lang="en-US" value={actualStart} onChange={event => setActualStart(event.target.value)} required /></label><label className="leave-field"><span>Actual end time</span><input type="time" lang="en-US" value={actualEnd} onChange={event => setActualEnd(event.target.value)} required /></label><p className="leave-field-wide">Hours worked: {workHours(actualStart, actualEnd).toFixed(2)} · Credit after approval: {workHours(actualStart, actualEnd) >= 8 ? "1 day" : workHours(actualStart, actualEnd) >= 4 ? "0.5 day" : workHours(actualStart, actualEnd) >= 2 ? "0.25 day" : "0 days"}</p><label className="leave-field leave-field-wide"><span>Work notes{request.workReportRequired ? " *" : " (optional)"}</span><textarea rows={3} value={actualNotes} onChange={event => setActualNotes(event.target.value)} required={request.workReportRequired} /></label><label className="leave-field leave-field-wide"><span>Screenshots (optional)</span><input type="file" accept="image/png,image/jpeg" multiple onChange={event => { setWorkScreenshots(Array.from(event.target.files ?? [])); setWorkReportError(""); }} /><small>Up to 3 PNG or JPEG images, up to 10 MB each.</small></label><ScreenshotPreviews files={workScreenshots} />{workReportError && <p className="leave-form-error" role="alert">{workReportError}</p>}<footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => setReportingId("")}>Cancel</button><button className="button button-primary" type="submit" disabled={compBusy}>{compBusy ? "Submitting…" : "Submit work report"}</button></footer></form></section></Modal>}
      </span>)}
    </>}

    </>}

    {view === "approvals" && <>
      {activeApprovalTab === "attendance" ? attendanceContent : <section className="leave-section" aria-labelledby="approval-queue-title">
        <h2 id="approval-queue-title" className="sr-only">{activeApprovalTab === "leave" ? "Leave requests" : activeApprovalTab === "cancellations" ? "Leave cancellations" : "Comp-off requests"}</h2>{activeApprovalTab !== "comp-off" && <header className="leave-section-heading"><div></div><div className="approval-header-actions"><button className="button button-secondary" type="button" aria-expanded={approvalHistoryOpen} aria-controls="approval-history-panel" onClick={() => { setApprovalHistoryOpen(open => !open); setApprovalHistoryDate(""); }}>{approvalHistoryOpen ? "Close history" : "Approval history"}</button></div></header>}
        {approvalHistoryOpen ? <Modal labelledBy="approval-history-title" className="app-modal-wide" onClose={() => setApprovalHistoryOpen(false)}><ApprovalHistory loading={approvalHistoryLoading} id="approval-history-panel" tab={activeApprovalTab} date={approvalHistoryDate} onDateChange={setApprovalHistoryDate} requests={leaveRequests} compRequests={compRequests} currentUser={currentUser} isAdmin={isAdmin} canReviewComp={canReviewApprovals} onCancel={requestCancellation} onView={request => { setApprovalHistoryOpen(false); setViewedLeaveId(request.id); }} onViewComp={request => { setApprovalHistoryOpen(false); setValidationError(""); setValidatingId(request.id); }} /></Modal> : <>
        {activeApprovalTab === "leave" && !backendLoading && (leaveApprovalQueue.length ? <div className="approval-list">{leaveApprovalQueue.map(request => {
          return <article className="approval-inline-row approval-leave-row" key={request.id}>
            <button className="approval-summary-copy approval-leave-summary" type="button" aria-label={`View full leave request for ${request.employeeName || request.employee}`} onClick={() => { setBackendError(""); setViewedLeaveId(request.id); }}><span className="approval-leave-person"><span className="approval-kind">{request.leaveType}</span><strong>{request.employeeName || request.employee}</strong></span><span className="approval-leave-fact"><small>Dates</small><strong>{formatRange(request.startDate, request.endDate)}</strong></span><span className="approval-leave-fact"><small>Duration</small><strong>{formatDays(request.days)}</strong></span></button>
            <div className="approval-inline-controls"><button className="button button-secondary" type="button" disabled={decisionBusy.includes(request.id) || !request.canDecide} title={!request.canDecide ? "Available when this request reaches your approval stage." : undefined} onClick={() => openLeaveRejection(request.id)}>Cancel leave</button><button className="button button-primary" type="button" disabled={decisionBusy.includes(request.id) || !request.canDecide} title={!request.canDecide ? "Available when this request reaches your approval stage." : undefined} onClick={() => void approveLeave(request.id)}>{decisionBusy.includes(request.id) ? "Saving…" : "Approve"}</button></div>
          </article>;
        })}</div> : <ApprovalEmpty title="No leave requests" description="There are no leave requests assigned to you right now." />)}
        {activeApprovalTab === "cancellations" && (cancellationQueue.length ? <div className="approval-list">{cancellationQueue.map(request => <article className="approval-inline-row approval-leave-row" key={request.id}><button className="approval-summary-copy approval-leave-summary" type="button" aria-label={`View full cancellation request for ${request.employeeName || request.employee}`} onClick={() => { setBackendError(""); setViewedLeaveId(request.id); }}><span className="approval-leave-person"><span className="approval-kind">Leave cancellation</span><strong>{request.employeeName || request.employee}</strong></span><span className="approval-leave-fact"><small>Dates</small><strong>{formatRange(request.startDate, request.endDate)}</strong></span><span className="approval-leave-fact"><small>Duration</small><strong>{formatDays(request.days)}</strong></span></button><div className="approval-inline-controls"><button className="button button-secondary" type="button" onClick={() => openLeaveRejection(request.id)}>Cancel leave</button><button className="button button-primary" type="button" onClick={() => void approveLeave(request.id)}>Approve</button></div></article>)}</div> : <ApprovalEmpty title="No leave cancellations" description="There are no cancellation requests awaiting review." />)}
        {activeApprovalTab === "comp-off" && <><nav className="leave-tabs" aria-label="Comp-off approval sections">{([['requests', 'Requests'], ['history', 'Approval history']] as const).map(([tab, label]) => <button type="button" key={tab} className={compApprovalTab === tab ? "is-active" : ""} aria-current={compApprovalTab === tab ? "page" : undefined} onClick={() => { setCompApprovalTab(tab); setApprovalHistoryDate(""); }}>{label}{tab === "requests" && compQueue.length > 0 && <span className="leave-tab-count">{compQueue.length}</span>}</button>)}</nav>
        {compApprovalTab === "history" ? <ApprovalHistory loading={approvalHistoryLoading} id="comp-approval-history" tab="comp-off" date={approvalHistoryDate} onDateChange={setApprovalHistoryDate} requests={leaveRequests} compRequests={compRequests} currentUser={currentUser} isAdmin={isAdmin} canReviewComp={canReviewApprovals} onCancel={requestCancellation} onView={request => setViewedLeaveId(request.id)} onViewComp={request => { setValidationError(""); setValidatingId(request.id); }} /> : compLoading ? <p role="status">Loading comp-off requests…</p> : compQueue.length ? <div className="approval-list">{compQueue.map(request => <article className="approval-inline-row approval-leave-row" key={request.id}>
          <button className="approval-summary-copy approval-leave-summary approval-comp-summary" type="button" aria-label={`View full comp-off request for ${request.employeeName || request.employee}`} onClick={() => { setValidatingId(request.id); setValidationError(""); }}><span className="approval-leave-person"><small>Employee</small><strong>{request.employeeName || request.employee}</strong></span><span className="approval-leave-fact"><small>Work date</small><strong>{formatDate(request.actualDate || request.plannedDate)}</strong></span><span className="approval-leave-fact"><small>{request.kind === "report" ? "Hours worked" : "Hours planned"}</small><strong>{request.kind === "report" ? request.actualHours ?? "—" : request.plannedHours} {request.kind === "report" ? "worked" : "planned"}</strong></span><span className="approval-leave-fact"><small>Stage</small><strong><span className={`comp-stage-tag ${request.kind === "report" ? "is-validation" : "is-preapproval"}`}>{request.kind === "report" ? "Work validation" : "Pre-approval"}</span></strong></span></button>
          <div className="approval-inline-controls"><button className="button button-secondary" type="button" disabled={compDecisionBusy.includes(request.id) || !request.canDecide} title={!request.canDecide ? "Available when this request reaches your approval stage." : undefined} onClick={() => void rejectComp(request.id)}>Reject</button><button className="button button-primary" type="button" disabled={compDecisionBusy.includes(request.id) || !request.canDecide} title={!request.canDecide ? "Available when this request reaches your approval stage." : undefined} onClick={() => void approveCompRequest(request.id)}>{compDecisionBusy.includes(request.id) ? "Saving…" : "Approve"}</button></div>
        </article>)}</div> : <ApprovalEmpty title="No comp-off requests" description="There are no requests awaiting your action." />}</>}
        {activeApprovalTab === "comp-off" && compRequests.filter(request => request.id === validatingId).map(request => <Modal key={request.id} labelledBy="comp-review-title" className="app-modal-wide" onClose={() => { if (notificationTarget) onNotificationHandled?.(); setValidatingId(""); setValidationError(""); }}>
          <div className="leave-review-layout"><section className="leave-panel leave-form-panel"><header className="leave-panel-heading"><div><h2 id="comp-review-title">{request.kind === "report" ? "Review completed work" : "Review pre-approval request"}</h2><p>Submitted by {request.employeeName || request.employee}</p></div><span className={`leave-status status-${statusClass(request.status)}`}>{request.status}</span></header>
            <div className="leave-request-form">
              <label className="leave-field"><span>{request.kind === "report" ? "Work date" : "Planned work date"}</span><input value={formatDate(request.kind === "report" ? request.actualDate || request.plannedDate : request.plannedDate)} readOnly />{request.kind === "report" && request.actualDate && request.actualDate !== request.plannedDate && <small className="comp-planned-comparison"><strong>Planned</strong><span aria-hidden="true">→</span><span>{formatDate(request.plannedDate)}</span></small>}</label>
              <label className="leave-field"><span>Start time</span><input value={(request.kind === "report" ? request.actualStart : request.plannedStart) ? formatTime12((request.kind === "report" ? request.actualStart : request.plannedStart)!) : "Not provided"} readOnly />{request.kind === "report" && request.plannedStart && request.actualStart !== request.plannedStart && <small className="comp-planned-comparison"><strong>Planned</strong><span aria-hidden="true">→</span><span>{formatTime12(request.plannedStart)}</span></small>}</label>
              <label className="leave-field"><span>End time</span><input value={(request.kind === "report" ? request.actualEnd : request.plannedEnd) ? formatTime12((request.kind === "report" ? request.actualEnd : request.plannedEnd)!) : "Not provided"} readOnly />{request.kind === "report" && request.plannedEnd && request.actualEnd !== request.plannedEnd && <small className="comp-planned-comparison"><strong>Planned</strong><span aria-hidden="true">→</span><span>{formatTime12(request.plannedEnd)}</span></small>}</label>
              <label className="leave-field"><span>{request.kind === "report" ? "Hours worked" : "Planned hours"}</span><input value={(request.kind === "report" ? request.actualHours : request.plannedHours) == null ? "Not provided" : `${request.kind === "report" ? request.actualHours : request.plannedHours} hours`} readOnly />{request.kind === "report" && request.plannedHours != null && request.actualHours !== request.plannedHours && <small className="comp-planned-comparison"><strong>Planned</strong><span aria-hidden="true">→</span><span>{request.plannedHours} hours</span></small>}</label>
              <label className="leave-field leave-field-wide"><span>Reason for planned work</span><textarea rows={3} value={request.plannedNotes || "Not provided"} readOnly /></label>
              {request.kind === "report" && <><label className="leave-field leave-field-wide"><span>Work notes</span><textarea rows={3} value={request.notes || "Not provided"} readOnly /></label><p className="leave-field-wide">Credit after final approval: {request.actualHours == null ? "Unavailable" : formatDays(request.actualHours >= 8 ? 1 : request.actualHours >= 4 ? 0.5 : 0)}</p>{(request.screenshotCount ?? 0) > 0 && <div className="leave-field leave-field-wide"><span>Screenshots</span><div>{Array.from({ length: request.screenshotCount ?? 0 }, (_, index) => <button key={index} className="button button-secondary" type="button" onClick={() => void viewCompScreenshot(request, index)}>View screenshot {index + 1}</button>)}</div></div>}</>}
              {validationError && <p className="leave-form-error" role="alert">{validationError}</p>}
              {request.canDecide && <footer className="leave-form-actions"><button className="button button-secondary" type="button" disabled={compDecisionBusy.includes(request.id)} onClick={() => void rejectComp(request.id)}>Reject</button>{(!request.approvalDetails?.length || (role === "super-admin" && !request.approvalDetails.some(approver => approver.isCurrentUser && !approver.approved))) && <button className="button button-primary" type="button" disabled={compDecisionBusy.includes(request.id)} onClick={() => void approveCompRequest(request.id)}>{compDecisionBusy.includes(request.id) ? "Saving…" : "Approve request"}</button>}</footer>}
            </div>
          </section><aside className="leave-review-sidebar" aria-labelledby="comp-approval-status-title"><h2 id="comp-approval-status-title">Approval status</h2>{request.superAdminApproved && !request.superAdminIsApprover && <p>Approved by {request.superAdminApprovedBy || "Super Admin"}</p>}{request.approvalDetails?.length ? request.approvalDetails.map((approver, index) => <div className="leave-review-approver" key={index}><strong>{approver.name}</strong><span className={`leave-status ${approver.approved ? "status-approved" : "status-pending"}`}>{approver.approved ? "Approved" : request.superAdminApproved ? "Not required" : "Not approved"}</span>{approver.approvedBy && <small>Approved by {approver.approvedBy}</small>}{approver.isCurrentUser && request.canDecide && !approver.approved && <button type="button" className="button button-primary" disabled={compDecisionBusy.includes(request.id)} onClick={() => void approveCompRequest(request.id)}>{compDecisionBusy.includes(request.id) ? "Saving…" : "Approve"}</button>}</div>) : <p>Approval details are unavailable. Update the backend and try again.</p>}</aside></div>
        </Modal>)}
        </>}
      </section>}

    </>}

    {rejectingLeaveId && <Modal labelledBy="leave-rejection-title" className="app-modal-attendance" onClose={() => { setRejectingLeaveId(""); setLeaveRejectionError(""); }}><section className="leave-panel"><header className="leave-panel-heading"><div><h2 id="leave-rejection-title">Cancel leave</h2><p>{leaveRequests.find(item => item.id === rejectingLeaveId)?.employeeName || leaveRequests.find(item => item.id === rejectingLeaveId)?.employee} · {leaveRequests.find(item => item.id === rejectingLeaveId)?.leaveType}</p></div><button type="button" className="icon-button" aria-label="Close cancellation form" onClick={() => setRejectingLeaveId("")}><Icon name="close" /></button></header><form className="leave-request-form" onSubmit={event => { event.preventDefault(); if (!leaveRejectionReason.trim()) { setLeaveRejectionError("Enter a comment to cancel this leave request."); return; } rejectLeave(rejectingLeaveId, leaveRejectionReason); }}><label className="leave-field leave-field-wide"><span>Cancellation comment</span><textarea rows={3} value={leaveRejectionReason} onChange={event => { setLeaveRejectionReason(event.target.value); setLeaveRejectionError(""); }} placeholder="Explain why this leave request is being cancelled" required /></label>{leaveRejectionError && <p className="leave-form-error" role="alert">{leaveRejectionError}</p>}<footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => setRejectingLeaveId("")}>Back</button><button className="button button-primary" type="submit">Confirm cancellation</button></footer></form></section></Modal>}
    </>}
    <footer className="page-footer" style={attendanceReviewing && view === "approvals" ? { display: "none" } : undefined}><span>Ryte People</span><span>{view === "approvals" ? "Review and manage leave requests." : `${currentWorker.country === "India" ? "India" : "UK"} employee policy · ${holidayYear} holiday calendar`}</span></footer>
  </section>;
}

function ApprovalEmpty({ title, description }: { title: string; description: string }) {
  return <div className="approval-empty-state"><svg aria-hidden="true" viewBox="0 0 40 44" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="6" width="30" height="35" rx="3" /><path d="M15 6V4a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v2M14 23l4 4 9-9" /></svg><h3>{title}</h3><p>{description}</p></div>;
}

function ApprovalHistory({ loading = false, id, tab, date, onDateChange, requests, compRequests, currentUser, isAdmin, canReviewComp, onCancel, onView, onViewComp }: { loading?: boolean; id: string; tab: ApprovalTab; date: string; onDateChange: (date: string) => void; requests: LeaveRequest[]; compRequests: CompRequest[]; currentUser: string; isAdmin: boolean; canReviewComp: boolean; onCancel: (request: LeaveRequest) => void; onView: (request: LeaveRequest) => void; onViewComp: (request: CompRequest) => void }) {
  const [page, setPage] = useState(1);
  useEffect(() => setPage(1), [date, tab]);
  const selectedLeaveRequests = requests.filter(request => request.kind === (tab === "cancellations" ? "cancellation" : "leave") && (isAdmin || request.employee !== currentUser || request.approvalDetails?.some(approver => approver.approvedByCurrentUser ?? (approver.isCurrentUser && approver.approved))) && (!date || request.startDate === date));
  const selectedCompRequests = compRequests.filter(request => canReviewComp && (!date || (request.kind === "report" ? request.actualDate || request.plannedDate : request.plannedDate) === date));
  const count = tab === "comp-off" ? selectedCompRequests.length : selectedLeaveRequests.length;
  const pageCount = Math.max(1, Math.ceil(count / 10));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * 10;
  const leavePage = selectedLeaveRequests.slice(offset, offset + 10);
  const compPage = selectedCompRequests.slice(offset, offset + 10);
  const categoryLabel = tab === "leave" ? "Leave requests" : tab === "cancellations" ? "Leave cancellations" : "Comp-off requests";

  if (loading) return <section className="approval-history-panel"><p role="status">Loading approval history…</p></section>;
  return <section className="approval-history-panel" id={id} aria-label={`${categoryLabel} approval history`}><header><div><h3 id="approval-history-title">Approval history</h3><p>{count} {count === 1 ? "record" : "records"}{date ? ` for ${formatDate(date)}` : " · all dates"}</p></div><div className="approval-history-date-filter"><div className="approval-history-date-heading"><span>Date</span>{date && <button type="button" className="approval-history-clear" onClick={() => onDateChange("")}>Clear</button>}</div><DateInput aria-label={`Filter ${categoryLabel.toLowerCase()} history by date`} value={date} onChange={onDateChange} /></div></header>
    <div className="approval-history-list">{tab === "comp-off" ? selectedCompRequests.length ? compPage.map(request => <article className="approval-history-row" key={request.id}><div><strong>{request.employeeName || request.employee} · {request.kind === "prebooking" ? "Comp-off pre-approval" : "Comp-off work validation"}</strong><span>{formatDate(request.kind === "report" ? request.actualDate || request.plannedDate : request.plannedDate)} · {request.kind === "prebooking" ? `${request.plannedHours} hours planned` : `${request.actualHours} hours reported`}</span></div><span className={`leave-status status-${statusClass(request.approvedByCurrentUser ? "Approved" : request.status)}`} title={request.approvedByCurrentUser && (request.status === "Awaiting approval" || request.status === "Pending validation") ? "Your approval is recorded; the request still awaits another decision." : undefined}>{request.approvedByCurrentUser ? "Approved" : request.status}</span><button type="button" className="button button-secondary" onClick={() => onViewComp(request)}>View request</button></article>) : <div className="leave-empty">No comp-off history matches this date.</div> : selectedLeaveRequests.length ? leavePage.map(request => { const approvalStatus = request.approvalDetails?.some(approver => approver.approvedByCurrentUser ?? (approver.isCurrentUser && approver.approved)) ? "Approved" : displayLeaveStatus(request.status); return <article className="approval-history-row" key={request.id}><div><strong>{request.employeeName || request.employee} · {request.leaveType}</strong><span>{formatRange(request.startDate, request.endDate)} · {formatDays(request.days)}</span></div><span className={`leave-status status-${statusClass(approvalStatus)}`} title={approvalStatus === "Approved" && request.status === "Awaiting approval" ? "Your approval is recorded; the request is still pending." : undefined}>{approvalStatus}</span><button type="button" className="button button-secondary" onClick={() => onView(request)}>View leave</button></article>; }) : <div className="leave-empty">No leave history matches this date.</div>}</div>
    {count > 10 && <div className="people-pagination approval-history-pagination"><span>Showing {offset + 1}–{Math.min(offset + 10, count)} of {count} records</span><nav aria-label="Approval history pages"><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span aria-live="polite">Page {currentPage} of {pageCount}</span><button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></nav></div>}
  </section>;
}

