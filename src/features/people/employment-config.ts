export type EmploymentCountry = "India" | "UK";
export type LegalEntityCountry = EmploymentCountry | "Both";

export type LegalEntity = {
  id: string;
  name: string;
  country: LegalEntityCountry;
};

export type EmploymentPolicy = {
  id: string;
  country: EmploymentCountry;
  entity: string;
  name: string;
  version: string;
  effective: string;
  workLocation: string;
  contractType: string;
  workerStatus: string;
};

export type EmployeeWorkSchedule = {
  workingDays: string[];
  startTime: string;
  endTime: string;
  contractedHours: string;
  timeZone: string;
  gracePeriod?: number;
};

export type CountryWorkSchedule = EmployeeWorkSchedule & { gracePeriod: number };

export const sharedLegalEntityName = "Digi Ryte Private Limited";

export const initialLegalEntities: LegalEntity[] = [
  { id: "entity-shared", name: sharedLegalEntityName, country: "Both" },
];

export const initialEmploymentPolicies: EmploymentPolicy[] = [
  { id: "policy-in", country: "India", entity: sharedLegalEntityName, name: "India people policy", version: "2.4", effective: "2026-04-01", workLocation: "*", contractType: "*", workerStatus: "*" },
  { id: "policy-uk", country: "UK", entity: sharedLegalEntityName, name: "UK people policy", version: "1.2", effective: "2026-01-01", workLocation: "*", contractType: "*", workerStatus: "*" },
];

export const countryWorkSchedules: Record<EmploymentCountry, EmployeeWorkSchedule> = {
  India: { workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], startTime: "09:30", endTime: "18:30", contractedHours: "40", timeZone: "Asia/Kolkata" },
  UK: { workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], startTime: "09:00", endTime: "17:30", contractedHours: "37.5", timeZone: "Europe/London" },
};

export const initialCountryWorkSchedules: Record<EmploymentCountry, CountryWorkSchedule> = {
  India: { ...countryWorkSchedules.India, gracePeriod: 10 },
  UK: { ...countryWorkSchedules.UK, gracePeriod: 10 },
};

export function toEmploymentCountry(country: string): EmploymentCountry | "" {
  if (country === "India") return "India";
  if (country === "UK" || country === "United Kingdom") return "UK";
  return "";
}

export function getDefaultWorkSchedule(country: string, schedules: Record<EmploymentCountry, EmployeeWorkSchedule> = countryWorkSchedules): EmployeeWorkSchedule | undefined {
  const selectedCountry = toEmploymentCountry(country);
  const schedule = selectedCountry ? schedules[selectedCountry] : undefined;
  return schedule ? { ...schedule, workingDays: [...schedule.workingDays] } : undefined;
}
