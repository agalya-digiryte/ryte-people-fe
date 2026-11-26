export const employeeFormSteps = ["Employee details", "Work setup", "Documents", "Review"] as const;

export const employeeDetailSections = ["Employee identity", "Contact details", "Additional profile details"] as const;
export const employeeWorkSetupSections = ["Employment", "Policies"] as const;
export const employeeDefaultDocumentTypes = ["PAN card", "Aadhaar card", "Resume", "Bank statement / cancelled check"] as const;
export const employeeUkviDocumentType = "UKVI compliance evidence";

export function getEmployeeDocumentTypes(customTypes: string[] = [], existingTypes: string[] = []) {
  return [...new Set([...employeeDefaultDocumentTypes, ...customTypes, ...existingTypes].filter(type => !["Company asset receipt", "UK Right to Work evidence", employeeUkviDocumentType].includes(type)))];
}
