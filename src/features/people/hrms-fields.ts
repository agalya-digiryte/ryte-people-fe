export type HrFieldStatus = "Required" | "Conditional" | "Recommended";
export type HrFieldType = "text" | "email" | "tel" | "number" | "date" | "select" | "textarea" | "file";

export type HrField = {
  key: string;
  label: string;
  status: HrFieldStatus;
  type?: HrFieldType;
  options?: string[];
  help?: string;
  readOnly?: boolean;
  showWhen?: (values: Record<string, string>) => boolean;
};

export const workPatterns = ["Full-time", "Part-time"];
export const consultantContractTypes = workPatterns;
export const leavePolicyOptions = ["India leave policy", "UK leave policy", "Consultant leave policy", "No leave policy"];
export const holidayPolicyOptions = ["India holiday policy", "UK holiday policy"];
export const policyApplicabilityOptions = ["Apply", "Do not apply"];
export const periodMonthOptions = Array.from({ length: 24 }, (_, index) => String(index + 1));
export const indianStates = ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"];
export const ukRegions = ["England", "Scotland", "Wales", "Northern Ireland"];

export function onboardingCountryFields(country: string, rightToWorkEligible: boolean, values: Record<string, string>): HrField[] {
  return [
    ...commonHrFields.filter(field => ["actualStartDate", "profilePhoto", "extension", "seating", "aboutMe"].includes(field.key)),
    ...(country === "India" ? indiaHrFields.filter(field => !["assetReceipt", "indiaLeavePolicy", "indiaHolidayCalendar"].includes(field.key)) : country === "UK" ? ukHrFields.filter(field => field.key !== "ukHolidayCalendar") : []),
    ...(rightToWorkEligible ? ukRightToWorkFields : []),
  ].filter(field => !field.showWhen || field.showWhen(values));
}

export const commonHrFields: HrField[] = [
  { key: "contractType", label: "Contract type", status: "Required", type: "select", options: consultantContractTypes },
  { key: "locationType", label: "Work location type", status: "Required", type: "select", options: ["Office", "Hybrid", "Remote"] },
  { key: "actualStartDate", label: "Actual start date", status: "Conditional", type: "date", help: "Complete when the actual start differs from the contracted start date." },
  { key: "team", label: "Team", status: "Required", help: "Record the employee’s team separately from their department." },
  { key: "policyVersion", label: "Policy version", status: "Required", readOnly: true, help: "Filled from the assigned country policy version." },
  { key: "profilePhoto", label: "Profile photo", status: "Recommended", type: "file" },
  { key: "extension", label: "Work extension", status: "Recommended" },
  { key: "seating", label: "Seating / work area", status: "Recommended" },
  { key: "aboutMe", label: "About me", status: "Recommended", type: "textarea" },
];

export const indiaHrFields: HrField[] = [
  { key: "indiaLeavePolicy", label: "Assigned leave policy", status: "Required", type: "select", options: ["India employee leave policy", "India consultant leave policy", "India intern leave policy"] },
  { key: "indiaHolidayCalendar", label: "Holiday calendar", status: "Required", type: "select", options: ["India · 2026", "India · 2027"] },
  { key: "indiaIdentityType", label: "Identity verification type", status: "Conditional", type: "select", options: ["Aadhaar", "Passport", "Voter ID", "Driving licence", "Other verified ID"], help: "Select only when identity verification is required for this worker." },
  { key: "indiaIdentityReference", label: "Restricted identity reference", status: "Conditional", help: "Store only the minimum identifier needed for the approved verification." , showWhen: values => Boolean(values.indiaIdentityType) },
  { key: "educationExperience", label: "Education / experience evidence", status: "Conditional", type: "textarea", help: "Collect when required for the role." },
  { key: "assetReceipt", label: "Company asset receipt", status: "Conditional", type: "select", options: ["Issued", "Pending", "Not applicable"] },
];

export const ukHrFields: HrField[] = [
  { key: "ukWorkerStatus", label: "Legal employment / worker status", status: "Required", type: "select", options: ["Employee", "Worker", "Self-employed consultant", "Intern"], help: "Record the assessed status; do not infer this only from the worker category." },
  { key: "ukHolidayCalendar", label: "Assigned holiday calendar", status: "Required", type: "select", options: ["England · 2026", "Scotland · 2026", "Wales · 2026", "Northern Ireland · 2026", "England · 2027", "Scotland · 2027", "Wales · 2027", "Northern Ireland · 2027"] },
  { key: "ukContactHistory", label: "UK address / contact history", status: "Conditional", type: "textarea", help: "Record prior contact or address changes where needed." },
  { key: "holidayYearStart", label: "Holiday year starts", status: "Required", type: "date" },
  { key: "holidayEntitlement", label: "Annual holiday entitlement (days)", status: "Required", type: "number", help: "Enter the assigned contractual and policy entitlement." },
  { key: "holidayAccrualMethod", label: "Holiday accrual method", status: "Required", type: "select", options: ["Annual entitlement", "Monthly accrual", "Hours-based accrual", "Other"] },
  { key: "absenceRules", label: "Sickness and absence rules", status: "Required", type: "textarea", help: "Record working-time, sickness and absence handling that applies to this employee." },
  { key: "sspAssessmentStatus", label: "Statutory Sick Pay assessment", status: "Required", type: "select", options: ["Eligible", "Not eligible", "Not applicable"] },
  { key: "pensionAssessmentStatus", label: "Workplace pension assessment", status: "Required", type: "select", options: ["Not assessed", "Eligible", "Enrolled", "Deferred", "Not eligible"] },
  { key: "pensionAssessmentDate", label: "Pension assessment date", status: "Required", type: "date" },
  { key: "pensionEnrolmentDate", label: "Pension enrolment date", status: "Conditional", type: "date", showWhen: values => values.pensionAssessmentStatus === "Enrolled" },
  { key: "pensionNotices", label: "Pension notices and dates", status: "Required", type: "textarea", help: "Record notice type, recipient and sent date, or explain why a notice was not applicable." },
  { key: "pensionRecords", label: "Pension assessment record", status: "Required", type: "textarea", help: "Record the eligibility outcome and any enrolment or deferral action." },
];

export const ukRightToWorkFields: HrField[] = [
  { key: "rtwCheckMethod", label: "Right to Work check method", status: "Required", type: "select", options: ["Online Home Office check", "Manual document check", "Other prescribed route", "Employer Checking Service"] },
  { key: "rtwCheckDate", label: "Check date", status: "Required", type: "date" },
  { key: "rtwCheckOutcome", label: "Check outcome", status: "Required", type: "select", options: ["Right to work confirmed", "Follow-up required", "Unable to confirm"] },
  { key: "rtwIdentityMatch", label: "Identity match", status: "Required", type: "select", options: ["Confirmed", "Needs review"] },
  { key: "rtwCheckedBy", label: "Checked by", status: "Required" },
  { key: "rtwPermissionCategory", label: "Permission category", status: "Required", type: "select", options: ["Time-limited permission", "Permanent permission", "Other prescribed route"] },
  { key: "rtwRestrictions", label: "Work restrictions", status: "Conditional", type: "textarea" },
  { key: "rtwExpiryDate", label: "Permission expiry date", status: "Conditional", type: "date", showWhen: values => values.rtwPermissionCategory === "Time-limited permission" },
  { key: "rtwFollowUpDue", label: "Next Right to Work follow-up due", status: "Conditional", type: "date", readOnly: true, showWhen: values => values.rtwPermissionCategory === "Time-limited permission" },
  { key: "rtwShareCode", label: "Share code", status: "Conditional", showWhen: values => values.rtwCheckMethod === "Online Home Office check" },
  { key: "rtwOnlineResult", label: "Online check result", status: "Conditional", type: "select", options: ["Saved", "Needs review"], showWhen: values => values.rtwCheckMethod === "Online Home Office check" },
  { key: "rtwEcsReference", label: "ECS reference / Positive Verification Notice", status: "Conditional", showWhen: values => values.rtwCheckMethod === "Employer Checking Service" },
  { key: "rtwComplianceStatus", label: "Compliance status", status: "Required", readOnly: true },
];

export const requiredEmployeeDocuments = [
  "Offer / appointment letter",
  "Employment / engagement contract",
  "NDA",
  "Employee handbook acknowledgement",
  "Identity verification evidence",
];

export const ukRequiredEmployeeDocuments = [
  ...requiredEmployeeDocuments,
  "Written particulars of employment",
  "Workplace pension assessment record",
];

export const adminDocumentTypes = [
  ...requiredEmployeeDocuments,
  "Probation confirmation letter",
  "Education / experience evidence",
  "Company asset receipt",
  "Workplace pension assessment record",
  "Written particulars of employment",
  "UK Right to Work evidence",
  "Other restricted employee document",
];

export const employeeDocumentTypes = [
  "Requested personal document",
  "Declaration",
  "Identity evidence",
  "Other requested document",
];
