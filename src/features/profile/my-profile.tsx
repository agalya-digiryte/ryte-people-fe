
import { useState, type FormEvent } from "react";
import { Icon } from "@/components/icon";
import { Modal } from "@/components/modal";
import { EmployeeDocumentUpload, type EmployeeDocument, type EmployeeDocumentRequest } from "@/features/people/employee-documents";
import { type PersonalDetails, type ProfileUpdateNotice } from "@/features/profile/profile-data";

type EditableSection = "additional";

const profileFieldLabels: Record<keyof PersonalDetails, string> = {
  dateOfBirth: "Date of birth",
  phone: "Phone number",
  personalEmail: "Personal email",
  residentialAddress: "Residential address",
  residenceCountry: "Country of residence",
  residenceRegion: "State / county / region",
  postalCode: "Postcode / PIN code",
  emergencyContactName: "Emergency contact name",
  emergencyContactRelationship: "Emergency contact relationship",
  emergencyContactPhone: "Emergency contact phone",
  profilePhoto: "Profile photo",
  extension: "Work extension",
  seating: "Seating / work area",
  bio: "About me",
};

export function MyProfile({ details, onDetailsChange, onNotifyHr, rightToWorkEligible, employeeDocuments, rightToWorkDocuments, documentRequests, onEmployeeDocumentsChange, onRightToWorkDocumentsChange, onDocumentRequestsChange }: { details: PersonalDetails; onDetailsChange: (details: PersonalDetails) => void; onNotifyHr: (notice: ProfileUpdateNotice) => void; rightToWorkEligible: boolean; employeeDocuments: EmployeeDocument[]; rightToWorkDocuments: EmployeeDocument[]; documentRequests: EmployeeDocumentRequest[]; onEmployeeDocumentsChange: (documents: EmployeeDocument[]) => void; onRightToWorkDocumentsChange: (documents: EmployeeDocument[]) => void; onDocumentRequestsChange: (requests: EmployeeDocumentRequest[]) => void }) {
  const [draft, setDraft] = useState(details);
  const [editingSection, setEditingSection] = useState<EditableSection | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [phoneError, setPhoneError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emergencyPhoneError, setEmergencyPhoneError] = useState("");

  function updateEmployeeDocuments(documents: EmployeeDocument[]) {
    const added = documents.find(document => !employeeDocuments.some(current => current.id === document.id));
    const nextRequests = documentRequests.map(request => {
      if (added?.requestId === request.id) return { ...request, status: "Submitted" as const };
      const hasDocument = documents.some(document => document.requestId === request.id);
      if (request.status === "Submitted" && !hasDocument) return { ...request, status: "Open" as const };
      return request;
    });
    if (nextRequests.some((request, index) => request.status !== documentRequests[index]?.status)) onDocumentRequestsChange(nextRequests);
    onEmployeeDocumentsChange(documents);
  }

  function startEditing(section: EditableSection) {
    setDraft(details);
    setSaved(false);
    setSaveMessage("");
    setPhoneError("");
    setEmailError("");
    setEmergencyPhoneError("");
    setEditingSection(section);
  }

  function cancelEditing() {
    setDraft(details);
    setPhoneError("");
    setEmailError("");
    setEmergencyPhoneError("");
    setEditingSection(null);
  }

  function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.phone.trim() && (!/^[+\\d\\s().-]{1,25}$/.test(draft.phone.trim()) || draft.phone.replace(/\\D/g, "").length < 7)) {
      setPhoneError("Enter a phone number with at least 7 digits.");
      document.getElementById("profile-phone")?.focus();
      return;
    }
    if (draft.personalEmail.trim() && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(draft.personalEmail.trim())) {
      setEmailError("Enter a valid personal email address.");
      document.getElementById("profile-personal-email")?.focus();
      return;
    }
    if (draft.emergencyContactPhone.trim() && (!/^[+\\d\\s().-]{1,25}$/.test(draft.emergencyContactPhone.trim()) || draft.emergencyContactPhone.replace(/\\D/g, "").length < 7)) {
      setEmergencyPhoneError("Enter an emergency phone number with at least 7 digits.");
      document.getElementById("profile-emergency-phone")?.focus();
      return;
    }
    const nextDetails = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, value.trim()])) as PersonalDetails;
    const changedFields = (Object.keys(nextDetails) as (keyof PersonalDetails)[]).filter(key => nextDetails[key] !== details[key]);
    if (changedFields.length) {
      onDetailsChange(nextDetails);
      onNotifyHr({ id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()), employeeName: "Alex Lee", fields: changedFields.map(field => profileFieldLabels[field]), updatedAt: new Date().toISOString().slice(0, 10), acknowledged: false });
    }
    setPhoneError("");
    setEmailError("");
    setEmergencyPhoneError("");
    setEditingSection(null);
    setSaved(true);
    setSaveMessage(changedFields.length ? "Your profile was updated. HR has been notified." : "No profile changes to save.");
  }

  return <div className="profile-page">
    <header className="profile-page-heading"><div><h1>My profile<span className="title-period">.</span></h1><p>Your personal and employment details.</p></div></header>
    <section className="profile-identity" aria-label="Profile summary"><div className="profile-identity-main"><span className="profile-avatar" aria-hidden="true">AL</span><div><h2>Alex Lee</h2><p>Product Designer <span aria-hidden="true">·</span> Design team</p><span className="profile-identity-meta"><Icon name="people" /> Employee <span aria-hidden="true">·</span> India</span></div></div><span className="profile-active"><span /> Active employee</span></section>
    {saved && <p className="profile-success" role="status">{saveMessage}</p>}
    <div className="profile-layout"><div className="profile-main">
      <section className="profile-panel" aria-labelledby="additional-heading"><div className="profile-panel-heading"><div><h2 id="additional-heading">Additional profile details</h2><p>Keep your profile, personal and emergency contact details up to date.</p></div>{!editingSection && <button className="button button-secondary" onClick={() => startEditing("additional")}>Edit details</button>}</div>
        {editingSection === "additional" ? <Modal labelledBy="additional-edit-heading" className="app-modal-wide" onClose={cancelEditing}><h2 id="additional-edit-heading">Edit additional profile details</h2><form onSubmit={saveDetails} noValidate><div className="profile-form-grid"><div className="field profile-full"><label htmlFor="profile-photo">Profile photo</label><input id="profile-photo" type="file" accept="image/*" onChange={event => setDraft({ ...draft, profilePhoto: event.target.files?.[0]?.name ?? "" })} />{draft.profilePhoto && <p className="field-hint">Selected: {draft.profilePhoto}</p>}</div><div className="field"><label htmlFor="profile-extension">Work extension</label><input id="profile-extension" maxLength={20} value={draft.extension} onChange={event => setDraft({ ...draft, extension: event.target.value })} /></div><div className="field"><label htmlFor="profile-seating">Seating / work area</label><input id="profile-seating" maxLength={100} value={draft.seating} onChange={event => setDraft({ ...draft, seating: event.target.value })} /></div><div className="field profile-full"><label htmlFor="profile-bio">About me</label><textarea id="profile-bio" maxLength={300} rows={4} value={draft.bio} onChange={event => setDraft({ ...draft, bio: event.target.value })} aria-describedby="profile-bio-hint" /><p className="field-hint" id="profile-bio-hint">Optional · {draft.bio.length}/300 characters</p></div><div className="field"><label htmlFor="profile-date-of-birth">Date of birth</label><input id="profile-date-of-birth" type="date" autoComplete="bday" value={draft.dateOfBirth} onChange={event => setDraft({ ...draft, dateOfBirth: event.target.value })} /></div><div className="field"><label htmlFor="profile-personal-email">Personal email</label><input id="profile-personal-email" type="email" autoComplete="email" value={draft.personalEmail} onChange={event => { setDraft({ ...draft, personalEmail: event.target.value }); setEmailError(""); }} aria-invalid={!!emailError} aria-describedby={emailError ? "profile-email-error" : undefined} />{emailError && <p className="field-error" id="profile-email-error">{emailError}</p>}</div><div className="field"><label htmlFor="profile-phone">Personal phone</label><input id="profile-phone" type="tel" autoComplete="tel" maxLength={25} value={draft.phone} onChange={event => { setDraft({ ...draft, phone: event.target.value }); setPhoneError(""); }} aria-invalid={!!phoneError} aria-describedby={phoneError ? "profile-phone-error" : undefined} />{phoneError && <p className="field-error" id="profile-phone-error">{phoneError}</p>}</div><div className="field profile-full"><label htmlFor="profile-address">Residential address</label><textarea id="profile-address" autoComplete="street-address" rows={2} value={draft.residentialAddress} onChange={event => setDraft({ ...draft, residentialAddress: event.target.value })} /></div><div className="field"><label htmlFor="profile-residence-country">Country of residence</label><input id="profile-residence-country" autoComplete="country-name" value={draft.residenceCountry} onChange={event => setDraft({ ...draft, residenceCountry: event.target.value })} /></div><div className="field"><label htmlFor="profile-residence-region">State / county / region</label><input id="profile-residence-region" autoComplete="address-level1" value={draft.residenceRegion} onChange={event => setDraft({ ...draft, residenceRegion: event.target.value })} /></div><div className="field"><label htmlFor="profile-postal-code">Postcode / PIN code</label><input id="profile-postal-code" autoComplete="postal-code" value={draft.postalCode} onChange={event => setDraft({ ...draft, postalCode: event.target.value })} /></div><div className="field"><label htmlFor="profile-emergency-name">Emergency contact name</label><input id="profile-emergency-name" value={draft.emergencyContactName} onChange={event => setDraft({ ...draft, emergencyContactName: event.target.value })} /></div><div className="field"><label htmlFor="profile-emergency-relationship">Emergency contact relationship</label><input id="profile-emergency-relationship" value={draft.emergencyContactRelationship} onChange={event => setDraft({ ...draft, emergencyContactRelationship: event.target.value })} /></div><div className="field"><label htmlFor="profile-emergency-phone">Emergency contact phone</label><input id="profile-emergency-phone" type="tel" maxLength={25} value={draft.emergencyContactPhone} onChange={event => { setDraft({ ...draft, emergencyContactPhone: event.target.value }); setEmergencyPhoneError(""); }} aria-invalid={!!emergencyPhoneError} aria-describedby={emergencyPhoneError ? "profile-emergency-phone-error" : undefined} />{emergencyPhoneError && <p className="field-error" id="profile-emergency-phone-error">{emergencyPhoneError}</p>}</div></div><div className="profile-form-actions"><button type="button" className="button button-secondary" onClick={cancelEditing}>Cancel</button><button type="submit" className="button button-primary">Save changes</button></div></form></Modal> : <><dl className="profile-details"><Detail label="Profile photo" value={details.profilePhoto} /><Detail label="Work extension" value={details.extension} /><Detail label="Seating / work area" value={details.seating} /><Detail label="Date of birth" value={details.dateOfBirth} /><Detail label="Personal email" value={details.personalEmail} /><Detail label="Personal phone" value={details.phone} /><Detail label="Residential address" value={details.residentialAddress} /><Detail label="Country of residence" value={details.residenceCountry} /><Detail label="State / county / region" value={details.residenceRegion} /><Detail label="Postcode / PIN code" value={details.postalCode} /><Detail label="Emergency contact name" value={details.emergencyContactName} /><Detail label="Emergency contact relationship" value={details.emergencyContactRelationship} /><Detail label="Emergency contact phone" value={details.emergencyContactPhone} /></dl><div className="profile-about"><h3>About me</h3><p>{details.bio || "Not provided"}</p></div></>}
      </section>
      <section className="profile-panel" aria-labelledby="job-heading"><div className="profile-panel-heading"><div><h2 id="job-heading">Job information</h2><p>Your employment details, maintained by HR.</p></div><span className="profile-readonly">HR managed</span></div><dl className="profile-details"><Detail label="Job title" value="Product Designer" /><Detail label="Department" value="Product & Design" /><Detail label="Team" value="Design team" /><Detail label="Reporting manager" value="Jordan Morgan" /><Detail label="Work location" value="Chennai · Hybrid" /><Detail label="Start date" value="12 February 2024" /><Detail label="Worker category" value="Employee" /><Detail label="Work pattern" value="Full-time" /></dl><p className="profile-hr-note"><Icon name="people" /> Employment and policy details remain HR managed. Update personal and recommended profile details above whenever needed.</p></section>
      <section className="profile-panel" aria-labelledby="documents-heading"><div className="profile-panel-heading"><div><h2 id="documents-heading">Documents</h2><p>Upload the document HR has requested for your employee profile.</p></div></div>
        <EmployeeDocumentUpload title="Identity verification evidence" description="Every employee profile requires identity evidence. HR reviews and verifies it before activation." uploadOwner="Employee" documentTypes={["Identity verification evidence"]} documents={employeeDocuments.filter(document => document.type === "Identity verification evidence")} onChange={documents => updateEmployeeDocuments([...employeeDocuments.filter(document => document.type !== "Identity verification evidence"), ...documents])} />
        <section className="profile-document-requests" aria-label="Document requests"><h3>Document requests</h3>{documentRequests.length ? <ul>{documentRequests.map(request => <li key={request.id}><span><strong>{request.type}</strong><small>Requested by {request.requestedBy} · {request.requestedAt}</small></span><span className={`employee-document-status ${request.status === "Verified" ? "is-verified" : request.status === "Submitted" ? "is-pending" : "is-follow-up"}`}>{request.status}</span></li>)}</ul> : <p>No document requests at this time.</p>}</section>
      </section>
      {rightToWorkEligible && <section className="profile-panel" aria-labelledby="right-to-work-documents-heading"><div className="profile-panel-heading"><div><h2 id="right-to-work-documents-heading">Right to Work documents</h2><p>Keep your UK Right to Work document current; renewal is due every three months.</p></div></div><EmployeeDocumentUpload title="UK Right to Work document upload" description="Upload the current document for your profile. HR reviews the evidence and check result." uploadOwner="Employee" documentTypes={["UK Right to Work evidence"]} renewalMonths={3} documents={rightToWorkDocuments} onChange={onRightToWorkDocumentsChange} /></section>}
    </div><aside className="profile-side"><div className="profile-support"><strong>Need a hand?</strong><p>HR can help with employment details managed by the organisation.</p></div></aside></div>
    <footer className="page-footer"><span>Ryte People</span><span>Designed for the everyday.</span></footer>
  </div>;
}

function Detail({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value || "Not provided"}</dd></div>;
}
