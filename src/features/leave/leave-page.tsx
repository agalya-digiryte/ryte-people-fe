
import { useEffect, useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { approverChain, type ApprovalRule } from "@/features/leave/approval-types";
import { approverPickerNames } from "@/features/people/people-directory";
import type { EmployeeWorkSchedule } from "@/features/people/employment-config";

type Holiday = { id: string; name: string; date: string };
type ApprovalEvent = { approver: string; decision: string; at: string; note?: string };
type LeaveStatus = "Awaiting approval" | "Approved" | "Rejected" | "Cancelled" | "Withdrawn";
type LeaveDayPart = { portion: "full" | "half"; half: "first" | "second" };
export type LeaveRequest = {
  id: string;
  kind: "leave" | "cancellation";
  employee: string;
  designation: "Employee" | "Manager" | "Leadership Team";
  leaveType: string;
  startDate: string;
  endDate: string;
  days: number;
  status: LeaveStatus;
  reason: string;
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
  kind: "prebooking" | "report";
  employee: string;
  status: "Awaiting approval" | "Pre-approved" | "Pending validation" | "Approved" | "Rejected";
  plannedDate: string;
  plannedHours?: number;
  actualDate?: string;
  actualHours?: number;
  plannedNotes?: string;
  notes: string;
  history: ApprovalEvent[];
  creditDays?: number;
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
type MyLeaveFilter = "all" | "approved" | "pending" | "other";

type WorkerLeaveProfile = { category: "Employee" | "Consultant"; workPattern: "Full-time" | "Part-time"; joinedOn: string; country: "India" | "United Kingdom" };
const leaveProfiles: Record<string, WorkerLeaveProfile> = {
  "Alex Lee": { category: "Employee", workPattern: "Full-time", joinedOn: "2024-02-12", country: "India" },
  "Amara James": { category: "Consultant", workPattern: "Full-time", joinedOn: "2026-02-02", country: "United Kingdom" },
  "Kiran Das": { category: "Consultant", workPattern: "Part-time", joinedOn: "2026-02-02", country: "United Kingdom" },
};
function consultantLeaveLimit(joinedOn: string, year: number) {
  const joined = parseDate(joinedOn);
  const firstEligibleMonth = joined.getMonth() + 1;
  const eligibleMonths = year === joined.getFullYear() ? Math.max(0, 12 - firstEligibleMonth) : year > joined.getFullYear() ? 12 : 0;
  return Math.min(11, eligibleMonths);
}

const holidaySeeds: Record<number, Holiday[]> = {
  2026: [
    { id: "in-26-1", name: "Republic Day", date: "2026-01-26" },
    { id: "in-26-2", name: "Holi", date: "2026-03-04" },
    { id: "in-26-3", name: "Good Friday", date: "2026-04-03" },
    { id: "in-26-4", name: "Buddha Purnima", date: "2026-05-01" },
    { id: "in-26-5", name: "Id-ul-Zuha (Bakrid)", date: "2026-05-27" },
    { id: "in-26-6", name: "Independence Day", date: "2026-08-15" },
    { id: "in-26-7", name: "Mahatma Gandhi Jayanti", date: "2026-10-02" },
    { id: "in-26-8", name: "Dussehra", date: "2026-10-20" },
    { id: "in-26-9", name: "Diwali (Deepawali)", date: "2026-11-08" },
    { id: "in-26-10", name: "Christmas Day", date: "2026-12-25" },
  ],
  2027: [
    { id: "in-27-1", name: "Republic Day", date: "2027-01-26" },
    { id: "in-27-2", name: "Holi", date: "2027-03-23" },
    { id: "in-27-3", name: "Good Friday", date: "2027-03-26" },
    { id: "in-27-4", name: "Ram Navami", date: "2027-04-15" },
    { id: "in-27-5", name: "Buddha Purnima", date: "2027-05-20" },
    { id: "in-27-6", name: "Independence Day", date: "2027-08-15" },
    { id: "in-27-7", name: "Mahatma Gandhi Jayanti", date: "2027-10-02" },
    { id: "in-27-8", name: "Dussehra", date: "2027-10-09" },
    { id: "in-27-9", name: "Diwali (Deepawali)", date: "2027-10-29" },
    { id: "in-27-10", name: "Guru Nanak's Birthday", date: "2027-11-14" },
  ],
};

export const initialLeaveRequests: LeaveRequest[] = [
  { id: "LV-240", kind: "leave", employee: "Alex Lee", designation: "Employee", leaveType: "Paid leave", startDate: "2026-12-02", endDate: "2026-12-03", days: 2, status: "Awaiting approval", reason: "Family visit", routeConfigured: true, approvers: ["Jordan Morgan", "Sam Kim"], stage: 0, assignedTo: "Jordan Morgan", history: [], ledgerEntryId: "LD-240" },
  { id: "LV-239", kind: "leave", employee: "Alex Lee", designation: "Employee", leaveType: "Paid leave", startDate: "2026-12-16", endDate: "2026-12-16", days: 1, status: "Approved", reason: "Personal day", routeConfigured: true, approvers: ["Jordan Morgan", "Sam Kim"], stage: 2, assignedTo: "", history: [{ approver: "Jordan Morgan", decision: "Approver 1 approved", at: "12 Nov 2026 · 09:42" }, { approver: "Sam Kim", decision: "Approver 2 approved", at: "12 Nov 2026 · 10:14" }], ledgerEntryId: "LD-239" },
  { id: "LV-218", kind: "leave", employee: "Alex Lee", designation: "Employee", leaveType: "Paid leave", startDate: "2026-10-19", endDate: "2026-10-22", days: 4, status: "Approved", reason: "Personal time", routeConfigured: true, approvers: ["Jordan Morgan", "Sam Kim"], stage: 2, assignedTo: "", history: [{ approver: "Jordan Morgan", decision: "Approver 1 approved", at: "02 Oct 2026 · 14:32" }, { approver: "Sam Kim", decision: "Approver 2 approved", at: "02 Oct 2026 · 15:06" }], ledgerEntryId: "LD-218" },
  { id: "LV-180", kind: "leave", employee: "Alex Lee", designation: "Employee", leaveType: "Paid leave", startDate: "2026-10-12", endDate: "2026-10-12", days: 1, status: "Cancelled", reason: "Plans changed", routeConfigured: true, approvers: ["Jordan Morgan", "Sam Kim"], stage: 2, assignedTo: "", history: [{ approver: "Jordan Morgan", decision: "Approver 1 approved", at: "15 Sep 2026 · 09:02" }, { approver: "Sam Kim", decision: "Approver 2 approved", at: "15 Sep 2026 · 09:20" }, { approver: "Alex Lee", decision: "Cancellation approved", at: "18 Sep 2026 · 10:58" }], ledgerEntryId: "LD-180" },
  { id: "LV-245", kind: "leave", employee: "Maya Patel", designation: "Employee", leaveType: "Paid leave", startDate: "2026-12-08", endDate: "2026-12-09", days: 2, status: "Awaiting approval", reason: "Family commitments", routeConfigured: true, approvers: ["Jordan Morgan", "Sam Kim"], stage: 0, assignedTo: "Jordan Morgan", history: [], ledgerEntryId: "LD-245" },
  { id: "LV-242", kind: "leave", employee: "Jordan Morgan", designation: "Manager", leaveType: "Festive leave", startDate: "2026-11-23", endDate: "2026-11-23", days: 1, status: "Approved", reason: "Family celebration", routeConfigured: true, approvers: ["Sam Kim", "Daniel Carter"], stage: 2, assignedTo: "", history: [{ approver: "Sam Kim", decision: "Approver 1 approved", at: "19 Nov 2026 · 10:14" }, { approver: "Daniel Carter", decision: "Approver 2 approved", at: "19 Nov 2026 · 10:45" }] },
  { id: "LV-233", kind: "leave", employee: "Sam Kim", designation: "Leadership Team", leaveType: "Paid leave", startDate: "2026-11-20", endDate: "2026-11-20", days: 1, status: "Approved", reason: "Personal day", routeConfigured: true, approvers: ["Jordan Morgan", "Oliver Reed"], stage: 2, assignedTo: "", history: [{ approver: "Jordan Morgan", decision: "Approver 1 approved", at: "18 Nov 2026 · 14:08" }, { approver: "Oliver Reed", decision: "Approver 2 approved", at: "18 Nov 2026 · 14:40" }], ledgerEntryId: "LD-233" },
  { id: "CAN-117", kind: "cancellation", employee: "Sam Kim", designation: "Leadership Team", leaveType: "Paid leave cancellation", startDate: "2026-11-20", endDate: "2026-11-20", days: 1, status: "Awaiting approval", reason: "Travel dates changed.", routeConfigured: false, approvers: [], stage: 0, assignedTo: "Alex Lee", history: [], originalRequestId: "LV-233" },
];

const initialCompRequests: CompRequest[] = [
  { id: "CO-318", kind: "prebooking", employee: "Alex Lee", status: "Pre-approved", plannedDate: "2026-11-18", plannedHours: 3, notes: "Release deployment support", history: [{ approver: "Alex Lee", decision: "Admin pre-approved", at: "16 Nov 2026 · 13:10" }] },
  { id: "CO-320", kind: "prebooking", employee: "Maya Patel", status: "Awaiting approval", plannedDate: "2026-11-21", plannedHours: 4, notes: "Month-end release support", history: [] },
  { id: "CO-321", kind: "report", employee: "Jordan Morgan", status: "Pending validation", plannedDate: "2026-11-12", actualDate: "2026-11-12", actualHours: 5.5, notes: "Release validation completed after hours", history: [] },
];

export const initialLedger: LedgerEntry[] = [
  { id: "LD-01", employee: "Alex Lee", balance: "annual", date: "2026-01-01", description: "Paid leave entitlement", amount: 15, status: "Posted" },
  { id: "LD-02", employee: "Alex Lee", balance: "annual", date: "2026-10-22", description: "Paid leave taken", amount: -4, status: "Posted" },
  { id: "LD-03", employee: "Alex Lee", balance: "annual", date: "2026-10-12", description: "Cancelled leave", amount: -1, status: "Reversed" },
  { id: "LD-04", employee: "Alex Lee", balance: "annual", date: "2026-10-13", description: "Cancellation reversal", amount: 1, status: "Posted" },
  { id: "LD-05", employee: "Alex Lee", balance: "annual", date: "2026-12-16", description: "Scheduled paid leave", amount: -1, status: "Posted" },
  { id: "LD-240", employee: "Alex Lee", balance: "annual", date: "2026-11-12", description: "Pending paid leave", amount: -2, status: "Pending" },
  { id: "LD-06", employee: "Alex Lee", balance: "comp-off", date: "2026-10-30", description: "Validated comp-off credit", amount: 1, status: "Posted" },
  { id: "LD-07", employee: "Maya Patel", balance: "annual", date: "2026-01-01", description: "Paid leave entitlement", amount: 15, status: "Posted" },
  { id: "LD-245", employee: "Maya Patel", balance: "annual", date: "2026-11-16", description: "Pending paid leave", amount: -2, status: "Pending" },
  { id: "LD-08", employee: "Jordan Morgan", balance: "annual", date: "2026-01-01", description: "Paid leave entitlement", amount: 15, status: "Posted" },
  { id: "LD-09", employee: "Sam Kim", balance: "annual", date: "2026-01-01", description: "Paid leave entitlement", amount: 15, status: "Posted" },
  { id: "LD-233", employee: "Sam Kim", balance: "annual", date: "2026-11-20", description: "Scheduled paid leave", amount: -1, status: "Posted" },
];

const awayToday = [
  { employee: "Jordan Morgan", designation: "Manager" as const, department: "Development and Operations Team", type: "Paid leave", initials: "JM" },
  { employee: "Maya Patel", designation: "Employee" as const, department: "Development Team", type: "Festive leave", initials: "MP" },
  { employee: "Sam Kim", designation: "Leadership Team" as const, department: "Management Team", type: "Paid leave", initials: "SK" },
];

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

function formatDays(days: number) {
  const value = Number.isInteger(days) ? String(days) : days.toFixed(1);
  return `${value} ${days === 1 ? "day" : "days"}`;
}

function scheduledWorkDates(start: string, end: string, holidays: string[], scheduledDays?: string[]) {
  if (!start || !end || end < start) return [];
  const excluded = new Set(holidays);
  const cursor = parseDate(start);
  const last = parseDate(end);
  const dates: string[] = [];
  while (cursor <= last) {
    const iso = isoDate(cursor);
    const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][cursor.getDay()];
    const isScheduled = scheduledDays ? scheduledDays.includes(weekday) : cursor.getDay() !== 0 && cursor.getDay() !== 6;
    if (isScheduled && !excluded.has(iso)) dates.push(iso);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function dateIsWeekend(value: string) {
  const day = parseDate(value).getDay();
  return day === 0 || day === 6;
}

function statusClass(value: string) {
  return value.toLowerCase().replaceAll(" ", "-");
}

function timestamp() {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date());
}

export function LeavePage({ view, role, approvalRule, schedules, leaveRequests, setLeaveRequests, ledger, setLedger, festiveLeaveCounts, attendanceApprovalsOpen = false, onAttendanceApprovalsChange }: { view: "leave" | "approvals"; role: PreviewRole; approvalRule: ApprovalRule; schedules: Record<string, EmployeeWorkSchedule>; leaveRequests: LeaveRequest[]; setLeaveRequests: Dispatch<SetStateAction<LeaveRequest[]>>; ledger: LedgerEntry[]; setLedger: Dispatch<SetStateAction<LedgerEntry[]>>; festiveLeaveCounts: { india: number; uk: number }; attendanceApprovalsOpen?: boolean; onAttendanceApprovalsChange?: (open: boolean) => void }) {
  const currentUser = role === "manager" ? "Jordan Morgan" : role === "leadership" ? "Sam Kim" : "Alex Lee";
  const currentWorker = leaveProfiles[currentUser] ?? { category: "Employee" as const, workPattern: "Full-time" as const, joinedOn: "2024-02-12", country: "India" as const };
  const [activeTab, setActiveTab] = useState<LeaveTab>("my-leave");
  const [applyFormOpen, setApplyFormOpen] = useState(false);
  const [activeApprovalTab, setActiveApprovalTab] = useState<ApprovalTab>("leave");
  useEffect(() => { if (!attendanceApprovalsOpen && activeApprovalTab === "attendance") setActiveApprovalTab("leave"); }, [attendanceApprovalsOpen, activeApprovalTab]);
  const [approvalHistoryOpen, setApprovalHistoryOpen] = useState(false);
  const [approvalHistoryDate, setApprovalHistoryDate] = useState("");
  const [myLeaveFilter, setMyLeaveFilter] = useState<MyLeaveFilter>("all");
  const [today, setToday] = useState("2026-11-20");
  const [compRequests, setCompRequests] = useState(initialCompRequests);
  const [holidaysByYear, setHolidaysByYear] = useState<Record<number, Holiday[]>>(holidaySeeds);
  const [holidayYear, setHolidayYear] = useState(2026);
  const [holidayFilter, setHolidayFilter] = useState("All dates");
  const [editingHolidayId, setEditingHolidayId] = useState("");
  const [holidayName, setHolidayName] = useState("");
  const [holidayDate, setHolidayDate] = useState("");
  const [holidayError, setHolidayError] = useState("");
  const [holidayNotice, setHolidayNotice] = useState("");
  const isConsultant = currentWorker.category === "Consultant";
  const consultantCanTakeLeave = currentWorker.workPattern === "Full-time";
  const [leaveType, setLeaveType] = useState(isConsultant ? "Consultant leave" : "Paid leave");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [leaveNotes, setLeaveNotes] = useState("");
  const [leaveDayParts, setLeaveDayParts] = useState<Record<string, LeaveDayPart>>({});
  const [leaveError, setLeaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [teamSearch, setTeamSearch] = useState("");
  const [rejectingLeaveId, setRejectingLeaveId] = useState("");
  const [leaveRejectionReason, setLeaveRejectionReason] = useState("");
  const [leaveRejectionError, setLeaveRejectionError] = useState("");
  const [validatingId, setValidatingId] = useState("");
  const [creditDays, setCreditDays] = useState("1");
  const [validationError, setValidationError] = useState("");
  const [validationNote, setValidationNote] = useState("");
  const [plannedDate, setPlannedDate] = useState("");
  const [plannedHours, setPlannedHours] = useState("3");
  const [plannedNotes, setPlannedNotes] = useState("");
  const [prebookingOpen, setPrebookingOpen] = useState(false);
  const [compError, setCompError] = useState("");
  const [workReportError, setWorkReportError] = useState("");
  const [reportingId, setReportingId] = useState("");
  const [actualDate, setActualDate] = useState("");
  const [actualHours, setActualHours] = useState("");
  const [actualNotes, setActualNotes] = useState("");
  useEffect(() => setToday(isoDate(new Date())), []);

  const isAdmin = role === "admin" || role === "super-admin";
  const isLeadership = role === "leadership";
  const currentDesignation = role === "manager" ? "Manager" : role === "leadership" ? "Leadership Team" : "Employee";
  const holidays = holidaysByYear[holidayYear] ?? [];
  const allHolidayDates = Object.values(holidaysByYear).flat().map(item => item.date);
  const requestWorkDates = scheduledWorkDates(startDate, endDate, allHolidayDates, schedules[currentUser]?.workingDays);
  const requestDays = requestWorkDates.reduce((total, date) => total + (leaveDayParts[date]?.portion === "half" ? 0.5 : 1), 0);
  const annualBalance = ledger.filter(item => item.employee === currentUser && item.balance === "annual").reduce((sum, item) => sum + item.amount, 0);
  const compBalance = ledger.filter(item => item.employee === currentUser && item.balance === "comp-off").reduce((sum, item) => sum + item.amount, 0);
  const ownRequests = leaveRequests.filter(item => item.employee === currentUser);
  const festiveLeaveCount = currentWorker.country === "India" ? festiveLeaveCounts.india : festiveLeaveCounts.uk;
  const festiveLeaveUsed = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Festive leave" && item.status !== "Rejected" && item.status !== "Cancelled" && item.status !== "Withdrawn" && item.startDate.startsWith(today.slice(0, 4))).reduce((sum, item) => sum + item.days, 0);
  const festiveLeaveBalance = Math.max(0, festiveLeaveCount - festiveLeaveUsed);
  const consultantRequestsThisYear = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Consultant leave" && item.status !== "Rejected" && item.status !== "Cancelled" && item.status !== "Withdrawn" && item.startDate.startsWith(today.slice(0, 4)));
  const consultantLeavesUsed = consultantRequestsThisYear.reduce((sum, item) => sum + item.days, 0);
  const consultantAnnualLimit = consultantLeaveLimit(currentWorker.joinedOn, Number(today.slice(0, 4)));
  const reportableCompRequests = compRequests.filter(item => item.employee === currentUser && item.kind === "prebooking" && item.status === "Pre-approved");
  const pendingCompValidation = compRequests.filter(item => item.employee === currentUser && item.kind === "report" && item.status === "Pending validation");
  const pendingLeaveDays = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Paid leave" && item.status === "Awaiting approval").reduce((sum, item) => sum + item.days, 0);
  const usedAnnualDays = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Paid leave" && item.status === "Approved" && item.endDate < today).reduce((sum, item) => sum + item.days, 0);
  const scheduledAnnualDays = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Paid leave" && item.status === "Approved" && item.startDate >= today).reduce((sum, item) => sum + item.days, 0);
  const assignedLeave = leaveRequests.filter(item => item.status === "Awaiting approval" && (item.kind === "cancellation" ? isAdmin : item.approvers.includes(currentUser)));
  const assignedComp = isAdmin ? compRequests.filter(item => item.status === "Awaiting approval" || item.status === "Pending validation") : [];
  const leaveApprovalQueue = assignedLeave.filter(item => item.kind === "leave");
  const cancellationQueue = assignedLeave.filter(item => item.kind === "cancellation");
  const accessibleAway = awayToday.filter(person => isAdmin || isLeadership || person.designation !== "Leadership Team");
  const displayedHolidays = holidays.filter(item => holidayFilter === "All dates" || (holidayFilter === "Upcoming" ? item.date >= today : item.date < today));
  const annualUsed = Math.max(0, usedAnnualDays);
  const filteredOwnRequests = ownRequests.filter(request => myLeaveFilter === "all" || (myLeaveFilter === "approved" && request.status === "Approved") || (myLeaveFilter === "pending" && request.status === "Awaiting approval") || (myLeaveFilter === "other" && ["Rejected", "Cancelled", "Withdrawn"].includes(request.status)));
  const tabs: { id: LeaveTab; label: string }[] = [
    { id: "my-leave", label: "My leave" },
    { id: "team", label: "Team leave" },
    { id: "holidays", label: "Holidays" },
    { id: "comp-off", label: "Comp-off" },
  ];

  function submitLeave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLeaveError("");
    setNotice("");
    if (!startDate || !endDate || endDate < startDate) {
      setLeaveError("Choose a valid start and end date.");
      return;
    }
    if (!requestDays) {
      setLeaveError("These dates contain no working days. Choose at least one scheduled workday.");
      return;
    }
    if (isConsultant) {
      if (!consultantCanTakeLeave) {
        setLeaveError("Part-time consultants are not eligible for leave.");
        return;
      }
      const joined = parseDate(currentWorker.joinedOn);
      const requested = parseDate(startDate);
      if (requested.getFullYear() < joined.getFullYear() || (requested.getFullYear() === joined.getFullYear() && requested.getMonth() <= joined.getMonth())) {
        setLeaveError("Consultant leave starts in the second month of service.");
        return;
      }
      if (leaveType !== "Consultant leave" || requestDays !== 1 || startDate !== endDate) {
        setLeaveError("Full-time consultants can request one working day per month.");
        return;
      }
      const usedInRequestedYear = ownRequests.filter(item => item.kind === "leave" && item.leaveType === "Consultant leave" && item.status !== "Rejected" && item.status !== "Cancelled" && item.status !== "Withdrawn" && item.startDate.startsWith(String(requested.getFullYear()))).reduce((sum, item) => sum + item.days, 0);
      if (usedInRequestedYear >= consultantLeaveLimit(currentWorker.joinedOn, requested.getFullYear())) {
        setLeaveError("The consultant leave limit for this calendar year has been reached.");
        return;
      }
      if (ownRequests.some(item => item.kind === "leave" && item.leaveType === "Consultant leave" && item.status !== "Rejected" && item.status !== "Cancelled" && item.status !== "Withdrawn" && item.startDate.slice(0, 7) === startDate.slice(0, 7))) {
        setLeaveError("Only one consultant leave can be requested in a calendar month.");
        return;
      }
    }
    const available = leaveType === "Comp-off" ? compBalance : leaveType === "Festive leave" ? festiveLeaveBalance : annualBalance;
    if ((leaveType === "Paid leave" || leaveType === "Festive leave" || leaveType === "Comp-off") && requestDays > available) {
      setLeaveError(`You have ${formatDays(Math.max(0, available))} available for this leave type.`);
      return;
    }
    const approvers = approverChain(approvalRule);
    if (approvers.length !== 2 || approvers[0] === approvers[1] || approvers.some(name => !approverPickerNames.includes(name))) {
      setLeaveError("Configure two different leave approvers in Settings before submitting a request.");
      return;
    }
    const id = `LV-${Date.now()}`;
    const balance = leaveType === "Comp-off" ? "comp-off" : "annual";
    const deductsBalance = leaveType === "Paid leave" || leaveType === "Comp-off";
    const entryId = deductsBalance ? `LD-${id}` : undefined;
    setLeaveRequests(current => [{ id, kind: "leave", employee: currentUser, designation: currentDesignation, leaveType, startDate, endDate, days: requestDays, status: "Awaiting approval", reason: leaveNotes.trim(), routeConfigured: true, approvers, stage: 0, assignedTo: approvers[0], history: [], ledgerEntryId: entryId }, ...current]);
    if (entryId) setLedger(current => [...current, { id: entryId, employee: currentUser, balance, date: today, description: `Pending ${leaveType.toLowerCase()}`, amount: -requestDays, status: "Pending" }]);
    setNotice(`Your ${leaveType.toLowerCase()} request was sent to ${approvers[0]}. Both approvers have been notified.`);
    setStartDate(""); setEndDate(""); setLeaveNotes(""); setLeaveDayParts({});
    setApplyFormOpen(false);
  }

  function requestCancellation(request: LeaveRequest) {
    if (leaveRequests.some(item => item.kind === "cancellation" && item.originalRequestId === request.id && item.status === "Awaiting approval")) return;
    setLeaveRequests(current => [{ id: `CAN-${Date.now()}`, kind: "cancellation", employee: request.employee, designation: request.designation, leaveType: `${request.leaveType} cancellation`, startDate: request.startDate, endDate: request.endDate, days: request.days, status: "Awaiting approval", reason: "Cancellation requested by the employee.", routeConfigured: false, approvers: [], stage: 0, assignedTo: "Alex Lee", history: [], originalRequestId: request.id }, ...current]);
    setNotice(`Cancellation requested for ${formatRange(request.startDate, request.endDate)}. Admin will review it directly.`);
  }

  function approveLeave(id: string) {
    const request = leaveRequests.find(item => item.id === id);
    if (!request) return;
    if (request.kind === "cancellation" && isAdmin) {
      const event: ApprovalEvent = { approver: currentUser, decision: "Cancellation approved", at: timestamp() };
      setLeaveRequests(current => current.map(item => {
        if (item.id === id) return { ...item, status: "Approved", assignedTo: "", history: [...item.history, event] };
        return request.kind === "cancellation" && item.id === request.originalRequestId ? { ...item, status: "Cancelled" } : item;
      }));
      const original = leaveRequests.find(item => item.id === request.originalRequestId);
      if (original?.ledgerEntryId) setLedger(current => [...current, { id: `LD-${Date.now()}`, employee: request.employee, balance: original.leaveType === "Comp-off" ? "comp-off" : "annual", date: today, description: "Cancellation reversal", amount: request.days, status: "Posted" }]);
      setNotice("Admin approved the cancellation and restored the leave balance.");
      return;
    }
    if (request.kind !== "leave" || request.status !== "Awaiting approval" || request.approvers[request.stage] !== currentUser) return;
    const event: ApprovalEvent = { approver: currentUser, decision: `Approver ${request.stage + 1} approved`, at: timestamp() };
    const nextStage = request.stage + 1;
    const isFinalApprover = nextStage >= request.approvers.length;
    setLeaveRequests(current => current.map(item => {
      if (item.id === id) return { ...item, stage: nextStage, assignedTo: isFinalApprover ? "" : request.approvers[nextStage], status: isFinalApprover ? "Approved" : "Awaiting approval", history: [...item.history, event] };
      return item;
    }));
    if (isFinalApprover && request.ledgerEntryId) setLedger(current => current.map(item => item.id === request.ledgerEntryId ? { ...item, status: "Posted" } : item));
    setNotice(isFinalApprover ? "Approver 2 approved the leave request." : `Approver 1 approved. The request is now with ${request.approvers[nextStage]}.`);
  }

  function rejectLeave(id: string, reason: string) {
    const request = leaveRequests.find(item => item.id === id);
    if (!request || !reason.trim()) return;
    if (request.kind === "leave" && request.approvers[request.stage] !== currentUser) return;
    if (request.kind === "cancellation" && !isAdmin) return;
    const decision: ApprovalEvent = { approver: currentUser, decision: request.kind === "leave" ? `Approver ${request.stage + 1} rejected` : "Cancellation rejected", at: timestamp(), note: reason.trim() };
    setLeaveRequests(current => current.map(item => item.id === id ? { ...item, status: "Rejected", assignedTo: "", history: [...item.history, decision] } : item));
    if (request.kind === "leave" && request.ledgerEntryId) {
      setLedger(current => [...current.map(item => item.id === request.ledgerEntryId ? { ...item, status: "Released" as const } : item), { id: `LD-${Date.now()}`, employee: request.employee, balance: request.leaveType === "Comp-off" ? "comp-off" : "annual", date: today, description: "Rejected request balance release", amount: request.days, status: "Posted" as const }]);
    }
    setNotice(`${request.kind === "leave" ? `Approver ${request.stage + 1}` : "Admin"} rejected the request.`);
    setRejectingLeaveId("");
    setLeaveRejectionReason("");
    setLeaveRejectionError("");
  }

  function openLeaveRejection(id: string) {
    setRejectingLeaveId(id);
    setLeaveRejectionReason("");
    setLeaveRejectionError("");
  }

  function submitPrebooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCompError("");
    const hours = Number(plannedHours);
    if (!plannedDate || plannedDate < today || !Number.isFinite(hours) || hours <= 0 || hours > 24 || !plannedNotes.trim()) {
      setCompError("Choose a future work date, valid hours and a reason for the extra work.");
      return;
    }
    setCompRequests(current => [{ id: `CO-${Date.now()}`, kind: "prebooking", employee: currentUser, status: "Awaiting approval", plannedDate, plannedHours: hours, notes: plannedNotes.trim(), history: [] }, ...current]);
    setNotice("Your comp-off pre-booking request was sent to Admin for a decision.");
    setPlannedDate(""); setPlannedHours("3"); setPlannedNotes("");
    setPrebookingOpen(false);
  }

  function submitWorkReport(event: FormEvent<HTMLFormElement>, prebooking: CompRequest) {
    event.preventDefault();
    setWorkReportError("");
    const hours = Number(actualHours);
    if (!actualDate || !Number.isFinite(hours) || hours <= 0 || hours > 24 || !actualNotes.trim()) {
      setWorkReportError("Enter the actual work date, hours and a note for review.");
      return;
    }
    setCompRequests(current => current.map(item => item.id === prebooking.id ? { ...item, kind: "report", status: "Pending validation", actualDate, actualHours: hours, plannedNotes: item.notes, notes: actualNotes.trim(), history: [...item.history, { approver: currentUser, decision: "Actual work report submitted", at: timestamp() }] } : item));
    setNotice("Your request moved to Pending validation and is awaiting Admin review.");
    setReportingId(""); setActualDate(""); setActualHours(""); setActualNotes(""); setWorkReportError("");
  }

  function approveCompRequest(id: string) {
    const request = compRequests.find(item => item.id === id);
    if (!isAdmin || !request || request.status === "Rejected" || request.status === "Approved" || request.status === "Pre-approved") return;
    const event: ApprovalEvent = { approver: currentUser, decision: request.kind === "prebooking" ? "Admin pre-approved" : "Work report approved", at: timestamp(), note: request.kind === "report" ? validationNote.trim() || undefined : undefined };
    setCompRequests(current => current.map(item => item.id === id ? { ...item, status: request.kind === "prebooking" ? "Pre-approved" : "Approved", assignedTo: "", history: [...item.history, event] } : item));
    if (request.kind === "report") {
      const days = Number(creditDays);
      setLedger(current => [...current, { id: `LD-${Date.now()}`, employee: request.employee, balance: "comp-off", date: today, description: `Validated comp-off credit · ${request.actualHours} hours reported`, amount: days, status: "Posted" }]);
      setNotice(`Work report approved and ${formatDays(days)} credited to ${request.employee}.`);
    } else setNotice("Admin approved the planned extra work. Report the actual work after it is completed.");
    setValidatingId(""); setValidationError(""); setCreditDays("1"); setValidationNote("");
  }

  function rejectComp(id: string) {
    const request = compRequests.find(item => item.id === id);
    if (!isAdmin || !request) return;
    const decision: ApprovalEvent = { approver: currentUser, decision: "Rejected", at: timestamp() };
    setCompRequests(current => current.map(item => item.id === id ? { ...item, status: "Rejected", assignedTo: "", history: [...item.history, decision] } : item));
    if (validatingId === id) { setValidatingId(""); setValidationNote(""); }
    setNotice("The comp-off request was rejected.");
  }

  function validateWorkReport(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const amount = Number(creditDays);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 10) {
      setValidationError("Enter a credit greater than 0 and no more than 10 days.");
      return;
    }
    approveCompRequest(id);
  }

  function openHolidayEditor(holiday: Holiday) {
    setEditingHolidayId(holiday.id);
    setHolidayName(holiday.name);
    setHolidayDate(holiday.date);
    setHolidayError(""); setHolidayNotice("");
  }

  function saveHoliday(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (!holidayName.trim() || !holidayDate || Number(holidayDate.slice(0, 4)) !== holidayYear) {
      setHolidayError(`Enter a name and a date in ${holidayYear}.`);
      return;
    }
    setHolidaysByYear(current => ({ ...current, [holidayYear]: current[holidayYear].map(item => item.id === id ? { ...item, name: holidayName.trim(), date: holidayDate } : item).sort((a, b) => a.date.localeCompare(b.date)) }));
    setEditingHolidayId(""); setHolidayError(""); setHolidayNotice(`${holidayName.trim()} was updated in the ${holidayYear} calendar.`);
  }

  const matchesSearch = (request: LeaveRequest) => !teamSearch.trim() || `${request.employee} ${request.leaveType} ${request.status}`.toLowerCase().includes(teamSearch.trim().toLowerCase());
  const scopedHistory = leaveRequests.filter(request => isAdmin || request.employee === currentUser).filter(matchesSearch);
  const compQueue = assignedComp;
  const approvalSubmodules = [
    { id: "leave" as const, label: "Leave requests", count: leaveApprovalQueue.length },
    { id: "cancellations" as const, label: "Leave cancellations", count: cancellationQueue.length },
    { id: "comp-off" as const, label: "Comp-off requests", count: compQueue.length },
    { id: "attendance" as const, label: "Attendance approvals", count: 0 },
  ];

  return <section className="leave-page" aria-labelledby="leave-title">
    <header className="leave-heading"><div><h1 id="leave-title">{view === "approvals" ? "Approvals" : "Leave & holidays"}<span className="title-period">.</span></h1><p>{view === "approvals" ? "Review leave requests, cancellations and comp-off." : "Plan time away, manage requests and check your holiday calendar."}</p></div>{view === "leave" && <button type="button" className="button button-primary" aria-expanded={applyFormOpen} aria-controls="leave-request-panel" onClick={() => { setActiveTab("my-leave"); setApplyFormOpen(true); setLeaveError(""); setNotice(""); }}>Apply leave</button>}</header>
    {view === "leave" ? <nav className="leave-tabs" aria-label="Leave and holiday sections">{tabs.map(tab => <button key={tab.id} type="button" className={activeTab === tab.id ? "is-active" : ""} aria-current={activeTab === tab.id ? "page" : undefined} onClick={() => { setActiveTab(tab.id); if (tab.id !== "my-leave") setApplyFormOpen(false); setNotice(""); }}>{tab.label}</button>)}</nav> : <nav className="leave-tabs approval-module-tabs" aria-label="Approval submodules">{approvalSubmodules.map(tab => <button key={tab.id} type="button" className={activeApprovalTab === tab.id ? "is-active" : ""} aria-current={activeApprovalTab === tab.id ? "page" : undefined} onClick={() => { setActiveApprovalTab(tab.id); setApprovalHistoryOpen(false); setApprovalHistoryDate(""); setNotice(""); onAttendanceApprovalsChange?.(tab.id === "attendance"); }}>{tab.label}{tab.count > 0 && <span className="leave-tab-count" aria-label={`${tab.count} pending`}>{tab.count}</span>}</button>)}</nav>}
    {notice && <p className="leave-notice" role="status" aria-live="polite">{notice}</p>}

    {view === "leave" && <>
    {activeTab === "my-leave" && <>
      <section className="leave-balance-strip" aria-label="My leave balances">
        {isConsultant ? <><div className="leave-balance-primary"><span>Consultant leave available</span><strong>{Math.max(0, consultantAnnualLimit - consultantLeavesUsed)}</strong><small>of {consultantAnnualLimit} eligible days this year</small></div><div><span>Leave used</span><strong>{formatDays(consultantLeavesUsed)}</strong></div><div><span>Monthly limit</span><strong>1 day</strong></div><div><span>Work pattern</span><strong>{currentWorker.workPattern}</strong></div></> : <><div className="leave-balance-primary"><span>Paid leave available</span><strong>{formatDays(Math.max(0, annualBalance))}</strong><small>of 15 days this year</small></div><div><span>Used</span><strong>{formatDays(annualUsed)}</strong></div><div><span>Pending</span><strong>{formatDays(pendingLeaveDays)}</strong></div><div><span>Scheduled</span><strong>{formatDays(scheduledAnnualDays)}</strong></div><div><span>Comp-off available</span><strong>{formatDays(Math.max(0, compBalance))}</strong></div></>}
      </section>

      {applyFormOpen && <Modal id="leave-request-dialog" labelledBy="leave-request-title" className="app-modal-wide" onClose={() => setApplyFormOpen(false)}><div className="leave-main-grid" id="leave-request-panel">
        <section className="leave-panel leave-form-panel" aria-labelledby="leave-request-title"><header className="leave-panel-heading"><div><h2 id="leave-request-title">Request time off</h2><p>Choose the dates and leave type. Working days are counted against your assigned calendar.</p></div><span className="leave-policy-chip">India employee policy</span></header>
          <form className="leave-request-form" onSubmit={submitLeave}>
            <label className="leave-field"><span>Leave type</span><select disabled={isConsultant && !consultantCanTakeLeave} value={leaveType} onChange={event => setLeaveType(event.target.value)}>{isConsultant ? <option>Consultant leave</option> : <><option>Paid leave</option><option>Festive leave</option><option>Unpaid leave</option><option>Comp-off</option></>}</select><small>{isConsultant ? consultantCanTakeLeave ? `One day per month from your second service month · ${Math.max(0, consultantAnnualLimit - consultantLeavesUsed)} of ${consultantAnnualLimit} days remain this year.` : "Part-time consultants are not eligible for leave." : leaveType === "Paid leave" ? `${formatDays(Math.max(0, annualBalance))} available.` : leaveType === "Festive leave" ? `${formatDays(festiveLeaveBalance)} of ${formatDays(festiveLeaveCount)} festive leave days available this year.` : leaveType === "Comp-off" ? `${formatDays(Math.max(0, compBalance))} available. Credit is added only after work is validated.` : "This request does not use your paid leave balance."}</small></label>
            <div className="leave-date-fields"><label className="leave-field"><span>Start date</span><input type="date" value={startDate} onChange={event => { setStartDate(event.target.value); setLeaveError(""); }} required /></label><label className="leave-field"><span>End date</span><input type="date" value={endDate} min={startDate || undefined} onChange={event => { setEndDate(event.target.value); setLeaveError(""); }} required /></label></div>
            {requestWorkDates.length > 0 && <section className="leave-day-details" aria-label="Choose full or half days"><div className="leave-day-details-heading"><strong>Day selection</strong><span>Choose full or half day for each scheduled workday.</span></div>{requestWorkDates.map(date => { const selection = leaveDayParts[date] ?? { portion: "full" as const, half: "first" as const }; return <div className="leave-day-detail-row" key={date}><time>{formatDate(date, { weekday: "short", day: "2-digit", month: "short", year: "numeric" })}</time><label className="leave-field"><span>Day length</span><select value={selection.portion} onChange={event => setLeaveDayParts(current => ({ ...current, [date]: { ...selection, portion: event.target.value as LeaveDayPart["portion"] } }))}><option value="full">Full day</option><option value="half">Half day</option></select></label>{selection.portion === "half" ? <label className="leave-field"><span>Half day</span><select value={selection.half} onChange={event => setLeaveDayParts(current => ({ ...current, [date]: { ...selection, half: event.target.value as LeaveDayPart["half"] } }))}><option value="first">First half</option><option value="second">Second half</option></select></label> : <span className="leave-day-part-empty" aria-hidden="true" />}</div>; })}<div className="leave-day-detail-total"><span>Total requested</span><strong>{formatDays(requestDays)}</strong></div></section>}
            {startDate && endDate && requestWorkDates.length === 0 && <p className="leave-form-error" role="status">No scheduled workdays fall within the selected dates.</p>}
            <label className="leave-field leave-field-wide"><span>Reason for leave</span><textarea rows={3} value={leaveNotes} onChange={event => setLeaveNotes(event.target.value)} placeholder="Add a reason for your leave request" /></label>
            {leaveError && <p className="leave-form-error" role="alert">{leaveError}</p>}
            <footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => { setApplyFormOpen(false); setStartDate(""); setEndDate(""); setLeaveNotes(""); setLeaveDayParts({}); setLeaveError(""); }}>Cancel</button><button className="button button-primary" type="submit" disabled={isConsultant && !consultantCanTakeLeave}>Submit leave request</button></footer>
          </form>
        </section>
      </div></Modal>}

      <section className="leave-section" aria-labelledby="my-requests-title"><header className="leave-section-heading"><div><h2 id="my-requests-title">My leave requests</h2><p>View your requests by approval status.</p></div><label className="leave-field leave-status-filter"><span>Status</span><select value={myLeaveFilter} onChange={event => setMyLeaveFilter(event.target.value as MyLeaveFilter)}><option value="all">All requests</option><option value="approved">Approved</option><option value="pending">Pending</option><option value="other">Other</option></select></label></header>
        <div className="leave-request-list">{filteredOwnRequests.length ? filteredOwnRequests.map(request => {
          const cancellation = request.kind === "leave" && leaveRequests.find(item => item.kind === "cancellation" && item.originalRequestId === request.id && item.status === "Awaiting approval");
          const canCancel = request.kind === "leave" && request.status === "Approved" && request.startDate >= today && !cancellation;
          const routeStatus = request.status === "Awaiting approval" && request.kind === "leave" ? `Awaiting Approver ${request.stage + 1}` : request.status;
          return <article className="leave-request-row" key={request.id}><div className="leave-request-identity"><strong>{request.kind === "cancellation" ? `${request.leaveType}` : request.leaveType}</strong><span>{formatRange(request.startDate, request.endDate)} · {formatDays(request.days)}</span>{request.reason && <small>{request.reason}</small>}</div><div className="leave-request-meta"><span className={`leave-status status-${statusClass(request.status)}`}>{cancellation ? "Cancellation requested" : routeStatus}</span>{request.status === "Awaiting approval" && request.kind === "leave" && <small>With {request.approvers[request.stage] || request.assignedTo}</small>}</div>{canCancel && <button className="leave-inline-action" onClick={() => requestCancellation(request)}>Request cancellation</button>}</article>;
        }) : <div className="leave-empty">{ownRequests.length ? "No leave requests match this status." : "You have no leave requests yet."}</div>}</div>
      </section>
    </>}

    {activeTab === "team" && <section className="leave-section" aria-labelledby="team-leave-title"><header className="leave-section-heading"><div><h2 id="team-leave-title">Away today</h2><p>{isAdmin ? "Current-day leave across the organisation." : isLeadership ? "Current-day leave, including the Leadership Team." : "Current-day leave outside the Leadership Team."} · {formatDate(today, { weekday: "long", day: "numeric", month: "long" })}</p></div></header>
      <div className="away-list">{accessibleAway.map(person => <article className="away-row" key={person.employee}><span className="leave-avatar" aria-hidden="true">{person.initials}</span><div><strong>{person.employee}</strong><small>{person.designation} · {person.department}</small></div><span className="leave-type-tag">{person.type}</span><span className="away-today-tag">Away today</span></article>)}</div>
      {isAdmin && <><header className="leave-section-heading leave-history-heading"><div><h2>Organisation leave history</h2><p>All employee requests and their current status.</p></div><label className="leave-search"><span className="sr-only">Search leave records</span><Icon name="search" /><input value={teamSearch} onChange={event => setTeamSearch(event.target.value)} placeholder="Search by employee, type or status" /></label></header><div className="leave-request-list">{scopedHistory.map(request => <article className="leave-request-row" key={request.id}><div className="leave-request-identity"><strong>{request.employee} · {request.leaveType}</strong><span>{formatRange(request.startDate, request.endDate)} · {formatDays(request.days)}</span></div><span className={`leave-status status-${statusClass(request.status)}`}>{request.status}</span><span className="leave-record-reason">{request.reason || "—"}</span></article>)}</div></>}
    </section>}

    {activeTab === "holidays" && <section className="leave-section" aria-labelledby="holiday-calendar-title"><header className="leave-section-heading"><div><h2 id="holiday-calendar-title">India holiday calendar</h2><p>Assigned through your country policy. Weekday and festive weekend dates are identified separately.</p></div><div className="holiday-toolbar"><label className="leave-field"><span>Calendar year</span><select value={holidayYear} onChange={event => { setHolidayYear(Number(event.target.value)); setHolidayFilter("All dates"); setEditingHolidayId(""); }}><option value={2026}>2026</option><option value={2027}>2027</option></select></label>{isAdmin && <span className="leave-policy-chip">Calendar management</span>}</div></header>
      <div className="holiday-summary"><div><span>Annual dates</span><strong>{holidays.length}</strong></div><div><span>Weekdays</span><strong>{holidays.filter(item => !dateIsWeekend(item.date)).length}</strong></div><div><span>Festive weekends</span><strong>{holidays.filter(item => dateIsWeekend(item.date)).length}</strong></div><label className="holiday-filter"><span>Show</span><select value={holidayFilter} onChange={event => setHolidayFilter(event.target.value)}><option>All dates</option><option>Upcoming</option><option>Past</option></select></label></div>
      {holidayNotice && <p className="leave-notice" role="status">{holidayNotice}</p>}
      <div className="holiday-list">{displayedHolidays.map(holiday => <article className="holiday-row" key={holiday.id}><div className="holiday-date"><strong>{formatDate(holiday.date, { day: "2-digit" })}</strong><span>{formatDate(holiday.date, { month: "short" })}</span></div>{editingHolidayId === holiday.id ? <Modal labelledBy={`holiday-edit-title-${holiday.id}`} className="app-modal-attendance" onClose={() => setEditingHolidayId("")}><section className="leave-panel"><h2 id={`holiday-edit-title-${holiday.id}`}>Edit holiday</h2><form className="holiday-edit-form" onSubmit={event => saveHoliday(event, holiday.id)}><label className="leave-field"><span>Holiday name</span><input value={holidayName} onChange={event => setHolidayName(event.target.value)} required /></label><label className="leave-field"><span>Date</span><input type="date" value={holidayDate} onChange={event => setHolidayDate(event.target.value)} required /></label>{holidayError && <p className="leave-form-error" role="alert">{holidayError}</p>}<div className="holiday-edit-actions"><button className="button button-secondary" type="button" onClick={() => { setEditingHolidayId(""); setHolidayError(""); }}>Cancel</button><button className="button button-primary" type="submit">Save holiday</button></div></form></section></Modal> : <><div className="holiday-copy"><strong>{holiday.name}</strong><span>{formatDate(holiday.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</span></div><span className={`holiday-category ${dateIsWeekend(holiday.date) ? "is-festive" : ""}`}>{dateIsWeekend(holiday.date) ? "Festive Holidays" : "Weekday"}</span>{isAdmin && <button className="leave-inline-action" onClick={() => openHolidayEditor(holiday)}>Edit</button>}</>}</article>)}</div>
      {!displayedHolidays.length && <div className="leave-empty">There are no {holidayFilter.toLowerCase()} holidays in {holidayYear}.</div>}
    </section>}

    {activeTab === "comp-off" && <>
      <section className="comp-off-intro"><div><h2>Compensatory leave</h2><p>Request approval before planned extra work, then report the actual work for review.</p></div><div><span>Available balance</span><strong>{formatDays(Math.max(0, compBalance))}</strong></div></section>
      <div className="comp-off-grid">
        <section className="leave-panel">
          <header className="leave-panel-heading"><div><h2>Comp-off requests</h2><p>Request approval for planned extra work, then report it when complete.</p></div><button className="button button-primary" type="button" onClick={() => { setCompError(""); setPrebookingOpen(true); }}>Request pre-approval</button></header>
          {prebookingOpen && <Modal labelledBy="comp-off-prebooking-title" className="app-modal-attendance" onClose={() => setPrebookingOpen(false)}><section className="leave-panel"><header className="leave-panel-heading"><div><h2 id="comp-off-prebooking-title">Request pre-approval</h2><p>Describe the planned work. A pre-approval does not add balance.</p></div><button className="icon-button" type="button" aria-label="Close request form" onClick={() => setPrebookingOpen(false)}><Icon name="close" /></button></header><form className="leave-request-form" onSubmit={submitPrebooking}><label className="leave-field"><span>Planned work date</span><input type="date" min={today} value={plannedDate} onChange={event => setPlannedDate(event.target.value)} required /></label><label className="leave-field"><span>Estimated extra hours</span><input type="number" min="0.5" max="24" step="0.5" value={plannedHours} onChange={event => setPlannedHours(event.target.value)} required /></label><label className="leave-field leave-field-wide"><span>Reason for planned work</span><textarea rows={3} value={plannedNotes} onChange={event => setPlannedNotes(event.target.value)} required placeholder="Explain the work that needs to be completed" /></label>{compError && <p className="leave-form-error" role="alert">{compError}</p>}<footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => setPrebookingOpen(false)}>Cancel</button><button className="button button-primary" type="submit">Request pre-approval</button></footer></form></section></Modal>}
          {reportableCompRequests.length > 0 && <section className="comp-off-report-ready" aria-labelledby="comp-off-report-title"><header><div><h3 id="comp-off-report-title">Report completed work</h3><p>Submit actual hours for an approved request.</p></div></header>{reportableCompRequests.map(request => <article className="comp-off-report-row" key={request.id}><div><strong>{formatDate(request.plannedDate)}</strong><span>{request.plannedHours} planned hours · {request.notes}</span></div><button className="button button-secondary" type="button" onClick={() => { setReportingId(request.id); setActualDate(request.plannedDate); setActualHours(""); setActualNotes(""); setWorkReportError(""); }}>Report actual work</button>{reportingId === request.id && <Modal labelledBy={`comp-off-report-title-${request.id}`} className="app-modal-attendance" onClose={() => setReportingId("")}><section className="leave-panel"><header className="leave-panel-heading"><div><h2 id={`comp-off-report-title-${request.id}`}>Report completed work</h2><p>{formatDate(request.plannedDate)} · {request.plannedHours} planned hours</p></div><button className="icon-button" type="button" aria-label="Close report form" onClick={() => setReportingId("")}><Icon name="close" /></button></header><form className="work-report-form" onSubmit={event => submitWorkReport(event, request)}><label className="leave-field"><span>Actual work date</span><input type="date" value={actualDate} onChange={event => setActualDate(event.target.value)} required /></label><label className="leave-field"><span>Actual hours worked</span><input type="number" min="0.5" max="24" step="0.5" value={actualHours} onChange={event => setActualHours(event.target.value)} required /></label><label className="leave-field leave-field-wide"><span>Work notes</span><textarea rows={3} value={actualNotes} onChange={event => setActualNotes(event.target.value)} required /></label>{workReportError && <p className="leave-form-error" role="alert">{workReportError}</p>}<footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => setReportingId("")}>Cancel</button><button className="button button-primary" type="submit">Submit work report</button></footer></form></section></Modal>}</article>)}</section>}
          {pendingCompValidation.map(request => <div className="comp-off-validation-status" key={request.id}><span className="leave-status status-pending">Pending validation</span><p>Worked {formatDate(request.actualDate || request.plannedDate)} · {request.actualHours} hours. Awaiting Admin review.</p></div>)}
        </section>
        <section className="leave-policy-panel comp-off-policy"><h2>How comp-off works</h2><ol><li>Admin approves planned extra work.</li><li>Work and record attendance as usual.</li><li>Report the actual date, hours and notes.</li><li>The report is reviewed and the approved credit is added.</li></ol></section>
      </div>
    </>}

    </>}

    {view === "approvals" && <>
      <section className="leave-section" aria-labelledby="approval-queue-title">
        <header className="leave-section-heading"><div><h2 id="approval-queue-title">{activeApprovalTab === "leave" ? "Leave requests" : activeApprovalTab === "cancellations" ? "Leave cancellations" : "Comp-off requests"}</h2><p>{activeApprovalTab === "leave" ? "Approver 1 reviews first. After approval, Approver 2 can approve or reject. Rejection requires a reason." : activeApprovalTab === "cancellations" ? "Review cancellation requests directly as Admin." : "Comp-off requests are reviewed directly by Admin."}</p></div><div className="approval-header-actions"><button className="button button-secondary" type="button" aria-expanded={approvalHistoryOpen} aria-controls="approval-history-panel" onClick={() => { setApprovalHistoryOpen(open => !open); setApprovalHistoryDate(""); }}>{approvalHistoryOpen ? "Close history" : "Approval history"}</button>{!approvalHistoryOpen && <span className="leave-policy-chip">{activeApprovalTab === "leave" ? leaveApprovalQueue.length : activeApprovalTab === "cancellations" ? cancellationQueue.length : compQueue.length} awaiting action</span>}</div></header>
        {approvalHistoryOpen ? <Modal labelledBy="approval-history-title" className="app-modal-wide" onClose={() => setApprovalHistoryOpen(false)}><ApprovalHistory id="approval-history-panel" tab={activeApprovalTab} date={approvalHistoryDate} onDateChange={setApprovalHistoryDate} requests={leaveRequests} compRequests={compRequests} currentUser={currentUser} isAdmin={isAdmin} /></Modal> : <>
        {activeApprovalTab === "leave" && (leaveApprovalQueue.length ? <div className="approval-list">{leaveApprovalQueue.map(request => {
          const canDecide = request.approvers[request.stage] === currentUser;
          const badge = canDecide ? `Approver ${request.stage + 1}` : `Waiting for Approver ${request.stage + 1}`;
          return <article className="approval-inline-row" key={request.id}>
            <div className="approval-summary-copy"><span className="approval-kind">{request.leaveType}</span><strong>{request.employee}</strong><span>{formatRange(request.startDate, request.endDate)} · {formatDays(request.days)} · {request.designation}</span>{request.reason && <small title={request.reason}>{request.reason}</small>}<small>Both approvers notified · Current approver: {request.approvers[request.stage] || "Not assigned"}</small></div>
            <span className="leave-status status-pending">{badge}</span>
            <div className="approval-inline-controls"><button className="button button-secondary" type="button" disabled={!canDecide} onClick={() => openLeaveRejection(request.id)}>Reject</button><button className="button button-primary" type="button" disabled={!canDecide} onClick={() => approveLeave(request.id)}>Approve</button></div>
          </article>;
        })}</div> : <div className="leave-empty">There are no leave requests assigned to you right now.</div>)}
        {activeApprovalTab === "cancellations" && (cancellationQueue.length ? <div className="approval-list">{cancellationQueue.map(request => <article className="approval-inline-row" key={request.id}><div className="approval-summary-copy"><span className="approval-kind">Leave cancellation</span><strong>{request.employee}</strong><span>{formatRange(request.startDate, request.endDate)} · {formatDays(request.days)} · {request.designation}</span>{request.reason && <small title={request.reason}>{request.reason}</small>}</div><span className="leave-status status-pending">Admin decision</span><div className="approval-inline-controls"><button className="button button-secondary" type="button" onClick={() => openLeaveRejection(request.id)}>Reject</button><button className="button button-primary" type="button" onClick={() => approveLeave(request.id)}>Approve</button></div></article>)}</div> : <div className="leave-empty">There are no cancellation requests awaiting review.</div>)}
        {activeApprovalTab === "comp-off" && (compQueue.length ? <div className="approval-list">{compQueue.map(request => {
          return <details className="approval-row" key={request.id}>
            <summary className="approval-row-heading"><span className="approval-summary-copy"><span className="approval-kind">{request.kind === "prebooking" ? "Comp-off pre-approval" : "Comp-off work validation"}</span><strong>{request.employee}</strong><span>{request.kind === "prebooking" ? `Planned ${formatDate(request.plannedDate)} · ${request.plannedHours} hours` : `Worked ${formatDate(request.actualDate || request.plannedDate)} · ${request.actualHours} hours`}</span></span></summary>
            <div className="approval-row-content">{request.kind === "report" && request.plannedNotes && <p className="approval-reason"><strong>Planned work:</strong> {request.plannedNotes}</p>}<p className="approval-reason">{request.kind === "report" ? `Actual work report: ${request.notes}` : request.notes}</p>{request.kind === "report" && validatingId === request.id ? <Modal labelledBy={`comp-off-review-title-${request.id}`} className="app-modal-attendance" onClose={() => setValidatingId("")}><section className="leave-panel"><h2 id={`comp-off-review-title-${request.id}`}>Review comp-off work report</h2><form className="approval-reject-form" onSubmit={event => validateWorkReport(event, request.id)}><label className="leave-field"><span>Comp-off credit to award</span><input type="number" min="0.1" max="10" step="0.1" value={creditDays} onChange={event => setCreditDays(event.target.value)} required /><small>Enter the approved credit manually.</small></label><label className="leave-field leave-field-wide"><span>Review note</span><textarea rows={3} value={validationNote} onChange={event => setValidationNote(event.target.value)} placeholder="Record what was checked or adjusted" /><small>This note is included in the approval history.</small></label>{validationError && <p className="leave-form-error" role="alert">{validationError}</p>}<div><button className="button button-secondary" type="button" onClick={() => { setValidatingId(""); setValidationError(""); setValidationNote(""); }}>Cancel</button><button className="button button-secondary" type="button" onClick={() => rejectComp(request.id)}>Reject</button><button className="button button-primary" type="submit">Approve &amp; credit</button></div></form></section></Modal> : <footer className="approval-actions"><div><button className="button button-secondary" type="button" onClick={() => rejectComp(request.id)}>Reject</button>{request.kind === "report" ? <button className="button button-primary" type="button" onClick={() => { setValidatingId(request.id); setCreditDays("1"); setValidationError(""); setValidationNote(""); }}>Review report</button> : <button className="button button-primary" type="button" onClick={() => approveCompRequest(request.id)}>Approve</button>}</div></footer>}</div>
          </details>;
        })}</div> : <div className="leave-empty">There are no comp-off requests assigned to you right now.</div>)}
        </>}
      </section>

    </>}

    {rejectingLeaveId && <Modal labelledBy="leave-rejection-title" className="app-modal-attendance" onClose={() => { setRejectingLeaveId(""); setLeaveRejectionError(""); }}><section className="leave-panel"><header className="leave-panel-heading"><div><h2 id="leave-rejection-title">Reject leave request</h2><p>{leaveRequests.find(item => item.id === rejectingLeaveId)?.employee} · {leaveRequests.find(item => item.id === rejectingLeaveId)?.leaveType}</p></div><button type="button" className="icon-button" aria-label="Close rejection form" onClick={() => setRejectingLeaveId("")}><Icon name="close" /></button></header><form className="leave-request-form" onSubmit={event => { event.preventDefault(); if (!leaveRejectionReason.trim()) { setLeaveRejectionError("Enter a reason for rejecting this request."); return; } rejectLeave(rejectingLeaveId, leaveRejectionReason); }}><label className="leave-field leave-field-wide"><span>Reason for rejection</span><textarea rows={3} value={leaveRejectionReason} onChange={event => { setLeaveRejectionReason(event.target.value); setLeaveRejectionError(""); }} placeholder="Explain why this leave request is being rejected" required /></label>{leaveRejectionError && <p className="leave-form-error" role="alert">{leaveRejectionError}</p>}<footer className="leave-form-actions"><button className="button button-secondary" type="button" onClick={() => setRejectingLeaveId("")}>Cancel</button><button className="button button-primary" type="submit">Confirm rejection</button></footer></form></section></Modal>}
    <footer className="page-footer"><span>Ryte People</span><span>{view === "approvals" ? "Leave decisions follow the configured Approver 1 and Approver 2 route." : "India employee policy · 2026 holiday calendar"}</span></footer>
  </section>;
}

function ApprovalHistory({ id, tab, date, onDateChange, requests, compRequests, currentUser, isAdmin }: { id: string; tab: ApprovalTab; date: string; onDateChange: (date: string) => void; requests: LeaveRequest[]; compRequests: CompRequest[]; currentUser: string; isAdmin: boolean }) {
  const selectedLeaveRequests = requests.filter(request => request.kind === (tab === "cancellations" ? "cancellation" : "leave") && (isAdmin || request.history.some(event => event.approver === currentUser)) && (!date || request.startDate === date));
  const selectedCompRequests = compRequests.filter(request => isAdmin && (!date || (request.kind === "report" ? request.actualDate || request.plannedDate : request.plannedDate) === date));
  const count = tab === "comp-off" ? selectedCompRequests.length : selectedLeaveRequests.length;
  const categoryLabel = tab === "leave" ? "Leave requests" : tab === "cancellations" ? "Leave cancellations" : "Comp-off requests";

  return <section className="approval-history-panel" id={id} aria-label={`${categoryLabel} approval history`}><header><div><h3 id="approval-history-title">Approval history</h3><p>{count} {count === 1 ? "record" : "records"}{date ? ` for ${formatDate(date)}` : " · all dates"}</p></div><label className="leave-field approval-history-date"><span>{tab === "comp-off" ? "Work date" : "Leave date"}</span><input type="date" aria-label={`Filter ${categoryLabel.toLowerCase()} history by date`} value={date} onChange={event => onDateChange(event.target.value)} /></label></header>
    <div className="approval-history-list">{tab === "comp-off" ? selectedCompRequests.length ? selectedCompRequests.map(request => <article className="approval-history-row" key={request.id}><div><strong>{request.employee} · {request.kind === "prebooking" ? "Comp-off pre-approval" : "Comp-off work validation"}</strong><span>{formatDate(request.kind === "report" ? request.actualDate || request.plannedDate : request.plannedDate)} · {request.kind === "prebooking" ? `${request.plannedHours} hours planned` : `${request.actualHours} hours reported`}</span></div><span className={`leave-status status-${statusClass(request.status)}`}>{request.status}</span><div className="approval-history-events">{request.history.length ? request.history.map((event, index) => <small key={`${request.id}-${index}`}>{event.approver} · {event.decision} · {event.at}{event.note ? ` · ${event.note}` : ""}</small>) : <small>No decisions recorded yet.</small>}</div></article>) : <div className="leave-empty">No comp-off history matches this date.</div> : selectedLeaveRequests.length ? selectedLeaveRequests.map(request => { const approvalStatus = request.status !== "Awaiting approval" ? request.status : request.kind === "cancellation" ? "Admin decision" : `Approver ${request.stage + 1} · ${request.approvers[request.stage]}`; return <article className="approval-history-row" key={request.id}><div><strong>{request.employee} · {request.leaveType}</strong><span>{formatRange(request.startDate, request.endDate)} · {formatDays(request.days)}</span></div><span className={`leave-status status-${statusClass(request.status)}`}>{approvalStatus}</span><div className="approval-history-events">{request.history.length ? request.history.map((event, index) => <small key={`${request.id}-${index}`}>{event.approver} · {event.decision} · {event.at}{event.note ? ` · ${event.note}` : ""}</small>) : <small>No decisions recorded yet.</small>}</div></article>; }) : <div className="leave-empty">No leave history matches this date.</div>}</div>
  </section>;
}

