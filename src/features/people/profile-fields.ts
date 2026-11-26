export const profileEditableFields = [
  "Phone number",
  "Personal email",
  "Residential address",
  "Emergency contact",
  "Extension",
  "Seating / work area",
  "About me",
] as const;

export type ProfileEditableField = (typeof profileEditableFields)[number];

export type EmployeeAccessSettings = {
  accountAccess: "Employee" | "Admin" | "Super Admin" | "HR" | "Compliance";
  designation: "Employee" | "Manager" | "Leadership Team";
  accessPermissions: string[];
  documentAccess: string[];
  editableProfileFields: ProfileEditableField[];
};

export const defaultProfileEditableFields: ProfileEditableField[] = [
  "Phone number",
  "Extension",
  "Seating / work area",
  "About me",
];
