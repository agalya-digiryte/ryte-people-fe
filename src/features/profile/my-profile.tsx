import { PhoneInput } from "@/components/phone-input";
import { showToast } from "@/components/toast";
import { notifyProfilePhotoChanged, useProfilePhoto } from "@/components/profile-avatar";
import { CareerDetails, dependentError, hasInvalidWorkDates, type Career } from "@/features/profile/career-details";
import { useWorkspaceBack } from "@/components/workspace-back";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ExperienceField, formatExperience } from "@/features/people/experience-field";
import { Icon } from "@/components/icon";
import { ProfileCompletionIndicator } from "@/components/profile-completion";
import { changedProfileFields, type PersonalDetails, type ProfileUpdateNotice } from "@/features/profile/profile-data";
import { userApi } from "@/lib/user-api";
import { phoneError as validatePhone } from "@/lib/phone";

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
  const photoDialog = useRef<HTMLDialogElement>(null);
  const photoPicker = useRef<HTMLInputElement>(null);
  const { url: photoUrl, clear: clearPhoto } = useProfilePhoto(userId);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [section, setSection] = useState("Overview");
  const [documents, setDocuments] = useState<{ document_id: string; name: string; type: string; status: string }[] | null>(null);
  const [documentError, setDocumentError] = useState("");

  useEffect(() => {
    if (section !== "Documents" || !userId) return;
    let active = true;
    setDocuments(null);
    setDocumentError("");
    userApi<{ documents: NonNullable<typeof documents> }>(`/documents/${encodeURIComponent(userId)}`).then(result => {
      if (active) setDocuments(result.documents.filter(document => document.type !== "Profile photo" && document.status !== "Deleted"));
    }).catch(() => { if (active) setDocumentError("Unable to load your documents."); });
    return () => { active = false; };
  }, [section, userId]);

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
    const dependentIssue = dependentError(draftCareer, employmentCountry);
    if (dependentIssue) { setProfileError(dependentIssue); return; }
    if (draft.personalEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.personalEmail.trim())) {
      setEmailError("Enter a valid personal email address.");
      document.getElementById("profile-personal-email")?.focus();
      return;
    }
    if (draft.emergencyContactPhone.trim() && validatePhone(draft.emergencyContactPhone, employmentCountry)) {
      setEmergencyPhoneError(validatePhone(draft.emergencyContactPhone, employmentCountry));
      document.getElementById("profile-emergency-phone")?.focus();
      return;
    }
    const changedFields = changedProfileFields(draft, details);
    const nextDetails = { ...details };
    for (const key of changedFields) nextDetails[key] = draft[key].trim();
    const experienceChanged = draftExperience !== experience;
    const careerChanged = JSON.stringify(draftCareer) !== JSON.stringify(career);
    if (changedFields.length || experienceChanged || careerChanged) {
      const restrictedField = changedFields.find(key => key !== "profilePhoto" && (!permissionFor[key] || !editableFields.includes(permissionFor[key]!)));
      if (restrictedField) {
        setProfileError(`You don't have permission to edit ${permissionFor[restrictedField] || restrictedField.replace(/([A-Z])/g, " $1").toLowerCase()}.`);
        return;
      }
      setSaving(true); setProfileError("");
      try {
        const changes: Record<string, string | number | null> = Object.fromEntries(changedFields.filter(key => key !== "profilePhoto").map(key => [profileKeys[key], nextDetails[key] || null]));
        if (experienceChanged) changes.experience_months = draftExperience ? Number(draftExperience) : null;
        if (careerChanged) Object.assign(changes, draftCareer);
        await userApi("/user/profile", { method: "PATCH", body: JSON.stringify(changes) });
        onDetailsChange(nextDetails);
        setExperience(draftExperience);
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
    showToast(changedFields.length || experienceChanged || careerChanged ? "Your profile was updated." : "No profile changes to save.");
  }

  async function savePhoto(file: File | null) {
    if (photoSaving || !userId) return;
    setPhotoError("");
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > 4 * 1024 * 1024)) {
      setPhotoError("Choose a JPEG, PNG or WebP image up to 4 MB.");
      return;
    }
    setPhotoSaving(true);
    try {
      let photoId: string | null = null;
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = "";
        for (let index = 0; index < bytes.length; index += 8192) binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
        const photo = await userApi<{ document_id: string }>("/documents", {
          method: "POST",
          body: JSON.stringify({ user_id: userId, document_type: "Profile photo", name: file.name, content_type: file.type, content_base64: btoa(binary) }),
        });
        photoId = photo.document_id;
      }
      await userApi("/user/profile", { method: "PATCH", body: JSON.stringify({ profile_photo_ref: photoId }) });
      onDetailsChange({ ...details, profilePhoto: file?.name ?? "" });
      if (!file) clearPhoto();
      notifyProfilePhotoChanged(userId);
      photoDialog.current?.close();
      showToast(file ? "Profile photo updated." : "Profile photo removed.");
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "Unable to update your profile photo.");
    } finally {
      setPhotoSaving(false);
    }
  }

  const name = String(workProfile.legal_name || workProfile.email || "My profile");
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
  const location = String(workProfile.work_location_country || workProfile.country || "");
  const fields = [
    workProfile.employee_id, workProfile.legal_name, workProfile.email, workProfile.start_date,
    workProfile.job_title, workProfile.department, workProfile.designation, location,
    details.dateOfBirth, details.personalEmail, details.phone, details.residentialAddress,
    details.residenceCountry, details.residenceRegion, details.postalCode, details.emergencyContactPhone,
    details.bio, details.profilePhoto || photoUrl,
    ...(workProfile.category === "Employee" ? [experience] : []),
    ...(career.work_experience.length ? career.work_experience.flatMap(Object.values) : ["", "", "", "", ""]),
    ...(career.education.length ? career.education.flatMap(Object.values) : ["", "", "", ""]),
    ...(career.dependents ?? []).flatMap(Object.values),
  ];

  return <div className="profile-page people-detail-page">
    {!editingSection && <>
      <div className="people-detail-page-heading"><h1>My profile</h1><button className="button button-secondary people-edit-button" type="button" onClick={() => startEditing("additional")}><Icon name="edit" />Edit profile</button></div>
      <header className="people-detail-header">
        <div className="people-detail-identity">
          <button className="person-avatar my-profile-avatar" type="button" aria-label="Manage profile photo" disabled={!userId} onClick={() => { setPhotoError(""); photoDialog.current?.showModal(); }}>
            {photoUrl ? <img src={photoUrl} alt="" onError={clearPhoto} /> : initials}
          </button>
          <div><h2>{name}</h2><p>{[workProfile.job_title, workProfile.department].filter(Boolean).join(" · ")}</p>
            <div className="people-identity-meta">{typeof workProfile.designation === "string" && <span className="people-role-pill">{workProfile.designation}</span>}{typeof workProfile.email === "string" && <span>{workProfile.email}</span>}</div>
          </div>
        </div>
        <dl className="people-identity-facts">
          <Detail label="Employee ID" value={String(workProfile.employee_id ?? "")} />
          <Detail label="Joining date" value={String(workProfile.start_date ?? "")} />
          <Detail label="Department" value={String(workProfile.department ?? "")} />
          <Detail label="Work location" value={location} />
        </dl>
        {Object.keys(workProfile).length > 0 && <ProfileCompletionIndicator completed={fields.filter(value => String(value ?? "").trim()).length} total={fields.length} />}
      </header>
      <nav className="people-detail-nav my-profile-nav" aria-label="Profile sections">
        {["Overview", "Employment", "Department and role", "Additional details", "Documents"].map(label => <button className="button" type="button" key={label} aria-current={section === label ? "page" : undefined} onClick={() => setSection(label)}>{label}</button>)}
      </nav>
    </>}
    <dialog ref={photoDialog} className="my-profile-photo-dialog" aria-labelledby="profile-photo-title" onCancel={event => { if (photoSaving) event.preventDefault(); }}>
      <h2 id="profile-photo-title">Profile photo</h2>
      {photoUrl ? <img className="my-profile-photo-preview" src={photoUrl} alt={`Profile photo of ${name}`} onError={clearPhoto} /> : <p>No photo available to preview.</p>}
      {photoError && <p className="form-error" role="alert">{photoError}</p>}
      {photoSaving && <p role="status">Saving profile photo…</p>}
      <input ref={photoPicker} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void savePhoto(file);
      }} />
      <div className="my-profile-photo-actions">
        <button type="button" className="button button-secondary" disabled={photoSaving} onClick={() => photoDialog.current?.close()}>Close</button>
        {(details.profilePhoto || photoUrl) && <button type="button" className="button button-secondary" disabled={photoSaving} onClick={() => void savePhoto(null)}>Remove photo</button>}
        <button type="button" className="button button-primary" disabled={photoSaving} onClick={() => photoPicker.current?.click()}>{details.profilePhoto || photoUrl ? "Replace photo" : "Add photo"}</button>
      </div>
    </dialog>
    {profileError && !editingSection && <p className="form-error" role="alert">{profileError}</p>}
    <div className="profile-layout profile-layout-single"><div className="profile-main">
      {!editingSection && section === "Documents" && <section className="profile-panel" aria-labelledby="my-documents-heading">
        <div className="profile-panel-heading"><h2 id="my-documents-heading">Documents</h2></div>
        {documentError ? <p role="alert" className="form-error">{documentError}</p> : documents === null ? <p role="status">Loading documents…</p> : documents.length === 0 ? <p>No documents uploaded.</p> : <ul className="employee-document-list">{documents.map(document => <li key={document.document_id}><span><strong>{document.type}</strong><small>{document.name}</small></span><span className="employee-document-status">{document.status}</span></li>)}</ul>}
      </section>}
      <section className="profile-panel" hidden={!editingSection && section !== "Additional details"} aria-labelledby={editingSection ? "additional-edit-heading" : "additional-heading"}>
        {!editingSection && <div className="profile-panel-heading"><h2 id="additional-heading">Additional profile details</h2></div>}
        {editingSection === "additional" ? <section className="people-edit-page profile-fullscreen-editor" aria-labelledby="additional-edit-heading"><h1 id="additional-edit-heading">Edit profile</h1><p className="profile-form-note">Fields shown in boxes can be updated. Other profile details are read-only.</p><dl className="profile-details profile-edit-readonly">{Object.entries(workProfile).filter(([key]) => key !== "experience_months" && !(key === "work_pattern" && workProfile.category === "Employee")).map(([key, value]) => <Detail key={key} label={key.replaceAll("_", " ")} value={String(value ?? "")} />)}</dl><form onSubmit={saveDetails} noValidate>{profileError && <p className="form-error" role="alert">{profileError}</p>}<div className="profile-form-grid">{workProfile.category === "Employee" && <ExperienceField value={draftExperience} onChange={setDraftExperience} />}<div className="field profile-full"><label htmlFor="profile-bio">About me <span className="profile-edit-hint">Editable</span></label><textarea id="profile-bio" disabled={!editableFields.includes("About me")} maxLength={300} rows={4} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} aria-describedby="profile-bio-hint" /><p className="field-hint" id="profile-bio-hint">Optional Â· {draft.bio.length}/300 characters</p></div><div className="field"><label htmlFor="profile-date-of-birth">Date of birth</label><span className="profile-readonly-value">{draft.dateOfBirth || "Not provided"}</span></div><div className="field"><label htmlFor="profile-personal-email">Personal email <span className="profile-edit-hint">Editable</span></label><input id="profile-personal-email" disabled={!editableFields.includes("Personal email")} type="email" autoComplete="email" value={draft.personalEmail} onChange={event => { setDraft({ ...draft, personalEmail: event.target.value }); setEmailError(""); }} aria-invalid={!!emailError} aria-describedby={emailError ? "profile-email-error" : undefined} />{emailError && <p className="field-error" id="profile-email-error">{emailError}</p>}</div><div className="field"><label htmlFor="profile-phone">Personal phone</label><span className="profile-readonly-value">{draft.phone || "Not provided"}</span>{phoneError && <p className="field-error" id="profile-phone-error">{phoneError}</p>}</div><div className="field profile-full"><label htmlFor="profile-address">Residential address</label><span className="profile-readonly-value">{draft.residentialAddress || "Not provided"}</span></div><div className="field"><label htmlFor="profile-residence-country">Country of residence</label><span className="profile-readonly-value">{draft.residenceCountry || "Not provided"}</span></div><div className="field"><label htmlFor="profile-residence-region">State / county / region</label><span className="profile-readonly-value">{draft.residenceRegion || "Not provided"}</span></div><div className="field"><label htmlFor="profile-postal-code">Postcode / PIN code</label><span className="profile-readonly-value">{draft.postalCode || "Not provided"}</span></div><div className="field"><label htmlFor="profile-emergency-phone">Emergency contact phone</label><PhoneInput id="profile-emergency-phone" country={employmentCountry} disabled={!editableFields.includes("Emergency contact")} value={draft.emergencyContactPhone} onChange={value => { setDraft({ ...draft, emergencyContactPhone: value }); setEmergencyPhoneError(""); }} invalid={!!emergencyPhoneError} />{emergencyPhoneError && <p className="field-error" id="profile-emergency-phone-error">{emergencyPhoneError}</p>}</div></div><CareerDetails country={employmentCountry} editing value={draftCareer} onChange={setDraftCareer} load={false} /><div className="profile-form-actions"><button type="button" className="button button-secondary" onClick={cancelEditing}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Savingâ€¦" : "Save changes"}</button></div></form></section> : <><dl className="profile-details">{workProfile.category === "Employee" && <Detail label="Experience" value={formatExperience(experience)} />}<Detail label="Date of birth" value={details.dateOfBirth} /><Detail label="Personal email" value={details.personalEmail} /><Detail label="Personal phone" value={details.phone} /><Detail label="Residential address" value={details.residentialAddress} /><Detail label="Country of residence" value={details.residenceCountry} /><Detail label="State / county / region" value={details.residenceRegion} /><Detail label="Postcode / PIN code" value={details.postalCode} /><Detail label="Emergency contact phone" value={details.emergencyContactPhone} /></dl><div className="profile-about"><h3>About me</h3><p>{details.bio || "Not provided"}</p></div></>}
      </section>
      <div hidden={!!editingSection || section !== "Overview"}><CareerDetails country={employmentCountry} editing={false} value={career} onChange={setCareer} /></div>
      {Object.keys(workProfile).length > 0 && <><section className="profile-panel" hidden={!!editingSection || section !== "Employment"} aria-labelledby="employment-heading"><div className="profile-panel-heading"><div><h2 id="employment-heading">Employment and policy</h2></div></div><dl className="profile-details"><Detail label="Employee ID" value={String(workProfile.employee_id ?? "")} /><Detail label="Country of employment" value={String(workProfile.country ?? "")} /><Detail label="Work location" value={String(workProfile.work_location_country || workProfile.country || "")} /><Detail label="Working schedule" value={String(workProfile.working_schedule || workProfile.country || "")} /><Detail label="Work email" value={String(workProfile.email ?? "")} /><Detail label="Joining date" value={String(workProfile.start_date ?? "")} /><Detail label="Worker category" value={String(workProfile.category ?? "")} />{workProfile.category === "Employee" && <Detail label="Experience" value={formatExperience(experience)} />}{workProfile.category !== "Employee" && <Detail label={String(workProfile.category).startsWith("Consultant") ? "Contract type" : "Work pattern"} value={String(workProfile.work_pattern ?? "")} />}<Detail label="State / region of employment" value={String(workProfile.work_region ?? "")} /><Detail label="Work location type" value={String(workProfile.location_type ?? "")} /><Detail label="Leave policy" value={String(workProfile.leave_policy ?? "")} /><Detail label="Holiday policy" value={String(workProfile.holiday_policy ?? "")} /><Detail label="Notice period" value={String(workProfile.notice_period_applicability ?? "")} /><Detail label="Probation" value={String(workProfile.probation_applicability ?? "")} />{workProfile.country === "UK" && <Detail label="UK compliance policy" value={String(workProfile.uk_compliance_applicability ?? "")} />}</dl></section>
      <section className="profile-panel" hidden={!!editingSection || section !== "Department and role"} aria-labelledby="role-heading"><div className="profile-panel-heading"><div><h2 id="role-heading">Department, role and access</h2></div></div><dl className="profile-details"><Detail label="Department" value={String(workProfile.department ?? "")} /><Detail label="Role access" value={String(workProfile.designation ?? "")} /><Detail label="Account access" value={String(workProfile.account_access ?? "Employee")} /></dl></section></>}
    </div></div>
  </div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>;
}
