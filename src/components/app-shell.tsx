
import { fetchUserAttributes, signOut } from "aws-amplify/auth";
import { useEffect, useState } from "react";
import { Icon } from "./icon";
import { Dashboard, roleLabels, type PreviewRole } from "@/features/dashboard/dashboard";
import { MyProfile } from "@/features/profile/my-profile";
import { initialProfileDetails, type PersonalDetails, type ProfileChangeRequest, type ProfileUpdateNotice } from "@/features/profile/profile-data";
import { PeopleDirectory } from "@/features/people/people-directory";
import { AttendancePage } from "@/features/attendance/attendance-page";
import { attendanceDate, initialAttendanceSession, type AttendanceSession } from "@/features/attendance/attendance-types";
import { approverChain, initialApprovalRule, type ApprovalRule } from "@/features/leave/approval-types";
import { employeePickerNames, ukEmployeePickerNames } from "@/features/people/people-directory";
import { defaultProfileEditableFields, type EmployeeAccessSettings, type ProfileEditableField } from "@/features/people/profile-fields";
import type { EmployeeDocumentRecord } from "@/features/people/employee-documents";
import { initialCountryWorkSchedules, initialEmploymentPolicies, initialLegalEntities, type CountryWorkSchedule, type EmployeeWorkSchedule, type EmploymentPolicy, type LegalEntity } from "@/features/people/employment-config";
import { initialLeaveRequests, initialLedger, LeavePage, type LedgerEntry, type LeaveRequest } from "@/features/leave/leave-page";
import { NotificationsPage } from "@/features/notifications/notifications-page";
import { ReportsPage } from "@/features/reports/reports-page";
import { SettingsPage } from "@/features/settings/settings-page";

const sections = [
  { label: "Overview", icon: "home" },
  { label: "People", icon: "people" },
  { label: "Attendance", icon: "clock" },
  { label: "Approvals", icon: "check" },
  { label: "Leave & holidays", icon: "calendar" },
  { label: "Reports", icon: "chart" },
  { label: "Settings", icon: "settings" },
];

const initialEmployeeSchedules: Record<string, EmployeeWorkSchedule> = {};
export function AppShell() {
  const [active, setActive] = useState("Overview");
  const [showAttendanceApprovals, setShowAttendanceApprovals] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [attendanceSession, setAttendanceSession] = useState<AttendanceSession>(initialAttendanceSession);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialLeaveRequests);
  const [leaveLedger, setLeaveLedger] = useState<LedgerEntry[]>(initialLedger);
  const [festiveLeaveCounts, setFestiveLeaveCounts] = useState({ india: 2, uk: 2 });
  const [approvalRule, setApprovalRule] = useState<ApprovalRule>(initialApprovalRule);
  const [rightToWorkReminderDays, setRightToWorkReminderDays] = useState<string[]>(["90", "60", "30", "14", "7"]);
  const [employeeNames, setEmployeeNames] = useState<string[]>(employeePickerNames);
  const [ukEmployeeNames, setUkEmployeeNames] = useState<string[]>(ukEmployeePickerNames);
  const eligibleRightToWork = ukEmployeeNames;
  const [announcementPublishing, setAnnouncementPublishing] = useState(true);
  const [profilePermissions, setProfilePermissions] = useState<Record<string, ProfileEditableField[]>>({});
  const [employeeAccessByName, setEmployeeAccessByName] = useState<Record<string, EmployeeAccessSettings>>({});
  const [employeeSchedulesByName, setEmployeeSchedulesByName] = useState<Record<string, EmployeeWorkSchedule>>(initialEmployeeSchedules);
  const [employeeDocumentsByName, setEmployeeDocumentsByName] = useState<Record<string, EmployeeDocumentRecord>>({});
  const [profileDetailsByName, setProfileDetailsByName] = useState<Record<string, PersonalDetails>>({ "Current user": initialProfileDetails });
  const [profileChangeRequests, setProfileChangeRequests] = useState<ProfileChangeRequest[]>([]);
  const [profileUpdateNotices, setProfileUpdateNotices] = useState<ProfileUpdateNotice[]>([]);
  const [legalEntities, setLegalEntities] = useState<LegalEntity[]>(initialLegalEntities);
  const [employmentPolicies, setEmploymentPolicies] = useState<EmploymentPolicy[]>(initialEmploymentPolicies);
  const [workSchedules, setWorkSchedules] = useState<Record<"India" | "UK", CountryWorkSchedule>>(initialCountryWorkSchedules);
  const [role, setRole] = useState<PreviewRole>("employee");
  const [accountName, setAccountName] = useState("My account");
  useEffect(() => { fetchUserAttributes().then(attributes => { setAccountName(attributes.name || attributes.email || "My account"); setRole(attributes.email?.toLowerCase() === "aagal7445@gmail.com" && attributes.email_verified === "true" ? "admin" : "employee"); }).catch(() => {}); }, []);
  const isAdmin = role === "admin" || role === "super-admin";
  const alexSchedule = employeeSchedulesByName["Current user"] ?? { workingDays: [], startTime: "", endTime: "", contractedHours: "", timeZone: "Asia/Kolkata" };
  const priorDay = attendanceDate(-1, alexSchedule.timeZone || "Asia/Kolkata");
  const priorDayScheduled = alexSchedule.workingDays.includes(priorDay.weekday);
  const priorDayResolved = attendanceSession.priorDayResolvedDate === priorDay.value;
  const attendanceSessionForUi = { ...attendanceSession, priorDayResolved: !priorDayScheduled || priorDayResolved };

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") { setDrawer(false); setMenu(false); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function navigate(label: string) {
    setActive(label);
    if (label !== "Approvals") setShowAttendanceApprovals(false);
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
    setEmployeeNames(current => [...new Set([...current.filter(item => item !== oldName), name])]);
    setUkEmployeeNames(current => country === "UK" ? [...new Set([...current.filter(item => item !== oldName), name])] : current.filter(item => item !== oldName && item !== name));
    if (oldName !== name) {
      setProfilePermissions(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setEmployeeAccessByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setEmployeeDocumentsByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setEmployeeSchedulesByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setProfileDetailsByName(current => { const next = { ...current }; if (next[oldName] && !next[name]) next[name] = next[oldName]; delete next[oldName]; return next; });
      setProfileChangeRequests(current => current.map(request => request.employeeName === oldName ? { ...request, employeeName: name } : request));
      setProfileUpdateNotices(current => current.map(notice => notice.employeeName === oldName ? { ...notice, employeeName: name } : notice));
    }
  }

  function toggleAttendance() {
    setAttendanceSession(current => {
      const now = Date.now();
      if (current.startedAt !== null) return { ...current, startedAt: null, lastCheckOutAt: now, elapsedMs: current.elapsedMs + Math.max(0, now - current.startedAt), checkedOut: true };
      if (priorDayScheduled && current.priorDayResolvedDate !== priorDay.value) return current;
      return { ...current, startedAt: now, lastCheckInAt: now, checkedOut: false, priorDayResolved: true, priorDayResolvedDate: priorDay.value };
    });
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
        {sections.filter(item => (item.label !== "Settings" || isAdmin) && (item.label !== "Approvals" || isAdmin || role === "manager" || role === "leadership")).map((item) => <button key={item.label} className={`nav-item ${active === item.label ? "active" : ""}`} aria-current={active === item.label ? "page" : undefined} onClick={() => navigate(item.label)}><Icon name={item.icon} /><span>{item.label}</span>{active === item.label && <span className="active-dot" />}</button>)}
      </nav>
      <div className="sidebar-bottom"><span className="sidebar-bottom-icon" aria-hidden="true">✳</span><div><strong>Made for your workday</strong><p>Everything people, in one place.</p></div></div>
    </aside>
    <div className="workspace-main">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
        <div className="breadcrumb"><span>Workspace</span><Icon name="chevron" /><strong>{active}</strong></div>
        <div className="top-actions"><button className="icon-button notification-button" aria-label="View notifications" onClick={() => navigate("Notifications")}><Icon name="bell" /></button><div className="top-divider" /><div className="account-wrap"><button className="account-button" aria-expanded={menu} aria-controls="account-menu" onClick={() => setMenu(!menu)}><span className="avatar">•</span><span className="account-copy"><strong>{accountName}</strong><small>{roleLabels[role]}</small></span><Icon name="down" /></button>{menu && <div id="account-menu" className="account-menu"><button onClick={() => { setMenu(false); navigate("My Profile"); }}>My profile</button><button type="button" onClick={async () => { try { await signOut(); window.location.assign("/login"); } catch { window.alert("Unable to sign out. Please try again."); } }}>Sign out</button></div>}</div></div>
      </header>
      <main id="main-content" className="page-content" tabIndex={-1}>
        <div hidden={active !== "Overview"}><Dashboard role={role} onNavigate={navigate} attendanceSession={attendanceSessionForUi} schedule={alexSchedule} onToggleAttendance={toggleAttendance} /></div>
        <div hidden={active !== "My Profile"}><MyProfile details={profileDetailsByName["Current user"] ?? initialProfileDetails} onDetailsChange={details => setProfileDetailsByName(current => ({ ...current, "Current user": details }))} onNotifyHr={notice => setProfileUpdateNotices(current => [notice, ...current])} rightToWorkEligible={eligibleRightToWork.includes("Current user")} employeeDocuments={employeeDocumentsByName["Current user"]?.employeeDocuments ?? []} rightToWorkDocuments={employeeDocumentsByName["Current user"]?.rightToWorkDocuments ?? []} documentRequests={employeeDocumentsByName["Current user"]?.documentRequests ?? []} onEmployeeDocumentsChange={documents => setEmployeeDocumentsByName(current => ({ ...current, "Current user": { employeeDocuments: documents, rightToWorkDocuments: current["Current user"]?.rightToWorkDocuments ?? [], documentRequests: current["Current user"]?.documentRequests ?? [] } }))} onRightToWorkDocumentsChange={documents => setEmployeeDocumentsByName(current => ({ ...current, "Current user": { employeeDocuments: current["Current user"]?.employeeDocuments ?? [], rightToWorkDocuments: documents, documentRequests: current["Current user"]?.documentRequests ?? [] } }))} onDocumentRequestsChange={requests => setEmployeeDocumentsByName(current => ({ ...current, "Current user": { employeeDocuments: current["Current user"]?.employeeDocuments ?? [], rightToWorkDocuments: current["Current user"]?.rightToWorkDocuments ?? [], documentRequests: requests } }))} /></div>
        <div hidden={active !== "People"}><PeopleDirectory role={role} eligibleRightToWork={eligibleRightToWork} rightToWorkReminderDays={rightToWorkReminderDays} legalEntities={legalEntities} policies={employmentPolicies} workSchedules={workSchedules} profilePermissions={profilePermissions} employeeAccessByName={employeeAccessByName} employeeDocumentsByName={employeeDocumentsByName} profileDetailsByName={profileDetailsByName} profileChangeRequests={profileChangeRequests} profileUpdateNotices={profileUpdateNotices} onAcknowledgeProfileUpdate={id => setProfileUpdateNotices(current => current.map(notice => notice.id === id ? { ...notice, acknowledged: true } : notice))} onReviewProfileChangeRequest={reviewProfileChangeRequest} onProfilePermissionsChange={(name, fields) => setProfilePermissions(current => ({ ...current, [name]: fields }))} onEmployeeAccessChange={(name, access) => setEmployeeAccessByName(current => ({ ...current, [name]: access }))} onProfileDetailsChange={(name, details) => setProfileDetailsByName(current => ({ ...current, [name]: details }))} onEmployeeScheduleChange={(name, schedule) => setEmployeeSchedulesByName(current => ({ ...current, [name]: schedule }))} onEmployeeCountryChange={updateEmployeeCountry} onEmployeeDocumentsByNameChange={(name, documents) => setEmployeeDocumentsByName(current => ({ ...current, [name]: documents }))} /></div>
        <div hidden={active !== "Attendance" && !(active === "Approvals" && showAttendanceApprovals)}><AttendancePage role={role} session={attendanceSessionForUi} schedules={employeeSchedulesByName} onTogglePunch={toggleAttendance} onResolvePriorDay={() => setAttendanceSession(current => ({ ...current, priorDayResolved: true, priorDayResolvedDate: priorDay.value }))} onCreateLeaveRequest={createAttendanceLeaveRequest} onNavigate={navigate} approvalOnly={active === "Approvals" && showAttendanceApprovals} onBackToApprovals={() => setShowAttendanceApprovals(false)} /></div>
        <div hidden={active !== "Leave & holidays" && active !== "Approvals" || active === "Approvals" && showAttendanceApprovals}><LeavePage view={active === "Approvals" ? "approvals" : "leave"} role={role} approvalRule={approvalRule} schedules={employeeSchedulesByName} leaveRequests={leaveRequests} setLeaveRequests={setLeaveRequests} ledger={leaveLedger} setLedger={setLeaveLedger} festiveLeaveCounts={festiveLeaveCounts} attendanceApprovalsOpen={showAttendanceApprovals} onAttendanceApprovalsChange={setShowAttendanceApprovals} /></div>
        <div hidden={active !== "Notifications"}><NotificationsPage role={role} onNavigate={navigate} announcementPublishing={announcementPublishing} leaveRequests={leaveRequests} /></div>
        <div hidden={active !== "Reports"}><ReportsPage role={role} onNavigate={navigate} /></div>
        <div hidden={active !== "Settings"}><SettingsPage role={role} approvalRule={approvalRule} onApprovalRuleChange={setApprovalRule} employeeNames={employeeNames} rightToWorkReminderDays={rightToWorkReminderDays} onRightToWorkReminderDaysChange={setRightToWorkReminderDays} announcementPublishing={announcementPublishing} onAnnouncementPublishingChange={setAnnouncementPublishing} workSchedules={workSchedules} onWorkSchedulesChange={setWorkSchedules} festiveLeaveCounts={festiveLeaveCounts} onFestiveLeaveCountsChange={setFestiveLeaveCounts} /></div>
        {active !== "Overview" && active !== "My Profile" && active !== "People" && active !== "Attendance" && active !== "Approvals" && active !== "Leave & holidays" && active !== "Notifications" && active !== "Reports" && active !== "Settings" && <section className="placeholder-page"><div className="page-heading"><div><h1>{active}</h1></div></div><div className="empty-panel"><span className="empty-icon"><Icon name={sections.find((item) => item.label === active)?.icon || "home"} /></span><h2>Nothing to display</h2><button className="button button-secondary" onClick={() => navigate("Overview")}>Back to overview</button></div></section>}
      </main>
    </div>
  </div>;
}


