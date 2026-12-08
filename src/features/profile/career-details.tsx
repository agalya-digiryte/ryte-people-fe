import { DateInput } from "@/components/date-input";
import { useEffect, useState } from "react";
import { userApi } from "@/lib/user-api";

export type WorkExperience = { company_name: string; job_title: string; from_date: string; to_date: string; job_description: string };
export type Education = { university_name: string; degree_or_diploma: string; field_of_study: string; date_of_completion: string };
export type Career = { work_experience: WorkExperience[]; education: Education[] };
export const hasInvalidWorkDates = (career: Career) => career.work_experience.some(item => item.from_date && item.to_date && item.to_date < item.from_date);
const empty: Career = { work_experience: [], education: [] };
const workFields = [["company_name", "Company name"], ["job_title", "Job title"], ["from_date", "From date"], ["to_date", "To date"], ["job_description", "Job description"]] as const;
const educationFields = [["university_name", "University name"], ["degree_or_diploma", "Degree or diploma"], ["field_of_study", "Field of study"], ["date_of_completion", "Date of completion"]] as const;

export function CareerDetails({ editing, value, onChange, load = true }: { editing: boolean; value: Career; onChange: (value: Career) => void; load?: boolean }) {
  const [error, setError] = useState("");
  useEffect(() => {
    if (!load) return;
    let active = true;
    userApi<{ profile: Partial<Career> }>("/user/profile").then(result => {
      if (active) onChange({ work_experience: result.profile.work_experience ?? [], education: result.profile.education ?? [] });
    }).catch(() => { if (active) setError("Unable to load work experience and education."); });
    return () => { active = false; };
  }, [onChange, load]);
  const setWork = (index: number, key: keyof WorkExperience, next: string) => onChange({ ...value, work_experience: value.work_experience.map((item, i) => i === index ? { ...item, [key]: next } : item) });
  const setEducation = (index: number, key: keyof Education, next: string) => onChange({ ...value, education: value.education.map((item, i) => i === index ? { ...item, [key]: next } : item) });
  return <section className="profile-panel career-details"><div className="profile-panel-heading"><div><h2>Work experience and education</h2></div><span className="profile-readonly">{editing ? "Editable" : "Profile details"}</span></div><h3>Work experience</h3>{error && <p className="form-error" role="alert">{error}</p>}
    {value.work_experience.map((item, index) => <fieldset key={index}><legend>Work experience {index + 1}</legend><div className="profile-form-grid">{workFields.map(([key, label]) => <div className="field" key={key}><label htmlFor={`work-${index}-${key}`}>{label}</label>{editing ? key === "job_description" ? <textarea id={`work-${index}-${key}`} value={item[key]} maxLength={4000} onChange={e => setWork(index, key, e.target.value)} /> : key.endsWith("date") ? <><DateInput id={`work-${index}-${key}`} value={item[key]} min={key === "to_date" ? item.from_date || undefined : undefined} aria-invalid={key === "to_date" && Boolean(item.from_date && item.to_date && item.to_date < item.from_date)} aria-describedby={key === "to_date" && item.from_date && item.to_date && item.to_date < item.from_date ? `work-${index}-date-error` : undefined} onChange={value => setWork(index, key, value)} />{key === "to_date" && item.from_date && item.to_date && item.to_date < item.from_date && <small id={`work-${index}-date-error`} className="form-error" role="alert">End date must be on or after the start date.</small>}</> : <input id={`work-${index}-${key}`} type="text" value={item[key]} maxLength={4000} onChange={e => setWork(index, key, e.target.value)} /> : <p>{item[key] || "Not provided"}</p>}</div>)}</div>{editing && <button type="button" className="button button-secondary" onClick={() => onChange({ ...value, work_experience: value.work_experience.filter((_, i) => i !== index) })}>Remove experience</button>}</fieldset>)}
    {!value.work_experience.length && <p>{editing ? "Add your previous roles." : "Not provided"}</p>}{editing && <button type="button" className="button button-secondary" onClick={() => onChange({ ...value, work_experience: [...value.work_experience, { company_name: "", job_title: "", from_date: "", to_date: "", job_description: "" }] })}>Add work experience</button>}
    <h3>Education</h3>{value.education.map((item, index) => <fieldset key={index}><legend>Education {index + 1}</legend><div className="profile-form-grid">{educationFields.map(([key, label]) => <div className="field" key={key}><label htmlFor={`education-${index}-${key}`}>{label}</label>{editing ? key === "date_of_completion" ? <DateInput id={`education-${index}-${key}`} value={item[key]} onChange={value => setEducation(index, key, value)} /> : <input id={`education-${index}-${key}`} type="text" value={item[key]} maxLength={4000} onChange={e => setEducation(index, key, e.target.value)} /> : <p>{item[key] || "Not provided"}</p>}</div>)}</div>{editing && <button type="button" className="button button-secondary" onClick={() => onChange({ ...value, education: value.education.filter((_, i) => i !== index) })}>Remove education</button>}</fieldset>)}
    {!value.education.length && <p>{editing ? "Add your education." : "Not provided"}</p>}{editing && <button type="button" className="button button-secondary" onClick={() => onChange({ ...value, education: [...value.education, { university_name: "", degree_or_diploma: "", field_of_study: "", date_of_completion: "" }] })}>Add education</button>}
  </section>;
}
