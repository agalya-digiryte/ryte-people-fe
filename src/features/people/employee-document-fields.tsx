
import { useState } from "react";
import type { EmployeeDocument } from "@/features/people/employee-documents";
import { employeeUkviDocumentType, getEmployeeDocumentTypes } from "@/features/people/employee-form-schema";

type Props = {
  country: string;
  documents: EmployeeDocument[];
  rightToWorkDocuments: EmployeeDocument[];
  customTypes: string[];
  onDocumentsChange: (documents: EmployeeDocument[]) => void;
  onRightToWorkDocumentsChange: (documents: EmployeeDocument[]) => void;
  onCustomTypesChange: (types: string[]) => void;
};

export function EmployeeDocumentFields({ country, documents, rightToWorkDocuments, customTypes, onDocumentsChange, onRightToWorkDocumentsChange, onCustomTypesChange }: Props) {
  const [newType, setNewType] = useState("");
  const types = getEmployeeDocumentTypes(customTypes, documents.map(document => document.type));

  function upload(type: string, file?: File) {
    if (!file) return;
    const existing = type === employeeUkviDocumentType ? rightToWorkDocuments : documents;
    const document: EmployeeDocument = { id: `doc-${Date.now()}-${type}`, name: file.name, type, owner: "Admin", uploadedAt: new Date().toISOString(), status: "Pending review", version: (existing.find(item => item.type === type)?.version ?? 0) + 1, file };
    if (type === employeeUkviDocumentType) onRightToWorkDocumentsChange([...rightToWorkDocuments.filter(item => item.type !== type), document]);
    else onDocumentsChange([...documents.filter(item => item.type !== type), document]);
  }

  function remove(type: string) {
    if (type === employeeUkviDocumentType) onRightToWorkDocumentsChange(rightToWorkDocuments.filter(item => item.type !== type));
    else onDocumentsChange(documents.filter(item => item.type !== type));
  }

  function renderDocument(type: string, document?: EmployeeDocument) {
    return <div className="wizard-document" key={type}><div><strong>{type}</strong><small>{document?.name ?? "No file selected"}</small></div><label className="button button-secondary wizard-upload">{document ? "Replace file" : "Upload file"}<input type="file" aria-label={`Upload ${type}`} onChange={event => upload(type, event.target.files?.[0])} /></label>{document && <button className="wizard-remove" type="button" onClick={() => remove(type)}>Remove</button>}</div>;
  }

  return <div className="wizard-documents">
    {types.map(type => renderDocument(type, documents.find(document => document.type === type)))}
    {country === "UK" && renderDocument(employeeUkviDocumentType, rightToWorkDocuments.find(document => document.type === employeeUkviDocumentType))}
    <div className="wizard-add-document"><label className="draft-input-field"><span>Document name</span><input value={newType} onChange={event => setNewType(event.target.value)} placeholder="Enter a document name" /></label><button className="button button-secondary" type="button" onClick={() => { const name = newType.trim(); if (!name || getEmployeeDocumentTypes([...customTypes, name], documents.map(document => document.type)).length === types.length) return; onCustomTypesChange([...new Set([...customTypes, name])]); setNewType(""); }}>Add document</button></div>
  </div>;
}
