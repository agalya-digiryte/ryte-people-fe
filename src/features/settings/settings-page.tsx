import { showToast } from "@/components/toast";
import { DateInput } from "@/components/date-input";
import { useWorkspaceBack } from "@/components/workspace-back";

import { cloneElement, createContext, isValidElement, useContext, useEffect, useMemo, useRef, useState, type Dispatch, type FormEvent, type ReactElement, type ReactNode, type SetStateAction } from "react";
import { Icon } from "@/components/icon";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import type { ApprovalRule } from "@/features/leave/approval-types";
import type { CountryWorkSchedule, EmploymentCountry } from "@/features/people/employment-config";
import { createSettingsHoliday, deleteSettingsHoliday, getPersonalPreferences, getSettingsAudit, getSettingsConfig, getSettingsHolidays, getSettingsUsers, savePersonalPreferences, saveSettingsConfig, type SettingsAuditItem, type SettingsHoliday, type SettingsLeavePolicies, type SettingsUser } from "@/features/settings/settings-api";

type SectionId = "country-policy" | "leave-policy" | "working-schedule" | "controls" | "holiday-policy" | "communications" | "history" | "personal";
type SettingsSubpage = "rtw" | "notice" | "probation" | "leave-india" | "leave-uk" | "leave-consultant" | "holidays-india" | "holidays-uk" | null;
type Reminder = { id: string; name: string; days: number; recurrence: string; enabled: boolean };
type HistoryItem = { id: string; field: string; before: string; after: string; actor: string; date: string; reason: string };
type HolidayRow = Omit<SettingsHoliday, "country"> & { country: "India" | "United Kingdom" };
type CountryLeaveRules = { annualLeave: number; carryForward: number; accrual: string; carryForwardExpiry: string };
type ConsultantLeaveRules = { daysPerMonth: number; eligibleFromServiceMonth: number; annualCap: number };
const SettingsEditContext = createContext({ scoped: false, editing: false, busy: false, begin: () => {}, cancel: () => {} });

const sectionGroups: { label: string; items: { id: SectionId; label: string }[] }[] = [
  { label: "Workspace", items: [{ id: "country-policy", label: "Compliance" }, { id: "leave-policy", label: "Leave policy" }, { id: "working-schedule", label: "Working schedule" }, { id: "controls", label: "Controls" }, { id: "holiday-policy", label: "Holiday policy" }] },
  { label: "People", items: [{ id: "communications", label: "Notifications & reminders" }] },
  { label: "Administration", items: [{ id: "history", label: "Audit" }] },
  { label: "My workspace", items: [{ id: "personal", label: "My preferences" }] },
];
const sectionIcons: Record<SectionId, string> = { "country-policy": "check", "leave-policy": "calendar", "working-schedule": "clock", controls: "settings", "holiday-policy": "calendar", communications: "bell", history: "chart", personal: "settings" };
const initialReminders: Reminder[] = [
  { id: "profile", name: "Profile completion", days: 7, recurrence: "Every 3 days", enabled: true },
  { id: "attendance", name: "Attendance request", days: 1, recurrence: "Daily", enabled: true },
  { id: "policy", name: "Policy acknowledgement", days: 3, recurrence: "Every 3 days", enabled: true },
  { id: "announcement", name: "Announcement follow-up", days: 2, recurrence: "Once", enabled: false },
  { id: "expiry", name: "Document expiry", days: 30, recurrence: "Weekly", enabled: true },
];
const initialConfig = {
  attendanceGeneration: false,
  attendanceGenerationEmployees: [] as string[],
  leavePolicies: {
    india: { annualLeave: 25, carryForward: 5, accrual: "Monthly", carryForwardExpiry: "31 March" } satisfies CountryLeaveRules,
    uk: { annualLeave: 25, carryForward: 5, accrual: "Monthly", carryForwardExpiry: "31 March" } satisfies CountryLeaveRules,
    consultant: { daysPerMonth: 1, eligibleFromServiceMonth: 2, annualCap: 11 } satisfies ConsultantLeaveRules,
  },
  compOffPrebook: true,
  compOffWorkReport: true,
  compOffValidation: true,
  notificationsEnabled: true,
};
const settingLabels: Record<string, string> = {
  "ukvi-reminders": "UKVI compliance reminders",
  "notice-reminders": "Notice reminders",
  "probation-reminders": "Probation reminders",
  "leave-india": "India leave policy",
  "leave-uk": "UK leave policy",
  "leave-consultant": "Consultant leave rules",
  "working-schedule": "Working schedules",
  controls: "Approval and comp-off controls",
  communications: "Notifications and reminders",
};
const rightToWorkReminderOptions = [
  { value: "90", label: "90 days before expiry" },
  { value: "60", label: "60 days before expiry" },
  { value: "30", label: "30 days before expiry" },
  { value: "14", label: "14 days before expiry" },
  { value: "7", label: "7 days before expiry" },
];

function toHolidayRow(holiday: SettingsHoliday): HolidayRow {
  return { ...holiday, country: holiday.country === "UK" ? "United Kingdom" : "India" };
}

export function SettingsPage({ role, personalOnly = false, approvalRule, onApprovalRuleChange, rightToWorkReminderDays, onRightToWorkReminderDaysChange, announcementPublishing, onAnnouncementPublishingChange, workSchedules, onWorkSchedulesChange, festiveLeaveCounts, onFestiveLeaveCountsChange, onLeavePoliciesChange }: { role: PreviewRole; personalOnly?: boolean; approvalRule: ApprovalRule; onApprovalRuleChange: (rule: ApprovalRule) => void; rightToWorkReminderDays: string[]; onRightToWorkReminderDaysChange: (days: string[]) => void; announcementPublishing: boolean; onAnnouncementPublishingChange: (enabled: boolean) => void; workSchedules: Record<EmploymentCountry, CountryWorkSchedule>; onWorkSchedulesChange: Dispatch<SetStateAction<Record<EmploymentCountry, CountryWorkSchedule>>>; festiveLeaveCounts: { india: number; uk: number }; onFestiveLeaveCountsChange: Dispatch<SetStateAction<{ india: number; uk: number }>>; onLeavePoliciesChange: Dispatch<SetStateAction<SettingsLeavePolicies>> }) {
  const [section, setSection] = useState<SectionId>("country-policy");
  const [subpage, setSubpage] = useState<SettingsSubpage>(null);
  useWorkspaceBack(() => { if (saving || personalSaving || !discardEdit()) return; setSubpage(null); setSavedMessage(""); }, Boolean(subpage), "Settings", 20);
  const [scheduleCountry, setScheduleCountry] = useState<EmploymentCountry>("India");
  const [config, setConfig] = useState(initialConfig);
  const [periodRules, setPeriodRules] = useState({ notice: { reminderDays: 7 }, probation: { reminderDays: 30 } });
  const [announcementRecipients, setAnnouncementRecipients] = useState(["Employees", "Managers", "Leadership Team", "Admins"]);
  const setSavedMessage = showToast;
  const [reminders, setReminders] = useState(initialReminders);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [holidayDraft, setHolidayDraft] = useState({ country: "India", date: "", name: "", category: "Public holiday" });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historySearch, setHistorySearch] = useState("");
  const [personalTheme, setPersonalTheme] = useState("System");
  const [personalEmail, setPersonalEmail] = useState(true);
  const [personalInApp, setPersonalInApp] = useState(true);
  const [personalReminders, setPersonalReminders] = useState(true);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState("");
  const [settingsAttempt, setSettingsAttempt] = useState(0);
  const [missingSettings, setMissingSettings] = useState<string[]>(Object.values(settingLabels));
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const editSnapshot = useRef<null | { config: typeof initialConfig; periodRules: typeof periodRules; announcementRecipients: string[]; reminders: Reminder[]; approverUserIds: typeof approverUserIds; approvalRule: ApprovalRule; rightToWorkReminderDays: string[]; workSchedules: Record<EmploymentCountry, CountryWorkSchedule>; festiveLeaveCounts: { india: number; uk: number }; announcementPublishing: boolean; personalTheme: string; personalEmail: boolean; personalInApp: boolean; personalReminders: boolean }>(null);
  const [actionError, setActionError] = useState("");
  const [approverUsers, setApproverUsers] = useState<SettingsUser[]>([]);
  const [approverUserIds, setApproverUserIds] = useState({ first: "", second: "" });
  const settingVersions = useRef<Record<string, number>>({});
  const [auditCursor, setAuditCursor] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [auditAttempt, setAuditAttempt] = useState(0);
  const [holidayCursor, setHolidayCursor] = useState<string | null>(null);
  const [holidayLoading, setHolidayLoading] = useState(false);
  const [holidayError, setHolidayError] = useState("");
  const [holidayAttempt, setHolidayAttempt] = useState(0);
  const [personalLoading, setPersonalLoading] = useState(false);
  const [personalError, setPersonalError] = useState("");
  const [personalSaving, setPersonalSaving] = useState(false);
  const [personalAttempt, setPersonalAttempt] = useState(0);
  const preferencesLoadedAt = useRef(0);
  const preferencesAttempt = useRef(0);

  const isAdmin = role === "admin" || role === "super-admin";
  const personalPreferencesActive = personalOnly || (isAdmin && section === "personal");
  const activeEmployees = approverUsers.filter(user => user.employment_status === "Active");
  const eligibleApprovers = activeEmployees.filter(user => user.designation === "Manager" || user.designation === "Leadership Team");
  const visibleHistory = useMemo(() => history.filter(item => (item.field + " " + item.before + " " + item.after + " " + item.actor + " " + item.reason).toLowerCase().includes(historySearch.toLowerCase())), [history, historySearch]);
  const updateConfig = <K extends keyof typeof initialConfig>(key: K, value: (typeof initialConfig)[K]) => setConfig(current => ({ ...current, [key]: value }));
  function beginEdit() {
    editSnapshot.current = structuredClone({ config, periodRules, announcementRecipients, reminders, approverUserIds, approvalRule, rightToWorkReminderDays, workSchedules, festiveLeaveCounts, announcementPublishing, personalTheme, personalEmail, personalInApp, personalReminders });
    setSavedMessage(""); setActionError(""); setPersonalError(""); setEditing(true);
  }
  function cancelEdit() {
    const before = editSnapshot.current;
    if (before) {
      setConfig(before.config); setPeriodRules(before.periodRules); setAnnouncementRecipients(before.announcementRecipients); setReminders(before.reminders);
      setApproverUserIds(before.approverUserIds); onApprovalRuleChange(before.approvalRule); onRightToWorkReminderDaysChange(before.rightToWorkReminderDays);
      onWorkSchedulesChange(before.workSchedules); onFestiveLeaveCountsChange(before.festiveLeaveCounts); onAnnouncementPublishingChange(before.announcementPublishing);
      setPersonalTheme(before.personalTheme); setPersonalEmail(before.personalEmail); setPersonalInApp(before.personalInApp); setPersonalReminders(before.personalReminders);
    }
    editSnapshot.current = null; setEditing(false); setActionError(""); setPersonalError(""); setSavedMessage("");
  }
  function discardEdit() {
    if (!editing) return true;
    const current = { config, periodRules, announcementRecipients, reminders, approverUserIds, approvalRule, rightToWorkReminderDays, workSchedules, festiveLeaveCounts, announcementPublishing, personalTheme, personalEmail, personalInApp, personalReminders };
    if (JSON.stringify(current) !== JSON.stringify(editSnapshot.current) && !window.confirm("Discard your unsaved changes?")) return false;
    cancelEdit();
    return true;
  }
  const selectSection = (value: SectionId) => { if (saving || personalSaving) return; if ((value !== section || subpage) && !discardEdit()) return; setSection(value); setSubpage(null); setSavedMessage(""); setActionError(""); };
  const openHolidayCountry = (country: string) => { setHolidayDraft(current => ({ ...current, country })); setHolidayError(""); setSubpage(country === "India" ? "holidays-india" : "holidays-uk"); setSavedMessage(""); };
  const updateCountryLeaveRules = <K extends keyof CountryLeaveRules>(country: "india" | "uk", key: K, value: CountryLeaveRules[K]) => setConfig(current => ({ ...current, leavePolicies: { ...current.leavePolicies, [country]: { ...current.leavePolicies[country], [key]: value } } }));
  const updateConsultantLeaveRules = <K extends keyof ConsultantLeaveRules>(key: K, value: ConsultantLeaveRules[K]) => setConfig(current => ({ ...current, leavePolicies: { ...current.leavePolicies, consultant: { ...current.leavePolicies.consultant, [key]: value } } }));
  const updateWorkSchedule = <K extends keyof CountryWorkSchedule>(country: EmploymentCountry, key: K, value: CountryWorkSchedule[K]) => onWorkSchedulesChange(current => ({ ...current, [country]: { ...current[country], [key]: value } }));

  useEffect(() => {
    if (!isAdmin || personalOnly) {
      setSettingsLoading(false);
      return;
    }
    let current = true;
    setSettingsLoading(true);
    setSettingsError("");
    async function load() {
      try {
        const [result, firstUsersPage] = await Promise.all([getSettingsConfig(), getSettingsUsers()]);
        const users = [...firstUsersPage.users];
        let cursor = firstUsersPage.next_cursor;
        while (cursor) {
          const page = await getSettingsUsers(cursor);
          users.push(...page.users);
          cursor = page.next_cursor;
        }
        if (!current) return;

        const configs = result.configs;
        settingVersions.current = Object.fromEntries(Object.entries(configs).map(([key, saved]) => [key, saved.version]));
        setMissingSettings(Object.entries(settingLabels).filter(([key]) => !configs[key]?.value).map(([, label]) => label));
        setApproverUsers(users);

        const ukvi = configs["ukvi-reminders"]?.value as { reminderDays?: number[] } | null;
        if (ukvi?.reminderDays) onRightToWorkReminderDaysChange(ukvi.reminderDays.map(String));

        const notice = configs["notice-reminders"]?.value as { reminderDays?: number } | null;
        const probation = configs["probation-reminders"]?.value as { reminderDays?: number } | null;
        if (notice?.reminderDays || probation?.reminderDays) {
          setPeriodRules(value => ({
            notice: { reminderDays: notice?.reminderDays ?? value.notice.reminderDays },
            probation: { reminderDays: probation?.reminderDays ?? value.probation.reminderDays },
          }));
        }

        const leaveIndia = configs["leave-india"]?.value as (SettingsLeavePolicies["india"] & { festiveLeave?: number }) | null;
        const leaveUk = configs["leave-uk"]?.value as (SettingsLeavePolicies["uk"] & { festiveLeave?: number }) | null;
        const consultant = configs["leave-consultant"]?.value as typeof initialConfig.leavePolicies.consultant | null;
        setConfig(value => ({
          ...value,
          leavePolicies: {
            india: leaveIndia ? { ...value.leavePolicies.india, ...leaveIndia } : value.leavePolicies.india,
            uk: leaveUk ? { ...value.leavePolicies.uk, ...leaveUk } : value.leavePolicies.uk,
            consultant: consultant ? { ...value.leavePolicies.consultant, ...consultant } : value.leavePolicies.consultant,
          },
        }));
        onLeavePoliciesChange(value => ({
          india: leaveIndia ? { ...value.india, ...leaveIndia, festiveLeave: leaveIndia.festiveLeave ?? value.india.festiveLeave } : value.india,
          uk: leaveUk ? { ...value.uk, ...leaveUk, festiveLeave: leaveUk.festiveLeave ?? value.uk.festiveLeave } : value.uk,
          consultant: consultant ? { ...value.consultant, ...consultant } : value.consultant,
        }));
        if (leaveIndia && "festiveLeave" in leaveIndia) onFestiveLeaveCountsChange(value => ({ ...value, india: Number(leaveIndia.festiveLeave) }));
        if (leaveUk?.festiveLeave !== undefined) onFestiveLeaveCountsChange(value => ({ ...value, uk: Number(leaveUk.festiveLeave) }));

        const schedule = configs["working-schedule"]?.value as { schedules?: Record<EmploymentCountry, CountryWorkSchedule>; attendanceGeneration?: boolean; attendanceGenerationEmployees?: string[] } | null;
        if (schedule?.schedules) onWorkSchedulesChange(value => ({ ...value, ...schedule.schedules }));
        if (schedule) setConfig(value => ({ ...value, attendanceGeneration: schedule.attendanceGeneration ?? value.attendanceGeneration, attendanceGenerationEmployees: schedule.attendanceGenerationEmployees ?? value.attendanceGenerationEmployees }));

        const controls = configs.controls?.value as { approvers?: { first?: string; second?: string }; compOffPrebook?: boolean; compOffWorkReport?: boolean; compOffValidation?: boolean } | null;
        if (controls) {
          const firstId = controls.approvers?.first ?? "";
          const secondId = controls.approvers?.second ?? "";
          setApproverUserIds({ first: firstId, second: secondId });
          onApprovalRuleChange({
            first: users.find(user => user.user_id === firstId)?.legal_name ?? "",
            second: users.find(user => user.user_id === secondId)?.legal_name ?? "",
          });
          setConfig(value => ({ ...value, compOffPrebook: controls.compOffPrebook ?? value.compOffPrebook, compOffWorkReport: controls.compOffWorkReport ?? value.compOffWorkReport, compOffValidation: controls.compOffValidation ?? value.compOffValidation }));
        }

        const communications = configs.communications?.value as { notificationsEnabled?: boolean; announcementPublishing?: boolean; announcementRecipients?: string[]; reminders?: Reminder[] } | null;
        if (communications) {
          setConfig(value => ({ ...value, notificationsEnabled: communications.notificationsEnabled ?? value.notificationsEnabled }));
          if (communications.announcementPublishing !== undefined) onAnnouncementPublishingChange(communications.announcementPublishing);
          if (communications.announcementRecipients) setAnnouncementRecipients(communications.announcementRecipients);
          if (communications.reminders) setReminders(communications.reminders);
        }
      } catch (error) {
        if (current) setSettingsError(error instanceof Error ? error.message : "Unable to load Settings.");
      } finally {
        if (current) setSettingsLoading(false);
      }
    }
    void load();
    return () => { current = false; };
  }, [isAdmin, personalOnly, settingsAttempt, onApprovalRuleChange, onAnnouncementPublishingChange, onFestiveLeaveCountsChange, onLeavePoliciesChange, onRightToWorkReminderDaysChange, onWorkSchedulesChange]);

  useEffect(() => {
    if (!personalPreferencesActive) return;
    const retry = preferencesAttempt.current !== personalAttempt;
    preferencesAttempt.current = personalAttempt;
    if (!retry && preferencesLoadedAt.current && Date.now() - preferencesLoadedAt.current < 60_000) return;
    let current = true;
    setPersonalLoading(!preferencesLoadedAt.current);
    setPersonalError("");
    getPersonalPreferences().then(result => {
      if (!current) return;
      preferencesLoadedAt.current = Date.now();
      if (result.value) {
        setPersonalTheme(result.value.theme);
        setPersonalEmail(result.value.email);
        setPersonalInApp(result.value.inApp);
        setPersonalReminders(result.value.reminders);
      }
    }).catch(error => {
      if (current) setPersonalError(error instanceof Error ? error.message : "Unable to load preferences.");
    }).finally(() => {
      if (current) setPersonalLoading(false);
    });
    return () => { current = false; };
  }, [personalPreferencesActive, personalAttempt]);

  async function loadAuditPage(cursor?: string, append = false) {
    setAuditLoading(true);
    setAuditError("");
    try {
      const result = await getSettingsAudit(cursor);
      const page = result.items.map((item: SettingsAuditItem) => ({ ...item, date: new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", hour12: true }).format(new Date(item.date)) }));
      setHistory(current => append ? [...current, ...page] : page);
      setAuditCursor(result.nextCursor);
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : "Unable to load audit history.");
    } finally {
      setAuditLoading(false);
    }
  }

  useEffect(() => {
    if (section === "history" && isAdmin && !personalOnly) void loadAuditPage();
  }, [section, isAdmin, personalOnly, auditAttempt]);

  useEffect(() => {
    if (!isAdmin || !subpage?.startsWith("holidays-")) return;
    let current = true;
    const country = subpage === "holidays-india" ? "India" : "UK";
    setHolidayLoading(true);
    setHolidayError("");
    getSettingsHolidays(country).then(result => {
      if (!current) return;
      setHolidays(result.holidays.map(toHolidayRow));
      setHolidayCursor(result.nextCursor);
    }).catch(error => {
      if (current) setHolidayError(error instanceof Error ? error.message : "Unable to load holidays.");
    }).finally(() => {
      if (current) setHolidayLoading(false);
    });
    return () => { current = false; };
  }, [isAdmin, subpage, holidayAttempt]);

  async function save(sectionName: string, key: string, value: object) {
    setSavedMessage("");
    setActionError("");
    setSaving(true);
    try {
      const result = await saveSettingsConfig(key, value as Record<string, unknown>, settingVersions.current[key] ?? 0);
      settingVersions.current[key] = result.version;
      if (key === "leave-india" || key === "leave-uk") {
        const policy = value as SettingsLeavePolicies["india"];
        const country = key === "leave-india" ? "india" : "uk";
        onLeavePoliciesChange(current => ({ ...current, [country]: policy }));
        onFestiveLeaveCountsChange(current => ({ ...current, [country]: policy.festiveLeave }));
      } else if (key === "leave-consultant") {
        onLeavePoliciesChange(current => ({ ...current, consultant: value as SettingsLeavePolicies["consultant"] }));
      }
      setMissingSettings(current => current.filter(label => label !== settingLabels[key]));
      editSnapshot.current = null; setEditing(false);
      setSavedMessage(`${sectionName} saved.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : `Unable to save ${sectionName.toLowerCase()}.`);
      if (error instanceof Error && error.message.includes("changed in another session")) setSettingsAttempt(value => value + 1);
    } finally {
      setSaving(false);
    }
  }

  async function submitHoliday(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHolidayError("");
    setSavedMessage("");
    setSaving(true);
    try {
      const country = holidayDraft.country === "India" ? "India" : "UK";
      const result = await createSettingsHoliday({ country, date: holidayDraft.date, name: holidayDraft.name.trim(), category: holidayDraft.category });
      setHolidays(current => [...current, toHolidayRow(result.holiday)].sort((a, b) => a.date.localeCompare(b.date)));
      setHolidayDraft(current => ({ ...current, date: "", name: "" }));
      setSavedMessage("Holiday added.");
    } catch (error) {
      setHolidayError(error instanceof Error ? error.message : "Unable to add this holiday.");
    } finally {
      setSaving(false);
    }
  }

  async function removeHoliday(holiday: HolidayRow) {
    setHolidayError("");
    setSavedMessage("");
    setSaving(true);
    try {
      await deleteSettingsHoliday(holiday.id);
      setHolidays(current => current.filter(item => item.id !== holiday.id));
      setSavedMessage("Holiday removed.");
    } catch (error) {
      setHolidayError(error instanceof Error ? error.message : "Unable to remove this holiday.");
    } finally {
      setSaving(false);
    }
  }

  function saveControls() {
    if (!approverUserIds.first || !approverUserIds.second || approverUserIds.first === approverUserIds.second) {
      setSavedMessage("");
      setActionError("Choose two different active approvers before saving.");
      return;
    }
    void save("Controls", "controls", {
      approvers: approverUserIds,
      compOffPrebook: config.compOffPrebook,
      compOffWorkReport: config.compOffWorkReport,
      compOffValidation: true,
    });
  }

  async function savePreferences() {
    setPersonalError("");
    setSavedMessage("");
    setPersonalSaving(true);
    try {
      await savePersonalPreferences({ theme: personalTheme, email: personalEmail, inApp: personalInApp, reminders: personalReminders });
      editSnapshot.current = null; setEditing(false);
      setSavedMessage("Preferences saved.");
    } catch (error) {
      setPersonalError(error instanceof Error ? error.message : "Unable to save preferences.");
    } finally {
      setPersonalSaving(false);
    }
  }

  async function loadMoreHolidays() {
    if (!holidayCursor) return;
    setHolidayLoading(true);
    setHolidayError("");
    try {
      const country = subpage === "holidays-india" ? "India" : "UK";
      const result = await getSettingsHolidays(country, holidayCursor);
      setHolidays(current => [...current, ...result.holidays.map(toHolidayRow)]);
      setHolidayCursor(result.nextCursor);
    } catch (error) {
      setHolidayError(error instanceof Error ? error.message : "Unable to load more holidays.");
    } finally {
      setHolidayLoading(false);
    }
  }

  function renderAdminSection() {
    if (section === "country-policy" && !subpage) return <section className="settings-section" aria-labelledby="settings-section-title">
      <SectionHeading title="Compliance" description="Configure compliance policies and reminders." />
      <div className="settings-module-links"><ModuleLink title="UKVI Compliance" description="Set UK employee coverage and expiry reminders." onClick={() => setSubpage("rtw")} /><ModuleLink title="Notice period" description="Configure notice period reminders." onClick={() => setSubpage("notice")} /><ModuleLink title="Probation" description="Configure probation reminders." onClick={() => setSubpage("probation")} /></div>
    </section>;

    if (section === "country-policy" && (subpage === "notice" || subpage === "probation")) {
      const key = subpage;
      const title = key === "notice" ? "Notice period" : "Probation";
      return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title={title} description={`Choose when to remind administrators before an employee’s ${title.toLowerCase()} ends. The duration is set on each employee record.`} /><div className="settings-rule-block"><div className="settings-field-grid"><Field label="Reminder before completion"><select value={periodRules[key].reminderDays} onChange={event => setPeriodRules(current => ({ ...current, [key]: { reminderDays: Number(event.target.value) } }))}>{[7, 14, 21, 30].map(days => <option key={days} value={days}>{days} days before</option>)}</select></Field></div></div><FormActions onSave={() => void save(title, `${key}-reminders`, periodRules[key])} disabled={saving} />{actionError && <p className="settings-error" role="alert">{actionError}</p>}</section>;
    }

    if (section === "country-policy" && subpage === "rtw") return <section className="settings-section" aria-labelledby="settings-section-title">
      <SectionHeading title="UKVI Compliance" description="Set expiry reminder timing for UK employees." />
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Country</h3><p>UKVI compliance applies automatically to all employees whose country of employment is the United Kingdom.</p></div><Field label="Country of employment"><select value="UK" disabled><option value="UK">United Kingdom</option></select></Field></div>
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Expiry reminder schedule</h3><p>Choose how many days before expiry an internal reminder should be sent.</p></div><MultiSelectPicker label="Reminder days" summary={`${rightToWorkReminderDays.length} selected`} options={rightToWorkReminderOptions} selected={rightToWorkReminderDays} onChange={onRightToWorkReminderDaysChange} /></div>
      <FormActions onSave={() => { if (!rightToWorkReminderDays.length) { setActionError("Select at least one expiry reminder day."); return; } void save("UKVI Compliance", "ukvi-reminders", { reminderDays: rightToWorkReminderDays.map(Number) }); }} saveLabel="Save policy" disabled={saving} />{actionError && <p className="settings-error" role="alert">{actionError}</p>}
    </section>;

    if (section === "leave-policy" && !subpage) return <section className="settings-section" aria-labelledby="settings-section-title">
      <SectionHeading title="Leave policy" description="Configure employee and consultant leave rules." />
      <div className="settings-module-links"><ModuleLink title="India leave policy" description="Set India employee leave entitlements and carry-forward rules." onClick={() => setSubpage("leave-india")} /><ModuleLink title="UK leave policy" description="Set United Kingdom leave entitlements and carry-forward rules." onClick={() => setSubpage("leave-uk")} /><ModuleLink title="Consultant leave rules" description="Set consultant eligibility and monthly leave limits." onClick={() => setSubpage("leave-consultant")} /></div>
    </section>;

    if (section === "leave-policy" && subpage === "leave-consultant") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Consultant leave rules" description="Configure monthly leave eligibility and annual limits for consultants." /><div className="settings-rule-block"><div className="settings-rule-heading"><h3>Eligibility</h3><p>Full-time consultants receive one leave day per eligible month, starting from their second month, capped at 11 days per year. Part-time consultants are not eligible.</p></div><div className="settings-form-grid settings-form-grid-small"><Field label="Leave days per eligible month"><input type="number" min="0" step="0.5" value={config.leavePolicies.consultant.daysPerMonth} onChange={event => updateConsultantLeaveRules("daysPerMonth", Number(event.target.value))} /></Field><Field label="Eligible from service month"><input type="number" min="1" step="1" value={config.leavePolicies.consultant.eligibleFromServiceMonth} onChange={event => updateConsultantLeaveRules("eligibleFromServiceMonth", Number(event.target.value))} /></Field><Field label="Maximum leave days per year"><input type="number" min="0" step="0.5" value={config.leavePolicies.consultant.annualCap} onChange={event => updateConsultantLeaveRules("annualCap", Number(event.target.value))} /></Field></div><div className="settings-consultant-leave"><strong>Part-time consultants</strong><p>No leave entitlement applies to part-time consultants.</p></div><FormActions onSave={() => void save("Consultant leave policy", "leave-consultant", config.leavePolicies.consultant)} saveLabel="Save consultant rules" disabled={saving} />{actionError && <p className="settings-error" role="alert">{actionError}</p>}</div></section>;

    if (section === "leave-policy" && (subpage === "leave-india" || subpage === "leave-uk")) {
      const country = subpage === "leave-india" ? "india" : "uk";
      const countryName = country === "india" ? "India" : "United Kingdom";
      const policy = config.leavePolicies[country];
      return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title={`${countryName} leave policy`} description={`Configure leave entitlement, accrual and carry-forward rules for ${countryName}.`} /><div className="settings-rule-block"><div className="settings-form-grid settings-form-grid-small"><Field label="Paid leave entitlement (days)"><input type="number" min="0" value={policy.annualLeave} onChange={event => updateCountryLeaveRules(country, "annualLeave", Number(event.target.value))} /></Field><Field label="Festive leave entitlement (days)"><input type="number" min="0" step="0.5" value={festiveLeaveCounts[country]} onChange={event => onFestiveLeaveCountsChange(current => ({ ...current, [country]: Number(event.target.value) }))} /></Field><p className="settings-help">Carry-forward settings can be saved for future use. Unused paid leave does not carry into the next calendar year.</p><Field label="Carry-forward limit (days)"><input type="number" min="0" value={policy.carryForward} onChange={event => updateCountryLeaveRules(country, "carryForward", Number(event.target.value))} /></Field><Field label="Accrual frequency"><select value={policy.accrual} onChange={event => updateCountryLeaveRules(country, "accrual", event.target.value)}><option>Monthly</option><option>Annually</option><option>By completed month</option></select></Field><Field label="Carry-forward expires"><select value={policy.carryForwardExpiry} onChange={event => updateCountryLeaveRules(country, "carryForwardExpiry", event.target.value)}><option>31 March</option><option>31 December</option><option>12 months after credit</option></select></Field></div><FormActions onSave={() => void save(`${countryName} leave policy`, country === "india" ? "leave-india" : "leave-uk", { ...policy, festiveLeave: festiveLeaveCounts[country] })} saveLabel="Save leave policy" disabled={saving} /></div>{actionError && <p className="settings-error" role="alert">{actionError}</p>}</section>;
    }

    if (section === "working-schedule") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Working schedule" description="Configure country schedules and save attendance generation preferences." />
      <div className="settings-rule-block settings-schedule-country-panel"><div className="settings-rule-heading settings-picker-heading"><div><h3>{scheduleCountry === "UK" ? "United Kingdom" : scheduleCountry} attendance schedule</h3><p>Configure the workdays and hours automatically applied to employees in {scheduleCountry === "UK" ? "the United Kingdom" : scheduleCountry}.</p></div><label className="settings-select-picker"><span>Schedule country</span><select aria-label="Choose a country schedule" value={scheduleCountry} onChange={event => setScheduleCountry(event.target.value as EmploymentCountry)}><option value="India">India</option><option value="UK">United Kingdom</option></select></label></div><div className="settings-weekdays" role="group" aria-label={`${scheduleCountry} scheduled workdays`}>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(day => <label className="settings-day-choice" key={day}><input type="checkbox" disabled={!editing || saving} checked={workSchedules[scheduleCountry].workingDays.includes(day)} onChange={event => updateWorkSchedule(scheduleCountry, "workingDays", event.target.checked ? [...workSchedules[scheduleCountry].workingDays, day] : workSchedules[scheduleCountry].workingDays.filter(value => value !== day))} /><span>{day.slice(0, 3)}</span></label>)}</div><div className="settings-form-grid settings-form-grid-small"><Field label="Shift starts"><input lang="en-US" type="time" value={workSchedules[scheduleCountry].startTime} onChange={event => updateWorkSchedule(scheduleCountry, "startTime", event.target.value)} /></Field><Field label="Shift ends"><input lang="en-US" type="time" value={workSchedules[scheduleCountry].endTime} onChange={event => updateWorkSchedule(scheduleCountry, "endTime", event.target.value)} /></Field><Field label="Contracted hours per week"><input type="number" min="0" step="0.5" value={workSchedules[scheduleCountry].contractedHours} onChange={event => updateWorkSchedule(scheduleCountry, "contractedHours", event.target.value)} /></Field><Field label="Time zone"><input value={workSchedules[scheduleCountry].timeZone} onChange={event => updateWorkSchedule(scheduleCountry, "timeZone", event.target.value)} /></Field><Field label="Grace period (minutes)"><input type="number" min="0" max="120" value={workSchedules[scheduleCountry].gracePeriod} onChange={event => updateWorkSchedule(scheduleCountry, "gracePeriod", Number(event.target.value))} /></Field></div></div>
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Automatic attendance</h3></div><ToggleRow title="Generate attendance automatically" description="Save whether automatic attendance should be enabled." checked={config.attendanceGeneration} onChange={value => updateConfig("attendanceGeneration", value)} />{config.attendanceGeneration && <div className="settings-generation-picker"><div className="settings-generation-picker-heading"><strong>Employees</strong><span aria-live="polite">{config.attendanceGenerationEmployees.length} selected</span><div className="settings-generation-picker-actions"><button className="settings-link-button" type="button" disabled={!editing || saving} onClick={() => updateConfig("attendanceGenerationEmployees", activeEmployees.map(user => user.user_id))}>Select all</button><button className="settings-link-button" type="button" disabled={!editing || saving} onClick={() => updateConfig("attendanceGenerationEmployees", [])}>Clear</button></div></div><div className="settings-generation-employees" role="group" aria-label="Employees included in automatic attendance">{activeEmployees.map(user => <CheckRow key={user.user_id} label={`${user.legal_name || user.email || "Unnamed user"}${user.employee_id ? ` · ${user.employee_id}` : ""}`} checked={config.attendanceGenerationEmployees.includes(user.user_id)} onChange={checked => updateConfig("attendanceGenerationEmployees", checked ? [...config.attendanceGenerationEmployees, user.user_id] : config.attendanceGenerationEmployees.filter(employee => employee !== user.user_id))} />)}</div><p>Selected employees are saved by their stable user ID.</p></div>}<p className="settings-notice">This saves the preference. Attendance generation starts after the attendance service is connected.</p></div>
      <FormActions onSave={() => { if (config.attendanceGeneration && !config.attendanceGenerationEmployees.length) { setActionError("Select at least one employee for automatic attendance."); return; } void save("Working schedule", "working-schedule", { schedules: workSchedules, attendanceGeneration: config.attendanceGeneration, attendanceGenerationEmployees: config.attendanceGenerationEmployees }); }} disabled={saving} />{actionError && <p className="settings-error" role="alert">{actionError}</p>}
    </section>;

    if (section === "controls") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Controls" description="Set the approval route and comp-off requirements." action={!editing && <button className="button button-secondary" type="button" disabled={saving} onClick={beginEdit}>Edit controls</button>} />
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Leave approval route</h3><p>Every leave request is sent to Approver 1 first, then Approver 2 after approval. </p></div><div className="settings-form-grid settings-route-fields"><Field label="Approver 1"><select required value={approverUserIds.first} onChange={event => { const user = eligibleApprovers.find(item => item.user_id === event.target.value); setApproverUserIds(current => ({ ...current, first: event.target.value })); onApprovalRuleChange({ ...approvalRule, first: user?.legal_name ?? "" }); }}><option value="">Select Approver 1</option>{eligibleApprovers.filter(user => user.user_id !== approverUserIds.second).map(user => <option key={user.user_id} value={user.user_id}>{user.legal_name || user.email || "Unnamed user"}</option>)}</select></Field><Field label="Approver 2"><select required value={approverUserIds.second} onChange={event => { const user = eligibleApprovers.find(item => item.user_id === event.target.value); setApproverUserIds(current => ({ ...current, second: event.target.value })); onApprovalRuleChange({ ...approvalRule, second: user?.legal_name ?? "" }); }}><option value="">Select Approver 2</option>{eligibleApprovers.filter(user => user.user_id !== approverUserIds.first).map(user => <option key={user.user_id} value={user.user_id}>{user.legal_name || user.email || "Unnamed user"}</option>)}</select></Field></div>{eligibleApprovers.length === 0 && <p className="settings-empty-inline">No active Manager or Leadership Team employees are available as approvers.</p>}</div>
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Comp-off controls</h3><p>Credit is calculated from eligible work hours. Choose which checks are required.</p></div><ToggleRow title="Require pre-booking" description="Employees request comp-off before the additional work takes place." checked={config.compOffPrebook} onChange={value => updateConfig("compOffPrebook", value)} /><ToggleRow title="Require a work report" description="Record the actual work date, hours and supporting notes." checked={config.compOffWorkReport} onChange={value => updateConfig("compOffWorkReport", value)} /><p>Work reports must be approved before comp-off credit is added.</p></div>
      {editing && <FormActions onSave={saveControls} disabled={saving} />}{actionError && <p className="settings-error" role="alert">{actionError}</p>}
    </section>;

    if (section === "holiday-policy" && !subpage) return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Holiday policy" description="Manage country holiday calendars." /><div className="settings-module-links"><ModuleLink title="India holidays" description="Manage India public, company and weekend working dates." onClick={() => openHolidayCountry("India")} /><ModuleLink title="UK holidays" description="Manage United Kingdom public, company and weekend working dates." onClick={() => openHolidayCountry("United Kingdom")} /></div></section>;

    if (section === "holiday-policy" && (subpage === "holidays-india" || subpage === "holidays-uk")) {
      const holidayCountry = subpage === "holidays-india" ? "India" : "United Kingdom";
      return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title={`${holidayCountry} holidays`} description={`Configure holiday dates for ${holidayCountry}.`} /><div className="settings-rule-block"><form className="settings-inline-form settings-holiday-form" onSubmit={submitHoliday}><Field label="Date"><DateInput required value={holidayDraft.date} onChange={value => setHolidayDraft(current => ({ ...current, date: value }))} /></Field><Field label="Holiday"><input required value={holidayDraft.name} onChange={event => setHolidayDraft(current => ({ ...current, name: event.target.value }))} placeholder="Holiday name" /></Field><Field label="Category"><select value={holidayDraft.category} onChange={event => setHolidayDraft(current => ({ ...current, category: event.target.value }))}><option>Public holiday</option><option>Company holiday</option><option>Weekend working day</option></select></Field><button className="button button-secondary" type="submit" disabled={saving}>Add date</button></form>{holidayError && <p className="settings-error" role="alert">{holidayError} <button className="settings-link-button" type="button" onClick={() => setHolidayAttempt(value => value + 1)}>Retry</button></p>}{holidayLoading && holidays.length === 0 && <p className="settings-loading" role="status">Loading holidays…</p>}<div className="settings-holiday-list">{holidays.filter(item => item.country === holidayCountry).map(item => <div className="settings-holiday-row" key={item.id}><time>{item.date}</time><strong>{item.name}</strong><span>{item.category}</span><button type="button" className="settings-link-button" disabled={saving} aria-label={`Remove ${item.name} from ${item.country} calendar`} onClick={() => void removeHoliday(item)}>Remove</button></div>)}</div>{!holidayLoading && !holidayError && holidays.length === 0 && <p className="settings-empty-inline">No holiday dates have been added for this country.</p>}{holidayCursor && <button className="button button-secondary" type="button" disabled={holidayLoading} onClick={() => void loadMoreHolidays()}>{holidayLoading ? "Loading…" : "Load more dates"}</button>}</div></section>;
    }

    if (section === "communications") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Notifications & reminders" description="Set who receives workplace notifications, who can publish announcements, and when operational reminders repeat." /><div className="settings-rule-block"><div className="settings-rule-heading"><h3>Notification permissions</h3></div><ToggleRow title="Enable organisation notifications" description="Save whether organisation notifications should be enabled." checked={config.notificationsEnabled} onChange={value => updateConfig("notificationsEnabled", value)} /><ToggleRow title="Allow Leadership Team and Admins to publish announcements" description="Save who can publish workplace announcements." checked={announcementPublishing} onChange={onAnnouncementPublishingChange} /><div className="settings-recipient-list"><strong>Announcement recipients</strong>{["Employees", "Managers", "Leadership Team", "Admins"].map(label => <CheckRow key={label} label={label} checked={announcementRecipients.includes(label)} onChange={checked => setAnnouncementRecipients(current => checked ? [...current, label] : current.filter(item => item !== label))} />)}</div></div><div className="settings-rule-block"><div className="settings-rule-heading"><h3>Reminder timing</h3></div><div className="settings-reminder-list">{reminders.map(reminder => <div className="settings-reminder-row" key={reminder.id}><CheckRow label={reminder.name} checked={reminder.enabled} onChange={checked => setReminders(current => current.map(item => item.id === reminder.id ? { ...item, enabled: checked } : item))} /><label className="settings-field"><span>Days before</span><input type="number" min="0" max="365" disabled={!editing || saving} value={reminder.days} onChange={event => setReminders(current => current.map(item => item.id === reminder.id ? { ...item, days: Number(event.target.value) } : item))} /></label><label className="settings-field"><span>Repeat</span><select disabled={!editing || saving} value={reminder.recurrence} onChange={event => setReminders(current => current.map(item => item.id === reminder.id ? { ...item, recurrence: event.target.value } : item))}><option>Daily</option><option>Every 3 days</option><option>Weekly</option><option>Once</option></select></label></div>)}</div><p className="settings-notice">These values are saved. Message delivery and scheduled recurrence begin after notification services are connected.</p></div><FormActions onSave={() => void save("Notifications and reminders", "communications", { notificationsEnabled: config.notificationsEnabled, announcementPublishing, announcementRecipients, reminders })} disabled={saving} />{actionError && <p className="settings-error" role="alert">{actionError}</p>}</section>;
    if (section === "history") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Audit" description="Review the field, old and new values, actor, time and reason for recorded Settings changes." /><label className="settings-field settings-history-search"><span>Search loaded audit entries</span><input type="search" value={historySearch} onChange={event => setHistorySearch(event.target.value)} placeholder="Field, actor or reason" /></label>{auditError && <p className="settings-error" role="alert">{auditError} <button className="settings-link-button" type="button" onClick={() => setAuditAttempt(value => value + 1)}>Retry</button></p>}{auditLoading && history.length === 0 && <p className="settings-loading" role="status">Loading audit history…</p>}<div className="settings-table-wrap"><table className="settings-table"><caption>Settings audit history</caption><thead><tr><th>Field</th><th>Previous value</th><th>New value</th><th>Changed by</th><th>Date and time</th><th>Reason</th></tr></thead><tbody>{visibleHistory.map(item => <tr key={item.id}><td>{item.field}</td><td>{item.before}</td><td>{item.after}</td><td>{item.actor}</td><td>{item.date}</td><td>{item.reason}</td></tr>)}</tbody></table>{visibleHistory.length === 0 && <p className="settings-empty-inline">{history.length ? "No audit entries match that search." : "No settings changes have been recorded yet."}</p>}</div>{auditCursor && <button className="button button-secondary" type="button" disabled={auditLoading} onClick={() => void loadAuditPage(auditCursor, true)}>{auditLoading ? "Loading…" : "Load more audit entries"}</button>}</section>;
    if (section === "personal") return <PersonalPreferences theme={personalTheme} setTheme={setPersonalTheme} email={personalEmail} setEmail={setPersonalEmail} inApp={personalInApp} setInApp={setPersonalInApp} reminders={personalReminders} setReminders={setPersonalReminders} loading={personalLoading} saving={personalSaving} error={personalError} message="" onRetry={() => setPersonalAttempt(value => value + 1)} onSave={() => void savePreferences()} />;
    return null;
  }

  const editScope = personalOnly || section === "personal" || section === "working-schedule" || section === "controls" || section === "communications" || (section === "country-policy" && Boolean(subpage)) || (section === "leave-policy" && Boolean(subpage));
  const editContext = { scoped: editScope, editing, busy: saving || personalSaving, begin: beginEdit, cancel: cancelEdit };
  if (personalOnly) return <SettingsEditContext.Provider value={editContext}><PersonalPreferences theme={personalTheme} setTheme={setPersonalTheme} email={personalEmail} setEmail={setPersonalEmail} inApp={personalInApp} setInApp={setPersonalInApp} reminders={personalReminders} setReminders={setPersonalReminders} loading={personalLoading} saving={personalSaving} error={personalError} message="" onRetry={() => setPersonalAttempt(value => value + 1)} onSave={() => void savePreferences()} /></SettingsEditContext.Provider>;
  if (!isAdmin) return null;
  if (settingsLoading) return <section className="settings-page"><p className="settings-loading" role="status">Loading saved Settings…</p></section>;
  if (settingsError) return <section className="settings-page"><p className="settings-error" role="alert">{settingsError}</p><button className="button button-secondary" type="button" onClick={() => setSettingsAttempt(value => value + 1)}>Retry loading Settings</button></section>;
  return <section className="settings-page" aria-labelledby="settings-title"><h1 id="settings-title" className="sr-only">Settings</h1>{missingSettings.length > 0 && <p className="settings-notice" role="status">Starter values remain in: {missingSettings.join(", ")}. Save those sections before employees use these policies.</p>}<div className="settings-mobile-select"><label className="settings-field"><span>Settings section</span><select value={section} onChange={event => selectSection(event.target.value as SectionId)}>{sectionGroups.map(group => <optgroup key={group.label} label={group.label}>{group.items.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}</optgroup>)}</select></label></div><div className="settings-layout"><nav className="settings-nav" aria-label="Settings sections">{sectionGroups.map(group => <div className="settings-nav-group" key={group.label}><h2>{group.label}</h2>{group.items.map(item => <button type="button" key={item.id} className={section === item.id ? "settings-nav-item is-active" : "settings-nav-item"} aria-current={section === item.id ? "page" : undefined} onClick={() => selectSection(item.id)}><Icon name={sectionIcons[item.id]} /><span>{item.label}</span></button>)}</div>)}</nav><div className="settings-content" key={section}><SettingsEditContext.Provider value={editContext}>{renderAdminSection()}</SettingsEditContext.Provider></div></div></section>;
}

function PersonalPreferences({ theme, setTheme, email, setEmail, inApp, setInApp, reminders, setReminders, loading, saving, error, message, onRetry, onSave }: { theme: string; setTheme: (value: string) => void; email: boolean; setEmail: (value: boolean) => void; inApp: boolean; setInApp: (value: boolean) => void; reminders: boolean; setReminders: (value: boolean) => void; loading: boolean; saving: boolean; error: string; message: string; onRetry: () => void; onSave: () => void }) {
  return <section className="settings-page settings-personal" aria-labelledby="personal-preferences-title"><div className="page-heading settings-page-heading"><div><h1 id="personal-preferences-title">My preferences<span className="title-period">.</span></h1></div></div><div className="settings-personal-panel">{loading && <p className="settings-loading" role="status">Loading preferences…</p>}{error && <p className="settings-error" role="alert">{error} <button className="settings-link-button" type="button" onClick={onRetry}>Retry</button></p>}<SectionHeading id="personal-appearance-title" title="Appearance" description="Save a theme preference for your workspace." /><Field label="Theme"><select disabled={loading || saving} value={theme} onChange={event => setTheme(event.target.value)}><option>System</option><option>Light</option><option>Dark</option></select></Field><SectionHeading id="personal-notifications-title" title="Notifications" description="Choose your preferred notification channels." /><div className="settings-personal-toggles"><ToggleRow title="Email updates" description="Preference for account and workflow updates by email." checked={email} onChange={setEmail} disabled={loading || saving} /><ToggleRow title="In-app notifications" description="Preference for updates in the Ryte People notification centre." checked={inApp} onChange={setInApp} disabled={loading || saving} /><ToggleRow title="Reminder notifications" description="Preference for action and upcoming-date reminders." checked={reminders} onChange={setReminders} disabled={loading || saving} /></div><p className="settings-notice">These preferences are saved to your account. Theme switching and notification delivery are not connected yet.</p><FormActions onSave={onSave} saveLabel="Save preferences" disabled={loading || saving} />{message && <span className="settings-save-status" role="status">{message}</span>}</div></section>;
}

function SectionHeading({ title, action, id = "settings-section-title" }: { title: string; description: string; action?: ReactNode; id?: string }) {
  return <div className="settings-section-heading"><div className="settings-heading-identity"><span className="settings-heading-icon"><Icon name={/holiday|leave/i.test(title) ? "calendar" : /schedule|notice|probation/i.test(title) ? "clock" : /notification/i.test(title) ? "bell" : "settings"} /></span><div><h2 id={id}>{title}</h2></div></div>{action}</div>;
}

function ModuleLink({ title, onClick }: { title: string; description: string; onClick: () => void }) {
  return <button className="settings-module-link" type="button" onClick={onClick}><span className="settings-module-identity"><span className="settings-module-icon"><Icon name={/holiday|leave/i.test(title) ? "calendar" : /notice|probation/i.test(title) ? "clock" : "check"} /></span><span><strong>{title}</strong></span></span><span className="settings-module-arrow" aria-hidden="true">›</span></button>;
}

function MultiSelectPicker({ label, summary, options, selected, onChange, searchPlaceholder }: { label: string; summary: string; options: { value: string; label: string }[]; selected: string[]; onChange: (values: string[]) => void; searchPlaceholder?: string }) {
  const { scoped, editing, busy } = useContext(SettingsEditContext);
  const [query, setQuery] = useState("");
  const visibleOptions = options.filter(option => option.label.toLowerCase().includes(query.toLowerCase()));
  const allVisibleSelected = visibleOptions.length > 0 && visibleOptions.every(option => selected.includes(option.value));
  const toggleOption = (value: string, checked: boolean) => onChange(checked ? [...new Set([...selected, value])] : selected.filter(item => item !== value));

  if (scoped && (!editing || busy)) return <p>{options.filter(option => selected.includes(option.value)).map(option => option.label).join(", ") || "None selected"}</p>;
  return <details className="settings-multi-picker">
    <summary aria-label={`${label}: ${summary}`}><span>{summary}</span><span className="settings-picker-chevron" aria-hidden="true">⌄</span></summary>
    <div className="settings-multi-picker-menu">
      {searchPlaceholder && <label className="settings-picker-search"><span className="sr-only">{label} search</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={searchPlaceholder} /></label>}
      <div className="settings-multi-picker-actions"><button type="button" onClick={() => onChange(allVisibleSelected ? selected.filter(value => !visibleOptions.some(option => option.value === value)) : [...new Set([...selected, ...visibleOptions.map(option => option.value)])])}>{allVisibleSelected ? "Clear shown" : "Select shown"}</button><button type="button" onClick={() => onChange([])}>Clear all</button></div>
      <div className="settings-multi-picker-options" role="group" aria-label={label}>
        {visibleOptions.map(option => <label className="settings-multi-picker-option" key={option.value}><input type="checkbox" checked={selected.includes(option.value)} onChange={event => toggleOption(option.value, event.target.checked)} /><span>{option.label}</span></label>)}
        {!visibleOptions.length && <p className="settings-empty-inline">No matching options.</p>}
      </div>
    </div>
  </details>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const { scoped, editing, busy } = useContext(SettingsEditContext);
  const child = isValidElement(children) ? children as ReactElement<{ disabled?: boolean }> : null;
  return <label className="settings-field"><span>{label}</span>{child ? cloneElement(child, { disabled: child.props.disabled || (scoped && (!editing || busy)) }) : children}</label>;
}

function ToggleRow({ title, description, checked, onChange, disabled = false }: { title: string; description: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const { scoped, editing, busy } = useContext(SettingsEditContext);
  disabled = disabled || (scoped && (!editing || busy));
  return <label className={"settings-toggle-row" + (disabled ? " is-disabled" : "")}><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /><span className="settings-switch-track" aria-hidden="true" /></label>;
}

function CheckRow({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  const { scoped, editing, busy } = useContext(SettingsEditContext);
  disabled = disabled || (scoped && (!editing || busy));
  return <label className={"settings-check-row" + (disabled ? " is-disabled" : "")}><input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /><span>{label}</span></label>;
}

function FormActions({ onSave, saveLabel = "Save changes", submit = false, disabled = false }: { onSave: () => void; saveLabel?: string; submit?: boolean; disabled?: boolean }) {
  const { scoped, editing, begin, cancel } = useContext(SettingsEditContext);
  if (scoped && !editing) return <div className="settings-form-actions"><button className="button button-secondary" type="button" disabled={disabled} onClick={begin}>Edit</button></div>;
  return <div className="settings-form-actions">{scoped && <button className="button button-secondary" type="button" disabled={disabled} onClick={cancel}>Cancel</button>}<button className="button button-primary" type={submit ? "submit" : "button"} disabled={disabled} onClick={submit ? undefined : onSave}>{disabled ? "Saving…" : saveLabel}</button></div>;
}
