
import { useEffect, useRef, useState } from "react";

export type EmployeeDocument = {
  id: string;
  name: string;
  file?: File;
  type: string;
  owner: "Employee" | "Admin";
  uploadedAt: string;
  status: "Pending review" | "Verified" | "Needs follow-up" | "Deleted";
  reviewedBy?: string;
  reviewedAt?: string;
  expiryDate?: string;
  renewalDue?: string;
  retentionSchedule?: string;
  retentionUntil?: string;
  version: number;
  history?: { status: string; actor: string; date: string }[];
  requestId?: string;
};

export type EmployeeDocumentRequest = {
  id: string;
  type: string;
  requestedBy: string;
  requestedAt: string;
  status: "Open" | "Submitted" | "Verified";
};

export type EmployeeDocumentRecord = {
  employeeDocuments: EmployeeDocument[];
  rightToWorkDocuments: EmployeeDocument[];
  documentRequests: EmployeeDocumentRequest[];
};

type Props = {
  title: string;
  description: string;
  documents: EmployeeDocument[];
  onChange: (documents: EmployeeDocument[]) => void;
  renewalMonths?: number;
  uploadOwner?: EmployeeDocument["owner"];
  canReview?: boolean;
  documentTypes?: string[];
  requestIds?: Record<string, string>;
  canUpload?: boolean;
  emptyMessage?: string;
};

function addMonths(date: Date, months: number) {
  const result = new Date(date.getFullYear(), date.getMonth() + months, date.getDate());
  if (result.getDate() !== date.getDate()) result.setDate(0);
  return result;
}

function isoDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function EmployeeDocumentUpload({
  title,
  description,
  documents,
  onChange,
  renewalMonths,
  uploadOwner = "Employee",
  canReview = false,
  documentTypes = ["Requested personal document", "Declaration", "Other"],
  requestIds,
  canUpload = true,
  emptyMessage,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [type, setType] = useState(documentTypes[0] ?? "");
  const [expiryDate, setExpiryDate] = useState("");
  const [error, setError] = useState("");
  const firstDocumentType = documentTypes[0] ?? "";

  useEffect(() => setType(firstDocumentType), [firstDocumentType]);

  function addDocument() {
    if (!fileName || !type) {
      setError("Choose a document type and file before adding it.");
      return;
    }
    const uploaded = new Date();
    const renewalDue = renewalMonths ? isoDate(addMonths(uploaded, renewalMonths)) : undefined;
    const version = documents.filter(document => document.type === type).reduce((latest, document) => Math.max(latest, document.version), 0) + 1;
    onChange([...documents, {
      id: globalThis.crypto?.randomUUID?.() ?? String(Date.now()),
      name: fileName,
      type,
      owner: uploadOwner,
      uploadedAt: isoDate(uploaded),
      status: "Pending review",
      expiryDate: expiryDate || undefined,
      renewalDue,
      version,
      history: [{ status: "Pending review", actor: uploadOwner, date: isoDate(uploaded) }],
      requestId: requestIds?.[type],
    }]);
    setFileName("");
    setExpiryDate("");
    setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function review(document: EmployeeDocument, status: EmployeeDocument["status"]) {
    const today = isoDate(new Date());
    if (status === "Verified" && (!document.retentionSchedule || !document.retentionUntil || document.retentionUntil <= today)) {
      setError(`Assign an approved retention schedule with a future retention end date before verifying ${document.type}.`);
      return;
    }
    if (status === "Verified" && document.expiryDate && document.expiryDate < today) { setError(`${document.type} has expired. Add the current evidence before verifying it.`); return; }
    if (status === "Verified" && document.renewalDue && document.renewalDue <= today) { setError(`${document.type} is due for renewal. Add the current evidence before verifying it.`); return; }
    const reviewedAt = isoDate(new Date());
    setError("");
    onChange(documents.map(item => item.id === document.id ? {
      ...item,
      status,
      reviewedBy: "Current user",
      reviewedAt,
      history: [...(item.history ?? []), { status, actor: "Current user", date: reviewedAt }],
    } : item));
  }

  function updateRetention(document: EmployeeDocument, changes: Pick<EmployeeDocument, "retentionSchedule" | "retentionUntil">) {
    const updatedAt = isoDate(new Date());
    const summary = `Retention updated · ${changes.retentionSchedule || document.retentionSchedule || "Schedule required"} · ${changes.retentionUntil || document.retentionUntil || "End date required"}`;
    onChange(documents.map(item => item.id === document.id ? {
      ...item,
      ...changes,
      status: item.status === "Verified" ? "Pending review" : item.status,
      history: [...(item.history ?? []), { status: summary, actor: "Current user", date: updatedAt }],
    } : item));
    setError("");
  }

  function markDeleted(document: EmployeeDocument) {
    const today = isoDate(new Date());
    if (!document.retentionUntil || document.retentionUntil > today) return;
    onChange(documents.map(item => item.id === document.id ? {
      ...item,
      status: "Deleted",
      reviewedBy: "Current user",
      reviewedAt: today,
      history: [...(item.history ?? []), { status: "Deleted after retention schedule", actor: "Current user", date: today }],
    } : item));
  }

  return <section className="employee-documents-panel" aria-label={title}>
    <div className="employee-documents-heading"><div><h3>{title}</h3><p>{description}</p></div>{renewalMonths ? <span>Review every {renewalMonths} months</span> : <span>Restricted record</span>}</div>
    <div className="employee-document-add">
      <label className="employee-document-field"><span>Document type</span><select value={type} onChange={event => setType(event.target.value)} disabled={!canUpload}><option value="">{documentTypes.length ? "Choose document type" : "No open requests"}</option>{documentTypes.map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="employee-document-field"><span>Choose document</span><input ref={inputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.doc,.docx" disabled={!canUpload} onChange={event => { setFileName(event.target.files?.[0]?.name ?? ""); setError(""); }} /></label>
      <label className="employee-document-field"><span>Expiry date <small>(if applicable)</small></span><input type="date" value={expiryDate} onChange={event => setExpiryDate(event.target.value)} disabled={!canUpload} /></label>
      <button type="button" className="button button-secondary" onClick={addDocument} disabled={!canUpload || !documentTypes.length}>Add document</button>
    </div>
    {!canUpload && emptyMessage && <p className="employee-document-empty">{emptyMessage}</p>}
    {error && <p className="employee-document-error" role="alert">{error}</p>}
    {documents.length ? <ul className="employee-document-list">{documents.map(document => <li key={document.id}>
      <span><strong>{document.type} · {document.name}</strong><small>{document.owner} upload · {document.uploadedAt} · v{document.version}{document.expiryDate ? ` · Expires ${document.expiryDate}` : ""}{document.renewalDue ? ` · Review by ${document.renewalDue}` : ""}{document.retentionSchedule ? ` · ${document.retentionSchedule}` : " · Retention schedule required"}{document.retentionUntil ? ` · Retain until ${document.retentionUntil}` : " · Retention end date required"}{document.reviewedBy ? ` · ${document.status} by ${document.reviewedBy} on ${document.reviewedAt}` : ` · ${document.status}`}{document.history?.length ? ` · ${document.history.length} history events` : ""}</small></span>
      <span className={`employee-document-status ${document.status === "Verified" ? "is-verified" : document.status === "Needs follow-up" ? "is-follow-up" : document.status === "Deleted" ? "is-deleted" : "is-pending"}`}>{document.status}</span>
      {canReview && document.status !== "Deleted" && <div className="employee-document-retention"><label className="employee-document-field"><span>Retention schedule</span><select value={document.retentionSchedule ?? ""} onChange={event => updateRetention(document, { retentionSchedule: event.target.value || undefined, retentionUntil: document.retentionUntil })}><option value="">Choose approved schedule</option>{["Employment record schedule", "Identity evidence schedule", "Right to Work evidence schedule", "Role evidence schedule", "Other approved schedule"].map(schedule => <option key={schedule}>{schedule}</option>)}</select></label><label className="employee-document-field"><span>Retain until</span><input type="date" value={document.retentionUntil ?? ""} onChange={event => updateRetention(document, { retentionSchedule: document.retentionSchedule, retentionUntil: event.target.value || undefined })} /></label></div>}
      {canReview && document.status !== "Verified" && document.status !== "Deleted" && <button type="button" onClick={() => review(document, "Verified")}>Verify</button>}
      {canReview && document.status !== "Needs follow-up" && document.status !== "Deleted" && <button type="button" onClick={() => review(document, "Needs follow-up")}>Request update</button>}
      {canReview && document.status !== "Deleted" && document.retentionUntil && document.retentionUntil <= isoDate(new Date()) && <button type="button" onClick={() => markDeleted(document)}>Mark deleted</button>}
      {uploadOwner === "Employee" && document.owner === "Employee" && document.status !== "Verified" && <button type="button" aria-label={`Remove ${document.name}`} onClick={() => onChange(documents.filter(item => item.id !== document.id))}>Remove</button>}
      {document.history?.length ? <details className="employee-document-history"><summary>Review history</summary><ul>{document.history.map((event, index) => <li key={`${document.id}-${index}`}><span>{event.status}</span><small>{event.actor} · {event.date}</small></li>)}</ul></details> : null}
    </li>)}</ul> : <p className="employee-document-empty">No documents added yet.</p>}
  </section>;
}
