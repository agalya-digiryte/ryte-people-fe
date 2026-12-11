
import { useRef, useState } from "react";
import type { EmployeeDocument } from "@/features/people/employee-documents";
import { employeeUkviDocumentType, getEmployeeDocumentTypes } from "@/features/people/employee-form-schema";
import { userApi } from "@/lib/user-api";
import { checkDuplicateDocuments, validatePdf } from "@/features/people/upload-document";

type Props = {
  country: string;
  category: string;
  userId?: string;
  documents: EmployeeDocument[];
  rightToWorkDocuments: EmployeeDocument[];
  customTypes: string[];
  invalidTypes?: string[];
  preserveSaved?: boolean;
  onDocumentsChange: (documents: EmployeeDocument[]) => void;
  onRightToWorkDocumentsChange: (documents: EmployeeDocument[]) => void;
  onCustomTypesChange: (types: string[]) => void;
};

export function EmployeeDocumentFields({ country, category, userId, documents, rightToWorkDocuments, customTypes, invalidTypes = [], preserveSaved = false, onDocumentsChange, onRightToWorkDocumentsChange, onCustomTypesChange }: Props) {
  const [newType, setNewType] = useState("");
  const [viewError, setViewError] = useState("");
  const [fieldError, setFieldError] = useState<{ type: string; message: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);
  const types = getEmployeeDocumentTypes(customTypes, documents.filter(document => category === "Employee" || !document.file || document.type.trim().toLowerCase() !== "experience certificate").map(document => document.type), category);

  async function upload(type: string, file?: File) {
    if (!file || checkingRef.current) return;
    const error = validatePdf(file);
    if (error) { setFieldError({ type, message: error }); return; }
    checkingRef.current = true;
    setChecking(true);
    try {
      const otherDocuments = [...documents, ...rightToWorkDocuments].filter(item => item.type.trim().toLowerCase() !== type.trim().toLowerCase());
      await checkDuplicateDocuments([...otherDocuments, { type, file }]);
    } catch (cause) {
      setFieldError({ type, message: cause instanceof Error ? cause.message : "Unable to check the selected document." });
      return;
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
    setViewError("");
    setFieldError(current => current?.type === type ? null : current);
    const existing = type === employeeUkviDocumentType ? rightToWorkDocuments : documents;
    const document: EmployeeDocument = { id: `doc-${Date.now()}-${type}`, name: file.name, type, owner: "Admin", uploadedAt: new Date().toISOString(), status: "Uploaded", version: (existing.find(item => item.type === type)?.version ?? 0) + 1, file };
    if (type === employeeUkviDocumentType) onRightToWorkDocumentsChange([...rightToWorkDocuments.filter(item => item.type.trim().toLowerCase() !== type.trim().toLowerCase()), document]);
    else onDocumentsChange([...documents.filter(item => item.type.trim().toLowerCase() !== type.trim().toLowerCase()), document]);
  }

  function remove(type: string) {
    setFieldError(current => current?.type === type ? null : current);
    if (type === employeeUkviDocumentType) onRightToWorkDocumentsChange(rightToWorkDocuments.filter(item => item.type.trim().toLowerCase() !== type.trim().toLowerCase()));
    else onDocumentsChange(documents.filter(item => item.type.trim().toLowerCase() !== type.trim().toLowerCase()));
  }

  async function view(document: EmployeeDocument) {
    setViewError("");
    const windowRef = window.open("", "_blank");
    if (!windowRef) { setViewError("Allow pop-ups to view the document."); return; }
    windowRef.opener = null;
    try {
      if (document.file) {
        const file = document.file;
        const safeType = ["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type) ? file.type : "application/octet-stream";
        const url = URL.createObjectURL(new Blob([file], { type: safeType }));
        windowRef.location.href = url;
        window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      } else if (userId) {
        const result = await userApi<{ download_url: string }>(`/documents/${encodeURIComponent(userId)}/${encodeURIComponent(document.id)}`);
        windowRef.location.href = result.download_url;
      } else throw new Error("Document is not available yet.");
    } catch {
      windowRef.close();
      setViewError("Unable to open the document. Please try again.");
    }
  }

  function renderDocument(type: string, document?: EmployeeDocument) {
    const message = fieldError?.type === type ? fieldError.message : "";
    const invalid = invalidTypes.includes(type) || Boolean(message);
    const errorId = `document-error-${type.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return <div className={`wizard-document${invalid ? " is-invalid" : ""}`} key={type}><div><strong>{type}{type === "Education certificate" && " *"}</strong><small>{document?.name ?? "No file selected"} · PDF under 10 MB</small>{message && <p id={errorId} className="draft-error" role="alert">{message}</p>}</div><label className="button button-secondary wizard-upload">{document ? "Replace file" : "Upload file"}<input type="file" accept="application/pdf,.pdf" aria-label={`Upload ${type}`} aria-invalid={invalid || undefined} aria-describedby={message ? errorId : undefined} disabled={checking} onChange={event => { void upload(type, event.target.files?.[0]); event.target.value = ""; }} /></label>{document && <button className="button button-secondary" type="button" onClick={() => void view(document)} aria-label={`View ${type}`}>View</button>}{document && (!preserveSaved || document.file) && <button className="wizard-remove" type="button" disabled={checking} onClick={() => remove(type)}>Remove</button>}</div>;
  }

  return <div className="wizard-documents">
    {viewError && <p className="draft-error" role="alert">{viewError}</p>}
    {types.map(type => renderDocument(type, documents.find(document => document.type.trim().toLowerCase() === type.trim().toLowerCase() && document.status !== "Deleted")))}
    {(country === "UK" || rightToWorkDocuments.length > 0) && renderDocument(employeeUkviDocumentType, rightToWorkDocuments.find(document => document.type.trim().toLowerCase() === employeeUkviDocumentType.toLowerCase() && document.status !== "Deleted"))}
    <div className="wizard-add-document"><label className="draft-input-field"><span>Document name</span><input value={newType} onChange={event => setNewType(event.target.value)} placeholder="Enter a document name" /></label><button className="button button-secondary" type="button" onClick={() => { const name = newType.trim(); if (!name || getEmployeeDocumentTypes([...customTypes, name], documents.map(document => document.type), category).length === types.length) return; onCustomTypesChange([...new Set([...customTypes, name])]); setNewType(""); }}>Add document</button></div>
  </div>;
}
