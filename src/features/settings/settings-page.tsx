
import { useMemo, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from "react";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import type { ApprovalRule } from "@/features/leave/approval-types";
import { approverPickerNames } from "@/features/people/people-directory";
import type { CountryWorkSchedule, EmploymentCountry } from "@/features/people/employment-config";

type SectionId = "country-policy" | "leave-policy" | "working-schedule" | "controls" | "holiday-policy" | "communications" | "history";
type SettingsSubpage = "rtw" | "notice" | "probation" | "leave-india" | "leave-uk" | "leave-consultant" | "holidays-india" | "holidays-uk" | null;
type Reminder = { id: string; name: string; days: number; recurrence: string; enabled: boolean };
type HistoryItem = { id: string; field: string; before: string; after: string; actor: string; date: string; reason: string };
type CountryLeaveRules = { annualLeave: number; carryForward: number; accrual: string; carryForwardExpiry: string };
type ConsultantLeaveRules = { daysPerMonth: number; eligibleFromServiceMonth: number; annualCap: number };

const sectionGroups: { label: string; items: { id: SectionId; label: string }[] }[] = [
  { label: "Workspace", items: [{ id: "country-policy", label: "Compliance" }, { id: "leave-policy", label: "Leave policy" }, { id: "working-schedule", label: "Working schedule" }, { id: "controls", label: "Controls" }, { id: "holiday-policy", label: "Holiday policy" }] },
  { label: "People", items: [{ id: "communications", label: "Notifications & reminders" }] },
  { label: "Administration", items: [{ id: "history", label: "Audit" }] },
];
const initialReminders: Reminder[] = [
  { id: "profile", name: "Profile completion", days: 7, recurrence: "Every 3 days", enabled: true },
  { id: "attendance", name: "Attendance request", days: 1, recurrence: "Daily", enabled: true },
  { id: "policy", name: "Policy acknowledgement", days: 3, recurrence: "Every 3 days", enabled: true },
  { id: "announcement", name: "Announcement follow-up", days: 2, recurrence: "Once", enabled: false },
  { id: "expiry", name: "Document expiry", days: 30, recurrence: "Weekly", enabled: true },
];
const initialHistory: HistoryItem[] = [
  { id: "h1", field: "Paid leave entitlement", before: "24 days", after: "25 days", actor: "Alex Lee", date: "19 Nov 2026 · 10:42", reason: "2026 policy review" },
  { id: "h2", field: "Maya Patel · Team", before: "Product & Design", after: "Development Team", actor: "Alex Lee", date: "17 Nov 2026 · 15:18", reason: "Team reorganisation" },
  { id: "h3", field: "Employee profile · Work phone", before: "Employee cannot edit", after: "Employee can edit", actor: "Alex Lee", date: "12 Nov 2026 · 09:06", reason: "Enable profile self-service" },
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
const rightToWorkReminderOptions = [
  { value: "90", label: "90 days before expiry" },
  { value: "60", label: "60 days before expiry" },
  { value: "30", label: "30 days before expiry" },
  { value: "14", label: "14 days before expiry" },
  { value: "7", label: "7 days before expiry" },
];

export function SettingsPage({ role, personalOnly = false, approvalRule, onApprovalRuleChange, employeeNames, rightToWorkReminderDays, onRightToWorkReminderDaysChange, announcementPublishing, onAnnouncementPublishingChange, workSchedules, onWorkSchedulesChange, festiveLeaveCounts, onFestiveLeaveCountsChange }: { role: PreviewRole; personalOnly?: boolean; approvalRule: ApprovalRule; onApprovalRuleChange: (rule: ApprovalRule) => void; employeeNames: string[]; rightToWorkReminderDays: string[]; onRightToWorkReminderDaysChange: (days: string[]) => void; announcementPublishing: boolean; onAnnouncementPublishingChange: (enabled: boolean) => void; workSchedules: Record<EmploymentCountry, CountryWorkSchedule>; onWorkSchedulesChange: Dispatch<SetStateAction<Record<EmploymentCountry, CountryWorkSchedule>>>; festiveLeaveCounts: { india: number; uk: number }; onFestiveLeaveCountsChange: Dispatch<SetStateAction<{ india: number; uk: number }>> }) {
  const [section, setSection] = useState<SectionId>("country-policy");
  const [subpage, setSubpage] = useState<SettingsSubpage>(null);
  const [scheduleCountry, setScheduleCountry] = useState<EmploymentCountry>("India");
  const [config, setConfig] = useState(initialConfig);
  const [periodRules, setPeriodRules] = useState({ notice: { reminderDays: 7 }, probation: { reminderDays: 30 } });
  const [announcementRecipients, setAnnouncementRecipients] = useState(["Employees", "Managers", "Leadership Team", "Admins"]);
  const [savedMessage, setSavedMessage] = useState("");
  const [reminders, setReminders] = useState(initialReminders);
  const [holidays, setHolidays] = useState([
    { id: "holiday-in", country: "India", date: "2026-12-25", name: "Christmas Day", category: "Public holiday" },
    { id: "holiday-uk", country: "United Kingdom", date: "2026-12-25", name: "Christmas Day", category: "Public holiday" },
  ]);
  const [holidayDraft, setHolidayDraft] = useState({ country: "India", date: "", name: "", category: "Public holiday" });
  const [history] = useState(initialHistory);
  const [historySearch, setHistorySearch] = useState("");
  const [personalTheme, setPersonalTheme] = useState("System");
  const [personalEmail, setPersonalEmail] = useState(true);
  const [personalInApp, setPersonalInApp] = useState(true);
  const [personalReminders, setPersonalReminders] = useState(true);

  const isAdmin = role === "admin" || role === "super-admin";
  const visibleHistory = useMemo(() => history.filter(item => (item.field + " " + item.actor + " " + item.reason).toLowerCase().includes(historySearch.toLowerCase())), [history, historySearch]);
  const updateConfig = <K extends keyof typeof initialConfig>(key: K, value: (typeof initialConfig)[K]) => setConfig(current => ({ ...current, [key]: value }));
  const selectSection = (value: SectionId) => { setSection(value); setSubpage(null); setSavedMessage(""); };
  const openHolidayCountry = (country: string) => { setHolidayDraft(current => ({ ...current, country })); setSubpage(country === "India" ? "holidays-india" : "holidays-uk"); setSavedMessage(""); };
  const updateCountryLeaveRules = <K extends keyof CountryLeaveRules>(country: "india" | "uk", key: K, value: CountryLeaveRules[K]) => setConfig(current => ({ ...current, leavePolicies: { ...current.leavePolicies, [country]: { ...current.leavePolicies[country], [key]: value } } }));
  const updateConsultantLeaveRules = <K extends keyof ConsultantLeaveRules>(key: K, value: ConsultantLeaveRules[K]) => setConfig(current => ({ ...current, leavePolicies: { ...current.leavePolicies, consultant: { ...current.leavePolicies.consultant, [key]: value } } }));
  const updateWorkSchedule = <K extends keyof CountryWorkSchedule>(country: EmploymentCountry, key: K, value: CountryWorkSchedule[K]) => onWorkSchedulesChange(current => ({ ...current, [country]: { ...current[country], [key]: value } }));
  function save(sectionName: string) {
    setSavedMessage(sectionName + " saved.");
  }

  function submitHoliday(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setHolidays(current => [...current, { ...holidayDraft, id: String(Date.now()) }].sort((a, b) => a.date.localeCompare(b.date)));
    setHolidayDraft(current => ({ ...current, date: "", name: "" }));
    save("Holiday calendar");
  }

  function renderAdminSection() {
    if (section === "country-policy" && !subpage) return <section className="settings-section" aria-labelledby="settings-section-title">
      <SectionHeading title="Compliance" description="Configure compliance policies and reminders." />
      <div className="settings-module-links"><ModuleLink title="UKVI Compliance" description="Set UK employee coverage and expiry reminders." onClick={() => setSubpage("rtw")} /><ModuleLink title="Notice period" description="Configure notice period reminders." onClick={() => setSubpage("notice")} /><ModuleLink title="Probation" description="Configure probation reminders." onClick={() => setSubpage("probation")} /></div>
    </section>;

    if (section === "country-policy" && (subpage === "notice" || subpage === "probation")) {
      const key = subpage;
      const title = key === "notice" ? "Notice period" : "Probation";
      return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title={title} description={`Choose when to remind administrators before an employee’s ${title.toLowerCase()} ends. The duration is set on each employee record.`} action={<button className="button button-secondary" type="button" onClick={() => { setSubpage(null); setSavedMessage(""); }}>Back to Compliance</button>} /><div className="settings-rule-block"><div className="settings-field-grid"><Field label="Reminder before completion"><select value={periodRules[key].reminderDays} onChange={event => setPeriodRules(current => ({ ...current, [key]: { reminderDays: Number(event.target.value) } }))}>{[7, 14, 21, 30].map(days => <option key={days} value={days}>{days} days before</option>)}</select></Field></div></div><FormActions onSave={() => save(title)} />{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}</section>;
    }

    if (section === "country-policy" && subpage === "rtw") return <section className="settings-section" aria-labelledby="settings-section-title">
      <SectionHeading title="UKVI Compliance" description="Set expiry reminder timing for UK employees." action={<button className="button button-secondary" type="button" onClick={() => { setSubpage(null); setSavedMessage(""); }}>Back to Compliance</button>} />
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Country</h3><p>UKVI compliance applies automatically to all employees whose country of employment is the United Kingdom.</p></div><Field label="Country of employment"><select value="UK" disabled><option value="UK">United Kingdom</option></select></Field></div>
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Expiry reminder schedule</h3><p>Choose how many days before expiry an internal reminder should be sent.</p></div><MultiSelectPicker label="Reminder days" summary={`${rightToWorkReminderDays.length} selected`} options={rightToWorkReminderOptions} selected={rightToWorkReminderDays} onChange={onRightToWorkReminderDaysChange} /></div>
      <FormActions onSave={() => { if (!rightToWorkReminderDays.length) { setSavedMessage("Select at least one expiry reminder day."); return; } save("UKVI Compliance"); }} saveLabel="Save policy" />{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}
    </section>;

    if (section === "leave-policy" && !subpage) return <section className="settings-section" aria-labelledby="settings-section-title">
      <SectionHeading title="Leave policy" description="Configure employee and consultant leave rules." />
      <div className="settings-module-links"><ModuleLink title="India leave policy" description="Set India employee leave entitlements and carry-forward rules." onClick={() => setSubpage("leave-india")} /><ModuleLink title="UK leave policy" description="Set United Kingdom leave entitlements and carry-forward rules." onClick={() => setSubpage("leave-uk")} /><ModuleLink title="Consultant leave rules" description="Set consultant eligibility and monthly leave limits." onClick={() => setSubpage("leave-consultant")} /></div>
    </section>;

    if (section === "leave-policy" && subpage === "leave-consultant") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Consultant leave rules" description="Configure monthly leave eligibility and annual limits for consultants." action={<button className="button button-secondary" type="button" onClick={() => { setSubpage(null); setSavedMessage(""); }}>Back to Leave policy</button>} /><div className="settings-rule-block"><div className="settings-rule-heading"><h3>Eligibility</h3><p>Full-time consultants receive one leave day per eligible month, starting from their second month, capped at 11 days per year. Part-time consultants are not eligible.</p></div><div className="settings-form-grid settings-form-grid-small"><Field label="Leave days per eligible month"><input type="number" min="0" step="0.5" value={config.leavePolicies.consultant.daysPerMonth} onChange={event => updateConsultantLeaveRules("daysPerMonth", Number(event.target.value))} /></Field><Field label="Eligible from service month"><input type="number" min="1" step="1" value={config.leavePolicies.consultant.eligibleFromServiceMonth} onChange={event => updateConsultantLeaveRules("eligibleFromServiceMonth", Number(event.target.value))} /></Field><Field label="Maximum leave days per year"><input type="number" min="0" step="0.5" value={config.leavePolicies.consultant.annualCap} onChange={event => updateConsultantLeaveRules("annualCap", Number(event.target.value))} /></Field></div><div className="settings-consultant-leave"><strong>Part-time consultants</strong><p>No leave entitlement applies to part-time consultants.</p></div><FormActions onSave={() => save("Consultant leave policy")} saveLabel="Save consultant rules" />{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}</div></section>;

    if (section === "leave-policy" && (subpage === "leave-india" || subpage === "leave-uk")) {
      const country = subpage === "leave-india" ? "india" : "uk";
      const countryName = country === "india" ? "India" : "United Kingdom";
      const policy = config.leavePolicies[country];
      return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title={`${countryName} leave policy`} description={`Configure leave entitlement, accrual and carry-forward rules for ${countryName}.`} action={<button className="button button-secondary" type="button" onClick={() => { setSubpage(null); setSavedMessage(""); }}>Back to Leave policy</button>} /><div className="settings-rule-block"><div className="settings-form-grid settings-form-grid-small"><Field label="Paid leave entitlement (days)"><input type="number" min="0" value={policy.annualLeave} onChange={event => updateCountryLeaveRules(country, "annualLeave", Number(event.target.value))} /></Field><Field label="Festive leave entitlement (days)"><input type="number" min="0" step="0.5" value={festiveLeaveCounts[country]} onChange={event => onFestiveLeaveCountsChange(current => ({ ...current, [country]: Number(event.target.value) }))} /></Field><Field label="Carry-forward limit (days)"><input type="number" min="0" value={policy.carryForward} onChange={event => updateCountryLeaveRules(country, "carryForward", Number(event.target.value))} /></Field><Field label="Accrual frequency"><select value={policy.accrual} onChange={event => updateCountryLeaveRules(country, "accrual", event.target.value)}><option>Monthly</option><option>Annually</option><option>By completed month</option></select></Field><Field label="Carry-forward expires"><select value={policy.carryForwardExpiry} onChange={event => updateCountryLeaveRules(country, "carryForwardExpiry", event.target.value)}><option>31 March</option><option>31 December</option><option>12 months after credit</option></select></Field></div><FormActions onSave={() => save(`${countryName} leave policy`)} saveLabel="Save leave policy" /></div>{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}</section>;
    }

    if (section === "working-schedule") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Working schedule" description="Configure country schedules and automatic attendance." />
      <div className="settings-rule-block settings-schedule-country-panel"><div className="settings-rule-heading settings-picker-heading"><div><h3>{scheduleCountry === "UK" ? "United Kingdom" : scheduleCountry} attendance schedule</h3><p>Configure the workdays and hours automatically applied to employees in {scheduleCountry === "UK" ? "the United Kingdom" : scheduleCountry}.</p></div><label className="settings-select-picker"><span>Schedule country</span><select aria-label="Choose a country schedule" value={scheduleCountry} onChange={event => setScheduleCountry(event.target.value as EmploymentCountry)}><option value="India">India</option><option value="UK">United Kingdom</option></select></label></div><div className="settings-weekdays" role="group" aria-label={`${scheduleCountry} scheduled workdays`}>{["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(day => <label className="settings-day-choice" key={day}><input type="checkbox" checked={workSchedules[scheduleCountry].workingDays.includes(day)} onChange={event => updateWorkSchedule(scheduleCountry, "workingDays", event.target.checked ? [...workSchedules[scheduleCountry].workingDays, day] : workSchedules[scheduleCountry].workingDays.filter(value => value !== day))} /><span>{day.slice(0, 3)}</span></label>)}</div><div className="settings-form-grid settings-form-grid-small"><Field label="Shift starts"><input type="time" value={workSchedules[scheduleCountry].startTime} onChange={event => updateWorkSchedule(scheduleCountry, "startTime", event.target.value)} /></Field><Field label="Shift ends"><input type="time" value={workSchedules[scheduleCountry].endTime} onChange={event => updateWorkSchedule(scheduleCountry, "endTime", event.target.value)} /></Field><Field label="Contracted hours per week"><input type="number" min="0" step="0.5" value={workSchedules[scheduleCountry].contractedHours} onChange={event => updateWorkSchedule(scheduleCountry, "contractedHours", event.target.value)} /></Field><Field label="Time zone"><input value={workSchedules[scheduleCountry].timeZone} onChange={event => updateWorkSchedule(scheduleCountry, "timeZone", event.target.value)} /></Field><Field label="Grace period (minutes)"><input type="number" min="0" max="120" value={workSchedules[scheduleCountry].gracePeriod} onChange={event => updateWorkSchedule(scheduleCountry, "gracePeriod", Number(event.target.value))} /></Field></div></div>
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Automatic attendance</h3><p>Create attendance entries from authorised employee schedules.</p></div><ToggleRow title="Generate attendance automatically" description="Create attendance entries from authorised schedules." checked={config.attendanceGeneration} onChange={value => updateConfig("attendanceGeneration", value)} />{config.attendanceGeneration && <div className="settings-generation-picker"><div className="settings-generation-picker-heading"><strong>Employees</strong><span aria-live="polite">{config.attendanceGenerationEmployees.length} selected</span><div className="settings-generation-picker-actions"><button className="settings-link-button" type="button" onClick={() => updateConfig("attendanceGenerationEmployees", [...employeeNames])}>Select all</button><button className="settings-link-button" type="button" onClick={() => updateConfig("attendanceGenerationEmployees", [])}>Clear</button></div></div><div className="settings-generation-employees" role="group" aria-label="Employees included in automatic attendance">{employeeNames.map(name => <CheckRow key={name} label={name} checked={config.attendanceGenerationEmployees.includes(name)} onChange={checked => updateConfig("attendanceGenerationEmployees", checked ? [...config.attendanceGenerationEmployees, name] : config.attendanceGenerationEmployees.filter(employee => employee !== name))} />)}</div><p>Attendance will be generated for each selected employee from their assigned schedule.</p></div>}</div>
      <FormActions onSave={() => { if (config.attendanceGeneration && !config.attendanceGenerationEmployees.length) { setSavedMessage("Select at least one employee for automatic attendance."); return; } save("Working schedule"); }} />{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}
    </section>;

    if (section === "controls") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Controls" description="Set the approval route and comp-off requirements." />
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Leave approval route</h3><p>Every leave request is sent to Approver 1 first, then Approver 2 after approval. Both are notified when a request is submitted.</p></div><div className="settings-form-grid settings-route-fields"><Field label="Approver 1"><select required value={approvalRule.first} onChange={event => onApprovalRuleChange({ ...approvalRule, first: event.target.value })}><option value="">Select Approver 1</option>{approverPickerNames.filter(name => name !== approvalRule.second).map(name => <option key={name}>{name}</option>)}</select></Field><Field label="Approver 2"><select required value={approvalRule.second} onChange={event => onApprovalRuleChange({ ...approvalRule, second: event.target.value })}><option value="">Select Approver 2</option>{approverPickerNames.filter(name => name !== approvalRule.first).map(name => <option key={name}>{name}</option>)}</select></Field></div></div>
      <div className="settings-rule-block"><div className="settings-rule-heading"><h3>Comp-off controls</h3><p>Credit follows reported work and validation. Automatic calculation stays disabled.</p></div><ToggleRow title="Require pre-booking" description="Employees request comp-off before the additional work takes place." checked={config.compOffPrebook} onChange={value => updateConfig("compOffPrebook", value)} /><ToggleRow title="Require a work report" description="Record the actual work date, hours and supporting notes." checked={config.compOffWorkReport} onChange={value => updateConfig("compOffWorkReport", value)} /><ToggleRow title="Require validation before credit" description="A reviewer validates the work report before days are credited." checked={config.compOffValidation} onChange={value => updateConfig("compOffValidation", value)} /></div>
      <FormActions onSave={() => { if (!approvalRule.first || !approvalRule.second || approvalRule.first === approvalRule.second) { setSavedMessage("Choose two different approvers before saving."); return; } save("Controls"); }} />{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}
    </section>;

    if (section === "holiday-policy" && !subpage) return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Holiday policy" description="Manage country holiday calendars." /><div className="settings-module-links"><ModuleLink title="India holidays" description="Manage India public, company and weekend working dates." onClick={() => openHolidayCountry("India")} /><ModuleLink title="UK holidays" description="Manage United Kingdom public, company and weekend working dates." onClick={() => openHolidayCountry("United Kingdom")} /></div></section>;

    if (section === "holiday-policy" && (subpage === "holidays-india" || subpage === "holidays-uk")) {
      const holidayCountry = subpage === "holidays-india" ? "India" : "United Kingdom";
      return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title={`${holidayCountry} holidays`} description={`Configure holiday dates for ${holidayCountry}.`} action={<button className="button button-secondary" type="button" onClick={() => { setSubpage(null); setSavedMessage(""); }}>Back to Holiday policy</button>} /><div className="settings-rule-block"><form className="settings-inline-form settings-holiday-form" onSubmit={submitHoliday}><Field label="Date"><input type="date" required value={holidayDraft.date} onChange={event => setHolidayDraft(current => ({ ...current, date: event.target.value }))} /></Field><Field label="Holiday"><input required value={holidayDraft.name} onChange={event => setHolidayDraft(current => ({ ...current, name: event.target.value }))} placeholder="Holiday name" /></Field><Field label="Category"><select value={holidayDraft.category} onChange={event => setHolidayDraft(current => ({ ...current, category: event.target.value }))}><option>Public holiday</option><option>Company holiday</option><option>Weekend working day</option></select></Field><button className="button button-secondary" type="submit">Add date</button></form><div className="settings-holiday-list">{holidays.filter(item => item.country === holidayCountry).map(item => <div className="settings-holiday-row" key={item.id}><time>{item.date}</time><strong>{item.name}</strong><span>{item.category}</span><button type="button" className="settings-link-button" aria-label={`Remove ${item.name} from ${item.country} calendar`} onClick={() => setHolidays(current => current.filter(holiday => holiday.id !== item.id))}>Remove</button></div>)}</div>{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}</div></section>;
    }

    if (section === "communications") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Notifications & reminders" description="Set who receives workplace notifications, who can publish announcements, and when operational reminders repeat." /><div className="settings-rule-block"><div className="settings-rule-heading"><h3>Notification permissions</h3><p>Control in-app delivery and announcement access.</p></div><ToggleRow title="Enable organisation notifications" description="Allow the configured in-app notification categories to be delivered." checked={config.notificationsEnabled} onChange={value => updateConfig("notificationsEnabled", value)} /><ToggleRow title="Allow Leadership Team and Admins to publish announcements" description="Admins and Leadership Team members can publish workplace announcements." checked={announcementPublishing} onChange={onAnnouncementPublishingChange} /><div className="settings-recipient-list"><strong>Announcement recipients</strong>{["Employees", "Managers", "Leadership Team", "Admins"].map(label => <CheckRow key={label} label={label} checked={announcementRecipients.includes(label)} onChange={checked => setAnnouncementRecipients(current => checked ? [...current, label] : current.filter(item => item !== label))} />)}</div></div><div className="settings-rule-block"><div className="settings-rule-heading"><h3>Reminder timing</h3><p>Set the lead time, recurrence and completion state for each reminder.</p></div><div className="settings-reminder-list">{reminders.map(reminder => <div className="settings-reminder-row" key={reminder.id}><CheckRow label={reminder.name} checked={reminder.enabled} onChange={checked => setReminders(current => current.map(item => item.id === reminder.id ? { ...item, enabled: checked } : item))} /><label className="settings-field"><span>Days before</span><input type="number" min="0" max="365" value={reminder.days} onChange={event => setReminders(current => current.map(item => item.id === reminder.id ? { ...item, days: Number(event.target.value) } : item))} /></label><label className="settings-field"><span>Repeat</span><select value={reminder.recurrence} onChange={event => setReminders(current => current.map(item => item.id === reminder.id ? { ...item, recurrence: event.target.value } : item))}><option>Daily</option><option>Every 3 days</option><option>Weekly</option><option>Once</option></select></label></div>)}</div></div><FormActions onSave={() => save("Notifications and reminders")} />{savedMessage && <p className="settings-save-status" role="status">{savedMessage}</p>}</section>;
    if (section === "history") return <section className="settings-section" aria-labelledby="settings-section-title"><SectionHeading title="Audit" description="Review the field, old and new values, actor, time and reason for recorded Admin overrides." /><label className="settings-field settings-history-search"><span>Search audit</span><input type="search" value={historySearch} onChange={event => setHistorySearch(event.target.value)} placeholder="Field, actor or reason" /></label><div className="settings-table-wrap"><table className="settings-table"><caption>Admin audit history</caption><thead><tr><th>Field</th><th>Previous value</th><th>New value</th><th>Changed by</th><th>Date and time</th><th>Reason</th></tr></thead><tbody>{visibleHistory.map(item => <tr key={item.id}><td>{item.field}</td><td>{item.before}</td><td>{item.after}</td><td>{item.actor}</td><td>{item.date}</td><td>{item.reason}</td></tr>)}</tbody></table>{visibleHistory.length === 0 && <p className="settings-empty-inline">No audit entries match that search.</p>}</div></section>;
    return null;
  }

  if (personalOnly) return <PersonalPreferences theme={personalTheme} setTheme={setPersonalTheme} email={personalEmail} setEmail={setPersonalEmail} inApp={personalInApp} setInApp={setPersonalInApp} reminders={personalReminders} setReminders={setPersonalReminders} />;
  if (!isAdmin) return null;
  return <section className="settings-page" aria-labelledby="settings-title"><div className="page-heading settings-page-heading"><div><h1 id="settings-title">Settings & administration<span className="title-period">.</span></h1><p>Manage the people policies and operating rules for your organisation.</p></div></div><div className="settings-mobile-select"><label className="settings-field"><span>Settings section</span><select value={section} onChange={event => selectSection(event.target.value as SectionId)}>{sectionGroups.map(group => <optgroup key={group.label} label={group.label}>{group.items.map(item => <option value={item.id} key={item.id}>{item.label}</option>)}</optgroup>)}</select></label></div><div className="settings-layout"><nav className="settings-nav" aria-label="Settings sections">{sectionGroups.map(group => <div className="settings-nav-group" key={group.label}><h2>{group.label}</h2>{group.items.map(item => <button type="button" key={item.id} className={section === item.id ? "settings-nav-item is-active" : "settings-nav-item"} aria-current={section === item.id ? "page" : undefined} onClick={() => selectSection(item.id)}>{item.label}</button>)}</div>)}</nav><div className="settings-content" key={section}>{renderAdminSection()}</div></div></section>;
}

function PersonalPreferences({ theme, setTheme, email, setEmail, inApp, setInApp, reminders, setReminders }: { theme: string; setTheme: (value: string) => void; email: boolean; setEmail: (value: boolean) => void; inApp: boolean; setInApp: (value: boolean) => void; reminders: boolean; setReminders: (value: boolean) => void }) {
  const [message, setMessage] = useState("");
  return <section className="settings-page settings-personal" aria-labelledby="personal-preferences-title"><div className="page-heading settings-page-heading"><div><h1 id="personal-preferences-title">My preferences<span className="title-period">.</span></h1><p>Choose how Ryte People looks and how you receive updates.</p></div></div><div className="settings-personal-panel"><SectionHeading id="personal-appearance-title" title="Appearance" description="Choose the theme for your own workspace." /><Field label="Theme"><select value={theme} onChange={event => setTheme(event.target.value)}><option>System</option><option>Light</option><option>Dark</option></select></Field><SectionHeading id="personal-notifications-title" title="Notifications" description="Choose the updates you want to receive." /><div className="settings-personal-toggles"><ToggleRow title="Email updates" description="Receive account and workflow updates by email." checked={email} onChange={setEmail} /><ToggleRow title="In-app notifications" description="Show updates in your Ryte People notification centre." checked={inApp} onChange={setInApp} /><ToggleRow title="Reminder notifications" description="Receive reminders for actions and upcoming dates." checked={reminders} onChange={setReminders} /></div><div className="settings-form-actions"><button className="button button-primary" type="button" onClick={() => setMessage("Preferences saved.")}>Save preferences</button>{message && <span className="settings-save-status" role="status">{message}</span>}</div></div></section>;
}

function SectionHeading({ title, description, action, id = "settings-section-title" }: { title: string; description: string; action?: ReactNode; id?: string }) {
  return <div className="settings-section-heading"><div><h2 id={id}>{title}</h2><p>{description}</p></div>{action}</div>;
}

function ModuleLink({ title, description, onClick }: { title: string; description: string; onClick: () => void }) {
  return <button className="settings-module-link" type="button" onClick={onClick}><span><strong>{title}</strong><small>{description}</small></span><span className="settings-module-arrow" aria-hidden="true">›</span></button>;
}

function MultiSelectPicker({ label, summary, options, selected, onChange, searchPlaceholder }: { label: string; summary: string; options: { value: string; label: string }[]; selected: string[]; onChange: (values: string[]) => void; searchPlaceholder?: string }) {
  const [query, setQuery] = useState("");
  const visibleOptions = options.filter(option => option.label.toLowerCase().includes(query.toLowerCase()));
  const allVisibleSelected = visibleOptions.length > 0 && visibleOptions.every(option => selected.includes(option.value));
  const toggleOption = (value: string, checked: boolean) => onChange(checked ? [...new Set([...selected, value])] : selected.filter(item => item !== value));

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
  return <label className="settings-field"><span>{label}</span>{children}</label>;
}

function ToggleRow({ title, description, checked, onChange, disabled = false }: { title: string; description: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <label className={"settings-toggle-row" + (disabled ? " is-disabled" : "")}><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /><span className="settings-switch-track" aria-hidden="true" /></label>;
}

function CheckRow({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  return <label className={"settings-check-row" + (disabled ? " is-disabled" : "")}><input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} /><span>{label}</span></label>;
}

function FormActions({ onSave, saveLabel = "Save changes", submit = false }: { onSave: () => void; saveLabel?: string; submit?: boolean }) {
  return <div className="settings-form-actions"><button className="button button-primary" type={submit ? "submit" : "button"} onClick={submit ? undefined : onSave}>{saveLabel}</button></div>;
}
