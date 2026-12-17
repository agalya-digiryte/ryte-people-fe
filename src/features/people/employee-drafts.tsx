import { EmployeeIdField } from "./employee-id-field";
import { PhoneInput } from "@/components/phone-input";
import { useWorkspaceBack } from "@/components/workspace-back";
import { phoneError } from "@/lib/phone";
import { DateInput } from "@/components/date-input";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import { type EmployeeDocument } from "@/features/people/employee-documents";
import { EmployeeDocumentFields } from "@/features/people/employee-document-fields";
import { employeeDetailSections, employeeFormSteps, employeeWorkSetupSections, getEmployeeDocumentTypes } from "@/features/people/employee-form-schema";
import { defaultProfileEditableFields, type EmployeeAccessSettings, type ProfileEditableField } from "@/features/people/profile-fields";
import { consultantContractTypes, indiaHrFields, indianStates, leavePolicyOptions, holidayPolicyOptions, periodMonthOptions, policyApplicabilityOptions, onboardingCountryFields, ukHrFields, ukRightToWorkFields, ukRegions, workPatterns, type HrField } from "@/features/people/hrms-fields";
import { toEmploymentCountry, type EmploymentPolicy, type LegalEntity } from "@/features/people/employment-config";
import { userApi } from "@/lib/user-api";
import { checkDuplicateDocuments, uploadDocument, validatePdf } from "@/features/people/upload-document";
import { ExperienceField, formatExperience } from "@/features/people/experience-field";
import { readDraft, writeDraft, deleteDraft } from "@/features/people/onboarding-draft-storage";
import { showToast } from "@/components/toast";
import { hrFieldsToUser } from "@/features/people/user-fields";
import type { PreviewRole } from "@/features/dashboard/dashboard";

const departments = ["Consultants", "Design Team", "Development and Operations Team", "Development Team", "Finance", "Management Team", "Marketing Team", "Operations Team", "Sales Team", "Testing Team"];

export type Draft = {
  id: string;
  employeeId: string;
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
  workLocationCountry: string;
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
  workingSchedule: "" | "India" | "UK";
  started: boolean;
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
  workEmail: string;
};

const countryFieldKeys = new Set([...indiaHrFields, ...ukHrFields, ...ukRightToWorkFields].map(field => field.key));

function newOnboarding(): Onboarding {
  return {
    started: false, workingSchedule: "", locationType: "", employmentStatus: "Inactive", accessPermissions: ["Employee"], documentAccess: ["Admin"], accountAccess: "Employee", designation: "Employee", editableProfileFields: [...defaultProfileEditableFields], policy: "",
    activatedBy: "", activatedAt: "", archivedAt: "",
  };
}

function employeeDetailsChecklist(record: Draft): ChecklistItem[] {
  return [
    ["Employee ID", Boolean(record.employeeId?.trim())], ["Country of employment", Boolean(record.country)], ["Legal full name", Boolean(record.legalName)], ["Work email", Boolean(record.workEmail)], ["Date of birth · HR restricted", Boolean(record.dateOfBirth)], ["Joining / start date", Boolean(record.startDate)], ["Worker category", Boolean(record.category)], ...(record.category === "Consultant" || record.category === "Intern" ? [["Work pattern", Boolean(record.workPattern)]] : []), ["Department", Boolean(record.department)], ["Job title", Boolean(record.jobTitle)], ["Work location", Boolean(record.workLocationCountry?.trim())], ["State / region of employment", Boolean(record.workRegion)], ["Personal contact and residential address", Boolean(record.phone && record.address && record.residenceCountry && record.residenceRegion && record.postalCode)],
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
  const onboarding = record.onboarding ?? newOnboarding();
  if (onboarding.archivedAt) return "Archived";
  if (onboarding.activatedAt && onboarding.employmentStatus === "Exited") return "Exited";
  if (onboarding.activatedAt) return "Active";
  if (!onboarding.started) return "Draft";
  if (employeeDetailsChecklist(record).some(item => !item.complete) || !onboarding.locationType || !record.hrFields.leavePolicy || !record.hrFields.holidayPolicy || !record.hrFields.noticePeriodApplicability || !record.hrFields.probationPeriodApplicability || (record.country === "UK" && !record.hrFields.ukComplianceApplicability)) return "Onboarding pending";
  if (onboardingCountryFields(record.country, record.country === "UK", record.hrFields).some(field => field.status === "Required" && !field.readOnly && !record.hrFields[field.key])) return "Compliance pending";
  return "Ready to start";
}

function statusClass(status: LifecycleStatus) {
  return `status-${status.toLowerCase().replaceAll(" ", "-")}`;
}

const emptyDraft: Draft = {
  id: "", employeeId: "", country: "", entity: "", legalName: "", workEmail: "", dateOfBirth: "", startDate: "", category: "", workPattern: "", department: "", jobTitle: "", workCity: "", workRegion: "", workLocationCountry: "", personalEmail: "", phone: "", address: "", residenceCountry: "", residenceRegion: "", postalCode: "", emergencyName: "", emergencyRelationship: "", emergencyPhone: "", hrFields: {},
};

type CreatedUser = { user_id: string; employee_id: string; invitation_status?: string };
const submittedInvitationStatuses = new Set(["Sent", "Accepted"]);
function newRequestId() {
  return globalThis.crypto?.randomUUID?.() ?? "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, char => {
    const value = Math.random() * 16 | 0;
    return (char === "x" ? value : (value & 0x3 | 0x8)).toString(16);
  });
}

export function EmployeeDrafts({ storageKey, restoreDraft, drafts, setDrafts, onBack, eligibleRightToWork, legalEntities, policies, role, onProfilePermissionsChange, onEmployeeAccessChange, onInvitationSent, onInvitationProgress, onInvitationStart }: { storageKey: string; restoreDraft: boolean; drafts: Draft[]; setDrafts: React.Dispatch<React.SetStateAction<Draft[]>>; onBack: () => void; eligibleRightToWork: string[]; rightToWorkReminderDays: string[]; legalEntities: LegalEntity[]; policies: EmploymentPolicy[]; role: PreviewRole; onProfilePermissionsChange?: (name: string, fields: ProfileEditableField[]) => void; onEmployeeAccessChange?: (name: string, access: EmployeeAccessSettings) => void; onInvitationSent?: (workEmail: string) => void; onInvitationProgress?: (message: string, busy: boolean) => void; onInvitationStart: (draftKey: string) => void }) {
  const [record, setRecord] = useState<Draft>(() => ({ ...emptyDraft, hrFields: {}, onboarding: newOnboarding() }));
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [phoneCountryNotice, setPhoneCountryNotice] = useState("");
  const [phoneCountryChanged, setPhoneCountryChanged] = useState(false);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [createdUser, setCreatedUser] = useState<CreatedUser | null>(null);
  const [requestId, setRequestId] = useState(newRequestId);
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null);
  const [draftLoaded, setDraftLoaded] = useState(!restoreDraft);
  const [storageError, setStorageError] = useState("");
  const [clearDraftOpen, setClearDraftOpen] = useState(false);
  const clearDraftDialog = useRef<HTMLDialogElement>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  const closedAfterInvite = useRef(false);
  const finalizingInvitation = useRef(false);
  useEffect(() => {
    const dialog = clearDraftDialog.current;
    if (!dialog) return;
    if (clearDraftOpen && !dialog.open) dialog.showModal();
    else if (!clearDraftOpen && dialog.open) dialog.close();
  }, [clearDraftOpen]);
  useEffect(() => {
    if (!restoreDraft) return;
    let active = true;
    readDraft<{ record: Draft; step: number; createdUser: CreatedUser | null; profilePhoto: File | null; requestId?: string }>(storageKey)
      .then(async saved => {
        if (!active || !saved) return;
        let completed = false;
        let restoredUser = saved.createdUser;
        try {
          if (saved.createdUser) {
            const user = await userApi<{ invitation_status?: string; employment_status?: string; onboarding_documents_status?: string }>(`/user/${encodeURIComponent(saved.createdUser.user_id)}/details`);
            restoredUser = { ...saved.createdUser, invitation_status: user.invitation_status };
            const invitationSent = submittedInvitationStatuses.has(user.invitation_status ?? "");
            const documentsComplete = user.onboarding_documents_status === "Complete" ||
              (user.onboarding_documents_status == null && invitationSent);
            completed = documentsComplete;
            if (invitationSent && !documentsComplete) await writeDraft(`${storageKey}:invited:${saved.createdUser.user_id}`, { ...saved, createdUser: restoredUser });
          } else if (saved.record.workEmail) {
            let cursor: string | null = null;
            do {
              const page: { users: { user_id: string; employee_id?: string; email?: string; invitation_status?: string }[]; next_cursor: string | null } = await userApi(`/user/list-users${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`);
              const match = page.users.find(user => user.email?.toLowerCase() === saved.record.workEmail.trim().toLowerCase() && user.employee_id?.toLowerCase() === saved.record.employeeId.trim().toLowerCase());
              if (match?.employee_id) {
                restoredUser = { user_id: match.user_id, employee_id: match.employee_id, invitation_status: match.invitation_status };
                const details = await userApi<{ onboarding_documents_status?: string }>(`/user/${encodeURIComponent(match.user_id)}/details`);
                completed = details.onboarding_documents_status === "Complete";
                cursor = null;
                break;
              }
              cursor = page.next_cursor;
            } while (!completed && cursor);
          }
        } catch {
          if (active) setStorageError("Unable to verify this saved invitation. Check Pending invitations before starting another employee with the same email.");
        }
        if (!active) return;
        if (completed) { await deleteDraft(storageKey); return; }
        setRecord({ ...saved.record, employeeId: saved.record.employeeId ?? "" }); setStep(saved.step); setCreatedUser(restoredUser); setProfilePhoto(saved.profilePhoto); setRequestId(saved.requestId ?? newRequestId());
      })
      .catch(() => { if (active) setStorageError("The saved draft could not be restored. Check your browser storage."); })
      .finally(() => { if (active) setDraftLoaded(true); });
    return () => { active = false; };
  }, [restoreDraft, storageKey]);
  useEffect(() => {
    if (!draftLoaded || finished || finalizingInvitation.current) return;
    writes.current = writes.current.catch(() => {}).then(() => writeDraft(storageKey, { record, step, createdUser, profilePhoto, requestId }));
    writes.current.catch(() => setStorageError("This draft could not be saved on this device. Avoid refreshing until browser storage is available."));
  }, [record, step, createdUser, profilePhoto, requestId, draftLoaded, finished, storageKey]);
  const onboarding = record.onboarding ?? newOnboarding();
  const rtwEligible = record.country === "UK";
  const personalFieldKeys = ["profilePhoto", "aboutMe"];
  const allCountryFields = onboardingCountryFields(record.country, rtwEligible, record.hrFields);
  const personalFields = allCountryFields.filter(field => personalFieldKeys.includes(field.key));
  const requiredDetails = employeeDetailsChecklist(record).filter(item => !["Worker category", "Work pattern", "Department", "Job title"].includes(item.label) && !item.complete).map(item => item.label);
  const workMissing = [
    ...employeeDetailsChecklist(record).filter(item => ["Worker category", "Work pattern", "Department", "Job title"].includes(item.label) && !item.complete).map(item => item.label === "Work pattern" && record.category === "Consultant" ? "Contract type" : item.label),
    ...(!onboarding.locationType ? ["Work location type"] : []),
    ...(!onboarding.workingSchedule ? ["Working schedule"] : []),
    ...(!record.hrFields.leavePolicy ? ["Leave policy"] : []),
    ...(!record.hrFields.holidayPolicy ? ["Holiday policy"] : []),
    ...(!record.hrFields.noticePeriodApplicability ? ["Notice period"] : []),
    ...(record.hrFields.noticePeriodApplicability === "Apply" && !record.hrFields.noticePeriodMonths ? ["Notice period duration"] : []),
    ...(!record.hrFields.probationPeriodApplicability ? ["Probation"] : []),
    ...(record.hrFields.probationPeriodApplicability === "Apply" && !record.hrFields.probationPeriodMonths ? ["Probation duration"] : []),
    ...(record.country === "UK" && !record.hrFields.ukComplianceApplicability ? ["UK compliance policy"] : []),
  ];
  const steps = employeeFormSteps;
  const documentTypes = getEmployeeDocumentTypes(record.customDocumentTypes, (record.employeeDocuments ?? []).map(doc => doc.type), record.category);
  const email = record.workEmail.trim().toLowerCase();
  const emailDomain = email.includes("@") ? email.slice(email.lastIndexOf("@") + 1) : "";
  const companyDomain = (process.env.NEXT_PUBLIC_COMPANY_EMAIL_DOMAIN || "digiryte.com").trim().toLowerCase();
  const duplicateEmail = Boolean(email) && drafts.some(item => item.id !== record.id && item.workEmail.trim().toLowerCase() === email);
  const emailFormatValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const emailDomainMismatch = Boolean(emailDomain) && !companyDomain.startsWith(emailDomain);
  const workEmailValidation = duplicateEmail
    ? "This work email is already assigned to another employee."
    : emailDomainMismatch || (emailFormatValid && emailDomain !== companyDomain)
      ? `Use a @${companyDomain} work email.`
      : validationAttempted && email && !emailFormatValid ? "Enter a valid work email address." : "";
  const workEmailValid = emailFormatValid && emailDomain === companyDomain && !duplicateEmail;
  function update<K extends keyof Draft>(key: K, value: Draft[K]) { setRecord(current => ({ ...current, [key]: value })); setError(""); }
  function updateWork<K extends keyof Onboarding>(key: K, value: Onboarding[K]) { setRecord(current => ({ ...current, onboarding: { ...(current.onboarding ?? newOnboarding()), [key]: value } })); setError(""); }
  function updateHr(key: string, value: string) {
    setRecord(current => ({ ...current, hrFields: { ...current.hrFields, [key]: value, ...(value && !key.endsWith("Applicability") ? { [`${key}Applicability`]: "Applicable" } : {}) } }));
    setError("");
  }
  useWorkspaceBack(() => { if (saving || createdUser) return; if (step > 0) { setError(""); setStep(current => current - 1); window.scrollTo(0, 0); } else void closeWizard(); }, true, "People", 20);
  async function closeWizard() {
    try { await writes.current; await deleteDraft(storageKey); } catch { /* A later session uses a new key. */ }
    onBack();
  }
  async function clearCurrentDraft() {
    if (saving || createdUser) return;
    try {
      await writes.current.catch(() => {});
      await deleteDraft(storageKey);
    } catch {
      setStorageError("The draft could not be cleared. Please try again.");
      return;
    }
    setRecord({ ...emptyDraft, hrFields: {}, onboarding: newOnboarding() });
    setPhoneCountryNotice(""); setPhoneCountryChanged(false);
    setStep(0);
    setValidationAttempted(false);
    setError("");
    setFinished(false);
    setProgress("");
    setCreatedUser(null);
    setProfilePhoto(null);
    setRequestId(newRequestId());
    setStorageError("");
    setDraftLoaded(true);
    closedAfterInvite.current = false;
    finalizingInvitation.current = false;
    setClearDraftOpen(false);
    showToast("Employee draft cleared.");
    window.scrollTo(0, 0);
  }
  function next() {
    if (step < 3) setValidationAttempted(true);
    if (step === 0 && phoneError(record.phone, record.country)) return;
    if (step === 0 && requiredDetails.length) return;
    if (step === 0 && !workEmailValid) return;
    if (step === 1 && workMissing.length) return;
    if (step === 2) {
      const types = [...documentTypes, ...(record.country === "UK" ? ["UKVI compliance evidence"] : [])];
      const uploaded = [...(record.employeeDocuments ?? []), ...(record.rightToWorkDocuments ?? [])];
      const missing = types.filter(type => !uploaded.some(doc => doc.type === type && doc.file));
      if (missing.length) return;
    }
    setError(""); setValidationAttempted(false); setStep(current => Math.min(current + 1, 3)); window.scrollTo(0, 0);
  }
  async function finish() {
    if (finalizingInvitation.current) return;
    if (!/^HR-DR-S[0-9]{4}$/.test(record.employeeId.trim())) { setError("Employee ID must be HR-DR-S followed by exactly four digits."); setStep(0); return; }
    if (requiredDetails.length) { setStep(0); setValidationAttempted(true); return; }
    if (workMissing.length) { setStep(1); setValidationAttempted(true); return; }
    if (phoneError(record.phone, record.country)) { setStep(0); setValidationAttempted(true); return; }
    if (!workEmailValid) { setStep(0); setValidationAttempted(true); return; }
    const selectedPolicy = matchingPolicies(record, policies)[0];
    if ((onboarding.accountAccess === "Super Admin" || onboarding.accountAccess === "Admin") && role !== "super-admin") { setError("Only a Super Admin can grant Admin or Super Admin access."); return; }
    const selectedDocuments = [...(record.employeeDocuments ?? []), ...(record.rightToWorkDocuments ?? [])]
      .filter(doc => record.category === "Employee" || doc.type.trim().toLowerCase() !== "experience certificate");
    const requiredTypes = [...documentTypes, ...(record.country === "UK" ? ["UKVI compliance evidence"] : [])];
    const missingDocuments = requiredTypes.filter(type => !selectedDocuments.some(doc => doc.type === type && doc.file));
    if (missingDocuments.length) { setStep(2); setValidationAttempted(true); return; }
    for (const doc of selectedDocuments) {
      if (!doc.file) { setError(`Select the PDF for ${doc.type} again.`); setStep(2); return; }
      const fileError = validatePdf(doc.file);
      if (fileError) { setError(`${doc.type}: ${fileError}`); setStep(2); return; }
    }
    if (profilePhoto && profilePhoto.size > 4 * 1024 * 1024) { setError("The profile photo exceeds the 4 MB upload limit."); setStep(0); return; }
    if (profilePhoto && !["image/jpeg", "image/png", "image/webp"].includes(profilePhoto.type)) { setError("Profile photos must be JPEG, PNG or WebP."); setStep(0); return; }
    const documentManifest = selectedDocuments.map(doc => ({ type: doc.type, name: doc.file!.name, content_type: doc.file!.type, size: doc.file!.size }));
    finalizingInvitation.current = true;
    setSaving(true); setError("");
    try {
      await checkDuplicateDocuments(selectedDocuments);
    } catch (cause) {
      finalizingInvitation.current = false;
      setSaving(false);
      setStep(2);
      setError(cause instanceof Error ? cause.message : "Unable to check the selected documents.");
      return;
    }
    writes.current = writes.current.catch(() => {}).then(() => writeDraft(storageKey, { record, step, createdUser, profilePhoto, requestId }));
    void writes.current.catch(() => {});
    onInvitationProgress?.(`Sending invitation to ${record.workEmail}…`, true);
    onInvitationStart(storageKey);
    let user = createdUser;
    let storageWarning = false;
    try {
      for (const doc of selectedDocuments) {
        if (await doc.file!.slice(0, 5).text() !== "%PDF-") throw new Error(`${doc.type} is not a valid PDF file. Open the saved draft and select it again.`);
      }
      if (!user) {
        setProgress("Sending invitation email…");
        const result = await userApi<{ user: CreatedUser }>("/user/create-user", { method: "POST", body: JSON.stringify({ username: record.workEmail.trim(), employee_id: record.employeeId.trim(), request_id: requestId, account_access: onboarding.accountAccess, documents: documentManifest, details: {
          legal_name: record.legalName.trim(), date_of_birth: record.dateOfBirth, start_date: record.startDate,
          country: record.country, entity: record.entity || null, category: record.category, experience_months: record.category === "Employee" && record.hrFields.experienceMonths ? Number(record.hrFields.experienceMonths) : null, work_pattern: record.category === "Employee" ? null : record.workPattern || null,
          department: record.department, job_title: record.jobTitle, work_city: record.workCity || null, work_location_country: record.workLocationCountry.trim(), work_region: record.workRegion || null,
          personal_email: record.personalEmail || null, phone: record.phone, residential_address: record.address,
          residence_country: record.residenceCountry, residence_region: record.residenceRegion, postal_code: record.postalCode,
          emergency_contact_name: record.emergencyName || null, emergency_contact_relationship: record.emergencyRelationship || null, emergency_contact_phone: record.emergencyPhone || null,
          extension: record.hrFields.extension || null, seating: record.hrFields.seating || null, about_me: record.hrFields.aboutMe || null,
          location_type: onboarding.locationType, designation: onboarding.designation, working_schedule: onboarding.workingSchedule, leave_policy: record.hrFields.leavePolicy,
          holiday_policy: record.hrFields.holidayPolicy, notice_period_applicability: record.hrFields.noticePeriodApplicability,
          notice_period_months: record.hrFields.noticePeriodMonths ? Number(record.hrFields.noticePeriodMonths) : null,
          probation_applicability: record.hrFields.probationPeriodApplicability,
          probation_months: record.hrFields.probationPeriodMonths ? Number(record.hrFields.probationPeriodMonths) : null,
          uk_compliance_applicability: record.country === "UK" ? record.hrFields.ukComplianceApplicability : null, policy_id: selectedPolicy?.id ?? null,
          editable_profile_fields: onboarding.editableProfileFields, document_access: onboarding.documentAccess,
          custom_document_types: record.customDocumentTypes ?? [], ...hrFieldsToUser(record.hrFields),
        } }) });
        user = result.user;
        setCreatedUser(user);
        writes.current = writes.current.catch(() => {}).then(() => writeDraft(storageKey, { record, step, createdUser: result.user, profilePhoto, requestId }));
        try { await writes.current; } catch { storageWarning = true; }
      }
      if (!["Sent", "Accepted"].includes(user.invitation_status ?? "")) throw new Error("The invitation was not confirmed as sent.");

      // Keep pending files separately so a new employee starts with a fresh draft.
      finalizingInvitation.current = true;
      writes.current = writes.current.catch(() => {}).then(async () => {
        await writeDraft(`${storageKey}:invited:${user!.user_id}`, { record, step, createdUser: user, profilePhoto, requestId });
        await deleteDraft(storageKey);
      });
      try { await writes.current; } catch { storageWarning = true; }
      const id = user.employee_id;
      const saved = { ...record, id, onboarding: { ...onboarding, started: true, policy: selectedPolicy?.id ?? "", invitation: { status: "Sent" as const, recipient: record.workEmail, sentAt: new Date().toISOString(), history: [] } } };
      setDrafts(current => current.some(item => item.id === id) ? current.map(item => item.id === id ? saved : item) : [...current, saved]);
      const accessPermissions = [...new Set(["Employee", ...(onboarding.accountAccess === "Employee" ? [] : [onboarding.accountAccess]), ...(onboarding.designation === "Employee" ? [] : [onboarding.designation])])];
      onEmployeeAccessChange?.(record.legalName, { accountAccess: onboarding.accountAccess, designation: onboarding.designation, accessPermissions, documentAccess: onboarding.documentAccess, editableProfileFields: onboarding.editableProfileFields });
      onProfilePermissionsChange?.(record.legalName, onboarding.editableProfileFields);
      onInvitationSent?.(record.workEmail);
      onInvitationProgress?.("Invitation sent. Saving the employee documents…", true);
      closedAfterInvite.current = true;
      setFinished(true);

      if (profilePhoto) {
        if (!closedAfterInvite.current) setProgress("Uploading profile photo…");
        const photoBytes = new Uint8Array(await profilePhoto.arrayBuffer());
        let photoBinary = "";
        for (let index = 0; index < photoBytes.length; index += 8192) photoBinary += String.fromCharCode(...photoBytes.subarray(index, index + 8192));
        const photo = await userApi<{ document_id: string }>("/documents", { method: "POST", body: JSON.stringify({ user_id: user.user_id, document_type: "Profile photo", name: profilePhoto.name, content_type: profilePhoto.type, content_base64: btoa(photoBinary) }) });
        await userApi(`/user/${encodeURIComponent(user.user_id)}/details`, { method: "PATCH", body: JSON.stringify({ profile_photo_ref: photo.document_id, profile_photo_name: profilePhoto.name }) });
      }
      const existingDocuments = await userApi<{ documents: { type: string; name: string }[] }>(`/documents/${encodeURIComponent(user.user_id)}`);
      const alreadyUploaded = new Set(existingDocuments.documents.map(doc => `${doc.type.toLowerCase()}\\0${doc.name}`));
      for (const doc of selectedDocuments) {
        if (alreadyUploaded.has(`${doc.type.toLowerCase()}\\0${doc.file!.name}`)) continue;
        if (!closedAfterInvite.current) setProgress(`Uploading ${doc.type}…`);
        await uploadDocument(user.user_id, doc.type, doc.file!);
      }
      if (!closedAfterInvite.current) setProgress("Completing onboarding…");
      await userApi(`/user/${encodeURIComponent(user.user_id)}/complete-onboarding`, { method: "POST" });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : "Unable to complete onboarding.";
      if (closedAfterInvite.current) {
        onInvitationProgress?.(`Invitation sent, but document saving failed: ${detail}. Check the employee's documents in their profile.`, false);
        return;
      }
      finalizingInvitation.current = false;
      const message = user?.invitation_status === "Sent"
        ? `Invitation sent, but employee documents could not be saved: ${detail}`
        : `Invitation could not be confirmed: ${detail} Check Pending invitations before retrying the saved draft.`;
      onInvitationProgress?.(message, false);
      return;
    }
    onInvitationProgress?.(storageWarning ? "Account saved, but this browser could not clear the saved draft." : "Invitation sent and employee documents saved.", false);
    writes.current = writes.current.catch(() => {}).then(() => deleteDraft(`${storageKey}:invited:${user!.user_id}`));
    try { await writes.current; } catch { /* The next opening checks the saved invitation before restoring a draft. */ }
  }
  if (!draftLoaded) return <p>Loading onboarding draft…</p>;
  return <section className="employee-drafts employee-wizard" aria-labelledby="wizard-title">
    {storageError && <p className="form-error" role="alert">{storageError}</p>}
    <header className="drafts-heading"><div><h1 id="wizard-title">Add Employee</h1></div></header>
    {finished ? <section className="draft-form"><h2>Invitation sent</h2><p>{record.legalName} · {record.workEmail}</p></section> : <>
    <ol className="wizard-steps" aria-label="Onboarding sections">{steps.map((label, index) => <li key={label} className={index === step ? "is-current" : ""}><button type="button" aria-current={index === step ? "step" : undefined} disabled={saving || !!createdUser} onClick={() => { setError(""); setValidationAttempted(false); setStep(index); window.scrollTo(0, 0); }}><span aria-hidden="true">{index + 1}</span>{label}</button></li>)}</ol>
    <section className="draft-form wizard-panel">
      <header className="wizard-heading"><div><h2>{steps[step]}</h2></div>{step < 2 && <span className="wizard-required-key"><span aria-hidden="true">*</span> Required</span>}</header>
      {step === 0 && <div className="wizard-sections"><section><h3>{employeeDetailSections[0]}</h3><div className="draft-fields draft-two-col">
        <EmployeeIdField value={record.employeeId ?? ""} onChange={value => update("employeeId", value)} />
        <TextField label="Legal full name" requirement="*" value={record.legalName} onChange={value => update("legalName", value)} showValidation={validationAttempted} />
        <TextField label="Work email" requirement="*" type="email" value={record.workEmail} onChange={value => update("workEmail", value)} showValidation={validationAttempted} validationMessage={workEmailValidation} />
        <TextField label="Date of birth" requirement="*" type="date" value={record.dateOfBirth} onChange={value => update("dateOfBirth", value)} showValidation={validationAttempted} />
        <TextField label="Joining date" requirement="*" type="date" value={record.startDate} onChange={value => update("startDate", value)} showValidation={validationAttempted} />
        <SelectField label="Country of employment" requirement="*" value={record.country} onChange={value => { const country = value as Draft["country"]; if (record.country && country !== record.country && record.phone.trim()) { setPhoneCountryChanged(true); setPhoneCountryNotice("Country changed. Enter the phone number for the selected country."); } const entity = legalEntities.find(item => item.country === "Both" || item.country === country)?.name ?? ""; setRecord(current => ({ ...current, country, entity, phone: current.country && country !== current.country ? "" : current.phone, workRegion: "", hrFields: Object.fromEntries(Object.entries(current.hrFields).filter(([key]) => !countryFieldKeys.has(key) && key !== "ukComplianceApplicability")), onboarding: { ...(current.onboarding ?? newOnboarding()), policy: "" } })); }} options={["India", "UK"]} placeholder="Choose country" showValidation={validationAttempted} />
        <TextField label="Work location" requirement="*" value={record.workLocationCountry ?? ""} placeholder="Enter work location" onChange={value => update("workLocationCountry", value)} showValidation={validationAttempted} />
        {record.country && <SelectField label="State / region of employment" requirement="*" value={record.workRegion} options={record.country === "India" ? indianStates : ukRegions} placeholder="Choose state / region" onChange={value => update("workRegion", value)} showValidation={validationAttempted} />}
      </div></section><section><h3>{employeeDetailSections[1]}</h3><div className="draft-fields draft-two-col">
        <TextField label="Personal email" type="email" value={record.personalEmail} onChange={value => update("personalEmail", value)} />
        <label className="draft-input-field"><span>Phone number <small className="draft-requirement">*</small></span><PhoneInput country={record.country} value={record.phone} onChange={value => { update("phone", value); setPhoneCountryNotice(""); }} invalid={(validationAttempted || phoneCountryChanged) && Boolean(phoneError(record.phone, record.country))} />{phoneCountryNotice && <small className="field-error" role="alert">{phoneCountryNotice}</small>}{(validationAttempted || phoneCountryChanged) && record.phone.trim() && phoneError(record.phone, record.country) && <small className="field-error" role="alert">{phoneError(record.phone, record.country)}</small>}</label>
        <TextField label="Residential address" requirement="*" value={record.address} onChange={value => update("address", value)} multiline showValidation={validationAttempted} />
        <SelectField label="Country of residence" requirement="*" value={record.residenceCountry} options={["India", "UK", "Other"]} placeholder="Choose country" onChange={value => setRecord(current => ({ ...current, residenceCountry: value as Draft["residenceCountry"], residenceRegion: "", postalCode: "" }))} showValidation={validationAttempted} />
        {record.residenceCountry === "India" || record.residenceCountry === "UK" ? <SelectField label="State / region" requirement="*" value={record.residenceRegion} options={record.residenceCountry === "India" ? indianStates : ukRegions} placeholder="Choose state / region" onChange={value => update("residenceRegion", value)} showValidation={validationAttempted} /> : <TextField label="State / region" requirement="*" value={record.residenceRegion} onChange={value => update("residenceRegion", value)} showValidation={validationAttempted} />}
        <TextField label={record.residenceCountry === "UK" ? "Postcode" : record.residenceCountry === "India" ? "PIN code" : "Postal code"} requirement="*" value={record.postalCode} onChange={value => update("postalCode", value)} showValidation={validationAttempted} />
      </div></section><section><h3>{employeeDetailSections[2]}</h3><div className="draft-fields draft-two-col">{personalFields.map(field => <HrFieldInput key={field.key} field={field} requiredStar showValidation={validationAttempted} value={record.hrFields[field.key] ?? ""} onChange={value => updateHr(field.key, value)} onFileChange={field.key === "profilePhoto" ? setProfilePhoto : undefined} />)}</div></section></div>}
      {step === 1 && <div className="wizard-sections"><section><h3>{employeeWorkSetupSections[0]}</h3><div className="draft-fields draft-two-col">
        <SelectField label="Worker category" requirement="*" value={record.category} options={["Employee", "Consultant", "Intern"]} placeholder="Choose worker category" onChange={value => setRecord(current => ({ ...current, category: value as Draft["category"], workPattern: value === "Employee" ? "" : current.workPattern, hrFields: { ...current.hrFields, experienceMonths: value === "Employee" ? current.hrFields.experienceMonths ?? "" : "", contractType: value === "Consultant" ? current.workPattern : "" } }))} showValidation={validationAttempted} />
        {record.category === "Employee" && <ExperienceField value={record.hrFields.experienceMonths ?? ""} onChange={value => updateHr("experienceMonths", value)} />}
        {(record.category === "Consultant" || record.category === "Intern") && <SelectField label={record.category === "Consultant" ? "Contract type" : "Work pattern"} requirement="*" value={record.workPattern} options={record.category === "Consultant" ? consultantContractTypes : workPatterns} placeholder={record.category === "Consultant" ? "Choose contract type" : "Choose work pattern"} onChange={value => setRecord(current => ({ ...current, workPattern: value as Draft["workPattern"], hrFields: { ...current.hrFields, contractType: current.category === "Consultant" ? value : "" } }))} showValidation={validationAttempted} />}
        <SelectField label="Department" requirement="*" value={record.department} options={departments} placeholder="Choose department" onChange={value => update("department", value)} showValidation={validationAttempted} />
        <TextField label="Job title" requirement="*" value={record.jobTitle} onChange={value => update("jobTitle", value)} showValidation={validationAttempted} />
        <SelectField label="Work location type" requirement="*" value={onboarding.locationType} options={["Office", "Hybrid", "Remote"]} placeholder="Choose location type" onChange={value => updateWork("locationType", value)} showValidation={validationAttempted} />
        <SelectField label="Working schedule" requirement="*" value={onboarding.workingSchedule ?? ""} options={["India", "UK"]} placeholder="Choose working schedule" onChange={value => updateWork("workingSchedule", value as Onboarding["workingSchedule"])} showValidation={validationAttempted} />
        <SelectField label="Account access" requirement="*" value={onboarding.accountAccess} options={role === "super-admin" ? ["Employee", "Admin", "Super Admin"] : ["Employee"]} placeholder="Choose account access" onChange={value => updateWork("accountAccess", value as Onboarding["accountAccess"])} showValidation={validationAttempted} />
        <SelectField label="Role access" requirement="*" value={onboarding.designation} options={["Employee", "Manager", "Leadership Team"]} placeholder="Choose role access" onChange={value => updateWork("designation", value as Onboarding["designation"])} showValidation={validationAttempted} />
      </div></section><section><h3>{employeeWorkSetupSections[1]}</h3><div className="draft-fields draft-two-col">
        <SelectField label="Leave policy" requirement="*" value={record.hrFields.leavePolicy ?? ""} options={leavePolicyOptions} placeholder="Choose leave policy" onChange={value => updateHr("leavePolicy", value)} showValidation={validationAttempted} />
        <SelectField label="Holiday policy" requirement="*" value={record.hrFields.holidayPolicy ?? ""} options={holidayPolicyOptions} placeholder="Choose holiday policy" onChange={value => updateHr("holidayPolicy", value)} showValidation={validationAttempted} />
        <SelectField label="Notice period" requirement="*" value={record.hrFields.noticePeriodApplicability ?? ""} options={policyApplicabilityOptions} placeholder="Choose" onChange={value => { updateHr("noticePeriodApplicability", value); if (value === "Do not apply") updateHr("noticePeriodMonths", ""); }} showValidation={validationAttempted} />
        {record.hrFields.noticePeriodApplicability === "Apply" && <SelectField label="Notice period (months)" requirement="*" value={record.hrFields.noticePeriodMonths ?? ""} options={periodMonthOptions} placeholder="Choose months" onChange={value => updateHr("noticePeriodMonths", value)} showValidation={validationAttempted} />}
        <SelectField label="Probation" requirement="*" value={record.hrFields.probationPeriodApplicability ?? ""} options={policyApplicabilityOptions} placeholder="Choose" onChange={value => { updateHr("probationPeriodApplicability", value); if (value === "Do not apply") updateHr("probationPeriodMonths", ""); }} showValidation={validationAttempted} />
        {record.hrFields.probationPeriodApplicability === "Apply" && <SelectField label="Probation period (months)" requirement="*" value={record.hrFields.probationPeriodMonths ?? ""} options={periodMonthOptions} placeholder="Choose months" onChange={value => updateHr("probationPeriodMonths", value)} showValidation={validationAttempted} />}
        {record.country === "UK" && <SelectField label="UK compliance policy" requirement="*" value={record.hrFields.ukComplianceApplicability ?? ""} options={policyApplicabilityOptions} placeholder="Choose" onChange={value => updateHr("ukComplianceApplicability", value)} showValidation={validationAttempted} />}
      </div></section></div>}
      {step === 2 && <EmployeeDocumentFields category={record.category} country={record.country} documents={record.employeeDocuments ?? []} rightToWorkDocuments={record.rightToWorkDocuments ?? []} customTypes={record.customDocumentTypes ?? []} invalidTypes={validationAttempted ? [...documentTypes, ...(record.country === "UK" ? ["UKVI compliance evidence"] : [])].filter(type => ![...(record.employeeDocuments ?? []), ...(record.rightToWorkDocuments ?? [])].some(doc => doc.type === type && doc.file)) : []} onDocumentsChange={documents => update("employeeDocuments", documents)} onRightToWorkDocumentsChange={documents => update("rightToWorkDocuments", documents)} onCustomTypesChange={customDocumentTypes => update("customDocumentTypes", customDocumentTypes)} />}
      {step === 3 && <div className="wizard-review"><section><h3>Employee details</h3><dl>{[["Employee ID", record.employeeId], ["Legal full name", record.legalName], ["Work email", record.workEmail], ["Date of birth", record.dateOfBirth], ["Joining date", record.startDate], ["Country of employment", record.country], ["Work location", record.workLocationCountry], ["Personal email", record.personalEmail], ["Phone number", record.phone], ["Residential address", record.address], ["Country of residence", record.residenceCountry], ["State / region", record.residenceRegion], ["Postal code", record.postalCode], ...personalFields.map(field => [field.label, record.hrFields[field.key]])].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><button type="button" className="wizard-edit" onClick={() => setStep(0)}>Edit employee details</button></section><section><h3>Work setup</h3><dl>{[["Worker category", record.category], ...(record.category === "Employee" ? [["Experience", formatExperience(record.hrFields.experienceMonths ?? "")]] : []), ...(record.category === "Consultant" || record.category === "Intern" ? [[record.category === "Consultant" ? "Contract type" : "Work pattern", record.workPattern]] : []), ["Department", record.department], ["Job title", record.jobTitle], ...(record.country ? [["State / region of employment", record.workRegion]] : []), ["Work location type", onboarding.locationType], ["Working schedule", onboarding.workingSchedule], ["Account access", onboarding.accountAccess], ["Role access", onboarding.designation], ["Leave policy", record.hrFields.leavePolicy], ["Holiday policy", record.hrFields.holidayPolicy], ["Notice period", record.hrFields.noticePeriodApplicability === "Apply" ? `Apply · ${record.hrFields.noticePeriodMonths || "Not set"} months` : record.hrFields.noticePeriodApplicability], ["Probation", record.hrFields.probationPeriodApplicability === "Apply" ? `Apply · ${record.hrFields.probationPeriodMonths || "Not set"} months` : record.hrFields.probationPeriodApplicability], ...(record.country === "UK" ? [["UK compliance policy", record.hrFields.ukComplianceApplicability]] : [])].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>)}</dl><button type="button" className="wizard-edit" onClick={() => setStep(1)}>Edit work setup</button></section><section><h3>Documents</h3><dl>{documentTypes.map(type => <div key={type}><dt>{type}</dt><dd>{record.employeeDocuments?.find(doc => doc.type === type)?.name ?? "Not uploaded"}</dd></div>)}{record.country === "UK" && <div><dt>UKVI compliance evidence</dt><dd>{record.rightToWorkDocuments?.find(doc => doc.type === "UKVI compliance evidence")?.name ?? "Not uploaded"}</dd></div>}</dl><button type="button" className="wizard-edit" onClick={() => setStep(2)}>Edit documents</button></section><section><h3>Invitation</h3><p>Work email: <strong>{record.workEmail}</strong></p>{!workEmailValid && <p className="field-error" role="alert">{workEmailValidation || `Use a @${companyDomain} work email.`} Edit employee details to continue.</p>}<p>The invitation will be sent after you confirm.</p></section></div>}
      {error && <p className="draft-error" role="alert">{error}</p>}
      {saving && <p role="status">{progress}</p>}
      <footer className="draft-form-actions"><button className="button button-secondary" type="button" disabled={saving || !!createdUser} onClick={() => setClearDraftOpen(true)}>Cancel</button>{step < 3 ? <button className="button button-primary" type="button" onClick={next}>Continue</button> : <button className="button button-primary" type="button" disabled={saving || !workEmailValid} onClick={finish}>{saving ? "Sending…" : "Send invitation"}</button>}</footer>
    </section></>}
    <dialog ref={clearDraftDialog} className="draft-clear-dialog" aria-labelledby="clear-draft-title" aria-describedby="clear-draft-description" onCancel={event => { event.preventDefault(); setClearDraftOpen(false); }} onClick={event => { if (event.target === clearDraftDialog.current) setClearDraftOpen(false); }}>
      <h2 id="clear-draft-title">Clear this draft?</h2>
      <p id="clear-draft-description">All entered fields and uploaded files will be deleted. You’ll stay on Add employee with a blank form.</p>
      {storageError && <p className="draft-error" role="alert">{storageError}</p>}
      <div className="draft-clear-actions"><button autoFocus className="button button-secondary" type="button" onClick={() => setClearDraftOpen(false)}>Keep draft</button><button className="button button-primary" type="button" disabled={saving || !!createdUser} onClick={() => void clearCurrentDraft()}>Clear draft</button></div>
    </dialog>
  </section>;
}

function Requirement({ value }: { value?: string }) {
  return value ? <small className="draft-requirement">{value}</small> : null;
}

export function TextField({ id, label, value, onChange, type = "text", autoComplete, placeholder, disabled = false, requirement, help, min, required = false, multiline = false, showValidation = false, validationMessage = "" }: { id?: string; label: string; value: string; onChange: (value: string) => void; type?: string; autoComplete?: string; placeholder?: string; disabled?: boolean; requirement?: string; help?: string; min?: string; required?: boolean; multiline?: boolean; showValidation?: boolean; validationMessage?: string }) {
  const invalid = Boolean(validationMessage) || (showValidation && (required || requirement === "*") && !value.trim());
  const invalidProps = { "aria-invalid": invalid || undefined };
  return <label className={`draft-input-field ${multiline ? "draft-span-two" : ""}`}><span>{label}<Requirement value={requirement} /></span>{multiline ? <textarea {...invalidProps} id={id} rows={2} value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} disabled={disabled} required={required} /> : type === "date" ? <DateInput {...invalidProps} id={id} value={value} onChange={onChange} disabled={disabled} min={min} required={required} /> : <input {...invalidProps} id={id} type={type} value={value} onChange={event => onChange(event.target.value)} autoComplete={autoComplete} placeholder={placeholder} disabled={disabled} min={min} required={required} />}{validationMessage && <small className="field-error" role="alert">{validationMessage}</small>}{help && <small>{help}</small>}</label>;
}

export function SelectField({ id, label, value, onChange, options, placeholder, help, disabled = false, requirement, required = false, showValidation = false }: { id?: string; label: string; value: string; onChange: (value: string) => void; options: string[]; placeholder: string; help?: string; disabled?: boolean; requirement?: string; required?: boolean; showValidation?: boolean }) {
  const invalid = showValidation && (required || requirement === "*") && !value.trim();
  return <label className="draft-input-field"><span>{label}<Requirement value={requirement} /></span><select id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled} required={required} aria-invalid={invalid || undefined}><option value="">{placeholder}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}</select>{help && <small>{help}</small>}</label>;
}

export function HrFieldInput({ field, value, onChange, onFileChange, allowReadOnlyEdit = false, disabled: externallyDisabled = false, requiredStar = false, showValidation = false }: { field: HrField; value: string; onChange: (value: string) => void; onFileChange?: (file: File | null) => void; allowReadOnlyEdit?: boolean; disabled?: boolean; requiredStar?: boolean; showValidation?: boolean }) {
  const isRequired = field.status === "Required";
  const tag = field.status === "Required" ? "Required" : field.status === "Conditional" ? "Conditional" : "Recommended";
  const id = `hr-${field.key}`;
  const disabled = externallyDisabled || Boolean(field.readOnly && !allowReadOnlyEdit);
  const invalid = showValidation && requiredStar && isRequired && !value.trim();
  const invalidProps = { "aria-invalid": invalid || undefined };
  return <label className="draft-input-field hr-field-input"><span>{field.label}{requiredStar ? isRequired && <b className="wizard-asterisk" aria-label="required"> *</b> : <small className={`hr-field-tag is-${field.status.toLowerCase()}`}>{tag}</small>}</span>
    {field.type === "select" ? <select {...invalidProps} id={id} value={value} onChange={event => onChange(event.target.value)} disabled={disabled}><option value="">Choose {field.label.toLowerCase()}</option>{(field.options ?? []).map(option => <option key={option} value={option}>{option}</option>)}</select> : field.type === "textarea" ? <textarea {...invalidProps} id={id} value={value} onChange={event => onChange(event.target.value)} rows={3} disabled={disabled} /> : field.type === "file" ? <><input {...invalidProps} id={id} type="file" accept={field.key === "profilePhoto" ? "image/jpeg,image/png,image/webp" : undefined} onChange={event => { const file = event.target.files?.[0] ?? null; onChange(file?.name ?? ""); onFileChange?.(file); }} disabled={disabled} />{value && <small>Current file: {value}</small>}</> : field.type === "date" ? <DateInput {...invalidProps} id={id} value={value} onChange={onChange} disabled={disabled} /> : <input {...invalidProps} id={id} type={field.type ?? "text"} value={value} onChange={event => onChange(event.target.value)} min={field.type === "number" ? "0" : undefined} disabled={disabled} />}
    {field.help && <small>{field.help}</small>}{field.readOnly && !allowReadOnlyEdit && <small>Only HR and Admin can update this check result.</small>}{!isRequired && field.status === "Conditional" && !allowReadOnlyEdit && <small>Complete this field if it applies.</small>}
  </label>;
}
