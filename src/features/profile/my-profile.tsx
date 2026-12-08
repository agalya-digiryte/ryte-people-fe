import { showToast } from "@/components/toast";
import { CareerDetails, hasInvalidWorkDates, type Career } from "@/features/profile/career-details";
import { useWorkspaceBack } from "@/components/workspace-back";

import { useEffect, useState, type FormEvent } from "react";
import { ExperienceField, formatExperience } from "@/features/people/experience-field";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { type PersonalDetails, type ProfileUpdateNotice } from "@/features/profile/profile-data";
import { userApi } from "@/lib/user-api";

const profileKeys: Record<keyof PersonalDetails, string> = {
  dateOfBirth: "date_of_birth", phone: "phone", personalEmail: "personal_email", residentialAddress: "residential_address",
  residenceCountry: "residence_country", residenceRegion: "residence_region", postalCode: "postal_code",
  emergencyContactName: "emergency_contact_name", emergencyContactRelationship: "emergency_contact_relationship",
  emergencyContactPhone: "emergency_contact_phone", profilePhoto: "profile_photo_name", extension: "extension",
  seating: "seating", bio: "about_me",
};
const permissionFor: Partial<Record<keyof PersonalDetails, string>> = {
  personalEmail: "Personal email", emergencyContactPhone: "Emergency contact", bio: "About me",
};

type EditableSection = "additional";

export function MyProfile({ details, onDetailsChange, onNotifyHr, rightToWorkEligible }: { details: PersonalDetails; onDetailsChange: (details: PersonalDetails) => void; onNotifyHr: (notice: ProfileUpdateNotice) => void; rightToWorkEligible: boolean }) {
  const [draft, setDraft] = useState(details);
  const [editingSection, setEditingSection] = useState<EditableSection | null>(null);
  useWorkspaceBack(() => { if (!saving) cancelEditing(); }, Boolean(editingSection), "My Profile", 20);
  const [phoneError, setPhoneError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emergencyPhoneError, setEmergencyPhoneError] = useState("");
  const [editableFields, setEditableFields] = useState<string[]>([]);
  const [profileError, setProfileError] = useState("");
  const [saving, setSaving] = useState(false);
  const [userId, setUserId] = useState("");
  const [employmentCountry, setEmploymentCountry] = useState("");
  const [workProfile, setWorkProfile] = useState<Record<string, unknown>>({});
  const [experience, setExperience] = useState("");
  const [draftExperience, setDraftExperience] = useState("");
  const [career, setCareer] = useState<Career>({ work_experience: [], education: [] });
  const [draftCareer, setDraftCareer] = useState<Career>({ work_experience: [], education: [] });
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  useEffect(() => {
    let active = true;
    userApi<{ profile: Record<string, unknown>; editable_fields: string[]; country?: string; work_profile?: Record<string, unknown> }>("/user/profile").then(result => {
      if (!result.work_profile) throw new Error("The dev backend is still returning the older profile response. Deploy the latest backend before these work details can load.");
      if (!active) return;
      const loaded = { ...details };
      for (const key of Object.keys(profileKeys) as (keyof PersonalDetails)[]) {
        const value = result.profile[profileKeys[key]];
        loaded[key] = typeof value === "string" ? value : "";
      }
      setEditableFields(result.editable_fields);
      setWorkProfile(result.work_profile ?? {});
      setExperience(String(result.work_profile?.experience_months ?? ""));
      setEmploymentCountry(result.country ?? "");
      onDetailsChange(loaded);
    }).catch(error => { if (active) setProfileError(error instanceof Error ? error.message : "Unable to load your profile. Please refresh and try again."); });
    return () => { active = false; };
    // Load the signed-in profile once; local edits are tracked separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { userApi<{ id: string }>("/user/get-user").then(user => setUserId(user.id)).catch(() => setProfileError("Unable to load your profile.")); }, []);


  function startEditing(section: EditableSection) {
    setPhotoFile(null);
    setRemovePhoto(false);
    setDraft(details);
    setDraftExperience(experience);
    setDraftCareer(structuredClone(career));
    setPhoneError("");
    setEmailError("");
    setEmergencyPhoneError("");
    setDraftCareer(structuredClone(career));
    setEditingSection(section);
  }

  function cancelEditing() {
    setPhotoFile(null);
    setRemovePhoto(false);
    setDraft(details);
    setDraftCareer(structuredClone(career));
    setPhoneError("");
    setEmailError("");
    setEmergencyPhoneError("");
    setEditingSection(null);
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasInvalidWorkDates(draftCareer)) { setProfileError("End date must be on or after the start date for work experience."); return; }
    if (draft.personalEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.personalEmail.trim())) {
      setEmailError("Enter a valid personal email address.");
      document.getElementById("profile-personal-email")?.focus();
      return;
    }
    if (draft.emergencyContactPhone.trim() && (!/^[+\d\s().-]{1,25}$/.test(draft.emergencyContactPhone.trim()) || draft.emergencyContactPhone.replace(/\D/g, "").length < 7)) {
      setEmergencyPhoneError("Enter an emergency phone number with at least 7 digits.");
      document.getElementById("profile-emergency-phone")?.focus();
      return;
    }
    const nextDetails = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()])) as PersonalDetails;
    const changedFields = (Object.keys(nextDetails) as (keyof PersonalDetails)[]).filter(key => nextDetails[key] !== details[key] || (key === "profilePhoto" && (photoFile || removePhoto)));
    const experienceChanged = draftExperience !== experience;
    const photoChanged = Boolean(photoFile || removePhoto);
    const careerChanged = JSON.stringify(draftCareer) !== JSON.stringify(career);
    if (changedFields.length || experienceChanged || careerChanged || photoChanged) {
      if (changedFields.some(key => key !== "profilePhoto" && (!permissionFor[key] || !editableFields.includes(permissionFor[key]!)))) {
        setProfileError("You don't have permission to edit one or more selected fields.");
        return;
      }
      setSaving(true); setProfileError("");
      try {
        const changes: Record<string, string | number | null> = Object.fromEntries(changedFields.filter(key => key !== "profilePhoto").map(key => [profileKeys[key], nextDetails[key] || null]));
        if (removePhoto) changes.profile_photo_ref = null;
        if (experienceChanged) changes.experience_months = draftExperience ? Number(draftExperience) : null;
        if (careerChanged) Object.assign(changes, draftCareer);
        if (photoFile) {
          setRemovePhoto(false);
          if (!userId || photoFile.size > 4 * 1024 * 1024) throw new Error("Select a profile photo no larger than 4 MB.");
          const bytes = new Uint8Array(await photoFile.arrayBuffer());
          let binary = "";
          for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
          const photo = await userApi<{ document_id: string }>("/documents", { method: "POST", body: JSON.stringify({ user_id: userId, document_type: "Profile photo", name: photoFile.name, content_type: photoFile.type, content_base64: btoa(binary) }) });
          changes.profile_photo_ref = photo.document_id;
        }
        await userApi("/user/profile", { method: "PATCH", body: JSON.stringify(changes) });
        if (removePhoto && userId) {
          const docs = await userApi<{ documents: { document_id: string; type: string }[] }>(`/documents/${encodeURIComponent(userId)}`);
          const photo = docs.documents.find(document => document.type === "Profile photo");
          if (photo) await userApi(`/documents/${encodeURIComponent(userId)}/${photo.document_id}`, { method: "DELETE" });
        }
        onDetailsChange(nextDetails);
        setExperience(draftExperience);
        setRemovePhoto(false);
        setCareer(draftCareer);
      } catch (error) {
        setProfileError(error instanceof Error ? error.message : "Unable to save your profile.");
        return;
      } finally { setSaving(false); }
    }
    setPhoneError("");
    setEmailError("");
    setEmergencyPhoneError("");
    setEditingSection(null);
    showToast(changedFields.length || experienceChanged || careerChanged || photoChanged ? "Your profile was updated." : "No profile changes to save.");
  }

  return <div className="profile-page">
    <header className="profile-page-heading"><div><h1 className="sr-only">My profile</h1></div></header>

    {profileError && <p className="form-error" role="alert">{profileError}</p>}
    <div className="profile-layout profile-layout-single"><div className="profile-main">
      <section className="profile-panel" aria-labelledby="additional-heading"><div className="profile-panel-heading"><div><h2 id="additional-heading">Additional profile details</h2></div>{!editingSection && <button className="button button-secondary" onClick={() => startEditing("additional")}>Edit profile</button>}</div>
        {editingSection === "additional" ? <section className="people-edit-page profile-fullscreen-editor" aria-labelledby="additional-edit-heading"><h1 id="additional-edit-heading">Edit profile</h1><p className="profile-form-note">Fields shown in boxes can be updated. Other profile details are read-only.</p><dl className="profile-details profile-edit-readonly">{Object.entries(workProfile).filter(([key]) => key !== "experience_months").map(([key, value]) => <Detail key={key} label={key.replaceAll("_", " ")} value={String(value ?? "")} />)}</dl><form onSubmit={saveDetails} noValidate>{profileError && <p className="form-error" role="alert">{profileError}</p>}<div className="profile-form-grid"><div className="field profile-full"><label htmlFor="profile-photo">Profile photo <span className="profile-edit-hint">Editable</span></label><input id="profile-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => { const file = event.target.files?.[0] ?? null; setPhotoFile(file); setRemovePhoto(false); setDraft({ ...draft, profilePhoto: file?.name ?? details.profilePhoto }); }} />{draft.profilePhoto && <p className="field-hint">Selected: {removePhoto ? "Photo will be removed" : draft.profilePhoto}</p>}{(draft.profilePhoto || photoFile) && <button type="button" className="button button-secondary profile-photo-remove" onClick={() => { setPhotoFile(null); setRemovePhoto(true); setDraft(current => ({ ...current, profilePhoto: "" })); }}>Remove profile photo</button>}</div>{workProfile.category === "Employee" && <ExperienceField value={draftExperience} onChange={setDraftExperience} />}<div className="field profile-full"><label htmlFor="profile-bio">About me <span className="profile-edit-hint">Editable</span></label><textarea id="profile-bio" disabled={!editableFields.includes("About me")} maxLength={300} rows={4} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} aria-describedby="profile-bio-hint" /><p className="field-hint" id="profile-bio-hint">Optional Â· {draft.bio.length}/300 characters</p></div><div className="field"><label htmlFor="profile-date-of-birth">Date of birth</label><span className="profile-readonly-value">{draft.dateOfBirth || "Not provided"}</span></div><div className="field"><label htmlFor="profile-personal-email">Personal email <span className="profile-edit-hint">Editable</span></label><input id="profile-personal-email" disabled={!editableFields.includes("Personal email")} type="email" autoComplete="email" value={draft.personalEmail} onChange={event => { setDraft({ ...draft, personalEmail: event.target.value }); setEmailError(""); }} aria-invalid={!!emailError} aria-describedby={emailError ? "profile-email-error" : undefined} />{emailError && <p className="field-error" id="profile-email-error">{emailError}</p>}</div><div className="field"><label htmlFor="profile-phone">Personal phone</label><span className="profile-readonly-value">{draft.phone || "Not provided"}</span>{phoneError && <p className="field-error" id="profile-phone-error">{phoneError}</p>}</div><div className="field profile-full"><label htmlFor="profile-address">Residential address</label><span className="profile-readonly-value">{draft.residentialAddress || "Not provided"}</span></div><div className="field"><label htmlFor="profile-residence-country">Country of residence</label><span className="profile-readonly-value">{draft.residenceCountry || "Not provided"}</span></div><div className="field"><label htmlFor="profile-residence-region">State / county / region</label><span className="profile-readonly-value">{draft.residenceRegion || "Not provided"}</span></div><div className="field"><label htmlFor="profile-postal-code">Postcode / PIN code</label><span className="profile-readonly-value">{draft.postalCode || "Not provided"}</span></div><div className="field"><label htmlFor="profile-emergency-phone">Emergency contact phone</label><input id="profile-emergency-phone" disabled={!editableFields.includes("Emergency contact")} type="tel" maxLength={25} value={draft.emergencyContactPhone} onChange={event => { setDraft({ ...draft, emergencyContactPhone: event.target.value }); setEmergencyPhoneError(""); }} aria-invalid={!!emergencyPhoneError} aria-describedby={emergencyPhoneError ? "profile-emergency-phone-error" : undefined} />{emergencyPhoneError && <p className="field-error" id="profile-emergency-phone-error">{emergencyPhoneError}</p>}</div></div><CareerDetails editing value={draftCareer} onChange={setDraftCareer} load={false} /><div className="profile-form-actions"><button type="button" className="button button-secondary" onClick={cancelEditing}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Savingâ€¦" : "Save changes"}</button></div></form></section> : <><dl className="profile-details"><Detail label="Profile photo" value={details.profilePhoto} />{workProfile.category === "Employee" && <Detail label="Experience" value={formatExperience(experience)} />}<Detail label="Date of birth" value={details.dateOfBirth} /><Detail label="Personal email" value={details.personalEmail} /><Detail label="Personal phone" value={details.phone} /><Detail label="Residential address" value={details.residentialAddress} /><Detail label="Country of residence" value={details.residenceCountry} /><Detail label="State / county / region" value={details.residenceRegion} /><Detail label="Postcode / PIN code" value={details.postalCode} /><Detail label="Emergency contact phone" value={details.emergencyContactPhone} /></dl><div className="profile-about"><h3>About me</h3><p>{details.bio || "Not provided"}</p></div></>}
      </section>
      {editingSection !== "additional" && <CareerDetails editing={false} value={career} onChange={setCareer} />}
      {Object.keys(workProfile).length > 0 && <><section className="profile-panel" aria-labelledby="employment-heading"><div className="profile-panel-heading"><div><h2 id="employment-heading">Employment and policy</h2></div></div><dl className="profile-details"><Detail label="Employee ID" value={String(workProfile.employee_id ?? "")} /><Detail label="Country of employment" value={String(workProfile.country ?? "")} /><Detail label="Working schedule" value={String(workProfile.working_schedule || workProfile.country || "")} /><Detail label="Work email" value={String(workProfile.email ?? "")} /><Detail label="Joining date" value={String(workProfile.start_date ?? "")} /><Detail label="Worker category" value={String(workProfile.category ?? "")} />{workProfile.category === "Employee" && <Detail label="Experience" value={formatExperience(experience)} />}<Detail label={String(workProfile.category).startsWith("Consultant") ? "Contract type" : "Work pattern"} value={String(workProfile.work_pattern ?? "")} /><Detail label="Work city" value={String(workProfile.work_city ?? "")} /><Detail label="State / region of employment" value={String(workProfile.work_region ?? "")} /><Detail label="Work location type" value={String(workProfile.location_type ?? "")} /><Detail label="Leave policy" value={String(workProfile.leave_policy ?? "")} /><Detail label="Holiday policy" value={String(workProfile.holiday_policy ?? "")} /><Detail label="Notice period" value={String(workProfile.notice_period_applicability ?? "")} /><Detail label="Probation" value={String(workProfile.probation_applicability ?? "")} /><Detail label="UK compliance policy" value={String(workProfile.uk_compliance_applicability ?? "")} /></dl></section>
      <section className="profile-panel" aria-labelledby="role-heading"><div className="profile-panel-heading"><div><h2 id="role-heading">Department, role and access</h2></div></div><dl className="profile-details"><Detail label="Department" value={String(workProfile.department ?? "")} /><Detail label="Role" value={String(workProfile.designation ?? "")} /><Detail label="Account access" value={String(workProfile.account_access ?? "Employee")} /></dl></section></>}
    </div></div>
  </div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>;
}
