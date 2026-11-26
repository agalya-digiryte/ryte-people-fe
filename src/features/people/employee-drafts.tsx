
import { useEffect, useState } from "react";
import { Icon } from "@/components/icon";
import { type EmployeeDocument } from "@/features/people/employee-documents";
import { EmployeeDocumentFields } from "@/features/people/employee-document-fields";
import { employeeDetailSections, employeeFormSteps, employeeWorkSetupSections, getEmployeeDocumentTypes } from "@/features/people/employee-form-schema";
import { defaultProfileEditableFields, type EmployeeAccessSettings, type ProfileEditableField } from "@/features/people/profile-fields";
import { consultantContractTypes, indiaHrFields, indianStates, leavePolicyOptions, holidayPolicyOptions, periodMonthOptions, policyApplicabilityOptions, onboardingCountryFields, ukHrFields, ukRightToWorkFields, workPatterns, type HrField } from "@/features/people/hrms-fields";
import { countryWorkSchedules, getDefaultWorkSchedule, toEmploymentCountry, type EmployeeWorkSchedule, type EmploymentCountry, type EmploymentPolicy, type LegalEntity } from "@/features/people/employment-config";

const departments = ["Consultants", "Design Team", "Development and Operations Team", "Development Team", "Finance", "Management Team", "Marketing Team", "Operations Team", "Sales Team", "Testing Team"];

export type Draft = {
  id: string;
  country: "India" | "UK" | "";
  entity: string;
  legalName: string;
  workEmail: string;
  dateOfBirth: string;
  startDate: string;
  category: "Employee" | "Consultant" | "Intern" | "";
  workPattern: "Full-time" | "Part-time" | "";
  department: string;
  jobTitle: string;
  workCity: string;
  workRegion: string;
  personalEmail: string;
  phone: string;
  address: string;
  residenceCountry: "India" | "UK" | "Other" | "";
  residenceRegion: string;
  postalCode: string;
  emergencyName: string;
  emergencyRelationship: string;
  emergencyPhone: string;
  hrFields: Record<string, string>;
  employeeDocuments?: EmployeeDocument[];
  rightToWorkDocuments?: EmployeeDocument[];
  customDocumentTypes?: string[];
  rightToWorkAudit?: { id: string; date: string; checkedBy: string; method: string; outcome: string; status: string }[];
  onboarding?: Onboarding;
};

type LifecycleStatus = "Draft" | "Onboarding pending" | "Compliance pending" | "Ready to start" | "Active" | "Exited" | "Archived";
type ChecklistItem = { label: string; complete: boolean; group: "onboarding" | "compliance" };
type Onboarding = {
  started: boolean;
  workingDays: string[];
  startTime: string;
  endTime: string;
  contractedHours: string;
  timeZone: string;
  gracePeriod: number;
  locationType: string;
  employmentStatus: "Inactive" | "Active" | "On leave" | "Exited";
  accessPermissions: string[];
  documentAccess: string[];
  accountAccess: "Employee" | "Admin" | "Super Admin";
  designation: "Employee" | "Manager" | "Leadership Team";
  editableProfileFields: ProfileEditableField[];
  policy: string;
  invitation?: {
    status: "Not sent" | "Sent" | "Accepted" | "Expired";
    recipient: string;
    sentAt: string;
    history: { id: string; event: string; recipient: string; date: string }[];
  };
  activatedBy: string;
  activatedAt: string;
  archivedAt: string;
  employmentStatusChangedAt?: string;
};

export type EmployeePreviewRecord = {
  previousName?: string;
  employeeId: string;
  name: string;
  title: string;
  department: string;
  team: string;
  designation: Onboarding["designation"];
  country: string;
  entity: string;
  category: string;
  status: string;
  lifecycleStatus: LifecycleStatus;
  startDate: string;
  workEmail: string;
  dateOfBirth: string;
  personalEmail: string;
  phone: string;
  residentialAddress: string;
  residenceCountry: string;
  residenceRegion: string;
  postalCode: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactPhone: string;
  workPattern: string;
  workCity: string;
  workRegion: string;
  locationType: string;
  location: string;
  policy: string;
  schedule: string;
  workSchedule: EmployeeWorkSchedule;
  accountAccess: Onboarding["accountAccess"];
  accessPermissions: string[];
  documentAccess: string[];
  editableProfileFields: ProfileEditableField[];
  hrFields: Record<string, string>;
  employeeDocuments: EmployeeDocument[];
  rightToWorkDocuments: EmployeeDocument[];
  customDocumentTypes: string[];
  rightToWorkAudit?: Draft["rightToWorkAudit"];
  activity: { event: string; date: string }[];
};

const countryFieldKeys = new Set([...indiaHrFields, ...ukHrFields, ...ukRightToWorkFields].map(field => field.key));

function newOnboarding(country = "", workSchedules: Record<EmploymentCountry, EmployeeWorkSchedule> = countryWorkSchedules): Onboarding {
  const schedule = getDefaultWorkSchedule(country, workSchedules);
  return {
    started: false, workingDays: schedule?.workingDays ?? [], startTime: schedule?.startTime ?? "", endTime: schedule?.endTime ?? "", contractedHours: schedule?.contractedHours ?? "", timeZone: schedule?.timeZone ?? "", gracePeriod: schedule?.gracePeriod ?? 10, locationType: "", employmentStatus: "Inactive", accessPermissions: ["Employee"], documentAccess: ["Admin"], accountAccess: "Employee", designation: "Employee", editableProfileFields: [...defaultProfileEditableFields], policy: "",
    activatedBy: "", activatedAt: "", archivedAt: "",
  };
}

function employeeDetailsChecklist(record: Draft): ChecklistItem[] {
  return [
    ["Country of employment", Boolean(record.country)], ["Legal full name", Boolean(record.legalName)], ["Work email", Boolean(record.workEmail)], ["Date of birth · HR restricted", Boolean(record.dateOfBirth)], ["Joining / start date", Boolean(record.startDate)], ["Worker category", Boolean(record.category)], ["Work pattern", Boolean(record.workPattern)], ["Department", Boolean(record.department)], ["Job title", Boolean(record.jobTitle)], ["Work location", Boolean(record.workCity && (record.country === "UK" || record.workRegion))], ["Personal contact and residential address", Boolean(record.phone && record.address && record.residenceCountry && record.residenceRegion && record.postalCode)],
  ].map(([label, complete]) => ({ label: String(label), complete: Boolean(complete), group: "onboarding" as const }));
}

function matchingPolicies(record: Draft, policies: EmploymentPolicy[]) {
  const country = toEmploymentCountry(record.country);
  const location = `${record.workCity} ${record.workRegion}`.trim().toLowerCase();
  const workerStatus = record.hrFields.ukWorkerStatus || record.category;
  const today = new Date().toISOString().slice(0, 10);
  return policies.filter(policy => policy.country === country && policy.entity === record.entity && (!policy.effective || policy.effective <= today)
    && (policy.workLocation === "*" || location.includes(policy.workLocation.trim().toLowerCase()))
    && (record.category !== "Consultant" || policy.contractType === "*" || policy.contractType === record.workPattern)
    && (policy.workerStatus === "*" || policy.workerStatus === workerStatus));
}

function lifecycleStatus(record: Draft, eligibleRightToWork: string[] = [], policies: EmploymentPolicy[] = [], defaultReminderDays: string[] = ["90", "60", "30", "14", "7"]): LifecycleStatus {
  const onboarding = record.onboarding ?? newOnboarding(record.country);
  if (onboarding.archivedAt) return "Archived";
  if (onboarding.activatedAt && onboarding.employmentStatus === "Exited") return "Exited";
  if (onboarding.activatedAt) return "Active";
  if (!onboarding.started) return "Draft";
  if (employeeDetailsChecklist(record).some(item => !item.complete) || !onboarding.locationType || !record.hrFields.leavePolicy || !record.hrFields.holidayPolicy || !record.hrFields.noticePeriodApplicability || !record.hrFields.probationPeriodApplicability || !record.hrFields.ukComplianceApplicability) return "Onboarding pending";
  if (onboardingCountryFields(record.country, record.country === "UK", record.hrFields).some(field => field.status === "Required" && !field.readOnly && !record.hrFields[field.key])) return "Compliance pending";
  return "Ready to start";
}

function statusClass(status: LifecycleStatus) {
  return `status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

function employeePreview(record: Draft, policies: EmploymentPolicy[], eligibleRightToWork: string[], workSchedules: Record<EmploymentCountry, EmployeeWorkSchedule>): EmployeePreviewRecord {
  const onboarding = record.onboarding ?? newOnboarding(record.country, workSchedules);
  const policy = policies.find(item => item.id === onboarding.policy);
  const scheduleDays = onboarding.workingDays.join(" · ");
  return {
    employeeId: record.id,
    name: record.legalName,
    title: record.jobTitle || record.category || "Employee",
    department: record.department || "Unassigned",
    team: record.hrFields.team || "",
    designation: onboarding.designation,
    country: record.country,
    entity: record.entity,
    category: record.category,
    status: onboarding.employmentStatus,
    lifecycleStatus: lifecycleStatus(record, eligibleRightToWork, policies),
    startDate: record.startDate,
    workEmail: record.workEmail,
    dateOfBirth: record.dateOfBirth,
    personalEmail: record.personalEmail,
    phone: record.phone,
    residentialAddress: record.address,
    residenceCountry: record.residenceCountry,
    residenceRegion: record.residenceRegion,
    postalCode: record.postalCode,
    emergencyContactName: record.emergencyName,
    emergencyContactRelationship: record.emergencyRelationship,
    emergencyContactPhone: record.emergencyPhone,
    workPattern: record.workPattern,
    workCity: record.workCity,
    workRegion: record.workRegion,
    locationType: onboarding.locationType,
    location: [record.workCity, record.workRegion, onboarding.locationType].filter(Boolean).join(" · "),
    policy: policy ? `${policy.name} · v${policy.version}` : "",
    schedule: `${scheduleDays || "Days not set"} · ${onboarding.startTime || "Start time not set"}–${onboarding.endTime || "End time not set"} · ${onboarding.timeZone || "Time zone not set"}`,
    workSchedule: { workingDays: [...onboarding.workingDays], startTime: onboarding.startTime, endTime: onboarding.endTime, contractedHours: onboarding.contractedHours, timeZone: onboarding.timeZone, gracePeriod: onboarding.gracePeriod },
    accountAccess: onboarding.accountAccess,
    accessPermissions: [...new Set(["Employee", ...(onboarding.accountAccess === "Employee" ? [] : [onboarding.accountAccess]), ...(onboarding.designation === "Employee" ? [] : [onboarding.designation])])],
    documentAccess: [...onboarding.documentAccess],
    editableProfileFields: [...onboarding.editableProfileFields],
    hrFields: {
      ...record.hrFields,
      locationType: onboarding.locationType || record.hrFields.locationType || "",
      timeZone: onboarding.timeZone || record.hrFields.timeZone || "",
      contractedHours: onboarding.contractedHours || record.hrFields.contractedHours || "",
      policyVersion: policy?.version || record.hrFields.policyVersion || "",
    },
    employeeDocuments: [...(record.employeeDocuments ?? [])],
    rightToWorkDocuments: [...(record.rightToWorkDocuments ?? [])],
    customDocumentTypes: [...(record.customDocumentTypes ?? [])],
    rightToWorkAudit: [...(record.rightToWorkAudit ?? [])],
    activity: [{ event: onboarding.activatedAt ? `Employee ${onboarding.employmentStatus.toLowerCase()}` : "Employee record updated", date: onboarding.activatedAt || record.startDate || "Today" }, ...(record.rightToWorkAudit ?? []).map(event => ({ event: `Right to Work check · ${event.status}`, date: event.date }))],
  };
}

const emptyDraft: Draft = {
  id: "", country: "", entity: "", legalName: "", workEmail: "", dateOfBirth: "", startDate: "", category: "", workPattern: "", department: "", jobTitle: "", workCity: "", workRegion: "", personalEmail: "", phone: "", address: "", residenceCountry: "", residenceRegion: "", postalCode: "", emergencyName: "", emergencyRelationship: "", emergencyPhone: "", hrFields: {},
};

export function EmployeeDrafts({ drafts, setDrafts, onBack, eligibleRightToWork, legalEntities, policies, workSchedules, onProfilePermissionsChange, onEmployeeAccessChange, onEmployeeUpsert }: { drafts: Draft[]; setDrafts: React.Dispatch<React.SetStateAction<Draft[]>>; onBack: () => void; eligibleRightToWork: string[]; rightToWorkReminderDays: string[]; legalEntities: LegalEntity[]; policies: EmploymentPolicy[]; workSchedules: Record<EmploymentCountry, EmployeeWorkSchedule>; onProfilePermissionsChange?: (name: string, fields: ProfileEditableField[]) => void; onEmployeeAccessChange?: (name: string, access: EmployeeAccessSettings) => void; onEmployeeUpsert?: (employee: EmployeePreviewRecord) => void }) {
  const [record, setRecord] = useState<Draft>(() => ({ ...emptyDraft, hrFields: {}, onboarding: newOnboarding("", workSchedules) }));
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  const onboarding = record.onboarding ?? newOnboarding(record.country, workSchedules);
  const rtwEligible = record.country === "UK";
  const personalFieldKeys = ["profilePhoto", "extension", "seating", "aboutMe"];
  const allCountryFields = onboardingCountryFields(record.country, rtwEligible, record.hrFields);
  const personalFields = allCountryFields.filter(field => personalFieldKeys.includes(field.key));
  const requiredDetails = employeeDetailsChecklist(record).filter(item => !["Worker category", "Work pattern", "Department", "Job title", "Work location"].includes(item.label) && !item.complete).map(item => item.label);
  const workMissing = [
    ...employeeDetailsChecklist(record).filter(item => ["Worker category", "Work pattern", "Department", "Job title", "Work location"].includes(item.label) && !item.complete).map(item => item.label === "Work pattern" && record.category === "Consultant" ? "Contract type" : item.label),
    ...(!onboarding.locationType ? ["Work location type"] : []),
    ...(!record.hrFields.leavePolicy ? ["Leave policy"] : []),
    ...(!record.hrFields.holidayPolicy ? ["Holiday policy"] : []),
    ...(!record.hrFields.noticePeriodApplicability ? ["Notice period"] : []),
    ...(record.hrFields.noticePeriodApplicability === "Apply" && !record.hrFields.noticePeriodMonths ? ["Notice period duration"] : []),
    ...(!record.hrFields.probationPeriodApplicability ? ["Probation"] : []),
    ...(record.hrFields.probationPeriodApplicability === "Apply" && !record.hrFields.probationPeriodMonths ? ["Probation duration"] : []),
    ...(!record.hrFields.ukComplianceApplicability ? ["UK compliance policy"] : []),
  ];
  const steps = employeeFormSteps;
  const documentTypes = getEmployeeDocumentTypes(record.customDocumentTypes, (record.employeeDocuments ?? []).map(doc => doc.type));
  function update<K extends keyof Draft>(key: K, value: Draft[K]) { setRecord(current => ({ ...current, [key]: value })); setError(""); }
  function updateWork<K extends keyof Onboarding>(key: K, value: Onboarding[K]) { setRecord(current => ({ ...current, onboarding: { ...(current.onboarding ?? newOnboarding(current.country, workSchedules)), [key]: value } })); setError(""); }
  function updateHr(key: string, value: string) {
    setRecord(current => ({ ...current, hrFields: { ...current.hrFields, [key]: value, ...(value && !key.endsWith("Applicability") ? { [`${key}Applicability`]: "Applicable" } : {}) } }));
    setError("");
  }
  function next() {
    setError(""); setStep(current => Math.min(current + 1, 3)); window.scrollTo(0, 0);
  }
  function finish() {
    if (requiredDetails.length || workMissing.length) { setError("Complete the required employee details and work setup before continuing."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.workEmail)) { setError("Enter a valid work email address."); return; }
    if (drafts.some(item => item.id !== record.id && item.workEmail.toLowerCase() === record.workEmail.toLowerCase())) { setError("This work email is already assigned to another employee."); return; }
    const id = record.id || `DP${1201 + drafts.length}`;
    const selectedPolicy = matchingPolicies(record, policies)[0];
    const saved = { ...record, id, onboarding: { ...onboarding, started: true, policy: selectedPolicy?.id ?? "", invitation: { status: "Not sent" as const, recipient: record.workEmail, sentAt: "", history: [] } } };
    setDrafts(current => current.some(item => item.id === id) ? current.map(item => item.id === id ? saved : item) : [...current, saved]);
    const accessPermissions = [...new Set(["Employee", ...(onboarding.accountAccess === "Employee" ? [] : [onboarding.accountAccess]), ...(onboarding.designation === "Employee" ? [] : [onboarding.designation])])];
    onEmployeeAccessChange?.(record.legalName, { accountAccess: onboarding.accountAccess, designation: onboarding.designation, accessPermissions, documentAccess: onboarding.documentAccess, editableProfileFields: onboarding.editableProfileFields });
    onProfilePermissionsChange?.(record.legalName, onboarding.editableProfileFields);
    onEmployeeUpsert?.(employeePreview(saved, policies, eligibleRightToWork, workSchedules));
    setFinished(true);
  }
  return <section className="employee-drafts employee-wizard" aria-labelledby="wizard-title">
    <header className="drafts-heading"><div><button type="button" className="onboarding-back" onClick={onBack}>← People</button><h1 id="wizard-title">Add employee<span className="title-period">.</span></h1><p>Set up the employee’s details and access.</p></div></header>
    {finished ? <section className="draft-form"><h2>Employee details saved</h2><p>{record.legalName} · {record.workEmail}</p><button className="button button-primary" type="button" onClick={onBack}>Back to People</button></section> : <>
    <ol className="wizard-steps" aria-label="Onboarding progress">{steps.map((label, index) => <li key={label} className={index === step ? "is-current" : index < step ? "is-complete" : ""} aria-current={index === step ? "step" : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
    <section className="draft-form wizard-panel">
      <header className="wizard-heading"><div><h2>{steps[step]}</h2><p>{step === 0 ? "Enter the employee’s personal and contact information." : step === 1 ? "Set the employee’s role, access and policies." : step === 2 ? "Add employee documents and any additional files." : "Review the information before creating the employee record."}</p></div>{step < 2 && <span className="wizard-required-key"><span aria-hidden="true">*</span> Required</span>}</header>
      {step === 0 && <div className="wizard-sections"><section><h3>{employeeDetailSections[0]}</h3><div className="draft-fields draft-two-col">
        <TextField label="Legal full name" requirement="*" value={record.legalName} onChange={value => update("legalName", value)} />
        <TextField label="Work email" requirement="*" type="email" value={record.workEmail} onChange={value => update("workEmail", value)} />
        <TextField label="Date of birth" requirement="*" type="date" value={record.dateOfBirth} onChange={value => update("dateOfBirth", value)} />
        <TextField label="Joining / contracted start date" requirement="*" type="date" value={record.startDate} onChange={value => update("startDate", value)} />
        <SelectField label="Country of employment" requirement="*" value={record.country} onChange={value => { const country = value as Draft["country"]; const schedule = getDefaultWorkSchedule(country, workSchedules); const entity = legalEntities.find(item => item.country === "Both" || item.country === country)?.name ?? ""; setRecord(current => ({ ...current, country, entity, workRegion: "", hrFields: Object.fromEntries(Object.entries(current.hrFields).filter(([key]) => !countryFieldKeys.has(key))), onboarding: { ...(current.onboarding ?? newOnboarding(country, workSchedules)), ...(schedule ?? {}), policy: "" } })); }} options={["India", "UK"]} placeholder="Choose country" />
      </div></section><section><h3>{employeeDetailSections[1]}</h3><div className="draft-fields draft-two-col">
        <TextField label="Personal email" type="email" value={record.personalEmail} onChange={value => update("personalEmail", value)} />
        <TextField label="Phone number" requirement="*" type="tel" value={record.phone} onChange={value => update("phone", value)} />
        <TextField label="Residential address" requirement="*" value={record.address} onChange={value => update("address", value)} multiline />
        <SelectField label="Country of residence" requirement="*" value={record.residenceCountry} options={["India", "UK", "Other"]} placeholder="Choose country" onChange={value => setRecord(current => ({ ...current, residenceCountry: value as Draft["residenceCountry"], residenceRegion: "", postalCode: "" }))} />
        <TextField label={record.residenceCountry === "India" ? "State / Union territory" : record.residenceCountry === "UK" ? "County / region" : "State / region"} requirement="*" value={record.residenceRegion} onChange={value => update("residenceRegion", value)} />
        <TextField label={record.residenceCountry === "UK" ? "Postcode" : record.residenceCountry === "India" ? "PIN code" : "Postal code"} requirement="*" value={record.postalCode} onChange={value => update("postalCode", value)} />
      </div></section><section><h3>{employeeDetailSections[2]}</h3><div className="draft-fields draft-two-col">{personalFields.map(field => <HrFieldInput key={field.key} field={field} requiredStar value={record.hrFields[field.key] ?? ""} onChange={value => updateHr(field.key, value)} />)}</div></section></div>}
      {step === 1 && <div className="wizard-sections"><section><h3>{employeeWorkSetupSections[0]}</h3><div className="draft-fields draft-two-col">
        <SelectField label="Worker category" requirement="*" value={record.category} options={["Employee", "Consultant", "Intern"]} placeholder="Choose worker category" onChange={value => setRecord(current => ({ ...current, category: value as Draft["category"], hrFields: { ...current.hrFields, contractType: value === "Consultant" ? current.workPattern : "" } }))} />
        <SelectField label={record.category === "Consultant" ? "Contract type" : "Work pattern"} requirement="*" value={record.workPattern} options={record.category === "Consultant" ? consultantContractTypes : workPatterns} placeholder={record.category === "Consultant" ? "Choose contract type" : "Choose work pattern"} onChange={value => setRecord(current => ({ ...current, workPattern: value as Draft["workPattern"], hrFields: { ...current.hrFields, contractType: current.category === "Consultant" ? value : "" } }))} />
        <SelectField label="Department" requirement="*" value={record.department} options={departments} placeholder="Choose department" onChange={value => update("department", value)} />
        <TextField label="Job title" requirement="*" value={record.jobTitle} onChange={value => update("jobTitle", value)} />
        <TextField label="Work city" requirement="*" value={record.workCity} onChange={value => update("workCity", value)} />
        {record.country === "India" && <SelectField label="State of employment" requirement="*" value={record.workRegion} options={indianStates} placeholder="Choose state" onChange={value => update("workRegion", value)} />}
        <SelectField label="Work location type" requirement="*" value={onboarding.locationType} options={["Office", "Hybrid", "Remote"]} placeholder="Choose location type" onChange={value => updateWork("locationType", value)} />
        <SelectField label="Account access" requirement="*" value={onboarding.accountAccess} options={["Admin", "Super Admin", "Employee"]} placeholder="Choose account access" onChange={value => updateWork("accountAccess", value as Onboarding["accountAccess"])} />
        <SelectField label="Role" requirement="*" value={onboarding.designation} options={["Employee", "Manager", "Leadership Team"]} placeholder="Choose role" onChange={value => updateWork("designation", value as Onboarding["designation"])} />
      </div></section><section><h3>{employeeWorkSetupSections[1]}</h3><div className="draft-fields draft-two-col">
        <SelectField label="Leave policy" requirement="*" value={record.hrFields.leavePolicy ?? ""} options={leavePolicyOptions} placeholder="Choose leave policy" onChange={value => updateHr("leavePolicy", value)} />
        <SelectField label="Holiday policy" requirement="*" value={record.hrFields.holidayPolicy ?? ""} options={holidayPolicyOptions} placeholder="Choose holiday policy" onChange={value => updateHr("holidayPolicy", value)} />
        <SelectField label="Notice period" requirement="*" value={record.hrFields.noticePeriodApplicability ?? ""} options={policyApplicabilityOptions} placeholder="Choose" onChange={value => { updateHr("noticePeriodApplicability", value); if (value === "Do not apply") updateHr("noticePeriodMonths", ""); }} />
        {record.hrFields.noticePeriodApplicability === "Apply" && <SelectField label="Notice period (months)" requirement="*" value={record.hrFields.noticePeriodMonths ?? ""} options={periodMonthOptions} placeholder="Choose months" onChange={value => updateHr("noticePeriodMonths", value)} />}
        <SelectField label="Probation" requirement="*" value={record.hrFields.probationPeriodApplicability ?? ""} options={policyApplicabilityOptions} placeholder="Choose" onChange={value => { updateHr("probationPeriodApplicability", value); if (value === "Do not apply") updateHr("probationPeriodMonths", ""); }} />
        {record.hrFields.probationPeriodApplicability === "Apply" && <SelectField label="Probation period (months)" requirement="*" value={record.hrFields.probationPeriodMonths ?? ""} options={periodMonthOptions} placeholder="Choose months" onChange={value => updateHr("probationPeriodMonths", value)} />}
        <SelectField label="UK compliance policy" requirement="*" value={record.hrFields.ukComplianceApplicability ?? ""} options={policyApplicabilityOptions} placeholder="Choose" onChange={value => updateHr("ukComplianceApplicability", value)} />
      </div></section></div>}
      {step === 2 && <EmployeeDocumentFields country={record.country} documents={record.employeeDocuments ?? []} rightToWorkDocuments={record.rightToWorkDocuments ?? []} customTypes={record.customDocumentTypes ?? []} onDocumentsChange={documents => update("employeeDocuments", documents)} onRightToWorkDocumentsChange={documents => update("rightToWorkDocuments", documents)} onCustomTypesChange={customDocumentTypes => update("customDocumentTypes", customDocumentTypes)} />}
      {step === 3 && <div className="wizard-review"><section><h3>Employee details</h3><dl>{[["Legal full name", record.legalName], ["Work email", record.workEmail], ["Date of birth", record.dateOfBirth], ["Joining / contracted start date", record.startDate], ["Country of employment", record.country], ["Personal email", record.personalEmail], ["Phone number", record.phone], ["Residential address", record.address], ["Country of residence", record.residenceCountry], ["State / region", record.residenceRegion], ["Postal code", record.postalCode], ...personalFields.map(field => [field.label, record.hrFields[field.key]])].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><button type="button" className="wizard-edit" onClick={() => setStep(0)}>Edit employee details</button></section><section><h3>Work setup</h3><dl>{[["Worker category", record.category], [record.category === "Consultant" ? "Contract type" : "Work pattern", record.workPattern], ["Department", record.department], ["Job title", record.jobTitle], ["Work city", record.workCity], ...(record.country === "India" ? [["State of employment", record.workRegion]] : []), ["Work location type", onboarding.locationType], ["Account access", onboarding.accountAccess], ["Role", onboarding.designation], ["Leave policy", record.hrFields.leavePolicy], ["Holiday policy", record.hrFields.holidayPolicy], ["Notice period", record.hrFields.noticePeriodApplicability === "Apply" ? `Apply · ${record.hrFields.noticePeriodMonths || "Not set"} months` : record.hrFields.noticePeriodApplicability], ["Probation", record.hrFields.probationPeriodApplicability === "Apply" ? `Apply · ${record.hrFields.probationPeriodMonths || "Not set"} months` : record.hrFields.probationPeriodApplicability], ["UK compliance policy", record.hrFields.ukComplianceApplicability]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><button type="button" className="wizard-edit" onClick={() => setStep(1)}>Edit work setup</button></section><section><h3>Documents</h3><dl>{documentTypes.map(type => <div key={type}><dt>{type}</dt><dd>{record.employeeDocuments?.find(doc => doc.type === type)?.name ?? "Not uploaded"}</dd></div>)}{record.country === "UK" && <div><dt>UKVI compliance evidence</dt><dd>{record.rightToWorkDocuments?.find(doc => doc.type === "UKVI compliance evidence")?.name ?? "Not uploaded"}</dd></div>}</dl><button type="button" className="wizard-edit" onClick={() => setStep(2)}>Edit documents</button></section><section><h3>Invitation</h3><p>Work email: <strong>{record.workEmail}</strong></p><button className="button button-secondary" type="button" disabled>Send invitation</button></section></div>}
      {error && <p className="draft-error" role="alert">{error}</p>}
      <footer className="draft-form-actions">{step > 0 && <button className="button button-secondary" type="button" onClick={() => { setError(""); setStep(current => current - 1); window.scrollTo(0, 0); }}>Back</button>}{step < 3 ? <button className="button button-primary" type="button" onClick={next}>Continue</button> : <button className="button button-primary" type="button" onClick={finish}>Save employee</button>}</footer>
    </section></>}
  </section>;
}

function Requirement({ value }: { value?: string }) {
  return value ? <small className="draft-requirement">{value}</small> : null;
}

export function TextField({ id, label, value, onChange, type = "text", autoComplete, placeholder, disabled = false, requirement, help, min, required = false, multiline = false }: { id?: string; label: string; value: string; onChange: (value: string) => void; type?: string; autoComplete?: string; placeholder?: string; disabled?: boolean; requirement?: string; help?: string; min?: string; required?: boolean; multiline?: boolean }) {
  return <label className={`draft-input-field ${multiline ? "draft-span-two" : ""}`}><span>{label}<Requirement value={requirement} /></span>{multiline ? <textarea id={id} rows={2} value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} disabled={disabled} required={required} /> : <input id={id} type={type} value={value} onChange={event => onChange(event.target.value)} autoComplete={autoComplete} placeholder={placeholder} disabled={disabled} min={min} required={required} />}{help && <small>{help}</small>}</label>;
}

export function SelectField({ id, label, value, onChange, options, placeholder, help, disabled = false, requirement, required = false }: { id?: string; label: string; value: string; onChange: (value: string) => void; options: string[]; placeholder: string; help?: string; disabled?: boolean; requirement?: string; required?: boolean }) {
  return <label className="draft-input-field"><span>{label}<Requirement value={requirement} /></span><select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} required={required}><option value="">{placeholder}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}</select>{help && <small>{help}</small>}</label>;
}

export function HrFieldInput({ field, value, onChange, allowReadOnlyEdit = false, disabled: externallyDisabled = false, requiredStar = false }: { field: HrField; value: string; onChange: (value: string) => void; allowReadOnlyEdit?: boolean; disabled?: boolean; requiredStar?: boolean }) {
  const isRequired = field.status === "Required";
  const tag = field.status === "Required" ? "Required" : field.status === "Conditional" ? "Conditional" : "Recommended";
  const id = `hr-${field.key}`;
  const disabled = externallyDisabled || Boolean(field.readOnly && !allowReadOnlyEdit);
  return <label className="draft-input-field hr-field-input"><span>{field.label}{requiredStar ? isRequired && <b className="wizard-asterisk" aria-label="required"> *</b> : <small className={`hr-field-tag is-${field.status.toLowerCase()}`}>{tag}</small>}</span>
    {field.type === "select" ? <select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}><option value="">Choose {field.label.toLowerCase()}</option>{(field.options ?? []).map(option => <option key={option} value={option}>{option}</option>)}</select> : field.type === "textarea" ? <textarea id={id} value={value} onChange={event => onChange(event.target.value)} rows={3} disabled={disabled} /> : field.type === "file" ? <><input id={id} type="file" onChange={event => onChange(event.target.files?.[0]?.name ?? "")} disabled={disabled} />{value && <small>Current file: {value}</small>}</> : <input id={id} type={field.type ?? "text"} value={value} onChange={event => onChange(event.target.value)} min={field.type === "number" ? "0" : undefined} disabled={disabled} />}
    {field.help && <small>{field.help}</small>}{field.readOnly && !allowReadOnlyEdit && <small>Only HR and Admin can update this check result.</small>}{!isRequired && field.status === "Conditional" && !allowReadOnlyEdit && <small>Complete this field if it applies.</small>}
  </label>;
}
