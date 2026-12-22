import { MissedAttendancePage } from "@/features/attendance/missed-attendance-page";
import { emailRequestDestination, notificationDestination } from "@/features/notifications/notification-navigation";
import { showToast } from "@/components/toast";

import { signOut } from "aws-amplify/auth";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icon";
import { ProfileAvatar } from "./profile-avatar";
import { clearUserApiCache } from "@/lib/user-api";
import { Dashboard, roleLabels, type PreviewRole } from "@/features/dashboard/dashboard";
import { MyProfile } from "@/features/profile/my-profile";
import { initialProfileDetails, type PersonalDetails, type ProfileChangeRequest, type ProfileUpdateNotice } from "@/features/profile/profile-data";
import { PeopleDirectory } from "@/features/people/people-directory";
import { AttendancePage } from "@/features/attendance/attendance-page";
import { AttendanceConnected } from "@/features/attendance/attendance-connected";
import { getToday, isDuringHalfDayLeave, punch, workedMilliseconds, type AttendanceToday, type Correction } from "@/features/attendance/attendance-api";
import { initialAttendanceSession, type AttendanceSession } from "@/features/attendance/attendance-types";
import { approverChain, initialApprovalRule, type ApprovalRule } from "@/features/leave/approval-types";
import { ukEmployeePickerNames } from "@/features/people/people-directory";
import { defaultProfileEditableFields, type EmployeeAccessSettings, type ProfileEditableField } from "@/features/people/profile-fields";
import type { EmployeeDocumentRecord } from "@/features/people/employee-documents";
import { initialCountryWorkSchedules, initialEmploymentPolicies, initialLegalEntities, type CountryWorkSchedule, type EmployeeWorkSchedule, type EmploymentPolicy, type LegalEntity } from "@/features/people/employment-config";
import { initialLeaveRequests, initialLedger, LeavePage, type LedgerEntry, type LeaveRequest } from "@/features/leave/leave-page";
import { LiveInbox, useInbox, type NotificationTarget } from "@/features/notifications/live-inbox";
import { ReportsPage } from "@/features/reports/reports-page";
import { SettingsPage } from "@/features/settings/settings-page";
import { runWorkspaceBack } from "@/components/workspace-back";
import { getSettingsPolicy, initialLeavePolicies, type SettingsLeavePolicies } from "@/features/settings/settings-api";

const sections = [
  { label: "Overview", icon: "home" },
  { label: "People", icon: "people" },
  { label: "Attendance", icon: "clock" },
  { label: "Approvals", icon: "check" },
  { label: "Leave & holidays", icon: "calendar" },
  { label: "Reports", icon: "chart" },
  { label: "Settings", icon: "settings" },
];

export function AppShell({ role, accountName, designation = "Employee", accountUserId }: { role: PreviewRole; accountName: string; designation?: string; accountUserId: string }) {
  const [notificationTarget, setNotificationTarget] = useState<NotificationTarget | null>(null);
  const [active, setActive] = useState("Overview");
  const inbox = useInbox(active === "Notifications", Boolean(notificationTarget));
  const [moduleVersions, setModuleVersions] = useState<Record<string, number>>({});
  const previousSections = useRef<string[]>([]);
  const [visited, setVisited] = useState<Set<string>>(() => new Set(["Overview"]));
  useEffect(() => {
    const saved = sessionStorage.getItem(`ryte-section:${accountName}`);
    if (saved && (sections.some(section => section.label === saved) || saved === "My Profile" || saved === "Notifications" || saved === "Resolve attendance")) { setVisited(current => new Set(current).add(saved)); setActive(saved); }
  }, [accountName]);
  const [showAttendanceApprovals, setShowAttendanceApprovals] = useState(false);
  const [editingAttendanceApproval, setEditingAttendanceApproval] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const params = query.has("request_id") ? query : new URLSearchParams(sessionStorage.getItem("ryte-email-request") || "");
    sessionStorage.removeItem("ryte-email-request");
    const kind = params.get("request_type"), requestId = params.get("request_id"), userId = params.get("request_user_id");
    if ((kind !== "leave" && kind !== "comp-off") || !requestId || !userId || requestId.length > 128 || userId.length > 128) return;
    const destination = emailRequestDestination(userId, accountUserId);
    setNotificationTarget({ request_type: kind, request_id: requestId, request_user_id: userId, needs_action: destination === "Approvals", token: Date.now() });
    setVisited(current => new Set(current).add(destination)); setActive(destination);
    query.delete("request_type"); query.delete("request_id"); query.delete("request_user_id");
    window.history.replaceState(null, "", window.location.pathname + (query.size ? `?${query}` : "") + window.location.hash);
  }, [accountName, accountUserId]);
  useEffect(() => { if (active !== "Approvals") setEditingAttendanceApproval(false); }, [active]);
  const [attendancePendingCount, setAttendancePendingCount] = useState(0);
  const [historyIntent, setHistoryIntent] = useState(0);
  const [attendanceCorrectionIntent, setAttendanceCorrectionIntent] = useState<{ correction: Correction; token: number } | null>(null);
  const [holidaysIntent, setHolidaysIntent] = useState(0);
  const [configuredApprover, setConfiguredApprover] = useState(false);
  const [approvalAccessLoading, setApprovalAccessLoading] = useState(true);
  const [approvalAccessError, setApprovalAccessError] = useState("");
  const [approvalAccessAttempt, setApprovalAccessAttempt] = useState(0);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [attendanceSession, setAttendanceSession] = useState<AttendanceSession>(initialAttendanceSession);
  const [attendanceToday, setAttendanceToday] = useState<AttendanceToday | null>(null);
  const [attendanceError, setAttendanceError] = useState("");
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [resolutionIntent, setResolutionIntent] = useState<{ kind: "leave" | "correction"; date: string; token: number } | null>(null);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialLeaveRequests);
  const [leaveLedger, setLeaveLedger] = useState<LedgerEntry[]>(initialLedger);
  const [festiveLeaveCounts, setFestiveLeaveCounts] = useState({ india: 2, uk: 2 });
  const [leavePolicies, setLeavePolicies] = useState<SettingsLeavePolicies>(initialLeavePolicies);
  const [approvalRule, setApprovalRule] = useState<ApprovalRule>(initialApprovalRule);
  const [rightToWorkReminderDays, setRightToWorkReminderDays] = useState<string[]>(["90", "60", "30", "14", "7"]);
  const [ukEmployeeNames, setUkEmployeeNames] = useState<string[]>(ukEmployeePickerNames);
  const eligibleRightToWork = ukEmployeeNames;
  const [announcementPublishing, setAnnouncementPublishing] = useState(true);
  const [profilePermissions, setProfilePermissions] = useState<Record<string, ProfileEditableField[]>>({});
  const [employeeAccessByName, setEmployeeAccessByName] = useState<Record<string, EmployeeAccessSettings>>({});
  const [employeeDocumentsByName, setEmployeeDocumentsByName] = useState<Record<string, EmployeeDocumentRecord>>({});
  const [profileDetailsByName, setProfileDetailsByName] = useState<Record<string, PersonalDetails>>({ "Current user": initialProfileDetails });
  const [profileChangeRequests, setProfileChangeRequests] = useState<ProfileChangeRequest[]>([]);
  const [profileUpdateNotices, setProfileUpdateNotices] = useState<ProfileUpdateNotice[]>([]);
  const [legalEntities, setLegalEntities] = useState<LegalEntity[]>(initialLegalEntities);
  const [employmentPolicies, setEmploymentPolicies] = useState<EmploymentPolicy[]>(initialEmploymentPolicies);
  const [workSchedules, setWorkSchedules] = useState<Record<"India" | "UK", CountryWorkSchedule>>(initialCountryWorkSchedules);
  const isAdmin = role === "admin" || role === "super-admin";
  const attendanceRole = isAdmin ? role : designation === "Manager" ? "manager" : designation === "Leadership Team" ? "leadership" : role;
  useEffect(() => {
    if (isAdmin) { setApprovalAccessLoading(false); return; }
    let current = true;
    setApprovalAccessLoading(true); setApprovalAccessError("");
    getSettingsPolicy().then(policy => { if (current) setConfiguredApprover(policy.isApprover === true); }).catch(() => { if (current) { setConfiguredApprover(false); setApprovalAccessError("Unable to check approval access."); } }).finally(() => { if (current) setApprovalAccessLoading(false); });
    return () => { current = false; };
  }, [accountName, isAdmin, approvalAccessAttempt]);
  const canReviewApprovals = isAdmin || configuredApprover;
  const emptySchedule: EmployeeWorkSchedule = { workingDays: [], startTime: "", endTime: "", contractedHours: "", timeZone: "Asia/Kolkata" };
  const alexSchedule = attendanceToday?.schedule ?? emptySchedule;
  const attendanceSessionForUi = { ...attendanceSession, priorDayResolved: !!attendanceToday && !attendanceToday.prior_exception && !attendanceBusy };

  const attendanceRead = useRef(0);
  const attendanceRefreshedAt = useRef(0);
  const punchInFlight = useRef(false);

  function applyAttendance(data: AttendanceToday) {
    setAttendanceToday(data);
    setAttendanceError("");
    const sessions = data.record?.sessions ?? [];
    const first = sessions[0];
    const last = sessions.at(-1);
    const latestCheckout = sessions.findLast(session => session.check_out)?.check_out;
    setAttendanceSession({ startedAt: last && !last.check_out ? Date.parse(last.check_in) : null, lastCheckInAt: first ? Date.parse(first.check_in) : null, lastCheckOutAt: latestCheckout ? Date.parse(latestCheckout) : null, elapsedMs: workedMilliseconds(sessions), checkedOut: !!last?.check_out, priorDayResolved: !data.prior_exception, priorDayResolvedDate: null });
  }

  async function refreshAttendance() {
    const read = ++attendanceRead.current;
    const data = await getToday();
    if (read === attendanceRead.current) { applyAttendance(data); attendanceRefreshedAt.current = Date.now(); }
    return data;
  }
  function handleAttendanceLoadError(error: unknown) {
    const message = error instanceof Error ? error.message : "Unable to load attendance.";
    if (isAdmin && message === "A valid same-day work schedule is required.") {
      setAttendanceToday(null);
      setAttendanceError("");
      return;
    }
    setAttendanceError(message);
  }
  const refreshAttendanceRef = useRef(refreshAttendance);
  useEffect(() => { refreshAttendanceRef.current = refreshAttendance; });
  useEffect(() => {
    if (notificationTarget || (active !== "Overview" && active !== "Attendance")) return;
    if (!attendanceRefreshedAt.current || Date.now() - attendanceRefreshedAt.current >= 30000) {
      refreshAttendanceRef.current().catch(handleAttendanceLoadError);
    }
    if (active !== "Overview" && active !== "Attendance") return;
    let refreshing = false;
    async function refreshVisibleAttendance() {
      if (document.hidden || punchInFlight.current || refreshing) return;
      refreshing = true;
      try { await refreshAttendanceRef.current(); }
      catch { /* Background refresh failures can recover on the next refresh. */ }
      finally { refreshing = false; }
    }
    const timer = window.setInterval(refreshVisibleAttendance, 30000);
    document.addEventListener("visibilitychange", refreshVisibleAttendance);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisibleAttendance);
    };
  }, [accountName, role, active, notificationTarget?.token]);
  useEffect(() => {
    if (notificationTarget) return;
    const cutoff = attendanceToday?.record?.leave_checkout_at;
    if (!cutoff || attendanceToday?.record?.sessions.at(-1)?.check_out) return;
    const timer = window.setTimeout(() => { refreshAttendanceRef.current().catch(handleAttendanceLoadError); }, Math.max(0, Date.parse(cutoff) - Date.now() + 250));
    return () => window.clearTimeout(timer);
  }, [notificationTarget?.token, attendanceToday?.record?.leave_checkout_at, attendanceToday?.record?.sessions.at(-1)?.check_out]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { setDrawer(false); setMenu(false); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function acknowledgeNotification() {
    if (notificationTarget?.notification_id && !notificationTarget.notification_read) void inbox.read(notificationTarget.notification_id).catch(() => {});
  }

  function navigate(label: string, keepNotification = false) {
    if (!keepNotification) setNotificationTarget(null);
    if (label !== active) previousSections.current.push(active);
    setVisited(current => new Set(current).add(label));
    setActive(label);
    sessionStorage.setItem(`ryte-section:${accountName}`, label);
    if (label !== "Approvals") setShowAttendanceApprovals(false);
    setDrawer(false);
    setMenu(false);
  }

  function navigateToModuleHome(label: string) {
    setNotificationTarget(null);
    setModuleVersions(current => ({ ...current, [label]: (current[label] ?? 0) + 1 }));
    if (label === "Attendance") { setHistoryIntent(0); setAttendanceCorrectionIntent(null); setResolutionIntent(null); }
    if (label === "Leave & holidays" || label === "Approvals") {
      setHolidaysIntent(0);
      setResolutionIntent(null);
      setShowAttendanceApprovals(false);
      setEditingAttendanceApproval(false);
    }
    navigate(label);
  }


  function goBack() {
    if (runWorkspaceBack(active)) return;
    const previous = previousSections.current.pop() ?? "Overview";
    setVisited(current => new Set(current).add(previous));
    setActive(previous);
    sessionStorage.setItem(`ryte-section:${accountName}`, previous);
    if (previous !== "Approvals") setShowAttendanceApprovals(false);
    setDrawer(false);
    setMenu(false);
  }


  function reviewProfileChangeRequest(id: string, approve: boolean) {
    const reviewedAt = new Date().toISOString().slice(0, 10);
    const request = profileChangeRequests.find(item => item.id === id && item.status === "Pending");
    if (!request) return;
    if (approve) setProfileDetailsByName(current => ({ ...current, [request.employeeName]: { ...(current[request.employeeName] ?? initialProfileDetails), ...request.changes } }));
    setProfileChangeRequests(current => current.map(item => item.id === id ? { ...item, status: approve ? "Approved" : "Rejected", reviewedBy: "Current user", reviewedAt } : item));
  }

  function updateEmployeeCountry(name: string, country: "India" | "UK" | "", previousName?: string) {
    const oldName = previousName ?? name;
    setUkEmployeeNames(current => country === "UK" ? [...new Set([...current.filter(item => item !== oldName), name])] : current.filter(item => item !== oldName && item !== name));
    if (oldName !== name) {
      setProfilePermissions(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setEmployeeAccessByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setEmployeeDocumentsByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setProfileDetailsByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setProfileChangeRequests(current => current.map(request => request.employeeName === oldName ? { ...request, employeeName: name } : request));
      setProfileUpdateNotices(current => current.map(notice => notice.employeeName === oldName ? { ...notice, employeeName: name } : notice));
    }
  }

  function resolvePriorDay(kind: "leave" | "correction", selectedDate?: string) {
    const date = selectedDate ?? attendanceToday?.prior_exception?.work_date;
    if (!date) return;
    setResolutionIntent({ kind, date, token: Date.now() });
    navigate(kind === "leave" ? "Leave & holidays" : "Attendance");
  }

  async function toggleAttendance() {
    if (punchInFlight.current || attendanceToday?.record?.status === "On leave" || isDuringHalfDayLeave(attendanceToday?.record, Date.now())) return;
    punchInFlight.current = true;
    setAttendanceBusy(true);
    try {
      const action = attendanceSession.startedAt === null ? "check-in" : "check-out";
      const { record } = await punch(action, crypto.randomUUID());
      if (attendanceToday?.work_date === record.work_date && record.status) {
        attendanceRead.current++;
        applyAttendance({ ...attendanceToday, record });
      } else {
        await refreshAttendance();
      }
      showToast(action === "check-in" ? "Checked in successfully." : "Checked out successfully.");
    }
    catch (e) {
      const latest = await refreshAttendance().catch(() => null);
      if (latest?.record?.status !== "On leave" && !isDuringHalfDayLeave(latest?.record, Date.now())) {
        setAttendanceError(e instanceof Error ? e.message : "Unable to record attendance.");
      }
    }
    finally { punchInFlight.current = false; setAttendanceBusy(false); }
  }

  function createAttendanceLeaveRequest({ date, leaveType, reason }: { date: string; leaveType: string; reason: string }) {
    const id = `LV-${Date.now()}`;
    const ledgerEntryId = leaveType === "Paid leave" ? `LD-${id}` : undefined;
    const approvers = approverChain(approvalRule);
    setLeaveRequests(current => [{ id, kind: "leave", employee: "Current user", designation: "Employee", leaveType, startDate: date, endDate: date, days: 1, status: "Awaiting approval", reason, routeConfigured: true, approvers, stage: 0, assignedTo: approvers[0] ?? "", history: [], ledgerEntryId }, ...current]);
    if (ledgerEntryId) setLeaveLedger(current => [...current, { id: ledgerEntryId, employee: "Current user", balance: "annual", date, description: `Pending ${leaveType.toLowerCase()}`, amount: -1, status: "Pending" }]);
  }

  return <div className="workspace">
    <a className="skip-link" href="#main-content">Skip to content</a>
    {drawer && <button className="drawer-backdrop" aria-label="Close navigation" onClick={() => setDrawer(false)} />}
    <aside className={`sidebar ${drawer ? "is-open" : ""}`} aria-label="Main navigation">
      <div className="brand sidebar-brand"><span className="brand-symbol">r<span>.</span></span><span>Ryte <strong>People</strong></span><button className="icon-button close-drawer" aria-label="Close navigation" onClick={() => setDrawer(false)}><Icon name="close" /></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav className="nav-list" aria-label="Workspace">
        {sections.filter(item => (item.label !== "Settings" || isAdmin) && (item.label !== "Approvals" || canReviewApprovals)).map((item) => <button key={item.label} className={`nav-item ${active === item.label ? "active" : ""}`} aria-current={active === item.label ? "page" : undefined} onClick={() => navigateToModuleHome(item.label)}><Icon name={item.icon} /><span>{item.label}</span>{active === item.label && <span className="active-dot" />}</button>)}
      </nav>
      {approvalAccessError && <p className="form-error" role="alert">{approvalAccessError} <button type="button" className="text-button" onClick={() => setApprovalAccessAttempt(value => value + 1)}>Retry</button></p>}
      <div className="sidebar-bottom"><span className="sidebar-bottom-icon" aria-hidden="true">✳</span><div><strong>Made for your workday</strong></div></div>
    </aside>
    <div className="workspace-main">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
        <div className="breadcrumb"><button type="button" className="workspace-back" onClick={goBack} aria-label="Go back to previous section">← Back</button><Icon name="chevron" /><strong>{active}</strong></div>
        <div className="top-actions"><button className="icon-button notification-button" aria-label="View notifications" onClick={() => navigate("Notifications")}><Icon name="bell" />{inbox.page.unread_count > 0 && <span className="notifications-tab-count" aria-label={`${inbox.page.unread_count} unread notifications`}>{inbox.page.unread_count}</span>}</button><div className="top-divider" /><div className="account-wrap"><button className="account-button" aria-expanded={menu} aria-controls="account-menu" onClick={() => setMenu(!menu)}><ProfileAvatar className="avatar" userId={accountUserId} name={accountName} /><span className="account-copy"><strong>{accountName}</strong><small>{roleLabels[role]}</small></span><Icon name="down" /></button>{menu && <div id="account-menu" className="account-menu"><button onClick={() => { setMenu(false); navigate("My Profile"); }}>My profile</button><button type="button" onClick={async () => { try { await signOut(); clearUserApiCache(); window.location.assign(`${process.env.NEXT_PUBLIC_GITHUB_PAGES === "true" ? "/ryte-people-fe" : ""}/login/`); } catch { window.alert("Unable to sign out. Please try again."); } }}>Sign out</button></div>}</div></div>
      </header>
      <main id="main-content" className="page-content" tabIndex={-1}>
        <div hidden={active !== "Overview"}><Dashboard key={moduleVersions["Overview"] ?? 0} active={active === "Overview"} attendanceToday={attendanceToday} onAttendanceHistory={() => { setHistoryIntent(value => value + 1); navigate("Attendance"); }} onHolidays={() => { setHolidaysIntent(value => value + 1); navigate("Leave & holidays"); }} role={role} onNavigate={navigate} attendanceSession={attendanceSessionForUi} schedule={alexSchedule} onToggleAttendance={toggleAttendance} onOpenAttendanceResolution={() => navigate("Resolve attendance")} /></div>
        <div hidden={active !== "My Profile"}>{visited.has("My Profile") && <MyProfile details={profileDetailsByName["Current user"] ?? initialProfileDetails} onDetailsChange={details => setProfileDetailsByName(current => ({ ...current, "Current user": details }))} onNotifyHr={notice => setProfileUpdateNotices(current => [notice, ...current])} rightToWorkEligible={eligibleRightToWork.includes("Current user")} />}</div>
        {active === "Resolve attendance" && <MissedAttendancePage records={attendanceToday?.prior_exceptions ?? (attendanceToday?.prior_exception ? [attendanceToday.prior_exception] : [])} onResolve={resolvePriorDay} />}
        <div hidden={active !== "People"}>{visited.has("People") && <PeopleDirectory key={moduleVersions["People"] ?? 0} active={active === "People"} accountName={accountName} role={role} eligibleRightToWork={eligibleRightToWork} rightToWorkReminderDays={rightToWorkReminderDays} legalEntities={legalEntities} policies={employmentPolicies} profilePermissions={profilePermissions} employeeAccessByName={employeeAccessByName} employeeDocumentsByName={employeeDocumentsByName} profileDetailsByName={profileDetailsByName} profileChangeRequests={profileChangeRequests} profileUpdateNotices={profileUpdateNotices} onAcknowledgeProfileUpdate={id => setProfileUpdateNotices(current => current.map(notice => notice.id === id ? { ...notice, acknowledged: true } : notice))} onReviewProfileChangeRequest={reviewProfileChangeRequest} onProfilePermissionsChange={(name, fields) => setProfilePermissions(current => ({ ...current, [name]: fields }))} onEmployeeAccessChange={(name, access) => setEmployeeAccessByName(current => ({ ...current, [name]: access }))} onProfileDetailsChange={(name, details) => setProfileDetailsByName(current => ({ ...current, [name]: details }))} onEmployeeCountryChange={updateEmployeeCountry} onEmployeeDocumentsByNameChange={(name, documents) => setEmployeeDocumentsByName(current => ({ ...current, [name]: documents }))} />}</div>
        <div hidden={active !== "Attendance"}>{attendanceError && <p className="form-error" role="alert">{attendanceError} <button onClick={() => void refreshAttendance().catch(handleAttendanceLoadError)}>Retry</button></p>}{visited.has("Attendance") && <AttendanceConnected notificationTarget={notificationTarget?.request_type === "attendance" ? notificationTarget : null} onNotificationViewed={acknowledgeNotification} onNotificationHandled={() => setNotificationTarget(null)} key={moduleVersions["Attendance"] ?? 0} role={attendanceRole} today={attendanceToday} refresh={refreshAttendance} toggle={() => void toggleAttendance()} approvalOnly={false} historyIntent={historyIntent} correctionIntent={attendanceCorrectionIntent} onCorrectionIntentHandled={() => setAttendanceCorrectionIntent(null)} active={active === "Attendance"} resolutionToken={resolutionIntent?.kind === "correction" ? resolutionIntent.token : undefined} resolutionDate={resolutionIntent?.kind === "correction" ? resolutionIntent.date : undefined} onPendingCountChange={setAttendancePendingCount} onBack={() => setShowAttendanceApprovals(false)} />}</div>
        <div hidden={active !== "Leave & holidays" && (active !== "Approvals" || !canReviewApprovals)}>{(visited.has("Leave & holidays") || (visited.has("Approvals") && canReviewApprovals)) && <LeavePage currentUserId={accountUserId} notificationTarget={notificationTarget} onNotificationViewed={acknowledgeNotification} onNotificationHandled={() => setNotificationTarget(null)} key={(moduleVersions["Leave & holidays"] ?? 0) + (moduleVersions["Approvals"] ?? 0)} holidaysIntent={holidaysIntent} attendanceReviewing={editingAttendanceApproval} canReviewApprovals={canReviewApprovals} pageActive={active === "Leave & holidays" || (active === "Approvals" && canReviewApprovals)} view={active === "Approvals" ? "approvals" : "leave"} resolutionIntent={resolutionIntent?.kind === "leave" ? resolutionIntent : undefined} onLeaveSubmitted={() => void refreshAttendance().catch(handleAttendanceLoadError)} onResolutionHandled={() => setResolutionIntent(null)} role={attendanceRole} approvalRule={approvalRule} leaveRequests={leaveRequests} setLeaveRequests={setLeaveRequests} ledger={leaveLedger} setLedger={setLeaveLedger} festiveLeaveCounts={festiveLeaveCounts} leavePolicies={leavePolicies} attendancePendingCount={attendancePendingCount} attendanceContent={showAttendanceApprovals && active === "Approvals" ? <AttendanceConnected notificationTarget={notificationTarget?.request_type === "attendance" ? notificationTarget : null} onNotificationViewed={acknowledgeNotification} onNotificationHandled={() => setNotificationTarget(null)} role={attendanceRole} today={attendanceToday} refresh={refreshAttendance} toggle={() => void toggleAttendance()} approvalOnly approvalReviewer={canReviewApprovals} onReviewChange={setEditingAttendanceApproval} onOpenCorrectionInHistory={correction => { setAttendanceCorrectionIntent({ correction, token: Date.now() }); navigate("Attendance"); }} onPendingCountChange={setAttendancePendingCount} onBack={() => setShowAttendanceApprovals(false)} /> : null} attendanceApprovalsOpen={showAttendanceApprovals} onAttendanceApprovalsChange={open => { setShowAttendanceApprovals(open); if (!open) setEditingAttendanceApproval(false); }} />}</div>
        {active === "Approvals" && !canReviewApprovals && <section className="placeholder-page"><p role="status">{approvalAccessLoading ? "Checking approval access…" : approvalAccessError ? "Unable to check approval access. Retry from the sidebar." : "You are not currently assigned as an approver."}</p></section>}
        <div hidden={active !== "Notifications"}>{visited.has("Notifications") && <LiveInbox inbox={inbox} onOpenRequest={target => { setNotificationTarget(target); const destination = notificationDestination(target.request_type, target.needs_action, canReviewApprovals, isAdmin); setShowAttendanceApprovals(target.request_type === "attendance" && destination === "Approvals"); navigate(destination, true); }} />}</div>
        <div hidden={active !== "Reports"}>{visited.has("Reports") && <ReportsPage key={moduleVersions["Reports"] ?? 0} role={role} onNavigate={navigate} />}</div>
        <div hidden={active !== "Settings"}>{visited.has("Settings") && <SettingsPage key={moduleVersions["Settings"] ?? 0} role={role} personalOnly={!isAdmin} approvalRule={approvalRule} onApprovalRuleChange={setApprovalRule} rightToWorkReminderDays={rightToWorkReminderDays} onRightToWorkReminderDaysChange={setRightToWorkReminderDays} announcementPublishing={announcementPublishing} onAnnouncementPublishingChange={setAnnouncementPublishing} workSchedules={workSchedules} onWorkSchedulesChange={setWorkSchedules} festiveLeaveCounts={festiveLeaveCounts} onFestiveLeaveCountsChange={setFestiveLeaveCounts} onLeavePoliciesChange={setLeavePolicies} />}</div>
        {active !== "Overview" && active !== "Resolve attendance" && active !== "My Profile" && active !== "People" && active !== "Attendance" && active !== "Approvals" && active !== "Leave & holidays" && active !== "Notifications" && active !== "Reports" && active !== "Settings" && <section className="placeholder-page"><div className="page-heading"><div><h1>{active}</h1></div></div><div className="empty-panel"><span className="empty-icon"><Icon name={sections.find((item) => item.label === active)?.icon || "home"} /></span><h2>Nothing to display</h2><button className="button button-secondary" onClick={() => navigate("Overview")}>Back to overview</button></div></section>}
      </main>
    </div>
  </div>;
}


