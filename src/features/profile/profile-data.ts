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
  phone: "+91 98765 43210",
  personalEmail: "alex.personal@example.com",
  residentialAddress: "Chennai, Tamil Nadu, India",
  residenceCountry: "India",
  residenceRegion: "Tamil Nadu",
  postalCode: "",
  emergencyContactName: "Jordan Lee",
  emergencyContactRelationship: "Spouse",
  emergencyContactPhone: "+91 98765 40000",
  profilePhoto: "",
  extension: "204",
  seating: "Chennai office · 2nd floor",
  bio: "I enjoy working with people to turn good ideas into thoughtful experiences.",
};

export const sensitiveProfileFields = ["phone", "personalEmail", "residentialAddress", "emergencyContactName", "emergencyContactRelationship", "emergencyContactPhone"] as const;
