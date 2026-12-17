import { EmployeeIdField } from "./employee-id-field";
import { ProfileCompletionIndicator } from "@/components/profile-completion";
import { PhoneInput } from "@/components/phone-input";
import { showToast } from "@/components/toast";
import { phoneError } from "@/lib/phone";
import { DateInput } from "@/components/date-input";
import { CareerDetails, dependentError, hasInvalidWorkDates, type Career } from "@/features/profile/career-details";

import { useEffect, useMemo, useRef, useState } from "react";
import { useVisibleRefresh } from "@/lib/use-visible-refresh";
import { Icon } from "@/components/icon";
import { ProfileAvatar, notifyProfilePhotoChanged } from "@/components/profile-avatar";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { EmployeeDrafts, HrFieldInput, SelectField, TextField, type Draft, type EmployeePreviewRecord } from "@/features/people/employee-drafts";
import { EmployeeDocumentFields } from "@/features/people/employee-document-fields";
import { employeeDetailSections, employeeFormSteps, employeeUkviDocumentType, employeeWorkSetupSections, getEmployeeDocumentTypes } from "@/features/people/employee-form-schema";
import { EmployeeDocumentUpload, type EmployeeDocument, type EmployeeDocumentRecord, type EmployeeDocumentRequest } from "@/features/people/employee-documents";
import { useWorkspaceBack } from "@/components/workspace-back";
import { profileEditableFields, type EmployeeAccessSettings, type ProfileEditableField } from "@/features/people/profile-fields";
import { adminDocumentTypes, commonHrFields, consultantContractTypes, holidayPolicyOptions, indiaHrFields, indianStates, leavePolicyOptions, onboardingCountryFields, periodMonthOptions, policyApplicabilityOptions, ukHrFields, ukRightToWorkFields, ukRegions, workPatterns } from "@/features/people/hrms-fields";
import type { EmploymentPolicy, LegalEntity } from "@/features/people/employment-config";
import type { PersonalDetails, ProfileChangeRequest, ProfileUpdateNotice } from "@/features/profile/profile-data";
import { rightToWorkFollowUpDue } from "@/features/people/right-to-work";
import { Modal } from "@/components/modal";
import { userApi } from "@/lib/user-api";
import { hrFieldsFromUser, hrFieldsToUser } from "@/features/people/user-fields";
import { checkDuplicateDocuments, uploadDocument } from "@/features/people/upload-document";
import { ExperienceField, formatExperience } from "@/features/people/experience-field";
import { deleteDraft } from "@/features/people/onboarding-draft-storage";
import { PendingInvitations } from "@/features/people/pending-invitations";

type Person = {
  id: string;
  hasPhoto?: boolean;
  email: string;
  name: string;
  title: string;
  department: string;
  team: string;
  designation: "Employee" | "Manager" | "Leadership Team";
  accountAccess?: "Employee" | "Admin" | "Super Admin" | "HR" | "Compliance";
};

type EmployeeDetails = {
  employeeId: string;
  career?: Career;
  editableProfileFields?: ProfileEditableField[];
  country: string;
  workingSchedule?: string;
  entity?: string;
  workEmail?: string;
  category: string;
  status: string;
  invitationStatus?: string;
  startDate: string;
  workPattern: string;
  workCity?: string;
  workRegion?: string;
  workLocationCountry?: string;
  locationType?: string;
  location: string;
  manager?: string;
  projectApprovers?: string[];
  projectMemberships?: string[];
  policy: string;
  lifecycleStatus?: string;
  hrFields?: Record<string, string>;
  dateOfBirth?: string;
  personalEmail?: string;
  phone?: string;
  residentialAddress?: string;
  residenceCountry?: string;
  residenceRegion?: string;
  postalCode?: string;
  emergencyContactName?: string;
  emergencyContactRelationship?: string;
  emergencyContactPhone?: string;
  documents: { name: string; status: string }[];
  accountAccess?: "Employee" | "Admin" | "Super Admin" | "HR" | "Compliance";
  documentAccess?: string[];
  accessPermissions?: string[];
  employeeDocuments?: EmployeeDocument[];
  rightToWorkDocuments?: EmployeeDocument[];
  customDocumentTypes?: string[];
  rightToWorkAudit?: { id: string; date: string; checkedBy: string; method: string; outcome: string; status: string }[];
  documentRequests?: EmployeeDocumentRequest[];
  activity: { event: string; date: string }[];
};

const people: Person[] = [];

const departments = ["Consultants", "Design Team", "Development and Operations Team", "Development Team", "Finance", "Management Team", "Marketing Team", "Operations Team", "Sales Team", "Testing Team"];

const employeeDetails: Record<string, EmployeeDetails> = {};

const removedUkEditFields = new Set([
  "ukWorkerStatus", "ukContactHistory", "holidayYearStart", "holidayEntitlement", "holidayAccrualMethod", "absenceRules",
  "sspAssessmentStatus", "pensionAssessmentStatus", "pensionAssessmentDate", "pensionNotices", "pensionRecords",
  "rtwCheckMethod", "rtwCheckDate", "rtwCheckOutcome", "rtwIdentityMatch", "rtwCheckedBy", "rtwPermissionCategory", "rtwRestrictions", "rtwComplianceStatus",
]);

function requiredProfileFields(person: Person, details: EmployeeDetails) {
  const employee = [details.employeeId, person.name, details.workEmail, details.dateOfBirth, details.startDate, details.country, details.workLocationCountry ?? details.country, details.workRegion, details.phone, details.residentialAddress, details.residenceCountry, details.residenceRegion, details.postalCode];
  const work = [details.category, ...(["Consultant", "Intern"].some(category => details.category.startsWith(category)) ? [details.workPattern] : []), person.department, person.title, details.locationType ?? details.hrFields?.locationType, details.accountAccess ?? "Employee", person.designation, details.hrFields?.leavePolicy, details.hrFields?.holidayPolicy, details.hrFields?.noticePeriodApplicability, ...(details.hrFields?.noticePeriodApplicability === "Apply" ? [details.hrFields?.noticePeriodMonths] : []), details.hrFields?.probationPeriodApplicability, ...(details.hrFields?.probationPeriodApplicability === "Apply" ? [details.hrFields?.probationPeriodMonths] : []), ...(details.country === "UK" ? [details.hrFields?.ukComplianceApplicability] : [])];
  return { employee, work };
}

function ProfileCompletion({ person, details, includeDocuments }: { person: Person; details: EmployeeDetails; includeDocuments: boolean }) {
  const { employee, work } = requiredProfileFields(person, details);
  const hrFields = details.hrFields ?? {};
  const additionalFields = onboardingCountryFields(details.country, details.country === "UK", hrFields).filter(field => !removedUkEditFields.has(field.key))
    .filter(field => !["extension", "seating", "indiaIdentityType", "indiaIdentityReference", "actualStartDate", "educationExperience", "team", "assetReceipt", "policyVersion"].includes(field.key))
    .map(field => hrFields[field.key] || (hrFields[`${field.key}Applicability`] === "Not applicable" ? "Not applicable" : ""));
  const workExperience = details.career?.work_experience.length ? details.career.work_experience : [{ company_name: "", job_title: "", from_date: "", to_date: "", job_description: "" }];
  const education = details.career?.education.length ? details.career.education : [{ university_name: "", degree_or_diploma: "", field_of_study: "", date_of_completion: "" }];
  const dependents = details.career?.dependents?.length ? details.career.dependents : [{ name: "", relationship: "", phone_number: "" }];
  const documents = details.employeeDocuments ?? [];
  const documentFields = includeDocuments ? [
    ...getEmployeeDocumentTypes(details.customDocumentTypes, documents.map(document => document.type), details.category).map(type => documents.find(document => document.type.trim().toLowerCase() === type.trim().toLowerCase() && document.status !== "Deleted")?.name),
    ...(details.country === "UK" ? [details.rightToWorkDocuments?.find(document => document.type.trim().toLowerCase() === employeeUkviDocumentType.toLowerCase() && document.status !== "Deleted")?.name] : []),
  ] : [];
  const fields = [...employee, ...work, person.team, details.workingSchedule || details.country, details.personalEmail, details.emergencyContactPhone, ...(details.category === "Employee" ? [hrFields.experienceMonths] : []), ...additionalFields,
    ...workExperience.flatMap(item => [item.company_name, item.job_title, item.from_date, item.to_date, item.job_description]),
    ...education.flatMap(item => [item.university_name, item.degree_or_diploma, item.field_of_study, item.date_of_completion]), ...dependents.flatMap(item => [item.name, item.relationship, item.phone_number]), ...documentFields];
  const completed = fields.filter(value => Boolean(value?.trim())).length;
  return <ProfileCompletionIndicator completed={completed} total={fields.length} />;
}

export const employeePickerNames = people.map(person => person.name);
export const approverPickerNames = people.filter(person => person.designation === "Manager" || person.designation === "Leadership Team").map(person => person.name);
export const ukEmployeePickerNames = Object.entries(employeeDetails).filter(([, details]) => details.country === "UK").map(([name]) => name);

type Props = {
  active: boolean;
  accountName: string;
  role: PreviewRole;
  eligibleRightToWork: string[];
  rightToWorkReminderDays: string[];
  legalEntities: LegalEntity[];
  policies: EmploymentPolicy[];
  profilePermissions: Record<string, ProfileEditableField[]>;
  employeeAccessByName: Record<string, EmployeeAccessSettings>;
  employeeDocumentsByName: Record<string, EmployeeDocumentRecord>;
  profileDetailsByName: Record<string, PersonalDetails>;
  profileChangeRequests: ProfileChangeRequest[];
  profileUpdateNotices: ProfileUpdateNotice[];
  onReviewProfileChangeRequest: (id: string, approve: boolean) => void;
  onAcknowledgeProfileUpdate: (id: string) => void;
  onProfilePermissionsChange: (name: string, fields: ProfileEditableField[]) => void;
  onEmployeeAccessChange: (name: string, access: EmployeeAccessSettings) => void;
  onProfileDetailsChange: (name: string, details: PersonalDetails) => void;
  onEmployeeCountryChange: (name: string, country: "India" | "UK" | "", previousName?: string) => void;
  onEmployeeDocumentsByNameChange: (name: string, documents: EmployeeDocumentRecord) => void;
};

export function PeopleDirectory({ active, accountName, role, eligibleRightToWork, rightToWorkReminderDays, legalEntities, policies, profilePermissions, employeeAccessByName, employeeDocumentsByName, profileDetailsByName, profileChangeRequests, profileUpdateNotices, onReviewProfileChangeRequest, onAcknowledgeProfileUpdate, onProfilePermissionsChange, onEmployeeAccessChange, onProfileDetailsChange, onEmployeeCountryChange, onEmployeeDocumentsByNameChange }: Props) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: "name" | "title" | "department" | "employeeId" | "status"; ascending: boolean }>({ key: "name", ascending: true });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<Person[]>([]);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [department, setDepartment] = useState("All departments");
    const [designation, setDesignation] = useState("All roles");
  const [directoryPeople, setDirectoryPeople] = useState(people);
  const [directoryDetails, setDirectoryDetails] = useState(employeeDetails);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [directoryRevision, setDirectoryRevision] = useState(0);
  const [directoryError, setDirectoryError] = useState("");
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const [showPending, setShowPending] = useState(false);
  const [onboardingDraftKey, setOnboardingDraftKey] = useState("");
  const [restoreOnboardingDraft, setRestoreOnboardingDraft] = useState(false);
  const [invitationNotice, setInvitationNotice] = useState("");
  const [invitationBusy, setInvitationBusy] = useState(false);
  const refreshRevision = useVisibleRefresh(active && !selectedPerson && !showDrafts && !showPending && !invitationBusy && !deleteBusy && !deleteTargets.length, "/user,/documents");
  const [retryDraftKey, setRetryDraftKey] = useState("");
  const onboardingOpenKey = `ryte-onboarding-open:${accountName}`;
  const onboardingSessionKey = `ryte-onboarding-session:${accountName}`;
  useEffect(() => {
    const savedDraftKey = sessionStorage.getItem(onboardingSessionKey);
    const shouldResume = sessionStorage.getItem(onboardingOpenKey) === "yes" && Boolean(savedDraftKey);
    if (shouldResume && savedDraftKey) {
      setOnboardingDraftKey(savedDraftKey);
      setRestoreOnboardingDraft(true);
      setShowDrafts(true);
      return;
    }
    sessionStorage.removeItem(onboardingSessionKey);
    sessionStorage.setItem(onboardingOpenKey, "no");
    setOnboardingDraftKey("");
    setRestoreOnboardingDraft(false);
    setShowDrafts(false);
    // Remove drafts written by the previous account-wide key; new sessions never read them.
    void deleteDraft(accountName).catch(() => {});
  }, [accountName, onboardingOpenKey, onboardingSessionKey]);
  function startNewEmployee() {
    const previousDraftKey = sessionStorage.getItem(onboardingSessionKey);
    if (previousDraftKey) void deleteDraft(previousDraftKey).catch(() => {});
    void deleteDraft(accountName).catch(() => {});
    const sessionId = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const draftKey = `${accountName}:onboarding:${sessionId}`;
    sessionStorage.setItem(onboardingOpenKey, "yes");
    sessionStorage.setItem(onboardingSessionKey, draftKey);
    setOnboardingDraftKey(draftKey);
    setRestoreOnboardingDraft(false);
    setInvitationNotice("");
    setShowDrafts(true);
  }
  function startInvitation(draftKey: string) {
    setRetryDraftKey(draftKey);
    sessionStorage.setItem(onboardingOpenKey, "no");
    sessionStorage.removeItem(onboardingSessionKey);
    setShowDrafts(false);
  }
  function retryInvitationDraft() {
    sessionStorage.setItem(onboardingSessionKey, retryDraftKey);
    sessionStorage.setItem(onboardingOpenKey, "yes");
    setOnboardingDraftKey(retryDraftKey);
    setRestoreOnboardingDraft(true);
    setShowDrafts(true);
    setInvitationNotice("");
  }
  function closeEmployeeForm() {
    const draftKey = sessionStorage.getItem(onboardingSessionKey);
    if (draftKey) void deleteDraft(draftKey).catch(() => {});
    sessionStorage.removeItem(onboardingSessionKey);
    sessionStorage.setItem(onboardingOpenKey, "no");
    setOnboardingDraftKey("");
    setRestoreOnboardingDraft(false);
    setShowDrafts(false);
  }
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusNameRef = useRef<string | null>(null);
  const canViewAdminDetails = role === "admin" || role === "super-admin" || role === "hr";
  const adminAccount = role === "admin" || role === "super-admin";
  const complianceView = role === "compliance";
  const canReviewProfileChanges = role === "admin" || role === "super-admin" || role === "hr";
  const currentEmail = accountName.trim().toLowerCase();
  const accessiblePeople = directoryPeople.filter(person =>
    (adminAccount || person.email.toLowerCase() !== currentEmail)
    && (canViewAdminDetails || complianceView || directoryDetails[person.id]?.status?.trim().toLowerCase() === "active"));

  function closeProfile() {
    setSelectedPerson(null);
  }
  useWorkspaceBack(() => { if (showPending) setShowPending(false); else closeProfile(); }, showPending || Boolean(selectedPerson), "People", 10);

  useEffect(() => {
    if (selectedPerson || !returnFocusNameRef.current) return;
    triggerRef.current?.focus();
    returnFocusNameRef.current = null;
  }, [selectedPerson]);

  useEffect(() => {
    let active = true;
    async function load() {
      const users: (Record<string, string> & { has_profile_photo?: boolean })[] = [];
      let cursor: string | null = null;
      do {
        const page: { users: (Record<string, string> & { has_profile_photo?: boolean })[]; next_cursor: string | null } = await userApi(`/user/list-users?scope=directory${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);
        users.push(...page.users); cursor = page.next_cursor;
      } while (cursor);
      if (!active) return;
      setDirectoryPeople(users.map(user => ({ id: user.user_id, hasPhoto: user.has_profile_photo, email: user.email || "", name: user.legal_name || user.email || user.employee_id,
        title: user.job_title || "", department: user.department || "", team: user.team || "", accountAccess: user.account_access as Person["accountAccess"],
        designation: (["Manager", "Leadership Team"].includes(user.designation) ? user.designation : "Employee") as Person["designation"] })));
      setDirectoryDetails(current => ({ ...current, ...Object.fromEntries(users.map(user => [user.user_id, { ...(current[user.user_id] ?? { employeeId: user.employee_id, country: user.country || "",
        category: "", startDate: "", workPattern: "", location: "", policy: "", documents: [], activity: [] }), employeeId: user.employee_id, status: user.employment_status || "Active", workPattern: user.work_pattern || current[user.user_id]?.workPattern || "" }])) }));
      setDirectoryError("");
    }
    load().catch(error => { if (active) setDirectoryError(error instanceof Error ? error.message : "Unable to load employees."); });
    return () => { active = false; };
  }, [directoryRevision, refreshRevision]);

  async function openPerson(person: Person, throwOnError = false) {
    if (!canViewAdminDetails) { setSelectedPerson(person); return; }
    try {
      const [result, docs] = await Promise.all([
        userApi<{ employee_id: string; email?: string; account_access: EmployeeDetails["accountAccess"]; employment_status?: string; invitation_status?: string; details: Record<string, unknown> }>(`/user/${encodeURIComponent(person.id)}/details`),
        userApi<{ documents: { document_id: string; type: string; name: string; status: EmployeeDocument["status"]; version: number; uploaded_at: string }[] }>(`/documents/${encodeURIComponent(person.id)}`),
      ]);
      const d = result.details;
      const value = (key: string) => String(d[key] ?? "");
      const documents: EmployeeDocument[] = docs.documents.filter(doc => doc.type !== "Profile photo").map(doc => ({ id: doc.document_id, type: doc.type, name: doc.name, status: doc.status, version: doc.version, uploadedAt: doc.uploaded_at, owner: "Admin" }));
      const detail: EmployeeDetails = { employeeId: result.employee_id, workEmail: result.email || "", accountAccess: result.account_access,
        country: value("country"), workingSchedule: value("working_schedule") || value("country"), entity: value("entity"), category: value("category"), status: result.employment_status || directoryDetails[person.id]?.status || "Active", invitationStatus: result.invitation_status || "Not available",
        startDate: value("start_date"), workPattern: value("work_pattern"), workCity: value("work_city"), workLocationCountry: value("work_location_country") || value("country"), workRegion: value("work_region"), locationType: value("location_type"), location: value("work_city"), policy: value("policy_id"),
        career: { work_experience: Array.isArray(d.work_experience) ? d.work_experience as Career["work_experience"] : [], education: Array.isArray(d.education) ? d.education as Career["education"] : [], dependents: Array.isArray(d.dependents) ? d.dependents as NonNullable<Career["dependents"]> : [] },
        dateOfBirth: value("date_of_birth"), personalEmail: value("personal_email"), phone: value("phone"), residentialAddress: value("residential_address"),
        residenceCountry: value("residence_country"), residenceRegion: value("residence_region"), postalCode: value("postal_code"), emergencyContactName: value("emergency_contact_name"),
        emergencyContactRelationship: value("emergency_contact_relationship"), emergencyContactPhone: value("emergency_contact_phone"), hrFields: hrFieldsFromUser(d),
        editableProfileFields: Array.isArray(d.editable_profile_fields) ? d.editable_profile_fields as ProfileEditableField[] : undefined,
        rightToWorkAudit: Array.isArray(d.right_to_work_audit) ? d.right_to_work_audit as EmployeeDetails["rightToWorkAudit"] : [],
        customDocumentTypes: Array.isArray(d.custom_document_types) ? d.custom_document_types as string[] : [],
        employeeDocuments: documents.filter(doc => doc.type.trim().toLowerCase() !== employeeUkviDocumentType.toLowerCase()), rightToWorkDocuments: documents.filter(doc => doc.type.trim().toLowerCase() === employeeUkviDocumentType.toLowerCase()),
        documents: [], activity: [] };
      setDirectoryDetails(current => ({ ...current, [person.id]: detail }));
      setDirectoryError(""); setSelectedPerson({ ...person, name: value("legal_name") || person.name, title: value("job_title") || person.title,
        department: value("department") || person.department, team: value("team") || person.team,
        designation: (["Manager", "Leadership Team"].includes(value("designation")) ? value("designation") : "Employee") as Person["designation"] });
    } catch (error) {
      if (throwOnError) throw error;
      setDirectoryError(error instanceof Error ? error.message : "Unable to load this employee.");
    }
  }

  function handleInvitationSent(workEmail: string) { setRetryDraftKey(""); setInvitationNotice(""); showToast(`Invitation sent to ${workEmail}.`); setShowPending(false); setDirectoryRevision(value => value + 1); }

  const visiblePeople = useMemo(() => accessiblePeople.filter(person => {
    const term = query.trim().toLowerCase();
    const matchesQuery = !term || `${person.name} ${person.title} ${person.department} ${person.team} ${person.designation}`.toLowerCase().includes(term);
    return matchesQuery && (department === "All departments" || person.department === department)
      && (designation === "All roles" || person.designation === designation);
  }), [accessiblePeople, query, department, designation]);

  const personStatus = (person: Person) => directoryDetails[person.id]?.lifecycleStatus ?? directoryDetails[person.id]?.status ?? "Active";
  const statusGroup = (person: Person) => {
    const value = personStatus(person).toLowerCase();
    if (value === "active") return "Active";
    if (["invited", "draft", "onboarding pending", "compliance pending", "ready to start", "onboarding"].includes(value)) return "Onboarding";
    if (["inactive", "exited", "archived"].includes(value)) return "Inactive";
    return "Other";
  };
  const statusPeople = [...visiblePeople].sort((a, b) => {
    const value = (person: Person) => sort.key === "employeeId" ? directoryDetails[person.id]?.employeeId || "" : sort.key === "status" ? personStatus(person) : person[sort.key] || "";
    return value(a).localeCompare(value(b), undefined, { sensitivity: "base" }) * (sort.ascending ? 1 : -1);
  });
  const changeSort = (key: typeof sort.key) => { setSort(current => ({ key, ascending: current.key === key ? !current.ascending : true })); setPage(1); };
  const sortHeading = (label: string, key: typeof sort.key) => <button type="button" className="people-sort" onClick={() => changeSort(key)} aria-label={`Sort by ${label}, ${sort.key === key && sort.ascending ? "descending" : "ascending"}`}>{label} <span aria-hidden="true">{sort.key === key ? sort.ascending ? "↑" : "↓" : "↕"}</span></button>;
  const pageCount = Math.max(1, Math.ceil(statusPeople.length / 5));
  const currentPage = Math.min(page, pageCount);
  const pagePeople = statusPeople.slice((currentPage - 1) * 5, currentPage * 5);
  const toggleSelection = (id: string) => setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);

  async function deleteSelectedEmployees() {
    if (role !== "super-admin" || deleteBusy || !deleteTargets.length) return;
    if (deleteTargets.some(person => person.email.trim().toLowerCase() === currentEmail)) { setDeleteError("You cannot delete your own account. Deselect your profile and try again."); return; }
    setDeleteBusy(true); setDeleteError("");
    const removed: string[] = [];
    const failures: string[] = [];
    for (const person of deleteTargets) {
      try {
        await userApi(`/user/${encodeURIComponent(person.id)}`, { method: "DELETE" });
        removed.push(person.id);
      } catch (error) { failures.push(`${person.name}: ${error instanceof Error ? error.message : "Unable to delete employee."}`); }
    }
    setDirectoryPeople(current => current.filter(person => !removed.includes(person.id)));
    setSelectedIds(current => current.filter(id => !removed.includes(id)));
    setDeleteTargets(current => current.filter(person => !removed.includes(person.id)));
    if (removed.length) showToast(`${removed.length} ${removed.length === 1 ? "employee deleted" : "employees deleted"}.`);
    setDeleteError(failures.join(" "));
    setDeleteBusy(false);
    setDirectoryRevision(current => current + 1);
  }

  if (showPending && canViewAdminDetails) return <PendingInvitations onBack={() => setShowPending(false)} />;
  if (selectedPerson) return <ProfileDetail
    person={selectedPerson}
    details={directoryDetails[selectedPerson.id]}
    adminView={canViewAdminDetails}
    canEditName={adminAccount}
    canChangeAccess={role === "super-admin" || (adminAccount && directoryDetails[selectedPerson.id].accountAccess !== "Super Admin")}
    canGrantPrivilegedAccess={role === "super-admin"}
    complianceView={complianceView}
    canViewSensitiveDocuments={role === "admin" || role === "super-admin" || role === "hr" && (employeeAccessByName[selectedPerson.name]?.documentAccess ?? directoryDetails[selectedPerson.id].documentAccess ?? []).includes("HR") || role === "compliance" && (employeeAccessByName[selectedPerson.name]?.documentAccess ?? directoryDetails[selectedPerson.id].documentAccess ?? []).includes("Compliance")}
    rightToWorkEligible={directoryDetails[selectedPerson.id].country === "UK"}
    rightToWorkReminderDays={rightToWorkReminderDays}
    editableFields={directoryDetails[selectedPerson.id]?.editableProfileFields ?? ["Phone number", "Extension", "Seating / work area", "About me"]}
    existingWorkEmails={Object.entries(directoryDetails).filter(([id]) => id !== selectedPerson.id).map(([, item]) => item.workEmail?.toLowerCase()).filter((value): value is string => Boolean(value))}
    legalEntities={legalEntities}
    policies={policies}
    onActivationChanged={() => setDirectoryRevision(value => value + 1)}
    onClose={closeProfile}
    onSave={async (updatedPerson, updatedDetails, updatedEditableFields, photoFile) => {
      const documents = [...(updatedDetails.employeeDocuments ?? []), ...(updatedDetails.rightToWorkDocuments ?? [])]
        .filter(doc => updatedDetails.category === "Employee" || doc.type.trim().toLowerCase() !== "experience certificate");
      await checkDuplicateDocuments(documents);
      const fields = { ...hrFieldsToUser(updatedDetails.hrFields ?? {}), employee_id: updatedDetails.employeeId.trim(), ...(adminAccount ? { legal_name: updatedPerson.name.trim() } : {}), job_title: updatedPerson.title,
        department: updatedPerson.department, team: updatedPerson.team, designation: updatedPerson.designation,
        country: updatedDetails.country, working_schedule: updatedDetails.workingSchedule || null, entity: updatedDetails.entity || null, category: updatedDetails.category.startsWith("Consultant") ? "Consultant" : updatedDetails.category,
        start_date: updatedDetails.startDate || null, work_pattern: updatedDetails.workPattern || null, work_city: updatedDetails.workCity || null, work_location_country: updatedDetails.workLocationCountry?.trim() || null,
        work_region: updatedDetails.workRegion || null, location_type: updatedDetails.locationType || null, date_of_birth: updatedDetails.dateOfBirth || null,
        personal_email: updatedDetails.personalEmail || null, phone: updatedDetails.phone || null, residential_address: updatedDetails.residentialAddress || null,
        residence_country: updatedDetails.residenceCountry || null, residence_region: updatedDetails.residenceRegion || null, postal_code: updatedDetails.postalCode || null,
        emergency_contact_name: updatedDetails.emergencyContactName || null, emergency_contact_relationship: updatedDetails.emergencyContactRelationship || null,
        emergency_contact_phone: updatedDetails.emergencyContactPhone || null, work_experience: updatedDetails.career?.work_experience ?? [], education: updatedDetails.career?.education ?? [], dependents: updatedDetails.career?.dependents ?? [], custom_document_types: updatedDetails.customDocumentTypes ?? [], editable_profile_fields: updatedEditableFields, right_to_work_audit: updatedDetails.rightToWorkAudit ?? [] };
      if (updatedDetails.accountAccess !== directoryDetails[selectedPerson.id].accountAccess) {
        if (!(["admin", "super-admin"] as string[]).includes(role) || !["Employee", "Admin", "Super Admin"].includes(updatedDetails.accountAccess || "")) throw new Error("You cannot change account access.");
        if (role !== "super-admin" && updatedDetails.accountAccess !== "Employee" && updatedDetails.accountAccess !== directoryDetails[selectedPerson.id].accountAccess) throw new Error("Only a Super Admin can grant Admin or Super Admin access.");
        await userApi(`/user/${encodeURIComponent(selectedPerson.id)}/access`, { method: "PATCH", body: JSON.stringify({ account_access: updatedDetails.accountAccess }) });
      }
      if (photoFile) {
        if (photoFile.size > 4 * 1024 * 1024) throw new Error("The profile photo exceeds the 4 MB upload limit.");
        const bytes = new Uint8Array(await photoFile.arrayBuffer()); let binary = "";
        for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        const photo = await userApi<{ document_id: string }>("/documents", { method: "POST", body: JSON.stringify({ user_id: selectedPerson.id, document_type: "Profile photo", name: photoFile.name, content_type: photoFile.type, content_base64: btoa(binary) }) });
        Object.assign(fields, { profile_photo_ref: photo.document_id, profile_photo_name: photoFile.name });
      }
      await userApi(`/user/${encodeURIComponent(selectedPerson.id)}/details`, { method: "PATCH", body: JSON.stringify(fields) });
      if (photoFile) notifyProfilePhotoChanged(selectedPerson.id);
      for (const doc of documents) {
        if (!doc.file) continue;
        await uploadDocument(selectedPerson.id, doc.type, doc.file);
      }
      setDirectoryPeople(current => current.map(person => person.id === selectedPerson.id ? updatedPerson : person));
      await openPerson(updatedPerson, true);
      setDirectoryRevision(value => value + 1);
    }}
  />;

  return <>
  <div hidden={showDrafts}>
  <section className="people-directory" aria-labelledby="people-heading">
    <header className="people-directory-heading"><div><h1 id="people-heading" className="sr-only">People</h1></div><div className="people-heading-actions"><span className="people-total">{visiblePeople.length} of {accessiblePeople.length} colleagues</span>{canViewAdminDetails && <div className="people-add-actions"><button className="button button-primary people-add-employee" disabled={invitationBusy} onClick={startNewEmployee}>{invitationBusy ? "Processing invitation…" : "Add employee"}</button><button type="button" className="button button-secondary people-pending-toggle" aria-expanded={showPending} onClick={() => setShowPending(true)}>Pending invitations</button></div>}</div></header>
    {role === "super-admin" && selectedIds.length > 0 && <div className="people-selection-actions"><strong>{selectedIds.length} selected</strong><button type="button" className="button button-secondary" disabled={deleteBusy} onClick={() => { setDeleteError(""); setDeleteTargets(directoryPeople.filter(person => selectedIds.includes(person.id))); }}>Delete {selectedIds.length === 1 ? "employee" : "employees"}</button></div>}
    {role === "super-admin" && deleteTargets.length > 0 && <Modal labelledBy="delete-employees-title" onClose={() => { if (!deleteBusy) setDeleteTargets([]); }}><section className="leave-panel"><h2 id="delete-employees-title">Delete {deleteTargets.length === 1 ? "employee" : "employees"}?</h2><p>These employees will be removed from People and lose application access. Their Cognito account will be permanently deleted. Past attendance and leave records will be retained for reports and history.</p><ul>{deleteTargets.map(person => <li key={person.id}>{person.name} · {directoryDetails[person.id]?.employeeId || person.email}</li>)}</ul>{deleteError && <p role="alert" className="form-error">{deleteError}</p>}<footer className="leave-form-actions"><button type="button" className="button button-secondary" disabled={deleteBusy} onClick={() => setDeleteTargets([])}>Cancel</button><button type="button" className="button button-primary" disabled={deleteBusy} onClick={() => void deleteSelectedEmployees()}>{deleteBusy ? "Deleting…" : "Confirm deletion"}</button></footer></section></Modal>}
    {invitationNotice && <p role="status">{invitationNotice} {!invitationBusy && retryDraftKey && <button type="button" className="button button-secondary" onClick={retryInvitationDraft}>Open saved draft</button>}</p>}
    {canReviewProfileChanges && profileChangeRequests.some(request => request.status === "Pending") && <section className="profile-change-review" aria-labelledby="profile-change-review-title"><div><h2 id="profile-change-review-title">Profile changes waiting for review</h2><p>Verify sensitive employee changes before updating the profile.</p></div>{profileChangeRequests.filter(request => request.status === "Pending").map(request => <article key={request.id}><div><strong>{request.employeeName}</strong><small>{request.requestedAt} · {Object.entries(request.changes).map(([field, value]) => `${field === "phone" ? "Phone number" : field === "personalEmail" ? "Personal email" : field === "residentialAddress" ? "Residential address" : field === "emergencyContactName" ? "Emergency contact name" : field === "emergencyContactRelationship" ? "Emergency contact relationship" : "Emergency contact phone"}: ${value}`).join(" · ")}</small></div><div><button className="button button-secondary" onClick={() => onReviewProfileChangeRequest(request.id, false)}>Reject</button><button className="button button-primary" onClick={() => onReviewProfileChangeRequest(request.id, true)}>Approve update</button></div></article>)}</section>}
    {canReviewProfileChanges && profileUpdateNotices.some(notice => !notice.acknowledged) && <section className="profile-change-review" aria-label="Non-sensitive profile updates"><div><h2>Employee profile updates</h2><p>Non-sensitive edits are saved immediately and recorded here for HR follow-up.</p></div>{profileUpdateNotices.filter(notice => !notice.acknowledged).map(notice => <article key={notice.id}><div><strong>{notice.employeeName}</strong><small>{notice.updatedAt} · Updated {notice.fields.join(", ")}</small></div><div><button className="button button-secondary" onClick={() => onAcknowledgeProfileUpdate(notice.id)}>Mark reviewed</button></div></article>)}</section>}
    {directoryError && <p className="form-error" role="alert">{directoryError}</p>}
    <div className="people-toolbar"><label className="people-search"><Icon name="search" /><span className="sr-only">Search colleagues</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, job title or department" /></label><label className="people-filter"><span>Department</span><select value={department} onChange={event => setDepartment(event.target.value)}><option>All departments</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label><label className="people-filter"><span>Role</span><select value={designation} onChange={event => setDesignation(event.target.value)}><option>All roles</option><option>Employee</option><option>Manager</option><option>Leadership Team</option></select></label></div>
    {statusPeople.length ? <><div className="people-table-wrap" aria-live="polite"><table className="people-table"><thead><tr><th scope="col"><span className="sr-only">Select employee</span></th><th scope="col" aria-sort={sort.key === "name" ? sort.ascending ? "ascending" : "descending" : "none"}>{sortHeading("Employee", "name")}</th><th scope="col" aria-sort={sort.key === "title" ? sort.ascending ? "ascending" : "descending" : "none"}>{sortHeading("Title", "title")}</th><th scope="col" aria-sort={sort.key === "department" ? sort.ascending ? "ascending" : "descending" : "none"}>{sortHeading("Department", "department")}</th>{canViewAdminDetails && <th scope="col" aria-sort={sort.key === "employeeId" ? sort.ascending ? "ascending" : "descending" : "none"}>{sortHeading("Employee ID", "employeeId")}</th>}<th scope="col" aria-sort={sort.key === "status" ? sort.ascending ? "ascending" : "descending" : "none"}>{sortHeading("Status", "status")}</th><th scope="col">Actions</th></tr></thead><tbody>{pagePeople.map(person => { const isCurrentUser = role === "admin" && person.email.toLowerCase() === currentEmail; return <tr key={person.id}><td><input type="checkbox" aria-label={`Select ${person.name}`} checked={selectedIds.includes(person.id)} onChange={() => toggleSelection(person.id)} /></td><td><button className="people-table-person" type="button" aria-label={`View profile summary for ${person.name}${isCurrentUser ? ", your profile" : ""}`} ref={person.name === returnFocusNameRef.current ? node => { if (node) triggerRef.current = node; } : undefined} onClick={event => { triggerRef.current = event.currentTarget; returnFocusNameRef.current = person.name; void openPerson(person); }}><ProfileAvatar className="person-avatar" userId={person.id} name={person.name} hasPhoto={person.hasPhoto} /><span className="people-person-text"><strong>{person.name}{isCurrentUser && <span className="people-you-badge">You</span>}</strong>{canViewAdminDetails && person.email && person.email !== person.name && <small>{person.email}</small>}</span></button></td><td><span className="people-role-pill">{person.title || person.designation}</span></td><td>{person.department || "—"}{person.team && <> <span aria-hidden="true">·</span> {person.team}</>}</td>{canViewAdminDetails && <td>{directoryDetails[person.id]?.employeeId || "—"}</td>}<td><span className={`people-status-pill status-${statusGroup(person).toLowerCase()}`}><span className="people-status-dot" aria-hidden="true" />{personStatus(person)}</span></td><td><button className="people-table-action" type="button" aria-label={`View profile summary for ${person.name}`} onClick={event => { triggerRef.current = event.currentTarget; returnFocusNameRef.current = person.name; void openPerson(person); }}>View profile</button></td></tr>; })}</tbody></table></div><div className="people-pagination"><span>Showing {(currentPage - 1) * 5 + 1}–{Math.min(currentPage * 5, statusPeople.length)} of {statusPeople.length} employees</span><nav aria-label="People pages"><button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>‹</button>{Array.from({ length: pageCount }, (_, index) => index + 1).filter(value => value === 1 || value === pageCount || Math.abs(value - currentPage) <= 1).map((value, index, values) => <span key={value}>{index > 0 && value - values[index - 1] > 1 && <span aria-hidden="true">…</span>}<button type="button" aria-current={currentPage === value ? "page" : undefined} onClick={() => setPage(value)}>{value}</button></span>)}<button type="button" aria-label="Next page" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>›</button></nav></div></> : <div className="people-empty"><span className="empty-icon"><Icon name="search" /></span><h2>No colleagues match those filters</h2><p>Try a different name or clear one of the filters.</p><button className="button button-secondary" onClick={() => { setQuery(""); setDepartment("All departments"); setDesignation("All roles"); setPage(1); }}>Clear filters</button></div>}
    <footer className="page-footer"><span>Ryte People</span><span>Directory access follows your account permissions.</span></footer>
  </section>
  </div>
  <div hidden={!showDrafts}>
    {showDrafts && (canViewAdminDetails ? <EmployeeDrafts key={onboardingDraftKey} storageKey={onboardingDraftKey} restoreDraft={restoreOnboardingDraft} drafts={drafts} setDrafts={setDrafts} onBack={closeEmployeeForm} eligibleRightToWork={eligibleRightToWork} rightToWorkReminderDays={rightToWorkReminderDays} legalEntities={legalEntities} policies={policies} role={role} onProfilePermissionsChange={onProfilePermissionsChange} onEmployeeAccessChange={onEmployeeAccessChange} onInvitationSent={handleInvitationSent} onInvitationStart={startInvitation} onInvitationProgress={(message, busy) => { if (!busy && message === "Invitation sent and employee documents saved.") { setInvitationNotice(""); showToast(message); } else setInvitationNotice(message); setInvitationBusy(busy); }} /> : <section className="people-restricted"><h1>Employee onboarding</h1><p>Admin or HR access is required to add employees.</p></section>)}
  </div>
  </>;
}

function ProfileDetail({ person, details, adminView, canEditName, canChangeAccess, canGrantPrivilegedAccess, complianceView, canViewSensitiveDocuments, rightToWorkEligible, rightToWorkReminderDays, editableFields, existingWorkEmails, legalEntities, policies, onClose, onSave, onActivationChanged }: { person: Person; details: EmployeeDetails; adminView: boolean; canEditName: boolean; canChangeAccess: boolean; canGrantPrivilegedAccess: boolean; complianceView: boolean; canViewSensitiveDocuments: boolean; rightToWorkEligible: boolean; rightToWorkReminderDays: string[]; editableFields: ProfileEditableField[]; existingWorkEmails: string[]; legalEntities: LegalEntity[]; policies: EmploymentPolicy[]; onClose: () => void; onSave: (person: Person, details: EmployeeDetails, editableFields: ProfileEditableField[], photoFile: File | null) => Promise<void>; onActivationChanged: () => void }) {
  const [isEditing, setIsEditing] = useState(false);
  useWorkspaceBack(() => { if (saving) return; if (editStep > 0) { setEditError(""); setEditStep(index => index - 1); } else cancelEdit(); }, isEditing, "People", 20);
  const [detailSection, setDetailSection] = useState("employee-career");
  const [editStep, setEditStep] = useState(0);
  const profileEditSteps = employeeFormSteps.slice(0, 3);
  const [editError, setEditError] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const editFormRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!validationAttempted) return;
    const frame = requestAnimationFrame(() => {
      const field = editFormRef.current?.querySelector<HTMLElement>("input:required:invalid, select:required:invalid, textarea:required:invalid");
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [validationAttempted, editStep]);
  const [draftPerson, setDraftPerson] = useState(person);
  const [draftDetails, setDraftDetails] = useState(details);
  useEffect(() => {
    if (!validationAttempted) return;
    editFormRef.current?.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:required, select:required, textarea:required").forEach(field => {
      field.setCustomValidity(field.value && !field.value.trim() ? "This field is required." : "");
      if (!field.validity.valid) field.setAttribute("aria-invalid", "true");
      else field.removeAttribute("aria-invalid");
    });
  }, [validationAttempted, editStep, draftPerson, draftDetails]);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [rtwError, setRtwError] = useState("");
  const profileHrFields = onboardingCountryFields(draftDetails.country, draftDetails.country === "UK" && rightToWorkEligible, draftDetails.hrFields ?? {})
    .filter(field => !removedUkEditFields.has(field.key) && !["extension", "seating", "indiaIdentityType", "indiaIdentityReference", "actualStartDate", "educationExperience"].includes(field.key));
  const profileEmploymentFields = profileHrFields.filter(field => field.status !== "Recommended" && !["team", "assetReceipt", "policyVersion"].includes(field.key));
  const profileEditEmploymentFields = profileEmploymentFields;
  const profileDocumentTypes = adminDocumentTypes.filter(type => type !== "Company asset receipt");
  const profileRecommendedFields = profileHrFields.filter(field => field.status === "Recommended");
  const employeeDocumentTypes = getEmployeeDocumentTypes(details.customDocumentTypes, (details.employeeDocuments ?? []).map(document => document.type), details.category);
  const previewDocuments = [
    ...employeeDocumentTypes.map(type => ({ type, document: details.employeeDocuments?.find(document => document.type.trim().toLowerCase() === type.trim().toLowerCase() && document.status !== "Deleted") })),
    ...(details.country === "UK" || (details.rightToWorkDocuments?.length ?? 0) > 0 ? [{ type: employeeUkviDocumentType, document: details.rightToWorkDocuments?.find(document => document.type.trim().toLowerCase() === employeeUkviDocumentType.toLowerCase() && document.status !== "Deleted") }] : []),
  ];
  function cancelEdit() {
    setDraftPerson(person);
    setDraftDetails(details);
    setPhotoFile(null);
    setEditError("");
    setValidationAttempted(false);
    setEditStep(0);
    setIsEditing(false);
  }
  function updatePerson<K extends keyof Person>(field: K, value: Person[K]) {
    setDraftPerson(current => ({ ...current, [field]: value }));
  }
  function updateDetails<K extends keyof EmployeeDetails>(field: K, value: EmployeeDetails[K]) {
    setDraftDetails(current => ({ ...current, [field]: value }));
  }
  function updateHrField(key: string, value: string) {
    setDraftDetails(current => {
      const hrFields = { ...current.hrFields, [key]: value };
      if (value === "Do not apply" && key === "noticePeriodApplicability") delete hrFields.noticePeriodMonths;
      if (value === "Do not apply" && key === "probationPeriodApplicability") delete hrFields.probationPeriodMonths;
      if (value && commonHrFields.concat(indiaHrFields, ukHrFields, ukRightToWorkFields).some(field => field.key === key && field.status === "Conditional")) hrFields[`${key}Applicability`] = "Applicable";
      if (key.startsWith("rtw") && key !== "rtwComplianceStatus" && key !== "rtwReminderDays") hrFields.rtwComplianceStatus = "Pending";
      if (["rtwCheckDate", "rtwExpiryDate", "rtwReminderDays"].includes(key)) {
        const reminderDays = key === "rtwReminderDays" ? value.split(",").filter(Boolean) : hrFields.rtwReminderDays?.split(",").filter(Boolean) ?? rightToWorkReminderDays;
        hrFields.rtwFollowUpDue = rightToWorkFollowUpDue(hrFields.rtwCheckDate ?? "", hrFields.rtwExpiryDate ?? "", reminderDays);
      }
      return { ...current, hrFields };
    });
  }
  function recordRightToWorkCheck() {
    const fields = draftDetails.hrFields ?? {};
    const required = ["rtwCheckMethod", "rtwCheckDate", "rtwCheckOutcome", "rtwIdentityMatch", "rtwCheckedBy", "rtwPermissionCategory"];
    if (required.some(key => !fields[key])) { setRtwError("Complete the check method, date, outcome, identity match, permission category and checker before recording the result."); return; }
    if (fields.rtwCheckDate > new Date().toISOString().slice(0, 10)) { setRtwError("The Right to Work check date cannot be in the future."); return; }
    if (fields.rtwCheckMethod === "Online Home Office check" && (!fields.rtwShareCode || !fields.rtwOnlineResult)) { setRtwError("Add the share code and save the online check result before recording this check."); return; }
    if (fields.rtwCheckMethod === "Employer Checking Service" && !fields.rtwEcsReference) { setRtwError("Add the ECS reference or Positive Verification Notice before recording this check."); return; }
    if (fields.rtwPermissionCategory === "Time-limited permission" && !fields.rtwExpiryDate) { setRtwError("Add the expiry date for time-limited permission."); return; }
    const onlineCheckPassed = fields.rtwCheckMethod !== "Online Home Office check" || fields.rtwOnlineResult === "Saved";
    const status = fields.rtwCheckOutcome === "Right to work confirmed" && fields.rtwIdentityMatch === "Confirmed" && onlineCheckPassed ? "Verified" : "Follow-up required";
    const audit = { id: `rtw-${Date.now()}`, date: fields.rtwCheckDate, checkedBy: fields.rtwCheckedBy, method: fields.rtwCheckMethod, outcome: fields.rtwCheckOutcome, status };
    setDraftDetails(current => ({ ...current, hrFields: { ...current.hrFields, rtwComplianceStatus: status, rtwFollowUpDue: rightToWorkFollowUpDue(fields.rtwCheckDate, fields.rtwExpiryDate ?? "", fields.rtwReminderDays === undefined ? rightToWorkReminderDays : fields.rtwReminderDays.split(",").filter(Boolean)) }, rightToWorkAudit: [...(current.rightToWorkAudit ?? []), audit] }));
    setRtwError("");
  }
  function changeEmploymentCountry(country: string) {
    const countryKeys = new Set([...indiaHrFields, ...ukHrFields, ...ukRightToWorkFields].map(field => field.key));
    setDraftDetails(current => {
      const hrFields = Object.fromEntries(Object.entries(current.hrFields ?? {}).filter(([key]) => !countryKeys.has(key) && ![...countryKeys].some(countryKey => key === `${countryKey}Applicability`)));
      hrFields.policyVersion = "";
      delete hrFields.ukComplianceApplicability;
      const matchingEntity = legalEntities.find(item => item.name === current.entity && (item.country === "Both" || item.country === country))
        ?? legalEntities.find(item => item.country === "Both" || item.country === country);
      return { ...current, country, entity: matchingEntity?.name ?? "", policy: "", workRegion: "", hrFields, rightToWorkDocuments: country === "UK" ? current.rightToWorkDocuments : [] };
    });
  }
  function updateEmployeeDocuments(documents: EmployeeDocument[]) {
    setDraftDetails(current => ({
      ...current,
      employeeDocuments: documents,
      documentRequests: (current.documentRequests ?? []).map(request => {
        const submittedDocument = documents.find(document => document.requestId === request.id);
        if (!submittedDocument) return request;
        return { ...request, status: submittedDocument.status === "Verified" ? "Verified" : submittedDocument.status === "Needs follow-up" ? "Open" : "Submitted" };
      }),
    }));
  }
  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftDetails.career && hasInvalidWorkDates(draftDetails.career)) { setEditError("End date must be on or after the start date for work experience."); setEditStep(0); return; }
    const dependentIssue = draftDetails.career && dependentError(draftDetails.career, draftDetails.country);
    if (dependentIssue) { setEditError(dependentIssue); setEditStep(0); return; }
    if (!draftDetails.workEmail?.trim()) { setEditError("The work email is missing and cannot be edited here. Contact an administrator."); setEditStep(0); return; }
    const { employee: employeeFields, work: workFields } = requiredProfileFields(draftPerson, draftDetails);
    if ([...employeeFields, ...workFields].some(value => !value?.trim())) {
      setEditError(""); setValidationAttempted(true);
      setEditStep(employeeFields.some(value => !value?.trim()) ? 0 : 1);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draftDetails.workEmail ?? "")) { setEditError("Enter a valid work email address."); setEditStep(0); return; }
    if (existingWorkEmails.includes((draftDetails.workEmail ?? "").trim().toLowerCase())) { setEditError("This work email is already assigned to another employee."); setEditStep(0); return; }
    const phoneIssue = phoneError(draftDetails.phone ?? "", draftDetails.country);
    if (phoneIssue) { setEditError(phoneIssue); setEditStep(0); return; }
    if (draftDetails.emergencyContactPhone?.trim()) { const issue = phoneError(draftDetails.emergencyContactPhone, draftDetails.country); if (issue) { setEditError(`Emergency contact: ${issue}`); setEditStep(0); return; } }
    const workCity = draftDetails.workCity ?? draftDetails.location.split(" · ")[0] ?? "";
    const workRegion = draftDetails.workRegion ?? "";
    const locationType = draftDetails.locationType ?? draftDetails.hrFields?.locationType ?? draftDetails.location.split(" · ").at(-1) ?? "";
    const entity = draftDetails.entity || legalEntities.find(item => item.country === "Both" || item.country === draftDetails.country)?.name || "";
    const location = `${workCity} ${workRegion}`.trim().toLowerCase();
    const policy = policies.find(item => item.country === draftDetails.country && item.entity === entity
      && (item.workLocation === "*" || location.includes(item.workLocation.trim().toLowerCase()))
      && (!draftDetails.category.startsWith("Consultant") || item.contractType === "*" || item.contractType === draftDetails.workPattern)
      && (item.workerStatus === "*" || item.workerStatus === (draftDetails.hrFields?.ukWorkerStatus || draftDetails.category)));
    const accountAccess = draftDetails.accountAccess ?? "Employee";
    const accessPermissions = [...new Set(["Employee", ...(accountAccess === "Employee" ? [] : [accountAccess]), ...(draftPerson.designation === "Employee" ? [] : [draftPerson.designation])])];
    setSaving(true);
    try {
    await onSave({ ...draftPerson }, { ...draftDetails, entity, category: draftDetails.category.startsWith("Consultant") ? `Consultant · ${draftDetails.workPattern}` : draftDetails.category, workCity, workRegion, locationType, location: [workCity, workRegion, locationType].filter(Boolean).join(" · "), policy: policy ? `${policy.name} · v${policy.version}` : "", accessPermissions, hrFields: { ...draftDetails.hrFields, locationType, ...(draftDetails.category.startsWith("Consultant") ? { contractType: draftDetails.workPattern } : {}), policyVersion: policy?.version ?? "" } }, editableFields, photoFile);
    showToast("Profile changes saved.");
    setIsEditing(false);
    } catch (cause) { setEditError(`${cause instanceof Error ? cause.message : "Unable to save changes."} Some changes may have been saved; refresh before retrying.`); }
    finally { setSaving(false); }
  }
  return <section className={`people-detail-page ${adminView ? "is-admin-detail" : "is-colleague-summary"}`} aria-labelledby="people-detail-title">{!isEditing && <div className="people-detail-page-heading"><div><h1>Employee details</h1></div>{adminView && <button className="button button-secondary people-edit-button" onClick={() => { setDraftPerson(person); setDraftDetails(details); setEditError(""); setValidationAttempted(false); setEditStep(0); setIsEditing(true); }}><Icon name="edit" />Edit profile</button>}</div>}<header className="people-detail-header"><div className="people-detail-identity"><ProfileAvatar className="person-avatar" userId={person.id} name={person.name} hasPhoto={person.hasPhoto} /><div><h2 id="people-detail-title">{person.name}</h2><p>{[person.title, person.department].filter(Boolean).join(" · ")}</p>{adminView && !isEditing && <div className="people-identity-meta"><span className="people-role-pill">{person.designation}</span><span className={`people-status-pill ${details.status.toLowerCase() === "active" ? "status-active" : ""}`}>{details.status}</span>{details.workEmail && <span>{details.workEmail}</span>}</div>}</div></div>{adminView && !isEditing && <dl className="people-identity-facts"><div><dt>Employee ID</dt><dd>{details.employeeId || "Not provided"}</dd></div><div><dt>Joining date</dt><dd>{details.startDate || "Not provided"}</dd></div><div><dt>Department</dt><dd>{person.department || "Not provided"}</dd></div><div><dt>Work location</dt><dd>{details.workLocationCountry || details.country || "Not provided"}</dd></div></dl>}{adminView && !complianceView && <ProfileCompletion person={isEditing ? draftPerson : person} details={isEditing ? draftDetails : details} includeDocuments={canViewSensitiveDocuments} />}</header>
    {complianceView ? <><section className="people-detail-section"><h3>Restricted compliance evidence</h3><p className="people-detail-copy">Access is granted per employee record by an authorised administrator.</p>{canViewSensitiveDocuments ? <><EmployeeDocumentUpload title="Employee compliance documents" description="Review evidence and maintain its approved retention schedule." uploadOwner="Admin" canReview documentTypes={adminDocumentTypes} documents={details.employeeDocuments ?? []} onChange={updateEmployeeDocuments} />{rightToWorkEligible && <EmployeeDocumentUpload title="Right to Work evidence" description="Review the current evidence and three-month renewal record." uploadOwner="Admin" canReview renewalMonths={3} documentTypes={["UK Right to Work evidence"]} documents={details.rightToWorkDocuments ?? []} onChange={documents => setDraftDetails(current => ({ ...current, rightToWorkDocuments: documents }))} />}</> : <p className="people-detail-copy">You are not assigned document access for this employee.</p>}</section>{canViewSensitiveDocuments && rightToWorkEligible && <section className="people-detail-section"><h3>Right to Work audit history</h3>{details.rightToWorkAudit?.length ? <ol className="rtw-audit-history">{details.rightToWorkAudit.slice().reverse().map(item => <li key={item.id}><strong>{item.status}</strong><span>{item.date} · {item.method} · {item.outcome} · Checked by {item.checkedBy}</span></li>)}</ol> : <p className="people-detail-copy">No check history has been recorded.</p>}</section>}<footer className="people-detail-actions"><button className="button button-primary" onClick={onClose}>Close</button></footer></> : !adminView ? <><section className="colleague-summary"><h3>Colleague summary</h3><dl className="people-detail-fields"><Field label="Department" value={person.department} /><Field label="Job title" value={person.title} /><Field label="Team" value={person.team || "Not assigned"} /><Field label="Role access" value={person.designation} /></dl></section><p className="people-summary-note">This summary contains work-facing details only. For questions about employment records, contact an administrator.</p><footer className="people-detail-actions"><button className="button button-primary" onClick={onClose}>Done</button></footer></> : isEditing ? <section className="people-edit-page" aria-labelledby="people-edit-title"><>
      <h1 id="people-edit-title">Edit profile</h1>
      <form ref={editFormRef} className={validationAttempted ? "profile-validation-attempted" : undefined} onSubmit={saveProfile}>
        <ol className="wizard-steps" aria-label="Profile edit progress">{profileEditSteps.map((label, index) => <li key={label} className={index === editStep ? "is-current" : index < editStep ? "is-complete" : ""} aria-current={index === editStep ? "step" : undefined}><button type="button" aria-current={index === editStep ? "step" : undefined} disabled={saving} onClick={() => { setEditError(""); setValidationAttempted(false); setEditStep(index); }}><span aria-hidden="true">{index + 1}</span>{label}</button></li>)}</ol>
        <section className="draft-form wizard-panel">
          <header className="wizard-heading"><div><h2>{profileEditSteps[editStep]}</h2></div>{editStep < 2 && <span className="wizard-required-key"><span aria-hidden="true">*</span> Required</span>}</header>
          {editStep === 0 && <div className="wizard-sections">
            <section><h3>{employeeDetailSections[0]}</h3><div className="draft-fields draft-two-col">
              <EmployeeIdField value={draftDetails.employeeId} onChange={value => updateDetails("employeeId", value)} userId={person.id} />
              <TextField label="Legal full name" requirement="*" value={draftPerson.name} onChange={value => updatePerson("name", value)} disabled={!canEditName} required />
              <TextField label="Work email" requirement="*" type="email" value={draftDetails.workEmail ?? ""} onChange={value => updateDetails("workEmail", value)} disabled />
              <TextField label="Date of birth" requirement="*" type="date" value={toDateInputValue(draftDetails.dateOfBirth ?? "")} onChange={value => updateDetails("dateOfBirth", value)} required />
              <TextField label="Joining date" requirement="*" type="date" value={toDateInputValue(draftDetails.startDate)} onChange={value => updateDetails("startDate", value)} required />
              <SelectField label="Country of employment" requirement="*" value={draftDetails.country} options={["India", "UK"]} placeholder="Choose country" onChange={changeEmploymentCountry} required />
              <EditField label="Work location" value={draftDetails.workLocationCountry || ""} onChange={value => updateDetails("workLocationCountry", value)} required />
              {draftDetails.country && <EditSelectField label="State / region of employment" value={draftDetails.workRegion ?? ""} options={draftDetails.country === "India" ? indianStates : ukRegions} onChange={value => updateDetails("workRegion", value)} required />}
            </div></section>
            <section><h3>{employeeDetailSections[1]}</h3><div className="draft-fields draft-two-col">
              <TextField label="Personal email" type="email" value={draftDetails.personalEmail ?? ""} onChange={value => updateDetails("personalEmail", value)} />
              <label className="draft-input-field"><span>Phone number <small className="draft-requirement">*</small></span><PhoneInput country={draftDetails.country} value={draftDetails.phone ?? ""} onChange={value => updateDetails("phone", value)} required /></label>
              <TextField label="Residential address" requirement="*" value={draftDetails.residentialAddress ?? ""} onChange={value => updateDetails("residentialAddress", value)} required multiline />
              <SelectField label="Country of residence" requirement="*" value={draftDetails.residenceCountry ?? ""} options={["India", "UK", "Other"]} placeholder="Choose country" onChange={value => setDraftDetails(current => ({ ...current, residenceCountry: value, residenceRegion: "", postalCode: "" }))} required />
              {draftDetails.residenceCountry === "India" || draftDetails.residenceCountry === "UK" ? <SelectField label="State / region" requirement="*" value={draftDetails.residenceRegion ?? ""} options={draftDetails.residenceCountry === "India" ? indianStates : ukRegions} placeholder="Choose state / region" onChange={value => updateDetails("residenceRegion", value)} required /> : <TextField label="State / region" requirement="*" value={draftDetails.residenceRegion ?? ""} onChange={value => updateDetails("residenceRegion", value)} required />}
              <TextField label="Postcode / PIN code" requirement="*" value={draftDetails.postalCode ?? ""} onChange={value => updateDetails("postalCode", value)} required />
              <label className="draft-input-field"><span>Emergency contact phone</span><PhoneInput country={draftDetails.country} value={draftDetails.emergencyContactPhone ?? ""} onChange={value => updateDetails("emergencyContactPhone", value)} /></label>
            </div></section>
            <CareerDetails country={draftDetails.country} load={false} editing value={draftDetails.career ?? { work_experience: [], education: [] }} onChange={career => setDraftDetails(current => ({ ...current, career }))} />
            <section><h3>{employeeDetailSections[2]}</h3><div className="draft-fields draft-two-col">{profileHrFields.filter(field => ["profilePhoto", "aboutMe"].includes(field.key)).map(field => <HrFieldInput key={field.key} field={field} value={draftDetails.hrFields?.[field.key] ?? ""} onChange={value => updateHrField(field.key, value)} onFileChange={field.key === "profilePhoto" ? setPhotoFile : undefined} allowReadOnlyEdit />)}</div></section>
          </div>}
          {editStep === 1 && <div className="wizard-sections">
            <section><h3>{employeeWorkSetupSections[0]}</h3><div className="draft-fields draft-two-col">
              <SelectField label="Worker category" requirement="*" value={draftDetails.category.startsWith("Consultant") ? "Consultant" : draftDetails.category} options={["Employee", "Consultant", "Intern"]} placeholder="Choose worker category" onChange={value => { updateDetails("category", value); if (value !== "Employee") updateHrField("experienceMonths", ""); if (value === "Employee") updateDetails("workPattern", ""); }} required />
              {draftDetails.category === "Employee" && <ExperienceField value={draftDetails.hrFields?.experienceMonths ?? ""} onChange={value => updateHrField("experienceMonths", value)} />}
              {(draftDetails.category.startsWith("Consultant") || draftDetails.category === "Intern") && <SelectField label={draftDetails.category.startsWith("Consultant") ? "Contract type" : "Work pattern"} requirement="*" value={draftDetails.workPattern} options={draftDetails.category.startsWith("Consultant") ? consultantContractTypes : workPatterns} placeholder={draftDetails.category.startsWith("Consultant") ? "Choose contract type" : "Choose work pattern"} onChange={value => { updateDetails("workPattern", value); if (draftDetails.category.startsWith("Consultant")) updateHrField("contractType", value); }} required />}
              <EditSelectField label="Department" value={draftPerson.department} options={departments} onChange={value => updatePerson("department", value)} required />
              <EditField label="Job title" value={draftPerson.title} onChange={value => updatePerson("title", value)} required />
              <EditSelectField label="Work location type" value={draftDetails.locationType ?? draftDetails.hrFields?.locationType ?? ""} options={["Office", "Hybrid", "Remote"]} onChange={value => { updateDetails("locationType", value); updateHrField("locationType", value); }} required />
              <EditSelectField label="Working schedule" value={draftDetails.workingSchedule || draftDetails.country} options={["India", "UK"]} onChange={value => updateDetails("workingSchedule", value)} required />
              <EditSelectField label="Account access" value={draftDetails.accountAccess ?? "Employee"} options={details.accountAccess === "Super Admin" && !canGrantPrivilegedAccess ? ["Super Admin"] : [...new Set([details.accountAccess ?? "Employee", "Employee", ...(canGrantPrivilegedAccess ? ["Admin", "Super Admin"] : [])])]} onChange={value => updateDetails("accountAccess", value as EmployeeDetails["accountAccess"])} disabled={!canChangeAccess} required />
              <EditSelectField label="Role access" value={draftPerson.designation} options={["Employee", "Manager", "Leadership Team"]} onChange={value => updatePerson("designation", value as Person["designation"])} required />
              {profileEditEmploymentFields.map(field => <HrFieldInput key={field.key} field={field} value={draftDetails.hrFields?.[field.key] ?? ""} onChange={value => updateHrField(field.key, value)} allowReadOnlyEdit />)}
            </div></section>
            <section><h3>{employeeWorkSetupSections[1]}</h3><div className="draft-fields draft-two-col">
              <EditSelectField label="Leave policy" value={draftDetails.hrFields?.leavePolicy ?? ""} options={leavePolicyOptions} onChange={value => updateHrField("leavePolicy", value)} required />
              <EditSelectField label="Holiday policy" value={draftDetails.hrFields?.holidayPolicy ?? ""} options={holidayPolicyOptions} onChange={value => updateHrField("holidayPolicy", value)} required />
              <EditSelectField label="Notice period" value={draftDetails.hrFields?.noticePeriodApplicability ?? ""} options={policyApplicabilityOptions} onChange={value => updateHrField("noticePeriodApplicability", value)} required />
              {draftDetails.hrFields?.noticePeriodApplicability === "Apply" && <EditSelectField label="Notice period (months)" value={draftDetails.hrFields?.noticePeriodMonths ?? ""} options={periodMonthOptions} onChange={value => updateHrField("noticePeriodMonths", value)} required />}
              <EditSelectField label="Probation" value={draftDetails.hrFields?.probationPeriodApplicability ?? ""} options={policyApplicabilityOptions} onChange={value => updateHrField("probationPeriodApplicability", value)} required />
              {draftDetails.hrFields?.probationPeriodApplicability === "Apply" && <EditSelectField label="Probation period (months)" value={draftDetails.hrFields?.probationPeriodMonths ?? ""} options={periodMonthOptions} onChange={value => updateHrField("probationPeriodMonths", value)} required />}
              {draftDetails.country === "UK" && <EditSelectField label="UK compliance policy" value={draftDetails.hrFields?.ukComplianceApplicability ?? ""} options={policyApplicabilityOptions} onChange={value => updateHrField("ukComplianceApplicability", value)} required />}
            </div></section>
          </div>}
          {editStep === 2 && <EmployeeDocumentFields preserveSaved userId={person.id} category={draftDetails.category} country={draftDetails.country} documents={draftDetails.employeeDocuments ?? []} rightToWorkDocuments={draftDetails.rightToWorkDocuments ?? []} customTypes={draftDetails.customDocumentTypes ?? []} onDocumentsChange={updateEmployeeDocuments} onRightToWorkDocumentsChange={documents => updateDetails("rightToWorkDocuments", documents)} onCustomTypesChange={types => updateDetails("customDocumentTypes", types)} />}
          {editError && <p className="draft-error" role="alert">{editError}</p>}
          <footer className="draft-form-actions">{editStep < 2 ? <button className="button button-primary" type="button" onClick={() => { if (editStep === 0 && draftDetails.career && hasInvalidWorkDates(draftDetails.career)) { setEditError("End date must be on or after the start date for work experience."); return; } if (editStep < 2 || editFormRef.current?.reportValidity()) { setEditError(""); setEditStep(index => index + 1); } }}>Continue</button> : <><button className="button button-secondary" type="button" onClick={cancelEdit}>Cancel</button><button className="button button-primary" type="submit" disabled={saving}>{saving ? "Saving..." : "Save changes"}</button></>}</footer>
        </section>
      </form>
    </></section> : <>

      <nav className="people-detail-nav" aria-label="Employee details sections">{[["employee-career", "Overview"], ["employee-employment", "Employment"], ["employee-access", "Department and role"], ["employee-additional", "Additional details"], ...(canViewSensitiveDocuments ? [["employee-documents", "Documents"]] : [])].map(([id, label]) => <a key={id} href={`#${id}`} aria-current={detailSection === id ? "location" : undefined} onClick={() => setDetailSection(id)}>{label}</a>)}</nav>
      <div id="employee-career" className="people-career-section"><CareerDetails country={details.country} load={false} editing={false} value={details.career ?? { work_experience: [], education: [] }} onChange={() => {}} /></div>
      <div className="people-admin-detail-grid"><section id="employee-employment" className="people-detail-section"><h3>Employment and policy</h3><dl className="people-detail-fields"><Field label="Employee ID" value={details.employeeId} /><Field label="Country of employment" value={details.country} /><Field label="Work location" value={details.workLocationCountry || details.country} /><Field label="Working schedule" value={details.workingSchedule || details.country} /><Field label="Work email" value={details.workEmail ?? ""} /><Field label="Joining date" value={details.startDate} /><Field label="Worker category" value={details.category.startsWith("Consultant") ? "Consultant" : details.category} />{details.category === "Employee" && <Field label="Experience" value={formatExperience(details.hrFields?.experienceMonths ?? "")} />}{details.category !== "Employee" && <Field label={details.category.startsWith("Consultant") ? "Contract type" : "Work pattern"} value={details.workPattern} />}{details.country && <Field label="State / region of employment" value={details.workRegion ?? ""} />}<Field label="Work location type" value={details.locationType ?? details.hrFields?.locationType ?? ""} /><Field label="Leave policy" value={details.hrFields?.leavePolicy ?? ""} /><Field label="Holiday policy" value={details.hrFields?.holidayPolicy ?? ""} /><Field label="Notice period" value={details.hrFields?.noticePeriodApplicability === "Apply" ? `Apply · ${details.hrFields?.noticePeriodMonths || "Not set"} months` : details.hrFields?.noticePeriodApplicability ?? ""} /><Field label="Probation" value={details.hrFields?.probationPeriodApplicability === "Apply" ? `Apply · ${details.hrFields?.probationPeriodMonths || "Not set"} months` : details.hrFields?.probationPeriodApplicability ?? ""} />{details.country === "UK" && <Field label="UK compliance policy" value={details.hrFields?.ukComplianceApplicability ?? ""} />}{profileEmploymentFields.map(field => <Field key={field.key} label={field.label} value={details.hrFields?.[field.key] || (details.hrFields?.[`${field.key}Applicability`] === "Not applicable" ? "Not applicable" : "")} />)}</dl></section>
        <section id="employee-access" className="people-detail-section"><h3>Department, role and access</h3><dl className="people-detail-fields"><Field label="Department" value={person.department} /><Field label="Role access" value={person.designation} /><Field label="Account access" value={details.accountAccess ?? "Employee"} /></dl></section>
        <section id="employee-additional" className="people-detail-section"><h3>Additional profile details</h3><dl className="people-detail-fields">{profileRecommendedFields.map(field => <Field key={field.key} label={field.label} value={details.hrFields?.[field.key] ?? ""} />)}<Field label="Date of birth" value={details.dateOfBirth ?? ""} /><Field label="Personal email" value={details.personalEmail ?? ""} /><Field label="Phone number" value={details.phone ?? ""} /><Field label="Residential address" value={details.residentialAddress ?? ""} /><Field label="Country of residence" value={details.residenceCountry ?? ""} /><Field label="State / county / region" value={details.residenceRegion ?? ""} /><Field label="Postcode / PIN code" value={details.postalCode ?? ""} /><Field label="Emergency contact phone" value={details.emergencyContactPhone ?? ""} /></dl></section>
        {canViewSensitiveDocuments && <section id="employee-documents" className="people-detail-section"><h3>Documents</h3><ul className="employee-document-list">{previewDocuments.map(({ type, document }) => <li key={type}><span><strong>{type}</strong><small>{document ? `${document.name} · Uploaded ${document.uploadedAt}${document.expiryDate ? ` · Expires ${document.expiryDate}` : ""}` : "Not uploaded"}</small></span>{document && <span className={`employee-document-status ${document.status === "Verified" ? "is-verified" : document.status === "Needs follow-up" ? "is-follow-up" : "is-pending"}`}>{document.status}</span>}</li>)}</ul></section>}
        
        {canViewSensitiveDocuments && rightToWorkEligible && <section className="people-detail-section"><h3>Right to Work audit history</h3>{details.rightToWorkAudit?.length ? <ol className="rtw-audit-history">{details.rightToWorkAudit.slice().reverse().map(item => <li key={item.id}><strong>{item.status}</strong><span>{item.date} · {item.method} · {item.outcome} · Checked by {item.checkedBy}</span></li>)}</ol> : <p className="people-detail-copy">No check history has been recorded.</p>}</section>}
      </div>
    </>}</section>;
}

function EditField({ label, value, onChange, required = false, readOnly = false, type = "text" }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; readOnly?: boolean; type?: string }) {
  return <label className="people-edit-field"><span>{label}{required && <b className="wizard-asterisk" aria-label="required"> *</b>}</span>{type === "date" ? <DateInput value={value} onChange={onChange} required={required} readOnly={readOnly} /> : <input type={type} min={type === "number" ? 1 : undefined} value={value} onChange={event => onChange(event.target.value)} required={required} readOnly={readOnly} />}</label>;
}

function EditSelectField({ label, value, options, onChange, required = false, disabled = false }: { label: string; value: string; options: string[]; onChange: (value: string) => void; required?: boolean; disabled?: boolean }) {
  return <label className="people-edit-field"><span>{label}{required && <b className="wizard-asterisk" aria-label="required"> *</b>}</span><select value={value} onChange={event => onChange(event.target.value)} required={required} disabled={disabled}><option value="">Choose {label.toLowerCase()}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}</select></label>;
}

function toDateInputValue(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function Field({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>;
}
