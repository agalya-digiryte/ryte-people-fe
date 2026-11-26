
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icon";
import type { PreviewRole } from "@/features/dashboard/dashboard";
import { EmployeeDrafts, HrFieldInput, SelectField, TextField, type Draft, type EmployeePreviewRecord } from "@/features/people/employee-drafts";
import { EmployeeDocumentFields } from "@/features/people/employee-document-fields";
import { employeeDetailSections, employeeFormSteps, employeeUkviDocumentType, employeeWorkSetupSections, getEmployeeDocumentTypes } from "@/features/people/employee-form-schema";
import { EmployeeDocumentUpload, type EmployeeDocument, type EmployeeDocumentRecord, type EmployeeDocumentRequest } from "@/features/people/employee-documents";
import { profileEditableFields, type EmployeeAccessSettings, type ProfileEditableField } from "@/features/people/profile-fields";
import { adminDocumentTypes, commonHrFields, consultantContractTypes, holidayPolicyOptions, indiaHrFields, indianStates, leavePolicyOptions, onboardingCountryFields, periodMonthOptions, policyApplicabilityOptions, ukHrFields, ukRightToWorkFields, workPatterns } from "@/features/people/hrms-fields";
import type { CountryWorkSchedule, EmploymentCountry, EmploymentPolicy, LegalEntity } from "@/features/people/employment-config";
import { getDefaultWorkSchedule, type EmployeeWorkSchedule } from "@/features/people/employment-config";
import type { PersonalDetails, ProfileChangeRequest, ProfileUpdateNotice } from "@/features/profile/profile-data";
import { rightToWorkFollowUpDue } from "@/features/people/right-to-work";

type Person = {
  name: string;
  title: string;
  department: string;
  team: string;
  designation: "Employee" | "Manager" | "Leadership Team";
};

type EmployeeDetails = {
  employeeId: string;
  country: string;
  entity?: string;
  workEmail?: string;
  category: string;
  status: string;
  startDate: string;
  workPattern: string;
  workCity?: string;
  workRegion?: string;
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

const people: Person[] = [
  { name: "Alex Lee", title: "Product Designer", department: "Design Team", team: "", designation: "Employee" },
  { name: "Jordan Morgan", title: "Engineering Manager", department: "Development and Operations Team", team: "", designation: "Manager" },
  { name: "Sam Kim", title: "Design Lead", department: "Management Team", team: "", designation: "Leadership Team" },
  { name: "Maya Patel", title: "Software Engineer", department: "Development Team", team: "", designation: "Employee" },
  { name: "Priya Shah", title: "Operations Partner", department: "Operations Team", team: "", designation: "Employee" },
  { name: "Daniel Carter", title: "Sales Manager", department: "Sales Team", team: "", designation: "Manager" },
  { name: "Aisha Khan", title: "QA Engineer", department: "Testing Team", team: "", designation: "Employee" },
  { name: "Oliver Reed", title: "Finance Analyst", department: "Finance", team: "", designation: "Leadership Team" },
  { name: "Erin Brooks", title: "Marketing Specialist", department: "Marketing Team", team: "", designation: "Employee" },
  { name: "Amara James", title: "Consultant", department: "Consultants", team: "", designation: "Employee" },
  { name: "Kiran Das", title: "Consultant", department: "Consultants", team: "", designation: "Employee" },
];

const departments = ["Consultants", "Design Team", "Development and Operations Team", "Development Team", "Finance", "Management Team", "Marketing Team", "Operations Team", "Sales Team", "Testing Team"];

const employeeDetails: Record<string, EmployeeDetails> = {
  "Alex Lee": { employeeId: "DP-1042", country: "India", category: "Employee", status: "Active", startDate: "12 February 2024", workPattern: "Full-time", location: "Chennai · Hybrid", manager: "Sam Kim", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "12 February 2024" }, { event: "Employee handbook acknowledged", date: "14 November 2026" }] },
  "Jordan Morgan": { employeeId: "DP-1018", country: "India", category: "Employee", status: "Active", startDate: "7 August 2023", workPattern: "Full-time", location: "Chennai · Hybrid", manager: "Sam Kim", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "7 August 2023" }, { event: "Employee handbook acknowledged", date: "12 November 2026" }] },
  "Sam Kim": { employeeId: "DP-1001", country: "India", category: "Employee", status: "Active", startDate: "18 July 2022", workPattern: "Full-time", location: "Chennai · Hybrid", manager: "Not assigned", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "18 July 2022" }, { event: "Employee handbook acknowledged", date: "10 November 2026" }] },
  "Maya Patel": { employeeId: "DP-1107", country: "India", category: "Employee", status: "Active", startDate: "6 January 2025", workPattern: "Full-time", location: "Bengaluru · Remote", manager: "Jordan Morgan", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "6 January 2025" }, { event: "Employee handbook acknowledged", date: "15 November 2026" }] },
  "Priya Shah": { employeeId: "DP-1031", country: "India", category: "Employee", status: "Active", startDate: "22 May 2023", workPattern: "Full-time", location: "Chennai · Office", manager: "Sam Kim", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "22 May 2023" }, { event: "Employee handbook acknowledged", date: "13 November 2026" }] },
  "Daniel Carter": { employeeId: "DP-1098", country: "UK", category: "Employee", status: "Active", startDate: "11 March 2024", workPattern: "Full-time", location: "Manchester · Hybrid", manager: "Sam Kim", policy: "UK employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "11 March 2024" }, { event: "Employee handbook acknowledged", date: "11 November 2026" }] },
  "Aisha Khan": { employeeId: "DP-1112", country: "India", category: "Employee", status: "Active", startDate: "7 October 2024", workPattern: "Full-time", location: "Chennai · Hybrid", manager: "Jordan Morgan", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "7 October 2024" }, { event: "Employee handbook acknowledged", date: "12 November 2026" }] },
  "Oliver Reed": { employeeId: "DP-1026", country: "UK", category: "Employee", status: "Active", startDate: "4 September 2023", workPattern: "Full-time", location: "London · Office", manager: "Not assigned", policy: "UK employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "4 September 2023" }, { event: "Employee handbook acknowledged", date: "9 November 2026" }] },
  "Erin Brooks": { employeeId: "DP-1144", country: "India", category: "Employee", status: "Active", startDate: "21 July 2025", workPattern: "Full-time", location: "Chennai · Hybrid", manager: "Sam Kim", policy: "India employee policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "21 July 2025" }, { event: "Employee handbook acknowledged", date: "16 November 2026" }] },
  "Amara James": { employeeId: "DP-1184", country: "UK", category: "Consultant · Full-time", status: "Active", startDate: "2 February 2026", workPattern: "Full-time", location: "Bristol · Remote", manager: "Daniel Carter", policy: "UK consultant policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "2 February 2026" }, { event: "Employee handbook acknowledged", date: "16 November 2026" }] },
  "Kiran Das": { employeeId: "DP-1190", country: "UK", category: "Consultant · Part-time", status: "Active", startDate: "2 February 2026", workPattern: "Part-time", location: "London · Remote", manager: "Daniel Carter", policy: "UK consultant policy · v1.0", documents: [{ name: "Employee handbook acknowledgement", status: "Acknowledged" }, { name: "Code of conduct acknowledgement", status: "Acknowledged" }], activity: [{ event: "Profile created", date: "2 February 2026" }, { event: "Employee handbook acknowledged", date: "16 November 2026" }] },
};

export const employeePickerNames = people.map(person => person.name);
export const approverPickerNames = people.filter(person => person.designation === "Manager" || person.designation === "Leadership Team").map(person => person.name);
export const ukEmployeePickerNames = Object.entries(employeeDetails).filter(([, details]) => details.country === "UK").map(([name]) => name);

type Props = {
  role: PreviewRole;
  eligibleRightToWork: string[];
  rightToWorkReminderDays: string[];
  legalEntities: LegalEntity[];
  policies: EmploymentPolicy[];
  workSchedules: Record<EmploymentCountry, CountryWorkSchedule>;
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
  onEmployeeScheduleChange: (name: string, schedule: EmployeeWorkSchedule) => void;
  onEmployeeCountryChange: (name: string, country: "India" | "UK" | "", previousName?: string) => void;
  onEmployeeDocumentsByNameChange: (name: string, documents: EmployeeDocumentRecord) => void;
};

export function PeopleDirectory({ role, eligibleRightToWork, rightToWorkReminderDays, legalEntities, policies, workSchedules, profilePermissions, employeeAccessByName, employeeDocumentsByName, profileDetailsByName, profileChangeRequests, profileUpdateNotices, onReviewProfileChangeRequest, onAcknowledgeProfileUpdate, onProfilePermissionsChange, onEmployeeAccessChange, onProfileDetailsChange, onEmployeeScheduleChange, onEmployeeCountryChange, onEmployeeDocumentsByNameChange }: Props) {
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("All departments");
    const [designation, setDesignation] = useState("All roles");
  const [directoryPeople, setDirectoryPeople] = useState(people);
  const [directoryDetails, setDirectoryDetails] = useState(employeeDetails);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const returnFocusNameRef = useRef<string | null>(null);
  const canViewAdminDetails = role === "admin" || role === "super-admin" || role === "hr";
  const complianceView = role === "compliance";
  const canReviewProfileChanges = role === "admin" || role === "super-admin" || role === "hr";
  const accessiblePeople = canViewAdminDetails || complianceView ? directoryPeople : directoryPeople.filter(person => directoryDetails[person.name]?.status === "Active");

  function closeProfile() {
    setSelectedPerson(null);
  }

  useEffect(() => {
    if (selectedPerson || !returnFocusNameRef.current) return;
    triggerRef.current?.focus();
    returnFocusNameRef.current = null;
  }, [selectedPerson]);

  function handleEmployeeUpsert(employee: EmployeePreviewRecord) {
    const nextPerson: Person = { name: employee.name, title: employee.title, department: employee.department, team: employee.team, designation: employee.designation };
    const nextDetails: EmployeeDetails = {
      employeeId: employee.employeeId, country: employee.country, entity: employee.entity, workEmail: employee.workEmail, category: employee.category, status: employee.status,
      lifecycleStatus: employee.lifecycleStatus, hrFields: employee.hrFields, dateOfBirth: employee.dateOfBirth, personalEmail: employee.personalEmail, phone: employee.phone, residentialAddress: employee.residentialAddress, residenceCountry: employee.residenceCountry, residenceRegion: employee.residenceRegion, postalCode: employee.postalCode, emergencyContactName: employee.emergencyContactName, emergencyContactRelationship: employee.emergencyContactRelationship, emergencyContactPhone: employee.emergencyContactPhone, startDate: employee.startDate, workPattern: employee.workPattern,
      workCity: employee.workCity, workRegion: employee.workRegion, locationType: employee.locationType,
      location: employee.location, policy: employee.policy,
      accountAccess: employee.accountAccess, documentAccess: employee.documentAccess, accessPermissions: employee.accessPermissions,
      documents: employee.employeeDocuments.map(document => ({ name: `${document.type} · ${document.name}`, status: document.status })),
      employeeDocuments: employee.employeeDocuments, rightToWorkDocuments: employee.rightToWorkDocuments,
      customDocumentTypes: employee.customDocumentTypes,
      rightToWorkAudit: employee.rightToWorkAudit,
      activity: employee.activity,
    };
    setDirectoryPeople(current => {
      const existing = current.filter(person => person.name !== employee.previousName);
      return existing.some(person => person.name === employee.name) ? existing.map(person => person.name === employee.name ? nextPerson : person) : [nextPerson, ...existing];
    });
    setDirectoryDetails(current => {
      const next = { ...current };
      if (employee.previousName && employee.previousName !== employee.name) delete next[employee.previousName];
      next[employee.name] = { ...next[employee.name], ...nextDetails };
      return next;
    });
    onEmployeeAccessChange(employee.name, { accountAccess: employee.accountAccess, designation: employee.designation, accessPermissions: employee.accessPermissions, documentAccess: employee.documentAccess, editableProfileFields: employee.editableProfileFields });
    onEmployeeScheduleChange(employee.name, employee.workSchedule);
    onProfilePermissionsChange(employee.name, employee.editableProfileFields);
    onProfileDetailsChange(employee.name, {
      dateOfBirth: employee.dateOfBirth, phone: employee.phone, personalEmail: employee.personalEmail,
      residentialAddress: employee.residentialAddress, residenceCountry: employee.residenceCountry, residenceRegion: employee.residenceRegion, postalCode: employee.postalCode,
      emergencyContactName: employee.emergencyContactName, emergencyContactRelationship: employee.emergencyContactRelationship, emergencyContactPhone: employee.emergencyContactPhone,
      profilePhoto: employee.hrFields.profilePhoto ?? "", extension: employee.hrFields.extension ?? "", seating: employee.hrFields.seating ?? "", bio: employee.hrFields.aboutMe ?? "",
    });
    onEmployeeDocumentsByNameChange(employee.name, { employeeDocuments: employee.employeeDocuments, rightToWorkDocuments: employee.rightToWorkDocuments, documentRequests: employeeDocumentsByName[employee.name]?.documentRequests ?? [] });
    onEmployeeCountryChange(employee.name, employee.country as "India" | "UK", employee.previousName);
  }

  const visiblePeople = useMemo(() => accessiblePeople.filter(person => {
    const term = query.trim().toLowerCase();
    const matchesQuery = !term || `${person.name} ${person.title} ${person.department} ${person.team} ${person.designation}`.toLowerCase().includes(term);
    return matchesQuery && (department === "All departments" || person.department === department)
      && (designation === "All roles" || person.designation === designation);
  }), [accessiblePeople, query, department, designation]);

  if (selectedPerson) return <ProfileDetail
    person={selectedPerson}
    details={{
      ...directoryDetails[selectedPerson.name],
      ...(employeeAccessByName[selectedPerson.name] ?? {}),
      ...(profileDetailsByName[selectedPerson.name] ? {
        dateOfBirth: profileDetailsByName[selectedPerson.name].dateOfBirth,
        phone: profileDetailsByName[selectedPerson.name].phone,
        personalEmail: profileDetailsByName[selectedPerson.name].personalEmail,
        residentialAddress: profileDetailsByName[selectedPerson.name].residentialAddress,
        residenceCountry: profileDetailsByName[selectedPerson.name].residenceCountry,
        residenceRegion: profileDetailsByName[selectedPerson.name].residenceRegion,
        postalCode: profileDetailsByName[selectedPerson.name].postalCode,
        emergencyContactName: profileDetailsByName[selectedPerson.name].emergencyContactName,
        emergencyContactRelationship: profileDetailsByName[selectedPerson.name].emergencyContactRelationship,
        emergencyContactPhone: profileDetailsByName[selectedPerson.name].emergencyContactPhone,
        hrFields: { ...directoryDetails[selectedPerson.name].hrFields, profilePhoto: profileDetailsByName[selectedPerson.name].profilePhoto, extension: profileDetailsByName[selectedPerson.name].extension, seating: profileDetailsByName[selectedPerson.name].seating, aboutMe: profileDetailsByName[selectedPerson.name].bio },
      } : {}),
      ...(employeeDocumentsByName[selectedPerson.name] ?? {}),
    }}
    adminView={canViewAdminDetails}
    complianceView={complianceView}
    canViewSensitiveDocuments={role === "admin" || role === "super-admin" || role === "hr" && (employeeAccessByName[selectedPerson.name]?.documentAccess ?? directoryDetails[selectedPerson.name].documentAccess ?? []).includes("HR") || role === "compliance" && (employeeAccessByName[selectedPerson.name]?.documentAccess ?? directoryDetails[selectedPerson.name].documentAccess ?? []).includes("Compliance")}
    rightToWorkEligible={directoryDetails[selectedPerson.name].country === "UK"}
    rightToWorkReminderDays={rightToWorkReminderDays}
    editableFields={profilePermissions[selectedPerson.name] ?? [...profileEditableFields]}
    existingWorkEmails={Object.entries(directoryDetails).filter(([name]) => name !== selectedPerson.name).map(([, item]) => item.workEmail?.toLowerCase()).filter((value): value is string => Boolean(value))}
    legalEntities={legalEntities}
    policies={policies}
    onClose={closeProfile}
    onSave={(updatedPerson, updatedDetails, updatedEditableFields) => {
      const previousName = selectedPerson.name;
      const selectedPolicy = policies.find(policy => `${policy.name} · v${policy.version}` === updatedDetails.policy);
      const schedule = getDefaultWorkSchedule(updatedDetails.country, workSchedules);
      setDrafts(current => current.map(draft => draft.id !== updatedDetails.employeeId ? draft : {
        ...draft, legalName: updatedPerson.name, jobTitle: updatedPerson.title, department: updatedPerson.department,
        country: updatedDetails.country as Draft["country"], entity: updatedDetails.entity ?? "", category: (updatedDetails.category.startsWith("Consultant") ? "Consultant" : updatedDetails.category) as Draft["category"],
        workPattern: updatedDetails.workPattern as Draft["workPattern"], workCity: updatedDetails.workCity ?? "", workRegion: updatedDetails.workRegion ?? "",
        workEmail: updatedDetails.workEmail ?? "", startDate: updatedDetails.startDate, dateOfBirth: updatedDetails.dateOfBirth ?? "",
        personalEmail: updatedDetails.personalEmail ?? "", phone: updatedDetails.phone ?? "", address: updatedDetails.residentialAddress ?? "",
        residenceCountry: (updatedDetails.residenceCountry ?? "") as Draft["residenceCountry"], residenceRegion: updatedDetails.residenceRegion ?? "", postalCode: updatedDetails.postalCode ?? "",
        hrFields: { ...updatedDetails.hrFields, team: updatedPerson.team },
        employeeDocuments: updatedDetails.employeeDocuments ?? draft.employeeDocuments,
        rightToWorkDocuments: updatedDetails.rightToWorkDocuments ?? draft.rightToWorkDocuments,
        customDocumentTypes: updatedDetails.customDocumentTypes ?? draft.customDocumentTypes,
        rightToWorkAudit: updatedDetails.rightToWorkAudit ?? draft.rightToWorkAudit,
        onboarding: draft.onboarding ? { ...draft.onboarding, ...(draft.country !== updatedDetails.country && schedule ? { workingDays: schedule.workingDays, startTime: schedule.startTime, endTime: schedule.endTime, contractedHours: schedule.contractedHours, timeZone: schedule.timeZone, gracePeriod: schedule.gracePeriod } : {}), locationType: updatedDetails.locationType ?? "", policy: selectedPolicy?.id ?? "", accountAccess: (updatedDetails.accountAccess ?? "Employee") as "Employee" | "Admin" | "Super Admin", designation: updatedPerson.designation } : draft.onboarding,
      }));
      returnFocusNameRef.current = updatedPerson.name;
      setSelectedPerson(updatedPerson);
      setDirectoryPeople(current => current.map(person => person.name === previousName ? updatedPerson : person));
      setDirectoryDetails(current => {
        const next = { ...current };
        if (previousName !== updatedPerson.name) delete next[previousName];
        next[updatedPerson.name] = updatedDetails;
        return next;
      });
      onEmployeeDocumentsByNameChange(updatedPerson.name, { employeeDocuments: updatedDetails.employeeDocuments ?? [], rightToWorkDocuments: updatedDetails.rightToWorkDocuments ?? [], documentRequests: updatedDetails.documentRequests ?? [] });
      onProfilePermissionsChange(updatedPerson.name, updatedEditableFields);
      onEmployeeAccessChange(updatedPerson.name, { accountAccess: updatedDetails.accountAccess ?? "Employee", designation: updatedPerson.designation, accessPermissions: updatedDetails.accessPermissions ?? ["Employee"], documentAccess: updatedDetails.documentAccess ?? ["Admin"], editableProfileFields: updatedEditableFields });
      if (updatedDetails.country !== directoryDetails[previousName]?.country) {
        const defaultSchedule = getDefaultWorkSchedule(updatedDetails.country, workSchedules);
        if (defaultSchedule) onEmployeeScheduleChange(updatedPerson.name, defaultSchedule);
      }
      onProfileDetailsChange(updatedPerson.name, {
        dateOfBirth: updatedDetails.dateOfBirth ?? "", phone: updatedDetails.phone ?? "", personalEmail: updatedDetails.personalEmail ?? "", residentialAddress: updatedDetails.residentialAddress ?? "",
        residenceCountry: updatedDetails.residenceCountry ?? "", residenceRegion: updatedDetails.residenceRegion ?? "", postalCode: updatedDetails.postalCode ?? "",
        emergencyContactName: updatedDetails.emergencyContactName ?? "", emergencyContactRelationship: updatedDetails.emergencyContactRelationship ?? "", emergencyContactPhone: updatedDetails.emergencyContactPhone ?? "",
        profilePhoto: updatedDetails.hrFields?.profilePhoto ?? "", extension: updatedDetails.hrFields?.extension ?? "", seating: updatedDetails.hrFields?.seating ?? "", bio: updatedDetails.hrFields?.aboutMe ?? "",
      });
      onEmployeeCountryChange(updatedPerson.name, updatedDetails.country as "India" | "UK" | "", previousName);
      setSelectedPerson(updatedPerson);
    }}
  />;

  return <>
  <div hidden={showDrafts}>
  <section className="people-directory" aria-labelledby="people-heading">
    <header className="people-directory-heading"><div><h1 id="people-heading">People<span className="title-period">.</span></h1><p>Find colleagues by name, department or team.</p></div><div className="people-heading-actions"><span className="people-total">{visiblePeople.length} of {accessiblePeople.length} colleagues</span>{canViewAdminDetails && <button className="button button-primary people-add-employee" onClick={() => setShowDrafts(true)}>Add employee</button>}</div></header>
    {canReviewProfileChanges && profileChangeRequests.some(request => request.status === "Pending") && <section className="profile-change-review" aria-labelledby="profile-change-review-title"><div><h2 id="profile-change-review-title">Profile changes waiting for review</h2><p>Verify sensitive employee changes before updating the profile.</p></div>{profileChangeRequests.filter(request => request.status === "Pending").map(request => <article key={request.id}><div><strong>{request.employeeName}</strong><small>{request.requestedAt} · {Object.entries(request.changes).map(([field, value]) => `${field === "phone" ? "Phone number" : field === "personalEmail" ? "Personal email" : field === "residentialAddress" ? "Residential address" : field === "emergencyContactName" ? "Emergency contact name" : field === "emergencyContactRelationship" ? "Emergency contact relationship" : "Emergency contact phone"}: ${value}`).join(" · ")}</small></div><div><button className="button button-secondary" onClick={() => onReviewProfileChangeRequest(request.id, false)}>Reject</button><button className="button button-primary" onClick={() => onReviewProfileChangeRequest(request.id, true)}>Approve update</button></div></article>)}</section>}
    {canReviewProfileChanges && profileUpdateNotices.some(notice => !notice.acknowledged) && <section className="profile-change-review" aria-label="Non-sensitive profile updates"><div><h2>Employee profile updates</h2><p>Non-sensitive edits are saved immediately and recorded here for HR follow-up.</p></div>{profileUpdateNotices.filter(notice => !notice.acknowledged).map(notice => <article key={notice.id}><div><strong>{notice.employeeName}</strong><small>{notice.updatedAt} · Updated {notice.fields.join(", ")}</small></div><div><button className="button button-secondary" onClick={() => onAcknowledgeProfileUpdate(notice.id)}>Mark reviewed</button></div></article>)}</section>}
    <div className="people-toolbar"><label className="people-search"><Icon name="search" /><span className="sr-only">Search colleagues</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, job title or department" /></label><label className="people-filter"><span>Department</span><select value={department} onChange={event => setDepartment(event.target.value)}><option>All departments</option>{departments.map(value => <option key={value}>{value}</option>)}</select></label><label className="people-filter"><span>Role</span><select value={designation} onChange={event => setDesignation(event.target.value)}><option>All roles</option><option>Employee</option><option>Manager</option><option>Leadership Team</option></select></label></div>
    {visiblePeople.length ? <div className="people-grid" aria-live="polite">{visiblePeople.map(person => <button className="person-card" type="button" key={person.name} aria-label={`View profile summary for ${person.name}`} ref={person.name === returnFocusNameRef.current ? node => { if (node) triggerRef.current = node; } : undefined} onClick={event => { triggerRef.current = event.currentTarget; returnFocusNameRef.current = person.name; setSelectedPerson(person); }}><span className="person-avatar" aria-hidden="true">{person.name.split(" ").map(part => part[0]).join("")}</span><span className="person-info"><strong>{person.name}</strong><span>{person.title}</span><small>{person.department}{person.team && <> <span aria-hidden="true">·</span> {person.team}</>}</small><small>{directoryDetails[person.name]?.lifecycleStatus ?? directoryDetails[person.name]?.status ?? "Active"}</small></span><span className={`person-designation ${person.designation === "Employee" ? "" : "is-designated"}`}>{person.designation}</span></button>)}</div> : <div className="people-empty"><span className="empty-icon"><Icon name="search" /></span><h2>No colleagues match those filters</h2><p>Try a different name or clear one of the filters.</p><button className="button button-secondary" onClick={() => { setQuery(""); setDepartment("All departments"); setDesignation("All roles"); }}>Clear filters</button></div>}
    <footer className="page-footer"><span>Ryte People</span><span>Directory access follows your account permissions.</span></footer>
  </section>
  </div>
  <div hidden={!showDrafts}>
    {canViewAdminDetails ? <EmployeeDrafts drafts={drafts} setDrafts={setDrafts} onBack={() => setShowDrafts(false)} eligibleRightToWork={eligibleRightToWork} rightToWorkReminderDays={rightToWorkReminderDays} legalEntities={legalEntities} policies={policies} workSchedules={workSchedules} onProfilePermissionsChange={onProfilePermissionsChange} onEmployeeAccessChange={onEmployeeAccessChange} onEmployeeUpsert={handleEmployeeUpsert} /> : <section className="people-restricted"><h1>Employee onboarding</h1><p>Admin or HR access is required to add employees.</p></section>}
  </div>
  </>;
}

function ProfileDetail({ person, details, adminView, complianceView, canViewSensitiveDocuments, rightToWorkEligible, rightToWorkReminderDays, editableFields, existingWorkEmails, legalEntities, policies, onClose, onSave }: { person: Person; details: EmployeeDetails; adminView: boolean; complianceView: boolean; canViewSensitiveDocuments: boolean; rightToWorkEligible: boolean; rightToWorkReminderDays: string[]; editableFields: ProfileEditableField[]; existingWorkEmails: string[]; legalEntities: LegalEntity[]; policies: EmploymentPolicy[]; onClose: () => void; onSave: (person: Person, details: EmployeeDetails, editableFields: ProfileEditableField[]) => void }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editStep, setEditStep] = useState(0);
  const profileEditSteps = employeeFormSteps.slice(0, 3);
  const [editError, setEditError] = useState("");
  const editFormRef = useRef<HTMLFormElement>(null);
  const [draftPerson, setDraftPerson] = useState(person);
  const [draftDetails, setDraftDetails] = useState(details);
  const [saved, setSaved] = useState(false);
  const [rtwError, setRtwError] = useState("");
  const profileHrFields = onboardingCountryFields(draftDetails.country, draftDetails.country === "UK" && rightToWorkEligible, draftDetails.hrFields ?? {});
  const profileEmploymentFields = profileHrFields.filter(field => field.status !== "Recommended" && !["team", "assetReceipt", "policyVersion"].includes(field.key));
  const profileEditEmploymentFields = profileEmploymentFields;
  const profileDocumentTypes = adminDocumentTypes.filter(type => type !== "Company asset receipt");
  const profileRecommendedFields = profileHrFields.filter(field => field.status === "Recommended");
  const employeeDocumentTypes = getEmployeeDocumentTypes(details.customDocumentTypes, (details.employeeDocuments ?? []).map(document => document.type));
  const previewDocuments = [
    ...employeeDocumentTypes.map(type => ({ type, document: details.employeeDocuments?.find(document => document.type === type && document.status !== "Deleted") })),
    ...(details.country === "UK" ? [{ type: employeeUkviDocumentType, document: details.rightToWorkDocuments?.find(document => document.type === employeeUkviDocumentType && document.status !== "Deleted") }] : []),
  ];
  function cancelEdit() {
    setDraftPerson(person);
    setDraftDetails(details);
    setSaved(false);
    setEditError("");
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
  function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const requiredValues = [draftPerson.name, draftDetails.workEmail, draftDetails.dateOfBirth, draftDetails.startDate, draftDetails.country, draftDetails.phone, draftDetails.residentialAddress, draftDetails.residenceCountry, draftDetails.residenceRegion, draftDetails.postalCode, draftDetails.category, draftDetails.workPattern, draftPerson.department, draftPerson.title, draftDetails.workCity, ...(draftDetails.country === "India" ? [draftDetails.workRegion] : []), draftDetails.locationType ?? draftDetails.hrFields?.locationType, draftDetails.accountAccess, draftPerson.designation, draftDetails.hrFields?.leavePolicy, draftDetails.hrFields?.holidayPolicy, draftDetails.hrFields?.noticePeriodApplicability, ...(draftDetails.hrFields?.noticePeriodApplicability === "Apply" ? [draftDetails.hrFields?.noticePeriodMonths] : []), draftDetails.hrFields?.probationPeriodApplicability, ...(draftDetails.hrFields?.probationPeriodApplicability === "Apply" ? [draftDetails.hrFields?.probationPeriodMonths] : []), draftDetails.hrFields?.ukComplianceApplicability];
    if (requiredValues.some(value => !value?.trim())) { setEditError("Complete all required fields in Employee details and Work setup before saving."); setEditStep(requiredValues.slice(0, 10).some(value => !value?.trim()) ? 0 : 1); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draftDetails.workEmail ?? "")) { setEditError("Enter a valid work email address."); setEditStep(0); return; }
    if (existingWorkEmails.includes((draftDetails.workEmail ?? "").trim().toLowerCase())) { setEditError("This work email is already assigned to another employee."); setEditStep(0); return; }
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
    onSave({ ...draftPerson, team: "" }, { ...draftDetails, entity, category: draftDetails.category.startsWith("Consultant") ? `Consultant · ${draftDetails.workPattern}` : draftDetails.category, workCity, workRegion, locationType, location: [workCity, workRegion, locationType].filter(Boolean).join(" · "), policy: policy ? `${policy.name} · v${policy.version}` : "", accessPermissions, hrFields: { ...draftDetails.hrFields, locationType, ...(draftDetails.category.startsWith("Consultant") ? { contractType: draftDetails.workPattern } : {}), policyVersion: policy?.version ?? "" } }, editableFields);
    setSaved(true);
    setIsEditing(false);
  }
  return <section className={`people-detail-page ${adminView ? "is-admin-detail" : "is-colleague-summary"}`} aria-labelledby="people-detail-title"><button className="people-profile-back" onClick={onClose} autoFocus>← Back to People</button><header className="people-detail-header"><div className="people-detail-identity"><span className="person-avatar" aria-hidden="true">{person.name.split(" ").map(part => part[0]).join("")}</span><div><h2 id="people-detail-title">{person.name}</h2><p>{person.title} · {person.department}</p></div></div><div className="people-detail-header-actions">{adminView && !isEditing && <button className="button button-secondary people-edit-button" onClick={() => { setDraftPerson(person); setDraftDetails(details); setSaved(false); setEditError(""); setEditStep(0); setIsEditing(true); }}><Icon name="edit" />Edit profile</button>}</div></header>
    {complianceView ? <><section className="people-detail-section"><h3>Restricted compliance evidence</h3><p className="people-detail-copy">Access is granted per employee record by an authorised administrator.</p>{canViewSensitiveDocuments ? <><EmployeeDocumentUpload title="Employee compliance documents" description="Review evidence and maintain its approved retention schedule." uploadOwner="Admin" canReview documentTypes={adminDocumentTypes} documents={details.employeeDocuments ?? []} onChange={updateEmployeeDocuments} />{rightToWorkEligible && <EmployeeDocumentUpload title="Right to Work evidence" description="Review the current evidence and three-month renewal record." uploadOwner="Admin" canReview renewalMonths={3} documentTypes={["UK Right to Work evidence"]} documents={details.rightToWorkDocuments ?? []} onChange={documents => setDraftDetails(current => ({ ...current, rightToWorkDocuments: documents }))} />}</> : <p className="people-detail-copy">You are not assigned document access for this employee.</p>}</section>{canViewSensitiveDocuments && rightToWorkEligible && <section className="people-detail-section"><h3>Right to Work audit history</h3>{details.rightToWorkAudit?.length ? <ol className="rtw-audit-history">{details.rightToWorkAudit.slice().reverse().map(item => <li key={item.id}><strong>{item.status}</strong><span>{item.date} · {item.method} · {item.outcome} · Checked by {item.checkedBy}</span></li>)}</ol> : <p className="people-detail-copy">No check history has been recorded.</p>}</section>}<footer className="people-detail-actions"><button className="button button-primary" onClick={onClose}>Close</button></footer></> : !adminView ? <><section className="colleague-summary"><h3>Colleague summary</h3><dl className="people-detail-fields"><Field label="Department" value={person.department} /><Field label="Job title" value={person.title} /><Field label="Team" value={person.team || "Not assigned"} /><Field label="Role" value={person.designation} /></dl></section><p className="people-summary-note">This summary contains work-facing details only. For questions about employment records, contact an administrator.</p><footer className="people-detail-actions"><button className="button button-primary" onClick={onClose}>Done</button></footer></> : isEditing ? <section className="people-edit-page" aria-labelledby="people-edit-title"><>
      <h1 id="people-edit-title">Edit profile</h1>
      <p className="people-admin-detail-note">Update work and employment details.</p>
      <form ref={editFormRef} onSubmit={saveProfile}>
        <ol className="wizard-steps" aria-label="Profile edit progress">{profileEditSteps.map((label, index) => <li key={label} className={index === editStep ? "is-current" : index < editStep ? "is-complete" : ""} aria-current={index === editStep ? "step" : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
        <section className="draft-form wizard-panel">
          <header className="wizard-heading"><div><h2>{profileEditSteps[editStep]}</h2><p>{editStep === 0 ? "Update the employee’s personal and contact information." : editStep === 1 ? "Update role, access and policy assignments." : "Manage the employee’s documents."}</p></div>{editStep < 2 && <span className="wizard-required-key"><span aria-hidden="true">*</span> Required</span>}</header>
          {editStep === 0 && <div className="wizard-sections">
            <section><h3>{employeeDetailSections[0]}</h3><div className="draft-fields draft-two-col">
              <TextField label="Employee ID" value={draftDetails.employeeId} onChange={value => updateDetails("employeeId", value)} disabled />
              <TextField label="Legal full name" requirement="*" value={draftPerson.name} onChange={value => updatePerson("name", value)} required />
              <TextField label="Work email" requirement="*" type="email" value={draftDetails.workEmail ?? ""} onChange={value => updateDetails("workEmail", value)} required />
              <TextField label="Date of birth" requirement="*" type="date" value={toDateInputValue(draftDetails.dateOfBirth ?? "")} onChange={value => updateDetails("dateOfBirth", value)} required />
              <TextField label="Joining / contracted start date" requirement="*" type="date" value={toDateInputValue(draftDetails.startDate)} onChange={value => updateDetails("startDate", value)} required />
              <SelectField label="Country of employment" requirement="*" value={draftDetails.country} options={["India", "UK"]} placeholder="Choose country" onChange={changeEmploymentCountry} required />
            </div></section>
            <section><h3>{employeeDetailSections[1]}</h3><div className="draft-fields draft-two-col">
              <TextField label="Personal email" type="email" value={draftDetails.personalEmail ?? ""} onChange={value => updateDetails("personalEmail", value)} />
              <TextField label="Phone number" requirement="*" type="tel" value={draftDetails.phone ?? ""} onChange={value => updateDetails("phone", value)} required />
              <TextField label="Residential address" requirement="*" value={draftDetails.residentialAddress ?? ""} onChange={value => updateDetails("residentialAddress", value)} required multiline />
              <SelectField label="Country of residence" requirement="*" value={draftDetails.residenceCountry ?? ""} options={["India", "UK", "Other"]} placeholder="Choose country" onChange={value => setDraftDetails(current => ({ ...current, residenceCountry: value, residenceRegion: "", postalCode: "" }))} required />
              <TextField label="State / county / region" requirement="*" value={draftDetails.residenceRegion ?? ""} onChange={value => updateDetails("residenceRegion", value)} required />
              <TextField label="Postcode / PIN code" requirement="*" value={draftDetails.postalCode ?? ""} onChange={value => updateDetails("postalCode", value)} required />
              <TextField label="Emergency contact name" value={draftDetails.emergencyContactName ?? ""} onChange={value => updateDetails("emergencyContactName", value)} />
              <TextField label="Emergency contact relationship" value={draftDetails.emergencyContactRelationship ?? ""} onChange={value => updateDetails("emergencyContactRelationship", value)} />
              <TextField label="Emergency contact phone" type="tel" value={draftDetails.emergencyContactPhone ?? ""} onChange={value => updateDetails("emergencyContactPhone", value)} />
            </div></section>
            <section><h3>{employeeDetailSections[2]}</h3><div className="draft-fields draft-two-col">{profileHrFields.filter(field => ["profilePhoto", "extension", "seating", "aboutMe"].includes(field.key)).map(field => <HrFieldInput key={field.key} field={field} value={draftDetails.hrFields?.[field.key] ?? ""} onChange={value => updateHrField(field.key, value)} allowReadOnlyEdit />)}</div></section>
          </div>}
          {editStep === 1 && <div className="wizard-sections">
            <section><h3>{employeeWorkSetupSections[0]}</h3><div className="draft-fields draft-two-col">
              <SelectField label="Worker category" requirement="*" value={draftDetails.category.startsWith("Consultant") ? "Consultant" : draftDetails.category} options={["Employee", "Consultant", "Intern"]} placeholder="Choose worker category" onChange={value => { updateDetails("category", value); if (value !== "Consultant") updateDetails("workPattern", ""); }} required />
              <SelectField label={draftDetails.category.startsWith("Consultant") ? "Contract type" : "Work pattern"} requirement="*" value={draftDetails.workPattern} options={draftDetails.category.startsWith("Consultant") ? consultantContractTypes : workPatterns} placeholder={draftDetails.category.startsWith("Consultant") ? "Choose contract type" : "Choose work pattern"} onChange={value => { updateDetails("workPattern", value); if (draftDetails.category.startsWith("Consultant")) updateHrField("contractType", value); }} required />
              <EditSelectField label="Department" value={draftPerson.department} options={departments} onChange={value => updatePerson("department", value)} required />
              <EditField label="Job title" value={draftPerson.title} onChange={value => updatePerson("title", value)} required />
              <EditField label="Work city" value={draftDetails.workCity ?? draftDetails.location.split(" · ")[0] ?? ""} onChange={value => updateDetails("workCity", value)} required />
              {draftDetails.country === "India" && <EditSelectField label="State of employment" value={draftDetails.workRegion ?? ""} options={indianStates} onChange={value => updateDetails("workRegion", value)} required />}
              <EditSelectField label="Work location type" value={draftDetails.locationType ?? draftDetails.hrFields?.locationType ?? ""} options={["Office", "Hybrid", "Remote"]} onChange={value => { updateDetails("locationType", value); updateHrField("locationType", value); }} required />
              <EditSelectField label="Account access" value={draftDetails.accountAccess ?? "Employee"} options={["Admin", "Super Admin", "Employee"]} onChange={value => updateDetails("accountAccess", value as EmployeeDetails["accountAccess"])} required />
              <EditSelectField label="Role" value={draftPerson.designation} options={["Employee", "Manager", "Leadership Team"]} onChange={value => updatePerson("designation", value as Person["designation"])} required />
              {profileEditEmploymentFields.map(field => <HrFieldInput key={field.key} field={field} value={draftDetails.hrFields?.[field.key] ?? ""} onChange={value => updateHrField(field.key, value)} allowReadOnlyEdit />)}
            </div></section>
            <section><h3>{employeeWorkSetupSections[1]}</h3><div className="draft-fields draft-two-col">
              <EditSelectField label="Leave policy" value={draftDetails.hrFields?.leavePolicy ?? ""} options={leavePolicyOptions} onChange={value => updateHrField("leavePolicy", value)} required />
              <EditSelectField label="Holiday policy" value={draftDetails.hrFields?.holidayPolicy ?? ""} options={holidayPolicyOptions} onChange={value => updateHrField("holidayPolicy", value)} required />
              <EditSelectField label="Notice period" value={draftDetails.hrFields?.noticePeriodApplicability ?? ""} options={policyApplicabilityOptions} onChange={value => updateHrField("noticePeriodApplicability", value)} required />
              {draftDetails.hrFields?.noticePeriodApplicability === "Apply" && <EditSelectField label="Notice period (months)" value={draftDetails.hrFields?.noticePeriodMonths ?? ""} options={periodMonthOptions} onChange={value => updateHrField("noticePeriodMonths", value)} required />}
              <EditSelectField label="Probation" value={draftDetails.hrFields?.probationPeriodApplicability ?? ""} options={policyApplicabilityOptions} onChange={value => updateHrField("probationPeriodApplicability", value)} required />
              {draftDetails.hrFields?.probationPeriodApplicability === "Apply" && <EditSelectField label="Probation period (months)" value={draftDetails.hrFields?.probationPeriodMonths ?? ""} options={periodMonthOptions} onChange={value => updateHrField("probationPeriodMonths", value)} required />}
              <EditSelectField label="UK compliance policy" value={draftDetails.hrFields?.ukComplianceApplicability ?? ""} options={policyApplicabilityOptions} onChange={value => updateHrField("ukComplianceApplicability", value)} required />
            </div></section>
          </div>}
          {editStep === 2 && <EmployeeDocumentFields country={draftDetails.country} documents={draftDetails.employeeDocuments ?? []} rightToWorkDocuments={draftDetails.rightToWorkDocuments ?? []} customTypes={draftDetails.customDocumentTypes ?? []} onDocumentsChange={updateEmployeeDocuments} onRightToWorkDocumentsChange={documents => updateDetails("rightToWorkDocuments", documents)} onCustomTypesChange={types => updateDetails("customDocumentTypes", types)} />}
          {editError && <p className="draft-error" role="alert">{editError}</p>}
          <footer className="draft-form-actions">{editStep > 0 && <button className="button button-secondary" type="button" onClick={() => { setEditError(""); setEditStep(index => index - 1); }}>Back</button>}{editStep < 2 ? <button className="button button-primary" type="button" onClick={() => { if (editStep < 2 || editFormRef.current?.reportValidity()) { setEditError(""); setEditStep(index => index + 1); } }}>Continue</button> : <><button className="button button-secondary" type="button" onClick={cancelEdit}>Cancel</button><button className="button button-primary" type="submit">Save changes</button></>}</footer>
        </section>
      </form>
    </></section> : <>
      <div className="people-admin-detail-grid"><section className="people-detail-section"><h3>Employment and policy</h3><dl className="people-detail-fields"><Field label="Employee ID" value={details.employeeId} /><Field label="Country of employment" value={details.country} /><Field label="Work email" value={details.workEmail ?? ""} /><Field label="Joining / contracted start date" value={details.startDate} /><Field label="Worker category" value={details.category.startsWith("Consultant") ? "Consultant" : details.category} /><Field label={details.category.startsWith("Consultant") ? "Contract type" : "Work pattern"} value={details.workPattern} /><Field label="Work city" value={details.workCity ?? details.location.split(" · ")[0] ?? ""} />{details.country === "India" && <Field label="State of employment" value={details.workRegion ?? ""} />}<Field label="Work location type" value={details.locationType ?? details.hrFields?.locationType ?? ""} /><Field label="Leave policy" value={details.hrFields?.leavePolicy ?? ""} /><Field label="Holiday policy" value={details.hrFields?.holidayPolicy ?? ""} /><Field label="Notice period" value={details.hrFields?.noticePeriodApplicability === "Apply" ? `Apply · ${details.hrFields?.noticePeriodMonths || "Not set"} months` : details.hrFields?.noticePeriodApplicability ?? ""} /><Field label="Probation" value={details.hrFields?.probationPeriodApplicability === "Apply" ? `Apply · ${details.hrFields?.probationPeriodMonths || "Not set"} months` : details.hrFields?.probationPeriodApplicability ?? ""} /><Field label="UK compliance policy" value={details.hrFields?.ukComplianceApplicability ?? ""} />{profileEmploymentFields.map(field => <Field key={field.key} label={field.label} value={details.hrFields?.[field.key] || (details.hrFields?.[`${field.key}Applicability`] === "Not applicable" ? "Not applicable" : "")} />)}</dl></section>
        <section className="people-detail-section"><h3>Department, role and access</h3><dl className="people-detail-fields"><Field label="Department" value={person.department} /><Field label="Role" value={person.designation} /><Field label="Account access" value={details.accountAccess ?? "Employee"} /></dl></section>
        <section className="people-detail-section"><h3>Additional profile details</h3><dl className="people-detail-fields">{profileRecommendedFields.map(field => <Field key={field.key} label={field.label} value={details.hrFields?.[field.key] ?? ""} />)}<Field label="Date of birth" value={details.dateOfBirth ?? ""} /><Field label="Personal email" value={details.personalEmail ?? ""} /><Field label="Phone number" value={details.phone ?? ""} /><Field label="Residential address" value={details.residentialAddress ?? ""} /><Field label="Country of residence" value={details.residenceCountry ?? ""} /><Field label="State / county / region" value={details.residenceRegion ?? ""} /><Field label="Postcode / PIN code" value={details.postalCode ?? ""} /><Field label="Emergency contact name" value={details.emergencyContactName ?? ""} /><Field label="Emergency contact relationship" value={details.emergencyContactRelationship ?? ""} /><Field label="Emergency contact phone" value={details.emergencyContactPhone ?? ""} /></dl></section>
        {canViewSensitiveDocuments && <section className="people-detail-section"><h3>Documents</h3><ul className="employee-document-list">{previewDocuments.map(({ type, document }) => <li key={type}><span><strong>{type}</strong><small>{document ? `${document.name} · Uploaded ${document.uploadedAt}${document.expiryDate ? ` · Expires ${document.expiryDate}` : ""}` : "Not uploaded"}</small></span>{document && <span className={`employee-document-status ${document.status === "Verified" ? "is-verified" : document.status === "Needs follow-up" ? "is-follow-up" : "is-pending"}`}>{document.status}</span>}</li>)}</ul></section>}
        
        {canViewSensitiveDocuments && rightToWorkEligible && <section className="people-detail-section"><h3>Right to Work audit history</h3>{details.rightToWorkAudit?.length ? <ol className="rtw-audit-history">{details.rightToWorkAudit.slice().reverse().map(item => <li key={item.id}><strong>{item.status}</strong><span>{item.date} · {item.method} · {item.outcome} · Checked by {item.checkedBy}</span></li>)}</ol> : <p className="people-detail-copy">No check history has been recorded.</p>}</section>}
      </div>{saved && <p className="people-edit-success" role="status">Profile changes saved.</p>}<footer className="people-detail-actions"><button className="button button-primary" onClick={onClose}>Back to People</button></footer>
    </>}</section>;
}

function EditField({ label, value, onChange, required = false, readOnly = false, type = "text" }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; readOnly?: boolean; type?: string }) {
  return <label className="people-edit-field"><span>{label}{required && <b className="wizard-asterisk" aria-label="required"> *</b>}</span><input type={type} min={type === "number" ? 1 : undefined} value={value} onChange={event => onChange(event.target.value)} required={required} readOnly={readOnly} /></label>;
}

function EditSelectField({ label, value, options, onChange, required = false }: { label: string; value: string; options: string[]; onChange: (value: string) => void; required?: boolean }) {
  return <label className="people-edit-field"><span>{label}{required && <b className="wizard-asterisk" aria-label="required"> *</b>}</span><select value={value} onChange={event => onChange(event.target.value)} required={required}><option value="">Choose {label.toLowerCase()}</option>{options.map(option => <option key={option} value={option}>{option}</option>)}</select></label>;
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
