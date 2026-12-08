// Fields shared by the onboarding wizard and the employee profile editor.
export const hrUserFields = [
  "actualStartDate", "experienceMonths", "extension", "seating", "aboutMe", "indiaIdentityType", "indiaIdentityReference",
  "educationExperience", "ukWorkerStatus", "ukContactHistory", "holidayYearStart", "holidayEntitlement",
  "holidayAccrualMethod", "absenceRules", "sspAssessmentStatus", "pensionAssessmentStatus",
  "pensionAssessmentDate", "pensionEnrolmentDate", "pensionNotices", "pensionRecords", "rtwCheckMethod",
  "rtwCheckDate", "rtwCheckOutcome", "rtwIdentityMatch", "rtwCheckedBy", "rtwPermissionCategory",
  "rtwRestrictions", "rtwExpiryDate", "rtwFollowUpDue", "rtwShareCode", "rtwOnlineResult", "rtwEcsReference",
  "rtwComplianceStatus", "leavePolicy", "holidayPolicy", "noticePeriodApplicability", "noticePeriodMonths",
  "probationApplicability", "probationMonths", "ukComplianceApplicability", "policyVersion",
] as const;

export function userFieldName(field: string): string {
  if (field === "probationPeriodApplicability") return "probation_applicability";
  if (field === "probationPeriodMonths") return "probation_months";
  return field.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
}

export function hrFieldsToUser(fields: Record<string, string>): Record<string, string | number | null> {
  const mapped: Record<string, string | number | null> = {};
  for (const key of hrUserFields) {
    const source = key === "probationApplicability" ? "probationPeriodApplicability" : key === "probationMonths" ? "probationPeriodMonths" : key;
    if (!(source in fields)) continue;
    const value = fields[source];
    mapped[userFieldName(source)] = value ? (["experienceMonths", "noticePeriodMonths", "probationPeriodMonths"].includes(source) ? Number(value) : value) : null;
  }
  return mapped;
}

export function hrFieldsFromUser(details: Record<string, unknown>): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const key of hrUserFields) {
    const name = userFieldName(key);
    const target = key === "probationApplicability" ? "probationPeriodApplicability" : key === "probationMonths" ? "probationPeriodMonths" : key;
    if (details[name] != null) fields[target] = String(details[name]);
  }
  if (details.profile_photo_name) fields.profilePhoto = String(details.profile_photo_name);
  return fields;
}
