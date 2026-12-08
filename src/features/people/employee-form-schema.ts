export const employeeFormSteps = ["Employee details", "Work setup", "Documents", "Review"] as const;

export const employeeDetailSections = ["Employee identity", "Contact details", "Additional profile details"] as const;
export const employeeWorkSetupSections = ["Employment", "Policies"] as const;
export const employeeDefaultDocumentTypes = ["PAN card", "Aadhaar card", "Resume", "Bank statement / cancelled check", "Education certificate"] as const;
export const employeeExperienceDocumentType = "Experience certificate";
export const employeeUkviDocumentType = "UKVI compliance evidence";

export function getEmployeeDocumentTypes(customTypes: string[] = [], existingTypes: string[] = [], category = "") {
  const types = [...employeeDefaultDocumentTypes, ...(category === "Employee" ? [employeeExperienceDocumentType] : []), ...customTypes.filter(type => category === "Employee" || type.trim().toLowerCase() !== employeeExperienceDocumentType.toLowerCase()), ...existingTypes];
  return [...new Map(types.filter(type => type.trim().toLowerCase() !== employeeUkviDocumentType.toLowerCase())
    .map(type => [type.trim().toLowerCase(), type.trim()])).values()];
}
