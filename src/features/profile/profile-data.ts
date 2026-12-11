export type PersonalDetails = {
  dateOfBirth: string;
  phone: string;
  personalEmail: string;
  residentialAddress: string;
  residenceCountry: string;
  residenceRegion: string;
  postalCode: string;
  emergencyContactName: string;
  emergencyContactRelationship: string;
  emergencyContactPhone: string;
  profilePhoto: string;
  extension: string;
  seating: string;
  bio: string;
};

export function changedProfileFields(draft: PersonalDetails, saved: PersonalDetails): (keyof PersonalDetails)[] {
  return (Object.keys(draft) as (keyof PersonalDetails)[]).filter(key => draft[key].trim() !== saved[key].trim());
}

export type SensitiveProfileChanges = Pick<PersonalDetails, "phone" | "personalEmail" | "residentialAddress" | "emergencyContactName" | "emergencyContactRelationship" | "emergencyContactPhone">;

export type ProfileChangeRequest = {
  id: string;
  employeeName: string;
  changes: Partial<SensitiveProfileChanges>;
  requestedAt: string;
  status: "Pending" | "Approved" | "Rejected";
  reviewedBy?: string;
  reviewedAt?: string;
};

export type ProfileUpdateNotice = {
  id: string;
  employeeName: string;
  fields: string[];
  updatedAt: string;
  acknowledged: boolean;
};

export const initialProfileDetails: PersonalDetails = {
  dateOfBirth: "",
  phone: "",
  personalEmail: "",
  residentialAddress: "",
  residenceCountry: "",
  residenceRegion: "",
  postalCode: "",
  emergencyContactName: "",
  emergencyContactRelationship: "",
  emergencyContactPhone: "",
  profilePhoto: "",
  extension: "",
  seating: "",
  bio: "",
};

export const sensitiveProfileFields = ["phone", "personalEmail", "residentialAddress", "emergencyContactName", "emergencyContactRelationship", "emergencyContactPhone"] as const;
